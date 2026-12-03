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

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.014) {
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

function addShrubCluster(parts, x, y, z, r = 0.12, seed = 0) {
  const g = new THREE.DodecahedronGeometry(r, 0);
  g.scale(1.18, 0.82, 1.08);
  g.rotateY(seed * 0.9);
  g.translate(x, y, z);
  parts.add(seed % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
}

/**
 * 1:1 low-poly landmark for UP Alumni Engineers Centennial Hall (AECH, osm-way-28756784).
 * 4-storey cream & salmon-terracotta engineering/library building with cantilevered
 * east arrival canopy, monumental tiled steps, UP seal tower, wrap-around south
 * balcony bands, covered NE walkway, and Learning Commons retaining wall.
 */
export function buildAECH(b) {
  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.88, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.84, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xc47e67, roughness: 0.86, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x787e84, roughness: 0.88, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x223342, roughness: 0.28, metalness: 0.25, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.65, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.92, flatShading: true }),
    stepTile: new THREE.MeshStandardMaterial({ color: 0xc88968, roughness: 0.82, flatShading: true }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.42, metalness: 0.48, flatShading: true }),
    railBrown: new THREE.MeshStandardMaterial({ color: 0x6b5644, roughness: 0.72, flatShading: true }),
    canopyRust: new THREE.MeshStandardMaterial({ color: 0x6e473b, roughness: 0.80, flatShading: true }),
    goldTrim: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.45, metalness: 0.35, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.08;
  const subBotY = minY - 0.65;
  const wallH = 1.38; // 4 storeys (~0.345/floor)
  const floorH = wallH / 4;

  // Base 4-storey OSM footprint massing with terracotta vertical piers & recessed ribbon glazing
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 4,
    bayTarget: 0.72,
    windowStyle: 'ribbon',
    plinthMat: 'concreteCream',
    wallMat: 'concreteCream',
    glassMat: 'glassSlate',
    pilasterMat: 'terracotta',
    mullionMat: 'mullionDark',
    spandrelMat: 'concreteCream',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.075
  });

  // Roof parapet cap & central rooftop mechanical penthouse
  parts.add('concreteCream', makeExtrudedRingGeo(b.outer, b.holes, floorY + wallH + 0.06, floorY + wallH + 0.14));
  parts.addBox('concreteCream', 1.15, 0.22, 1.35, b.cx - 0.18, floorY + wallH + 0.20, b.cz - 0.15, 0, -0.35, 0);
  parts.addBox('roofDeck', 1.20, 0.05, 1.40, b.cx - 0.18, floorY + wallH + 0.32, b.cz - 0.15, 0, -0.35, 0);

  // South & South-East wing: bold projecting cream balcony bands + terracotta corner piers
  const ring = cleanRingCCW(b.outer);
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);

    // South wing edges (z > 60.5) get deeper projecting cream balcony ledges
    if (midZ > 60.5 && len > 0.85) {
      for (let fl = 1; fl <= 4; fl++) {
        const by = floorY + fl * floorH;
        parts.addBox('concreteCream', len + 0.08, 0.105, 0.11, midX + nx * 0.055, by, midZ + nz * 0.055, 0, rotY, 0);
      }
    }

    // Stepped NE wing terracotta piers (z < 59.0, east-facing)
    if (midZ < 59.0 && nx > 0.7) {
      parts.addBox('terracotta', len * 0.82, wallH + 0.06, 0.08, midX + nx * 0.03, floorY + wallH * 0.5, midZ + nz * 0.03, 0, rotY, 0);
      for (let fl = 0; fl < 4; fl++) {
        parts.addBox('glassSlate', len * 0.46, 0.09, 0.09, midX + nx * 0.04, floorY + fl * floorH + 0.20, midZ + nz * 0.04, 0, rotY, 0);
      }
    }
  }

  // Prominent terracotta SE corner core (at [2.57, 61.32] and [1.53, 62.87])
  parts.addGroundedBox('terracotta', 0.36, floorY - 0.04, floorY + wallH + 0.16, 0.36, 2.48, 61.32, 0.58);
  parts.addGroundedBox('terracotta', 0.34, floorY - 0.04, floorY + wallH + 0.16, 0.34, 1.53, 62.78, 0.58);

  // South-East retaining wall + brown 3-bar railing + Learning Commons sign
  const seEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0.83, 0.56);
  let libSignPos = null;
  if (seEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw, len } = seEdge;
    const rwX = midX + nx * 0.32;
    const rwZ = midZ + nz * 0.32;
    const rwY = getElevation(rwX, rwZ);
    const rwTop = Math.max(rwY + 0.24, floorY - 0.12);
    parts.addGroundedBox('concreteCream', len * 0.92, subBotY, rwTop, 0.10, rwX, rwZ, rotY);
    for (const barOff of [0.07, 0.13, 0.19]) {
      parts.addBox('railBrown', len * 0.90, 0.016, 0.016, rwX, rwTop + barOff, rwZ, 0, rotY, 0);
    }
    for (let p = -2; p <= 2; p++) {
      const px = rwX + tx * (p * len * 0.21);
      const pz = rwZ + tz * (p * len * 0.21);
      parts.addGroundedBox('railBrown', 0.018, rwTop, rwTop + 0.20, 0.018, px, pz, rotY);
    }
    libSignPos = {
      x: rwX + nx * 0.06,
      y: rwTop - 0.10,
      z: rwZ + nz * 0.06,
      yaw: faceYaw
    };
  }

  // East Main Entrance: cantilevered canopy, UP seal tower, monumental stairs, terrace & covered walkway
  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0.93, -0.37);
  let mainSignPos = null;
  if (frontEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;
    const terraceX = midX + nx * 0.82;
    const terraceZ = midZ + nz * 0.82;
    const terraceY = Math.max(getElevation(terraceX, terraceZ) + 0.10, floorY - 0.24);

    // Cantilevered entrance canopy with dark soffit and side cheeks
    const canX = midX + nx * 0.44;
    const canZ = midZ + nz * 0.44;
    const canY = floorY + 0.56;
    parts.addBox('concreteWhite', 1.42, 0.11, 0.86, canX, canY, canZ, 0, rotY, 0);
    parts.addBox('interiorDark', 1.34, 0.03, 0.80, canX, canY - 0.06, canZ, 0, rotY, 0);
    for (const side of [-0.66, 0.66]) {
      parts.addGroundedBox('concreteWhite', 0.08, floorY - 0.04, canY, 0.22, midX + tx * side + nx * 0.16, midZ + tz * side + nz * 0.16, rotY);
    }
    // Recessed 4-bay dark glass lobby doors & curtain glazing above canopy
    parts.addBox('interiorDark', 1.24, 0.34, 0.05, midX + nx * 0.03, floorY + 0.18, midZ + nz * 0.03, 0, rotY, 0);
    parts.addBox('glassSlate', 1.18, 0.30, 0.06, midX + nx * 0.04, floorY + 0.18, midZ + nz * 0.04, 0, rotY, 0);
    parts.addBox('glassSlate', 1.36, 0.54, 0.05, midX + nx * 0.04, canY + 0.34, midZ + nz * 0.04, 0, rotY, 0);

    // Monumental terracotta-tiled entrance stairs + stainless handrails
    const stepCount = 6;
    for (let s = 0; s < stepCount; s++) {
      const t = s / stepCount;
      const sy = floorY - t * (floorY - terraceY);
      const sx = midX + nx * (0.14 + s * 0.095);
      const sz = midZ + nz * (0.14 + s * 0.095);
      parts.addGroundedBox('stepTile', 1.26, subBotY, sy, 0.12, sx, sz, rotY);
    }
    for (const hs of [-0.58, 0, 0.58]) {
      addAngledRail(
        parts, 'metalLight',
        midX + tx * hs + nx * 0.14, floorY + 0.12, midZ + tz * hs + nz * 0.14,
        midX + tx * hs + nx * 0.68, terraceY + 0.12, midZ + tz * hs + nz * 0.68
      );
    }

    // Raised front arrival terrace & retaining wall with stainless guardrail
    parts.addGroundedBox('concreteCream', 2.45, subBotY, terraceY, 0.68, terraceX, terraceZ, rotY);
    const railX = midX + nx * 1.12;
    const railZ = midZ + nz * 1.12;
    for (const ryOff of [0.07, 0.14]) {
      parts.addBox('metalLight', 2.35, 0.014, 0.014, railX, terraceY + ryOff, railZ, 0, rotY, 0);
    }
    for (let rp = -3; rp <= 3; rp++) {
      parts.addGroundedBox('metalLight', 0.016, terraceY, terraceY + 0.15, 0.016, railX + tx * (rp * 0.36), railZ + tz * (rp * 0.36), rotY);
    }

    // Foreground hedge row & agave/shrub clusters along terrace base
    for (let h = -3; h <= 3; h++) {
      const hx = midX + nx * 1.24 + tx * (h * 0.34);
      const hz = midZ + nz * 1.24 + tz * (h * 0.34);
      addShrubCluster(parts, hx, getElevation(hx, hz) + 0.08, hz, 0.11, h + 10);
    }

    // North-East UP Seal Tower (to the -t / north side of canopy)
    const towX = midX - tx * 0.96 + nx * 0.06;
    const towZ = midZ - tz * 0.96 + nz * 0.06;
    parts.addGroundedBox('concreteWhite', 0.54, floorY - 0.02, floorY + wallH + 0.12, 0.14, towX, towZ, rotY);
    parts.addBox('glassSlate', 0.22, 0.68, 0.16, towX - tx * 0.08, floorY + 0.84, towZ - tz * 0.08, 0, rotY, 0);
    // Circular UP Seal medallion near top of tower
    const sealCyl = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14);
    sealCyl.rotateX(Math.PI / 2);
    sealCyl.rotateY(faceYaw);
    sealCyl.translate(towX + tx * 0.10 + nx * 0.07, floorY + wallH - 0.16, towZ + tz * 0.10 + nz * 0.07);
    parts.add('goldTrim', sealCyl);

    // Covered NE pedestrian walkway leading from terrace toward Velasquez St footway
    for (let w = 0; w < 3; w++) {
      const wx = midX - tx * (1.25 + w * 0.55) + nx * (0.78 + w * 0.06);
      const wz = midZ - tz * (1.25 + w * 0.55) + nz * (0.78 + w * 0.06);
      const wy = getElevation(wx, wz);
      parts.addBox('canopyRust', 0.58, 0.04, 0.34, wx, wy + 0.34, wz, 0, rotY + 0.18, 0);
      parts.addGroundedBox('railBrown', 0.025, wy - 0.02, wy + 0.33, 0.025, wx - nx * 0.12, wz - nz * 0.12, rotY);
      parts.addGroundedBox('railBrown', 0.025, wy - 0.02, wy + 0.33, 0.025, wx + nx * 0.12, wz + nz * 0.12, rotY);
    }

    mainSignPos = {
      x: canX + nx * 0.445,
      y: canY + 0.005,
      z: canZ + nz * 0.445,
      yaw: faceYaw
    };
  }

  const group = parts.buildGroup('Landmark_AECH', mats);
  if (mainSignPos) {
    const sign = makeFacadeSign('UP ALUMNI ENGINEERS\nCENTENNIAL HALL', 1.28, 0.14, {
      color: '#e6c255',
      fontWeight: 'bold'
    });
    sign.position.set(mainSignPos.x, mainSignPos.y, mainSignPos.z);
    sign.rotation.y = mainSignPos.yaw;
    group.add(sign);
  }
  if (libSignPos) {
    const libSign = makeFacadeSign('COLLEGE OF ENGINEERING LIBRARY\nLEARNING COMMONS', 0.92, 0.11, {
      color: '#34383d',
      fontWeight: 'bold'
    });
    libSign.position.set(libSignPos.x, libSignPos.y, libSignPos.z);
    libSign.rotation.y = libSignPos.yaw;
    group.add(libSign);
  }
  return group;
}
