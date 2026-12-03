import * as THREE from 'three';
import { PartCollector, getFootprintElevationRange, makeFacadeSign } from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';
import { loadModelIfPresent } from '../AssetLoader.js';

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
  let s = 307;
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
  ctx.fillRect(0, 0, 256, 42);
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

function makePaverTileTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e4d6be';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(110,92,70,0.32)';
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

function makePHFlagTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0038a8';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(0, 64, 256, 64);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(106, 64);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fcd116';
  ctx.beginPath();
  ctx.arc(38, 64, 15, 0, Math.PI * 2);
  ctx.fill();
  for (const [sx, sy] of [[16, 22], [16, 106], [84, 64]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeUPFlagTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7b1113';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#014421';
  ctx.fillRect(0, 64, 256, 64);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 64, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f3e5ab';
  ctx.beginPath();
  ctx.arc(128, 64, 10, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWavingFlagGeo(w, h, px, py, pz, flipX = false) {
  const g = new THREE.PlaneGeometry(w, h, 8, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) + w * 0.5;
    const t = lx / w;
    pos.setX(i, flipX ? -lx : lx);
    pos.setZ(i, Math.sin(t * Math.PI * 2.2) * 0.045 * t);
    pos.setY(i, pos.getY(i) - 0.025 * t * t);
  }
  g.computeVertexNormals();
  g.translate(px, py, pz);
  return g;
}

function addPartCylinderBetween(parts, bucket, p1, p2, rTop, rBot, segs = 6) {
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.005) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const g = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, g);
}

/**
 * 1:1 Stylized Game-Art Low-Poly Recreation of UP Diliman Quezon Hall & Oblation Plaza.
 * Matches `7b9a2ef8.jpg`, `e6a9a455.jpg`, and `39a8d923.jpg` over its exact OSM footprint
 * (`X: -37.66..-35.47, Z: -16.49..-3.66`) and Osmeña / University Ave roundabout:
 * - Monumental Nakpil peristyle portal with 3D coffered ceiling, 3x3 attic vents, sun-louver clerestory,
 *   8 slender cylindrical columns, inner doorways/windows & curved cantilevered skybridge w/ UP Seal
 * - North & South flanking 3-story wings (tall vertical louver wing detail + sunlit gallery bays)
 * - Stacked-boulder limestone mound (~46 faceted rocks) + anatomical faceted bronze Oblation statue
 * - Twin tall flagpoles w/ waving 3D PH & UP flags, 14 parabolic white fountain water arcs + splash rings,
 *   2 white lattice trellis towers, sleek D-shaped yellow-black roundabout curb & stylized instanced foliage.
 */
