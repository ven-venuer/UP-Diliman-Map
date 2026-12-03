import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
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
    bx /= bl; bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 1) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.03, h - 0.03, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = ((m / (mullions + 1)) - 0.5) * (bayW - 0.03);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.016, h - 0.02, 0.046, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.036, 0.02, 0.056, cx + nx * 0.022, yBot - 0.01, cz + nz * 0.022, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.044, 0.02, 0.068, cx + nx * 0.028, yTop + 0.01, cz + nz * 0.028, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.22, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.032, doorH + 0.022, 0.04, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.044, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', 0.018, doorH - 0.01, 0.05, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  parts.addBox('concreteTrim', doorW + 0.05, 0.022, 0.07, cx + nx * 0.026, floorY + doorH + 0.02, cz + nz * 0.026, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of UP Health Service (osm-rel-5768040).
 * - Preserves exact 14-vertex OSM outer footprint + courtyard hole
 * - 1-story cream hospital/clinic pavilion (~3.6m) with low-pitched light-gray metal roof & cupola monitor
 * - Full-length South front covered veranda with slender white posts, clinic bays, & fascia signage
 * - 2-story UP-maroon main entrance tower/portico with deep white overhanging canopy & ribbon windows
 * - 2-story NE & NW rear wings with overhanging eaves, louver vents, & punched window bays
 * - Grounded South drop-off walkway & yellow-black curb edging
 */
