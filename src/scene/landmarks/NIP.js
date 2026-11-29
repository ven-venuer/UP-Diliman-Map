import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.14, maxR = 0.22) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const bucket = idx % 2 === 0 ? 'shrubDark' : 'shrubBright';
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.15, 0.85, 1.05);
    g.rotateY(idx * 0.9);
    g.translate(x, y, z);
    parts.add(bucket, g);
  });
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.018) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.05) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 6);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  cyl.applyQuaternion(quat);
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * Tapered flat-shaded grassy embankment prism oriented along a facade edge (`rotY`).
 * Bounds in local coords before rotY: +x = +t, -z = +n (toward road), +z = -n (toward building).
 */
function addSlopedBermPrism(parts, cx, cz, rotY, topRect, botRect, botY, topY) {
  const [tx0, tx1, tz0, tz1] = topRect;
  const [bx0, bx1, bz0, bz1] = botRect;
  const v = [
    [bx0, botY, bz0], [bx1, botY, bz0], [bx1, botY, bz1], [bx0, botY, bz1],
    [tx0, topY, tz0], [tx1, topY, tz0], [tx1, topY, tz1], [tx0, topY, tz1]
  ];
  const tris = [
    [4, 6, 5], [4, 7, 6], // top (+y)
    [0, 5, 1], [0, 4, 5], // front slope (-z = toward street)
    [1, 6, 2], [1, 5, 6], // +x flank
    [2, 7, 3], [2, 6, 7], // rear (+z = against building)
    [3, 4, 0], [3, 7, 4]  // -x flank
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
  geo.rotateY(rotY);
  geo.translate(cx, 0, cz);
  parts.add('grassSlope', geo);
}

/**
 * 1:1 Precinct Remodel for UP Diliman National Institute of Physics (NIP).
 * Modeled from media_1795914541269_8f04ebe8.jpg over NIP's exact 44-vertex OSM polygon:
 * - Warm sunlit precast beige-concrete panels, hollow open vaulted breezeway with freestanding columns & back glass doors
 * - Flush 2nd-floor cantilevered dark-bronze mullioned observatory bay over an open ground-floor colonnade + East wing bays
 * - Central sea-green skylight monitor, raised grassy embankment berm, two-flight entry stairs with tubular steel handrails,
 *   brick upper plaza + medallion, twin ash-stone retaining walls, shrub clusters, left mesh banner frame, right gold NIP signage,
 *   concrete roadside sidewalk, and alternating yellow-black curb.
 */
export function buildNIP(b) {
  const mats = {
    precastWall: new THREE.MeshStandardMaterial({ color: 0xd4cab8, roughness: 0.86, flatShading: true }),
    precastLight: new THREE.MeshStandardMaterial({ color: 0xe3dac8, roughness: 0.82, flatShading: true }),
    precastTrim: new THREE.MeshStandardMaterial({ color: 0xc2b7a3, roughness: 0.88, flatShading: true }),
    panelJoint: new THREE.MeshStandardMaterial({ color: 0x857c6f, roughness: 0.92, flatShading: true }),
    ashStone: new THREE.MeshStandardMaterial({ color: 0x7b827a, roughness: 0.92, flatShading: true }),
    ashStoneCap: new THREE.MeshStandardMaterial({ color: 0x979e95, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x9b9488, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x3b7a5e, roughness: 0.78, flatShading: true }),
    paverBrick: new THREE.MeshStandardMaterial({ color: 0xa65c4a, roughness: 0.90, flatShading: true }),
    paverLight: new THREE.MeshStandardMaterial({ color: 0xd2cdc2, roughness: 0.90, flatShading: true }),
    grassSlope: new THREE.MeshStandardMaterial({ color: 0x5d8c45, roughness: 0.92, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.88, flatShading: true }),
    sidewalkGrey: new THREE.MeshStandardMaterial({ color: 0xcbc8c0, roughness: 0.90, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.45, metalness: 0.45, flatShading: true }),
    glassBronze: new THREE.MeshStandardMaterial({ color: 0x2f2820, roughness: 0.25, metalness: 0.30, flatShading: true }),
    mullionBronze: new THREE.MeshStandardMaterial({ color: 0x5c5145, roughness: 0.65, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x243442, roughness: 0.28, metalness: 0.25, flatShading: true }),
    interiorWarm: new THREE.MeshStandardMaterial({ color: 0x9b8f7c, roughness: 0.88, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  // Raise NIP slightly onto its historical elevated campus embankment terrace above the service road
  const floorY = maxY + 0.34;
  const subBotY = minY - 0.65;
  const wallH = 1.92;

  // Solid warm precast beige-concrete exterior walls with panel reveal seams over exact 44-vertex OSM polygon
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 3,
    bayTarget: 0.95,
    windowStyle: 'panel',
    plinthMat: 'precastTrim',
    wallMat: 'precastWall',
    seamMat: 'panelJoint',
    spandrelMat: 'precastLight',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.06
  });

  // Rooftop mechanical core + sea-green pitched skylight monitor visible behind vaulted arch
  parts.addBox('precastLight', 2.4, 0.38, 1.8, b.cx - 0.5, floorY + wallH + 0.24, b.cz - 0.2);
  parts.addBox('roofDeck', 2.46, 0.06, 1.86, b.cx - 0.5, floorY + wallH + 0.46, b.cz - 0.2);
  parts.addPedimentGable('roofGreen', 1.45, 0.30, 1.25, b.cx + 0.4, floorY + wallH + 0.08, b.cz - 0.6, 'z');

  // Detailed side-wing window bays on East courtyard flank (`edges 14 & 19`) per media_1795914541269_8f04ebe8.jpg
  const ring = cleanRingCCW(b.outer);
  for (const wingIdx of [14, 19]) {
    const [ax, az] = ring[wingIdx];
    const [bx, bz] = ring[(wingIdx + 1) % ring.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 1.2) continue;
    const nx = dz / len, nz = -dx / len, tx = dx / len, tz = dz / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const bays = Math.max(2, Math.floor(len / 0.52));
    for (let k = 0; k < bays; k++) {
      const u = (-0.5 + (k + 0.5) / bays) * (len * 0.84);
      // 2nd floor recessed punched windows + sills
      parts.addBox('glassBronze', 0.26, 0.30, 0.05, mx + tx * u + nx * 0.02, floorY + 1.24, mz + tz * u + nz * 0.02, 0, rotY, 0);
      parts.addBox('precastTrim', 0.30, 0.04, 0.07, mx + tx * u + nx * 0.03, floorY + 1.07, mz + tz * u + nz * 0.03, 0, rotY, 0);
      // Ground-floor recessed colonnade strip + slender concrete pier dividers
      parts.addBox('interiorDark', 0.34, 0.42, 0.04, mx + tx * u + nx * 0.015, floorY + 0.32, mz + tz * u + nz * 0.015, 0, rotY, 0);
      parts.addBox('glassSlate', 0.28, 0.28, 0.05, mx + tx * u + nx * 0.02, floorY + 0.30, mz + tz * u + nz * 0.02, 0, rotY, 0);
    }
  }

  // Select true central North courtyard wall (`edge 11`)
  let frontEdge = null;
  let bestLen = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 2.2) continue;
    const nx = dz / len, nz = -dx / len;
    if (nz < -0.7 && len > bestLen) {
      bestLen = len;
      frontEdge = {
        midX: (ax + bx) * 0.5,
        midZ: (az + bz) * 0.5,
        len,
        nx,
        nz,
        tx: dx / len,
        tz: dz / len,
        rotY: -Math.atan2(dz, dx),
        faceYaw: Math.atan2(nx, nz)
      };
    }
  }

  let signPlacement = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;
    const archMidX = midX - tx * 0.65;
    const archMidZ = midZ - tz * 0.65;
    const archCenterX = archMidX + nx * 0.38;
    const archCenterZ = archMidZ + nz * 0.38;

    // 1. Hollow Semicircular Barrel-Vaulted Entrance Canopy (true open curved band, no solid flat plug)
    const archShape = new THREE.Shape();
    archShape.absarc(0, 0, 0.64, 0, Math.PI, false);
    archShape.absarc(0, 0, 0.50, Math.PI, 0, true);
    archShape.closePath();
    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.92, bevelEnabled: false, curveSegments: 14 });
    archGeo.translate(0, 0, -0.46);
    archGeo.rotateY(faceYaw);
    archGeo.translate(archCenterX, floorY + 0.94, archCenterZ);
    parts.add('precastLight', archGeo);

    // Sunlit open breezeway interior wall & framed double glass entry doors behind hollow canopy
    parts.addBox('interiorWarm', 1.18, 0.92, 0.08, archMidX + nx * 0.03, floorY + 0.46, archMidZ + nz * 0.03, 0, rotY, 0);
    parts.addBox('glassSlate', 0.82, 0.56, 0.09, archMidX + nx * 0.05, floorY + 0.32, archMidZ + nz * 0.05, 0, rotY, 0);
    for (const dm of [-0.20, 0, 0.20]) {
      parts.addBox('mullionBronze', 0.03, 0.58, 0.10, archMidX + tx * dm + nx * 0.06, floorY + 0.32, archMidZ + tz * dm + nz * 0.06, 0, rotY, 0);
    }
    // Vault side tie beams + 4 freestanding portico columns (front & rear pairs)
    for (const s of [-0.56, 0.56]) {
      parts.addBox('precastTrim', 0.14, 0.12, 0.96, archCenterX + tx * s, floorY + 0.92, archCenterZ + tz * s, 0, rotY, 0);
      for (const depthOff of [-0.28, 0.32]) {
        parts.addGroundedBox(
          'precastWall',
          0.14,
          floorY - 0.06,
          floorY + 0.92,
          0.14,
          archCenterX + tx * s + nx * depthOff,
          archCenterZ + tz * s + nz * depthOff,
          rotY
        );
      }
    }

    // 2. Left (`+t`) Cantilevered 2nd-Floor Dark-Bronze Mullioned Observatory Bay over Open Colonnade
    const obsX = midX + tx * 0.56 + nx * 0.16;
    const obsZ = midZ + tz * 0.56 + nz * 0.16;
    parts.addBox('glassBronze', 1.62, 0.60, 0.32, obsX, floorY + 1.06, obsZ, 0, rotY, 0);
    parts.addBox('precastLight', 1.68, 0.14, 0.38, obsX, floorY + 1.44, obsZ, 0, rotY, 0);
    parts.addBox('precastTrim', 1.66, 0.06, 0.36, obsX, floorY + 0.74, obsZ, 0, rotY, 0);
    // 5 vertical bronze mullions + horizontal transom bar + exterior handrail bar
    for (const mOff of [-0.64, -0.32, 0, 0.32, 0.64]) {
      parts.addBox('mullionBronze', 0.03, 0.60, 0.35, obsX + tx * mOff, floorY + 1.06, obsZ + tz * mOff, 0, rotY, 0);
    }
    parts.addBox('mullionBronze', 1.64, 0.03, 0.34, obsX, floorY + 1.06, obsZ, 0, rotY, 0);
    parts.addBox('steelRail', 1.64, 0.025, 0.025, obsX + nx * 0.18, floorY + 0.82, obsZ + nz * 0.18, 0, rotY, 0);
    // Open ground-floor colonnade underneath observatory bay: warm recessed interior + glass strip + 3 slender piers
    parts.addBox('interiorWarm', 1.54, 0.66, 0.06, midX + tx * 0.56 + nx * 0.02, floorY + 0.35, midZ + tz * 0.56 + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', 1.42, 0.36, 0.08, midX + tx * 0.56 + nx * 0.03, floorY + 0.30, midZ + tz * 0.56 + nz * 0.03, 0, rotY, 0);
    for (const colOff of [0.05, 0.56, 1.08]) {
      parts.addGroundedBox('precastWall', 0.10, floorY - 0.04, floorY + 0.74, 0.10, midX + tx * colOff + nx * 0.24, midZ + tz * colOff + nz * 0.24, rotY);
    }

    // 3. Right (`-t`) Transition Wall Punched Windows (`2` stacked square openings beside curved drum)
    for (const wy of [floorY + 0.56, floorY + 1.18]) {
      parts.addBox('precastTrim', 0.28, 0.30, 0.04, archMidX - tx * 1.15 + nx * 0.02, wy, archMidZ - tz * 1.15 + nz * 0.02, 0, rotY, 0);
      parts.addBox('interiorDark', 0.22, 0.24, 0.05, archMidX - tx * 1.15 + nx * 0.025, wy, archMidZ - tz * 1.15 + nz * 0.025, 0, rotY, 0);
    }

    // 4. Two-Flight Entry Sequence + Raised Grassy Embankment Berm (`media_1795914541269_8f04ebe8.jpg`)
    const upperPlazaY = maxY + 0.22;
    const roadY = getElevation(archMidX + nx * 3.9, archMidZ + nz * 3.9);

    // Upper 6-step archway stairs with twin silver handrails
    const upStairN = 6;
    for (let i = 0; i < upStairN; i++) {
      const dist = 0.20 + i * 0.13;
      const sy = floorY - (i / upStairN) * (floorY - upperPlazaY);
      parts.addGroundedBox('paverLight', 1.08, subBotY, sy, 0.15, archMidX + nx * dist, archMidZ + nz * dist, rotY);
    }
    for (const rs of [-0.52, 0.52]) {
      addAngledRail(
        parts, 'steelRail',
        archMidX + tx * rs + nx * 0.18, floorY + 0.20, archMidZ + tz * rs + nz * 0.18,
        archMidX + tx * rs + nx * 0.92, upperPlazaY + 0.18, archMidZ + tz * rs + nz * 0.92
      );
    }

    // Upper Brick-Tiled Courtyard Walkway + Circular Paving Medallion (`dist 0.95..2.45`)
    parts.addGroundedBox('paverBrick', 1.18, subBotY, upperPlazaY, 1.55, archMidX + nx * 1.70, archMidZ + nz * 1.70, rotY);
    const medX = archMidX + nx * 1.65;
    const medZ = archMidZ + nz * 1.65;
    parts.addCylinder('paverLight', 0.95, 0.98, 0.04, 16, medX, upperPlazaY + 0.01, medZ);
    parts.addCylinder('paverBrick', 0.56, 0.56, 0.05, 16, medX, upperPlazaY + 0.015, medZ);

    // Sloped faceted grassy embankments behind & flanking both ash-stone retaining walls (zero blocky cubes)
    const bermBotY = Math.min(roadY - 0.15, minY - 0.28);
    addSlopedBermPrism(
      parts,
      archMidX,
      archMidZ,
      rotY,
      [0.60, 2.25, -2.82, -0.25],
      [0.58, 3.32, -3.72, -0.15],
      bermBotY,
      upperPlazaY - 0.02
    );
    addSlopedBermPrism(
      parts,
      archMidX,
      archMidZ,
      rotY,
      [-2.25, -0.60, -2.82, -0.25],
      [-3.32, -0.58, -3.72, -0.15],
      bermBotY,
      upperPlazaY - 0.02
    );

    // Lower 8-Step Staircase descending from upper brick plaza to roadside sidewalk (`dist 2.45..3.55`)
    const lowStairN = 8;
    for (let i = 0; i < lowStairN; i++) {
      const dist = 2.45 + i * 0.145;
      const sy = upperPlazaY - ((i + 0.5) / lowStairN) * (upperPlazaY - (roadY + 0.04));
      parts.addGroundedBox('ashStone', 1.18, subBotY, sy, 0.16, archMidX + nx * dist, archMidZ + nz * dist, rotY);
      parts.addGroundedBox('paverLight', 1.16, sy - 0.02, sy + 0.01, 0.15, archMidX + nx * dist, archMidZ + nz * dist, rotY);
    }
    for (const rs of [-0.57, 0.57]) {
      addAngledRail(
        parts, 'steelRail',
        archMidX + tx * rs + nx * 2.40, upperPlazaY + 0.22, archMidZ + tz * rs + nz * 2.40,
        archMidX + tx * rs + nx * 3.55, roadY + 0.22, archMidZ + tz * rs + nz * 3.55
      );
    }

    // 5. Twin Stepped Ash-Stone Retaining Walls (`dist 2.45..3.55`) flanking lower stairs + shrubs + mesh frame
    for (const side of [-1, 1]) {
      const rx = archMidX + tx * (side * 1.48) + nx * 2.95;
      const rz = archMidZ + tz * (side * 1.48) + nz * 2.95;
      const wallTop = upperPlazaY + 0.12;
      parts.addGroundedBox('ashStone', 1.75, subBotY, wallTop, 0.28, rx, rz, rotY);
      parts.addGroundedBox('ashStoneCap', 1.79, wallTop, wallTop + 0.05, 0.32, rx, rz, rotY);
      // Inner cheek return wall framing the lower staircase
      const cX = archMidX + tx * (side * 0.66) + nx * 2.95;
      const cZ = archMidZ + tz * (side * 0.66) + nz * 2.95;
      parts.addGroundedBox('ashStone', 0.18, subBotY, wallTop, 1.05, cX, cZ, rotY);
      parts.addGroundedBox('ashStoneCap', 0.22, wallTop, wallTop + 0.05, 1.09, cX, cZ, rotY);

      // Multi-cluster faceted green foliage draping top edge of each retaining wall
      const shrubPts = [];
      for (let k = -3; k <= 3; k++) {
        shrubPts.push([
          rx + tx * (k * 0.23) + nx * ((k % 2) * 0.06),
          wallTop + 0.16 + ((k * 3) % 2) * 0.05,
          rz + tz * (k * 0.23) + nz * ((k % 2) * 0.06)
        ]);
      }
      addFoliageClusters(parts, shrubPts, 0.13, 0.21);
      // Twin architectural wall sconces on front face of each ash-stone retaining wall (`nip_8k_test/sw_225`)
      for (const sOff of [-0.55, 0.55]) {
        parts.addBox('interiorDark', 0.09, 0.06, 0.05, rx + tx * sOff + nx * 0.16, wallTop - 0.08, rz + tz * sOff + nz * 0.16, 0, rotY, 0);
      }
    }

    // Tall Steel Mesh Banner/Billboard Frame above the LEFT (`+t`) retaining wall (exact match to reference)
    const meshBaseX = archMidX + tx * 1.48 + nx * 2.75;
    const meshBaseZ = archMidZ + tz * 1.48 + nz * 2.75;
    const meshBotY = upperPlazaY + 0.14;
    const meshTopY = meshBotY + 0.72;
    for (const ms of [-0.62, 0.62]) {
      parts.addGroundedBox('steelRail', 0.04, meshBotY, meshTopY, 0.04, meshBaseX + tx * ms, meshBaseZ + tz * ms, rotY);
    }
    for (const hy of [meshBotY + 0.12, meshTopY - 0.02]) {
      parts.addBox('steelRail', 1.28, 0.03, 0.03, meshBaseX, hy, meshBaseZ, 0, rotY, 0);
    }
    for (let gridX = -0.45; gridX <= 0.46; gridX += 0.22) {
      parts.addGroundedBox('steelRail', 0.015, meshBotY + 0.12, meshTopY - 0.02, 0.015, meshBaseX + tx * gridX, meshBaseZ + tz * gridX, rotY);
    }

    // Gold Lettered Signage on RIGHT (`-t`) ash-stone retaining wall
    const signWallX = archMidX - tx * 1.48 + nx * 2.95;
    const signWallZ = archMidZ - tz * 1.48 + nz * 2.95;
    signPlacement = {
      x: signWallX + nx * 0.16,
      y: (upperPlazaY + roadY) * 0.5 + 0.08,
      z: signWallZ + nz * 0.16,
      yaw: faceYaw
    };

    // 6. Flush Concrete Stair Landing Apron connecting lower steps seamlessly into continuous North service road sidewalk/curb
    const landX = archMidX + nx * 3.88;
    const landZ = archMidZ + nz * 3.88;
    const landY = getElevation(landX, landZ);
    parts.addGroundedBox('sidewalkGrey', 1.56, subBotY, landY + 0.095, 0.72, landX, landZ, rotY);
  }

  const group = parts.buildGroup('Landmark_NIP', mats);
  if (signPlacement) {
    const sign = makeFacadeSign('NATIONAL INSTITUTE OF PHYSICS', 1.48, 0.20, {
      color: '#f2d984',
      bgColor: null,
      fontScale: 0.92
    });
    sign.position.set(signPlacement.x, signPlacement.y, signPlacement.z);
    sign.rotation.y = signPlacement.yaw;
    group.add(sign);
  }
  return group;
}
