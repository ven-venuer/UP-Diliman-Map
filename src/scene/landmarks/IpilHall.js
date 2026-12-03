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
    const scale = dist / Math.max(0.5, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.028, h - 0.028, 0.036, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = ((m / (mullions + 1)) - 0.5) * (bayW - 0.028);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.02, 0.042, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.24, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.036, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', 0.016, doorH - 0.01, 0.046, cx + nx * 0.015, cy, cz + nz * 0.015, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of Ipil Residence Hall (osm-way-40622884).
 * - Preserves exact 19-vertex OSM footprint (South wing, central spine, North wing)
 * - 2-story cream concrete dormitory (~6.6m) with UP-maroon horizontal spandrel & base bands
 * - Overhanging flat concrete roof eaves with recessed dark soffits & rooftop water tank
 * - South central entrance pavilion with ground-floor lobby, 2nd-floor brise-soleil louvers, & taller stairwell tower
 * - East-facing North wing end entrance with projecting maroon canopy hood
 * - Grounded entrance steps, walkway, hedges, & freestanding "IPIL" lawn sign
 */
export function buildIpilHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;
  const wallH = 0.66; // 2 stories * 0.33 (~6.6m)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 2-story cream concrete footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging perimeter flat roof eaves & cap
  const eaveOuter = offsetRing(outer, 0.065);
  const roofInner = offsetRing(outer, 0.025);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.008, topY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.048));
  parts.add('roofCap', makeExtrudedRingGeo(roofInner, holes, topY + 0.048, topY + 0.068));

  // 3. Central entrance stairwell tower (right side of South entrance, x: 16.59..17.21, z: -42.24..-41.82)
  const towerW = 0.62;
  const towerD = 0.44;
  const towerCx = 16.90;
  const towerCz = -42.03;
  const towerH = 0.74;
  const towerTopY = floorY + towerH;
  parts.addGroundedBox('plinth', towerW, subBotY, floorY, towerD, towerCx, towerCz);
  parts.addBox('wallCream', towerW, towerH, towerD, towerCx, floorY + towerH * 0.5, towerCz);
  parts.addBox('concreteTrim', towerW + 0.06, 0.038, towerD + 0.06, towerCx, towerTopY + 0.019, towerCz);

  // 4. Central entrance 2-story brise-soleil & lobby (left side, x: 15.81..16.59, z: -42.24..-41.82)
  const porchW = 0.78;
  const porchCx = 16.20;
  const porchFrontZ = -41.82;
  // Recessed dark lobby & 2nd-floor gallery backing on South face
  parts.addBox('frameDark', porchW - 0.08, 0.25, 0.04, porchCx, floorY + 0.125, porchFrontZ + 0.005);
  parts.addBox('glassDark', porchW - 0.12, 0.23, 0.044, porchCx, floorY + 0.12, porchFrontZ + 0.009);
  parts.addBox('eaveDark', porchW - 0.08, 0.27, 0.04, porchCx, floorY + 0.48, porchFrontZ + 0.005);
  // Horizontal canopy slab at 1st-floor ceiling
  parts.addBox('concreteTrim', porchW + 0.06, 0.036, 0.24, porchCx, floorY + 0.305, porchFrontZ + 0.08);
  // Slender vertical columns & mullions
  for (const dxCol of [-0.36, -0.12, 0.12, 0.36]) {
    parts.addBox('concreteTrim', 0.024, 0.62, 0.028, porchCx + dxCol, floorY + 0.31, porchFrontZ + 0.025);
  }
  // 6 horizontal brise-soleil sun-breaker louvers on 2nd floor
  for (let l = 0; l < 6; l++) {
    const ly = floorY + 0.36 + l * 0.046;
    parts.addBox('concreteTrim', porchW - 0.04, 0.016, 0.06, porchCx, ly, porchFrontZ + 0.035);
  }

  // Grounded entrance steps & front concrete walkway
  const stepBaseY = getElevation(porchCx, porchFrontZ + 0.25);
  parts.addGroundedBox('plinth', porchW + 0.08, subBotY, floorY - 0.02, 0.24, porchCx, porchFrontZ + 0.12);
  parts.addGroundedBox('concreteTrim', porchW + 0.04, stepBaseY - 0.1, floorY - 0.055, 0.14, porchCx, porchFrontZ + 0.28);
  for (let s = 0; s < 4; s++) {
    const wz = porchFrontZ + 0.48 + s * 0.34;
    const wy = getElevation(porchCx, wz);
    parts.addBox('walkway', 0.32, 0.03, 0.36, porchCx, wy + 0.012, wz);
  }

  // 5. Perimeter maroon bands & recessed 3D window bays
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len, nz = -dx / len;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);

    // Skip the central entrance pavilion front/side edges
    const isEntrancePavilion = midX > 15.75 && midX < 17.25 && midZ > -42.3;
    if (isEntrancePavilion) continue;

    // North wing East end wall (visible from G. Apacible St.)
    if (nx > 0.8 && midX > 20.9 && midZ < -46.5) {
      addDoorBay(parts, midX, midZ, nx, nz, rotY, floorY, 0.24, 0.24);
      parts.addBox('maroonBand', 0.72, 0.095, 0.13, midX + nx * 0.06, floorY + 0.32, midZ + nz * 0.06, 0, rotY, 0);
      addWindowBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.43, floorY + 0.59, 0.26, 1);
      continue;
    }

    // Long residential facades (North, South, and inner courtyard wings)
    if (len >= 1.7) {
      // UP-maroon base band & mid-floor spandrel band
      parts.addBox('maroonBand', len - 0.02, 0.08, 0.02, midX + nx * 0.008, floorY + 0.04, midZ + nz * 0.008, 0, rotY, 0);
      parts.addBox('maroonBand', len + 0.01, 0.105, 0.032, midX + nx * 0.014, floorY + 0.335, midZ + nz * 0.014, 0, rotY, 0);

      const bays = Math.max(2, Math.round(len / 0.62));
      const bayW = Math.min(0.42, (len / bays) * 0.66);
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.11, floorY + 0.26, bayW, 2);
        addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.42, floorY + 0.59, bayW, 2);
      }
    }
  }

  // 6. Rooftop blue cylindrical water tank (visible left of central entrance)
  parts.addBox('frameDark', 0.18, 0.06, 0.18, 15.45, topY + 0.09, -43.35);
  parts.addCylinder('waterTankBlue', 0.11, 0.11, 0.18, 10, 15.45, topY + 0.21, -43.35);

  // 7. Low green hedges flanking the South entrance
  for (const [hx, hz, hw] of [[15.32, -42.55, 0.55], [16.92, -41.68, 0.52]]) {
    const hy = getElevation(hx, hz);
    parts.addGroundedBox('hedgeGreen', hw, hy - 0.05, hy + 0.11, 0.18, hx, hz);
  }

  // 8. Freestanding "IPIL" lawn sign posts
  const signX = 14.85;
  const signZ = -42.15;
  const signGroundY = getElevation(signX, signZ);
  parts.addBox('frameDark', 0.022, 0.12, 0.022, signX - 0.18, signGroundY + 0.06, signZ);
  parts.addBox('frameDark', 0.022, 0.12, 0.022, signX + 0.18, signGroundY + 0.06, signZ);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8d887f, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.82, flatShading: true }),
    maroonBand: new THREE.MeshStandardMaterial({ color: 0x6f322f, roughness: 0.84, flatShading: true }),
    roofCap: new THREE.MeshStandardMaterial({ color: 0xb6bcc0, roughness: 0.76, metalness: 0.1, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x24292e, roughness: 0.8, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d313d, roughness: 0.36, metalness: 0.2, flatShading: true }),
    walkway: new THREE.MeshStandardMaterial({ color: 0xc8c3b8, roughness: 0.9, flatShading: true }),
    hedgeGreen: new THREE.MeshStandardMaterial({ color: 0x3b5e2b, roughness: 0.92, flatShading: true }),
    waterTankBlue: new THREE.MeshStandardMaterial({ color: 0x1e60a8, roughness: 0.55, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'ipil-hall', mats);

  const ipilSign = makeFacadeSign('I P I L', 0.50, 0.12, {
    color: '#f5f2eb',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    fontWeight: '700',
    fontScale: 0.95
  });
  if (ipilSign) {
    ipilSign.position.set(signX, signGroundY + 0.11, signZ + 0.015);
    group.add(ipilSign);
  }

  optimizeStaticGroup(group);
  return group;
}
