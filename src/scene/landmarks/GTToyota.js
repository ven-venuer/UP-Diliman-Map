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
    const d1x = cx - px;
    const d1z = cz - pz;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx;
    const d2z = nz - cz;
    const l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = d1z / l1;
    const n1z = -d1x / l1;
    const n2x = d2z / l2;
    const n2z = -d2x / l2;
    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const dot = Math.max(0.45, bx * n1x + bz * n1z);
    const scale = dist / dot;
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addRibbonWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, width, bays = 4) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const tx = nz;
  const tz = -nx;
  parts.addBox('frameDark', width + 0.03, h + 0.025, 0.045, cx + nx * 0.006, cy, cz + nz * 0.006, 0, rotY, 0);
  parts.addBox('glassSlate', width - 0.02, h - 0.025, 0.05, cx + nx * 0.01, cy, cz + nz * 0.01, 0, rotY, 0);
  for (let i = 1; i < bays; i++) {
    const u = (i / bays - 0.5) * width;
    parts.addBox('frameDark', 0.018, h - 0.01, 0.056, cx + tx * u + nx * 0.014, cy, cz + tz * u + nz * 0.014, 0, rotY, 0);
  }
  parts.addBox('wallTrim', width + 0.05, 0.02, 0.065, cx + nx * 0.024, yBot - 0.01, cz + nz * 0.024, 0, rotY, 0);
  parts.addBox('wallTrim', width + 0.05, 0.02, 0.065, cx + nx * 0.024, yTop + 0.01, cz + nz * 0.024, 0, rotY, 0);
}

/**
 * Bespoke 1:1 low-poly model of GT-Toyota Asian Center (osm-way-97654139).
 * Modeled from Magsaysay Ave., Katipunan Ave., and C. Arellano St. Street View references:
 * - 2-story modern light-gray concrete pavilion on exact OSM footprint (~28.4m x 41.5m)
 * - Signature cantilevered flat roof slab with open NE/E pergola trellis beams
 * - North facade (Magsaysay Ave.): long 2F ribbon window, projecting 1F NE vestibule box,
 *   recessed 1F curtain wall, and architectural panel grid
 * - East facade (driveway/Auditorium): continuous 2F ribbon glazing, 1F colonnade pillars,
 *   and vertical SE corner shadow slot
 * - West facade (parking lot): recessed 2F window bands and 1F glazed gallery with canopy
 * - South facade (C. Arellano St.): vertical SW stairwell slot and SE service doorway/canopy
 */
