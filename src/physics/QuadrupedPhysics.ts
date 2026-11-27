import RAPIER from '@dimforge/rapier3d-compat';
import {
  COURSE_CONFIG,
  LEG_ORDER,
  LEGS_CONFIG,
  PHYSICS_CONFIG,
} from '../config/physicsConfig';
import { COURSE_DATA, getSupportHeightAt } from '../course/courseLayout';
import type {
  LegId,
  LegPhase,
  LegTelemetry,
  MovingPlatformSpec,
  PendulumSpec,
  PhysicsSnapshot,
  Quat,
  SeesawSpec,
  SweeperSpec,
  TurntableSpec,
  Vec3,
} from '../types/game';

const WORLD_GROUPS = (0x0001 << 16) | 0xffff;
const TORSO_GROUPS = (0x0002 << 16) | 0x0001;
const FOOT_GROUPS = (0x0004 << 16) | 0x0001;

interface FootState {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  pressed: boolean;
  wasPressed: boolean;
  grounded: boolean;
  wasGrounded: boolean;
  onSlime: boolean;
  conveyorSpeedZ: number;
  phase: LegPhase;
  swingMemoryForward: number;
  activeDriveTimer: number;
  lastImpactSpeed: number;
}

interface SweeperRuntime {
  spec: SweeperSpec;
  body: RAPIER.RigidBody;
}

interface SeesawRuntime {
  spec: SeesawSpec;
  body: RAPIER.RigidBody;
}

interface PendulumRuntime {
  spec: PendulumSpec;
  body: RAPIER.RigidBody;
}

interface MovingPlatformRuntime {
  spec: MovingPlatformSpec;
  body: RAPIER.RigidBody;
}

interface TurntableRuntime {
  spec: TurntableSpec;
  body: RAPIER.RigidBody;
}

export interface ObstacleTransform {
  id: string;
  pos: Vec3;
  rot: Quat;
}

export interface StepEvents {
  landedLegs: Array<{ legId: LegId; impactSpeed: number }>;
  liftedLegs: LegId[];
  torsoBumpedObstacle: boolean;
  trampolineBounced: boolean;
  jumped: boolean;
  reachedCheckpoint: number | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rotateVecByQuat(v: Vec3, q: RAPIER.Rotation): Vec3 {
  const x = v.x;
  const y = v.y;
  const z = v.z;
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;

  const ix = qw * x + qy * z - qz * y;
  const iy = qw * y + qz * x - qx * z;
  const iz = qw * z + qx * y - qy * x;
  const iw = -qx * x - qy * y - qz * z;

  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}

function computeYawFromQuat(q: RAPIER.Rotation): number {
  const fwd = rotateVecByQuat({ x: 0, y: 0, z: -1 }, q);
  const horizLenSq = fwd.x * fwd.x + fwd.z * fwd.z;
  if (horizLenSq < 1e-5) {
    return 0;
  }
  return Math.atan2(-fwd.x, -fwd.z);
}

/**
 * 3D Rapier physics engine driving the B.O.B.-inspired 4-legged slime creature
 * across the 1,550m 4-biome course with conveyors, sweepers, seesaws, trampolines,
 * slippery slime pools, pendulums, moving platforms, turntables, wind, and checkpoints.
 */
export class QuadrupedPhysics {
  readonly world: RAPIER.World;
  readonly torso: RAPIER.RigidBody;
  readonly torsoCollider: RAPIER.Collider;
  private readonly obstacleColliders = new Set<number>();
  private readonly conveyorByCollider = new Map<number, number>();
  private readonly feet: Record<LegId, FootState>;

  private readonly sweepers: SweeperRuntime[] = [];
  private readonly seesaws: SeesawRuntime[] = [];
  private readonly pendulums: PendulumRuntime[] = [];
  private readonly movingPlatforms: MovingPlatformRuntime[] = [];
  private readonly turntables: TurntableRuntime[] = [];

  private simTimeSec = 0;
  private currentCheckpointIndex = 0;
  private trampolineCooldownSec = 0;
  private jumpCooldownSec = 0;
  private jumpCoyoteSec = 0;
  private onSlimePuddle = false;
  private inWindZone = false;
  private squashY = 1.0;
  private squashVelY = 0.0;
  private prevTorsoVelY = 0.0;

  private constructor(
    world: RAPIER.World,
    torso: RAPIER.RigidBody,
    torsoCollider: RAPIER.Collider,
    feet: Record<LegId, FootState>,
  ) {
    this.world = world;
    this.torso = torso;
    this.torsoCollider = torsoCollider;
    this.feet = feet;
  }

  static async create(): Promise<QuadrupedPhysics> {
    await RAPIER.init();
    return QuadrupedPhysics.createSync();
  }

