import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo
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
    // Outward normals for CCW ring in XZ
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

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  // Recessed dark frame + glass pane
  parts.addBox('frameDark', bayW, h, 0.04, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.036, h - 0.036, 0.044, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  // Central vertical mullion
  parts.addBox('frameDark', 0.02, h - 0.02, 0.05, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  // Concrete sill & sun-breaker hood
  parts.addBox('concreteTrim', bayW + 0.045, 0.024, 0.068, cx + nx * 0.028, yBot - 0.012, cz + nz * 0.028, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.055, 0.024, 0.082, cx + nx * 0.034, yTop + 0.012, cz + nz * 0.034, 0, rotY, 0);
}

function addDoubleDoor(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.22, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.035, doorH + 0.025, 0.045, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('doorTeal', doorW, doorH, 0.048, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  // Center meeting stile
  parts.addBox('frameDark', 0.018, doorH - 0.01, 0.054, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  // Small concrete threshold/lintel
  parts.addBox('concreteTrim', doorW + 0.06, 0.024, 0.08, cx + nx * 0.032, floorY + doorH + 0.024, cz + nz * 0.032, 0, rotY, 0);
}

/**
 * Bespoke 1:1 low-poly model of UP Office of Admissions (way-117164674).
 * Modeled from Street View references along the OUR/Admissions service driveway & E. de los Santos St.:
 * - Grounded 1-story cream/white concrete pavilion on exact 4-vertex OSM footprint
 * - Overhanging UP-red fascia trim with dark eave soffit and low-slope roof cap
 * - Service driveway (SE) facade with two dark-teal double doors, utility box, & high vents
 * - Covered steel-post carport / porch shelter with corrugated roof on the SE service bay
 * - Recessed 3D window bays with mullions, sills, & sun-breaker hoods on NW/SW/NE facades
 */
export function buildAdmissions(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const wallH = 0.36; // ~3.6m 1-story institutional pavilion
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 1-story cream concrete pavilion on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging eaves: dark soffit, UP-red fascia trim, and low-slope roof cap
  const eaveOuter = offsetRing(outer, 0.075);
  const roofInner = offsetRing(outer, 0.035);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.008, topY + 0.012));
  parts.add('fasciaRed', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.056));
  parts.add('roofSlate', makeExtrudedRingGeo(roofInner, holes, topY + 0.056, topY + 0.088));

  // Subtle low-pitched ridge cap along the long NW-SE axis
  let bestLen = 0;
  let ux = 0.71;
  let uz = -0.70;
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const l = Math.hypot(bx - ax, bz - az);
    if (l > bestLen) {
      bestLen = l;
      ux = (bx - ax) / l;
      uz = (bz - az) / l;
    }
  }
  const axisRotY = -Math.atan2(uz, ux);
  parts.addBox('roofSlate', bestLen * 0.92, 0.025, 0.36, b.cx, topY + 0.098, b.cz, 0, axisRotY, 0);

  // 3. Facade openings per edge (identified by outward normal)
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

    const winBot = floorY + 0.12;
    const winTop = floorY + 0.30;

    if (len > 2.0 && nx > 0.3 && nz > 0.3) {
      // SE Service Driveway facade (facing OUR):
      // Two dark-teal double doors on the NE half + high vent & utility box on SW half
      const tDoors = [0.22, 0.36];
      for (const t of tDoors) {
        addDoubleDoor(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY, 0.21, 0.24);
      }
      // Small high clerestory vents along the wall
      for (const t of [0.54, 0.68, 0.84]) {
        addWindowBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.22, floorY + 0.31, 0.18);
      }
      // Wall-mounted electrical/breaker box visible near the carport corner
      const bxPos = ax + dx * 0.56;
      const bzPos = az + dz * 0.56;
      parts.addBox('utilityBox', 0.08, 0.10, 0.035, bxPos + nx * 0.018, floorY + 0.18, bzPos + nz * 0.018, 0, rotY, 0);

      // 4. Covered carport / porch shelter projecting SE into the service bay (near SW/carport end)
      const cpMidT = 0.76;
      const cpSpan = 0.92;
      const cpDepth = 0.44;
      const cpCx = ax + dx * cpMidT + nx * (cpDepth * 0.5 + 0.03);
      const cpCz = az + dz * cpMidT + nz * (cpDepth * 0.5 + 0.03);
      const cpDem = getElevation(cpCx, cpCz);
      const cpSlabY = Math.max(cpDem + 0.02, floorY - 0.04);

      // Paved carport pad grounded to subBotY
      parts.addBox('plinth', cpSpan + 0.08, cpSlabY - subBotY, cpDepth + 0.08, cpCx, (subBotY + cpSlabY) * 0.5, cpCz, 0, rotY, 0);

      // 4 slender steel posts
      const postH = 0.27;
      const tx = dx / len;
      const tz = dz / len;
      for (const su of [-cpSpan * 0.44, cpSpan * 0.44]) {
        for (const sv of [-cpDepth * 0.38, cpDepth * 0.42]) {
          const px = cpCx + tx * su + nx * sv;
          const pz = cpCz + tz * su + nz * sv;
          parts.addBox('doorTeal', 0.026, postH, 0.026, px, cpSlabY + postH * 0.5, pz, 0, rotY, 0);
        }
      }
      // Corrugated carport roof with slight outward pitch & red/cream edge trim
      const roofY = cpSlabY + postH + 0.018;
      parts.addBox('carportRoof', cpSpan + 0.14, 0.024, cpDepth + 0.14, cpCx, roofY, cpCz, 0.05, rotY, 0);
      parts.addBox('fasciaRed', cpSpan + 0.15, 0.022, 0.025, cpCx + nx * (cpDepth * 0.5 + 0.065), roofY - 0.01, cpCz + nz * (cpDepth * 0.5 + 0.065), 0, rotY, 0);
    } else if (len > 2.0) {
      // NW Long facade (facing landscaped lawn / T.M. Kalaw St.)
      const bays = 6;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        if (j === 2) {
          addDoubleDoor(parts, px, pz, nx, nz, rotY, floorY, 0.22, 0.24);
          const stepX = px + nx * 0.09;
          const stepZ = pz + nz * 0.09;
          const stepDem = getElevation(stepX, stepZ);
          parts.addBox('plinth', 0.34, Math.max(0.05, floorY - stepDem + 0.02), 0.16, stepX, (stepDem + floorY) * 0.5, stepZ, 0, rotY, 0);
        } else {
          addWindowBay(parts, px, pz, nx, nz, rotY, winBot, winTop, 0.26);
        }
      }
    } else if (nz > 0.3) {
      // SW Short facade (facing E. de los Santos St.)
      const bays = 3;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        if (j === 1) {
          addDoubleDoor(parts, px, pz, nx, nz, rotY, floorY, 0.22, 0.24);
          const stepX = px + nx * 0.09;
          const stepZ = pz + nz * 0.09;
          const stepDem = getElevation(stepX, stepZ);
          parts.addBox('plinth', 0.34, Math.max(0.05, floorY - stepDem + 0.02), 0.16, stepX, (stepDem + floorY) * 0.5, stepZ, 0, rotY, 0);
        } else {
          addWindowBay(parts, px, pz, nx, nz, rotY, winBot, winTop, 0.24);
        }
      }
    } else {
      // NE Short facade (facing T.M. Kalaw St. corner)
      const bays = 3;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addWindowBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, winBot, winTop, 0.25);
      }
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.86, flatShading: true }),
    fasciaRed: new THREE.MeshStandardMaterial({ color: 0x8f2424, roughness: 0.82, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x565c63, roughness: 0.88, flatShading: true }),
    carportRoof: new THREE.MeshStandardMaterial({ color: 0x6b655c, roughness: 0.86, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222a30, roughness: 0.78, flatShading: true }),
    doorTeal: new THREE.MeshStandardMaterial({ color: 0x25484d, roughness: 0.72, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d303c, roughness: 0.35, metalness: 0.2, flatShading: true }),
    utilityBox: new THREE.MeshStandardMaterial({ color: 0x767d84, roughness: 0.75, flatShading: true })
  };

  return parts.buildGroup(b.id || 'admissions', mats);
}
