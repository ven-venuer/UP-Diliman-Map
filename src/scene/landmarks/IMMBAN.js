import * as THREE from 'three';
import {
  PartCollector,
  addFootprintFacade,
  cleanRingCCW,
  getFootprintElevationRange
} from './landmarkUtils.js';

/**
 * 1:1 Precinct Remodel for Mathematical Sciences Building Annex (IM - MBAN).
 * Rebuilt from media_1795898580669_02ac5394.jpg & 8K aerial pano (`imath_mban_8k/pano_8192x4096.jpg`)
 * over its exact 30-vertex stepped OSM polygon:
 * - Warm weathered cream concrete walls with recessed dark-teal window ribbons, tooth dentils,
 *   deep projecting structural floor ledges, and sturdy corner concrete piers creating true loggia depth
 * - Sea-green hipped/pitched central rooftop crown over a stepped concrete parapet core (zero fake grey box)
 * - NO invented NW entrance portico and zero coplanar z-fighting overlays.
 */
export function buildIMMBAN(b) {
  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe4dfd3, roughness: 0.86, flatShading: true }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.82, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0xa49f95, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x4b8a62, roughness: 0.78, flatShading: true }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x396b4b, roughness: 0.82, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x223644, roughness: 0.28, metalness: 0.24, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x7c858f, roughness: 0.55, metalness: 0.35, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.92, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.08;
  const subBotY = minY - 0.65;
  const wallH = 2.02;
  const stories = 3;
  const floorH = wallH / stories;

  // Extruded stepped 30-vertex cream concrete shell with crisp mullioned ribbon bays + projecting slab ledges + dentils
  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.95,
    windowStyle: 'ribbon',
    dentils: true,
    plinthMat: 'concreteTrim',
    wallMat: 'concreteCream',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteCream',
    mullionMat: 'mullionAlum',
    spandrelMat: 'concreteLight',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.08
  });

  // Projecting loggia slab eyebrows & bold corner piers along major wing faces (strictly offset clear of glass plane)
  const ring = cleanRingCCW(b.outer);
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1.05) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;

    for (const fl of [1, 2, 3]) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteLight', len + 0.08, 0.075, 0.11, mx + nx * 0.052, sy, mz + nz * 0.052, 0, rotY, 0);
    }
    for (const [vx, vz] of [[ax, az], [bx, bz]]) {
      parts.addGroundedBox('concreteCream', 0.16, subBotY, floorY + wallH, 0.14, vx + nx * 0.035, vz + nz * 0.035, rotY);
    }
  }

  // Authentic rooftop concrete core + sea-green pitched/hipped roof crown (`imath_mban_8k/pano_8192x4096.jpg`)
  const coreY = floorY + wallH + 0.09;
  parts.addBox('concreteTrim', 2.25, 0.24, 2.05, b.cx, coreY + 0.12, b.cz);
  parts.addBox('concreteLight', 2.34, 0.06, 2.14, b.cx, coreY + 0.26, b.cz);

  const roofCrownY = coreY + 0.29;
  parts.addPedimentGable('roofGreen', 2.24, 0.34, 1.98, b.cx, roofCrownY, b.cz, 'z');
  parts.addBox('roofRidge', 0.10, 0.04, 2.02, b.cx, roofCrownY + 0.35, b.cz);
  // Secondary perpendicular hip roof lobe on East stepped bay
  parts.addPedimentGable('roofGreen', 1.45, 0.26, 1.55, b.cx + 0.32, coreY + 0.02, b.cz, 'x');

  return parts.buildGroup('Landmark_IMMBAN', mats);
}
