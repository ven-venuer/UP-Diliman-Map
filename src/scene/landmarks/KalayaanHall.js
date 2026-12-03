import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  findEntranceEdge,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Adds a 3-storey brise-soleil dormitory facade bay along an exterior edge:
 * horizontal cream concrete floor slabs, vertical sun-breaker fins,
 * horizontal upper louvers, and recessed dark glass over maroon spandrels.
 */
function addLouveredBayRun(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories) {
  const bayCount = Math.max(1, Math.round(len / 0.25));
  const bayW = len / bayCount;
  const tx = dx / len;
  const tz = dz / len;

  for (let fl = 0; fl < stories; fl++) {
    const fy = floorY + fl * floorH;
    const winBot = fy + 0.135;
    const winTop = fy + floorH - 0.035;
    const winH = winTop - winBot;
    const winCy = (winBot + winTop) * 0.5;

    for (let j = 0; j < bayCount; j++) {
      const t = (j + 0.5) / bayCount;
      const bx = ax + dx * t;
      const bz = az + dz * t;

      // Dark window glass recessed slightly proud of maroon wall core
      parts.addBox('glassDark', bayW - 0.045, winH, 0.025, bx + nx * 0.012, winCy, bz + nz * 0.012, 0, rotY, 0);

      // Two horizontal sun-breaker louvers across the upper window
      for (const frac of [0.38, 0.72]) {
        parts.addBox(
          'louverGrey',
          bayW - 0.036,
          0.016,
          0.045,
          bx + nx * 0.03,
          winBot + winH * frac,
          bz + nz * 0.03,
          0,
          rotY,
          0
        );
      }

      // Vertical brise-soleil concrete fin at bay boundary
      if (j > 0) {
        const fx = ax + dx * (j / bayCount);
        const fz = az + dz * (j / bayCount);
        parts.addBox(
          'concreteCream',
          0.026,
          floorH - 0.02,
          0.068,
          fx + nx * 0.034,
          fy + floorH * 0.5,
          fz + nz * 0.034,
          0,
          rotY,
          0
        );
      }
    }

    // End pilasters at edge corners
    for (const endT of [0.02, 0.98]) {
      parts.addBox(
        'concreteCream',
        0.042,
        floorH - 0.01,
        0.072,
        ax + tx * (len * endT) + nx * 0.034,
        fy + floorH * 0.5,
        az + tz * (len * endT) + nz * 0.034,
        0,
        rotY,
        0
      );
    }
  }
}

/**
 * Adds the red-brick end-wing West facade with cream vertical corner pilasters,
 * recessed stairwell/window stack, and projecting maroon balcony planter boxes.
 */
function addBrickWingFront(parts, midX, midZ, nx, nz, len, rotY, floorY, floorH, stories) {
  const topY = floorY + stories * floorH;
  const wallH = stories * floorH;

  // Brick cladding panel flush over the West end-wall
  parts.addBox('brickRed', len + 0.02, wallH, 0.045, midX + nx * 0.018, floorY + wallH * 0.5, midZ + nz * 0.018, 0, rotY, 0);

  // Crisp cream concrete corner pilasters
  const tx = -nz;
  const tz = nx;
  for (const s of [-1, 1]) {
    const px = midX + tx * (s * (len * 0.5 - 0.045)) + nx * 0.034;
    const pz = midZ + tz * (s * (len * 0.5 - 0.045)) + nz * 0.034;
    parts.addBox('concreteCream', 0.09, wallH + 0.03, 0.065, px, floorY + wallH * 0.5, pz, 0, rotY, 0);
  }

  // Stacked cream-framed window/stair openings + projecting maroon planter boxes
  const winW = Math.min(0.32, len * 0.3);
  for (let fl = 0; fl < stories; fl++) {
    const fy = floorY + fl * floorH;
    const wy = fy + floorH * 0.52;
    parts.addBox('concreteCream', winW + 0.06, floorH * 0.66, 0.055, midX + nx * 0.038, wy, midZ + nz * 0.038, 0, rotY, 0);
    parts.addBox('glassDark', winW, floorH * 0.54, 0.062, midX + nx * 0.044, wy, midZ + nz * 0.044, 0, rotY, 0);

    if (fl >= 1) {
      // Signature projecting maroon balcony / planter box on upper floors
      parts.addBox(
        'maroonTrim',
        winW + 0.12,
        0.11,
        0.11,
        midX + nx * 0.075,
        fy + 0.075,
        midZ + nz * 0.075,
        0,
        rotY,
        0
      );
    }
  }

  // Top roof fascia over brick wing
  parts.addBox('concreteCream', len + 0.08, 0.075, 0.085, midX + nx * 0.036, topY + 0.02, midZ + nz * 0.036, 0, rotY, 0);
}

