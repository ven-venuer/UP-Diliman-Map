import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo
} from './landmarkUtils.js';

/**
 * Adds a recessed window bay with interior backing, glass pane, sill, and vertical mullions
 * along segment (ax, az) -> (bx, bz) with outward normal (nx, nz).
 */
function addRecessedWindowBay(parts, ax, az, bx, bz, nx, nz, yBot, yTop, cols, mullionMat, wallMat, sillH = 0) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.16) return;
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;
  const rotY = -Math.atan2(dz, dx);

  if (sillH > 0) {
    parts.addBox(wallMat, len, sillH, 0.06, midX - nx * 0.01, yBot + sillH * 0.5, midZ - nz * 0.01, 0, rotY, 0);
  }

  const gBot = yBot + sillH;
  const gH = Math.max(0.05, yTop - gBot);
  const gMidY = (gBot + yTop) * 0.5;

  // Deep interior backing & glass pane
  parts.addBox('interiorDark', len, gH, 0.05, midX - nx * 0.035, gMidY, midZ - nz * 0.035, 0, rotY, 0);
  parts.addBox('glassSlate', len - 0.02, gH - 0.015, 0.025, midX - nx * 0.015, gMidY, midZ - nz * 0.015, 0, rotY, 0);

  // Perimeter frame & vertical mullions
  parts.addBox(mullionMat, len, 0.018, 0.04, midX - nx * 0.01, yTop - 0.008, midZ - nz * 0.01, 0, rotY, 0);
  parts.addBox(mullionMat, len, 0.018, 0.04, midX - nx * 0.01, gBot + 0.008, midZ - nz * 0.01, 0, rotY, 0);

  for (let c = 0; c <= cols; c++) {
    const t = c / cols;
    const mx = ax + dx * t - nx * 0.01;
    const mz = az + dz * t - nz * 0.01;
    const mw = c === 0 || c === cols ? 0.024 : 0.014;
    parts.addBox(mullionMat, mw, gH, 0.038, mx, gMidY, mz, 0, rotY, 0);
  }
}

/**
 * Adds a colonnade of structural piers + recessed window bays along a facade segment.
 */
function addBayedFacade(parts, ax, az, bx, bz, nx, nz, yBot, yTop, bays, pierMat, mullionMat, wallMat, sillH, pierW = 0.065, pierD = 0.08) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const rotY = -Math.atan2(dz, dx);
  const h = yTop - yBot;
  const midY = (yBot + yTop) * 0.5;

  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    const px = ax + dx * t + nx * (pierD * 0.15);
    const pz = az + dz * t + nz * (pierD * 0.15);
    parts.addBox(pierMat, pierW, h, pierD, px, midY, pz, 0, rotY, 0);

    if (i < bays) {
      const t0 = i / bays + (pierW * 0.5) / len;
      const t1 = (i + 1) / bays - (pierW * 0.5) / len;
      if (t1 > t0 + 0.01) {
        addRecessedWindowBay(
          parts,
          ax + dx * t0, az + dz * t0,
          ax + dx * t1, az + dz * t1,
          nx, nz, yBot, yTop, 3, mullionMat, wallMat, sillH
        );
      }
    }
  }
}

/**
 * Offsets a closed polygon ring outward (or inward if negative) along edge normals.
 * Assumes CW winding in (x, z) where outward normal is (dz/len, -dx/len).
 */
function offsetRingCW(ring, dist) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = ring[(i - 1 + n) % n];
    const [cx, cz] = ring[i];
    const [nxp, nzp] = ring[(i + 1) % n];

    const d1x = cx - px, d1z = cz - pz;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const n1x = d1z / l1, n1z = -d1x / l1;

    const d2x = nxp - cx, d2z = nzp - cz;
    const l2 = Math.hypot(d2x, d2z) || 1;
    const n2x = d2z / l2, n2z = -d2x / l2;

    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const dot = Math.max(0.5, bx * n1x + bz * n1z);
    const scale = dist / dot;
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

