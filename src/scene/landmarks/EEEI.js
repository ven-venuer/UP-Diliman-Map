import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addShrubRow(parts, coords, minR = 0.07, maxR = 0.11) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 29) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.18, 0.82, 1.05);
    g.rotateY(idx * 0.75);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addEdgeInfo(ring, idx) {
  const [ax, az] = ring[idx];
  const [bx, bz] = ring[(idx + 1) % ring.length];
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  return {
    ax, az, bx, bz, dx, dz, len,
    tx: dx / len,
    tz: dz / len,
    nx: dz / len,
    nz: -dx / len,
    midX: (ax + bx) * 0.5,
    midZ: (az + bz) * 0.5,
    rotY: -Math.atan2(dz, dx),
    faceYaw: Math.atan2(dz / len, -dx / len)
  };
}

/**
 * 1:1 Precinct Model for UP Diliman Electrical and Electronics Engineering Institute (EEEI Main).
 * Osm-way-30605408 along Velasquez Street:
 * - 4-storey light concrete & warm cream spandrel academic building over exact 10-vertex OSM footprint
 * - Twin vertical cylindrical entrance piers on both South courtyard and East Velasquez facades
 * - 4th-floor arched dark-green window canopies, balcony railings, and rooftop pipe pergola frames
 * - South courtyard green-roofed covered walkway, low planter curb, AC condenser screen, and red arched door
 * - North service-drive covered shed & stone retaining wall, plus rooftop penthouse & SE lightning mast
 */
