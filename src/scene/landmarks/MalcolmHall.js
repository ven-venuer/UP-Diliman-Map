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
  let s = 211;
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

function makeBannerTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b9940';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#efe5b8';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 112, 240);
  ctx.fillStyle = '#f5ecc8';
  ctx.beginPath();
  ctx.arc(64, 96, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#738132';
  ctx.beginPath();
  ctx.arc(64, 96, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5ecc8';
  ctx.fillRect(26, 152, 76, 11);
  ctx.fillRect(36, 178, 56, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Extruded semicircular arch spandrel (`0 <= y <= h`, cutout radius `archRadius` from bottom y=0)
function makeArchSpandrelGeo(span, h, depth, archRadius) {
  const hw = span * 0.5;
  const r = Math.min(archRadius, hw - 0.015, h - 0.02);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw, h);
  shape.lineTo(hw, h);
  shape.lineTo(hw, 0);
  shape.lineTo(r, 0);
  shape.absarc(0, 0, r, 0, Math.PI, false);
  shape.lineTo(-hw, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -depth * 0.5);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + hw) / span, Math.max(0, Math.min(1, pos.getY(i) / h)));
    }
    uv.needsUpdate = true;
  }
  return g;
}

// Extruded solid arch window (half-circle over rectangular base `rectH`)
function makeArchWindowGeo(width, rectH, radius, depth) {
  const hw = width * 0.5;
  const r = Math.min(radius, hw);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, rectH);
  shape.absarc(0, rectH, r, 0, Math.PI, false);
  shape.lineTo(-hw, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -depth * 0.5);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const totH = rectH + r;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + hw) / width, Math.max(0, Math.min(1, pos.getY(i) / totH)));
    }
    uv.needsUpdate = true;
  }
  return g;
}

// Triangular gable prism extruded along Z or X with clean 0..1 UVs
function makeGableGeo(width, height, depth, axis = 'z') {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  if (axis === 'x') {
    g.rotateY(Math.PI / 2);
    g.translate(-depth * 0.5, 0, 0);
  } else {
    g.translate(0, 0, -depth * 0.5);
  }
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      const spanCoord = axis === 'x' ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, (spanCoord + hw) / width, Math.max(0, Math.min(1, pos.getY(i) / height)));
    }
    uv.needsUpdate = true;
  }
  return g;
}

// Crisp 3D X-lattice balcony railing for Floor-2 arched openings (`5d9c2024.jpg` & `5a5c1f69.jpg`)
function addXLatticeRail(parts, mat, cx, cy, cz, span, h = 0.115, cells = 3) {
  const step = span / cells;
  const x0 = -span * 0.5;
  parts.addBox(mat, span, 0.016, 0.026, cx, cy + h * 0.44, cz);
  parts.addBox(mat, span, 0.018, 0.028, cx, cy - h * 0.44, cz);
  const diagLen = Math.hypot(step * 0.86, h * 0.78);
  const diagAng = Math.atan2(h * 0.78, step * 0.86);
  for (let i = 0; i < cells; i++) {
    const bx = cx + x0 + (i + 0.5) * step;
    parts.addBox(mat, diagLen, 0.012, 0.020, bx, cy, cz, 0, 0, diagAng);
    parts.addBox(mat, diagLen, 0.012, 0.020, bx, cy, cz, 0, 0, -diagAng);
    if (i > 0) parts.addBox(mat, 0.016, h * 0.90, 0.024, cx + x0 + i * step, cy, cz);
  }
}

/**
 * 1:1 Stylized Game-Art Low-Poly Recreation of UP Diliman Malcolm Hall (College of Law).
 * Matches `media_1795939422259_5a5c1f69.jpg` & `media_1795939490382_5d9c2024.jpg` over its exact OSM U-footprint
 * (`X: 34.39..43.50, Z: -30.46..-26.86`) and DEM terrain (`0.574..1.062`):
 * - Flush rusticated horizontal-grooved central portico base with terracotta-framed recessed dark double doorway,
 *   2nd-floor carved baluster balcony railing + Ionic columns, 3rd-floor arched lunette, and pedimented crown
 * - True `[1 solid 3-window transition bay] + [5 Romanesque arched bays]` per wing with X-lattice Floor-2 railings,
 *   paired slender attic colonnade piers on Floor 3, and overhanging terracotta roof eaves with exposed rafter tails
 * - North-side ceremonial stone approach, Osmeña Ave crosswalk, sandstone pedestal bollards, blue Law sign,
 *   streetlamp w/ banner, manicured hedges, slender right-plaza tropical palm cluster & framing Acacias.
 */
