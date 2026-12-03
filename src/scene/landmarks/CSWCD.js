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
    bx /= bl;
    bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addRecessedTerracottaBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 1) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  // Deeply recessed terracotta/brick-red inner frame around window
  parts.addBox('terracotta', bayW + 0.08, h + 0.06, 0.045, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('frameDark', bayW, h, 0.04, cx + nx * 0.018, cy, cz + nz * 0.018, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.03, h - 0.03, 0.044, cx + nx * 0.022, cy, cz + nz * 0.022, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.03);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.02, 0.048, cx + nx * 0.025 + tx, cy, cz + nz * 0.025 + tz, 0, rotY, 0);
  }
  // Horizontal transom bar
  parts.addBox('frameDark', bayW - 0.02, 0.014, 0.048, cx + nx * 0.025, cy + h * 0.14, cz + nz * 0.025, 0, rotY, 0);
}

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 1) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.01, cy, cz + nz * 0.01, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.028, h - 0.028, 0.04, cx + nx * 0.014, cy, cz + nz * 0.014, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.028);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.02, 0.046, cx + nx * 0.017 + tx, cy, cz + nz * 0.017 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.032, 0.018, 0.052, cx + nx * 0.02, yBot - 0.009, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.038, 0.018, 0.06, cx + nx * 0.024, yTop + 0.009, cz + nz * 0.024, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.22, doorH = 0.24, mat = 'glassDark') {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.04, cx + nx * 0.01, cy + 0.01, cz + nz * 0.01, 0, rotY, 0);
  parts.addBox(mat, doorW, doorH, 0.044, cx + nx * 0.014, cy, cz + nz * 0.014, 0, rotY, 0);
  parts.addBox('concreteTrim', doorW + 0.048, 0.02, 0.068, cx + nx * 0.024, floorY + doorH + 0.018, cz + nz * 0.024, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of College of Social Work and Community Development (osm-way-98309750).
 * - Preserves exact 14-vertex OSM outer footprint
 * - 2-story building (~6.8m wall height, 0.34/floor) grounded across N-to-SW slope
 * - East wing: rhythmic precast cream pilaster fins, deeply recessed terracotta window frames, tall upper parapet
 * - North narrow wing: Magsaysay-facing 2-story wing with terracotta-framed bays & low-pitched terracotta roof
 * - South-West wing: cantilevered 2nd-floor red-brick balcony parapet, sloped gray standing-seam fascia,
 *   ground-floor clerestory ribbon windows, bold concrete piers, and West louvered utility annex
 */
export function buildCSWCD(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.03;
  const floorH = 0.34;
  const wallH = floorH * 2; // 0.68 (~6.8m 2-story)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & 2-story cream concrete footprint core
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // Perimeter horizontal mid-floor band & overhanging eaves
  const eaveOuter = offsetRing(outer, 0.065);
  const roofInner = offsetRing(outer, 0.02);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.008, topY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.048));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY + 0.048, topY + 0.078));

  // 2. Wing-specific roof masses matching Street View silhouettes
  // 2a. East wing tall white/cream parapet fascia (visible in 03_se_service_h333.jpg)
  parts.addBox('wallCream', 2.92, 0.14, 2.66, -48.16, topY + 0.07, -33.62, 0, 0.024, 0);
  parts.addBox('concreteTrim', 2.98, 0.03, 2.72, -48.16, topY + 0.145, -33.62, 0, 0.024, 0);

  // 2b. North narrow wing low-pitched terracotta roof (visible in 01_ne_magsaysay_avenue_h229.jpg)
  parts.addPedimentGable('terracottaRoof', 1.06, 0.16, 5.28, -49.98, topY + 0.04, -36.32, 'z');

  // 2c. South-West wing tall sloped gray standing-seam fascia & pitched roof (04_s_service_h0.jpg & 06_w_service_h90.jpg)
  const swCx = -52.74;
  const swCz = -31.32;
  // Sloped mansard-like metal fascia overhanging South-West wing
  parts.addBox('roofMetal', 3.24, 0.17, 2.86, swCx, topY + 0.085, swCz, 0, 0.02, 0);
  parts.addBox('eaveDark', 3.32, 0.02, 2.94, swCx, topY + 0.005, swCz, 0, 0.02, 0);
  // Standing-seam vertical ribs on South face of sloped fascia
  for (let r = -5; r <= 5; r++) {
    const rx = swCx + r * 0.28;
    parts.addBox('frameDark', 0.014, 0.175, 0.02, rx, topY + 0.085, swCz + 1.43, 0, 0.02, 0);
  }
  // North-West wing pitched corrugated metal roof (06_w_service_h90.jpg)
  parts.addPedimentGable('roofMetal', 2.12, 0.18, 3.65, -53.18, topY + 0.045, -34.55, 'z');

  // 3. West 1-story utility annex with concrete louver grille (05_sw_service_h57.jpg)
  const annexX = -54.38;
  const annexZ = -31.85;
  const annexDemY = getElevation(annexX, annexZ);
  parts.addGroundedBox('plinth', 0.42, subBotY, annexDemY + 0.02, 0.72, annexX, annexZ, 0.02);
  parts.addBox('wallCream', 0.40, 0.28, 0.68, annexX, annexDemY + 0.16, annexZ, 0, 0.02, 0);
  parts.addBox('concreteTrim', 0.46, 0.032, 0.74, annexX, annexDemY + 0.31, annexZ, 0, 0.02, 0);
  // Louver block grille on West face of annex
  parts.addBox('frameDark', 0.02, 0.16, 0.32, annexX - 0.20, annexDemY + 0.18, annexZ, 0, 0.02, 0);
  for (let lv = 0; lv < 4; lv++) {
    parts.addBox('concreteTrim', 0.028, 0.012, 0.32, annexX - 0.205, annexDemY + 0.12 + lv * 0.04, annexZ, 0, 0.02, 0);
  }

  // 4. Perimeter facade detailing per edge
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Horizontal mid-floor belt course
    parts.addBox('concreteTrim', len + 0.04, 0.045, 0.045, midX + nx * 0.018, floorY + floorH, midZ + nz * 0.018, 0, rotY, 0);

    // 4a. East wing facades (edges 5, 6, 7): rhythmic vertical pilaster fins + recessed terracotta frames
    if (i === 5 || i === 6 || i === 7) {
      const bays = Math.max(3, Math.round(len / 0.72));
      for (let p = 0; p <= bays; p++) {
        const t = p / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        parts.addBox('concreteTrim', 0.075, wallH + 0.14, 0.085, px + nx * 0.032, floorY + (wallH + 0.14) * 0.5, pz + nz * 0.032, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        const bayW = Math.min(0.46, (len / bays) * 0.68);
        addRecessedTerracottaBay(parts, px, pz, nx, nz, rotY, floorY + 0.09, floorY + floorH - 0.05, bayW, 1);
        addRecessedTerracottaBay(parts, px, pz, nx, nz, rotY, floorY + floorH + 0.09, topY - 0.05, bayW, 1);
      }
      continue;
    }

    // 4b. North narrow wing (edges 2, 3, 4): terracotta-framed bays & North Magsaysay entrance
    if (i === 2 || i === 3 || i === 4) {
      if (i === 3) {
        // North front end facing Magsaysay Ave
        const demY = getElevation(midX + nx * 0.35, midZ + nz * 0.35);
        parts.addGroundedBox('plinth', len + 0.2, subBotY, Math.max(demY + 0.02, floorY - 0.04), 0.45, midX + nx * 0.22, midZ + nz * 0.22, rotY);
        addDoorBay(parts, midX, midZ, nx, nz, rotY, floorY, 0.28, 0.24);
        addRecessedTerracottaBay(parts, midX, midZ, nx, nz, rotY, floorY + floorH + 0.09, topY - 0.06, 0.44, 2);
      } else {
        const bays = Math.max(4, Math.round(len / 0.8));
        for (let p = 0; p <= bays; p++) {
          const t = p / bays;
          parts.addBox('concreteTrim', 0.06, wallH, 0.06, ax + dx * t + nx * 0.024, floorY + wallH * 0.5, az + dz * t + nz * 0.024, 0, rotY, 0);
        }
        for (let j = 0; j < bays; j++) {
          const t = (j + 0.5) / bays;
          const bayW = Math.min(0.44, (len / bays) * 0.64);
          addRecessedTerracottaBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.09, floorY + floorH - 0.06, bayW, 1);
          addRecessedTerracottaBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + floorH + 0.09, topY - 0.06, bayW, 1);
        }
      }
      continue;
    }

    // 4c. South-West wing South main facade (edge 11): cantilevered red-brick balcony parapet + clerestory + piers
    if (i === 11) {
      const balcDepth = 0.22;
      const balcMidX = midX + nx * (balcDepth * 0.5);
      const balcMidZ = midZ + nz * (balcDepth * 0.5);
      // Grounded front apron
      const demY = getElevation(midX + nx * 0.35, midZ + nz * 0.35);
      parts.addGroundedBox('plinth', len + 0.18, subBotY, Math.max(demY + 0.02, floorY - 0.04), 0.52, midX + nx * 0.26, midZ + nz * 0.26, rotY);
      // Cantilevered 2nd-floor balcony slab & red-brick parapet with white coping
      parts.addBox('concreteTrim', len + 0.08, 0.036, balcDepth + 0.06, balcMidX, floorY + floorH, balcMidZ, 0, rotY, 0);
      parts.addBox('terracotta', len + 0.06, 0.10, 0.036, midX + nx * balcDepth, floorY + floorH + 0.068, midZ + nz * balcDepth, 0, rotY, 0);
      parts.addBox('concreteTrim', len + 0.08, 0.02, 0.05, midX + nx * balcDepth, floorY + floorH + 0.125, midZ + nz * balcDepth, 0, rotY, 0);

      // Bold square concrete columns along South facade
      for (const t of [0.08, 0.5, 0.92]) {
        const px = ax + dx * t + nx * (balcDepth * 0.72);
        const pz = az + dz * t + nz * (balcDepth * 0.72);
        parts.addBox('concreteTrim', 0.11, wallH + 0.02, 0.11, px, floorY + wallH * 0.5, pz, 0, rotY, 0);
      }
      // Ground floor: horizontal clerestory ribbon windows & terracotta entrance accent
      for (const t of [0.28, 0.72]) {
        const px = ax + dx * t;
        const pz = az + dz * t;
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.22, floorY + 0.28, 0.78, 3);
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + floorH + 0.15, topY - 0.06, 0.72, 3);
      }
      parts.addBox('terracotta', 0.55, 0.22, 0.03, ax + dx * 0.72 + nx * 0.01, floorY + 0.11, az + dz * 0.72 + nz * 0.01, 0, rotY, 0);
      addDoorBay(parts, ax + dx * 0.28, az + dz * 0.28, nx, nz, rotY, floorY, 0.28, 0.21);
      continue;
    }

    // 4d. West facade (edge 12): South utility/ribbon end + North warm-cream/brick-accent wing
    if (i === 12) {
      // South end (05_sw_service_h57.jpg): utility door + 2nd floor ribbon windows
      addDoorBay(parts, ax + dx * 0.14, az + dz * 0.14, nx, nz, rotY, floorY, 0.20, 0.22, 'doorGray');
      addWindowBay(parts, ax + dx * 0.12, az + dz * 0.12, nx, nz, rotY, floorY + floorH + 0.12, topY - 0.07, 0.42, 2);
      addWindowBay(parts, ax + dx * 0.28, az + dz * 0.28, nx, nz, rotY, floorY + floorH + 0.12, topY - 0.07, 0.52, 2);

      // North half (06_w_service_h90.jpg): warm cream bays, terracotta ground accents, square upper windows & vents
      for (const t of [0.54, 0.70, 0.86]) {
        const px = ax + dx * t;
        const pz = az + dz * t;
        parts.addBox('terracotta', 0.52, 0.16, 0.032, px + nx * 0.01, floorY + 0.16, pz + nz * 0.01, 0, rotY, 0);
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.08, floorY + 0.22, 0.34, 1);
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + floorH + 0.08, topY - 0.08, 0.36, 1);
        addWindowBay(parts, px, pz, nx, nz, rotY, topY - 0.06, topY - 0.01, 0.28, 1);
      }
      continue;
    }

    // 4e. Remaining side/courtyard edges (0, 1, 9, 10, 13)
    const bays = Math.max(1, Math.round(len / 0.85));
    for (let j = 0; j < bays; j++) {
      const t = (j + 0.5) / bays;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const bayW = Math.min(0.42, (len / bays) * 0.58);
      addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.09, floorY + floorH - 0.06, bayW, 1);
      addWindowBay(parts, px, pz, nx, nz, rotY, floorY + floorH + 0.09, topY - 0.06, bayW, 1);
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8b857c, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xeee6d6, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.82, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0x9c4534, roughness: 0.82, flatShading: true }),
    terracottaRoof: new THREE.MeshStandardMaterial({ color: 0x8c4232, roughness: 0.78, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x6f7882, roughness: 0.68, metalness: 0.18, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3340, roughness: 0.35, metalness: 0.22, flatShading: true }),
    doorGray: new THREE.MeshStandardMaterial({ color: 0x6c747e, roughness: 0.75, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'cswcd', mats);

  // 5. Crisp 3D fascia signage on South-West main facade & North Magsaysay Ave front
  const southSign = makeFacadeSign('COLLEGE OF SOCIAL WORK AND COMMUNITY DEVELOPMENT', {
    w: 2.35,
    h: 0.068,
    bgColor: '#7b181c',
    textColor: '#ffffff',
    fontScale: 0.82
  });
  if (southSign) {
    southSign.position.set(-52.74, floorY + floorH + 0.068, -29.74);
    southSign.rotation.y = 0.02;
    group.add(southSign);
  }

  const northSign = makeFacadeSign('CSWCD', {
    w: 0.76,
    h: 0.062,
    bgColor: '#7b181c',
    textColor: '#ffffff',
    fontScale: 0.9
  });
  if (northSign) {
    northSign.position.set(-49.95, floorY + floorH + 0.005, -38.96);
    northSign.rotation.y = Math.PI + 0.02;
    group.add(northSign);
  }

  optimizeStaticGroup(group);
  return group;
}
