import * as THREE from 'three';
import { CAMERA_CONFIG } from '../config/physicsConfig';
import { getTerrainHeight } from '../course/courseLayout';
import type { Vec3 } from '../types/game';

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * GTA-inspired third-person follow camera positioned behind and slightly above the quadruped.
 * Keeps the horizon completely level regardless of torso wobble, stumbling, or flips,
 * and clamps above terrain height so the camera never clips underground.
 */
export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  private smoothedPos = new THREE.Vector3();
  private smoothedTarget = new THREE.Vector3();
  private smoothedYaw = 0;
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA_CONFIG.fovDeg, aspect, 0.1, 220);
    this.camera.up.set(0, 1, 0);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  snap(torsoPos: Vec3, yaw: number): void {
    // Limit how strongly camera tracks extreme sideways spins by blending gently toward course -Z
    const boundedYaw = normalizeAngleRad(yaw) * 0.45;
    this.smoothedYaw = boundedYaw;
    const { desiredPos, desiredTarget } = this.computeDesired(torsoPos, this.smoothedYaw);
    this.smoothedPos.copy(desiredPos);
    this.smoothedTarget.copy(desiredTarget);
    this.camera.position.copy(this.smoothedPos);
    this.camera.lookAt(this.smoothedTarget);
    this.initialized = true;
  }

  update(torsoPos: Vec3, yaw: number, dt: number): void {
    if (!this.initialized) {
      this.snap(torsoPos, yaw);
      return;
    }

    const boundedYaw = normalizeAngleRad(yaw) * 0.45;
    const yawDiff = normalizeAngleRad(boundedYaw - this.smoothedYaw);
    const yawAlpha = 1 - Math.exp(-CAMERA_CONFIG.yawFollowRate * dt);
    this.smoothedYaw = normalizeAngleRad(this.smoothedYaw + yawDiff * yawAlpha);

    const { desiredPos, desiredTarget } = this.computeDesired(torsoPos, this.smoothedYaw);
    const posAlpha = 1 - Math.exp(-CAMERA_CONFIG.positionFollowRate * dt);
    const targetAlpha = 1 - Math.exp(-CAMERA_CONFIG.targetFollowRate * dt);

    this.smoothedPos.lerp(desiredPos, posAlpha);
    this.smoothedTarget.lerp(desiredTarget, targetAlpha);

    const floorAtCam = getTerrainHeight(this.smoothedPos.x, this.smoothedPos.z) + CAMERA_CONFIG.minCameraY;
    if (this.smoothedPos.y < floorAtCam) {
      this.smoothedPos.y = floorAtCam;
    }

    this.camera.position.copy(this.smoothedPos);
    this.camera.lookAt(this.smoothedTarget);
  }

  private computeDesired(
    torsoPos: Vec3,
    yaw: number,
  ): { desiredPos: THREE.Vector3; desiredTarget: THREE.Vector3 } {
    // Forward direction at yaw=0 is (0, 0, -1). Rotating around +Y by yaw gives (-sin(yaw), 0, -cos(yaw)).
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const camX =
      torsoPos.x - fwdX * CAMERA_CONFIG.backDistance + rightX * CAMERA_CONFIG.sideOffset;
    const camZ =
      torsoPos.z - fwdZ * CAMERA_CONFIG.backDistance + rightZ * CAMERA_CONFIG.sideOffset;
    const terrainAtCam = getTerrainHeight(camX, camZ);
    const camY = Math.max(
      torsoPos.y + CAMERA_CONFIG.heightOffset,
      terrainAtCam + CAMERA_CONFIG.minCameraY,
    );

    const desiredPos = new THREE.Vector3(camX, camY, camZ);
    const desiredTarget = new THREE.Vector3(
      torsoPos.x + fwdX * CAMERA_CONFIG.lookAheadForward,
      torsoPos.y + CAMERA_CONFIG.lookHeightOffset,
      torsoPos.z + fwdZ * CAMERA_CONFIG.lookAheadForward,
    );

    return { desiredPos, desiredTarget };
  }
}
