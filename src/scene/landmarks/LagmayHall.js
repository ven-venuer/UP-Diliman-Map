import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeBrickTexture,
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

function addPunchedWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, winW, glassMat = 'glassSlate') {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', winW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox(glassMat, winW - 0.034, h - 0.034, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  // Central vertical mullion & horizontal transom
  parts.addBox('frameDark', 0.018, h - 0.016, 0.046, cx + nx * 0.015, cy, cz + nz * 0.015, 0, rotY, 0);
  parts.addBox('frameDark', winW - 0.02, 0.016, 0.046, cx + nx * 0.015, cy + h * 0.14, cz + nz * 0.015, 0, rotY, 0);
  // Subtle concrete sill
  parts.addBox('concreteTrim', winW + 0.04, 0.02, 0.055, cx + nx * 0.024, yBot - 0.01, cz + nz * 0.024, 0, rotY, 0);
}

function addRibbonBand(parts, ax, az, bx, bz, nx, nz, rotY, yBot, yTop, mullionCount, glassMat = 'glassGreen') {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;

  parts.addBox('frameDark', len, h, 0.032, midX + nx * 0.006, cy, midZ + nz * 0.006, 0, rotY, 0);
  parts.addBox(glassMat, Math.max(0.1, len - 0.03), h - 0.028, 0.036, midX + nx * 0.01, cy, midZ + nz * 0.01, 0, rotY, 0);
  // Thin vertical mullions
  for (let m = 1; m < mullionCount; m++) {
    const t = m / mullionCount;
    parts.addBox('concreteTrim', 0.016, h - 0.01, 0.044, ax + dx * t + nx * 0.015, cy, az + dz * t + nz * 0.015, 0, rotY, 0);
  }
  // Horizontal concrete sun-ledge / sill
  parts.addBox('concreteTrim', len + 0.04, 0.024, 0.068, midX + nx * 0.026, yBot - 0.012, midZ + nz * 0.026, 0, rotY, 0);
}

function addPitchedRoofSlab(parts, cx, cz, len, depth, baseY, peakH, rotY) {
  const halfD = depth * 0.5;
  const slopeAng = Math.atan2(peakH, halfD);
  const slopeW = Math.hypot(halfD, peakH) + 0.04;
  const sx = -Math.sin(rotY);
  const sz = Math.cos(rotY);
  const midH = baseY + peakH * 0.5;

  parts.addBox('roofSlate', len, 0.035, slopeW, cx + sx * (halfD * 0.5), midH, cz + sz * (halfD * 0.5), slopeAng, rotY, 0);
  parts.addBox('roofSlate', len, 0.035, slopeW, cx - sx * (halfD * 0.5), midH, cz - sz * (halfD * 0.5), -slopeAng, rotY, 0);
  parts.addBox('fasciaRed', len + 0.04, 0.04, 0.05, cx, baseY + peakH + 0.015, cz, 0, rotY, 0);
}

/**
 * Bespoke 1:1 low-poly model of Alfredo Lagmay Hall (osm-way-30605395).
 * Modeled from Street View references along M. Roxas Ave & Africa St:
 * - 3-story U-shaped concrete building on exact 9-vertex OSM footprint
 * - Signature maroon-red vertical structural fins & overhanging pitched roof with exposed rafters
 * - Recessed 3-story North entrance portico with freestanding red columns, steps & Lagmay Hall sign
 * - SE Psychology Annex wing along Africa St with red-brick ground piers, continuous ribbon glazing & open stairwell
 */
