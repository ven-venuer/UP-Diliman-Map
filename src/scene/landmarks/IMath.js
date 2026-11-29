import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  findEntranceEdge,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.12, maxR = 0.20) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 29) % 10) * 0.1 * (maxR - minR);
    const bucket = idx % 2 === 0 ? 'shrubDark' : 'shrubBright';
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.18, 0.82, 1.08);
    g.rotateY(idx * 0.85);
    g.translate(x, y, z);
    parts.add(bucket, g);
  });
}

function addPalmTree(parts, x, baseY, z, height = 1.05, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.045, 0.075, height, 6, x, baseY + height * 0.5, z);
  for (let f = 0; f < 5; f++) {
    const ang = yaw + (f / 5) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.16, 0.03, 0.56);
    frond.rotateX(-0.28);
    frond.rotateY(ang);
    frond.translate(
      x + Math.sin(ang) * 0.26,
      baseY + height + 0.04,
      z + Math.cos(ang) * 0.26
    );
    parts.add('shrubBright', frond);
  }
}

function addConicalTree(parts, x, baseY, z, h = 1.05) {
  parts.addCylinder('palmTrunk', 0.03, 0.05, 0.22, 6, x, baseY + 0.11, z);
  const cone = new THREE.ConeGeometry(0.24, h, 7);
  cone.translate(x, baseY + 0.20 + h * 0.5, z);
  parts.add('shrubDark', cone);
}

/**
 * 1:1 Precinct Remodel for UP Diliman Institute of Mathematics (IMath).
 * Modeled from media_1795898506962_867b147c.jpg, 995a506f.jpg & 08_nw_service_h130.jpg
 * over its exact 16-vertex OSM polygon (facing SE [0.54, 0.84]):
 * - Weathered concrete wings with deep recessed teal ribbon windows + vertical aluminum mullions + projecting tooth dentils
 * - Hollow triangular gable portico with semicircular cutout, open vestibule, twin stout columns & 4-bay glass doors
 * - Split corrugated sea-green pitched roofs + flush NE stairwell drum + rear conical tree row
 * - Multi-tier red-brick plaza, upper/lower steps with handrails, right retaining wall bearing MATEMATIKA,
 *   left plaza steel flagpole, tropical palm cluster, lush shrub borders & yellow-black curb.
 */
