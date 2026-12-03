import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addFoliageClusters(parts, coords, minR = 0.09, maxR = 0.15) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.16, 0.84, 1.06);
    g.rotateY(idx * 0.8);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
  });
}

function addPalmTree(parts, x, baseY, z, height = 1.05, yaw = 0) {
  parts.addCylinder('palmTrunk', 0.035, 0.055, height, 6, x, baseY + height * 0.5, z);
  for (let f = 0; f < 6; f++) {
    const ang = yaw + (f / 6) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.13, 0.025, 0.46);
    frond.rotateX(-0.26);
    frond.rotateY(ang);
    frond.translate(x + Math.sin(ang) * 0.21, baseY + height + 0.04, z + Math.cos(ang) * 0.21);
    parts.add('shrubBright', frond);
  }
}

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.013) {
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

/**
 * 1:1 Low-Poly Landmark for UP Diliman Institute of Biology (osm-rel-8092380).
 * Modeled from A. Maria Regidor Street (East), South service road, and SW rounded drum Street View refs:
 * - Exact 61-vertex OSM footprint + 3 interior courtyard holes with 2 main upper levels over a grounded lower-ground base
 * - White precast concrete spandrels, tall vertical fin piers rising past the parapet, and continuous horizontal ribbon windows
 * - Rounded West/SW drum with alternating vertical white piers & teal-green glass-block bays above a louvered ground base
 * - Projecting South 2-level lobby portico with 3-column colonnade, wraparound 2F ribbon glazing, roof deck railing,
 *   teal-green translucent covered walkways, yellow wheelchair ramp, and recessed garage bay
 * - East A. Maria Regidor main entrance with projecting green canopy, wide concrete steps, curved cheek planters, and palms.
 */
export function buildInstituteOfBiology(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xedece6, roughness: 0.85, flatShading: true }),
    concreteGrey: new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7a8085, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x22323f, roughness: 0.28, metalness: 0.24, flatShading: true }),
    tealGlass: new THREE.MeshStandardMaterial({ color: 0x1e7d6c, roughness: 0.34, metalness: 0.18, flatShading: true }),
    canopyTeal: new THREE.MeshStandardMaterial({ color: 0x1a7866, roughness: 0.58, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x8c959e, roughness: 0.52, metalness: 0.35, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true }),
    woodBoard: new THREE.MeshStandardMaterial({ color: 0xb08b57, roughness: 0.86, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.45, metalness: 0.45, flatShading: true }),
    curbYellow: new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.78, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x356433, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d8242, roughness: 0.88, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x5f5042, roughness: 0.92, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.42, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.02;
  const subBotY = minY - 0.65;
  const wallH = 0.84;
  const roofTopY = floorY + wallH;

  // 1. Exact 2D OSM footprint + 3 courtyard holes (2 main upper ribbon-window levels + grounded lower-ground plinth)
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 2,
    bayTarget: 0.85,
    windowStyle: 'ribbon',
    plinthMat: 'concreteWhite',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteWhite',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.06
  });

  // Parapet crown ring around perimeter + tall vertical fin piers rising above parapet
  parts.add('concreteWhite', makeExtrudedRingGeo(b.outer, b.holes, roofTopY + 0.02, roofTopY + 0.10));

  const ring = cleanRingCCW(b.outer);
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Projecting vertical fin piers on major straight/curved bays (skip South sign fascia zone)
    if (len > 0.7 && (i % 2 === 0 || len > 1.8)) {
      const finCount = len > 2.2 ? 2 : 1;
      for (let f = 0; f < finCount; f++) {
        const t = finCount === 1 ? 0.5 : (f + 0.5) / finCount;
        const fx = ax + dx * t + nx * 0.04;
        const fz = az + dz * t + nz * 0.04;
        if (Math.abs(fx - 23.85) < 0.85 && fz > 38.0) continue;
        parts.addGroundedBox('concreteWhite', 0.075, floorY - 0.02, roofTopY + 0.20, 0.11, fx, fz, rotY);
      }
    }

    // West & SW rounded drum bays (alternating vertical curved piers + teal-green glass-block bays + lower louvers)
    const isWestDrum = (i >= 22 && i <= 25) || (i >= 37 && i <= 44);
    if (isWestDrum) {
      parts.addBox('tealGlass', len * 0.56, wallH - 0.08, 0.04, midX + nx * 0.025, floorY + wallH * 0.5, midZ + nz * 0.025, 0, rotY, 0);
      parts.addBox('concreteWhite', len * 0.34, wallH + 0.08, 0.07, ax + nx * 0.035, floorY + wallH * 0.5, az + nz * 0.035, 0, rotY, 0);
      // Lower-ground green-framed windows & horizontal louvers
      const lowY = getElevation(midX + nx * 0.2, midZ + nz * 0.2);
      if (floorY - lowY > 0.26) {
        parts.addBox('glassSlate', len * 0.62, 0.18, 0.03, midX + nx * 0.02, floorY - 0.18, midZ + nz * 0.02, 0, rotY, 0);
        parts.addBox('canopyTeal', len * 0.64, 0.022, 0.04, midX + nx * 0.025, floorY - 0.18, midZ + nz * 0.025, 0, rotY, 0);
        parts.addBox('metalDark', len * 0.32, 0.08, 0.04, ax + dx * 0.2 + nx * 0.025, floorY - 0.05, az + dz * 0.2 + nz * 0.025, 0, rotY, 0);
      }
    }
  }

  // 2. Projecting South Portico / Lobby Wing (x=23.11..24.60, z=38.30..38.82)
  const sMidX = 23.85;
  const sFrontZ = 38.80;
  const southGroundY = getElevation(sMidX, 39.20);
  const porticoTopY = floorY + 0.04;

  // Open ground-level colonnade recess + 3 square concrete pillars
  parts.addBox('interiorDark', 1.38, porticoTopY - southGroundY, 0.42, sMidX, (southGroundY + porticoTopY) * 0.5, 38.58, 0, 0, 0);
  parts.addBox('glassSlate', 0.92, 0.28, 0.04, sMidX - 0.08, southGroundY + 0.16, 38.40, 0, 0, 0);
  parts.addBox('mullionAlum', 0.94, 0.02, 0.05, sMidX - 0.08, southGroundY + 0.22, 38.40, 0, 0, 0);
  parts.addBox('woodBoard', 0.26, 0.16, 0.03, sMidX + 0.44, southGroundY + 0.18, 38.42, 0, 0, 0);

  for (const px of [23.18, 23.85, 24.53]) {
    parts.addGroundedBox('concreteWhite', 0.11, southGroundY - 0.04, porticoTopY + 0.04, 0.11, px, sFrontZ - 0.04);
  }
  // 2F wraparound ribbon window on projecting South wing + roof deck & pipe railing
  const s2TopY = floorY + 0.42;
  parts.addBox('concreteWhite', 1.54, 0.10, 0.58, sMidX, floorY + 0.05, 38.56, 0, 0, 0);
  parts.addBox('glassSlate', 1.50, 0.20, 0.54, sMidX, floorY + 0.22, 38.56, 0, 0, 0);
  for (const mx of [23.22, 23.48, 23.74, 24.00, 24.26, 24.50]) {
    parts.addBox('mullionAlum', 0.022, 0.21, 0.56, mx, floorY + 0.22, 38.56, 0, 0, 0);
  }
  parts.addBox('concreteWhite', 1.54, 0.08, 0.58, sMidX, s2TopY - 0.04, 38.56, 0, 0, 0);
  parts.addBox('roofDeck', 1.48, 0.03, 0.52, sMidX, s2TopY + 0.01, 38.56, 0, 0, 0);

  // Roof deck metal pipe railing
  for (const ry of [s2TopY + 0.06, s2TopY + 0.12]) {
    parts.addBox('steelRail', 1.48, 0.014, 0.014, sMidX, ry, sFrontZ + 0.02, 0, 0, 0);
    parts.addBox('steelRail', 0.014, 0.014, 0.50, 23.12, ry, 38.57, 0, 0, 0);
    parts.addBox('steelRail', 0.014, 0.014, 0.50, 24.58, ry, 38.57, 0, 0, 0);
  }
  for (const px of [23.12, 23.48, 23.85, 24.22, 24.58]) {
    parts.addBox('steelRail', 0.016, 0.13, 0.016, px, s2TopY + 0.065, sFrontZ + 0.02, 0, 0, 0);
  }

  // South arrival apron, yellow wheelchair ramp & shrub bed
  parts.addGroundedBox('concreteGrey', 1.75, subBotY, southGroundY + 0.02, 0.65, sMidX, 39.10);
  parts.addBox('curbYellow', 0.30, 0.04, 0.34, 23.62, southGroundY + 0.02, 39.38, -0.14, 0, 0);
  addFoliageClusters(parts, [
    [23.30, southGroundY + 0.10, 39.20],
    [24.15, southGroundY + 0.10, 39.18],
    [24.45, southGroundY + 0.11, 39.22],
    [24.78, southGroundY + 0.10, 39.05],
    [25.12, southGroundY + 0.09, 38.98]
  ], 0.08, 0.13);

  // 3. Teal-Green Translucent Covered Walkways (tucked inside lawn/sidewalk, clear of parking lot)
  // West walkway canopy extending SW (pulled clear of parking spaces)
  const wWalkY = southGroundY + 0.36;
  parts.addBox('canopyTeal', 0.52, 0.035, 0.82, 22.92, wWalkY, 38.86, 0.04, -0.32, 0);
  parts.addBox('concreteWhite', 0.56, 0.045, 0.06, 23.00, wWalkY - 0.02, 38.58, 0, -0.32, 0);
  parts.addBox('concreteWhite', 0.56, 0.045, 0.06, 22.84, wWalkY - 0.02, 39.12, 0, -0.32, 0);
  for (const [cx, cz] of [[22.76, 38.64], [23.22, 38.52], [22.60, 39.12], [23.06, 39.00]]) {
    const gy = getElevation(cx, cz);
    parts.addCylinder('concreteWhite', 0.035, 0.04, wWalkY - gy, 6, cx, (gy + wWalkY) * 0.5, cz);
  }

  // East lower walkway canopy + yellow guardrail + recessed garage bay (non-overlapping)
  const eWalkY = southGroundY + 0.28;
  parts.addBox('canopyTeal', 2.25, 0.03, 0.44, 25.80, eWalkY, 38.56, 0.06, 0, 0);
  for (const px of [24.80, 25.45, 26.15, 26.80]) {
    const gy = getElevation(px, 38.74);
    parts.addCylinder('canopyTeal', 0.018, 0.018, eWalkY - gy, 6, px, (gy + eWalkY) * 0.5, 38.74);
  }
  parts.addBox('curbYellow', 1.35, 0.02, 0.02, 25.30, southGroundY + 0.14, 38.78, 0, 0, 0);
  parts.addBox('interiorDark', 0.84, 0.26, 0.08, 26.35, southGroundY + 0.14, 38.28, 0, 0, 0);

  // 4. East Main Entrance on A. Maria Regidor Street (x ~ 27.95, z ~ 34.70)
  const eMidX = 27.96;
  const eMidZ = 34.70;
  const eastGroundY = getElevation(28.65, eMidZ);
  // Dark glass entrance doors + projecting green fan canopy
  parts.addBox('interiorDark', 0.05, 0.34, 1.05, eMidX + 0.02, floorY + 0.18, eMidZ, 0, 0, 0);
  parts.addBox('glassSlate', 0.06, 0.30, 0.92, eMidX + 0.03, floorY + 0.16, eMidZ, 0, 0, 0);
  parts.addBox('canopyTeal', 0.62, 0.04, 1.38, eMidX + 0.30, floorY + 0.40, eMidZ, 0, 0, -0.05);
  for (const pz of [eMidZ - 0.56, eMidZ + 0.56]) {
    parts.addCylinder('steelRail', 0.02, 0.02, floorY + 0.40 - eastGroundY, 6, eMidX + 0.52, (eastGroundY + floorY + 0.40) * 0.5, pz);
  }
  // Wide concrete steps + curved/angled white cheek planter walls
  const eDrop = Math.max(0.08, floorY - eastGroundY);
  for (let st = 0; st < 4; st++) {
    const sy = floorY - (st * eDrop) / 4;
    parts.addGroundedBox('concreteGrey', 0.14, subBotY, sy, 1.12, eMidX + 0.12 + st * 0.14, eMidZ);
  }
  for (const cz of [eMidZ - 0.68, eMidZ + 0.68]) {
    parts.addGroundedBox('concreteWhite', 0.58, subBotY, floorY + 0.06, 0.16, eMidX + 0.32, cz);
    addFoliageClusters(parts, [[eMidX + 0.32, floorY + 0.12, cz]], 0.08, 0.11);
  }
  // Signature twin ornamental palms north of the East entrance
  for (const [px, pz, h] of [[28.55, 33.75, 1.15], [28.65, 34.08, 0.92]]) {
    addPalmTree(parts, px, getElevation(px, pz), pz, h, px + pz);
  }

  // 5. Courtyard greenery inside the 3 OSM courtyard holes
  const courtyardCenters = [
    [25.3, 36.6],
    [24.6, 34.4],
    [25.4, 32.3]
  ];
  for (const [hx, hz] of courtyardCenters) {
    const hy = getElevation(hx, hz);
    addFoliageClusters(parts, [
      [hx - 0.4, hy + 0.10, hz],
      [hx + 0.4, hy + 0.10, hz],
      [hx, hy + 0.11, hz + 0.15]
    ], 0.10, 0.15);
  }

  const group = parts.buildGroup('Landmark_InstituteOfBiology', mats);

  // 6. Crisp Facade Signage (South portico fascia & East entrance canopy fascia)
  const southSign = makeFacadeSign('INSTITUTE OF BIOLOGY', 1.44, 0.16, {
    subtitle: 'COLLEGE OF SCIENCE • UP DILIMAN',
    color: '#1e293b',
    bgColor: '#f8fafc',
    borderColor: '#1a7866'
  });
  southSign.position.set(sMidX, floorY + 0.055, sFrontZ + 0.075);
  group.add(southSign);

  const eastSign = makeFacadeSign('INSTITUTE OF BIOLOGY', 1.24, 0.15, {
    color: '#f8fafc',
    bgColor: '#1a7866',
    borderColor: '#e5b82e'
  });
  eastSign.position.set(eMidX + 0.62, floorY + 0.40, eMidZ);
  eastSign.rotation.y = Math.PI * 0.5;
  group.add(eastSign);

  return group;
}