export function buildLagmayHall(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const stories = 3;
  const floorH = 0.35;
  const wallH = stories * floorH; // 1.05 (~10.5m)
  const topY = floorY + wallH;

  const parts = new PartCollector({ uvBuckets: { brickWall: 1.8 } });

  // 1. Grounded plinth & main 3-story cream concrete core on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging eaves: cream soffit + maroon-red fascia + flat roof base
  const eaveOuter = offsetRing(outer, 0.095);
  const roofInner = offsetRing(outer, 0.04);
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.012, topY + 0.016));
  parts.add('fasciaRed', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.016, topY + 0.062));
  parts.add('roofSlate', makeExtrudedRingGeo(roofInner, holes, topY + 0.062, topY + 0.09));

  // Pitched roof ridges over the main North bar and West wing (matching 04_e_africa_street_h270.jpg)
  addPitchedRoofSlab(parts, 30.25, 4.86, 6.72, 1.68, topY + 0.075, 0.14, 0);
  addPitchedRoofSlab(parts, 27.68, 6.50, 1.56, 1.88, topY + 0.075, 0.11, Math.PI / 2);

  // 3. Process each perimeter edge by compass orientation
  let northEntrance = null;

  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Horizontal floor spandrel bands
    for (let fl = 1; fl < stories; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteTrim', len + 0.04, 0.06, 0.048, midX + nx * 0.018, sy, midZ + nz * 0.018, 0, rotY, 0);
    }

    // Exposed eave rafters under the overhang
    const rafterCount = Math.max(2, Math.floor(len / 0.55));
    for (let r = 0; r <= rafterCount; r++) {
      const t = r / rafterCount;
      parts.addBox('concreteTrim', 0.026, 0.032, 0.09, ax + dx * t + nx * 0.045, topY - 0.025, az + dz * t + nz * 0.045, 0, rotY, 0);
    }

    if (nz < -0.7) {
      // NORTH FACADE (facing M. Roxas Ave):
      // Split across v1->v2 (West half, len ~3.39) and v2->v3 (East half, len ~3.26)
      const isWestHalf = midX < 30.31;
      if (isWestHalf) {
        // West half: 3 window bays on the West, then recessed entrance portico on the East end (t = 0.72..1.0)
        const finTs = [0.02, 0.24, 0.46, 0.68, 0.84, 0.99];
        for (const ft of finTs) {
          parts.addBox('finRed', 0.046, wallH + 0.02, 0.085, ax + dx * ft + nx * 0.038, floorY + wallH * 0.5, az + dz * ft + nz * 0.038, 0, rotY, 0);
        }
        for (let fl = 0; fl < stories; fl++) {
          const sy = floorY + fl * floorH;
          for (const wt of [0.13, 0.35, 0.57]) {
            addPunchedWindow(parts, ax + dx * wt, az + dz * wt, nx, nz, rotY, sy + 0.09, sy + 0.29, 0.52);
          }
          // Recessed dark lobby glazing inside the portico
          addPunchedWindow(parts, ax + dx * 0.84, az + dz * 0.84, nx, nz, rotY, sy + 0.06, sy + 0.30, 0.82, 'glassDark');
        }
        // Record portico center for steps + sign
        const px = ax + dx * 0.86;
        const pz = az + dz * 0.86;
        northEntrance = { x: px, z: pz, nx, nz, rotY };
      } else {
        // East half: 1 solid stairwell/wall bay next to portico (t ~0.10), then 4 window bays with red vertical fins
        const finTs = [0.18, 0.38, 0.58, 0.78, 0.98];
        for (const ft of finTs) {
          parts.addBox('finRed', 0.046, wallH + 0.02, 0.085, ax + dx * ft + nx * 0.038, floorY + wallH * 0.5, az + dz * ft + nz * 0.038, 0, rotY, 0);
        }
        for (let fl = 0; fl < stories; fl++) {
          const sy = floorY + fl * floorH;
          for (const wt of [0.28, 0.48, 0.68, 0.88]) {
            addPunchedWindow(parts, ax + dx * wt, az + dz * wt, nx, nz, rotY, sy + 0.09, sy + 0.29, 0.48);
          }
        }
      }
    } else if (nx > 0.7 && midX > 33.0) {
      // EAST FACADE (facing Africa St, len ~3.30):
      // North-East half (t = 0.0..0.46) has maroon-red vertical fins & punched windows;
      // South-East wing (t = 0.52..1.0) has red-brick ground piers, recessed gate, & continuous ribbon glazing
      for (const ft of [0.02, 0.16, 0.30, 0.44]) {
        parts.addBox('finRed', 0.046, wallH + 0.02, 0.085, ax + dx * ft + nx * 0.038, floorY + wallH * 0.5, az + dz * ft + nz * 0.038, 0, rotY, 0);
      }
      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        for (const wt of [0.09, 0.23, 0.37]) {
          addPunchedWindow(parts, ax + dx * wt, az + dz * wt, nx, nz, rotY, sy + 0.09, sy + 0.29, 0.34);
        }
      }

      // Small 1-story covered shed at NE corner (visible in 04_e_africa_street_h270.jpg)
      const shedX = ax + dx * 0.06 + nx * 0.11;
      const shedZ = az + dz * 0.06 + nz * 0.11;
      const shedDem = getElevation(shedX, shedZ);
      parts.addBox('wallCream', 0.28, Math.max(0.18, floorY + 0.22 - shedDem), 0.18, shedX, (shedDem + floorY + 0.22) * 0.5, shedZ, 0, rotY, 0);
      parts.addBox('roofSlate', 0.34, 0.025, 0.24, shedX, floorY + 0.24, shedZ, 0.14, rotY, 0);

      // Connector gate wall (t = 0.44..0.54)
      const gateX = ax + dx * 0.49;
      const gateZ = az + dz * 0.49;
      parts.addBox('frameDark', 0.26, 0.26, 0.04, gateX + nx * 0.015, floorY + 0.13, gateZ + nz * 0.015, 0, rotY, 0);

      // SE Wing: red-brick ground piers + recessed gate + 3 stories of continuous ribbon windows
      const seStartT = 0.54;
      const seEndT = 0.99;
      const sAx = ax + dx * seStartT;
      const sAz = az + dz * seStartT;
      const sBx = ax + dx * seEndT;
      const sBz = az + dz * seEndT;

      // Brick ground-floor piers at SE wing corners & gate jamb
      for (const bt of [0.56, 0.66, 0.97]) {
        const px = ax + dx * bt + nx * 0.022;
        const pz = az + dz * bt + nz * 0.022;
        parts.addBox('brickWall', 0.16, floorH - 0.02, 0.065, px, floorY + floorH * 0.5, pz, 0, rotY, 0);
      }
      // Recessed dark entrance gate on SE wing
      parts.addBox('frameDark', 0.22, 0.26, 0.045, ax + dx * 0.61 + nx * 0.01, floorY + 0.13, az + dz * 0.61 + nz * 0.01, 0, rotY, 0);

      // Ribbon windows: ground floor (right of gate) + 2nd & 3rd floors full span
      addRibbonBand(parts, ax + dx * 0.69, az + dz * 0.69, sBx, sBz, nx, nz, rotY, floorY + 0.04, floorY + 0.28, 5, 'glassGreen');
      for (let fl = 1; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        addRibbonBand(parts, sAx, sAz, sBx, sBz, nx, nz, rotY, sy + 0.07, sy + 0.28, 7, 'glassGreen');
      }
    } else if (nx < -0.7 && midX < 27.5) {
      // WEST FACADE (facing service driveway / Palma Annex, len ~3.35):
      const finTs = [0.02, 0.21, 0.40, 0.60, 0.80, 0.98];
      for (const ft of finTs) {
        parts.addBox('finRed', 0.046, wallH + 0.02, 0.085, ax + dx * ft + nx * 0.038, floorY + wallH * 0.5, az + dz * ft + nz * 0.038, 0, rotY, 0);
      }
      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        for (const wt of [0.115, 0.305, 0.50, 0.70, 0.89]) {
          addPunchedWindow(parts, ax + dx * wt, az + dz * wt, nx, nz, rotY, sy + 0.09, sy + 0.29, 0.44);
        }
      }
    } else if (nz > 0.7 && midX > 32.0 && midZ > 7.0) {
      // SE WING SOUTH FACADE (facing South, 05_se_africa_street_h303.jpg):
      // Brick corner piers on East side + continuous 3-story ribbon windows + exterior stairwell bay on West end
      parts.addBox('brickWall', 0.16, floorH - 0.02, 0.065, ax + dx * 0.06 + nx * 0.022, floorY + floorH * 0.5, az + dz * 0.06 + nz * 0.022, 0, rotY, 0);
      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        const t0 = fl === 0 ? 0.14 : 0.04;
        addRibbonBand(parts, ax + dx * t0, az + dz * t0, ax + dx * 0.82, az + dz * 0.82, nx, nz, rotY, sy + 0.07, sy + 0.28, 4, 'glassGreen');
      }
      // Exterior open stairwell bay at SW corner of SE wing
      const stX = ax + dx * 0.91 + nx * 0.04;
      const stZ = az + dz * 0.91 + nz * 0.04;
      parts.addBox('frameDark', 0.22, wallH - 0.05, 0.06, stX, floorY + wallH * 0.5, stZ, 0, rotY, 0);
    } else {
      // COURTYARD & SW WING FACADES:
      const bays = Math.max(2, Math.round(len / 0.65));
      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        for (let j = 0; j < bays; j++) {
          const wt = (j + 0.5) / bays;
          addPunchedWindow(parts, ax + dx * wt, az + dz * wt, nx, nz, rotY, sy + 0.09, sy + 0.29, Math.min(0.42, (len / bays) * 0.68));
        }
      }
    }
  }

  // 4. North Entrance Steps, Portico Landing & Crisp Facade Sign
  if (northEntrance) {
    const { x: ex, z: ez, nx, nz, rotY } = northEntrance;
    const groundY = getElevation(ex + nx * 0.24, ez + nz * 0.24);
    const stepBase = groundY - 0.25;
    for (let s = 0; s < 3; s++) {
      const sy = floorY - s * 0.048;
      if (sy <= groundY - 0.02) break;
      const dist = 0.09 + s * 0.08;
      parts.addBox('plinth', 0.88, sy - stepBase, 0.10, ex + nx * dist, (stepBase + sy) * 0.5, ez + nz * dist, 0, rotY, 0);
    }
    // Flanking planter curbs at portico entry
    for (const side of [-0.52, 0.52]) {
      const px = ex + Math.cos(-rotY) * side + nx * 0.14;
      const pz = ez + Math.sin(-rotY) * side + nz * 0.14;
      const pDem = getElevation(px, pz);
      parts.addBox('plinth', 0.14, Math.max(0.08, floorY - pDem + 0.02), 0.28, px, (pDem + floorY) * 0.5, pz, 0, rotY, 0);
    }
  }

  const brick = makeBrickTexture();
  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xeae5dc, roughness: 0.84, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xded9ce, roughness: 0.85, flatShading: true }),
    finRed: new THREE.MeshStandardMaterial({ color: 0x8c3931, roughness: 0.78, flatShading: true }),
    fasciaRed: new THREE.MeshStandardMaterial({ color: 0x862c25, roughness: 0.8, flatShading: true }),
    brickWall: new THREE.MeshStandardMaterial({
      color: brick.map ? 0xffffff : 0x9e4b3a,
      map: brick.map || null,
      bumpMap: brick.bumpMap || null,
      bumpScale: 0.015,
      roughness: 0.86,
      flatShading: true
    }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x50565c, roughness: 0.88, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.76, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x243740, roughness: 0.34, metalness: 0.22, flatShading: true }),
    glassGreen: new THREE.MeshStandardMaterial({ color: 0x29493f, roughness: 0.32, metalness: 0.2, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x162228, roughness: 0.38, metalness: 0.18, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'lagmay-hall', mats);

  // Add crisp 3D facade sign above North portico if running in browser
  if (northEntrance && typeof document !== 'undefined') {
    const sign = makeFacadeSign('ALFREDO LAGMAY HALL', {
      w: 0.92,
      h: 0.14,
      color: '#f5f1e8',
      bgColor: '#7a2621',
      borderColor: '#d9cfc0',
      subtitle: 'Department of Psychology',
      dividerColor: '#c9a66b'
    });
    sign.position.set(
      northEntrance.x + northEntrance.nx * 0.055,
      topY - 0.06,
      northEntrance.z + northEntrance.nz * 0.055
    );
    sign.rotation.y = Math.atan2(northEntrance.nx, northEntrance.nz);
    group.add(sign);
  }

  return group;
}