/**
 * Adds the sculptural V-pier cantilevered porte-cochere canopy on the West entrance.
 */
function addPorteCochere(parts, ent, floorY, subBotY) {
  const { midX, midZ, nx, nz, tx, tz, faceYaw } = ent;
  const canopyDepth = 0.78;
  const canopySpan = 1.05;
  const deckY = floorY + 0.34;
  const frontDist = canopyDepth;
  const cx = midX + nx * (canopyDepth * 0.52);
  const cz = midZ + nz * (canopyDepth * 0.52);

  // Grounded entry apron & low steps
  const apronDem = getElevation(midX + nx * 0.5, midZ + nz * 0.5);
  const apronY = Math.max(apronDem + 0.015, floorY - 0.035);
  parts.addGroundedBox('concreteTrim', canopySpan + 0.35, subBotY, apronY, canopyDepth + 0.25, cx, cz, faceYaw);
  parts.addBox('concreteCream', canopySpan * 0.72, 0.045, 0.28, midX + nx * 0.14, floorY - 0.01, midZ + nz * 0.14, 0, faceYaw, 0);

  // Recessed dark-framed glass entrance lobby doors
  parts.addBox('frameDark', 0.44, 0.27, 0.05, midX + nx * 0.015, floorY + 0.135, midZ + nz * 0.015, 0, faceYaw, 0);
  parts.addBox('glassDark', 0.38, 0.24, 0.056, midX + nx * 0.02, floorY + 0.13, midZ + nz * 0.02, 0, faceYaw, 0);

  // Two sculptural V-shaped / flared cream concrete piers on North & South sides
  for (const side of [-1, 1]) {
    const px = midX + nx * (frontDist * 0.72) + tx * (side * canopySpan * 0.42);
    const pz = midZ + nz * (frontDist * 0.72) + tz * (side * canopySpan * 0.42);
    // Grounded pier base
    parts.addGroundedBox('concreteCream', 0.11, subBotY, apronY + 0.06, 0.11, px, pz, faceYaw);

    // Front & rear angled V-struts rising from base to canopy fascia
    const strutH = deckY - apronY;
    const strutLen = Math.hypot(strutH, 0.18);
    parts.addBox(
      'concreteCream',
      0.065,
      strutLen,
      0.075,
      px + nx * 0.09,
      apronY + strutH * 0.5,
      pz + nz * 0.09,
      0.42,
      faceYaw,
      0
    );
    parts.addBox(
      'concreteCream',
      0.065,
      strutLen,
      0.075,
      px - nx * 0.11,
      apronY + strutH * 0.5,
      pz - nz * 0.11,
      -0.46,
      faceYaw,
      0
    );
  }

  // Flat cantilevered concrete canopy perimeter beam
  parts.addBox('concreteCream', canopySpan + 0.16, 0.075, canopyDepth + 0.08, cx, deckY, cz, 0, faceYaw, 0);
  parts.addBox('eaveDark', canopySpan + 0.1, 0.02, canopyDepth + 0.02, cx, deckY - 0.036, cz, 0, faceYaw, 0);

  // Sloped corrugated slate-grey central canopy roof rising toward the 2nd floor
  parts.addBox(
    'canopyMetal',
    canopySpan * 0.66,
    0.035,
    canopyDepth * 0.92,
    midX + nx * (canopyDepth * 0.48),
    deckY + 0.075,
    midZ + nz * (canopyDepth * 0.48),
    -0.22,
    faceYaw,
    0
  );
}

/**
 * Bespoke 1:1 low-poly model of Kalayaan Residence Hall (osm-rel-536071).
 * Built from Street View references along A. Roces Sr. Ave and Laurel Ave:
 * - Exact 2D OSM footprint with central courtyard hole and 3-projection West facade
 * - 3-storey maroon/cream concrete dormitory wings with rhythmic brise-soleil fins & horizontal louvers
 * - Warm red-brick NW & SW projecting end-wings with cream corner pilasters & maroon balcony boxes
 * - Sculptural V-pier cantilevered porte-cochere canopy at the central West entrance
 */
