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

  const group = parts.buildGroup('Landmark_SchoolOfEconomics', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('SCHOOL OF ECONOMICS', 2.0, 0.20, {
    color: '#2b2824',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.position.set(cx, roofY - 0.18, maxZ + 0.095);
  group.add(sign);

  return group;
}