export function buildGTToyota(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;
  const wallH = 0.94; // ~9.4m 2-story modern institutional building + parapet
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 2-story concrete massing on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.02));
  parts.add('wallPanel', makeExtrudedRingGeo(outer, holes, floorY + 0.01, topY - 0.02));
  parts.add('roofDeck', makeExtrudedRingGeo(outer, holes, topY - 0.02, topY + 0.03));

  // Compute footprint bounds for crisp roof overhang & pergola placement
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  // 2. Signature overhanging flat roof slab + dark eave soffit
  const eaveOuter = offsetRing(outer, 0.08);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.005, topY + 0.015));
  parts.add('wallTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.015, topY + 0.068));

  // Cantilevered NE corner roof wing & East pergola overhang (visible in 01_n & 02_ne)
  const roofMidY = topY + 0.042;
  // North-East cantilevered roof blade with open clerestory slot underneath
  parts.addBox('wallTrim', 0.72, 0.048, 0.34, maxX + 0.14, roofMidY + 0.035, minZ - 0.04, 0, 0, 0);
  // Outer East pergola fascia beam running along the East facade overhang
  parts.addBox('wallTrim', 0.06, 0.052, spanZ + 0.16, maxX + 0.24, roofMidY + 0.015, cz, 0, 0, 0);
  // Transverse pergola trellis beams spanning from main roof edge to East fascia beam
  const pergolaCount = 12;
  for (let i = 0; i <= pergolaCount; i++) {
    const pz = minZ - 0.04 + (i / pergolaCount) * (spanZ + 0.04);
    parts.addBox('wallTrim', 0.26, 0.044, 0.036, maxX + 0.11, roofMidY + 0.015, pz, 0, 0, 0);
  }

  // Subtle architectural horizontal mid-floor spandrel band & parapet trim
  const midY = floorY + 0.45;
  const win2Bot = floorY + 0.54;
  const win2Top = floorY + 0.75;

  // 3. Facade openings & architectural articulation per edge
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const edgeMidX = (ax + bx) * 0.5;
    const edgeMidZ = (az + bz) * 0.5;

    // Horizontal mid-floor concrete band
    parts.addBox('wallTrim', len + 0.04, 0.035, 0.03, edgeMidX + nx * 0.01, midY, edgeMidZ + nz * 0.01, 0, rotY, 0);

    // Subtle vertical panel seam ribs
    const seamCount = Math.max(2, Math.round(len / 0.72));
    for (let s = 1; s < seamCount; s++) {
      const t = s / seamCount;
      parts.addBox('panelSeam', 0.016, wallH - 0.06, 0.018, ax + dx * t + nx * 0.005, floorY + wallH * 0.5, az + dz * t + nz * 0.005, 0, rotY, 0);
    }

    if (nz < -0.5) {
      // NORTH FACADE (facing Magsaysay Ave., len ~2.84, ax=minX -> bx=maxX)
      // 2F: Long horizontal ribbon window
      addRibbonWindow(parts, ax + dx * 0.50, az + dz * 0.50, nx, nz, rotY, win2Bot, win2Top, len * 0.74, 8);

      // 1F East (t ~0.80, since ax is West and bx is East): Projecting 1-story vestibule box
      const vestT = 0.80;
      const vestW = 0.72;
      const vestD = 0.28;
      const vestH = 0.39;
      const vx = ax + dx * vestT + nx * (vestD * 0.5);
      const vz = az + dz * vestT + nz * (vestD * 0.5);
      parts.addBox('plinth', vestW + 0.04, floorY - subBotY + 0.02, vestD + 0.04, vx, (subBotY + floorY + 0.02) * 0.5, vz, 0, rotY, 0);
      parts.addBox('wallPanel', vestW, vestH, vestD, vx, floorY + vestH * 0.5, vz, 0, rotY, 0);
      parts.addBox('wallTrim', vestW + 0.10, 0.045, vestD + 0.10, vx + nx * 0.02, floorY + vestH + 0.022, vz + nz * 0.02, 0, rotY, 0);
      parts.addBox('eaveDark', vestW + 0.08, 0.014, vestD + 0.08, vx + nx * 0.02, floorY + vestH - 0.004, vz + nz * 0.02, 0, rotY, 0);
      // Recessed glazed vestibule entry
      addRibbonWindow(parts, vx + nx * (vestD * 0.5), vz + nz * (vestD * 0.5), nx, nz, rotY, floorY + 0.03, floorY + 0.28, vestW * 0.72, 3);

      // 1F Center-West (t ~0.38): Recessed ground-floor curtain wall
      addRibbonWindow(parts, ax + dx * 0.38, az + dz * 0.38, nx, nz, rotY, floorY + 0.03, floorY + 0.36, len * 0.52, 6);

      // Grounded North entry landing apron
      const apronX = vx + nx * 0.24;
      const apronZ = vz + nz * 0.24;
      const apronDem = getElevation(apronX, apronZ);
      parts.addBox('plinth', vestW + 0.20, Math.max(0.06, floorY - apronDem + 0.02), 0.24, apronX, (apronDem + floorY) * 0.5, apronZ, 0, rotY, 0);
    } else if (nz > 0.5) {
      // SOUTH FACADE (facing C. Arellano St., len ~2.84, ax=maxX -> bx=minX)
      // Vertical stairwell window slot near SW corner (t ~0.82)
      addRibbonWindow(parts, ax + dx * 0.82, az + dz * 0.82, nx, nz, rotY, floorY + 0.18, floorY + 0.80, 0.22, 1);

      // SE rear service doorway with small concrete canopy & upper louver vent (t ~0.28)
      const sx = ax + dx * 0.28;
      const sz = az + dz * 0.28;
      parts.addBox('frameDark', 0.22, 0.25, 0.045, sx + nx * 0.008, floorY + 0.125, sz + nz * 0.008, 0, rotY, 0);
      parts.addBox('wallTrim', 0.32, 0.035, 0.16, sx + nx * 0.08, floorY + 0.29, sz + nz * 0.08, 0, rotY, 0);
      parts.addBox('frameDark', 0.12, 0.08, 0.03, sx + nx * 0.01, floorY + 0.44, sz + nz * 0.01, 0, rotY, 0);
    } else if (nx < -0.5) {
      // WEST FACADE (facing front parking lot & Romulo Hall, len ~4.15, ax=minZ(S) -> bx=minZ(N))
      // 2F North-Center & South-Center recessed horizontal ribbon windows
      addRibbonWindow(parts, ax + dx * 0.72, az + dz * 0.72, nx, nz, rotY, win2Bot, win2Top, 0.96, 4);
      addRibbonWindow(parts, ax + dx * 0.34, az + dz * 0.34, nx, nz, rotY, win2Bot, win2Top, 0.88, 4);

      // 1F Large glazed gallery/lobby opening + projecting concrete canopy
      const gx = ax + dx * 0.68;
      const gz = az + dz * 0.68;
      addRibbonWindow(parts, gx, gz, nx, nz, rotY, floorY + 0.03, floorY + 0.35, 1.15, 5);
      parts.addBox('wallTrim', 1.28, 0.04, 0.18, gx + nx * 0.09, floorY + 0.39, gz + nz * 0.09, 0, rotY, 0);

      // Grounded West parking-side concrete apron
      const wApronX = gx + nx * 0.16;
      const wApronZ = gz + nz * 0.16;
      const wDem = getElevation(wApronX, wApronZ);
      parts.addBox('plinth', 1.45, Math.max(0.06, floorY - wDem + 0.02), 0.28, wApronX, (wDem + floorY) * 0.5, wApronZ, 0, rotY, 0);
    }
  }

  // 4. EAST FACADE (edges 1, 2, 3 combined along x ~ maxX, z from minZ to maxZ)
  const eastX = maxX;
  const eastRotY = -Math.PI / 2;
  // 2F Continuous ribbon window spanning most of the East facade
  addRibbonWindow(parts, eastX, cz - 0.16, 1, 0, eastRotY, win2Bot, win2Top, spanZ * 0.76, 10);
  // SE vertical shadow/window slot (visible in 04_se)
  addRibbonWindow(parts, eastX, maxZ - 0.28, 1, 0, eastRotY, floorY + 0.12, floorY + 0.80, 0.18, 1);

  // 1F East colonnade pillars & recessed ground-floor glazing
  addRibbonWindow(parts, eastX, cz - 0.20, 1, 0, eastRotY, floorY + 0.03, floorY + 0.35, spanZ * 0.68, 8);
  const colCount = 5;
  for (let c = 0; c < colCount; c++) {
    const colZ = minZ + 0.30 + (c / (colCount - 1)) * (spanZ - 0.60);
    const colX = eastX + 0.20;
    const colDem = getElevation(colX, colZ);
    parts.addBox('plinth', 0.11, Math.max(0.06, floorY - colDem + 0.02), 0.11, colX, (colDem + floorY) * 0.5, colZ, 0, 0, 0);
    parts.addBox('wallTrim', 0.075, wallH, 0.075, colX, floorY + wallH * 0.5, colZ, 0, 0, 0);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8d8980, roughness: 0.9, flatShading: true }),
    wallPanel: new THREE.MeshStandardMaterial({ color: 0xe2e1dc, roughness: 0.84, flatShading: true }),
    wallTrim: new THREE.MeshStandardMaterial({ color: 0xd2d0ca, roughness: 0.82, flatShading: true }),
    panelSeam: new THREE.MeshStandardMaterial({ color: 0xb6b4ad, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x62676d, roughness: 0.88, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262a2f, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.76, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x1c3a49, roughness: 0.34, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'osm-way-97654139', mats);

  // Optional crisp facade sign on the North frieze (no-op in Node, rendered in browser)
  const sign = makeFacadeSign('GT-TOYOTA ASIAN CENTER', 1.15, 0.12, {
    color: '#25292e',
    fontWeight: '700'
  });
  sign.position.set(cx, floorY + 0.85, minZ - 0.02);
  sign.rotation.y = Math.PI;
  group.add(sign);

  optimizeStaticGroup(group);
  return group;
}
