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
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.84, 1.06);
    g.rotateY(idx * 0.8);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addPalmTree(parts, x, baseY, z, height = 0.98, yaw = 0) {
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
 * 1:1 Precinct Remodel for UP Department of Mining, Metallurgical & Materials Engg (DMMME).
 * Modeled from dmmme_drive/01_ne_service_h254.jpg & 08_nw_service_h113.jpg over exact 27-vertex OSM footprint:
 * - Warm off-white concrete laboratory walls with bronze-mullioned windows & silver horizontal brise-soleil louvers
 * - Rooftop exhaust penthouse & vent mast anchored solidly on wing roof slab (nothing floating in inner U-court)
 * - Backlit NNW arrival canopy with 4-bay framed glass doors, concrete steps + handrails, DMMME sign,
 *   3-bar steel roadside fence, multi-cluster hedges, and tropical palm trees.
 */
export function buildDMMME(b) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xe4dfd5, roughness: 0.88, flatShading: true }),
    concreteSlab: new THREE.MeshStandardMaterial({ color: 0xefece4, roughness: 0.84, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x777d82, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263846, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionBronze: new THREE.MeshStandardMaterial({ color: 0x625546, roughness: 0.65, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x999082, roughness: 0.90, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.92, flatShading: true }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xb0b8c0, roughness: 0.45, metalness: 0.45, flatShading: true }),
    fenceDark: new THREE.MeshStandardMaterial({ color: 0x4b463d, roughness: 0.72, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x605242, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wallH = 1.62;

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 2,
    bayTarget: 1.05,
    windowStyle: 'punched',
    plinthMat: 'concreteWall',
    wallMat: 'concreteWall',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWall',
    mullionMat: 'mullionBronze',
    spandrelMat: 'concreteSlab',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.07
  });

  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, -0.38, -0.93);
  let signPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;
    const driveY = getElevation(midX + nx * 0.95, midZ + nz * 0.95);

    // Rooftop laboratory exhaust penthouse & vent mast anchored solidly on wing roof slab
    const roofAnchorX = midX - nx * 0.72;
    const roofAnchorZ = midZ - nz * 0.72;
    parts.addBox('concreteSlab', 1.85, 0.32, 0.95, roofAnchorX, floorY + wallH + 0.18, roofAnchorZ, 0, rotY, 0);
    parts.addGroundedBox('metalLight', 0.12, floorY + wallH, floorY + wallH + 0.92, 0.12, roofAnchorX - tx * 0.6, roofAnchorZ - tz * 0.6, rotY);

    // Horizontal silver metal louver sun-screen blades on right bays (`-t` side)
    for (let lv = 0; lv < 4; lv++) {
      parts.addBox(
        'metalLight',
        1.65,
        0.028,
        0.18,
        midX - tx * 1.1 + nx * 0.10,
        floorY + 1.08 + lv * 0.11,
        midZ - tz * 1.1 + nz * 0.10,
        0,
        rotY,
        0
      );
    }

    // Backlit NNW arrival canopy + 4-bay framed glass doors + 3 arrival steps with steel handrails
    parts.addBox('concreteSlab', 1.85, 0.10, 0.56, midX + nx * 0.28, floorY + 0.68, midZ + nz * 0.28, 0, rotY, 0);
    parts.addBox('interiorWarm', 1.65, 0.58, 0.04, midX + nx * 0.02, floorY + 0.32, midZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', 1.44, 0.48, 0.06, midX + nx * 0.03, floorY + 0.28, midZ + nz * 0.03, 0, rotY, 0);
    for (const dm of [-0.45, -0.15, 0.15, 0.45]) {
      parts.addBox('mullionBronze', 0.025, 0.50, 0.07, midX + tx * dm + nx * 0.04, floorY + 0.28, midZ + tz * dm + nz * 0.04, 0, rotY, 0);
    }
    for (let st = 0; st < 3; st++) {
      const sy = floorY - (st / 3) * Math.max(0.06, floorY - driveY);
      parts.addGroundedBox('concreteSlab', 1.75, subBotY, sy, 0.15, midX + nx * (0.16 + st * 0.14), midZ + nz * (0.16 + st * 0.14), rotY);
    }
    for (const hs of [-0.84, 0.84]) {
      addAngledRail(
        parts, 'metalLight',
        midX + tx * hs + nx * 0.14, floorY + 0.16, midZ + tz * hs + nz * 0.14,
        midX + tx * hs + nx * 0.46, driveY + 0.16, midZ + tz * hs + nz * 0.46
      );
    }

    // Streetscape 3-bar horizontal steel pedestrian fence (`dmmme_drive/01_ne_service_h254.jpg`) + shrubs & palms
    for (const fSide of [-1, 1]) {
      const fcX = midX + tx * (fSide * 1.75) + nx * 0.92;
      const fcZ = midZ + tz * (fSide * 1.75) + nz * 0.92;
      const fY = getElevation(fcX, fcZ);
      parts.addGroundedBox('concreteWall', 1.55, subBotY, fY + 0.05, 0.18, fcX, fcZ, rotY);
      for (const barY of [fY + 0.12, fY + 0.20, fY + 0.28]) {
        parts.addBox('fenceDark', 1.48, 0.022, 0.022, fcX + nx * 0.06, barY, fcZ + nz * 0.06, 0, rotY, 0);
      }
      for (const fp of [-0.68, 0, 0.68]) {
        parts.addGroundedBox('fenceDark', 0.025, fY + 0.04, fY + 0.29, 0.025, fcX + tx * fp + nx * 0.06, fcZ + tz * fp + nz * 0.06, rotY);
      }
      addFoliageClusters(parts, [
        [fcX - tx * 0.45 - nx * 0.16, fY + 0.12, fcZ - tz * 0.45 - nz * 0.16],
        [fcX - nx * 0.18, fY + 0.14, fcZ - nz * 0.18],
        [fcX + tx * 0.45 - nx * 0.16, fY + 0.12, fcZ + tz * 0.45 - nz * 0.16]
      ]);
      const pX = fcX + tx * (fSide * 0.32) - nx * 0.24;
      const pZ = fcZ + tz * (fSide * 0.32) - nz * 0.24;
      addPalmTree(parts, pX, getElevation(pX, pZ), pZ, 1.02, fSide * 0.8);
    }

    signPos = {
      x: midX + nx * 0.58,
      y: floorY + 0.68,
      z: midZ + nz * 0.58,
      yaw: faceYaw
    };
  }

  const group = parts.buildGroup('Landmark_DMMME', mats);
  if (signPos) {
    const sign = makeFacadeSign('DMMME', 1.15, 0.14, { color: '#2b3036' });
    sign.position.set(signPos.x, signPos.y, signPos.z);
    sign.rotation.y = signPos.yaw;
    group.add(sign);
  }
  return group;
}
