import * as THREE from 'three';
import { COURSE_DATA } from '../course/courseLayout';
import type { ZoneId } from '../types/game';

export interface AmbientEffectsHandle {
  update(timeSec: number, playerZ: number): void;
  dispose(): void;
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface FlyingActor {
  group: THREE.Group;
  origin: THREE.Vector3;
  ampX: number;
  ampY: number;
  ampZ: number;
  speed: number;
  phase: number;
  mode: 'orbit' | 'figure8' | 'patrol' | 'bird';
  rimSpokes?: THREE.Mesh[];
  beam?: THREE.Mesh;
}

interface HoppingCritter {
  group: THREE.Group;
  baseY: number;
  speed: number;
  phase: number;
  squashBias: number;
}

interface FloatingMote {
  mesh: THREE.Mesh;
  base: THREE.Vector3;
  ampY: number;
  ampX: number;
  speed: number;
  phase: number;
}

interface RotatingAccent {
  obj: THREE.Object3D;
  rx: number;
  ry: number;
  rz: number;
}

interface PulsingGlow {
  mat: THREE.MeshBasicMaterial;
  baseOpacity: number;
  amp: number;
  speed: number;
  phase: number;
}

const SLIME_BUDDY_COLORS = ['#2bff88', '#ff52c8', '#ff9f1c', '#bfff2e', '#b55cff', '#2be6ff', '#ff4d6d'];
const UFO_HULL_COLORS = ['#7c5cff', '#ff4d9e', '#1be0ff', '#ffaa1d', '#34d399', '#c026d3'];
const GLOW_PALETTES: Record<ZoneId, string[]> = {
  lab: ['#00f0ff', '#5eff7a', '#ff52d9', '#ffd23f', '#ff6e40'],
  canyon: ['#ffcb38', '#1df2d6', '#ff6347', '#ff6eb4', '#a6ff4d'],
  bridge: ['#ffe066', '#38e8ff', '#ff5e47', '#d066ff', '#ffffff'],
  mothership: ['#d066ff', '#2be6ff', '#ffd23f', '#ff4ecd', '#5cff88'],
};

function createCuteUfo(
  hullColor: string,
  beamColor: string,
  variant: number,
  sharedMaterials: THREE.Material[],
): { group: THREE.Group; beam: THREE.Mesh; spokes: THREE.Mesh[] } {
  const g = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColor,
    roughness: 0.25,
    metalness: 0.55,
  });
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: '#d8fbff',
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });
  const alienMat = new THREE.MeshBasicMaterial({ color: variant % 2 === 0 ? '#5eff6b' : '#26f0ff' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0c1118' });
  const beamMat = new THREE.MeshBasicMaterial({
    color: beamColor,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  sharedMaterials.push(hullMat, domeMat, alienMat, eyeMat, beamMat);

  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(variant % 3 === 0 ? 1.5 : 1.15, 2.35, 0.68, 20),
    hullMat,
  );
  g.add(saucer);

  if (variant % 2 === 1) {
    const haloMat = new THREE.MeshBasicMaterial({ color: beamColor });
    sharedMaterials.push(haloMat);
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.10, 8, 24), haloMat);
    outerHalo.rotation.x = Math.PI / 2;
    g.add(outerHalo);
  }

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  dome.position.y = 0.28;
  g.add(dome);

  // Cute tiny pilot waving inside the UFO glass dome!
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), alienMat);
  pilot.position.y = 0.45;
  g.add(pilot);
  for (const ex of [-0.14, 0.14]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
    eye.position.set(ex, 0.52, -0.32);
    g.add(eye);
  }

  // Glowing rim porthole bulbs
  const spokes: THREE.Mesh[] = [];
  const lightGeo = new THREE.SphereGeometry(0.16, 8, 6);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const bulbMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#ffffff' : beamColor,
    });
    sharedMaterials.push(bulbMat);
    const bulb = new THREE.Mesh(lightGeo, bulbMat);
    bulb.position.set(Math.cos(ang) * 2.05, 0.0, Math.sin(ang) * 2.05);
    g.add(bulb);
    spokes.push(bulb);
  }

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.85, 5.2, 16, 1, true), beamMat);
  beam.position.y = -2.85;
  g.add(beam);

  return { group: g, beam, spokes };
}

