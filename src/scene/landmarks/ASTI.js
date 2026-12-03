import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  findEntranceEdge,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addShrubCluster(parts, x, y, z, r = 0.065, idx = 0) {
  const g = new THREE.DodecahedronGeometry(r, 0);
  g.scale(1.15, 0.82, 1.05);
  g.rotateY(idx * 0.85);
  g.translate(x, y, z);
  parts.add(idx % 2 === 0 ? 'shrubDark' : 'shrubBright', g);
}

/**
 * 1:1 Low-Poly Landmark for DOST-ASTI (Advanced Science and Technology Institute)
 * (`osm-rel-1620275`, `cx: 36.35, cz: 74.56`).
 * Built from Street View refs (`osm-rel-1620275/02..04`) and OSM footprint (`b.outer` + `b.holes`):
 * - Exact 3-storey rectangular-courtyard OSM footprint (`b.outer` + `b.holes`)
 * - Crisp off-white concrete wings with 3 levels of dark-tinted ribbon glazing and aluminum mullions
 * - Signature DOST-ASTI royal/sky-blue parapet fascia & horizontal accent bands (seen from C.P. Garcia Ave)
 * - North main entrance portal with cantilevered blue/white canopy, double-height glass lobby,
 *   stepped concrete stairs grounded to DEM, and "DOST-ASTI" facade signage (North & West)
 * - Rooftop mechanical penthouse, HVAC units, and satellite/comms dish array + landscaped central courtyard.
 */
