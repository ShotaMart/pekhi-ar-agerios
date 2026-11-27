import * as THREE from 'three';
import { COURSE_DATA, getChunkIndexForZ, getSupportHeightAt } from '../course/courseLayout';
import type { ObstacleTransform } from '../physics/QuadrupedPhysics';
import type { DeckSpec, ZoneId } from '../types/game';
import { buildAmbientEffects } from './AmbientEffects';
import type { MaterialBank } from './ProceduralMaterials';

export interface CourseVisualHandle {
  group: THREE.Group;
  update(timeSec: number, playerZ: number, dynamicTransforms: ObstacleTransform[], currentCp: number): void;
  dispose(): void;
}

function createCactusMesh(mat: THREE.Material, flowerMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.8, 10), mat);
  trunk.position.y = 1.4;
  g.add(trunk);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat);
  top.position.y = 2.8;
  g.add(top);
  const flower = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), flowerMat);
  flower.position.y = 3.14;
  g.add(flower);

  for (const [side, armY] of [
    [-1, 1.4],
    [1, 1.85],
  ] as const) {
    const horiz = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.75, 8), mat);
    horiz.rotation.z = Math.PI / 2;
    horiz.position.set(side * 0.48, armY, 0);
    g.add(horiz);
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8), mat);
    vert.position.set(side * 0.82, armY + 0.45, 0);
    g.add(vert);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat);
    tip.position.set(side * 0.82, armY + 0.9, 0);
    g.add(tip);
  }
  return g;
}

function createToyCarMesh(bodyColor: string): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: 0.15 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#1c2128', roughness: 0.8 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.5), bodyMat);
  chassis.position.y = 0.42;
  car.add(chassis);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 1.3), cabinMat);
  cabin.position.set(0, 0.86, 0.15);
  car.add(cabin);
  for (const [wx, wz] of [
    [-0.72, -0.75],
    [0.72, -0.75],
    [-0.72, 0.75],
    [0.72, 0.75],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 10), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.26, wz);
    car.add(wheel);
  }
  return car;
}

/**
 * Builds the richly decorated 1,550m 4-biome obstacle course with non-repeating
 * sector themes, multi-colored glowing obstacles, painted walls/murals, and
 * physical architectural transitions connecting all 4 zones seamlessly.
 */
