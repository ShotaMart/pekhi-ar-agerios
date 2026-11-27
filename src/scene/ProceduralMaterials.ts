import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface MaterialBank {
  envMap: THREE.Texture;
  labFloors: THREE.MeshPhysicalMaterial[];
  labWalls: THREE.MeshStandardMaterial[];
  labLightPanelMat: THREE.MeshBasicMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  sweeperMat: THREE.MeshStandardMaterial;
  radarScreenMat: THREE.MeshBasicMaterial;
  posters: THREE.MeshBasicMaterial[];
  conveyorFwdMat: THREE.MeshStandardMaterial;
  conveyorBackMat: THREE.MeshStandardMaterial;
  canyonDirts: THREE.MeshStandardMaterial[];
  canyonCliffs: THREE.MeshStandardMaterial[];
  woodPlankMat: THREE.MeshStandardMaterial;
  woodPaintedMat: THREE.MeshStandardMaterial;
  asphaltCleanMat: THREE.MeshStandardMaterial;
  asphaltAlienMat: THREE.MeshStandardMaterial;
  bridgeOrangeMat: THREE.MeshStandardMaterial;
  bridgeCurbMat: THREE.MeshStandardMaterial;
  bayWaterMat: THREE.MeshPhysicalMaterial;
  cactusMat: THREE.MeshStandardMaterial;
  alienDecks: THREE.MeshPhysicalMaterial[];
  alienWallMat: THREE.MeshStandardMaterial;
  checkerMat: THREE.MeshStandardMaterial;
  checkpointHoloTex: THREE.CanvasTexture;
  dispose(): void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function makeLabFloorPattern(
  bgA: string,
  bgB: string,
  stripeA: string,
  stripeB: string,
  variant: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bgA;
  ctx.fillRect(0, 0, 256, 256);

  if (variant % 3 === 0) {
    // Bold laboratory tile grid with painted center dashes and colored edge bands
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? bgA : bgB;
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
    }
    ctx.fillStyle = stripeA;
    ctx.fillRect(120, 14, 16, 84);
    ctx.fillRect(120, 142, 16, 84);
    ctx.fillStyle = stripeB;
    ctx.fillRect(10, 0, 8, 256);
    ctx.fillRect(238, 0, 8, 256);
  } else if (variant % 3 === 1) {
    // Diagonal diamond-plate with bright racing stripes & circle pads
    ctx.fillStyle = bgB;
    for (let i = -256; i < 512; i += 32) {
      ctx.fillRect(i, 0, 10, 256);
    }
    ctx.fillStyle = stripeA;
    ctx.fillRect(14, 0, 14, 256);
    ctx.fillRect(228, 0, 14, 256);
    ctx.strokeStyle = stripeB;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 128, 42, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // High-contrast industrial hex/chevron pattern
    ctx.fillStyle = bgB;
    ctx.fillRect(24, 0, 208, 256);
    ctx.fillStyle = stripeA;
    for (let y = 0; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(64, y + 48);
      ctx.lineTo(128, y + 16);
      ctx.lineTo(192, y + 48);
      ctx.lineTo(192, y + 60);
      ctx.lineTo(128, y + 28);
      ctx.lineTo(64, y + 60);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = stripeB;
    ctx.fillRect(0, 0, 16, 256);
    ctx.fillRect(240, 0, 16, 256);
  }
  return toTex(c, 1, 5);
}

function makePaintedWallTexture(
  topColor: string,
  bottomColor: string,
  stripeColor: string,
  accentColor: string,
  style: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = topColor;
  ctx.fillRect(0, 0, 256, 152);
  ctx.fillStyle = bottomColor;
  ctx.fillRect(0, 152, 256, 104);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 134, 256, 20);

  if (style % 2 === 0) {
    // Painted diagonal warning chevrons + wall circuit circles
    ctx.fillStyle = accentColor;
    for (let x = 16; x < 240; x += 48) {
      ctx.fillRect(x, 36, 24, 72);
    }
  } else {
    // Painted rounded sci-fi portholes & stripes
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 72, 34, 0, Math.PI * 2);
    ctx.arc(192, 72, 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  return toTex(c, 2, 1);
}

function makePosterTexture(
  bg: string,
  border: string,
  title: string,
  sub: string,
  accent: string,
  symbol: 'bio' | 'slime' | 'arrow' | 'alien' | 'bolt',
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 144);

  ctx.fillStyle = accent;
  if (symbol === 'bio') {
    ctx.beginPath();
    ctx.arc(54, 80, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(54, 80, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (symbol === 'slime') {
    ctx.beginPath();
    ctx.arc(54, 86, 22, 0, Math.PI * 2);
    ctx.arc(36, 62, 10, 0, Math.PI * 2);
    ctx.arc(70, 58, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (symbol === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(60, 42);
    ctx.lineTo(36, 84);
    ctx.lineTo(54, 84);
    ctx.lineTo(44, 120);
    ctx.lineTo(74, 74);
    ctx.lineTo(56, 74);
    ctx.closePath();
    ctx.fill();
  } else if (symbol === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(30, 80);
    ctx.lineTo(66, 50);
    ctx.lineTo(66, 110);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(54, 46);
    ctx.lineTo(80, 80);
    ctx.lineTo(54, 114);
    ctx.lineTo(28, 80);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 92, 66);
  ctx.fillStyle = accent;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(sub, 92, 102);
  return toTex(c, 1, 1);
}

function makeStripeTexture(colorA: string, colorB: string, repeatX = 10, repeatY = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = colorB;
  for (let x = -128; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 32, 128);
    ctx.lineTo(x - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  return toTex(c, repeatX, repeatY);
}

function makeRadarTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#072414';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#33ff88';
  ctx.lineWidth = 4;
  for (const r of [35, 70, 105]) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(51, 255, 136, 0.28)';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.arc(128, 128, 105, -0.7, -0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c4ffdc';
  ctx.beginPath();
  ctx.arc(170, 78, 7, 0, Math.PI * 2);
  ctx.arc(82, 162, 6, 0, Math.PI * 2);
  ctx.fill();
  return toTex(c, 1, 1);
}

function makeConveyorTexture(forward: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1b2129';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#2d3745';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 14);
  }
  ctx.strokeStyle = forward ? '#2be6ff' : '#ff5e47';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [64, 192]) {
    ctx.beginPath();
    if (forward) {
      ctx.moveTo(64, cy + 28);
      ctx.lineTo(128, cy - 22);
      ctx.lineTo(192, cy + 28);
    } else {
      ctx.moveTo(64, cy - 22);
      ctx.lineTo(128, cy + 28);
      ctx.lineTo(192, cy - 22);
    }
    ctx.stroke();
  }
  return toTex(c, 1, 4);
}

function makeSandstoneTexture(palette: string[]): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  let y = 0;
  for (let i = 0; y < 256; i++) {
    const h = 14 + ((i * 29) % 24);
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + ((i % 2 === 0 ? 1 : -1) * 7), 170, y + ((i % 2 === 0 ? -1 : 1) * 7), 256, y);
    ctx.lineTo(256, y + h + 10);
    ctx.lineTo(0, y + h + 10);
    ctx.closePath();
    ctx.fill();
    y += h;
  }
  // Rock grain & mineral veins
  ctx.fillStyle = 'rgba(255, 224, 175, 0.14)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect((i * 71) % 240, (i * 53) % 248, 18 + (i % 16), 3);
  }
  return toTex(c, 2, 2);
}

function makeWaterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#095b9c');
  grad.addColorStop(0.5, '#0f7ec9');
  grad.addColorStop(1, '#084f8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(180, 240, 255, 0.28)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 6, 192, y + 6, 256, y);
    ctx.stroke();
  }
  return toTex(c, 18, 28);
}

function makeCactusTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#249c3d';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#156e28';
  for (let x = 0; x < 128; x += 16) {
    ctx.fillRect(x, 0, 5, 128);
  }
  ctx.fillStyle = '#d7ff8f';
  for (let i = 0; i < 36; i++) {
    ctx.fillRect((i * 23) % 124, (i * 37) % 124, 2, 4);
  }
  return toTex(c, 2, 1);
}

function makeCanyonDirtTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = variant === 2 ? '#b85b35' : '#cc7533';
  ctx.fillRect(0, 0, 256, 256);
  if (variant === 1) {
    ctx.fillStyle = '#47a632';
    ctx.fillRect(0, 0, 48, 256);
    ctx.fillRect(208, 0, 48, 256);
  } else if (variant === 2) {
    ctx.fillStyle = '#873348';
    ctx.fillRect(0, 0, 32, 256);
    ctx.fillRect(224, 0, 32, 256);
  } else {
    ctx.fillStyle = '#9c4c1b';
    ctx.fillRect(0, 0, 28, 256);
    ctx.fillRect(228, 0, 28, 256);
  }
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#8c3b12' : i % 3 === 1 ? '#e89d54' : '#f2c179';
    ctx.beginPath();
    ctx.arc(32 + ((i * 53) % 192), (i * 89) % 256, 3 + (i % 7), 0, Math.PI * 2);
    ctx.fill();
  }
  return toTex(c, 1, 6);
}

