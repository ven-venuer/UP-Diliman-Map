import * as THREE from 'three';
import {
  FoliageCollector,
  PartCollector,
  addFootprintFacade,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addSlopedRoof(parts, bucket, cx, cz, widthX, depthZ, ySouth, yNorth, thickness = 0.055) {
  const dy = ySouth - yNorth;
  const pitch = Math.atan2(dy, depthZ);
  const slopeLen = Math.hypot(depthZ, dy);
  parts.addBox(bucket, widthX, thickness, slopeLen, cx, (ySouth + yNorth) * 0.5, cz, -pitch, 0, 0);
}

function addGablePrism(parts, bucket, cx, cz, widthX, depthZ, baseY, peakH) {
  const halfZ = depthZ * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfZ, 0);
  shape.lineTo(halfZ, 0);
  shape.lineTo(0, peakH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: widthX, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(cx - widthX * 0.5, baseY, cz);
  parts.add(bucket, geo);
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.01) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.03) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 6);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * 1:1 Low-Poly Landmark for UP Diliman Energy and Environmental Engineering Building (EEEB).
 * Modeled from 360° & road-drive Street View refs (`osm-way-183246487`, cx: -33.41, cz: 52.30):
 * - Exact 2D OSM footprint (`b.outer`) with 3-storey off-white concrete academic massing
 * - North facade (J. de Jesus St): 8 regular bays divided by full-height vertical concrete fins,
 *   horizontal floor/eyebrow ledges, recessed ground-floor stairwell portal with grille, and
 *   mono-pitch shed roof sloping down toward the north street
 * - Central taller gable volume rising above the north wing
 * - East side: raised 2nd-floor concrete terrace deck on square columns with metal railings
 *   and exterior stair flight
 * - SW high-bay lab wing with grey roll-up service door and clerestory glazing
 * - Perimeter hedge beds and framing campus trees along J. de Jesus St
 */
