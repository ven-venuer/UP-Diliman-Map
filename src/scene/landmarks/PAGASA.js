import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo
} from './landmarkUtils.js';

function addWindowBay(parts, cx, cz, nx, nz, tx, tz, rotY, yBot, yTop, bayW, mats = {}) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const frameMat = mats.frame || 'frameDark';
  const glassMat = mats.glass || 'glassDark';
  const trimMat = mats.trim || 'concreteCream';

  // Recessed frame + dark glass pane
  parts.addBox(frameMat, bayW, h, 0.045, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox(glassMat, bayW - 0.04, h - 0.04, 0.048, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  // Central vertical mullion
  parts.addBox(frameMat, 0.022, h - 0.02, 0.056, cx + nx * 0.02, cy, cz + nz * 0.02, 0, rotY, 0);
  // Projecting concrete sill & sun-breaker hood
  parts.addBox(trimMat, bayW + 0.05, 0.028, 0.075, cx + nx * 0.032, yBot - 0.014, cz + nz * 0.032, 0, rotY, 0);
  parts.addBox(trimMat, bayW + 0.06, 0.028, 0.095, cx + nx * 0.042, yTop + 0.014, cz + nz * 0.042, 0, rotY, 0);
}

function addFacadeWindows(parts, ax, az, bx, bz, nx, nz, yBot, yTop, count, bayW = 0.26) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.35 || count <= 0) return;
  const tx = dx / len;
  const tz = dz / len;
  const rotY = -Math.atan2(dz, dx);

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = ax + dx * t;
    const pz = az + dz * t;
    addWindowBay(parts, px, pz, nx, nz, tx, tz, rotY, yBot, yTop, Math.min(bayW, (len / count) * 0.72));
  }
}

/**
 * Bespoke 1:1 low-poly model of PAGASA Astronomical Observatory (way-117163474).
 * Modeled from Street View references along A. Ma. Regidor St. & service road:
 * - Grounded 1-story white concrete admin/planetarium wing on exact OSM footprint
 * - Terracotta/maroon architectural accents, angled Modernist porch fins, & entrance steps
 * - Real recessed 3D windows with concrete sills & sun-breaker hoods
 * - Iconic white cylindrical observatory tower drum with recessed upper gallery/slit
 * - Hemispherical white observatory dome with retractable telescope shutter slit + track ribs
 * - Secondary low white dome drum on the WSW wing matching the dual-dome silhouette
 */
