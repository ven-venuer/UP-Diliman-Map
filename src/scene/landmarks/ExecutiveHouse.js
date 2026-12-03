import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  FoliageCollector,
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
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', Math.max(0.04, bayW - 0.026), Math.max(0.04, h - 0.026), 0.036, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.026);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.02, 0.042, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
  parts.addBox('wallWhite', bayW + 0.032, 0.018, 0.052, cx + nx * 0.02, yBot - 0.009, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('wallWhite', bayW + 0.04, 0.02, 0.064, cx + nx * 0.026, yTop + 0.01, cz + nz * 0.026, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.24, doorH = 0.25) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.028, doorH + 0.02, 0.034, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.038, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('wallWhite', 0.016, doorH - 0.01, 0.044, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
}

function addLatticeScreen(parts, ax, az, bx, bz, nx, nz, rotY, yBot, yTop) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;

  // Recessed dark interior backing behind lattice
  parts.addBox('interiorDark', len - 0.08, h - 0.04, 0.02, midX + nx * 0.006, cy, midZ + nz * 0.006, 0, rotY, 0);

  // Classical round framing columns with bases & capitals
  const colCount = 3;
  for (let c = 0; c < colCount; c++) {
    const t = 0.06 + (c / (colCount - 1)) * 0.88;
    const px = ax + dx * t + nx * 0.042;
    const pz = az + dz * t + nz * 0.042;
    parts.addBox('wallWhite', 0.066, 0.04, 0.066, px, yBot + 0.02, pz, 0, rotY, 0);
    parts.addCylinder('wallWhite', 0.022, 0.025, h - 0.06, 8, px, cy, pz, 0);
    parts.addBox('wallWhite', 0.068, 0.036, 0.068, px, yTop - 0.018, pz, 0, rotY, 0);
  }

  // Mid-height horizontal entablature & diagonal white lattice bars
  parts.addBox('wallWhite', len - 0.04, 0.042, 0.06, midX + nx * 0.032, cy, midZ + nz * 0.032, 0, rotY, 0);
  const tx = dx / len, tz = dz / len;
  const diagCount = 9;
  const diagLen = Math.hypot(len / diagCount * 2.1, h * 0.45);
  for (let i = 0; i < diagCount; i++) {
    const t = (i + 0.5) / diagCount;
    const bx0 = ax + dx * (0.08 + t * 0.84) + nx * 0.022;
    const bz0 = az + dz * (0.08 + t * 0.84) + nz * 0.022;
    for (const tierY of [yBot + h * 0.24, yBot + h * 0.76]) {
      const g1 = new THREE.BoxGeometry(0.014, diagLen, 0.016);
      g1.rotateZ(0.72);
      g1.rotateY(rotY);
      g1.translate(bx0 + tx * 0.002, tierY, bz0 + tz * 0.002);
      parts.add('wallWhite', g1);

      const g2 = new THREE.BoxGeometry(0.014, diagLen, 0.016);
      g2.rotateZ(-0.72);
      g2.rotateY(rotY);
      g2.translate(bx0, tierY, bz0);
      parts.add('wallWhite', g2);
    }
  }
}

/**
 * 1:1 low-poly model of Executive House (osm-way-117163471), Official Residence of the UP President.
 * - Preserves exact 13-vertex OSM footprint with grounded plinth across terrain slope
 * - 2-story white/cream mid-century tropical residence with dark-green hipped roof & overhanging eaves
 * - South/SE arched porte-cochere with square piers, dark timber rafters, & terracotta driveway pad
 * - Double-height white diamond lattice screen framed by round classical columns on the SE bay
 * - Covered SW veranda with slender round columns, terracotta terrace, & white-trimmed shrub planters
 */
