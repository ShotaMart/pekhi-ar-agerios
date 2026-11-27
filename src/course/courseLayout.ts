import { COURSE_CONFIG, ZONE_THEMES } from '../config/physicsConfig';
import type {
  CheckpointSpec,
  CourseData,
  DeckSpec,
  HurdleSpec,
  MovingPlatformSpec,
  PendulumSpec,
  SeesawSpec,
  SlimePuddleSpec,
  SweeperSpec,
  TrampolineSpec,
  TurntableSpec,
  WindZoneSpec,
  ZoneId,
  ZoneTheme,
} from '../types/game';

/**
 * Generates the complete 1,550m 4-biome obstacle course (~30 min marathon) with
 * verified traversable step gaps, varied physical obstacles, and 12 checkpoints.
 */
export function buildCourseData(): CourseData {
  const decks: DeckSpec[] = [];
  const hurdles: HurdleSpec[] = [];
  const sweepers: SweeperSpec[] = [];
  const trampolines: TrampolineSpec[] = [];
  const puddles: SlimePuddleSpec[] = [];
  const seesaws: SeesawSpec[] = [];
  const pendulums: PendulumSpec[] = [];
  const movingPlatforms: MovingPlatformSpec[] = [];
  const turntables: TurntableSpec[] = [];
  const windZones: WindZoneSpec[] = [];
  const checkpoints: CheckpointSpec[] = [];

  let uid = 0;
  const nextId = (prefix: string): string => `${prefix}-${++uid}`;

  const addDeck = (
    zone: ZoneId,
    zStart: number,
    zEnd: number,
    yStart: number,
    yEnd: number,
    opts: {
      x?: number;
      width?: number;
      thickness?: number;
      material?: DeckSpec['material'];
      hasGuardRails?: boolean;
      friction?: number;
      conveyorSpeedZ?: number;
    } = {},
  ): void => {
    decks.push({
      id: nextId('deck'),
      zone,
      x: opts.x ?? 0,
      zStart,
      zEnd,
      yStart,
      yEnd,
      width: opts.width ?? 7.2,
      thickness: opts.thickness ?? 0.6,
      material:
        opts.material ??
        (zone === 'lab'
          ? 'metal'
          : zone === 'canyon'
            ? 'dirt'
            : zone === 'bridge'
              ? 'asphalt'
              : 'alien'),
      hasGuardRails: opts.hasGuardRails ?? true,
      friction: opts.friction,
      conveyorSpeedZ: opts.conveyorSpeedZ,
    });
  };

  // ============================================================================
  // ZONE 1: "Area 50-Something" Secret Containment Lab (0m to -380m)
  // ============================================================================
  addDeck('lab', 6, -90, 0, 0, { width: 7.6, hasGuardRails: true });
  hurdles.push(
    { id: nextId('hurdle'), zone: 'lab', x: 0, y: 0, z: -11, width: 5.8, barRadius: 0.09, barHeight: 0.22, style: 'hazard' },
    { id: nextId('hurdle'), zone: 'lab', x: 0, y: 0, z: -26, width: 5.8, barRadius: 0.09, barHeight: 0.25, style: 'hazard' },
  );
  // Forward booster conveyor belt overlay
  addDeck('lab', -40, -60, 0.04, 0.04, { width: 5.2, conveyorSpeedZ: -1.15, hasGuardRails: false });
  sweepers.push({
    id: nextId('sweeper'),
    zone: 'lab',
    x: 0,
    y: 0,
    z: -74,
    armLength: 2.8,
    armRadius: 0.13,
    angularSpeed: 1.05,
    phaseOffset: 0,
    heightOffset: 0.26,
  });

  // Lab Climb & Turntable (-90 to -198)
  addDeck('lab', -90, -108, 0, 1.4, { width: 6.6 });
  addDeck('lab', -108, -148.4, 1.4, 1.4, { width: 7.4 });
  checkpoints.push({ index: 1, zone: 'lab', x: 0, y: 1.4, z: -125 });

  turntables.push({
    id: nextId('turntable'),
    zone: 'lab',
    x: 0,
    y: 1.4,
    z: -153,
    radius: 4.4,
    thickness: 0.5,
    angularSpeed: 0.42,
  });
  addDeck('lab', -157.6, -198, 1.4, 1.4, { width: 6.8 });
  // Backward treadmill section + laser hurdle
  addDeck('lab', -164, -182, 1.44, 1.44, { width: 4.4, conveyorSpeedZ: 0.85, hasGuardRails: false });
  hurdles.push({
    id: nextId('hurdle'),
    zone: 'lab',
    x: 0,
    y: 1.4,
    z: -190,
    width: 5.4,
    barRadius: 0.09,
    barHeight: 0.24,
    style: 'laser',
  });

  // Lab Slime Spillway (-198 to -280)
  addDeck('lab', -198, -280, 1.4, 0.2, { width: 7.2 });
  puddles.push(
    { id: nextId('puddle'), zone: 'lab', x: -1.1, y: 1.13, z: -216, radiusX: 1.7, radiusZ: 2.6 },
    { id: nextId('puddle'), zone: 'lab', x: 1.2, y: 0.90, z: -232, radiusX: 1.8, radiusZ: 2.8 },
  );
  sweepers.push({
    id: nextId('sweeper'),
    zone: 'lab',
    x: 0,
    y: 0.67,
    z: -248,
    armLength: 2.9,
    armRadius: 0.13,
    angularSpeed: -1.2,
    phaseOffset: 1.2,
    heightOffset: 0.27,
  });
  checkpoints.push({ index: 2, zone: 'lab', x: 0, y: 0.52, z: -258 });

  // Moving platform gap & laser blast exit (-280 to -380)
  movingPlatforms.push({
    id: nextId('mplat'),
    zone: 'lab',
    x: 0,
    y: 0.2,
    z: -286,
    width: 5.2,
    length: 6.4,
    thickness: 0.55,
    moveAxis: 'z',
    amplitude: 2.6,
    frequency: 0.62,
    phaseOffset: 0,
    material: 'metal',
  });
  addDeck('lab', -292, -380, 0.2, 0.0, { width: 7.4 });
  hurdles.push(
    { id: nextId('hurdle'), zone: 'lab', x: 0, y: 0.16, z: -310, width: 5.8, barRadius: 0.095, barHeight: 0.25, style: 'laser' },
    { id: nextId('hurdle'), zone: 'lab', x: 0, y: 0.11, z: -332, width: 5.8, barRadius: 0.095, barHeight: 0.26, style: 'laser' },
  );
  pendulums.push({
    id: nextId('pendulum'),
    zone: 'lab',
    x: 0,
    y: 0.06,
    z: -355,
    pivotHeight: 3.6,
    ropeLength: 2.75,
    ballRadius: 0.42,
    maxAngleRad: 0.72,
    frequency: 1.35,
    phaseOffset: 0,
  });

  // ============================================================================
  // ZONE 2: Desert Proving Grounds & Slime Canyon (-380m to -780m)
  // ============================================================================
  addDeck('canyon', -380, -415, 0.0, 0.0, { width: 7.4 });
  checkpoints.push({ index: 3, zone: 'canyon', x: 0, y: 0.0, z: -385 });

  // Bouncy green jelly trampoline launches onto elevated wooden canyon bridge!
  trampolines.push({
    id: nextId('tramp'),
    zone: 'canyon',
    x: 0,
    y: 0.0,
    z: -411.8,
    radius: 1.9,
    bounceVelocityY: 10.4,
    forwardBoostZ: -3.5,
  });
  addDeck('canyon', -414.8, -448, 1.35, 1.35, { width: 6.6, material: 'wood', hasGuardRails: true });
  puddles.push({ id: nextId('puddle'), zone: 'canyon', x: 0, y: 1.35, z: -432, radiusX: 1.8, radiusZ: 2.5 });

  // Seesaw bridging -448 to -460
  seesaws.push({
    id: nextId('seesaw'),
    zone: 'canyon',
    x: 0,
    y: 1.35,
    z: -454,
    width: 4.4,
    length: 11.4,
    thickness: 0.34,
  });
  addDeck('canyon', -460, -570, 1.2, 0.4, { width: 7.0, material: 'dirt' });
  checkpoints.push({ index: 4, zone: 'canyon', x: 0, y: 0.80, z: -515 });

  puddles.push(
    { id: nextId('puddle'), zone: 'canyon', x: -0.9, y: 1.07, z: -478, radiusX: 1.9, radiusZ: 2.7 },
    { id: nextId('puddle'), zone: 'canyon', x: 1.0, y: 0.95, z: -494, radiusX: 1.9, radiusZ: 2.7 },
  );
  sweepers.push(
    {
      id: nextId('sweeper'),
      zone: 'canyon',
      x: 0,
      y: 1.03,
      z: -484,
      armLength: 2.8,
      armRadius: 0.13,
      angularSpeed: 1.25,
      phaseOffset: 0.5,
      heightOffset: 0.27,
    },
    {
      id: nextId('sweeper'),
      zone: 'canyon',
      x: 0,
      y: 0.56,
      z: -548,
      armLength: 2.9,
      armRadius: 0.13,
      angularSpeed: -1.3,
      phaseOffset: 0,
      heightOffset: 0.27,
    },
  );
  hurdles.push({
    id: nextId('hurdle'),
    zone: 'canyon',
    x: 0,
    y: 0.47,
    z: -560,
    width: 5.4,
    barRadius: 0.095,
    barHeight: 0.24,
    style: 'wood',
  });

  // Side-stepping canyon platforms
  movingPlatforms.push(
    {
      id: nextId('mplat'),
      zone: 'canyon',
      x: 0,
      y: 0.4,
      z: -575.0,
      width: 5.0,
      length: 9.4,
      thickness: 0.5,
      moveAxis: 'x',
      amplitude: 1.9,
      frequency: 0.65,
      phaseOffset: 0,
      material: 'wood',
    },
    {
      id: nextId('mplat'),
      zone: 'canyon',
      x: 0,
      y: 0.4,
      z: -585.0,
      width: 5.0,
      length: 9.4,
      thickness: 0.5,
      moveAxis: 'x',
      amplitude: 1.9,
      frequency: 0.65,
      phaseOffset: Math.PI,
      material: 'wood',
    },
  );

  addDeck('canyon', -590.2, -690, 0.4, 1.5, { width: 7.0, material: 'dirt' });
  pendulums.push(
    {
      id: nextId('pendulum'),
      zone: 'canyon',
      x: 0,
      y: 0.67,
      z: -615,
      pivotHeight: 3.6,
      ropeLength: 2.75,
      ballRadius: 0.44,
      maxAngleRad: 0.78,
      frequency: 1.45,
      phaseOffset: 0,
    },
    {
      id: nextId('pendulum'),
      zone: 'canyon',
      x: 0,
      y: 0.86,
      z: -632,
      pivotHeight: 3.6,
      ropeLength: 2.75,
      ballRadius: 0.44,
      maxAngleRad: 0.78,
      frequency: 1.45,
      phaseOffset: Math.PI * 0.7,
    },
  );
  checkpoints.push({ index: 5, zone: 'canyon', x: 0, y: 1.08, z: -652 });

  // Second trampoline jump onto high wooden canyon ridge
  trampolines.push({
    id: nextId('tramp'),
    zone: 'canyon',
    x: 0,
    y: 1.48,
    z: -688.2,
    radius: 1.7,
    bounceVelocityY: 10.2,
    forwardBoostZ: -3.4,
  });
  addDeck('canyon', -692.5, -745, 2.45, 2.45, { width: 6.0, material: 'wood', hasGuardRails: false });
  hurdles.push({
    id: nextId('hurdle'),
    zone: 'canyon',
    x: 0,
    y: 2.45,
    z: -718,
    width: 4.8,
    barRadius: 0.095,
    barHeight: 0.25,
    style: 'wood',
  });
  seesaws.push({
    id: nextId('seesaw'),
    zone: 'canyon',
    x: 0,
    y: 2.4,
    z: -751,
    width: 4.4,
    length: 11.4,
    thickness: 0.34,
  });
  addDeck('canyon', -757, -782, 2.2, 2.0, { width: 7.4, material: 'dirt' });

  // ============================================================================
  // ZONE 3: Giant International-Orange Suspension Bridge (-780m to -1200m)
  // ============================================================================
  addDeck('bridge', -782, -895, 2.0, 2.0, { width: 8.2, material: 'asphalt', hasGuardRails: true });
  checkpoints.push({ index: 6, zone: 'bridge', x: 0, y: 2.0, z: -788 });

  hurdles.push(
    { id: nextId('hurdle'), zone: 'bridge', x: 0, y: 2.0, z: -812, width: 6.2, barRadius: 0.10, barHeight: 0.24, style: 'chrome' },
    { id: nextId('hurdle'), zone: 'bridge', x: 0, y: 2.0, z: -844, width: 6.2, barRadius: 0.11, barHeight: 0.26, style: 'chrome' },
  );
  // Slanted asphalt slabs to climb over
  addDeck('bridge', -822, -829, 2.05, 2.65, { width: 3.4, x: -1.5, material: 'asphalt', hasGuardRails: false });
  addDeck('bridge', -860, -868, 2.05, 2.7, { width: 3.4, x: 1.5, material: 'asphalt', hasGuardRails: false });
  puddles.push(
    { id: nextId('puddle'), zone: 'bridge', x: 0, y: 2.0, z: -880, radiusX: 2.2, radiusZ: 3.2 },
  );

  // Wind tunnel & twin turntables (-895 to -986)
  addDeck('bridge', -895, -965.4, 2.0, 2.6, { width: 7.8, material: 'asphalt' });
  checkpoints.push({ index: 7, zone: 'bridge', x: 0, y: 2.26, z: -925 });
  windZones.push(
    { id: nextId('wind'), zone: 'bridge', x: 0, y: 2.35, zStart: -935, zEnd: -962, forceX: 15 },
    { id: nextId('wind'), zone: 'bridge', x: 0, y: 2.6, zStart: -1020, zEnd: -1050, forceX: -16 },
  );
  sweepers.push({
    id: nextId('sweeper'),
    zone: 'bridge',
    x: 0,
    y: 2.45,
    z: -948,
    armLength: 3.1,
    armRadius: 0.14,
    angularSpeed: 1.35,
    phaseOffset: 0,
    heightOffset: 0.28,
  });

  turntables.push(
    { id: nextId('turntable'), zone: 'bridge', x: 0, y: 2.6, z: -970.2, radius: 4.5, thickness: 0.5, angularSpeed: 0.52 },
    { id: nextId('turntable'), zone: 'bridge', x: 0, y: 2.6, z: -979.8, radius: 4.5, thickness: 0.5, angularSpeed: -0.52 },
  );
  addDeck('bridge', -984.6, -1136, 2.6, 3.8, { width: 7.8, material: 'asphalt' });
  pendulums.push(
    {
      id: nextId('pendulum'),
      zone: 'bridge',
      x: 0,
      y: 2.79,
      z: -1008,
      pivotHeight: 3.8,
      ropeLength: 2.9,
      ballRadius: 0.46,
      maxAngleRad: 0.82,
      frequency: 1.5,
      phaseOffset: 0,
    },
    {
      id: nextId('pendulum'),
      zone: 'bridge',
      x: 0,
      y: 3.40,
      z: -1085,
      pivotHeight: 3.8,
      ropeLength: 2.9,
      ballRadius: 0.46,
      maxAngleRad: 0.82,
      frequency: 1.55,
      phaseOffset: 1.4,
    },
  );
  checkpoints.push({ index: 8, zone: 'bridge', x: 0, y: 3.24, z: -1065 });

  // Bridge trampoline into hovering tractor-beam ferry (-1134 to -1202)
  trampolines.push({
    id: nextId('tramp'),
    zone: 'bridge',
    x: 0,
    y: 3.78,
    z: -1134,
    radius: 1.75,
    bounceVelocityY: 10.6,
    forwardBoostZ: -3.5,
  });
  addDeck('bridge', -1138.2, -1170, 5.0, 5.0, { width: 6.8, material: 'asphalt', hasGuardRails: false });
  movingPlatforms.push({
    id: nextId('mplat'),
    zone: 'bridge',
    x: 0,
    y: 5.0,
    z: -1178,
    width: 5.4,
    length: 7.4,
    thickness: 0.55,
    moveAxis: 'z',
    amplitude: 3.8,
    frequency: 0.62,
    phaseOffset: 0,
    material: 'alien',
  });
  addDeck('bridge', -1186, -1202, 5.0, 5.0, { width: 8.2, material: 'alien' });

  // ============================================================================
  // ZONE 4: Alien Mothership Hangar & Giant Gelatin Feast (-1200m to -1550m)
  // ============================================================================
  addDeck('mothership', -1202, -1300.2, 5.0, 5.0, { width: 8.4, material: 'alien' });
  checkpoints.push({ index: 9, zone: 'mothership', x: 0, y: 5.0, z: -1206 });

  hurdles.push(
    { id: nextId('hurdle'), zone: 'mothership', x: 0, y: 5.0, z: -1225, width: 6.4, barRadius: 0.095, barHeight: 0.25, style: 'laser' },
    { id: nextId('hurdle'), zone: 'mothership', x: 0, y: 5.0, z: -1252, width: 6.4, barRadius: 0.095, barHeight: 0.28, style: 'laser' },
  );
  addDeck('mothership', -1262, -1288, 5.04, 5.04, { width: 4.8, conveyorSpeedZ: 0.95, hasGuardRails: false });
  sweepers.push({
    id: nextId('sweeper'),
    zone: 'mothership',
    x: 0,
    y: 5.0,
    z: -1292,
    armLength: 3.1,
    armRadius: 0.14,
    angularSpeed: -1.4,
    phaseOffset: 0,
    heightOffset: 0.28,
  });

  // Hovering alien side-platforms
  movingPlatforms.push(
    {
      id: nextId('mplat'),
      zone: 'mothership',
      x: 0,
      y: 5.0,
      z: -1305.5,
      width: 5.0,
      length: 9.6,
      thickness: 0.55,
      moveAxis: 'x',
      amplitude: 2.1,
      frequency: 0.68,
      phaseOffset: 0,
      material: 'alien',
    },
    {
      id: nextId('mplat'),
      zone: 'mothership',
      x: 0,
      y: 5.0,
      z: -1316.0,
      width: 5.0,
      length: 9.6,
      thickness: 0.55,
      moveAxis: 'x',
      amplitude: 2.1,
      frequency: 0.68,
      phaseOffset: Math.PI,
      material: 'alien',
    },
  );
  addDeck('mothership', -1321.2, -1387.2, 5.0, 5.6, { width: 7.6, material: 'alien' });
  checkpoints.push({ index: 10, zone: 'mothership', x: 0, y: 5.06, z: -1328 });

  puddles.push(
    { id: nextId('puddle'), zone: 'mothership', x: -1.1, y: 5.24, z: -1348, radiusX: 1.8, radiusZ: 2.8 },
    { id: nextId('puddle'), zone: 'mothership', x: 1.1, y: 5.41, z: -1366, radiusX: 1.8, radiusZ: 2.8 },
  );
  turntables.push({
    id: nextId('turntable'),
    zone: 'mothership',
    x: 0,
    y: 5.6,
    z: -1392,
    radius: 4.5,
    thickness: 0.5,
    angularSpeed: 0.60,
  });
  seesaws.push({
    id: nextId('seesaw'),
    zone: 'mothership',
    x: 0,
    y: 5.6,
    z: -1403,
    width: 4.4,
    length: 11.8,
    thickness: 0.34,
  });

  // Final Hangar Ascent to the Golden Feast Altar (-1409.5 to -1566)
  addDeck('mothership', -1409.5, -1495, 5.6, 6.2, { width: 8.0, material: 'alien' });
  checkpoints.push({ index: 11, zone: 'mothership', x: 0, y: 5.82, z: -1440 });
  pendulums.push(
    {
      id: nextId('pendulum'),
      zone: 'mothership',
      x: 0,
      y: 5.71,
      z: -1425,
      pivotHeight: 3.8,
      ropeLength: 2.9,
      ballRadius: 0.45,
      maxAngleRad: 0.8,
      frequency: 1.55,
      phaseOffset: 0,
    },
    {
      id: nextId('pendulum'),
      zone: 'mothership',
      x: 0,
      y: 5.97,
      z: -1462,
      pivotHeight: 3.8,
      ropeLength: 2.9,
      ballRadius: 0.45,
      maxAngleRad: 0.85,
      frequency: 1.6,
      phaseOffset: 1.5,
    },
  );
  sweepers.push({
    id: nextId('sweeper'),
    zone: 'mothership',
    x: 0,
    y: 6.08,
    z: -1478,
    armLength: 3.2,
    armRadius: 0.14,
    angularSpeed: 1.45,
    phaseOffset: 0.7,
    heightOffset: 0.28,
  });

  trampolines.push({
    id: nextId('tramp'),
    zone: 'mothership',
    x: 0,
    y: 6.19,
    z: -1493.2,
    radius: 1.75,
    bounceVelocityY: 10.4,
    forwardBoostZ: -3.5,
  });
  addDeck('mothership', -1497.5, -1568, 7.2, 7.2, { width: 9.6, material: 'alien' });
  checkpoints.push({ index: 12, zone: 'mothership', x: 0, y: 7.2, z: -1505 });
  hurdles.push({
    id: nextId('hurdle'),
    zone: 'mothership',
    x: 0,
    y: 7.2,
    z: -1522,
    width: 7.0,
    barRadius: 0.09,
    barHeight: 0.22,
    style: 'laser',
  });

  const allCheckpoints: CheckpointSpec[] = [
    { index: 0, zone: 'lab', x: 0, y: 0, z: 0 },
    ...checkpoints,
  ];

  return {
    decks,
    hurdles,
    sweepers,
    trampolines,
    puddles,
    seesaws,
    pendulums,
    movingPlatforms,
    turntables,
    windZones,
    checkpoints: allCheckpoints,
    finish: {
      x: 0,
      y: 7.2,
      z: COURSE_CONFIG.finishZ,
      radius: COURSE_CONFIG.finishRadius,
    },
  };
}

