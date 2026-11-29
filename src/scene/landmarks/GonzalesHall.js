import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  getFootprintElevationRange,
  addFootprintFacade,
  makeFacadeSign
} from './landmarkUtils.js';

function addHippedRoof(parts, mat, cx, cz, botY, peakY, w, d, inset = 0.85) {
  const hw = w * 0.5, hd = d * 0.5;
  const rx = w > d ? Math.max(0.18, hw - hd * inset) : Math.max(0.08, hw * 0.14);
  const rz = d >= w ? Math.max(0.18, hd - hw * inset) : Math.max(0.08, hd * 0.14);
  const pts = [
    [-hw, botY, hd], [hw, botY, hd], [hw, botY, -hd], [-hw, botY, -hd],
    [-rx, peakY, rz], [rx, peakY, rz], [rx, peakY, -rz], [-rx, peakY, -rz]
  ].map(([x, y, z]) => [cx + x, y, cz + z]);
  const tri = (a, b, c) => [pts[a], pts[b], pts[c]];
  const pos = new Float32Array([
    ...tri(0, 1, 5), ...tri(0, 5, 4),
    ...tri(1, 2, 6), ...tri(1, 6, 5),
    ...tri(2, 3, 7), ...tri(2, 7, 6),
    ...tri(3, 0, 4), ...tri(3, 4, 7),
    ...tri(4, 5, 6), ...tri(4, 6, 7)
  ].flat());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  parts.add(mat, geo);
}

function addBalusterRun(parts, x0, z0, x1, z1, baseY, h = 0.24) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const rotY = -Math.atan2(dz, dx);
  const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
  parts.addBox('concreteWhite', len + 0.04, 0.04, 0.06, mx, baseY + h, mz, 0, rotY, 0);
  parts.addBox('concreteWhite', len + 0.04, 0.04, 0.06, mx, baseY + 0.02, mz, 0, rotY, 0);
  const n = Math.max(2, Math.floor(len / 0.16));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const isEnd = i === 0 || i === n || i % 6 === 0;
    parts.addBox('concreteWhite', isEnd ? 0.065 : 0.032, h, isEnd ? 0.065 : 0.032, x0 + dx * t, baseY + h * 0.5, z0 + dz * t, 0, rotY, 0);
  }
}

function addCoveredWalkway(parts, xCenter, z0, z1, width = 0.48) {
  const len = Math.abs(z1 - z0);
  const zMid = (z0 + z1) * 0.5;
  const y0 = getElevation(xCenter, z0), y1 = getElevation(xCenter, z1);
  parts.addGroundedBox('slateStone', width + 0.08, Math.min(y0, y1) - 0.18, Math.max(y0, y1) + 0.035, len + 0.06, xCenter, zMid);

  const count = Math.max(2, Math.round(len / 0.85) + 1);
  for (let i = 0; i < count; i++) {
    const pz = z0 + ((z1 - z0) * i) / (count - 1);
    const py = getElevation(xCenter, pz);
    parts.addGroundedBox('steelSilver', 0.032, py - 0.04, py + 0.46, 0.032, xCenter - width * 0.40, pz);
    parts.addGroundedBox('steelSilver', 0.032, py - 0.04, py + 0.46, 0.032, xCenter + width * 0.40, pz);
    parts.addBox('steelSilver', width * 0.84, 0.024, 0.024, xCenter, py + 0.45, pz);
  }

  const rad = width * 0.54;
  const pitch = -Math.atan2(y1 - y0, Math.max(0.1, len));
  const midY = (y0 + y1) * 0.5;
  const canopy = new THREE.CylinderGeometry(rad, rad, Math.hypot(len, y1 - y0) + 0.10, 8, 1, true, 0, Math.PI);
  canopy.rotateZ(Math.PI / 2);
  canopy.rotateY(Math.PI / 2);
  canopy.scale(1, 0.46, 1);
  if (pitch) canopy.rotateX(pitch);
  canopy.translate(xCenter, midY + 0.46, zMid);
  parts.add('shedGreen', canopy);
}

