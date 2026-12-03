import * as THREE from 'three';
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

function addBriseSoleilBay(parts, cx, cz, nx, nz, tx, tz, rotY, yBot, yTop, bayW) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  // Dark recessed interior backing behind the screen
  parts.addBox('interiorDark', bayW, h, 0.024, cx - nx * 0.11, cy, cz - nz * 0.11, 0, rotY, 0);

  // Outer maroon/terracotta screen frame & lattice ribs
  const sx = cx - nx * 0.055;
  const sz = cz - nz * 0.055;
  const frameD = 0.042;
  parts.addBox('terracottaScreen', bayW, 0.02, frameD, sx, yBot + 0.01, sz, 0, rotY, 0);
  parts.addBox('terracottaScreen', bayW, 0.02, frameD, sx, yTop - 0.01, sz, 0, rotY, 0);

  const vCols = 3;
  for (let v = 1; v <= vCols; v++) {
    const off = ((v / (vCols + 1)) - 0.5) * bayW;
    parts.addBox('terracottaScreen', 0.016, h, frameD, sx + tx * off, cy, sz + tz * off, 0, rotY, 0);
  }
  const hRows = 5;
  for (let r = 1; r <= hRows; r++) {
    const ry = yBot + (r / (hRows + 1)) * h;
    parts.addBox('terracottaScreen', bayW, 0.015, frameD * 0.92, sx, ry, sz, 0, rotY, 0);
  }
}

function addGroundWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, winW) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const wx = cx - nx * 0.055;
  const wz = cz - nz * 0.055;
  parts.addBox('frameDark', winW, h, 0.026, wx, cy, wz, 0, rotY, 0);
  parts.addBox('glassDark', winW - 0.024, h - 0.024, 0.03, wx + nx * 0.004, cy, wz + nz * 0.004, 0, rotY, 0);
  parts.addBox('concreteTrim', winW + 0.03, 0.016, 0.04, wx + nx * 0.01, yBot - 0.008, wz + nz * 0.01, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of Benton Hall (osm-way-33782702).
 * - Preserves exact 4-vertex OSM outer footprint along M. Roxas Ave
 * - Grounded concrete plinth stepping down to the lower North lawn
 * - Recessed ground-floor concrete base with punched horizontal windows
 * - Signature 5-bay x 5-bay 2-story colonnade with slender white columns & maroon brise-soleil screens
 * - Projecting mid-fascia canopy with maroon top trim
 * - Recessed 3rd-story clerestory ribbon-window gallery
 * - Deep overhanging flat/low-pitched roof slab
 */
export function buildBentonHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;

  const baseTopY = floorY + 0.28;   // Ground-floor base (~2.8 m)
  const screenTopY = floorY + 0.88; // 2-story brise-soleil colonnade (~6.0 m)
  const fasciaTopY = floorY + 0.94; // Projecting mid-fascia band
  const clereTopY = floorY + 1.13;  // Recessed clerestory gallery (~1.9 m)

  const parts = new PartCollector();

  // 1. Grounded plinth & recessed ground-floor core
  const plinthOuter = offsetRing(outer, 0.03);
  const baseOuter = offsetRing(outer, -0.055);
  parts.add('plinth', makeExtrudedRingGeo(plinthOuter, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(baseOuter, holes, floorY, baseTopY));

  // Interior dark core behind the 2-story brise-soleil screens
  const coreOuter = offsetRing(outer, -0.12);
  parts.add('interiorDark', makeExtrudedRingGeo(coreOuter, holes, baseTopY, screenTopY));

  // Projecting mid-fascia canopy above the colonnade (with maroon top trim)
  const midFasciaOuter = offsetRing(outer, 0.06);
  parts.add('eaveDark', makeExtrudedRingGeo(midFasciaOuter, holes, screenTopY - 0.012, screenTopY + 0.008));
  parts.add('concreteTrim', makeExtrudedRingGeo(midFasciaOuter, holes, screenTopY + 0.008, fasciaTopY));
  parts.add('terracottaScreen', makeExtrudedRingGeo(offsetRing(outer, 0.065), holes, fasciaTopY, fasciaTopY + 0.016));

  // Recessed 3rd-story clerestory gallery
  const clereOuter = offsetRing(outer, -0.14);
  parts.add('wallCream', makeExtrudedRingGeo(clereOuter, holes, fasciaTopY + 0.016, clereTopY));

  // Deep overhanging roof slab & low-pitched roof cap
  const roofSoffitOuter = offsetRing(outer, 0.16);
  const roofFasciaOuter = offsetRing(outer, 0.18);
  const roofCapOuter = offsetRing(outer, 0.12);
  const roofDeckOuter = offsetRing(outer, -0.25);
  parts.add('eaveDark', makeExtrudedRingGeo(roofSoffitOuter, holes, clereTopY, clereTopY + 0.02));
  parts.add('concreteTrim', makeExtrudedRingGeo(roofFasciaOuter, holes, clereTopY + 0.02, clereTopY + 0.065));
  parts.add('roofSlate', makeExtrudedRingGeo(roofCapOuter, holes, clereTopY + 0.065, clereTopY + 0.10));
  parts.add('roofSlate', makeExtrudedRingGeo(roofDeckOuter, holes, clereTopY + 0.10, clereTopY + 0.13));

  // 2. Corner columns (placed once at each vertex so adjacent edges never overlap)
  const colH = screenTopY - floorY;
  const colCy = floorY + colH * 0.5;
  for (let i = 0; i < outer.length; i++) {
    const [vx, vz] = outer[i];
    const [px, pz] = outer[(i - 1 + outer.length) % outer.length];
    const [nxp, nzp] = outer[(i + 1) % outer.length];
    const dx = nxp - vx, dz = nzp - vz;
    const rotY = -Math.atan2(dz, dx);
    // Slight inward offset so column outer faces align cleanly with OSM edge
    const ix = (px - vx) / (Math.hypot(px - vx, pz - vz) || 1) + dx / (Math.hypot(dx, dz) || 1);
    const iz = (pz - vz) / (Math.hypot(px - vx, pz - vz) || 1) + dz / (Math.hypot(dx, dz) || 1);
    parts.addBox('concreteTrim', 0.075, colH, 0.075, vx + ix * 0.022, colCy, vz + iz * 0.022, 0, rotY, 0);
  }

  // 3. Per-edge 5-bay colonnade, brise-soleil screens, ground windows & clerestory ribbon
  let northEdge = null;
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const tx = dx / len, tz = dz / len;
    const nx = tz, nz = -tx;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    if (nz < -0.7) {
      northEdge = { midX, midZ, nx, nz, rotY };
    }

    const bays = 5;
    const bayStep = len / bays;

    // 4 intermediate slender white columns
    for (let c = 1; c < bays; c++) {
      const t = c / bays;
      const cx = ax + dx * t - nx * 0.015;
      const cz = az + dz * t - nz * 0.015;
      parts.addBox('concreteTrim', 0.058, colH, 0.068, cx, colCy, cz, 0, rotY, 0);
    }

    // Continuous concrete sill ledge separating ground floor from brise-soleil
    parts.addBox('concreteTrim', len - 0.04, 0.036, 0.08, midX - nx * 0.045, baseTopY, midZ - nz * 0.045, 0, rotY, 0);

    // 5 brise-soleil bays + ground-floor windows
    for (let bIdx = 0; bIdx < bays; bIdx++) {
      const t = (bIdx + 0.5) / bays;
      const bxPos = ax + dx * t;
      const bzPos = az + dz * t;
      addBriseSoleilBay(
        parts,
        bxPos,
        bzPos,
        nx,
        nz,
        tx,
        tz,
        rotY,
        baseTopY + 0.02,
        screenTopY - 0.01,
        bayStep - 0.07
      );
      addGroundWindow(
        parts,
        bxPos,
        bzPos,
        nx,
        nz,
        rotY,
        floorY + 0.11,
        floorY + 0.22,
        bayStep * 0.62
      );
    }

    // Recessed clerestory continuous ribbon glazing & mullions
    const clereGlassY = fasciaTopY + 0.016 + (clereTopY - (fasciaTopY + 0.016)) * 0.54;
    const clereGlassH = (clereTopY - fasciaTopY) * 0.58;
    const clereRecessX = midX - nx * 0.145;
    const clereRecessZ = midZ - nz * 0.145;
    parts.addBox('glassDark', len - 0.34, clereGlassH, 0.024, clereRecessX, clereGlassY, clereRecessZ, 0, rotY, 0);
    for (let m = 0; m <= bays; m++) {
      const mt = 0.08 + (m / bays) * 0.84;
      const mx = ax + dx * mt - nx * 0.15;
      const mz = az + dz * mt - nz * 0.15;
      parts.addBox('concreteTrim', 0.026, clereGlassH + 0.02, 0.034, mx, clereGlassY, mz, 0, rotY, 0);
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8f8a82, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xeae4d8, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.82, flatShading: true }),
    terracottaScreen: new THREE.MeshStandardMaterial({ color: 0x6f221e, roughness: 0.82, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x454b52, roughness: 0.82, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.9, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3340, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'benton-hall', mats);

  // 4. Crisp facade signage on North (M. Roxas Ave) mid-fascia
  if (northEdge) {
    const sign = makeFacadeSign('BENTON HALL', {
      w: 1.05,
      h: 0.05,
      bgColor: '#2c333b',
      textColor: '#ffffff',
      fontScale: 0.88
    });
    if (sign) {
      sign.position.set(
        northEdge.midX + northEdge.nx * 0.072,
        screenTopY + 0.034,
        northEdge.midZ + northEdge.nz * 0.072
      );
      sign.rotation.y = Math.atan2(northEdge.nx, northEdge.nz);
      group.add(sign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
