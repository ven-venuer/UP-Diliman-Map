import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Standalone 1:1 low-poly model of Plaridel Hall (College of Media & Communication).
 * Modeled from Street View references (`plaridel-hall/02`, `03`, `05`, `06`) over its 13-vertex H-shaped OSM footprint:
 * - Two 2-story Mid-Century Modernist wings (South & North) linked by a central breezeway neck
 * - Deep projecting vertical terracotta-brick structural fin brise-soleil framing recessed vertical windows
 * - Crisp overhanging white roof parapet fascia & clerestory ribbon
 * - Central ashlar-stone South entrance pavilion with cantilevered terracotta canopy & ADA entry ramp
 * - Dramatic East Ylanan St vertical white fin brise-soleil facade
 */
export function buildPlaridelHall(b) {
  const texCream = makeStylizedConcreteTex('#ebe4d8', '#d2c9b8', 401);
  const texWhite = makeStylizedConcreteTex('#f6f3ec', '#e1dbd0', 402);
  const texTerraFin = makeStylizedConcreteTex('#a34333', '#7a2c20', 403);
  const texAshlar = makeStylizedConcreteTex('#9e9b93', '#7b7870', 404);
  const texGlass = makeStylizedWindowGridTex(2, 3, 1.0, 1.2);

  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.88, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    terracottaFin: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerraFin, roughness: 0.82, flatShading: true }),
    stoneAshlar: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texAshlar, roughness: 0.90, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1f262d, roughness: 0.92, flatShading: true }),
    steelSilver: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.38, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x626973, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteCream: 0.35, concreteWhite: 0.35, terracottaFin: 0.40, stoneAshlar: 0.5, glassGrid: 0.55 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;
  const wallH = 1.28;
  const parapetH = 0.20;
  const roofY = floorY + wallH;

  // Grounded stone plinth matching exact 13-vertex H-shaped OSM polygon
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.07));

  const addPlaridelWing = ({ minX, maxX, minZ, maxZ, baysX = 12, hasEastWhiteFins = true, isSouthFront = false }) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Cream stucco wall body + recessed dark shadow core + crisp white overhanging attic parapet fascia
    parts.addGroundedBox('interiorDark', w - 0.16, floorY + 0.04, roofY - 0.02, d - 0.16, cx, cz);
    parts.addGroundedBox('concreteCream', w - 0.04, floorY + 0.04, roofY - 0.04, d - 0.04, cx, cz);
    parts.addBox('concreteWhite', w + 0.16, parapetH, d + 0.16, cx, roofY + parapetH * 0.5, cz);
    parts.addBox('roofDeck', w - 0.06, 0.05, d - 0.06, cx, roofY + parapetH + 0.02, cz);

    // Rhythmic projecting vertical terracotta-brick sun-breaker fins framing tall vertical casement windows (`05`, `06`)
    const step = w / baysX;
    for (let i = 0; i <= baysX; i++) {
      const fx = minX + i * step;
      parts.addGroundedBox('terracottaFin', 0.085, floorY + 0.04, roofY, 0.14, fx, maxZ + 0.02);
      parts.addGroundedBox('terracottaFin', 0.085, floorY + 0.04, roofY, 0.14, fx, minZ - 0.02);

      if (i < baysX) {
        const bx = fx + step * 0.5;
        const winW = step * 0.44;
        // Skip terracotta framing on the central South entrance bay (replaced by ashlar stone pavilion below)
        const inEntryPav = isSouthFront && bx > -43.45 && bx < -42.05;
        if (!inEntryPav) {
          // 1st-floor & 2nd-floor vertical multi-pane casement windows on South/North bays
          parts.addBox('glassGrid', winW, 0.44, 0.04, bx, floorY + 0.30, maxZ + 0.005);
          parts.addBox('glassGrid', winW, 0.44, 0.04, bx, floorY + 0.94, maxZ + 0.005);
          parts.addBox('glassGrid', winW, 0.44, 0.04, bx, floorY + 0.94, minZ - 0.005);
          // Continuous horizontal terracotta spandrel bar linking the vertical fins above & below
          parts.addBox('terracottaFin', step - 0.04, 0.05, 0.11, bx, roofY - 0.025, maxZ + 0.01);
          parts.addBox('terracottaFin', step - 0.04, 0.05, 0.11, bx, floorY + 0.62, maxZ + 0.01);
        }
      }
    }

    // East Ylanan Street end-wall vertical white concrete brise-soleil fins (`plaridel-hall/03_e_ylanan_street_h270.jpg`)
    if (hasEastWhiteFins) {
      parts.addGroundedBox('interiorDark', 0.10, floorY + 0.04, roofY, d - 0.18, maxX - 0.03, cz);
      const endBays = 4;
      const eStep = (d - 0.12) / endBays;
      for (let j = 0; j <= endBays; j++) {
        const fz = minZ + 0.06 + j * eStep;
        parts.addGroundedBox('concreteWhite', 0.18, floorY + 0.04, roofY + parapetH, 0.085, maxX + 0.03, fz);
      }
    }
  };

  // South Main Wing (`X: -46.31..-40.92, Z: -29.24..-27.39`)
  addPlaridelWing({ minX: -46.28, maxX: -40.94, minZ: -29.22, maxZ: -27.40, baysX: 13, hasEastWhiteFins: true, isSouthFront: true });
  // North Studio Wing (`X: -45.71..-40.88, Z: -32.57..-30.56`)
  addPlaridelWing({ minX: -45.68, maxX: -40.90, minZ: -32.55, maxZ: -30.58, baysX: 11, hasEastWhiteFins: true, isSouthFront: false });
  // Central Connecting Breezeway Neck (`X: -42.96..-42.14, Z: -30.57..-29.10`)
  parts.addGroundedBox('concreteCream', 0.82, floorY + 0.04, roofY + 0.02, 1.50, -42.55, -29.83);
  parts.addBox('concreteWhite', 0.92, parapetH, 1.54, -42.55, roofY + parapetH * 0.5, -29.83);
  parts.addBox('glassGrid', 0.06, 0.90, 1.15, -42.96, floorY + 0.65, -29.83);
  parts.addBox('glassGrid', 0.06, 0.90, 1.15, -42.14, floorY + 0.65, -29.83);

  // Central Ashlar-Stone Main South Entrance Pavilion (`06_s_service_h0.jpg`)
  const entX = -42.75;
  const entZ = -27.38;
  const entW = 1.44;
  // Rough ashlar stone upper fascia panel + clerestory ribbon under white attic parapet
  parts.addGroundedBox('interiorDark', entW, floorY + 0.04, roofY - 0.02, 0.14, entX, entZ - 0.06);
  parts.addBox('stoneAshlar', entW, 0.44, 0.09, entX, floorY + 0.87, entZ + 0.02);
  parts.addBox('glassGrid', entW - 0.14, 0.10, 0.04, entX, roofY - 0.08, entZ + 0.045);
  // Cantilevered terracotta-brown concrete entrance marquee canopy + glazed lobby doors
  parts.addBox('terracottaFin', entW + 0.16, 0.14, 0.56, entX, floorY + 0.58, entZ + 0.22);
  parts.addGroundedBox('glassGrid', entW - 0.22, floorY + 0.04, floorY + 0.52, 0.08, entX, entZ - 0.02);

  // Foreground South accessibility concrete ramp terrace & tubular steel handrails (`06_s_service_h0.jpg`)
  const rampW = 3.15;
  const rampCx = -44.15;
  const rampCz = -27.14;
  parts.addGroundedBox('plinthStone', rampW, subBotY, floorY + 0.06, 0.42, rampCx, rampCz);
  parts.addBox('steelSilver', rampW, 0.02, 0.02, rampCx, floorY + 0.20, rampCz + 0.18);
  for (let i = 0; i <= 5; i++) {
    const px = rampCx - rampW * 0.48 + (i / 5) * rampW * 0.96;
    parts.addGroundedBox('steelSilver', 0.02, floorY + 0.04, floorY + 0.20, 0.02, px, rampCz + 0.18);
  }

  // Sidewalk hedges along South ramp & East Ylanan Street edge (`03`, `06`)
  const foliage = new FoliageCollector(4201);
  foliage.addHedgeLine(-45.7, -27.08, -43.4, -27.08, getElevation(-44.5, -27.0), 0.075, 0.08);
  foliage.addHedgeLine(-40.72, -29.2, -40.72, -27.4, getElevation(-40.7, -28.3), 0.085, 0.10);
  foliage.addHedgeLine(-40.70, -32.4, -40.70, -30.6, getElevation(-40.7, -31.5), 0.085, 0.10);

  const group = parts.buildGroup('Landmark_PlaridelHall', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('PLARIDEL HALL', 1.25, 0.18, {
    color: '#2b2824',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '800'
  });
  sign.position.set(entX, floorY + 0.88, entZ + 0.08);
  group.add(sign);

  return group;
}
