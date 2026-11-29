import * as THREE from 'three';
import { PartCollector, getFootprintElevationRange, makeFacadeSign } from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

// =========================================================================
// Procedural Baked-AO & Painterly Canvas Textures (Three.js r170 SRGB)
// =========================================================================
function makeStylizedConcreteTex(hexBase, hexShadow) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, hexShadow);
  g.addColorStop(0.08, hexBase);
  g.addColorStop(0.92, hexBase);
  g.addColorStop(1.0, hexShadow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  let s = 101;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,250,238,0.022)' : 'rgba(120,96,72,0.015)';
    ctx.fillRect(r() * 256, r() * 256, 14 + r() * 26, 6 + r() * 14);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeTerracottaWallAOTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#783223');
  g.addColorStop(0.20, '#b0503a');
  g.addColorStop(0.86, '#ba5942');
  g.addColorStop(1.0, '#913c29');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  let s = 777;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,200,165,0.025)' : 'rgba(65,24,16,0.024)';
    ctx.fillRect(r() * 256, r() * 256, 18 + r() * 32, 6 + r() * 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFineBrickTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#99432f';
  ctx.fillRect(0, 0, 512, 512);
  let s = 4242;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let y = 0; y < 512; y += 6) {
    const off = ((y / 6) % 2) * 8;
    for (let x = -8; x < 512; x += 16) {
      const v = Math.floor((r() - 0.5) * 20);
      ctx.fillStyle = `rgb(${158 + v},${70 + Math.floor(v * 0.5)},${48 + Math.floor(v * 0.4)})`;
      ctx.fillRect(x + off, y, 14.8, 5.0);
    }
  }
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(40,12,8,0.28)');
  g.addColorStop(0.15, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(30,10,6,0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function makeWindowGridTex(cols, rows, rx = 1, ry = 1) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1e3246');
  g.addColorStop(0.52, '#304e68');
  g.addColorStop(1.0, '#496e8c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(10,16,22,0.34)';
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = '#222931';
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let i = 0; i <= cols; i++) ctx.fillRect(i * cw - 3, 0, 6, 256);
  for (let j = 0; j <= rows; j++) ctx.fillRect(0, j * rh - 3, 256, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

function makeBannerTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c3632';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#e5bfb2';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 112, 240);
  ctx.fillStyle = '#e8c4b6';
  ctx.beginPath();
  ctx.arc(64, 96, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9c3632';
  ctx.beginPath();
  ctx.arc(64, 96, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0d8ce';
  ctx.fillRect(26, 152, 76, 12);
  ctx.fillRect(36, 178, 56, 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSidewalkTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4c5b0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(90,76,62,0.34)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeSignTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 192);
  ctx.font = '700 66px Inter, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#4c443a';
  ctx.fillText('PALMA HALL', 512, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.006) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.02) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 8);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * 1:1 Stylized Game-Art Low-Poly Recreation of UP Diliman Palma Hall (AS / CSSP).
 * Faithfully ports the proportions, nested 3-tier portico, 25 bullnose steps,
 * baked-AO concrete & terracotta textures, 12-fin brise-soleil, deep shaded wing bays,
 * fine brick towers, and subsurface-lit instanced foliage onto the exact UP Diliman
 * OSM footprint (`X: 4.26..21.95, Z: 3.31..9.61`) and DEM terrain.
 */
export function buildPalmaHall(b) {
  const creamTex = makeStylizedConcreteTex('#f2e6cf', '#dfd1b8');
  const creamShadeTex = makeStylizedConcreteTex('#e2d4bc', '#c7b89c');
  const terraTex = makeTerracottaWallAOTex();
  const brickTex = makeFineBrickTex();
  const stepsTex = makeStylizedConcreteTex('#b25942', '#8a3e2c');
  const sidewalkTex = makeSidewalkTex();
  const bannerTex = makeBannerTex();
  const signTex = makeSignTex();

  const mats = {
    cream: new THREE.MeshStandardMaterial({ color: creamTex ? 0xffffff : 0xf2e6cf, map: creamTex, roughness: 0.86 }),
    creamShade: new THREE.MeshStandardMaterial({ color: creamShadeTex ? 0xffffff : 0xe2d4bc, map: creamShadeTex, roughness: 0.90 }),
    plinth: new THREE.MeshStandardMaterial({ color: 0xc2b6a0, roughness: 0.92 }),
    soffit: new THREE.MeshStandardMaterial({ color: 0xb2a186, roughness: 0.94 }),
    terracotta: new THREE.MeshStandardMaterial({ color: terraTex ? 0xffffff : 0xb0503a, map: terraTex, roughness: 0.84 }),
    terraRoof: new THREE.MeshStandardMaterial({ color: 0xa64632, roughness: 0.86, flatShading: true }),
    terraBrick: new THREE.MeshStandardMaterial({ color: brickTex ? 0xffffff : 0x99432f, map: brickTex, roughness: 0.88 }),
    terraDark: new THREE.MeshStandardMaterial({ color: 0x7e3424, roughness: 0.88 }),
    steps: new THREE.MeshStandardMaterial({ color: stepsTex ? 0xffffff : 0xaa513b, map: stepsTex, roughness: 0.84 }),
    stepRiser: new THREE.MeshStandardMaterial({ color: 0x763426, roughness: 0.88 }),
    glassBrise: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(5, 4, 2, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.14
    }),
    glassWingEast: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(3, 2, 9 * 0.5, 1.5),
      emissive: 0x162638,
      emissiveIntensity: 0.26,
      roughness: 0.25,
      metalness: 0.14
    }),
    glassWingWest: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(3, 2, 22 * 0.5, 1.5),
      emissive: 0x162638,
      emissiveIntensity: 0.26,
      roughness: 0.25,
      metalness: 0.14
    }),
    glassWingRear: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(3, 2, 4 * 0.5, 1.5),
      emissive: 0x162638,
      emissiveIntensity: 0.26,
      roughness: 0.25,
      metalness: 0.14
    }),
    glassSide: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(4, 6, 1, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.30,
      roughness: 0.22,
      metalness: 0.14
    }),
    lobbyBack: new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.95 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xbac4cf, roughness: 0.28, metalness: 0.78 }),
    poleDark: new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.55, metalness: 0.45 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x679430, roughness: 0.95, flatShading: true }),
    sidewalk: new THREE.MeshStandardMaterial({ color: sidewalkTex ? 0xffffff : 0xd4c5b0, map: sidewalkTex, roughness: 0.90 }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x454b52, roughness: 0.92 }),
    safetyYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.56, metalness: 0.16, flatShading: true }),
    shedGreen: new THREE.MeshStandardMaterial({ color: 0x2f6d4f, roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x9c9282, roughness: 0.90, flatShading: true }),
    signBlue: new THREE.MeshStandardMaterial({ color: 0x2c5784, roughness: 0.52, flatShading: true }),
    banner: new THREE.MeshStandardMaterial({
      color: bannerTex ? 0xffffff : 0x9c3632,
      map: bannerTex,
      roughness: 0.78,
      side: THREE.DoubleSide
    }),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff5d4, emissive: 0xffd27a, emissiveIntensity: 0.35, roughness: 0.3 })
  };

  const matBark = new THREE.MeshStandardMaterial({ color: 0x70563d, roughness: 0.92, flatShading: true });
  const matFoliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });
  matFoliage.customProgramCacheKey = () => 'palma_stylized_foliage_v1';
  matFoliage.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 warmTip = gl_FragColor.rgb * vec3(1.12, 1.08, 0.82);
      vec3 coolShd = gl_FragColor.rgb * vec3(0.76, 0.92, 0.98);
      gl_FragColor.rgb = mix(coolShd, warmTip, smoothstep(0.18, 0.58, lum));
      #include <dithering_fragment>
      `
    );
  };

  const parts = new PartCollector({
    uvBuckets: {
      cream: 'keep',
      creamShade: 'keep',
      terracotta: 'keep',
      steps: 'keep',
      glassBrise: 'keep',
      glassWingEast: 'keep',
      glassWingWest: 'keep',
      glassWingRear: 'keep',
      glassSide: 'keep',
      banner: 'keep',
      terraBrick: 1.2,
      sidewalk: 1.4
    }
  });

  // Scale factor calibrated to HTML's 14.45-unit Portico == real OSM 1.68-unit Portico (`13.91..15.59`)
  const S = 1.68 / 14.45; // 0.11626
  const { minY } = getFootprintElevationRange(b.outer);
  const subBotY = Math.min(minY, 0.25) - 0.85;
  const floorY = 0.90; // Clears entire main front/middle wing DEM (<= 0.78) & keeps natural 0.48 step climb

  const portalH = 16.4 * S; // 1.907
  const westH = 11.4 * S;   // 1.325
  const eastH = 11.1 * S;   // 1.290
  const bsH = 14.2 * S;     // 1.651
  const brickH = 14.8 * S;  // 1.721

  const tmpObj = new THREE.Object3D();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  // =========================================================================
  // 1. FOREGROUND BEVELED SIDEWALK + 25-STEP BULLNOSE AS STEPS & SILVER RAILS
  // =========================================================================
  for (let sx = 4.30; sx < 21.85; sx += 1.15) {
    const segW = Math.min(1.15, 21.95 - sx);
    const scx = sx + segW * 0.5;
    if (scx > 11.42 && scx < 12.42) continue; // Keep West open driveway unbroken
    const swY = getElevation(scx, 1.93) + 0.032;
    parts.addGroundedBox('plinth', segW + 0.02, subBotY, swY - 0.015, 0.36, scx, 1.93);
    parts.addBox('sidewalk', segW + 0.02, 0.030, 0.36, scx, swY, 1.93);
  }

  const pCx = 14.75;
  const pW = 1.68;
  const pFrontZ = 3.44;
  const pBackZ = 5.20;
  const stepZBot = 2.08;
  const landZMin = 2.60;
  const landZMax = 2.93;
  const stepZTop = 3.45;
  const curbY = getElevation(pCx, stepZBot) + 0.02;
  const midLandY = curbY + (floorY - curbY) * 0.48;

  const stepRisers = [];
  const stepTreads = [];

  // Solid podium foundation beneath steps & mid landing so no DEM slope ever pokes through
  parts.addGroundedBox('stepRiser', 2.40, subBotY, curbY + 0.01, 1.44, pCx, (stepZBot + stepZTop) * 0.5);
  parts.addGroundedBox('steps', 2.24, curbY, midLandY, landZMax - landZMin, pCx, (landZMin + landZMax) * 0.5);

  const lowerN = 12;
  const lowerStepD = (landZMin - stepZBot) / lowerN;
  const lowerStepRise = (midLandY - curbY) / lowerN;
  for (let i = 0; i < lowerN; i++) {
    const sh = (i + 1) * lowerStepRise;
    const sz = stepZBot + (i + 0.5) * lowerStepD;
    const sw = 2.38 - i * 0.011;
    tmpObj.position.set(pCx, curbY + sh * 0.5, sz);
    tmpObj.scale.set(sw, sh, lowerStepD);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.updateMatrix();
    stepRisers.push(tmpObj.matrix.clone());

    tmpObj.position.set(pCx, curbY + sh + 0.003, sz - 0.002);
    tmpObj.scale.set(sw + 0.006, 0.006, lowerStepD + 0.007);
    tmpObj.updateMatrix();
    stepTreads.push(tmpObj.matrix.clone());
  }

  const upperN = 13;
  const upperStepD = (stepZTop - landZMax) / upperN;
  const upperStepRise = (floorY - midLandY) / upperN;
  for (let i = 0; i < upperN; i++) {
    const topY = midLandY + (i + 1) * upperStepRise;
    const risH = topY - (curbY + 0.02);
    const sz = landZMax + (i + 0.5) * upperStepD;
    const sw = 2.05 - i * 0.009;
    tmpObj.position.set(pCx, curbY + 0.02 + risH * 0.5, sz);
    tmpObj.scale.set(sw, risH, upperStepD);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.updateMatrix();
    stepRisers.push(tmpObj.matrix.clone());

    tmpObj.position.set(pCx, topY + 0.003, sz - 0.002);
    tmpObj.scale.set(sw + 0.006, 0.006, upperStepD + 0.007);
    tmpObj.updateMatrix();
    stepTreads.push(tmpObj.matrix.clone());
  }

  // Portico & stair cheek walls + diagonal brushed silver pipe handrails
  for (const side of [-1, 1]) {
    parts.addGroundedBox('plinth', 0.19, subBotY, curbY + 0.02, 0.64, pCx + side * 1.24, 2.38);
    parts.addGroundedBox('terracotta', 0.19, curbY + 0.01, midLandY + 0.04, 0.64, pCx + side * 1.24, 2.38);

    parts.addGroundedBox('plinth', 0.21, subBotY, curbY + 0.02, 0.62, pCx + side * 1.09, 3.20);
    parts.addGroundedBox('terracotta', 0.21, curbY + 0.01, floorY + 0.04, 0.62, pCx + side * 1.09, 3.20);

    const rxL = pCx + side * 1.14;
    addAngledRail(parts, 'silver', rxL, curbY + 0.09, 2.09, rxL, midLandY + 0.09, 2.61, 0.0055);
    parts.addCylinder('silver', 0.0045, 0.0045, 0.09, 6, rxL, curbY + 0.045, 2.09);
    parts.addCylinder('silver', 0.0045, 0.0045, 0.09, 6, rxL, midLandY + 0.045, 2.61);

    const rxU = pCx + side * 0.97;
    addAngledRail(parts, 'silver', rxU, midLandY + 0.09, 2.94, rxU, floorY + 0.09, 3.45, 0.0055);
    parts.addCylinder('silver', 0.0045, 0.0045, 0.09, 6, rxU, midLandY + 0.045, 2.94);
    parts.addCylinder('silver', 0.0045, 0.0045, 0.09, 6, rxU, floorY + 0.045, 3.45);
  }

  // =========================================================================
  // 2. MONUMENTAL 3-TIER NESTED PORTICO, LOBBY & REAR AUDITORIUM
  // =========================================================================
  const frameD = pBackZ - pFrontZ; // Watertight 1.76 depth connecting cleanly into wings (`3.44..5.20`)
  const frameCz = pFrontZ + frameD * 0.5;
  const pierW = 1.55 * S; // 0.180

  parts.addGroundedBox('plinth', 2.24, subBotY, floorY - 0.06, 1.92, pCx, pFrontZ + 0.96);
  parts.addGroundedBox('steps', 2.24, floorY - 0.06, floorY + 0.005, 1.92, pCx, pFrontZ + 0.96);

  // Outer Frame (`cream`) — clean continuous outer jambs from front steps to main building
  for (const sx of [-pW * 0.5 + pierW * 0.5, pW * 0.5 - pierW * 0.5]) {
    parts.addGroundedBox('plinth', pierW, subBotY, floorY, frameD, pCx + sx, frameCz);
    parts.addBox('cream', pierW, portalH, frameD, pCx + sx, floorY + portalH * 0.5, frameCz);
  }
  parts.addBox('cream', pW, 2.25 * S, frameD, pCx, floorY + portalH - 1.125 * S, frameCz);
  parts.addBox('terraRoof', pW + 0.04, 0.30 * S, frameD + 0.02, pCx, floorY + portalH + 0.15 * S, frameCz);

  // Middle Nested Reveal Frame (`creamShade`)
  const midJambW = 0.55 * S;
  const midH = 14.15 * S;
  const midD = frameD - 0.06;
  const midCz = pFrontZ + 0.03 + midD * 0.5;
  for (const sx of [-5.4 * S, 5.4 * S]) {
    parts.addBox('creamShade', midJambW, midH, midD, pCx + sx, floorY + midH * 0.5, midCz);
  }
  parts.addBox('creamShade', 11.35 * S, 0.75 * S, midD, pCx, floorY + 13.78 * S, midCz);

  // Inner Deep Soffit Frame (`soffit`)
  const inJambW = 0.45 * S;
  const inH = 13.4 * S;
  const inD = frameD - 0.12;
  const inCz = pFrontZ + 0.06 + inD * 0.5;
  for (const sx of [-4.9 * S, 4.9 * S]) {
    parts.addBox('soffit', inJambW, inH, inD, pCx + sx, floorY + inH * 0.5, inCz);
  }
  parts.addBox('soffit', 10.25 * S, 0.72 * S, inD, pCx, floorY + 13.05 * S, inCz);

  // Twin tall square columns + 4 recessed ceiling soffit beams
  for (const cx of [-1.78 * S, 1.78 * S]) {
    parts.addBox('cream', 1.12 * S, 12.75 * S, 1.45 * S, pCx + cx, floorY + 6.375 * S, pFrontZ + 1.55 * S);
  }
  for (const bx of [-3.4 * S, -1.78 * S, 1.78 * S, 3.4 * S]) {
    parts.addBox('soffit', 0.44 * S, 0.85 * S, frameD - 0.25, pCx + bx, floorY + 12.35 * S, frameCz + 0.06);
  }

  // Deep 3-Story Lobby + Inner Gridded Curtain Wall + Gallery Corridors
  parts.addBox('lobbyBack', 10.2 * S, 13.0 * S, 0.07, pCx, floorY + 6.5 * S, pBackZ - 0.06);
  parts.addBox('glassSide', 9.6 * S, 3.8 * S, 0.025, pCx, floorY + 1.9 * S, pBackZ - 0.62);
  for (const ix of [-2.2 * S, 2.2 * S]) {
    parts.addBox('soffit', 0.55 * S, 3.8 * S, 0.55 * S, pCx + ix, floorY + 1.9 * S, pBackZ - 0.34);
  }
  for (const fy of [4.2 * S, 8.2 * S]) {
    parts.addBox('creamShade', 9.8 * S, 0.95 * S, 3.2 * S, pCx, floorY + fy, pBackZ - 0.44);
    parts.addBox('poleDark', 9.8 * S, 0.18 * S, 0.2 * S, pCx, floorY + fy + 0.95 * S, pBackZ - 0.61);
    parts.addBox('glassWingEast', 9.6 * S, 2.9 * S, 0.02, pCx, floorY + fy + 1.9 * S, pBackZ - 0.28);
  }
  // Full-depth inner cheek curtain wall (`glassSide` on West inner face) + solid inner East cheek
  parts.addBox('glassSide', 0.026, 11.8 * S, frameD - 0.26, pCx - 4.62 * S, floorY + 5.9 * S, frameCz + 0.05);
  parts.addBox('creamShade', 0.035, 12.2 * S, frameD - 0.26, pCx + 4.62 * S, floorY + 6.1 * S, frameCz + 0.05);

  // Rear Core behind Portico (`Z: 5.15..6.58`) + Detailed Rear Auditorium (`X: 14.29..16.86, Z: 6.57..8.92`)
  parts.addGroundedBox('plinth', 1.70, subBotY, floorY, 1.44, pCx, 5.86);
  parts.addBox('creamShade', 1.70, 15.2 * S, 1.44, pCx, floorY + 7.6 * S, 5.86);
  parts.addBox('terraRoof', 1.74, 0.42 * S, 1.48, pCx, floorY + 15.4 * S, 5.86);

  const audFloorY = Math.max(floorY, 1.00);
  const audH = 12.4 * S;
  parts.addGroundedBox('plinth', 2.57, subBotY, audFloorY, 2.35, 15.58, 7.75);
  parts.addBox('creamShade', 2.52, audH, 2.30, 15.58, audFloorY + audH * 0.5, 7.75);
  parts.addBox('glassWingRear', 2.54, audH - 0.14, 1.85, 15.58, audFloorY + audH * 0.5, 7.75);
  for (let s = 0; s <= 3; s++) {
    parts.addBox('cream', 2.56, 0.085, 2.34, 15.58, audFloorY + s * ((audH - 0.08) / 3) + 0.04, 7.75);
  }
  parts.addBox('terraRoof', 2.60, 0.48 * S, 2.38, 15.58, audFloorY + audH + 0.24 * S, 7.75);

  // =========================================================================
  // 3. EAST FINE-BRICK TOWER & 12-FIN BRISE-SOLEIL BLOCK (`X: 15.59..17.61`)
  // =========================================================================
  parts.addGroundedBox('plinth', 0.42, subBotY, floorY, 0.96, 15.80, 4.10);
  parts.addBox('terraBrick', 0.42, brickH, 0.96, 15.80, floorY + brickH * 0.5, 4.10);
  parts.addBox('terraDark', 0.44, 0.35 * S, 0.98, 15.80, floorY + 14.95 * S, 4.10);

  const bsX0 = 16.01;
  const bsX1 = 17.61;
  const bsCx = (bsX0 + bsX1) * 0.5;
  const bsW = bsX1 - bsX0;
  parts.addGroundedBox('plinth', bsW, subBotY, floorY, 1.84, bsCx, 4.62);
  parts.addBox('cream', bsW, bsH, 1.84, bsCx, floorY + bsH * 0.5, 4.62);
  parts.addBox('cream', bsW + 0.09, 0.95 * S, 1.95, bsCx, floorY + 14.1 * S, 4.58);
  parts.addBox('terraRoof', bsW + 0.12, 0.32 * S, 1.98, bsCx, floorY + 14.7 * S, 4.58);
  parts.addBox('glassBrise', bsW - 0.16, 8.8 * S, 0.04, bsCx, floorY + 9.2 * S, 3.69);

  const bsFinMats = [];
  for (let i = 0; i < 12; i++) {
    const fx = 16.09 + (i * 1.44) / 11;
    tmpObj.position.set(fx, floorY + 9.2 * S, 3.62);
    tmpObj.scale.set(0.22 * S, 8.8 * S, 1.25 * S);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.updateMatrix();
    bsFinMats.push(tmpObj.matrix.clone());
  }
  for (const hy of [7.7 * S, 10.7 * S]) {
    parts.addBox('creamShade', bsW - 0.14, 0.28 * S, 0.10, bsCx, floorY + hy, 3.64);
  }

  // Projecting Smooth Terracotta Entrance Box + Glazed Lower Foyer & 4 Columns
  parts.addBox('terracotta', 1.28, 2.9 * S, 0.37, 17.00, floorY + 4.35 * S, 3.62);
  parts.addBox('terraDark', 1.30, 0.22 * S, 0.39, 17.00, floorY + 5.9 * S, 3.62);
  parts.addBox('glassSide', 1.48, 3.0 * S, 0.04, bsCx, floorY + 1.5 * S, 3.69);
  for (const px of [16.34, 16.71, 17.09, 17.46]) {
    parts.addBox('cream', 0.42 * S, 3.0 * S, 0.42 * S, px, floorY + 1.5 * S, 3.49);
  }

  // =========================================================================
  // 4. DEEP-BAY SUNLIT EAST & WEST WINGS + FINE-BRICK END TOWERS
  // =========================================================================
  const wingColMats = [];
  function buildDetailedWing(xStart, xEnd, frontZ, backZ, bays, stories, height, glassBucket) {
    const totalW = xEnd - xStart;
    const cx = (xStart + xEnd) * 0.5;
    const totalD = backZ - frontZ;
    const bayW = totalW / bays;
    const coreD = totalD * 0.58;
    const coreCz = backZ - coreD * 0.5;
    const slabD = totalD * 0.33;
    const slabCz = backZ - coreD - slabD * 0.5;
    const colZ = frontZ + 0.06;

    parts.addGroundedBox('plinth', totalW, subBotY, floorY, totalD, cx, (frontZ + backZ) * 0.5);
    parts.addBox('creamShade', totalW, height, coreD, cx, floorY + height * 0.5, coreCz);
    parts.addBox(glassBucket, totalW - 0.03, height - 0.05, 0.035, cx, floorY + height * 0.5, backZ - coreD - 0.01);
    parts.addBox(glassBucket, totalW - 0.04, height - 0.08, 0.03, cx, floorY + height * 0.5, backZ + 0.01);

    const fh = (height - 0.6 * S) / stories;
    for (let s = 0; s <= stories; s++) {
      const fy = floorY + s * fh;
      const slabH = s === stories ? 0.58 * S : 0.92 * S;
      parts.addBox('cream', totalW, slabH, slabD, cx, fy + slabH * 0.5, slabCz);
      if (s > 0) parts.addBox('soffit', totalW - 0.04, 0.14 * S, slabD - 0.03, cx, fy - 0.006, slabCz + 0.01);
    }

    for (let i = 0; i <= bays; i++) {
      const px = xStart + i * bayW;
      tmpObj.position.set(px, floorY + height * 0.5, colZ);
      tmpObj.scale.set(0.42 * S, height, 0.65 * S);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      wingColMats.push(tmpObj.matrix.clone());

      tmpObj.position.set(px, floorY + height * 0.5, backZ + 0.01);
      tmpObj.scale.set(0.36 * S, height, 0.45 * S);
      tmpObj.updateMatrix();
      wingColMats.push(tmpObj.matrix.clone());
    }

    parts.addBox('terraRoof', totalW + 0.07, 0.48 * S, totalD + 0.06, cx, floorY + height + 0.24 * S, (frontZ + backZ) * 0.5);
  }

  buildDetailedWing(17.61, 21.31, 4.56, 6.03, 9, 3, eastH, 'glassWingEast');
  buildDetailedWing(4.76, 13.91, 5.18, 6.58, 22, 3, westH, 'glassWingWest');

  // East End Fine-Brick Tower (`21.31..21.95`) + SE Corner Glazed Stairwell Shaft (`Z: 3.92..4.56`)
  const eastEndH = eastH + 1.4 * S;
  parts.addGroundedBox('plinth', 0.64, subBotY, floorY, 1.75, 21.63, 5.15);
  parts.addBox('terraBrick', 0.64, eastEndH, 1.75, 21.63, floorY + eastEndH * 0.5, 5.15);
  parts.addBox('terraDark', 0.68, 0.48 * S, 1.80, 21.63, floorY + eastEndH + 0.24 * S, 5.15);
  parts.addGroundedBox('plinth', 0.60, subBotY, floorY, 0.38, 21.62, 4.10);
  parts.addBox('cream', 0.58, eastEndH, 0.36, 21.61, floorY + eastEndH * 0.5, 4.10);
  parts.addBox('glassSide', 0.05, eastEndH - 0.14, 0.34, 21.91, floorY + eastEndH * 0.5, 4.10);
  for (const fz of [3.95, 4.10, 4.25]) {
    parts.addBox('cream', 0.04, eastEndH - 0.06, 0.03, 21.94, floorY + eastEndH * 0.5, fz);
  }
  parts.addBox('terraRoof', 0.64, 0.48 * S, 0.42, 21.61, floorY + eastEndH + 0.24 * S, 4.10);

  // West End Fine-Brick Tower (`4.26..4.76, Z: 5.18..6.58`) + West Rear Wing (`5.00..6.54, Z: 6.58..9.61`)
  const westEndH = westH + 1.4 * S;
  parts.addGroundedBox('plinth', 0.50, subBotY, floorY, 1.40, 4.51, 5.88);
  parts.addBox('terraBrick', 0.50, westEndH, 1.40, 4.51, floorY + westEndH * 0.5, 5.88);
  parts.addBox('terraDark', 0.54, 0.48 * S, 1.46, 4.51, floorY + westEndH + 0.24 * S, 5.88);

  parts.addGroundedBox('plinth', 1.54, subBotY, floorY, 3.03, 5.77, 8.10);
  parts.addBox('creamShade', 1.48, westH, 2.98, 5.77, floorY + westH * 0.5, 8.10);
  parts.addBox('glassWingRear', 1.50, westH - 0.08, 2.40, 5.77, floorY + westH * 0.5, 8.10);
  for (let s = 0; s <= 3; s++) {
    parts.addBox('cream', 1.54, 0.085, 3.02, 5.77, floorY + s * ((westH - 0.08) / 3) + 0.04, 8.10);
  }
  parts.addBox('terraRoof', 1.60, 0.48 * S, 3.08, 5.77, floorY + westH + 0.24 * S, 8.10);

  // =========================================================================
  // 5. TWO-TIER TERRACOTTA RETAINING WALLS, OPEN WEST DRIVEWAY & PERIMETERS
  // =========================================================================
  function buildTerraceTier(x0, x1, lowTopY, upTopY) {
    const w = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    // Upper grass lawn + clean upper baked-AO terracotta wall (lip at Z=3.55)
    parts.addGroundedBox('grass', w, subBotY, upTopY - 0.015, 1.55, cx, 4.35);
    parts.addGroundedBox('plinth', w, subBotY, upTopY - 0.28, 0.09, cx, 3.55);
    parts.addGroundedBox('terracotta', w, upTopY - 0.28, upTopY, 0.09, cx, 3.55);
    // Lower grass lawn + lower baked-AO terracotta wall (lip at Z=2.72)
    parts.addGroundedBox('grass', w, subBotY, lowTopY - 0.015, 0.80, cx, 3.12);
    parts.addGroundedBox('plinth', w, subBotY, lowTopY - 0.24, 0.09, cx, 2.72);
    parts.addGroundedBox('terracotta', w, lowTopY - 0.24, lowTopY, 0.09, cx, 2.72);
  }

  // East Terrace (`16.05..21.35`, sidewalk ~0.37)
  const eastLowY = 0.56;
  const eastUpY = 0.74;
  buildTerraceTier(16.05, 21.35, eastLowY, eastUpY);
  // Lower landing planter right in front of Brise-Soleil entrance
  parts.addGroundedBox('plinth', 1.72, subBotY, eastLowY - 0.14, 0.34, bsCx, 3.06);
  parts.addGroundedBox('terracotta', 1.72, eastLowY - 0.14, eastLowY + 0.08, 0.34, bsCx, 3.06);

  // Mid-West Planter (`12.52..13.48`, right between AS Steps & West Driveway)
  const midLowY = 0.62;
  const midUpY = 0.77;
  buildTerraceTier(12.52, 13.48, midLowY, midUpY);
  parts.addGroundedBox('terracotta', 0.09, midLowY - 0.24, midLowY, 0.86, 12.54, 3.12);
  parts.addGroundedBox('terracotta', 0.09, midUpY - 0.28, midUpY, 1.62, 12.54, 4.35);

  // West Terrace stepped cleanly along sloped Roxas Ave (`7.80..11.38` & `4.30..7.80`)
  const westInLowY = 0.63;
  const westInUpY = 0.78;
  const westOutLowY = 0.54;
  const westOutUpY = 0.70;
  buildTerraceTier(7.80, 11.38, westInLowY, westInUpY);
  buildTerraceTier(4.30, 7.80, westOutLowY, westOutUpY);
  parts.addGroundedBox('terracotta', 0.09, westInLowY - 0.24, westInLowY, 0.86, 11.36, 3.12);
  parts.addGroundedBox('terracotta', 0.09, westInUpY - 0.28, westInUpY, 1.62, 11.36, 4.35);
  parts.addGroundedBox('terracotta', 0.09, westOutLowY - 0.24, westOutLowY, 0.86, 4.32, 3.12);
  parts.addGroundedBox('terracotta', 0.09, westOutUpY - 0.28, westOutUpY, 1.62, 4.32, 4.35);

  // Open West Driveway Corridor (`X: 11.44..12.40`) + basement garage + covered walkway + yellow gate
  for (const [zA, zB] of [[2.15, 3.18], [3.18, 4.22], [4.22, 5.26]]) {
    const zMid = (zA + zB) * 0.5;
    parts.addGroundedBox('asphalt', 0.94, subBotY, getElevation(11.92, zMid) + 0.02, zB - zA + 0.02, 11.92, zMid);
  }
  const garBotY = getElevation(11.91, 5.22) + 0.02;
  parts.addGroundedBox('lobbyBack', 0.68, garBotY, garBotY + 0.42, 0.14, 11.91, 5.20);
  parts.addGroundedBox('cream', 0.10, garBotY, garBotY + 0.46, 0.16, 11.52, 5.20);
  parts.addGroundedBox('cream', 0.10, garBotY, garBotY + 0.46, 0.16, 12.30, 5.20);
  parts.addBox('cream', 0.88, 0.08, 0.18, 11.91, garBotY + 0.44, 5.20);

  const dwWalkYa = getElevation(12.32, 2.85) + 0.03;
  const dwWalkYb = getElevation(12.32, 5.22) + 0.03;
  const dwWalkPitch = Math.atan2(dwWalkYb - dwWalkYa, 2.37);
  const dwCanopy = new THREE.CylinderGeometry(0.18, 0.18, Math.hypot(2.37, dwWalkYb - dwWalkYa) + 0.04, 10, 1, true, 0, Math.PI);
  dwCanopy.rotateZ(Math.PI / 2);
  dwCanopy.rotateY(Math.PI / 2);
  dwCanopy.rotateX(-dwWalkPitch);
  dwCanopy.scale(1, 0.65, 1);
  dwCanopy.translate(12.32, (dwWalkYa + dwWalkYb) * 0.5 + 0.42, 4.035);
  parts.add('shedGreen', dwCanopy);
  for (const pz of [2.92, 4.04, 5.15]) {
    const py = getElevation(12.32, pz) + 0.02;
    for (const px of [12.18, 12.46]) parts.addGroundedBox('poleDark', 0.026, py - 0.05, py + 0.41, 0.026, px, pz);
  }

  const gateBaseY = getElevation(11.40, 2.68) + 0.02;
  const gAng = -0.95;
  const gCos = Math.cos(gAng);
  const gSin = Math.sin(gAng);
  parts.addGroundedBox('safetyYellow', 0.048, gateBaseY - 0.05, gateBaseY + 0.36, 0.048, 11.40, 2.68);
  for (const barY of [gateBaseY + 0.12, gateBaseY + 0.22, gateBaseY + 0.32]) {
    parts.addBox('safetyYellow', 0.54, 0.022, 0.022, 11.40 + 0.27 * gCos, barY, 2.68 - 0.27 * gSin, 0, gAng, 0);
  }
  for (const dist of [0.12, 0.34, 0.52]) {
    parts.addGroundedBox('safetyYellow', 0.022, gateBaseY + 0.11, gateBaseY + 0.33, 0.022, 11.40 + dist * gCos, 2.68 - dist * gSin);
  }
  for (const [bx, bz] of [[11.44, 2.26], [11.44, 2.46], [12.22, 2.32], [12.22, 2.52]]) {
    const by = getElevation(bx, bz);
    parts.addGroundedBox('safetyYellow', 0.03, by - 0.05, by + 0.20, 0.03, bx, bz);
  }
  for (let s = 0; s < 4; s++) {
    const t = (s + 0.5) / 4;
    const sy = getElevation(11.48, 2.78) + t * Math.max(0.16, westInLowY - getElevation(11.48, 2.78));
    parts.addGroundedBox('plinth', 0.16, subBotY, sy, 0.14, 11.46, 2.78 + t * 0.48);
  }

  // NW Corner L-wrap + ASCAL Ramp + Roces Embankment (`2.08..4.35`)
  const nwCornerLowY = getElevation(2.75, 2.85) + 0.26;
  const nwCornerMidY = nwCornerLowY + 0.22;
  parts.addGroundedBox('terracotta', 1.72, subBotY, nwCornerLowY, 2.34, 3.42, 3.92);
  parts.addGroundedBox('grass', 1.50, subBotY, nwCornerLowY - 0.02, 2.12, 3.42, 3.92);
  parts.addGroundedBox('terracotta', 1.15, subBotY, nwCornerMidY, 1.62, 3.70, 4.18);
  parts.addGroundedBox('grass', 0.96, subBotY, nwCornerMidY - 0.02, 1.44, 3.70, 4.18);

  const ascalX0 = 2.45;
  const ascalX1 = 4.26;
  const ascalZ = 5.35;
  const ascalBotY = getElevation(ascalX0, ascalZ) + 0.05;
  const ascalTopY = floorY - 0.04;
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8;
    parts.addGroundedBox('plinth', (ascalX1 - ascalX0) / 8 + 0.03, subBotY, ascalBotY + t * (ascalTopY - ascalBotY), 0.52, ascalX0 + t * (ascalX1 - ascalX0), ascalZ);
  }
  const ascalCanopy = new THREE.CylinderGeometry(0.28, 0.28, Math.hypot(ascalX1 - ascalX0, ascalTopY - ascalBotY) + 0.12, 10, 1, true, 0, Math.PI);
  ascalCanopy.rotateZ(Math.PI / 2 + Math.atan2(ascalTopY - ascalBotY, ascalX1 - ascalX0));
  ascalCanopy.scale(1, 0.65, 1);
  ascalCanopy.translate((ascalX0 + ascalX1) * 0.5, (ascalBotY + ascalTopY) * 0.5 + 0.46, ascalZ);
  parts.add('shedGreen', ascalCanopy);
  for (const postT of [0.06, 0.5, 0.94]) {
    const px = ascalX0 + postT * (ascalX1 - ascalX0);
    const pyBot = ascalBotY + postT * (ascalTopY - ascalBotY);
    for (const pzOff of [-0.21, 0.21]) parts.addGroundedBox('poleDark', 0.036, pyBot - 0.05, pyBot + 0.44, 0.036, px, ascalZ + pzOff);
  }

  const rocesLowY = getElevation(2.12, 7.15) + 0.30;
  const rocesMidY = rocesLowY + 0.28;
  parts.addGroundedBox('terraBrick', 0.10, subBotY, rocesLowY + 0.03, 3.02, 2.08, 7.16);
  parts.addGroundedBox('grass', 1.42, subBotY, rocesLowY, 2.94, 2.84, 7.16);
  parts.addGroundedBox('terracotta', 0.10, subBotY, rocesMidY + 0.03, 2.94, 3.56, 7.16);
  parts.addGroundedBox('grass', 1.44, subBotY, rocesMidY, 2.94, 4.30, 7.16);
  parts.addGroundedBox('plinth', 2.92, subBotY, getElevation(3.5, 8.84) + 0.03, 0.30, 3.52, 8.84);

  // Fernandez St Streetscape (`X: 22.69..23.22`) + Staircase + 6-Bay Covered Walkway
  const fernBankY = getElevation(22.30, 7.20) + 0.34;
  parts.addGroundedBox('grass', 1.10, subBotY, fernBankY, 2.40, 22.15, 7.25);
  for (const [zA, zB, mat] of [[3.85, 7.40, 'terraBrick'], [8.05, 8.75, 'terraBrick'], [8.75, 15.25, 'stoneWall']]) {
    const zMid = (zA + zB) * 0.5;
    const wTopY = getElevation(22.74, zMid) + (mat === 'terraBrick' ? 0.32 : 0.26);
    parts.addGroundedBox(mat, 0.10, subBotY, wTopY, zB - zA, 22.74, zMid);
    if (mat === 'stoneWall') {
      for (let gz = zA + 0.15; gz < zB; gz += 0.9) {
        const py = getElevation(22.74, gz) + 0.26;
        parts.addGroundedBox('poleDark', 0.02, py, py + 0.18, 0.02, 22.74, gz);
      }
      parts.addBox('poleDark', 0.014, 0.014, zB - zA, 22.74, getElevation(22.74, zMid) + 0.42, zMid);
    }
  }
  const fStairBotY = getElevation(22.82, 7.72) + 0.03;
  const fStairTopY = Math.max(fernBankY, fStairBotY + 0.32);
  for (let s = 0; s < 6; s++) {
    const t = (s + 0.5) / 6;
    parts.addGroundedBox('plinth', 0.13, subBotY, fStairBotY + t * (fStairTopY - fStairBotY), 0.62, 22.82 - t * 0.65, 7.72);
  }
  parts.addGroundedBox('poleDark', 0.028, fStairBotY, fStairBotY + 0.40, 0.028, 22.82, 7.42);
  parts.addGroundedBox('poleDark', 0.028, fStairBotY, fStairBotY + 0.40, 0.028, 22.82, 8.02);
  parts.addBox('poleDark', 0.024, 0.024, 0.62, 22.82, fStairBotY + 0.40, 7.72);

  const walkSegs = 6;
  const walkZ0 = 3.95;
  const walkZ1 = 15.25;
  const segLen = (walkZ1 - walkZ0) / walkSegs;
  for (let i = 0; i < walkSegs; i++) {
    const za = walkZ0 + i * segLen;
    const zb = za + segLen;
    const zMid = (za + zb) * 0.5;
    const ya = getElevation(23.02, za) + 0.03;
    const yb = getElevation(23.02, zb) + 0.03;
    const yMid = (ya + yb) * 0.5;
    const bayCanopy = new THREE.CylinderGeometry(0.20, 0.20, Math.hypot(segLen, yb - ya) + 0.03, 10, 1, true, 0, Math.PI);
    bayCanopy.rotateZ(Math.PI / 2);
    bayCanopy.rotateY(Math.PI / 2);
    bayCanopy.rotateX(-Math.atan2(yb - ya, segLen));
    bayCanopy.scale(1, 0.65, 1);
    bayCanopy.translate(23.02, yMid + 0.46, zMid);
    parts.add('shedGreen', bayCanopy);
    parts.addGroundedBox('plinth', 0.44, subBotY, yMid + 0.01, segLen + 0.02, 23.02, zMid);
  }
  for (let i = 0; i <= walkSegs * 2; i++) {
    const pz = walkZ0 + (i / (walkSegs * 2)) * (walkZ1 - walkZ0);
    const py = getElevation(23.02, pz) + 0.02;
    for (const px of [22.87, 23.17]) {
      parts.addGroundedBox('plinth', 0.06, py - 0.1, py + 0.07, 0.06, px, pz);
      parts.addGroundedBox('cream', 0.032, py + 0.05, py + 0.45, 0.032, px, pz);
    }
  }

  // =========================================================================
  // 6. STYLIZED STREETLAMPS WITH UP BANNERS, WAITING SHED, SIGNS & AS WALK
  // =========================================================================
  for (const lx of [6.5, 11.1, 16.3, 19.6]) {
    const lz = 2.02;
    const ly = getElevation(lx, lz);
    const lH = 7.8 * S; // 0.907
    parts.addBox('poleDark', 0.65 * S, 0.55 * S, 0.65 * S, lx, ly + 0.32 * S, lz);
    parts.addCylinder('poleDark', 0.09 * S, 0.15 * S, lH, 8, lx, ly + 4.3 * S, lz);
    const arm = new THREE.BoxGeometry(1.8 * S, 0.14 * S, 0.26 * S);
    arm.rotateZ(0.24);
    arm.translate(lx + 0.65 * S, ly + 8.3 * S, lz);
    parts.add('poleDark', arm);
    parts.addBox('lampGlow', 0.88 * S, 0.08 * S, 0.22 * S, lx + 1.1 * S, ly + 8.35 * S, lz);
    parts.addBox('poleDark', 0.08 * S, 0.08 * S, 0.9 * S, lx + 0.35 * S, ly + 6.6 * S, lz);
    parts.addBox('poleDark', 0.08 * S, 0.08 * S, 0.9 * S, lx + 0.35 * S, ly + 4.4 * S, lz);
    const ban = new THREE.PlaneGeometry(0.92 * S, 2.15 * S);
    ban.translate(lx + 0.55 * S, ly + 5.5 * S, lz - 0.008);
    parts.add('banner', ban);
  }

  // Roxas Ave East Waiting Shed (`21.35, 2.25`) + Blue Palms Sign (`12.72, 2.24`) + CSSP Plaque
  const sy = getElevation(21.35, 2.25) + 0.05;
  parts.addGroundedBox('plinth', 1.57, sy - 0.35, sy + 0.05, 0.56, 21.35, 2.25);
  const shedArch = new THREE.CylinderGeometry(0.26, 0.26, 1.45, 10, 1, true, 0, Math.PI);
  shedArch.rotateZ(Math.PI / 2);
  shedArch.scale(1, 0.68, 1);
  shedArch.translate(21.35, sy + 0.48, 2.25);
  parts.add('cream', shedArch);
  for (const px of [-0.638, 0.638]) {
    for (const pz of [-0.20, 0.20]) parts.addGroundedBox('poleDark', 0.04, sy, sy + 0.48, 0.04, 21.35 + px, 2.25 + pz);
  }

  const bSignY = getElevation(12.72, 2.24);
  for (const postOff of [-0.20, 0.20]) parts.addGroundedBox('silver', 0.020, bSignY - 0.1, bSignY + 0.24, 0.020, 12.72 + postOff, 2.24);
  parts.addBox('signBlue', 0.54, 0.14, 0.022, 12.72, bSignY + 0.21, 2.245);
  for (const pxOff of [-0.08, 0.08]) parts.addGroundedBox('silver', 0.012, midLandY + 0.10, midLandY + 0.24, 0.012, pCx - 1.28 + pxOff, 2.16);

  // Rear AS Walk colonnades
  for (const [ax0, ax1] of [[6.54, 14.29], [16.86, 21.30]]) {
    const aw = ax1 - ax0;
    const acx = (ax0 + ax1) * 0.5;
    const walkY = getElevation(acx, 8.62) + 0.03;
    const walkRoofY = Math.max(floorY + 0.52, walkY + 0.42);
    parts.addGroundedBox('plinth', aw, subBotY, walkY, 0.78, acx, 8.62);
    parts.addBox('cream', aw, 0.06, 0.76, acx, walkRoofY, 8.62);
    parts.addBox('terraRoof', aw + 0.04, 0.04, 0.80, acx, walkRoofY + 0.04, 8.62);
    const cols = Math.max(3, Math.round(aw / 1.35));
    for (let i = 0; i <= cols; i++) {
      const colX = ax0 + (i * aw) / cols;
      for (const colZ of [8.32, 8.92]) parts.addGroundedBox('cream', 0.08, walkY, walkRoofY, 0.08, colX, colZ);
    }
  }

  // =========================================================================
  // 7. INSTANCED SUBSURFACE-LIT STYLIZED TREES & CONTINUOUS 2-ROW HEDGES
  // =========================================================================
  let seed = 31415;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const trunkData = [];
  const puffData = [];
  const leafPalette = [0x619428, 0x4f7f20, 0x3e6917, 0x76a834, 0x2f5412];

  function addLeaf(x, y, z, sx, sy, sz, col) {
    tmpObj.position.set(x, y, z);
    tmpObj.rotation.set(rand() * 3.14, rand() * 3.14, rand() * 3.14);
    tmpObj.scale.set(sx, sy, sz);
    tmpObj.updateMatrix();
    puffData.push({ m: tmpObj.matrix.clone(), c: new THREE.Color(col) });
  }

  function queueHedge(x0, x1, yBase, zPos) {
    for (let x = x0; x <= x1; x += 0.55 * S) {
      for (let row = 0; row < 2; row++) {
        const r = (0.42 + rand() * 0.16) * S;
        const col = row === 0 ? leafPalette[rand() > 0.4 ? 0 : 3] : leafPalette[rand() > 0.5 ? 1 : 2];
        addLeaf(
          x + (rand() - 0.5) * 0.22 * S,
          yBase + (0.34 + row * 0.14) * S,
          zPos + (row - 0.5) * 0.4 * S,
          r * 1.15,
          r * 0.78,
          r * 0.95,
          col
        );
      }
    }
  }

  function queueHedgeZ(z0, z1, yBase, xPos) {
    for (let z = z0; z <= z1; z += 0.55 * S) {
      for (let row = 0; row < 2; row++) {
        const r = (0.40 + rand() * 0.14) * S;
        const col = row === 0 ? leafPalette[rand() > 0.4 ? 0 : 3] : leafPalette[rand() > 0.5 ? 1 : 2];
        addLeaf(
          xPos + (row - 0.5) * 0.35 * S,
          yBase + (0.32 + row * 0.12) * S,
          z + (rand() - 0.5) * 0.20 * S,
          r * 0.95,
          r * 0.78,
          r * 1.15,
          col
        );
      }
    }
  }

  // Two-tier continuous hedgerows along East, Mid-West & West terracotta retaining walls + step cheeks
  queueHedge(16.12, 21.30, eastLowY, 2.78);
  queueHedge(16.22, 21.30, eastUpY, 3.60);
  queueHedge(bsCx - 0.74, bsCx + 0.74, eastLowY + 0.08, 3.06);
  queueHedge(12.56, 13.44, midLowY, 2.78);
  queueHedge(12.56, 13.44, midUpY, 3.60);
  queueHedge(7.84, 11.34, westInLowY, 2.78);
  queueHedge(7.84, 11.34, westInUpY, 3.60);
  queueHedge(4.36, 7.78, westOutLowY, 2.78);
  queueHedge(4.36, 7.78, westOutUpY, 3.60);
  for (const side of [-1, 1]) {
    queueHedgeZ(2.94, 3.48, floorY + 0.03, pCx + side * 1.09);
  }
  // NW Roces & Fernandez perimeter hedges
  queueHedge(2.68, 4.18, nwCornerLowY, 2.86);
  queueHedgeZ(2.95, 4.95, nwCornerLowY, 2.68);
  queueHedgeZ(3.48, 4.88, nwCornerMidY, 3.24);
  queueHedgeZ(5.75, 8.55, rocesLowY, 2.24);
  queueHedgeZ(5.75, 8.55, rocesMidY, 3.68);
  queueHedgeZ(3.92, 7.32, getElevation(22.60, 5.6) + 0.30, 22.60);
  queueHedgeZ(8.85, 15.10, getElevation(22.60, 12.0) + 0.24, 22.60);

  function queueTree(x, y, z, scaleMul, type = 'full') {
    const sc = scaleMul * S;
    const th = (type === 'acacia' ? 5.6 : type === 'bush' ? 1.1 : 3.6) * sc;
    const tr = (type === 'acacia' ? 0.34 : type === 'bush' ? 0.10 : 0.22) * sc;
    tmpObj.position.set(x, y + th * 0.5, z);
    tmpObj.rotation.set((rand() - 0.5) * 0.08, rand() * 3.14, (rand() - 0.5) * 0.08);
    tmpObj.scale.set(tr, th, tr);
    tmpObj.updateMatrix();
    trunkData.push(tmpObj.matrix.clone());

    const tips = [[0, th + 0.65 * sc, 0]];
    const bCount = type === 'bush' ? 3 : type === 'acacia' ? 7 : 5;
    for (let b = 0; b < bCount; b++) {
      const a = (b / bCount) * Math.PI * 2 + rand() * 0.45;
      const bl = (type === 'acacia' ? 4.8 : type === 'bush' ? 0.9 : 2.6) * sc;
      const tilt = type === 'acacia' ? 0.92 : type === 'bush' ? 0.55 : 0.68;
      const tx = Math.cos(a) * Math.sin(tilt) * bl;
      const ty = th * 0.68 + Math.cos(tilt) * bl;
      const tz = Math.sin(a) * Math.sin(tilt) * bl;
      tmpObj.position.set(x + tx * 0.45, y + th * 0.68 + Math.cos(tilt) * bl * 0.45, z + tz * 0.45);
      tmpObj.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      tmpObj.scale.set(tr * 0.45, bl, tr * 0.45);
      tmpObj.updateMatrix();
      trunkData.push(tmpObj.matrix.clone());
      tips.push([tx * 0.96, ty * 0.96, tz * 0.96]);
      if (type !== 'bush') {
        tips.push([tx * 0.6 + (rand() - 0.5) * 1.4 * sc, ty * 1.08, tz * 0.6 + (rand() - 0.5) * 1.4 * sc]);
      }
    }

    const perTip = type === 'bush' ? 5 : 6;
    tips.forEach(([ox, oy, oz]) => {
      for (let k = 0; k < perTip; k++) {
        const rad = (type === 'acacia' ? 0.80 : type === 'bush' ? 0.52 : 0.68) * sc * (0.72 + rand() * 0.52);
        const spread = rad * 2.45;
        const py = y + oy + (rand() - 0.42) * spread * 0.62;
        const col = py > y + oy ? leafPalette[rand() > 0.45 ? 3 : 0] : leafPalette[rand() > 0.5 ? 2 : 4];
        addLeaf(
          x + ox + (rand() - 0.5) * spread,
          py,
          z + oz + (rand() - 0.5) * spread,
          rad * 1.24,
          rad * 0.68,
          rad * 1.12,
          col
        );
      }
    });
  }

  // Stylized Upper-Terrace Bushes, Sunlit Trees & Flanking Framing Acacias (clear of sidewalk, steps & wings)
  queueTree(16.22, eastUpY, 3.68, 1.00, 'bush');
  queueTree(17.95, eastUpY, 3.88, 1.42, 'full');
  queueTree(19.25, eastUpY, 3.88, 1.18, 'full');
  queueTree(20.65, eastUpY, 3.86, 0.98, 'bush');

  queueTree(13.02, midUpY, 4.05, 0.96, 'bush');
  queueTree(10.75, westInUpY, 4.42, 0.98, 'bush');
  queueTree(9.20, westInUpY, 4.35, 1.38, 'full');
  queueTree(7.45, westOutUpY, 4.38, 1.18, 'bush');
  queueTree(5.85, westOutUpY, 4.35, 1.42, 'full');

  queueTree(2.95, rocesLowY, 6.25, 1.15, 'full');
  queueTree(4.15, rocesMidY, 6.85, 1.24, 'full');
  queueTree(3.05, rocesLowY, 7.85, 1.12, 'full');
  queueTree(21.95, fernBankY, 6.65, 1.16, 'full');
  queueTree(22.25, fernBankY, 7.95, 1.12, 'full');

  queueTree(12.92, midLowY, 3.05, 1.42, 'acacia');
  queueTree(20.65, eastLowY, 2.98, 1.42, 'acacia');
  queueTree(4.85, westOutLowY, 3.05, 1.42, 'acacia');

  // Build final merged PartCollector group + instanced meshes + crisp header signage
  const group = parts.buildGroup('Landmark_PalmaHall', mats);

  const makeInst = (geo, mat, matsArr, colorsArr = null) => {
    const inst = new THREE.InstancedMesh(geo, mat, matsArr.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < matsArr.length; i++) {
      inst.setMatrixAt(i, matsArr[i]);
      if (colorsArr) inst.setColorAt(i, colorsArr[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (colorsArr && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  };

  group.add(
    makeInst(unitBox, mats.stepRiser, stepRisers),
    makeInst(unitBox, mats.steps, stepTreads),
    makeInst(unitBox, mats.cream, bsFinMats),
    makeInst(unitBox, mats.cream, wingColMats),
    makeInst(new THREE.CylinderGeometry(0.55, 0.95, 1, 7), matBark, trunkData),
    makeInst(new THREE.DodecahedronGeometry(1, 0), matFoliage, puffData.map((p) => p.m), puffData.map((p) => p.c))
  );

  const headerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6 * S, 1.52 * S),
    new THREE.MeshStandardMaterial({
      color: signTex ? 0xffffff : 0x3a322a,
      map: signTex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.85
    })
  );
  headerMesh.position.set(pCx, floorY + 15.35 * S, pFrontZ - 0.006);
  headerMesh.rotation.y = Math.PI;
  group.add(headerMesh);

  const vergeSign = makeFacadeSign('Palma Hall', 0.54, 0.14, {
    color: '#ffffff',
    bgColor: '#2c5784',
    subtitle: 'College of Social Sciences & Philosophy',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    align: 'left',
    borderColor: '#d9e3ee',
    dividerColor: '#7ea2c6',
    fontScale: 1.0
  });
  vergeSign.position.set(12.72, bSignY + 0.21, 2.226);
  vergeSign.rotation.y = Math.PI;
  group.add(vergeSign);

  const csspPlaque = makeFacadeSign('CSSP', 0.26, 0.09, {
    color: '#d8be6b',
    bgColor: '#222528',
    fontFamily: 'Georgia, "Times New Roman", serif',
    borderColor: '#8d793c',
    fontScale: 0.95
  });
  csspPlaque.position.set(pCx - 1.28, midLandY + 0.24, 2.15);
  csspPlaque.rotation.y = Math.PI;
  group.add(csspPlaque);

  return group;
}
