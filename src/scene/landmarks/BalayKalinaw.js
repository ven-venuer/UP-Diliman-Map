import * as THREE from 'three';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

function offsetRing(ring, dist) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = ring[(i - 1 + n) % n];
    const [cx, cz] = ring[i];
    const [nx, nz] = ring[(i + 1) % n];
    const d1x = cx - px, d1z = cz - pz, l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx, d2z = nz - cz, l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = d1z / l1, n1z = -d1x / l1;
    const n2x = d2z / l2, n2z = -d2x / l2;
    let bx = n1x + n2x, bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2, hasHood = false) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.026, h - 0.026, 0.036, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = ((m / (mullions + 1)) - 0.5) * (bayW - 0.028);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.012, h - 0.018, 0.042, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
  // Horizontal transom bar
  parts.addBox('frameDark', bayW - 0.02, 0.012, 0.042, cx + nx * 0.014, yTop - h * 0.25, cz + nz * 0.014, 0, rotY, 0);
  if (hasHood) {
    parts.addBox('concreteTrim', bayW + 0.04, 0.018, 0.075, cx + nx * 0.036, yTop + 0.012, cz + nz * 0.036, 0, rotY, 0);
  }
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, yBot, doorW = 0.24, doorH = 0.24) {
  const cy = yBot + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.028, doorH + 0.02, 0.036, cx + nx * 0.008, cy + 0.008, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('frameDark', 0.014, doorH - 0.01, 0.046, cx + nx * 0.015, cy, cz + nz * 0.015, 0, rotY, 0);
}

function addRailingSegment(parts, x0, z0, x1, z1, yBase, h = 0.095) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const rotY = -Math.atan2(dz, dx);
  const mx = (x0 + x1) * 0.5;
  const mz = (z0 + z1) * 0.5;
  parts.addBox('railDark', len, 0.012, 0.014, mx, yBase + h, mz, 0, rotY, 0);
  parts.addBox('railDark', len, 0.01, 0.012, mx, yBase + 0.015, mz, 0, rotY, 0);
  const posts = Math.max(2, Math.floor(len / 0.065));
  for (let i = 1; i < posts; i++) {
    const t = i / posts;
    parts.addBox('railDark', 0.008, h - 0.01, 0.008, x0 + dx * t, yBase + h * 0.5, z0 + dz * t, 0, rotY, 0);
  }
}

function addHippedRoof(parts, ring, baseY, peakY, cx, cz, matName) {
  const positions = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % n];
    positions.push(ax, baseY, az, cx, peakY, cz, bx, baseY, bz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  parts.add(matName, geo);
}

/**
 * 1:1 low-poly model of Balay Kalinaw / Ikeda Hall (osm-way-93885874).
 * - Preserves exact 5-vertex OSM outer footprint (~23.6m x 23.6m)
 * - 2-story South front (Dagohoy St) with 5-bay colonnade, 2F wrought-iron veranda,
 *   central projecting porte-cochere & balcony, exterior right-side staircase,
 *   and 3-bay central gable pediment with "IKEDA HALL / BALAY KALINAW" signage
 * - 3-tier West facade (Gomburza St) with lower-ground hooded windows + 1F & 2F verandas
 * - Low-pitched green-trimmed hipped roof with overhanging white/dark eaves
 */
