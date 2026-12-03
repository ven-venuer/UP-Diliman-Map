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

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.028, h - 0.028, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.028);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.018, 0.044, cx + nx * 0.015 + tx, cy, cz + nz * 0.015 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.03, 0.018, 0.052, cx + nx * 0.02, yBot - 0.009, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.036, 0.018, 0.06, cx + nx * 0.024, yTop + 0.009, cz + nz * 0.024, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.24, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.04, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.044, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', 0.018, doorH - 0.01, 0.048, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
}

function addArchedCanopyBay(parts, cx, cz, spanZ, depthX, yBase, rotY = Math.PI / 2) {
  // Low-poly scalloped barrel-vault arch hood facing West (-X)
  const archH = 0.085;
  const segs = 4;
  const segW = spanZ / segs;
  for (let s = 0; s < segs; s++) {
    const t0 = -0.5 + s / segs;
    const t1 = -0.5 + (s + 1) / segs;
    const tm = (t0 + t1) * 0.5;
    const h0 = Math.cos(t0 * Math.PI) * archH;
    const h1 = Math.cos(t1 * Math.PI) * archH;
    const hm = (h0 + h1) * 0.5;
    const tilt = Math.atan2(h1 - h0, segW);
    const zOff = tm * spanZ;
    parts.addBox(
      'concreteTrim',
      segW * 1.06,
      0.024,
      depthX,
      cx,
      yBase + hm,
      cz + zOff,
      0,
      rotY,
      tilt
    );
  }
}

/**
 * 1:1 low-poly model of Ilang-Ilang Residence Hall (osm-way-126374390).
 * - Preserves exact 12-vertex C-shaped OSM outer footprint opening West toward F. Maria Guerrero St.
 * - Grounded across the ~4.6m East-to-West DEM slope: East courtyard spine anchored to local DEM,
 *   uphill West wings stepped cleanly so nothing floats or sinks.
 * - 2-story North wing along Dagohoy St. with signature maroon vertical pilasters, louvered ribbon
 *   windows, cream spandrels, overhanging eaves, and corrugated metal roof.
 * - 2-story NE corner concrete block with slit windows + Dagohoy St. CHB breeze-block perimeter wall.
 * - West-facing courtyard arcade with scalloped/arched white concrete canopies over maroon horizontal
 *   louvers, projecting flat-roofed main entrance portico with signage, and 2nd-story upper wing.
 * - 1-story South wing pavilion + grounded courtyard garden beds, curbs, and entrance barrier.
 */
