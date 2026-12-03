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

function addRecessedBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, fins = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.03, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassSlate', bayW - 0.028, h - 0.028, 0.034, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  for (let f = 1; f <= fins; f++) {
    const off = ((f / (fins + 1)) - 0.5) * (bayW - 0.03);
    parts.addBox('concreteWhite', 0.022, h + 0.01, 0.065, cx + nx * 0.032 + tx * off, cy, cz + nz * 0.032 + tz * off, 0, rotY, 0);
  }
  parts.addBox('concreteWhite', bayW + 0.04, 0.022, 0.065, cx + nx * 0.026, yBot - 0.01, cz + nz * 0.026, 0, rotY, 0);
  parts.addBox('concreteWhite', bayW + 0.04, 0.022, 0.065, cx + nx * 0.026, yTop + 0.01, cz + nz * 0.026, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of UP School of Library and Information Studies (osm-way-97654146).
 * - Preserves exact 10-vertex OSM footprint along Quirino Ave & Africa St
 * - 3-story main modernist block (~10.2m) with overhanging flat roof slab, white vertical piers,
 *   horizontal spandrels, and deep brise-soleil fin bays
 * - 2-story SE wing along Quirino Ave (~6.8m) with overhanging roof slab
 * - South-central protruding entrance wing with 3-story vertical stairwell glazing, cantilevered
 *   upper accent, ground canopy, and grounded entry steps
 */
export function buildSLIS(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = 0.70; // Anchored ~0.10 above Quirino Ave sidewalk (0.598) while grounding NW slope (0.817)
  const floorH = 0.34; // ~3.4m per story
  const twoStoryTopY = floorY + floorH * 2;
  const threeStoryTopY = floorY + floorH * 3;

  // 3-story footprint notches out the 2-story SE front wing (x > 29.87, z > 13.25)
  const upperOuter = [
    [25.39, 11.33],
    [31.58, 11.25],
    [31.60, 13.25],
    [29.87, 13.27],
    [29.87, 14.73],
    [27.32, 14.76],
    [27.31, 13.67],
    [25.42, 13.70]
  ];

  const parts = new PartCollector();

  // 1. Grounded plinth & 2-story full OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, twoStoryTopY));

  // 2. 2-story SE wing overhanging roof slab
  const seRoofX = 30.74;
  const seRoofZ = 13.86;
  parts.addBox('eaveDark', 1.94, 0.018, 1.38, seRoofX, twoStoryTopY + 0.009, seRoofZ, 0, -0.012, 0);
  parts.addBox('concreteWhite', 1.98, 0.055, 1.42, seRoofX, twoStoryTopY + 0.045, seRoofZ, 0, -0.012, 0);
  parts.addBox('roofSlab', 1.88, 0.025, 1.32, seRoofX, twoStoryTopY + 0.082, seRoofZ, 0, -0.012, 0);

  // 3. 3rd-story main block & overhanging flat roof slab
  parts.add('wallCream', makeExtrudedRingGeo(upperOuter, [], twoStoryTopY, threeStoryTopY));
  const eaveOuter = offsetRing(upperOuter, 0.11);
  const roofInner = offsetRing(upperOuter, 0.06);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, [], threeStoryTopY - 0.008, threeStoryTopY + 0.012));
  parts.add('concreteWhite', makeExtrudedRingGeo(eaveOuter, [], threeStoryTopY + 0.012, threeStoryTopY + 0.072));
  parts.add('roofSlab', makeExtrudedRingGeo(roofInner, [], threeStoryTopY + 0.072, threeStoryTopY + 0.102));

  // 4. Perimeter facades, vertical piers, horizontal spandrels & brise-soleil bays
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len, nz = -dx / len;
    const tx = dx / len, tz = dz / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    const isSEWingSouth = nz > 0.8 && midX > 29.87;
    const isMainSouth = nz > 0.8 && midX >= 27.3 && midX <= 29.87;
    const isSWWingSouth = nz > 0.8 && midX < 27.3;
    const isEastFace = nx > 0.8 && len > 1.2;
    const stories = isSEWingSouth ? 2 : 3;

    // Horizontal spandrel bands per floor
    for (let fl = 1; fl < stories; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', len + 0.04, 0.065, 0.07, midX + nx * 0.028, sy, midZ + nz * 0.028, 0, rotY, 0);
    }

    if (isMainSouth) {
      // Left bay: 3-story vertical glass stairwell curtain wall (5 cols of mullions)
      const stairX = ax + tx * 0.42;
      const stairZ = az + tz * 0.42;
      const stairW = 0.62;
      const stairH = floorH * 2.86;
      const stairCy = floorY + floorH * 1.48;
      parts.addBox('frameDark', stairW, stairH, 0.032, stairX + nx * 0.01, stairCy, stairZ + nz * 0.01, 0, rotY, 0);
      parts.addBox('glassSlate', stairW - 0.03, stairH - 0.03, 0.036, stairX + nx * 0.014, stairCy, stairZ + nz * 0.014, 0, rotY, 0);
      for (let m = 1; m <= 4; m++) {
        const off = ((m / 5) - 0.5) * (stairW - 0.03);
        parts.addBox('concreteWhite', 0.018, stairH, 0.048, stairX + nx * 0.022 + tx * off, stairCy, stairZ + nz * 0.022 + tz * off, 0, rotY, 0);
      }

      // 4 full-height white structural piers framing 3 wide window bays
      const pierTs = [0.31, 0.53, 0.75, 0.97];
      for (const pt of pierTs) {
        const px = ax + dx * pt, pz = az + dz * pt;
        parts.addBox('concreteWhite', 0.075, floorH * 3 + 0.02, 0.11, px + nx * 0.045, floorY + floorH * 1.5, pz + nz * 0.045, 0, rotY, 0);
      }
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const bt = (pierTs[bIdx] + pierTs[bIdx + 1]) * 0.5;
        const bxPos = ax + dx * bt, bzPos = az + dz * bt;
        for (let fl = 0; fl < 3; fl++) {
          const y0 = floorY + fl * floorH + 0.07;
          const y1 = floorY + (fl + 1) * floorH - 0.045;
          addRecessedBay(parts, bxPos, bzPos, nx, nz, rotY, y0, y1, 0.44, 2);
        }
      }

      // Cantilevered upper balcony/accent box on right-hand 3rd floor
      const balX = ax + dx * 0.86 + nx * 0.09;
      const balZ = az + dz * 0.86 + nz * 0.09;
      parts.addBox('concreteWhite', 0.42, 0.12, 0.16, balX, floorY + floorH * 2.15, balZ, 0, rotY, 0);

      // Ground-floor entrance canopy & grounded steps to Quirino Ave sidewalk
      const entX = ax + dx * 0.48 + nx * 0.14;
      const entZ = az + dz * 0.48 + nz * 0.14;
      const entElev = getElevation(entX + nx * 0.12, entZ + nz * 0.12);
      parts.addBox('canopyDark', 1.05, 0.048, 0.30, entX, floorY + 0.28, entZ, 0, rotY, 0);
      parts.addBox('concreteWhite', 1.08, 0.024, 0.32, entX, floorY + 0.312, entZ, 0, rotY, 0);
      parts.addGroundedBox('plinth', 1.05, entElev - 0.08, floorY - 0.01, 0.24, entX, entZ, rotY);
      parts.addGroundedBox('plinth', 0.96, entElev - 0.08, floorY - 0.055, 0.12, entX + nx * 0.16, entZ + nz * 0.16, rotY);
    } else if (isSWWingSouth) {
      // SW 3-story facade: 4 bays with vertical white piers & 3 brise-soleil fins each
      const bays = 4;
      for (let p = 0; p <= bays; p++) {
        const pt = p / bays;
        parts.addBox('concreteWhite', 0.07, floorH * 3 + 0.02, 0.10, ax + dx * pt + nx * 0.04, floorY + floorH * 1.5, az + dz * pt + nz * 0.04, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const bt = (j + 0.5) / bays;
        for (let fl = 0; fl < 3; fl++) {
          addRecessedBay(parts, ax + dx * bt, az + dz * bt, nx, nz, rotY, floorY + fl * floorH + 0.07, floorY + (fl + 1) * floorH - 0.045, 0.36, 3);
        }
      }
    } else if (isSEWingSouth) {
      // SE 2-story wing along Quirino Ave
      const bays = 3;
      for (let p = 0; p <= bays; p++) {
        const pt = p / bays;
        parts.addBox('concreteWhite', 0.065, floorH * 2 + 0.02, 0.09, ax + dx * pt + nx * 0.035, floorY + floorH, az + dz * pt + nz * 0.035, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const bt = (j + 0.5) / bays;
        for (let fl = 0; fl < 2; fl++) {
          addRecessedBay(parts, ax + dx * bt, az + dz * bt, nx, nz, rotY, floorY + fl * floorH + 0.07, floorY + (fl + 1) * floorH - 0.045, 0.44, 2);
        }
      }
    } else if (isEastFace) {
      // East facade facing Africa Street: 2-story SE section (z > 13.25) + 3-story main section
      parts.addBox('concreteWhite', 0.08, floorH * 2 + 0.02, 0.11, ax + nx * 0.04, floorY + floorH, az + nz * 0.04, 0, rotY, 0);
      parts.addBox('concreteWhite', 0.08, floorH * 2 + 0.02, 0.11, bx + nx * 0.04, floorY + floorH, bz + nz * 0.04, 0, rotY, 0);
      for (let fl = 0; fl < 2; fl++) {
        addRecessedBay(parts, midX, midZ, nx, nz, rotY, floorY + fl * floorH + 0.07, floorY + (fl + 1) * floorH - 0.045, Math.min(1.45, len - 0.22), 5);
      }
    } else {
      // North rear, West, and side return walls
      const bays = Math.max(1, Math.round(len / 0.85));
      const bayW = Math.min(0.54, (len / bays) * 0.72);
      for (let p = 0; p <= bays; p++) {
        const pt = p / bays;
        parts.addBox('concreteWhite', 0.065, floorH * 3 + 0.02, 0.085, ax + dx * pt + nx * 0.032, floorY + floorH * 1.5, az + dz * pt + nz * 0.032, 0, rotY, 0);
      }
      for (let j = 0; j < bays; j++) {
        const bt = (j + 0.5) / bays;
        for (let fl = 0; fl < 3; fl++) {
          addRecessedBay(parts, ax + dx * bt, az + dz * bt, nx, nz, rotY, floorY + fl * floorH + 0.07, floorY + (fl + 1) * floorH - 0.045, bayW, 2);
        }
      }
    }
  }

  // 5. East 3rd-story recessed brise-soleil bay along Africa St (z = 11.25..13.25, x = 31.59)
  const east3MidZ = 12.25;
  const east3X = 31.59;
  parts.addBox('concreteWhite', 0.08, floorH + 0.02, 0.11, east3X + 0.04, twoStoryTopY + floorH * 0.5, 11.30, 0, -Math.PI / 2, 0);
  parts.addBox('concreteWhite', 0.08, floorH + 0.02, 0.11, east3X + 0.04, twoStoryTopY + floorH * 0.5, 13.20, 0, -Math.PI / 2, 0);
  addRecessedBay(parts, east3X, east3MidZ, 1, 0, -Math.PI / 2, twoStoryTopY + 0.07, threeStoryTopY - 0.045, 1.58, 6);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8b867d, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.85, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.82, flatShading: true }),
    roofSlab: new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.84, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.9, flatShading: true }),
    canopyDark: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.85, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.78, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x243847, roughness: 0.36, metalness: 0.2, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'slis', mats);

  // 6. Crisp 3D facade signage on South entrance canopy
  const sign = makeFacadeSign('SCHOOL OF LIBRARY AND INFORMATION STUDIES', {
    w: 1.55,
    h: 0.052,
    bgColor: '#2f3740',
    textColor: '#ffffff',
    fontScale: 0.82
  });
  if (sign) {
    sign.position.set(28.55, floorY + 0.305, 15.05);
    sign.rotation.y = 0.012;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