export const COURSE_DATA: CourseData = buildCourseData();

export function getZoneForZ(z: number): ZoneTheme {
  if (z > ZONE_THEMES.lab.endZ) return ZONE_THEMES.lab;
  if (z > ZONE_THEMES.canyon.endZ) return ZONE_THEMES.canyon;
  if (z > ZONE_THEMES.bridge.endZ) return ZONE_THEMES.bridge;
  return ZONE_THEMES.mothership;
}

/**
 * Smoothly blends adjacent biome atmosphere themes across a 50m corridor around
 * each border (-380, -780, -1200) so transitions feel continuous rather than abrupt.
 */
export function getZoneBlendPair(z: number): { a: ZoneTheme; b: ZoneTheme; t: number } {
  const halfSpan = 25;
  const borders: Array<[number, ZoneTheme, ZoneTheme]> = [
    [-380, ZONE_THEMES.lab, ZONE_THEMES.canyon],
    [-780, ZONE_THEMES.canyon, ZONE_THEMES.bridge],
    [-1200, ZONE_THEMES.bridge, ZONE_THEMES.mothership],
  ];
  for (const [bz, prev, next] of borders) {
    if (z <= bz + halfSpan && z >= bz - halfSpan) {
      const raw = (bz + halfSpan - z) / (halfSpan * 2);
      const t = raw * raw * (3 - 2 * raw);
      return { a: prev, b: next, t };
    }
  }
  const active = getZoneForZ(z);
  return { a: active, b: active, t: 0 };
}