  static createSync(): QuadrupedPhysics {
    const world = new RAPIER.World({ x: 0, y: PHYSICS_CONFIG.gravityY, z: 0 });
    world.timestep = PHYSICS_CONFIG.fixedDt;
    world.numSolverIterations = 8;
    world.numAdditionalFrictionIterations = 6;

    const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    // Torso rigid body
    const torsoDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(
        PHYSICS_CONFIG.spawnPos.x,
        PHYSICS_CONFIG.spawnPos.y,
        PHYSICS_CONFIG.spawnPos.z,
      )
      .setLinearDamping(PHYSICS_CONFIG.torsoLinearDamping)
      .setAngularDamping(PHYSICS_CONFIG.torsoAngularDamping)
      .setCcdEnabled(true)
      .setCanSleep(false);
    const torso = world.createRigidBody(torsoDesc);

    const torsoColDesc = RAPIER.ColliderDesc.capsule(
      PHYSICS_CONFIG.torsoCapsuleHalfLength,
      PHYSICS_CONFIG.torsoCapsuleRadius,
    )
      .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      .setMass(PHYSICS_CONFIG.torsoMass)
      .setFriction(0.75)
      .setRestitution(0.05)
      .setCollisionGroups(TORSO_GROUPS);
    const torsoCollider = world.createCollider(torsoColDesc, torso);

    // 4 independent dynamic foot bodies
    const feet = {} as Record<LegId, FootState>;
    for (const legId of LEG_ORDER) {
      const cfg = LEGS_CONFIG[legId];
      const fx = PHYSICS_CONFIG.spawnPos.x + cfg.hipLocal.x + cfg.stanceLocalOffset.x;
      const fy = Math.max(
        PHYSICS_CONFIG.footRadius,
        PHYSICS_CONFIG.spawnPos.y + cfg.hipLocal.y + cfg.stanceLocalOffset.y,
      );
      const fz = PHYSICS_CONFIG.spawnPos.z + cfg.hipLocal.z + cfg.stanceLocalOffset.z;

      const footDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(fx, fy, fz)
        .setLinearDamping(PHYSICS_CONFIG.footLinearDamping)
        .setAngularDamping(PHYSICS_CONFIG.footAngularDamping)
        .setCcdEnabled(true)
        .setCanSleep(false);
      const body = world.createRigidBody(footDesc);

      const footColDesc = RAPIER.ColliderDesc.ball(PHYSICS_CONFIG.footRadius)
        .setMass(PHYSICS_CONFIG.footMass)
        .setFriction(PHYSICS_CONFIG.footStanceFriction)
        .setRestitution(PHYSICS_CONFIG.footRestitution)
        .setCollisionGroups(FOOT_GROUPS);
      const collider = world.createCollider(footColDesc, body);

      feet[legId] = {
        body,
        collider,
        pressed: false,
        wasPressed: false,
        grounded: true,
        wasGrounded: true,
        onSlime: false,
        conveyorSpeedZ: 0,
        phase: 'stance',
        swingMemoryForward: 0,
        activeDriveTimer: 0,
        lastImpactSpeed: 0,
      };
    }

    const sim = new QuadrupedPhysics(world, torso, torsoCollider, feet);
    sim.buildCourseColliders(staticBody);
    sim.reset(0, true);
    return sim;
  }

