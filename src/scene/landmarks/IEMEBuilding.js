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

function addStrut(parts, mat, x0, y0, z0, x1, y1, z1, radius = 0.013) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.02) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const mat4 = new THREE.Matrix4().compose(
    new THREE.Vector3((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
    quat,
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(mat4);
  parts.add(mat, geo);
}

function addGridWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, w, cols = 4, rows = 3, frameMat = 'frameWhite') {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', w + 0.024, h + 0.024, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', w - 0.016, h - 0.016, 0.038, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);

  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  for (let c = 1; c < cols; c++) {
    const off = ((c / cols) - 0.5) * w;
    parts.addBox(frameMat, 0.014, h, 0.044, cx + nx * 0.015 + tx * off, cy, cz + nz * 0.015 + tz * off, 0, rotY, 0);
  }
  for (let r = 1; r < rows; r++) {
    const ry = yBot + (r / rows) * h;
    parts.addBox(frameMat, w, 0.014, 0.044, cx + nx * 0.015, ry, cz + nz * 0.015, 0, rotY, 0);
  }
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, w = 0.22, h = 0.25, frameMat = 'louverGreen') {
  const cy = floorY + h * 0.5;
  parts.addBox(frameMat, w + 0.028, h + 0.02, 0.038, cx + nx * 0.01, cy + 0.01, cz + nz * 0.01, 0, rotY, 0);
  parts.addBox('glassDark', w * 0.86, h * 0.9, 0.042, cx + nx * 0.014, cy, cz + nz * 0.014, 0, rotY, 0);
  parts.addBox(frameMat, 0.016, h, 0.046, cx + nx * 0.018, cy, cz + nz * 0.018, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of IE-ME Building (osm-way-183168114).
 * - Preserves exact 2D OSM U-shaped footprint (North wing, South wing, & central link)
 * - Grounded across the N-to-S terrain slope (~2.1 m drop from Magsaysay Ave to SW service road)
 * - North facade (Magsaysay Ave): ochre-framed 2-story curtain grid, AC balcony rail, & teal V-columns on concrete pedestals
 * - East & SE wing (F. Agoncillo St): light-gray North wing, dark-green louvered courtyard screen, & cyan-blue South wing
 * - West & SW wing: cream/beige gable facade with multi-pane windows & SW vertical slatted sun-screen
 */
export function buildIEMEBuilding(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = 0.48; // Anchored to mid-slope; SW base shows grounded plinth, N pedestals sit on uphill lawn
  const wallH = 0.78;  // ~7.8m (2 tall engineering lab/lecture stories @ 0.39/floor)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 2-story light-gray/off-white concrete core
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallGray', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Deep overhanging corrugated metal roof & dark soffit
  const eaveOuter = offsetRing(outer, 0.14);
  const roofInner = offsetRing(outer, 0.09);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.012, topY + 0.014));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.014, topY + 0.056));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY + 0.056, topY + 0.092));

  // 3. Cyan-blue SE wing cladding (z = -35.31..-33.09, x = 29.45..32.16)
  const cyanW = 2.74;
  const cyanD = 2.25;
  const cyanCx = 30.80;
  const cyanCz = -34.20;
  parts.add('wallCyan', (() => {
    const g = new THREE.BoxGeometry(cyanW, wallH - 0.02, cyanD);
    g.translate(cyanCx, floorY + (wallH - 0.02) * 0.5, cyanCz);
    return g;
  })());
  // Horizontal white concrete ledge between 1F & 2F on cyan wing
  parts.addBox('concreteTrim', cyanW + 0.06, 0.036, cyanD + 0.06, cyanCx, floorY + 0.42, cyanCz, 0, 0, 0);

  // 4. East-side dark-green louvered courtyard screen (bridging z = -36.09..-35.31 at x = 32.16)
  const screenX = 32.14;
  const screenZ = -35.70;
  const screenLen = 0.82;
  parts.addGroundedBox('plinth', 0.08, subBotY, floorY, screenLen, screenX, screenZ, 0);
  parts.addBox('louverGreen', 0.06, wallH, 0.04, screenX, floorY + wallH * 0.5, screenZ - screenLen * 0.46, 0, 0, 0);
  parts.addBox('louverGreen', 0.06, wallH, 0.04, screenX, floorY + wallH * 0.5, screenZ + screenLen * 0.46, 0, 0, 0);
  for (let l = 0; l < 9; l++) {
    const ly = floorY + 0.08 + (l / 8) * (wallH - 0.14);
    parts.addBox('louverGreen', 0.045, 0.018, screenLen, screenX + 0.01, ly, screenZ, 0, 0, 0);
  }

  // 5. Perimeter facade detailing per OSM edge
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // A. North facade along Magsaysay Ave (Edge 0: len ~4.04, nz < -0.8)
    if (len > 3.5 && nz < -0.8) {
      // Golden-ochre recessed frame surround
      const frameW = len - 0.48;
      const frameH = 0.56;
      const frameY = floorY + 0.34;
      parts.addBox('ochreTrim', frameW + 0.10, frameH + 0.08, 0.045, midX + nx * 0.01, frameY, midZ + nz * 0.01, 0, rotY, 0);

      // 2-story curtain window grid inside ochre frame (3 wide bays)
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const t = 0.18 + (bIdx / 2) * 0.64;
        const wx = ax + dx * t;
        const wz = az + dz * t;
        addGridWindow(parts, wx, wz, nx, nz, rotY, floorY + 0.10, floorY + 0.58, 1.02, 5, 4, 'frameWhite');
      }

      // 4 pairs of teal V-columns on tapered concrete pedestals
      const colCount = 4;
      for (let c = 0; c < colCount; c++) {
        const t = 0.10 + (c / (colCount - 1)) * 0.80;
        const px = ax + dx * t + nx * 0.16;
        const pz = az + dz * t + nz * 0.16;
        const demY = getElevation(px, pz);
        const pedTop = Math.max(demY + 0.13, floorY + 0.08);
        parts.addGroundedBox('concreteTrim', 0.10, demY - 0.22, pedTop, 0.10, px, pz, rotY);

        const roofAttachY = topY + 0.01;
        const spread = 0.13;
        const tx = (dx / len) * spread;
        const tz = (dz / len) * spread;
        // Center vertical-ish strut + left & right V-arms supporting the overhanging eave
        addStrut(parts, 'tealSteel', px, pedTop, pz, px + nx * 0.04, roofAttachY, pz + nz * 0.04, 0.012);
        addStrut(parts, 'tealSteel', px, pedTop, pz, px - tx + nx * 0.06, roofAttachY, pz - tz + nz * 0.06, 0.012);
        addStrut(parts, 'tealSteel', px, pedTop, pz, px + tx + nx * 0.06, roofAttachY, pz + tz + nz * 0.06, 0.012);
      }

      // Ground-floor AC ledge & railing bar
      parts.addBox('concreteTrim', frameW + 0.06, 0.025, 0.08, midX + nx * 0.04, floorY + 0.09, midZ + nz * 0.04, 0, rotY, 0);
    }

    // B. North-East wing North facade (Edge 6: len ~2.44, nz < -0.8)
    else if (len > 2.0 && len < 3.0 && nz < -0.8) {
      addGridWindow(parts, midX - 0.55, midZ, nx, nz, rotY, floorY + 0.16, floorY + 0.34, 0.65, 3, 2, 'frameWhite');
      addGridWindow(parts, midX + 0.55, midZ, nx, nz, rotY, floorY + 0.16, floorY + 0.34, 0.65, 3, 2, 'frameWhite');
      addGridWindow(parts, midX - 0.55, midZ, nx, nz, rotY, floorY + 0.46, floorY + 0.66, 0.65, 3, 2, 'frameWhite');
      addGridWindow(parts, midX + 0.55, midZ, nx, nz, rotY, floorY + 0.46, floorY + 0.66, 0.65, 3, 2, 'frameWhite');
      // 2 teal V-columns continuing along NE North facade
      for (const t of [0.28, 0.72]) {
        const px = ax + dx * t + nx * 0.15;
        const pz = az + dz * t + nz * 0.15;
        const demY = getElevation(px, pz);
        const pedTop = Math.max(demY + 0.12, floorY + 0.08);
        parts.addGroundedBox('concreteTrim', 0.09, demY - 0.22, pedTop, 0.09, px, pz, rotY);
        addStrut(parts, 'tealSteel', px, pedTop, pz, px + (dx / len) * 0.11 + nx * 0.05, topY + 0.01, pz + (dz / len) * 0.11 + nz * 0.05, 0.011);
        addStrut(parts, 'tealSteel', px, pedTop, pz, px - (dx / len) * 0.11 + nx * 0.05, topY + 0.01, pz - (dz / len) * 0.11 + nz * 0.05, 0.011);
      }
    }

    // C. West facade along Magsaysay Ave / SW approach (Edge 17: len ~5.12, nx < -0.8)
    else if (len > 4.5 && nx < -0.8) {
      // Cream stucco overlay on West end
      parts.addBox('wallCream', len - 0.08, wallH - 0.04, 0.024, midX + nx * 0.008, floorY + wallH * 0.5, midZ + nz * 0.008, 0, rotY, 0);

      // North-West bay (2 large gridded windows + small utility windows)
      addGridWindow(parts, ax + dx * 0.76, az + dz * 0.76, nx, nz, rotY, floorY + 0.44, floorY + 0.66, 0.72, 4, 3, 'frameWhite');
      addGridWindow(parts, ax + dx * 0.76, az + dz * 0.76, nx, nz, rotY, floorY + 0.14, floorY + 0.34, 0.72, 4, 3, 'frameWhite');
      addDoorBay(parts, ax + dx * 0.86, az + dz * 0.86, nx, nz, rotY, floorY, 0.20, 0.24, 'louverGreen');

      // South-West bay with vertical slatted sun-screen on 2F & gridded window below (seen in 06_sw_service_h35)
      const swX = ax + dx * 0.22;
      const swZ = az + dz * 0.22;
      addGridWindow(parts, swX, swZ, nx, nz, rotY, floorY + 0.10, floorY + 0.32, 0.85, 5, 3, 'frameWhite');
      parts.addBox('frameDark', 0.92, 0.26, 0.04, swX + nx * 0.02, floorY + 0.54, swZ + nz * 0.02, 0, rotY, 0);
      for (let s = 0; s < 11; s++) {
        const off = ((s / 10) - 0.5) * 0.84;
        parts.addBox('concreteTrim', 0.016, 0.26, 0.06, swX + nx * 0.035 + (dx / len) * off, floorY + 0.54, swZ + nz * 0.035 + (dz / len) * off, 0, rotY, 0);
      }

      // Grounded SW stepped concrete retaining wall along low terrain
      const swRetX = ax + dx * 0.14 + nx * 0.18;
      const swRetZ = az + dz * 0.14 + nz * 0.18;
      parts.addGroundedBox('concreteTrim', 1.15, subBotY, floorY + 0.04, 0.14, swRetX, swRetZ, rotY);
    }

    // D. East facade of North wing (Edge 7: len ~2.12, nx > 0.8, z = -38.21..-36.09)
    else if (len > 1.8 && len < 2.2 && nx > 0.8) {
      // Concrete sun-hood above 2F windows
      parts.addBox('concreteTrim', len + 0.04, 0.032, 0.09, midX + nx * 0.04, floorY + 0.68, midZ + nz * 0.04, 0, rotY, 0);
      // 2F & 1F wide gridded windows (seen in 02_e_f_agoncillo_street_h270)
      for (const t of [0.28, 0.72]) {
        const wx = ax + dx * t, wz = az + dz * t;
        addGridWindow(parts, wx, wz, nx, nz, rotY, floorY + 0.44, floorY + 0.65, 0.74, 5, 3, 'frameWhite');
        addGridWindow(parts, wx, wz, nx, nz, rotY, floorY + 0.12, floorY + 0.32, 0.74, 5, 3, 'frameWhite');
      }
    }

    // E. East facade of Cyan South wing (Edge 15: len ~2.22, nx > 0.8, z = -35.31..-33.09)
    else if (len > 2.15 && nx > 0.8) {
      // 2F strip awning windows on cyan wall (seen in 03_se_f_agoncillo_street_h293)
      addGridWindow(parts, ax + dx * 0.28, az + dz * 0.28, nx + 0.02, nz, rotY, floorY + 0.49, floorY + 0.61, 0.56, 3, 2, 'frameWhite');
      addGridWindow(parts, ax + dx * 0.74, az + dz * 0.74, nx + 0.02, nz, rotY, floorY + 0.49, floorY + 0.61, 0.56, 3, 2, 'frameWhite');
      // Ground-floor recessed service/garage bay with brown louvered doors
      addDoorBay(parts, ax + dx * 0.72, az + dz * 0.72, nx + 0.02, nz, rotY, floorY, 0.48, 0.30, 'doorBrown');
    }

    // F. South facade (Edge 16: len ~7.77, nz > 0.8)
    else if (len > 7.0 && nz > 0.8) {
      for (let j = 0; j < 6; j++) {
        const t = 0.10 + (j / 5) * 0.80;
        const wx = ax + dx * t, wz = az + dz * t;
        const nBoost = wx > 29.4 ? 0.02 : 0;
        addGridWindow(parts, wx, wz, nx, nz + nBoost, rotY, floorY + 0.46, floorY + 0.64, 0.66, 4, 2, 'frameWhite');
        addGridWindow(parts, wx, wz, nx, nz + nBoost, rotY, floorY + 0.14, floorY + 0.32, 0.66, 4, 2, 'frameWhite');
      }
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x86847d, roughness: 0.92, flatShading: true }),
    wallGray: new THREE.MeshStandardMaterial({ color: 0xe2e4e0, roughness: 0.86, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xdfd3b4, roughness: 0.86, flatShading: true }),
    wallCyan: new THREE.MeshStandardMaterial({ color: 0x1c8ab6, roughness: 0.82, flatShading: true }),
    ochreTrim: new THREE.MeshStandardMaterial({ color: 0xc8953a, roughness: 0.8, flatShading: true }),
    tealSteel: new THREE.MeshStandardMaterial({ color: 0x387886, roughness: 0.65, metalness: 0.25, flatShading: true }),
    louverGreen: new THREE.MeshStandardMaterial({ color: 0x3b4d44, roughness: 0.78, metalness: 0.18, flatShading: true }),
    doorBrown: new THREE.MeshStandardMaterial({ color: 0x6b5643, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xedece6, roughness: 0.84, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0xb6bcc2, roughness: 0.7, metalness: 0.18, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x232a31, roughness: 0.76, flatShading: true }),
    frameWhite: new THREE.MeshStandardMaterial({ color: 0xf2f3ef, roughness: 0.72, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d3442, roughness: 0.34, metalness: 0.24, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'ieme-building', mats);

  // 6. Crisp 3D fascia signage on North (Magsaysay Ave) & East (F. Agoncillo St)
  const northSign = makeFacadeSign('IE-ME BUILDING', 1.65, 0.085, {
    bgColor: '#263238',
    color: '#ffffff',
    fontScale: 0.92
  });
  if (northSign) {
    northSign.position.set(26.38, topY + 0.036, -38.33);
    northSign.rotation.y = Math.PI;
    group.add(northSign);
  }

  const eastSign = makeFacadeSign('IE-ME BUILDING', 1.25, 0.075, {
    bgColor: '#263238',
    color: '#ffffff',
    fontScale: 0.9
  });
  if (eastSign) {
    eastSign.position.set(32.39, topY + 0.036, -37.15);
    eastSign.rotation.y = Math.PI / 2;
    group.add(eastSign);
  }

  optimizeStaticGroup(group);
  return group;
}
