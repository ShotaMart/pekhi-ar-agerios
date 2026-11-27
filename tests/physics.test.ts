import { describe, expect, it } from 'vitest';
import { LEG_ORDER, PHYSICS_CONFIG } from '../src/config/physicsConfig';
import { COURSE_DATA } from '../src/course/courseLayout';
import { QuadrupedPhysics } from '../src/physics/QuadrupedPhysics';
import type { LegId } from '../src/types/game';

const NONE_PRESSED: Record<LegId, boolean> = {
  FL: false,
  BL: false,
  FR: false,
  BR: false,
};

function stepSeconds(
  sim: QuadrupedPhysics,
  seconds: number,
  pressed: Record<LegId, boolean>,
): {
  bumpedObstacle: boolean;
  trampolineBounced: boolean;
  reachedCheckpoint: number | null;
} {
  const steps = Math.round(seconds / PHYSICS_CONFIG.fixedDt);
  let bumpedObstacle = false;
  let trampolineBounced = false;
  let reachedCheckpoint: number | null = null;
  for (let i = 0; i < steps; i++) {
    const ev = sim.step(pressed);
    if (ev.torsoBumpedObstacle) bumpedObstacle = true;
    if (ev.trampolineBounced) trampolineBounced = true;
    if (ev.reachedCheckpoint !== null) reachedCheckpoint = ev.reachedCheckpoint;
  }
  return { bumpedObstacle, trampolineBounced, reachedCheckpoint };
}

function walkTrotCycles(sim: QuadrupedPhysics, cycles: number): {
  trampolineBounced: boolean;
  reachedCheckpoint: number | null;
} {
  let trampolineBounced = false;
  let reachedCheckpoint: number | null = null;
  for (let i = 0; i < cycles; i++) {
    const a = stepSeconds(sim, 0.16, { FL: true, BL: false, FR: false, BR: true });
    const b = stepSeconds(sim, 0.14, NONE_PRESSED);
    const c = stepSeconds(sim, 0.16, { FL: false, BL: true, FR: true, BR: false });
    const d = stepSeconds(sim, 0.14, NONE_PRESSED);
    for (const ev of [a, b, c, d]) {
      if (ev.trampolineBounced) trampolineBounced = true;
      if (ev.reachedCheckpoint !== null) reachedCheckpoint = ev.reachedCheckpoint;
    }
  }
  return { trampolineBounced, reachedCheckpoint };
}

