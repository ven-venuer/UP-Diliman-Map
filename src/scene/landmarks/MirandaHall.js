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

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.026, h - 0.026, 0.036, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = ((m / (mullions + 1)) - 0.5) * (bayW - 0.026);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.016, 0.042, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.032, 0.018, 0.052, cx + nx * 0.02, yBot - 0.009, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.04, 0.018, 0.064, cx + nx * 0.026, yTop + 0.009, cz + nz * 0.026, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.24, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.038, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.042, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', 0.016, doorH - 0.01, 0.048, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  parts.addBox('concreteTrim', doorW + 0.045, 0.022, 0.065, cx + nx * 0.024, floorY + doorH + 0.018, cz + nz * 0.024, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of Miranda Hall (osm-way-40670792).
 * - Preserves exact 20-vertex OSM footprint across Quirino Ave (North) & Velasquez St (West)
 * - 1-story cream concrete North/East/West wings (~3.6m) with continuous dark ribbon windows
 * - 2-story South wing (~6.8m) with horizontal concrete spandrel ledges, pilasters, & upper ribbon glazing
 * - 2-story central stairwell tower & West courtyard green-roofed annex
 * - North entrance vestibule with covered porte-cochere canopy & MIRANDA HALL fascia signage
 * - Grounded across full North-to-South terrain slope + West perimeter wall along Velasquez St
 */
