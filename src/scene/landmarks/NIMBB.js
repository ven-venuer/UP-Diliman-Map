import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  findEntranceEdge,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.10, maxR = 0.16) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 31) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.84, 1.06);
    g.rotateY(idx * 0.8);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addPalmTree(parts, x, baseY, z, height = 0.96, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.04, 0.06, height, 6, x, baseY + height * 0.5, z);
  for (let f = 0; f < 5; f++) {
    const ang = yaw + (f / 5) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.14, 0.025, 0.48);
    frond.rotateX(-0.28);
    frond.rotateY(ang);
    frond.translate(x + Math.sin(ang) * 0.22, baseY + height + 0.04, z + Math.cos(ang) * 0.22);
    parts.add('shrubBright', frond);
  }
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
 * 1:1 Precinct Remodel for UP National Institute of Molecular Biology & Biotechnology (NIMBB).
 * Modeled from nimbb_drive/01_n_a_maria_regidor_street_h180.jpg & South views:
 * - White 3-story solid concrete building with punched windows & louvered 3rd-floor South balcony
 * - Open recessed South lobby with 4-bay glass entry doors, steps + steel handrails, multi-cluster hedges, palms & monument sign
 * - North A. Ma. Regidor courtyard: brick paver court, yellow parking barrier rail, and green octagonal waiting gazebo.
 */
