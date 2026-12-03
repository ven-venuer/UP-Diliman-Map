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
    bx /= bl; bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addCasementBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, cols = 3, rows = 2, withHood = false) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.006, cy, cz + nz * 0.006, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.024, h - 0.024, 0.036, cx + nx * 0.01, cy, cz + nz * 0.01, 0, rotY, 0);
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  for (let c = 1; c < cols; c++) {
    const off = ((c / cols) - 0.5) * (bayW - 0.024);
    parts.addBox('mullionLight', 0.012, h - 0.018, 0.042, cx + nx * 0.013 + tx * off, cy, cz + nz * 0.013 + tz * off, 0, rotY, 0);
  }
  for (let r = 1; r < rows; r++) {
    const ry = yBot + (r / rows) * h;
    parts.addBox('mullionLight', bayW - 0.016, 0.011, 0.042, cx + nx * 0.013, ry, cz + nz * 0.013, 0, rotY, 0);
  }
  if (withHood) {
    parts.addBox('eaveGreenDark', bayW + 0.04, 0.018, 0.065, cx + nx * 0.034, yTop + 0.014, cz + nz * 0.034, 0, rotY, 0);
  }
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.22, doorH = 0.24, grille = false) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.038, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.042, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  if (grille) {
    for (const off of [-0.07, -0.024, 0.024, 0.07]) {
      parts.addBox('frameDark', 0.011, doorH - 0.01, 0.048, cx + nx * 0.018 + tx * off, cy, cz + nz * 0.018 + tz * off, 0, rotY, 0);
    }
    for (const gy of [floorY + 0.08, floorY + 0.16]) {
      parts.addBox('frameDark', doorW - 0.01, 0.011, 0.048, cx + nx * 0.018, gy, cz + nz * 0.018, 0, rotY, 0);
    }
  } else {
    parts.addBox('mullionLight', 0.016, doorH - 0.01, 0.048, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  }
}

/**
 * 1:1 low-poly model of Albert Hall (osm-way-149993730).
 * - Preserves exact 10-vertex OSM footprint (long E-W 1-story wings, North tall glass pavilion, SE deeper wing)
 * - Signature cream concrete walls with UP maroon lower dado/plinth band and dark green-gray overhanging fascia
 * - North Lakandula St. projecting pavilion with tall gridded steel-casement window wall
 * - South-West L-corner covered entrance porch / porte-cochere & West Emilio Jacinto St. grilled gate steps
 */