function createCuteLabDrone(color: string, sharedMaterials: THREE.Material[]): { group: THREE.Group; beam: THREE.Mesh } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#dbe7f5', roughness: 0.25, metalness: 0.45 });
  const glowMat = new THREE.MeshBasicMaterial({ color });
  const beamMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  sharedMaterials.push(bodyMat, glowMat, beamMat);

  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bodyMat);
  g.add(pod);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMat);
  lens.position.set(0, -0.04, 0.36);
  g.add(lens);

  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 14), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(side * 0.56, 0.24, 0);
    g.add(ring);
  }

  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.6, 14, 1, true), beamMat);
  beam.position.y = -1.95;
  g.add(beam);

  return { group: g, beam };
}

function createMiniSlimeBuddy(color: string, radius: number, sharedMaterials: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const slimeMat = new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.28,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blackMat = new THREE.MeshBasicMaterial({ color: '#0d131a' });
  sharedMaterials.push(slimeMat, whiteMat, blackMat);

  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 12), slimeMat);
  body.scale.set(1.08, 0.92, 1.04);
  body.position.y = radius * 0.85;
  g.add(body);

  for (const ex of [-0.36, 0.36]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.28, 8, 8), whiteMat);
    sclera.position.set(ex * radius, radius * 1.15, radius * 0.72);
    g.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.14, 6, 6), blackMat);
    pupil.position.set(ex * radius, radius * 1.15, radius * 0.94);
    g.add(pupil);
  }
  return g;
}

function createHotAirBalloon(colorA: string, colorB: string, sharedMaterials: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: colorA, roughness: 0.55 });
  const matB = new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.55 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#8f5524', roughness: 0.85 });
  const burnMat = new THREE.MeshBasicMaterial({ color: '#ffbd38' });
  sharedMaterials.push(matA, matB, basketMat, burnMat);

  const envelope = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 12), matA);
  envelope.scale.set(1, 1.25, 1);
  envelope.position.y = 2.4;
  g.add(envelope);

  const band = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.28, 8, 18), matB);
  band.rotation.x = Math.PI / 2;
  band.position.y = 2.3;
  g.add(band);

  const burner = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), burnMat);
  burner.position.y = 0.3;
  g.add(burner);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.95), basketMat);
  basket.position.y = -0.65;
  g.add(basket);
  return g;
}

function createSaturnHolo(colorRing: string, colorCore: string, sharedMaterials: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: colorCore,
    emissive: colorCore,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    clearcoat: 1.0,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorRing,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  sharedMaterials.push(coreMat, ringMat);

  const planet = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), coreMat);
  g.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.25, 28), ringMat);
  ring.rotation.x = Math.PI * 0.42;
  ring.rotation.y = 0.28;
  g.add(ring);
  return g;
}

/**
 * Adds rich non-repeating animated ambiance across all 1,550m:
 * patrolling UFOs with tiny waving alien pilots, hovering Lab scanner drones,
 * bouncing escaped mini-slimes, hot-air balloons, waterfalls, spinning planetariums,
 * volumetric light beams, twinkling fireflies, and 2 moving dynamic colored PointLights.
 */