export function buildQuezonHall(b) {
  const creamTex = makeStylizedConcreteTex('#f2e5cc', '#dcd0b6');
  const creamShadeTex = makeStylizedConcreteTex('#e0d2b8', '#c6b69a');
  const terraTex = makeStylizedConcreteTex('#c45b3e', '#9d3f28');
  const paverTex = makePaverTileTex();
  const phFlagTex = makePHFlagTex();
  const upFlagTex = makeUPFlagTex();

  const mats = {
    cream: new THREE.MeshStandardMaterial({ color: creamTex ? 0xffffff : 0xf2e5cc, map: creamTex, roughness: 0.86 }),
    creamShade: new THREE.MeshStandardMaterial({ color: creamShadeTex ? 0xffffff : 0xe0d2b8, map: creamShadeTex, roughness: 0.90 }),
    soffit: new THREE.MeshStandardMaterial({ color: 0xb09d82, roughness: 0.94, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: terraTex ? 0xffffff : 0xb85239, map: terraTex, roughness: 0.84 }),
    terraRoof: new THREE.MeshStandardMaterial({ color: 0xb2513a, roughness: 0.85, flatShading: true }),
    slateStone: new THREE.MeshStandardMaterial({ color: 0x666e78, roughness: 0.88, flatShading: true }),
    paverTile: new THREE.MeshStandardMaterial({ color: paverTex ? 0xffffff : 0xe4d6be, map: paverTex, roughness: 0.88 }),
    glassWin: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(3, 3, 1, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.14
    }),
    glassAttic: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(6, 2, 2, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.14
    }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.92, flatShading: true }),
    poolWater: new THREE.MeshStandardMaterial({
      color: 0x4a7ea8,
      emissive: 0x17324a,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.25,
      flatShading: true
    }),
    foamWhite: new THREE.MeshStandardMaterial({
      color: 0xf7fafc,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.25,
      roughness: 0.45,
      flatShading: true
    }),
    rockLight: new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.92, flatShading: true }),
    rockMid: new THREE.MeshStandardMaterial({ color: 0xd6cbb8, roughness: 0.92, flatShading: true }),
    rockDark: new THREE.MeshStandardMaterial({ color: 0xc1b5a0, roughness: 0.92, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0x38524a,
      emissive: 0x101c18,
      emissiveIntensity: 0.22,
      metalness: 0.42,
      roughness: 0.36,
      flatShading: true
    }),
    silverPole: new THREE.MeshStandardMaterial({ color: 0xc4ccd4, metalness: 0.65, roughness: 0.30, flatShading: true }),
    goldCap: new THREE.MeshStandardMaterial({ color: 0xd9a74a, metalness: 0.55, roughness: 0.35, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.78, flatShading: true }),
    curbDark: new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.85, flatShading: true }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.84, flatShading: true }),
    shrubMaroon: new THREE.MeshStandardMaterial({ color: 0x6b252e, roughness: 0.88, flatShading: true }),
    flagPH: new THREE.MeshStandardMaterial({
      color: phFlagTex ? 0xffffff : 0x0038a8,
      map: phFlagTex,
      roughness: 0.72,
      side: THREE.DoubleSide
    }),
    flagUP: new THREE.MeshStandardMaterial({
      color: upFlagTex ? 0xffffff : 0x7b1113,
      map: upFlagTex,
      roughness: 0.72,
      side: THREE.DoubleSide
    })
  };

  const matBark = new THREE.MeshStandardMaterial({ color: 0x785639, roughness: 0.92, flatShading: true });
  const matFoliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });
  matFoliage.customProgramCacheKey = () => 'quezon_stylized_foliage_v1';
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
      glassWin: 'keep',
      glassAttic: 'keep',
      flagPH: 'keep',
      flagUP: 'keep',
      paverTile: 2.2
    }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const pCx = -36.56;
  const pCz = -9.88;
  const plazaCz = -9.94;
  const pMinZ = -12.30;
  const pMaxZ = -7.46; // Portal total Z span = 4.84
  const openSpanZ = 3.24;

  const eastTerraceGroundMax = Math.max(
    getElevation(-34.3, pMinZ),
    getElevation(-34.3, pCz),
    getElevation(-34.3, pMaxZ)
  );
  const floorY = Math.max(maxY + 0.08, eastTerraceGroundMax + 0.22, -0.32);
  const subBotY = Math.min(minY, -1.2) - 0.85;

  // =========================================================================
  // 1. MONUMENTAL NAKPIL PERISTYLE PORTAL, COFFERED CEILING & CURVED BALCONY
  // =========================================================================
  const pW_EW = 2.18;
  const pFrontX = pCx - pW_EW * 0.5; // -37.65
  const pBackX = pCx + pW_EW * 0.5;  // -35.47
  const entabBot = floorY + 2.02;    // Soaring open portico matching `e6a9a455` & `39a8d923`
  const frameTop = floorY + 2.30;
  const atticBot = frameTop;
  const atticTop = floorY + 2.66;

  // Portal podium deck & grand West terracotta steps (`-38.45 .. -37.65`)
  parts.addGroundedBox('slateStone', pW_EW + 0.14, subBotY, floorY, pMaxZ - pMinZ + 0.08, pCx, pCz);
  const portStepsFrontX = -38.45;
  const portStepW = (pFrontX - portStepsFrontX) / 5;
  const portBaseY = floorY - 0.36;
  for (let s = 0; s < 5; s++) {
    const sx = portStepsFrontX + (s + 0.5) * portStepW;
    const sy = portBaseY + ((s + 1) / 5) * (floorY - portBaseY);
    parts.addGroundedBox('terracotta', portStepW + 0.03, subBotY, sy, 3.45, sx, pCz);
  }

  // Twin terracotta pylons + stepped cream picture-frame jambs + inner bevel + recessed walls
  for (const sideSign of [-1, 1]) {
    const pyZ = sideSign < 0 ? pMinZ + 0.29 : pMaxZ - 0.29;
    parts.addGroundedBox('terracotta', pW_EW - 0.04, subBotY, floorY + 2.26, 0.58, pCx, pyZ);

    const jambZ = sideSign < 0 ? pMinZ + 0.72 : pMaxZ - 0.72;
    parts.addGroundedBox('cream', pW_EW + 0.08, floorY - 0.02, frameTop, 0.26, pCx, jambZ);

    const bevelZ = sideSign < 0 ? pCz - openSpanZ * 0.5 - 0.045 : pCz + openSpanZ * 0.5 + 0.045;
    parts.addGroundedBox('creamShade', pW_EW + 0.01, floorY - 0.02, entabBot + 0.09, 0.09, pCx, bevelZ);

    // Inner portico side walls: recessed ground doorways, 2nd-floor balcony windows & 3rd-floor windows
    const innerZ = pCz + sideSign * (openSpanZ * 0.5 - 0.01);
    const inDir = -sideSign;
    // Ground floor doorway w/ stepped frame
    parts.addBox('creamShade', 0.66, 0.66, 0.04, pCx, floorY + 0.33, innerZ + inDir * 0.015);
    parts.addBox('woodDark', 0.46, 0.54, 0.03, pCx, floorY + 0.27, innerZ + inDir * 0.03);
    // 2nd floor window opening onto balcony
    parts.addBox('terracotta', 0.60, 0.10, 0.04, pCx, floorY + 1.24, innerZ + inDir * 0.012);
    parts.addBox('creamShade', 0.60, 0.42, 0.04, pCx, floorY + 1.00, innerZ + inDir * 0.012);
    parts.addBox('glassWin', 0.44, 0.34, 0.03, pCx, floorY + 0.99, innerZ + inDir * 0.026);
    // 3rd floor tall upper window
    parts.addBox('creamShade', 0.54, 0.42, 0.04, pCx, floorY + 1.58, innerZ + inDir * 0.012);
    parts.addBox('glassWin', 0.40, 0.32, 0.03, pCx, floorY + 1.58, innerZ + inDir * 0.026);
  }

  // Stepped architrave lintel & 3D Coffered Portico Ceiling (`4 x 5` grid of intersecting soffit beams)
  parts.addBox('cream', pW_EW + 0.10, frameTop - entabBot, openSpanZ + 0.54, pCx, (entabBot + frameTop) * 0.5, pCz);
  parts.addBox('creamShade', pW_EW + 0.02, 0.08, openSpanZ + 0.18, pCx, entabBot + 0.02, pCz);
  for (let bx = -1.5; bx <= 1.5; bx += 1.0) {
    parts.addBox('soffit', 0.065, 0.065, openSpanZ - 0.06, pCx + bx * 0.48, entabBot - 0.02, pCz);
  }
  for (let bz = -2; bz <= 2; bz++) {
    parts.addBox('soffit', pW_EW - 0.22, 0.065, 0.065, pCx, entabBot - 0.02, pCz + bz * 0.64);
  }

  // Upper Attic Clerestory Band (`3x3` corner vents + gridded sky-slate ribbon + louvers + terracotta cap)
  for (const s of [-1, 1]) {
    const blockZ = pCz + s * (openSpanZ * 0.5 + 0.34);
    parts.addBox('cream', pW_EW - 0.08, atticTop - atticBot, 0.54, pCx, (atticBot + atticTop) * 0.5, blockZ);
    for (const faceX of [pFrontX + 0.03, pBackX - 0.03]) {
      for (let vy = -1; vy <= 1; vy++) {
        for (let vz = -1; vz <= 1; vz++) {
          parts.addBox('interiorDark', 0.03, 0.044, 0.048, faceX, (atticBot + atticTop) * 0.5 + vy * 0.072, blockZ + vz * 0.076);
        }
      }
    }
  }
  parts.addBox('glassAttic', pW_EW - 0.10, 0.23, openSpanZ + 0.12, pCx, atticBot + 0.15, pCz);
  for (let m = 0; m <= 6; m++) {
    const mz = pCz - openSpanZ * 0.5 + (m * openSpanZ) / 6;
    parts.addBox('cream', 0.09, 0.27, 0.04, pFrontX + 0.04, atticBot + 0.16, mz);
    parts.addBox('cream', 0.09, 0.27, 0.04, pBackX - 0.04, atticBot + 0.16, mz);
  }
  parts.addBox('cream', 0.055, 0.03, openSpanZ + 0.14, pFrontX - 0.02, atticBot + 0.22, pCz);
  parts.addBox('cream', 0.055, 0.03, openSpanZ + 0.14, pBackX + 0.02, atticBot + 0.22, pCz);
  parts.addBox('cream', pW_EW - 0.02, 0.075, openSpanZ + 1.24, pCx, atticTop - 0.015, pCz);
  parts.addBox('terraRoof', pW_EW + 0.06, 0.048, openSpanZ + 1.32, pCx, atticTop + 0.045, pCz);

  // 8 Tall Slender Cylindrical Peristyle Columns (`4` West + `4` East) w/ Plinths & Neckings
  const colH = entabBot - floorY;
  for (const colX of [pFrontX + 0.26, pBackX - 0.26]) {
    for (const frac of [-0.31, -0.105, 0.105, 0.31]) {
      const colZ = pCz + frac * openSpanZ;
      const cGeo = new THREE.CylinderGeometry(0.074, 0.088, colH + 0.02, 20);
      cGeo.translate(colX, floorY + colH * 0.5, colZ);
      parts.add('cream', cGeo);
      parts.addBox('creamShade', 0.20, 0.05, 0.20, colX, floorY + 0.025, colZ);
      parts.addBox('creamShade', 0.19, 0.04, 0.19, colX, entabBot - 0.04, colZ);
    }
  }

  // Sweeping Curved Cantilevered 2nd-Floor Skybridge Balcony (`39a8d923.jpg`) + Tubular Railing + UP Seal
  const bridgeY = floorY + 0.78;
  const brShape = new THREE.Shape();
  brShape.moveTo(-1.62, -0.18);
  brShape.lineTo(-1.62, 0.24);
  brShape.quadraticCurveTo(-1.18, 0.18, -1.05, 0.04);
  brShape.lineTo(1.05, 0.04);
  brShape.quadraticCurveTo(1.18, 0.18, 1.62, 0.24);
  brShape.lineTo(1.62, -0.18);
  brShape.closePath();
  const brGeo = new THREE.ExtrudeGeometry(brShape, { depth: 0.065, bevelEnabled: false, curveSegments: 20 });
  brGeo.rotateX(Math.PI / 2);
  brGeo.rotateY(-Math.PI / 2); // Local +Y protrudes toward -X (West); Z spans -1.62..+1.62
  const bPos = brGeo.attributes.position;
  const bUv = brGeo.attributes.uv;
  if (bPos && bUv) {
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(i, (bPos.getZ(i) + 1.62) / 3.24, Math.max(0, Math.min(1, (bPos.getY(i) + 0.065) / 0.065)));
    }
    bUv.needsUpdate = true;
  }
  brGeo.translate(pCx + 0.18, bridgeY, pCz);
  parts.add('creamShade', brGeo);

  // Curved handrail bars & vertical posts along West front edge of cantilevered skybridge
  const railPts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const zRel = -1.58 + t * 3.16;
    const absZ = Math.abs(zRel);
    const xFront = absZ > 1.05 ? 0.04 + Math.pow((absZ - 1.05) / 0.57, 1.4) * 0.20 : 0.04;
    railPts.push(new THREE.Vector3(pCx + 0.18 - xFront, bridgeY + 0.11, pCz + zRel));
  }
  for (let i = 0; i < railPts.length; i++) {
    const p = railPts[i];
    if (i < railPts.length - 1) {
      addPartCylinderBetween(parts, 'interiorDark', p, railPts[i + 1], 0.008, 0.008, 6);
    }
    parts.addBox('interiorDark', 0.012, 0.11, 0.012, p.x, bridgeY + 0.055, p.z);
  }
  // Bronze/Gold UP Seal Medallion mounted at the center of the cantilevered balcony
  const sealGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.025, 20);
  sealGeo.rotateZ(Math.PI / 2);
  sealGeo.translate(pCx + 0.125, bridgeY + 0.02, pCz);
  parts.add('goldCap', sealGeo);

  // =========================================================================
  // 2. FLANKING NORTH & SOUTH 3-STORY WINGS (`Z: -16.36..-12.30` & `-7.46..-3.78`)
  // =========================================================================
  const wingH = 1.72;
  const stories = 3;
  const floorH = wingH / stories;

  function buildQuezonWing(zStart, zEnd, capEndSign, hasBriseAccent = false) {
    const wingLen = Math.abs(zEnd - zStart);
    const wingCz = (zStart + zEnd) * 0.5;
    const wingW = 1.56;
    const bays = 5;
    const baySpan = wingLen / bays;

    parts.addGroundedBox('creamShade', wingW + 0.08, subBotY, floorY + 0.05, wingLen + 0.08, pCx, wingCz);
    parts.addGroundedBox('interiorDark', wingW - 0.24, floorY, floorY + wingH - 0.08, wingLen - 0.12, pCx, wingCz);
    parts.addBox('glassWin', 0.05, wingH - 0.14, wingLen - 0.14, pCx - wingW * 0.5 + 0.13, floorY + wingH * 0.5, wingCz);
    parts.addBox('glassWin', 0.05, wingH - 0.14, wingLen - 0.14, pCx + wingW * 0.5 - 0.13, floorY + wingH * 0.5, wingCz);

    for (let fl = 0; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      if (fl === stories) {
        parts.addBox('soffit', wingW + 0.24, 0.04, wingLen + 0.14, pCx, sy - 0.04, wingCz);
        parts.addBox('cream', wingW + 0.28, 0.075, wingLen + 0.18, pCx, sy + 0.015, wingCz);
      } else {
        parts.addBox('cream', wingW + 0.10, fl === 0 ? 0.11 : 0.13, wingLen + 0.06, pCx, sy + 0.05, wingCz);
      }
    }

    for (let i = 0; i <= bays; i++) {
      const wz = Math.min(zStart, zEnd) + i * baySpan;
      parts.addBox('cream', 0.16, wingH, 0.10, pCx - wingW * 0.5 + 0.06, floorY + wingH * 0.5, wz);
      parts.addBox('cream', 0.16, wingH, 0.10, pCx + wingW * 0.5 - 0.06, floorY + wingH * 0.5, wz);
      if (i < bays) {
        const mz = wz + baySpan * 0.5;
        parts.addBox('creamShade', 0.045, wingH - 0.12, 0.032, pCx - wingW * 0.5 + 0.12, floorY + wingH * 0.5, mz);
        parts.addBox('creamShade', 0.045, wingH - 0.12, 0.032, pCx + wingW * 0.5 - 0.12, floorY + wingH * 0.5, mz);
      }
    }

    // North-wing signature vertical concrete brise-soleil fins & lower terracotta entrance box (`7b9a2ef8.jpg` left wing)
    if (hasBriseAccent) {
      const bsSpan = wingLen * 0.52;
      const bsCz = zEnd - bsSpan * 0.5 - 0.18;
      for (let f = 0; f < 9; f++) {
        const fz = bsCz - bsSpan * 0.45 + (f / 8) * bsSpan * 0.90;
        parts.addBox('cream', 0.09, wingH - 0.48, 0.025, pCx - wingW * 0.5 - 0.03, floorY + 0.42 + (wingH - 0.48) * 0.5, fz);
      }
      parts.addGroundedBox('terracotta', 0.42, subBotY, floorY + 0.52, bsSpan * 0.62, pCx - wingW * 0.5 - 0.16, bsCz + 0.35);
      parts.addBox('glassWin', 0.04, 0.36, bsSpan * 0.46, pCx - wingW * 0.5 - 0.36, floorY + 0.24, bsCz + 0.35);
    }

    // Terracotta pitched wing roof
    const hw = wingW * 0.5 + 0.18;
    const hd = wingLen * 0.5 + 0.10;
    const rfShape = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(0, 0.18)]);
    const rfGeo = new THREE.ExtrudeGeometry(rfShape, { depth: hd * 2, bevelEnabled: false });
    rfGeo.translate(pCx, floorY + wingH + 0.04, wingCz - hd);
    parts.add('terraRoof', rfGeo);

    // Brick end cap + compact side-entry canopy
    const capZ = capEndSign < 0 ? Math.min(zStart, zEnd) - 0.10 : Math.max(zStart, zEnd) + 0.10;
    parts.addGroundedBox('terracotta', wingW + 0.14, subBotY, floorY + wingH + 0.06, 0.32, pCx, capZ);
    parts.addBox('cream', wingW - 0.28, wingH - 0.20, 0.34, pCx, floorY + wingH * 0.5, capZ);
    parts.addBox('cream', 1.02, 0.10, 0.42, pCx, floorY + 0.62, capZ + capEndSign * 0.22);
    for (const sideX of [-0.40, 0.40]) {
      parts.addGroundedBox('cream', 0.08, subBotY, floorY + 0.62, 0.08, pCx + sideX, capZ + capEndSign * 0.36);
    }
  }

  buildQuezonWing(-16.36, pMinZ, -1, true);
  buildQuezonWing(pMaxZ, -3.78, 1, false);

  // Rear East Amphitheater Steps descending toward UP Lagoon (`X: pBackX..pBackX+0.88`, clear of East parking stalls)
  const eastLowestStepTopY = eastTerraceGroundMax + 0.03;
  for (let t = 0; t < 4; t++) {
    const tx = pBackX + (t + 0.5) * 0.22;
    const ty = floorY - ((t + 1) / 4) * (floorY - eastLowestStepTopY);
    parts.addGroundedBox('terracotta', 0.24, subBotY, ty, 4.35, tx, pCz);
  }

  // =========================================================================
  // 3. OBLATION PLAZA: SLEEK D-FORECOURT, POOL, 14 FOUNTAINS, ROCK MOUND & STATUE
  // =========================================================================
  const foreCenterX = -42.75;
  const foreRx = 2.02; // Sweeps cleanly to X=-44.77 inside Osmeña roundabout inner curb (-44.93)
  const foreRz = 1.22;
  let maxForeGroundY = -Infinity;
  for (const fx of [-44.77, -42.75]) {
    for (const fz of [plazaCz - foreRz, plazaCz, plazaCz + foreRz]) {
      const fy = getElevation(fx, fz);
      if (fy > maxForeGroundY) maxForeGroundY = fy;
    }
  }
  const foreY = maxForeGroundY + 0.14;
  const midPlazaY = foreY + 0.22;

  // Semi-elliptical D-shaped tiled forecourt apron
  const arcSegments = 28;
  const forePts = [];
  for (let i = 0; i <= arcSegments; i++) {
    const theta = Math.PI * 0.5 + (i / arcSegments) * Math.PI;
    forePts.push([foreCenterX + foreRx * Math.cos(theta), plazaCz + foreRz * Math.sin(theta)]);
  }
  const foreShape = new THREE.Shape(forePts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const foreExtrude = new THREE.ExtrudeGeometry(foreShape, { depth: Math.max(0.05, foreY - subBotY), bevelEnabled: false });
  foreExtrude.rotateX(-Math.PI / 2);
  foreExtrude.translate(0, subBotY, 0);
  parts.add('paverTile', foreExtrude);

  // Sleek Low-Profile Alternating Yellow-and-Black Painted Roundabout Curb (`7b9a2ef8.jpg`)
  for (let i = 0; i < arcSegments; i++) {
    const t0 = Math.PI * 0.5 + (i / arcSegments) * Math.PI;
    const t1 = Math.PI * 0.5 + ((i + 1) / arcSegments) * Math.PI;
    const tm = (t0 + t1) * 0.5;
    const x0 = foreCenterX + (foreRx + 0.04) * Math.cos(t0);
    const z0 = plazaCz + (foreRz + 0.04) * Math.sin(t0);
    const x1 = foreCenterX + (foreRx + 0.04) * Math.cos(t1);
    const z1 = plazaCz + (foreRz + 0.04) * Math.sin(t1);
    const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.012;
    const rotY = Math.atan2(x1 - x0, z1 - z0);
    const cx = foreCenterX + (foreRx + 0.04) * Math.cos(tm);
    const cz = plazaCz + (foreRz + 0.04) * Math.sin(tm);
    const baseCurbY = getElevation(cx, cz);
    parts.addGroundedBox(i % 2 === 0 ? 'curbYellow' : 'curbDark', 0.10, baseCurbY - 0.08, foreY + 0.018, segLen, cx, cz, rotY);
  }

  // Broad Sandstone Approach Steps + Smooth Center Ramp (`-42.75 .. -41.95`)
  const appStartX = -42.75;
  const appEndX = -41.95;
  const appW = (appEndX - appStartX) / 5;
  for (let s = 0; s < 5; s++) {
    const sx = appStartX + (s + 0.5) * appW;
    const sy = foreY + ((s + 1) / 5) * (midPlazaY - foreY);
    parts.addGroundedBox('slateStone', appW + 0.015, subBotY, sy - 0.01, 2.26, sx, plazaCz);
    parts.addBox('paverTile', appW + 0.015, 0.018, 2.26, sx, sy, plazaCz);
  }
  parts.addBox(
    'paverTile',
    0.84,
    0.04,
    0.34,
    (appStartX + appEndX) * 0.5,
    (foreY + midPlazaY) * 0.5 + 0.015,
    plazaCz,
    0,
    0,
    Math.atan2(midPlazaY - foreY, appEndX - appStartX)
  );

  // Oblation Reflecting Pool (`-41.78 .. -39.12`) + Stepped Seating Tiers + 14 Parabolic Fountain Jets (`e6a9a455.jpg`)
  const poolMinX = -41.78;
  const poolMaxX = -39.12;
  const poolLen = poolMaxX - poolMinX;
  const poolCx = (poolMinX + poolMaxX) * 0.5;
  const poolWaterY = midPlazaY - 0.14;

  parts.addGroundedBox('paverTile', 0.24, subBotY, midPlazaY, 2.40, -41.87, plazaCz);
  parts.addGroundedBox('paverTile', 0.44, subBotY, midPlazaY, 2.44, -38.90, plazaCz);
  parts.addGroundedBox('slateStone', poolLen + 0.08, subBotY, poolWaterY - 0.02, 1.42, poolCx, plazaCz);
  parts.addBox('poolWater', poolLen - 0.06, 0.03, 1.36, poolCx, poolWaterY, plazaCz);
  parts.addGroundedBox('slateStone', 0.12, poolWaterY - 0.04, midPlazaY + 0.015, 1.48, poolMinX - 0.04, plazaCz);
  parts.addGroundedBox('slateStone', 0.12, poolWaterY - 0.04, midPlazaY + 0.015, 1.48, poolMaxX + 0.04, plazaCz);

  for (const s of [-1, 1]) {
    for (let t = 0; t < 4; t++) {
      const topY = midPlazaY - ((3 - t) / 4) * (midPlazaY - (poolWaterY + 0.02));
      const tz = plazaCz + s * (0.68 + 0.09 + (3 - t) * 0.095);
      parts.addGroundedBox('slateStone', poolLen + 0.14, subBotY, topY, 0.105, poolCx, tz);
    }
    parts.addGroundedBox('paverTile', poolLen + 0.34, subBotY, midPlazaY, 0.26, poolCx, plazaCz + s * 1.12);
    parts.addGroundedBox('slateStone', 3.88, subBotY, midPlazaY + 0.09, 0.22, -40.75, plazaCz + s * 1.28);

    // 7 Parabolic White Fountain Water Arcs + Splash Ripple Discs along each side (`14` total, matching `e6a9a455.jpg`)
    for (let j = 0; j < 7; j++) {
      const jx = poolMinX + 0.22 + (j / 6) * (poolLen - 0.44);
      const startPt = new THREE.Vector3(jx, poolWaterY + 0.05, plazaCz + s * 0.65);
      const midPt = new THREE.Vector3(jx, poolWaterY + 0.36, plazaCz + s * 0.42);
      const endPt = new THREE.Vector3(jx, poolWaterY + 0.01, plazaCz + s * 0.17);
      const curve = new THREE.QuadraticBezierCurve3(startPt, midPt, endPt);
      parts.add('foamWhite', new THREE.TubeGeometry(curve, 9, 0.010, 5, false));

      const splash = new THREE.CylinderGeometry(0.048, 0.056, 0.008, 8);
      splash.translate(endPt.x, poolWaterY + 0.016, endPt.z);
      parts.add('foamWhite', splash);
      const ring = new THREE.RingGeometry(0.068, 0.082, 10);
      ring.rotateX(-Math.PI / 2);
      ring.translate(endPt.x, poolWaterY + 0.018, endPt.z);
      parts.add('foamWhite', ring);
    }

    // White Lattice Light / Trellis Tower flanking East end of pool (`-39.42, plazaCz +- 1.24`, `e6a9a455.jpg`)
    const tx = -39.42;
    const tz = plazaCz + s * 1.24;
    const tbY = midPlazaY + 0.02;
    const tw = 0.22;
    const th = 0.68;
    parts.addBox('cream', 0.02, th, 0.02, tx, tbY + th * 0.5, tz - tw * 0.5);
    parts.addBox('cream', 0.02, th, 0.02, tx, tbY + th * 0.5, tz + tw * 0.5);
    parts.addBox('cream', 0.02, 0.02, tw + 0.02, tx, tbY + th, tz);
    for (let li = 1; li <= 4; li++) {
      parts.addBox('cream', 0.01, th - 0.04, 0.01, tx, tbY + th * 0.5, tz - tw * 0.5 + (li * tw) / 5);
    }
    for (let lj = 1; lj <= 7; lj++) {
      parts.addBox('cream', 0.01, 0.01, tw, tx, tbY + (lj * th) / 8, tz);
    }
  }

  // Stacked-Boulder Limestone Crag Mound (~46 faceted rocks) + Anatomical Bronze Oblation Statue (`obX = -39.12`)
  const obX = -39.12;
  const oblationParts = new PartCollector();
  oblationParts.addBox('cream', 0.84, 0.07, 1.12, obX, midPlazaY + 0.02, plazaCz);
  oblationParts.addGroundedBox('slateStone', 0.54, poolWaterY - 0.06, midPlazaY - 0.01, 0.84, obX + 0.14, plazaCz);

  let rockSeed = 9187;
  const rRand = () => {
    rockSeed = (rockSeed * 1664525 + 1013904223) >>> 0;
    return rockSeed / 4294967296;
  };
  const rockBuckets = ['rockLight', 'rockMid', 'rockDark'];
  const rockTiers = [
    [0.06, 0.30, 14, 0.082],
    [0.18, 0.23, 12, 0.072],
    [0.30, 0.16, 10, 0.062],
    [0.42, 0.10, 7, 0.052],
    [0.52, 0.04, 4, 0.044]
  ];
  rockTiers.forEach(([ry, radRing, count, rockR], tierIdx) => {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + tierIdx * 0.4 + rRand() * 0.35;
      const dist = radRing * (0.65 + rRand() * 0.42);
      const rSize = rockR * (0.78 + rRand() * 0.44);
      const rg = (k + tierIdx) % 2 === 0 ? new THREE.DodecahedronGeometry(rSize, 0) : new THREE.IcosahedronGeometry(rSize, 0);
      rg.scale(1.15, 0.85 + rRand() * 0.35, 1.10);
      rg.rotateY(rRand() * Math.PI);
      rg.rotateX(rRand() * 0.8);
      rg.translate(obX + Math.cos(a) * dist, midPlazaY + 0.06 + ry, plazaCz + Math.sin(a) * dist);
      oblationParts.add(rockBuckets[(k + tierIdx) % 3], rg);
    }
  });

  // Anatomical Faceted Bronze UP Oblation Figure facing West (-X, `39a8d923.jpg`)
  const stY = midPlazaY + 0.62;
  // Legs + katakataka ankle leaf cluster
  for (const s of [-1, 1]) {
    const foot = new THREE.Vector3(obX - 0.01 + s * 0.012, stY + 0.01, plazaCz + s * 0.030);
    const knee = new THREE.Vector3(obX + 0.015, stY + 0.14, plazaCz + s * 0.026);
    const hip = new THREE.Vector3(obX + 0.01, stY + 0.27, plazaCz + s * 0.024);
    addPartCylinderBetween(oblationParts, 'bronze', foot, knee, 0.018, 0.016, 6);
    addPartCylinderBetween(oblationParts, 'bronze', knee, hip, 0.024, 0.019, 6);
    oblationParts.addBox('bronze', 0.045, 0.018, 0.025, foot.x - 0.012, stY + 0.01, foot.z);
  }
  const twig = new THREE.DodecahedronGeometry(0.034, 0);
  twig.scale(0.9, 1.4, 1.1);
  twig.translate(obX - 0.015, stY + 0.035, plazaCz);
  oblationParts.add('bronze', twig);
  // Pelvis -> Tapered Torso -> Broad Chest -> Solid Sculpted Neck -> Skyward Head
  const pelvis = new THREE.Vector3(obX + 0.01, stY + 0.26, plazaCz);
  const chest = new THREE.Vector3(obX + 0.045, stY + 0.44, plazaCz);
  const neckTop = new THREE.Vector3(obX + 0.058, stY + 0.495, plazaCz);
  addPartCylinderBetween(oblationParts, 'bronze', pelvis, chest, 0.044, 0.028, 7);
  addPartCylinderBetween(oblationParts, 'bronze', chest, neckTop, 0.020, 0.026, 6);
  const shoulders = new THREE.BoxGeometry(0.046, 0.034, 0.115);
  shoulders.rotateZ(-0.18);
  shoulders.translate(obX + 0.044, stY + 0.425, plazaCz);
  oblationParts.add('bronze', shoulders);
  const head = new THREE.DodecahedronGeometry(0.038, 0);
  head.scale(0.95, 1.18, 0.90);
  head.rotateZ(-0.42); // Tilted skyward
  head.translate(obX + 0.062, stY + 0.515, plazaCz);
  oblationParts.add('bronze', head);
  // Articulated Outstretched & Slightly Raised Arms + Open Upturned Palms
  for (const s of [-1, 1]) {
    const sh = new THREE.Vector3(obX + 0.044, stY + 0.43, plazaCz + s * 0.052);
    const el = new THREE.Vector3(obX + 0.050, stY + 0.448, plazaCz + s * 0.155);
    const wr = new THREE.Vector3(obX + 0.038, stY + 0.472, plazaCz + s * 0.258);
    addPartCylinderBetween(oblationParts, 'bronze', sh, el, 0.016, 0.020, 6);
    addPartCylinderBetween(oblationParts, 'bronze', el, wr, 0.013, 0.016, 6);
    const palm = new THREE.BoxGeometry(0.026, 0.010, 0.038);
    palm.rotateX(s * -0.18);
    palm.translate(wr.x, wr.y + 0.004, wr.z + s * 0.018);
    oblationParts.add('bronze', palm);
  }

  // Flanking Maroon Flowering Shrubs around East Pool Terrace (`39a8d923.jpg`)
  for (const s of [-1, 1]) {
    for (const [fx, fz, rr] of [
      [-39.25, plazaCz + s * 0.95, 0.085],
      [-39.02, plazaCz + s * 0.88, 0.095],
      [-38.80, plazaCz + s * 0.98, 0.080]
    ]) {
      const sh = new THREE.DodecahedronGeometry(rr, 0);
      sh.scale(1.2, 0.85, 1.15);
      sh.translate(fx, midPlazaY + rr * 0.6, fz);
      parts.add('shrubMaroon', sh);
    }
  }

  // Twin Tall Metallic Flagpoles w/ Waving 3D PH Flag (North) & UP Flag (South, consistent wind direction)
  for (const [fz, flagMat, rotY] of [
    [plazaCz - 1.05, 'flagPH', -Math.PI * 0.34],
    [plazaCz + 1.05, 'flagUP', -Math.PI * 0.34]
  ]) {
    parts.addGroundedBox('slateStone', 0.16, subBotY, portBaseY + 0.08, 0.16, -38.52, fz);
    const pole = new THREE.CylinderGeometry(0.015, 0.024, 2.28, 8);
    pole.translate(-38.52, portBaseY + 1.22, fz);
    parts.add('silverPole', pole);
    const fin = new THREE.SphereGeometry(0.024, 8, 6);
    fin.translate(-38.52, portBaseY + 2.38, fz);
    parts.add('goldCap', fin);
    const fl = makeWavingFlagGeo(0.54, 0.28, 0, 0, 0, false);
    fl.rotateY(rotY);
    fl.translate(-38.52, portBaseY + 2.18, fz);
    parts.add(flagMat, fl);
  }

  // =========================================================================
  // 4. INSTANCED SUBSURFACE-LIT HEDGES, PALMS & CANOPY TREES
  // =========================================================================
  let fSeed = 52401;
  const fRand = () => {
    fSeed = (fSeed * 1664525 + 1013904223) >>> 0;
    return fSeed / 4294967296;
  };
  const tmpObj = new THREE.Object3D();
  const trunkData = [];
  const puffData = [];
  const leafPalette = [0x619428, 0x4f7f20, 0x3e6917, 0x76a834, 0x2f5412];

  function addLeaf(x, y, z, sx, sy, sz, col, rx = fRand() * 3.14, ry = fRand() * 3.14, rz = fRand() * 3.14) {
    tmpObj.position.set(x, y, z);
    tmpObj.rotation.set(rx, ry, rz);
    tmpObj.scale.set(sx, sy, sz);
    tmpObj.updateMatrix();
    puffData.push({ m: tmpObj.matrix.clone(), c: new THREE.Color(col) });
  }

  function queueHedgeX(x0, x1, yBase, zPos) {
    for (let x = x0; x <= x1; x += 0.085) {
      for (let row = 0; row < 2; row++) {
        const r = 0.068 + fRand() * 0.020;
        const col = row === 0 ? leafPalette[fRand() > 0.4 ? 0 : 3] : leafPalette[fRand() > 0.5 ? 1 : 2];
        addLeaf(x, yBase + 0.05 + row * 0.02, zPos + (row - 0.5) * 0.06, r * 1.15, r * 0.78, r * 0.95, col);
      }
    }
  }

  function queueHedgeZ(z0, z1, yBase, xPos) {
    for (let z = z0; z <= z1; z += 0.085) {
      for (let row = 0; row < 2; row++) {
        const r = 0.068 + fRand() * 0.020;
        const col = row === 0 ? leafPalette[fRand() > 0.4 ? 0 : 3] : leafPalette[fRand() > 0.5 ? 1 : 2];
        addLeaf(xPos + (row - 0.5) * 0.06, yBase + 0.05 + row * 0.02, z, r * 0.95, r * 0.78, r * 1.15, col);
      }
    }
  }

  // Faceted boxwood hedges atop N & S Oblation plaza planters + stepped forecourt arrival hedges (`7b9a2ef8.jpg`)
  for (const s of [-1, 1]) {
    queueHedgeX(-42.65, -38.85, midPlazaY + 0.08, plazaCz + s * 1.28);
    queueHedgeX(-43.65, -42.55, foreY + 0.04, plazaCz + s * 1.32);
    queueHedgeX(-44.15, -43.05, foreY - 0.04, plazaCz + s * 1.18);
  }
  // Wing front planter hedges
  queueHedgeZ(-16.10, pMinZ - 0.15, floorY + 0.04, pCx - 0.96);
  queueHedgeZ(pMaxZ + 0.15, -4.05, floorY + 0.04, pCx - 0.96);

  // Tropical Palms & Multi-tier Garden Greenery framing Oblation Plaza flanks (`e6a9a455` & `39a8d923`, clear of service road)
  function queuePalm(x, yBase, z, height = 0.78, leanZ = 0.04) {
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const sh = height / segs;
      tmpObj.position.set(x, yBase + (t0 + 0.5 / segs) * height, z + leanZ * t0 * t0);
      tmpObj.rotation.set(leanZ * t0 * 0.9, 0, 0);
      const r = 0.026 - t0 * 0.011;
      tmpObj.scale.set(r, sh * 1.08, r);
      tmpObj.updateMatrix();
      trunkData.push(tmpObj.matrix.clone());
    }
    const cy = yBase + height;
    const cz = z + leanZ;
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + fRand() * 0.3;
      for (let d = 1; d <= 3; d++) {
        const dist = d * 0.078;
        const drop = (d - 1) * (d - 1) * 0.024;
        addLeaf(x + Math.cos(a) * dist, cy + 0.025 - drop, cz + Math.sin(a) * dist, 0.058, 0.014, 0.030, leafPalette[(f + d) % 3], 0.24 * d, a, 0.15);
      }
    }
  }

  for (const s of [-1, 1]) {
    queuePalm(-38.92, midPlazaY, plazaCz + s * 1.48, 0.86, s * 0.05);
    queuePalm(-39.75, midPlazaY, plazaCz + s * 1.52, 0.68, s * -0.04);
  }

  // Merge all PartCollector geometry & attach instanced subsurface-lit foliage
  const group = parts.buildGroup('Landmark_QuezonHall', mats);

  const oblationMount = new THREE.Group();
  oblationMount.name = 'OblationMount';
  const oblationProc = oblationParts.buildGroup('OblationProcedural', mats);
  oblationMount.add(oblationProc);
  group.add(oblationMount);

  if (typeof window !== 'undefined') {
    loadModelIfPresent('oblation').then((model) => {
      if (!model) return;
      model.position.set(obX, midPlazaY + 0.05, plazaCz);
      oblationProc.visible = false;
      oblationMount.add(model);
      window.dispatchEvent(new Event('upd-asset-loaded'));
    });
  }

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
    makeInst(new THREE.CylinderGeometry(0.55, 0.95, 1, 7), matBark, trunkData),
    makeInst(new THREE.DodecahedronGeometry(1, 0), matFoliage, puffData.map((p) => p.m), puffData.map((p) => p.c))
  );

  const sign = makeFacadeSign('QUEZON HALL', 2.4, 0.22, {
    color: '#4a3d33',
    bgColor: null,
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700'
  });
  sign.position.set(pFrontX - 0.065, (entabBot + frameTop) * 0.5 + 0.01, pCz);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);

  return group;
}