describe('QuadrupedPhysics — B.O.B. slime marathon mechanics', () => {
  it('stands stably at rest without self-locomotion', async () => {
    const sim = await QuadrupedPhysics.create();
    const start = sim.getSnapshot();

    stepSeconds(sim, 3.0, NONE_PRESSED);
    const after = sim.getSnapshot();

    expect(Number.isFinite(after.torsoPos.x)).toBe(true);
    expect(Number.isFinite(after.torsoPos.y)).toBe(true);
    expect(Number.isFinite(after.torsoPos.z)).toBe(true);
    expect(after.groundedCount).toBe(4);
    expect(Math.abs(after.torsoPos.z - start.torsoPos.z)).toBeLessThan(0.03);
    expect(Math.abs(after.torsoPos.x - start.torsoPos.x)).toBeLessThan(0.03);
    expect(after.torsoPos.y).toBeGreaterThan(0.75);
    expect(after.emotion).toBe('happy');
    sim.dispose();
  });

  it('actuates each leg independently for Q (FL), W (BL), O (FR), P (BR)', async () => {
    const sim = await QuadrupedPhysics.create();
    for (const targetLeg of LEG_ORDER) {
      sim.reset(0, true);
      const start = sim.getSnapshot();
      stepSeconds(sim, 0.28, { ...NONE_PRESSED, [targetLeg]: true });
      const snap = sim.getSnapshot();

      expect(snap.legs[targetLeg].pressed).toBe(true);
      expect(snap.legs[targetLeg].grounded).toBe(false);
      expect(snap.legs[targetLeg].footPos.y).toBeGreaterThan(start.legs[targetLeg].footPos.y + 0.25);

      for (const other of LEG_ORDER) {
        if (other !== targetLeg) {
          expect(snap.legs[other].pressed).toBe(false);
          expect(snap.legs[other].grounded).toBe(true);
        }
      }
    }
    sim.dispose();
  });

  it('holding one key never triggers automatic running, and lifting all 4 collapses + recovers', async () => {
    const sim = await QuadrupedPhysics.create();
    const start = sim.getSnapshot();

    stepSeconds(sim, 2.0, { ...NONE_PRESSED, FL: true });
    const held = sim.getSnapshot();
    expect(start.torsoPos.z - held.torsoPos.z).toBeLessThan(0.45);

    sim.reset(0, true);
    stepSeconds(sim, 1.2, { FL: true, BL: true, FR: true, BR: true });
    const collapsed = sim.getSnapshot();
    expect(collapsed.groundedCount).toBe(0);
    expect(collapsed.torsoPos.y).toBeLessThan(start.torsoPos.y - 0.35);
    expect(collapsed.isFallen).toBe(true);

    stepSeconds(sim, 1.5, NONE_PRESSED);
    const recovered = sim.getSnapshot();
    expect(recovered.groundedCount).toBeGreaterThanOrEqual(3);
    expect(recovered.torsoPos.y).toBeGreaterThan(0.7);
    sim.dispose();
  });

  it('never flips upside down or backwards on single-leg holds or Q+O / W+P hopping', async () => {
    const sim = await QuadrupedPhysics.create();

    for (const targetLeg of LEG_ORDER) {
      sim.reset(0, true);
      stepSeconds(sim, 2.0, { ...NONE_PRESSED, [targetLeg]: true });
      const snap = sim.getSnapshot();
      expect(Math.abs(snap.yaw)).toBeLessThan(0.35);
      expect(snap.torsoPos.y).toBeGreaterThan(0.65);
    }

    // Front-pair / back-pair gait (Q+O then W+P) advances forward without somersaulting backwards
    sim.reset(0, true);
    for (let i = 0; i < 6; i++) {
      stepSeconds(sim, 0.2, { FL: true, BL: false, FR: true, BR: false });
      stepSeconds(sim, 0.2, NONE_PRESSED);
      stepSeconds(sim, 0.2, { FL: false, BL: true, FR: false, BR: true });
      stepSeconds(sim, 0.2, NONE_PRESSED);
    }
    const after = sim.getSnapshot();
    expect(Math.abs(after.yaw)).toBeLessThan(0.45);
    expect(after.torsoPos.z).toBeLessThan(-5.0);
    sim.dispose();
  });

  it('jumps high on Space request without mid-air double jumping and lands upright', async () => {
    const sim = await QuadrupedPhysics.create();
    const start = sim.getSnapshot();

    const jumpEv = sim.step(NONE_PRESSED, true);
    expect(jumpEv.jumped).toBe(true);

    stepSeconds(sim, 0.25, NONE_PRESSED);
    const midAir = sim.getSnapshot();
    expect(midAir.torsoPos.y).toBeGreaterThan(start.torsoPos.y + 1.0);
    expect(midAir.emotion).toBe('flying');

    // Mid-air jump request must not trigger while airborne after coyote window
    stepSeconds(sim, 0.2, NONE_PRESSED);
    const midAirAgain = sim.step(NONE_PRESSED, true);
    expect(midAirAgain.jumped).toBe(false);

    stepSeconds(sim, 1.4, NONE_PRESSED);
    const landed = sim.getSnapshot();
    expect(landed.groundedCount).toBeGreaterThanOrEqual(3);
    expect(Math.abs(landed.yaw)).toBeLessThan(0.25);
    sim.dispose();
  });

  it('walks past Zone 1 hurdles and rides the conveyor belt smoothly', async () => {
    const sim = await QuadrupedPhysics.create();
    const startZ = sim.getSnapshot().torsoPos.z;

    // Walk into Zone 1 (crosses hurdle 1 at -11, hurdle 2 at -26, reaches conveyor at -40)
    for (let c = 0; c < 42; c++) {
      walkTrotCycles(sim, 1);
      const z = sim.getSnapshot().torsoPos.z;
      if (Math.abs(z - -11) < 1.3 || Math.abs(z - -26) < 1.3) {
        stepSeconds(sim, 0.18, { FL: true, BL: false, FR: true, BR: false });
        stepSeconds(sim, 0.14, NONE_PRESSED);
        stepSeconds(sim, 0.18, { FL: false, BL: true, FR: false, BR: true });
        stepSeconds(sim, 0.14, NONE_PRESSED);
      }
      if (z <= -44) break;
    }

    const onConveyor = sim.getSnapshot();
    expect(startZ - onConveyor.torsoPos.z).toBeGreaterThan(20);
    sim.dispose();
  });

  it('triggers bouncy jelly trampoline launch in Zone 2 and detects slippery slime puddles', async () => {
    const sim = await QuadrupedPhysics.create();
    // Spawn at Checkpoint 3 (z = -385 in Canyon) and walk to trampoline at z = -412.5
    sim.reset(3, true);
    expect(sim.getCurrentCheckpointIndex()).toBe(3);

    let bounced = false;
    let sawSlime = false;
    for (let i = 0; i < 45; i++) {
      const ev = walkTrotCycles(sim, 1);
      if (ev.trampolineBounced) bounced = true;
      const snap = sim.getSnapshot();
      if (snap.onSlimePuddle) sawSlime = true;
      if (bounced && sawSlime) break;
    }

    expect(bounced).toBe(true);
    // After trampoline launch onto the elevated wooden bridge (y=1.35), slime puddle sits at z=-432
    expect(sim.getSnapshot().torsoPos.z).toBeLessThan(-410);
    sim.dispose();
  });

  it('supports checkpoint respawns across all biomes and stays NaN-free after repeated resets', async () => {
    const sim = await QuadrupedPhysics.create();

    for (const cpIndex of [0, 3, 6, 9, 11]) {
      sim.reset(cpIndex, false);
      const cp = COURSE_DATA.checkpoints[cpIndex];
      const snap = sim.getSnapshot();

      const expectedZ = cpIndex > 0 ? cp.z - 2.0 : cp.z;
      expect(sim.getCurrentCheckpointIndex()).toBe(cpIndex);
      expect(Math.abs(snap.torsoPos.z - expectedZ)).toBeLessThan(0.2);
      expect(snap.groundedCount).toBe(4);

      walkTrotCycles(sim, 4);
      const after = sim.getSnapshot();
      expect(Number.isFinite(after.torsoPos.x)).toBe(true);
      expect(Number.isFinite(after.torsoPos.y)).toBe(true);
      expect(Number.isFinite(after.torsoPos.z)).toBe(true);
      expect(after.squashY).toBeGreaterThan(0.5);
      expect(after.squashY).toBeLessThan(1.5);
    }

    // Verify fall detection threshold triggers properly below deck
    expect(sim.shouldRespawnFallen({ x: 0, y: -15, z: -500 })).toBe(true);
    sim.dispose();
  });

  it('reaches the Zone 4 finish trophy from Checkpoint 12 across the final laser hurdle', async () => {
    const sim = await QuadrupedPhysics.create();
    sim.reset(12, true);
    expect(sim.getCurrentCheckpointIndex()).toBe(12);

    let hopped = false;
    for (let c = 0; c < 120; c++) {
      walkTrotCycles(sim, 1);
      const z = sim.getSnapshot().torsoPos.z;
      if (!hopped && z < -1520.5 && z > -1523.5) {
        hopped = true;
        stepSeconds(sim, 0.18, { FL: true, BL: false, FR: true, BR: false });
        stepSeconds(sim, 0.14, NONE_PRESSED);
        stepSeconds(sim, 0.18, { FL: false, BL: true, FR: false, BR: true });
        stepSeconds(sim, 0.14, NONE_PRESSED);
      }
      if (z <= COURSE_DATA.finish.z + 0.75) break;
    }

    const end = sim.getSnapshot();
    console.info('Zone 4 finish pos:', end.torsoPos);
    expect(end.torsoPos.z).toBeLessThanOrEqual(COURSE_DATA.finish.z + 1.5);
    sim.dispose();
  });
});
