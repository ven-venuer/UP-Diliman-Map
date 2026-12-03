import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Standalone 1:1 low-poly model of the UP School of Statistics (`way-499040278`).
 * Modeled from Street View references (`statistics/02..07`) over its 15-vertex OSM footprint:
 * - 4-story crisp white/light-gray concrete main North block with signature staggered UP Maroon
 *   cantilevered horizontal sun-breaker fins, ground-floor ribbon windows, & glazed stairwell bay
 * - 4-story West entrance/stair tower with recessed ground-floor undercroft portico, 4-bay upper
 *   windows, West horizontal-louvered sun-screen, and cantilevered 4th-floor West box
 * - 2-story curved West rotunda with radial white pilasters, 2-tier dark glazing, & roof pergola
 * - 1-story SW flat-roofed louvered annex & 3-story SE rear wing on stepped stone retaining plinth
 */
export function buildStatistics(b) {
  const texWhite = makeStylizedConcreteTex('#ecece8', '#d6d5cf', 741);
  const texRetain = makeStylizedConcreteTex('#737069', '#524f49', 742);
  const texGlass = makeStylizedWindowGridTex(5, 2, 2.0, 1.0);

  const mats = {
    whiteWall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.86, flatShading: true }),
    stoneRetain: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texRetain, roughness: 0.94, flatShading: true }),
    maroonFin: new THREE.MeshStandardMaterial({ color: 0x8f2433, roughness: 0.72, flatShading: true }),
    louverLight: new THREE.MeshStandardMaterial({ color: 0xd4d6d8, roughness: 0.78, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.28, metalness: 0.22, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.22, metalness: 0.32, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.94, flatShading: true }),
    pergolaDark: new THREE.MeshStandardMaterial({ color: 0x3b2d26, roughness: 0.85, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { whiteWall: 0.38, stoneRetain: 0.45, glassGrid: 0.55 }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.02;
  const subBotY = minY - 0.65;

  // Grounded stone retaining plinth matching exact 15-vertex OSM footprint
  parts.add('stoneRetain', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY));

  // Local frame anchored at NW corner (-14.63, 30.65), aligned to North facade (-14.63,30.65)->(-10.11,30.55)
  const ox = -14.63;
  const oz = 30.65;
  const ry = Math.atan2(0.10, 4.52);
  const cosR = Math.cos(ry);
  const sinR = Math.sin(ry);
  const toWorld = (lx, lz) => [ox + lx * cosR + lz * sinR, oz - lx * sinR + lz * cosR];

  const addLocalBox = (bucket, w, botY, topY, d, lx, lz, extraRy = 0) => {
    const [wx, wz] = toWorld(lx, lz);
    parts.addGroundedBox(bucket, w, botY, topY, d, wx, wz, ry + extraRy);
  };

  // --- 1. Main 4-Story North Block (lx: 1.22..4.52, lz: 0.00..1.72) ---
  const mainH = 1.56;
  const mainTop = floorY + mainH;
  addLocalBox('whiteWall', 3.30, floorY, mainTop, 1.72, 2.87, 0.86);
  addLocalBox('roofSlate', 3.20, mainTop - 0.02, mainTop + 0.03, 1.60, 2.87, 0.86);

  // Recessed North facade window bays (Ground floor ribbon + Floors 2-4 dark backing & glass)
  addLocalBox('interiorDark', 2.84, floorY + 0.12, floorY + 0.34, 0.08, 3.00, 0.02);
  addLocalBox('glassGrid', 2.80, floorY + 0.13, floorY + 0.33, 0.04, 3.00, 0.00);
  for (let i = 0; i <= 6; i++) {
    addLocalBox('whiteWall', 0.035, floorY + 0.12, floorY + 0.34, 0.06, 1.62 + i * 0.46, 0.00);
  }

  // Floors 2-4 recessed horizontal window bands behind maroon sun-breakers
  for (const fy of [floorY + 0.44, floorY + 0.72, floorY + 1.00]) {
    addLocalBox('interiorDark', 2.84, fy, fy + 0.22, 0.08, 3.00, 0.02);
    addLocalBox('glassGrid', 2.80, fy + 0.02, fy + 0.20, 0.04, 3.00, 0.00);
  }

  // Signature 4 staggered UP Maroon cantilevered horizontal sun-breaker fins on North facade
  const maroonFins = [
    { lx0: 2.15, lx1: 4.44, y: floorY + 0.42 },
    { lx0: 2.30, lx1: 4.44, y: floorY + 0.65 },
    { lx0: 1.90, lx1: 4.44, y: floorY + 0.89 },
    { lx0: 2.36, lx1: 4.44, y: floorY + 1.13 }
  ];
  for (const fin of maroonFins) {
    const fw = fin.lx1 - fin.lx0;
    addLocalBox('maroonFin', fw, fin.y, fin.y + 0.085, 0.13, (fin.lx0 + fin.lx1) * 0.5, -0.05);
  }

  // Full-height glazed stairwell bay (lx: 1.24..1.56) & louvered shadow slot (lx: 1.08..1.24)
  addLocalBox('interiorDark', 0.34, floorY + 0.08, floorY + 1.38, 0.08, 1.40, 0.02);
  addLocalBox('glassGrid', 0.30, floorY + 0.10, floorY + 1.36, 0.04, 1.40, 0.00);
  for (let sy = floorY + 0.34; sy <= floorY + 1.16; sy += 0.26) {
    addLocalBox('whiteWall', 0.32, sy, sy + 0.035, 0.06, 1.40, -0.01);
  }
  addLocalBox('interiorDark', 0.16, floorY + 0.06, mainTop - 0.04, 0.12, 1.16, 0.04);
  for (let ly = floorY + 0.12; ly < mainTop - 0.08; ly += 0.065) {
    addLocalBox('louverLight', 0.15, ly, ly + 0.022, 0.06, 1.16, 0.00);
  }

  // Small East 1-story utility annex with maroon roll-up door (`07_n_service_h180.jpg` far left)
  addLocalBox('whiteWall', 0.30, floorY, floorY + 0.34, 0.72, 4.66, 0.50);
  addLocalBox('maroonFin', 0.18, floorY + 0.02, floorY + 0.25, 0.04, 4.66, 0.14);

  // --- 2. West 4-Story Entrance & Cantilevered Tower (lx: 0.00..1.08, lz: 0.00..1.48) ---
  const towerTop = floorY + 1.66;
  // Recessed ground-floor open entrance portico (`06_nw_service_h151.jpg`)
  addLocalBox('interiorDark', 0.96, floorY, floorY + 0.36, 1.00, 0.54, 0.92);
  addLocalBox('whiteWall', 0.14, floorY, floorY + 0.36, 0.14, 0.09, 0.09);
  addLocalBox('whiteWall', 0.14, floorY, floorY + 0.36, 0.14, 0.99, 0.09);
  // Upper 3 floors of West tower
  addLocalBox('whiteWall', 1.08, floorY + 0.36, towerTop, 1.48, 0.54, 0.74);
  addLocalBox('roofSlate', 0.98, towerTop - 0.02, towerTop + 0.03, 1.38, 0.54, 0.74);
  // Thin vertical architectural parapet fin at SW/NW junction
  addLocalBox('whiteWall', 0.06, towerTop, towerTop + 0.10, 0.24, 0.08, 0.14);

  // North facade windows on West tower: 2nd & 3rd floor ribbon bands, 4th floor 4 vertical slots
  for (const fy of [floorY + 0.44, floorY + 0.76]) {
    addLocalBox('interiorDark', 0.86, fy, fy + 0.20, 0.06, 0.54, 0.01);
    addLocalBox('glassGrid', 0.82, fy + 0.02, fy + 0.18, 0.04, 0.54, -0.01);
  }
  for (let i = 0; i < 4; i++) {
    const wx = 0.20 + i * 0.22;
    addLocalBox('glassDark', 0.10, floorY + 1.12, floorY + 1.42, 0.05, wx, -0.01);
  }

  // West face of tower: Floors 2-3 horizontal-louvered screen + 4th floor cantilevered box (`04_w`)
  addLocalBox('interiorDark', 0.08, floorY + 0.38, floorY + 1.08, 1.18, 0.02, 0.74);
  for (let ly = floorY + 0.42; ly < floorY + 1.06; ly += 0.065) {
    addLocalBox('louverLight', 0.06, ly, ly + 0.024, 1.14, -0.01, 0.74);
  }
  // Cantilevered 4th-floor West box
  addLocalBox('whiteWall', 0.22, floorY + 1.10, towerTop, 1.42, -0.08, 0.74);
  addLocalBox('glassGrid', 0.04, floorY + 1.24, floorY + 1.44, 1.04, -0.18, 0.74);

  // --- 3. 2-Story Curved Rotunda with Roof Pergola (`04_w` & `06_nw`) ---
  const [rotX, rotZ] = toWorld(-0.36, 1.16);
  const rotTop = floorY + 0.90;
  parts.addCylinder('whiteWall', 0.73, 0.75, 0.14, 16, rotX, floorY + 0.07, rotZ);
  parts.addCylinder('glassDark', 0.69, 0.69, 0.66, 16, rotX, floorY + 0.45, rotZ);
  parts.addCylinder('whiteWall', 0.73, 0.73, 0.09, 16, rotX, floorY + 0.46, rotZ);
  parts.addCylinder('whiteWall', 0.75, 0.75, 0.16, 16, rotX, rotTop - 0.06, rotZ);
  parts.addCylinder('roofSlate', 0.70, 0.70, 0.04, 16, rotX, rotTop + 0.02, rotZ);

  // Radial vertical white pilasters around West/NW/SW arc of rotunda
  for (let i = 0; i < 9; i++) {
    const ang = Math.PI * 0.45 + (i / 8) * Math.PI * 1.15;
    const px = rotX + Math.cos(ang) * 0.71;
    const pz = rotZ + Math.sin(ang) * 0.71;
    parts.addGroundedBox('whiteWall', 0.075, floorY + 0.12, rotTop - 0.04, 0.075, px, pz, -ang);
  }

  // Open dark pergola/trellis atop rotunda (`04_w_quirino_avenue_h90.jpg`)
  for (let i = -3; i <= 3; i++) {
    parts.addGroundedBox('pergolaDark', 1.16, rotTop + 0.04, rotTop + 0.09, 0.035, rotX, rotZ + i * 0.15, ry);
  }
  for (const bx of [-0.36, 0.36]) {
    parts.addGroundedBox('pergolaDark', 0.045, rotTop + 0.08, rotTop + 0.12, 1.06, rotX + bx, rotZ, ry);
  }

  // --- 4. South-West 1-Story Flat-Roofed Annex (`03_sw` & `04_w`) ---
  const annexTop = floorY + 0.48;
  addLocalBox('whiteWall', 1.55, floorY, annexTop - 0.04, 0.90, 1.38, 1.92);
  addLocalBox('whiteWall', 1.65, annexTop - 0.04, annexTop + 0.03, 1.02, 1.34, 1.92);
  // 3 recessed horizontal-louvered bays on SW/West face + ribbon window
  for (const bz of [1.62, 1.92, 2.20]) {
    addLocalBox('interiorDark', 0.06, floorY + 0.02, floorY + 0.34, 0.22, 0.61, bz);
    for (let ly = floorY + 0.06; ly < floorY + 0.32; ly += 0.055) {
      addLocalBox('louverLight', 0.04, ly, ly + 0.02, 0.20, 0.59, bz);
    }
  }

  // --- 5. South-East 3-Story Rear Wing (lx: 2.12..4.52, lz: 1.70..4.35) ---
  const rearTop = floorY + 1.18;
  addLocalBox('whiteWall', 2.40, floorY, rearTop, 2.65, 3.32, 3.02);
  addLocalBox('roofSlate', 2.30, rearTop - 0.02, rearTop + 0.03, 2.55, 3.32, 3.02);
  for (const fy of [floorY + 0.22, floorY + 0.56, floorY + 0.88]) {
    addLocalBox('glassGrid', 0.04, fy, fy + 0.16, 1.90, 2.11, 3.02);
  }
  for (let ly = rearTop - 0.20; ly < rearTop - 0.04; ly += 0.055) {
    addLocalBox('louverLight', 0.05, ly, ly + 0.02, 1.20, 2.10, 2.50);
  }

  // --- 6. Perimeter Shrub Hedges (`04_w` & `06_nw`) ---
  const foliage = new FoliageCollector(7401);
  const [h0x, h0z] = toWorld(-1.12, 0.65);
  const [h1x, h1z] = toWorld(-1.12, 1.75);
  foliage.addHedgeLine(h0x, h0z, h1x, h1z, getElevation(h0x, h0z), 0.09, 0.10);
  const [n0x, n0z] = toWorld(1.25, -0.22);
  const [n1x, n1z] = toWorld(2.60, -0.22);
  foliage.addHedgeLine(n0x, n0z, n1x, n1z, getElevation(n0x, n0z), 0.07, 0.08);

  const group = parts.buildGroup('Landmark_Statistics', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // Raised "SCHOOL OF STATISTICS" sign on North upper parapet (`06_nw_service_h151.jpg`)
  const sign = makeFacadeSign('SCHOOL OF STATISTICS', 1.45, 0.14, {
    color: '#2c3035',
    bgColor: null,
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    fontWeight: '700'
  });
  const [sx, sz] = toWorld(2.22, -0.02);
  sign.position.set(sx, floorY + 1.44, sz);
  sign.rotation.y = Math.PI + ry;
  group.add(sign);

  return group;
}
