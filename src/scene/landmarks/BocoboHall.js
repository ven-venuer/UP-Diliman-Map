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
 * Standalone 1:1 low-poly model of Bocobo Hall (UP Law Center).
 * Modeled from Street View references (`bocobo-hall/01`, `02`, `05`, `06`) over its 5-vertex OSM polygon:
 * - Full-height freestanding slender white concrete colonnade piers supporting overhanging flat roof cornice
 * - Deeply recessed 3-story dark gray concrete core with vertical casement glazing strips
 * - Continuous projecting 2nd-floor concrete slab overhang over shaded ground colonnade
 * - Set-back dark terracotta-red penthouse roof monitor + large white circular UP seal medallion
 */
export function buildBocoboHall(b) {
  const texWhite = makeStylizedConcreteTex('#f5f2eb', '#dfdad0', 801);
  const texCore = makeStylizedConcreteTex('#76797d', '#585b60', 802);
  const texTerra = makeStylizedConcreteTex('#8f342a', '#69221a', 803);
  const texGlass = makeStylizedWindowGridTex(3, 2, 1.5, 1.0);

  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.84, flatShading: true }),
    coreGray: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCore, roughness: 0.88, flatShading: true }),
    terracottaPenthouse: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerra, roughness: 0.82, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1d2329, roughness: 0.92, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteWhite: 0.35, coreGray: 0.38, terracottaPenthouse: 0.40, glassGrid: 0.55 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  // Footprint X: 36.90..41.45 (w=4.55), Z: -35.62..-32.78 (d=2.84)
  const minX = 36.90;
  const maxX = 41.45;
  const minZ = -35.62;
  const maxZ = -32.78;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const wallH = 1.72;
  const roofY = floorY + wallH;

  // Grounded perimeter concrete plinth matching OSM footprint
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.08));

  // Recessed 3-story dark gray concrete building core set behind freestanding colonnade
  const coreW = w - 0.36;
  const coreD = d - 0.36;
  parts.addGroundedBox('interiorDark', coreW - 0.14, floorY + 0.04, roofY - 0.04, coreD - 0.14, cx, cz);
  parts.addGroundedBox('coreGray', coreW, floorY + 0.04, roofY - 0.02, coreD, cx, cz);

  // Gridded horizontal ribbon glass bands (Floor 1 shaded lobby + Floor 2 + Floor 3)
  for (const [wy, wh] of [[floorY + 0.32, 0.36], [floorY + 0.88, 0.40], [floorY + 1.38, 0.38]]) {
    parts.addBox('glassGrid', coreW + 0.03, wh, coreD + 0.03, cx, wy, cz);
  }
  // Solid dark concrete center wall pier on North front facing Magsaysay Ave (holds UP Law seal medallion in `bocobo-hall/01`)
  parts.addGroundedBox('coreGray', 0.92, floorY + 0.52, roofY, 0.12, cx, cz - coreD * 0.5 - 0.01);

  // White 2nd-floor projecting gallery overhang slab + main top overhanging white roof fascia
  parts.addBox('concreteWhite', w + 0.18, 0.09, d + 0.18, cx, floorY + 0.56, cz);
  parts.addBox('concreteWhite', w + 0.24, 0.16, d + 0.24, cx, roofY + 0.02, cz);
  parts.addBox('roofSlate', w - 0.06, 0.05, d - 0.06, cx, roofY + 0.12, cz);

  // Set-back Dark Terracotta-Red Penthouse Roof Monitor (`bocobo-hall/01_ne_magsaysay_avenue_h191.jpg`)
  parts.addBox('terracottaPenthouse', w * 0.78, 0.28, d * 0.62, cx, roofY + 0.24, cz);
  parts.addBox('glassGrid', w * 0.72, 0.12, d * 0.64, cx, roofY + 0.24, cz);
  parts.addBox('roofSlate', w * 0.80, 0.05, d * 0.64, cx, roofY + 0.39, cz);

  // Freestanding Full-Height White Colonnade Piers wrapping all 4 elevations (`bocobo-hall/01`, `02`)
  const baysX = 11;
  for (let i = 0; i <= baysX; i++) {
    const px = minX + (i / baysX) * w;
    for (const pz of [minZ + 0.03, maxZ - 0.03]) {
      parts.addGroundedBox('concreteWhite', 0.095, floorY + 0.04, roofY, 0.095, px, pz);
    }
  }
  const baysZ = 5;
  for (let j = 1; j < baysZ; j++) {
    const pz = minZ + (j / baysZ) * d;
    for (const px of [minX + 0.03, maxX - 0.03]) {
      parts.addGroundedBox('concreteWhite', 0.095, floorY + 0.04, roofY, 0.095, px, pz);
    }
  }

  // Prominent Circular White UP Seal Medallion centered on North recessed wall facing Magsaysay Ave (`01_ne_magsaysay_avenue_h191.jpg`)
  const medGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.06, 14);
  medGeo.rotateX(Math.PI / 2);
  medGeo.translate(cx, floorY + 1.18, cz - coreD * 0.5 - 0.05);
  parts.add('concreteWhite', medGeo);

  // Perimeter manicured hedges along North Magsaysay Ave lawn & entry plaza
  const foliage = new FoliageCollector(8101);
  foliage.addHedgeLine(minX - 0.1, minZ - 0.16, maxX + 0.1, minZ - 0.16, getElevation(cx, minZ), 0.08, 0.09);
  foliage.addShrub(minX - 0.18, getElevation(minX, cz), cz - 0.6, 0.09);
  foliage.addShrub(maxX + 0.18, getElevation(maxX, cz), cz - 0.6, 0.09);

  const group = parts.buildGroup('Landmark_BocoboHall', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('BOCOBO HALL', 1.65, 0.19, {
    color: '#2e343d',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  sign.position.set(cx, roofY + 0.02, minZ - 0.14);
  sign.rotation.y = Math.PI;
  group.add(sign);

  return group;
}
