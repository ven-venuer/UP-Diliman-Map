import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  findEntranceEdge,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.055, maxR = 0.095) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 31) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.15, 0.82, 1.05);
    g.rotateY(idx * 0.75);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addAccentYucca(parts, x, baseY, z, h = 0.34, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.014, 0.022, h, 5, x, baseY + h * 0.5, z);
  for (let i = 0; i < 5; i++) {
    const a = yaw + (i / 5) * Math.PI * 2;
    const g = new THREE.DodecahedronGeometry(0.055, 0);
    g.scale(0.8, 1.25, 0.8);
    g.translate(x + Math.sin(a) * 0.035, baseY + h + 0.02, z + Math.cos(a) * 0.035);
    parts.add(i % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  }
}

/**
 * 1:1 Low-Poly Landmark for UP Diliman Computational Science Research Center (CSRC)
 * (`osm-rel-1749293`, `cx: 29.23, cz: 46.40`).
 * Built from Street View refs (`osm-rel-1749293/01..08`, `pano_29.2_46.4/ring_h270`):
 * - Exact 2-storey OSM rectangular-courtyard footprint (`b.outer` + `b.holes`)
 * - Smooth off-white concrete wings with recessed 2-level window strips
 * - Signature warm beige/tan grid-tiled upper parapet band, corner pilasters, and North/South bay fins
 * - Low-pitched sage-green metal hipped roof framing the central courtyard
 * - Projecting East central entrance portal tower with double-height recessed glass atrium,
 *   7x3 silver-mullioned upper curtain wall, 4-bay lower glass doors, dark fascia with "CSRC" sign,
 *   4 chamfered concrete entry steps, and flanking stepped concrete planter beds.
 */