export function buildAmbientEffects(
  scene: THREE.Scene,
  getChunk: (z: number) => THREE.Group,
  getDeckBaseY: (z: number) => number,
): AmbientEffectsHandle {
  const flyingActors: FlyingActor[] = [];
  const hoppingCritters: HoppingCritter[] = [];
  const floatingMotes: FloatingMote[] = [];
  const rotatingAccents: RotatingAccent[] = [];
  const pulsingGlows: PulsingGlow[] = [];
  const trackedMaterials: THREE.Material[] = [];

  // Two pooled dynamic colored PointLights hovering smoothly near the player
  const leadLightA = new THREE.PointLight('#00e5ff', 3.4, 24, 1.4);
  const leadLightB = new THREE.PointLight('#ff52d9', 3.0, 24, 1.4);
  scene.add(leadLightA, leadLightB);

  const getZoneAt = (z: number): ZoneId => {
    if (z > -380) return 'lab';
    if (z > -780) return 'canyon';
    if (z > -1200) return 'bridge';
    return 'mothership';
  };

  // 1. Randomly Patroling UFOs & Hovering Lab Drones across all 1,550m
  let ufoIdx = 0;
  for (let z = -22; z >= -1535; z -= 34) {
    const chunk = getChunk(z);
    const zone = getZoneAt(z);
    const r0 = hash01(z * 1.13 + 7);
    const r1 = hash01(z * 2.31 + 19);
    const r2 = hash01(z * 3.71 + 43);
    const baseY = getDeckBaseY(z);
    const sideSign = r0 > 0.5 ? 1 : -1;

    if (zone === 'lab') {
      // Hovering Lab Camera/Scanner Drone + Skylight Volumetric Shaft
      const droneColor = GLOW_PALETTES.lab[ufoIdx % GLOW_PALETTES.lab.length];
      const { group, beam } = createCuteLabDrone(droneColor, trackedMaterials);
      const origin = new THREE.Vector3(sideSign * (1.8 + r1 * 2.6), 4.7 + r2 * 0.9, z);
      group.position.copy(origin);
      chunk.add(group);
      flyingActors.push({
        group,
        origin,
        ampX: 2.2 + r1 * 1.4,
        ampY: 0.35 + r0 * 0.25,
        ampZ: 3.5 + r2 * 2.5,
        speed: 0.75 + r1 * 0.5,
        phase: r0 * Math.PI * 2,
        mode: ufoIdx % 2 === 0 ? 'figure8' : 'patrol',
        beam,
      });

      // Diagonal translucent volumetric skylight rays inside Lab
      if (ufoIdx % 2 === 0) {
        const shaftMat = new THREE.MeshBasicMaterial({
          color: droneColor,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        trackedMaterials.push(shaftMat);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.1, 7.6, 12, 1, true), shaftMat);
        shaft.position.set(-sideSign * 3.8, 3.6, z - 8);
        shaft.rotation.z = sideSign * 0.35;
        chunk.add(shaft);
        pulsingGlows.push({
          mat: shaftMat,
          baseOpacity: 0.10,
          amp: 0.04,
          speed: 1.8 + r1,
          phase: r2 * 6.0,
        });
      }
    } else {
      // Cute Flying Alien UFO with waving pilot & tractor beam!
      const hullColor = UFO_HULL_COLORS[(ufoIdx + Math.floor(r0 * 5)) % UFO_HULL_COLORS.length];
      const palette = GLOW_PALETTES[zone];
      const beamColor = palette[(ufoIdx + Math.floor(r1 * 5)) % palette.length];
      const { group, beam, spokes } = createCuteUfo(hullColor, beamColor, ufoIdx, trackedMaterials);
      const scale = zone === 'mothership' ? 0.55 + r2 * 0.25 : 0.85 + r2 * 0.60;
      group.scale.setScalar(scale);

      const xSpread = zone === 'mothership' ? sideSign * (2.2 + r1 * 1.4) : sideSign * (6.5 + r1 * 8.5);
      const yLift = zone === 'mothership' ? baseY + 4.4 + r0 * 1.0 : baseY + 8.5 + r0 * 7.5;
      const origin = new THREE.Vector3(xSpread, yLift, z);
      group.position.copy(origin);
      chunk.add(group);

      flyingActors.push({
        group,
        origin,
        ampX: zone === 'mothership' ? 2.4 : 6.0 + r1 * 5.0,
        ampY: 0.9 + r0 * 1.1,
        ampZ: 5.0 + r2 * 6.0,
        speed: 0.55 + r1 * 0.45,
        phase: r0 * Math.PI * 2,
        mode: ufoIdx % 3 === 0 ? 'orbit' : ufoIdx % 3 === 1 ? 'figure8' : 'patrol',
        rimSpokes: spokes,
        beam,
      });

      // Hot-air slime balloons in Canyon + Ocean Seagulls on Bridge!
      if (zone === 'canyon' && ufoIdx % 2 === 0) {
        const balloon = createHotAirBalloon(
          palette[(ufoIdx + 1) % palette.length],
          palette[(ufoIdx + 3) % palette.length],
          trackedMaterials,
        );
        const bOrigin = new THREE.Vector3(-sideSign * (11.5 + r1 * 6.0), baseY + 13.5 + r2 * 5.0, z - 14);
        balloon.position.copy(bOrigin);
        chunk.add(balloon);
        flyingActors.push({
          group: balloon,
          origin: bOrigin,
          ampX: 2.2,
          ampY: 1.4,
          ampZ: 3.5,
          speed: 0.42 + r0 * 0.2,
          phase: r2 * 6.2,
          mode: 'patrol',
        });
      } else if (zone === 'bridge' && ufoIdx % 2 === 1) {
        const gullGroup = new THREE.Group();
        const wingMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        trackedMaterials.push(wingMat);
        for (const ws of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.24), wingMat);
          wing.position.set(ws * 0.34, 0, 0);
          wing.rotation.z = ws * 0.25;
          gullGroup.add(wing);
        }
        const gOrigin = new THREE.Vector3(-sideSign * (9.0 + r0 * 6.0), baseY + 7.5 + r1 * 4.5, z - 10);
        gullGroup.position.copy(gOrigin);
        chunk.add(gullGroup);
        flyingActors.push({
          group: gullGroup,
          origin: gOrigin,
          ampX: 5.5,
          ampY: 1.2,
          ampZ: 7.0,
          speed: 1.15 + r2 * 0.4,
          phase: r1 * 6.2,
          mode: 'bird',
        });
      }
    }
    ufoIdx++;
  }

  // 2. Cute Hopping Mini-Slime Critters + Spinning Accents along tracks (non-blocking sidelines!)
  let buddyIdx = 0;
  for (let z = -14; z >= -1540; z -= 21) {
    const chunk = getChunk(z);
    const zone = getZoneAt(z);
    const r0 = hash01(z * 0.77 + 3);
    const r1 = hash01(z * 1.91 + 11);
    const baseY = getDeckBaseY(z);
    const side = r0 > 0.5 ? 1 : -1;
    const xPos = zone === 'bridge' ? side * 4.65 : side * (4.4 + r1 * 1.1);

    const buddyColor = SLIME_BUDDY_COLORS[(buddyIdx + Math.floor(r1 * 4)) % SLIME_BUDDY_COLORS.length];
    const buddy = createMiniSlimeBuddy(buddyColor, 0.26 + r0 * 0.14, trackedMaterials);
    buddy.position.set(xPos, baseY + 0.05, z);
    buddy.rotation.y = -side * 0.65;
    chunk.add(buddy);

    hoppingCritters.push({
      group: buddy,
      baseY: baseY + 0.05,
      speed: 2.8 + r1 * 2.2,
      phase: r0 * Math.PI * 2,
      squashBias: 0.14 + r0 * 0.08,
    });

    // Overhead Rotating Neon Siren / Canyon Lantern / Bridge Beacon / Mothership Saturn Planetarium
    if (buddyIdx % 2 === 0) {
      const palette = GLOW_PALETTES[zone];
      const glowColor = palette[(buddyIdx + Math.floor(r0 * 5)) % palette.length];
      if (zone === 'mothership') {
        const saturn = createSaturnHolo(glowColor, palette[(buddyIdx + 2) % palette.length], trackedMaterials);
        saturn.position.set(-side * 4.5, baseY + 5.8 + r1 * 1.4, z - 6);
        saturn.scale.setScalar(0.65 + r0 * 0.35);
        chunk.add(saturn);
        rotatingAccents.push({ obj: saturn, rx: 0.25, ry: 1.1 + r1 * 0.6, rz: 0.15 });
      } else {
        const starMat = new THREE.MeshBasicMaterial({ color: glowColor });
        trackedMaterials.push(starMat);
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.40, 0), starMat);
        star.position.set(-side * 4.6, baseY + 3.2 + r1 * 1.4, z - 4);
        chunk.add(star);
        rotatingAccents.push({ obj: star, rx: 1.2, ry: 1.8 + r0, rz: 0.8 });
      }
    }
    buddyIdx++;
  }

  // 3. Cascading Canyon Waterfalls & Foam Mist Pools (-445..-725)
  const waterfallMat = new THREE.MeshBasicMaterial({
    color: '#5cf2ff',
    transparent: true,
    opacity: 0.56,
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#e8feff',
    transparent: true,
    opacity: 0.65,
  });
  trackedMaterials.push(waterfallMat, foamMat);
  for (const [wz, wSide] of [
    [-455, -1],
    [-535, 1],
    [-620, -1],
    [-705, 1],
  ] as const) {
    const chunk = getChunk(wz);
    const wy = getDeckBaseY(wz);
    const fall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 13.0, 2.8), waterfallMat);
    fall.position.set(wSide * 8.6, wy + 2.5, wz);
    chunk.add(fall);
    const splash = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.25, 14), foamMat);
    splash.position.set(wSide * 8.2, wy - 3.8, wz);
    chunk.add(splash);
  }

  // 4. Hundreds of Luminously Floating Firefly / Stardust / Quantum Motes Across Every Biome!
  const moteGeo = new THREE.SphereGeometry(1, 7, 6);
  for (let z = -6; z >= -1548; z -= 4.2) {
    const chunk = getChunk(z);
    const zone = getZoneAt(z);
    const palette = GLOW_PALETTES[zone];
    const r0 = hash01(z * 4.17 + 9);
    const r1 = hash01(z * 5.83 + 21);
    const r2 = hash01(z * 7.29 + 33);
    const baseY = getDeckBaseY(z);
    const color = palette[Math.floor(r0 * palette.length) % palette.length];
    const mMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68,
    });
    trackedMaterials.push(mMat);

    const mote = new THREE.Mesh(moteGeo, mMat);
    const size = 0.065 + r2 * 0.085;
    mote.scale.setScalar(size);
    const mx = (r1 - 0.5) * (zone === 'lab' || zone === 'mothership' ? 10.6 : 16.0);
    const my = baseY + 0.65 + r2 * 4.6;
    const base = new THREE.Vector3(mx, my, z);
    mote.position.copy(base);
    chunk.add(mote);

    floatingMotes.push({
      mesh: mote,
      base,
      ampY: 0.35 + r0 * 0.55,
      ampX: 0.35 + r1 * 0.45,
      speed: 1.4 + r2 * 1.8,
      phase: r0 * Math.PI * 2,
    });
  }

  // 5. Celebratory Finish Rainbow Spotlights & Orbiting Crown Starbursts at -1550m!
  const fin = COURSE_DATA.finish;
  const finChunk = getChunk(fin.z);
  const finRingGroup = new THREE.Group();
  finRingGroup.position.set(fin.x, fin.y + 3.4, fin.z);
  const finColors = ['#ffe047', '#00f0ff', '#ff4ecd', '#5eff7a'];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const fMat = new THREE.MeshBasicMaterial({ color: finColors[i % finColors.length] });
    trackedMaterials.push(fMat);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), fMat);
    star.position.set(Math.cos(ang) * 3.8, Math.sin(ang * 2) * 0.4, Math.sin(ang) * 3.8);
    finRingGroup.add(star);
  }
  finChunk.add(finRingGroup);
  rotatingAccents.push({ obj: finRingGroup, rx: 0, ry: 1.5, rz: 0 });

  const colorTmpA = new THREE.Color();
  const colorTmpB = new THREE.Color();

  return {
    update(timeSec: number, playerZ: number) {
      // Update flying UFOs, drones, balloons, and ocean birds
      for (const a of flyingActors) {
        if (!a.group.parent?.visible) continue;
        const ang = timeSec * a.speed + a.phase;
        if (a.mode === 'orbit') {
          a.group.position.set(
            a.origin.x + Math.cos(ang) * a.ampX,
            a.origin.y + Math.sin(ang * 2.0) * a.ampY,
            a.origin.z + Math.sin(ang) * a.ampZ,
          );
          a.group.rotation.y = -ang;
          a.group.rotation.z = Math.sin(ang) * 0.14;
        } else if (a.mode === 'figure8') {
          a.group.position.set(
            a.origin.x + Math.sin(ang) * a.ampX,
            a.origin.y + Math.sin(ang * 2.0) * a.ampY,
            a.origin.z + Math.sin(ang * 2.0) * (a.ampZ * 0.5),
          );
          a.group.rotation.z = Math.cos(ang) * 0.16;
          a.group.rotation.y = timeSec * 1.4;
        } else if (a.mode === 'bird') {
          a.group.position.set(
            a.origin.x + Math.cos(ang) * a.ampX,
            a.origin.y + Math.sin(ang * 2.2) * a.ampY,
            a.origin.z + Math.sin(ang) * a.ampZ,
          );
          a.group.rotation.y = Math.atan2(-Math.sin(ang) * a.ampX, Math.cos(ang) * a.ampZ);
          const flap = Math.sin(timeSec * 9.5 + a.phase) * 0.42;
          if (a.group.children.length >= 2) {
            a.group.children[0].rotation.z = -0.2 + flap;
            a.group.children[1].rotation.z = 0.2 - flap;
          }
        } else {
          a.group.position.set(
            a.origin.x + Math.sin(ang) * a.ampX,
            a.origin.y + Math.cos(ang * 1.5) * a.ampY,
            a.origin.z + Math.cos(ang) * a.ampZ,
          );
          a.group.rotation.y += 0.015;
        }

        if (a.beam) {
          a.beam.rotation.z = Math.sin(timeSec * 2.0 + a.phase) * 0.12;
        }
        if (a.rimSpokes) {
          a.rimSpokes.forEach((b, idx) => {
            const scalePulse = 0.75 + 0.45 * Math.sin(timeSec * 7.5 + a.phase + idx);
            b.scale.setScalar(scalePulse);
          });
        }
      }

      // Update cheerful bouncing sideline mini-slimes
      for (const h of hoppingCritters) {
        if (!h.group.parent?.visible) continue;
        const wave = Math.abs(Math.sin(timeSec * h.speed + h.phase));
        h.group.position.y = h.baseY + wave * 0.42;
        const sy = 1 + (wave - 0.5) * h.squashBias;
        const sxz = 1 / Math.sqrt(sy);
        h.group.scale.set(sxz, sy, sxz);
      }

      // Update glowing floating motes / fireflies
      for (const m of floatingMotes) {
        if (!m.mesh.parent?.visible) continue;
        m.mesh.position.set(
          m.base.x + Math.sin(timeSec * m.speed * 0.7 + m.phase) * m.ampX,
          m.base.y + Math.sin(timeSec * m.speed + m.phase) * m.ampY,
          m.base.z + Math.cos(timeSec * m.speed * 0.5 + m.phase) * 0.35,
        );
      }

      // Update spinning crystals & planetarium rings
      for (const r of rotatingAccents) {
        if (!r.obj.parent?.visible) continue;
        r.obj.rotation.x = timeSec * r.rx;
        r.obj.rotation.y = timeSec * r.ry;
        r.obj.rotation.z = timeSec * r.rz;
      }

      for (const p of pulsingGlows) {
        p.mat.opacity = p.baseOpacity + Math.sin(timeSec * p.speed + p.phase) * p.amp;
      }

      // Dynamic trackside neon colored glow lights illuminating B.O.B.'s wet jelly body
      const zone = getZoneAt(playerZ);
      const pal = GLOW_PALETTES[zone];
      const idxA = Math.floor((timeSec * 0.45) % pal.length);
      const idxB = (idxA + 2) % pal.length;
      colorTmpA.set(pal[idxA]);
      colorTmpB.set(pal[idxB]);
      leadLightA.color.lerp(colorTmpA, 0.08);
      leadLightB.color.lerp(colorTmpB, 0.08);

      const playerY = getDeckBaseY(playerZ);
      leadLightA.position.set(Math.sin(timeSec * 0.9) * 4.2, playerY + 3.2, playerZ - 4.5);
      leadLightB.position.set(-Math.cos(timeSec * 0.75) * 4.5, playerY + 3.8, playerZ - 12.5);
    },
    dispose() {
      scene.remove(leadLightA, leadLightB);
      moteGeo.dispose();
      for (const m of trackedMaterials) {
        m.dispose();
      }
    },
  };
}