export function createCourseVisuals(scene: THREE.Scene, materials: MaterialBank): CourseVisualHandle {
  const root = new THREE.Group();
  scene.add(root);

  const chunks = new Map<number, THREE.Group>();
  const getChunk = (z: number): THREE.Group => {
    const idx = getChunkIndexForZ(z);
    let g = chunks.get(idx);
    if (!g) {
      g = new THREE.Group();
      root.add(g);
      chunks.set(idx, g);
    }
    return g;
  };

  const selectDeckMaterial = (d: DeckSpec, centerZ: number): THREE.Material => {
    if (d.conveyorSpeedZ) {
      return d.conveyorSpeedZ < 0 ? materials.conveyorFwdMat : materials.conveyorBackMat;
    }
    if (d.material === 'metal') {
      if (centerZ > -90) return materials.labFloors[0];
      if (centerZ > -185) return materials.labFloors[1];
      if (centerZ > -280) return materials.labFloors[2];
      return materials.labFloors[3];
    }
    if (d.material === 'dirt') {
      if (centerZ > -515) return materials.canyonDirts[0];
      if (centerZ > -650) return materials.canyonDirts[1];
      return materials.canyonDirts[2];
    }
    if (d.material === 'wood') {
      return centerZ < -600 ? materials.woodPaintedMat : materials.woodPlankMat;
    }
    if (d.material === 'asphalt') {
      return centerZ < -1050 ? materials.asphaltAlienMat : materials.asphaltCleanMat;
    }
    if (centerZ > -1325) return materials.alienDecks[0];
    if (centerZ > -1440) return materials.alienDecks[1];
    return materials.alienDecks[2];
  };

  const railMaterials: Record<ZoneId, THREE.Material> = {
    lab: materials.hazardMat,
    canyon: materials.woodPaintedMat,
    bridge: materials.bridgeCurbMat,
    mothership: new THREE.MeshStandardMaterial({
      color: '#b94cff',
      emissive: '#6e1cb3',
      emissiveIntensity: 0.72,
      roughness: 0.25,
    }),
  };

  // 1. Decks & Curbs
  for (const d of COURSE_DATA.decks) {
    const dz = d.zStart - d.zEnd;
    const dy = d.yEnd - d.yStart;
    const slopeLen = Math.hypot(dz, dy);
    const pitch = Math.atan2(dy, dz);
    const centerZ = (d.zStart + d.zEnd) * 0.5;
    const centerY = (d.yStart + d.yEnd) * 0.5 - d.thickness * 0.5;
    const chunk = getChunk(centerZ);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(d.width, d.thickness, slopeLen),
      selectDeckMaterial(d, centerZ),
    );
    mesh.position.set(d.x, centerY, centerZ);
    mesh.rotation.x = pitch;
    mesh.receiveShadow = true;
    mesh.castShadow = d.zone !== 'lab';
    chunk.add(mesh);

    if (d.hasGuardRails) {
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.36, slopeLen),
          railMaterials[d.zone],
        );
        curb.position.set(
          d.x + side * (d.width * 0.5 + 0.13),
          centerY + d.thickness * 0.5 + 0.18,
          centerZ,
        );
        curb.rotation.x = pitch;
        curb.castShadow = true;
        curb.receiveShadow = true;
        chunk.add(curb);
      }
    }
  }

  // 2. Multi-colored glowing hurdles (each hurdle gets a vibrant distinct glow color!)
  const hurdleGlowColors = ['#ff2e6e', '#29ff88', '#00e5ff', '#ffaa1d', '#d14cff'];
  const postMat = new THREE.MeshStandardMaterial({ color: '#cfd8e3', roughness: 0.32, metalness: 0.65 });

  COURSE_DATA.hurdles.forEach((h, idx) => {
    const chunk = getChunk(h.z);
    let mat: THREE.Material;
    if (h.style === 'hazard' && idx % 2 === 0) {
      mat = materials.hazardMat;
    } else if (h.style === 'wood') {
      mat = materials.woodPaintedMat;
    } else {
      const col = hurdleGlowColors[idx % hurdleGlowColors.length];
      mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      });
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(h.barRadius, h.barRadius, h.width, 16), mat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(h.x, h.y + h.barHeight, h.z);
    bar.castShadow = true;
    chunk.add(bar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.44, 12), postMat);
      post.position.set(h.x + side * (h.width * 0.5 - 0.06), h.y + 0.22, h.z);
      post.castShadow = true;
      chunk.add(post);
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 12), postMat);
      flange.position.set(h.x + side * (h.width * 0.5 - 0.06), h.y + 0.03, h.z);
      chunk.add(flange);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 8),
        new THREE.MeshBasicMaterial({ color: hurdleGlowColors[idx % hurdleGlowColors.length] }),
      );
      cap.position.set(h.x + side * (h.width * 0.5 - 0.06), h.y + 0.46, h.z);
      chunk.add(cap);
    }
  });

  // 3. Dynamic Obstacles
  const dynamicMeshes = new Map<string, THREE.Object3D>();
  const hubMat = new THREE.MeshStandardMaterial({ color: '#394554', roughness: 0.4, metalness: 0.55 });
  const sweeperGlowColors = ['#ff3b30', '#00e5ff', '#a855f7', '#29e865', '#ff9f1c'];

  COURSE_DATA.sweepers.forEach((sw, idx) => {
    const chunk = getChunk(sw.z);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.44, 16), hubMat);
    hub.position.set(sw.x, sw.y + 0.22, sw.z);
    chunk.add(hub);

    const armGroup = new THREE.Group();
    armGroup.position.set(sw.x, sw.y + sw.heightOffset, sw.z);
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(sw.armRadius, sw.armRadius, sw.armLength * 2, 16),
      idx % 2 === 0
        ? materials.sweeperMat
        : new THREE.MeshStandardMaterial({
            color: sweeperGlowColors[idx % sweeperGlowColors.length],
            emissive: sweeperGlowColors[idx % sweeperGlowColors.length],
            emissiveIntensity: 0.45,
            roughness: 0.3,
          }),
    );
    bar.rotation.z = Math.PI / 2;
    bar.castShadow = true;
    armGroup.add(bar);
    chunk.add(armGroup);
    dynamicMeshes.set(sw.id, armGroup);
  });

  for (const ss of COURSE_DATA.seesaws) {
    const chunk = getChunk(ss.z);
    const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.42, 1.2, 12), hubMat);
    fulcrum.rotation.z = Math.PI / 2;
    fulcrum.position.set(ss.x, ss.y - ss.thickness - 0.18, ss.z);
    chunk.add(fulcrum);

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(ss.width, ss.thickness, ss.length),
      materials.woodPaintedMat,
    );
    plank.position.set(ss.x, ss.y - ss.thickness * 0.5, ss.z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    chunk.add(plank);
    dynamicMeshes.set(ss.id, plank);
  }

  const ropeMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.35, metalness: 0.5 });
  const pendulumRopes: Array<{ rope: THREE.Mesh; pivot: THREE.Vector3; id: string }> = [];
  const ballColors = ['#e8342a', '#ffb703', '#8338ec', '#06d6a0'];

  COURSE_DATA.pendulums.forEach((p, idx) => {
    const chunk = getChunk(p.z);
    const pivot = new THREE.Vector3(p.x, p.y + p.pivotHeight, p.z);
    const archBar = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 0.28), hubMat);
    archBar.position.copy(pivot);
    chunk.add(archBar);

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, p.pivotHeight + 0.3, 0.28),
        hubMat,
      );
      leg.position.set(p.x + side * 3.9, p.y + p.pivotHeight * 0.5, p.z);
      leg.castShadow = true;
      chunk.add(leg);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8),
        new THREE.MeshBasicMaterial({ color: ballColors[idx % ballColors.length] }),
      );
      beacon.position.set(p.x + side * 3.9, p.y + p.pivotHeight + 0.2, p.z);
      chunk.add(beacon);
    }

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(p.ballRadius, 18, 14),
      new THREE.MeshPhysicalMaterial({
        color: ballColors[idx % ballColors.length],
        emissive: ballColors[idx % ballColors.length],
        emissiveIntensity: 0.26,
        roughness: 0.20,
        metalness: 0.35,
        clearcoat: 0.85,
      }),
    );
    const ballBelt = new THREE.Mesh(
      new THREE.TorusGeometry(p.ballRadius * 1.02, 0.055, 8, 20),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    ball.add(ballBelt);
    ball.castShadow = true;
    chunk.add(ball);
    dynamicMeshes.set(p.id, ball);

    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, p.ropeLength, 8), ropeMat);
    chunk.add(rope);
    pendulumRopes.push({ rope, pivot, id: p.id });
  });

  for (const mp of COURSE_DATA.movingPlatforms) {
    const chunk = getChunk(mp.z);
    const mat =
      mp.material === 'wood'
        ? materials.woodPaintedMat
        : mp.material === 'alien'
          ? materials.alienDecks[1]
          : materials.labFloors[2];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(mp.width, mp.thickness, mp.length), mat);
    mesh.position.set(mp.x, mp.y - mp.thickness * 0.5, mp.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chunk.add(mesh);
    dynamicMeshes.set(mp.id, mesh);
  }

  const turntableMat = new THREE.MeshStandardMaterial({ color: '#46586e', roughness: 0.35, metalness: 0.4 });
  const turntableRimMat = new THREE.MeshBasicMaterial({ color: '#ffcb38' });
  for (const tt of COURSE_DATA.turntables) {
    const chunk = getChunk(tt.z);
    const discGroup = new THREE.Group();
    discGroup.position.set(tt.x, tt.y - tt.thickness * 0.5, tt.z);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(tt.radius, tt.radius, tt.thickness, 32),
      turntableMat,
    );
    disc.receiveShadow = true;
    discGroup.add(disc);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(tt.radius * 1.85, 0.03, 0.34), turntableRimMat);
    stripe.position.y = tt.thickness * 0.5 + 0.015;
    discGroup.add(stripe);
    chunk.add(discGroup);
    dynamicMeshes.set(tt.id, discGroup);
  }

  // 4. Bouncy Jelly Trampolines & Purple Slime Puddles
  const trampMats: THREE.MeshPhysicalMaterial[] = [];
  const trampRingMat = new THREE.MeshBasicMaterial({ color: '#d6ffb3' });
  for (const tr of COURSE_DATA.trampolines) {
    const chunk = getChunk(tr.z);
    const padMat = new THREE.MeshPhysicalMaterial({
      color: '#2be336',
      emissive: '#14821a',
      emissiveIntensity: 0.45,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    trampMats.push(padMat);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(tr.radius * 0.94, tr.radius * 1.06, 0.28, 28),
      padMat,
    );
    pad.position.set(tr.x, tr.y + 0.12, tr.z);
    chunk.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(tr.radius * 0.62, 0.06, 8, 28), trampRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(tr.x, tr.y + 0.27, tr.z);
    chunk.add(ring);
  }

  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: '#aa2eff',
    emissive: '#581296',
    emissiveIntensity: 0.45,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  for (const pu of COURSE_DATA.puddles) {
    const chunk = getChunk(pu.z);
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 24), puddleMat);
    puddle.scale.set(pu.radiusX, 1, pu.radiusZ);
    puddle.position.set(pu.x, pu.y + 0.018, pu.z);
    chunk.add(puddle);
    for (let k = 0; k < 5; k++) {
      const ang = k * 1.25 + pu.z;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), puddleMat);
      drop.scale.set(1.2, 0.35, 1.2);
      drop.position.set(
        pu.x + Math.cos(ang) * (pu.radiusX + 0.28),
        pu.y + 0.02,
        pu.z + Math.sin(ang) * (pu.radiusZ + 0.22),
      );
      chunk.add(drop);
    }
  }

  // Wind streaks
  const windStreaks: THREE.Mesh[] = [];
  const windMat = new THREE.MeshBasicMaterial({ color: '#e8faff', transparent: true, opacity: 0.55 });
  for (const wz of COURSE_DATA.windZones) {
    const chunk = getChunk((wz.zStart + wz.zEnd) * 0.5);
    for (let i = 0; i < 6; i++) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.08), windMat);
      streak.position.set(0, wz.y + 0.7 + (i % 3) * 0.55, wz.zStart - i * 4.2);
      streak.userData.dir = Math.sign(wz.forceX);
      streak.userData.phase = i * 0.9;
      chunk.add(streak);
      windStreaks.push(streak);
    }
  }

  // 5. Holographic Checkpoint Gates (dissolve cleanly once reached)
  const checkpointGates = new Map<number, { holo: THREE.Mesh }>();
  for (const cp of COURSE_DATA.checkpoints) {
    if (cp.index === 0) continue;
    const chunk = getChunk(cp.z);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.45, metalness: 0.5 });
    const holoMat = new THREE.MeshBasicMaterial({
      map: materials.checkpointHoloTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const side of [-1, 1]) {
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.45, 10), frameMat);
      emitter.position.set(cp.x + side * 2.5, cp.y + 0.22, cp.z);
      chunk.add(emitter);
    }
    const holo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.6), holoMat);
    holo.position.set(cp.x, cp.y + 1.55, cp.z);
    chunk.add(holo);
    checkpointGates.set(cp.index, { holo });
  }

  // ============================================================================
  // 6. NON-REPEATING BAY-BY-BAY SCENERY & SEAMLESS ARCHITECTURAL TRANSITIONS
  // ============================================================================
  const spinFans: THREE.Group[] = [];
  const animatedRings: THREE.Mesh[] = [];

  const vatMats = [
    new THREE.MeshPhysicalMaterial({ color: '#2eff8c', emissive: '#11bd5a', emissiveIntensity: 0.65, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.8 }),
    new THREE.MeshPhysicalMaterial({ color: '#18e0ff', emissive: '#089dc7', emissiveIntensity: 0.65, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.8 }),
    new THREE.MeshPhysicalMaterial({ color: '#c4ff2e', emissive: '#88bf11', emissiveIntensity: 0.65, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.8 }),
    new THREE.MeshPhysicalMaterial({ color: '#ff52d9', emissive: '#b5179e', emissiveIntensity: 0.65, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.8 }),
  ];
  const pipeColors = [
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.35 }),
  ];
  const crateMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
  const barrelBlueMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.45 });
  const vatCapMat = new THREE.MeshStandardMaterial({ color: '#3b4a5c', roughness: 0.4, metalness: 0.55 });
  const consoleBodyMat = new THREE.MeshStandardMaterial({ color: '#d0dae5', roughness: 0.45 });
  const mainframeMat = new THREE.MeshStandardMaterial({ color: '#37475a', roughness: 0.45 });
  const ledColors = ['#ff3b30', '#ffcc00', '#34c759', '#00c7be'];
  const fanPalette = ['#ff595e', '#ffca3a', '#4cc9f0', '#8ac926'];

  // ZONE 1: Diverse unique Lab Bays (every 20m bay uses different wall texture, ceiling form, & props!)
  for (let bay = 0; bay < 19; bay++) {
    const zStart = -bay * 20;
    const zMid = zStart - 10;
    const chunk = getChunk(zMid);
    const wallMat = materials.labWalls[bay % materials.labWalls.length];
    const bayNeonColor = ledColors[bay % ledColors.length];
    const bayNeonMat = new THREE.MeshBasicMaterial({ color: bayNeonColor });

    // Varied ceiling/wall silhouette (alternating arches, sloped gantry trusses, octagon vaults)
    if (bay % 3 === 0) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.40, 10, 26, Math.PI), wallMat);
      arch.position.set(0, 0, zStart);
      chunk.add(arch);
    } else if (bay % 3 === 1) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.7, 0.9), vatCapMat);
      beam.position.set(0, 6.2, zStart);
      chunk.add(beam);
      const beamLight = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.14, 0.3), bayNeonMat);
      beamLight.position.set(0, 5.8, zStart);
      chunk.add(beamLight);
    } else {
      const neonArch = new THREE.Mesh(
        new THREE.TorusGeometry(6.4, 0.18, 8, 24, Math.PI),
        bayNeonMat,
      );
      neonArch.position.set(0, 0, zStart);
      chunk.add(neonArch);
    }

    const ceilingPanel = new THREE.Mesh(
      new THREE.BoxGeometry(bay % 2 === 0 ? 3.2 : 1.6, 0.18, 12.0),
      materials.labLightPanelMat,
    );
    ceilingPanel.position.set(0, 6.5, zMid);
    chunk.add(ceilingPanel);

    // Side walls with varied painted posters, bracketed pipes, glowing skirting tubes, & windows
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.2, 20.0), wallMat);
      wall.position.set(side * 6.8, 3.3, zMid);
      wall.receiveShadow = true;
      chunk.add(wall);

      // Glowing lower wall light tube (distinct color per bay!)
      const skirtTube = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 19.6), bayNeonMat);
      skirtTube.position.set(side * 6.46, 0.48, zMid);
      chunk.add(skirtTube);

      // Continuous overhead wall pipe with metallic collar brackets
      const pipeY = 3.8 + ((bay % 3) - 1) * 0.42;
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 20.0, 10),
        pipeColors[(bay + (side > 0 ? 1 : 0)) % pipeColors.length],
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * 6.32, pipeY, zMid);
      chunk.add(pipe);

      for (const bz of [zStart - 2, zMid, zStart - 18]) {
        const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.28, 10), vatCapMat);
        bracket.rotation.x = Math.PI / 2;
        bracket.position.set(side * 6.32, pipeY, bz);
        chunk.add(bracket);
      }

      // Alternate between painted posters and glowing cyan observation windows
      if (bay % 2 === 0) {
        const poster = new THREE.Mesh(
          new THREE.PlaneGeometry(2.7, 1.65),
          materials.posters[(bay + (side > 0 ? 1 : 0)) % 3],
        );
        poster.position.set(side * 6.42, 3.0, zMid);
        poster.rotation.y = -side * (Math.PI / 2);
        chunk.add(poster);
      } else {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, 3.8), vatCapMat);
        winFrame.position.set(side * 6.44, 3.0, zMid);
        chunk.add(winFrame);
        const winGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 1.45),
          vatMats[(bay + (side > 0 ? 2 : 0)) % vatMats.length],
        );
        winGlass.position.set(side * 6.31, 3.0, zMid);
        winGlass.rotation.y = -side * (Math.PI / 2);
        chunk.add(winGlass);
      }
    }

    // Unique Bay Props (6 distinct configurations!)
    const kind = bay % 6;
    if (kind === 0) {
      const vatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.48, 16), vatCapMat);
      vatBase.position.set(-5.1, 0.24, zMid);
      chunk.add(vatBase);
      const vatGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.82, 0.82, 3.8, 16),
        vatMats[bay % vatMats.length],
      );
      vatGlass.position.set(-5.1, 2.35, zMid);
      chunk.add(vatGlass);
      const vatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.42, 16), vatCapMat);
      vatTop.position.set(-5.1, 4.4, zMid);
      chunk.add(vatTop);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), crateMat);
      crate.position.set(5.1, 0.65, zMid + 3);
      chunk.add(crate);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 12), barrelMat);
      barrel.position.set(5.0, 0.55, zMid - 2);
      chunk.add(barrel);
    } else if (kind === 1) {
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.3, 0.35), vatCapMat);
        arm.position.set(side * 2.8, 5.2, zMid);
        arm.rotation.z = side * 0.22;
        chunk.add(arm);
        const claw = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), pipeColors[1]);
        claw.position.set(side * 2.55, 4.0, zMid);
        chunk.add(claw);
      }
      const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.85), consoleBodyMat);
      consoleBox.position.set(-4.5, 0.7, zMid);
      consoleBox.rotation.y = 0.45;
      chunk.add(consoleBox);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.56), materials.radarScreenMat);
      screen.position.set(-4.28, 1.05, zMid + 0.44);
      screen.rotation.y = 0.45;
      chunk.add(screen);
    } else if (kind === 2) {
      for (const side of [-1, 1]) {
        const fan = new THREE.Group();
        fan.position.set(side * 2.4, 4.4, zMid);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.85, 0.08),
            new THREE.MeshStandardMaterial({ color: fanPalette[b], roughness: 0.4 }),
          );
          blade.rotation.z = (b * Math.PI) / 2;
          blade.position.set(Math.cos((b * Math.PI) / 2) * 0.45, Math.sin((b * Math.PI) / 2) * 0.45, 0);
          fan.add(blade);
        }
        chunk.add(fan);
        spinFans.push(fan);
      }
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 1.1), mainframeMat);
      rack.position.set(5.3, 1.6, zMid);
      chunk.add(rack);
      for (let r = 0; r < 4; r++) {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.14, 0.18),
          new THREE.MeshBasicMaterial({ color: ledColors[(r + bay) % ledColors.length] }),
        );
        led.position.set(4.62, 1.1 + r * 0.55, zMid + (r % 2 === 0 ? -0.2 : 0.2));
        chunk.add(led);
      }
    } else if (kind === 3) {
      const tipped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), barrelBlueMat);
      tipped.rotation.z = Math.PI / 2;
      tipped.position.set(-4.8, 0.45, zMid);
      chunk.add(tipped);
      const vatGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.75, 3.6, 16),
        vatMats[(bay + 2) % vatMats.length],
      );
      vatGlass.position.set(5.1, 2.0, zMid);
      chunk.add(vatGlass);
    } else if (kind === 4) {
      for (const side of [-1, 1]) {
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.85, 0),
          vatMats[(bay + 1) % vatMats.length],
        );
        crystal.scale.set(0.8, 2.2, 0.8);
        crystal.position.set(side * 5.0, 2.2, zMid);
        chunk.add(crystal);
      }
    } else {
      // Overhead Laser Scanner Gate + Glowing Energy Spheres
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.8, 0.6), mainframeMat);
        pylon.position.set(side * 5.0, 2.4, zMid);
        chunk.add(pylon);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), bayNeonMat);
        orb.position.set(side * 5.0, 5.1, zMid);
        chunk.add(orb);
        animatedRings.push(orb);
      }
    }
  }

  // TRANSITION 1 (-365 to -398m): Armored Bunker Blast Portal built directly into Canyon Cliffs!
  const portalChunk = getChunk(-380);
  const blastFrame = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.95, 8, 20, Math.PI), vatCapMat);
  blastFrame.position.set(0, 0, -379);
  portalChunk.add(blastFrame);
  for (const side of [-1, 1]) {
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.2, 3.4), materials.hazardMat);
    doorLeaf.position.set(side * 5.2, 3.1, -380);
    doorLeaf.rotation.y = side * 0.65;
    portalChunk.add(doorLeaf);
    // Sandstone mountain collar wrapping around the bunker mouth!
    const collarRock = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 8.2, 13, 7), materials.canyonCliffs[0]);
    collarRock.position.set(side * 10.2, 4.0, -383);
    portalChunk.add(collarRock);
  }

  // ZONE 2: Canyon — Sculpted Stratified Mesas, Warm Desert Bed, Cacti, Oasis Pools, Lanterns, Geodes
  const valleyBedMat = new THREE.MeshStandardMaterial({ color: '#9c4c26', roughness: 0.96 });
  for (const bz of [-480, -640]) {
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(180, 260), valleyBedMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, -10.5, bz);
    getChunk(bz).add(bed);
  }

  const flowerMat = new THREE.MeshStandardMaterial({ color: '#ff4f8b', roughness: 0.5 });
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffbd38' });
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#4cb838', roughness: 0.85 });
  const canyonGemMat = new THREE.MeshPhysicalMaterial({
    color: '#1df2d6',
    emissive: '#089c8a',
    emissiveIntensity: 0.55,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const oasisPoolMat = new THREE.MeshPhysicalMaterial({
    color: '#19d4e6',
    emissive: '#08798a',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const pennantColors = ['#ff3b30', '#ffcb05', '#00c7be', '#a855f7', '#4cd964'];

  for (let z = -396; z >= -774; z -= 22) {
    const chunk = getChunk(z);
    const stepIdx = Math.abs(Math.round(z / 22));
    const theme = stepIdx % 5;

    for (const side of [-1, 1]) {
      const cliffMat = materials.canyonCliffs[(stepIdx + (side > 0 ? 1 : 0)) % materials.canyonCliffs.length];
      const h1 = 12 + ((stepIdx * 5 + (side > 0 ? 3 : 0)) % 9);
      const xPos = side * (11.5 + ((stepIdx + (side > 0 ? 2 : 0)) % 3) * 1.4);

      // Sculpted multi-tier tapered Canyon spire (NEVER a flat plain rectangle!)
      const lowerSpire = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 9.8, h1 * 0.72, 7),
        cliffMat,
      );
      lowerSpire.position.set(xPos, h1 * 0.25 - 6.0, z);
      lowerSpire.rotation.y = stepIdx * 0.65 * side;
      chunk.add(lowerSpire);

      const upperMesa = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 5.8, h1 * 0.45, 6),
        materials.canyonCliffs[(stepIdx + 2) % materials.canyonCliffs.length],
      );
      upperMesa.position.set(xPos + side * 0.6, h1 * 0.65 - 4.0, z + (side * 1.2));
      upperMesa.rotation.y = stepIdx * 0.9;
      chunk.add(upperMesa);

      // Varied foreground desert props per stepIdx
      if (theme === 0) {
        const cactus = createCactusMesh(materials.cactusMat, flowerMat);
        cactus.position.set(side * 5.2, 0.1, z - 4);
        cactus.rotation.y = side * 0.6;
        chunk.add(cactus);
      } else if (theme === 1) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), canyonGemMat);
        shard.scale.set(0.75, 2.0, 0.75);
        shard.position.set(side * 5.6, 0.8, z - 5);
        shard.rotation.z = side * -0.25;
        chunk.add(shard);
      } else if (theme === 2) {
        const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 1), shrubMat);
        shrub.scale.set(1.3, 0.72, 1.1);
        shrub.position.set(side * 5.0, 0.3, z - 6);
        chunk.add(shrub);
      } else if (theme === 3) {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), cliffMat);
        boulder.position.set(side * 5.4, 0.5, z - 5);
        chunk.add(boulder);
      } else {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), materials.woodPaintedMat);
        crate.position.set(side * 5.1, 0.5, z - 4);
        crate.rotation.y = side * 0.4;
        chunk.add(crate);
      }
    }

    if (z <= -515 && z >= -650) {
      for (const side of [-1, 1]) {
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.14, 16), oasisPoolMat);
        pool.position.set(side * 6.5, -0.45, z);
        chunk.add(pool);
      }
      if (stepIdx % 2 === 0) {
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.4, 0.45), materials.woodPaintedMat);
          post.position.set(side * 4.1, 2.7, z);
          chunk.add(post);
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lanternMat);
          lantern.position.set(side * 3.7, 4.0, z);
          chunk.add(lantern);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.5, 0.5), materials.woodPaintedMat);
        beam.position.set(0, 5.4, z);
        chunk.add(beam);
      }
    }

    if (z <= -655 && stepIdx % 2 === 0) {
      const rockArch = new THREE.Mesh(
        new THREE.TorusGeometry(7.2, 0.95, 7, 14, Math.PI),
        materials.canyonCliffs[stepIdx % materials.canyonCliffs.length],
      );
      rockArch.position.set(0, 2.2, z);
      chunk.add(rockArch);

      for (let p = -3; p <= 3; p++) {
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.58, 4),
          new THREE.MeshBasicMaterial({ color: pennantColors[Math.abs(p + stepIdx) % pennantColors.length] }),
        );
        flag.rotation.x = Math.PI;
        flag.position.set(p * 1.1, 5.5, z);
        chunk.add(flag);
      }
    }
  }

  // TRANSITION 2 (-765 to -795m): Canyon Cliff Toll Gate & Concrete Bridge Abutment!
  const tollChunk = getChunk(-782);
  const abutment = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.0, 12.0), vatCapMat);
  abutment.position.set(0, 0.0, -782);
  tollChunk.add(abutment);
  const tollArch = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.8, 0.5), materials.posters[3]);
  tollArch.position.set(0, 6.2, -782);
  tollChunk.add(tollArch);

  // ZONE 3: Golden Gate Bridge — Vivid Ocean Water, Orange Truss Rails, Towers, Cables, Cars, Crystals
  const cableMat = new THREE.MeshStandardMaterial({ color: '#d84520', roughness: 0.4, metalness: 0.35 });
  const bayWater = new THREE.Mesh(new THREE.PlaneGeometry(380, 580), materials.bayWaterMat);
  bayWater.rotation.x = -Math.PI / 2;
  bayWater.position.set(0, -14.0, -990);
  getChunk(-990).add(bayWater);

  // Iconic orange bridge side truss girders along deck edges + ocean sailboats
  for (let z = -792; z >= -1188; z -= 18) {
    const chunk = getChunk(z);
    const yBase = z > -900 ? 2.0 : z > -1100 ? 2.6 : 3.8;
    for (const side of [-1, 1]) {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 18.0), materials.bridgeOrangeMat);
      topRail.position.set(side * 4.25, yBase + 1.25, z - 9);
      chunk.add(topRail);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.4, 0.24), materials.bridgeOrangeMat);
      post.position.set(side * 4.25, yBase + 0.6, z);
      chunk.add(post);
    }
    if (Math.abs(Math.round(z / 18)) % 3 === 0) {
      const boatHull = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.9, 5.2),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
      );
      boatHull.position.set(((Math.round(z / 18) % 2 === 0 ? -1 : 1) * 18), -13.6, z);
      boatHull.rotation.y = 0.35;
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 4.4, 3),
        new THREE.MeshBasicMaterial({ color: pennantColors[Math.abs(Math.round(z / 18)) % pennantColors.length] }),
      );
      sail.position.y = 2.6;
      boatHull.add(sail);
      chunk.add(boatHull);
    }
  }

  const pylonZs = [-815, -945, -1075, -1185];
  for (let i = 0; i < pylonZs.length; i++) {
    const pz = pylonZs[i];
    const chunk = getChunk(pz);
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.6, 30, 1.8), materials.bridgeOrangeMat);
      tower.position.set(side * 5.8, 9.5, pz);
      chunk.add(tower);
    }
    for (const cy of [12.5, 18.5, 23.5]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.3, 1.2), materials.bridgeOrangeMat);
      cross.position.set(0, cy, pz);
      chunk.add(cross);
    }
    if (i < pylonZs.length - 1) {
      const nextPz = pylonZs[i + 1];
      const span = Math.abs(pz - nextPz);
      const midZ = (pz + nextPz) * 0.5;
      const spanChunk = getChunk(midZ);
      for (const side of [-1, 1]) {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(side * 5.8, 23.5, pz),
          new THREE.Vector3(side * 5.8, 6.5, midZ),
          new THREE.Vector3(side * 5.8, 23.5, nextPz),
        );
        const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.16, 6, false), cableMat);
        spanChunk.add(cable);
        for (let hz = pz - 18; hz > nextPz + 12; hz -= 18) {
          const t = Math.abs(pz - hz) / span;
          const pt = curve.getPoint(t);
          const wireH = Math.max(1, pt.y - 2.5);
          const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, wireH, 6), cableMat);
          wire.position.set(side * 5.8, 2.5 + wireH * 0.5, hz);
          spanChunk.add(wire);
        }
      }
    }
  }

  const coneMat = new THREE.MeshStandardMaterial({ color: '#ff6d1f', roughness: 0.5 });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: '#c252ff',
    emissive: '#7614c4',
    emissiveIntensity: 0.7,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const carColors = ['#e63946', '#ffb703', '#2ec4b6', '#8338ec'];
  for (let z = -798; z >= -1170; z -= 30) {
    const chunk = getChunk(z);
    const idx = Math.abs(Math.round(z / 30));
    const yBase = z > -900 ? 2.0 : z > -1100 ? 2.6 : 3.8;
    if (z > -1040) {
      if (idx % 2 === 0) {
        const car = createToyCarMesh(carColors[idx % carColors.length]);
        car.position.set((idx % 4 === 0 ? -1 : 1) * 4.8, yBase, z);
        car.rotation.y = 0.2 * (idx % 2 === 0 ? 1 : -1);
        chunk.add(car);
      } else {
        for (const side of [-1, 1]) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 10), coneMat);
          cone.position.set(side * 3.5, yBase + 0.31, z);
          chunk.add(cone);
        }
      }
    } else {
      for (const side of [-1, 1]) {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
        crystal.scale.set(0.8, 1.9, 0.8);
        crystal.position.set(side * 4.2, yBase + 0.8, z);
        chunk.add(crystal);
      }
    }
    if (idx % 4 === 0 && z > -1150) {
      for (const side of [-1, 1]) {
        const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), vatCapMat);
        gPost.position.set(side * 4.2, yBase + 3.1, z - 12);
        chunk.add(gPost);
      }
      const gSign = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.4, 0.25), materials.posters[3]);
      gSign.position.set(0, yBase + 6.0, z - 12);
      chunk.add(gSign);
    }
  }

  // TRANSITION 3 (-1175 to -1210m): Hovering Colossal UFO Saucer Belly, Plasma Thrusters & Tractor Beams!
  const ufoChunk = getChunk(-1198);
  const ufoHullMat = new THREE.MeshStandardMaterial({ color: '#4d4475', roughness: 0.28, metalness: 0.7 });
  const ufoRimGlow = new THREE.MeshBasicMaterial({ color: '#d066ff' });
  const ufoCyanGlow = new THREE.MeshBasicMaterial({ color: '#38f2ff' });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(16, 23, 5.0, 28), ufoHullMat);
  saucer.position.set(0, 16.0, -1202);
  ufoChunk.add(saucer);
  const upperDome = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), ufoHullMat);
  upperDome.position.set(0, 18.2, -1202);
  ufoChunk.add(upperDome);
  const saucerRing = new THREE.Mesh(new THREE.TorusGeometry(20, 0.65, 8, 36), ufoRimGlow);
  saucerRing.rotation.x = Math.PI / 2;
  saucerRing.position.set(0, 14.0, -1202);
  ufoChunk.add(saucerRing);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(13, 0.45, 8, 28), ufoCyanGlow);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.set(0, 13.6, -1202);
  ufoChunk.add(innerRing);

  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.45, 8, 20), ufoRimGlow);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 12.5, 13.5, -1198);
    ufoChunk.add(engine);
    const sideBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 3.8, 13.0, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: '#be66ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
    );
    sideBeam.position.set(side * 12.5, 7.0, -1198);
    ufoChunk.add(sideBeam);
  }
  const tractorBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 9.8, 11.5, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#be66ff',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  tractorBeam.position.set(0, 9.5, -1196);
  ufoChunk.add(tractorBeam);

  // ZONE 4: Mothership — Varied Bio-Pods, Rotating Holo Crystals, Plasma Coils, Side Walls & Lights
  const ringNeonColors = [
    new THREE.MeshBasicMaterial({ color: '#d075ff' }),
    new THREE.MeshBasicMaterial({ color: '#26f0ff' }),
    new THREE.MeshBasicMaterial({ color: '#ffd23f' }),
  ];
  const podGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#2be6ff',
    emissive: '#0c7fb5',
    emissiveIntensity: 0.65,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#c46bff',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  for (let z = -1206; z >= -1542; z -= 24) {
    const chunk = getChunk(z);
    const sector = z > -1325 ? 0 : z > -1440 ? 1 : 2;
    const baseH = sector === 2 ? 6.6 : 5.2;
    const idx = Math.abs(Math.round(z / 24));
    const secNeonMat = ringNeonColors[(sector + idx) % 3];

    const rib = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.36, 8, 24, Math.PI), materials.alienWallMat);
    rib.position.set(0, baseH, z);
    chunk.add(rib);

    const neon = new THREE.Mesh(
      new THREE.TorusGeometry(6.4, 0.15, 8, 28, Math.PI),
      secNeonMat,
    );
    neon.position.set(0, baseH, z);
    chunk.add(neon);

    // Enclosing alien bulkhead side walls & curved hull panels so Zone 4 feels inside a colossal UFO!
    const alienHullMat = materials.labWalls[(sector + idx + 2) % materials.labWalls.length];
    for (const side of [-1, 1]) {
      const hullWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.6, 24.0), materials.alienWallMat);
      hullWall.position.set(side * 7.2, baseH + 3.4, z - 12);
      chunk.add(hullWall);

      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 23.6), secNeonMat);
      glowStrip.position.set(side * 6.84, baseH + 4.0, z - 12);
      chunk.add(glowStrip);

      const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 5.4), alienHullMat);
      viewport.position.set(side * 6.86, baseH + 2.2, z - 12);
      chunk.add(viewport);
    }

    for (const side of [-1, 1]) {
      const floorTube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 23.0), secNeonMat);
      floorTube.position.set(side * 4.4, baseH + 0.1, z - 12);
      chunk.add(floorTube);

      if (idx % 4 === 0) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 3.0, 12), podGlassMat);
        pod.position.set(side * 5.2, baseH + 1.5, z - 8);
        chunk.add(pod);
      } else if (idx % 4 === 1) {
        const holoCube = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.82, 0),
          ringNeonColors[(sector + idx + 1) % 3],
        );
        holoCube.position.set(side * 5.1, baseH + 2.0, z - 8);
        chunk.add(holoCube);
        animatedRings.push(holoCube);
      } else if (idx % 4 === 2) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.16, 8, 18), secNeonMat);
        coil.position.set(side * 5.2, baseH + 2.4, z - 8);
        chunk.add(coil);
        animatedRings.push(coil);
      } else {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.2, 6), crystalMat);
        spire.position.set(side * 5.2, baseH + 1.6, z - 8);
        chunk.add(spire);
      }

      if (idx % 2 === 1) {
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), materials.posters[4]);
        banner.position.set(side * 5.8, baseH + 2.6, z);
        banner.rotation.y = -side * (Math.PI / 2);
        chunk.add(banner);
      }
    }
  }

  // Finish Trophy Arch & Giant Golden Gelatin Feast
  const fin = COURSE_DATA.finish;
  const finishChunk = getChunk(fin.z);
  const finishGroup = new THREE.Group();
  finishGroup.position.set(fin.x, fin.y, fin.z);

  const goldMat = new THREE.MeshStandardMaterial({ color: '#ffd547', roughness: 0.25, metalness: 0.45 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 4.6, 14), goldMat);
    pillar.position.set(side * 3.6, 2.3, 0);
    finishGroup.add(pillar);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 12, 16, 1, true), beamMat);
    beam.position.set(side * 5.5, 6.0, -3.0);
    finishGroup.add(beam);
  }
  const checkerBanner = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.95, 0.18), materials.checkerMat);
  checkerBanner.position.set(0, 4.3, 0);
  finishGroup.add(checkerBanner);

  const trophyBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.25, 0.65, 24),
    new THREE.MeshStandardMaterial({ color: '#e63b2e', roughness: 0.3 }),
  );
  trophyBowl.position.set(0, 0.32, 0);
  finishGroup.add(trophyBowl);

  const giantJelloTrophy = new THREE.Mesh(
    new THREE.SphereGeometry(0.84, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: '#ffe04d',
      emissive: '#c48600',
      emissiveIntensity: 0.35,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.90,
    }),
  );
  giantJelloTrophy.position.set(0, 1.0, 0);
  giantJelloTrophy.scale.set(1.12, 0.88, 1.12);
  finishGroup.add(giantJelloTrophy);
  finishChunk.add(finishGroup);

  // 7. Rich Non-Repeating Patrolling UFOs, Mini-Slimes, Fireflies, Waterfalls & Dynamic Glow Lights
  const ambientEffects = buildAmbientEffects(scene, getChunk, (z) => getSupportHeightAt(0, z) ?? 0);

  const tmpVec = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const UP_AXIS = new THREE.Vector3(0, 1, 0);

  return {
    group: root,
    update(timeSec: number, playerZ: number, dynamicTransforms: ObstacleTransform[], currentCp: number) {
      const playerChunk = getChunkIndexForZ(playerZ);
      for (const [idx, group] of chunks) {
        group.visible = Math.abs(idx - playerChunk) <= 2;
      }

      ambientEffects.update(timeSec, playerZ);

      for (const tr of dynamicTransforms) {
        const obj = dynamicMeshes.get(tr.id);
        if (obj) {
          obj.position.set(tr.pos.x, tr.pos.y, tr.pos.z);
          obj.quaternion.set(tr.rot.x, tr.rot.y, tr.rot.z, tr.rot.w);
        }
      }

      for (const pr of pendulumRopes) {
        const ball = dynamicMeshes.get(pr.id);
        if (!ball) continue;
        tmpDir.subVectors(ball.position, pr.pivot);
        if (tmpDir.lengthSq() > 0.01) {
          tmpVec.addVectors(pr.pivot, ball.position).multiplyScalar(0.5);
          pr.rope.position.copy(tmpVec);
          tmpDir.normalize();
          pr.rope.quaternion.setFromUnitVectors(UP_AXIS, tmpDir);
        }
      }

      for (const fan of spinFans) {
        fan.rotation.z = timeSec * 1.4;
      }
      for (const ring of animatedRings) {
        ring.rotation.y = timeSec * 1.6;
        ring.rotation.x = timeSec * 0.8;
      }

      const trampGlow = 0.40 + 0.25 * Math.sin(timeSec * 5.0);
      for (const m of trampMats) {
        m.emissiveIntensity = trampGlow;
      }

      for (const s of windStreaks) {
        const dir = (s.userData.dir as number) || 1;
        const ph = (s.userData.phase as number) || 0;
        const span = ((timeSec * 6.5 + ph) % 8.0) - 4.0;
        s.position.x = span * dir;
      }

      for (const [idx, gate] of checkpointGates) {
        gate.holo.visible = idx > currentCp;
      }

      giantJelloTrophy.scale.y = 0.88 + Math.sin(timeSec * 4.5) * 0.08;
    },
    dispose() {
      ambientEffects.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
    },
  };
}
