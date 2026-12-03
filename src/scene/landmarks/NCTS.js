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

function addTwinWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, glassMat = 'glassDark') {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const unitW = Math.min(0.21, bayW * 0.42);
  const gap = unitW * 0.56;
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);

  for (const s of [-1, 1]) {
    const ux = cx + tx * (s * gap);
    const uz = cz + tz * (s * gap);
    parts.addBox('frameDark', unitW, h, 0.036, ux + nx * 0.008, cy, uz + nz * 0.008, 0, rotY, 0);
    parts.addBox(glassMat, unitW - 0.024, h - 0.024, 0.04, ux + nx * 0.012, cy, uz + nz * 0.012, 0, rotY, 0);
    // Vertical & horizontal mullions
    for (const mx of [-0.28, 0.28]) {
      const off = mx * (unitW - 0.024);
      parts.addBox('frameDark', 0.012, h - 0.02, 0.046, ux + nx * 0.014 + tx * off, cy, uz + nz * 0.014 + tz * off, 0, rotY, 0);
    }
    parts.addBox('frameDark', unitW - 0.02, 0.012, 0.046, ux + nx * 0.014, cy + h * 0.08, uz + nz * 0.014, 0, rotY, 0);
  }
  // Concrete sill & lintel trim
  parts.addBox('concreteTrim', bayW * 0.92, 0.018, 0.052, cx + nx * 0.02, yBot - 0.009, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW * 0.94, 0.018, 0.058, cx + nx * 0.024, yTop + 0.009, cz + nz * 0.024, 0, rotY, 0);
}

function addEntranceDoors(parts, cx, cz, nx, nz, rotY, floorY, w = 0.36, h = 0.27) {
  const cy = floorY + h * 0.5;
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  parts.addBox('interiorDark', w + 0.04, h + 0.02, 0.05, cx + nx * 0.004, cy, cz + nz * 0.004, 0, rotY, 0);
  parts.addBox('frameDark', w + 0.02, h + 0.015, 0.04, cx + nx * 0.014, cy, cz + nz * 0.014, 0, rotY, 0);
  parts.addBox('glassDark', w - 0.02, h - 0.02, 0.044, cx + nx * 0.018, cy, cz + nz * 0.018, 0, rotY, 0);
  for (const off of [-w * 0.25, 0, w * 0.25]) {
    parts.addBox('frameDark', 0.014, h - 0.01, 0.05, cx + nx * 0.02 + tx * off, cy, cz + nz * 0.02 + tz * off, 0, rotY, 0);
  }
}

/**
 * 1:1 low-poly model of the National Center for Transportation Studies (osm-rel-2021715).
 * - Preserves exact 10-vertex OSM outer footprint + central courtyard hole
 * - 2-story brutalist/modernist concrete structure (~6.8m walls + deep cantilevered roof fascia)
 * - Signature projecting roof-beam brackets at every structural bay column
 * - South facade: red-brick 2nd-floor spandrel panels & low red-brick planter base with AC pads
 * - West facade: recessed ground-floor service carport/garage bay & low red-brick planter
 * - East facade: main entrance lobby canopy, grounded steps/walkway, & UP NCTS signage
 */
