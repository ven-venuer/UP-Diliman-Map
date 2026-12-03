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

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.03, h - 0.03, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const frac = m / (mullions + 1) - 0.5;
    const tx = Math.cos(-rotY);
    const tz = -Math.sin(-rotY);
    const mx = cx + tx * (frac * bayW) + nx * 0.016;
    const mz = cz + tz * (frac * bayW) + nz * 0.016;
    parts.addBox('frameDark', 0.016, h - 0.015, 0.044, mx, cy, mz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.03, 0.02, 0.055, cx + nx * 0.024, yBot - 0.01, cz + nz * 0.024, 0, rotY, 0);
}

function addLouveredUpperBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  // Recessed dark glazing behind the white sun-breaker louvers
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.006, cy, cz + nz * 0.006, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.028, h - 0.028, 0.04, cx + nx * 0.01, cy, cz + nz * 0.01, 0, rotY, 0);
  // 4 horizontal white concrete/metal brise-soleil blades
  const bladeCount = 4;
  for (let k = 0; k < bladeCount; k++) {
    const by = yBot + ((k + 0.5) / bladeCount) * h;
    parts.addBox('louverWhite', bayW + 0.02, 0.016, 0.075, cx + nx * 0.045, by, cz + nz * 0.045, 0, rotY, 0);
  }
  // Framing vertical fins
  const tx = Math.cos(-rotY);
  const tz = -Math.sin(-rotY);
  for (const side of [-0.5, 0.5]) {
    parts.addBox(
      'wallCream',
      0.028,
      h + 0.02,
      0.09,
      cx + tx * (side * bayW) + nx * 0.048,
      cy,
      cz + tz * (side * bayW) + nz * 0.048,
      0,
      rotY,
      0
    );
  }
}

/**
 * Bespoke 1:1 low-poly model of Yakal Residence Hall (osm-way-37022557).
 * Modeled from Street View references along Magsaysay Ave, A. Roces Sr. Ave, and the South service road:
 * - Grounded 2-story cream concrete dormitory wings on exact 18-vertex OSM footprint
 * - Overhanging UP-green fascia trim, dark soffit, and low-pitched hipped roof caps
 * - Warm taupe horizontal spandrel bands & recessed 3D window bays along North & South wings
 * - West end walls with centered vertical openings and projecting concrete canopy/balcony slabs
 * - Prominent white cylindrical stairwell/entry shaft at the South wing / East lobby junction
 * - 2-story East Entrance Pavilion with colonnade porch, concrete ramp/steps, and 2nd-floor white horizontal louvers
 * - Foreground "Y A K A L" lawn sign & West utility shed
 */