function addRoadsideWaitingShed(parts, cx, cz, rotY = 0) {
  const y = getElevation(cx, cz);
  parts.addGroundedBox('slateStone', 0.72, y - 0.16, y + 0.03, 0.44, cx, cz, rotY);
  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  const toWorld = (lx, lz) => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos];
  for (const lx of [-0.26, 0.26]) {
    for (const lz of [-0.14, 0.14]) {
      const [px, pz] = toWorld(lx, lz);
      parts.addGroundedBox('mullionDark', 0.03, y + 0.02, y + 0.44, 0.03, px, pz);
    }
  }
  const [bx, bz] = toWorld(0, -0.10);
  parts.addBox('concreteCream', 0.50, 0.04, 0.14, bx, y + 0.11, bz, 0, rotY, 0);
  const roof = new THREE.CylinderGeometry(0.27, 0.27, 0.76, 8, 1, true, 0, Math.PI);
  roof.rotateZ(Math.PI / 2);
  roof.scale(1, 0.46, 1);
  if (rotY) roof.rotateY(rotY);
  roof.translate(cx, y + 0.44, cz);
  parts.add('shedGreen', roof);
}

function addUpsilonPromenade(parts, centerZ) {
  // Terraced herringbone-brick Esplanade centered directly on Gonzalez Hall portal axis (Z = -11.95)
  const segments = [
    [14.10, 17.45, 1.06],
    [18.75, 23.40, 1.06]
  ];
  for (const [x0, x1, wZ] of segments) {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const sx0 = x0 + ((x1 - x0) * i) / steps;
      const sx1 = x0 + ((x1 - x0) * (i + 1)) / steps;
      const scx = (sx0 + sx1) * 0.5;
      const ey = getElevation(scx, centerZ);
      parts.addGroundedBox('concreteCream', sx1 - sx0 + 0.03, ey - 0.18, ey + 0.062, wZ + 0.20, scx, centerZ);
      parts.addBox('brickPaver', sx1 - sx0 - 0.05, 0.022, wZ - 0.06, scx, ey + 0.066, centerZ);
    }
  }

  // Circular Brick Pergola Rotonda dead-center on Z = -11.95
  const rCx = 18.10;
  const rY = getElevation(rCx, centerZ);
  parts.addCylinder('concreteCream', 0.90, 0.96, 0.26, 16, rCx, rY - 0.05, centerZ);
  parts.addCylinder('brickPaver', 0.82, 0.82, 0.03, 16, rCx, rY + 0.082, centerZ);

  for (const side of [-1, 1]) {
    const arcCount = 5;
    for (let k = 0; k < arcCount; k++) {
      const a0 = side * (0.24 + (k / arcCount) * (Math.PI - 0.48));
      const a1 = side * (0.24 + ((k + 1) / arcCount) * (Math.PI - 0.48));
      const aMid = (a0 + a1) * 0.5;
      const segChord = 2 * 0.74 * Math.sin(Math.abs(a1 - a0) * 0.5) + 0.05;
      const yaw = -aMid + Math.PI * 0.5;
      const bx = rCx + Math.cos(aMid) * 0.68, bz = centerZ + Math.sin(aMid) * 0.68;
      parts.addBox('concreteCream', segChord, 0.10, 0.16, bx, rY + 0.13, bz, 0, yaw, 0);
      parts.addBox('timberTeak', segChord * 0.98, 0.045, 0.055, rCx + Math.cos(aMid) * 0.72, rY + 0.47, centerZ + Math.sin(aMid) * 0.72, 0, yaw, 0);
      parts.addBox('timberTeak', segChord * 0.96, 0.03, 0.26, rCx + Math.cos(aMid) * 0.70, rY + 0.495, centerZ + Math.sin(aMid) * 0.70, 0, yaw, 0);
    }
    for (let k = 0; k <= 4; k++) {
      const ang = side * (0.26 + (k / 4) * (Math.PI - 0.52));
      const px = rCx + Math.cos(ang) * 0.73, pz = centerZ + Math.sin(ang) * 0.73;
      parts.addGroundedBox('timberTeak', 0.048, rY + 0.07, rY + 0.47, 0.048, px, pz, -ang);
      parts.addBox('timberTeak', 0.30, 0.035, 0.04, rCx + Math.cos(ang) * 0.69, rY + 0.495, centerZ + Math.sin(ang) * 0.69, 0, -ang, 0);
    }
  }

  // Upsilon Sigma Phi 1918 Centennial Monument Gate on centerZ
  const mX = 14.35;
  const mY = getElevation(mX, centerZ);
  parts.addGroundedBox('slateStone', 0.18, mY - 0.16, mY + 0.26, 1.38, mX, centerZ);
  parts.addBox('concreteCream', 0.20, 0.18, 0.56, mX, mY + 0.16, centerZ);
  for (const s of [-1, 1]) {
    parts.addBox('concreteWhite', 0.19, 0.15, 0.30, mX, mY + 0.14, centerZ + s * 0.52);
    parts.addCylinder('terracottaBrick', 0.07, 0.07, 0.04, 12, mX - 0.08, mY + 0.15, centerZ + s * 0.52);
  }

  // 4 Flanking Wooden Shade Pergolas + Linear Concrete/Timber Benches + Twin Vintage Lamps
  for (const px of [16.05, 20.65]) {
    for (const side of [-1, 1]) {
      const pz = centerZ + side * 0.66;
      const py = getElevation(px, pz);
      parts.addGroundedBox('concreteCream', 0.96, py - 0.16, py + 0.10, 0.24, px, pz);
      parts.addBox('timberTeak', 0.92, 0.025, 0.18, px, py + 0.11, pz);
      parts.addGroundedBox('timberTeak', 0.045, py + 0.08, py + 0.38, 0.045, px - 0.38, pz + side * 0.04);
      parts.addGroundedBox('timberTeak', 0.045, py + 0.08, py + 0.38, 0.045, px + 0.38, pz + side * 0.04);
      parts.addBox('timberTeak', 0.94, 0.035, 0.24, px, py + 0.39, pz);
      for (let r = -3; r <= 3; r++) {
        parts.addBox('timberTeak', 0.03, 0.03, 0.30, px + r * 0.13, py + 0.415, pz);
      }
      const lx = px + 0.70, lz = centerZ + side * 0.58;
      const ly = getElevation(lx, lz);
      parts.addGroundedBox('mullionDark', 0.03, ly - 0.05, ly + 0.60, 0.03, lx, lz);
      parts.addBox('mullionDark', 0.24, 0.025, 0.025, lx, ly + 0.59, lz);
      parts.addCylinder('concreteWhite', 0.045, 0.035, 0.055, 8, lx - 0.11, ly + 0.56, lz);
      parts.addCylinder('concreteWhite', 0.045, 0.035, 0.055, 8, lx + 0.11, ly + 0.56, lz);
    }
  }
}

