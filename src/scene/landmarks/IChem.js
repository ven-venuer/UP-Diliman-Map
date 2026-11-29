import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  findEntranceEdge,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.09, maxR = 0.15) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.85, 1.06);
    g.rotateY(idx * 0.85);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addBarrelVaultSegment(
  parts,
  ax,
  az,
  bx,
  bz,
  width,
  baseRoofY,
  archH = 0.40,
  capStart = false,
  capEnd = false,
  extendStart = 0,
  extendEnd = 0
) {
  const rawDx = bx - ax;
  const rawDz = bz - az;
  const rawLen = Math.hypot(rawDx, rawDz);
  if (rawLen < 0.2) return;
  const ux = rawDx / rawLen;
  const uz = rawDz / rawLen;

  const sx = ax - ux * extendStart;
  const sz = az - uz * extendStart;
  const ex = bx + ux * extendEnd;
  const ez = bz + uz * extendEnd;
  const dx = ex - sx;
  const dz = ez - sz;
  const len = Math.hypot(dx, dz);
  const mx = (sx + ex) * 0.5;
  const mz = (sz + ez) * 0.5;
  const rotY = -Math.atan2(dz, dx);
  const rad = width * 0.5;

  const vault = new THREE.CylinderGeometry(rad, rad, len, 12, 1, false, 0, Math.PI);
  vault.rotateZ(Math.PI / 2);
  vault.scale(1, archH / rad, 1);
  vault.rotateY(rotY);
  vault.translate(mx, baseRoofY, mz);
  parts.add('barrelGreen', vault);

  const endFlags = [
    [capStart, ax, az],
    [capEnd, bx, bz]
  ];
  for (const [drawCap, cx, cz] of endFlags) {
    if (!drawCap) continue;
    const cap = new THREE.CylinderGeometry(rad + 0.02, rad + 0.02, 0.07, 12, 1, false, 0, Math.PI);
    cap.rotateZ(Math.PI / 2);
    cap.scale(1, (archH + 0.025) / rad, 1);
    cap.rotateY(rotY);
    cap.translate(cx, baseRoofY, cz);
    parts.add('concreteWhite', cap);
  }
}

function addVaultCornerDome(parts, x, z, radius, baseRoofY, archH = 0.40) {
  const dome = new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dome.scale(1, archH / radius, 1);
  dome.translate(x, baseRoofY, z);
  parts.add('barrelGreen', dome);
}

/**
 * 1:1 Precinct Remodel for UP Institute of Chemistry:
 * Teaching Building (`ic`, rel-8092763) & Research Wing (`osm-rel-1748585`).
 * Rebuilt against 8K Street View references (`ichem_west_8k/e_090`, `se_135`, `s_ground_180`):
 * - Blank West barrel-vault gable end (`edge 7`) hosting `TEACHING BUILDING` + IChem seal with zero clipping
 * - Chevron entrance bay (`edge 4`) featuring dark recessed vestibule, 2nd-floor 9x3 conservatory bay,
 *   louvered canopy overhang, corner balcony pergola (`edge 5/6`), and seamless roundabout hedge apron
 * - Sealed barrel-vault elbows across all North/South/chevron intersections.
 */