export function buildAlbertHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.38;
  const floorY = maxY + 0.025;
  const wallH = 0.36; // ~3.6m 1-story height
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded UP maroon plinth/dado band & cream 1-story core
  parts.add('maroonBase', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.095));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY + 0.095, topY));

  // 2. Overhanging eaves (cream soffit + dark green-gray fascia) & low-pitched metal roof
  const eaveOuter = offsetRing(outer, 0.075);
  const roofInner = offsetRing(outer, 0.02);
  parts.add('wallCream', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.015, topY - 0.002));
  parts.add('eaveGreenDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.002, topY + 0.042));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY + 0.042, topY + 0.078));

  // 3. North Projecting Pavilion (x: -60.14..-58.55, z: 13.35..14.04) — taller hall with gridded glass wall
  const pavCx = -59.35;
  const pavCz = 13.73;
  const pavW = 1.60;
  const pavD = 0.78;
  const pavH = 0.50;
  const pavTopY = floorY + pavH;
  parts.addGroundedBox('maroonBase', pavW + 0.02, subBotY, floorY + 0.095, pavD + 0.02, pavCx, pavCz, 0);
  parts.addBox('wallCream', pavW, pavH - 0.095, pavD, pavCx, floorY + 0.095 + (pavH - 0.095) * 0.5, pavCz, 0, 0, 0);
  parts.addBox('wallCream', pavW + 0.24, 0.014, pavD + 0.26, pavCx, pavTopY - 0.006, pavCz - 0.03, 0, 0, 0);
  parts.addBox('eaveGreenDark', pavW + 0.26, 0.044, pavD + 0.28, pavCx, pavTopY + 0.022, pavCz - 0.03, 0, 0, 0);
  parts.addBox('roofMetal', pavW + 0.14, 0.042, pavD + 0.16, pavCx, pavTopY + 0.064, pavCz - 0.02, 0, 0, 0);
  // Tall gridded glass window wall on North face
  addCasementBay(parts, pavCx, pavCz - pavD * 0.5, 0, -1, Math.PI, floorY + 0.11, floorY + 0.45, 1.38, 7, 4, false);

  // 4. South-East Wing slightly taller pitched roof cap (x: -59.06..-55.00, z: 14.01..16.98)
  const seCx = -57.03;
  const seCz = 15.50;
  parts.addBox('roofMetal', 3.92, 0.055, 2.82, seCx, topY + 0.10, seCz, 0, 0, 0);
  parts.addBox('roofMetal', 3.65, 0.045, 1.65, seCx, topY + 0.145, seCz, 0, 0, 0);

  // 5. South-West L-Corner Covered Entrance Porch / Porte-Cochere (x: -60.35..-59.06, z: 15.31..16.25)
  const porchCx = -59.70;
  const porchCz = 15.78;
  const porchW = 1.28;
  const porchD = 0.94;
  parts.addGroundedBox('plinthGray', porchW, subBotY, floorY - 0.015, porchD, porchCx, porchCz, 0);
  parts.addBox('wallCream', porchW + 0.14, 0.014, porchD + 0.14, porchCx, floorY + 0.305, porchCz, 0, 0, 0);
  parts.addBox('eaveGreenDark', porchW + 0.16, 0.042, porchD + 0.16, porchCx, floorY + 0.332, porchCz, 0, 0, 0);
  parts.addBox('roofMetal', porchW + 0.06, 0.025, porchD + 0.06, porchCx, floorY + 0.364, porchCz, 0, 0, 0);
  for (const [px, pz] of [
    [porchCx - porchW * 0.46, porchCz + porchD * 0.44],
    [porchCx, porchCz + porchD * 0.44],
    [porchCx - porchW * 0.46, porchCz]
  ]) {
    parts.addBox('wallCream', 0.036, 0.32, 0.036, px, floorY + 0.145, pz, 0, 0, 0);
  }
  // Entrance double doors inside porch
  addDoorBay(parts, porchCx + 0.08, 15.31, 0, 1, 0, floorY, 0.30, 0.25, false);

  // 6. Perimeter facade bays, pilasters, covered NE corridor, & West Emilio Jacinto steps
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    if (len > 4.0 && nz < -0.8) {
      // North West-wing facade (Lakandula St.) — 5 bays with cream pilasters & casement windows
      const bays = 5;
      for (let j = 0; j <= bays; j++) {
        const t = j / bays;
        parts.addBox('wallCream', 0.048, wallH, 0.048, ax + dx * t + nx * 0.015, floorY + wallH * 0.5, az + dz * t + nz * 0.015, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addCasementBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.14, floorY + 0.31, 0.62, 4, 2, false);
      }
    } else if (len > 3.0 && len < 4.0 && nz < -0.8) {
      // North East-wing facade (Lakandula St.) — covered corridor colonnade
      const cols = 4;
      for (let c = 0; c <= cols; c++) {
        const t = 0.06 + (c / cols) * 0.88;
        parts.addBox('wallCream', 0.042, wallH, 0.042, ax + dx * t + nx * 0.06, floorY + wallH * 0.5, az + dz * t + nz * 0.06, 0, rotY, 0);
      }
      for (let j = 0; j < cols; j++) {
        const t = (j + 0.5) / cols;
        addCasementBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.13, floorY + 0.29, 0.52, 3, 2, false);
      }
    } else if (len > 1.2 && len < 1.6 && nx < -0.8) {
      // West end facade (Emilio Jacinto St.) — solid cream wall + south grilled gate & steps
      const gateT = 0.78;
      const gx = ax + dx * gateT;
      const gz = az + dz * gateT;
      addDoorBay(parts, gx, gz, nx, nz, rotY, floorY, 0.28, 0.26, true);
      // Concrete steps with maroon cheek walls descending West
      for (let s = 0; s < 3; s++) {
        const sx = gx + nx * (0.09 + s * 0.08);
        const sy = floorY - 0.04 - s * 0.055;
        parts.addGroundedBox('plinthGray', 0.34, subBotY, sy, 0.09, sx, gz, rotY);
      }
      parts.addGroundedBox('maroonBase', 0.04, subBotY, floorY + 0.04, 0.32, gx + nx * 0.16, gz - 0.19, rotY);
      parts.addGroundedBox('maroonBase', 0.04, subBotY, floorY + 0.04, 0.32, gx + nx * 0.16, gz + 0.19, rotY);
    } else if (len > 4.5 && nz > 0.8) {
      // South West-wing facade (skipping covered porch overlap near x = -59.06..-60.35)
      const bays = 6;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t, pz = az + dz * t;
        if (px > -60.35) continue;
        parts.addBox('wallCream', 0.046, wallH, 0.046, ax + dx * (j / bays) + nx * 0.015, floorY + wallH * 0.5, az + dz * (j / bays) + nz * 0.015, 0, rotY, 0);
        addCasementBay(parts, px, pz, nx, nz, rotY, floorY + 0.13, floorY + 0.30, 0.62, 4, 2, true);
      }
    } else if (len > 3.5 && nz > 0.8) {
      // South East-wing facade
      const bays = 4;
      for (let j = 0; j <= bays; j++) {
        const t = j / bays;
        parts.addBox('wallCream', 0.046, wallH, 0.046, ax + dx * t + nx * 0.015, floorY + wallH * 0.5, az + dz * t + nz * 0.015, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addCasementBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.13, floorY + 0.30, 0.64, 4, 2, true);
      }
    } else if (len > 1.5 && len < 3.2) {
      // East end & SE-wing West-facing wall
      const bays = Math.max(2, Math.round(len / 0.95));
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t, pz = az + dz * t;
        if (nx < -0.8 && pz < 16.25) continue; // inside covered porch
        addCasementBay(parts, px, pz, nx, nz, rotY, floorY + 0.13, floorY + 0.30, 0.52, 3, 2, true);
      }
    }
  }

  const mats = {
    maroonBase: new THREE.MeshStandardMaterial({ color: 0x6b1d20, roughness: 0.86, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xece2cc, roughness: 0.85, flatShading: true }),
    plinthGray: new THREE.MeshStandardMaterial({ color: 0x999286, roughness: 0.9, flatShading: true }),
    eaveGreenDark: new THREE.MeshStandardMaterial({ color: 0x243429, roughness: 0.85, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x67726b, roughness: 0.72, metalness: 0.14, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.78, flatShading: true }),
    mullionLight: new THREE.MeshStandardMaterial({ color: 0xd9d6ce, roughness: 0.76, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3440, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'albert-hall', mats);

  // Crisp facade signage on North Lakandula pavilion & South entrance porch
  if (typeof document !== 'undefined') {
    const northSign = makeFacadeSign('ALBERT HALL', 1.15, 0.08, {
      color: '#f5efe2',
      bgColor: '#243429',
      fontWeight: '700'
    });
    if (northSign) {
      northSign.position.set(pavCx, pavTopY + 0.022, pavCz - pavD * 0.5 - 0.185);
      northSign.rotation.y = Math.PI;
      group.add(northSign);
    }

    const southSign = makeFacadeSign('ALBERT HALL', 0.95, 0.075, {
      color: '#f5efe2',
      bgColor: '#243429',
      fontWeight: '700'
    });
    if (southSign) {
      southSign.position.set(porchCx, floorY + 0.332, porchCz + porchD * 0.5 + 0.085);
      group.add(southSign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
