import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  findEntranceEdge,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.10, maxR = 0.15) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 31) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.85, 1.05);
    g.rotateY(idx * 0.85);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.015) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.04) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 6);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * 1:1 Precinct Remodel for UP Institute of Civil Engineering (ICE).
 * Modeled from ice_drive/06_w_pardo_de_tavera_street_h90.jpg over exact 28-vertex OSM footprint:
 * - Light-grey modernist panels with blue-slate horizontal ribbon glazing
 * - Giant circular cantilevered entrance canopy disc (`r=1.15`) with radial underside white steel ceiling rafters
 *   and twin angled white cylindrical columns
 * - Backlit 6-column x 3-row white-mullioned curtain glass lobby, 6 concrete steps + silver handrails,
 *   left sign wall (`INSTITUTE OF CIVIL ENGINEERING`), right curved circular corner shrub planter,
 *   and foreground landscaped island planter edged with yellow-black curb.
 */
export function buildICE(b) {
  const mats = {
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xebeae4, roughness: 0.84, flatShading: true }),
    concreteGrey: new THREE.MeshStandardMaterial({ color: 0xd0cfc8, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7c838a, roughness: 0.86, flatShading: true }),
    glassBlue: new THREE.MeshStandardMaterial({ color: 0x264b6e, roughness: 0.26, metalness: 0.25, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x9b9282, roughness: 0.90, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.92, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.45, metalness: 0.45, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wallH = 1.38;

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 3,
    bayTarget: 0.88,
    windowStyle: 'ribbon',
    plinthMat: 'concreteGrey',
    wallMat: 'concreteLight',
    glassMat: 'glassBlue',
    pilasterMat: 'concreteLight',
    spandrelMat: 'concreteGrey',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.07
  });

  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, -1, 0.03);
  let signPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;

    // 1. Giant Cantilevered Circular Canopy Disc (`r = 1.15`) + Underside Dark Soffit + Grid Steel Ceiling Rafters
    const discX = midX + nx * 0.72;
    const discZ = midZ + nz * 0.72;
    const canopyY = floorY + 0.90;
    parts.addCylinder('concreteLight', 1.15, 1.15, 0.11, 18, discX, canopyY, discZ);
    parts.addCylinder('interiorDark', 1.09, 1.09, 0.035, 18, discX, canopyY - 0.06, discZ);
    // White steel ceiling rafter beams under disc matching 06_w_pardo_de_tavera_street_h90.jpg
    for (const rOff of [-0.66, -0.33, 0, 0.33, 0.66]) {
      const span = 2 * Math.sqrt(Math.max(0.05, 1.08 * 1.08 - rOff * rOff));
      parts.addBox('concreteLight', span, 0.035, 0.035, discX + nx * rOff, canopyY - 0.08, discZ + nz * rOff, 0, rotY, 0);
    }
    for (const cOff of [-0.45, 0, 0.45]) {
      const span = 2 * Math.sqrt(Math.max(0.05, 1.08 * 1.08 - cOff * cOff));
      parts.addBox('concreteLight', 0.035, 0.035, span, discX + tx * cOff, canopyY - 0.08, discZ + tz * cOff, 0, rotY, 0);
    }

    // Twin slightly splayed white cylindrical support columns
    for (const side of [-0.42, 0.42]) {
      const col = new THREE.CylinderGeometry(0.05, 0.045, 0.88, 8);
      col.rotateZ(side > 0 ? -0.10 : 0.10);
      col.rotateY(rotY);
      col.translate(discX + tx * side + nx * 0.28, floorY + 0.45, discZ + tz * side + nz * 0.28);
      parts.add('concreteLight', col);
    }

    // 2. Full-Height 6-Bay x 3-Row White-Mullioned Glass Curtain Lobby with Backlit Warm Interior
    parts.addBox('interiorWarm', 1.98, 0.80, 0.04, midX + nx * 0.02, floorY + 0.43, midZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassBlue', 1.92, 0.78, 0.06, midX + nx * 0.04, floorY + 0.43, midZ + nz * 0.04, 0, rotY, 0);
    parts.addBox('interiorDark', 0.44, 0.36, 0.07, midX + nx * 0.05, floorY + 0.20, midZ + nz * 0.05, 0, rotY, 0);
    for (const mxOff of [-0.80, -0.48, -0.16, 0.16, 0.48, 0.80]) {
      parts.addBox('concreteLight', 0.028, 0.78, 0.08, midX + tx * mxOff + nx * 0.05, floorY + 0.43, midZ + tz * mxOff + nz * 0.05, 0, rotY, 0);
    }
    for (const myOff of [floorY + 0.28, floorY + 0.54, floorY + 0.80]) {
      parts.addBox('concreteLight', 1.94, 0.028, 0.08, midX + nx * 0.05, myOff, midZ + nz * 0.05, 0, rotY, 0);
    }

    // 3. 6-Step Front Concrete Staircase with Silver Handrails + Right Curved Corner Planter (`06_w`)
    const stairGroundY = getElevation(midX + nx * 0.88, midZ + nz * 0.88);
    const steps = 6;
    const drop = Math.max(0.18, floorY - stairGroundY);
    for (let i = 0; i < steps; i++) {
      const sy = floorY - (i * drop) / steps;
      parts.addGroundedBox('concreteGrey', 1.82, subBotY, sy, 0.12, midX + nx * (0.14 + i * 0.105), midZ + nz * (0.14 + i * 0.105), rotY);
    }
    for (const hs of [-0.88, 0.88]) {
      addAngledRail(
        parts, 'steelRail',
        midX + tx * hs + nx * 0.12, floorY + 0.16, midZ + tz * hs + nz * 0.12,
        midX + tx * hs + nx * 0.72, stairGroundY + 0.16, midZ + tz * hs + nz * 0.72
      );
    }

    // Right (`-t`) curved circular white planter bed with green shrubs
    const rpX = midX - tx * 1.24 + nx * 0.44;
    const rpZ = midZ - tz * 1.24 + nz * 0.44;
    const rpY = getElevation(rpX, rpZ);
    parts.addCylinder('concreteLight', 0.36, 0.38, rpY + 0.24 - subBotY, 10, rpX, (subBotY + rpY + 0.24) * 0.5, rpZ);
    addFoliageClusters(parts, [
      [rpX - 0.12, rpY + 0.32, rpZ - 0.08],
      [rpX + 0.12, rpY + 0.34, rpZ + 0.10],
      [rpX, rpY + 0.35, rpZ]
    ]);

    // 4. Foreground Landscaped Island Planter with Yellow-Black Curb & Shrub Clusters
    const islX = midX + nx * 1.48;
    const islZ = midZ + nz * 1.48;
    const islY = getElevation(islX, islZ);
    parts.addGroundedBox('concreteGrey', 2.08, subBotY, islY + 0.06, 0.34, islX, islZ, rotY);
    const shrubPts = [];
    for (let k = -3; k <= 3; k++) {
      shrubPts.push([islX + tx * (k * 0.27), islY + 0.14 + (Math.abs(k) % 2) * 0.03, islZ + tz * (k * 0.27)]);
    }
    addFoliageClusters(parts, shrubPts, 0.09, 0.14);
    for (let c = 0; c < 8; c++) {
      const u = -1.04 + (c + 0.5) * (2.08 / 8);
      parts.addGroundedBox(
        c % 2 === 0 ? 'curbYellow' : 'curbBlack',
        2.08 / 8 - 0.01,
        islY - 0.05,
        islY + 0.075,
        0.05,
        islX + tx * u + nx * 0.18,
        islZ + tz * u + nz * 0.18,
        rotY
      );
    }

    // 5. Left (`+t`) Solid White Sign Wall Cheek bearing INSTITUTE OF CIVIL ENGINEERING
    const cheekX = midX + tx * 1.35 + nx * 0.04;
    const cheekZ = midZ + tz * 1.35 + nz * 0.04;
    parts.addGroundedBox('concreteLight', 0.92, floorY, floorY + 1.45, 0.08, cheekX, cheekZ, rotY);
    signPos = { x: cheekX + nx * 0.055, y: floorY + 0.68, z: cheekZ + nz * 0.055, yaw: faceYaw };
  }

  const group = parts.buildGroup('Landmark_ICE', mats);
  if (signPos) {
    const sign = makeFacadeSign('INSTITUTE OF CIVIL ENGINEERING', 0.88, 0.18, { color: '#24292f' });
    sign.position.set(signPos.x, signPos.y, signPos.z);
    sign.rotation.y = signPos.yaw;
    group.add(sign);
  }
  return group;
}