export function buildExecutiveHouse(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;
  const wallH = 0.66; // 2 stories (~0.33/floor = ~6.6m)
  const topY = floorY + wallH;

  const parts = new PartCollector();
  const foliage = new FoliageCollector(117163);

  // 1. Grounded concrete plinth & 2-story main volume matching exact OSM polygon
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallWhite', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging white soffit, dark-green gutter fascia, & stepped hipped green roof
  const eaveOuter = offsetRing(outer, 0.085);
  const roofTier1 = offsetRing(outer, 0.03);
  const roofTier2 = offsetRing(outer, -0.14);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.01, topY + 0.012));
  parts.add('wallWhite', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.042));
  parts.add('greenTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.042, topY + 0.068));
  parts.add('greenRoof', makeExtrudedRingGeo(roofTier1, holes, topY + 0.068, topY + 0.125));
  parts.add('greenRoof', makeExtrudedRingGeo(roofTier2, holes, topY + 0.125, topY + 0.185));

  // Central pitched roof crown aligned to building's main axis
  const mainRotY = Math.atan2(0.644, 0.765);
  parts.addBox('greenRoof', 1.85, 0.075, 1.35, -12.88, topY + 0.215, 50.62, 0, mainRotY, 0);

  // 3. Perimeter facade belt courses, windows, porte-cochere, lattice bay, & SW veranda
  let porteInfo = null;
  let lawnSignPos = null;

  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.22) continue;

    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Continuous 2nd-floor concrete belt course
    parts.addBox('concreteTrim', len + 0.04, 0.048, 0.036, midX + nx * 0.014, floorY + 0.33, midZ + nz * 0.014, 0, rotY, 0);

    if (i === 11) {
      // Edge 11 (SE-facing recessed bay): Arched Porte-Cochere & Main Entrance
      const pcDepth = 0.56;
      const pcW = len + 0.14;
      const pcCx = midX + nx * (pcDepth * 0.5);
      const pcCz = midZ + nz * (pcDepth * 0.5);
      const tx = dx / len, tz = dz / len;

      // Grounded terracotta driveway/porch pad under porte-cochere
      parts.addGroundedBox('terracottaFloor', pcW + 0.12, subBotY, floorY - 0.015, pcDepth + 0.12, pcCx, pcCz, rotY);

      // Main entrance double doors recessed on Edge 11
      addDoorBay(parts, midX, midZ, nx, nz, rotY, floorY, 0.28, 0.26);
      addWindowBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.42, floorY + 0.58, 0.52, 2);

      // Outer porte-cochere arcade: 3 square piers + arch lintel & stepped spandrel haunches
      const frontOff = pcDepth - 0.05;
      const pierH = 0.33;
      for (const u of [-0.46, 0, 0.46]) {
        const px = midX + tx * (pcW * u) + nx * frontOff;
        const pz = midZ + tz * (pcW * u) + nz * frontOff;
        parts.addGroundedBox('wallWhite', 0.085, subBotY, floorY + pierH, 0.085, px, pz, rotY);
        parts.addBox('concreteTrim', 0.105, 0.032, 0.105, px, floorY + 0.016, pz, 0, rotY, 0);
      }
      // Upper arched entablature beam & stepped arch haunches across the 2 open drive-through bays
      const beamCx = midX + nx * frontOff;
      const beamCz = midZ + nz * frontOff;
      parts.addBox('wallWhite', pcW, 0.11, 0.082, beamCx, floorY + pierH + 0.035, beamCz, 0, rotY, 0);
      for (const bayU of [-0.23, 0.23]) {
        for (const side of [-1, 1]) {
          const hx = midX + tx * (pcW * (bayU + side * 0.145)) + nx * frontOff;
          const hz = midZ + tz * (pcW * (bayU + side * 0.145)) + nz * frontOff;
          parts.addBox('wallWhite', 0.09, 0.07, 0.08, hx, floorY + pierH - 0.035, hz, 0, rotY, 0);
        }
      }

      // Side return beams connecting porte-cochere to main facade
      for (const u of [-0.46, 0.46]) {
        const rx = midX + tx * (pcW * u) + nx * (frontOff * 0.5);
        const rz = midZ + tz * (pcW * u) + nz * (frontOff * 0.5);
        parts.addBox('wallWhite', 0.082, 0.11, frontOff, rx, floorY + pierH + 0.035, rz, 0, rotY, 0);
      }

      // Exposed dark timber rafter tails under overhanging porte-cochere roof
      for (let r = -3; r <= 3; r++) {
        const rx = midX + tx * (r * 0.17) + nx * (frontOff + 0.04);
        const rz = midZ + tz * (r * 0.17) + nz * (frontOff + 0.04);
        parts.addBox('timberDark', 0.022, 0.028, 0.14, rx, floorY + pierH + 0.082, rz, 0, rotY, 0);
      }

      // Porte-cochere overhanging white soffit, dark green fascia & pitched green roof
      parts.addBox('wallWhite', pcW + 0.18, 0.028, pcDepth + 0.18, pcCx, floorY + pierH + 0.105, pcCz, 0, rotY, 0);
      parts.addBox('greenTrim', pcW + 0.20, 0.026, pcDepth + 0.20, pcCx, floorY + pierH + 0.128, pcCz, 0, rotY, 0);
      parts.addBox('greenRoof', pcW + 0.08, 0.055, pcDepth + 0.08, pcCx, floorY + pierH + 0.165, pcCz, 0, rotY, 0);

      porteInfo = {
        x: midX + nx * (frontOff + 0.048),
        y: floorY + pierH + 0.045,
        z: midZ + nz * (frontOff + 0.048),
        yaw: Math.atan2(nx, nz)
      };
    } else if (i === 9) {
      // Edge 9 (SE facade next to porte-cochere): Double-height white diamond lattice screen & columns
      addLatticeScreen(parts, ax, az, bx, bz, nx, nz, rotY, floorY, topY - 0.04);
      for (const t of [0.22, 0.5, 0.78]) {
        foliage.addShrub(ax + dx * t + nx * 0.14, getElevation(ax + dx * t + nx * 0.14, az + dz * t + nz * 0.14), az + dz * t + nz * 0.14, 0.065);
      }
    } else if (i === 12 || i === 0) {
      // SW Front Veranda / Lanai with round columns, terracotta terrace, & white-trimmed shrub planters
      const verDepth = 0.28;
      const verCx = midX + nx * (verDepth * 0.5);
      const verCz = midZ + nz * (verDepth * 0.5);
      const tx = dx / len, tz = dz / len;

      parts.addGroundedBox('terracottaFloor', len + 0.04, subBotY, floorY - 0.015, verDepth + 0.04, verCx, verCz, rotY);
      parts.addBox('wallWhite', len + 0.10, 0.032, verDepth + 0.10, verCx, floorY + 0.315, verCz, 0, rotY, 0);
      parts.addBox('greenTrim', len + 0.12, 0.022, verDepth + 0.12, verCx, floorY + 0.34, verCz, 0, rotY, 0);

      const cols = Math.max(2, Math.round(len / 0.35));
      for (let c = 0; c <= cols; c++) {
        const t = 0.06 + (c / cols) * 0.88;
        const px = ax + dx * t + nx * (verDepth - 0.035);
        const pz = az + dz * t + nz * (verDepth - 0.035);
        parts.addBox('wallWhite', 0.044, 0.025, 0.044, px, floorY, pz, 0, rotY, 0);
        parts.addCylinder('wallWhite', 0.017, 0.019, 0.29, 8, px, floorY + 0.15, pz, 0);
      }

      // Low white-trimmed planter box along veranda outer edge
      const planCx = midX + nx * (verDepth + 0.08);
      const planCz = midZ + nz * (verDepth + 0.08);
      parts.addGroundedBox('wallWhite', len - 0.06, subBotY, floorY - 0.04, 0.11, planCx, planCz, rotY);
      foliage.addHedgeLine(
        ax + tx * 0.06 + nx * (verDepth + 0.08),
        az + tz * 0.06 + nz * (verDepth + 0.08),
        bx - tx * 0.06 + nx * (verDepth + 0.08),
        bz - tz * 0.06 + nz * (verDepth + 0.08),
        floorY - 0.04,
        0.065,
        0.075
      );

      // Recessed ground & 2nd-floor windows behind veranda
      const bays = Math.max(1, Math.round(len / 0.45));
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const wx = ax + dx * t, wz = az + dz * t;
        addWindowBay(parts, wx, wz, nx, nz, rotY, floorY + 0.08, floorY + 0.25, 0.28, 1);
        addWindowBay(parts, wx, wz, nx, nz, rotY, floorY + 0.42, floorY + 0.58, 0.28, 1);
      }

      if (i === 12) {
        lawnSignPos = {
          x: midX + nx * 0.95,
          z: midZ + nz * 0.95,
          yaw: Math.atan2(nx, nz)
        };
      }
    } else if (len >= 0.48) {
      // Standard perimeter facades (ground + 2nd floor recessed window bays)
      const bays = Math.max(1, Math.round(len / 0.58));
      const winW = Math.min(0.38, (len / bays) * 0.56);
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const wx = ax + dx * t, wz = az + dz * t;
        addWindowBay(parts, wx, wz, nx, nz, rotY, floorY + 0.10, floorY + 0.25, winW, 1);
        addWindowBay(parts, wx, wz, nx, nz, rotY, floorY + 0.42, floorY + 0.58, winW, 1);
      }
    }
  }

  // 4. Low white "EH" lawn sign along SW approach (visible from Maramag St.)
  if (lawnSignPos) {
    const sy = getElevation(lawnSignPos.x, lawnSignPos.z);
    const tx = Math.cos(lawnSignPos.yaw);
    const tz = -Math.sin(lawnSignPos.yaw);
    parts.addGroundedBox('frameDark', 0.018, sy - 0.08, sy + 0.085, 0.018, lawnSignPos.x - tx * 0.07, lawnSignPos.z - tz * 0.07, lawnSignPos.yaw);
    parts.addGroundedBox('frameDark', 0.018, sy - 0.08, sy + 0.085, 0.018, lawnSignPos.x + tx * 0.07, lawnSignPos.z + tz * 0.07, lawnSignPos.yaw);
    parts.addBox('wallWhite', 0.20, 0.075, 0.022, lawnSignPos.x, sy + 0.09, lawnSignPos.z, 0, lawnSignPos.yaw, 0);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8a857b, roughness: 0.9, flatShading: true }),
    wallWhite: new THREE.MeshStandardMaterial({ color: 0xf2efe7, roughness: 0.84, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.86, flatShading: true }),
    terracottaFloor: new THREE.MeshStandardMaterial({ color: 0x8f432c, roughness: 0.88, flatShading: true }),
    greenRoof: new THREE.MeshStandardMaterial({ color: 0x234f36, roughness: 0.78, flatShading: true }),
    greenTrim: new THREE.MeshStandardMaterial({ color: 0x1a3b28, roughness: 0.82, flatShading: true }),
    timberDark: new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.88, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.9, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x22282f, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d313e, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'executive-house', mats);
  const shrubMesh = foliage.buildMesh();
  if (shrubMesh) group.add(shrubMesh);

  // 5. Crisp facade signage on porte-cochere entablature & lawn sign
  if (porteInfo) {
    const mainSign = makeFacadeSign('EXECUTIVE HOUSE', {
      w: 0.88,
      h: 0.056,
      bgColor: '#1a3b28',
      textColor: '#f5f2ea',
      fontScale: 0.85
    });
    if (mainSign) {
      mainSign.position.set(porteInfo.x, porteInfo.y, porteInfo.z);
      mainSign.rotation.y = porteInfo.yaw;
      group.add(mainSign);
    }
  }

  if (lawnSignPos) {
    const sy = getElevation(lawnSignPos.x, lawnSignPos.z);
    const ehSign = makeFacadeSign('EH', {
      w: 0.17,
      h: 0.06,
      bgColor: null,
      textColor: '#22282f',
      fontScale: 0.95
    });
    if (ehSign) {
      ehSign.position.set(
        lawnSignPos.x + Math.sin(lawnSignPos.yaw) * 0.013,
        sy + 0.09,
        lawnSignPos.z + Math.cos(lawnSignPos.yaw) * 0.013
      );
      ehSign.rotation.y = lawnSignPos.yaw;
      group.add(ehSign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