export function buildBalayKalinaw(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.04; // ~1.0645
  const eaveY = floorY + 0.72; // ~1.7845 (~7.2m above front entrance floor)
  const deck2Y = floorY + 0.36;

  // Compute centroid for hipped roof peak
  let cx = 0, cz = 0;
  for (const [x, z] of outer) {
    cx += x;
    cz += z;
  }
  cx /= outer.length;
  cz /= outer.length;

  const parts = new PartCollector();

  // 1. Grounded plinth & recessed interior wall core (creates real open-air verandas)
  const coreRing = offsetRing(outer, -0.11);
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(coreRing, holes, floorY, eaveY));

  // 2. Overhanging perimeter eaves, white fascia, green roof trim, & low-pitched hipped roof
  const eaveOuter = offsetRing(outer, 0.09);
  const fasciaOuter = offsetRing(outer, 0.105);
  const roofRing = offsetRing(outer, 0.085);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, eaveY - 0.008, eaveY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(fasciaOuter, holes, eaveY + 0.012, eaveY + 0.044));
  parts.add('roofGreenTrim', makeExtrudedRingGeo(fasciaOuter, holes, eaveY + 0.044, eaveY + 0.068));
  addHippedRoof(parts, roofRing, eaveY + 0.066, eaveY + 0.25, cx, cz, 'roofGreen');

  // 3. South front facade (Dagohoy St, z ~ -65.175, facing +Z)
  const sMinX = 46.44, sMaxX = 48.80;
  const sZ = -65.175;
  const sCoreZ = -65.285;
  const sW = sMaxX - sMinX;

  // Continuous 2F veranda floor slab & fascia along South front
  parts.addBox('concreteTrim', sW + 0.04, 0.048, 0.14, (sMinX + sMaxX) * 0.5, deck2Y, sZ - 0.04, 0, 0, 0);

  // 6 square columns forming 5 bays across South front
  const colXs = [];
  for (let i = 0; i <= 5; i++) {
    const px = sMinX + 0.03 + ((sW - 0.06) * i) / 5;
    colXs.push(px);
    parts.addGroundedBox('concreteTrim', 0.056, floorY, eaveY, 0.056, px, sZ - 0.02, 0);
    parts.addBox('plinth', 0.072, 0.032, 0.072, px, floorY + 0.016, sZ - 0.02, 0, 0, 0);
  }

  // 2F veranda railings & eave filigree valance across outer bays (center bay has projecting balcony)
  for (let i = 0; i < 5; i++) {
    const x0 = colXs[i] + 0.028;
    const x1 = colXs[i + 1] - 0.028;
    if (i !== 2) {
      addRailingSegment(parts, x0, sZ - 0.02, x1, sZ - 0.02, deck2Y + 0.024, 0.092);
    }
    // Decorative filigree valance bar under the eave
    parts.addBox('concreteTrim', x1 - x0, 0.026, 0.016, (x0 + x1) * 0.5, eaveY - 0.022, sZ - 0.02, 0, 0, 0);
  }

  // Central projecting porte-cochere & 2F balcony (center bay, x ~ 47.62)
  const pcX = (colXs[2] + colXs[3]) * 0.5;
  const pcW = 0.68;
  const pcD = 0.22;
  const pcZ = sZ + pcD * 0.5 - 0.02;
  parts.addGroundedBox('plinth', pcW + 0.06, subBotY, floorY, pcD + 0.06, pcX, pcZ, 0);
  // 4 low entrance steps leading up from Dagohoy St
  for (let st = 0; st < 4; st++) {
    const stY = floorY - 0.015 * (st + 1);
    const stZ = pcZ + pcD * 0.5 + 0.03 + st * 0.028;
    parts.addGroundedBox('plinth', pcW + 0.04, subBotY, stY + 0.015, 0.032, pcX, stZ, 0);
  }
  // Porte-cochere front columns & 2F balcony deck + solid cream parapet + top rail
  parts.addGroundedBox('concreteTrim', 0.056, floorY, deck2Y, 0.056, pcX - pcW * 0.45, pcZ + pcD * 0.42, 0);
  parts.addGroundedBox('concreteTrim', 0.056, floorY, deck2Y, 0.056, pcX + pcW * 0.45, pcZ + pcD * 0.42, 0);
  parts.addBox('concreteTrim', pcW + 0.04, 0.05, pcD + 0.04, pcX, deck2Y, pcZ, 0, 0, 0);
  parts.addBox('wallCream', pcW + 0.04, 0.065, 0.035, pcX, deck2Y + 0.055, pcZ + pcD * 0.5, 0, 0, 0);
  parts.addBox('wallCream', 0.035, 0.065, pcD + 0.02, pcX - pcW * 0.5, deck2Y + 0.055, pcZ, 0, 0, 0);
  parts.addBox('wallCream', 0.035, 0.065, pcD + 0.02, pcX + pcW * 0.5, deck2Y + 0.055, pcZ, 0, 0, 0);
  addRailingSegment(parts, pcX - pcW * 0.5, pcZ + pcD * 0.5, pcX + pcW * 0.5, pcZ + pcD * 0.5, deck2Y + 0.088, 0.045);

  // Main entrance double doors & 1F/2F South facade openings on inner core wall
  addDoorBay(parts, pcX, sCoreZ, 0, 1, 0, floorY, 0.28, 0.25);
  addDoorBay(parts, pcX, sCoreZ, 0, 1, 0, deck2Y + 0.024, 0.26, 0.25);
  for (const bx of [colXs[0] + 0.22, colXs[1] + 0.22, colXs[3] + 0.22, colXs[4] + 0.22]) {
    addWindowBay(parts, bx, sCoreZ, 0, 1, 0, floorY + 0.08, floorY + 0.26, 0.30, 2, false);
    addWindowBay(parts, bx, sCoreZ, 0, 1, 0, deck2Y + 0.08, eaveY - 0.06, 0.30, 2, false);
  }

  // Right-side exterior staircase (climbing from bay 5 up to bay 4 2F veranda)
  const stairSteps = 9;
  const sx0 = colXs[5] - 0.06;
  const sx1 = colXs[3] + 0.14;
  for (let s = 0; s < stairSteps; s++) {
    const t = s / (stairSteps - 1);
    const sx = sx0 + (sx1 - sx0) * t;
    const sy = floorY + 0.02 + t * (deck2Y - floorY);
    parts.addBox('concreteTrim', 0.075, 0.024, 0.10, sx, sy, sZ - 0.02, 0, 0, 0);
  }
  const stairLen = Math.hypot(sx1 - sx0, deck2Y - floorY);
  const stairAng = Math.atan2(deck2Y - floorY, sx0 - sx1);
  parts.addBox('railDark', stairLen, 0.012, 0.012, (sx0 + sx1) * 0.5, (floorY + deck2Y) * 0.5 + 0.11, sZ + 0.025, 0, 0, stairAng);

  // Central 3-bay front gable pediment & "IKEDA HALL / BALAY KALINAW" signage
  const pedW = 1.44;
  const pedH = 0.21;
  const pedZ = sZ + 0.01;
  parts.addPedimentGable('gableDark', pedW - 0.08, pedH - 0.03, 0.10, pcX, eaveY + 0.035, pedZ, 'z');
  // White filigree vertical ribs inside gable tympanum
  for (const fx of [-0.36, -0.18, 0, 0.18, 0.36]) {
    const hFrac = 1 - Math.abs(fx) / (pedW * 0.5);
    parts.addBox('concreteTrim', 0.014, (pedH - 0.05) * hFrac, 0.016, pcX + fx, eaveY + 0.04 + (pedH - 0.05) * hFrac * 0.5, pedZ + 0.052, 0, 0, 0);
  }
  // Pitched green-trimmed gable roof slopes over the pediment
  const slopeLen = Math.hypot(pedW * 0.5 + 0.06, pedH);
  const slopeAng = Math.atan2(pedH, pedW * 0.5);
  parts.addBox('roofGreenTrim', slopeLen, 0.032, 0.22, pcX - pedW * 0.25, eaveY + 0.04 + pedH * 0.5, pedZ - 0.02, 0, 0, slopeAng);
  parts.addBox('roofGreenTrim', slopeLen, 0.032, 0.22, pcX + pedW * 0.25, eaveY + 0.04 + pedH * 0.5, pedZ - 0.02, 0, 0, -slopeAng);
  parts.addBox('concreteTrim', slopeLen, 0.018, 0.20, pcX - pedW * 0.25, eaveY + 0.022 + pedH * 0.5, pedZ - 0.02, 0, 0, slopeAng);
  parts.addBox('concreteTrim', slopeLen, 0.018, 0.20, pcX + pedW * 0.25, eaveY + 0.022 + pedH * 0.5, pedZ - 0.02, 0, 0, -slopeAng);

  // 4. West facade (Gomburza St, x ~ 46.435, facing -X) — 3-tier profile
  const wX = 46.435;
  const wCoreX = 46.545;
  const wMinZ = -67.53, wMaxZ = -65.17;
  const wD = wMaxZ - wMinZ;
  const wMidZ = (wMinZ + wMaxZ) * 0.5;
  const wTier1Y = floorY + 0.14;
  const wTier2Y = floorY + 0.43;

  // 1F & 2F veranda slabs along West facade
  parts.addBox('concreteTrim', 0.14, 0.042, wD + 0.02, wX + 0.04, wTier1Y, wMidZ, 0, 0, 0);
  parts.addBox('concreteTrim', 0.14, 0.042, wD + 0.02, wX + 0.04, wTier2Y, wMidZ, 0, 0, 0);

  const wColZs = [];
  for (let i = 0; i <= 4; i++) {
    const pz = wMinZ + 0.04 + ((wD - 0.08) * i) / 4;
    wColZs.push(pz);
    parts.addGroundedBox('concreteTrim', 0.052, floorY, eaveY, 0.052, wX + 0.02, pz, 0);
  }
  for (let i = 0; i < 4; i++) {
    const z0 = wColZs[i] + 0.026;
    const z1 = wColZs[i + 1] - 0.026;
    addRailingSegment(parts, wX + 0.02, z0, wX + 0.02, z1, wTier1Y + 0.021, 0.085);
    addRailingSegment(parts, wX + 0.02, z0, wX + 0.02, z1, wTier2Y + 0.021, 0.085);
    const bz = (z0 + z1) * 0.5;
    // Lower-ground hooded windows + 1F & 2F veranda windows
    addWindowBay(parts, wCoreX, bz, -1, 0, Math.PI / 2, floorY - 0.04, floorY + 0.10, 0.34, 2, true);
    addWindowBay(parts, wCoreX, bz, -1, 0, Math.PI / 2, wTier1Y + 0.06, wTier2Y - 0.04, 0.36, 2, false);
    addWindowBay(parts, wCoreX, bz, -1, 0, Math.PI / 2, wTier2Y + 0.06, eaveY - 0.05, 0.36, 2, false);
  }

  // 5. East & North facades (colonnade & rear punched bays)
  const eX = 48.795;
  const eCoreX = 48.685;
  parts.addBox('concreteTrim', 0.14, 0.044, wD + 0.02, eX - 0.04, deck2Y, wMidZ, 0, 0, 0);
  for (let i = 0; i <= 4; i++) {
    const pz = wMinZ + 0.04 + ((wD - 0.08) * i) / 4;
    parts.addGroundedBox('concreteTrim', 0.052, floorY, eaveY, 0.052, eX - 0.02, pz, 0);
    if (i < 4) {
      const z0 = pz + 0.026;
      const z1 = wMinZ + 0.04 + ((wD - 0.08) * (i + 1)) / 4 - 0.026;
      addRailingSegment(parts, eX - 0.02, z0, eX - 0.02, z1, deck2Y + 0.022, 0.088);
      const bz = (z0 + z1) * 0.5;
      addWindowBay(parts, eCoreX, bz, 1, 0, -Math.PI / 2, floorY + 0.08, floorY + 0.26, 0.32, 2, false);
      addWindowBay(parts, eCoreX, bz, 1, 0, -Math.PI / 2, deck2Y + 0.08, eaveY - 0.06, 0.32, 2, false);
    }
  }

  const nCoreZ = -67.425;
  for (let i = 0; i < 4; i++) {
    const bx = sMinX + 0.30 + i * 0.58;
    addWindowBay(parts, bx, nCoreZ, 0, -1, Math.PI, floorY + 0.08, floorY + 0.26, 0.32, 2, true);
    addWindowBay(parts, bx, nCoreZ, 0, -1, Math.PI, deck2Y + 0.08, eaveY - 0.06, 0.32, 2, true);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x868178, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf6f3eb, roughness: 0.82, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x226640, roughness: 0.78, flatShading: true }),
    roofGreenTrim: new THREE.MeshStandardMaterial({ color: 0x194d30, roughness: 0.76, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x24292e, roughness: 0.9, flatShading: true }),
    gableDark: new THREE.MeshStandardMaterial({ color: 0x1f2326, roughness: 0.88, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x2a201b, roughness: 0.78, flatShading: true }),
    railDark: new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.72, metalness: 0.25, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1c2e38, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'balay-kalinaw', mats);

  // 6. Crisp South gable frieze signage ("IKEDA HALL / BALAY KALINAW")
  const sign = makeFacadeSign('IKEDA HALL / BALAY KALINAW', {
    w: 0.94,
    h: 0.064,
    bgColor: '#1f2326',
    textColor: '#f5f2eb',
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontScale: 0.9
  });
  if (sign) {
    sign.position.set(pcX, eaveY + 0.036, pedZ + 0.06);
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