export function buildNCTS(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.02;
  const wallH = 0.68; // 2 stories (~6.8m at 1u = 10m)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth, main 2-story concrete mass, & cantilevered roof overhang
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallConcrete', makeExtrudedRingGeo(outer, holes, floorY, topY));

  const eaveOuter = offsetRing(outer, 0.09);
  const roofInner = offsetRing(outer, 0.05);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.01, topY + 0.014));
  parts.add('fasciaConcrete', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.014, topY + 0.115));
  parts.add('roofConcrete', makeExtrudedRingGeo(roofInner, holes, topY + 0.115, topY + 0.145));

  // Courtyard ground slab
  if (holes[0] && holes[0].length >= 3) {
    parts.add('plinth', makeExtrudedRingGeo(holes[0], [], subBotY, floorY - 0.02));
  }

  let entranceEdge = null;

  // 2. Perimeter structural columns, roof-beam brackets, spandrels, & facade bays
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
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    const isSouth = nz > 0.8 && len > 1.0;
    const isWest = nx < -0.8 && len > 2.5;
    const isNorth = nz < -0.8 && len > 2.5;
    const isEastEntrance = nx > 0.8 && midX > 19.5;
    const isEastWing = nx > 0.8 && midX <= 19.5 && len > 0.9;

    // 2nd-floor concrete spandrel band
    parts.addBox('fasciaConcrete', len + 0.04, 0.075, 0.06, midX + nx * 0.026, floorY + 0.34, midZ + nz * 0.026, 0, rotY, 0);

    const bayCount = Math.max(1, Math.round(len / 0.56));
    const bayW = len / bayCount;

    // Structural pilasters & projecting roof-beam brackets
    if (len >= 0.7) {
      for (let c = 0; c <= bayCount; c++) {
        const t = c / bayCount;
        const px = ax + dx * t;
        const pz = az + dz * t;
        parts.addBox('wallConcrete', 0.046, wallH + 0.02, 0.068, px + nx * 0.024, floorY + wallH * 0.5, pz + nz * 0.024, 0, rotY, 0);
        // Signature brutalist roof-beam fin projecting from fascia
        parts.addBox('fasciaConcrete', 0.048, 0.112, 0.10, px + nx * 0.075, topY + 0.064, pz + nz * 0.075, 0, rotY, 0);
      }
    }

    if (isSouth) {
      // Low red-brick planter wall grounded along South facade
      parts.addGroundedBox('brickRed', len + 0.04, subBotY, floorY + 0.07, 0.12, midX + nx * 0.08, midZ + nz * 0.08, rotY);
      parts.addBox('concreteTrim', len + 0.06, 0.018, 0.136, midX + nx * 0.08, floorY + 0.079, midZ + nz * 0.08, 0, rotY, 0);

      for (let j = 0; j < bayCount; j++) {
        const t = (j + 0.5) / bayCount;
        const px = ax + dx * t;
        const pz = az + dz * t;
        // 2nd-floor windows + signature red-brick spandrel box
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.44, floorY + 0.62, bayW);
        parts.addBox('brickRed', bayW - 0.06, 0.076, 0.056, px + nx * 0.036, floorY + 0.39, pz + nz * 0.036, 0, rotY, 0);
        parts.addBox('concreteTrim', bayW - 0.04, 0.016, 0.064, px + nx * 0.04, floorY + 0.432, pz + nz * 0.04, 0, rotY, 0);
        // 1st-floor windows (alternating subtle green blind tint)
        const gMat = j % 2 === 0 ? 'glassGreenTint' : 'glassDark';
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.29, bayW, gMat);
        // AC condenser units on concrete pedestals
        if (j === 1 || j === 3 || j === 5) {
          parts.addBox('concreteTrim', 0.11, 0.06, 0.08, px + nx * 0.12, floorY + 0.10, pz + nz * 0.12, 0, rotY, 0);
          parts.addBox('frameDark', 0.085, 0.065, 0.055, px + nx * 0.12, floorY + 0.16, pz + nz * 0.12, 0, rotY, 0);
        }
      }
    } else if (isWest) {
      // West facade: 2nd-floor windows + ground-floor carport bay (north-center) & brick planter (south half)
      const carportIdx = Math.floor(bayCount * 0.65);
      for (let j = 0; j < bayCount; j++) {
        const t = (j + 0.5) / bayCount;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.44, floorY + 0.62, bayW);

        if (j === carportIdx) {
          // Recessed open carport/garage bay
          addEntranceDoors(parts, px, pz, nx, nz, rotY, floorY - 0.01, bayW * 0.82, 0.28);
          const demY = getElevation(px + nx * 0.22, pz + nz * 0.22);
          parts.addGroundedBox('plinth', bayW, subBotY, demY + 0.01, 0.28, px + nx * 0.14, pz + nz * 0.14, rotY);
        } else {
          addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.29, bayW);
          if (j < carportIdx) {
            parts.addGroundedBox('brickRed', bayW, subBotY, floorY + 0.06, 0.11, px + nx * 0.075, pz + nz * 0.075, rotY);
            parts.addBox('concreteTrim', bayW + 0.01, 0.016, 0.125, px + nx * 0.075, floorY + 0.068, pz + nz * 0.075, 0, rotY, 0);
          }
        }
      }
    } else if (isEastEntrance) {
      // East main entrance pavilion (edges 1 & 2)
      for (let j = 0; j < bayCount; j++) {
        const t = (j + 0.5) / bayCount;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.44, floorY + 0.62, bayW);

        if (i === 1 && j === bayCount - 1) {
          // Main entrance glass double doors + projecting canopy + grounded steps
          addEntranceDoors(parts, px, pz, nx, nz, rotY, floorY, 0.42, 0.28);
          parts.addBox('fasciaConcrete', 0.96, 0.055, 0.24, px + nx * 0.12, floorY + 0.33, pz + nz * 0.12, 0, rotY, 0);
          parts.addBox('eaveDark', 0.92, 0.014, 0.21, px + nx * 0.11, floorY + 0.298, pz + nz * 0.11, 0, rotY, 0);
          const stepBaseY = getElevation(px + nx * 0.35, pz + nz * 0.35);
          parts.addGroundedBox('plinth', 0.88, subBotY, Math.max(stepBaseY + 0.015, floorY - 0.02), 0.34, px + nx * 0.17, pz + nz * 0.17, rotY);
          entranceEdge = { x: px + nx * 0.245, y: floorY + 0.332, z: pz + nz * 0.245, rotY };
        } else {
          addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.29, bayW);
        }
      }
    } else if (isNorth || isEastWing) {
      for (let j = 0; j < bayCount; j++) {
        const t = (j + 0.5) / bayCount;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.44, floorY + 0.62, bayW);
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.29, bayW);
      }
    }
  }

  // 3. Courtyard interior wall bays
  if (holes[0] && holes[0].length >= 3) {
    const hole = holes[0];
    for (let i = 0; i < hole.length; i++) {
      const [ax, az] = hole[i];
      const [bx, bz] = hole[(i + 1) % hole.length];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      // Hole is CCW here, so inward into courtyard is left-hand normal (-dz/len, dx/len)
      const nx = -dz / len;
      const nz = dx / len;
      const rotY = -Math.atan2(dz, dx) + Math.PI;
      const bays = Math.max(2, Math.round(len / 0.6));
      const bayW = len / bays;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.44, floorY + 0.61, bayW);
        addTwinWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.28, bayW);
      }
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8a847b, roughness: 0.92, flatShading: true }),
    wallConcrete: new THREE.MeshStandardMaterial({ color: 0xc8c1b4, roughness: 0.88, flatShading: true }),
    fasciaConcrete: new THREE.MeshStandardMaterial({ color: 0xb7afa1, roughness: 0.9, flatShading: true }),
    roofConcrete: new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.92, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.84, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({ color: 0xa24634, roughness: 0.86, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x242a30, roughness: 0.78, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x181b1e, roughness: 0.95, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x223642, roughness: 0.35, metalness: 0.22, flatShading: true }),
    glassGreenTint: new THREE.MeshStandardMaterial({ color: 0x2a4a3a, roughness: 0.4, metalness: 0.18, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'ncts', mats);

  // 4. Crisp East entrance fascia signage
  if (entranceEdge) {
    const sign = makeFacadeSign('UP NCTS', 0.88, 0.052, {
      subtitle: 'NATIONAL CENTER FOR TRANSPORTATION STUDIES',
      color: '#231f1b',
      bgColor: '#dfd8ca',
      borderColor: '#7b181c',
      dividerColor: '#7b181c',
      fontScale: 0.92
    });
    if (sign) {
      sign.position.set(entranceEdge.x, entranceEdge.y, entranceEdge.z);
      sign.rotation.y = entranceEdge.rotY;
      group.add(sign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
