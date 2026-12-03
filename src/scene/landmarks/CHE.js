import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex
} from './landmarkUtils.js';

/**
 * Standalone 1:1 low-poly model of the College of Home Economics (Alonso Hall, `che`, `rel-15879411`).
 * Modeled from Street View references (`che/01`, `05`, `06`, `07`, `08`) over the exact 5-vertex OSM
 * courtyard footprint and inner courtyard hole:
 * - North 2-story brutalist/mid-century concrete main wing facing Quirino Ave:
 *   slanted/chamfered dark-grey structural piers, textured cream precast spandrels & mullions,
 *   gridded dark glass windows with protruding AC boxes, terracotta-red left accent wall,
 *   full-height gridded glass lobby with stained-glass transom & stepped entrance apron, and
 *   low-pitched overhanging hip roof.
 * - West, South, and East 1-story courtyard wings with light-grey walls, terracotta lower spandrel
 *   panels beneath dark-framed gridded windows, AC boxes, and overhanging pitched roofs.
 */
export function buildCHE(b) {
  const texCream = makeStylizedConcreteTex('#e7e1d3', '#cbc3b2', 601);
  const texAggregate = makeStylizedConcreteTex('#d5cdbc', '#b5ac9a', 602);
  const texGreyWall = makeStylizedConcreteTex('#d8dade', '#bcc0c7', 603);
  const texTerra = makeStylizedConcreteTex('#9e3c2f', '#75291f', 604);
  const texGlass = makeStylizedWindowGridTex(3, 3, 1, 1);

  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.88, flatShading: true }),
    aggregateCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texAggregate, roughness: 0.94, flatShading: true }),
    greyWall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGreyWall, roughness: 0.88, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerra, roughness: 0.85, flatShading: true }),
    pierSlate: new THREE.MeshStandardMaterial({ color: 0x4c545b, roughness: 0.88, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x7b8085, roughness: 0.92, flatShading: true }),
    stepDark: new THREE.MeshStandardMaterial({ color: 0x52575c, roughness: 0.90, flatShading: true }),
    tileLight: new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.82, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    lobbyFrame: new THREE.MeshStandardMaterial({ color: 0xb6bcc2, roughness: 0.45, metalness: 0.40, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.72, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.94, flatShading: true }),
    acCasing: new THREE.MeshStandardMaterial({ color: 0xd4ccb8, roughness: 0.76, flatShading: true }),
    roofCharcoal: new THREE.MeshStandardMaterial({ color: 0x3e454b, roughness: 0.90, flatShading: true }),
    roofTerra: new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: 0.88, flatShading: true }),
    transomAmber: new THREE.MeshStandardMaterial({ color: 0xc96b2c, roughness: 0.50, flatShading: true }),
    transomTeal: new THREE.MeshStandardMaterial({ color: 0x39767b, roughness: 0.50, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: {
      concreteCream: 0.35,
      aggregateCream: 0.45,
      greyWall: 0.35,
      terracotta: 0.40,
      glassGrid: 0.65
    }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  // Grounded stone plinth matching exact 5-vertex OSM polygon and inner courtyard hole
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.04));

  // Local coordinate frame aligned to the North facade edge: [49.16, 18.83] -> [53.59, 18.74]
  const nAx = b.outer[0][0];
  const nAz = b.outer[0][1];
  const nBx = b.outer[2][0];
  const nBz = b.outer[2][1];
  const edgeAngle = Math.atan2(nBz - nAz, nBx - nAx); // ~ -0.0203 rad
  const ry = -edgeAngle;
  const cosR = Math.cos(edgeAngle);
  const sinR = Math.sin(edgeAngle);

  // Origin at center of the footprint
  const cx = 51.415;
  const cz = 20.895;
  const toWorld = (u, v) => [cx + u * cosR - v * sinR, cz + u * sinR + v * cosR];
  const addLocalBox = (bucket, u, v, y, w, h, d, rx = 0) => {
    const [wx, wz] = toWorld(u, v);
    parts.addBox(bucket, w, h, d, wx, y, wz, rx, ry, 0);
  };
  const addLocalGroundedBox = (bucket, u, v, botY, topY, w, d) => {
    const h = Math.max(0.04, topY - botY);
    addLocalBox(bucket, u, v, botY + h * 0.5, w, h, d);
  };

  // Helper for low-pitched hip/gable roof over a local rectangle
  const addHipRoof = (bucket, uMin, uMax, vMin, vMax, baseY, ridgeH, overhang = 0.12) => {
    const w = uMax - uMin + overhang * 2;
    const d = vMax - vMin + overhang * 2;
    const uc = (uMin + uMax) * 0.5;
    const vc = (vMin + vMax) * 0.5;
    // Eave fascia slab
    addLocalBox(bucket, uc, vc, baseY + 0.03, w, 0.06, d);
    // Stepped hipped roof tiers (low-poly clean silhouette, zero diagonal artifacts)
    const tiers = 3;
    for (let t = 1; t <= tiers; t++) {
      const frac = t / (tiers + 0.35);
      const tw = Math.max(0.25, w * (1 - frac * 0.55));
      const td = Math.max(0.25, d * (1 - frac * 0.55));
      const th = ridgeH / tiers;
      addLocalBox(bucket, uc, vc, baseY + 0.05 + (t - 0.5) * th, tw, th, td);
    }
  };

  // Helper for protruding window AC box
  const addACUnit = (u, v, y, facingSign = -1) => {
    addLocalBox('acCasing', u, v + facingSign * 0.04, y, 0.07, 0.05, 0.08);
    addLocalBox('mullionDark', u, v + facingSign * 0.082, y, 0.06, 0.04, 0.01);
  };

  // =========================================================================
  // 1. NORTH WING — 2-Story Alonso Hall Main Building (Quirino Ave Front)
  // =========================================================================
  const nUMin = -2.21;
  const nUMax = 2.21;
  const nVMin = -2.11;
  const nVMax = -0.89;
  const nW = nUMax - nUMin; // 4.42 (44.2m)
  const nD = nVMax - nVMin; // 1.22 (12.2m)
  const nUC = (nUMin + nUMax) * 0.5;
  const nVC = (nVMin + nVMax) * 0.5;

  const nStoryH = 0.35;
  const nWallH = nStoryH * 2; // 0.70 (7.0m)
  const nEaveY = floorY + nWallH;

  // Recessed dark core + floor slabs
  addLocalGroundedBox('interiorDark', nUC, nVC, floorY + 0.02, nEaveY - 0.02, nW - 0.16, nD - 0.16);
  addLocalBox('concreteCream', nUC, nVC, floorY + nStoryH, nW - 0.04, 0.06, nD - 0.04);
  addLocalBox('concreteCream', nUC, nVC, nEaveY - 0.02, nW - 0.04, 0.05, nD - 0.04);

  // Continuous recessed glazing ribbons for 1F and 2F
  addLocalBox('glassGrid', nUC, nVC, floorY + 0.21, nW - 0.10, 0.24, nD - 0.08);
  addLocalBox('glassGrid', nUC, nVC, floorY + nStoryH + 0.24, nW - 0.10, 0.18, nD - 0.08);

  // 7 structural bays across the North facade (8 slanted/chamfered dark-grey piers)
  const nBays = 7;
  const bayW = nW / nBays;
  for (let i = 0; i <= nBays; i++) {
    const pu = nUMin + i * bayW;
    // Slanted/chamfered dark-grey structural pier on North face (wider/deeper at base, tapering up)
    const pierLevels = 4;
    const lvlH = nWallH / pierLevels;
    for (let k = 0; k < pierLevels; k++) {
      const t = k / (pierLevels - 1);
      const pw = 0.085 - t * 0.015;
      const pd = 0.13 - t * 0.045;
      const pv = nVMin - 0.025 + t * 0.018;
      addLocalBox('pierSlate', pu, pv, floorY + (k + 0.5) * lvlH, pw, lvlH + 0.005, pd);
    }
    // Matching rear courtyard pilaster
    addLocalGroundedBox('pierSlate', pu, nVMax + 0.01, floorY, nEaveY, 0.075, 0.07);

    if (i < nBays) {
      const bu = pu + bayW * 0.5;
      const subW = bayW - 0.08;

      // Upper floor (2F): textured aggregate left/center/right mullions + smooth cream spandrel
      addLocalBox('concreteCream', bu, nVMin - 0.005, floorY + nStoryH + 0.09, subW, 0.15, 0.05);
      for (const mu of [pu + 0.06, bu, pu + bayW - 0.06]) {
        addLocalBox('aggregateCream', mu, nVMin - 0.02, floorY + nStoryH + 0.18, 0.055, nStoryH - 0.02, 0.055);
      }
      // 2F dark window center vertical divider + horizontal transom bar
      addLocalBox('mullionDark', bu - subW * 0.25, nVMin - 0.005, floorY + nStoryH + 0.24, 0.016, 0.16, 0.02);
      addLocalBox('mullionDark', bu + subW * 0.25, nVMin - 0.005, floorY + nStoryH + 0.24, 0.016, 0.16, 0.02);

      // Window AC boxes on selected upper-floor bays (`che/01`)
      if (i === 1 || i === 2 || i === 4 || i === 5) {
        addACUnit(bu - subW * 0.22, nVMin, floorY + nStoryH + 0.20, -1);
      }
      if (i === 0 || i === 3) {
        addACUnit(bu + subW * 0.22, nVMin, floorY + nStoryH + 0.20, -1);
      }

      // Ground floor (1F):
      if (i === 0) {
        // Terracotta-red horizontal-grooved left accent wall (`che/01`, `08`)
        addLocalGroundedBox('terracotta', bu, nVMin - 0.01, floorY, floorY + nStoryH - 0.02, subW, 0.07);
        for (let g = 1; g <= 4; g++) {
          addLocalBox('mullionDark', bu, nVMin - 0.046, floorY + g * 0.065, subW - 0.02, 0.008, 0.01);
        }
      } else if (i >= 3 && i <= 5) {
        // Main Entrance Lobby (`che/01`): full-height gridded glass wall, silver mullions, colorful transom
        addLocalBox('glassGrid', bu, nVMin + 0.02, floorY + 0.16, subW, 0.28, 0.05);
        for (const mu of [pu + 0.06, bu - subW * 0.17, bu + subW * 0.17, pu + bayW - 0.06]) {
          addLocalBox('lobbyFrame', mu, nVMin - 0.005, floorY + 0.16, 0.02, 0.30, 0.03);
        }
        // Horizontal transom bar + stained-glass mosaic accent panels above lobby doors
        addLocalBox('lobbyFrame', bu, nVMin - 0.005, floorY + 0.23, subW, 0.02, 0.03);
        addLocalBox('transomAmber', bu - subW * 0.24, nVMin + 0.015, floorY + 0.275, subW * 0.42, 0.065, 0.035);
        addLocalBox('transomTeal', bu + subW * 0.24, nVMin + 0.015, floorY + 0.275, subW * 0.42, 0.065, 0.035);
      } else {
        // Standard 1F bay: cream sill wall + aggregate center pilaster + gridded window
        addLocalGroundedBox('concreteCream', bu, nVMin - 0.005, floorY, floorY + 0.12, subW, 0.06);
        addLocalBox('aggregateCream', bu, nVMin - 0.02, floorY + 0.17, 0.055, nStoryH - 0.02, 0.055);
        if (i === 1) {
          addACUnit(bu + subW * 0.22, nVMin, floorY + 0.16, -1);
        }
      }
    }
  }

  // Stepped concrete entrance apron & black/white tiled landing in front of lobby (bays 3..5)
  const lobbyU = nUMin + 4.5 * bayW;
  const lobbyW = bayW * 3.0;
  const [lwX, lwZ] = toWorld(lobbyU, nVMin - 0.18);
  const lobbyGroundY = getElevation(lwX, lwZ);
  // Top landing with alternating dark/light tile blocks (`che/01`)
  const tileCount = 12;
  const tileW = lobbyW / tileCount;
  for (let t = 0; t < tileCount; t++) {
    const tu = lobbyU - lobbyW * 0.5 + (t + 0.5) * tileW;
    addLocalGroundedBox(t % 2 === 0 ? 'stepDark' : 'tileLight', tu, nVMin - 0.09, lobbyGroundY - 0.08, floorY + 0.02, tileW, 0.18);
  }
  // 3 descending concrete steps (kept clear of North service road curb)
  for (let s = 1; s <= 3; s++) {
    const stepTop = floorY + 0.02 - s * ((floorY + 0.02 - lobbyGroundY) / 3.2);
    addLocalGroundedBox('stepDark', lobbyU, nVMin - 0.12 - s * 0.042, lobbyGroundY - 0.12, stepTop, lobbyW + 0.04, 0.048);
  }

  // West & East end walls of the 2-story North wing (with terracotta accent trim on West end, `che/08`)
  addLocalGroundedBox('concreteCream', nUMin + 0.04, nVC, floorY, nEaveY, 0.08, nD - 0.04);
  addLocalGroundedBox('terracotta', nUMin + 0.01, nVC, floorY, floorY + nStoryH - 0.02, 0.03, nD * 0.48);
  addLocalGroundedBox('concreteCream', nUMax - 0.04, nVC, floorY, nEaveY, 0.08, nD - 0.04);

  // Overhanging low-pitched hip roof over North 2-story wing (`che/08`)
  addHipRoof('roofCharcoal', nUMin, nUMax, nVMin, nVMax, nEaveY, 0.24, 0.14);

  // =========================================================================
  // 2. WEST, SOUTH, AND EAST 1-STORY COURTYARD WINGS
  // =========================================================================
  const wWingH = 0.38;
  const wEaveY = floorY + wWingH;

  // --- West Wing (facing A. Maria Regidor St: `che/07`, `08`) ---
  const wUMin = -2.21;
  const wUMax = -0.88;
  const wVMin = -0.89;
  const wVMax = 2.11;
  const wUC = (wUMin + wUMax) * 0.5;
  const wVC = (wVMin + wVMax) * 0.5;
  const wW = wUMax - wUMin;
  const wD = wVMax - wVMin;

  addLocalGroundedBox('interiorDark', wUC, wVC, floorY + 0.02, wEaveY - 0.02, wW - 0.12, wD - 0.12);
  addLocalBox('glassGrid', wUC, wVC, floorY + 0.21, wW - 0.06, 0.18, wD - 0.06);
  addLocalGroundedBox('greyWall', wUC, wVC, floorY, floorY + 0.07, wW, wD);
  addLocalBox('greyWall', wUC, wVC, wEaveY - 0.03, wW, 0.06, wD);

  const wBays = 6;
  const wBayD = wD / wBays;
  for (let i = 0; i <= wBays; i++) {
    const pv = wVMin + i * wBayD;
    addLocalGroundedBox('greyWall', wUMin + 0.03, pv, floorY, wEaveY, 0.08, 0.08);
    addLocalGroundedBox('greyWall', wUMax - 0.03, pv, floorY, wEaveY, 0.08, 0.08);
    if (i < wBays) {
      const bv = pv + wBayD * 0.5;
      // Characteristic terracotta-red lower spandrel panel beneath each West window (`che/07`)
      addLocalGroundedBox('terracotta', wUMin + 0.02, bv, floorY + 0.06, floorY + 0.15, 0.05, wBayD - 0.08);
      if (i === 1 || i === 2 || i === 3) {
        addLocalBox('acCasing', wUMin - 0.03, bv - 0.08, floorY + 0.24, 0.07, 0.05, 0.07);
      }
    }
  }
  addHipRoof('roofCharcoal', wUMin, wUMax, wVMin, wVMax, wEaveY, 0.16, 0.12);

  // --- South Wing (facing South service road: `che/05`) ---
  const sUMin = -2.21;
  const sUMax = 2.21;
  const sVMin = 0.86;
  const sVMax = 2.11;
  const sUC = (sUMin + sUMax) * 0.5;
  const sVC = (sVMin + sVMax) * 0.5;
  const sW = sUMax - sUMin;
  const sD = sVMax - sVMin;

  addLocalGroundedBox('interiorDark', sUC, sVC, floorY + 0.02, wEaveY - 0.02, sW - 0.12, sD - 0.12);
  addLocalBox('glassGrid', sUC, sVC, floorY + 0.21, sW - 0.06, 0.18, sD - 0.06);
  addLocalGroundedBox('greyWall', sUC, sVC, floorY, floorY + 0.10, sW, sD);
  addLocalBox('greyWall', sUC, sVC, wEaveY - 0.03, sW, 0.06, sD);

  const sBays = 8;
  const sBayW = sW / sBays;
  for (let i = 0; i <= sBays; i++) {
    const pu = sUMin + i * sBayW;
    addLocalGroundedBox('greyWall', pu, sVMax - 0.03, floorY, wEaveY, 0.08, 0.08);
    addLocalGroundedBox('greyWall', pu, sVMin + 0.03, floorY, wEaveY, 0.08, 0.08);
  }
  // Terracotta-red/brown pitched roof visible from South service road (`che/05`)
  // Slightly stepped above West/East charcoal eaves to prevent coplanar corner overlap
  addHipRoof('roofTerra', sUMin + 0.04, sUMax - 0.04, sVMin, sVMax, wEaveY + 0.012, 0.17, 0.12);

  // --- East Wing (completing the courtyard ring) ---
  const eUMin = 0.94;
  const eUMax = 2.21;
  const eVMin = -0.89;
  const eVMax = 2.11;
  const eUC = (eUMin + eUMax) * 0.5;
  const eVC = (eVMin + eVMax) * 0.5;
  const eW = eUMax - eUMin;
  const eD = eVMax - eVMin;

  addLocalGroundedBox('interiorDark', eUC, eVC, floorY + 0.02, wEaveY - 0.02, eW - 0.12, eD - 0.12);
  addLocalBox('glassGrid', eUC, eVC, floorY + 0.21, eW - 0.06, 0.18, eD - 0.06);
  addLocalGroundedBox('greyWall', eUC, eVC, floorY, floorY + 0.07, eW, eD);
  addLocalBox('greyWall', eUC, eVC, wEaveY - 0.03, eW, 0.06, eD);

  for (let i = 0; i <= wBays; i++) {
    const pv = eVMin + i * wBayD;
    addLocalGroundedBox('greyWall', eUMax - 0.03, pv, floorY, wEaveY, 0.08, 0.08);
    addLocalGroundedBox('greyWall', eUMin + 0.03, pv, floorY, wEaveY, 0.08, 0.08);
    if (i < wBays) {
      const bv = pv + wBayD * 0.5;
      addLocalGroundedBox('terracotta', eUMax - 0.02, bv, floorY + 0.06, floorY + 0.15, 0.05, wBayD - 0.08);
    }
  }
  addHipRoof('roofCharcoal', eUMin, eUMax, eVMin, eVMax, wEaveY, 0.16, 0.12);

  return parts.buildGroup('che', mats);
}
