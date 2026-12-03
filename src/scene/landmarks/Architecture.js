import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo
} from './landmarkUtils.js';

function addAngledBar(parts, bucket, x1, y1, z1, x2, y2, z2, r = 0.012) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.02) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(r, r, len, 6);
  cyl.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  );
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * Adds a recessed 3D studio window band along a wall segment (ax, az) -> (bx, bz)
 * with outward normal (nx, nz), dark interior backing, glass pane, and grid mullions.
 */
function addWindowBand(parts, ax, az, bx, bz, nx, nz, yBot, yTop, cols, rows, mullionMat = 'mullionLight') {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.25) return;
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;
  const rotY = -Math.atan2(dz, dx);
  const h = yTop - yBot;
  const midY = (yBot + yTop) * 0.5;

  // Recessed interior backing & glass pane
  parts.addBox('interiorDark', len, h, 0.05, midX - nx * 0.015, midY, midZ - nz * 0.015, 0, rotY, 0);
  parts.addBox('glassStudio', len, h - 0.02, 0.03, midX + nx * 0.01, midY, midZ + nz * 0.01, 0, rotY, 0);

  // Outer perimeter frame
  parts.addBox(mullionMat, len + 0.02, 0.024, 0.055, midX + nx * 0.022, yTop - 0.01, midZ + nz * 0.022, 0, rotY, 0);
  parts.addBox(mullionMat, len + 0.02, 0.024, 0.055, midX + nx * 0.022, yBot + 0.01, midZ + nz * 0.022, 0, rotY, 0);

  // Horizontal transoms
  for (let r = 1; r < rows; r++) {
    const ty = yBot + (r / rows) * h;
    parts.addBox(mullionMat, len, 0.016, 0.045, midX + nx * 0.022, ty, midZ + nz * 0.022, 0, rotY, 0);
  }

  // Vertical mullions
  for (let c = 0; c <= cols; c++) {
    const t = c / cols;
    const mx = ax + dx * t + nx * 0.024;
    const mz = az + dz * t + nz * 0.024;
    const w = c === 0 || c === cols ? 0.028 : 0.016;
    parts.addBox(mullionMat, w, h, 0.045, mx, midY, mz, 0, rotY, 0);
  }
}

/**
 * Adds a sloped rectangular prism (roof slab or gable wall) from pA->pB with depth along (dxD, dzD).
 */
function addSlopedSlab(parts, bucket, ax, az, bx, bz, yA, yB, thick, dxD, dzD) {
  const w = Math.hypot(bx - ax, bz - az);
  const d = Math.hypot(dxD, dzD);
  const cx = (ax + bx) * 0.5 + dxD * 0.5;
  const cz = (az + bz) * 0.5 + dzD * 0.5;
  const cy = (yA + yB) * 0.5;
  const yaw = -Math.atan2(bz - az, bx - ax);
  const slope = Math.atan2(yB - yA, w);
  const g = new THREE.BoxGeometry(Math.hypot(w, yB - yA), thick, d);
  g.rotateZ(slope);
  g.rotateY(yaw);
  g.translate(cx, cy, cz);
  parts.add(bucket, g);
}

/**
 * 1:1 low-poly model of the UP Diliman College of Architecture (`architecture`, OSM `way-40670690`).
 * Modeled from Street View refs (`01`–`07`, especially `02`, `03`, `05`) over the exact 21-vertex footprint:
 * - 2-story circular glass-and-concrete rotunda drum (`R=0.63`) with recessed ground entry & rooftop terrace railing
 * - North/NE terracotta-brick gable & studio wing with sloped shed roof and recessed gridded studio windows
 * - Sweeping elevated concrete entry ramp with tubular metal handrails connecting the North lawn to the 2F rotunda landing
 * - Raised clerestory monitor and South/SW terracotta-brick & gridded-glass studio wing grounded to sloped DEM
 */