export function buildCSRC(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xe3e4df, roughness: 0.86, flatShading: true }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xf0f0eb, roughness: 0.82, flatShading: true }),
    concretePlinth: new THREE.MeshStandardMaterial({ color: 0x9b9d98, roughness: 0.90, flatShading: true }),
    tileBeige: new THREE.MeshStandardMaterial({ color: 0xb6aa84, roughness: 0.84, flatShading: true }),
    tileJoint: new THREE.MeshStandardMaterial({ color: 0x524c3e, roughness: 0.92, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x596b54, roughness: 0.78, flatShading: true }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x42503e, roughness: 0.82, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7c827b, roughness: 0.88, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x223442, roughness: 0.26, metalness: 0.25, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0xa0a8b0, roughness: 0.48, metalness: 0.40, flatShading: true }),
    signDark: new THREE.MeshStandardMaterial({ color: 0x2a211c, roughness: 0.82, flatShading: true }),
    emblemBlue: new THREE.MeshStandardMaterial({ color: 0x2b5c8f, roughness: 0.55, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x8c8578, roughness: 0.88, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true }),
    soilDark: new THREE.MeshStandardMaterial({ color: 0x4a4033, roughness: 0.94, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x365e2e, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4e7c3e, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x635545, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;
  const wallH = 0.84;
  const stories = 2;

  // Base 2-storey courtyard shell preserving exact OSM outer & courtyard hole
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.55,
    windowStyle: 'ribbon',
    dentils: false,
    plinthMat: 'concretePlinth',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'tileBeige',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteWhite',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.03
  });

  // Perimeter beige grid-tiled upper parapet band, corner pilasters & North/South structural bay columns
  const ring = cleanRingCCW(b.outer);
  const parapetBot = floorY + wallH - 0.02;
  const parapetH = 0.20;
  const parapetMidY = parapetBot + parapetH * 0.5;

  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;

    // Continuous 2-tile-high beige parapet fascia + coping cap
    parts.addBox('tileBeige', len + 0.08, parapetH, 0.07, mx + nx * 0.02, parapetMidY, mz + nz * 0.02, 0, rotY, 0);
    parts.addBox('concreteLight', len + 0.10, 0.025, 0.09, mx + nx * 0.02, parapetBot + parapetH + 0.012, mz + nz * 0.02, 0, rotY, 0);
    // Horizontal tile joint groove along mid-height of parapet
    parts.addBox('tileJoint', len + 0.085, 0.012, 0.015, mx + nx * 0.052, parapetMidY, mz + nz * 0.052, 0, rotY, 0);

    // Vertical tile joints along parapet
    const nTiles = Math.max(4, Math.round(len / 0.22));
    for (let t = 1; t < nTiles; t++) {
      const s = (t / nTiles - 0.5) * len;
      parts.addBox('tileJoint', 0.012, parapetH, 0.015, mx + tx * s + nx * 0.052, parapetMidY, mz + tz * s + nz * 0.052, 0, rotY, 0);
    }

    // Corner beige tiled pilasters
    for (const endS of [-len * 0.5 + 0.08, len * 0.5 - 0.08]) {
      const px = mx + tx * endS + nx * 0.022;
      const pz = mz + tz * endS + nz * 0.022;
      parts.addGroundedBox('tileBeige', 0.16, subBotY, parapetBot, 0.06, px, pz, rotY);
      for (let r = 1; r <= 4; r++) {
        const jy = floorY + r * 0.18;
        parts.addBox('tileJoint', 0.165, 0.011, 0.015, px + nx * 0.028, jy, pz + nz * 0.028, 0, rotY, 0);
      }
    }

    // North (-Z) and South (+Z) facades: 5 intermediate beige tiled bay columns + mid-floor white spandrel
    const isNorthOrSouth = Math.abs(nz) > 0.7;
    if (isNorthOrSouth) {
      parts.addBox('concreteWhite', len - 0.32, 0.12, 0.06, mx + nx * 0.02, floorY + 0.43, mz + nz * 0.02, 0, rotY, 0);
      const colCount = 5;
      for (let c = 1; c <= colCount; c++) {
        const s = (c / (colCount + 1) - 0.5) * (len - 0.45);
        const cx = mx + tx * s + nx * 0.028;
        const cz = mz + tz * s + nz * 0.028;
        parts.addGroundedBox('tileBeige', 0.10, subBotY, parapetBot, 0.07, cx, cz, rotY);
      }
    }
  }

  // Low-pitched sage-green metal hipped roof wings framing the central courtyard hole
  const roofBaseY = parapetBot + parapetH + 0.01;
  // North wing roof
  parts.addPedimentGable('roofGreen', 1.02, 0.16, 3.45, b.cx - 0.02, roofBaseY, b.cz - 1.02, 'x');
  parts.addBox('roofRidge', 3.45, 0.03, 0.06, b.cx - 0.02, roofBaseY + 0.165, b.cz - 1.02, 0, 0.027, 0);
  // South wing roof
  parts.addPedimentGable('roofGreen', 1.02, 0.16, 3.45, b.cx + 0.02, roofBaseY, b.cz + 1.02, 'x');
  parts.addBox('roofRidge', 3.45, 0.03, 0.06, b.cx + 0.02, roofBaseY + 0.165, b.cz + 1.02, 0, 0.027, 0);
  // West wing roof
  parts.addPedimentGable('roofGreen', 0.85, 0.15, 1.35, b.cx - 1.38, roofBaseY, b.cz + 0.02, 'z');
  // East wing roof (split around central entrance tower)
  parts.addPedimentGable('roofGreen', 0.85, 0.15, 0.72, b.cx + 1.36, roofBaseY, b.cz - 0.88, 'z');
  parts.addPedimentGable('roofGreen', 0.85, 0.15, 0.72, b.cx + 1.40, roofBaseY, b.cz + 0.88, 'z');

  // East Main Entrance Portal Tower, Recessed Atrium, "CSRC" Sign, Chamfered Steps & Planters
  const ent = findEntranceEdge(b.outer, b.cx, b.cz, 1, 0);
  const signGroup = new THREE.Group();
  if (ent) {
    const { midX: mx, midZ: mz, tx, tz, nx, nz, rotY } = ent;
    const towerW = 1.06;
    const towerTopY = floorY + wallH + 0.26;
    const atriumW = 0.64;
    const pierW = (towerW - atriumW) * 0.5;

    // Twin projecting beige tiled entrance piers
    for (const side of [-1, 1]) {
      const ps = side * (atriumW * 0.5 + pierW * 0.5);
      const px = mx + tx * ps + nx * 0.06;
      const pz = mz + tz * ps + nz * 0.06;
      parts.addGroundedBox('tileBeige', pierW, subBotY, towerTopY, 0.16, px, pz, rotY);
      // Grid joints on front of each pier
      for (let r = 1; r <= 5; r++) {
        parts.addBox('tileJoint', pierW + 0.005, 0.011, 0.015, px + nx * 0.078, floorY + r * 0.18, pz + nz * 0.078, 0, rotY, 0);
      }
    }

    // Tall beige tiled header above the atrium (5 columns x 2 rows)
    const headerBotY = floorY + 0.82;
    const headerH = towerTopY - headerBotY;
    const hx = mx + nx * 0.06;
    const hz = mz + nz * 0.06;
    parts.addBox('tileBeige', atriumW + 0.02, headerH, 0.16, hx, headerBotY + headerH * 0.5, hz, 0, rotY, 0);
    parts.addBox('concreteLight', towerW + 0.04, 0.025, 0.18, hx, towerTopY + 0.012, hz, 0, rotY, 0);
    parts.addBox('tileJoint', atriumW, 0.011, 0.015, hx + nx * 0.078, headerBotY + headerH * 0.5, hz + nz * 0.078, 0, rotY, 0);
    for (let c = -1; c <= 1; c++) {
      const s = c * 0.21;
      parts.addBox('tileJoint', 0.011, headerH, 0.015, hx + tx * s + nx * 0.078, headerBotY + headerH * 0.5, hz + tz * s + nz * 0.078, 0, rotY, 0);
    }

    // Recessed double-height atrium interior & glass curtain wall
    const ax = mx - nx * 0.05;
    const az = mz - nz * 0.05;
    parts.addBox('interiorWarm', atriumW, 0.80, 0.06, ax - nx * 0.05, floorY + 0.40, az - nz * 0.05, 0, rotY, 0);
    // Lower 4-bay glass doors
    parts.addBox('glassSlate', atriumW, 0.36, 0.025, ax, floorY + 0.18, az, 0, rotY, 0);
    for (let m = -2; m <= 2; m++) {
      const ms = m * (atriumW / 4);
      parts.addBox('mullionAlum', 0.016, 0.36, 0.035, ax + tx * ms, floorY + 0.18, az + tz * ms, 0, rotY, 0);
    }
    // Upper 7x3 silver-mullioned curtain wall
    parts.addBox('glassSlate', atriumW, 0.34, 0.025, ax, floorY + 0.65, az, 0, rotY, 0);
    for (let m = -3; m <= 3; m++) {
      const ms = m * (atriumW / 7);
      parts.addBox('mullionAlum', 0.012, 0.34, 0.032, ax + tx * ms, floorY + 0.65, az + tz * ms, 0, rotY, 0);
    }
    for (const ty of [floorY + 0.59, floorY + 0.71]) {
      parts.addBox('mullionAlum', atriumW, 0.012, 0.032, ax, ty, az, 0, rotY, 0);
    }

    // Dark sign fascia between lower doors and upper curtain wall + "CSRC" lettering & emblem
    const signY = floorY + 0.42;
    parts.addBox('signDark', atriumW + 0.02, 0.12, 0.05, ax + nx * 0.02, signY, az + nz * 0.02, 0, rotY, 0);
    const embGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.016, 12);
    embGeo.rotateX(Math.PI / 2);
    embGeo.rotateY(Math.atan2(nx, nz));
    embGeo.translate(ax + tx * (-0.21) + nx * 0.048, signY, az + tz * (-0.21) + nz * 0.048);
    parts.add('emblemBlue', embGeo);
    const signMesh = makeFacadeSign('CSRC', 0.44, 0.11, {
      bgColor: '#2a211c',
      color: '#c9a35b',
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontWeight: '700'
    });
    signMesh.position.set(ax + tx * 0.05 + nx * 0.052, signY, az + tz * 0.05 + nz * 0.052);
    signMesh.rotation.y = Math.atan2(nx, nz);
    signGroup.add(signMesh);

    // Stepped entry landing & 4 chamfered concrete steps (staying within 0.58 units of facade, clear of road)
    const groundY = getElevation(mx + nx * 0.58, mz + nz * 0.58);
    const stepTopY = floorY - 0.02;
    const stepBotY = Math.min(groundY, stepTopY - 0.08);
    parts.addGroundedBox('concretePlinth', 0.92, subBotY, stepTopY, 0.26, mx + nx * 0.18, mz + nz * 0.18, rotY);
    for (let s = 0; s < 4; s++) {
      const frac = (s + 1) / 4;
      const sy = stepTopY - (stepTopY - stepBotY) * frac;
      const dist = 0.28 + s * 0.075;
      const w = 0.86 + s * 0.09;
      parts.addGroundedBox('concretePlinth', w, subBotY, sy, 0.085, mx + nx * dist, mz + nz * dist, rotY);
    }

    // Flanking raised concrete planter beds with low shrubs & yucca accents
    for (const side of [-1, 1]) {
      const pDist = 0.28;
      const pLat = side * 0.72;
      const px = mx + tx * pLat + nx * pDist;
      const pz = mz + tz * pLat + nz * pDist;
      const pH = floorY + 0.06;
      parts.addGroundedBox('concretePlinth', 0.52, subBotY, pH, 0.42, px, pz, rotY);
      parts.addBox('soilDark', 0.44, 0.03, 0.34, px, pH - 0.005, pz, 0, rotY, 0);
      addFoliageClusters(parts, [
        [px - tx * 0.10, pH + 0.05, pz - tz * 0.10],
        [px + tx * 0.08, pH + 0.06, pz + tz * 0.08],
        [px, pH + 0.07, pz + nx * 0.06]
      ], 0.05, 0.085);
      addAccentYucca(parts, px - nx * 0.10, pH, pz - nz * 0.10, 0.30, side * 0.6);
    }
  }

  const group = parts.buildGroup('Landmark_CSRC', mats);
  group.add(signGroup);
  return group;
}
