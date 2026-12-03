import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';

function addGroundQuadStrip(parts, bucket, x0, x1, z0, z1, yOffset, nxSegs = 4, nzSegs = 4, skirtDepth = 0) {
  const positions = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };
  for (let ix = 0; ix < nxSegs; ix++) {
    const ux0 = ix / nxSegs;
    const ux1 = (ix + 1) / nxSegs;
    const px0 = x0 + (x1 - x0) * ux0;
    const px1 = x0 + (x1 - x0) * ux1;
    for (let iz = 0; iz < nzSegs; iz++) {
      const uz0 = iz / nzSegs;
      const uz1 = (iz + 1) / nzSegs;
      const pz0 = z0 + (z1 - z0) * uz0;
      const pz1 = z0 + (z1 - z0) * uz1;
      const y00 = getElevation(px0, pz0) + yOffset;
      const y10 = getElevation(px1, pz0) + yOffset;
      const y01 = getElevation(px0, pz1) + yOffset;
      const y11 = getElevation(px1, pz1) + yOffset;
      pushTri(px0, y00, pz0, px0, y01, pz1, px1, y11, pz1);
      pushTri(px0, y00, pz0, px1, y11, pz1, px1, y10, pz0);
    }
  }
  if (skirtDepth > 0) {
    const y0 = getElevation(x0, z0) + yOffset;
    const y1 = getElevation(x0, z1) + yOffset;
    pushTri(x0, y0, z0, x0, y0 - skirtDepth, z0, x0, y1 - skirtDepth, z1);
    pushTri(x0, y0, z0, x0, y1 - skirtDepth, z1, x0, y1, z1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  parts.add(bucket, geo);
}

function addDrivewayApron(parts, bucket, xRoad, xBack, zRoad0, zRoad1, zBack0, zBack1, yRoadOff, yBackOff, segs = 6) {
  const positions = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };
  for (let ix = 0; ix < segs; ix++) {
    const tx0 = ix / segs;
    const tx1 = (ix + 1) / segs;
    const px0 = xRoad + (xBack - xRoad) * tx0;
    const px1 = xRoad + (xBack - xRoad) * tx1;
    const yOff0 = yRoadOff + (yBackOff - yRoadOff) * tx0;
    const yOff1 = yRoadOff + (yBackOff - yRoadOff) * tx1;
    const az0 = zRoad0 + (zBack0 - zRoad0) * tx0;
    const az1 = zRoad1 + (zBack1 - zRoad1) * tx0;
    const bz0 = zRoad0 + (zBack0 - zRoad0) * tx1;
    const bz1 = zRoad1 + (zBack1 - zRoad1) * tx1;
    for (let iz = 0; iz < 4; iz++) {
      const tz0 = iz / 4;
      const tz1 = (iz + 1) / 4;
      const q00z = az0 + (az1 - az0) * tz0;
      const q01z = az0 + (az1 - az0) * tz1;
      const q10z = bz0 + (bz1 - bz0) * tz0;
      const q11z = bz0 + (bz1 - bz0) * tz1;
      const y00 = getElevation(px0, q00z) + yOff0;
      const y01 = getElevation(px0, q01z) + yOff0;
      const y10 = getElevation(px1, q10z) + yOff1;
      const y11 = getElevation(px1, q11z) + yOff1;
      pushTri(px0, y00, q00z, px0, y01, q01z, px1, y11, q11z);
      pushTri(px0, y00, q00z, px1, y11, q11z, px1, y10, q10z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  parts.add(bucket, geo);
}

function addGroundedWallSegment(parts, bucket, x0, z0, x1, z1, thick, hAboveElev) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.02) return;
  const mx = (x0 + x1) * 0.5;
  const mz = (z0 + z1) * 0.5;
  const ym = getElevation(mx, mz);
  const topY = ym + hAboveElev;
  const botY = ym - 0.35;
  const h = topY - botY;
  const g = new THREE.BoxGeometry(thick, h, len + thick * 0.45);
  g.rotateY(Math.atan2(dx, dz));
  g.translate(mx, botY + h * 0.5, mz);
  parts.add(bucket, g);
}

function addMullionedWindow(parts, cx, cy, cz, spanW, winH, axis, depth = 0.08, cols = 4) {
  const isZ = axis === 'z';
  const bx = isZ ? depth : spanW;
  const bz = isZ ? spanW : depth;
  parts.addBox('glassLight', bx, winH, bz, cx, cy, cz);
  const frameThick = 0.014;
  const frameDepth = depth + 0.016;
  const fbx = isZ ? frameDepth : spanW;
  const fbz = isZ ? spanW : frameDepth;
  parts.addBox('windowFrame', fbx, frameThick, fbz, cx, cy + 0.02, cz);
  for (let i = 0; i <= cols; i++) {
    const off = -spanW * 0.5 + (spanW * i) / cols;
    parts.addBox(
      'windowFrame',
      isZ ? frameDepth : frameThick,
      winH,
      isZ ? frameThick : frameDepth,
      isZ ? cx : cx + off,
      cy,
      isZ ? cz + off : cz
    );
  }
}

function addPalmTree(parts, foliage, tx, tz, height, leanX = 0.03, leanZ = 0.02) {
  const by = getElevation(tx, tz) + 0.02;
  const topX = tx + leanX;
  const topZ = tz + leanZ;
  const topY = by + height;
  const trunk = new THREE.CylinderGeometry(0.008, 0.013, height, 6);
  trunk.rotateZ(-leanX * 0.55);
  trunk.rotateX(leanZ * 0.55);
  trunk.translate((tx + topX) * 0.5, by + height * 0.5, (tz + topZ) * 0.5);
  parts.add('treeBark', trunk);

  const fronds = [
    [0.00, 0.03, 0.00, 0.11, 0.06, 0.11, 0x5c9127],
    [0.11, -0.02, 0.00, 0.15, 0.045, 0.07, 0x4c7c20],
    [-0.11, -0.02, 0.02, 0.15, 0.045, 0.07, 0x3e6a16],
    [0.00, -0.02, 0.11, 0.07, 0.045, 0.15, 0x62962a],
    [-0.02, -0.02, -0.11, 0.07, 0.045, 0.15, 0x4b791e],
    [0.08, -0.04, 0.08, 0.12, 0.04, 0.11, 0x538623],
    [-0.08, -0.04, -0.08, 0.12, 0.04, 0.11, 0x3b6515]
  ];
  for (const [dx, dy, dz, sx, sy, sz, col] of fronds) {
    foliage.addPuff(topX + dx, topY + dy, topZ + dz, sx, sy, sz, col);
  }
}

function addCanopyTree(parts, foliage, tx, tz, trunkH, forks, puffs) {
  const ty = getElevation(tx, tz) + 0.14;
  parts.addCylinder('treeBark', 0.032, 0.050, trunkH, 6, tx, ty + trunkH * 0.5, tz);
  for (const [fx, fy, fz, rad, len, rx, rz] of forks) {
    const g = new THREE.CylinderGeometry(rad * 0.72, rad, len, 5);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(tx + fx, ty + fy, tz + fz);
    parts.add('treeBark', g);
  }
  for (const [dx, dy, dz, sx, sy, sz, col] of puffs) {
    foliage.addPuff(tx + dx, ty + dy, tz + dz, sx, sy, sz, col);
  }
}

/**
 * Standalone 1:1 low-poly model of the real Cesar E.A. Virata School of Business (VSB, OSM way-30605393).
 * Modeled to real UP Diliman 1:1 scale (1.0 unit = 10 m) against Street View references:
 * - Curved car drop-off driveway flush with Osmeña Ave curb cuts around a standalone curved terracotta brick island
 * - 3-storey wings (wingH = 1.12) & 5-storey center tower (towerH = 1.72) aligned cleanly with real bay rhythm
 * - Hero center-front trunk, North & South mature canopy trees, South-lawn palm stand & dense tropical shrubs
 */
export function buildVirataSchoolBusiness(b) {
  const mats = {
    creamWall: new THREE.MeshStandardMaterial({ color: 0xd3c8a6, roughness: 0.9, flatShading: true }),
    creamLight: new THREE.MeshStandardMaterial({ color: 0xdcd3b8, roughness: 0.85, flatShading: true }),
    pavingLight: new THREE.MeshStandardMaterial({ color: 0xd0cabf, roughness: 0.92, flatShading: true }),
    drivewayGray: new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.92, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({ color: 0xa8553e, roughness: 0.9, flatShading: true }),
    soilDark: new THREE.MeshStandardMaterial({ color: 0x4d4035, roughness: 0.95, flatShading: true }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.9, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.9, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x2f414f, roughness: 0.55, flatShading: true }),
    glassLight: new THREE.MeshStandardMaterial({ color: 0x5d7282, roughness: 0.48, flatShading: true }),
    windowFrame: new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.58, flatShading: true }),
    downspout: new THREE.MeshStandardMaterial({ color: 0x8d949b, roughness: 0.65, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2025, roughness: 0.95, flatShading: true }),
    treeBark: new THREE.MeshStandardMaterial({ color: 0x5d4736, roughness: 0.94, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const frontMidY = getElevation(51.45, -13.96);
  const floorY = frontMidY + 0.085;
  const rearPlinthTopY = Math.max(floorY + 0.04, maxY + 0.03);
  const subBotY = minY - 0.65;

  const minX = 51.30;
  const maxX = 56.75;
  const minZ = -16.97;
  const maxZ = -10.95;
  const cz = (minZ + maxZ) * 0.5;
  const wingH = 0.98;
  const wingTopY = floorY + wingH;
  const towerH = 1.56;
  const towerTopY = floorY + towerH;

  // 1. Standalone Curved Terracotta Brick Planter Island & Front Sidewalk (`X: 50.14..50.68, Z: -16.40..-11.42`)
  addGroundQuadStrip(parts, 'pavingLight', 50.14, 50.36, -16.40, -11.42, 0.118, 2, 10, 0.10);

  const islandPts = [
    [50.68, -16.34],
    [50.56, -16.40],
    [50.42, -16.34],
    [50.35, -16.18],
    [50.35, -11.64],
    [50.42, -11.48],
    [50.56, -11.42],
    [50.68, -11.48],
    [50.68, -16.34]
  ];
  for (let i = 0; i < islandPts.length - 1; i++) {
    const [ax, az] = islandPts[i];
    const [bx, bz] = islandPts[i + 1];
    addGroundedWallSegment(parts, 'brickRed', ax, az, bx, bz, 0.064, 0.185);
  }
  addGroundQuadStrip(parts, 'soilDark', 50.37, 50.66, -16.26, -11.56, 0.160, 2, 10, 0.06);

  // 2. Flush Curved Car Drop-Off Driveway Loop (tightened to real single-lane driveway mouths)
  addDrivewayApron(parts, 'drivewayGray', 50.13, 51.40, -11.42, -10.48, -11.42, -10.95, 0.086, 0.092, 6);
  addGroundQuadStrip(parts, 'drivewayGray', 50.66, 51.48, -16.40, -11.42, 0.092, 4, 10, 0.08);
  addDrivewayApron(parts, 'drivewayGray', 50.01, 51.40, -17.35, -16.40, -16.95, -16.40, 0.086, 0.092, 6);

  // Outer South & North pedestrian aprons sitting cleanly behind RoadBuilder's sidewalk curb & clear of way-6259726 (`Z <= -9.92`)
  addGroundQuadStrip(parts, 'pavingLight', 50.39, 51.45, -10.48, -9.92, 0.114, 2, 2, 0.08);
  addGroundQuadStrip(parts, 'pavingLight', 50.28, 51.45, -18.25, -17.35, 0.114, 2, 3, 0.08);

  // 3. Stepped Plinth: keep West front at `floorY` (~3 low steps above driveway) & raise rear interior plinth over uphill slope
  const plinthCx = (minX + maxX) * 0.5;
  const plinthW = maxX - minX;
  parts.addGroundedBox('creamWall', plinthW, subBotY, floorY + 0.02, maxZ - minZ, plinthCx, cz);
  parts.addGroundedBox('creamWall', maxX - 52.80, subBotY, rearPlinthTopY, maxZ - minZ - 0.12, (52.80 + maxX) * 0.5, cz);

  // 4. Inner Projecting 3-Storey Wing Pavilions (`Z: -15.80..-14.76` North & `Z: -13.16..-12.12` South)
  const innerWings = [
    { z0: -15.80, z1: -14.76 },
    { z0: -13.16, z1: -12.12 }
  ];
  for (const iw of innerWings) {
    const iwD = iw.z1 - iw.z0;
    const iwMid = (iw.z0 + iw.z1) * 0.5;
    const nicheBayW = iwD - 0.34;

    // Slender vertical cream cheek walls protruding to X = 51.30 + offset low brick bases (avoids coplanar speckle)
    for (const czWall of [iw.z0 + 0.08, iw.z1 - 0.08]) {
      parts.addGroundedBox('creamWall', 0.48, floorY + 0.01, wingTopY, 0.15, minX + 0.24, czWall);
      parts.addGroundedBox('brickRed', 0.22, subBotY, floorY + 0.19, 0.175, minX + 0.10, czWall);
    }
    // Thin vertical metal downspouts along inner cheek faces
    parts.addBox('downspout', 0.020, wingH, 0.020, minX + 0.04, floorY + wingH * 0.5, iw.z0 + 0.165);
    parts.addBox('downspout', 0.020, wingH, 0.020, minX + 0.04, floorY + wingH * 0.5, iw.z1 - 0.165);

    // Deeply recessed wing loggia wall set back at X = 51.62
    parts.addGroundedBox('creamWall', maxX - 51.62, subBotY, wingTopY, iwD - 0.04, (51.62 + maxX) * 0.5, iwMid);
    addMullionedWindow(parts, 51.60, floorY + 0.15, iwMid, nicheBayW, 0.19, 'z', 0.08, 4);

    // Floors 2 & 3 recessed cream spandrel walls & dark ribbon windows
    for (const [spY, winY] of [
      [floorY + 0.36, floorY + 0.49],
      [floorY + 0.65, floorY + 0.79]
    ]) {
      parts.addBox('creamWall', 0.12, 0.13, nicheBayW, 51.56, spY, iwMid);
      parts.addBox('glassDark', 0.08, 0.13, nicheBayW, 51.60, winY, iwMid);
    }
    // Floor-3 header beam & shaded loggia soffit
    parts.addBox('creamWall', 0.14, 0.12, nicheBayW, 51.56, wingTopY - 0.06, iwMid);
    parts.addBox('interiorDark', 0.28, 0.03, nicheBayW, minX + 0.17, wingTopY - 0.015, iwMid);

    // Shallow overhanging slate roof eaves
    parts.addBox('roofSlate', maxX - minX + 0.22, 0.032, iwD + 0.16, (minX + maxX) * 0.5 - 0.04, wingTopY + 0.016, iwMid);
    parts.addPedimentGable('roofSlate', iwD + 0.10, 0.065, maxX - minX + 0.12, (minX + maxX) * 0.5 - 0.04, wingTopY + 0.032, iwMid, 'x');
  }

  // 5. Outer 3-Storey Gallery Wings (`Z: -16.97..-15.80` North & `Z: -12.12..-10.95` South, set back at X = 51.50)
  const outerWings = [
    { z0: minZ, z1: -15.80, isSouth: false },
    { z0: -12.12, z1: maxZ, isSouth: true }
  ];
  for (const ow of outerWings) {
    const owD = ow.z1 - ow.z0;
    const owMid = (ow.z0 + ow.z1) * 0.5;
    const owStartX = 51.50;
    const owCx = (owStartX + maxX) * 0.5;
    const owW = maxX - owStartX;
    const sideZ = ow.isSouth ? ow.z1 - 0.04 : ow.z0 + 0.04;

    // Deep recessed terracotta brick stairwell notch between inner & outer wings with slit windows
    const notchZ = ow.isSouth ? ow.z0 + 0.03 : ow.z1 - 0.03;
    parts.addGroundedBox('brickRed', 0.36, subBotY, wingTopY - 0.02, 0.28, owStartX + 0.20, notchZ);
    for (const fy of [floorY + 0.17, floorY + 0.46, floorY + 0.76]) {
      parts.addBox('glassDark', 0.06, 0.12, 0.10, owStartX + 0.03, fy, notchZ);
    }

    // Recessed gallery core behind horizontal spandrels
    parts.addGroundedBox('interiorDark', owW - 0.32, subBotY, wingTopY - 0.04, owD - 0.16, owCx + 0.12, owMid);

    // West & Side ground-floor multi-pane mullioned windows + upper spandrels
    addMullionedWindow(parts, owStartX + 0.07, floorY + 0.15, owMid, owD - 0.32, 0.19, 'z', 0.12, 3);
    addMullionedWindow(parts, owCx + 0.16, floorY + 0.15, sideZ, owW - 0.44, 0.19, 'x', 0.10, 6);
    for (const fy of [floorY + 0.36, floorY + 0.65, wingTopY - 0.05]) {
      parts.addBox('creamLight', 0.18, 0.11, owD - 0.10, owStartX + 0.05, fy, owMid);
      parts.addBox('creamLight', owW - 0.08, 0.11, 0.15, owCx, fy, sideZ);
    }

    // Wide warm terracotta brick SW & NW corner shaft + vertical cream corner & gallery pilasters with offset brick pedestals
    const cornerZ = ow.isSouth ? ow.z1 - 0.05 : ow.z0 + 0.05;
    parts.addGroundedBox('brickRed', 0.56, subBotY, wingTopY - 0.02, 0.22, owStartX + 0.28, cornerZ);
    parts.addGroundedBox('creamWall', 0.18, floorY - 0.04, wingTopY, 0.20, owStartX + 0.06, cornerZ);
    for (const px of [52.85, 54.15, 55.45, maxX - 0.12]) {
      parts.addGroundedBox('creamWall', 0.18, floorY + 0.01, wingTopY, 0.18, px, sideZ);
      parts.addGroundedBox('brickRed', 0.20, subBotY, floorY + 0.18, 0.20, px, sideZ);
    }
    // Thin overhanging slate eaves on outer gallery
    parts.addBox('roofSlate', owW + 0.16, 0.032, owD + 0.14, owCx - 0.02, wingTopY + 0.016, owMid);
    parts.addPedimentGable('roofSlate', owD + 0.08, 0.062, owW + 0.08, owCx - 0.02, wingTopY + 0.032, owMid, 'x');
  }

  // East Rear 3-storey Wing Connector (`X: 55.20..56.75`)
  parts.addGroundedBox('interiorDark', 1.45, subBotY, wingTopY - 0.04, maxZ - minZ - 2.10, maxX - 0.78, cz);
  for (const fy of [floorY + 0.36, floorY + 0.65, wingTopY - 0.05]) {
    parts.addBox('creamLight', 0.16, 0.11, maxZ - minZ - 0.10, maxX - 0.06, fy, cz);
  }
  for (const pz of [minZ + 2.25, minZ + 3.01, minZ + 3.77]) {
    parts.addGroundedBox('creamWall', 0.18, floorY + 0.01, wingTopY, 0.18, maxX - 0.08, pz);
  }
  parts.addBox('roofSlate', 1.65, 0.036, maxZ - minZ + 0.14, maxX - 0.78, wingTopY + 0.018, cz);

  // 6. Recessed 5-Storey Central Tower Core (`X: 51.72..56.10, Z: -14.78..-13.14`)
  const coreMinX = 51.72;
  const coreMaxX = 56.10;
  const coreW = coreMaxX - coreMinX;
  const coreCx = (coreMinX + coreMaxX) * 0.5;
  const coreD = 1.64;
  parts.addGroundedBox('creamWall', coreW, subBotY, towerTopY, coreD, coreCx, cz);
  parts.addBox('creamLight', coreW + 0.10, 0.09, coreD + 0.10, coreCx, towerTopY + 0.015, cz);
  parts.addBox('roofSlate', coreW - 0.04, 0.035, coreD - 0.04, coreCx, towerTopY + 0.055, cz);

  // Twin vertical terracotta brick stair towers flanking central balconies, each with TWO columns of 5 stacked windows
  for (const shaftZ of [-14.62, -13.30]) {
    parts.addGroundedBox('brickRed', 0.34, subBotY, towerTopY - 0.02, 0.34, coreMinX - 0.04, shaftZ);
    for (let fl = 0; fl < 5; fl++) {
      const wy = floorY + 0.14 + fl * 0.27;
      for (const dzWin of [-0.075, 0.075]) {
        parts.addBox('glassDark', 0.07, 0.125, 0.085, coreMinX - 0.19, wy, shaftZ + dzWin);
        parts.addBox('windowFrame', 0.08, 0.013, 0.095, coreMinX - 0.19, wy - 0.065, shaftZ + dzWin);
      }
    }
  }

  // Central bay: recessed aluminum-framed glass entrance behind 3 dark granite lobby steps
  const baySpanZ = 1.00;
  addMullionedWindow(parts, coreMinX - 0.04, floorY + 0.125, cz, baySpanZ, 0.22, 'z', 0.10, 4);

  for (let s = 0; s < 3; s++) {
    const sx = 51.40 + s * 0.10;
    const sy = floorY - 0.03 + s * 0.015;
    parts.addGroundedBox('stoneDark', 0.11, floorY - 0.18, sy, 1.00, sx, cz);
  }
  parts.addGroundedBox('brickRed', 0.28, floorY - 0.14, floorY + 0.06, 0.15, 51.54, -14.56);
  parts.addGroundedBox('brickRed', 0.28, floorY - 0.14, floorY + 0.06, 0.15, 51.54, -13.36);

  // Marquee fascia beam (Level 1) + 3 upper cantilevered cream balconies (Levels 2, 3 inline with wings, Level 4 above)
  const balcLevels = [
    { dy: 0.28, h: 0.13, proj: 0.34, hasWin: false },
    { dy: 0.55, h: 0.14, proj: 0.30, hasWin: true },
    { dy: 0.84, h: 0.14, proj: 0.30, hasWin: true },
    { dy: 1.13, h: 0.14, proj: 0.30, hasWin: true }
  ];
  for (const bl of balcLevels) {
    const by = floorY + bl.dy;
    if (bl.hasWin) {
      parts.addBox('glassDark', 0.12, 0.125, baySpanZ, coreMinX - 0.03, by - 0.125, cz);
    }
    parts.addBox('creamLight', bl.proj, bl.h, baySpanZ + 0.06, coreMinX - bl.proj * 0.5 + 0.02, by, cz);
  }
  // Floor 5 penthouse recessed window band above the 4th cantilevered balcony
  parts.addBox('glassDark', 0.12, 0.125, baySpanZ, coreMinX - 0.03, floorY + 1.29, cz);

  // 7. Exact Real-Life Foreground Trees, South Palms & Lush Tropical Shrub Beds
  const foliage = new FoliageCollector(10209);

  // Brick planter island tropical groundcover (leaving clear pedestal pocket around Spirit of Business at 50.46,-13.92)
  foliage.addHedgeLine(50.45, -16.22, 50.45, -14.28, getElevation(50.45, cz) + 0.165, 0.062, 0.082);
  foliage.addHedgeLine(50.45, -13.52, 50.45, -11.60, getElevation(50.45, cz) + 0.165, 0.062, 0.082);
  foliage.addHedgeLine(50.56, -16.22, 50.56, -11.60, getElevation(50.56, cz) + 0.165, 0.062, 0.082);
  foliage.addShrub(50.52, getElevation(50.52, -16.26) + 0.165, -16.26, 0.072);
  foliage.addShrub(50.52, getElevation(50.52, -11.56) + 0.165, -11.56, 0.072);

  // Building foundation tropical shrub beds along South & North wings (visible in Angle A & Angle B)
  foliage.addHedgeLine(51.34, -15.72, 51.34, -14.84, getElevation(51.34, -15.28) + 0.08, 0.065, 0.075);
  foliage.addHedgeLine(51.34, -13.08, 51.34, -12.18, getElevation(51.34, -12.63) + 0.08, 0.065, 0.075);
  foliage.addHedgeLine(51.52, -12.06, 51.52, -11.02, getElevation(51.52, -11.54) + 0.08, 0.068, 0.080);

  // Lush South driveway lawn shrub beds (strictly North of way-6259726 service alley, Z <= -9.95)
  foliage.addHedgeLine(50.36, -10.42, 51.15, -10.84, getElevation(50.70, -10.62) + 0.08, 0.068, 0.090);
  foliage.addHedgeLine(50.42, -10.04, 51.24, -10.38, getElevation(50.80, -10.20) + 0.08, 0.068, 0.085);

  // Center-front Hero Canopy Tree at `(50.60, -13.80)` (building-side of planter island, clear of Spirit of Business pedestal)
  addCanopyTree(parts, foliage, 50.60, -13.80, 0.96, [
    [-0.08, 1.05, -0.09, 0.024, 0.36, -0.35, 0.25],
    [0.09, 1.05, 0.09, 0.024, 0.36, 0.35, -0.25]
  ], [
    [0.00, 1.36, 0.00, 0.62, 0.25, 0.68, 0x45731a],
    [-0.18, 1.35, -0.28, 0.48, 0.22, 0.48, 0x568723],
    [0.18, 1.38, 0.28, 0.46, 0.22, 0.48, 0x386114],
    [0.08, 1.54, -0.06, 0.46, 0.22, 0.46, 0x679a2f],
    [-0.06, 1.50, 0.24, 0.42, 0.20, 0.44, 0x4b7b1f],
    [0.04, 1.64, -0.22, 0.40, 0.20, 0.42, 0x5d9028]
  ]);

  // North Flanking Canopy Tree at `(50.54, -15.35)`
  addCanopyTree(parts, foliage, 50.54, -15.35, 0.88, [
    [0.04, 0.96, 0.11, 0.022, 0.35, 0.38, -0.18],
    [-0.06, 0.98, -0.11, 0.022, 0.35, -0.38, 0.20]
  ], [
    [0.00, 1.36, 0.00, 0.60, 0.25, 0.66, 0x4b7b1f],
    [0.18, 1.35, 0.28, 0.46, 0.22, 0.48, 0x5c8e27],
    [-0.16, 1.38, -0.28, 0.46, 0.22, 0.48, 0x3b6416],
    [0.04, 1.50, 0.06, 0.44, 0.20, 0.44, 0x6fa132],
    [0.14, 1.48, -0.20, 0.40, 0.20, 0.42, 0x46761b],
    [-0.12, 1.62, 0.22, 0.38, 0.19, 0.40, 0x62962a]
  ]);

  // South Flanking Canopy Tree at `(50.55, -12.30)`
  addCanopyTree(parts, foliage, 50.55, -12.30, 0.90, [
    [-0.06, 0.98, -0.09, 0.022, 0.34, -0.32, 0.20],
    [0.08, 0.98, 0.08, 0.022, 0.34, 0.32, -0.22]
  ], [
    [0.00, 1.36, 0.00, 0.58, 0.25, 0.64, 0x47771d],
    [0.16, 1.35, -0.24, 0.46, 0.22, 0.46, 0x5a8c26],
    [-0.16, 1.38, 0.24, 0.46, 0.22, 0.46, 0x386114],
    [0.04, 1.50, -0.04, 0.42, 0.20, 0.42, 0x6a9c30],
    [0.12, 1.46, 0.22, 0.38, 0.19, 0.40, 0x4f7f20],
    [-0.10, 1.62, -0.18, 0.38, 0.19, 0.40, 0x609329]
  ]);

  // Graceful Multi-Height Manila / Royal Palm Clusters at Ground-to-Floor-2 Height along South Driveway & Stairwell
  for (const [px, pz, ph, lx, lz] of [
    [51.22, -12.02, 0.72, -0.03, 0.02],
    [51.24, -11.78, 0.52, -0.02, 0.03],
    [50.98, -11.42, 0.66, -0.04, -0.02],
    [51.14, -11.08, 0.48, -0.03, 0.02],
    [51.05, -10.58, 0.68, -0.04, -0.02],
    [51.18, -10.22, 0.46, -0.02, 0.02],
    [50.82, -10.06, 0.56, -0.03, -0.02]
  ]) {
    addPalmTree(parts, foliage, px, pz, ph, lx, lz);
  }

  const group = parts.buildGroup('Landmark_VirataSchoolBusiness', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // Crisp Marquee Signage facing West toward Academic Oval
  const sign = makeFacadeSign('U.P. CESAR E.A. VIRATA SCHOOL OF BUSINESS', 0.98, 0.088, {
    color: '#23201d',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(coreMinX - 0.33, floorY + 0.28, cz);
  group.add(sign);

  return group;
}
