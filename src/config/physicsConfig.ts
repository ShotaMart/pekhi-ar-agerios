import type { LegConfig, LegId, LegKeyCode, ZoneId, ZoneTheme } from '../types/game';

/**
 * Central tunable parameters for B.O.B.-inspired slime quadruped physics,
 * balance assist, camera, and 1,550m 4-biome marathon course.
 */
export const PHYSICS_CONFIG = {
  // Simulation timing
  fixedDt: 1 / 120,
  maxFrameDt: 0.05,
  gravityY: -18.0,

  // Torso rigid body (gelatinous B.O.B.-like blob)
  torsoMass: 10.0,
  torsoCapsuleHalfLength: 0.30,
  torsoCapsuleRadius: 0.35,
  torsoLinearDamping: 0.34,
  torsoAngularDamping: 1.35,
  spawnPos: { x: 0, y: 0.92, z: 0 },

  // Foot rigid bodies (bouncy slime bulb feet)
  footRadius: 0.19,
  footMass: 1.15,
  footLinearDamping: 1.35,
  footAngularDamping: 4.5,
  footStanceFriction: 2.55,
  footSlipperyFriction: 0.14,
  footSwingFriction: 0.12,
  footRestitution: 0.03,

  // Leg swing & stance targets (in yaw-aligned torso frame relative to hip socket)
  swingTargetForward: 0.68,
  swingTargetLiftFromHip: 0.08,
  stanceTargetVerticalFromHip: -0.78,
  stanceStrokeBack: -0.22,

  // Actuator spring-damper forces (springy & lively Jello suspension without self-flipping)
  swingStiffness: 245,
  swingDamping: 20,
  stanceVertStiffness: 430,
  stanceVertDamping: 26,
  stanceHorizDriveStiffness: 345,
  stanceHorizIdleStiffness: 90,
  stanceHorizOverstretchStiffness: 195,
  stanceComfortBackLimit: 0.36,
  stanceHorizDamping: 20,
  maxActuatorForce: 280,
  maxFootStretchDistance: 1.38,
  tetherStiffness: 520,
  tetherDamping: 32,

  // Active forward drive window after a foot lands from swing
  activeDriveDurationSec: 0.72,
  maxReactionFractionToTorso: 0.85,

  // Spacebar jelly jump
  jumpVelocityY: 8.8,
  jumpForwardBoost: 1.5,
  jumpCooldownSec: 0.42,
  jumpCoyoteTimeSec: 0.14,

  // Balance & course alignment assists (keeps creature upright & facing forward unless all 4 lifted)
  uprightAssistGain: 28.0,
  uprightAssistDamping: 5.5,
  yawAssistGain: 9.5,
  yawAssistDamping: 2.8,
  stumbleTiltThresholdRad: 0.60,
  fallenTorsoHeightY: 0.56,

  // Safety clamps
  maxLinearSpeed: 22,
  maxAngularSpeed: 15,
} as const;

export const LEG_ORDER: readonly LegId[] = ['FL', 'BL', 'FR', 'BR'];

export const KEY_TO_LEG: Record<LegKeyCode, LegId> = {
  KeyQ: 'FL',
  KeyW: 'BL',
  KeyO: 'FR',
  KeyP: 'BR',
};

/**
 * Character-local mapping:
 * - Left column: Q (front-left), W (back-left)
 * - Right column: O (front-right), P (back-right)
 */
