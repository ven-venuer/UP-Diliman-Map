import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { PartCollector, getFootprintElevationRange } from './landmarkUtils.js';

/**
 * Standalone, photo-accurate low-poly model of the UP Carillon Tower (Carillon Plaza).
 * Modeled from Street View references: pure crisp white octagonal/finned shaft,
 * viewing terrace deck, narrow recessed vertical slot windows, open 8-pier belfry
 * holding bronze carillon bells, scalloped octagonal crown, and spire finial.
 */
export function buildCarillonTower(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.84, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.86, flatShading: true }),
    slateStone: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.86, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x2f4350, roughness: 0.34, metalness: 0.18, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x5d3716, metalness: 0.62, roughness: 0.38, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const cx = b.cx;
  const cz = b.cz;
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;

  // Grounded octagonal stone podium & circular entrance plaza step apron
  const podH = floorY + 0.32 - subBotY;
  parts.addCylinder('slateStone', 0.92, 1.02, podH, 8, cx, subBotY + podH * 0.5, cz, Math.PI / 8);
  const upperPodY = floorY + 0.42;
  parts.addCylinder('concreteCream', 0.72, 0.78, 0.14, 8, cx, floorY + 0.35, cz, Math.PI / 8);

  // Small entrance landing + steps toward Carillon Plaza (+X)
  for (let s = 0; s < 3; s++) {
    const sx = cx + 0.78 + s * 0.14;
    const sy = floorY + 0.28 - s * 0.10;
    parts.addGroundedBox('slateStone', 0.16, subBotY, sy, 0.64, sx, cz);
  }
  const doorGroundY = getElevation(cx + 0.62, cz);
  parts.addGroundedBox('glassSlate', 0.10, doorGroundY, upperPodY + 0.26, 0.34, cx + 0.56, cz);

  // Lower shaft rising to cantilevered viewing balcony deck (floorY + 1.38)
  const deckY = floorY + 1.38;
  parts.addCylinder('concreteWhite', 0.54, 0.58, deckY - upperPodY + 0.06, 8, cx, (upperPodY + deckY) * 0.5, cz, Math.PI / 8);

  // Cantilevered octagonal concrete viewing terrace deck & low parapet rail
  parts.addCylinder('concreteCream', 0.80, 0.74, 0.11, 8, cx, deckY, cz, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    parts.addBox('concreteWhite', 0.58, 0.13, 0.06, cx + Math.cos(ang) * 0.72, deckY + 0.12, cz + Math.sin(ang) * 0.72, 0, -ang + Math.PI / 2, 0);
  }

  // Main upper tower shaft tapering gently toward open belfry (deckY .. floorY + 3.45)
  const belfryFloorY = floorY + 3.45;
  const shaftH = belfryFloorY - deckY;
  parts.addCylinder('concreteWhite', 0.42, 0.50, shaftH, 8, cx, deckY + shaftH * 0.5, cz, Math.PI / 8);

  // 8 vertical sculptural concrete fins rising cleanly from terrace deck to belfry crown
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rMid = 0.46;
    parts.addBox('concreteWhite', 0.09, shaftH + 0.12, 0.13, cx + Math.cos(ang) * rMid, deckY + shaftH * 0.5, cz + Math.sin(ang) * rMid, 0, -ang, 0);
  }

  // Narrow vertical recessed dark window slots on the 4 cardinal tower faces
  for (const ang of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    for (const wy of [floorY + 0.82, floorY + 1.92, floorY + 2.48, floorY + 2.98]) {
      parts.addBox('glassSlate', 0.06, 0.28, 0.12, cx + Math.cos(ang) * 0.44, wy, cz + Math.sin(ang) * 0.44, 0, -ang, 0);
    }
  }

  // Open 8-pier Modernist Belfry Chamber (floorY + 3.45 .. 4.38)
  const belfryTopY = floorY + 4.38;
  parts.addCylinder('concreteCream', 0.52, 0.46, 0.10, 8, cx, belfryFloorY, cz, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    parts.addGroundedBox('concreteWhite', 0.085, belfryFloorY, belfryTopY, 0.085, cx + Math.cos(ang) * 0.42, cz + Math.sin(ang) * 0.42, -ang);
  }
  // Intermediate horizontal transom ring inside open belfry
  parts.addCylinder('concreteCream', 0.45, 0.45, 0.055, 8, cx, (belfryFloorY + belfryTopY) * 0.5 + 0.08, cz, Math.PI / 8);
  parts.addBox('concreteWhite', 0.08, 0.04, 0.84, cx, (belfryFloorY + belfryTopY) * 0.5 + 0.08, cz);
  parts.addBox('concreteWhite', 0.84, 0.04, 0.08, cx, (belfryFloorY + belfryTopY) * 0.5 + 0.08, cz);

  // Dark bronze carillon bell assembly suspended openly inside chamber
  parts.addBox('bronze', 0.36, 0.05, 0.36, cx, belfryFloorY + 0.52, cz);
  parts.addCylinder('bronze', 0.09, 0.14, 0.18, 8, cx, belfryFloorY + 0.40, cz);
  for (const ang of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    parts.addCylinder('bronze', 0.05, 0.08, 0.13, 6, cx + Math.cos(ang) * 0.15, belfryFloorY + 0.34, cz + Math.sin(ang) * 0.15);
  }

  // Scalloped octagonal white concrete roof crown + slender top spire finial
  parts.addCylinder('concreteWhite', 0.50, 0.52, 0.15, 8, cx, belfryTopY + 0.05, cz, Math.PI / 8);
  parts.addCylinder('concreteCream', 0.34, 0.46, 0.08, 8, cx, belfryTopY + 0.15, cz, Math.PI / 8);
  parts.addCylinder('slateStone', 0.015, 0.028, 0.44, 6, cx, belfryTopY + 0.39, cz);

  return parts.buildGroup('Landmark_CarillonTower', mats);
}