export function buildEEEB(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xe7e5de, roughness: 0.88, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xd2cfc6, roughness: 0.85, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7d848a, roughness: 0.86, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x6f7b7a, roughness: 0.72, metalness: 0.22, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263946, roughness: 0.28, metalness: 0.22, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x3b434a, roughness: 0.65, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a1f24, roughness: 0.92, flatShading: true }),
    metalSilver: new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.44, metalness: 0.46, flatShading: true }),
    metalDoor: new THREE.MeshStandardMaterial({ color: 0x8e969e, roughness: 0.58, metalness: 0.34, flatShading: true }),
    trunkBrown: new THREE.MeshStandardMaterial({ color: 0x5c4b3b, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const foliage = new FoliageCollector(183246487);
  const { minY, maxY } = getFootprintElevationRange(b.outer);

  const floorY = Math.max(minY + 0.14, (minY + maxY) * 0.5 + 0.05);
  const subBotY = minY - 0.65;
  const stories = 3;
  const floorH = 0.35;
  const wallH = stories * floorH; // 1.05 units (10.5 m)

  // Base 3-storey OSM footprint massing
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.80,
    windowStyle: 'punched',
    plinthMat: 'concreteTrim',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'mullionDark',
    hoodMat: 'concreteTrim',
    spandrelMat: 'concreteWhite',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.055
  });

  // 1. North Wing (z = 49.86..51.18, x = -37.37..-30.96):
  //    8-bay vertical concrete fins, horizontal eyebrow ledges, recessed stairwell, and shed roof
  const nMinX = -37.37;
  const nMaxX = -30.96;
  const nWidth = nMaxX - nMinX; // 6.41
  const nCx = (nMinX + nMaxX) * 0.5;
  const nZ = 49.86;
  const bayCount = 8;
  const bayW = nWidth / bayCount;

  // Horizontal slab/eyebrow ledges on North facade
  for (let fl = 1; fl <= stories; fl++) {
    parts.addBox('concreteTrim', nWidth + 0.08, 0.042, 0.11, nCx, floorY + fl * floorH, nZ - 0.045);
  }

  // 9 full-height vertical concrete fins dividing the 8 bays
  for (let i = 0; i <= bayCount; i++) {
    const fx = nMinX + i * bayW;
    parts.addGroundedBox('concreteWhite', 0.048, subBotY, floorY + wallH + 0.05, 0.12, fx, nZ - 0.05, 0);
  }

  // Bay 3 from West (index 2): recessed stairwell portal with ground-floor grille
  const stairX = nMinX + 2.5 * bayW;
  parts.addBox('interiorDark', bayW - 0.12, 0.30, 0.06, stairX, floorY + 0.15, nZ - 0.015);
  for (let g = -3; g <= 3; g++) {
    parts.addBox('metalSilver', 0.014, 0.28, 0.018, stairX + g * 0.085, floorY + 0.15, nZ - 0.048);
  }
  parts.addBox('concreteTrim', bayW - 0.06, 0.035, 0.12, stairX, floorY + 0.32, nZ - 0.05);

  // Shed roof over North Wing: slopes up from z=49.86 (North) to z=51.18 (South)
  const shedLowY = floorY + wallH + 0.04;
  const shedHighY = floorY + wallH + 0.24;
  addSlopedRoof(parts, 'roofMetal', nCx, 50.52, nWidth + 0.14, 1.38, shedHighY, shedLowY, 0.05);
  // Shed end-wall triangular/sloped infill at West & East ends of North Wing
  for (const endX of [nMinX + 0.04, nMaxX - 0.04]) {
    parts.addBox('concreteWhite', 0.08, 0.12, 1.24, endX, floorY + wallH + 0.07, 50.56);
  }

  // 2. Central Taller Gable Volume (x = -35.6..-31.2, z = 51.20..53.10)
  const coreX = -33.40;
  const coreZ = 52.15;
  const coreW = 4.20;
  const coreD = 1.85;
  const coreBaseY = floorY + wallH + 0.02;
  parts.addBox('concreteWhite', coreW, 0.24, coreD, coreX, coreBaseY + 0.12, coreZ);
  addGablePrism(parts, 'concreteWhite', coreX, coreZ, coreW, coreD, coreBaseY + 0.24, 0.22);
  addSlopedRoof(parts, 'roofMetal', coreX, coreZ - coreD * 0.25, coreW + 0.12, coreD * 0.54, coreBaseY + 0.46, coreBaseY + 0.24, 0.045);
  addSlopedRoof(parts, 'roofMetal', coreX, coreZ + coreD * 0.25, coreW + 0.12, coreD * 0.54, coreBaseY + 0.24, coreBaseY + 0.46, 0.045);

  // 3. East Raised Terrace Deck, Columns, Metal Railings & Exterior Stair (x ~ -30.57..-30.15, z ~ 51.16..52.85)
  const deckX = -30.36;
  const deckZ = 52.00;
  const deckW = 0.44;
  const deckD = 1.66;
  const deckY = floorY + 0.36;
  parts.addBox('concreteTrim', deckW, 0.06, deckD, deckX, deckY, deckZ);
  for (const cz of [51.25, 51.75, 52.25, 52.75]) {
    parts.addGroundedBox('concreteWhite', 0.06, subBotY, deckY - 0.02, 0.06, deckX + 0.16, cz, 0);
  }
  // East deck perimeter railings
  for (const ry of [deckY + 0.07, deckY + 0.13]) {
    parts.addBox('metalSilver', 0.015, 0.015, deckD, deckX + 0.19, ry, deckZ);
  }
  for (let p = 0; p <= 5; p++) {
    const pz = 51.20 + p * (deckD - 0.06) / 5;
    parts.addBox('metalSilver', 0.016, 0.14, 0.016, deckX + 0.19, deckY + 0.08, pz);
  }
  // Exterior stair flight descending on NE side of deck
  const stairBotY = getElevation(deckX + 0.20, 50.85);
  for (let s = 0; s < 5; s++) {
    const t = s / 4;
    const sy = deckY - t * Math.max(0.18, deckY - stairBotY);
    const sz = 51.16 - t * 0.42;
    parts.addGroundedBox('concreteTrim', 0.22, subBotY, sy, 0.10, deckX + 0.06, sz, 0);
  }
  addAngledRail(parts, 'metalSilver', deckX + 0.17, deckY + 0.13, 51.16, deckX + 0.17, stairBotY + 0.14, 50.74, 0.009);

  // 4. SW High-Bay Lab Wing Roll-Up Garage Door (x = -34.28, z = 53.0..54.26)
  parts.addBox('metalDoor', 0.05, 0.36, 0.72, -34.29, floorY + 0.18, 53.62);
  parts.addBox('concreteTrim', 0.08, 0.04, 0.78, -34.29, floorY + 0.37, 53.62);

  // 5. Perimeter Hedge Beds & Framing Campus Trees along J. de Jesus St (clear of road at z=48.65)
  const nHedgeY = getElevation(nCx, 49.68);
  foliage.addHedgeLine(-37.25, 49.68, -31.05, 49.68, nHedgeY, 0.08, 0.075);
  const eHedgeY = getElevation(-30.05, 52.0);
  foliage.addHedgeLine(-30.05, 50.25, -30.05, 53.45, eHedgeY, 0.075, 0.075);

  // Framing rain trees on North/East lawn (matching Street View canopy without blocking facade)
  for (const [tx, tz, th, cr] of [
    [-36.25, 49.38, 0.82, 0.38],
    [-31.75, 49.36, 0.90, 0.42],
    [-29.75, 50.65, 0.86, 0.40]
  ]) {
    const ty = getElevation(tx, tz);
    parts.addCylinder('trunkBrown', 0.024, 0.042, th, 6, tx, ty + th * 0.5, tz);
    foliage.addPuff(tx, ty + th + cr * 0.35, tz, cr * 1.15, cr * 0.62, cr * 1.10, 0x3e6917);
    foliage.addPuff(tx - cr * 0.42, ty + th + cr * 0.25, tz + cr * 0.20, cr * 0.78, cr * 0.52, cr * 0.78, 0x4f7f20);
    foliage.addPuff(tx + cr * 0.40, ty + th + cr * 0.28, tz - cr * 0.18, cr * 0.80, cr * 0.54, cr * 0.76, 0x619428);
  }

  const group = parts.buildGroup('Landmark_EEEB', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // Crisp 3D-mounted signage on North entrance eyebrow & East terrace fascia
  const northSign = makeFacadeSign('ENERGY & ENVIRONMENTAL ENGG. BLDG.', 0.92, 0.065, { color: '#20262c' });
  northSign.position.set(stairX, floorY + 0.365, nZ - 0.115);
  northSign.rotation.y = Math.PI;
  group.add(northSign);

  const eastSign = makeFacadeSign('EEEB', 0.30, 0.065, { color: '#20262c' });
  eastSign.position.set(deckX + 0.225, deckY, deckZ);
  eastSign.rotation.y = Math.PI / 2;
  group.add(eastSign);

  return group;
}