export function buildYakalHall(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const storyH = 0.34;
  const wallH = storyH * 2; // 2-story dormitory (~6.8m)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 2-story cream concrete massing on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.02));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging eaves: dark soffit, UP-green fascia trim, and low-pitched roof cap
  const eaveOuter = offsetRing(outer, 0.075);
  const roofInner = offsetRing(outer, 0.035);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.008, topY + 0.012));
  parts.add('fasciaGreen', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.056));
  parts.add('roofGreen', makeExtrudedRingGeo(roofInner, holes, topY + 0.056, topY + 0.09));

  // Subtle low-pitched ridge caps along North wing, South wing, Central spine, and East lobby wing
  parts.addBox('roofGreen', 5.8, 0.035, 0.68, 6.05, topY + 0.105, -47.56, 0, 0, 0);
  parts.addBox('roofGreen', 5.0, 0.035, 0.68, 5.34, topY + 0.105, -42.92, 0, 0, 0);
  parts.addBox('roofGreen', 0.62, 0.035, 3.0, 7.31, topY + 0.105, -45.22, 0, 0, 0);
  parts.addBox('roofGreen', 2.6, 0.035, 0.85, 9.36, topY + 0.105, -43.78, 0, 0, 0);

  const g1Bot = floorY + 0.08;
  const g1Top = floorY + 0.27;
  const g2Bot = floorY + storyH + 0.07;
  const g2Top = floorY + storyH + 0.27;
  const bandY = floorY + storyH - 0.015;

  // 3. Facade openings per edge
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

    // Identify East Lobby / Entrance Pavilion edges (x > 7.9, z in [-44.7, -42.8])
    const isEastLobbySouth = len > 2.2 && nz > 0.8 && midX > 8.0 && midZ > -43.3;
    const isEastLobbyEast = len > 1.4 && nx > 0.8 && midX > 10.5;
    const isEastLobbyNorth = len > 2.2 && nz < -0.8 && midX > 8.0 && midZ > -44.8;

    // Identify West end walls of North Wing and South Wing
    const isWestEnd = nx < -0.8 && len > 1.2 && len < 1.6;

    if (isEastLobbySouth) {
      // Main South entrance of East Pavilion:
      // 2nd floor cantilevered horizontal white louver bays
      const bays = 4;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addLouveredUpperBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, g2Bot - 0.02, g2Top + 0.03, 0.56);
      }
      // Horizontal spandrel soffit under 2nd floor overhang
      parts.addBox('concreteTrim', len + 0.06, 0.04, 0.22, midX + nx * 0.09, bandY + 0.03, midZ + nz * 0.09, 0, rotY, 0);

      // Ground floor recessed glazed lobby + porch colonnade
      parts.addBox('frameDark', len * 0.82, 0.24, 0.04, midX + nx * 0.006, floorY + 0.14, midZ + nz * 0.006, 0, rotY, 0);
      parts.addBox('glassDark', len * 0.78, 0.21, 0.044, midX + nx * 0.01, floorY + 0.14, midZ + nz * 0.01, 0, rotY, 0);

      // Grounded front porch terrace, columns, steps & ramp
      const porchDepth = 0.28;
      const porchCx = midX + nx * (porchDepth * 0.5 + 0.02);
      const porchCz = midZ + nz * (porchDepth * 0.5 + 0.02);
      const porchDem = getElevation(porchCx, porchCz);
      parts.addBox('plinth', len + 0.08, floorY - subBotY, porchDepth, porchCx, (subBotY + floorY) * 0.5, porchCz, 0, rotY, 0);

      // Porch columns supporting the 2nd-floor overhang
      for (const t of [0.06, 0.34, 0.66, 0.94]) {
        const px = ax + dx * t + nx * 0.20;
        const pz = az + dz * t + nz * 0.20;
        parts.addBox('wallCream', 0.055, storyH, 0.055, px, floorY + storyH * 0.5, pz, 0, rotY, 0);
      }
      // Front entrance steps & sloped ramp down to driveway elevation
      const stepX = midX + nx * 0.36;
      const stepZ = midZ + nz * 0.36;
      const stepDem = getElevation(stepX, stepZ);
      const stepH = Math.max(0.05, floorY - stepDem);
      parts.addBox('concreteTrim', 0.95, stepH * 0.55, 0.16, stepX, stepDem + stepH * 0.275, stepZ, 0, rotY, 0);
      // Side ramp along the front porch
      const rampX = ax + dx * 0.78 + nx * 0.36;
      const rampZ = az + dz * 0.78 + nz * 0.36;
      parts.addBox('concreteTrim', 0.88, stepH * 0.45, 0.14, rampX, stepDem + stepH * 0.225, rampZ, 0, rotY, 0);
    } else if (isEastLobbyEast) {
      // East facade of Entrance Pavilion: 2nd floor white louvers + ground floor glazed bays
      const bays = 2;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addLouveredUpperBay(parts, px, pz, nx, nz, rotY, g2Bot - 0.02, g2Top + 0.03, 0.64);
        addWindowBay(parts, px, pz, nx, nz, rotY, g1Bot, g1Top, 0.60, 2);
      }
      parts.addBox('concreteTrim', len + 0.04, 0.05, 0.08, midX + nx * 0.03, bandY + 0.02, midZ + nz * 0.03, 0, rotY, 0);
    } else if (isEastLobbyNorth) {
      // North facade of East Pavilion
      parts.addBox('spandrelTaupe', len + 0.02, 0.065, 0.04, midX + nx * 0.018, bandY, midZ + nz * 0.018, 0, rotY, 0);
      const bays = 3;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addWindowBay(parts, px, pz, nx, nz, rotY, g1Bot, g1Top, 0.58, 2);
        addWindowBay(parts, px, pz, nx, nz, rotY, g2Bot, g2Top, 0.58, 2);
      }
    } else if (isWestEnd) {
      // West end walls (North & South wings): centered vertical openings + projecting concrete canopy slab
      addWindowBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.02, g1Top, 0.24, 1);
      addWindowBay(parts, midX, midZ, nx, nz, rotY, g2Bot, g2Top + 0.02, 0.24, 1);
      parts.addBox('spandrelTaupe', 0.72, 0.09, 0.14, midX + nx * 0.065, bandY + 0.01, midZ + nz * 0.065, 0, rotY, 0);
    } else if (len >= 1.7) {
      // Standard 2-story dormitory wing facades (North wing, South wing, Central spine)
      parts.addBox('spandrelTaupe', len + 0.02, 0.07, 0.04, midX + nx * 0.018, bandY, midZ + nz * 0.018, 0, rotY, 0);
      const bays = Math.max(2, Math.round(len / 0.88));
      const bayW = Math.min(0.62, (len / bays) * 0.72);
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addWindowBay(parts, px, pz, nx, nz, rotY, g1Bot, g1Top, bayW, 2);
        addWindowBay(parts, px, pz, nx, nz, rotY, g2Bot, g2Top, bayW, 2);
      }
    }
  }

  // 4. Prominent white vertical stairwell/entry shaft at South wing / East lobby junction (x ~ 7.3, z ~ -42.24)
  parts.addCylinder('wallCream', 0.24, 0.24, topY + 0.05 - subBotY, 12, 7.25, (subBotY + topY + 0.05) * 0.5, -42.28);
  parts.addCylinder('fasciaGreen', 0.26, 0.26, 0.05, 12, 7.25, topY + 0.07, -42.28);

  // 5. Courtyard covered walkway connecting North & South wings along the West courtyard side
  const walkX = 4.65;
  const walkDem = getElevation(walkX, -45.22);
  parts.addBox('roofGreen', 0.28, 0.025, 3.15, walkX, walkDem + 0.28, -45.22, 0, 0, 0);
  for (const wz of [-46.4, -45.22, -44.0]) {
    const pDem = getElevation(walkX, wz);
    parts.addBox('frameDark', 0.025, 0.28, 0.025, walkX, pDem + 0.14, wz, 0, 0, 0);
  }

  // 6. Small 1-story louvered utility shed west of North wing (visible in A. Roces Sr. Ave. Street View)
  const shedX = 2.25;
  const shedZ = -47.55;
  const shedDem = getElevation(shedX, shedZ);
  const shedH = 0.24;
  parts.addBox('plinth', 0.62, 0.08, 0.54, shedX, shedDem + 0.01, shedZ, 0, 0, 0);
  parts.addBox('wallCream', 0.58, shedH, 0.50, shedX, shedDem + 0.04 + shedH * 0.5, shedZ, 0, 0, 0);
  parts.addBox('concreteTrim', 0.66, 0.03, 0.58, shedX, shedDem + 0.04 + shedH + 0.015, shedZ, 0, 0, 0);
  parts.addBox('frameDark', 0.44, 0.15, 0.03, shedX - 0.295, shedDem + 0.04 + shedH * 0.55, shedZ, 0, Math.PI / 2, 0);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.84, flatShading: true }),
    louverWhite: new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.8, flatShading: true }),
    spandrelTaupe: new THREE.MeshStandardMaterial({ color: 0x8f887d, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.85, flatShading: true }),
    fasciaGreen: new THREE.MeshStandardMaterial({ color: 0x204d34, roughness: 0.8, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x2a5a40, roughness: 0.84, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x252c31, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e303c, roughness: 0.35, metalness: 0.18, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'yakal-hall', mats);

  // 7. Crisp "Y A K A L" lawn sign on South lawn & entrance canopy sign
  const lawnX = 4.95;
  const lawnZ = -41.55;
  const lawnDem = getElevation(lawnX, lawnZ);
  const yakalSign = makeFacadeSign('Y A K A L', null, {
    w: 1.05,
    h: 0.24,
    bgColor: null,
    textColor: '#f5f2eb',
    fontScale: 1.15,
    weight: '700'
  });
  yakalSign.position.set(lawnX, lawnDem + 0.12, lawnZ);
  yakalSign.rotation.y = 0;
  group.add(yakalSign);

  const entrySign = makeFacadeSign('YAKAL RESIDENCE HALL', null, {
    w: 0.92,
    h: 0.14,
    bgColor: '#1f4932',
    textColor: '#f5f2eb',
    borderColor: '#d8d2c6',
    fontScale: 0.95
  });
  entrySign.position.set(9.41, floorY + 0.30, -42.73);
  entrySign.rotation.y = 0;
  group.add(entrySign);

  optimizeStaticGroup(group);
  return group;
}
