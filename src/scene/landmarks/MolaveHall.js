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

/**
 * Adds a 2-storey UP modernist dormitory bay run along an exterior edge:
 * recessed dark jalousie ribbon windows on 1F & 2F, horizontal louver slats,
 * concrete sills, and vertical column pilasters (with optional top haunches).
 */
function addDormBayRun(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, opts = {}) {
  const { haunched = false, skipTest = null } = opts;
  const bayCount = Math.max(1, Math.round(len / 0.62));
  const bayW = len / bayCount;

  for (let j = 0; j < bayCount; j++) {
    const t0 = j / bayCount;
    const t1 = (j + 1) / bayCount;
    const tm = (t0 + t1) * 0.5;
    const bx = ax + dx * tm;
    const bz = az + dz * tm;
    if (skipTest && skipTest(bx, bz)) continue;

    for (let fl = 0; fl < stories; fl++) {
      const fy = floorY + fl * floorH;
      const winBot = fy + (fl === 0 ? 0.11 : 0.10);
      const winTop = fy + floorH - 0.032;
      const winH = winTop - winBot;
      const winCy = (winBot + winTop) * 0.5;

      // Recessed dark jalousie/glass ribbon
      parts.addBox('glassDark', bayW - 0.055, winH, 0.024, bx + nx * 0.01, winCy, bz + nz * 0.01, 0, rotY, 0);
      // Slim upper transom bar & two horizontal jalousie louver bands
      for (const frac of [0.32, 0.64, 0.84]) {
        parts.addBox(
          'frameDark',
          bayW - 0.05,
          0.012,
          0.032,
          bx + nx * 0.018,
          winBot + winH * frac,
          bz + nz * 0.018,
          0,
          rotY,
          0
        );
      }
      // Projecting concrete sill
      parts.addBox('concreteTrim', bayW - 0.03, 0.018, 0.045, bx + nx * 0.022, winBot - 0.008, bz + nz * 0.022, 0, rotY, 0);
    }

    // Vertical structural pilaster at bay boundary
    if (j > 0) {
      const px = ax + dx * t0;
      const pz = az + dz * t0;
      const colH = floorH * stories;
      parts.addBox('concreteCream', 0.055, colH, 0.045, px + nx * 0.02, floorY + colH * 0.5, pz + nz * 0.02, 0, rotY, 0);
      if (haunched) {
        parts.addBox('concreteCream', 0.14, 0.042, 0.052, px + nx * 0.024, floorY + colH - 0.04, pz + nz * 0.024, 0, rotY, 0);
      }
    }
  }
}

/**
 * Adds a low-pitched hipped/gabled roof volume over a rectangular wing bounds.
 */
function addWingPitchRoof(parts, minX, maxX, minZ, maxZ, baseY, peakH) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const inset = t * Math.min(w, d) * 0.36;
    const sh = peakH / steps;
    parts.addBox('roofSage', w - inset * 2, sh + 0.006, d - inset * 2, cx, baseY + t * peakH + sh * 0.5, cz);
  }
}

/**
 * Adds the West-end (Balagtas St.) cantilevered terracotta balconies & exterior stair.
 */
function addWestBalconies(parts, ax, az, dx, dz, nx, nz, rotY, floorY, floorH) {
  const t = 0.35; // South-of-center on West end wall
  const bx = ax + dx * t;
  const bz = az + dz * t;
  const balW = 0.86;
  const balD = 0.32;
  const cx = bx + nx * (balD * 0.5);
  const cz = bz + nz * (balD * 0.5);

  // Ground-floor service doorway below balconies
  parts.addBox('frameDark', 0.18, 0.23, 0.03, bx + nx * 0.012, floorY + 0.115, bz + nz * 0.012, 0, rotY, 0);

  for (const fl of [1, 2]) {
    const deckY = floorY + fl * floorH - 0.01;
    // Cream concrete balcony deck
    parts.addBox('concreteCream', balW, 0.032, balD, cx, deckY, cz, 0, rotY, 0);
    // Terracotta-red solid parapet wall (front + sides)
    const parH = 0.105;
    const parY = deckY + 0.016 + parH * 0.5;
    parts.addBox('terracotta', balW, parH, 0.035, bx + nx * (balD - 0.017), parY, bz + nz * (balD - 0.017), 0, rotY, 0);
    const tx = -nz;
    const tz = nx;
    for (const s of [-1, 1]) {
      parts.addBox(
        'terracotta',
        0.035,
        parH,
        balD,
        cx + tx * s * (balW * 0.5 - 0.017),
        parY,
        cz + tz * s * (balW * 0.5 - 0.017),
        0,
        rotY,
        0
      );
    }
    // Door/window opening behind balcony
    parts.addBox('glassDark', 0.22, 0.22, 0.03, bx + nx * 0.012, deckY + 0.13, bz + nz * 0.012, 0, rotY, 0);
  }

  // Exterior diagonal metal stair connecting 2F balcony to upper landing
  const y0 = floorY + floorH + 0.02;
  const y1 = floorY + floorH * 2 - 0.02;
  const stairLen = Math.hypot(0.36, y1 - y0);
  const pitch = Math.atan2(y1 - y0, 0.36);
  parts.addBox(
    'frameDark',
    stairLen,
    0.028,
    0.12,
    bx + nx * (balD * 0.52),
    (y0 + y1) * 0.5,
    bz + nz * (balD * 0.52) - 0.04,
    0,
    rotY,
    -pitch
  );
}