export function buildASTI(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xebede8, roughness: 0.84, flatShading: true }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xf5f6f2, roughness: 0.80, flatShading: true }),
    concretePlinth: new THREE.MeshStandardMaterial({ color: 0x8e9396, roughness: 0.90, flatShading: true }),
    astiBlue: new THREE.MeshStandardMaterial({ color: 0x1b6ca8, roughness: 0.62, flatShading: true }),
    astiBlueDark: new THREE.MeshStandardMaterial({ color: 0x134b7a, roughness: 0.68, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x767c80, roughness: 0.88, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x9aa3aa, roughness: 0.55, metalness: 0.30, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x203546, roughness: 0.24, metalness: 0.28, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0xa4aeb8, roughness: 0.46, metalness: 0.42, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.92, flatShading: true }),
    soilDark: new THREE.MeshStandardMaterial({ color: 0x4a4033, roughness: 0.94, flatShading: true }),
    shrubDark: new THREE.MeshStandardMaterial({ color: 0x355e2e, roughness: 0.90, flatShading: true }),
    shrubBright: new THREE.MeshStandardMaterial({ color: 0x4d7c3d, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;
  const stories = 3;
  const wallH = 1.00; // ~10.0m for 3 institutional storeys

  // Base 3-storey courtyard shell preserving exact OSM outer & courtyard hole
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.48,
    windowStyle: 'ribbon',
    dentils: false,
    plinthMat: 'concretePlinth',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteLight',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteLight',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.035
  });

  // Signature DOST-ASTI blue parapet fascia, coping cap & mid-level blue accent trim
  const ring = cleanRingCCW(b.outer);
  const parapetBot = floorY + wallH - 0.01;
  const parapetH = 0.14;
  const parapetMidY = parapetBot + parapetH * 0.5;
  const roofTopY = parapetBot + parapetH;

  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;

    // Blue upper parapet fascia + crisp white coping trim
    parts.addBox('astiBlue', len + 0.06, parapetH, 0.065, mx + nx * 0.025, parapetMidY, mz + nz * 0.025, 0, rotY, 0);
    parts.addBox('concreteLight', len + 0.08, 0.024, 0.085, mx + nx * 0.025, roofTopY + 0.012, mz + nz * 0.025, 0, rotY, 0);
    // Subtle blue accent stripe under 3rd floor spandrel
    parts.addBox('astiBlueDark', len + 0.04, 0.026, 0.068, mx + nx * 0.030, floorY + (wallH * 2) / 3 - 0.04, mz + nz * 0.030, 0, rotY, 0);
  }

  // Courtyard paving & central planter inside b.holes[0]
  if (b.holes && b.holes.length > 0) {
    const hole = b.holes[0];
    parts.add('concretePlinth', makeExtrudedRingGeo(hole, null, subBotY, floorY + 0.03));
    const hcx = hole.reduce((s, p) => s + p[0], 0) / hole.length;
    const hcz = hole.reduce((s, p) => s + p[1], 0) / hole.length;
    parts.addBox('concreteLight', 0.62, 0.07, 0.32, hcx, floorY + 0.065, hcz);
    parts.addBox('soilDark', 0.54, 0.05, 0.24, hcx, floorY + 0.08, hcz);
    for (let k = -2; k <= 2; k++) {
      addShrubCluster(parts, hcx + k * 0.11, floorY + 0.13, hcz, 0.055, k + 2);
    }
  }

  // North Main Entrance Portal (projecting central bay facing North)
  const northEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0, -1);
  const signGroup = new THREE.Group();

  if (northEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY, faceYaw } = northEdge;
    const groundY = getElevation(midX + nx * 0.45, midZ + nz * 0.45);
    const canopyY = floorY + 0.36;

    // Double-height recessed glass lobby frame & automatic sliding double doors
    parts.addBox('astiBlueDark', 0.92, 0.66, 0.06, midX + nx * 0.04, floorY + 0.33, midZ + nz * 0.04, 0, rotY, 0);
    parts.addBox('glassSlate', 0.80, 0.60, 0.07, midX + nx * 0.05, floorY + 0.31, midZ + nz * 0.05, 0, rotY, 0);
    for (let m = -2; m <= 2; m++) {
      parts.addBox('mullionAlum', 0.024, 0.60, 0.08, midX + nx * 0.055 + tx * (m * 0.18), floorY + 0.31, midZ + nz * 0.055 + tz * (m * 0.18), 0, rotY, 0);
    }

    // Cantilevered North entrance canopy + blue fascia + support piers
    parts.addBox('concreteLight', 1.18, 0.055, 0.44, midX + nx * 0.23, canopyY, midZ + nz * 0.23, 0, rotY, 0);
    parts.addBox('astiBlue', 1.20, 0.09, 0.04, midX + nx * 0.44, canopyY + 0.015, midZ + nz * 0.44, 0, rotY, 0);
    for (const side of [-0.50, 0.50]) {
      const px = midX + nx * 0.38 + tx * side;
      const pz = midZ + nz * 0.38 + tz * side;
      const pierH = Math.max(0.20, canopyY - groundY);
      parts.addBox('concreteWhite', 0.065, pierH, 0.065, px, groundY + pierH * 0.5, pz, 0, rotY, 0);
    }

    // Grounded entry landing & 3 steps
    const stepBaseY = Math.min(groundY, floorY - 0.09);
    const landingH = Math.max(0.06, floorY + 0.02 - stepBaseY);
    parts.addBox('concretePlinth', 1.16, landingH, 0.34, midX + nx * 0.18, stepBaseY + landingH * 0.5, midZ + nz * 0.18, 0, rotY, 0);
    for (let s = 0; s < 3; s++) {
      const sy = floorY - s * 0.032;
      const sh = Math.max(0.04, sy - (groundY - 0.08));
      const dist = 0.36 + s * 0.065;
      parts.addBox('concreteLight', 1.06, sh, 0.07, midX + nx * dist, (groundY - 0.08) + sh * 0.5, midZ + nz * dist, 0, rotY, 0);
    }

    // Flanking low-poly planter beds
    for (const side of [-0.82, 0.82]) {
      const plx = midX + nx * 0.20 + tx * side;
      const plz = midZ + nz * 0.20 + tz * side;
      const ply = getElevation(plx, plz);
      const plH = Math.max(0.08, floorY + 0.04 - (ply - 0.06));
      parts.addBox('concretePlinth', 0.42, plH, 0.24, plx, (ply - 0.06) + plH * 0.5, plz, 0, rotY, 0);
      addShrubCluster(parts, plx - tx * 0.10, (ply - 0.06) + plH + 0.04, plz - tz * 0.10, 0.06, 0);
      addShrubCluster(parts, plx + tx * 0.10, (ply - 0.06) + plH + 0.04, plz + tz * 0.10, 0.055, 1);
    }

    // North facade sign on canopy fascia
    const northSign = makeFacadeSign('DOST-ASTI', 0.96, 0.13, {
      subtitle: 'ADVANCED SCIENCE AND TECHNOLOGY INSTITUTE',
      color: '#ffffff',
      bgColor: '#134b7a',
      borderColor: '#60a5fa'
    });
    northSign.position.set(midX + nx * 0.465, canopyY + 0.015, midZ + nz * 0.465);
    northSign.rotation.y = faceYaw;
    signGroup.add(northSign);
  }

  // Secondary South Entrance canopy & grounded steps
  const southEdge = findEntranceEdge(b.outer, b.cx, b.cz, 0, 1);
  if (southEdge) {
    const { midX, midZ, nx, nz, rotY } = southEdge;
    const sGroundY = getElevation(midX + nx * 0.30, midZ + nz * 0.30);
    parts.addBox('astiBlue', 0.84, 0.045, 0.26, midX + nx * 0.14, floorY + 0.34, midZ + nz * 0.14, 0, rotY, 0);
    parts.addBox('glassSlate', 0.64, 0.28, 0.04, midX + nx * 0.025, floorY + 0.16, midZ + nz * 0.025, 0, rotY, 0);
    const sStepH = Math.max(0.06, floorY + 0.02 - (sGroundY - 0.08));
    parts.addBox('concretePlinth', 0.80, sStepH, 0.22, midX + nx * 0.12, (sGroundY - 0.08) + sStepH * 0.5, midZ + nz * 0.12, 0, rotY, 0);
  }

  // West Facade Signage facing Carlos P. Garcia Ave
  const westEdge = findEntranceEdge(b.outer, b.cx, b.cz, -1, 0);
  if (westEdge) {
    const { midX, midZ, nx, nz, faceYaw } = westEdge;
    const westSign = makeFacadeSign('DOST-ASTI', 1.15, 0.16, {
      color: '#ffffff',
      bgColor: '#1b6ca8',
      borderColor: '#e2e8f0'
    });
    westSign.position.set(midX + nx * 0.068, parapetMidY, midZ + nz * 0.068);
    westSign.rotation.y = faceYaw;
    signGroup.add(westSign);
  }

  // Rooftop mechanical penthouse, HVAC chillers & ASTI telecom/satellite dish
  const roofY = floorY + wallH + 0.09;
  parts.addBox('concreteWhite', 1.05, 0.24, 0.55, b.cx - 1.15, roofY + 0.12, b.cz + 0.72);
  parts.addBox('astiBlue', 1.09, 0.045, 0.59, b.cx - 1.15, roofY + 0.25, b.cz + 0.72);
  parts.addBox('roofMetal', 0.42, 0.12, 0.28, b.cx + 1.25, roofY + 0.06, b.cz - 0.45);
  parts.addBox('roofMetal', 0.36, 0.10, 0.24, b.cx + 1.25, roofY + 0.05, b.cz + 0.75);
  // Comms mast & dish on roof
  parts.addCylinder('mullionAlum', 0.022, 0.028, 0.38, 6, b.cx + 1.55, roofY + 0.19, b.cz - 0.55);
  parts.addCylinder('concreteLight', 0.14, 0.03, 0.06, 8, b.cx + 1.55, roofY + 0.32, b.cz - 0.55, 0.45, 0, 0.3);

  const group = parts.buildGroup('Landmark_ASTI', mats);
  group.add(signGroup);
  return group;
}