function makeWoodPlankTexture(painted: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const colors = painted
    ? ['#b86d2e', '#d48d33', '#9e5324', '#e0a43b']
    : ['#a6622b', '#b56e32', '#945524'];
  for (let i = 0; i < 6; i++) {
    const y = i * 42.6;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(0, y, 256, 40);
    ctx.fillStyle = '#5c3114';
    ctx.fillRect(0, y + 39, 256, 3.6);
  }
  if (painted) {
    ctx.fillStyle = '#14c4b2';
    ctx.fillRect(8, 0, 12, 256);
    ctx.fillRect(236, 0, 12, 256);
    ctx.fillStyle = '#ffe047';
    ctx.fillRect(22, 0, 6, 256);
    ctx.fillRect(228, 0, 6, 256);
  }
  return toTex(c, 1, 4);
}

function makeAsphaltTexture(alienCracks: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = alienCracks ? '#262138' : '#2c323b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect((i * 37) % 256, (i * 71) % 256, 4, 4);
  }
  ctx.fillStyle = '#f7c128';
  ctx.fillRect(118, 0, 7, 256);
  ctx.fillRect(131, 0, 7, 256);
  ctx.strokeStyle = alienCracks ? '#c95cff' : '#14171c';
  ctx.lineWidth = alienCracks ? 4.5 : 2.5;
  ctx.beginPath();
  ctx.moveTo(30, 24);
  ctx.lineTo(74, 64);
  ctx.lineTo(52, 118);
  ctx.moveTo(214, 136);
  ctx.lineTo(174, 178);
  ctx.lineTo(196, 232);
  ctx.stroke();
  return toTex(c, 1, 5);
}

function makeAlienDeckTexture(variant: 'indigo' | 'emerald' | 'crimsonGold'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  if (variant === 'indigo') {
    ctx.fillStyle = '#241447';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 244);
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 208, 208);
    ctx.fillStyle = '#ff4ecd';
    ctx.beginPath();
    ctx.arc(128, 128, 22, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'emerald') {
    ctx.fillStyle = '#102d3d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#20e39b';
    ctx.lineWidth = 6;
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y + 32);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(14, 0, 12, 256);
    ctx.fillRect(230, 0, 12, 256);
  } else {
    ctx.fillStyle = '#24153d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#b81d4f';
    ctx.fillRect(58, 0, 140, 256);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(50, 0, 10, 256);
    ctx.fillRect(196, 0, 10, 256);
  }
  return toTex(c, 1, 5);
}

function makeCheckerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  const cols = 12;
  const rows = 3;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#181c22' : '#faf7f0';
      ctx.fillRect(col * cw, r * ch, cw + 0.5, ch + 0.5);
    }
  }
  return toTex(c, 1, 1);
}

function makeCheckpointFlagTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  ctx.clearRect(0, 0, 256, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, 'rgba(0, 224, 255, 0.34)');
  grad.addColorStop(1, 'rgba(24, 150, 255, 0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(8, 8, 240, 144);
  ctx.strokeStyle = 'rgba(130, 250, 255, 0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 144);

  ctx.strokeStyle = '#c8fdff';
  ctx.fillStyle = '#9cf8ff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(106, 122);
  ctx.lineTo(106, 38);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(109, 40);
  ctx.quadraticCurveTo(138, 32, 162, 48);
  ctx.quadraticCurveTo(138, 66, 109, 76);
  ctx.closePath();
  ctx.fill();
  return toTex(c, 1, 1);
}