export function buildNIMBB(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.85, flatShading: true }),
    concreteGrey: new THREE.MeshStandardMaterial({ color: 0xd4d0c8, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x80868b, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x3b7a5e, roughness: 0.78, flatShading: true }),
    paverBrick: new THREE.MeshStandardMaterial({ color: 0x9c7260, roughness: 0.90, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x243442, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8f97a0, roughness: 0.55, metalness: 0.35, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x968d7f, roughness: 0.90, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.45, metalness: 0.45, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.78, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x5f5042, roughness: 0.92, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.42, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wallH = 1.32;

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 3,
    bayTarget: 0.72,
    windowStyle: 'punched',
    plinthMat: 'concreteGrey',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'metalDark',
    spandrelMat: 'concreteWhite',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.07
  });

  // South Entrance Precinct
  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0, 1);
  let signPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;
    const southGroundY = getElevation(midX + nx * 0.55, midZ + nz * 0.55);

    // 3rd-floor recessed horizontal louvered gallery balcony centered above canopy
    const balcY = floorY + (wallH / 3) * 2.45;
    parts.addBox('interiorDark', 2.6, 0.42, 0.06, midX + nx * 0.02, balcY, midZ + nz * 0.02, 0, rotY, 0);
    for (const hOff of [-0.14, 0, 0.14]) {
      parts.addBox('metalDark', 2.6, 0.03, 0.08, midX + nx * 0.05, balcY + hOff, midZ + nz * 0.05, 0, rotY, 0);
    }

    // Cantilevered canopy + open backlit vestibule with 4-bay glass doors + 3 steps & handrails
    parts.addBox('concreteGrey', 2.1, 0.09, 0.56, midX + nx * 0.28, floorY + 0.50, midZ + nz * 0.28, 0, rotY, 0);
    parts.addBox('interiorWarm', 1.85, 0.44, 0.05, midX + nx * 0.02, floorY + 0.24, midZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', 1.56, 0.38, 0.06, midX + nx * 0.03, floorY + 0.22, midZ + nz * 0.03, 0, rotY, 0);
    for (const dm of [-0.45, -0.15, 0.15, 0.45]) {
      parts.addBox('mullionAlum', 0.025, 0.40, 0.07, midX + tx * dm + nx * 0.04, floorY + 0.22, midZ + tz * dm + nz * 0.04, 0, rotY, 0);
    }
    for (let st = 0; st < 3; st++) {
      const sy = floorY - (st / 3) * Math.max(0.06, floorY - southGroundY);
      parts.addGroundedBox('concreteGrey', 1.9, subBotY, sy, 0.12, midX + nx * (0.12 + st * 0.11), midZ + nz * (0.12 + st * 0.11), rotY);
    }
    for (const hs of [-0.90, 0.90]) {
      addAngledRail(
        parts, 'steelRail',
        midX + tx * hs + nx * 0.12, floorY + 0.16, midZ + tz * hs + nz * 0.12,
        midX + tx * hs + nx * 0.36, southGroundY + 0.16, midZ + tz * hs + nz * 0.36
      );
    }

    // Multi-cluster flowering hedge bed + 2 ornamental palms + foreground dark-granite monument sign (kept on terrace, clear of parking)
    const hedgePts = [];
    for (let k = 0; k < 5; k++) {
      const hx = midX - tx * (0.75 + k * 0.25) + nx * 0.34;
      const hz = midZ - tz * (0.75 + k * 0.25) + nz * 0.34;
      hedgePts.push([hx, getElevation(hx, hz) + 0.10, hz]);
    }
    addFoliageClusters(parts, hedgePts, 0.08, 0.13);
    for (const ps of [-1.85, -2.35]) {
      const px = midX + tx * ps + nx * 0.32;
      const pz = midZ + tz * ps + nz * 0.32;
      addPalmTree(parts, px, getElevation(px, pz), pz, 0.92, ps);
    }

    const sigX = midX + tx * 1.45 + nx * 0.40;
    const sigZ = midZ + tz * 1.45 + nz * 0.40;
    const sigY = getElevation(sigX, sigZ);
    parts.addGroundedBox('interiorDark', 1.05, subBotY, sigY + 0.24, 0.18, sigX, sigZ, rotY);
    signPos = { x: sigX + nx * 0.11, y: sigY + 0.14, z: sigZ + nz * 0.11, yaw: faceYaw };
  }

  // North A. Ma. Regidor Courtyard (`01_n_a_maria_regidor_street_h180.jpg`, clear of NW curve `[30.26,33.29]->[32.37,32.16]`):
  // 1. Textured brick paver apron & yellow-black steel parking barrier bar (`x=33.5..35.4, z=32.9..34.7`)
  const parkY = getElevation(34.4, 33.8);
  parts.addGroundedBox('paverBrick', 1.85, subBotY, parkY + 0.03, 1.75, 34.45, 33.85);
  parts.addBox('curbYellow', 2.05, 0.035, 0.035, 34.45, parkY + 0.18, 32.88);
  for (const bx of [33.5, 34.45, 35.4]) {
    parts.addGroundedBox('curbYellow', 0.04, parkY, parkY + 0.20, 0.04, bx, 32.88);
  }

  // 2. Iconic Green-Roofed Octagonal Gazebo in North courtyard (`x=32.15, z=34.05`, clear of North road)
  const gzX = 32.15;
  const gzZ = 34.05;
  const gzY = getElevation(gzX, gzZ);
  parts.addCylinder('concreteGrey', 0.44, 0.46, 0.08, 8, gzX, gzY + 0.02, gzZ);
  parts.addCylinder('concreteWhite', 0.34, 0.34, 0.06, 8, gzX, gzY + 0.11, gzZ);
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2;
    parts.addGroundedBox('metalDark', 0.035, gzY + 0.06, gzY + 0.48, 0.035, gzX + Math.cos(a) * 0.36, gzZ + Math.sin(a) * 0.36);
  }
  const gzRoof = new THREE.ConeGeometry(0.52, 0.24, 8);
  gzRoof.translate(gzX, gzY + 0.60, gzZ);
  parts.add('roofGreen', gzRoof);

  const group = parts.buildGroup('Landmark_NIMBB', mats);
  if (signPos) {
    const sign = makeFacadeSign('NIMBB', 0.96, 0.16, { color: '#f3f4f6', bgColor: '#1f2937' });
    sign.position.set(signPos.x, signPos.y, signPos.z);
    sign.rotation.y = signPos.yaw;
    group.add(sign);
  }
  return group;
}