export function buildMirandaHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const wallH1 = 0.36; // ~3.6m 1-story wings
  const topY1 = floorY + wallH1;
  const wallH2 = 0.68; // ~6.8m 2-story South wing
  const topY2 = floorY + wallH2;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 1-story footprint massing
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY1));

  // Overhanging 1-story perimeter eaves & flat roof cap
  const eaveOuter = offsetRing(outer, 0.062);
  const roofInner = offsetRing(outer, 0.015);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY1 - 0.008, topY1 + 0.01));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY1 + 0.01, topY1 + 0.044));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY1 + 0.044, topY1 + 0.072));

  // 2. 2-story South wing (x=2.46..7.74, z=22.63..24.11)
  const swCx = 5.10;
  const swCz = 23.37;
  const swW = 5.24;
  const swD = 1.46;
  const swRot = 0.007;
  parts.addBox('wallCream', swW, wallH2 - wallH1, swD, swCx, (topY1 + topY2) * 0.5, swCz, 0, swRot, 0);
  // Horizontal concrete spandrel/eyebrow band between 1st & 2nd floor
  parts.addBox('concreteTrim', swW + 0.12, 0.042, swD + 0.12, swCx, topY1 - 0.01, swCz, 0, swRot, 0);
  // 2-story overhanging concrete roof eave & metal cap
  parts.addBox('eaveDark', swW + 0.16, 0.018, swD + 0.16, swCx, topY2 + 0.008, swCz, 0, swRot, 0);
  parts.addBox('concreteTrim', swW + 0.20, 0.062, swD + 0.20, swCx, topY2 + 0.042, swCz, 0, swRot, 0);
  parts.addBox('roofMetal', swW + 0.08, 0.036, swD + 0.08, swCx, topY2 + 0.085, swCz, 0, swRot, 0);

  // 2nd-story ribbon windows & vertical concrete pilasters on South wing (South & North courtyard faces)
  const swBays = 7;
  for (let i = 0; i < swBays; i++) {
    const u = ((i + 0.5) / swBays - 0.5) * (swW - 0.28);
    const px = swCx + Math.cos(swRot) * u;
    const pzOff = -Math.sin(swRot) * u;
    addWindowBay(parts, px, swCz + swD * 0.5 + pzOff, 0, 1, swRot, topY1 + 0.06, topY2 - 0.05, 0.58, 2);
    addWindowBay(parts, px, swCz - swD * 0.5 + pzOff, 0, -1, swRot + Math.PI, topY1 + 0.06, topY2 - 0.05, 0.58, 2);
  }
  for (let i = 0; i <= swBays; i++) {
    const u = (i / swBays - 0.5) * (swW - 0.08);
    const px = swCx + Math.cos(swRot) * u;
    const pzOff = -Math.sin(swRot) * u;
    parts.addBox('concreteTrim', 0.045, wallH2 - wallH1, 0.06, px, (topY1 + topY2) * 0.5, swCz + swD * 0.5 + pzOff + 0.015, 0, swRot, 0);
    parts.addBox('concreteTrim', 0.045, wallH2 - wallH1, 0.06, px, (topY1 + topY2) * 0.5, swCz - swD * 0.5 + pzOff - 0.015, 0, swRot, 0);
  }
  // 2nd-story East & West end ribbon windows on South wing
  addWindowBay(parts, swCx - swW * 0.5, swCz, -1, 0, Math.PI / 2, topY1 + 0.06, topY2 - 0.05, 1.05, 3);
  addWindowBay(parts, swCx + swW * 0.5, swCz, 1, 0, -Math.PI / 2, topY1 + 0.06, topY2 - 0.05, 1.05, 3);

  // 3. 2-story central stairwell/utility tower (x=4.49..5.65, z=21.53..22.64)
  const twCx = 5.07;
  const twCz = 22.08;
  const twW = 1.12;
  const twD = 1.08;
  const twTopY = floorY + 0.70;
  parts.addBox('wallCream', twW, twTopY - topY1, twD, twCx, (topY1 + twTopY) * 0.5, twCz, 0, 0, 0);
  parts.addBox('concreteTrim', twW + 0.10, 0.048, twD + 0.10, twCx, twTopY + 0.024, twCz, 0, 0, 0);
  parts.addBox('roofMetal', twW + 0.04, 0.03, twD + 0.04, twCx, twTopY + 0.06, twCz, 0, 0, 0);
  addWindowBay(parts, twCx - twW * 0.5, twCz - 0.24, -1, 0, Math.PI / 2, topY1 + 0.12, twTopY - 0.06, 0.28, 1);
  addWindowBay(parts, twCx - twW * 0.5, twCz + 0.24, -1, 0, Math.PI / 2, topY1 + 0.12, twTopY - 0.06, 0.28, 1);

  // 4. West courtyard 1-story green-roofed shed/annex (x=3.93..4.49, z=21.81..22.42)
  parts.addBox('roofGreen', 0.64, 0.036, 0.72, 4.18, topY1 + 0.06, 22.11, 0, 0, 0.14);

  // 5. North-East 1-story wing low-pitched roof & green trim (x=5.30..7.09, z=19.81..21.53)
  parts.addBox('greenTrim', 1.84, 0.032, 1.76, 6.20, topY1 + 0.028, 20.67, 0, 0, 0);
  parts.addBox('roofMetal', 1.68, 0.048, 1.60, 6.20, topY1 + 0.09, 20.67, 0, 0, 0);

  // 6. North entrance canopy & covered carport/porte-cochere (Quirino Ave side)
  const entCx = 4.87;
  const entDoorZ = 19.02;
  // Inner entrance fascia canopy
  parts.addBox('eaveDark', 1.18, 0.016, 0.30, entCx, floorY + 0.29, entDoorZ - 0.14, 0, 0, 0);
  parts.addBox('concreteTrim', 1.22, 0.056, 0.34, entCx, floorY + 0.325, entDoorZ - 0.14, 0, 0, 0);

  // Outer covered drop-off carport canopy spanning over the North service driveway (z ~ 18.42)
  const cpCz = 18.45;
  const cpW = 1.48;
  const cpD = 0.74;
  const cpDemY = getElevation(entCx, cpCz);
  const cpTopY = cpDemY + 0.34;
  parts.addBox('eaveDark', cpW - 0.04, 0.018, cpD - 0.04, entCx, cpTopY - 0.01, cpCz, 0, 0, 0);
  parts.addBox('concreteTrim', cpW, 0.088, cpD, entCx, cpTopY + 0.04, cpCz, 0, 0, 0);
  for (const dxOff of [-cpW * 0.44, cpW * 0.44]) {
    for (const dzOff of [-cpD * 0.40, cpD * 0.40]) {
      const colX = entCx + dxOff;
      const colZ = cpCz + dzOff;
      const colDem = getElevation(colX, colZ);
      parts.addGroundedBox('plinth', 0.072, subBotY, colDem + 0.02, 0.072, colX, colZ, 0);
      parts.addGroundedBox('concreteTrim', 0.048, colDem + 0.01, cpTopY, 0.048, colX, colZ, 0);
    }
  }

  // 7. Ground-floor perimeter facade openings along all 20 OSM edges
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.52) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    if (i === 2) {
      // North entrance doors
      addDoorBay(parts, (ax + bx) * 0.5, (az + bz) * 0.5, nx, nz, rotY, floorY, 0.32, 0.25);
      continue;
    }

    const bays = Math.max(1, Math.floor(len / 0.68));
    const bayW = Math.min(0.52, (len * 0.82) / bays);
    for (let j = 0; j < bays; j++) {
      const t = (j + 0.5) / bays;
      const px = ax + dx * t;
      const pz = az + dz * t;
      addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.13, floorY + 0.28, bayW, bayW > 0.36 ? 2 : 1);
    }
  }

  // 8. Low concrete perimeter wall along Velasquez St (West side, clearing road & SW gate)
  const wallSegs = [
    [1.82, 19.65, 1.62, 21.15],
    [1.62, 21.15, 1.44, 22.55]
  ];
  for (const [x0, z0, x1, z1] of wallSegs) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const ry = -Math.atan2(z1 - z0, x1 - x0);
    const demY = getElevation(mx, mz);
    parts.addGroundedBox('plinth', len, subBotY, demY + 0.095, 0.045, mx, mz, ry);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8b867d, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xebe4d6, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.82, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0xbac0c5, roughness: 0.72, metalness: 0.15, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x4e6d63, roughness: 0.76, metalness: 0.1, flatShading: true }),
    greenTrim: new THREE.MeshStandardMaterial({ color: 0x2f5b44, roughness: 0.8, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d313d, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'miranda-hall', mats);

  // 9. Crisp 3D "MIRANDA HALL" sign on North entrance fascia (facing Quirino Ave)
  const sign = makeFacadeSign('MIRANDA HALL', 0.92, 0.056, {
    bgColor: '#2d343b',
    color: '#ffffff',
    fontScale: 0.88
  });
  if (sign) {
    sign.position.set(entCx, floorY + 0.325, entDoorZ - 0.315);
    sign.rotation.y = Math.PI;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