export function buildUPHS(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;
  const wallH = 0.36; // ~3.6m 1-story clinic height
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 1-story cream concrete footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging perimeter eaves & low-pitched metal roof cap
  const eaveOuter = offsetRing(outer, 0.075);
  const roofInner = offsetRing(outer, 0.035);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.008, topY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.048));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY + 0.048, topY + 0.088));

  // Low-pitched longitudinal ridge & central cupola monitor visible from South Street View
  parts.addBox('roofMetal', 9.2, 0.05, 2.2, 27.45, topY + 0.11, -64.7, 0, 0.009, 0);
  parts.addBox('wallCream', 0.85, 0.08, 0.55, 28.05, topY + 0.17, -64.65, 0, 0.009, 0);
  parts.addBox('roofMetal', 0.96, 0.035, 0.66, 28.05, topY + 0.225, -64.65, 0, 0.009, 0);

  // 3. 2-story UP-maroon main entrance tower/portico (South front, left-of-center)
  const towerW = 1.32;
  const towerD = 0.72;
  const towerCx = 26.25;
  const towerCz = -62.25;
  const towerH = 0.72; // ~7.2m (2 stories)
  const towerTopY = floorY + towerH;

  parts.addGroundedBox('plinth', towerW + 0.08, subBotY, floorY, towerD + 0.12, towerCx, towerCz + 0.04, 0.009);
  parts.addBox('maroonAccent', towerW, towerH, towerD, towerCx, floorY + towerH * 0.5, towerCz, 0, 0.009, 0);
  // Deep overhanging white canopy roof on entrance tower
  parts.addBox('eaveDark', towerW + 0.34, 0.022, towerD + 0.38, towerCx, towerTopY + 0.01, towerCz + 0.05, 0, 0.009, 0);
  parts.addBox('concreteTrim', towerW + 0.38, 0.058, towerD + 0.42, towerCx, towerTopY + 0.048, towerCz + 0.05, 0, 0.009, 0);
  // Upper-story horizontal ribbon windows on tower front & sides
  const towerFrontZ = towerCz + towerD * 0.5;
  addWindowBay(parts, towerCx - 0.34, towerFrontZ, 0, 1, 0.009, floorY + 0.44, floorY + 0.62, 0.48, 2);
  addWindowBay(parts, towerCx + 0.34, towerFrontZ, 0, 1, 0.009, floorY + 0.44, floorY + 0.62, 0.48, 2);
  // Tower ground-floor main entrance double doors
  addDoorBay(parts, towerCx, towerFrontZ, 0, 1, 0.009, floorY, 0.34, 0.26);

  // 4. 2-story NE rear/side wing (visible behind East 1-story wing in Street View)
  const neWingX = 30.35;
  const neWingZ = -65.75;
  const neWingW = 3.15;
  const neWingD = 2.05;
  const neTopY = floorY + 0.70;
  parts.addGroundedBox('plinth', neWingW, subBotY, floorY, neWingD, neWingX, neWingZ, 0);
  parts.addBox('wallCream', neWingW, 0.70, neWingD, neWingX, floorY + 0.35, neWingZ, 0, 0, 0);
  parts.addBox('eaveDark', neWingW + 0.26, 0.022, neWingD + 0.26, neWingX, neTopY + 0.01, neWingZ, 0, 0, 0);
  parts.addBox('concreteTrim', neWingW + 0.30, 0.055, neWingD + 0.30, neWingX, neTopY + 0.048, neWingZ, 0, 0, 0);
  parts.addBox('roofMetal', neWingW + 0.14, 0.04, neWingD + 0.14, neWingX, neTopY + 0.09, neWingZ, 0, 0, 0);
  // East-facing louver vents & upper windows on 2-story NE wing
  for (const lz of [-66.35, -65.15]) {
    addWindowBay(parts, neWingX + neWingW * 0.5, lz, 1, 0, -Math.PI / 2, floorY + 0.44, floorY + 0.60, 0.55, 2);
    addWindowBay(parts, neWingX + neWingW * 0.5, lz, 1, 0, -Math.PI / 2, floorY + 0.14, floorY + 0.28, 0.46, 2);
  }

  // 5. 2-story NW/West wing (along G. Apacible St.)
  const nwWingX = 23.45;
  const nwWingZ = -66.15;
  const nwWingW = 1.92;
  const nwWingD = 3.15;
  const nwTopY = floorY + 0.68;
  parts.addGroundedBox('plinth', nwWingW, subBotY, floorY, nwWingD, nwWingX, nwWingZ, 0);
  parts.addBox('wallGray', nwWingW, 0.68, nwWingD, nwWingX, floorY + 0.34, nwWingZ, 0, 0, 0);
  parts.addBox('concreteTrim', nwWingW + 0.10, 0.045, nwWingD + 0.10, nwWingX, nwTopY + 0.022, nwWingZ, 0, 0, 0);
  parts.addBox('roofMetal', nwWingW + 0.04, 0.035, nwWingD + 0.04, nwWingX, nwTopY + 0.06, nwWingZ, 0, 0, 0);
  for (const wz of [-67.15, -66.15, -65.15]) {
    addWindowBay(parts, nwWingX - nwWingW * 0.5, wz, -1, 0, Math.PI / 2, floorY + 0.12, floorY + 0.28, 0.46, 1);
    addWindowBay(parts, nwWingX - nwWingW * 0.5, wz, -1, 0, Math.PI / 2, floorY + 0.44, floorY + 0.59, 0.46, 1);
  }

  // 6. Perimeter facade openings & South covered veranda
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    if (len > 8.5 && nz > 0.8) {
      // Main South front facade (Laurel Ave / Service driveway)
      const tx = dx / len, tz = dz / len;
      const verDepth = 0.28;
      const verMidX = (ax + bx) * 0.5 + nx * (verDepth * 0.5);
      const verMidZ = (az + bz) * 0.5 + nz * (verDepth * 0.5);
      const verSlabY = floorY - 0.02;

      // Grounded veranda walkway slab & canopy roof
      parts.addGroundedBox('plinth', len + 0.06, subBotY, verSlabY, verDepth + 0.06, verMidX, verMidZ, rotY);
      parts.addBox('eaveDark', len + 0.12, 0.018, verDepth + 0.12, verMidX, floorY + 0.30, verMidZ, 0, rotY, 0);
      parts.addBox('concreteTrim', len + 0.14, 0.052, verDepth + 0.14, verMidX, floorY + 0.335, verMidZ, 0, rotY, 0);
      parts.addBox('roofMetal', len + 0.08, 0.026, verDepth + 0.08, verMidX, floorY + 0.372, verMidZ, 0.04, rotY, 0);

      // Slender square veranda columns along front edge
      const colCount = 13;
      for (let c = 0; c <= colCount; c++) {
        const t = 0.02 + (c / colCount) * 0.96;
        const px = ax + dx * t + nx * (verDepth - 0.03);
        const pz = az + dz * t + nz * (verDepth - 0.03);
        if (Math.abs(px - towerCx) < towerW * 0.46) continue;
        parts.addBox('concreteTrim', 0.034, 0.31, 0.034, px, verSlabY + 0.155, pz, 0, rotY, 0);
        parts.addBox('plinth', 0.056, 0.035, 0.056, px, verSlabY + 0.018, pz, 0, rotY, 0);
      }

      // Clinic windows & doors along South wall (skipping tower footprint)
      const bays = 16;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        if (Math.abs(px - towerCx) < towerW * 0.52) continue;
        if (j === 11 || j === 13) {
          addDoorBay(parts, px, pz, nx, nz, rotY, floorY, 0.22, 0.24);
        } else {
          addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.10, floorY + 0.27, 0.38, 2);
        }
      }

      // Yellow-black drop-off curb edging in front of the East/Pharmacy bay
      const curbCount = 8;
      for (let k = 0; k < curbCount; k++) {
        const cxk = 27.6 + k * 0.28;
        const czk = -61.58;
        const demY = getElevation(cxk, czk);
        parts.addBox(k % 2 === 0 ? 'curbYellow' : 'curbBlack', 0.26, 0.045, 0.06, cxk, demY + 0.02, czk, 0, 0, 0);
      }
    } else if (len > 4.0 && nx > 0.8) {
      // East facade (F. Agoncillo St.) with covered SE porch & 1-story concrete bays
      const porchMidT = 0.26;
      const porchSpan = 1.65;
      const porchDepth = 0.26;
      const pCx = ax + dx * porchMidT + nx * (porchDepth * 0.5);
      const pCz = az + dz * porchMidT + nz * (porchDepth * 0.5);
      parts.addGroundedBox('plinth', porchSpan, subBotY, floorY - 0.02, porchDepth, pCx, pCz, rotY);
      parts.addBox('concreteTrim', porchSpan + 0.08, 0.042, porchDepth + 0.08, pCx, floorY + 0.31, pCz, 0, rotY, 0);
      for (const su of [-0.42, 0, 0.42]) {
        const px = pCx + (dx / len) * (porchSpan * su) + nx * (porchDepth * 0.4);
        const pz = pCz + (dz / len) * (porchSpan * su) + nz * (porchDepth * 0.4);
        parts.addBox('concreteTrim', 0.032, 0.30, 0.032, px, floorY + 0.14, pz, 0, rotY, 0);
      }
      addDoorBay(parts, ax + dx * 0.22, az + dz * 0.22, nx, nz, rotY, floorY, 0.18, 0.23);
      addWindowBay(parts, ax + dx * 0.36, az + dz * 0.36, nx, nz, rotY, floorY + 0.11, floorY + 0.27, 0.32, 1);
      addWindowBay(parts, ax + dx * 0.72, az + dz * 0.72, nx, nz, rotY, floorY + 0.13, floorY + 0.28, 0.28, 1);
      addWindowBay(parts, ax + dx * 0.88, az + dz * 0.88, nx, nz, rotY, floorY + 0.13, floorY + 0.28, 0.28, 1);
    } else if (len > 4.0 && nx < -0.8) {
      // West facade (G. Apacible St.) — SW 1-story section with maroon accent
      for (const t of [0.18, 0.34]) {
        const px = ax + dx * t, pz = az + dz * t;
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.11, floorY + 0.26, 0.36, 1);
      }
    } else if (len > 1.4 && nz < -0.8) {
      // North rear wings
      const bays = Math.max(2, Math.floor(len / 0.85));
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addWindowBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.12, floorY + 0.28, 0.32, 1);
      }
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.85, flatShading: true }),
    wallGray: new THREE.MeshStandardMaterial({ color: 0xd5d3cd, roughness: 0.88, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.82, flatShading: true }),
    maroonAccent: new THREE.MeshStandardMaterial({ color: 0x7b181c, roughness: 0.8, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0xbcc2c7, roughness: 0.72, metalness: 0.15, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3340, roughness: 0.35, metalness: 0.22, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe3b122, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.88, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'uphs', mats);

  // 7. South veranda fascia signage ("UNIVERSITY HEALTH SERVICE" & "PHARMACY")
  const signY = floorY + 0.336;
  const uhsSign = makeFacadeSign('UNIVERSITY HEALTH SERVICE', {
    w: 1.95,
    h: 0.056,
    bgColor: '#363f47',
    textColor: '#ffffff',
    fontScale: 0.85
  });
  if (uhsSign) {
    uhsSign.position.set(24.35, signY, -61.88);
    uhsSign.rotation.y = 0.009;
    group.add(uhsSign);
  }

  const pharmSign = makeFacadeSign('PHARMACY', {
    w: 0.95,
    h: 0.056,
    bgColor: '#363f47',
    textColor: '#ffffff',
    fontScale: 0.9
  });
  if (pharmSign) {
    pharmSign.position.set(29.85, signY, -61.93);
    pharmSign.rotation.y = 0.009;
    group.add(pharmSign);
  }

  optimizeStaticGroup(group);
  return group;
}
