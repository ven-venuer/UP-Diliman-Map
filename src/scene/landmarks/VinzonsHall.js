import * as THREE from 'three';
import { PartCollector, getFootprintElevationRange, makeFacadeSign } from './landmarkUtils.js';

/**
 * Standalone low-poly 3D landmark for Vinzons Hall (Student Center).
 * Modeled from Street View references (vinzons-hall_drive & media_1795896000156_72dc47bb.jpg)
 * aligned to OSM N-S footprint (X: 52.99..54.38, Z: -6.90..-1.18, front facing West -X):
 * - White mid-century concrete structural frame with overhanging roof slab & upper clerestory strip
 * - Upper-floor maroon terracotta perforated brise-soleil screen panels framed by white grid mullions
 * - Tall projecting central white stair tower with gridded glass bay, dark twisted ribbon sculpture & flagpole
 */
export function buildVinzonsHall(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.85, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.88, flatShading: true }),
    terracottaGrille: new THREE.MeshStandardMaterial({ color: 0x7d2927, roughness: 0.84, flatShading: true }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x787e85, roughness: 0.90, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x2b4152, roughness: 0.28, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1e252c, roughness: 0.92, flatShading: true }),
    sculptureDark: new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.56, metalness: 0.35, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;
  const wallH = 1.32;
  const roofY = floorY + wallH;

  const frontX = 53.04;
  const backX = 54.34;
  const coreCx = (frontX + backX) * 0.5;
  const coreD = backX - frontX; // 1.30m depth in scale (X)
  const zMin = -6.88;
  const zMax = -1.22;
  const fullLenZ = zMax - zMin; // 5.66
  const fullCz = (zMin + zMax) * 0.5;

  // Continuous sub-ground concrete podium plinth & West (-X) low entry terrace apron
  parts.addGroundedBox('concreteCream', coreD + 0.14, subBotY, floorY + 0.06, fullLenZ + 0.12, coreCx, fullCz);
  parts.addGroundedBox('concreteCream', 0.44, subBotY, floorY + 0.05, fullLenZ * 0.85, frontX - 0.22, fullCz);

  // Dark recessed core & clerestory horizontal strip across full building
  parts.addGroundedBox('interiorDark', coreD - 0.22, floorY + 0.04, roofY - 0.06, fullLenZ - 0.16, coreCx + 0.04, fullCz);
  parts.addBox('glassSlate', coreD - 0.14, wallH - 0.22, fullLenZ - 0.12, coreCx + 0.04, floorY + wallH * 0.5, fullCz);

  // Projecting horizontal 2nd-floor canopy slab & top roof cornice
  parts.addBox('concreteWhite', coreD + 0.28, 0.10, fullLenZ + 0.14, coreCx - 0.06, floorY + 0.48, fullCz);
  parts.addBox('concreteWhite', coreD + 0.28, 0.14, fullLenZ + 0.18, coreCx - 0.06, roofY - 0.02, fullCz);
  parts.addBox('concreteCream', coreD - 0.05, 0.08, fullLenZ - 0.10, coreCx, roofY + 0.08, fullCz);

  // Build N & S terracotta brise-soleil wings flanking the central stairwell tower (tower Z: -4.45..-3.45)
  const addGrilleWing = (z0, z1, bayCount) => {
    const len = z1 - z0;
    const zMid = (z0 + z1) * 0.5;
    const step = len / bayCount;

    // Ground-floor stone masonry accent panel & slim round colonnade piers
    parts.addGroundedBox('stoneWall', 0.12, floorY + 0.02, floorY + 0.46, len * 0.42, frontX + 0.05, zMid);

    // Upper 2nd–3rd floor terracotta perforated screen backing recessed behind white grid mullions
    parts.addBox('terracottaGrille', 0.08, 0.62, len - 0.12, frontX + 0.04, floorY + 0.84, zMid);
    // Mid-height & clerestory horizontal white transom bars
    parts.addBox('concreteWhite', 0.12, 0.045, len + 0.02, frontX - 0.02, floorY + 0.84, zMid);
    parts.addBox('concreteWhite', 0.14, 0.055, len + 0.02, frontX - 0.02, floorY + 1.14, zMid);

    // Full-height primary structural white piers + secondary mid-bay grille mullions
    for (let i = 0; i <= bayCount; i++) {
      const pz = z0 + i * step;
      parts.addGroundedBox('concreteWhite', 0.16, floorY, roofY, 0.10, frontX - 0.02, pz);
      parts.addGroundedBox('concreteCream', 0.12, floorY, roofY, 0.10, backX - 0.02, pz);
      if (i < bayCount) {
        const mz = pz + step * 0.5;
        parts.addBox('concreteWhite', 0.08, 0.64, 0.04, frontX - 0.01, floorY + 0.84, mz);
        parts.addBox('concreteWhite', 0.06, 0.40, 0.04, frontX + 0.03, floorY + 0.25, mz);
      }
    }
  };

  addGrilleWing(-6.86, -4.48, 4); // North wing
  addGrilleWing(-3.42, -1.24, 4); // South wing

  // Tall Central Projecting White Stair Tower (Z: -4.48..-3.42, protrudes West to frontX - 0.34)
  const twZ0 = -4.48;
  const twZ1 = -3.42;
  const twCz = (twZ0 + twZ1) * 0.5;
  const twTopY = roofY + 0.36;
  const twFrontX = frontX - 0.32;

  // Solid white southern sculpture bay + northern glazed staircase bay
  parts.addGroundedBox('concreteWhite', coreD + 0.38, subBotY, twTopY, 0.56, coreCx - 0.14, twZ1 - 0.28);
  parts.addGroundedBox('concreteWhite', coreD + 0.30, subBotY, roofY + 0.30, 0.50, coreCx - 0.12, twZ0 + 0.25);
  parts.addBox('concreteWhite', coreD + 0.44, 0.10, 1.12, coreCx - 0.14, twTopY + 0.04, twCz);

  // Gridded vertical glass stairwell curtain wall (Z: -4.46..-3.98)
  parts.addBox('glassSlate', 0.12, wallH + 0.22, 0.46, twFrontX + 0.06, floorY + (wallH + 0.22) * 0.5, twZ0 + 0.24);
  for (let h = 0; h < 5; h++) {
    parts.addBox('sculptureDark', 0.14, 0.03, 0.48, twFrontX + 0.04, floorY + 0.22 + h * 0.25, twZ0 + 0.24);
  }
  parts.addBox('sculptureDark', 0.14, wallH + 0.24, 0.03, twFrontX + 0.04, floorY + (wallH + 0.22) * 0.5, twZ0 + 0.24);

  // Iconic dark-charcoal twisted ribbon sculpture mounted cleanly on West face of white tower
  const ribZ = twZ1 - 0.28;
  const ribSegments = [
    [0.38, 0.26, 0.14, 0.32, 0],
    [0.64, 0.28, 0.14, -0.34, -0.05],
    [0.90, 0.30, 0.14, 0.36, 0.05],
    [1.16, 0.28, 0.12, -0.28, -0.03]
  ];
  for (const [ryOff, rh, rw, tiltX, zOff] of ribSegments) {
    parts.addBox('sculptureDark', 0.08, rh, rw, twFrontX - 0.06, floorY + ryOff, ribZ + zOff, tiltX, 0.22, 0);
  }

  // Slender steel flagpole rising atop the stairwell tower
  parts.addGroundedBox('sculptureDark', 0.035, twTopY, twTopY + 0.56, 0.035, twFrontX + 0.14, ribZ);

  // Low projecting ground-floor entrance canopy beside tower base
  parts.addBox('concreteWhite', 0.42, 0.08, 1.35, twFrontX - 0.08, floorY + 0.46, twZ0 - 0.22);

  const group = parts.buildGroup('Landmark_VinzonsHall', mats);
  const sign = makeFacadeSign('VINZONS HALL', 0.96, 0.15, { color: '#242830' });
  sign.position.set(52.665, twTopY + 0.04, twCz);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);
  return group;
}