export function buildArchitecture(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xeee9df, roughness: 0.86, flatShading: true }),
    concretePlinth: new THREE.MeshStandardMaterial({ color: 0xb6b1a6, roughness: 0.90, flatShading: true }),
    terracottaBrick: new THREE.MeshStandardMaterial({ color: 0x9b432b, roughness: 0.88, flatShading: true }),
    glassStudio: new THREE.MeshStandardMaterial({ color: 0x1e2e38, roughness: 0.26, metalness: 0.28, flatShading: true }),
    mullionLight: new THREE.MeshStandardMaterial({ color: 0xcbd0d4, roughness: 0.54, metalness: 0.24, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.62, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.94, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.88, flatShading: true }),
    metalRail: new THREE.MeshStandardMaterial({ color: 0x8ea29a, roughness: 0.48, metalness: 0.36, flatShading: true }),
    accentGreen: new THREE.MeshStandardMaterial({ color: 0x2f5a44, roughness: 0.78, flatShading: true })
  };

  const parts = new PartCollector();
  const o = b.outer;
  const { minY, maxY } = getFootprintElevationRange(o);
  const floorY = maxY + 0.03;
  const subBotY = minY - 0.65;

  // 1. Grounded sub-ground foundation plinth across exact 21-vertex OSM polygon
  parts.add('concretePlinth', makeExtrudedRingGeo(o, b.holes, subBotY, floorY + 0.04));

  // 2. Main rectilinear building core (excluding rotunda arc v6..v18)
  const mainRing = [o[0], o[1], o[2], o[3], o[4], o[5], o[19], o[20]];
  const mainTopY = floorY + 0.86;
  parts.add('concreteWhite', makeExtrudedRingGeo(mainRing, null, floorY + 0.02, mainTopY));

  // 3. Iconic 2-story Circular Rotunda Drum (centered at v6..v18 arc: (-31.38, 32.35), R = 0.63)
  const rotCx = -31.38;
  const rotCz = 32.35;
  const rotR = 0.63;
  const rotSegs = 16;
  const rotTopY = floorY + 0.76;

  // Rotunda dark core + 1F/2F glass cylinders
  parts.addCylinder('interiorDark', rotR - 0.08, rotR - 0.08, 0.70, rotSegs, rotCx, floorY + 0.36, rotCz);
  parts.addCylinder('glassStudio', rotR - 0.035, rotR - 0.035, 0.22, rotSegs, rotCx, floorY + 0.19, rotCz);
  parts.addCylinder('glassStudio', rotR - 0.035, rotR - 0.035, 0.24, rotSegs, rotCx, floorY + 0.54, rotCz);

  // Rotunda concrete base, mid-spandrel band, top parapet & dark roof deck
  parts.addCylinder('concretePlinth', rotR + 0.015, rotR + 0.015, 0.08, rotSegs, rotCx, floorY + 0.04, rotCz);
  parts.addCylinder('concreteWhite', rotR + 0.015, rotR + 0.015, 0.11, rotSegs, rotCx, floorY + 0.365, rotCz);
  parts.addCylinder('concreteWhite', rotR + 0.015, rotR + 0.015, 0.10, rotSegs, rotCx, floorY + 0.71, rotCz);
  parts.addCylinder('roofDeck', rotR - 0.03, rotR - 0.03, 0.04, rotSegs, rotCx, rotTopY - 0.01, rotCz);

  // Rotunda 2F horizontal mid-transom ring & vertical concrete/steel mullions around outer arc
  parts.addCylinder('mullionLight', rotR - 0.018, rotR - 0.018, 0.018, rotSegs, rotCx, floorY + 0.54, rotCz);
  parts.addCylinder('mullionLight', rotR - 0.018, rotR - 0.018, 0.016, rotSegs, rotCx, floorY + 0.19, rotCz);

  // Outer arc angles: from East-South (+0.65 rad) through East (0) and North (-PI/2) to NW (-2.35 rad)
  for (let i = 0; i <= 10; i++) {
    const ang = 0.65 - (i / 10) * 3.0; // sweeps counter-clockwise around the NE/E/N arc
    const mx = rotCx + Math.cos(ang) * (rotR - 0.005);
    const mz = rotCz + Math.sin(ang) * (rotR - 0.005);
    const isMajorPier = i % 2 === 0;
    // 2F mullions/piers
    parts.addBox(
      isMajorPier ? 'concreteWhite' : 'mullionLight',
      isMajorPier ? 0.055 : 0.018,
      0.26,
      isMajorPier ? 0.055 : 0.03,
      mx,
      floorY + 0.54,
      mz,
      0,
      -ang,
      0
    );
    // 1F piers (leave NNE center gap i=4..5 open as recessed dark ground entry alcove)
    if (i < 4 || i > 5) {
      parts.addBox(
        isMajorPier ? 'concreteWhite' : 'mullionLight',
        isMajorPier ? 0.075 : 0.018,
        0.26,
        isMajorPier ? 0.065 : 0.03,
        mx,
        floorY + 0.19,
        mz,
        0,
        -ang,
        0
      );
    }
  }

  // Rotunda rooftop terrace perimeter metal railing (`floorY + 0.76` to `floorY + 0.86`)
  const railR = rotR - 0.02;
  const railSteps = 12;
  let prevRx = null;
  let prevRz = null;
  for (let i = 0; i <= railSteps; i++) {
    const ang = 0.75 - (i / railSteps) * 3.2;
    const rx = rotCx + Math.cos(ang) * railR;
    const rz = rotCz + Math.sin(ang) * railR;
    parts.addCylinder('metalRail', 0.011, 0.011, 0.10, 6, rx, rotTopY + 0.05, rz);
    if (prevRx !== null) {
      addAngledBar(parts, 'metalRail', prevRx, rotTopY + 0.10, prevRz, rx, rotTopY + 0.10, rz, 0.010);
      addAngledBar(parts, 'metalRail', prevRx, rotTopY + 0.055, prevRz, rx, rotTopY + 0.055, rz, 0.007);
    }
    prevRx = rx;
    prevRz = rz;
  }

  // 4. North / NE Studio Wing (terracotta brick gable v20-v0 + ramp facade v19-v20)
  // v20 = [-31.50, 31.05], v0 = [-32.66, 30.19], v19 = [-32.30, 32.11], v1 = [-33.70, 31.45]
  const [v0x, v0z] = o[0];
  const [v1x, v1z] = o[1];
  const [v19x, v19z] = o[19];
  const [v20x, v20z] = o[20];

  // Sloped shed roof over North wing: high on East (v20-v19, y = floorY + 1.24), low on West (v0-v1, y = floorY + 0.94)
  const nHighY = floorY + 1.22;
  const nLowY = floorY + 0.94;
  // North wing upper concrete/terracotta volume
  const nWingShape = new THREE.Shape([
    new THREE.Vector2(v0x, -v0z),
    new THREE.Vector2(v1x, -v1z),
    new THREE.Vector2(v19x, -v19z),
    new THREE.Vector2(v20x, -v20z)
  ]);
  // Build sloped roof slab from (v0 -> v20) swept back along (v1 - v0)
  const sweepX = v1x - v0x;
  const sweepZ = v1z - v0z;
  addSlopedSlab(parts, 'roofDeck', v0x - 0.05, v0z - 0.04, v20x + 0.06, v20z - 0.04, nLowY + 0.03, nHighY + 0.03, 0.04, sweepX * 1.05, sweepZ * 1.05);
  addSlopedSlab(parts, 'concreteWhite', v0x - 0.06, v0z - 0.05, v20x + 0.07, v20z - 0.05, nLowY, nHighY, 0.055, sweepX * 1.06, sweepZ * 1.06);

  // Terracotta brick gable wall on North face (v20 -> v0) above window band
  const nLen = Math.hypot(v0x - v20x, v0z - v20z);
  const nYaw = -Math.atan2(v0z - v20z, v0x - v20x);
  const nNx = -(v0z - v20z) / nLen; // outward normal (+0.60, -0.80)
  const nNz = (v0x - v20x) / nLen;
  const gableGeo = new THREE.BufferGeometry();
  // Trapezoid from y=floorY+0.70 up to sloped roof (nHighY at v20, nLowY at v0)
  const gBase = floorY + 0.70;
  const gVerts = new Float32Array([
    v20x + nNx * 0.02, gBase, v20z + nNz * 0.02,
    v0x + nNx * 0.02, gBase, v0z + nNz * 0.02,
    v0x + nNx * 0.02, nLowY - 0.02, v0z + nNz * 0.02,
    v20x + nNx * 0.02, gBase, v20z + nNz * 0.02,
    v0x + nNx * 0.02, nLowY - 0.02, v0z + nNz * 0.02,
    v20x + nNx * 0.02, nHighY - 0.02, v20z + nNz * 0.02
  ]);
  gableGeo.setAttribute('position', new THREE.BufferAttribute(gVerts, 3));
  gableGeo.computeVertexNormals();
  parts.add('terracottaBrick', gableGeo);

  // North facade studio window band & green accent beam (v20 -> v0)
  addWindowBand(
    parts,
    v20x + (v0x - v20x) * 0.08, v20z + (v0z - v20z) * 0.08,
    v20x + (v0x - v20x) * 0.90, v20z + (v0z - v20z) * 0.90,
    nNx, nNz,
    floorY + 0.44, floorY + 0.69,
    4, 2, 'mullionLight'
  );
  parts.addBox(
    'accentGreen',
    nLen * 0.86, 0.035, 0.06,
    (v20x + v0x) * 0.5 + nNx * 0.02, floorY + 0.415, (v20z + v0z) * 0.5 + nNz * 0.02,
    0, nYaw, 0
  );

  // Prominent vertical white concrete corner fin at v20 (-31.50, 31.05)
  parts.addGroundedBox('concreteWhite', 0.14, floorY, nHighY + 0.02, 0.14, v20x, v20z, nYaw);

  // NE Ramp-facing studio wall (v19 -> v20): upper raised wall + clerestory + 2F studio windows
  const neLen = Math.hypot(v20x - v19x, v20z - v19z);
  const neYaw = -Math.atan2(v20z - v19z, v20x - v19x);
  const neNx = -(v20z - v19z) / neLen; // (+0.80, +0.60)
  const neNz = (v20x - v19x) / neLen;
  const neMidX = (v19x + v20x) * 0.5;
  const neMidZ = (v19z + v20z) * 0.5;
  parts.addGroundedBox('concreteWhite', neLen, mainTopY - 0.02, nHighY - 0.02, 0.24, neMidX - neNx * 0.12, neMidZ - neNz * 0.12, neYaw);
  // 2F main studio window band above ramp
  addWindowBand(
    parts,
    v19x + (v20x - v19x) * 0.10, v19z + (v20z - v19z) * 0.10,
    v19x + (v20x - v19x) * 0.92, v19z + (v20z - v19z) * 0.92,
    neNx, neNz,
    floorY + 0.46, floorY + 0.78,
    5, 2, 'mullionLight'
  );
  // Upper clerestory louver/window band
  addWindowBand(
    parts,
    v19x + (v20x - v19x) * 0.10, v19z + (v20z - v19z) * 0.10,
    v19x + (v20x - v19x) * 0.92, v19z + (v20z - v19z) * 0.92,
    neNx, neNz,
    floorY + 0.92, floorY + 1.08,
    5, 1, 'mullionLight'
  );

  // 5. Sweeping Concrete Entry Ramp & Tubular Handrails (from North lawn to 2F landing beside rotunda)
  const rampPts = [
    [-32.45, 29.75, getElevation(-32.45, 29.75) + 0.02],
    [-31.65, 30.35, floorY + 0.12],
    [-31.18, 30.98, floorY + 0.24],
    [-31.52, 31.68, floorY + 0.36],
    [-31.92, 32.02, floorY + 0.36]
  ];
  const rampW = 0.25;
  for (let i = 0; i < rampPts.length - 1; i++) {
    const [x1, z1, y1] = rampPts[i];
    const [x2, z2, y2] = rampPts[i + 1];
    const rdx = x2 - x1;
    const rdz = z2 - z1;
    const rLen = Math.hypot(rdx, rdz);
    const rYaw = -Math.atan2(rdz, rdx);
    const rSlope = Math.atan2(y2 - y1, rLen);
    const rMidX = (x1 + x2) * 0.5;
    const rMidZ = (z1 + z2) * 0.5;
    const rMidY = (y1 + y2) * 0.5;

    // Ramp deck slab
    const deck = new THREE.BoxGeometry(rLen + 0.06, 0.07, rampW);
    deck.rotateZ(rSlope);
    deck.rotateY(rYaw);
    deck.translate(rMidX, rMidY - 0.035, rMidZ);
    parts.add('concreteWhite', deck);

    // Solid support pier/undercroft under elevated ramp segments
    if (i >= 1) {
      parts.addGroundedBox('concretePlinth', 0.14, subBotY, rMidY - 0.04, rampW * 0.72, rMidX, rMidZ, rYaw);
    }

    // Left & right tubular metal handrails along ramp edges
    const sideNx = -rdz / rLen;
    const sideNz = rdx / rLen;
    for (const s of [-1, 1]) {
      const offX = sideNx * (rampW * 0.46) * s;
      const offZ = sideNz * (rampW * 0.46) * s;
      addAngledBar(parts, 'metalRail', x1 + offX, y1 + 0.09, z1 + offZ, x2 + offX, y2 + 0.09, z2 + offZ, 0.010);
      addAngledBar(parts, 'metalRail', x1 + offX, y1 + 0.045, z1 + offZ, x2 + offX, y2 + 0.045, z2 + offZ, 0.007);
      parts.addCylinder('metalRail', 0.010, 0.010, 0.09, 6, x1 + offX, y1 + 0.045, z1 + offZ);
      if (i === rampPts.length - 2) {
        parts.addCylinder('metalRail', 0.010, 0.010, 0.09, 6, x2 + offX, y2 + 0.045, z2 + offZ);
      }
    }
  }

  // 6. Raised Clerestory Shed Monitor (visible above rotunda in `02`, `03`, `05`)
  const clCx = -32.45;
  const clCz = 32.75;
  const clYaw = -0.92;
  parts.addBox('concreteWhite', 1.85, 0.42, 1.45, clCx, mainTopY + 0.18, clCz, 0, clYaw, 0);
  parts.addBox('interiorDark', 1.72, 0.14, 1.48, clCx, mainTopY + 0.28, clCz, 0, clYaw, 0);
  parts.addBox('glassStudio', 1.68, 0.12, 1.50, clCx, mainTopY + 0.28, clCz, 0, clYaw, 0);
  // Sloped clerestory roof cap
  const clRoof = new THREE.BoxGeometry(2.05, 0.06, 1.65);
  clRoof.rotateZ(0.14);
  clRoof.rotateY(clYaw);
  clRoof.translate(clCx, mainTopY + 0.44, clCz);
  parts.add('concreteWhite', clRoof);
  const clDeck = new THREE.BoxGeometry(1.98, 0.03, 1.58);
  clDeck.rotateZ(0.14);
  clDeck.rotateY(clYaw);
  clDeck.translate(clCx, mainTopY + 0.47, clCz);
  parts.add('roofDeck', clDeck);

  // 7. SE Wing (v4 -> v5, facing East/SE beside rotunda in `03`) & South/SW Studio Facade (v3 -> v4 in `05`)
  const [v2x, v2z] = o[2];
  const [v3x, v3z] = o[3];
  const [v4x, v4z] = o[4];
  const [v5x, v5z] = o[5];

  // SE facade (v4 -> v5): terracotta brick wall mass + concrete pilasters + recessed windows
  const seLen = Math.hypot(v5x - v4x, v5z - v4z);
  const seYaw = -Math.atan2(v5z - v4z, v5x - v4x);
  const seNx = -(v5z - v4z) / seLen;
  const seNz = (v5x - v4x) / seLen;
  parts.addBox(
    'terracottaBrick',
    seLen * 0.46, 0.78, 0.12,
    v5x + (v4x - v5x) * 0.26 + seNx * 0.02, floorY + 0.45, v5z + (v4z - v5z) * 0.26 + seNz * 0.02,
    0, seYaw, 0
  );
  addWindowBand(
    parts,
    v4x + (v5x - v4x) * 0.12, v4z + (v5z - v4z) * 0.12,
    v4x + (v5x - v4x) * 0.56, v4z + (v5z - v4z) * 0.56,
    seNx, seNz,
    floorY + 0.36, floorY + 0.74,
    5, 2, 'mullionLight'
  );
  parts.addBox(
    'roofDeck',
    seLen + 0.08, 0.05, 0.85,
    (v4x + v5x) * 0.5 - seNx * 0.36, mainTopY + 0.03, (v4z + v5z) * 0.5 - seNz * 0.36,
    0, seYaw, 0
  );

  // South/SW long studio facade (v3 -> v4, seen in `05_s_service_h332.jpg`)
  const swLen = Math.hypot(v4x - v3x, v4z - v3z);
  const swYaw = -Math.atan2(v4z - v3z, v4x - v3x);
  const swNx = -(v4z - v3z) / swLen;
  const swNz = (v4x - v3x) / swLen;
  // Terracotta brick framing & massive multi-row gridded studio window wall
  parts.addBox(
    'terracottaBrick',
    swLen * 0.94, 0.78, 0.08,
    (v3x + v4x) * 0.5 + swNx * 0.01, floorY + 0.44, (v3z + v4z) * 0.5 + swNz * 0.01,
    0, swYaw, 0
  );
  addWindowBand(
    parts,
    v3x + (v4x - v3x) * 0.10, v3z + (v4z - v3z) * 0.10,
    v3x + (v4x - v3x) * 0.90, v3z + (v4z - v3z) * 0.90,
    swNx, swNz,
    floorY + 0.18, floorY + 0.76,
    10, 4, 'mullionLight'
  );
  // Sloped eave overhang along South/SW wing
  parts.addBox(
    'concreteWhite',
    swLen + 0.12, 0.06, 0.24,
    (v3x + v4x) * 0.5 + swNx * 0.06, mainTopY + 0.01, (v3z + v4z) * 0.5 + swNz * 0.06,
    0, swYaw, 0
  );

  // West/NW Studio Wing facades (v0 -> v1 and v1 -> v2)
  for (const [ax, az, bx, bz, cols] of [
    [v0x, v0z, v1x, v1z, 4],
    [v1x, v1z, v2x, v2z, 7]
  ]) {
    const wLen = Math.hypot(bx - ax, bz - az);
    const wNx = -(bz - az) / wLen;
    const wNz = (bx - ax) / wLen;
    addWindowBand(
      parts,
      ax + (bx - ax) * 0.10, az + (bz - az) * 0.10,
      ax + (bx - ax) * 0.90, az + (bz - az) * 0.90,
      wNx, wNz,
      floorY + 0.44, floorY + 0.74,
      cols, 2, 'mullionDark'
    );
  }

  // 8. Foreground hedge along the NE lawn edge beside the ramp (`02`, `03`)
  const foliage = new FoliageCollector(40670);
  foliage.addHedgeLine(-32.80, 29.45, -30.95, 31.15, getElevation(-31.8, 30.3), 0.075, 0.085);

  const group = parts.buildGroup('Landmark_Architecture', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);
  return group;
}