export function buildEEEI(b) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xe2e5e8, roughness: 0.86, flatShading: true }),
    concreteGrey: new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.88, flatShading: true }),
    spandrelCream: new THREE.MeshStandardMaterial({ color: 0xddd4c0, roughness: 0.84, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x767c82, roughness: 0.88, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263840, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.68, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.92, flatShading: true }),
    canopyGreen: new THREE.MeshStandardMaterial({ color: 0x3b6356, roughness: 0.72, flatShading: true }),
    walkwayGreen: new THREE.MeshStandardMaterial({ color: 0x4d7750, roughness: 0.74, flatShading: true }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.46, metalness: 0.42, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.58, metalness: 0.45, flatShading: true }),
    accentRed: new THREE.MeshStandardMaterial({ color: 0x9e2626, roughness: 0.72, flatShading: true }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x6f6c66, roughness: 0.92, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;
  const stories = 4;
  const wallH = 1.36;
  const floorH = wallH / stories;
  const roofY = floorY + wallH;

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.85,
    windowStyle: 'punched',
    plinthMat: 'concreteGrey',
    wallMat: 'concreteWall',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWall',
    mullionMat: 'mullionDark',
    spandrelMat: 'spandrelCream',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.06
  });

  const ring = cleanRingCCW(b.outer);
  const northEdge = addEdgeInfo(ring, 2); // NNW facade facing service road
  const eastEdge = addEdgeInfo(ring, 3);  // ENE facade facing Velasquez St
  const southEdge = addEdgeInfo(ring, 4); // SSE main courtyard facade

  // 1. 4th-floor curved canopies, balcony railings, and rooftop pipe pergola frames on North & South facades
  for (const edge of [northEdge, southEdge]) {
    const bays = Math.max(2, Math.round(edge.len / 0.85));
    const step = edge.len / bays;
    for (let i = 0; i < bays; i++) {
      const t = (i + 0.5) / bays;
      const bx = edge.ax + edge.dx * t;
      const bz = edge.az + edge.dz * t;

      // Arched green window canopy at 4th-floor head
      const canopy = new THREE.CylinderGeometry(0.11, 0.11, step * 0.66, 8, 1, false, 0, Math.PI);
      canopy.rotateZ(Math.PI / 2);
      canopy.rotateY(edge.rotY);
      canopy.scale(1, 0.55, 1);
      canopy.translate(bx + edge.nx * 0.06, roofY - 0.07, bz + edge.nz * 0.06);
      parts.add('canopyGreen', canopy);

      // 4th-floor balcony railing bar
      parts.addBox(
        'metalDark',
        step * 0.68, 0.018, 0.018,
        bx + edge.nx * 0.055, floorY + 3 * floorH + 0.10, bz + edge.nz * 0.055,
        0, edge.rotY, 0
      );

      // Rooftop pipe pergola frame above parapet
      parts.addBox(
        'metalDark',
        step * 0.70, 0.02, 0.08,
        bx + edge.nx * 0.04, roofY + 0.12, bz + edge.nz * 0.04,
        0, edge.rotY, 0
      );
    }
    // Grey ground-floor wainscot band
    parts.addBox(
      'concreteGrey',
      edge.len + 0.02, 0.12, 0.03,
      edge.midX + edge.nx * 0.015, floorY + 0.06, edge.midZ + edge.nz * 0.015,
      0, edge.rotY, 0
    );
  }

  // 2. South Courtyard Main Entrance (Edge 4): twin vertical piers, glass double doors, red arched door, AC screen & planter
  {
    const { ax, az, dx, dz, tx, tz, nx, nz, midX, midZ, rotY } = southEdge;
    const entT = 0.66; // Entrance bay offset toward West half of Edge 4
    const entX = ax + dx * entT;
    const entZ = az + dz * entT;

    // Twin vertical half-round concrete columns flanking entrance stairwell bay
    for (const s of [-0.17, 0.17]) {
      parts.addCylinder(
        'concreteWall', 0.048, 0.048, wallH * 0.78, 8,
        entX + tx * s + nx * 0.045, floorY + wallH * 0.39, entZ + tz * s + nz * 0.045
      );
    }

    // Ground-floor glass double doors + recessed dark vestibule
    const groundY = getElevation(entX + nx * 0.25, entZ + nz * 0.25);
    parts.addBox('interiorDark', 0.26, 0.25, 0.04, entX + nx * 0.02, floorY + 0.125, entZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', 0.22, 0.22, 0.05, entX + nx * 0.03, floorY + 0.12, entZ + nz * 0.03, 0, rotY, 0);
    parts.addBox('metalLight', 0.018, 0.22, 0.055, entX + nx * 0.035, floorY + 0.12, entZ + nz * 0.035, 0, rotY, 0);

    // 2 low entrance steps down to courtyard level
    for (let st = 0; st < 2; st++) {
      const sy = floorY - (st + 0.5) * Math.max(0.03, (floorY - groundY) * 0.45);
      parts.addGroundedBox('concreteGrey', 0.34, subBotY, sy, 0.11, entX + nx * (0.10 + st * 0.10), entZ + nz * (0.10 + st * 0.10), rotY);
    }

    // Red arched side door & AC condenser units along South wall
    const redX = ax + dx * 0.32;
    const redZ = az + dz * 0.32;
    parts.addBox('accentRed', 0.14, 0.18, 0.04, redX + nx * 0.02, floorY + 0.09, redZ + nz * 0.02, 0, rotY, 0);
    for (const acT of [0.22, 0.44, 0.80, 0.88]) {
      const acX = ax + dx * acT + nx * 0.06;
      const acZ = az + dz * acT + nz * 0.06;
      parts.addBox('concreteWall', 0.09, 0.08, 0.05, acX, floorY + 0.06, acZ, 0, rotY, 0);
    }

    // Low white planter curb + shrub row along South wall
    const curbX = midX + nx * 0.20;
    const curbZ = midZ + nz * 0.20;
    const curbY = getElevation(curbX, curbZ);
    parts.addGroundedBox('concreteWall', southEdge.len - 0.15, subBotY, curbY + 0.045, 0.09, curbX, curbZ, rotY);
    const shrubs = [];
    for (let i = 0; i < 6; i++) {
      const st = 0.10 + (i / 5) * 0.80;
      const sx = ax + dx * st + nx * 0.20;
      const sz = az + dz * st + nz * 0.20;
      shrubs.push([sx, getElevation(sx, sz) + 0.08, sz]);
    }
    addShrubRow(parts, shrubs, 0.06, 0.09);

    // Green-roofed covered walkway running along South courtyard (clears footway & building)
    const wkDist = 0.44;
    const wkLen = southEdge.len + 0.30;
    const wkX = midX + nx * wkDist;
    const wkZ = midZ + nz * wkDist;
    const wkBaseY = getElevation(wkX, wkZ);
    const wkRoofY = wkBaseY + 0.26;

    // Arched green walkway roof
    const wkRoof = new THREE.CylinderGeometry(0.14, 0.14, wkLen, 8, 1, false, 0, Math.PI);
    wkRoof.rotateZ(Math.PI / 2);
    wkRoof.rotateY(rotY);
    wkRoof.scale(1, 0.38, 1);
    wkRoof.translate(wkX, wkRoofY, wkZ);
    parts.add('walkwayGreen', wkRoof);

    // Walkway support posts grounded to terrain
    for (let p = 0; p < 5; p++) {
      const pt = -0.45 + (p / 4) * 0.90;
      for (const side of [-0.10, 0.10]) {
        const px = wkX + tx * (pt * wkLen) + nx * side;
        const pz = wkZ + tz * (pt * wkLen) + nz * side;
        const py = getElevation(px, pz);
        parts.addCylinder('concreteGrey', 0.016, 0.02, wkRoofY - py, 6, px, (py + wkRoofY) * 0.5, pz);
      }
    }
  }

  // 3. East Velasquez Street Facade (Edge 3): twin vertical piers, 4th-floor gridded curtain window, ground shrub bed
  {
    const { ax, az, dx, dz, tx, tz, nx, nz, midX, midZ, rotY } = eastEdge;
    // Grey ground-floor wainscot band
    parts.addBox('concreteGrey', eastEdge.len + 0.02, 0.12, 0.03, midX + nx * 0.015, floorY + 0.06, midZ + nz * 0.015, 0, rotY, 0);

    // Twin vertical piers flanking recessed stairwell bay near SE corner
    const pierX = ax + dx * 0.72;
    const pierZ = az + dz * 0.72;
    for (const s of [-0.16, 0.16]) {
      parts.addCylinder(
        'concreteWall', 0.048, 0.048, wallH * 0.94, 8,
        pierX + tx * s + nx * 0.045, floorY + wallH * 0.47, pierZ + tz * s + nz * 0.045
      );
    }

    // 4th-floor tall gridded curtain window on North-East bay
    const gridX = ax + dx * 0.28 + nx * 0.025;
    const gridZ = az + dz * 0.28 + nz * 0.025;
    parts.addBox('glassSlate', 0.62, 0.26, 0.03, gridX, roofY - 0.18, gridZ, 0, rotY, 0);
    for (const gm of [-0.20, 0, 0.20]) {
      parts.addBox('concreteWall', 0.022, 0.26, 0.04, gridX + tx * gm, roofY - 0.18, gridZ + tz * gm, 0, rotY, 0);
    }
    parts.addBox('concreteWall', 0.62, 0.022, 0.04, gridX, roofY - 0.18, gridZ, 0, rotY, 0);

    // Low Velasquez-side shrub bed
    const eShrubs = [];
    for (let i = 0; i < 4; i++) {
      const st = 0.15 + (i / 3) * 0.65;
      const sx = ax + dx * st + nx * 0.22;
      const sz = az + dz * st + nz * 0.22;
      eShrubs.push([sx, getElevation(sx, sz) + 0.07, sz]);
    }
    addShrubRow(parts, eShrubs, 0.06, 0.09);
  }

  // 4. North Service-Drive Covered Shed & Stone Retaining Wall (Edge 2)
  {
    const { ax, az, dx, dz, tx, tz, nx, nz, midX, midZ, rotY } = northEdge;
    const shedDist = 0.38;
    const shedLen = 1.65;
    const shedX = ax + dx * 0.72 + nx * shedDist;
    const shedZ = az + dz * 0.72 + nz * shedDist;
    const shedBaseY = getElevation(shedX, shedZ);
    const shedRoofY = shedBaseY + 0.28;

    parts.addBox('roofDeck', shedLen, 0.03, 0.34, shedX, shedRoofY, shedZ, 0.10, rotY, 0);
    for (const sp of [-0.70, 0, 0.70]) {
      const px = shedX + tx * sp;
      const pz = shedZ + tz * sp;
      const py = getElevation(px, pz);
      parts.addCylinder('metalLight', 0.016, 0.018, shedRoofY - py, 6, px, (py + shedRoofY) * 0.5, pz);
    }

    // Low stone retaining wall along North-East lawn
    const rwX = midX + nx * 0.58;
    const rwZ = midZ + nz * 0.58;
    const rwY = getElevation(rwX, rwZ);
    parts.addGroundedBox('stoneWall', 2.40, subBotY, rwY + 0.08, 0.08, rwX, rwZ, rotY);
  }

  // 5. Rooftop Penthouse Bulkhead, HVAC Units & SE Lightning Mast
  parts.addBox('concreteWall', 1.35, 0.24, 0.72, b.cx + 0.25, roofY + 0.12, b.cz - 0.10, 0, eastEdge.rotY, 0);
  parts.addBox('roofDeck', 1.42, 0.04, 0.78, b.cx + 0.25, roofY + 0.25, b.cz - 0.10, 0, eastEdge.rotY, 0);
  parts.addBox('metalLight', 0.32, 0.14, 0.26, b.cx - 0.75, roofY + 0.07, b.cz + 0.15, 0, eastEdge.rotY, 0);

  // SE Corner Lightning Rod Mast (visible in 07_se_service_h349.jpg)
  parts.addCylinder('metalDark', 0.014, 0.022, 0.52, 6, 0.02, roofY + 0.26, 46.28);

  const group = parts.buildGroup('Landmark_EEEI', mats);

  // Crisp EEEI facade sign facing Velasquez Street (East facade)
  const sign = makeFacadeSign('EEEI', 0.72, 0.15, { color: '#1e293b' });
  sign.position.set(
    eastEdge.midX + eastEdge.nx * 0.06,
    floorY + 1.06,
    eastEdge.midZ + eastEdge.nz * 0.06
  );
  sign.rotation.y = eastEdge.faceYaw;
  group.add(sign);

  return group;
}
