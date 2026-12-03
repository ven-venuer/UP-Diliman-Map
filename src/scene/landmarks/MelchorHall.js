import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { PartCollector, getFootprintElevationRange, makeFacadeSign } from './landmarkUtils.js';

/**
 * Standalone, photo-accurate low-poly model of Melchor Hall (College of Engineering).
 * Modeled from real front photo & Street View refs:
 * - West 4-story International-Style wing with recessed gallery, white fins & terracotta dado rails
 * - Towering open 2-pillar Cesar Concio Portico looking cleanly back into the 3-tier recessed lobby
 * - 8 broad terracotta Engineering Steps stopping at Z = -24.22 (clear of Osmeña Ave) + white flanking planters
 * - Vertical terracotta-brick stairwell tower + 14-fin vertical brise-soleil East wing
 */
export function buildMelchorHall(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.85, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.87, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xb95642, roughness: 0.84, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x354d5c, roughness: 0.32, metalness: 0.2, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.92, flatShading: true }),
    slateStone: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.86, flatShading: true }),
    hedgeGreen: new THREE.MeshStandardMaterial({ color: 0x39743b, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const totalH = 1.44; // 4 crisp stories on flanking wings (0.36/floor)
  const stories = 4;
  const floorH = totalH / stories;

  const addMelchorBlock = ({ minX, maxX, minZ, maxZ, bayCountX = 4, bayCountZ = 2 }) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    parts.addGroundedBox('concreteCream', w + 0.06, subBotY, floorY + 0.06, d + 0.06, cx, cz);
    parts.addGroundedBox('interiorDark', w - 0.24, floorY + 0.04, floorY + totalH - 0.06, d - 0.24, cx, cz);
    parts.addBox('glassSlate', w - 0.16, totalH - 0.58, d - 0.16, cx, floorY + 0.54 + (totalH - 0.58) * 0.5, cz);

    for (let fl = 1; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      if (fl === stories) {
        parts.addBox('concreteWhite', w + 0.22, 0.09, d + 0.22, cx, sy - 0.02, cz);
        parts.addBox('terracotta', w + 0.24, 0.06, d + 0.24, cx, sy + 0.04, cz);
        parts.addBox('slateStone', w - 0.08, 0.05, d - 0.08, cx, sy + 0.07, cz);
      } else {
        parts.addBox('concreteCream', w + 0.12, 0.10, d + 0.12, cx, sy - 0.03, cz);
        parts.addBox('terracotta', w + 0.14, fl === 1 ? 0.065 : 0.05, d + 0.14, cx, sy + 0.045, cz);
      }
    }

    const spanX = w / bayCountX;
    for (let i = 0; i <= bayCountX; i++) {
      const fx = minX + i * spanX;
      parts.addGroundedBox('concreteWhite', 0.11, floorY, floorY + totalH, 0.14, fx, minZ + 0.05);
      parts.addGroundedBox('concreteWhite', 0.11, floorY, floorY + totalH, 0.14, fx, maxZ - 0.05);
      if (i < bayCountX) {
        const mx = fx + spanX * 0.5;
        parts.addBox('concreteCream', 0.035, totalH - 0.55, 0.04, mx, floorY + totalH * 0.58, maxZ - 0.08);
        parts.addBox('concreteCream', 0.035, totalH - 0.55, 0.04, mx, floorY + totalH * 0.58, minZ + 0.08);
      }
    }

    const spanZ = d / bayCountZ;
    for (let j = 1; j < bayCountZ; j++) {
      const fz = minZ + j * spanZ;
      parts.addGroundedBox('concreteWhite', 0.12, floorY, floorY + totalH, 0.10, minX + 0.05, fz);
      parts.addGroundedBox('concreteWhite', 0.12, floorY, floorY + totalH, 0.10, maxX - 0.05, fz);
    }
  };

  // West Wing (X: 1.44..11.45, Z: -28.60..-26.70) & North Rear Wings matching OSM footprint
  addMelchorBlock({ minX: 1.44, maxX: 11.45, minZ: -28.60, maxZ: -26.70, bayCountX: 10, bayCountZ: 2 });
  addMelchorBlock({ minX: 2.44, maxX: 4.22, minZ: -29.84, maxZ: -28.20, bayCountX: 2, bayCountZ: 2 });
  addMelchorBlock({ minX: 11.06, maxX: 13.75, minZ: -29.02, maxZ: -26.70, bayCountX: 3, bayCountZ: 2 });

  // ---------------------------------------------------------------------------
  // MONUMENTAL OPEN 2-PILLAR CESAR CONCIO PORTICO (X: 11.45..13.75, Z: -26.72..-25.18)
  // Completely open through so recessed lobby doors & upper corridors show inside!
  // ---------------------------------------------------------------------------
  const pMinX = 11.45;
  const pMaxX = 13.75;
  const pCx = (pMinX + pMaxX) * 0.5;
  const pW = pMaxX - pMinX;
  const pBackZ = -26.72;
  const pFrontZ = -25.18;
  const pD = pFrontZ - pBackZ;
  const pCz = (pBackZ + pFrontZ) * 0.5;
  const pDeckY = floorY + 0.22;
  const pCeilingY = floorY + 1.44;
  const pEntabTop = floorY + 1.66;
  const pAtticTop = floorY + 1.78;

  // Raised portico floor terrace grounded to subBotY
  parts.addGroundedBox('concreteCream', pW, subBotY, pDeckY, pD + 0.06, pCx, pCz);

  // Recessed 3-tier Interior Lobby Wall visible straight through open portico (Z = -26.68)
  parts.addGroundedBox('interiorDark', pW - 0.48, pDeckY, pCeilingY, 0.24, pCx, pBackZ + 0.14);
  parts.addBox('glassSlate', pW - 0.54, 0.34, 0.08, pCx, pDeckY + 0.20, pBackZ + 0.24);
  for (const mullX of [pCx - 0.52, pCx - 0.18, pCx + 0.18, pCx + 0.52]) {
    parts.addBox('concreteWhite', 0.035, 0.36, 0.06, mullX, pDeckY + 0.20, pBackZ + 0.26);
  }
  for (const bandY of [pDeckY + 0.40, pDeckY + 0.74, pDeckY + 1.08]) {
    parts.addBox('concreteCream', pW - 0.48, 0.11, 0.22, pCx, bandY, pBackZ + 0.20);
  }

  // Left & Right tall white framing cheek walls stopping cleanly beneath entablature (no coplanar z-fight)
  parts.addGroundedBox('concreteWhite', 0.27, subBotY, pCeilingY + 0.04, pD, pMinX + 0.135, pCz);
  parts.addGroundedBox('concreteWhite', 0.27, subBotY, pCeilingY + 0.04, pD, pMaxX - 0.135, pCz);

  // Signature 2 Tall Slender Rectangular White Columns creating 3 tall open bays
  for (const colX of [12.22, 12.98]) {
    parts.addGroundedBox('concreteWhite', 0.14, pDeckY - 0.02, pCeilingY + 0.04, 0.18, colX, -25.30);
  }

  // Open Coffered Ceiling Soffit with 4 longitudinal concrete beams + overhead entablature
  parts.addBox('concreteCream', pW + 0.04, pEntabTop - pCeilingY, pD + 0.04, pCx, (pCeilingY + pEntabTop) * 0.5, pCz);
  for (const bx of [11.88, 12.36, 12.84, 13.32]) {
    parts.addBox('concreteWhite', 0.07, 0.10, pD - 0.16, bx, pCeilingY - 0.03, pCz);
  }
  parts.addBox('terracotta', pW + 0.12, 0.06, pD + 0.10, pCx, pEntabTop + 0.01, pCz);
  parts.addBox('concreteWhite', pW - 0.14, pAtticTop - pEntabTop, pD - 0.18, pCx, (pEntabTop + pAtticTop) * 0.5 + 0.02, pCz);
  parts.addBox('terracotta', pW - 0.08, 0.045, pD - 0.12, pCx, pAtticTop + 0.04, pCz);

  // Broad Terracotta Engineering Steps stopping cleanly at Z = -24.22 (clear of Osmeña Ave)
  const stepEndZ = -24.22;
  const stepSpanZ = stepEndZ - pFrontZ;
  const stepCount = 8;
  const stepDropY = Math.max(0.04, pDeckY - (getElevation(pCx, stepEndZ) + 0.02));
  for (let s = 0; s < stepCount; s++) {
    const sy = pDeckY - ((s + 1) / stepCount) * stepDropY;
    const sz = pFrontZ + ((s + 0.5) / stepCount) * stepSpanZ;
    parts.addGroundedBox('terracotta', 2.10, subBotY, sy, stepSpanZ / stepCount + 0.02, pCx, sz);
  }

  // Flanking Stepped White Planter Wing Walls + Green Shrubbery (leaving X < 11.20 clear for driveway)
  for (const [px0, px1] of [[11.20, 11.55], [13.65, 14.05]]) {
    const pw = px1 - px0;
    const px = (px0 + px1) * 0.5;
    parts.addGroundedBox('concreteWhite', pw, subBotY, pDeckY + 0.04, 0.48, px, pFrontZ + 0.22);
    parts.addGroundedBox('concreteWhite', pw, subBotY, getElevation(px, -24.26) + 0.22, 0.50, px, -24.47);
    parts.addBox('hedgeGreen', pw * 0.85, 0.14, 0.40, px, pDeckY + 0.10, pFrontZ + 0.22);
    parts.addBox('hedgeGreen', pw * 0.85, 0.14, 0.42, px, getElevation(px, -24.26) + 0.28, -24.47);
  }

  // ---------------------------------------------------------------------------
  // TERRACOTTA BRICK VERTICAL STAIRWELL TOWER (X: 13.75..14.35, Z: -26.72..-25.45)
  // ---------------------------------------------------------------------------
  parts.addGroundedBox('terracotta', 0.60, subBotY, floorY + 1.54, 1.28, 14.05, -26.08);
  parts.addBox('concreteWhite', 0.64, 0.05, 1.32, 14.05, floorY + 1.56, -26.08);

  // ---------------------------------------------------------------------------
  // EAST BRISE-SOLEIL SUN-BREAKER WING (X: 14.35..18.88, Z: -28.45..-26.70, set back behind brick tower)
  // ---------------------------------------------------------------------------
  const ewMinX = 14.35;
  const ewMaxX = 18.88;
  const ewW = ewMaxX - ewMinX;
  const ewCx = (ewMinX + ewMaxX) * 0.5;
  const ewMinZ = -28.45;
  const ewMaxZ = -26.70;
  const ewD = ewMaxZ - ewMinZ;
  const ewCz = (ewMinZ + ewMaxZ) * 0.5;

  parts.addGroundedBox('concreteCream', ewW, subBotY, floorY + 0.06, ewD, ewCx, ewCz);
  parts.addGroundedBox('interiorDark', ewW - 0.18, floorY + 0.06, floorY + totalH - 0.06, ewD - 0.18, ewCx, ewCz);
  parts.addBox('glassSlate', ewW - 0.10, totalH - 0.18, ewD - 0.10, ewCx, floorY + totalH * 0.5, ewCz);

  // Dense vertical white concrete brise-soleil fins across East wing South & North faces + horizontal shelves
  for (let fl = 1; fl <= stories; fl++) {
    const sy = floorY + fl * floorH;
    if (fl === stories) {
      parts.addBox('concreteWhite', ewW + 0.18, 0.09, ewD + 0.18, ewCx, sy - 0.02, ewCz);
      parts.addBox('terracotta', ewW + 0.20, 0.06, ewD + 0.20, ewCx, sy + 0.04, ewCz);
      parts.addBox('slateStone', ewW - 0.08, 0.05, ewD - 0.08, ewCx, sy + 0.07, ewCz);
    } else {
      parts.addBox('concreteCream', ewW + 0.08, 0.06, ewD + 0.08, ewCx, sy, ewCz);
    }
  }
  const finCount = 14;
  for (let i = 0; i <= finCount; i++) {
    const fx = ewMinX + 0.06 + (i * (ewW - 0.12)) / finCount;
    parts.addGroundedBox('concreteWhite', 0.065, floorY + 0.06, floorY + totalH, 0.14, fx, ewMaxZ - 0.01);
    parts.addGroundedBox('concreteWhite', 0.065, floorY + 0.06, floorY + totalH, 0.14, fx, ewMinZ + 0.01);
  }

  // East End Terracotta Stairwell Tower (X: 18.88..19.59, aligned to ewMinZ..ewMaxZ)
  parts.addGroundedBox('terracotta', 0.72, subBotY, floorY + totalH + 0.06, 1.80, 19.24, -27.58);
  for (const wy of [floorY + 0.58, floorY + 0.98]) {
    parts.addBox('glassSlate', 0.05, 0.24, 0.36, 19.61, wy, -27.58);
    parts.addBox('concreteWhite', 0.03, 0.28, 0.42, 19.595, wy, -27.58);
  }
  parts.addBox('concreteWhite', 0.80, 0.07, 1.90, 19.24, floorY + totalH + 0.07, -27.58);

  const group = parts.buildGroup('Landmark_MelchorHall', mats);
  const sign = makeFacadeSign('MELCHOR HALL', 1.85, 0.22, { color: '#4a3d33' });
  sign.position.set(pCx, (pCeilingY + pEntabTop) * 0.5, pFrontZ + 0.035);
  group.add(sign);
  return group;
}