export function buildPAGASA(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const wallH = 0.44;
  const topY = floorY + wallH;

  // Local building axis along longest SSE edge (0 -> 1 in raw outer, find longest edge)
  let bestLen = 0;
  let ux = 0.8155;
  let uz = -0.5787;
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const l = Math.hypot(bx - ax, bz - az);
    if (l > bestLen) {
      bestLen = l;
      ux = (bx - ax) / l;
      uz = (bz - az) / l;
    }
  }
  // Ensure +u points ENE (+X)
  if (ux < 0) {
    ux = -ux;
    uz = -uz;
  }
  const vx = -uz;
  const vz = ux;
  const axisRotY = -Math.atan2(uz, ux);

  const toWorld = (u, v) => [
    b.cx + u * ux + v * vx,
    b.cz + u * uz + v * vz
  ];

  const parts = new PartCollector();

  // 1. Grounded plinth & main 1-story white concrete wing following exact OSM outer ring
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('whiteWall', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // Roof eave soffit, terracotta fascia band, and slate roof deck
  parts.add('eaveDark', makeExtrudedRingGeo(outer, holes, topY, topY + 0.025));
  parts.add('terracottaRed', makeExtrudedRingGeo(outer, holes, topY + 0.025, topY + 0.055));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, topY + 0.055, topY + 0.075));

  // 2. Real recessed 3D windows on all exterior walls (identified by outward normal)
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    // Outward normal for CCW ring in XZ (Y-up, Z-down-in-2D -> right-hand normal)
    const nx = dz / len;
    const nz = -dx / len;

    const winBot = floorY + 0.13;
    const winTop = floorY + 0.34;

    if (len > 2.0) {
      // Long SSE rear facade (6 bays)
      addFacadeWindows(parts, ax, az, bx, bz, nx, nz, winBot, winTop, 6, 0.27);
    } else if (len > 0.86 && nz < -0.5) {
      // Central projecting NNW bay: entrance door + flanking windows
      const midX = (ax + bx) * 0.5;
      const midZ = (az + bz) * 0.5;
      const tx = dx / len;
      const tz = dz / len;
      const rotY = -Math.atan2(dz, dx);

      // Left & right flanking windows
      addWindowBay(parts, midX - tx * 0.28, midZ - tz * 0.28, nx, nz, tx, tz, rotY, winBot, winTop, 0.22);
      addWindowBay(parts, midX + tx * 0.28, midZ + tz * 0.28, nx, nz, tx, tz, rotY, winBot, winTop, 0.22);

      // Recessed entrance double doors
      const doorH = 0.29;
      parts.addBox('terracottaRed', 0.26, doorH + 0.04, 0.05, midX + nx * 0.01, floorY + (doorH + 0.04) * 0.5, midZ + nz * 0.01, 0, rotY, 0);
      parts.addBox('glassDark', 0.20, doorH, 0.056, midX + nx * 0.016, floorY + doorH * 0.5, midZ + nz * 0.016, 0, rotY, 0);
      parts.addBox('frameDark', 0.018, doorH, 0.06, midX + nx * 0.02, floorY + doorH * 0.5, midZ + nz * 0.02, 0, rotY, 0);

      // Overhanging entrance canopy + terracotta fascia (clear of service road)
      parts.addBox('eaveDark', 0.88, 0.025, 0.20, midX + nx * 0.09, topY - 0.03, midZ + nz * 0.09, 0, rotY, 0);
      parts.addBox('whiteWall', 0.90, 0.045, 0.22, midX + nx * 0.09, topY + 0.005, midZ + nz * 0.09, 0, rotY, 0);
      parts.addBox('terracottaRed', 0.91, 0.024, 0.03, midX + nx * 0.19, topY + 0.01, midZ + nz * 0.19, 0, rotY, 0);

      // Angled Modernist terracotta-red porch fins (visible in NW/N Street View refs)
      for (const side of [-0.39, 0.39]) {
        const fx = midX + tx * side + nx * 0.13;
        const fz = midZ + tz * side + nz * 0.13;
        const fGround = getElevation(fx, fz) - 0.08;
        parts.addGroundedBox('terracottaRed', 0.055, fGround, topY - 0.02, 0.09, fx, fz, rotY);
      }

      // Grounded entrance steps stepping down to terrain
      for (let s = 0; s < 3; s++) {
        const stepDist = 0.055 + s * 0.065;
        const sx = midX + nx * stepDist;
        const sz = midZ + nz * stepDist;
        const sGround = getElevation(sx, sz) - 0.08;
        const sTop = floorY - s * 0.035;
        if (sTop > sGround + 0.01) {
          parts.addGroundedBox('concreteCream', 0.44 + s * 0.05, sGround, sTop, 0.08, sx, sz, rotY);
        }
      }
    } else if (len > 0.72) {
      // NNW side bays (east & west) and WSW/ENE end walls
      addFacadeWindows(parts, ax, az, bx, bz, nx, nz, winBot, winTop, 2, 0.25);
    }
  }

  // 3. Angled Modernist red porch fins along the ENE-North bay (seen in 08_n & 07_nw)
  for (const uPos of [0.68, 1.05]) {
    const [fx, fz] = toWorld(uPos, -0.22);
    const fGround = getElevation(fx, fz) - 0.08;
    parts.addGroundedBox('terracottaRed', 0.055, fGround, topY + 0.01, 0.14, fx, fz, axisRotY);
  }

  // 4. Iconic White Cylindrical Observatory Tower Drum + Hemispherical Dome + Shutter Slit
  // Placed cleanly on the ENE wing of PAGASA
  const [tx, tz] = toWorld(0.92, 0.26);
  const drumBaseY = floorY;
  const drumTopY = floorY + 0.94; // ~9.4m above floor
  const drumH = drumTopY - drumBaseY;
  const drumR = 0.42;

  // Main cylindrical drum
  parts.addCylinder('whiteWall', drumR, drumR + 0.02, drumH, 18, tx, drumBaseY + drumH * 0.5, tz);
  // Terracotta architectural collar band around mid-tower
  parts.addCylinder('terracottaRed', drumR + 0.018, drumR + 0.018, 0.14, 18, tx, topY + 0.10, tz);
  // Recessed upper observation gallery / vertical slit ring below dome
  parts.addCylinder('slitDark', drumR - 0.01, drumR - 0.01, 0.08, 18, tx, drumTopY - 0.09, tz);
  // Cantilevered upper gallery cornice ring
  parts.addCylinder('concreteCream', drumR + 0.045, drumR + 0.03, 0.055, 18, tx, drumTopY - 0.025, tz);

  // Hemispherical white observatory dome
  const domeR = 0.41;
  const domeGeo = new THREE.SphereGeometry(domeR, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  domeGeo.translate(tx, drumTopY, tz);
  parts.add('domeWhite', domeGeo);

  // Retractable telescope shutter slit (facing NNW toward sky/street) + raised track ribs
  const slitDirX = -vx;
  const slitDirZ = -vz;
  const slitRotY = axisRotY;
  // Slit dark recess along dome arc
  for (let s = 0; s < 5; s++) {
    const phi = 0.22 + s * 0.26; // from near base up toward zenith
    const rArc = domeR * Math.cos(phi) + 0.012;
    const yArc = drumTopY + domeR * Math.sin(phi);
    parts.addBox(
      'slitDark',
      0.11,
      0.11,
      0.045,
      tx + slitDirX * rArc,
      yArc,
      tz + slitDirZ * rArc,
      phi * 0.75,
      slitRotY,
      0
    );
    // Flanking shutter track ribs
    for (const side of [-0.072, 0.072]) {
      parts.addBox(
        'concreteCream',
        0.022,
        0.11,
        0.032,
        tx + slitDirX * (rArc + 0.005) + ux * side,
        yArc,
        tz + slitDirZ * (rArc + 0.005) + uz * side,
        phi * 0.75,
        slitRotY,
        0
      );
    }
  }

  // 5. Secondary low white dome drum on the WSW wing (matching dual-dome silhouette)
  const [sx, sz] = toWorld(-0.88, 0.25);
  const subDrumTopY = topY + 0.18;
  parts.addCylinder('whiteWall', 0.29, 0.30, 0.20, 16, sx, topY + 0.09, sz);
  parts.addCylinder('concreteCream', 0.315, 0.305, 0.04, 16, sx, subDrumTopY, sz);
  const subDomeGeo = new THREE.SphereGeometry(0.275, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  subDomeGeo.translate(sx, subDrumTopY + 0.01, sz);
  parts.add('domeWhite', subDomeGeo);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x9b968d, roughness: 0.9, flatShading: true }),
    whiteWall: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.84, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe3ddd1, roughness: 0.86, flatShading: true }),
    domeWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, flatShading: true }),
    terracottaRed: new THREE.MeshStandardMaterial({ color: 0x8b2e26, roughness: 0.84, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x525b66, roughness: 0.88, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x2b333d, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1f313e, roughness: 0.34, metalness: 0.2, flatShading: true }),
    slitDark: new THREE.MeshStandardMaterial({ color: 0x1a232e, roughness: 0.82, flatShading: true })
  };

  return parts.buildGroup(b.id || 'pagasa', mats);
}
