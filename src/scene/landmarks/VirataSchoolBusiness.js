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
 * Standalone 1:1 low-poly model of the Cesar E. Virata School of Business (VSB).
 * Modeled from Street View references (`vsb/06`, `07`) over its 20-vertex courtyard OSM polygon:
 * - Multi-wing 4-story brutalist sandy-concrete academic building enclosing an open inner atrium hole
 * - Signature diagonal 45-degree sloped concrete shear buttress on the SW wing (`vsb/06_sw_service_h42.jpg`)
 * - Three recessed horizontal dark-grid window bands separated by bold concrete spandrel shelves
 * - Maroon steel rooftop pergola frame + continuous white covered walkway wrapping the West arrival plaza
 */
export function buildVirataSchoolBusiness(b) {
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

  // Exact 20-vertex courtyard polygon shell (`X: 53.78..60.57, Z: -25.64..-19.64`) with open inner atrium hole!
  // Stack concrete floor slabs and recessed window bands cleanly with zero coplanar overlap
  parts.add('concreteSand', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.14));
  for (const [y0, y1] of [
    [floorY + 0.14, floorY + 0.52],
    [floorY + 0.66, floorY + 1.02],
    [floorY + 1.16, floorY + 1.50],
    [floorY + 1.66, roofY - 0.22]
  ]) {
    parts.add('glassGrid', makeExtrudedRingGeo(b.outer, b.holes, y0, y1));
  }

  // Bold projecting brutalist horizontal concrete floor slabs & upper parapet ring matching the exact courtyard polygon
  for (const [y0, y1] of [
    [floorY + 0.52, floorY + 0.66],
    [floorY + 1.02, floorY + 1.16],
    [floorY + 1.50, floorY + 1.66],
    [roofY - 0.22, roofY + 0.04]
  ]) {
    parts.add('concreteSand', makeExtrudedRingGeo(b.outer, b.holes, y0, y1));
  }
  parts.add('roofSlate', makeExtrudedRingGeo(b.outer, b.holes, roofY + 0.04, roofY + 0.09));

  // Structural corner & mid brutalist piers wrapping North, West, East, and South wing faces
  const pierCoords = [
    [54.22, -25.15], [54.18, -23.40], [54.18, -21.55], [54.48, -19.70],
    [56.40, -19.70], [58.50, -19.70], [60.50, -19.72], [59.56, -21.20],
    [59.56, -23.10], [59.56, -25.18], [57.65, -25.25], [55.85, -25.18]
  ];
  for (const [px, pz] of pierCoords) {
    parts.addGroundedBox('concreteSand', 0.24, floorY + 0.06, roofY + 0.06, 0.24, px, pz);
  }

  // Signature 45-degree Sloped Brutalist Concrete Shear Buttress Wing (`vsb/06_sw_service_h42.jpg`)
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

  // Projecting NW Corner Tower Mass (matches `06`, `07` stairwell cube rising slightly above parapet)
  parts.addGroundedBox('concreteSand', 1.35, floorY + 0.06, roofY + 0.28, 1.15, 54.42, -24.55);
  parts.addBox('roofSlate', 1.24, 0.05, 1.04, 54.42, roofY + 0.30, -24.55);

  // Maroon Rooftop Steel Pergola / Sun-Shade Truss Frame atop the South wing (`vsb/06_sw_service_h42.jpg`)
  for (let i = 0; i < 6; i++) {
    const px = 55.2 + i * 0.88;
    parts.addBox('pergolaMaroon', 0.04, 0.08, 1.45, px, roofY + 0.22, -20.42);
  }
  parts.addBox('pergolaMaroon', 4.65, 0.06, 0.05, 57.40, roofY + 0.22, -19.75);
  parts.addBox('pergolaMaroon', 4.65, 0.06, 0.05, 57.40, roofY + 0.22, -21.10);

  // Continuous White Flat-Roofed Covered Arrival Walkway (`vsb/06`, `07`) running along West service curb
  const canY = floorY + 0.52;
  parts.addBox('concreteWhite', 0.58, 0.10, 4.10, 53.72, canY, -22.75);
  for (let i = 0; i <= 5; i++) {
    const pz = -24.65 + (i / 5) * 3.80;
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, 53.50, pz);
    parts.addGroundedBox('concreteWhite', 0.055, floorY + 0.02, canY, 0.055, 53.94, pz);
  }

  // Courtyard and frontage hedges along West service lawn
  const foliage = new FoliageCollector(10201);
  foliage.addHedgeLine(54.25, -19.52, 60.45, -19.52, getElevation(57.2, -19.5), 0.085, 0.095);
  foliage.addShrub(53.45, getElevation(53.45, -21.0), -21.0, 0.085);
  foliage.addShrub(53.45, getElevation(53.45, -24.8), -24.8, 0.085);

  const group = parts.buildGroup('Landmark_VirataSchoolBusiness', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('VIRATA SCHOOL OF BUSINESS', 2.4, 0.20, {
    color: '#2b2824',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.position.set(57.45, roofY - 0.08, -19.62);
  group.add(sign);

  return group;
}
