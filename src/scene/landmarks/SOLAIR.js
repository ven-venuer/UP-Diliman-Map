import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeStylizedPaverTex,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Standalone 1:1 low-poly model of SOLAIR / Bonifacio Hall (`solair`, OSM `way-258067544`).
 * Modeled from Street View references (`solair/04`, `05`, `06`, `07`) over its 16-vertex OSM polygon:
 * - East Bonifacio Hall auditorium wing with shallow-pitched green-trimmed gable roof,
 *   vertical concrete panel reveals, prominent relief/mural wall on east facade,
 *   red-columned west portico, and `BONIFACIO HALL` south facade lettering
 * - Red terracotta perforated breeze-block screen wall enclosing the palm courtyard
 * - Long covered entrance walkway projecting south to R.P. de Guzman St with red square columns,
 *   green-trimmed arched/pitched canopy, and `U.P. SCHOOL OF LABOR AND INDUSTRIAL RELATIONS` fascia sign
 * - Central 2-story white concrete wing with green-trimmed horizontal floor canopy & strip windows
 * - West 3-story academic wing with projecting concrete sunshade slabs, 3D gridded window bays,
 *   west stairwell windows, and 1-story side vestibule with blue door
 */
export function buildSOLAIR(b) {
  const texWhite = makeStylizedConcreteTex('#f4f1ea', '#ded8cc', 901);
  const texTrim = makeStylizedConcreteTex('#e3ded3', '#ccc5b8', 902);
  const texGlass = makeStylizedWindowGridTex(4, 2, 1.4, 1.0);
  const texPaver = makeStylizedPaverTex('#cfc5b4', 'rgba(85,72,58,0.28)', false);

  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTrim, roughness: 0.88, flatShading: true }),
    forestGreen: new THREE.MeshStandardMaterial({ color: 0x215437, roughness: 0.78, flatShading: true }),
    terracottaRed: new THREE.MeshStandardMaterial({ color: 0xa63a2e, roughness: 0.82, flatShading: true }),
    muralBronze: new THREE.MeshStandardMaterial({ color: 0x7c6352, roughness: 0.85, flatShading: true }),
    muralDark: new THREE.MeshStandardMaterial({ color: 0x45372e, roughness: 0.90, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x4c535b, roughness: 0.90, flatShading: true }),
    glassWindow: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    mullionGray: new THREE.MeshStandardMaterial({ color: 0x757f89, roughness: 0.65, metalness: 0.25, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1d2329, roughness: 0.92, flatShading: true }),
    doorBlue: new THREE.MeshStandardMaterial({ color: 0x5b7892, roughness: 0.72, flatShading: true }),
    walkwayPaver: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.90, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteWhite: 0.35, concreteTrim: 0.38, glassWindow: 0.55, walkwayPaver: 0.65 }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const subBotY = minY - 0.65;

  // Grounded 16-vertex OSM footprint plinth
  parts.add('concreteTrim', makeExtrudedRingGeo(b.outer, b.holes, subBotY, -0.53));

  // ── 1. West 3-Story Academic Wing (x: -79.05..-78.09, z: -36.22..-32.86) ──
  const wMinX = -79.05, wMaxX = -78.09;
  const wMinZ = -36.22, wMaxZ = -32.86;
  const wW = wMaxX - wMinX;
  const wD = wMaxZ - wMinZ;
  const wCx = (wMinX + wMaxX) * 0.5;
  const wCz = (wMinZ + wMaxZ) * 0.5;
  const westFloorY = Math.max(maxY, -0.518) + 0.03; // -0.488
  const westH = 1.06; // ~10.6m (3 full stories)
  const westRoofY = westFloorY + westH;

  // Core white concrete volume
  parts.addGroundedBox('concreteWhite', wW, subBotY, westRoofY, wD, wCx, wCz);

  // Projecting horizontal concrete sunshade slabs (between floors 1-2, 2-3, and roof overhang)
  for (const sy of [westFloorY + 0.35, westFloorY + 0.70]) {
    parts.addBox('concreteWhite', wW + 0.14, 0.055, wD + 0.14, wCx, sy, wCz);
  }
  // Deep roof overhang slab + dark soffit + roof cap
  parts.addBox('interiorDark', wW + 0.16, 0.03, wD + 0.16, wCx, westRoofY - 0.01, wCz);
  parts.addBox('concreteWhite', wW + 0.22, 0.075, wD + 0.22, wCx, westRoofY + 0.035, wCz);
  parts.addBox('forestGreen', wW + 0.23, 0.03, wD + 0.23, wCx, westRoofY + 0.065, wCz);
  parts.addBox('roofSlate', wW - 0.04, 0.03, wD - 0.04, wCx, westRoofY + 0.085, wCz);

  // Recessed 3-story multi-pane window bays on South face (z = -32.86, `06`)
  const southFloorYs = [westFloorY + 0.175, westFloorY + 0.525, westFloorY + 0.875];
  for (const wy of southFloorYs) {
    for (const bx of [wCx - 0.22, wCx + 0.22]) {
      parts.addBox('interiorDark', 0.36, 0.21, 0.04, bx, wy, wMaxZ - 0.005);
      parts.addBox('glassWindow', 0.34, 0.19, 0.03, bx, wy, wMaxZ + 0.005);
      // 3D grey mullions
      for (const mx of [-0.11, 0, 0.11]) {
        parts.addBox('mullionGray', 0.018, 0.20, 0.038, bx + mx, wy, wMaxZ + 0.01);
      }
      parts.addBox('mullionGray', 0.35, 0.018, 0.038, bx, wy + 0.03, wMaxZ + 0.01);
    }
    // Window AC unit boxes on floors 1 & 2 (`06`)
    if (wy < westFloorY + 0.65) {
      parts.addBox('concreteTrim', 0.065, 0.045, 0.055, wCx - 0.32, wy + 0.06, wMaxZ + 0.02);
      parts.addBox('concreteTrim', 0.065, 0.045, 0.055, wCx + 0.12, wy + 0.06, wMaxZ + 0.02);
    }
  }

  // East courtyard-facing 3-story window bays (x = -78.09, south half z: -34.65..-32.95)
  for (const wy of southFloorYs) {
    for (const bz of [-33.30, -33.85, -34.40]) {
      parts.addBox('interiorDark', 0.04, 0.20, 0.42, wMaxX - 0.005, wy, bz);
      parts.addBox('glassWindow', 0.03, 0.18, 0.40, wMaxX + 0.005, wy, bz);
      for (const mz of [-0.13, 0, 0.13]) {
        parts.addBox('mullionGray', 0.038, 0.19, 0.018, wMaxX + 0.01, wy, bz + mz);
      }
    }
  }

  // West facade stairwell & clerestory windows + 1-story side vestibule (`07`)
  for (const ly of [westFloorY + 0.22, westFloorY + 0.50, westFloorY + 0.77, westFloorY + 0.98]) {
    parts.addBox('glassWindow', 0.03, 0.13, 0.16, wMinX - 0.005, ly, wCz + 0.15);
    parts.addBox('mullionGray', 0.035, 0.14, 0.016, wMinX - 0.01, ly, wCz + 0.15);
    parts.addBox('glassWindow', 0.03, 0.06, 0.22, wMinX - 0.005, ly + 0.02, wCz + 0.46);
  }
  // 1-story side vestibule at west base (`07`)
  parts.addGroundedBox('concreteWhite', 0.26, subBotY, westFloorY + 0.25, 0.42, wMinX - 0.11, wCz + 0.48);
  parts.addBox('concreteTrim', 0.30, 0.035, 0.46, wMinX - 0.12, westFloorY + 0.265, wCz + 0.48, 0, 0, 0.06);
  parts.addBox('doorBlue', 0.025, 0.19, 0.10, wMinX - 0.24, westFloorY + 0.10, wCz + 0.42);

  // ── 2. Central 2-Story Academic / Admin Wing (x: -78.11..-72.12, z: -36.46..-34.73) ──
  const mMinX = -78.11, mMaxX = -72.12;
  const mMinZ = -36.38, mMaxZ = -34.73;
  const mW = mMaxX - mMinX;
  const mD = mMaxZ - mMinZ;
  const mCx = (mMinX + mMaxX) * 0.5;
  const mCz = (mMinZ + mMaxZ) * 0.5;
  const midFloorY = -0.56;
  const midH = 0.72; // ~7.2m (2 stories)
  const midRoofY = midFloorY + midH;

  parts.addGroundedBox('concreteWhite', mW, subBotY, midRoofY, mD, mCx, mCz);

  // Horizontal dark-green-trimmed canopy/sunshade between Floor 1 & Floor 2 (`05`, `06`)
  parts.addBox('concreteWhite', mW + 0.04, 0.04, mD + 0.18, mCx, midFloorY + 0.355, mCz + 0.03);
  parts.addBox('forestGreen', mW + 0.05, 0.028, mD + 0.19, mCx, midFloorY + 0.365, mCz + 0.03);

  // Roof overhang with green fascia & shallow pitched slate roof
  parts.addBox('concreteWhite', mW + 0.12, 0.055, mD + 0.16, mCx, midRoofY + 0.02, mCz);
  parts.addBox('forestGreen', mW + 0.13, 0.035, mD + 0.17, mCx, midRoofY + 0.035, mCz);
  parts.addBox('roofSlate', mW - 0.04, 0.05, mD - 0.06, mCx, midRoofY + 0.07, mCz);

  // Strip windows on South & North facades (Floors 1 & 2) with 3D vertical mullions
  for (const wy of [midFloorY + 0.19, midFloorY + 0.53]) {
    parts.addBox('interiorDark', mW - 0.32, 0.15, mD + 0.015, mCx, wy, mCz);
    parts.addBox('glassWindow', mW - 0.34, 0.135, mD + 0.025, mCx, wy, mCz);
  }
  const midBays = 16;
  for (let i = 0; i <= midBays; i++) {
    const px = mMinX + 0.16 + (i / midBays) * (mW - 0.32);
    parts.addBox('concreteWhite', 0.032, midH - 0.04, mD + 0.035, px, midFloorY + midH * 0.5, mCz);
  }

  // ── 3. Main Covered Walkway / Portico (pulled back clear of R.P. de Guzman St) ──
  const wkMinX = -73.40, wkMaxX = -72.73;
  const wkMinZ = -34.74, wkMaxZ = -33.24;
  const wkW = wkMaxX - wkMinX;
  const wkD = wkMaxZ - wkMinZ;
  const wkCx = (wkMinX + wkMaxX) * 0.5;
  const wkCz = (wkMinZ + wkMaxZ) * 0.5;
  const walkFloorY = -0.535;
  const canopyY = walkFloorY + 0.29;

  // Grounded concrete walkway slab
  parts.addGroundedBox('walkwayPaver', wkW, subBotY, walkFloorY, wkD, wkCx, wkCz);

  // 5 pairs of square terracotta-red concrete columns (`05`)
  for (let i = 0; i < 5; i++) {
    const pz = wkMaxZ - 0.06 - (i / 4) * (wkD - 0.12);
    for (const px of [wkMinX + 0.045, wkMaxX - 0.045]) {
      parts.addGroundedBox('terracottaRed', 0.055, walkFloorY, canopyY, 0.055, px, pz);
    }
  }

  // Canopy soffit + white front fascia board + shallow arched/pitched green-trimmed roof (`05`)
  parts.addBox('concreteWhite', wkW + 0.12, 0.065, wkD + 0.08, wkCx, canopyY + 0.03, wkCz);
  parts.addPedimentGable('concreteWhite', wkW + 0.14, 0.065, wkD + 0.08, wkCx, canopyY + 0.06, wkCz, 'z');
  // Dark green fascia trim along the pitched canopy eaves
  parts.addBox('forestGreen', (wkW + 0.16) * 0.52, 0.028, wkD + 0.10, wkCx - 0.19, canopyY + 0.085, wkCz, 0, 0, 0.16);
  parts.addBox('forestGreen', (wkW + 0.16) * 0.52, 0.028, wkD + 0.10, wkCx + 0.19, canopyY + 0.085, wkCz, 0, 0, -0.16);

  // ── 4. East Wing — Bonifacio Hall Auditorium (x: -72.12..-69.66, z: -36.50..-33.49) ──
  const eMinX = -72.12, eMaxX = -69.66;
  const eMinZ = -36.50, eMaxZ = -33.49;
  const eW = eMaxX - eMinX;
  const eD = eMaxZ - eMinZ;
  const eCx = (eMinX + eMaxX) * 0.5;
  const eCz = (eMinZ + eMaxZ) * 0.5;
  const eastFloorY = -0.59;
  const eastH = 0.84; // ~8.4m auditorium eave height
  const eastRoofY = eastFloorY + eastH;

  // Grounded portico/auditorium floor slab
  parts.addGroundedBox('concreteTrim', eW, subBotY, eastFloorY + 0.03, eD, eCx, eCz);

  // Enclosed hall body (set back 0.34m from west edge to form shaded red-column portico)
  const hallMinX = eMinX + 0.34;
  const hallW = eMaxX - hallMinX;
  const hallCx = (hallMinX + eMaxX) * 0.5;
  parts.addGroundedBox('concreteWhite', hallW, eastFloorY, eastRoofY, eD, hallCx, eCz);

  // 5 tall square terracotta-red columns along the west portico (`04`, `05`)
  for (let i = 0; i < 5; i++) {
    const pz = eMinZ + 0.10 + (i / 4) * (eD - 0.20);
    parts.addGroundedBox('terracottaRed', 0.065, eastFloorY, eastRoofY, 0.065, eMinX + 0.06, pz);
  }

  // Shallow-pitched E-W ridge gable roof (`04`) with dark green fascia trim
  parts.addPedimentGable('concreteWhite', eD + 0.10, 0.17, eW + 0.10, eCx, eastRoofY, eCz, 'x');
  parts.addBox('forestGreen', eW + 0.14, 0.032, eD * 0.52, eCx, eastRoofY + 0.08, eCz - eD * 0.25, 0.11, 0, 0);
  parts.addBox('forestGreen', eW + 0.14, 0.032, eD * 0.52, eCx, eastRoofY + 0.08, eCz + eD * 0.25, -0.11, 0, 0);

  // Vertical concrete panel reveals along East wall (`x = -69.66`, `04`)
  for (let i = 1; i <= 6; i++) {
    const rz = eMinZ + (i / 7) * eD;
    parts.addBox('concreteTrim', 0.025, eastH - 0.04, 0.03, eMaxX + 0.005, eastFloorY + eastH * 0.5, rz);
  }

  // Prominent vertical Relief / Mural Panel centered on East wall (`04`)
  parts.addBox('muralDark', 0.035, 0.68, 0.72, eMaxX + 0.01, eastFloorY + 0.42, eCz);
  parts.addBox('muralBronze', 0.045, 0.62, 0.64, eMaxX + 0.015, eastFloorY + 0.42, eCz);
  // Sculpted low-poly circular & arch relief details on the mural
  const muralRing = new THREE.CylinderGeometry(0.18, 0.18, 0.055, 16);
  muralRing.rotateZ(Math.PI / 2);
  muralRing.translate(eMaxX + 0.025, eastFloorY + 0.49, eCz);
  parts.add('muralDark', muralRing);
  const muralCore = new THREE.CylinderGeometry(0.11, 0.11, 0.065, 14);
  muralCore.rotateZ(Math.PI / 2);
  muralCore.translate(eMaxX + 0.028, eastFloorY + 0.49, eCz);
  parts.add('muralBronze', muralCore);

  // ── 5. Red Terracotta Perforated Breeze-Block Screen Wall (x: -72.70..-72.08, z: -33.49) ──
  const scrMinX = -72.70, scrMaxX = -72.08;
  const scrW = scrMaxX - scrMinX;
  const scrCx = (scrMinX + scrMaxX) * 0.5;
  const scrZ = -33.49;
  const scrH = 0.18;
  const scrBaseY = walkFloorY;

  // Low stone/concrete curb + top terracotta rail + dark shadow backing
  parts.addGroundedBox('concreteTrim', scrW, subBotY, scrBaseY + 0.03, 0.06, scrCx, scrZ);
  parts.addBox('terracottaRed', scrW, 0.024, 0.055, scrCx, scrBaseY + scrH, scrZ);
  parts.addBox('interiorDark', scrW - 0.03, scrH - 0.03, 0.015, scrCx, scrBaseY + scrH * 0.5 + 0.01, scrZ);
  // 3D perforated lattice ribs (vertical & horizontal)
  for (let i = 0; i <= 10; i++) {
    const rx = scrMinX + (i / 10) * scrW;
    parts.addBox('terracottaRed', 0.02, scrH - 0.02, 0.048, rx, scrBaseY + scrH * 0.5 + 0.01, scrZ);
  }
  for (let j = 1; j <= 3; j++) {
    const ry = scrBaseY + 0.03 + (j / 4) * (scrH - 0.04);
    parts.addBox('terracottaRed', scrW, 0.018, 0.048, scrCx, ry, scrZ);
  }

  // ── 6. Courtyard Palms & Perimeter Foliage (`04`, `05`, `06`) ──
  const foliage = new FoliageCollector(9104);

  // Slender palm cluster behind terracotta screen in front of Bonifacio Hall (`05`)
  const palmSpots = [
    [-72.45, -33.85, 0.68],
    [-72.25, -33.98, 0.78],
    [-72.55, -34.18, 0.62],
    [-72.32, -34.35, 0.74],
    [-72.52, -34.52, 0.58],
    [-69.52, -34.42, 0.76] // Tall palm along east mural wall (`04`)
  ];
  for (const [px, pz, ph] of palmSpots) {
    const gy = getElevation(px, pz);
    parts.addCylinder('palmTrunk', 0.016, 0.024, ph, 7, px, gy + ph * 0.5, pz);
    foliage.addShrub(px, gy + ph - 0.04, pz, 0.11);
  }

  // Manicured hedge along east mural wall (`04`) & south courtyard planter (`06`)
  foliage.addHedgeLine(eMaxX + 0.12, eMinZ + 0.15, eMaxX + 0.12, eMaxZ - 0.15, getElevation(eMaxX + 0.12, eCz), 0.075, 0.085);
  foliage.addHedgeLine(wMinX + 0.06, wMaxZ + 0.10, wMaxX - 0.06, wMaxZ + 0.10, getElevation(wCx, wMaxZ + 0.10), 0.065, 0.08);
  foliage.addHedgeLine(scrMinX + 0.04, scrZ + 0.10, scrMaxX - 0.04, scrZ + 0.10, getElevation(scrCx, scrZ + 0.10), 0.065, 0.08);

  // Two courtyard shade trees in front of central 2-story wing (`06`)
  for (const [tx, tz, th] of [[-76.55, -33.75, 0.42], [-75.15, -33.92, 0.46]]) {
    const gy = getElevation(tx, tz);
    parts.addCylinder('palmTrunk', 0.022, 0.032, th, 7, tx, gy + th * 0.5, tz);
    foliage.addShrub(tx, gy + th - 0.04, tz, 0.19);
  }

  const group = parts.buildGroup('Landmark_SOLAIR', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // ── 7. Crisp Architectural Facade Signage (`05`) ──
  const walkwaySign = makeFacadeSign('U.P. SCHOOL OF LABOR AND INDUSTRIAL RELATIONS', 0.76, 0.068, {
    color: '#1b2620',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  walkwaySign.position.set(wkCx, canopyY + 0.032, wkMaxZ + 0.045);
  group.add(walkwaySign);

  const bonifacioSign = makeFacadeSign('BONIFACIO HALL', 1.35, 0.15, {
    color: '#3b352e',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  bonifacioSign.position.set(eCx + 0.20, eastFloorY + 0.62, eMaxZ + 0.012);
  group.add(bonifacioSign);

  return group;
}
