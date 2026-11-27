import './style.css';
import * as THREE from 'three';
import { SoundEffects } from './audio/SoundEffects';
import { FollowCamera } from './camera/FollowCamera';
import { COURSE_CONFIG, LEG_ORDER, PHYSICS_CONFIG, ZONE_THEMES } from './config/physicsConfig';
import { computeCourseDistanceMeters, getZoneBlendPair, getZoneForZ } from './course/courseLayout';
import { InputController } from './input/InputController';
import { QuadrupedPhysics } from './physics/QuadrupedPhysics';
import { createCourseVisuals } from './scene/CourseVisuals';
import { createMaterialBank } from './scene/ProceduralMaterials';
import { QuadrupedVisuals } from './scene/QuadrupedVisuals';
import { loadBestTimeMs, saveBestTimeMs } from './storage/records';
import type { GamePhase, LegId, PhysicsSnapshot, Quat, Vec3 } from './types/game';
import { HudView } from './ui/HudView';

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  const qa = new THREE.Quaternion(a.x, a.y, a.z, a.w);
  const qb = new THREE.Quaternion(b.x, b.y, b.z, b.w);
  qa.slerp(qb, t);
  return { x: qa.x, y: qa.y, z: qa.z, w: qa.w };
}

function interpolateSnapshot(prev: PhysicsSnapshot, curr: PhysicsSnapshot, alpha: number): PhysicsSnapshot {
  const t = Math.max(0, Math.min(1, alpha));
  const legs = { ...curr.legs };
  for (const legId of LEG_ORDER) {
    legs[legId] = {
      ...curr.legs[legId],
      footPos: lerpVec3(prev.legs[legId].footPos, curr.legs[legId].footPos, t),
      hipWorld: lerpVec3(prev.legs[legId].hipWorld, curr.legs[legId].hipWorld, t),
    };
  }
  return {
    ...curr,
    torsoPos: lerpVec3(prev.torsoPos, curr.torsoPos, t),
    torsoQuat: slerpQuat(prev.torsoQuat, curr.torsoQuat, t),
    squashY: prev.squashY + (curr.squashY - prev.squashY) * t,
    legs,
  };
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const startTheme = ZONE_THEMES.lab;
  const materials = createMaterialBank(renderer);
  const scene = new THREE.Scene();
  scene.environment = materials.envMap;
  scene.environmentIntensity = 0.72;
  const bgColor = new THREE.Color(startTheme.skyColor);
  const fogColor = new THREE.Color(startTheme.fogColor);
  scene.background = bgColor;
  const sceneFog = new THREE.Fog(fogColor, startTheme.fogNear, startTheme.fogFar);
  scene.fog = sceneFog;

  const hemiLight = new THREE.HemisphereLight(startTheme.ambientSky, startTheme.ambientGround, 1.12);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff8ea', startTheme.sunIntensity);
  sunLight.position.set(12, 22, 10);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 75;
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 20;
  sunLight.shadow.camera.bottom = -20;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle cool rim backlight to make translucent Jello silhouettes glow cleanly
  const rimLight = new THREE.DirectionalLight('#9ef2ff', 0.85);
  rimLight.position.set(-10, 12, -20);
  scene.add(rimLight);
  scene.add(rimLight.target);

  const followCamera = new FollowCamera(window.innerWidth / window.innerHeight);
  const courseVisuals = createCourseVisuals(scene, materials);
  const quadrupedVisuals = new QuadrupedVisuals(scene);
  const physics = await QuadrupedPhysics.create();
  const sound = new SoundEffects();

  const initialCpRaw = new URLSearchParams(window.location.search).get('cp');
  const initialCp = initialCpRaw !== null ? Math.max(0, Math.min(12, Number(initialCpRaw) || 0)) : 0;
  if (initialCp > 0) {
    physics.reset(initialCp, true);
  }

  let phase: GamePhase = 'ready';
  let elapsedMs = 0;
  let bestTimeMs = loadBestTimeMs();
  let isNewRecord = false;
  let bumpCooldownSec = 0;

  let prevSnapshot = physics.getSnapshot();
  let currSnapshot = prevSnapshot;
  followCamera.snap(currSnapshot.torsoPos, currSnapshot.yaw);

  const respawnAtCheckpoint = (withSound = true): void => {
    input.clearAll();
    const cp = physics.getCurrentCheckpointIndex();
    physics.reset(cp, false);
    quadrupedVisuals.resetEffects();
    prevSnapshot = physics.getSnapshot();
    currSnapshot = prevSnapshot;
    followCamera.snap(currSnapshot.torsoPos, currSnapshot.yaw);
    if (withSound) {
      sound.playReset();
    }
  };

  const fullRestart = (withSound = true): void => {
    input.clearAll();
    physics.reset(0, true);
    quadrupedVisuals.resetEffects();
    prevSnapshot = physics.getSnapshot();
    currSnapshot = prevSnapshot;
    followCamera.snap(currSnapshot.torsoPos, currSnapshot.yaw);
    phase = 'ready';
    elapsedMs = 0;
    isNewRecord = false;
    if (withSound) {
      sound.playReset();
    }
  };

  const input = new InputController({
    onAnyLegAction: () => {
      sound.unlock();
      if (phase === 'ready') {
        phase = 'playing';
      }
    },
    onReset: () => {
      sound.unlock();
      if (physics.getCurrentCheckpointIndex() === 0 && phase === 'ready') {
        fullRestart(true);
      } else {
        respawnAtCheckpoint(true);
      }
    },
    onFullRestart: () => {
      sound.unlock();
      fullRestart(true);
    },
    onToggleMute: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      hud.updateMuted(muted);
    },
  });
  input.attach(window);

  const hud = new HudView({
    onCheckpointResetClick: () => {
      sound.unlock();
      if (physics.getCurrentCheckpointIndex() === 0 && phase === 'ready') {
        fullRestart(true);
      } else {
        respawnAtCheckpoint(true);
      }
    },
    onFullRestartClick: () => {
      sound.unlock();
      fullRestart(true);
    },
    onMuteToggle: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      hud.updateMuted(muted);
    },
    onVirtualLegPress: (legId: LegId, pressed: boolean) => {
      sound.unlock();
      if (pressed && phase === 'ready') {
        phase = 'playing';
      }
      input.setLegPressed(legId, pressed);
    },
  });
  hud.updateMuted(sound.isMuted());

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    followCamera.resize(window.innerWidth, window.innerHeight);
  });

  const finishY = 7.2;
  let lastTimeMs = performance.now();
  let accumulatorSec = 0;
  let totalTimeSec = 0;
  let fpsSmoothed = 60;

  const targetSkyColor = new THREE.Color();
  const targetFogColor = new THREE.Color();
  const targetHemiSky = new THREE.Color();
  const targetHemiGround = new THREE.Color();

  const frame = (nowMs: number): void => {
    const rawDt = Math.max(0, (nowMs - lastTimeMs) / 1000);
    lastTimeMs = nowMs;
    const frameDt = Math.min(rawDt, PHYSICS_CONFIG.maxFrameDt);
    totalTimeSec += frameDt;
    if (rawDt > 0.0005) {
      fpsSmoothed = fpsSmoothed * 0.92 + Math.min(240, 1 / rawDt) * 0.08;
    }

    if (bumpCooldownSec > 0) {
      bumpCooldownSec = Math.max(0, bumpCooldownSec - frameDt);
    }

    accumulatorSec += frameDt;
    const pressedLegs = input.getPressedLegs();

    while (accumulatorSec >= PHYSICS_CONFIG.fixedDt) {
      prevSnapshot = currSnapshot;
      const stepEvents = physics.step(pressedLegs, input.consumeJump());
      currSnapshot = physics.getSnapshot();

      if (phase === 'playing') {
        elapsedMs += PHYSICS_CONFIG.fixedDt * 1000;
      }

      if (stepEvents.jumped) {
        sound.playJumpBoing();
      }
      if (stepEvents.liftedLegs.length > 0) {
        sound.playStepLift();
      }
      for (const landed of stepEvents.landedLegs) {
        if (landed.impactSpeed > 0.55) {
          sound.playFootLand(landed.impactSpeed);
        }
      }
      if (stepEvents.torsoBumpedObstacle && bumpCooldownSec <= 0) {
        sound.playStumbleBump();
        bumpCooldownSec = 0.45;
      }
      if (stepEvents.trampolineBounced) {
        sound.playTrampolineBoing();
      }
      if (stepEvents.reachedCheckpoint !== null) {
        sound.playCheckpointChime();
        const zone = getZoneForZ(currSnapshot.torsoPos.z);
        hud.showCheckpointToast(stepEvents.reachedCheckpoint, zone.georgianName);
      }

      // Respawn at last reached checkpoint if fallen off bridge/canyon
      if (physics.shouldRespawnFallen(currSnapshot.torsoPos)) {
        respawnAtCheckpoint(false);
        accumulatorSec = 0;
        break;
      }

      // Finish detection at the Mothership Trophy Feast
      if (phase === 'playing') {
        const dx = currSnapshot.torsoPos.x;
        const dy = currSnapshot.torsoPos.y - (finishY + 0.9);
        const dz = currSnapshot.torsoPos.z - COURSE_CONFIG.finishZ;
        const distToTrophy = Math.hypot(dx, dy * 0.5, dz);
        if (
          distToTrophy <= COURSE_CONFIG.finishRadius ||
          currSnapshot.torsoPos.z <= COURSE_CONFIG.finishZ + 0.75
        ) {
          phase = 'finished';
          if (bestTimeMs === null || elapsedMs < bestTimeMs) {
            bestTimeMs = elapsedMs;
            saveBestTimeMs(bestTimeMs);
            isNewRecord = true;
          }
          sound.playFinishFanfare();
        }
      }

      accumulatorSec -= PHYSICS_CONFIG.fixedDt;
    }

    const alpha = accumulatorSec / PHYSICS_CONFIG.fixedDt;
    const renderSnapshot = interpolateSnapshot(prevSnapshot, currSnapshot, alpha);
    const activeZone = getZoneForZ(renderSnapshot.torsoPos.z);
    const blend = getZoneBlendPair(renderSnapshot.torsoPos.z);

    // Smoothly blend sky, fog, and lighting across zone border corridors (no abrupt jumps!)
    const colorA = new THREE.Color(blend.a.skyColor);
    const colorB = new THREE.Color(blend.b.skyColor);
    targetSkyColor.copy(colorA).lerp(colorB, blend.t);

    const fogA = new THREE.Color(blend.a.fogColor);
    const fogB = new THREE.Color(blend.b.fogColor);
    targetFogColor.copy(fogA).lerp(fogB, blend.t);

    const hemiSkyA = new THREE.Color(blend.a.ambientSky);
    const hemiSkyB = new THREE.Color(blend.b.ambientSky);
    targetHemiSky.copy(hemiSkyA).lerp(hemiSkyB, blend.t);

    const hemiGndA = new THREE.Color(blend.a.ambientGround);
    const hemiGndB = new THREE.Color(blend.b.ambientGround);
    targetHemiGround.copy(hemiGndA).lerp(hemiGndB, blend.t);

    const targetFogNear = blend.a.fogNear + (blend.b.fogNear - blend.a.fogNear) * blend.t;
    const targetFogFar = blend.a.fogFar + (blend.b.fogFar - blend.a.fogFar) * blend.t;
    const targetSun = blend.a.sunIntensity + (blend.b.sunIntensity - blend.a.sunIntensity) * blend.t;

    const themeAlpha = Math.min(1, frameDt * 4.5);
    bgColor.lerp(targetSkyColor, themeAlpha);
    fogColor.lerp(targetFogColor, themeAlpha);
    sceneFog.color.copy(fogColor);
    sceneFog.near += (targetFogNear - sceneFog.near) * themeAlpha;
    sceneFog.far += (targetFogFar - sceneFog.far) * themeAlpha;
    hemiLight.color.lerp(targetHemiSky, themeAlpha);
    hemiLight.groundColor.lerp(targetHemiGround, themeAlpha);
    sunLight.intensity += (targetSun - sunLight.intensity) * themeAlpha;

    quadrupedVisuals.update(renderSnapshot, frameDt);
    courseVisuals.update(
      totalTimeSec,
      renderSnapshot.torsoPos.z,
      physics.getDynamicObstacleTransforms(),
      physics.getCurrentCheckpointIndex(),
    );
    followCamera.update(renderSnapshot.torsoPos, renderSnapshot.yaw, frameDt);

    sunLight.position.set(
      renderSnapshot.torsoPos.x + 14,
      renderSnapshot.torsoPos.y + 24,
      renderSnapshot.torsoPos.z + 10,
    );
    sunLight.target.position.set(
      renderSnapshot.torsoPos.x,
      renderSnapshot.torsoPos.y,
      renderSnapshot.torsoPos.z - 5,
    );
    sunLight.target.updateMatrixWorld();

    rimLight.position.set(
      renderSnapshot.torsoPos.x - 10,
      renderSnapshot.torsoPos.y + 10,
      renderSnapshot.torsoPos.z - 18,
    );
    rimLight.target.position.set(
      renderSnapshot.torsoPos.x,
      renderSnapshot.torsoPos.y,
      renderSnapshot.torsoPos.z,
    );
    rimLight.target.updateMatrixWorld();

    const distanceMeters = computeCourseDistanceMeters(renderSnapshot.torsoPos.z);
    hud.update({
      distanceMeters,
      zoneName: activeZone.georgianName,
      checkpointIndex: physics.getCurrentCheckpointIndex(),
      elapsedMs,
      bestTimeMs,
      phase,
      isNewRecord,
      onSlimePuddle: renderSnapshot.onSlimePuddle,
      inWindZone: renderSnapshot.inWindZone,
      legs: renderSnapshot.legs,
    });

    (window as unknown as Record<string, unknown>).__GAME_DEBUG__ = {
      phase,
      zoneId: activeZone.id,
      checkpointIndex: physics.getCurrentCheckpointIndex(),
      distanceMeters,
      elapsedMs,
      bestTimeMs,
      fps: Math.round(fpsSmoothed),
      snapshot: renderSnapshot,
    };

    renderer.render(scene, followCamera.camera);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();
