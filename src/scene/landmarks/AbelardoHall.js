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
 * Standalone 1:1 low-poly model of Abelardo Hall (UP College of Music).
 * Modeled from Street View refs (`abelardo-hall/03`, `04`, `05`, `07`) over its 6-vertex OSM polygon:
 * - South 2-story white & maroon-terracotta pilaster/spandrel gallery wing facing Osmeña Ave
 * - Cantilevered white East entry marquee box at the SE corner
 * - Sculptural NW/N octagonal concrete Abelardo Hall Auditorium drum with clerestory ribbon & 1-story veranda
 */
export function buildAbelardoHall(b) {
  const texCream = makeStylizedConcreteTex('#efe9de', '#d5cbb9', 501);
  const texWhite = makeStylizedConcreteTex('#f7f4ed', '#e2ddd1', 502);
  const texTerra = makeStylizedConcreteTex('#9e3b33', '#732620', 503);
  const texGlass = makeStylizedWindowGridTex(4, 2, 1.5, 1.0);

  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.88, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerra, roughness: 0.84, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x9da2a7, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1e252c, roughness: 0.92, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x5c636d, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteCream: 0.35, concreteWhite: 0.35, terracotta: 0.40, glassGrid: 0.55 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  // Grounded stone plinth matching exact 6-vertex OSM polygon (`X: -35.47..-29.80, Z: -31.48..-27.10`)
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.08));

  // 1. South 2-story Horizontal College of Music Wing facing Osmeña Ave (`abelardo-hall/04`, `05`)
  const swMinX = -35.44;
  const swMaxX = -29.86;
  const swMinZ = -29.02;
  const swMaxZ = -27.14;
  const swW = swMaxX - swMinX;
  const swD = swMaxZ - swMinZ;
  const swCx = (swMinX + swMaxX) * 0.5;
  const swCz = (swMinZ + swMaxZ) * 0.5;
  const wingH = 1.24;
  const wingTopY = floorY + wingH;
  const stories = 2;
  const floorH = wingH / stories;

  // Recessed dark interior + window glazing bands + warm white gallery walls
  parts.addGroundedBox('interiorDark', swW - 0.22, floorY + 0.04, wingTopY - 0.06, swD - 0.22, swCx, swCz);
  parts.addBox('glassGrid', swW - 0.14, floorH * 0.62, swD - 0.14, swCx, floorY + floorH * 0.40, swCz);
  parts.addBox('glassGrid', swW - 0.14, floorH * 0.58, swD - 0.14, swCx, floorY + floorH * 1.44, swCz);

  // Signature maroon-terracotta horizontal mid-spandrel band + slim terracotta roof eave trim (`04`, `05`)
  parts.addBox('terracotta', swW - 0.06, 0.22, swD + 0.02, swCx, floorY + floorH + 0.04, swCz);
  parts.addBox('concreteWhite', swW + 0.16, 0.09, swD + 0.16, swCx, wingTopY - 0.01, swCz);
  parts.addBox('terracotta', swW + 0.22, 0.05, swD + 0.22, swCx, wingTopY + 0.05, swCz);
  parts.addBox('roofSlate', swW - 0.08, 0.04, swD - 0.08, swCx, wingTopY + 0.08, swCz);

  // Rhythmic white vertical pilasters + maroon lower pier accents across 9 South bays
  const bays = 9;
  const stepX = swW / bays;
  for (let i = 0; i <= bays; i++) {
    const px = swMinX + i * stepX;
    parts.addGroundedBox('concreteWhite', i === 0 || i === bays ? 0.16 : 0.11, floorY, wingTopY, 0.12, px, swMaxZ - 0.02);
    parts.addGroundedBox('concreteCream', 0.11, floorY, wingTopY, 0.10, px, swMinZ + 0.02);
    if (i < bays) {
      const bx = px + stepX * 0.5;
      // Lower plinth sill beneath 1st floor windows + maroon spandrel tile between piers
      parts.addGroundedBox('concreteWhite', stepX - 0.08, floorY, floorY + 0.16, 0.08, bx, swMaxZ - 0.02);
      parts.addBox('terracotta', stepX - 0.10, 0.22, 0.06, bx, floorY + floorH + 0.03, swMaxZ - 0.01);
    }
  }

  // Cantilevered 1-story White SE Entrance Canopy Box (`05_s_osme_a_avenue_h0.jpg`)
  parts.addGroundedBox('concreteWhite', 1.15, floorY, floorY + 0.48, 0.72, -30.20, -27.24);
  parts.addBox('glassGrid', 0.92, 0.26, 0.06, -30.20, floorY + 0.24, -26.90);
  parts.addBox('concreteWhite', 1.24, 0.10, 0.78, -30.20, floorY + 0.50, -27.24);

  // 2. Rear / North Recital Wing & Sculptural Octagonal Auditorium Drum (`abelardo-hall/03_ne_service_h245.jpg`)
  // 1-story flat veranda base connecting South wing to North octagonal auditorium
  parts.addGroundedBox('concreteCream', 5.20, floorY, floorY + 0.58, 2.38, -32.65, -30.18);
  parts.addBox('concreteWhite', 5.36, 0.14, 2.48, -32.65, floorY + 0.62, -30.18);
  parts.addBox('terracotta', 2.40, 0.06, 0.95, -31.15, floorY + 0.70, -29.25);

  // Main Sculptural Octagonal Concrete Auditorium Drum (East/NE corner, `X: -31.4, Z: -30.35`)
  const drumCx = -31.45;
  const drumCz = -30.28;
  const drumR = 1.26;
  const drumMidY = floorY + 1.12;
  const drumTopY = floorY + 1.56;
  // Lower projecting octagonal fascia belly + recessed dark clerestory window band + chamfered crown
  parts.addCylinder('concreteCream', drumR + 0.10, drumR - 0.04, 0.52, 8, drumCx, floorY + 0.86, drumCz, Math.PI / 8);
  parts.addCylinder('glassGrid', drumR - 0.12, drumR - 0.12, 0.24, 8, drumCx, drumMidY + 0.14, drumCz, Math.PI / 8);
  parts.addCylinder('concreteWhite', drumR + 0.04, drumR + 0.08, 0.28, 8, drumCx, drumTopY - 0.06, drumCz, Math.PI / 8);
  parts.addCylinder('roofSlate', drumR - 0.08, drumR + 0.02, 0.10, 8, drumCx, drumTopY + 0.10, drumCz, Math.PI / 8);

  // Secondary West Acoustic Rehearsal Drum (`X: -34.05, Z: -30.40`, visible left in `03`)
  const wDrumCx = -34.08;
  const wDrumCz = -30.38;
  parts.addCylinder('concreteCream', 1.02, 0.92, 0.46, 8, wDrumCx, floorY + 0.84, wDrumCz, Math.PI / 8);
  parts.addCylinder('glassGrid', 0.84, 0.84, 0.20, 8, wDrumCx, floorY + 1.16, wDrumCz, Math.PI / 8);
  parts.addCylinder('concreteWhite', 0.98, 1.02, 0.22, 8, wDrumCx, floorY + 1.35, wDrumCz, Math.PI / 8);

  // West service courtyard open arcade columns (`07_w_ylanan_street_h90.jpg`)
  for (let i = 0; i < 4; i++) {
    const az = -31.10 + i * 0.72;
    parts.addGroundedBox('concreteWhite', 0.10, floorY, floorY + 0.62, 0.10, -35.38, az);
  }

  // Stylized courtyard shrubs along South Osmeña terrace & West Ylanan edge
  const foliage = new FoliageCollector(5201);
  foliage.addHedgeLine(-35.2, -26.95, -30.9, -26.95, getElevation(-33, -27), 0.08, 0.09);
  for (const [sx, sz] of [[-29.95, -29.25], [-30.05, -31.25], [-35.20, -31.15]]) {
    foliage.addShrub(sx, getElevation(sx, sz), sz, 0.085);
  }

  const group = parts.buildGroup('Landmark_AbelardoHall', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('ABELARDO HALL', 1.85, 0.20, {
    color: '#6b1d1b',
    bgColor: null,
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700'
  });
  sign.position.set(swCx, wingTopY - 0.01, swMaxZ + 0.10);
  group.add(sign);

  return group;
}
