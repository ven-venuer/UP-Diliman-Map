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

function addRibbonBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2, finCols = 0) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.034, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.026, h - 0.026, 0.038, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.03);
    parts.addBox('frameDark', 0.016, h - 0.018, 0.044, cx + nx * 0.014 + tx * off, cy, cz + nz * 0.014 + tz * off, 0, rotY, 0);
  }
  for (let f = 0; f <= finCols; f++) {
    if (finCols <= 0) break;
    const off = (f / finCols - 0.5) * bayW;
    parts.addBox('concreteCream', 0.022, h + 0.04, 0.068, cx + nx * 0.03 + tx * off, cy, cz + nz * 0.03 + tz * off, 0, rotY, 0);
  }
  parts.addBox('concreteCream', bayW + 0.03, 0.02, 0.055, cx + nx * 0.02, yBot - 0.01, cz + nz * 0.02, 0, rotY, 0);
  parts.addBox('concreteCream', bayW + 0.038, 0.022, 0.072, cx + nx * 0.028, yTop + 0.01, cz + nz * 0.028, 0, rotY, 0);
}

function addPitchedRoofStrip(parts, cx, cz, len, depth, baseY, peakH, rotY, hasGableWall = false) {
  const halfD = depth * 0.5;
  const slopeAng = Math.atan2(peakH, halfD);
  const slopeLen = Math.hypot(halfD, peakH) + 0.08;
  const nx = Math.sin(rotY);
  const nz = Math.cos(rotY);

  // Eave soffit & fascia
  parts.addBox('eaveDark', len + 0.10, 0.018, depth + 0.12, cx, baseY + 0.005, cz, 0, rotY, 0);
  parts.addBox('concreteCream', len + 0.12, 0.032, depth + 0.14, cx, baseY + 0.024, cz, 0, rotY, 0);

  // Two opposing corrugated metal roof slopes
  const midOff = halfD * 0.5;
  const midY = baseY + 0.036 + peakH * 0.5;
  parts.addBox('roofMetal', len + 0.08, 0.024, slopeLen, cx + nx * midOff, midY, cz + nz * midOff, slopeAng, rotY, 0);
  parts.addBox('roofMetal', len + 0.08, 0.024, slopeLen, cx - nx * midOff, midY, cz - nz * midOff, -slopeAng, rotY, 0);
  parts.addBox('roofMetal', len + 0.08, 0.026, 0.05, cx, baseY + 0.038 + peakH, cz, 0, rotY, 0);

  if (hasGableWall) {
    parts.addBox('wallCream', len * 0.96, peakH * 0.65, depth * 0.35, cx, baseY + 0.03 + peakH * 0.32, cz, 0, rotY, 0);
  }
}

/**
 * 1:1 low-poly model of UP College of Architecture Building 2 (osm-rel-1749294).
 * - Preserves exact 12-vertex OSM outer footprint + 10-vertex interior courtyard hole
 * - Curved ochre-yellow NE entrance drum with overhanging flat canopy, recessed glass doors, & seal signage
 * - 2-story terracotta/red-brick clerestory volume behind the NE entrance drum
 * - 1-story cream-yellow NE gable wing (East) & NW ribbon-window studio wing (North) with low-pitched metal roofs
 * - 2-story white/cream SE wing with curved corner bay & deep portal curtain-wall bay
 * - 2-story cream-yellow SW & NW rear studio wings with horizontal ribbon windows & overhanging roofs
 * - Grounded plinth, NE forecourt turf mounds, & perimeter curb/apron
 */