export function buildIChem(b, isResearchWing = false) {
  const mats = {
    creamWall: new THREE.MeshStandardMaterial({ color: 0xebe6d9, roughness: 0.86, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.84, flatShading: true }),
    concreteApron: new THREE.MeshStandardMaterial({ color: 0xc8c4ba, roughness: 0.90, flatShading: true }),
    pilasterGreen: new THREE.MeshStandardMaterial({ color: 0x2f6d4f, roughness: 0.72, flatShading: true }),
    barrelGreen: new THREE.MeshStandardMaterial({ color: 0x3f8c70, roughness: 0.76, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x87918c, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263846, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8f97a0, roughness: 0.55, metalness: 0.35, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x988e7e, roughness: 0.90, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.45, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.42, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wallH = 1.92;
  const stories = 3;
  const floorH = wallH / stories;

  const ring = cleanRingCCW(b.outer);
  const edgeInfo = (idx) => {
    const [ax, az] = ring[idx];
    const [bx, bz] = ring[(idx + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    return {
      edgeIdx: idx,
      ax,
      az,
      bx,
      bz,
      midX: (ax + bx) * 0.5,
      midZ: (az + bz) * 0.5,
      len,
      nx: dz / len,
      nz: -dx / len,
      tx: dx / len,
      tz: dz / len,
      rotY: -Math.atan2(dz, dx),
      faceYaw: Math.atan2(dz / len, -dx / len)
    };
  };

  let crestEdge = null;
  let entEdge = null;
  let skipEdgeIndices = null;
  if (!isResearchWing) {
    // edge 7: West North-wing gable end (`mid=(47.59, 39.89)`); edge 4: Main chevron entrance (`mid=(46.20, 41.46)`)
    crestEdge = ring.length > 7 && ring[7] ? edgeInfo(7) : null;
    if (!crestEdge || crestEdge.nx > -0.75) {
      crestEdge = findEntranceEdge(b.outer, b.cx, b.cz - 1.8, -1.0, 0.05);
    }
    entEdge = ring.length > 4 && ring[4] ? edgeInfo(4) : null;
    if (!entEdge || entEdge.len < 1.2 || entEdge.nx > -0.5) {
      entEdge = findEntranceEdge(b.outer, b.cx, b.cz, -0.78, -0.62);
    }
    const skips = [];
    if (crestEdge) skips.push(crestEdge.edgeIdx);
    if (entEdge) skips.push(entEdge.edgeIdx);
    if (ring.length > 5) skips.push(5, 6);
    skipEdgeIndices = new Set(skips);
  } else {
    const rwFront = findEntranceEdge(b.outer, b.cx, b.cz, -0.78, -0.62);
    if (rwFront) skipEdgeIndices = new Set([rwFront.edgeIdx]);
  }

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.86,
    windowStyle: 'punched',
    plinthMat: 'creamWall',
    wallMat: 'creamWall',
    glassMat: 'glassSlate',
    pilasterMat: 'pilasterGreen',
    mullionMat: 'concreteWhite',
    spandrelMat: 'concreteWhite',
    capitalMat: 'pilasterGreen',
    hoodMat: 'pilasterGreen',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.07,
    skipEdgeIndices
  });

  // Interior floor bands along courtyard holes
  for (let fl = 1; fl < stories; fl++) {
    const sy = floorY + fl * floorH;
    parts.add('concreteWhite', makeExtrudedRingGeo(b.outer, b.holes, sy - 0.04, sy + 0.04));
  }

  const roofBaseY = floorY + wallH + 0.08;
  let crestSignPos = null;

  if (!isResearchWing) {
    // Teaching Building: sealed continuous North, South, central bridge & chevron barrel vaults
    addBarrelVaultSegment(parts, 47.59, 39.89, 52.52, 39.55, 0.96, roofBaseY, 0.40, true, true, 0, 0);
    addBarrelVaultSegment(parts, 47.86, 43.91, 52.74, 43.56, 0.96, roofBaseY, 0.40, true, true, 0, 0);
    addBarrelVaultSegment(parts, 50.15, 40.05, 50.28, 43.50, 0.82, roofBaseY, 0.36, false, false, 0.25, 0.25);

    // West chevron wings intersecting at West apex [46.20, 42.02] & meeting North/South vaults smoothly
    addBarrelVaultSegment(parts, 47.55, 40.25, 46.22, 42.00, 0.92, roofBaseY, 0.38, false, false, 0.25, 0.18);
    addBarrelVaultSegment(parts, 46.22, 42.00, 47.62, 43.45, 0.92, roofBaseY, 0.38, false, false, 0.18, 0.28);
    addVaultCornerDome(parts, 46.22, 42.00, 0.46, roofBaseY, 0.38);

    // East chevron wings intersecting at East apex [54.12, 41.42]
    addBarrelVaultSegment(parts, 52.56, 39.96, 54.12, 41.42, 0.92, roofBaseY, 0.38, false, false, 0.26, 0.18);
    addBarrelVaultSegment(parts, 54.12, 41.42, 52.76, 43.12, 0.92, roofBaseY, 0.38, false, false, 0.18, 0.26);
    addVaultCornerDome(parts, 54.12, 41.42, 0.46, roofBaseY, 0.38);

    // 1. True West Blank Gable Wall (`edge 7`) bearing `TEACHING BUILDING` + seal + crisp cornice relief + corner green pilaster
    if (crestEdge) {
      const { ax, az, bx, bz, midX, midZ, nx, nz, len, rotY, faceYaw } = crestEdge;
      // Clean solid concrete gable infill under edge 7 arch + thin horizontal slab stringcourses
      for (const fl of [1, 2]) {
        parts.addBox('concreteWhite', len + 0.04, 0.055, 0.04, midX + nx * 0.02, floorY + fl * floorH, midZ + nz * 0.02, 0, rotY, 0);
      }
      parts.addBox('creamWall', len + 0.04, 0.16, 0.12, midX + nx * 0.035, floorY + wallH + 0.03, midZ + nz * 0.035, 0, rotY, 0);
      // Fluted sea-green pilaster stack on the North corner (`[47.56, 39.4]`) visible in e_090
      parts.addGroundedBox('pilasterGreen', 0.10, subBotY, floorY + wallH, 0.10, bx + nx * 0.03, bz + nz * 0.03, rotY);

      crestSignPos = {
        x: midX + nx * 0.055,
        y: floorY + wallH * 0.62,
        z: midZ + nz * 0.055,
        yaw: faceYaw
      };
    }

    // 2. Main Chevron Entrance Bay (`edge 4`, facing roundabout se_135)
    if (entEdge) {
      const { midX, midZ, nx, nz, tx, tz, rotY } = entEdge;
      const entGroundY = getElevation(midX + nx * 0.65, midZ + nz * 0.65);

      // Ground-floor dark open entrance breezeway + framed security gate + recessed twin concrete columns
      parts.addBox('concreteWhite', 1.48, 0.08, 0.06, midX + nx * 0.03, floorY + floorH, midZ + nz * 0.03, 0, rotY, 0);
      parts.addBox('interiorDark', 1.18, 0.56, 0.04, midX + nx * 0.015, floorY + 0.30, midZ + nz * 0.015, 0, rotY, 0);
      parts.addBox('glassSlate', 0.86, 0.44, 0.05, midX + nx * 0.022, floorY + 0.25, midZ + nz * 0.022, 0, rotY, 0);
      for (const gm of [-0.36, -0.18, 0, 0.18, 0.36]) {
        parts.addBox('metalDark', 0.022, 0.50, 0.06, midX + tx * gm + nx * 0.028, floorY + 0.27, midZ + tz * gm + nz * 0.028, 0, rotY, 0);
      }
      for (const pierSide of [-0.64, 0.64]) {
        parts.addGroundedBox('creamWall', 0.12, subBotY, floorY + floorH, 0.14, midX + tx * pierSide + nx * 0.04, midZ + tz * pierSide + nz * 0.04, rotY);
      }

      // 2nd-Floor wide multi-pane glass conservatory bay (9x3 grid + white mullions + thin green louver hood)
      const w2Y = floorY + floorH + 0.33;
      parts.addBox('glassSlate', 1.24, 0.42, 0.03, midX + nx * 0.018, w2Y, midZ + nz * 0.018, 0, rotY, 0);
      parts.addBox('pilasterGreen', 1.28, 0.028, 0.12, midX + nx * 0.06, w2Y + 0.23, midZ + nz * 0.06, 0, rotY, 0);
      for (let mx = -0.45; mx <= 0.46; mx += 0.15) {
        parts.addBox('concreteWhite', 0.018, 0.42, 0.04, midX + tx * mx + nx * 0.02, w2Y, midZ + tz * mx + nz * 0.02, 0, rotY, 0);
      }
      for (const my of [-0.08, 0.08]) {
        parts.addBox('concreteWhite', 1.24, 0.018, 0.04, midX + nx * 0.02, w2Y + my, midZ + nz * 0.02, 0, rotY, 0);
      }

      // 3rd-Floor twin white-mullioned classroom windows + louver hoods
      const w3Y = floorY + floorH * 2 + 0.34;
      for (const wSide of [-0.36, 0.34]) {
        const wx = midX + tx * wSide + nx * 0.018;
        const wz = midZ + tz * wSide + nz * 0.018;
        parts.addBox('glassSlate', 0.48, 0.32, 0.03, wx, w3Y, wz, 0, rotY, 0);
        parts.addBox('concreteWhite', 0.02, 0.32, 0.04, wx, w3Y, wz, 0, rotY, 0);
        parts.addBox('concreteWhite', 0.48, 0.018, 0.04, wx, w3Y, wz, 0, rotY, 0);
        parts.addBox('pilasterGreen', 0.52, 0.025, 0.09, wx + nx * 0.04, w3Y + 0.18, wz + nz * 0.04, 0, rotY, 0);
      }

      // Corner stairwell/balcony pocket pergola (`edge 5` at ~[46.88, 40.65])
      if (ring.length > 5 && ring[5]) {
        const p5 = edgeInfo(5);
        parts.addBox('barrelGreen', 0.54, 0.03, 0.28, p5.midX + p5.nx * 0.12, floorY + wallH - 0.04, p5.midZ + p5.nz * 0.12, 0, p5.rotY, 0);
        parts.addBox('steelRail', 0.50, 0.02, 0.02, p5.midX + p5.nx * 0.10, floorY + floorH + 0.16, p5.midZ + p5.nz * 0.10, 0, p5.rotY, 0);
        parts.addBox('glassSlate', 0.36, 0.32, 0.03, p5.midX + p5.nx * 0.015, w2Y, p5.midZ + p5.nz * 0.015, 0, p5.rotY, 0);
      }

      // Grounded sloped concrete entrance ramp + stainless bollards + low ornamental roundabout hedge
      for (let st = 0; st < 4; st++) {
        const d = 0.20 + st * 0.22;
        const t = st / 3;
        const sy = floorY * (1 - t) + (entGroundY + 0.03) * t;
        parts.addGroundedBox('concreteApron', 1.24, subBotY, sy, 0.26, midX + nx * d, midZ + nz * d, rotY);
      }
      for (const bOff of [-0.54, 0, 0.54]) {
        parts.addCylinder('steelRail', 0.02, 0.02, 0.22, 6, midX + tx * bOff + nx * 0.72, entGroundY + 0.12, midZ + tz * bOff + nz * 0.72);
      }
      addFoliageClusters(parts, [
        [midX - tx * 0.92 + nx * 0.45, entGroundY + 0.11, midZ - tz * 0.92 + nz * 0.45],
        [midX - tx * 1.18 + nx * 0.55, entGroundY + 0.12, midZ - tz * 1.18 + nz * 0.55],
        [midX + tx * 0.92 + nx * 0.42, entGroundY + 0.11, midZ + tz * 0.92 + nz * 0.42],
        [midX + tx * 1.18 + nx * 0.52, entGroundY + 0.12, midZ + tz * 1.18 + nz * 0.52]
      ]);
    }

    // Courtyard ornamental shrubs inside open courtyard holes (`ic_drive`)
    for (const [cx0, cz0] of [[48.6, 41.8], [51.6, 41.6]]) {
      const cy = getElevation(cx0, cz0);
      parts.addGroundedBox('concreteApron', 0.72, subBotY, cy + 0.08, 0.72, cx0, cz0);
      addFoliageClusters(parts, [
        [cx0 - 0.16, cy + 0.16, cz0 - 0.12],
        [cx0 + 0.14, cy + 0.17, cz0 + 0.12],
        [cx0, cy + 0.18, cz0]
      ]);
    }
  } else {
    // Research Wing (osm-rel-1748585): N, S, & sealed East/West chevron sea-green barrel vaults
    addBarrelVaultSegment(parts, 47.08, 32.48, 52.05, 32.22, 0.98, roofBaseY, 0.40, true, true, 0, 0);
    addBarrelVaultSegment(parts, 47.20, 36.35, 52.27, 36.17, 0.98, roofBaseY, 0.40, true, true, 0, 0);

    addBarrelVaultSegment(parts, 47.00, 32.78, 45.48, 34.42, 0.92, roofBaseY, 0.38, false, false, 0.25, 0.18);
    addBarrelVaultSegment(parts, 45.48, 34.42, 47.08, 36.02, 0.92, roofBaseY, 0.38, false, false, 0.18, 0.25);
    addVaultCornerDome(parts, 45.48, 34.42, 0.46, roofBaseY, 0.38);

    addBarrelVaultSegment(parts, 52.16, 32.50, 53.92, 34.04, 0.92, roofBaseY, 0.38, false, false, 0.25, 0.18);
    addBarrelVaultSegment(parts, 53.92, 34.04, 52.36, 35.85, 0.92, roofBaseY, 0.38, false, false, 0.18, 0.25);
    addVaultCornerDome(parts, 53.92, 34.04, 0.46, roofBaseY, 0.38);

    // Research Wing front entry canopy + mullioned entry + courtyard planter shrubs
    const rwFront = findEntranceEdge(b.outer, b.cx, b.cz, -0.78, -0.62);
    if (rwFront) {
      const { midX, midZ, nx, nz, tx, tz, rotY } = rwFront;
      const gY = getElevation(midX + nx * 0.45, midZ + nz * 0.45);
      parts.addBox('barrelGreen', 1.25, 0.07, 0.42, midX + nx * 0.20, floorY + 0.56, midZ + nz * 0.20, 0, rotY, 0);
      parts.addBox('glassSlate', 0.88, 0.44, 0.05, midX + nx * 0.03, floorY + 0.24, midZ + nz * 0.03, 0, rotY, 0);
      for (const mOff of [-0.28, 0, 0.28]) {
        parts.addBox('mullionAlum', 0.025, 0.45, 0.06, midX + tx * mOff + nx * 0.035, floorY + 0.24, midZ + tz * mOff + nz * 0.035, 0, rotY, 0);
      }
      parts.addGroundedBox('concreteApron', 1.2, subBotY, gY + 0.04, 0.28, midX + nx * 0.16, midZ + nz * 0.16, rotY);
      addFoliageClusters(parts, [
        [midX - tx * 0.85 + nx * 0.25, gY + 0.12, midZ - tz * 0.85 + nz * 0.25],
        [midX + tx * 0.85 + nx * 0.25, gY + 0.12, midZ + tz * 0.85 + nz * 0.25]
      ]);
    }
    const rcy = getElevation(49.5, 34.3);
    parts.addGroundedBox('concreteApron', 0.86, subBotY, rcy + 0.08, 0.86, 49.5, 34.3);
    addFoliageClusters(parts, [[49.35, rcy + 0.16, 34.2], [49.65, rcy + 0.17, 34.4], [49.5, rcy + 0.18, 34.3]]);
  }

  const group = parts.buildGroup(isResearchWing ? 'Landmark_IChemResearch' : 'Landmark_IChem', mats);
  if (crestSignPos) {
    const crest = makeFacadeSign('TEACHING BUILDING', 0.92, 0.56, {
      color: '#343638',
      sealColor: '#facc15',
      sealRing: '#1e3a8a',
      fontScale: 1.0
    });
    crest.position.set(crestSignPos.x, crestSignPos.y, crestSignPos.z);
    crest.rotation.y = crestSignPos.yaw;
    group.add(crest);
  }
  return group;
}
