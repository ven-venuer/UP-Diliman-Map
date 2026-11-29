import * as THREE from 'three';
import { PartCollector, getFootprintElevationRange, makeFacadeSign } from './landmarkUtils.js';

function addLatticeBalustrade(parts, mat, cx, cy, cz, span, h = 0.11, cells = 4, ry = 0) {
  const step = span / cells;
  const x0 = -span * 0.5;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const addBar = (bw, bh, bd, lx, ly, rz = 0) =>
    parts.addBox(mat, bw, bh, bd, cx + lx * c, cy + ly, cz - lx * s, 0, ry, rz);
  addBar(span, 0.018, 0.032, 0, h * 0.45);
  addBar(span, 0.018, 0.032, 0, -h * 0.45);
  const diagLen = Math.hypot(step * 0.85, h * 0.82);
  const diagAng = Math.atan2(h * 0.82, step * 0.85);
  for (let i = 0; i < cells; i++) {
    const bx = x0 + (i + 0.5) * step;
    addBar(diagLen, 0.014, 0.024, bx, 0, diagAng);
    addBar(diagLen, 0.014, 0.024, bx, 0, -diagAng);
    if (i > 0) addBar(0.018, h, 0.028, x0 + i * step, 0);
  }
}

function addArchSpandrel(parts, mat, cx, cy, cz, span, h = 0.16, ry = 0) {
  const hw = span * 0.5;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const put = (bw, bh, lx, ly) => parts.addBox(mat, bw, bh, 0.075, cx + lx * c, cy + ly, cz - lx * s, 0, ry, 0);
  put(span, 0.032, 0, h * 0.40);
  for (const side of [-1, 1]) {
    put(hw * 0.44, h * 0.55, side * hw * 0.78, h * 0.12);
    put(hw * 0.24, h * 0.85, side * hw * 0.88, -h * 0.04);
  }
}

/**
 * 1:1 Neoclassical / Spanish Mission-Revival Benitez Hall (College of Education).
 * Modeled from 8K Street View references (`sunken_south_roxas_8k/s_180`) over OSM bounds (`X: 34.60..43.66, Z: 3.87..7.91`):
 * - Deep maroon/rust-red ground plinth wrapping all warm-cream 3-story stucco wings
 * - Punched multi-pane Floor-1 windows + Floor-2/3 arched loggias with white X-lattice balustrades & warm shaded gallery walls
 * - Central pediment pavilion facing North (-Z): rusticated white stone base, twin Ionic columns, arch transom,
 *   X-lattice balcony, dentil cornice & carved serif BENITEZ HALL frieze lettering.
 */