export function buildArchBldg2(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.60;
  const floorY = maxY + 0.03; // ~0.103 world units (~1m above lowest SW slope, ~0.08 above NE forecourt)
  const h1 = 0.34; // ~3.4m 1-story studio height
  const h2 = 0.66; // ~6.6m 2-story wing height
  const top1Y = floorY + h1;
  const top2Y = floorY + h2;

  const parts = new PartCollector();

  // 1. Grounded plinth & 1-story base footprint preserving exact 2D OSM outer + courtyard hole
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, top1Y));

  // 2. Curved ochre-yellow NE entrance drum (vertices 0..7) + overhanging canopy + terracotta backdrop
  // Arc center roughly (-37.22, 26.86)
  for (let i = 0; i < 7; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Tall curved yellow wall (rises above 1-story eaves to ~5.6m)
    const drumH = i >= 2 ? 0.56 : 0.48;
    parts.addBox('wallYellow', len + 0.06, drumH, 0.14, midX - nx * 0.05, floorY + drumH * 0.5, midZ - nz * 0.05, 0, rotY, 0);
    // Dark coping cap on top of curved yellow wall
    parts.addBox('eaveDark', len + 0.07, 0.022, 0.16, midX - nx * 0.05, floorY + drumH + 0.011, midZ - nz * 0.05, 0, rotY, 0);

    // Overhanging entrance canopy at 1-story eave height
    parts.addBox('eaveDark', len + 0.08, 0.018, 0.28, midX + nx * 0.10, floorY + 0.305, midZ + nz * 0.10, 0, rotY, 0);
    parts.addBox('concreteCream', len + 0.10, 0.036, 0.30, midX + nx * 0.10, floorY + 0.332, midZ + nz * 0.10, 0, rotY, 0);
  }

  // Recessed glass main entrance & framing under NE canopy (between vertices 1..4)
  const entX = -37.14;
  const entZ = 26.32;
  const entRotY = -0.35;
  parts.addBox('frameDark', 0.56, 0.28, 0.05, entX, floorY + 0.14, entZ, 0, entRotY, 0);
  parts.addBox('glassDark', 0.48, 0.25, 0.06, entX, floorY + 0.13, entZ, 0, entRotY, 0);
  parts.addBox('concreteCream', 0.022, 0.26, 0.07, entX, floorY + 0.13, entZ, 0, entRotY, 0);

  // Terracotta / red-brick 2-story clerestory block rising behind the yellow curved drum
  const brickCx = -37.56;
  const brickCz = 27.08;
  const brickRotY = -0.72;
  parts.addBox('wallBrick', 1.55, 0.68, 1.15, brickCx, floorY + 0.34, brickCz, 0, brickRotY, 0);
  parts.addBox('eaveDark', 1.66, 0.022, 1.26, brickCx, floorY + 0.69, brickCz, 0.04, brickRotY, 0);
  parts.addBox('roofMetal', 1.68, 0.038, 1.28, brickCx, floorY + 0.72, brickCz, 0.04, brickRotY, 0);

  // 3. Process primary outer edges for 1-story & 2-story wings + facade bays
  for (let i = 7; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const tx = dx / len;
    const tz = dz / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    if (i === 7) {
      // NE Gable Wing (East side of entrance, len ~1.422)
      // 1-story cream-yellow wing with triangular gable pediment & pitched metal roof running SW into courtyard
      const wingD = 1.65;
      const wCx = midX - nx * (wingD * 0.5);
      const wCz = midZ - nz * (wingD * 0.5);
      addPitchedRoofStrip(parts, wCx, wCz, wingD, len + 0.08, top1Y, 0.14, rotY + Math.PI / 2, true);

      // Gable end triangular wall facing NE
      const gableW = len + 0.04;
      const gableH = 0.14;
      const shape = new THREE.Shape([
        new THREE.Vector2(-gableW * 0.5, 0),
        new THREE.Vector2(gableW * 0.5, 0),
        new THREE.Vector2(0, gableH)
      ]);
      const gGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
      gGeo.rotateY(rotY);
      gGeo.translate(midX - nx * 0.06, top1Y + 0.01, midZ - nz * 0.06);
      parts.add('wallCream', gGeo);

      // 3 vertical window bays on NE gable facade
      for (const t of [0.22, 0.5, 0.78]) {
        const px = ax + dx * t;
        const pz = az + dz * t;
        addRibbonBay(parts, px, pz, nx, nz, rotY, floorY + 0.10, floorY + 0.27, 0.28, 1, 0);
      }
    } else if (i === 8) {
      // SE 2-Story Wing (len ~4.236, facing SE)
      // Split into: NE 2-story portal/curtain-wall wing (t=0.04..0.52) + SE curved/bowed 2-story drum (t=0.54..0.96)
      const depth = 1.08;
      // NE half: 2-story white/cream concrete portal & large 2F curtain window
      const pSpan = len * 0.48;
      const pMidT = 0.27;
      const pCx = ax + dx * pMidT - nx * (depth * 0.5);
      const pCz = az + dz * pMidT - nz * (depth * 0.5);
      parts.addBox('wallWhite', pSpan, h2 - h1, depth, pCx, top1Y + (h2 - h1) * 0.5, pCz, 0, rotY, 0);
      parts.addBox('wallBrick', 0.14, h2, depth * 0.92, ax + dx * 0.04 - nx * (depth * 0.48), floorY + h2 * 0.5, az + dz * 0.04 - nz * (depth * 0.48), 0, rotY, 0);
      parts.addBox('eaveDark', pSpan + 0.16, 0.022, depth + 0.18, pCx, top2Y + 0.01, pCz, -0.04, rotY, 0);
      parts.addBox('roofMetal', pSpan + 0.18, 0.038, depth + 0.20, pCx, top2Y + 0.042, pCz, -0.04, rotY, 0);

      // 1F recessed colonnade/rail & 2F wide curtain window on NE half
      const pFaceX = ax + dx * pMidT;
      const pFaceZ = az + dz * pMidT;
      addRibbonBay(parts, pFaceX, pFaceZ, nx, nz, rotY, floorY + 0.06, floorY + 0.27, pSpan * 0.78, 5, 0);
      addRibbonBay(parts, pFaceX, pFaceZ, nx, nz, rotY, floorY + 0.35, floorY + 0.60, pSpan * 0.82, 6, 0);

      // SE half: 2-story curved/bowed white concrete drum
      const cSpan = len * 0.42;
      const cMidT = 0.75;
      const cCx = ax + dx * cMidT - nx * (depth * 0.42);
      const cCz = az + dz * cMidT - nz * (depth * 0.42);
      const segs = 5;
      for (let s = 0; s < segs; s++) {
        const u0 = (s / segs - 0.5) * cSpan;
        const u1 = ((s + 1) / segs - 0.5) * cSpan;
        const uMid = (u0 + u1) * 0.5;
        const bow0 = Math.cos((u0 / (cSpan * 0.55)) * (Math.PI * 0.45)) * 0.18;
        const bow1 = Math.cos((u1 / (cSpan * 0.55)) * (Math.PI * 0.45)) * 0.18;
        const bowMid = (bow0 + bow1) * 0.5;
        const segW = cSpan / segs + 0.04;
        const sx = ax + dx * cMidT + tx * uMid + nx * bowMid;
        const sz = az + dz * cMidT + tz * uMid + nz * bowMid;
        const sAng = rotY - Math.atan2(bow1 - bow0, cSpan / segs);

        parts.addBox('wallWhite', segW, h2, depth * 0.75, sx - nx * (depth * 0.36), floorY + h2 * 0.5, sz - nz * (depth * 0.36), 0, sAng, 0);
        parts.addBox('concreteCream', segW + 0.04, 0.028, 0.12, sx + nx * 0.04, top2Y + 0.014, sz + nz * 0.04, 0, sAng, 0);
        addRibbonBay(parts, sx, sz, nx, nz, sAng, floorY + 0.37, floorY + 0.57, segW * 0.86, 2, 0);
        if (s === 0 || s === 4) {
          addRibbonBay(parts, sx, sz, nx, nz, sAng, floorY + 0.16, floorY + 0.26, segW * 0.80, 2, 0);
        } else if (s === 2) {
          parts.addBox('frameDark', segW * 0.88, 0.24, 0.06, sx + nx * 0.01, floorY + 0.12, sz + nz * 0.01, 0, sAng, 0);
        }
      }
      parts.addBox('roofMetal', cSpan + 0.14, 0.036, depth + 0.12, cCx, top2Y + 0.065, cCz, -0.05, rotY, 0);
    } else if (i === 9 || i === 10) {
      // SW (edge 9, len ~5.71) & NW (edge 10, len ~4.43) 2-story rear studio wings
      const depth = 1.05;
      const wCx = midX - nx * (depth * 0.5);
      const wCz = midZ - nz * (depth * 0.5);
      parts.addBox('wallCream', len - 0.16, h2 - h1, depth, wCx, top1Y + (h2 - h1) * 0.5, wCz, 0, rotY, 0);
      addPitchedRoofStrip(parts, wCx, wCz, len + 0.06, depth + 0.06, top2Y, 0.11, rotY, false);

      const bays = i === 9 ? 6 : 5;
      for (let j = 0; j < bays; j++) {
        const t = 0.08 + ((j + 0.5) / bays) * 0.84;
        const px = ax + dx * t;
        const pz = az + dz * t;
        // 1F horizontal ribbon window + 2F tall studio window with vertical mullions
        addRibbonBay(parts, px, pz, nx, nz, rotY, floorY + 0.14, floorY + 0.27, 0.62, 2, 0);
        addRibbonBay(parts, px, pz, nx, nz, rotY, floorY + 0.37, floorY + 0.58, 0.62, 2, 2);
      }
    } else if (i === 11) {
      // NW Front 1-story studio wing (to the right of yellow entrance in Street View, len ~2.844)
      const depth = 1.15;
      const wCx = midX - nx * (depth * 0.5);
      const wCz = midZ - nz * (depth * 0.5);
      addPitchedRoofStrip(parts, wCx, wCz, len + 0.08, depth + 0.08, top1Y, 0.13, rotY, false);

      // Continuous horizontal ribbon windows with white vertical fins/mullions
      const bays = 4;
      for (let j = 0; j < bays; j++) {
        const t = 0.08 + ((j + 0.5) / bays) * 0.84;
        const px = ax + dx * t;
        const pz = az + dz * t;
        addRibbonBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.28, 0.52, 2, 2);
      }
    }
  }

  // 4. Grounded NE forecourt apron & signature green turf mounds in front of yellow drum
  const apronX = -36.95;
  const apronZ = 25.85;
  const apronDemY = getElevation(apronX, apronZ);
  parts.addGroundedBox('plinth', 2.4, subBotY, apronDemY + 0.015, 1.2, apronX, apronZ, -0.71);
  // Green lawn pad & two signature geometric turf mounds visible in Street View 02
  const turfX = -36.55;
  const turfZ = 25.45;
  const turfY = getElevation(turfX, turfZ);
  parts.addBox('lawnGreen', 1.15, 0.025, 0.68, turfX, turfY + 0.012, turfZ, 0, -0.71, 0);
  parts.addBox('lawnGreen', 0.18, 0.075, 0.18, turfX - 0.14, turfY + 0.048, turfZ + 0.10, 0, -0.71, 0);
  parts.addBox('lawnGreen', 0.18, 0.075, 0.18, turfX + 0.14, turfY + 0.048, turfZ - 0.10, 0, -0.71, 0);
  parts.addCylinder('wallBrick', 0.15, 0.16, 0.055, 10, turfX + 0.05, turfY + 0.03, turfZ - 0.14, 0);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xebe1c8, roughness: 0.86, flatShading: true }),
    wallWhite: new THREE.MeshStandardMaterial({ color: 0xf0eee9, roughness: 0.84, flatShading: true }),
    wallYellow: new THREE.MeshStandardMaterial({ color: 0xe2a51d, roughness: 0.80, flatShading: true }),
    wallBrick: new THREE.MeshStandardMaterial({ color: 0x9b4633, roughness: 0.88, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.82, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0xbcc3c8, roughness: 0.72, metalness: 0.14, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x24292f, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x22282e, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d3340, roughness: 0.35, metalness: 0.22, flatShading: true }),
    lawnGreen: new THREE.MeshStandardMaterial({ color: 0x4f8e3d, roughness: 0.92, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'arch-bldg-2', mats);

  // 5. Crisp 3D seal + signage on the curved yellow NE entrance wall
  const sign = makeFacadeSign('COLLEGE OF ARCHITECTURE', {
    w: 0.44,
    h: 0.24,
    color: '#201e1c',
    sealColor: '#231f20',
    sealRing: '#231f20',
    fontScale: 0.85
  });
  if (sign) {
    sign.position.set(-36.74, floorY + 0.23, 26.42);
    sign.rotation.y = 1.02;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
