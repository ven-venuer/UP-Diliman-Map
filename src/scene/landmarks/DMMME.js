import * as THREE from 'three';
import {
  FoliageCollector,
  PartCollector,
  addFootprintFacade,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.011) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.03) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 6);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

function addLatticeTower(parts, bucket, cx, baseY, cz, width = 0.16, height = 0.62) {
  const hw = width * 0.5;
  for (const sx of [-hw, hw]) {
    for (const sz of [-hw, hw]) {
      parts.addGroundedBox(bucket, 0.018, baseY, baseY + height, 0.018, cx + sx, cz + sz);
    }
  }
  const levels = 3;
  for (let i = 1; i <= levels; i++) {
    const ly = baseY + (i / levels) * height;
    parts.addBox(bucket, width + 0.02, 0.016, 0.016, cx, ly, cz - hw);
    parts.addBox(bucket, width + 0.02, 0.016, 0.016, cx, ly, cz + hw);
    parts.addBox(bucket, 0.016, 0.016, width + 0.02, cx - hw, ly, cz);
    parts.addBox(bucket, 0.016, 0.016, width + 0.02, cx + hw, ly, cz);
  }
  parts.addBox(bucket, width * 1.15, 0.025, width * 1.15, cx, baseY + height + 0.015, cz);
}

function addPalmTree(parts, x, baseY, z, height = 0.92, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.032, 0.052, height, 6, x, baseY + height * 0.5, z);
  for (let f = 0; f < 6; f++) {
    const ang = yaw + (f / 6) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.13, 0.022, 0.44);
    frond.rotateX(-0.28);
    frond.rotateY(ang);
    frond.translate(x + Math.sin(ang) * 0.20, baseY + height + 0.03, z + Math.cos(ang) * 0.20);
    parts.add('shrubBright', frond);
  }
}

/**
 * 1:1 Low-Poly Landmark for UP Diliman Department of Mining, Metallurgical & Materials Engg (DMMME).
 * Modeled from 8 Google Street View refs (`images/street-view-refs/dmmme/01..08`, cx: -7.82, cz: 64.60):
 * - Exact 26-vertex 2D OSM footprint (`b.outer`) with inner west turnaround court preserved
 * - 2-storey off-white concrete academic/lab wings with bronze-mullioned multi-pane windows,
 *   projecting concrete sunshade eyebrows, and dark-trimmed overhanging roof eaves
 * - South facade (`Edge 18`, z = 68.02): downhill ground-floor multi-pane windows + louvered
 *   utility doors + porch canopy, upper-floor horizontal silver brise-soleil louvers, and
 *   2 rooftop steel lattice exhaust masts
 * - SE main arrival plaza (`x ~ -4.1, z ~ 68.0`): wide concrete steps with metal handrails,
 *   tall tilted steel-grid cantilevered canopy on V-strut columns, recessed 2-storey glazed lobby,
 *   and taller SE concrete wall with wide framed upper window + red/gold DMMME seal + signage
 * - NE/E terrace 3-bar steel fence, palms, and road-safe foreground hedges & shade tree
 */