/**
 * Adds the Central Atrium (brise-soleil glass grid), Terracotta Entrance Canopy,
 * West-Wing Entry Steps, and East Colonnaded Covered Walkway facing Magsaysay Ave.
 */
function addCentralEntranceComplex(parts, floorY, subBotY, wallH) {
  const topY = floorY + wallH;

  // 1. Tall 2.5-storey glazed brise-soleil atrium block (South-Central projection)
  const atrX = -6.52;
  const atrZ = -42.22;
  const atrW = 1.12;
  const atrD = 1.08;
  const atrTopY = floorY + 0.96;
  parts.addGroundedBox('concreteCream', atrW, floorY, atrTopY, atrD, atrX, atrZ);

  // Overhanging angled roof slab above the central atrium
  parts.addBox('concreteTrim', atrW + 0.18, 0.045, atrD + 0.22, atrX, atrTopY + 0.025, atrZ + 0.04, -0.04, 0, 0);
  parts.addBox('eaveDark', atrW + 0.14, 0.018, atrD + 0.18, atrX, atrTopY - 0.005, atrZ + 0.04, -0.04, 0, 0);

  // White concrete grid brise-soleil over dark glass on the South atrium face (z = -41.68)
  const gridZ = -41.68;
  const gridW = 0.96;
  const gridBot = floorY + 0.34;
  const gridTop = atrTopY - 0.04;
  const gridH = gridTop - gridBot;
  parts.addBox('glassDark', gridW, gridH, 0.03, atrX, (gridBot + gridTop) * 0.5, gridZ + 0.012);

  const cols = 5;
  for (let i = 0; i <= cols; i++) {
    const fx = atrX - gridW * 0.5 + (i / cols) * gridW;
    parts.addBox('concreteCream', 0.028, gridH + 0.02, 0.065, fx, (gridBot + gridTop) * 0.5, gridZ + 0.028);
  }
  const rows = 4;
  for (let r = 0; r <= rows; r++) {
    const fy = gridBot + (r / rows) * gridH;
    parts.addBox('concreteCream', gridW + 0.03, 0.026, 0.065, atrX, fy, gridZ + 0.028);
  }

  // Terracotta brick accent wall flanking the left (West) side of the atrium
  parts.addGroundedBox('brickRed', 0.36, floorY, topY + 0.04, 0.16, -7.24, -41.68);

  // 2. Bold Terracotta Horizontal Entrance Canopy projecting South over main lobby
  const canX = -6.32;
  const canZ = -41.48;
  const canW = 1.24;
  const canD = 0.44;
  const canY = floorY + 0.31;
  parts.addBox('terracotta', canW, 0.075, canD, canX, canY, canZ);
  parts.addBox('eaveDark', canW - 0.04, 0.015, canD - 0.04, canX, canY - 0.038, canZ);

  // Ground-floor recessed lobby glazing & cream side pier under terracotta canopy
  parts.addBox('glassDark', 0.62, 0.26, 0.04, -6.58, floorY + 0.14, -41.67);
  parts.addGroundedBox('concreteCream', 0.38, floorY, canY - 0.03, 0.18, -6.04, -41.67);

  // 3. Secondary West-Wing Entry Canopy & Concrete Steps (x ~ -7.75, z ~ -41.50)
  const wEntryX = -7.78;
  parts.addBox('concreteCream', 0.58, 0.042, 0.36, wEntryX, floorY + 0.30, -41.48);
  parts.addBox('glassDark', 0.36, 0.25, 0.04, wEntryX, floorY + 0.13, -41.64);
  const wDem = getElevation(wEntryX, -41.42);
  for (let s = 0; s < 3; s++) {
    const stepTop = floorY - s * 0.022;
    if (stepTop > wDem - 0.02) {
      parts.addGroundedBox('plinth', 0.56 + s * 0.08, subBotY, stepTop, 0.14, wEntryX, -41.52 + s * 0.11);
    }
  }

  // 4. Colonnaded White Covered Walkway / Porch extending East into courtyard
  const walkX = -5.08;
  const walkZ = -41.88;
  const walkW = 1.72;
  const walkD = 0.56;
  const walkDem = getElevation(walkX, walkZ);
  const walkDeckY = Math.max(walkDem + 0.02, floorY - 0.02);
  const walkRoofY = floorY + 0.28;

  // Grounded concrete porch deck & approach apron
  parts.addGroundedBox('plinth', walkW + 0.12, subBotY, walkDeckY, walkD + 0.16, walkX, walkZ + 0.04);
  // Flat white/cream canopy roof
  parts.addBox('concreteCream', walkW + 0.16, 0.055, walkD + 0.16, walkX, walkRoofY, walkZ);
  parts.addBox('eaveDark', walkW + 0.10, 0.015, walkD + 0.10, walkX, walkRoofY - 0.028, walkZ);

  // Slender white porch columns
  for (const cx of [-5.82, -5.08, -4.34]) {
    for (const cz of [walkZ - 0.22, walkZ + 0.22]) {
      parts.addGroundedBox('concreteCream', 0.036, walkDeckY, walkRoofY - 0.02, 0.036, cx, cz);
    }
  }
}