  private buildCourseColliders(staticBody: RAPIER.RigidBody): void {
    // 1. Static Decks (sloped or flat) + Side Guardrails
    for (const d of COURSE_DATA.decks) {
      const dz = d.zStart - d.zEnd;
      const dy = d.yEnd - d.yStart;
      const slopeLen = Math.hypot(dz, dy);
      // Moving along -Z from zStart to zEnd: positive pitch around +X lifts the -Z end when dy > 0
      const pitch = Math.atan2(dy, dz);
      const halfAngle = pitch * 0.5;
      const centerZ = (d.zStart + d.zEnd) * 0.5;
      const centerY = (d.yStart + d.yEnd) * 0.5 - d.thickness * 0.5;

      const deckColDesc = RAPIER.ColliderDesc.cuboid(
        d.width * 0.5,
        d.thickness * 0.5,
        slopeLen * 0.5,
      )
        .setTranslation(d.x, centerY, centerZ)
        .setRotation({ x: Math.sin(halfAngle), y: 0, z: 0, w: Math.cos(halfAngle) })
        .setFriction(d.friction ?? 1.6)
        .setRestitution(0.0)
        .setCollisionGroups(WORLD_GROUPS);
      const col = this.world.createCollider(deckColDesc, staticBody);

      if (d.conveyorSpeedZ) {
        this.conveyorByCollider.set(col.handle, d.conveyorSpeedZ);
      }

      if (d.hasGuardRails) {
        for (const side of [-1, 1]) {
          const railDesc = RAPIER.ColliderDesc.cuboid(0.16, 0.72, slopeLen * 0.5)
            .setTranslation(d.x + side * (d.width * 0.5 + 0.08), centerY + d.thickness * 0.5 + 0.65, centerZ)
            .setRotation({ x: Math.sin(halfAngle), y: 0, z: 0, w: Math.cos(halfAngle) })
            .setFriction(0.35)
            .setCollisionGroups(WORLD_GROUPS);
          this.world.createCollider(railDesc, staticBody);
        }
      }
    }

    // 2. Hurdles
    for (const h of COURSE_DATA.hurdles) {
      const halfSpan = Math.max(0.1, h.width * 0.5 - h.barRadius);
      const barDesc = RAPIER.ColliderDesc.capsule(halfSpan, h.barRadius)
        .setTranslation(h.x, h.y + h.barHeight, h.z)
        .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
        .setFriction(0.85)
        .setCollisionGroups(WORLD_GROUPS);
      const barCol = this.world.createCollider(barDesc, staticBody);
      this.obstacleColliders.add(barCol.handle);

      for (const side of [-1, 1]) {
        const postDesc = RAPIER.ColliderDesc.cylinder(0.22, 0.13)
          .setTranslation(h.x + side * (h.width * 0.5 - 0.06), h.y + 0.22, h.z)
          .setFriction(0.8)
          .setCollisionGroups(WORLD_GROUPS);
        const postCol = this.world.createCollider(postDesc, staticBody);
        this.obstacleColliders.add(postCol.handle);
      }
    }

    // 3. Kinematic Rotating Sweepers
    for (const sw of COURSE_DATA.sweepers) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          sw.x,
          sw.y + sw.heightOffset,
          sw.z,
        ),
      );
      const colDesc = RAPIER.ColliderDesc.capsule(sw.armLength, sw.armRadius)
        .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
        .setFriction(0.6)
        .setRestitution(0.25)
        .setCollisionGroups(WORLD_GROUPS);
      const col = this.world.createCollider(colDesc, body);
      this.obstacleColliders.add(col.handle);
      this.sweepers.push({ spec: sw, body });
    }

    // 4. Dynamic Hinged Seesaws
    for (const ss of COURSE_DATA.seesaws) {
      const anchor = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(ss.x, ss.y - ss.thickness * 0.5, ss.z),
      );
      const plank = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(ss.x, ss.y - ss.thickness * 0.5, ss.z)
          .setAngularDamping(2.5)
          .setCanSleep(true),
      );
      const plankCol = RAPIER.ColliderDesc.cuboid(ss.width * 0.5, ss.thickness * 0.5, ss.length * 0.5)
        .setDensity(1.5)
        .setFriction(1.7)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(plankCol, plank);

      const jointData = RAPIER.JointData.revolute(
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
      );
      const joint = this.world.createImpulseJoint(
        jointData,
        anchor,
        plank,
        true,
      ) as RAPIER.RevoluteImpulseJoint;
      joint.setLimits(-0.28, 0.28);
      joint.configureMotorPosition(0, 20.0, 6.0);

      this.seesaws.push({ spec: ss, body: plank });
    }

    // 5. Kinematic Pendulum Wrecking Balls
    for (const p of COURSE_DATA.pendulums) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          p.x,
          p.y + p.pivotHeight - p.ropeLength,
          p.z,
        ),
      );
      const colDesc = RAPIER.ColliderDesc.ball(p.ballRadius)
        .setFriction(0.5)
        .setRestitution(0.35)
        .setCollisionGroups(WORLD_GROUPS);
      const col = this.world.createCollider(colDesc, body);
      this.obstacleColliders.add(col.handle);
      this.pendulums.push({ spec: p, body });
    }

    // 6. Kinematic Moving Platforms
    for (const mp of COURSE_DATA.movingPlatforms) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          mp.x,
          mp.y - mp.thickness * 0.5,
          mp.z,
        ),
      );
      const colDesc = RAPIER.ColliderDesc.cuboid(mp.width * 0.5, mp.thickness * 0.5, mp.length * 0.5)
        .setFriction(1.9)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(colDesc, body);
      this.movingPlatforms.push({ spec: mp, body });
    }

    // 7. Kinematic Rotating Turntables
    for (const tt of COURSE_DATA.turntables) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          tt.x,
          tt.y - tt.thickness * 0.5,
          tt.z,
        ),
      );
      const colDesc = RAPIER.ColliderDesc.cylinder(tt.thickness * 0.5, tt.radius)
        .setFriction(1.85)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(colDesc, body);
      this.turntables.push({ spec: tt, body });
    }

    // 8. Finish Trophy Bowl Collider
    const fin = COURSE_DATA.finish;
    const bowlDesc = RAPIER.ColliderDesc.cylinder(0.32, 0.85)
      .setTranslation(fin.x, fin.y + 0.34, fin.z)
      .setFriction(0.8)
      .setCollisionGroups(WORLD_GROUPS);
    this.world.createCollider(bowlDesc, staticBody);
  }

  getCurrentCheckpointIndex(): number {
    return this.currentCheckpointIndex;
  }

  reset(checkpointIndex = 0, fullResetTime = true): void {
    const clampedIdx = Math.max(0, Math.min(COURSE_DATA.checkpoints.length - 1, checkpointIndex));
    this.currentCheckpointIndex = clampedIdx;
    const cp = COURSE_DATA.checkpoints[clampedIdx];
    // Spawn slightly ahead of non-zero checkpoint gates so the camera never sits behind the gate crossbar
    const spawnZ = clampedIdx > 0 ? cp.z - 2.0 : cp.z;
    const spawnY = (getSupportHeightAt(cp.x, spawnZ) ?? cp.y) + PHYSICS_CONFIG.spawnPos.y;
    const spawnPos: Vec3 = {
      x: cp.x,
      y: spawnY,
      z: spawnZ,
    };

    if (fullResetTime) {
      this.simTimeSec = 0;
    }
    this.trampolineCooldownSec = 0;
    this.jumpCooldownSec = 0;
    this.jumpCoyoteSec = 0;
    this.onSlimePuddle = false;
    this.inWindZone = false;
    this.squashY = 1.0;
    this.squashVelY = 0.0;
    this.prevTorsoVelY = 0.0;

    this.torso.setTranslation(spawnPos, true);
    this.torso.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.torso.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.torso.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.torso.resetForces(true);
    this.torso.resetTorques(true);

    for (const legId of LEG_ORDER) {
      const cfg = LEGS_CONFIG[legId];
      const foot = this.feet[legId];
      const fx = spawnPos.x + cfg.hipLocal.x + cfg.stanceLocalOffset.x;
      const fz = spawnPos.z + cfg.hipLocal.z + cfg.stanceLocalOffset.z;
      const deckY = getSupportHeightAt(fx, fz) ?? cp.y;
      const fy = deckY + PHYSICS_CONFIG.footRadius + 0.005;

      foot.body.setTranslation({ x: fx, y: fy, z: fz }, true);
      foot.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      foot.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      foot.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      foot.body.resetForces(true);
      foot.body.resetTorques(true);
      foot.collider.setFriction(PHYSICS_CONFIG.footStanceFriction);

      foot.pressed = false;
      foot.wasPressed = false;
      foot.grounded = true;
      foot.wasGrounded = true;
      foot.onSlime = false;
      foot.conveyorSpeedZ = 0;
      foot.phase = 'stance';
      foot.swingMemoryForward = 0;
      foot.activeDriveTimer = 0;
      foot.lastImpactSpeed = 0;
    }

    // Reset seesaws near the spawn point so respawns never start tilted awkwardly
    for (const ss of this.seesaws) {
      if (Math.abs(ss.spec.z - spawnPos.z) < 40) {
        ss.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        ss.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    this.updateKinematicObstacles(spawnPos.z, true);
    this.world.propagateModifiedBodyPositionsToColliders();

    for (let i = 0; i < 40; i++) {
      this.step({ FL: false, BL: false, FR: false, BR: false });
    }
    this.torso.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.torso.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const legId of LEG_ORDER) {
      this.feet[legId].body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.feet[legId].body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  step(pressedLegs: Record<LegId, boolean>, jumpRequested = false): StepEvents {
    const dt = PHYSICS_CONFIG.fixedDt;
    this.simTimeSec += dt;
    if (this.trampolineCooldownSec > 0) {
      this.trampolineCooldownSec = Math.max(0, this.trampolineCooldownSec - dt);
    }
    if (this.jumpCooldownSec > 0) {
      this.jumpCooldownSec = Math.max(0, this.jumpCooldownSec - dt);
    }
    if (this.jumpCoyoteSec > 0) {
      this.jumpCoyoteSec = Math.max(0, this.jumpCoyoteSec - dt);
    }

    const torsoPos = this.torso.translation();
    const torsoQuat = this.torso.rotation();
    const torsoVel = this.torso.linvel();
    const torsoAngVel = this.torso.angvel();
    const yaw = computeYawFromQuat(torsoQuat);

    // Update kinematic obstacles near player
    this.updateKinematicObstacles(torsoPos.z, false);

    // Squash & stretch spring driven by vertical acceleration
    const accelY = (torsoVel.y - this.prevTorsoVelY) / dt;
    this.prevTorsoVelY = torsoVel.y;
    if (Math.abs(accelY) > 18) {
      this.squashVelY -= clamp(accelY * 0.008, -1.8, 1.8);
    }
    const springF = (1.0 - this.squashY) * 85.0 - this.squashVelY * 11.5;
    this.squashVelY += springF * dt;
    this.squashY = clamp(this.squashY + this.squashVelY * dt, 0.66, 1.34);

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    this.torso.resetForces(true);
    this.torso.resetTorques(true);

    const landedLegs: Array<{ legId: LegId; impactSpeed: number }> = [];
    const liftedLegs: LegId[] = [];
    let torsoBumpedObstacle = false;
    let trampolineBounced = false;
    let jumped = false;
    let reachedCheckpoint: number | null = null;

    // 1. Update contact status, slime puddles, and conveyor belt contact
    let groundedCount = 0;
    let anySlime = false;
    let avgConveyorZ = 0;
    let conveyorTouches = 0;

    for (const legId of LEG_ORDER) {
      const foot = this.feet[legId];
      foot.wasGrounded = foot.grounded;
      const contact = this.detectFootContact(foot.collider);
      foot.grounded = contact.grounded;
      foot.conveyorSpeedZ = contact.conveyorSpeedZ;
      if (foot.grounded) {
        groundedCount++;
        if (Math.abs(contact.conveyorSpeedZ) > 0.01) {
          avgConveyorZ += contact.conveyorSpeedZ;
          conveyorTouches++;
        }
      }
      const fp = foot.body.translation();
      foot.onSlime = foot.grounded && this.isPointOnSlimePuddle(fp.x, fp.y, fp.z);
      if (foot.onSlime) anySlime = true;
    }
    this.onSlimePuddle = anySlime;

    // Check torso bump against obstacles
    this.world.contactPairsWith(this.torsoCollider, (other) => {
      if (this.obstacleColliders.has(other.handle)) {
        this.world.contactPair(this.torsoCollider, other, (manifold) => {
          if (manifold.numContacts() > 0 && manifold.contactDist(0) <= 0.025) {
            torsoBumpedObstacle = true;
          }
        });
      }
    });

    // 2. Apply leg actuators
    for (const legId of LEG_ORDER) {
      const cfg = LEGS_CONFIG[legId];
      const foot = this.feet[legId];
      foot.body.resetForces(true);

      foot.wasPressed = foot.pressed;
      foot.pressed = pressedLegs[legId];

      if (foot.pressed && !foot.wasPressed) {
        liftedLegs.push(legId);
        this.squashVelY += 0.45;
      }

      if (foot.grounded && !foot.wasGrounded && !foot.pressed) {
        const downSpeed = Math.max(0, -foot.body.linvel().y);
        foot.lastImpactSpeed = downSpeed;
        landedLegs.push({ legId, impactSpeed: downSpeed });
        this.squashVelY -= clamp(downSpeed * 0.32, 0.15, 2.8);
        if (downSpeed > 1.8) {
          // Mild Jello wobble only on heavy jump landings so regular steps never flip the torso
          const phaseSeed = this.simTimeSec * 11.7 + (legId === 'FL' ? 0.5 : legId === 'FR' ? 2.1 : legId === 'BL' ? 3.8 : 5.2);
          const wobbleStrength = clamp((downSpeed - 1.8) * 0.08, 0.02, 0.18);
          this.torso.applyTorqueImpulse(
            {
              x: Math.sin(phaseSeed) * wobbleStrength,
              y: 0,
              z: Math.cos(phaseSeed * 0.7) * wobbleStrength,
            },
            true,
          );
        }
        if (foot.swingMemoryForward > 0.12) {
          foot.activeDriveTimer = PHYSICS_CONFIG.activeDriveDurationSec;
        }
      }

      if (foot.activeDriveTimer > 0) {
        foot.activeDriveTimer = Math.max(0, foot.activeDriveTimer - dt);
      }

      const hipRel = rotateVecByQuat(cfg.hipLocal, torsoQuat);
      const hipWorld: Vec3 = {
        x: torsoPos.x + hipRel.x,
        y: torsoPos.y + hipRel.y,
        z: torsoPos.z + hipRel.z,
      };
      const footPos = foot.body.translation();
      const footVel = foot.body.linvel();

      const hipVel: Vec3 = {
        x: torsoVel.x + (torsoAngVel.y * hipRel.z - torsoAngVel.z * hipRel.y),
        y: torsoVel.y + (torsoAngVel.z * hipRel.x - torsoAngVel.x * hipRel.z),
        z: torsoVel.z + (torsoAngVel.x * hipRel.y - torsoAngVel.y * hipRel.x),
      };

      const relVel: Vec3 = {
        x: footVel.x - hipVel.x,
        y: footVel.y - hipVel.y,
        z: footVel.z - hipVel.z,
      };

      let targetWorld: Vec3;
      let force: Vec3;

      if (foot.pressed) {
        foot.phase = 'swing';
        foot.activeDriveTimer = 0;
        foot.swingMemoryForward = PHYSICS_CONFIG.swingTargetForward;
        foot.collider.setFriction(PHYSICS_CONFIG.footSwingFriction);

        const forwardReach = PHYSICS_CONFIG.swingTargetForward;
        const sideOffset = cfg.stanceLocalOffset.x;
        targetWorld = {
          x: hipWorld.x + fwdX * forwardReach + rightX * sideOffset,
          y: hipWorld.y + PHYSICS_CONFIG.swingTargetLiftFromHip,
          z: hipWorld.z + fwdZ * forwardReach + rightZ * sideOffset,
        };

        force = {
          x: (targetWorld.x - footPos.x) * PHYSICS_CONFIG.swingStiffness - relVel.x * PHYSICS_CONFIG.swingDamping,
          y: (targetWorld.y - footPos.y) * PHYSICS_CONFIG.swingStiffness - relVel.y * PHYSICS_CONFIG.swingDamping,
          z: (targetWorld.z - footPos.z) * PHYSICS_CONFIG.swingStiffness - relVel.z * PHYSICS_CONFIG.swingDamping,
        };
      } else {
        foot.phase = foot.grounded ? 'stance' : 'airborne';
        foot.collider.setFriction(
          foot.onSlime ? PHYSICS_CONFIG.footSlipperyFriction : PHYSICS_CONFIG.footStanceFriction,
        );

        if (!foot.grounded) {
          foot.swingMemoryForward = Math.max(0, foot.swingMemoryForward - dt * 0.45);
        } else {
          foot.swingMemoryForward = Math.max(0, foot.swingMemoryForward - dt * 1.4);
        }

        // Only pull torso forward during activeDriveTimer after a real step;
        // at idle rest, center directly beneath neutral stance offset so creature never creeps!
        const forwardTarget =
          foot.grounded && foot.activeDriveTimer > 0
            ? PHYSICS_CONFIG.stanceStrokeBack
            : !foot.grounded
              ? foot.swingMemoryForward - cfg.stanceLocalOffset.z
              : -cfg.stanceLocalOffset.z;
        const sideOffset = cfg.stanceLocalOffset.x;

        targetWorld = {
          x: hipWorld.x + fwdX * forwardTarget + rightX * sideOffset,
          y: hipWorld.y + PHYSICS_CONFIG.stanceTargetVerticalFromHip,
          z: hipWorld.z + fwdZ * forwardTarget + rightZ * sideOffset,
        };

        const dx = footPos.x - hipWorld.x;
        const dz = footPos.z - hipWorld.z;
        const footAhead = dx * fwdX + dz * fwdZ;

        let horizStiffness: number;
        if (!foot.grounded) {
          horizStiffness = PHYSICS_CONFIG.swingStiffness * 0.65;
        } else if (foot.activeDriveTimer > 0 && footAhead > -0.1) {
          horizStiffness = PHYSICS_CONFIG.stanceHorizDriveStiffness;
        } else if (footAhead < -PHYSICS_CONFIG.stanceComfortBackLimit) {
          horizStiffness = PHYSICS_CONFIG.stanceHorizOverstretchStiffness;
        } else {
          horizStiffness = PHYSICS_CONFIG.stanceHorizIdleStiffness;
        }

        force = {
          x: (targetWorld.x - footPos.x) * horizStiffness - relVel.x * PHYSICS_CONFIG.stanceHorizDamping,
          y:
            (targetWorld.y - footPos.y) * PHYSICS_CONFIG.stanceVertStiffness -
            relVel.y * PHYSICS_CONFIG.stanceVertDamping,
          z: (targetWorld.z - footPos.z) * horizStiffness - relVel.z * PHYSICS_CONFIG.stanceHorizDamping,
        };
      }

      // Elastic tether safety
      const diffX = footPos.x - hipWorld.x;
      const diffY = footPos.y - hipWorld.y;
      const diffZ = footPos.z - hipWorld.z;
      const dist = Math.hypot(diffX, diffY, diffZ);
      if (dist > PHYSICS_CONFIG.maxFootStretchDistance && dist > 1e-4) {
        const excess = dist - PHYSICS_CONFIG.maxFootStretchDistance;
        const nx = diffX / dist;
        const ny = diffY / dist;
        const nz = diffZ / dist;
        const radialVel = relVel.x * nx + relVel.y * ny + relVel.z * nz;
        const tetherMag =
          excess * PHYSICS_CONFIG.tetherStiffness + Math.max(0, radialVel) * PHYSICS_CONFIG.tetherDamping;
        force.x -= nx * tetherMag;
        force.y -= ny * tetherMag;
        force.z -= nz * tetherMag;
      }

      const fMag = Math.hypot(force.x, force.y, force.z);
      if (fMag > PHYSICS_CONFIG.maxActuatorForce) {
        const scale = PHYSICS_CONFIG.maxActuatorForce / fMag;
        force.x *= scale;
        force.y *= scale;
        force.z *= scale;
      }

      foot.body.addForce(force, true);

      const rx = -force.x * PHYSICS_CONFIG.maxReactionFractionToTorso;
      const ry = -force.y * PHYSICS_CONFIG.maxReactionFractionToTorso;
      const rz = -force.z * PHYSICS_CONFIG.maxReactionFractionToTorso;
      // Shorter reaction lever during swing prevents lifting 1-2 legs from somersaulting the creature
      const leverScale = foot.pressed ? 0.35 : 0.78;
      const torqueBlendPoint = {
        x: torsoPos.x + hipRel.x * leverScale,
        y: torsoPos.y + hipRel.y * leverScale,
        z: torsoPos.z + hipRel.z * leverScale,
      };
      this.torso.addForceAtPoint({ x: rx, y: ry, z: rz }, torqueBlendPoint, true);
    }

    // 3. Conveyor belt surface transport
    if (conveyorTouches > 0) {
      const beltZ = avgConveyorZ / conveyorTouches;
      const beltAssist = (beltZ - torsoVel.z) * 18.0;
      this.torso.addForce({ x: 0, y: 0, z: beltAssist }, true);
      for (const legId of LEG_ORDER) {
        const foot = this.feet[legId];
        if (Math.abs(foot.conveyorSpeedZ) > 0.01) {
          const fv = foot.body.linvel();
          foot.body.addForce({ x: 0, y: 0, z: (foot.conveyorSpeedZ - fv.z) * 16.0 }, true);
        }
      }
    }

    // 4. Wind zones (Zone 3 suspension bridge gusts)
    this.inWindZone = false;
    for (const wz of COURSE_DATA.windZones) {
      if (torsoPos.z <= wz.zStart && torsoPos.z >= wz.zEnd && Math.abs(torsoPos.y - wz.y) < 3.5) {
        this.torso.addForce({ x: wz.forceX, y: 0, z: 0 }, true);
        this.inWindZone = true;
        break;
      }
    }

    // 5. Bouncy Green Jelly Trampoline Pads
    if (this.trampolineCooldownSec <= 0) {
      for (const tr of COURSE_DATA.trampolines) {
        const torsoOverlaps =
          Math.hypot(torsoPos.x - tr.x, torsoPos.z - tr.z) <= tr.radius + 0.35 &&
          torsoPos.y >= tr.y - 0.3 &&
          torsoPos.y <= tr.y + 1.15;
        let footOverlaps = false;
        for (const legId of LEG_ORDER) {
          const fp = this.feet[legId].body.translation();
          if (
            Math.hypot(fp.x - tr.x, fp.z - tr.z) <= tr.radius + 0.2 &&
            Math.abs(fp.y - (tr.y + PHYSICS_CONFIG.footRadius)) < 0.45
          ) {
            footOverlaps = true;
            break;
          }
        }
        if (torsoOverlaps || footOverlaps) {
          const launchZ = Math.min(torsoVel.z, tr.forwardBoostZ);
          this.torso.setLinvel({ x: torsoVel.x * 0.85, y: tr.bounceVelocityY, z: launchZ }, true);
          for (const legId of LEG_ORDER) {
            const fv = this.feet[legId].body.linvel();
            this.feet[legId].body.setLinvel(
              { x: fv.x * 0.7, y: tr.bounceVelocityY * 0.92, z: launchZ },
              true,
            );
          }
          this.trampolineCooldownSec = 0.55;
          this.squashY = 0.68;
          this.squashVelY = 2.6;
          trampolineBounced = true;
          break;
        }
      }
    }

    // 5b. Spacebar Jelly Jump (requires grounded feet or coyote window + cooldown)
    if (groundedCount >= 2) {
      this.jumpCoyoteSec = PHYSICS_CONFIG.jumpCoyoteTimeSec;
    }
    if (
      jumpRequested &&
      this.jumpCooldownSec <= 0 &&
      (groundedCount >= 2 || this.jumpCoyoteSec > 0)
    ) {
      const jumpVx = torsoVel.x * 0.92 + fwdX * PHYSICS_CONFIG.jumpForwardBoost;
      const jumpVz = torsoVel.z * 0.92 + fwdZ * PHYSICS_CONFIG.jumpForwardBoost;
      this.torso.setLinvel({ x: jumpVx, y: PHYSICS_CONFIG.jumpVelocityY, z: jumpVz }, true);
      for (const legId of LEG_ORDER) {
        this.feet[legId].body.setLinvel(
          {
            x: torsoVel.x * 0.85 + fwdX * PHYSICS_CONFIG.jumpForwardBoost,
            y: PHYSICS_CONFIG.jumpVelocityY * 0.94,
            z: torsoVel.z * 0.85 + fwdZ * PHYSICS_CONFIG.jumpForwardBoost,
          },
          true,
        );
      }
      this.jumpCooldownSec = PHYSICS_CONFIG.jumpCooldownSec;
      this.jumpCoyoteSec = 0;
      this.squashY = 0.68;
      this.squashVelY = 2.8;
      jumped = true;
    }

    // 6. Ground-gated robust balance & forward-facing self-righting assist
    if (groundedCount > 0) {
      const supportFactor = groundedCount / 4;
      const localUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, torsoQuat);
      let restoreX = -localUp.z;
      let restoreZ = localUp.x;
      // If tilted near/past 90 deg, normalize & amplify restore vector so creature never gets stuck upside-down
      if (localUp.y < 0.25) {
        const horizMag = Math.hypot(restoreX, restoreZ);
        if (horizMag > 1e-4) {
          restoreX /= horizMag;
          restoreZ /= horizMag;
        } else {
          restoreX = 1.0;
          restoreZ = 0.0;
        }
      }

      const assistScale = supportFactor * (groundedCount === 1 ? 0.55 : groundedCount === 2 ? 0.85 : 1.0);
      const tx =
        restoreX * PHYSICS_CONFIG.uprightAssistGain * assistScale -
        torsoAngVel.x * PHYSICS_CONFIG.uprightAssistDamping * assistScale;
      const tz =
        restoreZ * PHYSICS_CONFIG.uprightAssistGain * assistScale -
        torsoAngVel.z * PHYSICS_CONFIG.uprightAssistDamping * assistScale;

      let ty = 0;
      if (groundedCount >= 1) {
        const yawAssistScale = groundedCount >= 3 ? 1.0 : groundedCount === 2 ? 0.75 : 0.45;
        ty =
          -yaw * PHYSICS_CONFIG.yawAssistGain * yawAssistScale -
          torsoAngVel.y * PHYSICS_CONFIG.yawAssistDamping * yawAssistScale;
      }

      this.torso.addTorque({ x: tx, y: ty, z: tz }, true);
    }

    // 6b. Idle parking brake: when no keys are held, >=3 feet rest on non-slippery static ground,
    // and speed is already low, apply gentle linear damping so creature never creeps unprompted.
    const anyPressed = pressedLegs.FL || pressedLegs.BL || pressedLegs.FR || pressedLegs.BR;
    if (
      !jumped &&
      !anyPressed &&
      groundedCount >= 3 &&
      !this.onSlimePuddle &&
      !this.inWindZone &&
      conveyorTouches === 0
    ) {
      const horizSpeed = Math.hypot(torsoVel.x, torsoVel.z);
      if (horizSpeed < 0.35) {
        this.torso.addForce({ x: -torsoVel.x * 42, y: 0, z: -torsoVel.z * 42 }, true);
        for (const legId of LEG_ORDER) {
          const f = this.feet[legId];
          if (f.activeDriveTimer <= 0 && f.grounded) {
            const fv = f.body.linvel();
            f.body.addForce({ x: -fv.x * 16, y: 0, z: -fv.z * 16 }, true);
          }
        }
      }
    }

    // 7. Advance Rapier world
    this.world.step();

    // 8. Safety clamps
    this.clampBodyVelocities(this.torso);
    for (const legId of LEG_ORDER) {
      this.clampBodyVelocities(this.feet[legId].body);
    }

    // 9. Checkpoint advancement check
    const postPos = this.torso.translation();
    for (let i = this.currentCheckpointIndex + 1; i < COURSE_DATA.checkpoints.length; i++) {
      const cp = COURSE_DATA.checkpoints[i];
      if (postPos.z <= cp.z + 1.2 && Math.abs(postPos.y - cp.y) < 5.0) {
        this.currentCheckpointIndex = cp.index;
        reachedCheckpoint = cp.index;
      }
    }

    return {
      landedLegs,
      liftedLegs,
      torsoBumpedObstacle,
      trampolineBounced,
      jumped,
      reachedCheckpoint,
    };
  }

  getDynamicObstacleTransforms(): ObstacleTransform[] {
    const out: ObstacleTransform[] = [];
    const pushBody = (id: string, body: RAPIER.RigidBody): void => {
      const p = body.translation();
      const r = body.rotation();
      out.push({
        id,
        pos: { x: p.x, y: p.y, z: p.z },
        rot: { x: r.x, y: r.y, z: r.z, w: r.w },
      });
    };
    for (const sw of this.sweepers) pushBody(sw.spec.id, sw.body);
    for (const ss of this.seesaws) pushBody(ss.spec.id, ss.body);
    for (const p of this.pendulums) pushBody(p.spec.id, p.body);
    for (const mp of this.movingPlatforms) pushBody(mp.spec.id, mp.body);
    for (const tt of this.turntables) pushBody(tt.spec.id, tt.body);
    return out;
  }

  shouldRespawnFallen(torsoPos: Vec3): boolean {
    const cp = COURSE_DATA.checkpoints[this.currentCheckpointIndex];
    const supportY = getSupportHeightAt(torsoPos.x, torsoPos.z);
    const refY = supportY ?? cp.y;
    return torsoPos.y < refY - COURSE_CONFIG.fallDropOffset || torsoPos.y < -14;
  }

  getSnapshot(): PhysicsSnapshot {
    const torsoPos = this.torso.translation();
    const torsoQuat = this.torso.rotation();
    const torsoVel = this.torso.linvel();
    const torsoAngVel = this.torso.angvel();
    const yaw = computeYawFromQuat(torsoQuat);
    const localUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, torsoQuat);
    const tiltRad = Math.acos(clamp(localUp.y, -1, 1));

    const legs = {} as Record<LegId, LegTelemetry>;
    let groundedCount = 0;

    for (const legId of LEG_ORDER) {
      const cfg = LEGS_CONFIG[legId];
      const foot = this.feet[legId];
      const hipRel = rotateVecByQuat(cfg.hipLocal, torsoQuat);
      const hipWorld: Vec3 = {
        x: torsoPos.x + hipRel.x,
        y: torsoPos.y + hipRel.y,
        z: torsoPos.z + hipRel.z,
      };
      const fp = foot.body.translation();
      const dist = Math.hypot(fp.x - hipWorld.x, fp.y - hipWorld.y, fp.z - hipWorld.z);
      if (foot.grounded) groundedCount++;

      legs[legId] = {
        id: legId,
        keyCode: cfg.keyCode,
        label: cfg.label,
        pressed: foot.pressed,
        phase: foot.phase,
        grounded: foot.grounded,
        footPos: { x: fp.x, y: fp.y, z: fp.z },
        hipWorld,
        stretchRatio: dist / PHYSICS_CONFIG.maxFootStretchDistance,
      };
    }

    const supportY = getSupportHeightAt(torsoPos.x, torsoPos.z) ?? 0;
    const isFallen = torsoPos.y - supportY < PHYSICS_CONFIG.fallenTorsoHeightY || tiltRad > 1.05;
    const isStumbling =
      isFallen || tiltRad > PHYSICS_CONFIG.stumbleTiltThresholdRad || groundedCount === 0;

    const anyPressedNow =
      this.feet.FL.pressed ||
      this.feet.BL.pressed ||
      this.feet.FR.pressed ||
      this.feet.BR.pressed;

    let emotion: PhysicsSnapshot['emotion'] = 'happy';
    if (groundedCount === 0 && torsoVel.y > 2.2) {
      emotion = 'flying';
    } else if (isStumbling) {
      emotion = 'shocked';
    } else if (this.onSlimePuddle) {
      emotion = 'dizzy';
    } else if (anyPressedNow) {
      emotion = 'focused';
    }

    return {
      torsoPos: { x: torsoPos.x, y: torsoPos.y, z: torsoPos.z },
      torsoQuat: { x: torsoQuat.x, y: torsoQuat.y, z: torsoQuat.z, w: torsoQuat.w },
      torsoVel: { x: torsoVel.x, y: torsoVel.y, z: torsoVel.z },
      torsoAngVel: { x: torsoAngVel.x, y: torsoAngVel.y, z: torsoAngVel.z },
      yaw,
      groundedCount,
      isStumbling,
      isFallen,
      onSlimePuddle: this.onSlimePuddle,
      inWindZone: this.inWindZone,
      squashY: this.squashY,
      emotion,
      legs,
    };
  }

  dispose(): void {
    this.world.free();
  }

  private updateKinematicObstacles(playerZ: number, immediate: boolean): void {
    const t = this.simTimeSec;

    for (const sw of this.sweepers) {
      if (!immediate && Math.abs(sw.spec.z - playerZ) > 95) continue;
      const ang = t * sw.spec.angularSpeed + sw.spec.phaseOffset;
      const rot = { x: 0, y: Math.sin(ang * 0.5), z: 0, w: Math.cos(ang * 0.5) };
      if (immediate) {
        sw.body.setRotation(rot, true);
      } else {
        sw.body.setNextKinematicRotation(rot);
      }
    }

    for (const p of this.pendulums) {
      if (!immediate && Math.abs(p.spec.z - playerZ) > 95) continue;
      const swingAngle =
        Math.sin(t * p.spec.frequency + p.spec.phaseOffset) * p.spec.maxAngleRad;
      const bx = p.spec.x + Math.sin(swingAngle) * p.spec.ropeLength;
      const by = p.spec.y + p.spec.pivotHeight - Math.cos(swingAngle) * p.spec.ropeLength;
      const pos = { x: bx, y: by, z: p.spec.z };
      if (immediate) {
        p.body.setTranslation(pos, true);
      } else {
        p.body.setNextKinematicTranslation(pos);
      }
    }

    for (const mp of this.movingPlatforms) {
      if (!immediate && Math.abs(mp.spec.z - playerZ) > 95) continue;
      const offset = Math.sin(t * mp.spec.frequency + mp.spec.phaseOffset) * mp.spec.amplitude;
      const pos = {
        x: mp.spec.x + (mp.spec.moveAxis === 'x' ? offset : 0),
        y: mp.spec.y - mp.spec.thickness * 0.5 + (mp.spec.moveAxis === 'y' ? offset : 0),
        z: mp.spec.z + (mp.spec.moveAxis === 'z' ? offset : 0),
      };
      if (immediate) {
        mp.body.setTranslation(pos, true);
      } else {
        mp.body.setNextKinematicTranslation(pos);
      }
    }

    for (const tt of this.turntables) {
      if (!immediate && Math.abs(tt.spec.z - playerZ) > 95) continue;
      const ang = t * tt.spec.angularSpeed;
      const rot = { x: 0, y: Math.sin(ang * 0.5), z: 0, w: Math.cos(ang * 0.5) };
      if (immediate) {
        tt.body.setRotation(rot, true);
      } else {
        tt.body.setNextKinematicRotation(rot);
      }
    }
  }

  private isPointOnSlimePuddle(x: number, y: number, z: number): boolean {
    for (const p of COURSE_DATA.puddles) {
      if (Math.abs(y - (p.y + PHYSICS_CONFIG.footRadius)) > 0.45) continue;
      const nx = (x - p.x) / p.radiusX;
      const nz = (z - p.z) / p.radiusZ;
      if (nx * nx + nz * nz <= 1.0) {
        return true;
      }
    }
    return false;
  }

  private detectFootContact(footCollider: RAPIER.Collider): {
    grounded: boolean;
    conveyorSpeedZ: number;
  } {
    let grounded = false;
    let conveyorSpeedZ = 0;

    this.world.contactPairsWith(footCollider, (other) => {
      this.world.contactPair(footCollider, other, (manifold) => {
        const count = manifold.numContacts();
        if (count === 0) return;
        const n = manifold.normal();
        if (Math.abs(n.y) <= 0.35) return;
        for (let i = 0; i < count; i++) {
          if (manifold.contactDist(i) <= 0.035) {
            grounded = true;
            const belt = this.conveyorByCollider.get(other.handle);
            if (belt !== undefined) {
              conveyorSpeedZ = belt;
            }
            return;
          }
        }
      });
    });

    return { grounded, conveyorSpeedZ };
  }

  private clampBodyVelocities(body: RAPIER.RigidBody): void {
    const lv = body.linvel();
    const lSpeed = Math.hypot(lv.x, lv.y, lv.z);
    if (!Number.isFinite(lSpeed)) {
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } else if (lSpeed > PHYSICS_CONFIG.maxLinearSpeed) {
      const s = PHYSICS_CONFIG.maxLinearSpeed / lSpeed;
      body.setLinvel({ x: lv.x * s, y: lv.y * s, z: lv.z * s }, true);
    }

    const av = body.angvel();
    const aSpeed = Math.hypot(av.x, av.y, av.z);
    if (!Number.isFinite(aSpeed)) {
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } else if (aSpeed > PHYSICS_CONFIG.maxAngularSpeed) {
      const s = PHYSICS_CONFIG.maxAngularSpeed / aSpeed;
      body.setAngvel({ x: av.x * s, y: av.y * s, z: av.z * s }, true);
    }
  }
}
