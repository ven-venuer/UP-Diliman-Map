import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

function offsetRing(ring, dist) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = ring[(i - 1 + n) % n];
    const [cx, cz] = ring[i];
    const [nx, nz] = ring[(i + 1) % n];
    const d1x = cx - px, d1z = cz - pz, l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx, d2z = nz - cz, l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = d1z / l1, n1z = -d1x / l1;
    const n2x = d2z / l2, n2z = -d2x / l2;
    let bx = n1x + n2x, bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl; bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addHalfCylinder(parts, bucket, radius, length, segs, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(radius, radius, length, segs, 1, false, 0, Math.PI);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  parts.add(bucket, g);
}

function addStairFlight(parts, matStep, matRail, x0, z0, x1, z1, yBot, yTop, width, steps = 7) {
  const dx = x1 - x0, dz = z1 - z0;
  const run = Math.hypot(dx, dz) || 1;
  const rotY = -Math.atan2(dz, dx) + Math.PI * 0.5;
  const stepD = run / steps;
  const stepH = (yTop - yBot) / steps;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const syTop = yBot + (i + 1) * stepH;
    const syBot = yBot - 0.08;
    parts.addBox(matStep, width, syTop - syBot, stepD + 0.02, x0 + dx * t, (syTop + syBot) * 0.5, z0 + dz * t, 0, rotY, 0);
  }
  if (matRail) {
    const nx = -dz / run, nz = dx / run;
    const pitch = Math.atan2(yTop - yBot, run);
    const railLen = Math.hypot(run, yTop - yBot);
    const midY = (yBot + yTop) * 0.5 + 0.055;
    for (const s of [-1, 1]) {
      const rx = (x0 + x1) * 0.5 + nx * (width * 0.5 + 0.02) * s;
      const rz = (z0 + z1) * 0.5 + nz * (width * 0.5 + 0.02) * s;
      parts.addBox(matRail, 0.028, 0.11, railLen, rx, midY, rz, -pitch, rotY, 0);
    }
  }
}

function addLunetteArch(parts, cx, baseY, z, radius, faceSignZ) {
  // Glazed semicircle backing
  const glassGeo = new THREE.CircleGeometry(radius - 0.03, 18, 0, Math.PI);
  if (faceSignZ < 0) glassGeo.rotateY(Math.PI);
  glassGeo.translate(cx, baseY, z);
  parts.add('glassBlue', glassGeo);

  // Outer cream arch rim
  const rimShape = new THREE.Shape();
  rimShape.absarc(0, 0, radius + 0.055, 0, Math.PI, false);
  rimShape.absarc(0, 0, radius - 0.04, Math.PI, 0, true);
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.07, bevelEnabled: false, curveSegments: 16 });
  rimGeo.translate(cx, baseY, z - 0.035);
  parts.add('wallCream', rimGeo);

  // Inner concentric mullion arc
  for (const rFrac of [0.42, 0.72]) {
    const r = radius * rFrac;
    const arcShape = new THREE.Shape();
    arcShape.absarc(0, 0, r + 0.012, 0, Math.PI, false);
    arcShape.absarc(0, 0, Math.max(0.02, r - 0.012), Math.PI, 0, true);
    const arcGeo = new THREE.ExtrudeGeometry(arcShape, { depth: 0.024, bevelEnabled: false, curveSegments: 14 });
    arcGeo.translate(cx, baseY, z + faceSignZ * 0.008 - 0.012);
    parts.add('frameWhite', arcGeo);
  }

  // Radial sunburst spokes
  for (let i = 1; i < 8; i++) {
    const ang = (i / 8) * Math.PI;
    const spokeLen = radius - 0.04;
    const sx = cx + Math.cos(ang) * (spokeLen * 0.5);
    const sy = baseY + Math.sin(ang) * (spokeLen * 0.5);
    parts.addBox('frameWhite', spokeLen, 0.018, 0.024, sx, sy, z + faceSignZ * 0.008, 0, 0, ang);
  }
}

/**
 * Bespoke 1:1 low-poly model of Ang Bahay ng Alumni (osm-way-27835934).
 */
