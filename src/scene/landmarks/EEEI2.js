import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addShrubClusters(parts, coords, minR = 0.055, maxR = 0.085) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 29) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.15, 0.85, 1.05);
    g.rotateY(idx * 0.8);
    g.translate(x, y, z);
    const bucket = idx % 5 === 2 ? 'shrubRed' : idx % 2 === 0 ? 'shrubDark' : 'shrubBright';
    parts.add(bucket, g);
  });
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.012) {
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
 * 1:1 Low-Poly Landmark for UP Diliman Electrical and Electronics Engineering Institute Building 2 (EEEI 2).
 * Osm ID: osm-way-183169386 (cx: -1.65, cz: 50.43), 1.0 unit = 10.0m.
 * Modeled from Street View references (pano_-1.6_50.4 & osm-way-183169386 driving ring):
 * - Preserves exact 23-vertex cleaned OSM footprint (`b.outer`) with grounded plinth (`minY - 0.65`).
 * - West curved glass rotunda (edges 1..8): 3-storey curved glass curtain wall, curved canopy, semi-circular steps, handrail.
 * - Center curved glass rotunda (edges 9..13): 4-storey reflective blue-grey curtain wall, dark cantilevered canopy,
 *   wide front steps flanked by concrete planter boxes with green & red foliage.
 * - Center-East 5-storey tower block (edges 14..15): 6x8 square-grid window screen, vertical louver slot & slit windows.
 * - SE Power Lab wing (edges 16..19): 4 storeys, giant 2-storey corrugated hangar bay door, open stairwell,
 *   and low-arched dark-green-edged overhanging roof.
 * - West wing (edges 20..22, 0): 4-storey end-wall with attic clerestory windows + 3-level bridge link toward EEEI 1.
 */
export function buildEEEI2(b) {
  const mats = {
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xebebe6, roughness: 0.86, flatShading: true }),
    concreteGrey: new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.88, flatShading: true }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x9ea3a8, roughness: 0.90, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7a8086, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x2f4b3e, roughness: 0.80, flatShading: true }),
    glassBlue: new THREE.MeshStandardMaterial({ color: 0x2a4b68, roughness: 0.24, metalness: 0.28, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1c2b38, roughness: 0.30, metalness: 0.22, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2d343b, roughness: 0.60, flatShading: true }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xb2bac2, roughness: 0.45, metalness: 0.45, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.92, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x9c9282, roughness: 0.90, flatShading: true }),
    yellowRail: new THREE.MeshStandardMaterial({ color: 0xd9a826, roughness: 0.72, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x346131, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4c7e40, roughness: 0.88, flatShading: true }),
    shrubRed: new THREE.MeshStandardMaterial({ color: 0x8c2f39, roughness: 0.86, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;
  const wallH = 1.34; // 4 storeys @ ~0.335/floor (3.35m)
  const stories = 4;

  // Skip custom-modeled edges in base facade pass:
  // 1..8 (West rotunda), 9..13 (Center rotunda), 14..15 (5F tower), 16 (stairwell), 17 (SE hangar), 22 (West blank end-wall)
  const customEdges = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 22]);

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.72,
    windowStyle: 'punched',
    plinthMat: 'concreteGrey',
    wallMat: 'concreteLight',
    glassMat: 'glassDark',
    pilasterMat: 'concreteLight',
    mullionMat: 'mullionDark',
    spandrelMat: 'concreteGrey',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.05,
    skipFacadeFn: ({ edgeIdx }) => customEdges.has(edgeIdx)
  });

  const ring = cleanRingCCW(b.outer);
  const getEdge = (idx) => {
    const [ax, az] = ring[idx];
    const [bx, bz] = ring[(idx + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len;
    const nz = -dx / len;
    return {
      ax, az, bx, bz, dx, dz, len, nx, nz,
      tx: dx / len, tz: dz / len,
      midX: (ax + bx) * 0.5,
      midZ: (az + bz) * 0.5,
      rotY: -Math.atan2(dz, dx),
      faceYaw: Math.atan2(nx, nz)
    };
  };

  // 1. West Curved Glass Rotunda (edges 1..8, facing East/NE into courtyard, 3 storeys + curved steps)
  for (let i = 1; i <= 8; i++) {
    const e = getEdge(i);
    // Ground-floor glazed storefront + 2 upper curved glass floors
    parts.addBox('interiorWarm', e.len + 0.02, 0.34, 0.03, e.midX + e.nx * 0.01, floorY + 0.19, e.midZ + e.nz * 0.01, 0, e.rotY, 0);
    parts.addBox('glassBlue', e.len + 0.02, 1.06, 0.04, e.midX + e.nx * 0.02, floorY + 0.55, e.midZ + e.nz * 0.02, 0, e.rotY, 0);
    // Vertical mullions & horizontal transoms
    parts.addBox('mullionDark', 0.024, 1.08, 0.05, e.ax + e.nx * 0.025, floorY + 0.55, e.az + e.nz * 0.025, 0, e.rotY, 0);
    for (const ty of [floorY + 0.36, floorY + 0.72, floorY + 1.08]) {
      parts.addBox('concreteGrey', e.len + 0.04, 0.045, 0.055, e.midX + e.nx * 0.028, ty, e.midZ + e.nz * 0.028, 0, e.rotY, 0);
    }
    // Curved cantilevered concrete canopy above ground floor (edges 3..7)
    if (i >= 3 && i <= 7) {
      parts.addBox('concreteGrey', e.len + 0.08, 0.065, 0.24, e.midX + e.nx * 0.12, floorY + 0.37, e.midZ + e.nz * 0.12, 0, e.rotY, 0);
    }
  }
  // Semi-circular concrete steps at West Rotunda (centered near edge 5..6)
  const wStepCenter = getEdge(5);
  const wStepGroundY = getElevation(wStepCenter.midX + wStepCenter.nx * 0.45, wStepCenter.midZ + wStepCenter.nz * 0.45);
  for (let st = 0; st < 5; st++) {
    const sy = floorY - (st / 5) * Math.max(0.10, floorY - wStepGroundY);
    const rad = 0.22 + st * 0.055;
    parts.addCylinder('concreteGrey', rad, rad, Math.max(0.05, sy - subBotY), 10,
      wStepCenter.midX + wStepCenter.nx * 0.04, (subBotY + sy) * 0.5, wStepCenter.midZ + wStepCenter.nz * 0.04);
  }
  addAngledRail(
    parts, 'metalLight',
    wStepCenter.ax + wStepCenter.nx * 0.08, floorY + 0.12, wStepCenter.az + wStepCenter.nz * 0.08,
    wStepCenter.ax + wStepCenter.nx * 0.40, wStepGroundY + 0.12, wStepCenter.az + wStepCenter.nz * 0.40
  );

  // 2. Center Curved Glass Rotunda (edges 9..13, 4-storey tall blue-grey reflective curtain wall + dark canopy + steps + planters)
  const centerRotundaTop = floorY + 1.48;
  for (let i = 9; i <= 13; i++) {
    const e = getEdge(i);
    // Raise backing concrete core slightly above 4F base to match 4-storey rotunda height
    parts.addGroundedBox('concreteLight', e.len + 0.02, floorY + wallH - 0.04, centerRotundaTop - 0.02, 0.35,
      e.midX - e.nx * 0.16, e.midZ - e.nz * 0.16, e.rotY);
    // Ground-floor warm glazed lobby + upper 3-floor reflective curtain wall
    parts.addBox('interiorWarm', e.len + 0.02, 0.30, 0.03, e.midX + e.nx * 0.01, floorY + 0.17, e.midZ + e.nz * 0.01, 0, e.rotY, 0);
    parts.addBox('glassBlue', e.len + 0.02, 1.34, 0.04, e.midX + e.nx * 0.022, floorY + 0.69, e.midZ + e.nz * 0.022, 0, e.rotY, 0);
    // Vertical mullions + transom lines + thick curved top parapet fascia
    parts.addBox('mullionDark', 0.022, 1.36, 0.05, e.ax + e.nx * 0.028, floorY + 0.69, e.az + e.nz * 0.028, 0, e.rotY, 0);
    for (const ty of [floorY + 0.68, floorY + 1.02]) {
      parts.addBox('mullionDark', e.len + 0.02, 0.018, 0.048, e.midX + e.nx * 0.026, ty, e.midZ + e.nz * 0.026, 0, e.rotY, 0);
    }
    parts.addBox('concreteGrey', e.len + 0.04, 0.13, 0.08, e.midX + e.nx * 0.03, centerRotundaTop - 0.06, e.midZ + e.nz * 0.03, 0, e.rotY, 0);
  }
  // Center Rotunda Main Entrance (anchored at edge 11)
  const cEnt = getEdge(11);
  const cEntGroundY = getElevation(cEnt.midX + cEnt.nx * 0.55, cEnt.midZ + cEnt.nz * 0.55);
  // Dark flat cantilevered canopy
  parts.addBox('interiorDark', 0.88, 0.055, 0.28, cEnt.midX + cEnt.nx * 0.14, floorY + 0.33, cEnt.midZ + cEnt.nz * 0.14, 0, cEnt.rotY, 0);
  // Dark double entrance door
  parts.addBox('interiorDark', 0.24, 0.26, 0.05, cEnt.midX + cEnt.nx * 0.03, floorY + 0.15, cEnt.midZ + cEnt.nz * 0.03, 0, cEnt.rotY, 0);
  // 5 wide front concrete steps
  for (let st = 0; st < 5; st++) {
    const sy = floorY - (st / 5) * Math.max(0.10, floorY - cEntGroundY);
    parts.addGroundedBox('concreteGrey', 0.52, subBotY, sy, 0.08,
      cEnt.midX + cEnt.nx * (0.08 + st * 0.065), cEnt.midZ + cEnt.nz * (0.08 + st * 0.065), cEnt.rotY);
  }
  // Flanking concrete planter boxes with green & red shrubs
  for (const side of [-1, 1]) {
    const px = cEnt.midX + cEnt.tx * (side * 0.44) + cEnt.nx * 0.18;
    const pz = cEnt.midZ + cEnt.tz * (side * 0.44) + cEnt.nz * 0.18;
    parts.addGroundedBox('concreteGrey', 0.32, subBotY, floorY + 0.06, 0.22, px, pz, cEnt.rotY);
    addShrubClusters(parts, [
      [px - cEnt.tx * 0.08, floorY + 0.11, pz - cEnt.tz * 0.08],
      [px, floorY + 0.13, pz],
      [px + cEnt.tx * 0.08, floorY + 0.11, pz + cEnt.tz * 0.08]
    ], 0.045, 0.07);
  }

  // 3. Center-East 5-Storey Tower Block (edges 14..15, rises to floorY + 1.72)
  const towerH = 1.72;
  const e14 = getEdge(14);
  const e15 = getEdge(15);
  // Extrude upper 5th-storey block cleanly over the NE corner polygon
  const towerPoly = [
    [e14.ax, e14.az],
    [e14.bx, e14.bz],
    [e15.bx, e15.bz],
    [e15.bx - e14.tx * e14.len, e15.bz - e14.tz * e14.len]
  ];
  parts.add('concreteLight', makeExtrudedRingGeo(towerPoly, [], floorY + wallH - 0.04, floorY + towerH));
  parts.add('roofDeck', makeExtrudedRingGeo(towerPoly, [], floorY + towerH, floorY + towerH + 0.05));
  // Edge 14 North facade: Left (+t, East) 6x8 square grid window screen; Right (-t, West) vertical louver slot & slit windows
  const gridCenterX = e14.midX + e14.tx * 0.34;
  const gridCenterZ = e14.midZ + e14.tz * 0.34;
  parts.addBox('glassDark', 0.56, 1.32, 0.03, gridCenterX + e14.nx * 0.018, floorY + 0.90, gridCenterZ + e14.nz * 0.018, 0, e14.rotY, 0);
  for (let c = 0; c <= 6; c++) {
    const off = -0.28 + (c / 6) * 0.56;
    parts.addBox('concreteLight', 0.022, 1.34, 0.045, gridCenterX + e14.tx * off + e14.nx * 0.026, floorY + 0.90, gridCenterZ + e14.tz * off + e14.nz * 0.026, 0, e14.rotY, 0);
  }
  for (let r = 0; r <= 8; r++) {
    const ry = floorY + 0.24 + (r / 8) * 1.32;
    parts.addBox('concreteLight', 0.58, 0.022, 0.045, gridCenterX + e14.nx * 0.026, ry, gridCenterZ + e14.nz * 0.026, 0, e14.rotY, 0);
  }
  // Vertical louver slot & flanking horizontal slit windows on -t (West) half of edge 14
  const slitCenterX = e14.midX - e14.tx * 0.34;
  const slitCenterZ = e14.midZ - e14.tz * 0.34;
  parts.addBox('concreteDark', 0.065, 1.44, 0.035, slitCenterX + e14.nx * 0.016, floorY + 0.88, slitCenterZ + e14.nz * 0.016, 0, e14.rotY, 0);
  for (let fl = 0; fl < 5; fl++) {
    const sy = floorY + 0.22 + fl * 0.32;
    for (const side of [-0.18, 0.18]) {
      parts.addBox('glassDark', 0.22, 0.065, 0.03, slitCenterX + e14.tx * side + e14.nx * 0.018, sy, slitCenterZ + e14.tz * side + e14.nz * 0.018, 0, e14.rotY, 0);
    }
  }
  // Edge 15 East facade: subtle horizontal floor bands + ground shrub bed
  for (let fl = 1; fl <= 5; fl++) {
    parts.addBox('concreteGrey', e15.len + 0.04, 0.04, 0.04, e15.midX + e15.nx * 0.02, floorY + fl * 0.335, e15.midZ + e15.nz * 0.02, 0, e15.rotY, 0);
  }

  // 4. SE Power Lab Wing (edges 16..19): Open stairwell (edge 16), Giant Hangar Door + 4F grid (edge 17), Arched Green-Edged Roof
  const e16 = getEdge(16);
  for (let fl = 0; fl < 4; fl++) {
    const ry = floorY + 0.12 + fl * 0.335;
    parts.addBox('concreteGrey', e16.len, 0.04, 0.12, e16.midX + e16.nx * 0.04, ry - 0.10, e16.midZ + e16.nz * 0.04, 0, e16.rotY, 0);
    parts.addBox('metalLight', e16.len - 0.04, 0.018, 0.02, e16.midX + e16.nx * 0.06, ry, e16.midZ + e16.nz * 0.06, 0, e16.rotY, 0);
  }
  const e17 = getEdge(17);
  // Giant 2-storey grey corrugated hangar door on South (-t) 3 bays of edge 17
  const hangarX = e17.midX + e17.tx * 0.38;
  const hangarZ = e17.midZ + e17.tz * 0.38;
  parts.addBox('concreteDark', 1.32, 0.66, 0.04, hangarX + e17.nx * 0.02, floorY + 0.34, hangarZ + e17.nz * 0.02, 0, e17.rotY, 0);
  for (let sl = 0; sl < 9; sl++) {
    parts.addBox('metalLight', 1.28, 0.032, 0.055, hangarX + e17.nx * 0.028, floorY + 0.06 + sl * 0.072, hangarZ + e17.nz * 0.028, 0, e17.rotY, 0);
  }
  parts.addBox('mullionDark', 0.03, 0.66, 0.06, hangarX + e17.nx * 0.032, floorY + 0.34, hangarZ + e17.nz * 0.032, 0, e17.rotY, 0);
  // Punched windows on right 2 bays (floors 1-2) and all 5 bays (floors 3-4) of edge 17
  for (let fl = 0; fl < 4; fl++) {
    const wy = floorY + 0.18 + fl * 0.33;
    const startBay = fl < 2 ? 3 : 0;
    for (let bIdx = startBay; bIdx < 5; bIdx++) {
      const bt = (bIdx + 0.5) / 5;
      const wx = e17.bx - e17.dx * bt + e17.nx * 0.018;
      const wz = e17.bz - e17.dz * bt + e17.nz * 0.018;
      parts.addBox('glassDark', 0.30, 0.16, 0.03, wx, wy, wz, 0, e17.rotY, 0);
      parts.addBox('mullionDark', 0.02, 0.16, 0.038, wx + e17.nx * 0.008, wy, wz + e17.nz * 0.008, 0, e17.rotY, 0);
    }
    parts.addBox('concreteGrey', e17.len + 0.06, 0.045, 0.06, e17.midX + e17.nx * 0.025, floorY + (fl + 1) * 0.335, e17.midZ + e17.nz * 0.025, 0, e17.rotY, 0);
  }
  // Overhanging dark-green-edged roof on SE Power Lab wing (edges 17..19)
  const seRoofPoly = [
    [ring[17][0], ring[17][1]],
    [ring[18][0], ring[18][1]],
    [ring[19][0], ring[19][1]],
    [ring[16][0], ring[16][1]]
  ];
  parts.add('roofGreen', makeExtrudedRingGeo(seRoofPoly, [], floorY + wallH + 0.05, floorY + wallH + 0.14));
  parts.addBox('roofGreen', e17.len + 0.16, 0.07, 0.18, e17.midX + e17.nx * 0.09, floorY + wallH + 0.09, e17.midZ + e17.nz * 0.09, 0, e17.rotY, 0);

  // 5. West End-Wall (edge 22): Clean 4-storey concrete wall with 2 small upper attic clerestory windows
  const e22 = getEdge(22);
  for (const fl of [1, 2, 3, 4]) {
    parts.addBox('concreteGrey', e22.len + 0.04, 0.04, 0.04, e22.midX + e22.nx * 0.02, floorY + fl * 0.335, e22.midZ + e22.nz * 0.02, 0, e22.rotY, 0);
  }
  for (const off of [-0.55, 0.55]) {
    parts.addBox('glassDark', 0.36, 0.12, 0.03, e22.midX + e22.tx * off + e22.nx * 0.018, floorY + wallH - 0.14, e22.midZ + e22.tz * off + e22.nz * 0.018, 0, e22.rotY, 0);
  }

  // 6. 3-Level Open-Air Bridge Walkway connecting North of West Wing (edge 0) toward EEEI 1
  const e0 = getEdge(0);
  const brX = e0.bx - e0.tx * 0.28 + e0.nx * 0.20;
  const brZ = e0.bz - e0.tz * 0.28 + e0.nz * 0.20;
  for (let lv = 1; lv <= 3; lv++) {
    const by = floorY + lv * 0.335;
    parts.addBox('concreteGrey', 0.42, 0.045, 0.40, brX, by, brZ, 0, e0.rotY, 0);
    parts.addBox('metalLight', 0.02, 0.10, 0.38, brX - e0.tx * 0.19, by + 0.07, brZ - e0.tz * 0.19, 0, e0.rotY, 0);
    parts.addBox('metalLight', 0.02, 0.10, 0.38, brX + e0.tx * 0.19, by + 0.07, brZ + e0.tz * 0.19, 0, e0.rotY, 0);
  }

  // 7. Courtyard Yellow Pedestrian Barrier (near SW courtyard corner)
  const e8 = getEdge(8);
  const railX = e8.midX + e8.nx * 0.26;
  const railZ = e8.midZ + e8.nz * 0.26;
  const railY = getElevation(railX, railZ);
  parts.addBox('yellowRail', 0.52, 0.02, 0.02, railX, railY + 0.10, railZ, 0, e8.rotY, 0);
  parts.addBox('yellowRail', 0.52, 0.02, 0.02, railX, railY + 0.05, railZ, 0, e8.rotY, 0);
  for (const rp of [-0.24, 0, 0.24]) {
    parts.addGroundedBox('yellowRail', 0.02, railY - 0.02, railY + 0.11, 0.02, railX + e8.tx * rp, railZ + e8.tz * rp, e8.rotY);
  }

  const group = parts.buildGroup('Landmark_EEEI2', mats);

  // Crisp legible facade signage on Center Rotunda canopy & West Rotunda entrance
  const mainSign = makeFacadeSign('EEEI BUILDING 2', 0.72, 0.11, {
    color: '#f4f6f8',
    bgColor: '#1b2026',
    subtitle: 'UP DILIMAN'
  });
  mainSign.position.set(cEnt.midX + cEnt.nx * 0.285, floorY + 0.33, cEnt.midZ + cEnt.nz * 0.285);
  mainSign.rotation.y = cEnt.faceYaw;
  group.add(mainSign);

  const westSign = makeFacadeSign('EEEI', 0.38, 0.08, {
    color: '#1b2026',
    bgColor: '#ebebe6'
  });
  westSign.position.set(wStepCenter.midX + wStepCenter.nx * 0.245, floorY + 0.37, wStepCenter.midZ + wStepCenter.nz * 0.245);
  westSign.rotation.y = wStepCenter.faceYaw;
  group.add(westSign);

  return group;
}
