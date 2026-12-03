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
 * Standalone 1:1 low-poly model of Encarnacion Hall (UP School of Economics).
 * Modeled from Street View references (`school-of-economics/03`, `04`) over its 8-vertex OSM polygon:
 * - 3-story sandy-gray weathered brutalist concrete tower with tall overhanging attic parapet
 * - Deeply recessed rectangular horizontal loggia balconies/windows divided by asymmetric vertical piers
 * - Diagonal diamond-scored stone ground terrace with dark park benches
 * - Signature white flat-roofed colonnade walkway canopy wrapping South/East sides & linking east toward VSB
 */
export function buildSchoolOfEconomics(b) {
  const texConcrete = makeStylizedConcreteTex('#c7beb0', '#9f9689', 901);
  const texWhite = makeStylizedConcreteTex('#f7f5ef', '#e2ded5', 902);
  const texGlass = makeStylizedWindowGridTex(5, 2, 2.0, 1.0);
  const texPaver = makeStylizedPaverTex('#9e9a93', 'rgba(235,232,226,0.45)', true);

  const mats = {
    concreteSand: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texConcrete, roughness: 0.90, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    paverDiag: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.94, flatShading: true }),
    benchDark: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.72, metalness: 0.3, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x575d66, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteSand: 0.35, concreteWhite: 0.35, glassGrid: 0.55, paverDiag: 0.65 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  // OSM Footprint: X: 48.60..52.83 (w=4.23), Z: -26.99..-22.84 (d=4.15)
  const minX = 48.64;
  const maxX = 52.80;
  const minZ = -26.96;
  const maxZ = -22.88;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const wallH = 1.94;
  const roofY = floorY + wallH;

  // Grounded stone plinth & diagonal diamond-scored terrace patio (`school-of-economics/03`)
  parts.add('concreteSand', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.07));
  parts.addGroundedBox('paverDiag', w + 0.72, subBotY, floorY + 0.04, d + 0.72, cx + 0.15, cz + 0.15);

  // Recessed interior shadow & gridded glass box + recessed inner walls (`floorY..roofY`)
  parts.addGroundedBox('interiorDark', w - 0.34, floorY + 0.04, roofY - 0.04, d - 0.34, cx, cz);
  parts.addBox('glassGrid', w - 0.24, 1.32, d - 0.24, cx, floorY + 0.76, cz);

  // Brutalist outer concrete slab bands framing deeply recessed horizontal loggias (Floors 1, 2, 3 + tall solid attic wall)
  parts.addBox('concreteSand', w + 0.06, 0.20, d + 0.06, cx, floorY + 0.66, cz); // Floor 2 spandrel
  parts.addBox('concreteSand', w + 0.06, 0.20, d + 0.06, cx, floorY + 1.18, cz); // Floor 3 spandrel
  parts.addBox('concreteSand', w + 0.10, 0.42, d + 0.10, cx, roofY - 0.20, cz); // Tall solid brutalist attic fascia
  parts.addBox('roofSlate', w - 0.06, 0.06, d - 0.06, cx, roofY + 0.03, cz);

  // Asymmetric thick brutalist concrete corner & mid vertical structural shear piers (`03_s_service_h360.jpg`)
  const xPiers = [minX + 0.05, minX + 1.48, minX + 2.15, minX + 3.24, maxX - 0.05];
  for (const px of xPiers) {
    const pw = px === minX + 0.05 || px === maxX - 0.05 ? 0.26 : 0.16;
    parts.addGroundedBox('concreteSand', pw, floorY + 0.04, roofY, 0.24, px, maxZ - 0.04);
    parts.addGroundedBox('concreteSand', pw, floorY + 0.04, roofY, 0.24, px, minZ + 0.04);
  }
  const zPiers = [minZ + 1.35, minZ + 2.75];
  for (const pz of zPiers) {
    parts.addGroundedBox('concreteSand', 0.24, floorY + 0.04, roofY, 0.18, minX + 0.04, pz);
    parts.addGroundedBox('concreteSand', 0.24, floorY + 0.04, roofY, 0.18, maxX - 0.04, pz);
  }

  // East projecting rear stair core & roof deck wing (`X: 52.04..52.83`)
  parts.addGroundedBox('concreteSand', 0.78, floorY + 0.04, roofY + 0.12, 3.30, 52.44, -25.00);

  // Signature White Flat-Roofed Covered Concrete Walkway Canopy (`03`, `04`) along South (-22.62) & East (53.05) + Bridge to VSB!
  const canY = floorY + 0.52;
  // South canopy leg
  parts.addBox('concreteWhite', w + 0.65, 0.10, 0.66, cx + 0.12, canY, maxZ + 0.28);
  for (let i = 0; i <= 4; i++) {
    const px = minX - 0.10 + (i / 4) * (w + 0.52);
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, px, maxZ + 0.52);
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, px, maxZ + 0.04);
  }
  // East canopy leg + covered crossing connector linking cleanly across service drop-off to VSB (`X: 52.9..53.8`)
  parts.addBox('concreteWhite', 0.62, 0.10, d * 0.78, maxX + 0.26, canY, cz + 0.45);
  for (let j = 0; j <= 3; j++) {
    const pz = cz - d * 0.18 + (j / 3) * (d * 0.72);
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, maxX + 0.48, pz);
  }
  // Covered sky-canopy link spanning the narrow gap east to VSB (`X: 52.85..53.85, Z: -23.9`)
  parts.addBox('concreteWhite', 1.05, 0.10, 0.56, 53.35, canY, -23.95);

  // Dark slate outdoor park benches lined beneath the white South covered walkway (`03_s_service_h360.jpg`)
  for (const bx of [minX + 1.55, minX + 2.45, minX + 3.40]) {
    parts.addGroundedBox('benchDark', 0.44, floorY + 0.03, floorY + 0.13, 0.14, bx, maxZ + 0.20);
  }

  // Shrubs along West courtyard planter
  const foliage = new FoliageCollector(9101);
  foliage.addHedgeLine(minX - 0.18, minZ + 0.4, minX - 0.18, maxZ + 0.1, getElevation(minX, cz), 0.08, 0.09);

  const group = parts.buildGroup('Landmark_UPSEAuditorium', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('UPSE AUDITORIUM', 1.85, 0.20, {
    color: '#2b2824',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.position.set(cx, roofY - 0.18, maxZ + 0.095);
  group.add(sign);

  return group;
}

/**
 * Standalone 1:1 low-poly model of the main UP School of Economics (Encarnacion Hall) courtyard building.
 */
export function buildUPSEMain(b) {
  const texConcrete = makeStylizedConcreteTex('#c9c0b2', '#a1988a', 1001);
  const texWhite = makeStylizedConcreteTex('#f7f5ef', '#e2ded5', 1002);
  const texGlass = makeStylizedWindowGridTex(6, 2, 2.2, 1.0);

  const mats = {
    concreteSand: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texConcrete, roughness: 0.89, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.94, flatShading: true }),
    pergolaMaroon: new THREE.MeshStandardMaterial({ color: 0x6b2824, roughness: 0.72, metalness: 0.25, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteSand: 0.35, concreteWhite: 0.35, glassGrid: 0.55 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;
  const wallH = 2.02;
  const roofY = floorY + wallH;

  parts.add('concreteSand', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.14));
  for (const [y0, y1] of [
    [floorY + 0.14, floorY + 0.52],
    [floorY + 0.66, floorY + 1.02],
    [floorY + 1.16, floorY + 1.50],
    [floorY + 1.66, roofY - 0.22]
  ]) {
    parts.add('glassGrid', makeExtrudedRingGeo(b.outer, b.holes, y0, y1));
  }

  for (const [y0, y1] of [
    [floorY + 0.52, floorY + 0.66],
    [floorY + 1.02, floorY + 1.16],
    [floorY + 1.50, floorY + 1.66],
    [roofY - 0.22, roofY + 0.04]
  ]) {
    parts.add('concreteSand', makeExtrudedRingGeo(b.outer, b.holes, y0, y1));
  }
  parts.add('roofSlate', makeExtrudedRingGeo(b.outer, b.holes, roofY + 0.04, roofY + 0.09));

  const pierCoords = [
    [54.22, -25.15], [54.18, -23.40], [54.18, -21.55], [54.48, -19.70],
    [56.40, -19.70], [58.50, -19.70], [60.50, -19.72], [59.56, -21.20],
    [59.56, -23.10], [59.56, -25.18], [57.65, -25.25], [55.85, -25.18]
  ];
  for (const [px, pz] of pierCoords) {
    parts.addGroundedBox('concreteSand', 0.24, floorY + 0.06, roofY + 0.06, 0.24, px, pz);
  }

  const slopeShape = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.45, 0),
    new THREE.Vector2(1.45, wallH + 0.18),
    new THREE.Vector2(0.88, wallH + 0.18),
    new THREE.Vector2(0, 0.62)
  ]);
  const slopeGeo = new THREE.ExtrudeGeometry(slopeShape, { depth: 0.22, bevelEnabled: false });
  slopeGeo.rotateY(-Math.PI / 2);
  slopeGeo.translate(54.24, floorY, -21.65);
  parts.add('concreteSand', slopeGeo);

  parts.addGroundedBox('concreteSand', 1.35, floorY + 0.06, roofY + 0.28, 1.15, 54.42, -24.55);
  parts.addBox('roofSlate', 1.24, 0.05, 1.04, 54.42, roofY + 0.30, -24.55);

  for (let i = 0; i < 6; i++) {
    const px = 55.2 + i * 0.88;
    parts.addBox('pergolaMaroon', 0.04, 0.08, 1.45, px, roofY + 0.22, -20.42);
  }
  parts.addBox('pergolaMaroon', 4.65, 0.06, 0.05, 57.40, roofY + 0.22, -19.75);
  parts.addBox('pergolaMaroon', 4.65, 0.06, 0.05, 57.40, roofY + 0.22, -21.10);

  const canY = floorY + 0.52;
  parts.addBox('concreteWhite', 0.58, 0.10, 4.10, 53.72, canY, -22.75);
  for (let i = 0; i <= 5; i++) {
    const pz = -24.65 + (i / 5) * 3.80;
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, 53.50, pz);
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, 53.94, pz);
  }

  const foliage = new FoliageCollector(10201);
  foliage.addHedgeLine(54.25, -19.52, 60.45, -19.52, getElevation(57.2, -19.5), 0.085, 0.095);
  foliage.addShrub(53.45, getElevation(53.45, -21.0), -21.0, 0.085);
  foliage.addShrub(53.45, getElevation(53.45, -24.8), -24.8, 0.085);

  const group = parts.buildGroup('Landmark_UPSEMain', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('UP SCHOOL OF ECONOMICS', 2.4, 0.20, {
    color: '#2b2824',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.position.set(57.45, roofY - 0.08, -19.62);
  group.add(sign);

  return group;
}
