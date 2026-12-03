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

function addIndustrialWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, w, cols = 4, rows = 2, hood = false) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', w, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', w - 0.026, h - 0.026, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);

  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  for (let c = 1; c < cols; c++) {
    const off = (c / cols - 0.5) * (w - 0.026);
    parts.addBox('frameDark', 0.014, h - 0.02, 0.046, cx + nx * 0.014 + tx * off, cy, cz + nz * 0.014 + tz * off, 0, rotY, 0);
  }
  for (let r = 1; r < rows; r++) {
    const ry = yBot + (r / rows) * h;
    parts.addBox('frameDark', w - 0.02, 0.014, 0.046, cx + nx * 0.014, ry, cz + nz * 0.014, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', w + 0.03, 0.02, 0.055, cx + nx * 0.022, yBot - 0.01, cz + nz * 0.022, 0, rotY, 0);
  if (hood) {
    parts.addBox('concreteTrim', w + 0.05, 0.024, 0.085, cx + nx * 0.038, yTop + 0.012, cz + nz * 0.038, 0, rotY, 0);
  }
}

function addPunchedWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, w) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', w, h, 0.032, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', w - 0.024, h - 0.024, 0.036, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', w + 0.024, 0.018, 0.046, cx + nx * 0.018, yBot - 0.009, cz + nz * 0.018, 0, rotY, 0);
}

