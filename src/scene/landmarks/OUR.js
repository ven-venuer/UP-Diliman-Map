import * as THREE from 'three';
import {
  PartCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeBrickTexture,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeStylizedPaverTex
} from './landmarkUtils.js';

/**
 * Builds a clean hipped roof BufferGeometry (4 sloped faces + flat bottom soffit)
 * centered at (cx, baseY, cz), rotated around Y by rotY.
 */
function makeHippedRoofGeo(w, d, h, cx, baseY, cz, rotY = 0) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ridgeHalf = Math.max(0.05, hw - hd * 0.85);
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const tx = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, baseY + ly, cz - lx * sinR + lz * cosR];

  const v = [
    tx(-hw, 0, -hd),       // 0 NW
    tx(hw, 0, -hd),        // 1 NE
    tx(hw, 0, hd),         // 2 SE
    tx(-hw, 0, hd),        // 3 SW
    tx(-ridgeHalf, h, 0),  // 4 W ridge
    tx(ridgeHalf, h, 0)    // 5 E ridge
  ];

  const pos = [];
  const pushTri = (a, b, c) => {
    pos.push(...v[a], ...v[b], ...v[c]);
  };
  // North slope
  pushTri(0, 4, 5);
  pushTri(0, 5, 1);
  // South slope
  pushTri(2, 5, 4);
  pushTri(2, 4, 3);
  // West hip
  pushTri(3, 4, 0);
  // East hip
  pushTri(1, 5, 2);
  // Bottom soffit
  pushTri(0, 1, 2);
  pushTri(0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Standalone 1:1 low-poly model of the Office of the University Registrar (OUR, way-117164671).
 * Modeled from Street View references (`our/01`..`08`) over its 16-vertex OSM footprint:
 * - 2-story red-brick & white precast concrete main wing with rhythmic brick piers and gridded window bays
 * - Hipped terracotta-red roof with wide overhanging eaves & dark soffit
 * - 3-story glazed stairwell tower on the East end with white concrete spandrel bands & overhanging cap
 * - Angled 2-story East entrance pavilion + steel-framed terracotta entrance canopy on white concrete piers
 */
export function buildOUR(b) {
  const { map: brickMap, bumpMap: brickBump } = makeBrickTexture();
  const texWhite = makeStylizedConcreteTex('#f4f1ea', '#ded8cc', 1901);
  const texTerra = makeStylizedConcreteTex('#9c422e', '#742c1d', 1902);
  const texGlass = makeStylizedWindowGridTex(4, 2, 1.8, 1.0);
  const texPaver = makeStylizedPaverTex('#cbc3b5', 'rgba(80,72,62,0.32)', false);

  const mats = {
    brick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brickMap,
      bumpMap: brickBump,
      bumpScale: 0.015,
      roughness: 0.88,
      flatShading: true
    }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.85, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x8f9499, roughness: 0.92, flatShading: true }),
    paver: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x262d35, roughness: 0.65, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.94, flatShading: true }),
    roofTerracotta: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerra, roughness: 0.84, flatShading: true }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.58, metalness: 0.35, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { brick: 0.65, concreteWhite: 0.35, roofTerracotta: 0.45, glassGrid: 0.55, paver: 0.55 }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.03; // ~0.855: clears East uphill terrain (maxY=0.8254)
  const subBotY = minY - 0.65; // ~-0.203: firmly grounded below West downhill terrain (minY=0.4472)

  // Main 2-story block orientation aligned to OSM North/South edges (~4.2 deg)
  const rotY = -0.073;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const mainCx = -23.22;
  const mainCz = 26.38;
  const toWorld = (lx, lz) => [mainCx + lx * cosR + lz * sinR, mainCz - lx * sinR + lz * cosR];

  const wallH = 0.72; // 2 stories @ ~0.36/floor (7.2m)
  const roofY = floorY + wallH;
  const storyH = wallH * 0.5;

  // 1. Grounded plinth (trimmed at East tip to stay clear of Quirino Ave) + main U-wing brick core
  const mainOuter = [
    b.outer[0], b.outer[1], b.outer[2], b.outer[3],
    b.outer[4], b.outer[5], b.outer[6], b.outer[7],
    b.outer[8], b.outer[9], b.outer[14], b.outer[15]
  ];
  parts.add('plinthStone', makeExtrudedRingGeo(mainOuter, b.holes, subBotY, floorY + 0.05));
  parts.add('brick', makeExtrudedRingGeo(mainOuter, b.holes, floorY + 0.02, roofY - 0.01));

  // East entry paver apron under canopy (pulled back strictly clear of Quirino Ave sidewalk)
  const [apX, apZ] = toWorld(4.72, -0.38);
  parts.addGroundedBox('paver', 1.15, subBotY, floorY + 0.02, 1.95, apX, apZ, rotY + 0.35);

  // 2. Rhythmic North & South 2-story facades (red-brick piers + white precast concrete window bays)
  // North facade spans lx: -3.22..+3.18 at lz = -1.68; South facade spans lx: -3.22..+2.95 at lz = +1.64
  const addBrickAndWindowFacade = (lxStart, lxEnd, lz, outwardSign) => {
    const span = lxEnd - lxStart;
    // 4 pairs of white-framed gridded window bays separated by 5 red-brick piers
    const segments = [
      { type: 'brick', w: 0.58 },
      { type: 'win', w: 1.08 },
      { type: 'brick', w: 0.36 },
      { type: 'win', w: 1.08 },
      { type: 'brick', w: 0.36 },
      { type: 'win', w: 1.08 },
      { type: 'brick', w: 0.36 },
      { type: 'win', w: 1.08 },
      { type: 'brick', w: 0.42 }
    ];
    const totalSegW = segments.reduce((s, seg) => s + seg.w, 0);
    const scale = span / totalSegW;
    let cursor = lxStart;

    for (const seg of segments) {
      const sw = seg.w * scale;
      const midLx = cursor + sw * 0.5;
      const [wx, wz] = toWorld(midLx, lz + outwardSign * 0.02);

      if (seg.type === 'brick') {
        parts.addGroundedBox('brick', sw, floorY + 0.02, roofY, 0.09, wx, wz, rotY);
      } else {
        // White precast concrete spandrels (sill, mid-floor band, top lintel)
        parts.addBox('concreteWhite', sw + 0.04, 0.08, 0.09, wx, floorY + 0.06, wz, 0, rotY, 0);
        parts.addBox('concreteWhite', sw + 0.04, 0.11, 0.09, wx, floorY + storyH + 0.01, wz, 0, rotY, 0);
        parts.addBox('concreteWhite', sw + 0.04, 0.08, 0.09, wx, roofY - 0.03, wz, 0, rotY, 0);

        // Two floors of recessed gridded glazing + 3 vertical white concrete mullions
        for (let fl = 0; fl < 2; fl++) {
          const wy = floorY + fl * storyH + 0.20;
          const [gx, gz] = toWorld(midLx, lz + outwardSign * 0.01);
          parts.addBox('interiorDark', sw - 0.04, 0.21, 0.04, gx, wy, gz, 0, rotY, 0);
          parts.addBox('glassGrid', sw - 0.05, 0.20, 0.045, gx, wy, gz, 0, rotY, 0);
        }
        for (const t of [0.04, 0.50, 0.96]) {
          const mx = cursor + sw * t;
          const [px, pz] = toWorld(mx, lz + outwardSign * 0.035);
          parts.addGroundedBox('concreteWhite', 0.065, floorY + 0.02, roofY, 0.075, px, pz, rotY);
        }
      }
      cursor += sw;
    }
  };

  addBrickAndWindowFacade(-3.20, 3.16, -1.68, -1); // North facade (T.M. Kalaw St)
  addBrickAndWindowFacade(-3.20, 2.95, 1.62, 1);   // South facade (E. de los Santos St)

  // West U-courtyard wings (SW & NW wing ends + inner courtyard glazing)
  for (const [lx, lz, w, d] of [
    [-3.22, -1.04, 0.12, 1.24],
    [-3.22, 0.98, 0.12, 1.28],
    [-0.96, 0.0, 0.12, 0.78]
  ]) {
    const [wx, wz] = toWorld(lx, lz);
    parts.addGroundedBox('concreteWhite', w, floorY + 0.02, roofY, d, wx, wz, rotY);
    parts.addBox('glassGrid', w + 0.02, 0.20, d * 0.72, wx, floorY + 0.20, wz, 0, rotY, 0);
    parts.addBox('glassGrid', w + 0.02, 0.20, d * 0.72, wx, floorY + storyH + 0.20, wz, 0, rotY, 0);
  }

  // 3. Hipped terracotta roofs over the U-shaped 2-story block (leaving West courtyard open)
  const [erX, erZ] = toWorld(1.12, -0.02);
  parts.add('interiorDark', makeHippedRoofGeo(4.42, 3.56, 0.04, erX, roofY - 0.02, erZ, rotY));
  parts.add('roofTerracotta', makeHippedRoofGeo(4.48, 3.62, 0.25, erX, roofY + 0.01, erZ, rotY));
  for (const [wlx, wlz, ww, wd] of [
    [-2.08, -1.08, 2.55, 1.46],
    [-2.08, 1.02, 2.55, 1.46]
  ]) {
    const [wrX, wrZ] = toWorld(wlx, wlz);
    parts.add('interiorDark', makeHippedRoofGeo(ww - 0.04, wd - 0.04, 0.04, wrX, roofY - 0.02, wrZ, rotY));
    parts.add('roofTerracotta', makeHippedRoofGeo(ww, wd, 0.20, wrX, roofY + 0.01, wrZ, rotY));
  }

  // 4. 3-Story Glazed Stairwell Tower on the East end (`02_e_quirino_avenue_h265.jpg`, `08_n_t_m_kalaw_street_h180.jpg`)
  const towerH = 1.14; // 3 stories (~11.4m)
  const towerTopY = floorY + towerH;
  const [twX, twZ] = toWorld(3.62, -0.35);
  const twW = 1.38;
  const twD = 1.62;

  parts.addGroundedBox('interiorDark', twW - 0.08, floorY + 0.02, towerTopY - 0.02, twD - 0.08, twX, twZ, rotY);
  // 4 red-brick corner piers of the stairwell tower
  for (const [cx, cz] of [
    [-twW * 0.44, -twD * 0.44],
    [twW * 0.44, -twD * 0.44],
    [twW * 0.44, twD * 0.44],
    [-twW * 0.44, twD * 0.44]
  ]) {
    const [px, pz] = toWorld(3.62 + cx, -0.35 + cz);
    parts.addGroundedBox('brick', 0.22, floorY + 0.02, towerTopY, 0.22, px, pz, rotY);
  }
  // 3 stories of horizontal gridded glazing + white concrete spandrel bands
  const towerStoryH = towerH / 3;
  for (let fl = 0; fl < 3; fl++) {
    const sy = floorY + fl * towerStoryH;
    parts.addBox('concreteWhite', twW + 0.04, 0.11, twD + 0.04, twX, sy + 0.055, twZ, 0, rotY, 0);
    parts.addBox('glassGrid', twW - 0.03, towerStoryH - 0.12, twD - 0.03, twX, sy + towerStoryH * 0.54, twZ, 0, rotY, 0);
  }
  // Top white fascia + overhanging low-pitched terracotta tower roof
  parts.addBox('concreteWhite', twW + 0.08, 0.09, twD + 0.08, twX, towerTopY + 0.02, twZ, 0, rotY, 0);
  parts.add('roofTerracotta', makeHippedRoofGeo(twW + 0.24, twD + 0.24, 0.14, twX, towerTopY + 0.06, twZ, rotY));

  // 5. SE Core Wing (`03_se_quirino_avenue_h343.jpg`, vertices 6..9)
  const [seX, seZ] = toWorld(3.38, 0.98);
  const seTopY = floorY + 0.94;
  parts.addGroundedBox('concreteWhite', 0.86, floorY + 0.02, floorY + 0.36, 1.05, seX, seZ, rotY);
  parts.addGroundedBox('brick', 0.24, floorY + 0.02, seTopY, 1.08, seX - 0.34, seZ, rotY);
  parts.addGroundedBox('interiorDark', 0.78, floorY + 0.36, seTopY - 0.04, 1.00, seX + 0.04, seZ, rotY);
  parts.addBox('glassGrid', 0.80, 0.20, 1.02, seX + 0.04, floorY + 0.48, seZ, 0, rotY, 0);
  parts.addBox('concreteWhite', 0.86, 0.09, 1.06, seX + 0.04, floorY + 0.63, seZ, 0, rotY, 0);
  parts.addBox('glassGrid', 0.80, 0.20, 1.02, seX + 0.04, floorY + 0.78, seZ, 0, rotY, 0);
  parts.addBox('concreteWhite', 0.90, 0.08, 1.10, seX + 0.04, seTopY, seZ, 0, rotY, 0);

  // 6. 1-Story Glazed East Entrance Vestibule tucked cleanly against the stairwell tower (`02_e_quirino_avenue_h265.jpg`)
  const entRot = rotY + 0.35;
  const [enX, enZ] = toWorld(4.25, -0.34);
  parts.addGroundedBox('interiorDark', 0.85, floorY + 0.02, floorY + 0.34, 1.25, enX, enZ, entRot);
  parts.addBox('glassGrid', 0.88, 0.24, 1.28, enX, floorY + 0.16, enZ, 0, entRot, 0);
  parts.addBox('concreteWhite', 0.94, 0.07, 1.34, enX, floorY + 0.32, enZ, 0, entRot, 0);

  // 7. Steel-Framed Terracotta Entrance Canopy on White Concrete Piers (`02_e_quirino_avenue_h265.jpg`)
  // Pulled back inside property setback so piers and eaves clear Quirino Ave completely
  const canRot = rotY + 0.35;
  const [canX, canZ] = toWorld(4.78, -0.36);
  const canY = floorY + 0.31; // ~3.1m clear height
  const canW = 0.78;
  const canD = 1.85;
  const cosC = Math.cos(canRot);
  const sinC = Math.sin(canRot);

  // 4 square white concrete piers along the outer Quirino Ave edge
  for (const lz of [-0.72, -0.24, 0.24, 0.72]) {
    const px = canX + 0.22 * cosC + lz * sinC;
    const pz = canZ - 0.22 * sinC + lz * cosC;
    parts.addGroundedBox('concreteWhite', 0.09, subBotY, canY, 0.09, px, pz, canRot);
  }
  // Dark steel perimeter fascia frame + low-pitched terracotta canopy roof
  parts.addBox('steelDark', canW, 0.04, canD, canX, canY, canZ, 0, canRot, 0);
  parts.add('roofTerracotta', makeHippedRoofGeo(canW + 0.06, canD + 0.06, 0.08, canX, canY + 0.02, canZ, canRot));

  return parts.buildGroup('our', mats);
}