export function buildBenitezHall(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.85, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.87, flatShading: true }),
    corridorBack: new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.90, flatShading: true }),
    maroonBase: new THREE.MeshStandardMaterial({ color: 0x7d322c, roughness: 0.86, flatShading: true }),
    terracottaRoof: new THREE.MeshStandardMaterial({ color: 0x994938, roughness: 0.82, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x2c404e, roughness: 0.30, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.92, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.78, flatShading: true }),
    hedgeGreen: new THREE.MeshStandardMaterial({ color: 0x39743b, roughness: 0.90, flatShading: true }),
    flagBlue: new THREE.MeshStandardMaterial({ color: 0x2c5784, roughness: 0.65, flatShading: true }),
    flagRed: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.06;
  const subBotY = minY - 0.65;
  const wingH = 1.66;
  const stories = 3;
  const floorH = wingH / stories;

  const addClassicalWing = ({ minX, maxX, minZ, maxZ, baysX = 6, baysZ = 2, gableAlong = 'x', frontNorth = false }) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Grounded deep maroon/rust-red plinth + warm cream stucco Floor-1 masonry & shaded upper loggia wall (`s_180`)
    parts.addGroundedBox('maroonBase', w + 0.12, subBotY, floorY + 0.12, d + 0.12, cx, cz);
    parts.addGroundedBox('concreteCream', w - 0.04, floorY + 0.12, floorY + floorH, d - 0.04, cx, cz);
    parts.addGroundedBox('corridorBack', w - 0.36, floorY + floorH, floorY + wingH - 0.04, d - 0.36, cx, cz);

    for (let fl = 1; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      if (fl === stories) {
        parts.addBox('interiorDark', w + 0.22, 0.05, d + 0.22, cx, sy - 0.03, cz);
        parts.addBox('maroonBase', w + 0.25, 0.05, d + 0.25, cx, sy + 0.02, cz);
      } else {
        parts.addBox('concreteCream', w + 0.10, 0.09, d + 0.10, cx, sy, cz);
      }
    }

    const stepX = w / baysX;
    for (let i = 0; i <= baysX; i++) {
      const px = minX + i * stepX;
      parts.addGroundedBox('concreteCream', 0.14, floorY + 0.10, floorY + wingH, 0.12, px, minZ + 0.04);
      parts.addGroundedBox('concreteCream', 0.14, floorY + 0.10, floorY + wingH, 0.12, px, maxZ - 0.04);
      if (i < baysX && frontNorth) {
        const bx = px + stepX * 0.5;
        const bw = stepX - 0.16;
        // Floor 1 punched multi-pane casement window (`s_180`)
        const winH = floorH * 0.56;
        const winY = floorY + floorH * 0.56;
        parts.addBox('glassSlate', bw * 0.82, winH, 0.035, bx, winY, minZ + 0.015);
        parts.addBox('mullionDark', 0.018, winH, 0.04, bx, winY, minZ + 0.01);
        parts.addBox('mullionDark', bw * 0.82, 0.018, 0.04, bx, winY, minZ + 0.01);
        // Floor 2 & 3 inset gallery classroom windows inside recessed veranda
        parts.addBox('glassSlate', bw * 0.72, floorH * 0.52, 0.03, bx, floorY + floorH * 1.54, minZ + 0.17);
        parts.addBox('glassSlate', bw * 0.72, floorH * 0.48, 0.03, bx, floorY + floorH * 2.50, minZ + 0.17);
        // Floor 2 arched gallery spandrel + white X-lattice balustrade (`s_180`)
        addArchSpandrel(parts, 'concreteCream', bx, floorY + floorH * 1.84, minZ + 0.02, bw, 0.16, 0);
        addLatticeBalustrade(parts, 'concreteWhite', bx, floorY + floorH * 1.12, minZ + 0.015, bw, 0.11, 4, 0);
        addLatticeBalustrade(parts, 'concreteWhite', bx, floorY + floorH * 2.11, minZ + 0.015, bw, 0.09, 5, 0);
      } else if (i < baysX) {
        const bx = px + stepX * 0.5;
        const bw = stepX - 0.16;
        parts.addBox('glassSlate', bw * 0.75, floorH * 0.52, 0.03, bx, floorY + floorH * 0.56, maxZ - 0.015);
        parts.addBox('glassSlate', bw * 0.72, floorH * 0.52, 0.03, bx, floorY + floorH * 1.54, maxZ - 0.17);
        parts.addBox('glassSlate', bw * 0.72, floorH * 0.48, 0.03, bx, floorY + floorH * 2.50, maxZ - 0.17);
      }
    }

    const stepZ = d / baysZ;
    for (let j = 1; j < baysZ; j++) {
      const pz = minZ + j * stepZ;
      parts.addGroundedBox('concreteCream', 0.12, floorY + 0.10, floorY + wingH, 0.14, minX + 0.04, pz);
      parts.addGroundedBox('concreteCream', 0.12, floorY + 0.10, floorY + wingH, 0.14, maxX - 0.04, pz);
      parts.addBox('glassSlate', 0.03, floorH * 0.52, stepZ * 0.58, minX + 0.015, floorY + floorH * 0.56, pz);
      parts.addBox('glassSlate', 0.03, floorH * 0.52, stepZ * 0.58, maxX - 0.015, floorY + floorH * 0.56, pz);
    }

    if (gableAlong === 'x') {
      parts.addPedimentGable('terracottaRoof', d + 0.18, 0.36, w + 0.12, cx, floorY + wingH + 0.04, cz, 'x');
    } else {
      parts.addPedimentGable('terracottaRoof', w + 0.18, 0.36, d + 0.12, cx, floorY + wingH + 0.04, cz, 'z');
    }
  };

  addClassicalWing({ minX: 34.62, maxX: 43.64, minZ: 3.92, maxZ: 5.92, baysX: 10, baysZ: 2, gableAlong: 'x', frontNorth: true });
  addClassicalWing({ minX: 35.18, maxX: 37.04, minZ: 5.88, maxZ: 7.80, baysX: 2, baysZ: 2, gableAlong: 'z' });
  addClassicalWing({ minX: 38.34, maxX: 40.10, minZ: 5.88, maxZ: 7.90, baysX: 2, baysZ: 2, gableAlong: 'z' });
  addClassicalWing({ minX: 40.98, maxX: 43.22, minZ: 5.88, maxZ: 7.78, baysX: 2, baysZ: 2, gableAlong: 'z' });

  // Central Classical Pediment Pavilion facing North (-Z) toward M. Roxas Ave (`s_180`)
  const pCx = 39.15;
  const pFrontZ = 3.55;
  const pBackZ = 4.10;
  const pW = 2.08;
  const pTopY = floorY + wingH + 0.18;

  // Rusticated white entrance base w/ maroon plinth + split non-overlapping groove seams (zero z-fighting)
  parts.addGroundedBox('maroonBase', pW + 0.04, subBotY, floorY + 0.12, 0.64, pCx, (pFrontZ + pBackZ) * 0.5);
  parts.addGroundedBox('concreteWhite', pW, floorY + 0.12, floorY + floorH * 1.04, 0.62, pCx, (pFrontZ + pBackZ) * 0.5);
  for (let g = 1; g <= 4; g++) {
    const gy = floorY + 0.12 + g * 0.095;
    for (const segX of [-0.92, -0.54, 0.54, 0.92]) {
      parts.addBox('mullionDark', 0.22, 0.012, 0.018, pCx + segX, gy, pFrontZ - 0.036);
    }
  }
  for (const s of [-1, 1]) {
    parts.addBox('glassSlate', 0.10, 0.26, 0.04, pCx + s * 0.72, floorY + 0.34, pFrontZ - 0.038);
  }
  // Framed grand doorway slightly proud of stone wall so zero z-fighting with groove seams
  parts.addBox('concreteCream', 0.94, floorH * 0.90, 0.05, pCx, floorY + floorH * 0.49, pFrontZ - 0.045);
  parts.addBox('interiorDark', 0.74, floorH * 0.78, 0.04, pCx, floorY + floorH * 0.44, pFrontZ - 0.060);
  parts.addBox('maroonBase', pW + 0.08, 0.035, 0.66, pCx, floorY + floorH * 1.06, (pFrontZ + pBackZ) * 0.5);

  // Upper loggia: warm shaded cream interior back wall + 3 tall gallery windows + arch window + Ionic columns
  parts.addGroundedBox('corridorBack', 1.24, floorY + floorH, pTopY - 0.04, 0.22, pCx, pFrontZ + 0.26);
  for (const wxOff of [-0.30, 0, 0.30]) {
    parts.addBox('glassSlate', 0.20, floorH * 0.72, 0.03, pCx + wxOff, floorY + floorH * 1.48, pFrontZ + 0.14);
  }
  const archHead = new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12, 1, false, 0, Math.PI);
  archHead.rotateZ(Math.PI / 2);
  archHead.rotateY(Math.PI / 2);
  archHead.translate(pCx, floorY + wingH - 0.18, pFrontZ + 0.14);
  parts.add('glassSlate', archHead);

  parts.addGroundedBox('concreteCream', 0.42, floorY + floorH, pTopY, 0.54, pCx - pW * 0.5 + 0.21, (pFrontZ + pBackZ) * 0.5);
  parts.addGroundedBox('concreteCream', 0.42, floorY + floorH, pTopY, 0.54, pCx + pW * 0.5 - 0.21, (pFrontZ + pBackZ) * 0.5);
  for (const cxOff of [-0.48, 0.48]) {
    parts.addCylinder('concreteWhite', 0.065, 0.075, floorH * 1.78, 10, pCx + cxOff, floorY + floorH * 1.92, pFrontZ + 0.04);
  }
  addLatticeBalustrade(parts, 'concreteWhite', pCx, floorY + floorH * 1.15, pFrontZ - 0.02, 1.16, 0.11, 5, 0);
  parts.addBox('flagBlue', 0.045, 0.26, 0.015, pCx - 0.022, floorY + floorH * 1.65, pFrontZ + 0.02);
  parts.addBox('flagRed', 0.045, 0.26, 0.015, pCx + 0.022, floorY + floorH * 1.65, pFrontZ + 0.02);

  // Entablature frieze, dentils & classical pediment crown
  parts.addBox('concreteCream', pW + 0.14, 0.16, 0.64, pCx, pTopY + 0.05, (pFrontZ + pBackZ) * 0.5);
  for (let d = -6; d <= 6; d++) {
    parts.addBox('concreteWhite', 0.04, 0.035, 0.06, pCx + d * 0.15, pTopY + 0.14, pFrontZ - 0.04);
  }
  parts.addPedimentGable('concreteWhite', pW + 0.22, 0.44, 0.68, pCx, pTopY + 0.14, (pFrontZ + pBackZ) * 0.5, 'z');
  parts.addPedimentGable('terracottaRoof', pW + 0.14, 0.36, 0.58, pCx, pTopY + 0.17, (pFrontZ + pBackZ) * 0.5, 'z');

  // Front lawn walkway & grounded entry steps cleanly clear of M. Roxas Ave (z = 2.65..3.55)
  const stepN = 5;
  const z0 = 3.55;
  const z1 = 2.65;
  const stepRun = (z0 - z1) / stepN;
  const groundAtFoot = getFloorMin(pCx, z1);
  const drop = Math.max(0.14, floorY - groundAtFoot);
  for (let i = 0; i < stepN; i++) {
    const sy = floorY - (i * drop) / stepN;
    const sz = z0 - (i + 0.5) * stepRun;
    parts.addGroundedBox('concreteWhite', 1.15, subBotY, sy, stepRun + 0.02, pCx, sz);
  }
  parts.addGroundedBox('maroonBase', 0.14, subBotY, floorY + 0.04, z0 - z1 + 0.08, pCx - 0.64, (z0 + z1) * 0.5);
  parts.addGroundedBox('maroonBase', 0.14, subBotY, floorY + 0.04, z0 - z1 + 0.08, pCx + 0.64, (z0 + z1) * 0.5);

  for (const [hx, hw] of [[36.4, 3.0], [41.9, 3.0]]) {
    parts.addGroundedBox('hedgeGreen', hw, groundAtFoot - 0.1, groundAtFoot + 0.16, 0.24, hx, 3.70);
  }

  const group = parts.buildGroup('Landmark_BenitezHall', mats);
  const sign = makeFacadeSign('BENITEZ HALL', 1.65, 0.15, {
    color: '#3f352d',
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '600'
  });
  sign.position.set(pCx, pTopY + 0.05, pFrontZ - 0.05);
  sign.rotation.y = Math.PI;
  group.add(sign);
  return group;
}

function getFloorMin(cx, z) {
  let y = Infinity;
  for (const dx of [-0.6, 0, 0.6]) {
    const val = getFootprintElevationRange([[cx + dx, z]]).minY;
    if (val < y) y = val;
  }
  return y;
}