export function buildIMath(b) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.90, flatShading: true }),
    concreteSlab: new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.85, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x4f9165, roughness: 0.78, flatShading: true }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x3b6e4d, roughness: 0.82, flatShading: true }),
    brickPlaza: new THREE.MeshStandardMaterial({ color: 0xa6584a, roughness: 0.90, flatShading: true }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x767874, roughness: 0.92, flatShading: true }),
    stoneCap: new THREE.MeshStandardMaterial({ color: 0x949691, roughness: 0.88, flatShading: true }),
    glassTeal: new THREE.MeshStandardMaterial({ color: 0x24404d, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.55, metalness: 0.35, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x8d8476, roughness: 0.90, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2027, roughness: 0.92, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x5f5042, roughness: 0.92, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.14;
  const subBotY = minY - 0.65;
  const wallH = 1.46;

  // Solid concrete brutalist wings + upper 1/3 horizontal ribbon windows + concrete tooth dentils
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 2,
    bayTarget: 1.05,
    windowStyle: 'ribbon',
    dentils: true,
    plinthMat: 'concreteWall',
    wallMat: 'concreteWall',
    glassMat: 'glassTeal',
    pilasterMat: 'concreteWall',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteSlab',
    roofMat: 'concreteSlab',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.09
  });

  // Flush cylindrical concrete stairwell drum embedded neatly at NE corner
  const drumX = 34.08;
  const drumZ = 58.15;
  const drumTop = floorY + wallH + 0.14;
  const drumH = drumTop - subBotY;
  parts.addCylinder('concreteWall', 0.58, 0.60, drumH, 14, drumX, subBotY + drumH * 0.5, drumZ);
  parts.addCylinder('concreteSlab', 0.61, 0.61, 0.06, 14, drumX, drumTop, drumZ);

  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0.54, 0.84);
  let signs = [];
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;

    // 1. Split LEFT (+t) & RIGHT (-t) Corrugated Sea-Green Pitched Roofs + ridges
    for (const sideSign of [-1, 1]) {
      const rCx = midX + tx * (sideSign * 1.72) - nx * 0.85;
      const rCz = midZ + tz * (sideSign * 1.72) - nz * 0.85;
      const roofShape = new THREE.Shape([
        new THREE.Vector2(-1.12, 0),
        new THREE.Vector2(1.12, 0),
        new THREE.Vector2(0, 0.34)
      ]);
      const gRoof = new THREE.ExtrudeGeometry(roofShape, { depth: 1.52, bevelEnabled: false });
      gRoof.translate(0, 0, -0.76);
      gRoof.rotateY(rotY + Math.PI / 2);
      gRoof.translate(rCx, floorY + wallH + 0.08, rCz);
      parts.add('roofGreen', gRoof);
      parts.addBox('roofRidge', 1.54, 0.04, 0.08, rCx, floorY + wallH + 0.42, rCz, 0, rotY, 0);
    }

    // Multi-pane mullions on front LEFT & RIGHT wing ribbons for extra crisp detail
    for (const wingSide of [-1, 1]) {
      for (const flY of [floorY + 0.46, floorY + 1.14]) {
        for (const uOff of [1.18, 1.58, 1.98, 2.38]) {
          parts.addBox(
            'mullionAlum',
            0.03,
            0.28,
            0.05,
            midX + tx * (wingSide * uOff) + nx * 0.025,
            flY,
            midZ + tz * (wingSide * uOff) + nz * 0.025,
            0,
            rotY,
            0
          );
        }
      }
    }

    // 2. Hollow Triangular Concrete Gable Portico with Open Vestibule & 4-Bay Framed Glass Doors
    const pCx = midX + nx * 0.34;
    const pCz = midZ + nz * 0.34;
    for (const cs of [-0.58, 0.58]) {
      parts.addGroundedBox('concreteWall', 0.14, floorY - 0.04, floorY + wallH + 0.06, 0.18, pCx + tx * cs, pCz + tz * cs, rotY);
    }
    // Recessed open lobby vestibule back wall + 4 aluminum-framed glass entry doors
    parts.addBox('interiorWarm', 1.18, 1.05, 0.06, midX + nx * 0.02, floorY + 0.54, midZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassTeal', 1.02, 0.54, 0.08, midX + nx * 0.04, floorY + 0.28, midZ + nz * 0.04, 0, rotY, 0);
    for (const dm of [-0.34, -0.11, 0.11, 0.34]) {
      parts.addBox('mullionAlum', 0.03, 0.56, 0.09, midX + tx * dm + nx * 0.05, floorY + 0.28, midZ + tz * dm + nz * 0.05, 0, rotY, 0);
    }
    parts.addBox('mullionAlum', 1.04, 0.035, 0.09, midX + nx * 0.05, floorY + 0.52, midZ + nz * 0.05, 0, rotY, 0);

    // Pediment triangular gable with recessed dark semicircular cutout right beneath peak
    const gableShape = new THREE.Shape([
      new THREE.Vector2(-0.76, 0),
      new THREE.Vector2(0.76, 0),
      new THREE.Vector2(0, 0.44)
    ]);
    const gGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.72, bevelEnabled: false });
    gGeo.translate(0, 0, -0.36);
    gGeo.rotateY(rotY);
    gGeo.translate(midX + nx * 0.20, floorY + wallH + 0.06, midZ + nz * 0.20);
    parts.add('concreteSlab', gGeo);

    const cutout = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12, 1, false, 0, Math.PI);
    cutout.rotateZ(Math.PI / 2);
    cutout.rotateY(Math.PI / 2 + faceYaw);
    cutout.translate(midX + nx * 0.52, floorY + wallH + 0.12, midZ + nz * 0.52);
    parts.add('interiorDark', cutout);

    // 3. Multi-Tier Red-Brick Forecourt Plaza, Upper & Lower Steps (`995a506f.jpg` & `867b147c.jpg`)
    const driveY = getElevation(midX + nx * 2.25, midZ + nz * 2.25);
    const midPlazaY = Math.max(driveY + 0.10, floorY - 0.12);

    // Upper 5 concrete steps down from vestibule to red-brick middle terrace
    for (let s = 0; s < 5; s++) {
      const dist = 0.22 + s * 0.13;
      const sy = floorY - (s / 5) * (floorY - midPlazaY);
      parts.addGroundedBox('stoneCap', 1.32, subBotY, sy, 0.15, midX + nx * dist, midZ + nz * dist, rotY);
    }
    // Broad Red-Brick Middle Terrace with crisp stone grid bands
    parts.addGroundedBox('brickPlaza', 4.45, subBotY, midPlazaY + 0.04, 1.15, midX + nx * 1.18, midZ + nz * 1.18, rotY);
    for (const gx of [-1.2, 0, 1.2]) {
      parts.addBox('stoneCap', 0.04, 0.02, 1.12, midX + tx * gx + nx * 1.18, midPlazaY + 0.045, midZ + tz * gx + nz * 1.18, 0, rotY, 0);
    }

    // Lower 4 wide concrete steps descending from brick terrace toward SE driveway loop
    for (let s = 0; s < 4; s++) {
      const dist = 1.66 + s * 0.13;
      const sy = midPlazaY - ((s + 0.5) / 4) * (midPlazaY - (driveY + 0.04));
      parts.addGroundedBox('stoneWall', 1.56, subBotY, sy, 0.15, midX + nx * dist, midZ + nz * dist, rotY);
    }

    // 4. Flanking Ash-Stone Retaining Walls + Lush Shrub Clusters + Bold MATEMATIKA Wall + Flagpole + Palms
    for (const side of [-1, 1]) {
      const wx = midX + tx * (side * 1.48) + nx * 1.46;
      const wz = midZ + tz * (side * 1.48) + nz * 1.46;
      const wallTop = midPlazaY + 0.22;
      parts.addGroundedBox('stoneWall', 1.48, subBotY, wallTop, 0.24, wx, wz, rotY);
      parts.addGroundedBox('stoneCap', 1.52, wallTop, wallTop + 0.04, 0.28, wx, wz, rotY);
      const pts = [];
      for (let k = -2; k <= 2; k++) {
        pts.push([wx + tx * (k * 0.26), wallTop + 0.14 + (Math.abs(k) % 2) * 0.04, wz + tz * (k * 0.26)]);
      }
      addFoliageClusters(parts, pts, 0.12, 0.18);
    }

    // Tall thin steel flagpole on Left (`+t`) brick terrace (seen on `995a506f.jpg`)
    const flagX = midX + tx * 1.95 + nx * 1.28;
    const flagZ = midZ + tz * 1.95 + nz * 1.28;
    parts.addGroundedBox('mullionAlum', 0.035, midPlazaY, floorY + wallH + 0.35, 0.035, flagX, flagZ, rotY);

    // Tropical palm cluster on Right (`-t`) lawn between brick terrace & IM-MBAN
    addPalmTree(parts, midX - tx * 1.15 + nx * 0.92, midPlazaY, midZ - tz * 1.15 + nz * 0.92, 0.95, 0.4);
    addPalmTree(parts, midX - tx * 1.65 + nx * 0.85, midPlazaY, midZ - tz * 1.65 + nz * 0.85, 0.72, 1.2);
    addPalmTree(parts, midX - tx * 2.05 + nx * 1.35, driveY + 0.04, midZ - tz * 2.05 + nz * 1.35, 0.65, 2.1);

    // Row of 6 slender conical trees outside the flat NW rear facade (`08_nw_service_h130.jpg`)
    for (let t = -2.5; t <= 2.5; t += 1.0) {
      const rx = midX + tx * (t * 0.76) - nx * 3.82;
      const rz = midZ + tz * (t * 0.76) - nz * 3.82;
      const ry = getElevation(rx, rz);
      addConicalTree(parts, rx, ry, rz, 0.98 + ((Math.round(t + 3) % 3) * 0.12));
    }

    // Seamless concrete forecourt landing pad bridging lower plaza steps into continuous driveway/Math parking curb
    const apronX = midX + nx * 2.15;
    const apronZ = midZ + nz * 2.15;
    const apronY = getElevation(apronX, apronZ);
    parts.addGroundedBox('stoneCap', 1.85, subBotY, apronY + 0.075, 0.52, apronX, apronZ, rotY);

    signs = [
      {
        text: 'INSTITUTE OF MATHEMATICS',
        w: 1.35,
        h: 0.13,
        x: midX + nx * 0.58,
        y: floorY + wallH + 0.06,
        z: midZ + nz * 0.58,
        yaw: faceYaw,
        color: '#2d332f',
        bgColor: null
      },
      {
        text: 'MATEMATIKA',
        w: 1.42,
        h: 0.22,
        x: midX - tx * 1.48 + nx * 1.60,
        y: midPlazaY + 0.20,
        z: midZ - tz * 1.48 + nz * 1.60,
        yaw: faceYaw,
        color: '#ffffff',
        bgColor: '#5c5e5a'
      }
    ];
  }

  const group = parts.buildGroup('Landmark_IMath', mats);
  for (const s of signs) {
    const mesh = makeFacadeSign(s.text, s.w, s.h, { color: s.color, bgColor: s.bgColor });
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.yaw;
    group.add(mesh);
  }
  return group;
}