function addServiceDoor(parts, cx, cz, nx, nz, rotY, floorY, w = 0.28, h = 0.24, isGlass = false) {
  const cy = floorY + h * 0.5;
  parts.addBox('frameDark', w + 0.028, h + 0.02, 0.038, cx + nx * 0.008, cy + 0.005, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox(isGlass ? 'glassDark' : 'metalDoor', w, h, 0.042, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('frameDark', 0.016, h, 0.048, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
}

function addRoofCap(parts, w, d, cx, topY, cz, pitchHeight = 0.14) {
  parts.addBox('eaveDark', w + 0.22, 0.02, d + 0.22, cx, topY + 0.005, cz, 0, 0, 0);
  parts.addBox('concreteTrim', w + 0.24, 0.038, d + 0.24, cx, topY + 0.032, cz, 0, 0, 0);
  parts.addBox('roofGreen', w + 0.26, 0.042, d + 0.26, cx, topY + 0.068, cz, 0, 0, 0);
  parts.addBox('roofGreen', w * 0.92, pitchHeight, d * 0.72, cx, topY + 0.088 + pitchHeight * 0.5, cz, 0, 0, 0);
}

/**
 * 1:1 low-poly model of Mechanical Engineering Department (osm-way-98329821).
 * - Preserves exact 14-vertex U-shaped OSM footprint grounded across N-S slope
 * - North Wing (Magsaysay Ave): 2-story cream concrete, 6 structural bays, steel-frame industrial windows,
 *   twin entrance canopies, "MECHANICAL ENGINEERING LABORATORIES" sign, dark green corrugated roof
 * - West Wing (A. Roces Sr. Ave): 4 bays with red-brick ground floor + yellow-framed metal gate,
 *   continuous 2nd-floor industrial ribbon windows with concrete sun-hoods, dark green roof
 * - SW 2-Story Red-Brick Annex: flat parapet brick block with punched windows
 * - South Wing: 2-story cream concrete with UP-maroon horizontal fascia bands, roll-up door, & green roof
 */
export function buildMechEngDept(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;

  // Stepped floor elevations matching real N-to-S terrain drop (~4.5m across site)
  const floorN = 0.58;
  const floorW = 0.36;
  const floorS = 0.20;
  const storyH = 0.33; // ~3.3m per floor (1.0 unit = 10m)
  const wallH = storyH * 2; // 0.66 (~6.6m)

  const parts = new PartCollector();

  // Exact 14-vertex OSM base plinth grounding entire silhouette
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorS + 0.01));

  // 1. NORTH WING (x: 2.21..7.71, z: -37.96..-35.18)
  const nCx = 4.96, nCz = -36.57, nW = 5.50, nD = 2.78;
  const nTopY = floorN + wallH;
  parts.addGroundedBox('plinth', nW, subBotY, floorN, nD, nCx, nCz, 0);
  parts.addBox('wallCream', nW, wallH, nD, nCx, floorN + wallH * 0.5, nCz, 0, 0, 0);
  addRoofCap(parts, nW, nD, nCx, nTopY, nCz, 0.13);

  // North facade (z = -37.96, facing North: nx=0, nz=-1, rotY=Math.PI)
  const nFrontZ = -37.96;
  const nBays = 6;
  const nBayW = nW / nBays;
  for (let p = 0; p <= nBays; p++) {
    const px = 2.21 + p * nBayW;
    parts.addBox('concreteTrim', 0.065, wallH + 0.02, 0.075, px, floorN + wallH * 0.5, nFrontZ - 0.025, 0, 0, 0);
  }
  // Horizontal spandrel & eave beam on North facade
  parts.addBox('concreteTrim', nW + 0.06, 0.065, 0.07, nCx, floorN + storyH, nFrontZ - 0.022, 0, 0, 0);
  parts.addBox('concreteTrim', nW + 0.06, 0.06, 0.07, nCx, nTopY - 0.03, nFrontZ - 0.022, 0, 0, 0);

  for (let i = 0; i < nBays; i++) {
    const bx = 2.21 + (i + 0.5) * nBayW;
    // 2nd floor: tall industrial windows across all 6 bays
    addIndustrialWindow(parts, bx, nFrontZ, 0, -1, Math.PI, floorN + storyH + 0.05, nTopY - 0.06, nBayW - 0.12, 4, 3, false);

    // 1st floor: bays 0, 2, 5 windows; bay 1 main lab entrance; bay 3 solid wall; bay 4 service door
    if (i === 1) {
      parts.addGroundedBox('plinth', nBayW - 0.06, subBotY, floorN - 0.01, 0.24, bx, nFrontZ - 0.12, 0);
      parts.addBox('concreteTrim', nBayW - 0.04, 0.036, 0.24, bx, floorN + 0.275, nFrontZ - 0.12, 0, 0, 0);
      addServiceDoor(parts, bx, nFrontZ, 0, -1, Math.PI, floorN, 0.36, 0.24, true);
    } else if (i === 4) {
      parts.addGroundedBox('plinth', nBayW - 0.04, subBotY, floorN - 0.01, 0.24, bx, nFrontZ - 0.12, 0);
      parts.addBox('concreteTrim', nBayW - 0.02, 0.036, 0.24, bx, floorN + 0.275, nFrontZ - 0.12, 0, 0, 0);
      addServiceDoor(parts, bx, nFrontZ, 0, -1, Math.PI, floorN, 0.46, 0.24, false);
    } else if (i !== 3) {
      addIndustrialWindow(parts, bx, nFrontZ, 0, -1, Math.PI, floorN + 0.08, floorN + storyH - 0.05, nBayW - 0.12, 4, 2, false);
    }
  }

  // North courtyard facade (z = -35.18, facing South: nx=0, nz=1, rotY=0)
  for (let i = 1; i < nBays; i++) {
    const bx = 2.21 + i * nBayW;
    addIndustrialWindow(parts, bx, -35.18, 0, 1, 0, floorN + storyH + 0.06, nTopY - 0.07, nBayW * 0.72, 3, 2, false);
    addIndustrialWindow(parts, bx, -35.18, 0, 1, 0, floorN + 0.09, floorN + storyH - 0.06, nBayW * 0.72, 3, 2, false);
  }

  // East end of North Wing (x = 7.71, facing East: nx=1, nz=0, rotY=-Math.PI/2)
  addServiceDoor(parts, 7.71, -36.85, 1, 0, -Math.PI / 2, floorN, 0.22, 0.23, false);
  addIndustrialWindow(parts, 7.71, -35.85, 1, 0, -Math.PI / 2, floorN + 0.10, floorN + 0.27, 0.44, 2, 2, false);
  addIndustrialWindow(parts, 7.71, -36.55, 1, 0, -Math.PI / 2, floorN + storyH + 0.08, nTopY - 0.08, 0.65, 3, 2, false);

  // Fire hydrant & yellow-black bollards on North lawn
  const hydX = 5.45, hydZ = -38.75;
  const hydY = getElevation(hydX, hydZ);
  parts.addCylinder('curbYellow', 0.032, 0.038, 0.11, 8, hydX, hydY + 0.055, hydZ);
  parts.addBox('curbYellow', 0.075, 0.025, 0.035, hydX, hydY + 0.08, hydZ, 0, 0, 0);
  for (const [bx, bz] of [[5.26, -38.65], [5.64, -38.65], [5.26, -38.88], [5.64, -38.88]]) {
    const by = getElevation(bx, bz);
    parts.addBox('curbYellow', 0.024, 0.09, 0.024, bx, by + 0.045, bz, 0, 0, 0);
    parts.addBox('curbBlack', 0.026, 0.022, 0.026, bx, by + 0.065, bz, 0, 0, 0);
  }

  // 2. WEST CONNECTOR WING (x: 1.55..3.47, z: -36.41..-32.66)
  const wCx = 2.51, wCz = -34.535, wW = 1.92, wD = 3.75;
  const wTopY = floorW + wallH;
  parts.addGroundedBox('plinth', wW, subBotY, floorW, wD, wCx, wCz, 0);
  parts.addBox('wallCream', wW, wallH, wD, wCx, floorW + wallH * 0.5, wCz, 0, 0, 0);
  addRoofCap(parts, wW, wD, wCx, wTopY, wCz, 0.11);

  // West facade (x = 1.55, facing West: nx=-1, nz=0, rotY=Math.PI/2)
  const wFrontX = 1.55;
  const wBays = 4;
  const wBayW = wD / wBays;
  for (let p = 0; p <= wBays; p++) {
    const pz = -36.41 + p * wBayW;
    parts.addBox('concreteTrim', 0.075, wallH + 0.02, 0.065, wFrontX - 0.025, floorW + wallH * 0.5, pz, 0, 0, 0);
  }
  parts.addBox('concreteTrim', 0.07, 0.065, wD + 0.06, wFrontX - 0.022, floorW + storyH, wCz, 0, 0, 0);

  for (let i = 0; i < wBays; i++) {
    const bz = -36.41 + (i + 0.5) * wBayW;
    // 2nd floor: continuous steel-frame awning windows with concrete sun-hood
    addIndustrialWindow(parts, wFrontX, bz, -1, 0, Math.PI / 2, floorW + storyH + 0.05, wTopY - 0.11, wBayW - 0.08, 4, 2, true);
    // 1st floor: 3 red-brick infill bays + southern wide metal gate with yellow frame
    if (i < 3) {
      parts.addBox('wallBrick', 0.04, storyH - 0.02, wBayW - 0.065, wFrontX - 0.005, floorW + storyH * 0.5, bz, 0, 0, 0);
    } else {
      parts.addBox('curbYellow', 0.05, storyH - 0.02, wBayW - 0.05, wFrontX - 0.01, floorW + storyH * 0.5, bz, 0, 0, 0);
      parts.addBox('frameDark', 0.055, storyH - 0.06, wBayW - 0.12, wFrontX - 0.015, floorW + storyH * 0.5 - 0.01, bz, 0, 0, 0);
    }
  }

  // 3. SW 2-STORY RED-BRICK ANNEX (x: 2.00..3.47, z: -32.66..-30.42 + [2.33..3.47, -30.42..-29.92])
  const swTopY = floorS + wallH + 0.04;
  parts.addGroundedBox('plinth', 1.47, subBotY, floorS, 2.24, 2.735, -31.54, 0);
  parts.addBox('wallBrick', 1.47, wallH + 0.04, 2.24, 2.735, floorS + (wallH + 0.04) * 0.5, -31.54, 0, 0, 0);
  parts.addBox('concreteTrim', 1.52, 0.035, 2.29, 2.735, swTopY + 0.015, -31.54, 0, 0, 0);
  parts.addGroundedBox('plinth', 1.14, subBotY, floorS, 0.50, 2.90, -30.17, 0);
  parts.addBox('wallBrick', 1.14, wallH + 0.04, 0.50, 2.90, floorS + (wallH + 0.04) * 0.5, -30.17, 0, 0, 0);
  parts.addBox('concreteTrim', 1.19, 0.035, 0.55, 2.90, swTopY + 0.015, -30.17, 0, 0, 0);

  // SW Brick Annex punched windows (West face x=2.00, South face z=-30.42 & -29.92)
  for (const wz of [-32.20, -31.54, -30.88]) {
    addPunchedWindow(parts, 2.00, wz, -1, 0, Math.PI / 2, floorS + storyH + 0.08, floorS + storyH + 0.24, 0.22);
  }
  addPunchedWindow(parts, 2.90, -29.92, 0, 1, 0, floorS + storyH + 0.08, floorS + storyH + 0.24, 0.22);
  addPunchedWindow(parts, 2.90, -29.92, 0, 1, 0, floorS + 0.09, floorS + 0.25, 0.22);

  // 4. SOUTH WING (x: 3.47..8.10, z: -32.58..-29.92)
  const sCx = 5.785, sCz = -31.25, sW = 4.63, sD = 2.66;
  const sTopY = floorS + wallH;
  parts.addGroundedBox('plinth', sW, subBotY, floorS, sD, sCx, sCz, 0);
  parts.addBox('wallCream', sW, wallH, sD, sCx, floorS + wallH * 0.5, sCz, 0, 0, 0);
  addRoofCap(parts, sW, sD, sCx, sTopY, sCz, 0.12);

  // South facade (z = -29.92, facing South: nx=0, nz=1, rotY=0)
  const sFrontZ = -29.92;
  const sBays = 5;
  const sBayW = sW / sBays;
  for (let p = 0; p <= sBays; p++) {
    const px = 3.47 + p * sBayW;
    parts.addBox('concreteTrim', 0.065, wallH + 0.02, 0.075, px, floorS + wallH * 0.5, sFrontZ + 0.025, 0, 0, 0);
  }
  // UP-maroon horizontal fascia bands above 1st & 2nd floor windows
  parts.addBox('maroonAccent', sW + 0.06, 0.055, 0.07, sCx, floorS + storyH - 0.01, sFrontZ + 0.024, 0, 0, 0);
  parts.addBox('maroonAccent', sW + 0.06, 0.045, 0.07, sCx, sTopY - 0.03, sFrontZ + 0.024, 0, 0, 0);

  for (let i = 0; i < sBays; i++) {
    const bx = 3.47 + (i + 0.5) * sBayW;
    addIndustrialWindow(parts, bx, sFrontZ, 0, 1, 0, floorS + storyH + 0.06, sTopY - 0.07, sBayW - 0.10, 4, 2, false);
    if (i === 0) {
      // Wide roll-up metal service door
      addServiceDoor(parts, bx, sFrontZ, 0, 1, 0, floorS, sBayW - 0.18, 0.26, false);
    } else {
      addIndustrialWindow(parts, bx, sFrontZ, 0, 1, 0, floorS + 0.06, floorS + storyH - 0.05, sBayW - 0.10, 4, 2, false);
    }
  }

  // South courtyard North face (z = -32.58) & East face (x = 8.10)
  for (let i = 0; i < 4; i++) {
    const bx = 3.85 + i * 1.05;
    addIndustrialWindow(parts, bx, -32.58, 0, -1, Math.PI, floorS + storyH + 0.06, sTopY - 0.07, 0.72, 3, 2, false);
    addIndustrialWindow(parts, bx, -32.58, 0, -1, Math.PI, floorS + 0.08, floorS + storyH - 0.05, 0.72, 3, 2, false);
  }
  for (const ez of [-31.90, -30.60]) {
    addIndustrialWindow(parts, 8.10, ez, 1, 0, -Math.PI / 2, floorS + storyH + 0.06, sTopY - 0.07, 0.72, 3, 2, false);
    addIndustrialWindow(parts, 8.10, ez, 1, 0, -Math.PI / 2, floorS + 0.08, floorS + storyH - 0.05, 0.72, 3, 2, false);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xefeae0, roughness: 0.84, flatShading: true }),
    wallBrick: new THREE.MeshStandardMaterial({ color: 0x9e4738, roughness: 0.88, flatShading: true }),
    maroonAccent: new THREE.MeshStandardMaterial({ color: 0x7b2323, roughness: 0.82, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x264b36, roughness: 0.65, metalness: 0.18, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e323e, roughness: 0.35, metalness: 0.22, flatShading: true }),
    metalDoor: new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.6, metalness: 0.25, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe3b122, roughness: 0.82, flatShading: true }),
    curbBlack: new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.88, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'mech-eng-dept', mats);

  // North entrance sign: "MECHANICAL ENGINEERING LABORATORIES"
  const sign = makeFacadeSign('MECHANICAL ENGINEERING\nLABORATORIES', {
    w: 0.82,
    h: 0.095,
    bgColor: '#dfd8c8',
    textColor: '#222528',
    fontScale: 0.85
  });
  if (sign) {
    sign.position.set(2.21 + 1.5 * nBayW, floorN + 0.34, nFrontZ - 0.04);
    sign.rotation.y = Math.PI;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
