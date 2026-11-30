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
 * Standalone 1:1 low-poly model of the UP Diliman College of Arts & Letters (CAL New Building).
 * Modeled from Street View references (`cal/03`, `04`, `07`, `08`) over its rotated 10-vertex OSM footprint:
 * - 4-story warm-white concrete institutional block with tall overhanging attic fascia
 * - Recessed multi-pane steel-gridded horizontal ribbon glazing & vertical structural pilasters
 * - Prominent semi-cylindrical curved glass & spandrel rotunda staircase drum along the NW plaza
 * - Projecting 2-story cantilevered NW entrance box wing with open ground undercroft & circular mural relief
 */
export function buildCALNew(b) {
  const texCream = makeStylizedConcreteTex('#f2ede4', '#d8cfbf', 1501);
  const texWhite = makeStylizedConcreteTex('#faf7f1', '#e4dfd4', 1502);
  const texGlass = makeStylizedWindowGridTex(6, 2, 2.2, 1.0);
  const texPaver = makeStylizedPaverTex('#cbc3b5', 'rgba(82,72,62,0.34)', false);

  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.88, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWhite, roughness: 0.85, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x9fa3a8, roughness: 0.92, flatShading: true }),
    paver: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.92, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.24, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.62, metalness: 0.25, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a2128, roughness: 0.94, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x6b727c, roughness: 0.90, flatShading: true }),
    reliefMaroon: new THREE.MeshStandardMaterial({ color: 0x6b1d1b, roughness: 0.72, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { concreteCream: 0.35, concreteWhite: 0.35, glassGrid: 0.55, paver: 0.55 }
  });
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  const coreCx = -11.515;
  const coreCz = 15.025;
  const rotY = 0.49; // 28.07 deg aligned to Quirino Ave & T.M. Kalaw / OSM footprint
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => [coreCx + lx * cosR + lz * sinR, coreCz - lx * sinR + lz * cosR];

  const wingW = 5.12;
  const wingD = 2.84;
  const wallH = 2.02;
  const atticH = 0.24;
  const roofY = floorY + wallH;
  const stories = 4;
  const floorH = wallH / stories;

  // Grounded sub-ground foundation plinth + stepped NW entry forecourt apron
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.08));
  const [apX, apZ] = toWorld(-0.45, -1.78);
  parts.addGroundedBox('paver', 4.30, subBotY, floorY + 0.03, 1.05, apX, apZ, rotY);

  // Inner dark recessed core + horizontal window glass shell
  parts.addGroundedBox('interiorDark', wingW - 0.26, floorY + 0.04, roofY - 0.04, wingD - 0.26, coreCx, coreCz, rotY);
  for (let fl = 0; fl < stories; fl++) {
    const sy = floorY + fl * floorH;
    const winH = floorH * 0.62;
    const winMidY = sy + floorH * 0.52;
    parts.addBox('glassGrid', wingW - 0.14, winH, wingD - 0.14, coreCx, winMidY, coreCz, 0, rotY, 0);
    // Floor slab spandrel apron
    parts.addBox('concreteCream', wingW + 0.04, floorH * 0.38, wingD + 0.04, coreCx, sy + floorH * 0.19, coreCz, 0, rotY, 0);
  }

  // Tall flat projecting white attic fascia + dark recessed rooftop slab + mechanical penthouse
  parts.addBox('concreteWhite', wingW + 0.18, atticH, wingD + 0.18, coreCx, roofY + atticH * 0.5, coreCz, 0, rotY, 0);
  parts.addBox('roofDeck', wingW - 0.08, 0.06, wingD - 0.08, coreCx, roofY + atticH + 0.02, coreCz, 0, rotY, 0);
  const [phX, phZ] = toWorld(0.65, 0.15);
  parts.addBox('concreteCream', 1.55, 0.24, 1.15, phX, roofY + atticH + 0.12, phZ, 0, rotY, 0);

  // Rhythmic exterior vertical concrete structural pilasters along both long facades (N & S) & end bays
  const bayCount = 6;
  const hw = wingW * 0.5;
  const hd = wingD * 0.5;
  for (let i = 0; i <= bayCount; i++) {
    const lx = -hw + (i / bayCount) * wingW;
    for (const lz of [-hd + 0.02, hd - 0.02]) {
      const [px, pz] = toWorld(lx, lz);
      const isCorner = i === 0 || i === bayCount;
      parts.addGroundedBox('concreteWhite', isCorner ? 0.18 : 0.11, floorY, roofY + 0.02, 0.14, px, pz, rotY);
    }
  }
  for (const lx of [-hw + 0.03, hw - 0.03]) {
    const [ex, ez] = toWorld(lx, 0);
    parts.addGroundedBox('concreteWhite', 0.14, floorY, roofY + 0.02, 0.11, ex, ez, rotY);
  }

  // Signature Curved Semi-Cylindrical Glass Rotunda Stair Tower (`cal/07`, `08`) matching NW polygon bulge
  const [rotX, rotZ] = toWorld(-0.42, -1.42);
  const rotRad = 0.58;
  parts.addGroundedBox('plinthStone', rotRad * 2.08, subBotY, floorY + 0.08, rotRad * 1.1, rotX, rotZ, rotY);
  for (let fl = 0; fl < stories; fl++) {
    const sy = floorY + fl * floorH;
    // Curved cream horizontal spandrel ring + curved gridded glass drum
    parts.addCylinder('concreteCream', rotRad + 0.02, rotRad + 0.02, floorH * 0.36, 14, rotX, sy + floorH * 0.18, rotZ, rotY);
    parts.addCylinder('glassGrid', rotRad - 0.02, rotRad - 0.02, floorH * 0.64, 14, rotX, sy + floorH * 0.68, rotZ, rotY);
  }
  // Vertical dark mullion fins wrapping the curved glass rotunda
  for (let m = 0; m < 7; m++) {
    const ang = -Math.PI * 0.85 + (m / 6) * Math.PI * 0.70;
    const mlX = -0.42 + Math.cos(ang) * rotRad;
    const mlZ = -1.42 + Math.sin(ang) * rotRad;
    const [wx, wz] = toWorld(mlX, mlZ);
    parts.addGroundedBox('mullionDark', 0.035, floorY + 0.06, roofY, 0.035, wx, wz, rotY - ang);
  }
  parts.addCylinder('concreteWhite', rotRad + 0.06, rotRad + 0.06, atticH, 14, rotX, roofY + atticH * 0.5, rotZ, rotY);
  parts.addCylinder('roofDeck', rotRad - 0.04, rotRad - 0.04, 0.05, 14, rotX, roofY + atticH + 0.02, rotZ, rotY);

  // Projecting 2-Story Cantilevered NW Entrance Box Annex (`cal/08_n_service_h180.jpg`) on West NW corner
  const boxW = 1.48;
  const boxD = 0.92;
  const boxLx = -1.68;
  const boxLz = -1.64;
  const [bx, bz] = toWorld(boxLx, boxLz);
  const boxBotY = floorY + 0.52;
  const boxTopY = floorY + 1.50;
  // Recessed shadowed entrance alcove wall & piers supporting the cantilevered upper auditorium box
  const [recX, recZ] = toWorld(boxLx, boxLz + 0.24);
  parts.addGroundedBox('concreteCream', boxW - 0.14, floorY, boxBotY + 0.04, 0.38, recX, recZ, rotY);
  const [pierWX, pierWZ] = toWorld(boxLx - boxW * 0.44, boxLz - 0.12);
  parts.addGroundedBox('concreteWhite', 0.16, subBotY, boxTopY, boxD * 0.82, pierWX, pierWZ, rotY);

  // Cantilevered upper volume with horizontal window band & small side casement
  parts.addBox('concreteWhite', boxW, boxTopY - boxBotY, boxD, bx, (boxBotY + boxTopY) * 0.5, bz, 0, rotY, 0);
  parts.addBox('concreteCream', boxW + 0.06, 0.12, boxD + 0.06, bx, boxTopY - 0.05, bz, 0, rotY, 0);
  const [bwX, bwZ] = toWorld(boxLx + 0.14, boxLz - boxD * 0.5 + 0.01);
  parts.addBox('glassGrid', boxW * 0.56, 0.28, 0.06, bwX, boxBotY + 0.42, bwZ, 0, rotY, 0);
  const [swX, swZ] = toWorld(boxLx - 0.42, boxLz - boxD * 0.5 + 0.01);
  parts.addBox('glassGrid', 0.24, 0.28, 0.06, swX, boxBotY + 0.42, swZ, 0, rotY, 0);

  // Circular spiral relief medallion mounted inside the NW entrance undercroft (`08_n_service_h180.jpg`)
  const [medX, medZ] = toWorld(boxLx - 0.42, boxLz + 0.04);
  const medGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12);
  medGeo.rotateX(Math.PI / 2);
  medGeo.rotateY(rotY);
  medGeo.translate(medX, floorY + 0.24, medZ);
  parts.add('reliefMaroon', medGeo);

  // Foreground stylized hedges & tropical shrubs along the Quirino lawn edge & NW entry plaza
  const foliage = new FoliageCollector(15201);
  const [h0X, h0Z] = toWorld(-2.45, 1.56);
  const [h1X, h1Z] = toWorld(2.45, 1.56);
  foliage.addHedgeLine(h0X, h0Z, h1X, h1Z, getElevation(coreCx, coreCz), 0.09, 0.10);
  for (const lx of [-0.95, 0.25, 1.15]) {
    const [sx, sz] = toWorld(lx, -1.62);
    foliage.addShrub(sx, floorY + 0.02, sz, 0.085);
  }

  const group = parts.buildGroup('Landmark_CALNew', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('COLLEGE OF ARTS AND LETTERS', 2.05, 0.18, {
    color: '#2e343c',
    bgColor: null,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700'
  });
  const [sgX, sgZ] = toWorld(1.22, -hd - 0.11);
  sign.position.set(sgX, roofY + atticH * 0.5, sgZ);
  sign.rotation.y = Math.PI + rotY;
  group.add(sign);

  return group;
}
