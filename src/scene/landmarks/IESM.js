import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Bespoke 1:1 low-poly model of UP Diliman's Institute of Environmental Science
 * and Meteorology (IESM, `osm-way-181103776`), modeled from Street View refs
 * (`osm-way-181103776/01..08` & `pano_18.7_64`):
 * - 3-story modernist white/cream concrete rectangular block on exact OSM footprint
 *   with tall ribbed roof parapet & recessed slate roof deck
 * - Continuous horizontal floor/spandrel ledges & 13-bay vertical pilasters on West/East
 * - Recessed 3D multi-pane windows with mullions, transoms & sills (3-bay North/South ends)
 * - North end ground-floor metal service door + external West-corner roof access ladder
 * - West main entrance canopy/portico, glass doors, steps & "IESM" facade signage
 * - Signature rooftop Automated Weather Station (AWS) mast, Stevenson screen & penthouse
 */
export function buildIESM(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const texWhite = makeStylizedConcreteTex('#ecebe6', '#d4d3cc', 811);
  const texPlinth = makeStylizedConcreteTex('#9e9d96', '#7e7d77', 812);
  const texGlass = makeStylizedWindowGridTex(3, 2, 1.0, 1.0);

  const mats = {
    whiteWall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.87, flatShading: true }),
    plinth: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPlinth, roughness: 0.93, flatShading: true }),
    trimLight: new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.82, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.28, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x2d3339, roughness: 0.65, metalness: 0.28, flatShading: true }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xbac0c6, roughness: 0.48, metalness: 0.45, flatShading: true }),
    solarBlue: new THREE.MeshStandardMaterial({ color: 0x1d3f6e, roughness: 0.35, metalness: 0.35, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { whiteWall: 0.36, plinth: 0.45, glassGrid: 0.55 }
  });

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const wallTop = floorY + 1.08;
  const parapetTop = floorY + 1.26;

  // 1. Grounded plinth & main 3-story core on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('whiteWall', makeExtrudedRingGeo(outer, holes, floorY, parapetTop));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, parapetTop - 0.14, parapetTop - 0.10));

  // Local frame anchored at NW corner (17.68, 60.69), +lx -> East (1.98), +lz -> South (6.63)
  const ox = 17.68;
  const oz = 60.69;
  const ry = Math.atan2(0.02, 1.98);
  const cosR = Math.cos(ry);
  const sinR = Math.sin(ry);
  const toWorld = (lx, lz) => [ox + lx * cosR + lz * sinR, oz - lx * sinR + lz * cosR];

  const addLocalBox = (bucket, w, botY, topY, d, lx, lz, extraRy = 0) => {
    const [wx, wz] = toWorld(lx, lz);
    parts.addGroundedBox(bucket, w, botY, topY, d, wx, wz, ry + extraRy);
  };

  const bW = 1.98;
  const bL = 6.63;

  // 2. Continuous horizontal spandrel/floor ledges & parapet cap around all 4 facades
  for (const ly of [floorY + 0.35, floorY + 0.71, wallTop - 0.02]) {
    addLocalBox('trimLight', bW + 0.06, ly, ly + 0.045, bL + 0.06, bW * 0.5, bL * 0.5);
  }
  // Top parapet coping lip
  addLocalBox('trimLight', bW + 0.05, parapetTop - 0.025, parapetTop + 0.015, bL + 0.05, bW * 0.5, bL * 0.5);

  // Vertical relief ribs along West & East parapet (matching Street View panel joints)
  const parapetRibs = 22;
  for (let i = 0; i <= parapetRibs; i++) {
    const lz = 0.08 + (i / parapetRibs) * (bL - 0.16);
    addLocalBox('trimLight', 0.025, wallTop + 0.02, parapetTop - 0.02, 0.028, -0.008, lz);
    addLocalBox('trimLight', 0.025, wallTop + 0.02, parapetTop - 0.02, 0.028, bW + 0.008, lz);
  }

  // 3. Long West & East facades: 13 structural bays with pilasters & recessed windows
  const bays = 13;
  const bayStep = (bL - 0.24) / bays;
  const entranceBayStart = 7;
  const entranceBayEnd = 8;

  for (let i = 0; i <= bays; i++) {
    const pz = 0.12 + i * bayStep;
    addLocalBox('trimLight', 0.045, floorY, wallTop, 0.065, -0.012, pz);
    addLocalBox('trimLight', 0.045, floorY, wallTop, 0.065, bW + 0.012, pz);
  }

  const addSideWindowBay = (lx, outSign, lz, yBot, yTop, winW) => {
    addLocalBox('interiorDark', 0.032, yBot, yTop, winW, lx + outSign * 0.004, lz);
    addLocalBox('glassGrid', 0.024, yBot + 0.012, yTop - 0.012, winW - 0.025, lx + outSign * 0.012, lz);
    // Vertical center mullion + horizontal sill
    addLocalBox('frameDark', 0.028, yBot + 0.01, yTop - 0.01, 0.018, lx + outSign * 0.016, lz);
    addLocalBox('trimLight', 0.045, yBot - 0.016, yBot + 0.006, winW + 0.02, lx + outSign * 0.018, lz);
  };

  for (let i = 0; i < bays; i++) {
    const bz = 0.12 + (i + 0.5) * bayStep;
    const winW = bayStep * 0.72;

    // West facade (lx = 0, outSign = -1)
    if (i >= 2 && i !== entranceBayStart && i !== entranceBayEnd) {
      addSideWindowBay(0, -1, bz, floorY + 0.12, floorY + 0.29, winW);
    }
    addSideWindowBay(0, -1, bz, floorY + 0.44, floorY + 0.64, winW);
    addSideWindowBay(0, -1, bz, floorY + 0.79, floorY + 0.99, winW);

    // East facade (lx = bW, outSign = +1)
    if (i >= 1) {
      addSideWindowBay(bW, 1, bz, floorY + 0.12, floorY + 0.29, winW);
    }
    addSideWindowBay(bW, 1, bz, floorY + 0.44, floorY + 0.64, winW);
    addSideWindowBay(bW, 1, bz, floorY + 0.79, floorY + 0.99, winW);
  }

  // 4. West Main Entrance Canopy, Glazed Double Doors & Steps (cleared of service road way-644310587)
  const entZ = 0.12 + (entranceBayStart + 1.0) * bayStep;
  // Recessed entrance lobby & glass doors
  addLocalBox('interiorDark', 0.05, floorY, floorY + 0.31, 0.78, 0.01, entZ);
  addLocalBox('glassGrid', 0.03, floorY + 0.02, floorY + 0.29, 0.70, -0.005, entZ);
  addLocalBox('frameDark', 0.04, floorY, floorY + 0.29, 0.025, -0.012, entZ);
  // Projecting flat concrete canopy (kept <= 0.20 west of wall so it clears road)
  addLocalBox('trimLight', 0.21, floorY + 0.31, floorY + 0.36, 0.92, -0.105, entZ);
  addLocalBox('interiorDark', 0.18, floorY + 0.295, floorY + 0.312, 0.86, -0.095, entZ);
  // Two slim concrete canopy columns
  for (const cz of [entZ - 0.38, entZ + 0.38]) {
    addLocalBox('trimLight', 0.05, floorY - 0.02, floorY + 0.31, 0.05, -0.175, cz);
  }
  // Low concrete entrance steps & apron
  addLocalBox('plinth', 0.24, subBotY, floorY + 0.005, 0.94, -0.12, entZ);
  addLocalBox('plinth', 0.10, subBotY, floorY - 0.015, 0.88, -0.24, entZ);

  // 5. North End Facade (`01_n_service_h180.jpg`): 3-bay upper windows, ground service door & roof ladder
  const endWindowXs = [0.40, 0.99, 1.58];
  for (const wx of endWindowXs) {
    // 2nd floor 4-pane window
    addLocalBox('interiorDark', 0.34, floorY + 0.45, floorY + 0.65, 0.032, wx, -0.004);
    addLocalBox('glassGrid', 0.31, floorY + 0.46, floorY + 0.64, 0.024, wx, -0.012);
    addLocalBox('frameDark', 0.018, floorY + 0.46, floorY + 0.64, 0.028, wx, -0.016);
    addLocalBox('frameDark', 0.31, 0.016, 0.028, 0.028, wx, -0.016);
    // 3rd floor shorter window
    addLocalBox('interiorDark', 0.34, floorY + 0.81, floorY + 0.97, 0.032, wx, -0.004);
    addLocalBox('glassGrid', 0.31, floorY + 0.82, floorY + 0.96, 0.024, wx, -0.012);
    addLocalBox('frameDark', 0.018, floorY + 0.82, floorY + 0.96, 0.028, wx, -0.016);
  }
  // Ground-floor dark grey metal service door on West (right) side of North wall
  addLocalBox('frameDark', 0.14, floorY, floorY + 0.23, 0.036, 0.22, -0.012);
  addLocalBox('trimLight', 0.18, floorY + 0.23, floorY + 0.255, 0.055, 0.22, -0.022);
  // External vertical metal roof-access ladder on NW corner (`01_n_service_h180.jpg`)
  for (const rx of [0.04, 0.09]) {
    addLocalBox('metalLight', 0.012, floorY + 0.15, parapetTop + 0.04, 0.016, rx, -0.026);
  }
  for (let ryStep = floorY + 0.22; ryStep <= parapetTop; ryStep += 0.08) {
    addLocalBox('metalLight', 0.052, ryStep, ryStep + 0.01, 0.012, 0.065, -0.028);
  }
  // North foreground low retaining curb (cleared of road way-1081847811 at z = 60.09)
  addLocalBox('plinth', bW + 0.12, subBotY, floorY - 0.02, 0.08, bW * 0.5, -0.26);

  // 6. South End Facade (`06_sw_service_h47.jpg` & `ring_h090`): 3-bay upper windows + ground openings
  for (const wx of endWindowXs) {
    addLocalBox('interiorDark', 0.34, floorY + 0.45, floorY + 0.65, 0.032, wx, bL + 0.004);
    addLocalBox('glassGrid', 0.31, floorY + 0.46, floorY + 0.64, 0.024, wx, bL + 0.012);
    addLocalBox('frameDark', 0.018, floorY + 0.46, floorY + 0.64, 0.028, wx, bL + 0.016);
    addLocalBox('interiorDark', 0.34, floorY + 0.81, floorY + 0.97, 0.032, wx, bL + 0.004);
    addLocalBox('glassGrid', 0.31, floorY + 0.82, floorY + 0.96, 0.024, wx, bL + 0.012);
    addLocalBox('frameDark', 0.018, floorY + 0.82, floorY + 0.96, 0.028, wx, bL + 0.016);
  }
  for (const gx of [0.99, 1.58]) {
    addLocalBox('interiorDark', 0.24, floorY + 0.12, floorY + 0.27, 0.032, gx, bL + 0.004);
    addLocalBox('glassGrid', 0.21, floorY + 0.13, floorY + 0.26, 0.024, gx, bL + 0.012);
  }

  // 7. Rooftop Stair/HVAC Penthouse & Automated Weather Station (AWS)
  const roofDeckY = parapetTop - 0.10;
  // Stairwell / equipment penthouse
  addLocalBox('whiteWall', 0.62, roofDeckY, roofDeckY + 0.26, 0.92, 1.12, 2.25);
  addLocalBox('roofSlate', 0.66, roofDeckY + 0.26, roofDeckY + 0.29, 0.96, 1.12, 2.25);
  addLocalBox('frameDark', 0.04, roofDeckY + 0.06, roofDeckY + 0.20, 0.36, 0.80, 2.25);

  // Meteorological AWS mast + anemometer crossbar + Stevenson screen + solar panel
  const [mastX, mastZ] = toWorld(0.95, 4.45);
  parts.addCylinder('metalLight', 0.022, 0.016, 0.48, 8, mastX, roofDeckY + 0.24, mastZ);
  addLocalBox('metalLight', 0.28, roofDeckY + 0.42, roofDeckY + 0.44, 0.02, 0.95, 4.45);
  addLocalBox('metalLight', 0.02, roofDeckY + 0.42, roofDeckY + 0.44, 0.24, 0.95, 4.45);
  // Stevenson screen white louvered instrument box on stand
  addLocalBox('metalLight', 0.03, roofDeckY, roofDeckY + 0.14, 0.03, 0.62, 4.72);
  addLocalBox('trimLight', 0.16, roofDeckY + 0.14, roofDeckY + 0.28, 0.16, 0.62, 4.72);
  // Tilted solar panel
  addLocalBox('solarBlue', 0.18, roofDeckY + 0.22, roofDeckY + 0.24, 0.14, 0.95, 4.22);

  // 8. Ground-level shrub bed along West facade (`ring_h090_fov95_p4.jpg`)
  const foliage = new FoliageCollector(8110);
  const [h0x, h0z] = toWorld(-0.12, 1.25);
  const [h1x, h1z] = toWorld(-0.12, 3.65);
  foliage.addHedgeLine(h0x, h0z, h1x, h1z, getElevation(h0x, h0z), 0.08, 0.085);
  const [h2x, h2z] = toWorld(-0.12, 4.95);
  const [h3x, h3z] = toWorld(-0.12, 6.25);
  foliage.addHedgeLine(h2x, h2z, h3x, h3z, getElevation(h2x, h2z), 0.08, 0.085);

  const group = parts.buildGroup('Landmark_IESM', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // 9. Legible Facade Signage on West Entrance Canopy & Upper West Parapet + SW Seal
  const canopySign = makeFacadeSign('IESM', 0.68, 0.11, {
    color: '#1e293b',
    subtitle: 'INSTITUTE OF ENVIRONMENTAL SCIENCE & METEOROLOGY',
    fontWeight: '700'
  });
  const [csx, csz] = toWorld(-0.215, entZ);
  canopySign.position.set(csx, floorY + 0.34, csz);
  canopySign.rotation.y = -Math.PI / 2 + ry;
  group.add(canopySign);

  const swSeal = makeFacadeSign('IESM', 0.20, 0.20, {
    color: '#7b1113',
    sealColor: '#7b1113',
    sealRing: '#1e3a8a'
  });
  const [ssx, ssz] = toWorld(0.30, bL + 0.02);
  swSeal.position.set(ssx, floorY + 0.20, ssz);
  swSeal.rotation.y = ry;
  group.add(swSeal);

  return group;
}
