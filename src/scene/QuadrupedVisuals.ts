import * as THREE from 'three';
import { LEG_ORDER, LEGS_CONFIG, PHYSICS_CONFIG } from '../config/physicsConfig';
import { getTerrainHeight } from '../course/courseLayout';
import type { LegId, PhysicsSnapshot } from '../types/game';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * High-resolution 512x512 procedural B.O.B. gelatin texture:
 * vivid ocean-cyan to deep cobalt depth gradient, dark sapphire internal pockets,
 * and crisp specular internal air bubbles so a single seam-free mesh looks deep and translucent.
 */
function createSlimeSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich saturated DreamWorks B.O.B. cobalt-aqua gradient (no pale milky wash!)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#00a8ff');
  grad.addColorStop(0.35, '#0078eb');
  grad.addColorStop(0.75, '#0052b8');
  grad.addColorStop(1, '#002c70');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft interior depth clouds (only across middle body cylinder v = 86..426 so poles stay silky smooth!)
  for (let i = 0; i < 24; i++) {
    const x = (i * 107 + 41) % 512;
    const y = 94 + ((i * 173 + 29) % 324);
    const r = 22 + (i % 24);
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(0, 32, 92, 0.36)' : 'rgba(60, 224, 255, 0.25)');
    rg.addColorStop(1, 'rgba(0, 90, 190, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp glossy internal air bubbles (kept strictly inside y = 92..420 so capsule dome poles never pinch!)
  for (let i = 0; i < 42; i++) {
    const x = (i * 89 + 37) % 512;
    const y = 96 + ((i * 139 + 53) % 316);
    const r = 5 + (i % 10);

    ctx.fillStyle = 'rgba(0, 38, 96, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 244, 255, 0.55)';
    ctx.lineWidth = Math.max(1.4, r * 0.16);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(225, 252, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(x - r * 0.34, y - r * 0.34, Math.max(1.4, r * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Smooth spline-extruded Bezier limb mesh anchored inside the bean torso
 * so solid wet gelatin legs emerge organically into large chubby bulbous feet.
 */
class SplineLimbMesh {
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly uvAttr: THREE.BufferAttribute;
  private readonly ringCount = 14;
  private readonly radialCount = 12;

  private readonly tmpPoint = new THREE.Vector3();
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpPrev = new THREE.Vector3();
  private readonly tmpNext = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpBinormal = new THREE.Vector3();
  private readonly tmpRef = new THREE.Vector3(1, 0, 0);

  constructor(material: THREE.Material) {
    const vertCount = this.ringCount * this.radialCount;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let r = 0; r < this.ringCount; r++) {
      for (let s = 0; s < this.radialCount; s++) {
        const uvIdx = (r * this.radialCount + s) * 2;
        uvs[uvIdx] = s / this.radialCount;
        uvs[uvIdx + 1] = r / (this.ringCount - 1);
      }
    }

    for (let r = 0; r < this.ringCount - 1; r++) {
      for (let s = 0; s < this.radialCount; s++) {
        const nextS = (s + 1) % this.radialCount;
        const a = r * this.radialCount + s;
        const b = r * this.radialCount + nextS;
        const c = (r + 1) * this.radialCount + s;
        const d = (r + 1) * this.radialCount + nextS;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(uvs, 2);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('uv', this.uvAttr);
    this.geometry.setIndex(indices);

    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3): void {
    const arr = this.posAttr.array as Float32Array;
    for (let r = 0; r < this.ringCount; r++) {
      const t = r / (this.ringCount - 1);
      this.evalBezier(p0, p1, p2, t, this.tmpPoint);

      const tPrev = Math.max(0, t - 0.03);
      const tNext = Math.min(1, t + 0.03);
      this.evalBezier(p0, p1, p2, tPrev, this.tmpPrev);
      this.evalBezier(p0, p1, p2, tNext, this.tmpNext);
      this.tmpTangent.subVectors(this.tmpNext, this.tmpPrev);
      if (this.tmpTangent.lengthSq() < 1e-6) {
        this.tmpTangent.set(0, -1, 0);
      } else {
        this.tmpTangent.normalize();
      }

      if (Math.abs(this.tmpTangent.x) > 0.85) {
        this.tmpRef.set(0, 0, 1);
      } else {
        this.tmpRef.set(1, 0, 0);
      }
      this.tmpNormal.crossVectors(this.tmpTangent, this.tmpRef).normalize();
      this.tmpBinormal.crossVectors(this.tmpTangent, this.tmpNormal).normalize();

      // Thick shoulder melt (0.125) tapering smoothly through ankle (0.070) into chubby bulb foot flare (0.095)
      const radius = 0.125 * (1 - t) * (1 - t) + 0.070 * 2 * (1 - t) * t + 0.095 * t * t;

      for (let s = 0; s < this.radialCount; s++) {
        const ang = (s / this.radialCount) * Math.PI * 2;
        const ca = Math.cos(ang) * radius;
        const sa = Math.sin(ang) * radius;
        const idx = (r * this.radialCount + s) * 3;
        arr[idx] = this.tmpPoint.x + this.tmpNormal.x * ca + this.tmpBinormal.x * sa;
        arr[idx + 1] = this.tmpPoint.y + this.tmpNormal.y * ca + this.tmpBinormal.y * sa;
        arr[idx + 2] = this.tmpPoint.z + this.tmpNormal.z * ca + this.tmpBinormal.z * sa;
      }
    }
    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  private evalBezier(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    t: number,
    out: THREE.Vector3,
  ): void {
    const omt = 1 - t;
    out
      .set(0, 0, 0)
      .addScaledVector(p0, omt * omt)
      .addScaledVector(p1, 2 * omt * t)
      .addScaledVector(p2, t * t);
  }
}

interface LegMeshRig {
  limb: SplineLimbMesh;
  footMesh: THREE.Mesh;
  footHalo: THREE.Mesh;
  groundRing: THREE.Mesh;
  footMat: THREE.MeshPhysicalMaterial;
  footSquash: number;
}

interface SlimeDropParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SurfaceBubble {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseScale: number;
  speed: number;
  phase: number;
}

const LEG_RING_COLORS: Record<LegId, string> = {
  FL: '#ffe047',
  FR: '#47ff85',
  BL: '#47b8ff',
  BR: '#ff52d9',
};

/**
 * Hybrid character combining the compact arched horizontal bean & big chubby bulb feet of
 * `visuals/01-03` with B.O.B.'s vivid blue bubbly gelatinous finish, translucent surface
 * gel droplets, expressive embedded asymmetrical eyes/brows, and clear 3D emotion cues.
 */
export class QuadrupedVisuals {
  readonly group = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly jellyBodyGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly eyeLeft = new THREE.Group();
  private readonly eyeRight = new THREE.Group();
  private readonly pupilLeft = new THREE.Group();
  private readonly pupilRight = new THREE.Group();
  private readonly browLeft: THREE.Mesh;
  private readonly browRight: THREE.Mesh;
  private readonly smileMouth: THREE.Mesh;
  private readonly shockMouth: THREE.Mesh;
  private readonly happySparklesGroup = new THREE.Group();
  private readonly dizzyStarsGroup = new THREE.Group();
  private readonly shockLinesGroup = new THREE.Group();
  private readonly bodyMat: THREE.MeshPhysicalMaterial;
  private readonly legRigs: Record<LegId, LegMeshRig>;
  private readonly bubbles: SurfaceBubble[] = [];
  private readonly splashPool: SlimeDropParticle[] = [];
  private readonly skinTex: THREE.CanvasTexture;
  private readonly prevGrounded: Record<LegId, boolean> = {
    FL: true,
    BL: true,
    FR: true,
    BR: true,
  };
  private wasFallen = false;
  private timeAcc = 0;

  private readonly tmpHip = new THREE.Vector3();
  private readonly tmpTorsoCenter = new THREE.Vector3();
  private readonly tmpFoot = new THREE.Vector3();
  private readonly tmpCtrl = new THREE.Vector3();
  private readonly tmpBias = new THREE.Vector3();
  private readonly tmpYawQuat = new THREE.Quaternion();
  private readonly tmpBodyQuat = new THREE.Quaternion();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.torsoGroup);
    this.torsoGroup.add(this.jellyBodyGroup);

    this.skinTex = createSlimeSkinTexture();

    // Seam-free solid rich B.O.B.-blue gelatin material (deep cobalt-cyan tint, zero pale sheen wash!)
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      map: this.skinTex,
      color: '#4ad4ff',
      emissive: '#002255',
      emissiveIntensity: 0.20,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      sheen: 0.25,
      sheenColor: new THREE.Color('#00c8ff'),
      sheenRoughness: 0.35,
      iridescence: 0.22,
      envMapIntensity: 0.48,
    });

    // Chubby, compact arched horizontal bean matching visuals/01-03: FRONT (-Z) arches proudly UP!
    const beanGeo = new THREE.CapsuleGeometry(0.37, 0.44, 18, 28);
    const beanMesh = new THREE.Mesh(beanGeo, this.bodyMat);
    beanMesh.rotation.x = -(Math.PI / 2 - 0.32); // Nose (-Z) raised UP, rump (+Z) comfortably low!
    beanMesh.scale.set(1.06, 1.02, 1.04);
    beanMesh.castShadow = true;
    beanMesh.receiveShadow = true;
    this.jellyBodyGroup.add(beanMesh);

    // Embedded outer glossy translucent slime beads resting smoothly along the opaque skin
    const beadGeo = new THREE.SphereGeometry(1, 12, 10);
    const beadMat = new THREE.MeshPhysicalMaterial({
      color: '#5aeaff',
      emissive: '#006ec4',
      emissiveIntensity: 0.32,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const beadSpecs: Array<[number, number, number, number]> = [
      [-0.28, 0.22, 0.12, 0.075],
      [0.29, 0.20, 0.08, 0.068],
      [-0.24, 0.08, -0.18, 0.060],
      [0.27, 0.12, -0.16, 0.064],
      [-0.18, 0.30, 0.24, 0.058],
      [0.20, 0.28, 0.22, 0.062],
      [0.02, 0.26, 0.38, 0.068],
      [-0.14, 0.42, -0.02, 0.052],
    ];
    beadSpecs.forEach(([bx, by, bz, br], idx) => {
      const m = new THREE.Mesh(beadGeo, beadMat);
      m.scale.setScalar(br);
      m.position.set(bx, by, bz);
      this.jellyBodyGroup.add(m);
      this.bubbles.push({
        mesh: m,
        basePos: new THREE.Vector3(bx, by, bz),
        baseScale: br,
        speed: 2.0 + idx * 0.25,
        phase: idx * 0.9,
      });
    });

    // Expressive Face nestled smoothly on the proud raised front dome (+Y, -Z)
    this.headGroup.position.set(0, 0.31, -0.32);
    this.headGroup.rotation.x = 0.14;
    this.jellyBodyGroup.add(this.headGroup);

    const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({ color: '#0a70eb', roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#0b1017', roughness: 0.12 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    const buildGoofyEye = (
      eyeRoot: THREE.Group,
      pupilRoot: THREE.Group,
      radius: number,
      pos: [number, number, number],
      yawOut: number,
    ): void => {
      eyeRoot.position.set(...pos);
      eyeRoot.rotation.y = yawOut;
      this.headGroup.add(eyeRoot);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), eyeWhiteMat);
      sclera.scale.set(1.0, 1.06, 0.92);
      sclera.castShadow = true;
      eyeRoot.add(sclera);

      // Front pupil + upward/sideways catchlight so eyes read from both 3/4 rear & front!
      pupilRoot.position.set(0, 0.01, -radius * 0.78);
      eyeRoot.add(pupilRoot);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.50, 12, 10), irisMat);
      iris.scale.set(1, 1, 0.45);
      pupilRoot.add(iris);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.30, 10, 8), pupilMat);
      pupil.position.z = -radius * 0.14;
      pupil.scale.set(1, 1, 0.45);
      pupilRoot.add(pupil);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.16, 8, 6), glintMat);
      glint.position.set(radius * 0.18, radius * 0.22, -radius * 0.22);
      pupilRoot.add(glint);
    };

    // Classic B.O.B. goofy asymmetrical eyes nestled smoothly onto the arched forehead
    buildGoofyEye(this.eyeLeft, this.pupilLeft, 0.128, [-0.115, 0.08, -0.05], 0.34);
    buildGoofyEye(this.eyeRight, this.pupilRight, 0.098, [0.115, 0.05, -0.06], -0.28);

    // Bold expressive dark-navy cartoon eyebrows perched cleanly above eyes
    const browMat = new THREE.MeshStandardMaterial({ color: '#00244d', roughness: 0.35 });
    this.browLeft = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 6, 10), browMat);
    this.browLeft.rotation.z = Math.PI / 2;
    this.browLeft.rotation.y = 0.28;
    this.browLeft.position.set(-0.12, 0.23, -0.04);
    this.headGroup.add(this.browLeft);

    this.browRight = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.10, 6, 10), browMat);
    this.browRight.rotation.z = Math.PI / 2;
    this.browRight.rotation.y = -0.24;
    this.browRight.position.set(0.12, 0.19, -0.05);
    this.headGroup.add(this.browRight);

    // Cheeky side/front mouth placed cleanly on the forward snout surface
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#001c3d', roughness: 0.4 });
    this.smileMouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.026, 8, 18, Math.PI * 0.85),
      mouthMat,
    );
    this.smileMouth.rotation.z = Math.PI * 1.08;
    this.smileMouth.position.set(0, -0.09, -0.22);
    this.headGroup.add(this.smileMouth);

    this.shockMouth = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), mouthMat);
    this.shockMouth.scale.set(0.95, 1.35, 0.55);
    this.shockMouth.position.set(0, -0.09, -0.23);
    this.shockMouth.visible = false;
    this.headGroup.add(this.shockMouth);

    // Crown Emotion Indicators (clearly readable from behind/3-quarter camera!)
    // 1. Happy cyan/gold orbit sparkles while airborne/flying
    this.happySparklesGroup.position.set(0, 0.40, 0.06);
    this.happySparklesGroup.visible = false;
    const flyRingMat = new THREE.MeshBasicMaterial({ color: '#6effb8' });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), flyRingMat);
      orb.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
      this.happySparklesGroup.add(orb);
    }
    this.headGroup.add(this.happySparklesGroup);

    // 2. Dizzy golden stars (spinning over head on purple slime puddles / collapsed stumbles)
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffe44d' });
    this.dizzyStarsGroup.position.set(0, 0.42, 0.08);
    this.dizzyStarsGroup.visible = false;
    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), starMat);
      star.position.set(Math.cos(ang) * 0.32, 0, Math.sin(ang) * 0.32);
      this.dizzyStarsGroup.add(star);
    }
    this.headGroup.add(this.dizzyStarsGroup);

    // 3. Comic Shock Lines ('\ | /' crisp white lines above dome like visuals/03-stumble.png!)
    const lineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.shockLinesGroup.position.set(0, 0.44, 0.06);
    this.shockLinesGroup.visible = false;
    for (const [lx, rotZ] of [
      [-0.20, 0.48],
      [0, 0],
      [0.20, -0.48],
    ] as const) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.036), lineMat);
      tick.position.set(lx, Math.abs(lx) < 0.05 ? 0.09 : 0.02, 0);
      tick.rotation.z = rotZ;
      this.shockLinesGroup.add(tick);
    }
    this.headGroup.add(this.shockLinesGroup);

    // 4 Bezier spline slime legs + BIG chubby bulbous feet (matching visuals/01-03!)
    const footGeo = new THREE.SphereGeometry(PHYSICS_CONFIG.footRadius * 1.16, 20, 16);
    const haloGeo = new THREE.SphereGeometry(PHYSICS_CONFIG.footRadius * 1.38, 16, 12);
    const ringGeo = new THREE.RingGeometry(
      PHYSICS_CONFIG.footRadius * 1.08,
      PHYSICS_CONFIG.footRadius * 1.46,
      28,
    );

    const rigs = {} as Record<LegId, LegMeshRig>;
    for (const legId of LEG_ORDER) {
      const limb = new SplineLimbMesh(this.bodyMat);
      const footMat = this.bodyMat.clone();
      const footMesh = new THREE.Mesh(footGeo, footMat);
      footMesh.castShadow = true;
      footMesh.receiveShadow = true;

      const haloMat = new THREE.MeshBasicMaterial({
        color: LEGS_CONFIG[legId].highlightColor,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const footHalo = new THREE.Mesh(haloGeo, haloMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color: LEG_RING_COLORS[legId],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const groundRing = new THREE.Mesh(ringGeo, ringMat);
      groundRing.rotation.x = Math.PI / 2;

      this.group.add(limb.mesh, footMesh, footHalo, groundRing);
      rigs[legId] = {
        limb,
        footMesh,
        footHalo,
        groundRing,
        footMat,
        footSquash: 1.0,
      };
    }
    this.legRigs = rigs;

    // Glossy cyan slime droplet splash pool
    const dropGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#29d8ff',
      emissive: '#0068b8',
      roughness: 0.10,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(dropGeo, dropMat.clone());
      mesh.visible = false;
      this.group.add(mesh);
      this.splashPool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.55,
      });
    }
  }

  update(snapshot: PhysicsSnapshot, dt: number): void {
    this.timeAcc += dt;

    this.torsoGroup.position.set(snapshot.torsoPos.x, snapshot.torsoPos.y, snapshot.torsoPos.z);
    this.tmpBodyQuat.set(
      snapshot.torsoQuat.x,
      snapshot.torsoQuat.y,
      snapshot.torsoQuat.z,
      snapshot.torsoQuat.w,
    );
    this.torsoGroup.quaternion.copy(this.tmpBodyQuat);

    // Expressive Jello squash & stretch + bouncy secondary wobble
    const idleWobble = Math.sin(this.timeAcc * 6.4) * 0.032;
    const sy = Math.max(0.65, Math.min(1.36, snapshot.squashY + idleWobble));
    const sxz = 1 / Math.sqrt(sy);
    this.jellyBodyGroup.scale.set(sxz, sy, sxz);

    const speedH = Math.hypot(snapshot.torsoVel.x, snapshot.torsoVel.z);
    const jiggleWave = Math.sin(this.timeAcc * 11.0) * Math.min(0.14, speedH * 0.048);
    const leanZ = Math.max(-0.26, Math.min(0.26, snapshot.torsoVel.z * 0.06 + jiggleWave * 0.5));
    const leanX = Math.max(-0.26, Math.min(0.26, -snapshot.torsoVel.x * 0.06 + jiggleWave));
    this.jellyBodyGroup.rotation.set(leanZ, 0, leanX);

    // Expressive slime color tint reaction (dizzy purple tint, shocked bright glow)
    if (snapshot.emotion === 'dizzy') {
      this.bodyMat.emissive.set('#4b1285');
      this.bodyMat.emissiveIntensity = 0.42;
    } else if (snapshot.emotion === 'shocked') {
      this.bodyMat.emissive.set('#0052b3');
      this.bodyMat.emissiveIntensity = 0.48;
    } else {
      this.bodyMat.emissive.set('#002c63');
      this.bodyMat.emissiveIntensity = 0.30;
    }

    for (const b of this.bubbles) {
      const pulse = 1 + Math.sin(this.timeAcc * b.speed * 1.4 + b.phase) * 0.14;
      b.mesh.scale.setScalar(b.baseScale * pulse);
      b.mesh.position.set(
        b.basePos.x + Math.sin(this.timeAcc * b.speed + b.phase) * 0.012,
        b.basePos.y + Math.cos(this.timeAcc * b.speed * 0.8 + b.phase) * 0.015,
        b.basePos.z + Math.sin(this.timeAcc * b.speed * 0.6 + b.phase) * 0.010,
      );
    }

    // Subtle playful glance keeping face oriented naturally forward (-Z) down the track
    const glanceY =
      snapshot.emotion === 'happy'
        ? Math.sin(this.timeAcc * 1.4) * 0.18
        : snapshot.emotion === 'focused'
          ? Math.sin(this.timeAcc * 3.8) * 0.10
          : snapshot.emotion === 'shocked'
            ? Math.sin(this.timeAcc * 22) * 0.18
            : 0;
    this.headGroup.rotation.y = glanceY;

    const isShocked = snapshot.emotion === 'shocked' || snapshot.emotion === 'flying';
    this.smileMouth.visible = !isShocked;
    this.shockMouth.visible = isShocked;
    this.shockLinesGroup.visible = snapshot.emotion === 'shocked';
    this.dizzyStarsGroup.visible = snapshot.emotion === 'dizzy' || snapshot.isFallen;
    this.happySparklesGroup.visible = snapshot.emotion === 'flying';
    this.dizzyStarsGroup.rotation.y = this.timeAcc * 5.0;
    this.happySparklesGroup.rotation.y = -this.timeAcc * 6.5;

    if (snapshot.emotion === 'shocked' || snapshot.emotion === 'flying') {
      this.eyeLeft.scale.setScalar(1.24);
      this.eyeRight.scale.setScalar(1.28);
      this.browLeft.position.y = 0.29;
      this.browRight.position.y = 0.26;
      this.browLeft.rotation.z = Math.PI / 2 + 0.25;
      this.browRight.rotation.z = Math.PI / 2 - 0.25;
    } else if (snapshot.emotion === 'focused') {
      this.eyeLeft.scale.setScalar(1.0);
      this.eyeRight.scale.setScalar(1.0);
      this.browLeft.position.y = 0.21;
      this.browRight.position.y = 0.17;
      this.browLeft.rotation.z = Math.PI / 2 - 0.26; // Determined effort slant
      this.browRight.rotation.z = Math.PI / 2 + 0.26;
    } else if (snapshot.emotion === 'dizzy') {
      this.eyeLeft.scale.setScalar(1.12);
      this.eyeRight.scale.setScalar(1.12);
      this.pupilLeft.position.set(
        Math.cos(this.timeAcc * 14) * 0.032,
        Math.sin(this.timeAcc * 14) * 0.032,
        -0.128 * 0.78,
      );
      this.pupilRight.position.set(
        -Math.cos(this.timeAcc * 14) * 0.026,
        Math.sin(this.timeAcc * 14) * 0.026,
        -0.098 * 0.78,
      );
    } else {
      this.eyeLeft.scale.setScalar(1.02);
      this.eyeRight.scale.setScalar(1.02);
      this.browLeft.position.y = 0.23 + Math.sin(this.timeAcc * 3.0) * 0.016;
      this.browRight.position.y = 0.19 + Math.sin(this.timeAcc * 3.0) * 0.016;
      this.browLeft.rotation.z = Math.PI / 2 + 0.08;
      this.browRight.rotation.z = Math.PI / 2 - 0.08;
      this.pupilLeft.position.set(
        Math.max(-0.028, Math.min(0.028, snapshot.torsoVel.x * 0.015)),
        0.01,
        -0.128 * 0.78,
      );
      this.pupilRight.position.set(
        Math.max(-0.022, Math.min(0.022, snapshot.torsoVel.x * 0.015)),
        0.01,
        -0.098 * 0.78,
      );
    }

    if (snapshot.isFallen && !this.wasFallen) {
      this.spawnSlimeSplash(snapshot.torsoPos.x, snapshot.torsoPos.y - 0.1, snapshot.torsoPos.z, 7);
    }
    this.wasFallen = snapshot.isFallen;

    this.tmpYawQuat.setFromAxisAngle(UP_AXIS, snapshot.yaw);
    this.tmpTorsoCenter.set(snapshot.torsoPos.x, snapshot.torsoPos.y, snapshot.torsoPos.z);

    for (const legId of LEG_ORDER) {
      const leg = snapshot.legs[legId];
      const rig = this.legRigs[legId];
      const cfg = LEGS_CONFIG[legId];

      // Start Bezier limb smoothly INSIDE the bean torso (lerped 52% from torso center toward hipWorld)
      // so legs flow organically out of the blue slime with zero visible shoulder seams!
      this.tmpHip.set(leg.hipWorld.x, leg.hipWorld.y, leg.hipWorld.z);
      this.tmpHip.lerp(this.tmpTorsoCenter, 0.42);
      this.tmpFoot.set(leg.footPos.x, leg.footPos.y, leg.footPos.z);

      const dist = this.tmpHip.distanceTo(this.tmpFoot);
      const bendAmount = Math.max(0.14, 1.05 - dist * 0.56);
      this.tmpBias
        .set(
          cfg.kneeOutwardBias.x * (0.95 + bendAmount * 0.85),
          cfg.kneeOutwardBias.y * (0.85 + bendAmount * 0.95),
          cfg.kneeOutwardBias.z * (0.85 + bendAmount * 0.7),
        )
        .applyQuaternion(this.tmpYawQuat);

      this.tmpCtrl.addVectors(this.tmpHip, this.tmpFoot).multiplyScalar(0.5).add(this.tmpBias);

      rig.limb.update(this.tmpHip, this.tmpCtrl, this.tmpFoot);

      if (leg.grounded && !this.prevGrounded[legId]) {
        rig.footSquash = 0.68;
        this.spawnSlimeSplash(this.tmpFoot.x, this.tmpFoot.y - 0.12, this.tmpFoot.z, 3);
      } else {
        rig.footSquash += (1.0 - rig.footSquash) * Math.min(1, dt * 14);
      }
      const fSxz = 1 / Math.sqrt(rig.footSquash);
      rig.footMesh.position.copy(this.tmpFoot);
      rig.footMesh.scale.set(1.08 * fSxz, 0.86 * rig.footSquash, 1.15 * fSxz);
      rig.footHalo.position.copy(this.tmpFoot);
      rig.footHalo.scale.set(1.12 * fSxz, 0.90 * rig.footSquash, 1.18 * fSxz);

      if (leg.pressed) {
        rig.footMat.emissive.set('#b89200');
        (rig.footHalo.material as THREE.MeshBasicMaterial).opacity = 0.48;
      } else if (snapshot.emotion === 'dizzy') {
        rig.footMat.emissive.set('#4b1285');
        (rig.footHalo.material as THREE.MeshBasicMaterial).opacity = 0.0;
      } else {
        rig.footMat.emissive.set('#002c63');
        (rig.footHalo.material as THREE.MeshBasicMaterial).opacity = 0.0;
      }

      const groundY = getTerrainHeight(this.tmpFoot.x, this.tmpFoot.z);
      const heightAboveGround = Math.max(0, this.tmpFoot.y - PHYSICS_CONFIG.footRadius - groundY);
      const ringOpacity = leg.grounded
        ? 0.58
        : Math.max(0.1, 0.35 * (1 - heightAboveGround / 0.7));
      (rig.groundRing.material as THREE.MeshBasicMaterial).opacity = ringOpacity;
      rig.groundRing.position.set(this.tmpFoot.x, groundY + 0.025, this.tmpFoot.z);

      this.prevGrounded[legId] = leg.grounded;
    }

    for (const p of this.splashPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const alpha = p.life / p.maxLife;
      p.mesh.scale.setScalar(0.5 + alpha * 0.8);
      (p.mesh.material as THREE.MeshPhysicalMaterial).opacity = alpha * 0.85;
    }
  }

  resetEffects(): void {
    for (const legId of LEG_ORDER) {
      this.prevGrounded[legId] = true;
      this.legRigs[legId].footSquash = 1.0;
    }
    this.wasFallen = false;
    for (const p of this.splashPool) {
      p.life = 0;
      p.mesh.visible = false;
    }
  }

  private spawnSlimeSplash(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (const p of this.splashPool) {
      if (p.life > 0) continue;
      const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + x * 1.9 + z * 0.7;
      p.life = p.maxLife;
      p.mesh.position.set(x + Math.cos(angle) * 0.08, y, z + Math.sin(angle) * 0.08);
      p.vel.set(Math.cos(angle) * 1.4, 2.2 + (spawned % 3) * 0.5, Math.sin(angle) * 1.4);
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }
}