export function buildDMMME(b) {
  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({ color: 0xe7e3da, roughness: 0.87, flatShading: true }),
    concreteSlab: new THREE.MeshStandardMaterial({ color: 0xf1eee7, roughness: 0.84, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x767c82, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263846, roughness: 0.26, metalness: 0.24, flatShading: true }),
    canopyGlass: new THREE.MeshStandardMaterial({ color: 0x8ea4b2, roughness: 0.35, metalness: 0.18, flatShading: true }),
    mullionBronze: new THREE.MeshStandardMaterial({ color: 0x5c4c3e, roughness: 0.64, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.92, flatShading: true }),
    metalSilver: new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.42, metalness: 0.48, flatShading: true }),
    fenceDark: new THREE.MeshStandardMaterial({ color: 0x4b463d, roughness: 0.72, flatShading: true }),
    sealRed: new THREE.MeshStandardMaterial({ color: 0x9b2424, roughness: 0.55, flatShading: true }),
    sealGold: new THREE.MeshStandardMaterial({ color: 0xc59b38, roughness: 0.42, metalness: 0.38, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x605242, roughness: 0.92, flatShading: true }),
    trunkBrown: new THREE.MeshStandardMaterial({ color: 0x5c4b3b, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const foliage = new FoliageCollector(8092951);
  const { minY, maxY } = getFootprintElevationRange(b.outer);

  // Uphill NW corner reaches ~0.88; keep main floorY >= maxY + 0.12 and ground plinth to minY - 0.65
  const floorY = maxY + 0.12;
  const subBotY = minY - 0.65;
  const wallH = 0.72; // 2 storeys above main datum (3.6m/floor)

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 2,
    bayTarget: 0.92,
    windowStyle: 'punched',
    plinthMat: 'concreteWall',
    wallMat: 'concreteWall',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWall',
    mullionMat: 'mullionBronze',
    hoodMat: 'concreteSlab',
    spandrelMat: 'concreteSlab',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.065
  });

  // 1. South Wing (`Edge 18`: x = -10.38..-4.70, z = 68.02, facing +Z South)
  //    Downhill terrain here is ~0.48..0.52, exposing the lower ground-floor lab bays (`04_se_service_h334.jpg`, `05_s_service_h360.jpg`)
  const southZ = 68.02;
  const southGroundY = 0.54;
  const gfWinY = southGroundY + 0.21;

  // Louvered utility double doors at far left (x ~ -9.85) + small water tank stand
  parts.addBox('concreteSlab', 0.36, 0.32, 0.04, -9.85, southGroundY + 0.16, southZ + 0.02);
  parts.addBox('mullionBronze', 0.018, 0.30, 0.05, -9.85, southGroundY + 0.16, southZ + 0.03);
  parts.addCylinder('metalSilver', 0.06, 0.06, 0.14, 8, -9.55, southGroundY + 0.20, southZ + 0.10);

  // 4 ground-floor multi-pane windows across South wing
  for (const wx of [-8.85, -7.85, -6.85, -5.85]) {
    parts.addBox('glassSlate', 0.56, 0.24, 0.03, wx, gfWinY, southZ + 0.02);
    for (const mx of [-0.18, 0, 0.18]) {
      parts.addBox('metalSilver', 0.014, 0.24, 0.04, wx + mx, gfWinY, southZ + 0.03);
    }
    parts.addBox('metalSilver', 0.56, 0.014, 0.04, wx, gfWinY, southZ + 0.03);
  }
  // Small ground-floor cantilevered porch canopy on right bay of South wing
  parts.addBox('concreteSlab', 0.72, 0.045, 0.22, -5.85, southGroundY + 0.38, southZ + 0.11);

  // Horizontal silver metal brise-soleil louvers on right upper bays of South wing (`x = -6.75..-4.85`)
  for (let lv = 0; lv < 6; lv++) {
    parts.addBox('metalSilver', 1.85, 0.016, 0.10, -5.80, floorY + 0.14 + lv * 0.052, southZ + 0.08);
  }
  for (const vx of [-6.70, -6.10, -5.50, -4.90]) {
    parts.addBox('metalSilver', 0.018, 0.32, 0.10, vx, floorY + 0.27, southZ + 0.06);
  }

  // Overhanging dark-trimmed roof eave & 2 rooftop steel lattice exhaust masts
  parts.addBox('concreteSlab', 5.85, 0.055, 0.24, -7.48, floorY + wallH + 0.06, southZ + 0.08, 0.08, 0, 0);
  parts.addBox('interiorDark', 5.82, 0.025, 0.20, -7.48, floorY + wallH + 0.03, southZ + 0.07, 0.08, 0, 0);
  addLatticeTower(parts, 'metalSilver', -4.95, floorY + wallH + 0.06, 67.45, 0.16, 0.62);
  addLatticeTower(parts, 'metalSilver', -8.35, floorY + wallH + 0.06, 67.35, 0.16, 0.54);

  // 2. SE Main Arrival Plaza (`x ~ -4.15, z = 68.02`, clearing `way-509623225` at z >= 68.68)
  const entX = -4.05;
  const driveY = getElevation(entX, 68.65);
  const landingY = 0.86;

  // Wide concrete entrance steps (5 risers, max z = 68.52) + silver handrails
  for (let st = 0; st < 5; st++) {
    const sy = landingY - (st / 4) * Math.max(0.06, landingY - driveY);
    parts.addGroundedBox('concreteSlab', 1.45, subBotY, sy, 0.10, entX, southZ + 0.12 + st * 0.09);
  }
  for (const hs of [-0.68, -0.18, 0.32, 0.68]) {
    addAngledRail(
      parts, 'metalSilver',
      entX + hs, landingY + 0.11, southZ + 0.12,
      entX + hs, driveY + 0.11, southZ + 0.50,
      0.010
    );
  }

  // Recessed 2-storey glazed lobby entrance behind canopy
  parts.addBox('interiorDark', 1.25, 0.72, 0.05, entX, floorY + 0.02, southZ + 0.02);
  parts.addBox('glassSlate', 1.15, 0.66, 0.06, entX, floorY + 0.02, southZ + 0.03);
  for (const mx of [-0.38, 0, 0.38]) {
    parts.addBox('mullionBronze', 0.022, 0.68, 0.07, entX + mx, floorY + 0.02, southZ + 0.04);
  }
  parts.addBox('mullionBronze', 1.16, 0.024, 0.07, entX, floorY + 0.04, southZ + 0.04);

  // Tall tilted steel-grid cantilevered arrival canopy + V-strut columns (`04_se_service_h334.jpg`)
  const canopyY = floorY + 0.68;
  const canopyZ = southZ + 0.28;
  const canopyPitch = -0.14;
  parts.addBox('canopyGlass', 1.56, 0.024, 0.68, entX, canopyY, canopyZ, canopyPitch, 0, 0);
  for (const rx of [-0.76, -0.38, 0, 0.38, 0.76]) {
    parts.addBox('metalSilver', 0.028, 0.045, 0.70, entX + rx, canopyY, canopyZ, canopyPitch, 0, 0);
  }
  for (const rz of [-0.32, 0, 0.32]) {
    parts.addBox('metalSilver', 1.56, 0.042, 0.028, entX, canopyY - rz * Math.sin(canopyPitch), canopyZ + rz, canopyPitch, 0, 0);
  }
  // Two tall support columns + V-strut braces grounded onto landing
  for (const cs of [-0.66, 0.66]) {
    const colX = entX + cs;
    const colZ = southZ + 0.54;
    const colTopY = canopyY + 0.02;
    parts.addGroundedBox('metalSilver', 0.042, landingY - 0.04, colTopY, 0.042, colX, colZ);
    addAngledRail(parts, 'metalSilver', colX, colTopY - 0.16, colZ, colX, colTopY, colZ - 0.16, 0.012);
    addAngledRail(parts, 'metalSilver', colX, colTopY - 0.16, colZ, colX - Math.sign(cs) * 0.12, colTopY, colZ, 0.012);
  }

  // 3. Taller SE Corner Massing + Framed Upper Window + DMMME Circular Seal (`04_se_service_h334.jpg`)
  const seWallX = -3.35;
  const seTopY = floorY + wallH + 0.20;
  parts.addGroundedBox('concreteWall', 1.32, subBotY, seTopY, 0.65, seWallX, 67.68);
  parts.addBox('concreteSlab', 1.44, 0.055, 0.78, seWallX, seTopY + 0.03, 67.68, -0.06, 0, 0);

  // Projecting framed upper window on SE wall left side
  const seWinX = -3.65;
  const seWinY = floorY + 0.42;
  parts.addBox('concreteSlab', 0.56, 0.26, 0.08, seWinX, seWinY, southZ + 0.04);
  parts.addBox('glassSlate', 0.48, 0.20, 0.09, seWinX, seWinY, southZ + 0.05);
  for (const mx of [-0.14, 0, 0.14]) {
    parts.addBox('mullionBronze', 0.016, 0.20, 0.10, seWinX + mx, seWinY, southZ + 0.05);
  }

  // DMMME circular red-and-gold seal emblem mounted high on SE facade
  const sealX = -3.05;
  const sealY = floorY + 0.56;
  const sealZ = southZ + 0.04;
  parts.addCylinder('sealGold', 0.13, 0.13, 0.025, 16, sealX, sealY, sealZ, Math.PI / 2, 0, 0);
  parts.addCylinder('sealRed', 0.10, 0.10, 0.032, 16, sealX, sealY, sealZ + 0.005, Math.PI / 2, 0, 0);

  // 4. NE/E Terrace Retaining Wall + 3-Bar Steel Fence & Palms (`01_ne_service_h254.jpg`)
  //    Placed along East lawn edge (x = -2.45, z = 64.4..66.2), clear of East wing (-3.07) & footways
  const fenceX = -2.45;
  const fenceZ = 65.30;
  const fenceY = getElevation(fenceX, fenceZ);
  parts.addGroundedBox('concreteWall', 0.14, subBotY, fenceY + 0.08, 1.80, fenceX, fenceZ);
  for (const barY of [fenceY + 0.14, fenceY + 0.22, fenceY + 0.30]) {
    parts.addBox('fenceDark', 0.022, 0.022, 1.76, fenceX + 0.04, barY, fenceZ);
  }
  for (const fz of [-0.84, 0, 0.84]) {
    parts.addGroundedBox('fenceDark', 0.024, fenceY + 0.06, fenceY + 0.31, 0.024, fenceX + 0.04, fenceZ + fz);
  }
  addPalmTree(parts, -2.68, getElevation(-2.68, 64.85), 64.85, 0.88, 0.4);
  addPalmTree(parts, -2.68, getElevation(-2.68, 65.75), 65.75, 0.96, 1.7);

  // 5. Road-Safe Foreground Landscaping (`03_se_veleasquez_extension_h307.jpg` & `04_se_service_h334.jpg`)
  //    Placed on the SE grassy lawn north of footway `way-1232566649` (z <= 67.5)
  const treeX = -2.05;
  const treeZ = 67.25;
  const treeY = getElevation(treeX, treeZ);
  parts.addCylinder('trunkBrown', 0.036, 0.052, 0.42, 6, treeX, treeY + 0.21, treeZ);
  foliage.addPuff(treeX, treeY + 0.50, treeZ, 0.36, 0.18, 0.36, 0x4b7d3e);
  foliage.addPuff(treeX - 0.16, treeY + 0.46, treeZ + 0.10, 0.22, 0.14, 0.22, 0x3b6932);
  foliage.addPuff(treeX + 0.16, treeY + 0.47, treeZ - 0.08, 0.22, 0.14, 0.22, 0x5c8f4a);
  foliage.addHedgeLine(-2.55, 67.45, -1.55, 67.20, getElevation(-2.05, 67.32), 0.12, 0.12);
  foliage.addHedgeLine(-2.60, 64.45, -2.60, 66.15, getElevation(-2.60, 65.30), 0.11, 0.11);

  const group = parts.buildGroup('Landmark_DMMME', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  const sign = makeFacadeSign('DMMME', 0.92, 0.14, { color: '#7a5f28' });
  sign.position.set(sealX, floorY + 0.36, southZ + 0.05);
  group.add(sign);

  return group;
}