/**
 * 1:1 low-poly model of Molave Residence Hall (osm-way-30605411).
 * L/T-shaped 2-storey UP Diliman residence hall along Magsaysay Ave & Balagtas St.:
 * - Exact 14-vertex OSM polygon footprint grounded to local DEM
 * - Cream concrete facades with continuous 1F/2F jalousie ribbon windows & structural pilasters
 * - North service wing with haunched columns & weathered terracotta roof fascia beam
 * - Low-pitched sage-slate corrugated hipped roofs over main wings
 * - West-end (Balagtas St.) cantilevered terracotta balconies & exterior stair
 * - South-Central tall brise-soleil atrium, terracotta canopy, & East colonnaded covered walkway
 */
export function buildMolaveHall(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.04;
  const floorH = 0.34;
  const stories = 2;
  const wallH = floorH * stories;
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 2-storey cream concrete core on exact 2D OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('concreteCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // Continuous eaves/fascia band around main perimeter
  parts.add('eaveDark', makeExtrudedRingGeo(outer, holes, topY - 0.01, topY + 0.015));
  parts.add('concreteTrim', makeExtrudedRingGeo(outer, holes, topY + 0.015, topY + 0.045));

  // 2. Low-pitched sage-slate roofs over West wing, North-East wing, & Central connector
  addWingPitchRoof(parts, -14.22, -7.05, -43.44, -41.62, topY + 0.04, 0.14);
  addWingPitchRoof(parts, -9.88, -2.33, -46.18, -44.64, topY + 0.04, 0.14);
  addWingPitchRoof(parts, -9.15, -7.00, -44.88, -42.78, topY + 0.04, 0.11);

  // 3. Exterior facade bays per OSM edge
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    // West short end (Balagtas St.): cantilevered terracotta balconies + exterior stair
    if (nx < -0.7 && len > 1.3 && len < 2.2 && ax < -13.5) {
      addWestBalconies(parts, ax, az, dx, dz, nx, nz, rotY, floorY, floorH);
      continue;
    }

    // North facade of NE wing (service road): haunched pilasters + terracotta roof fascia beam
    if (nz < -0.7 && len > 5.0) {
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      parts.addBox('terracotta', len + 0.08, 0.068, 0.08, mx + nx * 0.03, topY + 0.018, mz + nz * 0.03, 0, rotY, 0);
      addDormBayRun(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, { haunched: true });
      continue;
    }

    // Skip South/East faces of the central atrium block (handled by addCentralEntranceComplex)
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    if (midX > -7.2 && midX < -5.8 && midZ > -42.9 && len < 2.2) continue;

    if (len >= 1.2) {
      addDormBayRun(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, {
        skipTest: (px, pz) => px > -7.35 && px < -5.9 && pz > -42.2
      });
    }
  }

  // 4. Central Atrium, Terracotta Entrance Canopy, Steps & East Covered Walkway
  addCentralEntranceComplex(parts, floorY, subBotY, wallH);

  const mats = {
    plinth: new THREE.MeshLambertMaterial({ color: 0x8d887f, flatShading: true }),
    concreteCream: new THREE.MeshLambertMaterial({ color: 0xe6dfd0, flatShading: true }),
    concreteTrim: new THREE.MeshLambertMaterial({ color: 0xd4ccbc, flatShading: true }),
    terracotta: new THREE.MeshLambertMaterial({ color: 0x9b4534, flatShading: true }),
    brickRed: new THREE.MeshLambertMaterial({ color: 0x863b2d, flatShading: true }),
    roofSage: new THREE.MeshLambertMaterial({ color: 0x67726b, flatShading: true }),
    eaveDark: new THREE.MeshLambertMaterial({ color: 0x282d32, flatShading: true }),
    frameDark: new THREE.MeshLambertMaterial({ color: 0x262d33, flatShading: true }),
    glassDark: new THREE.MeshLambertMaterial({ color: 0x1a2934, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'molave-hall', mats);

  // Crisp entrance signage on the South terracotta canopy fascia
  const sign = makeFacadeSign('MOLAVE RESIDENCE HALL', 0.92, 0.12, {
    bgColor: '#7a2c22',
    color: '#f5efe6',
    borderColor: '#e6dfd0',
    fontScale: 0.9
  });
  if (sign) {
    sign.position.set(-6.32, floorY + 0.31, -41.25);
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