export function createMaterialBank(renderer: THREE.WebGLRenderer): MaterialBank {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  return {
    envMap: envTex,
    labFloors: [
      new THREE.MeshPhysicalMaterial({
        map: track(makeLabFloorPattern('#4b627a', '#3a4d63', '#f7c928', '#25d4ff', 0)),
        roughness: 0.36,
        metalness: 0.25,
        clearcoat: 0.35,
        envMapIntensity: 0.45,
      }),
      new THREE.MeshPhysicalMaterial({
        map: track(makeLabFloorPattern('#323e4f', '#26303d', '#ff922b', '#00e5ff', 1)),
        roughness: 0.34,
        metalness: 0.30,
        clearcoat: 0.4,
        envMapIntensity: 0.45,
      }),
      new THREE.MeshPhysicalMaterial({
        map: track(makeLabFloorPattern('#272c38', '#1d222c', '#51cf66', '#ff4ecd', 2)),
        roughness: 0.32,
        metalness: 0.30,
        clearcoat: 0.4,
        envMapIntensity: 0.45,
      }),
      new THREE.MeshPhysicalMaterial({
        map: track(makeLabFloorPattern('#3b4e63', '#2e3f52', '#38e8ff', '#ffe047', 0)),
        roughness: 0.36,
        metalness: 0.25,
        clearcoat: 0.35,
        envMapIntensity: 0.45,
      }),
    ],
    labWalls: [
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#7093b0', '#2b4a63', '#f5c724', '#ff7b3b', 0)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#649483', '#264d47', '#ff922b', '#38e8ff', 1)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#56668a', '#232b45', '#20e3ff', '#ff4ecd', 0)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#8c6b5a', '#3d2c28', '#ff5e47', '#ffe047', 1)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#4f7c8a', '#1d3847', '#6eff6b', '#ff66cc', 1)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makePaintedWallTexture('#6e5594', '#2a1d47', '#ffe047', '#38e8ff', 0)),
        roughness: 0.62,
        envMapIntensity: 0.3,
      }),
    ],
    labLightPanelMat: new THREE.MeshBasicMaterial({ color: '#f3fcff' }),
    hazardMat: new THREE.MeshStandardMaterial({
      map: track(makeStripeTexture('#f7c928', '#1c2128', 12, 1)),
      roughness: 0.5,
      envMapIntensity: 0.35,
    }),
    sweeperMat: new THREE.MeshStandardMaterial({
      map: track(makeStripeTexture('#e83a30', '#ffffff', 5, 1)),
      roughness: 0.42,
      envMapIntensity: 0.4,
    }),
    radarScreenMat: new THREE.MeshBasicMaterial({ map: track(makeRadarTexture()) }),
    posters: [
      new THREE.MeshBasicMaterial({
        map: track(makePosterTexture('#1b2b3a', '#f7c928', 'AREA 52', 'B.O.B. BAY', '#f7c928', 'bio')),
      }),
      new THREE.MeshBasicMaterial({
        map: track(makePosterTexture('#2b1742', '#38e8ff', 'SLIME LAB', 'CAUTION!', '#28f0ff', 'slime')),
      }),
      new THREE.MeshBasicMaterial({
        map: track(makePosterTexture('#3d1c24', '#ff6b4a', 'TURBINE', 'HIGH VOLT', '#ffe047', 'bolt')),
      }),
      new THREE.MeshBasicMaterial({
        map: track(makePosterTexture('#126b42', '#ffffff', 'BAY BRIDGE', 'KEEP LEFT', '#ffe047', 'arrow')),
      }),
      new THREE.MeshBasicMaterial({
        map: track(makePosterTexture('#241242', '#d066ff', 'UFO CORE', 'SECT. 4', '#38e8ff', 'alien')),
      }),
    ],
    conveyorFwdMat: new THREE.MeshStandardMaterial({
      map: track(makeConveyorTexture(true)),
      roughness: 0.5,
      envMapIntensity: 0.35,
    }),
    conveyorBackMat: new THREE.MeshStandardMaterial({
      map: track(makeConveyorTexture(false)),
      roughness: 0.5,
      envMapIntensity: 0.35,
    }),
    canyonDirts: [
      new THREE.MeshStandardMaterial({
        map: track(makeCanyonDirtTexture(0)),
        roughness: 0.92,
        envMapIntensity: 0.2,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makeCanyonDirtTexture(1)),
        roughness: 0.92,
        envMapIntensity: 0.2,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makeCanyonDirtTexture(2)),
        roughness: 0.92,
        envMapIntensity: 0.2,
      }),
    ],
    canyonCliffs: [
      new THREE.MeshStandardMaterial({
        map: track(makeSandstoneTexture(['#b84220', '#de672c', '#993016', '#e6833e', '#7c2410'])),
        roughness: 0.90,
        envMapIntensity: 0.22,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makeSandstoneTexture(['#782a46', '#c45131', '#a63a35', '#de763f', '#571b33'])),
        roughness: 0.90,
        envMapIntensity: 0.22,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makeSandstoneTexture(['#d17d28', '#f0aa48', '#b55622', '#ffd170', '#8f3f19'])),
        roughness: 0.90,
        envMapIntensity: 0.22,
      }),
      new THREE.MeshStandardMaterial({
        map: track(makeSandstoneTexture(['#593852', '#9e473f', '#24948c', '#d9783b', '#42253d'])),
        roughness: 0.90,
        envMapIntensity: 0.22,
      }),
    ],
    woodPlankMat: new THREE.MeshStandardMaterial({
      map: track(makeWoodPlankTexture(false)),
      roughness: 0.85,
      envMapIntensity: 0.22,
    }),
    woodPaintedMat: new THREE.MeshStandardMaterial({
      map: track(makeWoodPlankTexture(true)),
      roughness: 0.82,
      envMapIntensity: 0.28,
    }),
    asphaltCleanMat: new THREE.MeshStandardMaterial({
      map: track(makeAsphaltTexture(false)),
      roughness: 0.86,
      envMapIntensity: 0.28,
    }),
    asphaltAlienMat: new THREE.MeshStandardMaterial({
      map: track(makeAsphaltTexture(true)),
      roughness: 0.82,
      envMapIntensity: 0.35,
    }),
    bridgeOrangeMat: new THREE.MeshStandardMaterial({
      color: '#eb4b20',
      roughness: 0.45,
      metalness: 0.15,
      envMapIntensity: 0.45,
    }),
    bridgeCurbMat: new THREE.MeshStandardMaterial({
      map: track(makeStripeTexture('#e63b2e', '#f5f5f5', 16, 1)),
      roughness: 0.55,
      envMapIntensity: 0.3,
    }),
    bayWaterMat: new THREE.MeshPhysicalMaterial({
      map: track(makeWaterTexture()),
      color: '#ffffff',
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.9,
      envMapIntensity: 0.45,
    }),
    cactusMat: new THREE.MeshStandardMaterial({
      map: track(makeCactusTexture()),
      roughness: 0.72,
      envMapIntensity: 0.25,
    }),
    alienDecks: [
      new THREE.MeshPhysicalMaterial({
        map: track(makeAlienDeckTexture('indigo')),
        roughness: 0.28,
        metalness: 0.45,
        clearcoat: 0.5,
        envMapIntensity: 0.5,
      }),
      new THREE.MeshPhysicalMaterial({
        map: track(makeAlienDeckTexture('emerald')),
        roughness: 0.28,
        metalness: 0.45,
        clearcoat: 0.5,
        envMapIntensity: 0.5,
      }),
      new THREE.MeshPhysicalMaterial({
        map: track(makeAlienDeckTexture('crimsonGold')),
        roughness: 0.28,
        metalness: 0.4,
        clearcoat: 0.5,
        envMapIntensity: 0.5,
      }),
    ],
    alienWallMat: new THREE.MeshStandardMaterial({
      color: '#34225c',
      roughness: 0.42,
      metalness: 0.45,
      envMapIntensity: 0.4,
    }),
    checkerMat: new THREE.MeshStandardMaterial({ map: track(makeCheckerTexture()), roughness: 0.55 }),
    checkpointHoloTex: track(makeCheckpointFlagTexture()),
    dispose() {
      envTex.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
