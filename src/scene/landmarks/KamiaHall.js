import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  FoliageCollector,
  PartCollector,
  cleanRingCCW,
  findEntranceEdge,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Builds a low-pitched 4-slope hipped roof prism over an axis-aligned rectangle.
 */
function makeHippedRoofGeo(xMin, xMax, zMin, zMax, baseY, peakY, overhang = 0.08) {
  const x0 = xMin - overhang;
  const x1 = xMax + overhang;
  const z0 = zMin - overhang;
  const z1 = zMax + overhang;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;

  // Ridge runs along the longer axis
  let rx0, rx1, rz0, rz1;
  if (d >= w) {
    const inset = Math.min(w * 0.45, d * 0.25);
    rx0 = cx;
    rx1 = cx;
    rz0 = z0 + inset;
    rz1 = z1 - inset;
  } else {
    const inset = Math.min(d * 0.45, w * 0.25);
    rx0 = x0 + inset;
    rx1 = x1 - inset;
    rz0 = cz;
    rz1 = cz;
  }

  const pts = [
    x0, baseY, z0,  x1, baseY, z0,  rx1, peakY, rz0,
    x0, baseY, z0,  rx1, peakY, rz0, rx0, peakY, rz0,
    x1, baseY, z0,  x1, baseY, z1,  rx1, peakY, rz1,
    x1, baseY, z0,  rx1, peakY, rz1, rx1, peakY, rz0,
    x1, baseY, z1,  x0, baseY, z1,  rx0, peakY, rz1,
    x1, baseY, z1,  rx0, peakY, rz1, rx1, peakY, rz1,
    x0, baseY, z1,  x0, baseY, z0,  rx0, peakY, rz0,
    x0, baseY, z1,  rx0, peakY, rz0, rx0, peakY, rz1
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds 2-storey Kamia Hall facade bays along an exterior wall edge:
 * maroon lower spandrel bands, continuous dark-framed ribbon windows with mullions,
 * vertical cream concrete piers, and crisp horizontal floor/eave bands.
 */
function addKamiaFacadeEdge(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, isEntranceWall) {
  const bayCount = Math.max(1, Math.round(len / 0.42));
  const bayW = len / bayCount;
  const tx = dx / len;
  const tz = dz / len;

  for (let fl = 0; fl < stories; fl++) {
    const fy = floorY + fl * floorH;
    const spandrelH = 0.115;
    const winBot = fy + spandrelH;
    const winTop = fy + floorH - 0.032;
    const winH = winTop - winBot;
    const winCy = (winBot + winTop) * 0.5;

    // Maroon / brick-red lower spandrel band on both storeys (skip center bay on ground entrance)
    if (isEntranceWall && fl === 0 && len > 1.2) {
      for (const side of [-1, 1]) {
        const segLen = len * 0.28;
        const sx = (ax + dx * 0.5) + tx * (side * (len * 0.36)) + nx * 0.012;
        const sz = (az + dz * 0.5) + tz * (side * (len * 0.36)) + nz * 0.012;
        parts.addBox('spandrelMaroon', segLen, spandrelH, 0.026, sx, fy + spandrelH * 0.5, sz, 0, rotY, 0);
      }
    } else {
      const mx = ax + dx * 0.5 + nx * 0.012;
      const mz = az + dz * 0.5 + nz * 0.012;
      parts.addBox('spandrelMaroon', len - 0.02, spandrelH, 0.026, mx, fy + spandrelH * 0.5, mz, 0, rotY, 0);
    }

    // Window bays + vertical cream concrete piers
    for (let j = 0; j < bayCount; j++) {
      const t = (j + 0.5) / bayCount;
      const bx = ax + dx * t;
      const bz = az + dz * t;

      // Skip ground-floor center bay on entrance wall for double lobby doors
      const skipForDoor = isEntranceWall && fl === 0 && Math.abs(t - 0.5) < 0.22;
      if (!skipForDoor) {
        parts.addBox('frameDark', bayW - 0.04, winH, 0.022, bx + nx * 0.01, winCy, bz + nz * 0.01, 0, rotY, 0);
        parts.addBox('glassDark', bayW - 0.065, winH - 0.024, 0.026, bx + nx * 0.013, winCy, bz + nz * 0.013, 0, rotY, 0);
        // Horizontal awning-window transom bar
        parts.addBox('frameDark', bayW - 0.05, 0.014, 0.03, bx + nx * 0.016, winCy + 0.01, bz + nz * 0.016, 0, rotY, 0);
      }

      // Vertical cream concrete pier between bays
      if (j > 0) {
        const px = ax + dx * (j / bayCount);
        const pz = az + dz * (j / bayCount);
        parts.addBox('concreteCream', 0.036, floorH - 0.01, 0.046, px + nx * 0.022, fy + floorH * 0.5, pz + nz * 0.022, 0, rotY, 0);
      }
    }

    // Corner pilasters
    for (const endT of [0.02, 0.98]) {
      parts.addBox(
        'concreteCream',
        0.052,
        floorH,
        0.05,
        ax + tx * (len * endT) + nx * 0.022,
        fy + floorH * 0.5,
        az + tz * (len * endT) + nz * 0.022,
        0,
        rotY,
        0
      );
    }
  }

  // Horizontal cream concrete floor slab band & overhanging roof fascia/soffit
  for (let fl = 1; fl <= stories; fl++) {
    const sy = floorY + fl * floorH;
    const isRoof = fl === stories;
    const midX = ax + dx * 0.5;
    const midZ = az + dz * 0.5;
    parts.addBox(
      'concreteCream',
      len + (isRoof ? 0.14 : 0.05),
      isRoof ? 0.055 : 0.048,
      isRoof ? 0.12 : 0.056,
      midX + nx * (isRoof ? 0.05 : 0.024),
      sy,
      midZ + nz * (isRoof ? 0.05 : 0.024),
      0,
      rotY,
      0
    );
    if (isRoof) {
      parts.addBox('eaveDark', len + 0.12, 0.022, 0.10, midX + nx * 0.045, sy - 0.032, midZ + nz * 0.045, 0, rotY, 0);
    }
  }
}

/**
 * Adds the East covered walkway / porte-cochere canopy & raised entry apron
 * extending from the East lobby projection toward the parking/service driveway.
 */
function addEastCoveredWalkway(parts, foliage, ent, floorY, subBotY) {
  const { midX, midZ, nx, nz, tx, tz, faceYaw } = ent;
  const canopyDepth = 0.96;
  const canopySpan = 1.42;
  const cx = midX + nx * (canopyDepth * 0.5);
  const cz = midZ + nz * (canopyDepth * 0.5);

  const apronDem = getElevation(midX + nx * 0.85, midZ + nz * 0.85);
  const apronY = Math.max(apronDem + 0.02, floorY - 0.12);

  // Grounded concrete entry apron & step risers up to lobby floorY
  parts.addGroundedBox('plinth', canopySpan + 0.24, subBotY, apronY, canopyDepth + 0.22, cx, cz, faceYaw);
  parts.addGroundedBox('concreteTrim', canopySpan * 0.72, apronY - 0.02, floorY - 0.02, 0.34, midX + nx * 0.17, midZ + nz * 0.17, faceYaw);

  // Recessed lobby double glass doors
  parts.addBox('frameDark', 0.44, 0.26, 0.05, midX + nx * 0.015, floorY + 0.13, midZ + nz * 0.015, 0, faceYaw, 0);
  parts.addBox('glassDark', 0.38, 0.23, 0.056, midX + nx * 0.02, floorY + 0.125, midZ + nz * 0.02, 0, faceYaw, 0);

  // Slender steel posts supporting the covered walkway (2 rows of 3 posts)
  const deckY = floorY + 0.31;
  const postH = deckY - apronY;
  for (const uFrac of [-0.42, 0.42]) {
    for (const vFrac of [0.35, 0.65, 0.92]) {
      const px = midX + nx * (canopyDepth * vFrac) + tx * (canopySpan * uFrac);
      const pz = midZ + nz * (canopyDepth * vFrac) + tz * (canopySpan * uFrac);
      parts.addBox('steelPost', 0.026, postH, 0.026, px, apronY + postH * 0.5, pz, 0, faceYaw, 0);
    }
  }

  // Canopy roof deck, cream fascia trim & dark soffit
  parts.addBox('eaveDark', canopySpan + 0.08, 0.02, canopyDepth + 0.04, cx, deckY - 0.012, cz, 0, faceYaw, 0);
  parts.addBox('concreteCream', canopySpan + 0.14, 0.048, canopyDepth + 0.10, cx, deckY + 0.018, cz, 0, faceYaw, 0);
  parts.addBox('roofGreen', canopySpan + 0.10, 0.024, canopyDepth + 0.06, cx, deckY + 0.05, cz, 0, faceYaw, 0);

  // Curbed planter island on the South side of the covered walkway (visible in Street View)
  const plX = midX + nx * 0.65 - tx * 0.92;
  const plZ = midZ + nz * 0.65 - tz * 0.92;
  const plDem = getElevation(plX, plZ);
  parts.addGroundedBox('concreteTrim', 0.42, subBotY, plDem + 0.035, 0.46, plX, plZ, faceYaw);
  foliage.addShrub(plX, plDem + 0.035, plZ, 0.12);
}

/**
 * Bespoke 1:1 low-poly model of Kamia Residence Hall (osm-way-40671357).
 * Modeled from Quirino Ave & service driveway Street View references:
 * - Exact 16-vertex H-shaped 2D OSM footprint with East lobby projection
 * - 2-storey cream concrete wings with signature maroon lower spandrel bands & awning windows
 * - Low-pitched muted green-slate hipped roofs with overhanging cream eaves & dark soffits
 * - North-end 2nd-floor exterior metal balcony railing & East covered walkway porte-cochere
 */
export function buildKamiaHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW).filter(h => h.length >= 3);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.03;
  const stories = 2;
  const floorH = 0.34;
  const wallH = stories * floorH; // 0.68 (6.8m)
  const topY = floorY + wallH;

  const parts = new PartCollector();
  const foliage = new FoliageCollector(40671);

  // 1. Grounded plinth, cream concrete wall core, and base eave deck on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.02));
  parts.add('concreteCream', makeExtrudedRingGeo(outer, holes, floorY, topY));
  parts.add('roofGreen', makeExtrudedRingGeo(outer, holes, topY, topY + 0.035));

  // 2. Low-pitched hipped roofs over each wing of the H-shaped footprint
  const roofBaseY = topY + 0.025;
  parts.add('roofGreen', makeHippedRoofGeo(18.05, 19.76, 18.08, 27.33, roofBaseY, roofBaseY + 0.24, 0.09)); // West wing
  parts.add('roofGreen', makeHippedRoofGeo(20.55, 22.22, 21.17, 27.40, roofBaseY, roofBaseY + 0.24, 0.09)); // East wing
  parts.add('roofGreen', makeHippedRoofGeo(19.70, 20.65, 22.98, 24.60, roofBaseY, roofBaseY + 0.20, 0.06)); // Center link
  parts.add('roofGreen', makeHippedRoofGeo(22.15, 22.85, 22.82, 24.78, roofBaseY, roofBaseY + 0.16, 0.07)); // East lobby

  // 3. Facade bays per exterior edge
  const ent = findEntranceEdge(outer, b.cx, b.cz, 1, 0);
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const isEntranceWall = Boolean(ent && ent.edgeIdx === i);

    addKamiaFacadeEdge(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, isEntranceWall);

    // North-facing gable end of West wing (Quirino Ave side): 2nd-floor exterior balcony railing
    const midZ = (az + bz) * 0.5;
    if (nz < -0.8 && midZ < 18.5 && len > 1.2) {
      const balcLen = len * 0.56;
      const balcX = ax + dx * 0.68 + nx * 0.07;
      const balcZ = az + dz * 0.68 + nz * 0.07;
      const balcY = floorY + floorH;
      parts.addBox('concreteCream', balcLen, 0.03, 0.13, balcX, balcY, balcZ, 0, rotY, 0);
      parts.addBox('steelPost', balcLen, 0.016, 0.016, balcX + nx * 0.055, balcY + 0.095, balcZ + nz * 0.055, 0, rotY, 0);
      for (const frac of [-0.45, -0.15, 0.15, 0.45]) {
        parts.addBox(
          'steelPost',
          0.014,
          0.095,
          0.014,
          balcX + (dx / len) * (balcLen * frac) + nx * 0.055,
          balcY + 0.048,
          balcZ + (dz / len) * (balcLen * frac) + nz * 0.055,
          0,
          rotY,
          0
        );
      }
    }
  }

  // 4. East entrance covered walkway & planter island
  if (ent) {
    addEastCoveredWalkway(parts, foliage, ent, floorY, subBotY);
  }

  const mats = {
    plinth: new THREE.MeshLambertMaterial({ color: 0x8a847a, flatShading: true }),
    concreteCream: new THREE.MeshLambertMaterial({ color: 0xe6dfd3, flatShading: true }),
    concreteTrim: new THREE.MeshLambertMaterial({ color: 0xd0c8ba, flatShading: true }),
    spandrelMaroon: new THREE.MeshLambertMaterial({ color: 0x7b2d26, flatShading: true }),
    frameDark: new THREE.MeshLambertMaterial({ color: 0x262d33, flatShading: true }),
    glassDark: new THREE.MeshLambertMaterial({ color: 0x1c2a35, flatShading: true }),
    steelPost: new THREE.MeshLambertMaterial({ color: 0xc2beb4, flatShading: true }),
    eaveDark: new THREE.MeshLambertMaterial({ color: 0x24282d, flatShading: true }),
    roofGreen: new THREE.MeshLambertMaterial({ color: 0x4b5e54, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'kamia-hall', mats);
  const shrubMesh = foliage.buildMesh();
  if (shrubMesh) group.add(shrubMesh);

  if (ent) {
    const sign = makeFacadeSign('KAMIA RESIDENCE HALL', 0.86, 0.11, {
      bgColor: '#7b2d26',
      textColor: '#f5efe6',
      borderColor: '#e6dfd3',
      fontScale: 0.9
    });
    if (sign) {
      sign.position.set(
        ent.midX + ent.nx * 1.03,
        floorY + 0.33,
        ent.midZ + ent.nz * 1.03
      );
      sign.rotation.y = ent.faceYaw;
      group.add(sign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
