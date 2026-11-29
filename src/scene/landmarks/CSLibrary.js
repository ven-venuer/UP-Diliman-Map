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

function addFoliageClusters(parts, coords, minR = 0.11, maxR = 0.18) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 31) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.85, 1.05);
    g.rotateY(idx * 0.75);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addPalmTree(parts, x, baseY, z, height = 1.05, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.04, 0.065, height, 6, x, baseY + height * 0.5, z);
  for (let f = 0; f < 5; f++) {
    const ang = yaw + (f / 5) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.15, 0.03, 0.54);
    frond.rotateX(-0.28);
    frond.rotateY(ang);
    frond.translate(x + Math.sin(ang) * 0.25, baseY + height + 0.04, z + Math.cos(ang) * 0.25);
    parts.add('shrubBright', frond);
  }
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.016) {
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
 * Ramp wedge prism anchored along a slope from `(x0, topY)` down to `(x1, botY)`.
 */
function addSlopedRampMesh(parts, bucket, xHigh, xLow, zCenter, halfZ, topY, botY, subBotY) {
  const z0 = zCenter - halfZ;
  const z1 = zCenter + halfZ;
  const v = [
    [xLow, subBotY, z0], [xHigh, subBotY, z0], [xHigh, subBotY, z1], [xLow, subBotY, z1],
    [xLow, botY, z0], [xHigh, topY, z0], [xHigh, topY, z1], [xLow, botY, z1]
  ];
  const tris = [
    [4, 6, 5], [4, 7, 6],
    [0, 5, 1], [0, 4, 5],
    [1, 6, 2], [1, 5, 6],
    [2, 7, 3], [2, 6, 7],
    [3, 4, 0], [3, 7, 4]
  ];
  const pos = new Float32Array(tris.length * 9);
  let p = 0;
  for (const [a, b, c] of tris) {
    for (const idx of [a, b, c]) {
      pos[p++] = v[idx][0];
      pos[p++] = v[idx][1];
      pos[p++] = v[idx][2];
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  parts.add(bucket, geo);
}

/**
 * 1:1 Precinct Remodel for UP College of Science Library & Administration Building
 * (`osm-way-31489496` CS Library & `osm-way-300590561` CS Admin).
 * Library wing (`!isAdminWing`) rebuilt from 8K Street View (`cslib_west_8k/e_090`, `ne_045`, `se_135`):
 * - True due-West monumental brutalist portal (`-X`) opening onto drop-off loop `way-29251515`
 * - Twin full-height brutalist piers, deep recessed coffered ceiling, transom, 4-bay glass doors,
 *   blue DBP ATM corner kiosk, accessible ramp with tubular rails on North flank, shrub planter wall on South,
 *   grey-tan brick forecourt plaza, dentil eaves, and sea-green octagonal pitched roof crown.
 */
export function buildCSLibrary(b, isAdminWing = false) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xdcd8cf, roughness: 0.86, flatShading: true }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xefece4, roughness: 0.84, flatShading: true }),
    brutalistWall: new THREE.MeshStandardMaterial({ color: 0x95989b, roughness: 0.90, flatShading: true }),
    brutalistDark: new THREE.MeshStandardMaterial({ color: 0x777b7e, roughness: 0.92, flatShading: true }),
    brutalistLight: new THREE.MeshStandardMaterial({ color: 0xadb0b3, roughness: 0.85, flatShading: true }),
    panelJoint: new THREE.MeshStandardMaterial({ color: 0x3e4145, roughness: 0.92, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7b838a, roughness: 0.86, flatShading: true }),
    accentGreen: new THREE.MeshStandardMaterial({ color: 0x3f8464, roughness: 0.78, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x3f7a5a, roughness: 0.78, flatShading: true }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x2f5e45, roughness: 0.82, flatShading: true }),
    brickForecourt: new THREE.MeshStandardMaterial({ color: 0x8e867c, roughness: 0.92, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263846, roughness: 0.26, metalness: 0.25, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8f97a0, roughness: 0.50, metalness: 0.40, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x8e8b85, roughness: 0.88, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.45, metalness: 0.45, flatShading: true }),
    railDark: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.55, metalness: 0.35, flatShading: true }),
    atmBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x625344, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wallH = 1.62;
  const stories = 2;

  if (!isAdminWing) {
    // Snap protruding central West tab (`[7.32..7.35, 52.16..52.86]`) cleanly back to main recessed wall `x = 7.64`
    // so the monumental brutalist piers (`x = 7.17..7.65`) create a genuine deep hollow porch recess
    const libOuter = b.outer.map(([x, z]) => (x < 7.58 && z > 52.0 && z < 53.0 ? [7.64, z] : [x, z]));
    const clean = cleanRingCCW(libOuter);
    const skipSet = new Set();
    for (let i = 0; i < clean.length; i++) {
      const [ax, az] = clean[i];
      const [bx, bz] = clean[(i + 1) % clean.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dz / len;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (nx < -0.7 && mx < 7.8 && mz > 51.3 && mz < 53.7) {
        skipSet.add(i);
      }
    }

    addFootprintFacade(parts, libOuter, b.holes, {
      floorY,
      subBotY,
      wallH,
      stories,
      bayTarget: 0.88,
      windowStyle: 'ribbon',
      dentils: true,
      plinthMat: 'brutalistDark',
      wallMat: 'brutalistWall',
      glassMat: 'glassSlate',
      pilasterMat: 'brutalistWall',
      mullionMat: 'mullionAlum',
      spandrelMat: 'brutalistLight',
      roofMat: 'roofDeck',
      eaveDarkMat: 'interiorDark',
      eaveProtrude: 0.11,
      skipEdgeIndices: skipSet
    });

    // Sea-green octagonal pitched roof crown centered over library (`794aa851.jpg`)
    const crownBaseY = floorY + wallH + 0.09;
    parts.addCylinder('brutalistDark', 2.22, 2.26, 0.12, 8, b.cx, crownBaseY + 0.06, b.cz, Math.PI / 8);
    parts.addCylinder('roofGreen', 0.08, 2.15, 0.42, 8, b.cx, crownBaseY + 0.33, b.cz, Math.PI / 8);
    parts.addCylinder('roofRidge', 0.14, 0.18, 0.06, 8, b.cx, crownBaseY + 0.54, b.cz, Math.PI / 8);

    // Due-West monumental brutalist entrance portico (`x = 7.17..7.65, z = 52.51`, facing `-X`)
    const portZ = 52.51;
    const portRotY = -Math.PI / 2;
    const faceYaw = -Math.PI / 2;
    const beamTopY = floorY + wallH + 0.26;
    const beamBotY = floorY + wallH - 0.08;

    // Twin monumental full-height brutalist piers (`z = 52.00` & `z = 53.02`) + overhanging lintel fascia + coffered soffit
    for (const pz of [52.00, 53.02]) {
      parts.addGroundedBox('brutalistLight', 0.22, subBotY, beamTopY, 0.44, 7.38, pz, portRotY);
      parts.addBox('panelJoint', 0.23, 0.016, 0.45, 7.38, floorY + 0.72, pz, 0, portRotY, 0);
    }
    parts.addBox('brutalistLight', 1.24, beamTopY - beamBotY, 0.46, 7.36, (beamTopY + beamBotY) * 0.5, portZ, 0, portRotY, 0);
    // Coffered ceiling beams underneath portico roof
    for (const cz of [52.28, 52.51, 52.74]) {
      parts.addBox('brutalistDark', 0.035, 0.05, 0.42, 7.38, beamBotY - 0.02, cz, 0, portRotY, 0);
    }
    for (const cx of [7.24, 7.42]) {
      parts.addBox('brutalistDark', 0.84, 0.05, 0.035, cx, beamBotY - 0.02, portZ, 0, portRotY, 0);
    }

    // Recessed vestibule wall (`x = 7.64`): warm grey interior wall, 4-bay glass doors, 3-bay transom, DBP ATM kiosk
    parts.addBox('interiorWarm', 0.96, wallH - 0.14, 0.06, 7.63, floorY + wallH * 0.46, portZ, 0, portRotY, 0);
    parts.addBox('glassSlate', 0.76, 0.52, 0.08, 7.62, floorY + 0.27, portZ, 0, portRotY, 0);
    for (const dm of [-0.25, 0, 0.25]) {
      parts.addBox('mullionAlum', 0.022, 0.53, 0.09, 7.61, floorY + 0.27, portZ + dm, 0, portRotY, 0);
    }
    parts.addBox('mullionAlum', 0.78, 0.025, 0.09, 7.61, floorY + 0.52, portZ, 0, portRotY, 0);
    // Upper 3-bay horizontal transom window inside recessed portico
    parts.addBox('glassSlate', 0.72, 0.22, 0.07, 7.62, floorY + 1.02, portZ, 0, portRotY, 0);
    for (const tm of [-0.14, 0.14]) {
      parts.addBox('mullionAlum', 0.02, 0.23, 0.08, 7.61, floorY + 1.02, portZ + tm, 0, portRotY, 0);
    }
    // Small blue DBP ATM booth tucked inside North-left interior vestibule corner
    parts.addGroundedBox('atmBlue', 0.12, floorY, floorY + 0.44, 0.14, 7.53, 52.18, portRotY);

    // Tall vertical slit window on South concrete cheek (`z = 53.26, x = 7.63`)
    parts.addBox('glassSlate', 0.22, 0.42, 0.05, 7.63, floorY + 1.05, 53.26, 0, portRotY, 0);
    parts.addBox('mullionAlum', 0.02, 0.42, 0.06, 7.62, floorY + 1.05, 53.26, 0, portRotY, 0);

    // Concrete steps descending West from porch (`x = 7.42 -> 7.06`) onto brick forecourt plaza (`x = 6.86..7.06`)
    const driveY = getElevation(6.95, portZ);
    const plazaY = driveY + 0.085;
    const stairN = 4;
    for (let i = 0; i < stairN; i++) {
      const sx = 7.42 - i * 0.105;
      const sy = floorY - (i / stairN) * Math.max(0.08, floorY - plazaY);
      parts.addGroundedBox('brutalistLight', 0.90, subBotY, sy, 0.115, sx, portZ, portRotY);
    }
    // Flush grey-tan brick forecourt plaza clear of road asphalt (`x >= 6.86`)
    parts.addGroundedBox('brickForecourt', 2.65, subBotY, plazaY, 0.26, 6.99, portZ, portRotY);

    // Accessible concrete ramp on North/left flank (`z = 51.35..51.96`) with dark-grey tubular handrails
    const rampZ = 51.68;
    addSlopedRampMesh(parts, 'brutalistLight', 7.56, 7.02, rampZ, 0.20, floorY, plazaY, subBotY);
    for (const rz of [rampZ - 0.18, rampZ + 0.18]) {
      addAngledRail(parts, 'railDark', 7.56, floorY + 0.16, rz, 7.02, plazaY + 0.16, rz, 0.012);
      addAngledRail(parts, 'railDark', 7.56, floorY + 0.08, rz, 7.02, plazaY + 0.08, rz, 0.010);
      for (const rx of [7.55, 7.29, 7.03]) {
        const ty = floorY * ((rx - 7.02) / 0.54) + plazaY * (1 - (rx - 7.02) / 0.54);
        parts.addGroundedBox('railDark', 0.022, ty, ty + 0.17, 0.022, rx, rz);
      }
    }

    // Low concrete retaining planter wall on South/right flank (`z = 53.06..53.82`) + shrubs + palms
    const planZ = 53.46;
    const planTopY = plazaY + 0.20;
    parts.addGroundedBox('brutalistDark', 0.72, subBotY, planTopY, 0.42, 7.28, planZ, portRotY);
    parts.addGroundedBox('brutalistLight', 0.76, planTopY, planTopY + 0.035, 0.46, 7.28, planZ, portRotY);
    addFoliageClusters(parts, [
      [7.22, planTopY + 0.12, 53.26],
      [7.34, planTopY + 0.14, 53.46],
      [7.20, planTopY + 0.12, 53.68],
      [7.36, floorY + 0.14, 51.50]
    ]);
    addPalmTree(parts, 7.26, planTopY + 0.02, 53.22, 1.08, 0.8);
    addPalmTree(parts, 7.54, floorY + 0.02, 51.34, 0.92, 2.2);

    const sign = makeFacadeSign('COLLEGE OF SCIENCE', 0.78, 0.28, {
      color: '#e6c86e',
      sealColor: '#d4b468',
      sealRing: '#1f2937',
      fontScale: 0.85
    });
    sign.position.set(7.58, floorY + 0.76, portZ);
    sign.rotation.y = faceYaw;

    const group = parts.buildGroup('Landmark_CSLibrary', mats);
    group.add(sign);
    return group;
  }

  // CS Admin Wing (`osm-way-300590561`) kept intact
  const adminWallH = 1.62;
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH: adminWallH,
    stories: 2,
    bayTarget: 0.92,
    windowStyle: 'ribbon',
    plinthMat: 'concreteWall',
    wallMat: 'concreteWall',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteLight',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteLight',
    roofMat: 'accentGreen',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.08
  });

  const ring = cleanRingCCW(b.outer);
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1.35) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const tx = dx / len;
    const tz = dz / len;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);
    const numPiers = Math.max(2, Math.round(len / 0.9));
    for (let p = 0; p < numPiers; p++) {
      const u = (-0.5 + (p + 0.5) / numPiers) * (len * 0.8);
      parts.addGroundedBox('concreteLight', 0.13, floorY - 0.04, floorY + 0.72, 0.13, mx + tx * u + nx * 0.08, mz + tz * u + nz * 0.08, rotY);
    }
  }

  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, -1, 0);
  let signPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY } = frontEdge;
    const groundY = getElevation(midX + nx * 0.35, midZ + nz * 0.35);
    parts.addBox('concreteLight', 1.55, 0.09, 0.32, midX + nx * 0.16, floorY + 0.78, midZ + nz * 0.16, 0, rotY, 0);
    parts.addGroundedBox('concreteLight', 1.4, subBotY, floorY + 0.04, 0.28, midX + nx * 0.14, midZ + nz * 0.14, rotY);
    parts.addBox('interiorWarm', 1.25, 0.54, 0.05, midX + nx * 0.02, floorY + 0.30, midZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', 1.08, 0.44, 0.06, midX + nx * 0.03, floorY + 0.26, midZ + nz * 0.03, 0, rotY, 0);
    for (const hs of [-0.66, 0.66]) {
      addAngledRail(
        parts, 'steelRail',
        midX + tx * hs + nx * 0.04, floorY + 0.16, midZ + tz * hs + nz * 0.04,
        midX + tx * hs + nx * 0.28, groundY + 0.16, midZ + tz * hs + nz * 0.28
      );
    }

    const southEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0, 1) || frontEdge;
    const sx0 = southEdge.midX + southEdge.nx * 0.35;
    const sz0 = southEdge.midZ + southEdge.nz * 0.35;
    const sY = getElevation(sx0, sz0);
    addFoliageClusters(parts, [
      [sx0 - southEdge.tx * 0.9, sY + 0.12, sz0 - southEdge.tz * 0.9],
      [sx0 - southEdge.tx * 0.6, sY + 0.14, sz0 - southEdge.tz * 0.6],
      [sx0 + southEdge.tx * 0.7, sY + 0.12, sz0 + southEdge.tz * 0.7]
    ]);
    addPalmTree(parts, sx0 + southEdge.tx * 1.1, sY, sz0 + southEdge.tz * 1.1, 1.02, 0.5);

    signPos = {
      x: southEdge.midX + southEdge.nx * 0.08,
      y: floorY + adminWallH - 0.12,
      z: southEdge.midZ + southEdge.nz * 0.08,
      yaw: southEdge.faceYaw,
      text: 'CS ADMINISTRATION',
      w: 1.95,
      h: 0.22,
      color: '#ffffff',
      bgColor: '#2d5c46'
    };
  }

  const group = parts.buildGroup('Landmark_CSAdmin', mats);
  if (signPos) {
    const sign = makeFacadeSign(signPos.text, signPos.w, signPos.h, {
      color: signPos.color,
      bgColor: signPos.bgColor
    });
    sign.position.set(signPos.x, signPos.y, signPos.z);
    sign.rotation.y = signPos.yaw;
    group.add(sign);
  }
  return group;
}