/**
 * 1:1 low-poly model of the UP Diliman School of Urban & Regional Planning (`surp`, OSM `way-370292333`).
 * Modeled from Street View refs (`01`–`08`) over the exact 12-vertex H-shaped OSM footprint:
 * - Grounded concrete & stone retaining plinth (`subBotY` to `floorY`) following the E-to-W Emilio Jacinto slope
 * - North Wing (1-storey modernist pavilion facing Magsaysay Ave): cream walls, 10 recessed window bays,
 *   driveway portico canopy, east parking canopy, and overhanging dark-charcoal flat roof
 * - Central Connecting Bridge (1-storey courtyard link): recessed glazing & pierced concrete breeze-block screen
 * - South Wing (3-storey brutalist MINUTE academic block): recessed 1F colonnade, signature projecting weathered-grey
 *   concrete 2F & 3F balcony/spandrel bands, recessed ribbon galleries, deep overhanging roof fascia, and solid end shear walls
 */
export function buildSURP(b) {
  const o = b.outer;
  if (!o || o.length < 12) return null;

  const mats = {
    concretePlinth: new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.92, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.86, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf2ede3, roughness: 0.84, flatShading: true }),
    concreteBrutalist: new THREE.MeshStandardMaterial({ color: 0x9b9589, roughness: 0.90, flatShading: true }),
    mullionCream: new THREE.MeshStandardMaterial({ color: 0xd6cfc0, roughness: 0.72, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.58, metalness: 0.22, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x20313d, roughness: 0.28, metalness: 0.24, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x161a1e, roughness: 0.94, flatShading: true }),
    roofCharcoal: new THREE.MeshStandardMaterial({ color: 0x383b40, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x4f5359, roughness: 0.88, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(o);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;

  // 1. Grounded foundation & west-side retaining plinth across exact 12-vertex OSM footprint
  parts.add('concretePlinth', makeExtrudedRingGeo(o, b.holes, subBotY, floorY + 0.03));

  // Sub-polygons from the 12-vertex CW footprint:
  // North Wing: o[7], o[8], o[9], o[10], o[11], o[0]
  // Central Link: o[0], o[1], o[6], o[7]
  // South Wing: o[1], o[2], o[3], o[4], o[5], o[6]
  const northRing = [o[7], o[8], o[9], o[10], o[11], o[0]];
  const linkRing = [o[0], o[1], o[6], o[7]];
  const southRing = [o[1], o[2], o[3], o[4], o[5], o[6]];

  // =========================================================================
  // 2. NORTH WING — 1-Storey Modernist Pavilion (facing Magsaysay Ave)
  // =========================================================================
  const northWallH = 0.37; // 3.7m 1-storey pavilion
  const northTopY = floorY + northWallH;

  // Core cream wall mass slightly inset so 3D bays and piers read cleanly
  const northCore = offsetRingCW(northRing, -0.025);
  parts.add('concreteCream', makeExtrudedRingGeo(northCore, null, floorY + 0.02, northTopY));

  // North facade (o[9] -> o[10], 55.2m facing Magsaysay Ave, outward normal ~ (0, -1))
  {
    const [ax, az] = o[9];
    const [bx, bz] = o[10];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    addBayedFacade(
      parts, ax, az, bx, bz, nx, nz,
      floorY + 0.03, northTopY - 0.02, 10,
      'concreteWhite', 'mullionCream', 'concreteCream', 0.09, 0.065, 0.075
    );

    // Driveway entrance portico canopy aligned to Magsaysay Ave gate (t ~ 0.62, refs `01`, `08`)
    const entT = 0.62;
    const ex = ax + dx * entT;
    const ez = az + dz * entT;
    const rotY = -Math.atan2(dz, dx);
    parts.addBox('concreteWhite', 0.62, 0.045, 0.24, ex + nx * 0.12, northTopY - 0.035, ez + nz * 0.12, 0, rotY, 0);
    parts.addBox('eaveDark', 0.58, 0.015, 0.20, ex + nx * 0.11, northTopY - 0.058, ez + nz * 0.11, 0, rotY, 0);
    // Portico columns & concrete landing step
    const tx = dx / len, tz = dz / len;
    for (const s of [-0.26, 0.26]) {
      parts.addBox('concreteWhite', 0.035, northWallH - 0.06, 0.035, ex + tx * s + nx * 0.20, floorY + 0.17, ez + tz * s + nz * 0.20, 0, rotY, 0);
    }
    parts.addBox('concretePlinth', 0.68, 0.04, 0.26, ex + nx * 0.13, floorY + 0.01, ez + nz * 0.13, 0, rotY, 0);
  }

  // South courtyard faces of North Wing (o[11] -> o[0] east, o[7] -> o[8] west)
  for (const [pA, pB, bays] of [[o[11], o[0], 6], [o[7], o[8], 2]]) {
    const [ax, az] = pA;
    const [bx, bz] = pB;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    addBayedFacade(
      parts, ax, az, bx, bz, dz / len, -dx / len,
      floorY + 0.03, northTopY - 0.02, bays,
      'concreteWhite', 'mullionCream', 'concreteCream', 0.09, 0.06, 0.07
    );
  }

  // East end of North Wing (o[10] -> o[11], facing parking/service road, ref `02`)
  {
    const [ax, az] = o[10];
    const [bx, bz] = o[11];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    addBayedFacade(
      parts, ax, az, bx, bz, nx, nz,
      floorY + 0.03, northTopY - 0.02, 2,
      'concreteWhite', 'mullionCream', 'concreteCream', 0.10, 0.065, 0.075
    );
    // Projecting flat concrete side entry canopy seen in `02_ne_magsaysay_avenue_h219.jpg`
    const cx = (ax + bx) * 0.5;
    const cz = (az + bz) * 0.5;
    parts.addBox('concreteWhite', 0.72, 0.045, 0.34, cx + nx * 0.17, northTopY - 0.06, cz + nz * 0.17, 0, rotY, 0);
    parts.addBox('eaveDark', 0.68, 0.015, 0.30, cx + nx * 0.16, northTopY - 0.082, cz + nz * 0.16, 0, rotY, 0);
  }

  // West end of North Wing (o[8] -> o[9], facing Emilio Jacinto St, refs `06`, `07`)
  {
    const [ax, az] = o[8];
    const [bx, bz] = o[9];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    addRecessedWindowBay(
      parts,
      ax + dx * 0.15, az + dz * 0.15,
      ax + dx * 0.85, az + dz * 0.85,
      dz / len, -dx / len,
      floorY + 0.22, northTopY - 0.04, 4, 'mullionCream', 'concreteCream', 0
    );
  }

  // Overhanging dark-charcoal flat roof on North Wing (`01`, `08`)
  const northRoofOuter = offsetRingCW(northRing, 0.13);
  const northSoffitOuter = offsetRingCW(northRing, 0.11);
  parts.add('eaveDark', makeExtrudedRingGeo(northSoffitOuter, null, northTopY - 0.02, northTopY + 0.005));
  parts.add('roofCharcoal', makeExtrudedRingGeo(northRoofOuter, null, northTopY + 0.005, northTopY + 0.08));

  // =========================================================================
  // 3. CENTRAL CONNECTING BRIDGE — 1-Storey Courtyard Link (ref `06`)
  // =========================================================================
  const linkCore = offsetRingCW(linkRing, -0.02);
  parts.add('concreteCream', makeExtrudedRingGeo(linkCore, null, floorY + 0.02, northTopY));
  parts.add('roofCharcoal', makeExtrudedRingGeo(offsetRingCW(linkRing, 0.08), null, northTopY, northTopY + 0.07));

  // West breeze-block screen & east glazed passage (o[6]->o[7] west, o[0]->o[1] east)
  {
    const [ax, az] = o[6];
    const [bx, bz] = o[7];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    parts.addBox('interiorDark', len * 0.86, 0.28, 0.04, (ax + bx) * 0.5 - nx * 0.02, floorY + 0.18, (az + bz) * 0.5 - nz * 0.02, 0, rotY, 0);
    // Pierced concrete screen grille bars
    for (let i = 1; i <= 7; i++) {
      const t = 0.08 + (i / 8) * 0.84;
      parts.addBox('concreteWhite', 0.022, 0.28, 0.045, ax + dx * t + nx * 0.005, floorY + 0.18, az + dz * t + nz * 0.005, 0, rotY, 0);
    }
    for (const ry of [floorY + 0.11, floorY + 0.18, floorY + 0.25]) {
      parts.addBox('concreteWhite', len * 0.86, 0.02, 0.045, (ax + bx) * 0.5 + nx * 0.005, ry, (az + bz) * 0.5 + nz * 0.005, 0, rotY, 0);
    }
  }
  {
    const [ax, az] = o[0];
    const [bx, bz] = o[1];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    addRecessedWindowBay(parts, ax + dx * 0.1, az + dz * 0.1, ax + dx * 0.9, az + dz * 0.9, dz / len, -dx / len, floorY + 0.04, northTopY - 0.04, 3, 'mullionCream', 'concreteCream', 0.06);
  }

  // =========================================================================
  // 4. SOUTH WING — 3-Storey Brutalist Weathered-Concrete Block (`03`, `04`, `05`)
  // =========================================================================
  const floorH = 0.35; // 3.5m per storey -> 1.05m total wall height
  const y1Top = floorY + floorH;
  const y2Top = floorY + floorH * 2;
  const y3Top = floorY + floorH * 3;
  const southRoofTop = y3Top + 0.13;

  // Recessed interior core across all 3 storeys so balconies & columns project cleanly
  const southRecessed = offsetRingCW(southRing, -0.075);
  parts.add('interiorDark', makeExtrudedRingGeo(southRecessed, null, floorY + 0.02, y3Top));

  // Signature projecting 2F & 3F solid weathered-grey concrete balcony/spandrel bands
  const spandrelRing = offsetRingCW(southRing, 0.025);
  parts.add('concreteBrutalist', makeExtrudedRingGeo(spandrelRing, null, y1Top - 0.01, y1Top + 0.165));
  parts.add('concreteBrutalist', makeExtrudedRingGeo(spandrelRing, null, y2Top - 0.01, y2Top + 0.165));

  // Deep overhanging roof fascia / parapet & recessed dark soffit
  const southRoofRing = offsetRingCW(southRing, 0.065);
  const southSoffitRing = offsetRingCW(southRing, 0.04);
  parts.add('eaveDark', makeExtrudedRingGeo(southSoffitRing, null, y3Top - 0.02, y3Top + 0.01));
  parts.add('concreteBrutalist', makeExtrudedRingGeo(southRoofRing, null, y3Top + 0.01, southRoofTop));
  parts.add('roofDeck', makeExtrudedRingGeo(offsetRingCW(southRing, 0.01), null, southRoofTop - 0.01, southRoofTop + 0.015));

  // Long North & South facades of the 3-storey wing:
  // South main facade: o[3] -> o[4] (55.2m, 10 bays)
  // North courtyard faces: o[1] -> o[2] (31.7m, 6 bays), o[5] -> o[6] (13.2m, 2 bays)
  const southLongFaces = [
    [o[3], o[4], 10],
    [o[1], o[2], 6],
    [o[5], o[6], 2]
  ];

  for (const [pA, pB, bays] of southLongFaces) {
    const [ax, az] = pA;
    const [bx, bz] = pB;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    // 1F Recessed gallery + proud structural concrete piers (`03`, `04`)
    addBayedFacade(
      parts,
      ax - nx * 0.04, az - nz * 0.04,
      bx - nx * 0.04, bz - nz * 0.04,
      nx, nz,
      floorY + 0.02, y1Top - 0.01, bays,
      'concreteBrutalist', 'mullionDark', 'concreteBrutalist', 0.075, 0.08, 0.10
    );

    // 2F & 3F Recessed horizontal ribbon windows & recessed columns above each spandrel band
    for (const [wBot, wTop] of [
      [y1Top + 0.165, y2Top - 0.01],
      [y2Top + 0.165, y3Top - 0.01]
    ]) {
      const wMidY = (wBot + wTop) * 0.5;
      const wH = wTop - wBot;
      for (let i = 0; i <= bays; i++) {
        const t = i / bays;
        parts.addBox(
          'concreteBrutalist',
          0.075, wH, 0.07,
          ax + dx * t - nx * 0.035, wMidY, az + dz * t - nz * 0.035,
          0, rotY, 0
        );
        if (i < bays) {
          const t0 = i / bays + 0.04 / len;
          const t1 = (i + 1) / bays - 0.04 / len;
          if (t1 > t0 + 0.01) {
            addRecessedWindowBay(
              parts,
              ax + dx * t0 - nx * 0.035, az + dz * t0 - nz * 0.035,
              ax + dx * t1 - nx * 0.035, az + dz * t1 - nz * 0.035,
              nx, nz, wBot, wTop, 3, 'mullionDark', 'concreteBrutalist', 0
            );
          }
        }
      }
    }
  }

  // East (o[2]->o[3], 12.0m, ref `03`) & West (o[4]->o[5], 12.1m, ref `05`) end shear walls
  for (const [pA, pB] of [[o[2], o[3]], [o[4], o[5]]]) {
    const [ax, az] = pA;
    const [bx, bz] = pB;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const wallH = y3Top - floorY;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Solid concrete shear wall
    parts.addBox('concreteBrutalist', len - 0.06, wallH, 0.14, midX - nx * 0.04, floorY + wallH * 0.5, midZ - nz * 0.04, 0, rotY, 0);

    // Corner structural pilasters + central recessed vertical stairwell/vent slot (`03`, `05`)
    for (const t of [0.05, 0.95]) {
      parts.addBox('concreteBrutalist', 0.11, wallH, 0.16, ax + dx * t - nx * 0.01, floorY + wallH * 0.5, az + dz * t - nz * 0.01, 0, rotY, 0);
    }
    parts.addBox('interiorDark', 0.16, wallH * 0.78, 0.04, midX + nx * 0.025, floorY + wallH * 0.52, midZ + nz * 0.025, 0, rotY, 0);
    for (let r = 0; r < 6; r++) {
      const ly = floorY + 0.18 + r * 0.135;
      parts.addBox('concreteBrutalist', 0.18, 0.025, 0.055, midX + nx * 0.03, ly, midZ + nz * 0.03, 0, rotY, 0);
    }
  }

  // =========================================================================
  // 5. FOREGROUND LANDSCAPED PLANTER HEDGES (along Magsaysay Ave front, refs `01`, `08`)
  // =========================================================================
  const foliage = new FoliageCollector(37029);
  {
    const [ax, az] = o[9];
    const [bx, bz] = o[10];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len;
    // Left & right of driveway portico
    foliage.addHedgeLine(
      ax + dx * 0.06 + nx * 0.18, az + dz * 0.06 + nz * 0.18,
      ax + dx * 0.52 + nx * 0.18, az + dz * 0.52 + nz * 0.18,
      getElevation(ax + dx * 0.3, az + dz * 0.3), 0.075, 0.075
    );
    foliage.addHedgeLine(
      ax + dx * 0.72 + nx * 0.18, az + dz * 0.72 + nz * 0.18,
      ax + dx * 0.95 + nx * 0.18, az + dz * 0.95 + nz * 0.18,
      getElevation(ax + dx * 0.83, az + dz * 0.83), 0.075, 0.075
    );
  }

  const group = parts.buildGroup(b.id || 'surp', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);
  return group;
}