export function getChunkIndexForZ(z: number): number {
  return Math.max(0, Math.floor(-z / COURSE_CONFIG.chunkLength));
}

/**
 * Estimates deck surface elevation beneath (x, z) for camera floor clamping,
 * fall-reset thresholding, and foot ground-ring projection.
 */
export function getSupportHeightAt(x: number, z: number): number | null {
  let bestY: number | null = null;
  for (const d of COURSE_DATA.decks) {
    if (z <= d.zStart + 0.3 && z >= d.zEnd - 0.3 && Math.abs(x - d.x) <= d.width * 0.5 + 0.25) {
      const span = d.zStart - d.zEnd;
      const t = span > 1e-4 ? Math.max(0, Math.min(1, (d.zStart - z) / span)) : 0;
      const y = d.yStart + (d.yEnd - d.yStart) * t;
      if (bestY === null || y > bestY) {
        bestY = y;
      }
    }
  }
  for (const t of COURSE_DATA.turntables) {
    if (Math.hypot(x - t.x, z - t.z) <= t.radius + 0.25) {
      if (bestY === null || t.y > bestY) bestY = t.y;
    }
  }
  for (const mp of COURSE_DATA.movingPlatforms) {
    if (
      Math.abs(x - mp.x) <= mp.width * 0.5 + mp.amplitude + 0.4 &&
      Math.abs(z - mp.z) <= mp.length * 0.5 + mp.amplitude + 0.4
    ) {
      const topY = mp.y + (mp.moveAxis === 'y' ? mp.amplitude : 0);
      if (bestY === null || topY > bestY) bestY = topY;
    }
  }
  for (const ss of COURSE_DATA.seesaws) {
    if (Math.abs(x - ss.x) <= ss.width * 0.5 + 0.3 && Math.abs(z - ss.z) <= ss.length * 0.5 + 0.3) {
      if (bestY === null || ss.y > bestY) bestY = ss.y;
    }
  }
  return bestY;
}

export function getTerrainHeight(x: number, z: number): number {
  return getSupportHeightAt(x, z) ?? 0;
}

export function computeCourseDistanceMeters(torsoZ: number): number {
  const traveled = COURSE_CONFIG.startZ - torsoZ;
  const maxDist = COURSE_CONFIG.startZ - COURSE_CONFIG.finishZ;
  return Math.max(0, Math.min(maxDist, traveled));
}