export function buildMalcolmHall(b) {
  const creamTex = makeStylizedConcreteTex('#f3e7cf', '#dfd1b8');
  const creamShadeTex = makeStylizedConcreteTex('#dfd1b8', '#c6b79b');
  const sidewalkTex = makeSidewalkTex();
  const bannerTex = makeBannerTex();

  const mats = {
    cream: new THREE.MeshStandardMaterial({ color: creamTex ? 0xffffff : 0xf3e7cf, map: creamTex, roughness: 0.86 }),
    creamShade: new THREE.MeshStandardMaterial({ color: creamShadeTex ? 0xffffff : 0xdfd1b8, map: creamShadeTex, roughness: 0.90 }),
    soffit: new THREE.MeshStandardMaterial({ color: 0xa3785c, roughness: 0.92, flatShading: true }),
    plinth: new THREE.MeshStandardMaterial({ color: 0xc2b6a0, roughness: 0.92 }),
    terraRoof: new THREE.MeshStandardMaterial({ color: 0xae523c, roughness: 0.86, flatShading: true }),
    terraTrim: new THREE.MeshStandardMaterial({ color: 0x99422e, roughness: 0.86, flatShading: true }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.82, flatShading: true }),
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
      map: makeWindowGridTex(3, 2, 1, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.26,
      roughness: 0.24,
      metalness: 0.14
    }),
    glassArch: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeWindowGridTex(4, 3, 1, 1),
      emissive: 0x162638,
      emissiveIntensity: 0.30,
      roughness: 0.22,
      metalness: 0.14
    }),
    sidewalk: new THREE.MeshStandardMaterial({ color: sidewalkTex ? 0xffffff : 0xd4c5b0, map: sidewalkTex, roughness: 0.90 }),
    crosswalkWhite: new THREE.MeshStandardMaterial({
      color: 0xeae5db,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5
    }),
    asphaltPad: new THREE.MeshStandardMaterial({
      color: 0x3b424b,
      roughness: 0.90,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    }),
    poleDark: new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.55, metalness: 0.45 }),
    signBlue: new THREE.MeshStandardMaterial({ color: 0x2c5784, roughness: 0.52, flatShading: true }),
    banner: new THREE.MeshStandardMaterial({
      color: bannerTex ? 0xffffff : 0x8b9940,
      map: bannerTex,
      roughness: 0.78,
      side: THREE.DoubleSide
    }),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffcf70, emissiveIntensity: 0.55, roughness: 0.3 })
  };

  const matBark = new THREE.MeshStandardMaterial({ color: 0x7b5839, roughness: 0.92, flatShading: true });
  const matFoliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });
  matFoliage.customProgramCacheKey = () => 'malcolm_stylized_foliage_v2';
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
      glassWin: 'keep',
      glassAttic: 'keep',
      glassArch: 'keep',
      banner: 'keep',
      sidewalk: 2.6
    }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.04; // ~1.102, clearing East corner 1.062 cleanly
  const subBotY = minY - 0.85;
  const wingH = 1.44;
  const arcadeH = 0.96;
  const atticH = 0.48;

  // =========================================================================
  // 1. MAIN BAR CORE, OVERHANGING RAFTER EAVES & ROOF (`34.39..43.50`)
  // =========================================================================
  const mainMinX = 34.39;
  const mainMaxX = 43.50;
  const mainMinZ = -28.57;
  const mainMaxZ = -26.86;
  const mainD = mainMaxZ - mainMinZ; // 1.71
  const mainCz = (mainMinZ + mainMaxZ) * 0.5;
  const mainW = mainMaxX - mainMinX; // 9.11

  const pCx = 38.95;
  const pW = 1.92;
  const pMinX = pCx - pW * 0.5; // 37.99
  const pMaxX = pCx + pW * 0.5; // 39.91

  // Continuous plinth + inset rear core + crisp wing stringcourse + wide terracotta eaves & exposed rafter tails
  parts.addGroundedBox('plinth', mainW + 0.08, subBotY, floorY + 0.06, mainD + 0.08, (mainMinX + mainMaxX) * 0.5, mainCz);
  parts.addBox('terraTrim', mainW + 0.09, 0.035, mainD + 0.09, (mainMinX + mainMaxX) * 0.5, floorY + 0.06, mainCz);
  parts.addBox('creamShade', mainW - 0.04, arcadeH, mainD - 0.28, (mainMinX + mainMaxX) * 0.5, floorY + arcadeH * 0.5, mainCz - 0.14);
  parts.addBox('creamShade', mainW - 0.16, atticH, mainD - 0.36, (mainMinX + mainMaxX) * 0.5, floorY + arcadeH + atticH * 0.5, mainCz - 0.08);

  // Courtyard-facing rear windows & horizontal bands between the two rear U-wings
  for (let fl = 0; fl < 3; fl++) {
    const ry = floorY + fl * 0.46;
    for (let cxIdx = 0; cxIdx < 5; cxIdx++) {
      const rwx = 37.40 + cxIdx * 0.78;
      parts.addBox('glassWin', 0.48, 0.24, 0.03, rwx, ry + 0.24, mainMinZ - 0.012);
    }
    parts.addBox('cream', 4.02, 0.06, 0.06, pCx, ry + 0.42, mainMinZ - 0.015);
  }

  // Main stringcourse above arches + overhanging warm soffit eaves & rafter tails
  parts.addBox('cream', mainW + 0.10, 0.065, mainD + 0.10, (mainMinX + mainMaxX) * 0.5, floorY + arcadeH + 0.02, mainCz);
  parts.addBox('soffit', mainW + 0.24, 0.030, mainD + 0.28, (mainMinX + mainMaxX) * 0.5, floorY + wingH - 0.02, mainCz);
  parts.addBox('terraTrim', mainW + 0.28, 0.035, mainD + 0.32, (mainMinX + mainMaxX) * 0.5, floorY + wingH + 0.015, mainCz);
  const mainRoof = makeGableGeo(mainD + 0.34, 0.36, mainW + 0.16, 'x');
  mainRoof.translate((mainMinX + mainMaxX) * 0.5, floorY + wingH + 0.03, mainCz);
  parts.add('terraRoof', mainRoof);
  parts.addBox('terraTrim', mainW + 0.18, 0.032, 0.055, (mainMinX + mainMaxX) * 0.5, floorY + wingH + 0.39, mainCz);

  // Exposed rafter tail beam ends tucked cleanly under front & rear overhangs (`5a5c1f69` & `5d9c2024`)
  for (let rx = mainMinX + 0.06; rx <= mainMaxX - 0.06; rx += 0.145) {
    if (rx > pMinX - 0.04 && rx < pMaxX + 0.04) continue;
    parts.addBox('soffit', 0.022, 0.032, 0.13, rx, floorY + wingH - 0.035, mainMaxZ + 0.09);
  }

  // =========================================================================
  // 2. SOLID TRANSITION BAYS (1 PER SIDE) + 5-BAY ROMANESQUE ARCADES
  // =========================================================================
  const transW = 0.60;
  function buildSolidTransitionBay(x0, x1, spoutSide) {
    const cx = (x0 + x1) * 0.5;
    const w = x1 - x0;
    // Full-height solid sandstone bay cleanly connecting pediment to arched gallery
    parts.addBox('cream', w, wingH, 0.26, cx, floorY + wingH * 0.5, mainMaxZ - 0.13);
    parts.addBox('terraTrim', w + 0.02, 0.035, 0.05, cx, floorY + 0.06, mainMaxZ + 0.01);
    // 3 vertically stacked punched dark rectangular windows (`Floors 1, 2, 3`)
    for (const [wy, wh] of [[floorY + 0.24, 0.28], [floorY + 0.71, 0.27], [floorY + 1.21, 0.22]]) {
      parts.addBox('creamShade', 0.28, wh + 0.035, 0.04, cx, wy, mainMaxZ - 0.015);
      parts.addBox('glassWin', 0.23, wh, 0.03, cx, wy, mainMaxZ - 0.004);
      parts.addBox('cream', 0.29, 0.024, 0.05, cx, wy - wh * 0.5 - 0.012, mainMaxZ + 0.006);
    }
    // Thin vertical cream rainwater downspout beside inner arcade pier
    const spX = spoutSide > 0 ? x1 - 0.03 : x0 + 0.03;
    parts.addBox('cream', 0.026, wingH - 0.04, 0.026, spX, floorY + wingH * 0.5, mainMaxZ + 0.014);
  }

  buildSolidTransitionBay(pMinX - transW, pMinX, -1); // West transition bay `37.39..37.99`
  buildSolidTransitionBay(pMaxX, pMaxX + transW, 1);  // East transition bay `39.91..40.51`

  function buildFiveArchWing(x0, x1, bays = 5) {
    const w = x1 - x0;
    const stepX = w / bays;
    const clearW = stepX - 0.13;
    const archDepth = 0.24;
    const archFrontZ = mainMaxZ - archDepth * 0.5;
    const wallBackZ = mainMaxZ - archDepth - 0.015; // Clear in front of creamShade core

    for (let i = 0; i <= bays; i++) {
      const px = x0 + i * stepX;
      // Ground & 2nd-story arcade piers (`cream`)
      parts.addBox('cream', 0.13, arcadeH + 0.02, archDepth + 0.02, px, floorY + arcadeH * 0.5, archFrontZ);
      parts.addBox('plinth', 0.15, 0.08, archDepth + 0.04, px, floorY + 0.04, archFrontZ);
      // Primary 3rd-story attic loggia pier aligned above arcade pier
      parts.addBox('cream', 0.095, atticH, 0.10, px, floorY + arcadeH + atticH * 0.5, mainMaxZ - 0.05);

      if (i % 2 === 1 && i < bays) {
        parts.addBox('poleDark', 0.022, 0.036, 0.022, px, floorY + 0.34, mainMaxZ + 0.012);
        parts.addBox('lampGlow', 0.018, 0.026, 0.018, px, floorY + 0.36, mainMaxZ + 0.018);
      }

      if (i < bays) {
        const bx = px + stepX * 0.5;
        // True extruded semicircular Romanesque arch spandrel
        const spandrel = makeArchSpandrelGeo(clearW + 0.01, 0.32, archDepth, clearW * 0.48);
        spandrel.translate(bx, floorY + 0.64, archFrontZ);
        parts.add('cream', spandrel);

        // Recessed bay interior proud of core: Floor 1 tall window + Floor 2 floor band + Floor 2 arched window
        parts.addBox('glassWin', clearW * 0.72, 0.36, 0.025, bx, floorY + 0.24, wallBackZ);
        parts.addBox('creamShade', clearW, 0.075, 0.06, bx, floorY + 0.45, wallBackZ + 0.015);
        const f2ArchWin = makeArchWindowGeo(clearW * 0.68, 0.18, clearW * 0.34, 0.025);
        f2ArchWin.translate(bx, floorY + 0.51, wallBackZ);
        parts.add('glassArch', f2ArchWin);

        // Crisp 3D X-lattice balcony railings across every Floor-2 arch opening (`5d9c2024` & `5a5c1f69`)
        addXLatticeRail(parts, 'cream', bx, floorY + 0.495, mainMaxZ - 0.045, clearW + 0.01, 0.115, 3);

        // 3rd-story recessed attic gallery: intermediate slender column centered over arch + deep attic window
        parts.addBox('cream', 0.075, atticH, 0.085, bx, floorY + arcadeH + atticH * 0.5, mainMaxZ - 0.05);
        parts.addBox('glassAttic', clearW * 0.84, 0.26, 0.025, bx, floorY + arcadeH + 0.25, mainMaxZ - 0.20);
        parts.addBox('cream', clearW + 0.02, 0.065, 0.07, bx, floorY + arcadeH + 0.07, mainMaxZ - 0.07);
      }
    }
  }

  buildFiveArchWing(mainMinX, pMinX - transW, 5); // West 5-bay arcade `34.39..37.39`
  buildFiveArchWing(pMaxX + transW, mainMaxX, 5); // East 5-bay arcade `40.51..43.50`

  // Side elevations (East & West ends)
  for (const [endX, dir] of [[mainMinX, -1], [mainMaxX, 1]]) {
    for (let j = 0; j < 2; j++) {
      const bz = mainMinZ + (j + 0.5) * (mainD / 2);
      parts.addBox('glassWin', 0.03, 0.36, 0.46, endX + dir * 0.01, floorY + 0.24, bz);
      parts.addBox('glassWin', 0.03, 0.34, 0.46, endX + dir * 0.01, floorY + 0.72, bz);
      parts.addBox('glassAttic', 0.03, 0.22, 0.46, endX + dir * 0.01, floorY + 1.20, bz);
    }
  }

  // =========================================================================
  // 3. FLUSH RUSTICATED PORTICO BASE, TERRACOTTA PORTAL, BALUSTRADE & PEDIMENT
  // =========================================================================
  const pMinZ = -26.88;
  const pMaxZ = -26.44;
  const pD = pMaxZ - pMinZ; // 0.44
  const pCz = (pMinZ + pMaxZ) * 0.5;
  const pTopY = floorY + 1.72; // 2.82

  // Pavilion Core (`creamShade` back wall + outer flanking cream corner piers)
  parts.addGroundedBox('plinth', pW + 0.04, subBotY, floorY + 0.06, pD + 0.04, pCx, pCz);
  parts.addBox('creamShade', pW - 0.16, pTopY - floorY, pD - 0.16, pCx, floorY + (pTopY - floorY) * 0.5, pCz - 0.08);
  for (const side of [-1, 1]) {
    const pierX = pCx + side * (pW * 0.5 - 0.19);
    parts.addBox('cream', 0.38, pTopY - floorY, pD, pierX, floorY + (pTopY - floorY) * 0.5, pCz);
  }

  // Ground-Floor Flush Rusticated Sandstone Base (`0..0.56`) + Horizontal Rustication Grooves
  const baseH = 0.56;
  parts.addBox('cream', pW + 0.02, baseH, pD + 0.02, pCx, floorY + baseH * 0.5, pCz + 0.01);
  for (let gIdx = 1; gIdx <= 4; gIdx++) {
    const gy = floorY + gIdx * 0.115;
    for (const side of [-1, 1]) {
      parts.addBox('creamShade', 0.46, 0.016, 0.024, pCx + side * 0.68, gy, pMaxZ + 0.022);
    }
  }
  // Bold Terracotta-Orange Projecting Doorway Portal Frame + Recessed Dark Double Doors (`5a5c1f69` & `5d9c2024`)
  parts.addBox('terraTrim', 0.68, 0.52, 0.06, pCx, floorY + 0.26, pMaxZ + 0.04);
  parts.addBox('terraRoof', 0.72, 0.045, 0.08, pCx, floorY + 0.52, pMaxZ + 0.045);
  parts.addBox('cream', 0.50, 0.45, 0.04, pCx, floorY + 0.225, pMaxZ + 0.052);
  parts.addBox('woodDark', 0.40, 0.42, 0.04, pCx, floorY + 0.21, pMaxZ + 0.058);
  parts.addBox('poleDark', 0.018, 0.42, 0.044, pCx, floorY + 0.21, pMaxZ + 0.062);

  // Ground-to-2nd Floor Overhanging Cornice + Terracotta Drip Trim + Carved 2nd-Floor Balustrade
  parts.addBox('terraTrim', pW + 0.06, 0.028, pD + 0.08, pCx, floorY + baseH + 0.01, pCz + 0.015);
  parts.addBox('cream', pW + 0.10, 0.045, pD + 0.12, pCx, floorY + baseH + 0.042, pCz + 0.02);
  // 2nd-floor balcony carved baluster railing between the outer pavilion piers (`X: pCx ± 0.58`)
  parts.addBox('cream', 1.18, 0.022, 0.06, pCx, floorY + baseH + 0.16, pMaxZ + 0.04);
  for (let bi = -7; bi <= 7; bi++) {
    parts.addBox('cream', 0.026, 0.085, 0.045, pCx + bi * 0.072, floorY + baseH + 0.105, pMaxZ + 0.04);
  }

  // 2nd-Floor Loggia: twin classical columns + recessed 3-pane tall window
  parts.addBox('glassWin', 0.90, 0.44, 0.03, pCx, floorY + 0.85, pMaxZ - 0.12);
  for (const colX of [pCx - 0.37, pCx + 0.37]) {
    parts.addCylinder('cream', 0.044, 0.052, 0.50, 10, colX, floorY + 0.89, pMaxZ - 0.02);
    parts.addBox('cream', 0.12, 0.04, 0.12, colX, floorY + 1.12, pMaxZ - 0.02);
  }
  parts.addBox('cream', 1.18, 0.055, 0.22, pCx, floorY + 1.15, pMaxZ - 0.06);

  // 3rd-Floor Arched Lunette Bay
  const lunSpandrel = makeArchSpandrelGeo(1.16, 0.45, pD - 0.08, 0.36);
  lunSpandrel.translate(pCx, floorY + 1.175, pCz);
  parts.add('cream', lunSpandrel);
  const lunWin = makeArchWindowGeo(0.72, 0.10, 0.36, 0.03);
  lunWin.translate(pCx, floorY + 1.175, pMaxZ - 0.12);
  parts.add('glassArch', lunWin);

  // Entablature Frieze, Pediment Gable & Full Cross-Gable Terracotta Roof (`-28.53..-26.35`)
  parts.addBox('cream', pW + 0.10, 0.16, pD + 0.10, pCx, pTopY - 0.02, pCz);
  parts.addBox('cream', pW + 0.14, 0.045, pD + 0.14, pCx, pTopY + 0.075, pCz);
  const pedOuter = makeGableGeo(pW + 0.14, 0.42, pD + 0.12, 'z');
  pedOuter.translate(pCx, pTopY + 0.095, pCz);
  parts.add('cream', pedOuter);
  const pedTymp = makeGableGeo(pW - 0.18, 0.31, 0.04, 'z');
  pedTymp.translate(pCx, pTopY + 0.12, pMaxZ + 0.045);
  parts.add('creamShade', pedTymp);
  const pedRoof = makeGableGeo(pW + 0.10, 0.44, 2.18, 'z');
  pedRoof.translate(pCx, pTopY + 0.105, mainMinZ + 1.13);
  parts.add('terraRoof', pedRoof);
  const rearGableCap = makeGableGeo(pW + 0.04, 0.40, 0.04, 'z');
  rearGableCap.translate(pCx, pTopY + 0.105, mainMinZ + 0.02);
  parts.add('creamShade', rearGableCap);
  parts.addGroundedBox('creamShade', pW + 0.04, floorY + wingH - 0.02, pTopY + 0.11, 0.06, pCx, mainMinZ + 0.03);

  // =========================================================================
  // 4. REAR COURTYARD U-WINGS (`35.05..37.02` & `40.96..42.90`)
  // =========================================================================
  for (const [rwX0, rwX1, rwZ0, rwZ1] of [
    [35.05, 37.02, -30.35, -28.41],
    [40.96, 42.90, -30.46, -28.40]
  ]) {
    const rwW = rwX1 - rwX0;
    const rwD = rwZ1 - rwZ0;
    const rwCx = (rwX0 + rwX1) * 0.5;
    const rwCz = (rwZ0 + rwZ1) * 0.5;
    parts.addGroundedBox('plinth', rwW + 0.06, subBotY, floorY + 0.08, rwD + 0.06, rwCx, rwCz);
    parts.addBox('creamShade', rwW - 0.08, wingH, rwD - 0.08, rwCx, floorY + wingH * 0.5, rwCz);
    for (let fl = 0; fl < 3; fl++) {
      const sy = floorY + fl * 0.46;
      parts.addBox('glassWin', rwW - 0.16, 0.24, rwD - 0.04, rwCx, sy + 0.24, rwCz);
      parts.addBox('cream', rwW + 0.06, 0.07, rwD + 0.06, rwCx, sy + 0.42, rwCz);
    }
    for (const px of [rwX0 + 0.06, rwCx, rwX1 - 0.06]) {
      for (const pz of [rwZ0 + 0.06, rwZ1 - 0.06]) {
        parts.addBox('cream', 0.11, wingH, 0.11, px, floorY + wingH * 0.5, pz);
      }
    }
    parts.addBox('soffit', rwW + 0.12, 0.035, rwD + 0.12, rwCx, floorY + wingH - 0.015, rwCz);
    const rwRoof = makeGableGeo(rwW + 0.16, 0.34, rwD + 0.10, 'z');
    rwRoof.translate(rwCx, floorY + wingH + 0.02, rwCz);
    parts.add('terraRoof', rwRoof);
  }

  // =========================================================================
  // 5. NORTH ENTRY WALKWAY, OSMEÑA CROSSWALK, PEDESTALS, BANNER LAMP & SIGN
  // =========================================================================
  // Trim flush portal threshold steps ending strictly North of circular driveway (`-26.44 .. -26.31`)
  for (let s = 0; s < 2; s++) {
    const sy = floorY + 0.004 - s * 0.055;
    const sz = pMaxZ + 0.045 + s * 0.062;
    parts.addGroundedBox('plinth', 0.74 + s * 0.04, subBotY, sy - 0.008, 0.065, pCx, sz);
    parts.addBox('sidewalk', 0.74 + s * 0.04, 0.016, 0.065, pCx, sy, sz);
  }

  // Slim proportional ceremonial stone walkway ending strictly before driveway south curb (`Z: -25.58..-24.46`)
  const walkZ0 = -25.58;
  const walkZ1 = -24.46;
  const walkSegs = 5;
  const segLen = (walkZ1 - walkZ0) / walkSegs;
  for (let i = 0; i < walkSegs; i++) {
    const za = walkZ0 + i * segLen;
    const zb = za + segLen;
    const zMid = (za + zb) * 0.5;
    const gMid = getElevation(pCx, zMid);
    const wy = gMid + 0.088;
    parts.addGroundedBox('plinth', 0.48, gMid - 0.05, wy - 0.008, segLen + 0.012, pCx, zMid);
    parts.addBox('sidewalk', 0.48, 0.016, segLen + 0.012, pCx, wy, zMid);
  }
  // 2 slim concrete step cheek curbs flanking walkway arrival from Osmeña Ave (`Z: -24.46..-24.76`)
  const curbEntryY = getElevation(pCx, -24.61) + 0.095;
  for (const side of [-0.27, 0.27]) {
    parts.addGroundedBox('creamShade', 0.06, subBotY, curbEntryY + 0.032, 0.30, pCx + side, -24.61);
  }

  // 2 Classical Sandstone Pedestal Bollards flanking walkway (`X: 38.51, 39.39, Z: -24.82`)
  for (const bx of [pCx - 0.44, pCx + 0.44]) {
    const bz = -24.82;
    const by = getElevation(bx, bz) + 0.02;
    parts.addGroundedBox('cream', 0.09, by - 0.04, by + 0.035, 0.09, bx, bz);
    parts.addGroundedBox('creamShade', 0.065, by + 0.035, by + 0.14, 0.065, bx, bz);
    parts.addBox('cream', 0.095, 0.026, 0.095, bx, by + 0.153, bz);
  }

  // Crisp 5-stripe white zebra crosswalk aligned to the slim 0.48 walkway inside Osmeña Ave asphalt lanes
  parts.addBox('asphaltPad', 0.76, 0.006, 0.44, pCx, getElevation(pCx, -23.85) + 0.118, -23.85);
  for (let si = -2; si <= 2; si++) {
    const sx = pCx + si * 0.14;
    const sy = getElevation(sx, -23.85) + 0.125;
    parts.addBox('crosswalkWhite', 0.075, 0.008, 0.40, sx, sy, -23.85);
  }

  // Blue UP Law Wayfinding Sign on twin sandstone plinths (`X: 37.82, Z: -24.72`)
  const bSignY = getElevation(37.82, -24.72) + 0.02;
  for (const postOff of [-0.18, 0.18]) {
    parts.addGroundedBox('creamShade', 0.055, bSignY - 0.06, bSignY + 0.09, 0.055, 37.82 + postOff, -24.72);
    parts.addGroundedBox('cream', 0.022, bSignY + 0.09, bSignY + 0.25, 0.022, 37.82 + postOff, -24.72);
  }
  parts.addBox('signBlue', 0.52, 0.14, 0.022, 37.82, bSignY + 0.21, -24.72);

  // Dark-metal UP Streetlamp w/ vertical banner on right verge (`X: 40.55, Z: -24.55`)
  const lx = 40.55;
  const lz = -24.55;
  const ly = getElevation(lx, lz);
  parts.addBox('poleDark', 0.075, 0.065, 0.075, lx, ly + 0.032, lz);
  parts.addCylinder('poleDark', 0.012, 0.018, 0.90, 8, lx, ly + 0.48, lz);
  const arm = new THREE.BoxGeometry(0.18, 0.016, 0.024);
  arm.rotateZ(-0.22);
  arm.translate(lx - 0.07, ly + 0.93, lz);
  parts.add('poleDark', arm);
  parts.addBox('lampGlow', 0.08, 0.014, 0.024, lx - 0.12, ly + 0.94, lz);
  parts.addBox('poleDark', 0.15, 0.014, 0.014, lx - 0.05, ly + 0.80, lz);
  parts.addBox('poleDark', 0.15, 0.014, 0.014, lx - 0.05, ly + 0.52, lz);
  const ban = new THREE.PlaneGeometry(0.11, 0.26);
  ban.translate(lx - 0.06, ly + 0.66, lz + 0.008);
  parts.add('banner', ban);

  // =========================================================================
  // 6. INSTANCED HEDGES, SLENDER TROPICAL PALMS & FRAMING ACACIA TREES
  // =========================================================================
  let seed = 41891;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const tmpObj = new THREE.Object3D();
  const trunkData = [];
  const puffData = [];
  const leafPalette = [0x619428, 0x4f7f20, 0x3e6917, 0x76a834, 0x2f5412];

  function addLeaf(x, y, z, sx, sy, sz, col, rx = rand() * 3.14, ry = rand() * 3.14, rz = rand() * 3.14) {
    tmpObj.position.set(x, y, z);
    tmpObj.rotation.set(rx, ry, rz);
    tmpObj.scale.set(sx, sy, sz);
    tmpObj.updateMatrix();
    puffData.push({ m: tmpObj.matrix.clone(), c: new THREE.Color(col) });
  }

  function queueHedge(x0, x1, zPos) {
    for (let x = x0; x <= x1; x += 0.066) {
      const gy = getElevation(x, zPos);
      for (let row = 0; row < 2; row++) {
        const r = 0.052 + rand() * 0.016;
        const col = row === 0 ? leafPalette[rand() > 0.4 ? 0 : 3] : leafPalette[rand() > 0.5 ? 1 : 2];
        addLeaf(
          x + (rand() - 0.5) * 0.025,
          gy + 0.042 + row * 0.016,
          zPos + (row - 0.5) * 0.045,
          r * 1.15,
          r * 0.78,
          r * 0.95,
          col
        );
      }
    }
  }

  // Faceted hedgerows hugging wing fronts + neat rounded hedges inside both lawn islands (`5a5c1f69` & `5d9c2024`)
  queueHedge(34.45, 37.90, -26.28);
  queueHedge(40.00, 43.45, -26.28);
  queueHedge(37.45, 38.48, -25.05);
  queueHedge(39.42, 40.45, -25.05);

  function queuePalm(x, z, height = 0.72, leanX = 0.05) {
    const y = getElevation(x, z);
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const sh = height / segs;
      const ox = leanX * t0 * t0;
      tmpObj.position.set(x + ox, y + (t0 + 0.5 / segs) * height, z);
      tmpObj.rotation.set(0, 0, -leanX * t1 * 0.8);
      const r = (0.024 - t0 * 0.010);
      tmpObj.scale.set(r, sh * 1.08, r);
      tmpObj.updateMatrix();
      trunkData.push(tmpObj.matrix.clone());
    }
    const cx = x + leanX;
    const cy = y + height;
    const fronds = 7;
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + rand() * 0.35;
      for (let d = 1; d <= 3; d++) {
        const dist = d * 0.068;
        const drop = (d - 1) * (d - 1) * 0.022;
        const fx = cx + Math.cos(a) * dist;
        const fz = z + Math.sin(a) * dist;
        const fy = cy + 0.025 - drop;
        addLeaf(fx, fy, fz, 0.052, 0.014, 0.028, leafPalette[(f + d) % 3], 0.25 * d, a, 0.15);
      }
    }
  }

  // Slender right-courtyard tropical palm cluster (`5d9c2024.jpg`) clear of circular driveway & right wing
  queuePalm(40.05, -25.10, 0.78, 0.06);
  queuePalm(40.42, -25.32, 0.64, -0.05);
  queuePalm(41.25, -26.02, 0.56, 0.04);

  function queueTree(x, z, scale = 0.16, type = 'full') {
    const y = getElevation(x, z);
    const th = (type === 'acacia' ? 5.6 : type === 'bush' ? 1.15 : 3.6) * scale;
    const tr = (type === 'acacia' ? 0.34 : type === 'bush' ? 0.11 : 0.22) * scale;
    tmpObj.position.set(x, y + th * 0.5, z);
    tmpObj.rotation.set((rand() - 0.5) * 0.08, rand() * 3.14, (rand() - 0.5) * 0.08);
    tmpObj.scale.set(tr, th, tr);
    tmpObj.updateMatrix();
    trunkData.push(tmpObj.matrix.clone());

    const tips = [[0, th + 0.65 * scale, 0]];
    const bCount = type === 'bush' ? 3 : type === 'acacia' ? 7 : 5;
    for (let bIdx = 0; bIdx < bCount; bIdx++) {
      const a = (bIdx / bCount) * Math.PI * 2 + rand() * 0.45;
      const bl = (type === 'acacia' ? 4.8 : type === 'bush' ? 0.9 : 2.6) * scale;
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
        tips.push([tx * 0.6 + (rand() - 0.5) * 1.4 * scale, ty * 1.08, tz * 0.6 + (rand() - 0.5) * 1.4 * scale]);
      }
    }

    const perTip = type === 'bush' ? 5 : 6;
    tips.forEach(([ox, oy, oz]) => {
      for (let k = 0; k < perTip; k++) {
        const rad = (type === 'acacia' ? 0.80 : type === 'bush' ? 0.52 : 0.68) * scale * (0.72 + rand() * 0.52);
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

  // Graceful left-lawn framing Acacia + small garden shrubs (`5a5c1f69` & `5d9c2024`), keeping central portico clear
  queueTree(37.15, -24.85, 0.165, 'acacia');
  queueTree(35.30, -25.35, 0.155, 'full');
  queueTree(42.55, -25.15, 0.155, 'full');
  queueTree(34.70, -26.05, 0.115, 'bush');
  queueTree(41.90, -26.05, 0.115, 'bush');

  const group = parts.buildGroup('Landmark_MalcolmHall', mats);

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

  const headerSign = makeFacadeSign('MALCOLM HALL', 1.54, 0.145, {
    color: '#3f352d',
    bgColor: null,
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700'
  });
  headerSign.position.set(pCx, pTopY - 0.02, pMaxZ + 0.058);
  group.add(headerSign);

  const vergeSign = makeFacadeSign('Malcolm Hall', 0.52, 0.14, {
    color: '#ffffff',
    bgColor: '#2c5784',
    subtitle: 'College of Law',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    align: 'left',
    borderColor: '#d9e3ee',
    dividerColor: '#7ea2c6',
    fontScale: 1.0
  });
  vergeSign.position.set(37.82, bSignY + 0.21, -24.705);
  group.add(vergeSign);

  return group;
}