export function buildIlangIlangHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const eastFloorY = getElevation(56.75, -60.5) + 0.04; // ~0.61 at courtyard entrance
  const midFloorY = eastFloorY + 0.35; // ~0.96 (matches uphill West DEM ~0.95)
  const top2Y = midFloorY + 0.34; // ~1.30 (2-story eave height)

  const parts = new PartCollector();

  // 1. Exact 2D OSM footprint plinth & lower 1-story core
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, eastFloorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, eastFloorY, midFloorY));

  // 2. North 2-story wing along Dagohoy St. (x: 49.01..57.30, z: -63.37..-62.20)
  const nCx = 53.15;
  const nCz = -62.78;
  const nW = 8.28;
  const nD = 1.16;
  parts.addBox('wallCream', nW, top2Y - midFloorY, nD, nCx, (midFloorY + top2Y) * 0.5, nCz, 0, -0.007, 0);
  // Overhanging soffit & low-pitched metal roof on North wing
  parts.addBox('eaveDark', nW + 0.16, 0.018, nD + 0.18, nCx, top2Y + 0.009, nCz, 0, -0.007, 0);
  parts.addBox('concreteTrim', nW + 0.2, 0.036, nD + 0.22, nCx, top2Y + 0.036, nCz, 0, -0.007, 0);
  parts.addBox('roofMetal', nW + 0.08, 0.042, nD + 0.1, nCx, top2Y + 0.072, nCz, 0, -0.007, 0);
  parts.addBox('roofMetal', nW - 0.2, 0.038, nD * 0.45, nCx, top2Y + 0.105, nCz, 0, -0.007, 0);

  // North facade (Dagohoy St.): maroon vertical pilasters & 2-story louvered ribbon windows
  const northPilasterCount = 19;
  for (let i = 0; i <= northPilasterCount; i++) {
    const px = 49.18 + (i / northPilasterCount) * 7.82;
    const pz = -63.33 - (px - 49.01) * 0.007;
    const demY = getElevation(px, pz);
    const pilBot = Math.min(eastFloorY, demY - 0.05);
    parts.addGroundedBox('maroonAccent', 0.052, pilBot, top2Y, 0.075, px, pz - 0.02, -0.007);
    if (i < northPilasterCount) {
      const midX = px + 7.82 / (northPilasterCount * 2);
      const midZ = -63.33 - (midX - 49.01) * 0.007;
      addWindowBay(parts, midX, midZ, 0, -1, Math.PI - 0.007, eastFloorY + 0.12, midFloorY - 0.05, 0.34, 2);
      addWindowBay(parts, midX, midZ, 0, -1, Math.PI - 0.007, midFloorY + 0.08, top2Y - 0.05, 0.34, 2);
    }
  }

  // North wing South-facing courtyard wall (upper 2nd-story ribbon windows)
  for (let i = 0; i < 14; i++) {
    const px = 49.45 + i * 0.52;
    const pz = -62.21 - (px - 49.02) * 0.007;
    addWindowBay(parts, px, pz, 0, 1, 0.007, midFloorY + 0.09, top2Y - 0.05, 0.4, 2);
    if (px < 56.4) {
      addWindowBay(parts, px, pz, 0, 1, 0.007, eastFloorY + 0.12, midFloorY - 0.05, 0.38, 2);
    }
  }

  // 3. NE corner 2-story concrete end block (x: 57.30..58.08, z: -63.37..-62.20)
  const neCx = 57.68;
  const neCz = -62.78;
  const neW = 0.82;
  const neD = 1.14;
  const neTopY = top2Y + 0.04;
  parts.addGroundedBox('plinth', neW, subBotY, eastFloorY, neD, neCx, neCz, 0);
  parts.addBox('concreteTrim', neW, neTopY - eastFloorY, neD, neCx, (eastFloorY + neTopY) * 0.5, neCz, 0, 0, 0);
  parts.addBox('roofMetal', neW + 0.06, 0.036, neD + 0.06, neCx, neTopY + 0.018, neCz, 0, 0, 0);
  // Horizontal slit windows on NE end block
  addWindowBay(parts, neCx, neCz - neD * 0.5, 0, -1, Math.PI, midFloorY + 0.16, midFloorY + 0.23, 0.42, 1);
  addWindowBay(parts, neCx, neCz - neD * 0.5, 0, -1, Math.PI, eastFloorY + 0.18, eastFloorY + 0.25, 0.42, 1);
  addWindowBay(parts, neCx + neW * 0.5, neCz, 1, 0, -Math.PI / 2, midFloorY + 0.16, midFloorY + 0.23, 0.46, 1);

  // 4. East spine 2-story upper wing (x: 56.92..58.08, z: -62.26..-58.38)
  const eCx = 57.5;
  const eCz = -60.35;
  const eW = 1.14;
  const eD = 3.92;
  parts.addBox('wallWarm', eW, top2Y - midFloorY, eD, eCx, (midFloorY + top2Y) * 0.5, eCz, 0, 0, 0);
  parts.addBox('eaveDark', eW + 0.18, 0.018, eD + 0.16, eCx, top2Y + 0.009, eCz, 0, 0, 0);
  parts.addBox('concreteTrim', eW + 0.22, 0.036, eD + 0.2, eCx, top2Y + 0.036, eCz, 0, 0, 0);
  parts.addBox('roofMetal', eW + 0.08, 0.042, eD + 0.08, eCx, top2Y + 0.072, eCz, 0, 0, 0);
  parts.addBox('roofMetal', eW * 0.5, 0.036, eD - 0.18, eCx, top2Y + 0.104, eCz, 0, 0, 0);

  // Upper 2nd-story ribbon windows on East spine (West courtyard face & East rear face)
  for (let i = 0; i < 6; i++) {
    const wz = -61.85 + i * 0.6;
    addWindowBay(parts, eCx - eW * 0.5, wz, -1, 0, Math.PI / 2, midFloorY + 0.09, top2Y - 0.05, 0.44, 2);
    addWindowBay(parts, eCx + eW * 0.5, wz, 1, 0, -Math.PI / 2, midFloorY + 0.09, top2Y - 0.05, 0.44, 2);
  }

  // 5. West-facing courtyard arched/scalloped arcade & maroon louvered screen (x: ~56.40..56.75)
  const arcX = 56.52;
  const arcDepth = 0.42;
  const arcSpan = 3.36;
  const arcCz = -60.54;
  parts.addGroundedBox('plinth', arcDepth + 0.06, subBotY, eastFloorY, arcSpan + 0.06, arcX, arcCz, 0);
  // Maroon horizontal-louvered/screened backing along the arcade
  parts.addBox('maroonAccent', 0.04, 0.28, arcSpan - 0.08, 56.72, eastFloorY + 0.15, arcCz, 0, 0, 0);
  for (let r = 0; r < 3; r++) {
    parts.addBox('frameDark', 0.055, 0.024, arcSpan - 0.14, 56.71, eastFloorY + 0.09 + r * 0.07, arcCz, 0, 0, 0);
  }
  // 7 scalloped arched white concrete canopies & slender arcade posts
  const bayCount = 7;
  const baySpan = arcSpan / bayCount;
  for (let i = 0; i <= bayCount; i++) {
    const pz = arcCz - arcSpan * 0.5 + i * baySpan;
    parts.addBox('concreteTrim', 0.032, 0.28, 0.032, arcX - arcDepth * 0.42, eastFloorY + 0.14, pz, 0, 0, 0);
    if (i < bayCount) {
      const midZ = pz + baySpan * 0.5;
      addArchedCanopyBay(parts, arcX, midZ, baySpan, arcDepth + 0.06, eastFloorY + 0.27, Math.PI / 2);
    }
  }

  // 6. Central projecting main entrance portico (facing West into courtyard)
  const portX = 56.2;
  const portCz = -60.45;
  const portW = 0.56;
  const portD = 0.72;
  parts.addGroundedBox('plinth', portW + 0.06, subBotY, eastFloorY + 0.01, portD + 0.06, portX, portCz, 0);
  parts.addBox('eaveDark', portW + 0.1, 0.018, portD + 0.1, portX, eastFloorY + 0.29, portCz, 0, 0, 0);
  parts.addBox('concreteTrim', portW + 0.14, 0.048, portD + 0.14, portX, eastFloorY + 0.322, portCz, 0, 0, 0);
  parts.addBox('concreteTrim', 0.038, 0.28, 0.038, portX - portW * 0.42, eastFloorY + 0.14, portCz - portD * 0.42, 0, 0, 0);
  parts.addBox('concreteTrim', 0.038, 0.28, 0.038, portX - portW * 0.42, eastFloorY + 0.14, portCz + portD * 0.42, 0, 0, 0);
  addDoorBay(parts, 56.72, portCz, -1, 0, Math.PI / 2, eastFloorY, 0.34, 0.25);

  // 7. South 1-story wing (x: 50.96..57.10, z: -58.78..-57.60)
  // Uphill West end sits at ~0.87m DEM, so step roof to top2Y (~1.30) to read as a clean 1-story uphill wing
  const sCx = 54.03;
  const sCz = -58.19;
  const sW = 6.12;
  const sD = 1.18;
  parts.addBox('wallCream', sW, top2Y - midFloorY, sD, sCx, (midFloorY + top2Y) * 0.5, sCz, 0, -0.007, 0);
  parts.addBox('eaveDark', sW + 0.16, 0.018, sD + 0.18, sCx, top2Y + 0.009, sCz, 0, -0.007, 0);
  parts.addBox('concreteTrim', sW + 0.2, 0.038, sD + 0.22, sCx, top2Y + 0.036, sCz, 0, -0.007, 0);
  parts.addBox('roofMetal', sW + 0.06, 0.038, sD + 0.08, sCx, top2Y + 0.072, sCz, 0, -0.007, 0);

  // South wing punched/ribbon windows on South, West end, & North courtyard faces
  for (let i = 0; i < 8; i++) {
    const wx = 51.45 + i * 0.72;
    const wzS = -57.6 - (wx - 50.97) * 0.007;
    const wzN = -58.78 - (wx - 50.96) * 0.007;
    addWindowBay(parts, wx, wzS, 0, 1, 0.007, midFloorY + 0.08, top2Y - 0.06, 0.44, 2);
    addWindowBay(parts, wx, wzN, 0, -1, Math.PI - 0.007, midFloorY + 0.08, top2Y - 0.06, 0.44, 2);
  }
  addWindowBay(parts, 50.96, -58.19, -1, 0, Math.PI / 2, midFloorY + 0.09, top2Y - 0.06, 0.48, 2);

  // 8. North Dagohoy St. CHB breeze-block perimeter wall & fence posts (z ~ -63.56)
  const fenceSegs = 12;
  for (let i = 0; i < fenceSegs; i++) {
    const x0 = 49.0 + (i / fenceSegs) * 9.0;
    const x1 = 49.0 + ((i + 1) / fenceSegs) * 9.0;
    const xm = (x0 + x1) * 0.5;
    const zm = -63.56 - (xm - 49.0) * 0.007;
    const demY = getElevation(xm, zm);
    parts.addGroundedBox('fenceWall', (x1 - x0) + 0.02, demY - 0.12, demY + 0.16, 0.045, xm, zm, -0.007);
    parts.addGroundedBox('concreteTrim', 0.055, demY - 0.12, demY + 0.29, 0.065, x0, zm, -0.007);
    parts.addBox('frameDark', x1 - x0, 0.014, 0.018, xm, demY + 0.28, zm, 0, -0.007, 0);
  }

  // 9. Grounded West courtyard landscaped lawn beds, white curbs, & driveway gate
  const beds = [
    { x: 52.8, z: -61.2, w: 2.2, d: 1.05 },
    { x: 53.1, z: -59.6, w: 2.0, d: 0.95 }
  ];
  for (const bed of beds) {
    const by = getElevation(bed.x, bed.z);
    parts.addGroundedBox('concreteTrim', bed.w + 0.08, by - 0.15, by + 0.04, bed.d + 0.08, bed.x, bed.z, 0);
    parts.addGroundedBox('lawnGreen', bed.w - 0.02, by - 0.1, by + 0.055, bed.d - 0.02, bed.x, bed.z, 0);
  }
  // Paved courtyard driveway leading to main portico
  for (let s = 0; s < 4; s++) {
    const px = 51.6 + s * 1.15;
    const pz = -60.45;
    const py = getElevation(px, pz);
    parts.addGroundedBox('pavingGray', 1.18, py - 0.15, py + 0.015, 0.85, px, pz, 0);
  }
  // Yellow-black driveway barrier gate posts at West courtyard entrance
  const gateY = getElevation(51.4, -60.45);
  parts.addGroundedBox('curbYellow', 0.045, gateY - 0.08, gateY + 0.11, 0.045, 51.4, -60.88, 0);
  parts.addGroundedBox('curbYellow', 0.045, gateY - 0.08, gateY + 0.11, 0.045, 51.4, -60.02, 0);
  parts.addBox('curbYellow', 0.025, 0.022, 0.84, 51.4, gateY + 0.085, -60.45, 0, 0, 0);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.85, flatShading: true }),
    wallWarm: new THREE.MeshStandardMaterial({ color: 0xe5dcc8, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.82, flatShading: true }),
    maroonAccent: new THREE.MeshStandardMaterial({ color: 0x7b181c, roughness: 0.8, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0xbcc2c7, roughness: 0.72, metalness: 0.15, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3340, roughness: 0.35, metalness: 0.22, flatShading: true }),
    fenceWall: new THREE.MeshStandardMaterial({ color: 0xd2cec4, roughness: 0.9, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe3b122, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.88, flatShading: true }),
    lawnGreen: new THREE.MeshStandardMaterial({ color: 0x5e8a38, roughness: 0.92, flatShading: true }),
    pavingGray: new THREE.MeshStandardMaterial({ color: 0xa5a29c, roughness: 0.9, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'ilang-ilang-hall', mats);

  // 10. Crisp fascia signage on main West courtyard entrance portico
  const sign = makeFacadeSign('ILANG-ILANG RESIDENCE HALL', 0.68, 0.044, {
    bgColor: '#7b181c',
    color: '#ffffff',
    fontScale: 0.88
  });
  if (sign) {
    sign.position.set(portX - portW * 0.5 - 0.075, eastFloorY + 0.322, portCz);
    sign.rotation.y = -Math.PI / 2;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
