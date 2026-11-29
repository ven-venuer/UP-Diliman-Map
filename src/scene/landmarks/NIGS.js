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

function addFoliageClusters(parts, coords, minR = 0.10, maxR = 0.16) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.15, 0.84, 1.06);
    g.rotateY(idx * 0.8);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addCypressBush(parts, x, baseY, z, h = 0.56) {
  const cone = new THREE.ConeGeometry(0.14, h, 7);
  cone.translate(x, baseY + h * 0.5, z);
  parts.add('shrubDark', cone);
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.015) {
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
 * 1:1 Precinct Remodel for UP National Institute of Geological Sciences (NIGS).
 * Modeled from nigs_drive/01_n_service_h180.jpg over its exact 33-vertex OSM footprint (+ courtyard hole):
 * - Terracotta-red brick lower bays divided by cream vertical piers & punched recessed windows + upper white fascia crown
 * - Compact recessed center portico with hollow vestibule, 4-bay glass doors, twin flush support columns,
 *   3 zero-clipping steps inside the recess with stepped concrete cheek rails & handrails, and cypress corner shrubs
 * - Landscaped circular drop-off driveway island in the North loop (`x=10.55, z=60.90`) with yellow curb & lamp post.
 */
export function buildNIGS(b) {
  const mats = {
    brickWall: new THREE.MeshStandardMaterial({ color: 0x9e4c3a, roughness: 0.88, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.84, flatShading: true }),
    concreteApron: new THREE.MeshStandardMaterial({ color: 0xcbc6bc, roughness: 0.90, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x767c80, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x243442, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8f97a0, roughness: 0.55, metalness: 0.35, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x968c7d, roughness: 0.90, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.45, metalness: 0.45, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.82, flatShading: true }),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0x4b3f19, roughness: 0.4, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.42, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.08;
  const subBotY = minY - 0.65;
  const wallH = 1.98;
  const crownBaseY = floorY + 1.48;

  // Lower terracotta brick walls + punched bays + crisp white vertical piers matching exact polygon + hole
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH: 1.48,
    stories: 2,
    bayTarget: 0.92,
    windowStyle: 'punched',
    plinthMat: 'concreteWhite',
    wallMat: 'brickWall',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'metalDark',
    spandrelMat: 'concreteWhite',
    roofMat: null,
    eaveDarkMat: null,
    hasFlatRoof: false
  });

  // Towering solid cream-white precast attic fascia band above brick floors + flat roof deck
  parts.add('concreteWhite', makeExtrudedRingGeo(b.outer, b.holes, crownBaseY, floorY + wallH));
  parts.add('roofDeck', makeExtrudedRingGeo(b.outer, b.holes, floorY + wallH, floorY + wallH + 0.08));

  // Strictly isolate ONLY the recessed central North bay (`edges 8 & 9`)
  const ring = cleanRingCCW(b.outer);
  const ringMinZ = ring.reduce((m, p) => Math.min(m, p[1]), Infinity);
  const centerSegs = [];
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len <= 0.8) continue;
    const nz = -dx / len, midZ = (az + bz) * 0.5;
    if (nz < -0.85 && midZ > ringMinZ + 0.45 && midZ < ringMinZ + 1.2) {
      centerSegs.push({ ax, az, bx, bz, dx, dz, len, midX: (ax + bx) * 0.5, midZ });
    }
  }

  let frontEdge = null;
  if (centerSegs.length > 0) {
    let totalLen = 0, wX = 0, wZ = 0, sumDx = 0, sumDz = 0;
    for (const s of centerSegs) {
      totalLen += s.len;
      wX += s.midX * s.len;
      wZ += s.midZ * s.len;
      sumDx += s.dx;
      sumDz += s.dz;
    }
    const spanLen = Math.hypot(sumDx, sumDz) || 1;
    const tx = sumDx / spanLen, tz = sumDz / spanLen;
    const nx = tz, nz = -tx;
    frontEdge = {
      midX: wX / totalLen,
      midZ: wZ / totalLen,
      len: totalLen,
      nx,
      nz,
      tx,
      tz,
      rotY: -Math.atan2(sumDz, sumDx),
      faceYaw: Math.atan2(nx, nz)
    };
  } else {
    frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0, -1);
  }

  let signPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;

    // 1. Hollow Recessed Center Lobby + 4-Bay Aluminum-Framed Glass Doors
    parts.addBox('interiorWarm', 1.66, 0.78, 0.04, midX + nx * 0.015, floorY + 0.41, midZ + nz * 0.015, 0, rotY, 0);
    parts.addBox('glassSlate', 1.48, 0.64, 0.06, midX + nx * 0.03, floorY + 0.34, midZ + nz * 0.03, 0, rotY, 0);
    for (const dm of [-0.50, -0.17, 0.17, 0.50]) {
      parts.addBox('mullionAlum', 0.025, 0.65, 0.07, midX + tx * dm + nx * 0.04, floorY + 0.34, midZ + tz * dm + nz * 0.04, 0, rotY, 0);
    }
    parts.addBox('mullionAlum', 1.50, 0.03, 0.07, midX + nx * 0.04, floorY + 0.52, midZ + nz * 0.04, 0, rotY, 0);

    // 2. Projecting White Concrete Canopy (`floorY + 0.84`) + Twin Flush Support Columns
    parts.addBox('concreteWhite', 2.00, 0.13, 0.52, midX + nx * 0.26, floorY + 0.84, midZ + nz * 0.26, 0, rotY, 0);
    for (const s of [-0.84, 0.84]) {
      parts.addGroundedBox('concreteWhite', 0.14, floorY - 0.05, floorY + 0.84, 0.14, midX + tx * s + nx * 0.38, midZ + tz * s + nz * 0.38, rotY);
    }

    // 3. Compact 3-Step Entrance Strictly Inside the Recess (`max dOut = 0.24`, zero driveway overlap!)
    const arrivalY = getElevation(midX + nx * 0.32, midZ + nz * 0.32);
    const stepDrop = Math.max(0.10, floorY - arrivalY);
    for (let i = 0; i < 3; i++) {
      const sy = floorY - (i * stepDrop) / 3;
      const dOut = 0.08 + i * 0.08;
      parts.addGroundedBox('concreteApron', 1.54, subBotY, sy, 0.09, midX + nx * dOut, midZ + nz * dOut, rotY);
    }
    // White stepped concrete cheek walls & tubular handrails flanking steps
    for (const cs of [-0.80, 0.80]) {
      parts.addGroundedBox('concreteWhite', 0.08, subBotY, floorY - 0.01, 0.24, midX + tx * cs + nx * 0.16, midZ + tz * cs + nz * 0.16, rotY);
      addAngledRail(
        parts, 'steelRail',
        midX + tx * cs + nx * 0.06, floorY + 0.14, midZ + tz * cs + nz * 0.06,
        midX + tx * cs + nx * 0.26, arrivalY + 0.14, midZ + tz * cs + nz * 0.26
      );
    }

    // 4. Clustered Shrubs & Conical Cypress Bushes neatly tucked in recess corners (`no flat blocks`)
    for (const side of [-1, 1]) {
      const sx = midX + tx * (side * 1.06) + nx * 0.24;
      const sz = midZ + tz * (side * 1.06) + nz * 0.24;
      const sY = getElevation(sx, sz);
      addCypressBush(parts, sx, sY, sz, 0.56);
      addFoliageClusters(parts, [
        [sx - tx * (side * 0.14), sY + 0.12, sz - tz * (side * 0.14)],
        [sx + nx * 0.10, sY + 0.11, sz + nz * 0.10]
      ], 0.08, 0.13);
    }

    signPos = {
      x: midX + nx * 0.54,
      y: floorY + 0.84,
      z: midZ + nz * 0.54,
      yaw: faceYaw
    };
  }

  // 5. Landscaped Circular Drop-Off Driveway Island (`x=10.55, z=60.90`, well inside the X=10.0..11.1 loop)
  const islX = 10.55;
  const islZ = 60.90;
  const islY = getElevation(islX, islZ);
  parts.addGroundedBox('curbYellow', 0.78, islY - 0.18, islY + 0.05, 1.56, islX, islZ);
  parts.addGroundedBox('shrubDark', 0.64, islY + 0.02, islY + 0.08, 1.42, islX, islZ);
  addFoliageClusters(parts, [
    [islX - 0.18, islY + 0.14, islZ - 0.45],
    [islX + 0.18, islY + 0.15, islZ - 0.45],
    [islX, islY + 0.18, islZ - 0.15],
    [islX - 0.18, islY + 0.15, islZ + 0.25],
    [islX + 0.18, islY + 0.14, islZ + 0.25],
    [islX, islY + 0.15, islZ + 0.52]
  ], 0.10, 0.15);
  // Vintage campus lamp post inside drop-off island
  parts.addCylinder('metalDark', 0.025, 0.035, 0.92, 6, islX, islY + 0.48, islZ - 0.05);
  parts.addCylinder('lampGlow', 0.06, 0.04, 0.10, 6, islX, islY + 0.96, islZ - 0.05);

  const group = parts.buildGroup('Landmark_NIGS', mats);
  if (signPos) {
    const sign = makeFacadeSign('NATIONAL INSTITUTE OF GEOLOGICAL SCIENCES', 1.96, 0.12, { color: '#2b3036' });
    sign.position.set(signPos.x, signPos.y, signPos.z);
    sign.rotation.y = signPos.yaw;
    group.add(sign);
  }
  return group;
}