export function buildBahayNgAlumni(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const spanX = maxX - minX; // ~3.82 (38.2m)
  const spanZ = maxZ - minZ; // ~6.04 (60.4m)

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const southDem = getElevation(cx, maxZ + 0.8);
  const podiumY = Math.max(maxY + 0.04, southDem + 0.14);

  const fasciaBotY = podiumY + 0.52;
  const wallTopY = podiumY + 0.78;
  const parapetTopY = wallTopY + 0.11;

  const parts = new PartCollector();

  // 1. Grounded terracotta/brick podium on exact OSM footprint + coping
  parts.add('brickRed', makeExtrudedRingGeo(outer, holes, subBotY, podiumY));
  parts.add('concreteTrim', makeExtrudedRingGeo(offsetRing(outer, 0.03), holes, podiumY - 0.02, podiumY + 0.025));

  // 2. Inset main 2-level core (creates deep recessed galleries on E/W & portico on S)
  const coreRing = offsetRing(outer, -0.22);
  parts.add('wallCream', makeExtrudedRingGeo(coreRing, holes, podiumY, fasciaBotY));

  // 3. Broad cantilevered cream concrete fascia/entablature & flat roof deck
  const fasciaRing = offsetRing(outer, 0.08);
  parts.add('eaveDark', makeExtrudedRingGeo(fasciaRing, holes, fasciaBotY - 0.015, fasciaBotY + 0.015));
  parts.add('wallCream', makeExtrudedRingGeo(fasciaRing, holes, fasciaBotY + 0.015, wallTopY));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, wallTopY, wallTopY + 0.045));

  // Low perimeter parapet
  const parapetInner = offsetRing(outer, -0.09);
  parts.add('wallCream', makeExtrudedRingGeo(fasciaRing, [parapetInner], wallTopY, parapetTopY));

  // 4. South Main Entrance Facade (z = maxZ, facing +Z Magsaysay Ave)
  const southZ = maxZ;
  // Grand central staircase
  addStairFlight(parts, 'concreteTrim', 'frameDark', cx, southZ + 0.76, cx, southZ + 0.02, southDem - 0.04, podiumY, 1.42, 8);

  // Flanking terraced red-brick planters & wing walls
  for (const sx of [-1, 1]) {
    const px = cx + sx * 1.12;
    parts.addGroundedBox('brickRed', 0.78, subBotY, podiumY + 0.03, 0.62, px, southZ + 0.30);
    parts.addBox('concreteTrim', 0.82, 0.03, 0.66, px, podiumY + 0.045, southZ + 0.30);
    const wx = cx + sx * 1.72;
    parts.addGroundedBox('brickRed', 0.44, subBotY, podiumY - 0.02, 0.48, wx, southZ + 0.22);
    parts.addBox('concreteTrim', 0.48, 0.028, 0.52, wx, podiumY - 0.005, southZ + 0.22);
  }

  // Recessed South portico (brick back wall, ceiling soffit, 3 round columns, arched glass doors)
  const porticoW = 2.04;
  const porticoBackZ = southZ - 0.42;
  parts.addBox('brickRed', porticoW, fasciaBotY - podiumY, 0.08, cx, (podiumY + fasciaBotY) * 0.5, porticoBackZ);
  parts.addBox('brickRed', porticoW, 0.05, 0.48, cx, fasciaBotY - 0.02, southZ - 0.20);
  // Left & right solid cream wing walls framing the portico
  parts.addBox('wallCream', 0.88, fasciaBotY - podiumY, 0.46, minX + 0.44, (podiumY + fasciaBotY) * 0.5, southZ - 0.22);
  parts.addBox('wallCream', 0.88, fasciaBotY - podiumY, 0.46, maxX - 0.44, (podiumY + fasciaBotY) * 0.5, southZ - 0.22);
  // Cantilevered South fascia extension
  parts.addBox('wallCream', spanX + 0.38, wallTopY - fasciaBotY, 0.24, cx, (fasciaBotY + wallTopY) * 0.5, southZ + 0.06);

  // 3 tall round terracotta columns inside portico
  for (const colX of [cx - 0.36, cx + 0.06, cx + 0.56]) {
    parts.addCylinder('brickRed', 0.055, 0.062, fasciaBotY - podiumY, 12, colX, (podiumY + fasciaBotY) * 0.5, southZ - 0.14);
  }
  // Left tall vertical glass window bay in portico
  parts.addBox('glassBlue', 0.42, 0.44, 0.03, cx - 0.74, podiumY + 0.24, porticoBackZ + 0.045);
  parts.addBox('frameDark', 0.44, 0.022, 0.04, cx - 0.74, podiumY + 0.24, porticoBackZ + 0.05);
  // Two arched dark-blue-framed double glass doors
  for (const doorX of [cx - 0.15, cx + 0.31]) {
    parts.addBox('glassBlue', 0.28, 0.28, 0.035, doorX, podiumY + 0.14, porticoBackZ + 0.045);
    parts.addBox('frameDark', 0.022, 0.28, 0.045, doorX, podiumY + 0.14, porticoBackZ + 0.05);
    addHalfCylinder(parts, 'glassBlue', 0.14, 0.035, 10, doorX, podiumY + 0.28, porticoBackZ + 0.045, Math.PI * 0.5, 0, 0);
  }

  // 5. Iconic Central Barrel-Vaulted Skylight Roof
  const vaultRadius = 0.82;
  const vaultLen = 4.35;
  const vaultZ0 = cz - 2.15;
  const vaultZ1 = cz + 2.20;
  const clereH = 0.14;
  const vaultBaseY = wallTopY + clereH;

  // Clerestory base + South vertical clerestory windows
  parts.addBox('wallCream', vaultRadius * 2.0, clereH, vaultLen, cx, wallTopY + clereH * 0.5, (vaultZ0 + vaultZ1) * 0.5);
  const clereBays = 9;
  for (let i = 0; i < clereBays; i++) {
    const wx = cx - vaultRadius * 0.82 + (i / (clereBays - 1)) * (vaultRadius * 1.64);
    parts.addBox('glassBlue', 0.11, clereH - 0.03, 0.03, wx, wallTopY + clereH * 0.5, vaultZ1 + 0.005);
  }

  // Semicircular barrel vault cylinder (arch along X, extruded along Z)
  addHalfCylinder(parts, 'roofSlate', vaultRadius, vaultLen, 18, cx, vaultBaseY, (vaultZ0 + vaultZ1) * 0.5, Math.PI * 0.5, 0, Math.PI * 0.5);
  // South & North radial-ribbed glass lunettes
  addLunetteArch(parts, cx, vaultBaseY, vaultZ1 + 0.01, vaultRadius, 1);
  addLunetteArch(parts, cx, vaultBaseY, vaultZ0 - 0.01, vaultRadius, -1);

  // North base semicircular louvered vents (seen in SV 08)
  for (const vx of [cx - 0.28, cx + 0.28]) {
    addHalfCylinder(parts, 'frameDark', 0.18, 0.04, 10, vx, vaultBaseY, vaultZ0 - 0.025, Math.PI * 0.5, 0, 0);
  }

  // Small glass/concrete mechanical bulkhead on SW base of arch
  parts.addBox('wallCream', 0.26, 0.24, 0.28, cx - 0.72, wallTopY + 0.12, vaultZ1 + 0.06);
  parts.addBox('glassBlue', 0.22, 0.18, 0.03, cx - 0.72, wallTopY + 0.12, vaultZ1 + 0.205);

  // 6. East & West Facades (6 bays with tall vertical piers, ribbon glass & scalloped barrel hoods)
  const bayCount = 6;
  const baySpan = (spanZ - 0.70) / bayCount;
  const zStart = minZ + 0.35;

  for (const side of [-1, 1]) {
    const faceX = side > 0 ? maxX : minX;
    const coreX = side > 0 ? maxX - 0.22 : minX + 0.22;

    // Vertical structural piers along perimeter
    for (let i = 0; i <= bayCount; i++) {
      const pz = zStart + i * baySpan;
      parts.addBox('wallCream', 0.18, fasciaBotY - podiumY, 0.16, faceX - side * 0.06, (podiumY + fasciaBotY) * 0.5, pz);
    }

    // Main-level & upper-level ribbon glazing + scalloped concrete hoods
    for (let i = 0; i < bayCount; i++) {
      const bz = zStart + (i + 0.5) * baySpan;
      // Lower ribbon window
      parts.addBox('glassBlue', 0.03, 0.17, baySpan - 0.16, coreX + side * 0.01, podiumY + 0.24, bz);
      // Upper recessed clerestory ribbon
      parts.addBox('glassBlue', 0.03, 0.12, baySpan - 0.16, coreX + side * 0.01, podiumY + 0.44, bz);
      // 3 scalloped barrel-vaulted window hoods per bay (on bays 1..4)
      if (i >= 1 && i <= 4) {
        for (let s = -1; s <= 1; s++) {
          const hz = bz + s * (baySpan * 0.27);
          addHalfCylinder(parts, 'wallCream', 0.105, 0.18, 10, coreX + side * 0.09, podiumY + 0.335, hz, 0, side > 0 ? 0 : Math.PI, Math.PI * 0.5);
        }
      }
      // Subtle arched cutout accent in upper parapet (visible in SV 02)
      if (side > 0 && i >= 1 && i <= 4) {
        addHalfCylinder(parts, 'eaveDark', 0.18, 0.04, 10, faceX + 0.08, wallTopY + 0.02, bz, 0, 0, Math.PI * 0.5);
      }
    }
  }

  // East Balagtas St. green metal fence along brick retaining curb
  parts.addGroundedBox('brickRed', 0.08, subBotY, minY + 0.16, spanZ - 0.4, maxX + 0.12, cz);
  parts.addBox('fenceGreen', 0.03, 0.13, spanZ - 0.4, maxX + 0.12, minY + 0.23, cz);

  // West service facade exterior staircase (seen in SV 07)
  addStairFlight(parts, 'wallCream', 'wallCream', minX - 0.22, minZ + 1.45, minX - 0.22, minZ + 2.45, minY, podiumY, 0.34, 6);

  // 7. North Facade (z = minZ, facing -Z): twin exterior stairs & U.P.A.A. Garden Cafe trellis
  const northZ = minZ;
  const northDem = getElevation(cx, northZ - 0.8);
  addStairFlight(parts, 'wallCream', 'wallCream', cx - 0.72, northZ - 0.65, cx - 0.72, northZ - 0.04, northDem - 0.02, podiumY, 0.38, 6);
  addStairFlight(parts, 'wallCream', 'wallCream', cx + 0.72, northZ - 0.65, cx + 0.72, northZ - 0.04, northDem - 0.02, podiumY, 0.38, 6);
  // Green-roofed trellis/pergola over North terrace
  parts.addBox('fenceGreen', 2.4, 0.025, 0.38, cx, podiumY + 0.24, northZ - 0.14);
  for (const px of [cx - 1.1, cx, cx + 1.1]) {
    parts.addBox('wallCream', 0.14, fasciaBotY - podiumY, 0.14, px, (podiumY + fasciaBotY) * 0.5, northZ + 0.04);
  }
  parts.addBox('glassBlue', 2.2, 0.14, 0.03, cx, podiumY + 0.40, northZ + 0.21);

  const mats = {
    wallCream: new THREE.MeshStandardMaterial({ color: 0xebe3d3, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.84, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({ color: 0x8e3f30, roughness: 0.88, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x4b535c, roughness: 0.86, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.9, flatShading: true }),
    glassBlue: new THREE.MeshStandardMaterial({ color: 0x223d54, roughness: 0.32, metalness: 0.22, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x20272e, roughness: 0.78, flatShading: true }),
    frameWhite: new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.82, flatShading: true }),
    fenceGreen: new THREE.MeshStandardMaterial({ color: 0x295238, roughness: 0.78, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'osm-way-27835934', mats);

  // South facade "ANG BAHAY NG ALUMNI" sign + seal on left solid wing
  const signMesh = makeFacadeSign('ANG BAHAY NG ALUMNI', 0.56, 0.34, {
    color: '#3b2e20',
    fontWeight: '700',
    sealColor: '#8f2424',
    sealRing: '#d49b2a'
  });
  signMesh.position.set(minX + 0.46, podiumY + 0.30, southZ + 0.02);
  group.add(signMesh);

  optimizeStaticGroup(group);
  return group;
}