/**
 * Standalone 1:1 low-poly model of Gonzalez Hall (UP Diliman Main Library).
 * True 1:1 Juan Nakpil West facade (1.0 unit = 10m): near-square central portico (4 cylindrical columns,
 * full-height gridded glass bays, pink marble door frame & bronze UP Seal, 6 attic vents, 10 maroon steps
 * w/ white planter cheek walls), 3-bay double-height wings, Bulwagan ng Dangal, East terrace & Promenade.
 */
export function buildGonzalesHall(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.84, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe3dcd0, roughness: 0.87, flatShading: true }),
    concreteWarmTrim: new THREE.MeshStandardMaterial({ color: 0xd5cbb9, roughness: 0.88, flatShading: true }),
    terracottaBrick: new THREE.MeshStandardMaterial({ color: 0xa84836, roughness: 0.86, flatShading: true }),
    terracottaRoof: new THREE.MeshStandardMaterial({ color: 0xb0533f, roughness: 0.82, flatShading: true }),
    maroonSteps: new THREE.MeshStandardMaterial({ color: 0x7a2f29, roughness: 0.86, flatShading: true }),
    roseMarble: new THREE.MeshStandardMaterial({ color: 0xb87366, roughness: 0.78, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263d4d, roughness: 0.26, metalness: 0.24, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.92, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2d333b, roughness: 0.65, metalness: 0.25, flatShading: true }),
    slateStone: new THREE.MeshStandardMaterial({ color: 0x555c66, roughness: 0.88, flatShading: true }),
    shedGreen: new THREE.MeshStandardMaterial({ color: 0x2e5e3b, roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
    hedgeGreen: new THREE.MeshStandardMaterial({ color: 0x3b6f30, roughness: 0.88, flatShading: true }),
    metalBronze: new THREE.MeshStandardMaterial({ color: 0x8a6d3b, roughness: 0.48, metalness: 0.42, flatShading: true }),
    steelSilver: new THREE.MeshStandardMaterial({ color: 0xc2cad2, roughness: 0.42, metalness: 0.45, flatShading: true }),
    timberTeak: new THREE.MeshStandardMaterial({ color: 0x6b4730, roughness: 0.84, flatShading: true }),
    brickPaver: new THREE.MeshStandardMaterial({ color: 0x8c5646, roughness: 0.86, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.14;
  const subBotY = minY - 0.55;
  const wingH = 1.92;
  const stories = 3;
  const floorH = wingH / stories;
  const centerZ = -11.95;

  // 1. Exact 14-vertex 2D OSM footprint preservation + clean punched bays along East wing & returns
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH: wingH,
    stories,
    bayTarget: 0.95,
    windowStyle: 'punched',
    plinthMat: 'slateStone',
    wallMat: 'concreteCream',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'mullionDark',
    spandrelMat: 'concreteWhite',
    hoodMat: 'concreteCream',
    roofMat: 'concreteCream',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.09,
    skipFacadeFn: ({ midX, midZ, nx, nz }) => {
      if (nx < -0.65 && midX < 26.2) return true;
      if (nz > 0.65 && midZ > -7.3) return true;
      if (nz < -0.65 && midZ < -16.5) return true;
      return false;
    }
  });

  // Low-pitched terracotta hipped roofs over Main N-S block + East projection wing + Rooftop Monitor
  const mainMinX = 25.68, mainMaxX = 28.80, mainMinZ = -17.20, mainMaxZ = -6.70;
  const mainCx = (mainMinX + mainMaxX) * 0.5, mainCz = centerZ;
  const mainW = mainMaxX - mainMinX, mainD = mainMaxZ - mainMinZ;
  parts.addBox('concreteWhite', mainW + 0.24, 0.07, mainD + 0.24, mainCx, floorY + wingH + 0.06, mainCz);
  addHippedRoof(parts, 'terracottaRoof', mainCx, mainCz, floorY + wingH + 0.09, floorY + wingH + 0.34, mainW + 0.16, mainD + 0.16, 0.78);

  const rearCx = 30.12, rearCz = -12.21, rearW = 2.75, rearD = 2.84;
  parts.addBox('concreteWhite', rearW + 0.18, 0.07, rearD + 0.18, rearCx, floorY + wingH + 0.06, rearCz);
  addHippedRoof(parts, 'terracottaRoof', rearCx, rearCz, floorY + wingH + 0.09, floorY + wingH + 0.30, rearW + 0.12, rearD + 0.12, 0.80);

  // Rooftop white penthouse monitor + dark rectangular clerestory vents
  const pentY = floorY + wingH + 0.22;
  const pentCx = mainCx + 0.18;
  parts.addGroundedBox('concreteWhite', 1.85, pentY - 0.10, pentY + 0.34, 4.80, pentCx, mainCz);
  parts.addBox('terracottaRoof', 1.98, 0.045, 4.94, pentCx, pentY + 0.36, mainCz);
  for (const dz of [-1.45, 0, 1.45]) {
    parts.addBox('interiorDark', 0.03, 0.13, 0.56, pentCx - 0.935, pentY + 0.20, mainCz + dz);
    parts.addBox('interiorDark', 0.03, 0.13, 0.56, pentCx + 0.935, pentY + 0.20, mainCz + dz);
  }
  for (const s of [-1, 1]) {
    const vz = mainCz + s * 2.41;
    for (let k = -1; k <= 1; k++) {
      parts.addBox('interiorDark', 0.36, 0.14, 0.03, pentCx + k * 0.50, pentY + 0.20, vz);
    }
  }

  // 2. Monumental 1:1 West Portico (spanZ = 2.56 centered at -11.95, W:H ≈ 1.01:1) & 3-Bay Flanking Wings
  const portSpanZ = 2.56;
  const portMinZ = centerZ - portSpanZ * 0.5; // -13.23
  const portMaxZ = centerZ + portSpanZ * 0.5; // -10.67
  const portFrontX = 24.98, portBackX = 25.60;
  const entabBot = floorY + 2.10, portTop = floorY + 2.54;

  // Flanking 3-bay double-height colonnade wings + Floor-3 horizontal ribbon glazing (North & South wings)
  for (const [zA, zB, wx] of [[-16.72, portMinZ, 25.66], [portMaxZ, -7.12, 25.74]]) {
    const segLen = zB - zA, segCz = (zA + zB) * 0.5;
    const bays = 3;
    const bayStep = segLen / bays;
    const midFloorTop = floorY + floorH * 2.02;

    // Projecting base ledge + strong Floor-2/3 horizontal spandrel ledge + roof cornice overhang
    parts.addGroundedBox('slateStone', 0.20, subBotY, floorY + 0.04, segLen + 0.04, wx - 0.04, segCz);
    parts.addBox('concreteWhite', 0.14, 0.10, segLen + 0.04, wx - 0.05, floorY + floorH * 0.04, segCz);
    parts.addBox('concreteWhite', 0.18, 0.11, segLen + 0.04, wx - 0.07, midFloorTop, segCz);
    parts.addBox('concreteCream', 0.12, 0.11, segLen + 0.04, wx - 0.04, floorY + floorH * 1.02, segCz);
    parts.addBox('concreteWhite', 0.22, 0.10, segLen + 0.06, wx - 0.08, floorY + wingH - 0.02, segCz);

    for (let k = 0; k < bays; k++) {
      const bz = zA + ((k + 0.5) / bays) * segLen;
      // Floors 1-2 recessed gridded windows behind exterior columns
      for (const fy of [floorY + floorH * 0.52, floorY + floorH * 1.52]) {
        parts.addBox('glassSlate', 0.035, floorH * 0.68, bayStep * 0.72, wx - 0.012, fy, bz);
        parts.addBox('mullionDark', 0.042, floorH * 0.68, 0.025, wx - 0.016, fy, bz);
        parts.addBox('mullionDark', 0.042, 0.024, bayStep * 0.72, wx - 0.016, fy, bz);
      }
      // Floor-3 deep horizontal ribbon glazing band (beneath overhanging cornice)
      const f3y = floorY + floorH * 2.50;
      parts.addBox('glassSlate', 0.035, floorH * 0.64, bayStep * 0.80, wx - 0.015, f3y, bz);
      parts.addBox('steelSilver', 0.042, floorH * 0.64, 0.024, wx - 0.02, f3y, bz);
      parts.addBox('steelSilver', 0.042, 0.022, bayStep * 0.80, wx - 0.02, f3y, bz);
    }

    // Tall slender white columns in front of Floors 1-2 + Floor-3 piers dividing 3 bays
    for (let p = 0; p <= bays; p++) {
      const pz = zA + (p / bays) * segLen;
      parts.addCylinder('concreteWhite', 0.048, 0.056, floorH * 2.02, 10, wx - 0.11, floorY + floorH * 1.01, pz);
      parts.addGroundedBox('concreteWhite', 0.09, midFloorTop, floorY + wingH, 0.09, wx - 0.03, pz);
    }
  }

  // Central Monumental Portico: Podium, Full-Height Gridded Curtain Wall (floorY..entabBot), Door Portal & 4 Columns
  parts.addGroundedBox('slateStone', 0.76, subBotY, floorY + 0.12, portSpanZ + 0.16, 25.32, centerZ);
  parts.addGroundedBox('interiorDark', 0.12, floorY + 0.06, entabBot + 0.02, portSpanZ - 0.34, 25.58, centerZ);
  parts.addBox('glassSlate', 0.04, entabBot - floorY - 0.08, portSpanZ - 0.44, 25.51, (floorY + entabBot) * 0.5 + 0.03, centerZ);
  // Crisp full-height window grid mullions across ALL 3 tall entrance bays (zero blank upper wall)
  for (let mv = -4; mv <= 4; mv++) {
    parts.addBox('steelSilver', 0.036, entabBot - floorY - 0.10, 0.022, 25.495, (floorY + entabBot) * 0.5 + 0.03, centerZ + mv * 0.22);
  }
  for (let mh = 1; mh <= 6; mh++) {
    const my = floorY + 0.10 + (mh / 7) * (entabBot - floorY - 0.10);
    parts.addBox('steelSilver', 0.036, 0.022, portSpanZ - 0.46, 25.495, my, centerZ);
  }

  // Pink/Rose-Marble Rectangular Entrance Doorway Surround + Glass Doors + Vertical Bronze UP Seal
  parts.addGroundedBox('roseMarble', 0.08, floorY + 0.08, floorY + 0.74, 0.70, 25.47, centerZ);
  parts.addGroundedBox('interiorDark', 0.09, floorY + 0.10, floorY + 0.54, 0.48, 25.455, centerZ);
  parts.addBox('steelSilver', 0.10, 0.42, 0.024, 25.45, floorY + 0.32, centerZ);
  const sealGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.035, 16);
  sealGeo.rotateZ(Math.PI / 2);
  sealGeo.translate(25.44, floorY + 0.61, centerZ);
  parts.add('metalBronze', sealGeo);

  // Flanking White Jamb Piers + Pink Marble Reveals + 4 Slender Cylindrical Columns (3 monumental bays)
  for (const s of [-1, 1]) {
    const jz = centerZ + s * (portSpanZ * 0.5 - 0.14);
    parts.addGroundedBox('concreteWhite', 0.68, floorY + 0.06, portTop, 0.28, 25.32, jz);
    parts.addGroundedBox('roseMarble', 0.10, floorY + 0.08, entabBot, 0.08, portFrontX - 0.01, jz - s * 0.12);
  }
  for (const frac of [-0.36, -0.14, 0.14, 0.36]) {
    parts.addCylinder('concreteWhite', 0.052, 0.064, entabBot - floorY - 0.04, 12, portFrontX + 0.13, (floorY + entabBot) * 0.5 + 0.04, centerZ + frac * portSpanZ);
  }

  // Upper White Attic Entablature + 6 Rectangular Recessed Attic Vent Louvers + Terracotta Cap
  parts.addBox('concreteWhite', 0.68, portTop - entabBot, portSpanZ + 0.04, 25.32, (entabBot + portTop) * 0.5, centerZ);
  for (let v = -2.5; v <= 2.5; v += 1) {
    parts.addBox('interiorDark', 0.036, 0.10, 0.17, portFrontX - 0.02, portTop - 0.12, centerZ + v * 0.32);
  }
  parts.addBox('terracottaRoof', 0.74, 0.05, portSpanZ + 0.12, 25.32, portTop + 0.025, centerZ);

  // 10 Maroon/Terracotta Grand Steps (stops at X >= 24.42) + Stepped White Concrete Planter Cheek Walls w/ Hedges
  const stepBaseY = Math.min(getElevation(24.42, centerZ - 1.5), getElevation(24.42, centerZ + 1.5)) - 0.06;
  const stepCount = 10;
  const stepRise = Math.max(0.022, (floorY + 0.10 - stepBaseY) / stepCount);
  const stairW = portSpanZ + 0.56; // 3.12 wide sweeping grand staircase
  for (let s = 0; s < stepCount; s++) {
    const sy = floorY + 0.10 - s * stepRise;
    parts.addGroundedBox('maroonSteps', 0.075, subBotY, sy, stairW, 24.97 - s * 0.058, centerZ);
  }
  for (const s of [-1, 1]) {
    const czWall = centerZ + s * (stairW * 0.5 + 0.08);
    // Low stepped white concrete cheek walls topped with tropical hedge trim
    parts.addGroundedBox('concreteWhite', 0.34, subBotY, floorY + 0.12, 0.16, 24.84, czWall);
    parts.addGroundedBox('concreteWhite', 0.30, subBotY, floorY - 0.04, 0.16, 24.54, czWall);
    parts.addBox('hedgeGreen', 0.58, 0.14, 0.14, 24.72, floorY + 0.12, czWall);
  }

  // 3. South & North End Elevations w/ Terracotta Vertical Pilasters & Concrete Sun Eyebrows
  for (const [endZ, outDir, xMin, xMax] of [[-6.70, 1, 26.39, 28.82], [-17.20, -1, 26.10, 28.75]]) {
    const spanX = xMax - xMin, endCx = (xMin + xMax) * 0.5;
    for (let fl = 0; fl < stories; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', spanX + 0.08, 0.09, 0.07, endCx, sy + 0.04, endZ + outDir * 0.03);
      parts.addBox('concreteCream', spanX + 0.10, 0.03, 0.11, endCx, sy + floorH * 0.85, endZ + outDir * 0.055);
      for (let bay = 0; bay < 4; bay++) {
        const bx = xMin + ((bay + 0.5) / 4) * spanX;
        parts.addBox('glassSlate', spanX / 4 - 0.14, floorH * 0.58, 0.03, bx, sy + floorH * 0.52, endZ + outDir * 0.015);
        parts.addBox('mullionDark', 0.025, floorH * 0.58, 0.04, bx, sy + floorH * 0.52, endZ + outDir * 0.02);
        parts.addBox('mullionDark', spanX / 4 - 0.14, 0.024, 0.04, bx, sy + floorH * 0.52, endZ + outDir * 0.02);
      }
    }
    for (let p = 0; p <= 4; p++) {
      const px = xMin + (p / 4) * spanX;
      parts.addGroundedBox('terracottaBrick', 0.11, floorY, floorY + wingH, 0.10, px, endZ + outDir * 0.04);
    }
  }

  // 4. South Subterranean Gallery (`Bulwagan ng Dangal`) & Coffered Stair Porte-Cochere
  const bulMinY = getElevation(28.0, -6.1) - 0.15;
  const bulTopY = floorY + 0.06;
  const bulH = Math.max(0.40, bulTopY - bulMinY);
  parts.addGroundedBox('concreteWhite', 1.50, bulMinY, bulTopY, 0.72, 28.07, -6.34);
  parts.addBox('terracottaBrick', 1.52, bulH * 0.42, 0.74, 28.07, bulMinY + bulH * 0.21, -6.34);
  parts.addBox('concreteWhite', 1.58, 0.055, 0.84, 28.07, bulTopY + 0.02, -6.30);
  parts.addBox('glassSlate', 0.04, bulH * 0.65, 0.34, 27.31, bulMinY + bulH * 0.36, -6.28);
  parts.addGroundedBox('interiorDark', 1.06, bulMinY, bulTopY - 0.04, 0.64, 26.77, -6.38);
  for (let st = 0; st < 4; st++) {
    const stepTop = bulMinY + (st + 1) * (bulH * 0.22);
    parts.addGroundedBox('slateStone', 0.92, bulMinY, stepTop, 0.16, 26.77, -6.04 - st * 0.16);
  }
  parts.addBox('concreteCream', 1.16, 0.08, 1.12, 26.77, bulTopY + 0.02, -6.14);
  for (const sx of [26.24, 27.30]) {
    parts.addGroundedBox('slateStone', 0.045, bulMinY - 0.04, bulTopY, 0.045, sx, -5.62);
  }

  // 5. East Rear White-Baluster Basement Terrace Deck
  const deckTopY = floorY - 0.02;
  for (const [z0, z1] of [[-10.78, -6.76], [-17.16, -13.64]]) {
    const dcZ = (z0 + z1) * 0.5, dLen = z1 - z0;
    const ey = Math.min(getElevation(31.4, z0), getElevation(31.4, z1)) - 0.22;
    parts.addGroundedBox('concreteWhite', 2.68, ey, deckTopY, dLen, 30.14, dcZ);
    parts.addBox('interiorDark', 0.06, 0.14, dLen * 0.65, 31.48, deckTopY - 0.18, dcZ);
  }
  addBalusterRun(parts, 28.82, -6.78, 31.45, -6.78, deckTopY);
  addBalusterRun(parts, 31.45, -6.78, 31.45, -10.78, deckTopY);
  addBalusterRun(parts, 28.82, -17.14, 31.45, -17.14, deckTopY);
  addBalusterRun(parts, 31.45, -13.64, 31.45, -17.14, deckTopY);

  // 6. North Utility/Canteen Annex (`way-794233034`) + Curved Covered Walkways + Roxas Waiting Sheds
  const nkY = getElevation(26.92, -18.90);
  parts.addGroundedBox('concreteCream', 1.44, nkY - 0.20, nkY + 0.44, 0.88, 26.92, -18.90);
  parts.addBox('terracottaBrick', 1.46, 0.08, 0.90, 26.92, nkY + 0.18, -18.90);
  parts.addBox('concreteWhite', 1.54, 0.04, 0.98, 26.92, nkY + 0.46, -18.90);
  parts.addBox('glassSlate', 0.90, 0.16, 0.04, 26.92, nkY + 0.30, -19.35);

  addCoveredWalkway(parts, 25.00, -4.55, -0.15, 0.48);
  addCoveredWalkway(parts, 25.12, -23.10, -17.65, 0.48);
  addRoadsideWaitingShed(parts, 25.73, -0.10, 0);
  addRoadsideWaitingShed(parts, 30.54, 2.16, 0);

  // 7. Upsilon Sigma Phi Promenade Dead-Center on Z = -11.95
  addUpsilonPromenade(parts, centerZ);

  const group = parts.buildGroup('Landmark_GonzalesHall', mats);

  const mainSign = makeFacadeSign('GONZALEZ HALL', 1.75, 0.18, {
    color: '#3b322b',
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700',
    fontScale: 0.68
  });
  mainSign.position.set(portFrontX - 0.015, entabBot + 0.14, centerZ);
  mainSign.rotation.y = -Math.PI / 2;
  group.add(mainSign);

  const museumSign = makeFacadeSign('Bulwagan ng Dangal', 1.44, 0.22, {
    color: '#2c3035',
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700',
    fontScale: 0.74
  });
  museumSign.position.set(28.08, bulMinY + bulH * 0.64, -5.97);
  group.add(museumSign);

  return group;
}
