import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addHippedRoof(parts, minX, maxX, minZ, maxZ, baseY, peakH) {
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const inset = Math.min(hw, hd) * 0.58;
  const rx = Math.max(0.06, hw - inset);
  const rz = Math.max(0.06, hd - inset);

  // 4 sloped trapezoidal/triangular faces as a clean low-poly hipped roof
  const pts = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd],
    [-rx, peakH, -rz], [rx, peakH, -rz], [rx, peakH, rz], [-rx, peakH, rz]
  ];
  const tris = [
    0, 1, 5, 0, 5, 4,
    1, 2, 6, 1, 6, 5,
    2, 3, 7, 2, 7, 6,
    3, 0, 4, 3, 4, 7,
    4, 5, 6, 4, 6, 7
  ];
  const pos = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i++) {
    const p = pts[tris[i]];
    pos[i * 3] = cx + p[0];
    pos[i * 3 + 1] = baseY + p[1];
    pos[i * 3 + 2] = cz + p[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  parts.add('roofTerracotta', geo);
  parts.addBox('roofRidge', rx * 2 + 0.04, 0.035, rz * 2 + 0.04, cx, baseY + peakH, cz);
}

/**
 * 1:1 Low-Poly Landmark for UP Diliman Marine Science Institute (Edgardo D. Gomez Hall).
 * Modeled from 2024 Google Street View refs (03_s_service_h360, 04_sw_service_h90,
 * 06_w_service_h90, 08_nw_service_h90) over its exact 70-vertex OSM polygon + 3 courtyard holes:
 * - 3-level exposed-aggregate precast concrete brutalist wings with recessed dark ribbon glazing,
 *   vertical mullions, projecting eyebrow canopy slabs & rhythmic vertical brise-soleil fins
 * - Ground-level cylindrical concrete columns, recessed utility bays & corrugated roll-up doors
 * - Taller West main entrance tower (Z ~ 34.71..35.44) with recessed portal, steps & circular MSI seal + sign
 * - Projecting stairwell/service cores & terracotta-red hipped roofs over the main wings
 */
export function buildMarineScienceInstitute(b) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xc2bbb0, roughness: 0.90, flatShading: true }),
    concreteSpandrel: new THREE.MeshStandardMaterial({ color: 0xd0c9bd, roughness: 0.86, flatShading: true }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x999286, roughness: 0.92, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x6f757a, roughness: 0.88, flatShading: true }),
    roofTerracotta: new THREE.MeshStandardMaterial({ color: 0x9a4a3e, roughness: 0.80, flatShading: true }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x72332b, roughness: 0.84, flatShading: true }),
    glassTeal: new THREE.MeshStandardMaterial({ color: 0x1e3540, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.58, metalness: 0.38, flatShading: true }),
    rollUpDoor: new THREE.MeshStandardMaterial({ color: 0x7b838c, roughness: 0.65, metalness: 0.35, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.94, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const stories = 3;
  const floorH = 0.34;
  const wallH = stories * floorH; // 1.02 units = 10.2m

  // 1. Grounded plinth & solid recessed core matching exact 2D OSM outer + 3 courtyard holes
  parts.add('concreteDark', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.04));
  parts.add('concreteWall', makeExtrudedRingGeo(b.outer, b.holes, floorY + 0.02, floorY + wallH));
  parts.add('roofDeck', makeExtrudedRingGeo(b.outer, b.holes, floorY + wallH, floorY + wallH + 0.04));

  // 2. Per-edge brutalist facade detailing: ground columns/doors, 2F/3F spandrels, ribbon glass & brise-soleil fins
  const ring = cleanRingCCW(b.outer);
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Identify West main entrance tower face (X ~ 4.40, Z ~ 34.71..35.44)
    const isEntranceTower = midX < 4.50 && midZ > 34.65 && midZ < 35.50 && nx < -0.8;
    // Identify projecting stairwell/service cores (short projecting bays)
    const isCoreWall = len < 0.85 && !isEntranceTower;

    if (isEntranceTower) continue;

    // Ground floor: cylindrical piers + recessed dark bays / corrugated roll-up doors on long edges
    if (!isCoreWall && len >= 0.85) {
      const bays = Math.max(2, Math.round(len / 0.55));
      for (let bIdx = 0; bIdx <= bays; bIdx++) {
        const t = bIdx / bays;
        parts.addCylinder(
          'concreteWall',
          0.026,
          0.028,
          floorH - 0.02,
          8,
          ax + dx * t + nx * 0.028,
          floorY + floorH * 0.5,
          az + dz * t + nz * 0.028
        );
      }
      // South-west / south facing ground bays get corrugated roll-up doors (per 03_s_service_h360)
      const isSouthRollup = nz > 0.7 && midZ > 41.5;
      const groundMat = isSouthRollup ? 'rollUpDoor' : 'interiorDark';
      parts.addBox(
        groundMat,
        Math.max(0.2, len - 0.14),
        floorH * 0.74,
        0.022,
        midX + nx * 0.012,
        floorY + floorH * 0.40,
        midZ + nz * 0.012,
        0,
        rotY,
        0
      );
    }

    // Horizontal projecting canopy slabs + vertical brise-soleil fins at 2F (fl=1), 3F (fl=2), and Roof (fl=3)
    const finCount = Math.max(2, Math.floor(len / 0.14));
    for (let fl = 1; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      const protrude = fl === stories ? 0.052 : 0.048;
      parts.addBox(
        'concreteSpandrel',
        len + 0.04,
        0.036,
        protrude * 2.1,
        midX + nx * protrude,
        sy - 0.018,
        midZ + nz * protrude,
        0,
        rotY,
        0
      );

      // Rhythmic vertical concrete fins sitting on top of the projecting eyebrow slab
      if (!isCoreWall && len >= 0.60) {
        for (let f = 0; f < finCount; f++) {
          const ft = (f + 0.5) / finCount;
          parts.addBox(
            'concreteDark',
            0.018,
            0.062,
            0.068,
            ax + dx * ft + nx * (protrude + 0.008),
            sy + 0.030,
            az + dz * ft + nz * (protrude + 0.008),
            0,
            rotY,
            0
          );
        }
      }
    }

    // 2F & 3F recessed ribbon windows + precast concrete spandrel panels
    if (!isCoreWall && len >= 0.70) {
      const mullCount = Math.max(2, Math.round(len / 0.22));
      for (let fl = 1; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        // Precast concrete spandrel panel (lower half of story)
        parts.addBox(
          'concreteSpandrel',
          len + 0.02,
          floorH * 0.46,
          0.028,
          midX + nx * 0.018,
          sy + floorH * 0.23,
          midZ + nz * 0.018,
          0,
          rotY,
          0
        );
        // Dark-tinted ribbon glazing (upper half of story)
        parts.addBox(
          'glassTeal',
          Math.max(0.18, len - 0.10),
          floorH * 0.40,
          0.020,
          midX + nx * 0.010,
          sy + floorH * 0.70,
          midZ + nz * 0.010,
          0,
          rotY,
          0
        );
        // Vertical window mullions
        for (let m = 1; m < mullCount; m++) {
          const mt = m / mullCount;
          parts.addBox(
            'mullionDark',
            0.018,
            floorH * 0.41,
            0.026,
            ax + dx * mt + nx * 0.014,
            sy + floorH * 0.70,
            az + dz * mt + nz * 0.014,
            0,
            rotY,
            0
          );
        }
      }
    }
  }

  // 3. Taller West Main Entrance Tower / Portico (X: 4.39..4.77, Z: 34.71..35.44)
  const towerTopY = floorY + wallH + 0.28;
  parts.addGroundedBox('concreteSpandrel', 0.42, floorY + 0.02, towerTopY, 0.76, 4.58, 35.075);
  parts.addBox('concreteDark', 0.46, 0.045, 0.80, 4.58, towerTopY + 0.022, 35.075);
  // Deep recessed entrance opening & glass lobby doors facing West (-X)
  parts.addBox('interiorDark', 0.06, 0.56, 0.52, 4.37, floorY + 0.28, 35.075);
  parts.addBox('glassTeal', 0.04, 0.42, 0.44, 4.355, floorY + 0.22, 35.075);
  for (const dz of [-0.14, 0, 0.14]) {
    parts.addBox('mullionDark', 0.05, 0.43, 0.018, 4.35, floorY + 0.22, 35.075 + dz);
  }
  // Compact entry steps & paved apron clearing West service road (X ~ 4.02)
  const apronY = getElevation(4.32, 35.075);
  parts.addGroundedBox('concreteDark', 0.14, subBotY, Math.max(apronY + 0.02, floorY - 0.02), 0.72, 4.32, 35.075);
  parts.addGroundedBox('concreteSpandrel', 0.08, subBotY, floorY + 0.01, 0.62, 4.36, 35.075);

  // 4. Terracotta-Red Hipped Roofs over the main building wings (inset from courtyards & tower)
  const roofBaseY = floorY + wallH + 0.04;
  addHippedRoof(parts, 4.96, 8.42, 32.08, 32.78, roofBaseY, 0.22);
  addHippedRoof(parts, 4.84, 8.50, 34.34, 35.60, roofBaseY, 0.24);
  addHippedRoof(parts, 4.65, 8.54, 36.22, 37.34, roofBaseY, 0.24);
  addHippedRoof(parts, 4.65, 8.46, 37.92, 41.58, roofBaseY, 0.26);

  // 5. Framing planter shrubs along West facade (clear of service road)
  const shrubCoords = [
    [4.46, getElevation(4.46, 34.35) + 0.06, 34.35],
    [4.46, getElevation(4.46, 35.80) + 0.06, 35.80],
    [4.42, getElevation(4.42, 39.40) + 0.07, 39.40],
    [4.42, getElevation(4.42, 40.15) + 0.07, 40.15]
  ];
  shrubCoords.forEach(([sx, sy, sz], idx) => {
    const g = new THREE.DodecahedronGeometry(0.11 + (idx % 2) * 0.03, 0);
    g.scale(1.15, 0.85, 1.05);
    g.translate(sx, sy, sz);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });

  const group = parts.buildGroup('MarineScienceInstitute', mats);

  // 6. Main Entrance Tower Sign + Circular MSI Seal facing West (-X)
  const signMesh = makeFacadeSign('THE MARINE SCIENCE INSTITUTE', 0.68, 0.26, {
    color: '#1b2027',
    sealColor: '#1e3a8a',
    sealRing: '#d0c9bd',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    fontWeight: '800',
    fontScale: 0.92
  });
  signMesh.position.set(4.365, towerTopY - 0.16, 35.075);
  signMesh.rotation.y = -Math.PI / 2;
  group.add(signMesh);

  return group;
}
