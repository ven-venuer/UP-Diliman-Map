import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeBrickTexture,
  makeStylizedConcreteTex,
  makeStylizedPaverTex
} from './landmarkUtils.js';

/**
 * Creates a crisp 2D canvas signboard for "GyudFood UP FOOD HUB" matching Street View.
 */
function makeGyudFoodSign(w, h) {
  if (typeof document === 'undefined') return new THREE.Object3D();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Off-white signboard backing
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle top/bottom border rule
  ctx.fillStyle = '#d6cfc2';
  ctx.fillRect(0, 0, 512, 4);
  ctx.fillRect(0, 124, 512, 4);

  // Bold red "GyudFood"
  ctx.fillStyle = '#d6362c';
  ctx.font = '800 72px "Segoe UI", Inter, Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GyudFood', 26, 66);

  // Small dark "UP FOOD HUB" subtitle on the right
  ctx.fillStyle = '#2d3238';
  ctx.font = '700 20px "Segoe UI", Inter, Helvetica, Arial, sans-serif';
  ctx.fillText('UP FOOD HUB', 376, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.55,
    metalness: 0.05,
    flatShading: true
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a low-pitched hipped roof BufferGeometry over [minX..maxX, minZ..maxZ].
 */
function makeHippedRoof(minX, maxX, minZ, maxZ, baseY, peakH) {
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const hw = (maxX - minX) * 0.5;
  const hd = (maxZ - minZ) * 0.5;
  const ridgeHalf = Math.max(0.1, hw - hd * 0.78);

  const v = [
    [cx - hw, baseY, cz - hd],        // 0 NW
    [cx + hw, baseY, cz - hd],        // 1 NE
    [cx + hw, baseY, cz + hd],        // 2 SE
    [cx - hw, baseY, cz + hd],        // 3 SW
    [cx - ridgeHalf, baseY + peakH, cz], // 4 W ridge
    [cx + ridgeHalf, baseY + peakH, cz]  // 5 E ridge
  ];

  const pos = [];
  const tri = (a, b, c) => pos.push(...v[a], ...v[b], ...v[c]);
  tri(0, 4, 5);
  tri(0, 5, 1);
  tri(2, 5, 4);
  tri(2, 4, 3);
  tri(3, 4, 0);
  tri(1, 5, 2);
  tri(0, 1, 2);
  tri(0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a horizontal railing run along (ax, az) -> (bx, bz) at elevation [botY..topY].
 */
function addRailingRun(parts, bucket, ax, az, bx, bz, botY, topY, postSpacing = 0.28) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return;
  const rotY = -Math.atan2(dz, dx);
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;

  // Top and mid rails
  parts.addBox(bucket, len, 0.014, 0.014, midX, topY, midZ, 0, rotY, 0);
  parts.addBox(bucket, len, 0.010, 0.010, midX, (botY + topY) * 0.5, midZ, 0, rotY, 0);

  // Vertical posts
  const count = Math.max(2, Math.round(len / postSpacing) + 1);
  const h = topY - botY;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    parts.addBox(bucket, 0.014, h, 0.014, ax + dx * t, botY + h * 0.5, az + dz * t, 0, rotY, 0);
  }
}

/**
 * Adds a horizontal-louver screen or transom panel along an edge.
 */
function addLouverPanel(parts, bucket, cx, cz, rotY, w, botY, topY, thick, slats = 5) {
  const h = topY - botY;
  const step = h / (slats + 1);
  for (let i = 1; i <= slats; i++) {
    parts.addBox(bucket, w, 0.012, thick, cx, botY + step * i, cz, 0, rotY, 0);
  }
}

/**
 * Adds a wall-mounted green exhaust blower + brown rectangular duct curving over the eave.
 */
function addExhaustBlowerUnit(parts, x, z, nx, nz, rotY, floorY, eaveY) {
  // Steel support shelf
  const shelfY = floorY + 0.24;
  parts.addBox('ductBrown', 0.16, 0.016, 0.12, x + nx * 0.06, shelfY, z + nz * 0.06, 0, rotY, 0);
  // Green industrial blower housing
  parts.addBox('blowerGreen', 0.11, 0.11, 0.10, x + nx * 0.06, shelfY + 0.063, z + nz * 0.06, 0, rotY, 0);

  // Brown rectangular duct rising from blower side and curving over the eave
  const tx = -nz;
  const tz = nx;
  const dx = x + tx * 0.10 + nx * 0.055;
  const dz = z + tz * 0.10 + nz * 0.055;
  parts.addBox('ductBrown', 0.075, 0.08, 0.085, x + tx * 0.06 + nx * 0.055, shelfY + 0.07, z + tz * 0.06 + nz * 0.055, 0, rotY, 0);
  parts.addGroundedBox('ductBrown', 0.065, shelfY + 0.04, eaveY + 0.09, 0.065, dx, dz, rotY);
  // Hood curving inward over roof
  parts.addBox('ductBrown', 0.07, 0.055, 0.14, dx - nx * 0.04, eaveY + 0.085, dz - nz * 0.04, 0, rotY, 0);
}

/**
 * Standalone 1:1 low-poly model of Gyud Food Market / UP Food Hub (`gyud-food`, OSM `way-1134293064`).
 * Built from 8 Street View angles (`gyud-food/01..08`) over the exact 10-vertex OSM footprint:
 * - True 1:1 scale (1.0 unit = 10.0m, eave height ~0.66 = 6.6m, 2-level open market gallery)
 * - West E. Jacinto facade: NW brick/stone tower w/ vertical brown louver screen, 3 open 2-level
 *   market bays, main walk-in portal, "GyudFood UP FOOD HUB" spandrel sign, 2nd-floor railings
 * - South service wall: white/cream facade w/ vertical concrete pilaster bands, 6 grey service doors,
 *   yellow utility pipe, galvanized steel railing apron, clerestory vents, green blower + brown duct
 * - SE utility annex w/ wire fence, East service wall w/ utility shed & bins, continuous terracotta eave
 */
export function buildGyudFood(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;
  const wallH = 0.66;
  const midY = floorY + 0.34;
  const eaveY = floorY + wallH;

  const { map: brickMap, bumpMap: brickBump } = makeBrickTexture();
  const texCream = makeStylizedConcreteTex('#efeae0', '#ddd6c7', 1701);
  const texTerra = makeStylizedConcreteTex('#9c4c37', '#783322', 1702);
  const texPaver = makeStylizedPaverTex('#beb5a6', 'rgba(75,66,56,0.28)', false);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x979289, roughness: 0.92, flatShading: true }),
    paver: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.92, flatShading: true }),
    entryFloor: new THREE.MeshStandardMaterial({ color: 0x9c6e4e, roughness: 0.88, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.85, flatShading: true }),
    pilasterBand: new THREE.MeshStandardMaterial({ color: 0xd6d0c4, roughness: 0.88, flatShading: true }),
    brick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brickMap,
      bumpMap: brickBump,
      bumpScale: 0.015,
      roughness: 0.88,
      flatShading: true
    }),
    louverBrown: new THREE.MeshStandardMaterial({ color: 0x593b2c, roughness: 0.82, flatShading: true }),
    fasciaTerra: new THREE.MeshStandardMaterial({ color: 0x8f4230, roughness: 0.82, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.92, flatShading: true }),
    roofTerra: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerra, roughness: 0.84, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.95, flatShading: true }),
    doorGrey: new THREE.MeshStandardMaterial({ color: 0x6d747c, roughness: 0.68, metalness: 0.18, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.45, metalness: 0.45, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.62, metalness: 0.35, flatShading: true }),
    pipeYellow: new THREE.MeshStandardMaterial({ color: 0xd6b138, roughness: 0.6, flatShading: true }),
    ductBrown: new THREE.MeshStandardMaterial({ color: 0x7a4731, roughness: 0.72, metalness: 0.2, flatShading: true }),
    blowerGreen: new THREE.MeshStandardMaterial({ color: 0x2e9a69, roughness: 0.65, flatShading: true }),
    acWhite: new THREE.MeshStandardMaterial({ color: 0xe4e6e8, roughness: 0.78, flatShading: true }),
    binYellow: new THREE.MeshStandardMaterial({ color: 0xd8b236, roughness: 0.75, flatShading: true }),
    binRed: new THREE.MeshStandardMaterial({ color: 0xb83b32, roughness: 0.75, flatShading: true }),
    binGreen: new THREE.MeshStandardMaterial({ color: 0x2f7d4b, roughness: 0.75, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: { wallCream: 0.8, brick: 1.5, roofTerra: 0.5, paver: 1.6 }
  });

  // 1. Solid grounded plinth over exact 10-vertex footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.03));

  // 2. Recessed dark interior core (inset from West/North open galleries for real 3D depth)
  const coreMinX = -64.78;
  const coreMaxX = -60.56;
  const coreMinZ = 22.02;
  const coreMaxZ = 25.24;
  parts.addGroundedBox(
    'interiorDark',
    coreMaxX - coreMinX,
    floorY + 0.03,
    eaveY - 0.02,
    coreMaxZ - coreMinZ,
    (coreMinX + coreMaxX) * 0.5,
    (coreMinZ + coreMaxZ) * 0.5
  );

  // 3. Walk each edge of the 10-vertex OSM footprint and apply true Street View architecture
  let westPortal = null;
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);
    const faceYaw = Math.atan2(nx, nz);

    // Continuous terracotta/brown fascia eave & dark soffit along main hall edges (exclude low SE annex)
    const isSEAnnexEdge = midX > -61.55 && midZ > 25.31;
    if (!isSEAnnexEdge) {
      parts.addBox('eaveDark', len + 0.14, 0.02, 0.14, midX + nx * 0.04, eaveY - 0.02, midZ + nz * 0.04, 0, rotY, 0);
      parts.addBox('fasciaTerra', len + 0.16, 0.065, 0.16, midX + nx * 0.05, eaveY + 0.02, midZ + nz * 0.05, 0, rotY, 0);
    }

    // --- WEST MAIN FACADE (facing E. Jacinto St., nx < -0.7, len ~2.46) ---
    if (nx < -0.7 && len > 1.5) {
      // North-to-South ordering along West facade:
      // Ensure p0 is North (smaller Z), p1 is South (larger Z)
      const nFirst = az < bz;
      const sx = nFirst ? ax : bx;
      const sz = nFirst ? az : bz;
      const ex = nFirst ? bx : ax;
      const ez = nFirst ? bz : az;
      const vtx = (ex - sx) / len;
      const vtz = (ez - sz) / len;
      const ptAt = (t) => [sx + vtx * len * t, sz + vtz * len * t];

      // Bay 0 (0.00..0.24): Brick/stone-clad corner tower with tall horizontal brown louver screen
      const [b0x, b0z] = ptAt(0.12);
      const b0W = len * 0.24;
      parts.addGroundedBox('brick', b0W, floorY, eaveY - 0.01, 0.16, b0x - nx * 0.04, b0z - nz * 0.04, rotY);
      // Tall vertical dark louver screen + narrow slit window on left
      parts.addBox('interiorDark', b0W * 0.54, wallH * 0.72, 0.04, b0x + nx * 0.03, floorY + wallH * 0.46, b0z + nz * 0.03, 0, rotY, 0);
      addLouverPanel(parts, 'louverBrown', b0x + nx * 0.045, b0z + nz * 0.045, rotY, b0W * 0.52, floorY + 0.10, eaveY - 0.09, 0.03, 14);
      const [slitX, slitZ] = ptAt(0.035);
      parts.addBox('interiorDark', 0.045, wallH * 0.68, 0.04, slitX + nx * 0.035, floorY + wallH * 0.46, slitZ + nz * 0.035, 0, rotY, 0);

      // 3 Open 2-Level Market Bays (0.24..1.00)
      const colTs = [0.24, 0.49, 0.75, 0.99];
      for (const ct of colTs) {
        const [cx, cz] = ptAt(ct);
        parts.addGroundedBox('wallCream', 0.085, subBotY, eaveY - 0.01, 0.12, cx - nx * 0.02, cz - nz * 0.02, rotY);
      }

      // Mid-level horizontal white/cream spandrel beam across all 3 open bays
      const [spX, spZ] = ptAt(0.62);
      parts.addBox('wallCream', len * 0.76, 0.08, 0.11, spX - nx * 0.015, midY, spZ - nz * 0.015, 0, rotY, 0);

      // 3 bays: Bay 1 (portal), Bay 2 (GyudFood sign), Bay 3 (open dining)
      const bayRanges = [
        [0.255, 0.475, true],
        [0.505, 0.735, false],
        [0.765, 0.975, false]
      ];
      for (const [tA, tB, isPortal] of bayRanges) {
        const [pAx, pAz] = ptAt(tA);
        const [pBx, pBz] = ptAt(tB);
        const bayMidX = (pAx + pBx) * 0.5;
        const bayMidZ = (pAz + pBz) * 0.5;
        const bayW = len * (tB - tA);

        // Ground-floor dark brown louver transom above opening
        parts.addBox('interiorDark', bayW, 0.065, 0.04, bayMidX - nx * 0.01, midY - 0.065, bayMidZ - nz * 0.01, 0, rotY, 0);
        addLouverPanel(parts, 'louverBrown', bayMidX + nx * 0.01, bayMidZ + nz * 0.01, rotY, bayW - 0.02, midY - 0.095, midY - 0.035, 0.025, 4);

        // Ground-floor low curb & railing for non-portal bays; terracotta floor for portal
        if (isPortal) {
          parts.addGroundedBox('entryFloor', bayW + 0.04, floorY - 0.01, floorY + 0.035, 0.34, bayMidX + nx * 0.08, bayMidZ + nz * 0.08, rotY);
        } else {
          parts.addGroundedBox('wallCream', bayW, floorY, floorY + 0.065, 0.07, bayMidX - nx * 0.01, bayMidZ - nz * 0.01, rotY);
          addRailingRun(parts, 'metalDark', pAx, pAz, pBx, pBz, floorY + 0.065, floorY + 0.145, 0.14);
        }

        // 2nd-floor open dining gallery railing
        addRailingRun(parts, 'metalDark', pAx, pAz, pBx, pBz, midY + 0.04, midY + 0.145, 0.14);
      }

      // Signboard position on middle bay spandrel (Bay 2)
      const [signX, signZ] = ptAt(0.62);
      westPortal = {
        x: signX + nx * 0.055,
        y: midY,
        z: signZ + nz * 0.055,
        yaw: faceYaw,
        w: len * 0.23,
        h: 0.072
      };
    }

    // --- SOUTH SERVICE WALL (nz > 0.7, len ~3.14) ---
    else if (nz > 0.7 && len > 2.0) {
      parts.addGroundedBox('wallCream', len, floorY, eaveY - 0.01, 0.14, midX - nx * 0.06, midZ - nz * 0.06, rotY);

      // SW corner brick return (westmost ~0.40 of edge 4)
      const wFirst = ax < bx;
      const sx = wFirst ? ax : bx;
      const sz = wFirst ? az : bz;
      const ex = wFirst ? bx : ax;
      const ez = wFirst ? bz : az;
      const vtx = (ex - sx) / len;
      const vtz = (ez - sz) / len;
      const ptAt = (t) => [sx + vtx * len * t, sz + vtz * len * t];

      const [swBx, swBz] = ptAt(0.065);
      parts.addGroundedBox('brick', len * 0.13, floorY, eaveY - 0.01, 0.15, swBx - nx * 0.055, swBz - nz * 0.055, rotY);

      // Raised concrete service apron + galvanized steel railing
      parts.addGroundedBox('plinth', len * 0.87, subBotY, floorY + 0.07, 0.14, midX + tx * 0.18 + nx * 0.06, midZ + tz * 0.18 + nz * 0.06, rotY);
      const [rAx, rAz] = ptAt(0.14);
      const [rBx, rBz] = ptAt(0.99);
      addRailingRun(parts, 'steelRail', rAx + nx * 0.11, rAz + nz * 0.11, rBx + nx * 0.11, rBz + nz * 0.11, floorY + 0.07, floorY + 0.17, 0.34);

      // 8 Vertical concrete pilaster bands & upper clerestory vents
      const numBays = 8;
      for (let k = 1; k <= numBays; k++) {
        const t = 0.13 + (k / numBays) * 0.86;
        const [px, pz] = ptAt(t);
        parts.addGroundedBox('pilasterBand', 0.085, floorY + 0.07, eaveY - 0.03, 0.025, px + nx * 0.01, pz + nz * 0.01, rotY);

        // Small clerestory vent centered in each bay
        if (k < numBays) {
          const [vx, vz] = ptAt(0.13 + ((k + 0.5) / numBays) * 0.86);
          parts.addBox('interiorDark', 0.07, 0.032, 0.025, vx + nx * 0.01, eaveY - 0.085, vz + nz * 0.01, 0, rotY, 0);
        }
      }

      // 6 grey metal service doors + yellow horizontal utility pipe
      const doorTs = [0.22, 0.31, 0.45, 0.54, 0.72, 0.81];
      for (const dt of doorTs) {
        const [dxP, dzP] = ptAt(dt);
        parts.addGroundedBox('doorGrey', 0.085, floorY + 0.07, floorY + 0.27, 0.025, dxP + nx * 0.01, dzP + nz * 0.01, rotY);
      }
      const [pipeMidX, pipeMidZ] = ptAt(0.56);
      parts.addBox('pipeYellow', len * 0.82, 0.015, 0.018, pipeMidX + nx * 0.022, floorY + 0.285, pipeMidZ + nz * 0.022, 0, rotY, 0);

      // Green blower + brown rectangular exhaust duct + white AC condenser
      const [blX, blZ] = ptAt(0.68);
      addExhaustBlowerUnit(parts, blX, blZ, nx, nz, rotY, floorY, eaveY);
      const [acX, acZ] = ptAt(0.49);
      parts.addBox('acWhite', 0.08, 0.06, 0.05, acX + nx * 0.03, floorY + 0.36, acZ + nz * 0.03, 0, rotY, 0);
    }

    // --- EAST SERVICE WALL (nx > 0.7, len ~3.92) ---
    else if (nx > 0.7 && len > 2.0) {
      const nFirst = az < bz;
      const sx = nFirst ? ax : bx;
      const sz = nFirst ? az : bz;
      const ex = nFirst ? bx : ax;
      const ez = nFirst ? bz : az;
      const vtx = (ex - sx) / len;
      const vtz = (ez - sz) / len;
      const ptAt = (t) => [sx + vtx * len * t, sz + vtz * len * t];

      // North 30%: 2-level open dining gallery + brick pier (seen in 02_ne_service_h200.jpg)
      for (const ct of [0.02, 0.16, 0.29]) {
        const [cx, cz] = ptAt(ct);
        parts.addGroundedBox('wallCream', 0.08, subBotY, eaveY - 0.01, 0.11, cx - nx * 0.02, cz - nz * 0.02, rotY);
      }
      const [spEx, spEz] = ptAt(0.155);
      parts.addBox('wallCream', len * 0.28, 0.075, 0.10, spEx - nx * 0.015, midY, spEz - nz * 0.015, 0, rotY, 0);
      const [r1Ax, r1Az] = ptAt(0.03);
      const [r1Bx, r1Bz] = ptAt(0.28);
      addRailingRun(parts, 'metalDark', r1Ax, r1Az, r1Bx, r1Bz, midY + 0.04, midY + 0.14, 0.14);

      // Brick corner pier separating NE gallery from South service wall
      const [brX, brZ] = ptAt(0.35);
      parts.addGroundedBox('brick', len * 0.12, floorY, eaveY - 0.01, 0.14, brX - nx * 0.04, brZ - nz * 0.04, rotY);

      // South 58%: white/cream service wall w/ pilasters, vents, green blower + brown duct
      const [swX, swZ] = ptAt(0.70);
      parts.addGroundedBox('wallCream', len * 0.59, floorY, eaveY - 0.01, 0.14, swX - nx * 0.06, swZ - nz * 0.06, rotY);
      for (let k = 0; k < 5; k++) {
        const [px, pz] = ptAt(0.45 + k * 0.12);
        parts.addGroundedBox('pilasterBand', 0.08, floorY, eaveY - 0.03, 0.022, px + nx * 0.01, pz + nz * 0.01, rotY);
        const [vx, vz] = ptAt(0.50 + k * 0.12);
        if (k < 4) parts.addBox('interiorDark', 0.065, 0.03, 0.022, vx + nx * 0.01, eaveY - 0.085, vz + nz * 0.01, 0, rotY, 0);
      }

      // East exhaust blower & low white utility shed w/ colored waste bins (seen in 02_ne)
      const [eblX, eblZ] = ptAt(0.56);
      addExhaustBlowerUnit(parts, eblX, eblZ, nx, nz, rotY, floorY, eaveY);

      const [shedX, shedZ] = ptAt(0.68);
      parts.addGroundedBox('acWhite', 0.52, subBotY, floorY + 0.23, 0.24, shedX + nx * 0.12, shedZ + nz * 0.12, rotY);
      parts.addBox('doorGrey', 0.12, 0.17, 0.02, shedX + nx * 0.24, floorY + 0.09, shedZ + nz * 0.24, 0, rotY, 0);
      const binColors = ['binYellow', 'binRed', 'binGreen'];
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const [bxP, bzP] = ptAt(0.65 + bIdx * 0.022);
        parts.addGroundedBox(binColors[bIdx], 0.05, floorY, floorY + 0.09, 0.05, bxP + nx * 0.27, bzP + nz * 0.27, rotY);
      }
    }

    // --- NORTH WALL (nz < -0.7, len ~4.15) ---
    else if (nz < -0.7 && len > 2.0) {
      const wFirst = ax < bx;
      const sx = wFirst ? ax : bx;
      const sz = wFirst ? az : bz;
      const ex = wFirst ? bx : ax;
      const ez = wFirst ? bz : az;
      const vtx = (ex - sx) / len;
      const vtz = (ez - sz) / len;
      const ptAt = (t) => [sx + vtx * len * t, sz + vtz * len * t];

      // NW corner brick return
      const [nwX, nwZ] = ptAt(0.06);
      parts.addGroundedBox('brick', len * 0.12, floorY, eaveY - 0.01, 0.14, nwX - nx * 0.04, nwZ - nz * 0.04, rotY);

      // 6 open/semi-open market bays along North side
      for (let k = 0; k <= 5; k++) {
        const [cx, cz] = ptAt(0.14 + k * 0.17);
        parts.addGroundedBox('wallCream', 0.08, subBotY, eaveY - 0.01, 0.11, cx - nx * 0.02, cz - nz * 0.02, rotY);
      }
      const [spNx, spNz] = ptAt(0.565);
      parts.addBox('wallCream', len * 0.85, 0.075, 0.10, spNx - nx * 0.015, midY, spNz - nz * 0.015, 0, rotY, 0);
      const [rNAx, rNAz] = ptAt(0.15);
      const [rNBx, rNBz] = ptAt(0.98);
      addRailingRun(parts, 'metalDark', rNAx, rNAz, rNBx, rNBz, midY + 0.04, midY + 0.14, 0.16);
      addRailingRun(parts, 'metalDark', rNAx, rNAz, rNBx, rNBz, floorY + 0.065, floorY + 0.145, 0.16);
    }

    // --- NW & SW CORNER STEP-INS (brick cladding) ---
    else if (!isSEAnnexEdge) {
      parts.addGroundedBox('brick', len + 0.04, floorY, eaveY - 0.01, 0.14, midX - nx * 0.04, midZ - nz * 0.04, rotY);
    }
  }

  // 4. SE Corner Utility Annex (protruding SE bay: x -61.43..-60.43, z 25.29..25.72)
  parts.addGroundedBox('acWhite', 0.94, subBotY, floorY + 0.28, 0.42, -60.93, 25.50, 0);
  parts.addBox('doorGrey', 0.14, 0.20, 0.02, -60.95, floorY + 0.10, 25.71, 0, 0, 0);
  // Dark wire-mesh perimeter fence posts/rails around SE annex
  addRailingRun(parts, 'metalDark', -61.44, 25.74, -60.42, 25.74, floorY, floorY + 0.22, 0.25);

  // 5. Low-pitched Terracotta Roof + Rooftop Vent Monitor
  parts.add('roofTerra', makeHippedRoof(-65.05, -60.46, 21.82, 25.32, eaveY + 0.05, 0.14));
  parts.addBox('fasciaTerra', 1.8, 0.04, 0.36, -62.75, eaveY + 0.18, 23.57);
  parts.addBox('acWhite', 0.24, 0.09, 0.18, -61.8, eaveY + 0.12, 24.4);

  // 6. Front E. Jacinto Courtyard Apron & Perimeter Planter Curb/Fence
  parts.addGroundedBox('paver', 0.66, subBotY, floorY + 0.01, 3.05, -65.42, 23.55);
  // Low concrete curb & dark metal fence along SW courtyard edge
  parts.addGroundedBox('plinth', 0.85, subBotY, floorY + 0.03, 0.06, -65.25, 25.05);
  addRailingRun(parts, 'metalDark', -65.68, 25.05, -64.82, 25.05, floorY + 0.03, floorY + 0.13, 0.22);

  const group = parts.buildGroup(b.id || 'gyud-food', mats);

  if (westPortal) {
    const sign = makeGyudFoodSign(westPortal.w, westPortal.h);
    sign.position.set(westPortal.x, westPortal.y, westPortal.z);
    sign.rotation.y = westPortal.yaw;
    group.add(sign);
  }

  return group;
}
