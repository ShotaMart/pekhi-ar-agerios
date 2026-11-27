export type LegId = 'FL' | 'BL' | 'FR' | 'BR';

export type LegKeyCode = 'KeyQ' | 'KeyW' | 'KeyO' | 'KeyP';

export type LegPhase = 'stance' | 'swing' | 'airborne';

export type ZoneId = 'lab' | 'canyon' | 'bridge' | 'mothership';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface LegConfig {
  id: LegId;
  keyCode: LegKeyCode;
  label: string;
  georgianName: string;
  side: 'left' | 'right';
  end: 'front' | 'back';
  hipLocal: Vec3;
  stanceLocalOffset: Vec3;
  kneeOutwardBias: Vec3;
  highlightColor: string;
}

export interface LegTelemetry {
  id: LegId;
  keyCode: LegKeyCode;
  label: string;
  pressed: boolean;
  phase: LegPhase;
  grounded: boolean;
  footPos: Vec3;
  hipWorld: Vec3;
  stretchRatio: number;
}

export type GamePhase = 'ready' | 'playing' | 'finished';

export type CreatureEmotion = 'happy' | 'focused' | 'shocked' | 'dizzy' | 'flying';

export interface PhysicsSnapshot {
  torsoPos: Vec3;
  torsoQuat: Quat;
  torsoVel: Vec3;
  torsoAngVel: Vec3;
  yaw: number;
  groundedCount: number;
  isStumbling: boolean;
  isFallen: boolean;
  onSlimePuddle: boolean;
  inWindZone: boolean;
  squashY: number;
  emotion: CreatureEmotion;
  legs: Record<LegId, LegTelemetry>;
}

export interface ZoneTheme {
  id: ZoneId;
  georgianName: string;
  startZ: number;
  endZ: number;
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientSky: string;
  ambientGround: string;
  sunIntensity: number;
}

export interface DeckSpec {
  id: string;
  zone: ZoneId;
  x: number;
  zStart: number; // closer to 0 (larger Z)
  zEnd: number;   // further along -Z (smaller Z)
  yStart: number;
  yEnd: number;
  width: number;
  thickness: number;
  material: 'metal' | 'dirt' | 'wood' | 'asphalt' | 'alien';
  hasGuardRails: boolean;
  friction?: number;
  conveyorSpeedZ?: number; // negative pushes forward (-Z), positive pushes backward (+Z)
}

export interface HurdleSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  width: number;
  barRadius: number;
  barHeight: number;
  style: 'hazard' | 'wood' | 'laser' | 'chrome';
}

export interface SweeperSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  armLength: number;
  armRadius: number;
  angularSpeed: number;
  phaseOffset: number;
  heightOffset: number;
}

export interface TrampolineSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  radius: number;
  bounceVelocityY: number;
  forwardBoostZ: number;
}

export interface SlimePuddleSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  radiusX: number;
  radiusZ: number;
}

export interface SeesawSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  thickness: number;
}

export interface PendulumSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  pivotHeight: number;
  ropeLength: number;
  ballRadius: number;
  maxAngleRad: number;
  frequency: number;
  phaseOffset: number;
}

export interface MovingPlatformSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  thickness: number;
  moveAxis: 'x' | 'z' | 'y';
  amplitude: number;
  frequency: number;
  phaseOffset: number;
  material: 'metal' | 'wood' | 'alien';
}

export interface TurntableSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  radius: number;
  thickness: number;
  angularSpeed: number;
}

export interface WindZoneSpec {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  zStart: number;
  zEnd: number;
  forceX: number;
}

export interface CheckpointSpec {
  index: number;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
}

export interface CourseData {
  decks: DeckSpec[];
  hurdles: HurdleSpec[];
  sweepers: SweeperSpec[];
  trampolines: TrampolineSpec[];
  puddles: SlimePuddleSpec[];
  seesaws: SeesawSpec[];
  pendulums: PendulumSpec[];
  movingPlatforms: MovingPlatformSpec[];
  turntables: TurntableSpec[];
  windZones: WindZoneSpec[];
  checkpoints: CheckpointSpec[];
  finish: {
    x: number;
    y: number;
    z: number;
    radius: number;
  };
}