export const LEGS_CONFIG: Record<LegId, LegConfig> = {
  FL: {
    id: 'FL',
    keyCode: 'KeyQ',
    label: 'Q',
    georgianName: 'მარცხენა წინა',
    side: 'left',
    end: 'front',
    hipLocal: { x: -0.34, y: -0.08, z: -0.34 },
    stanceLocalOffset: { x: -0.15, y: -0.78, z: -0.06 },
    kneeOutwardBias: { x: -0.20, y: 0.25, z: -0.05 },
    highlightColor: '#ffe047',
  },
  BL: {
    id: 'BL',
    keyCode: 'KeyW',
    label: 'W',
    georgianName: 'მარცხენა უკანა',
    side: 'left',
    end: 'back',
    hipLocal: { x: -0.36, y: -0.08, z: 0.34 },
    stanceLocalOffset: { x: -0.17, y: -0.78, z: 0.06 },
    kneeOutwardBias: { x: -0.22, y: 0.25, z: 0.08 },
    highlightColor: '#ffe047',
  },
  FR: {
    id: 'FR',
    keyCode: 'KeyO',
    label: 'O',
    georgianName: 'მარჯვენა წინა',
    side: 'right',
    end: 'front',
    hipLocal: { x: 0.34, y: -0.08, z: -0.34 },
    stanceLocalOffset: { x: 0.15, y: -0.78, z: -0.06 },
    kneeOutwardBias: { x: 0.20, y: 0.25, z: -0.05 },
    highlightColor: '#ffe047',
  },
  BR: {
    id: 'BR',
    keyCode: 'KeyP',
    label: 'P',
    georgianName: 'მარჯვენა უკანა',
    side: 'right',
    end: 'back',
    hipLocal: { x: 0.36, y: -0.08, z: 0.34 },
    stanceLocalOffset: { x: 0.17, y: -0.78, z: 0.06 },
    kneeOutwardBias: { x: 0.22, y: 0.25, z: 0.08 },
    highlightColor: '#ffe047',
  },
};

export const CAMERA_CONFIG = {
  fovDeg: 55,
  backDistance: 4.55,
  heightOffset: 2.02,
  sideOffset: 1.35, // Crisp 3/4 view: creature silhouette & forward track align cleanly
  lookAheadForward: 2.25,
  lookHeightOffset: 0.46,
  positionFollowRate: 6.5,
  targetFollowRate: 8.5,
  yawFollowRate: 3.5,
  minCameraY: 0.9,
} as const;

export const COURSE_CONFIG = {
  trackWidth: 7.4,
  startZ: 0,
  finishZ: -1550,
  finishRadius: 2.4,
  chunkLength: 100,
  fallDropOffset: 7.5,
  storageBestTimeKey: 'pekhi_ar_agerios_marathon_best_ms_v2',
} as const;

export const ZONE_THEMES: Record<ZoneId, ZoneTheme> = {
  lab: {
    id: 'lab',
    georgianName: 'ლაბორატორია',
    startZ: 0,
    endZ: -380,
    skyColor: '#566d85',
    fogColor: '#4c627a',
    fogNear: 48,
    fogFar: 145,
    ambientSky: '#d4f2ff',
    ambientGround: '#546b82',
    sunIntensity: 1.95,
  },
  canyon: {
    id: 'canyon',
    georgianName: 'კანიონი',
    startZ: -380,
    endZ: -780,
    skyColor: '#78c8ff',
    fogColor: '#ebd0b0',
    fogNear: 50,
    fogFar: 165,
    ambientSky: '#fff2d8',
    ambientGround: '#c67c4b',
    sunIntensity: 2.15,
  },
  bridge: {
    id: 'bridge',
    georgianName: 'დაკიდული ხიდი',
    startZ: -780,
    endZ: -1200,
    skyColor: '#66beff',
    fogColor: '#b9e3ff',
    fogNear: 55,
    fogFar: 185,
    ambientSky: '#e8f6ff',
    ambientGround: '#4389bd',
    sunIntensity: 2.1,
  },
  mothership: {
    id: 'mothership',
    georgianName: 'ხომალდი',
    startZ: -1200,
    endZ: -1550,
    skyColor: '#1a1130',
    fogColor: '#241744',
    fogNear: 40,
    fogFar: 145,
    ambientSky: '#d3a8ff',
    ambientGround: '#3a2460',
    sunIntensity: 1.65,
  },
};