export function buildKalayaanHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW).filter(h => h.length >= 3);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.5;
  const floorY = maxY + 0.03;
  const stories = 3;
  const floorH = 0.36;
  const wallH = stories * floorH; // 1.08 (10.8m)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth, solid maroon recessed wall core, and flat slate roof cap on exact OSM polygon
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.02));
  parts.add('wallMaroon', makeExtrudedRingGeo(outer, holes, floorY, topY));
  parts.add('eaveDark', makeExtrudedRingGeo(outer, holes, topY, topY + 0.03));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, topY + 0.03, topY + 0.07));

  // 2. Facade detailing per exterior edge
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
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Identify West-facing brick end-wings (NW wing z < -55.45, SW wing z > -52.88, x < 2.7)
    const isWestFacing = nx < -0.7 && Math.abs(nz) < 0.3;
    const isWestBrickWing = isWestFacing && midX < 2.75 && (midZ < -55.4 || midZ > -52.9);

    if (isWestBrickWing) {
      addBrickWingFront(parts, midX, midZ, nx, nz, len, rotY, floorY, floorH, stories);
      continue;
    }

    // Side brick cladding on the NW & SW projecting wing flanks (x < 3.16)
    const isWingSide = Math.abs(nz) > 0.8 && midX < 3.16 && (midZ < -55.45 || midZ > -52.88);
    if (isWingSide) {
      parts.addBox('brickRed', len + 0.02, wallH, 0.035, midX + nx * 0.015, floorY + wallH * 0.5, midZ + nz * 0.015, 0, rotY, 0);
    }

    // Horizontal cream concrete floor slab bands & roof fascia
    for (let fl = 0; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      const isRoof = fl === stories;
      parts.addBox(
        'concreteCream',
        len + 0.06,
        isRoof ? 0.075 : 0.062,
        isRoof ? 0.085 : 0.068,
        midX + nx * (isRoof ? 0.036 : 0.028),
        sy,
        midZ + nz * (isRoof ? 0.036 : 0.028),
        0,
        rotY,
        0
      );
    }

    if (!isWingSide) {
      addLouveredBayRun(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories);
    }
  }

  // 3. Courtyard interior hole floor bands so the inner lightwell reads cleanly from above
  for (const hole of holes) {
    for (let i = 0; i < hole.length; i++) {
      const [ax, az] = hole[i];
      const [bx, bz] = hole[(i + 1) % hole.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.3) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const rotY = -Math.atan2(dz, dx);
      const midX = (ax + bx) * 0.5;
      const midZ = (az + bz) * 0.5;
      for (let fl = 1; fl <= stories; fl++) {
        parts.addBox(
          'concreteCream',
          len + 0.04,
          0.055,
          0.05,
          midX + nx * 0.02,
          floorY + fl * floorH,
          midZ + nz * 0.02,
          0,
          rotY,
          0
        );
      }
    }
  }

  // 4. Sculptural West Porte-Cochere & Entrance Canopy
  const ent = findEntranceEdge(outer, b.cx, b.cz, -1, 0);
  if (ent) {
    addPorteCochere(parts, ent, floorY, subBotY);
  }

  // 5. Subtle rooftop stair/water-tank bulkhead on the East rear wing
  parts.addBox('concreteCream', 0.9, 0.2, 0.55, 7.6, topY + 0.16, -54.2, 0, 0, 0);
  parts.addBox('roofSlate', 0.96, 0.04, 0.61, 7.6, topY + 0.27, -54.2, 0, 0, 0);

  const mats = {
    plinth: new THREE.MeshLambertMaterial({ color: 0x8b857b, flatShading: true }),
    wallMaroon: new THREE.MeshLambertMaterial({ color: 0x5c2224, flatShading: true }),
    maroonTrim: new THREE.MeshLambertMaterial({ color: 0x6f2826, flatShading: true }),
    brickRed: new THREE.MeshLambertMaterial({ color: 0x8e3f32, flatShading: true }),
    concreteCream: new THREE.MeshLambertMaterial({ color: 0xded6c6, flatShading: true }),
    concreteTrim: new THREE.MeshLambertMaterial({ color: 0xcbc2b2, flatShading: true }),
    louverGrey: new THREE.MeshLambertMaterial({ color: 0xbcb5a8, flatShading: true }),
    frameDark: new THREE.MeshLambertMaterial({ color: 0x242a30, flatShading: true }),
    glassDark: new THREE.MeshLambertMaterial({ color: 0x1c2832, flatShading: true }),
    eaveDark: new THREE.MeshLambertMaterial({ color: 0x24282d, flatShading: true }),
    roofSlate: new THREE.MeshLambertMaterial({ color: 0x50555c, flatShading: true }),
    canopyMetal: new THREE.MeshLambertMaterial({ color: 0x6b7785, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'kalayaan-hall', mats);

  // Crisp entrance sign plaque on the porte-cochere fascia
  if (ent) {
    const sign = makeFacadeSign('KALAYAAN RESIDENCE HALL', 0.84, 0.12, {
      bgColor: '#5c2224',
      textColor: '#f5efe6',
      borderColor: '#ded6c6',
      fontScale: 0.9
    });
    if (sign) {
      sign.position.set(
        ent.midX + ent.nx * 0.87,
        floorY + 0.34,
        ent.midZ + ent.nz * 0.87
      );
      sign.rotation.y = ent.faceYaw;
      group.add(sign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
