import * as THREE from 'three';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

function offsetRing(ring, dist) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = ring[(i - 1 + n) % n];
    const [cx, cz] = ring[i];
    const [nx, nz] = ring[(i + 1) % n];
    const d1x = cx - px, d1z = cz - pz, l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx, d2z = nz - cz, l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = d1z / l1, n1z = -d1x / l1;
    const n2x = d2z / l2, n2z = -d2x / l2;
    let bx = n1x + n2x, bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addRibbonBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, isGround = false) {
  const tx = Math.cos(rotY);
  const tz = -Math.sin(rotY);
  if (isGround) {
    // Recessed 1F colonnade glazing + sill wall
    parts.addBox('wallGray', bayW, 0.11, 0.04, cx - nx * 0.03, floorY + 0.055, cz - nz * 0.03, 0, rotY, 0);
    parts.addBox('frameDark', bayW, 0.21, 0.036, cx - nx * 0.035, floorY + 0.215, cz - nz * 0.035, 0, rotY, 0);
    parts.addBox('glassDark', bayW - 0.025, 0.185, 0.04, cx - nx * 0.032, floorY + 0.215, cz - nz * 0.032, 0, rotY, 0);
    for (const m of [-0.25, 0.25]) {
      parts.addBox('frameDark', 0.014, 0.19, 0.044, cx - nx * 0.03 + tx * bayW * m, floorY + 0.215, cz - nz * 0.03 + tz * bayW * m, 0, rotY, 0);
    }
    return;
  }

  // Upper 3 stories (2F, 3F, 4F): recessed concrete spandrels + multi-pane ribbon windows
  const flH = 0.32;
  for (let f = 1; f <= 3; f++) {
    const base = floorY + 0.34 + (f - 1) * flH;
    // Spandrel panel
    parts.addBox('wallGray', bayW - 0.01, 0.15, 0.045, cx + nx * 0.015, base + 0.075, cz + nz * 0.015, 0, rotY, 0);
    // Ribbon window frame & dark glass
    parts.addBox('frameDark', bayW - 0.01, 0.165, 0.036, cx + nx * 0.008, base + 0.232, cz + nz * 0.008, 0, rotY, 0);
    parts.addBox('glassDark', bayW - 0.03, 0.145, 0.04, cx + nx * 0.011, base + 0.232, cz + nz * 0.011, 0, rotY, 0);
    for (const m of [-0.25, 0, 0.25]) {
      parts.addBox('frameDark', 0.012, 0.15, 0.044, cx + nx * 0.013 + tx * bayW * m, base + 0.232, cz + nz * 0.013 + tz * bayW * m, 0, rotY, 0);
    }
  }
}

function addRedRibbedWall(parts, cx, cz, nx, nz, rotY, floorY, bayW, wallTopY) {
  const h = wallTopY - (floorY + 0.02);
  const cy = floorY + 0.02 + h * 0.5;
  parts.addBox('brickRed', bayW - 0.02, h, 0.045, cx + nx * 0.022, cy, cz + nz * 0.022, 0, rotY, 0);
  // Subtle horizontal brick/tile rib bands
  const courses = 8;
  for (let c = 1; c < courses; c++) {
    const ry = floorY + 0.08 + (c / courses) * (h - 0.12);
    parts.addBox('brickRedDark', bayW - 0.02, 0.016, 0.052, cx + nx * 0.026, ry, cz + nz * 0.026, 0, rotY, 0);
  }
}

function addPilaster(parts, px, pz, nx, nz, rotY, floorY, topY, isCorner = false) {
  const w = isCorner ? 0.095 : 0.075;
  const d = 0.15;
  const h = topY - floorY;
  // Main vertical concrete fin
  parts.addBox('pilasterWhite', w, h, d, px + nx * (d * 0.45), floorY + h * 0.5, pz + nz * (d * 0.45), 0, rotY, 0);
  // Top projecting bracket lug on roof fascia
  parts.addBox('pilasterWhite', w + 0.01, 0.12, d + 0.07, px + nx * (d * 0.58), topY + 0.07, pz + nz * (d * 0.58), 0, rotY, 0);
  // Angled soffit haunch under roof fascia
  parts.addBox('eaveDark', w * 0.72, 0.055, d + 0.04, px + nx * (d * 0.50), topY - 0.015, pz + nz * (d * 0.50), 0, rotY, 0);
}

/**
 * 1:1 low-poly model of Juinio Hall / National Engineering Center (osm-rel-71327).
 * - Preserves exact OSM rectangular courtyard footprint (outer + central courtyard hole)
 * - 4-story brutalist-modernist concrete structure (~13.2m wall + deep roof parapet)
 * - Recessed 1F colonnade behind projecting 2F concrete fascia band
 * - Upper 3 stories of recessed concrete spandrels & multi-pane ribbon windows framed by deep white pilasters
 * - Signature red/terracotta ribbed shear walls on East & West end bays
 * - Grounded plinth across sloped DEM (higher South/SE parking lot, lower NW/West hillside)
 */
export function buildJuinioHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const wallH = 1.30; // 4 stories (~13.0m)
  const topY = floorY + wallH;
  const parapetH = 0.18;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 4-story solid core (preserving courtyard hole)
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallConcrete', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Deep overhanging concrete roof parapet / fascia & recessed flat roof deck
  const fasciaOuter = offsetRing(outer, 0.13);
  parts.add('eaveDark', makeExtrudedRingGeo(fasciaOuter, holes, topY - 0.015, topY + 0.015));
  parts.add('fasciaGray', makeExtrudedRingGeo(fasciaOuter, holes, topY + 0.015, topY + parapetH));
  parts.add('roofDeck', makeExtrudedRingGeo(outer, holes, topY + parapetH - 0.06, topY + parapetH - 0.03));

  // Courtyard ground slab (recessed at base of open courtyard)
  if (holes.length > 0) {
    parts.add('plinth', makeExtrudedRingGeo(holes[0], [], subBotY, floorY - 0.05));
    parts.add('courtyardPaver', makeExtrudedRingGeo(holes[0], [], floorY - 0.05, floorY - 0.02));
  }

  // Rooftop mechanical / water tank penthouses (low-profile, visible from elevated 3/4 views)
  parts.addBox('fasciaGray', 0.85, 0.18, 0.55, 29.8, topY + parapetH + 0.06, -31.1, 0, 0, 0);
  parts.addBox('roofDeck', 0.90, 0.03, 0.60, 29.8, topY + parapetH + 0.16, -31.1, 0, 0, 0);
  parts.addBox('fasciaGray', 0.65, 0.15, 0.48, 25.8, topY + parapetH + 0.05, -27.2, 0, 0, 0);

  // 3. Outer facade bays, pilasters, 2F projecting fascia band & red end-bay shear walls
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const isEastOrWest = Math.abs(nx) > 0.7;
    const isSouth = nz > 0.7;

    // Projecting 2F concrete fascia band (creates recessed 1F colonnade)
    const bandMidX = (ax + bx) * 0.5 + nx * 0.07;
    const bandMidZ = (az + bz) * 0.5 + nz * 0.07;
    parts.addBox('eaveDark', len + 0.14, 0.02, 0.16, bandMidX, floorY + 0.31, bandMidZ, 0, rotY, 0);
    parts.addBox('fasciaGray', len + 0.16, 0.11, 0.17, bandMidX, floorY + 0.375, bandMidZ, 0, rotY, 0);

    const bayCount = isEastOrWest ? 8 : 12;
    const bayW = len / bayCount;

    // Vertical concrete pilasters at bay boundaries
    for (let p = 0; p <= bayCount; p++) {
      const t = p / bayCount;
      const px = ax + dx * t;
      const pz = az + dz * t;
      addPilaster(parts, px, pz, nx, nz, rotY, floorY, topY, p === 0 || p === bayCount);
    }

    // Bays (window ribbons or red-brick end shear walls on East/West facades)
    for (let j = 0; j < bayCount; j++) {
      const t = (j + 0.5) / bayCount;
      const cx = ax + dx * t;
      const cz = az + dz * t;

      const isRedEndWall = isEastOrWest && (j === 0 || j === bayCount - 1);
      if (isRedEndWall) {
        addRedRibbedWall(parts, cx, cz, nx, nz, rotY, floorY, bayW, topY);
      } else {
        addRibbonBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, true);
        addRibbonBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, false);
      }
    }

    // South main entrance steps & canopy accent (right-of-center under NEC sign)
    if (isSouth) {
      const entT = 0.25; // South edge goes from East (31.68) to West (24.39), so t=0.25 is x ~ 29.86
      const ex = ax + dx * entT;
      const ez = az + dz * entT;
      parts.addGroundedBox('plinth', 0.95, subBotY, floorY - 0.01, 0.32, ex + nx * 0.16, ez + nz * 0.16, rotY);
      parts.addBox('plinth', 0.85, 0.03, 0.14, ex + nx * 0.34, floorY - 0.04, ez + nz * 0.34, 0, rotY, 0);
      parts.addBox('frameDark', 0.56, 0.25, 0.05, ex - nx * 0.02, floorY + 0.125, ez - nz * 0.02, 0, rotY, 0);
      parts.addBox('glassDark', 0.50, 0.22, 0.055, ex - nx * 0.015, floorY + 0.125, ez - nz * 0.015, 0, rotY, 0);
    }
  }

  // 4. Inner courtyard facades (matching 4-story recessed ribbon bays)
  for (const hole of holes) {
    for (let i = 0; i < hole.length; i++) {
      const [ax, az] = hole[i];
      const [bx, bz] = hole[(i + 1) % hole.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      // Hole ring is CW, so inward-to-courtyard normal is (-dz/len, dx/len)
      const nx = -dz / len;
      const nz = dx / len;
      const rotY = Math.atan2(dz, -dx);
      const bayCount = Math.max(4, Math.round(len / 0.62));
      const bayW = len / bayCount;
      for (let j = 0; j < bayCount; j++) {
        const t = (j + 0.5) / bayCount;
        const cx = ax + dx * t;
        const cz = az + dz * t;
        addRibbonBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, true);
        addRibbonBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, false);
      }
    }
  }

  // 5. Small NW hillside utility shed visible along G. Apacible St
  parts.addGroundedBox('plinth', 0.65, subBotY, floorY - 0.12, 0.85, 24.06, -31.05, 0);
  parts.addBox('wallGray', 0.60, 0.22, 0.80, 24.06, floorY - 0.01, -31.05, 0, 0, 0);
  parts.addBox('roofDeck', 0.68, 0.025, 0.88, 24.04, floorY + 0.11, -31.05, 0, 0, 0.06);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x7d7a74, roughness: 0.92, flatShading: true }),
    wallConcrete: new THREE.MeshStandardMaterial({ color: 0xc2c0ba, roughness: 0.88, flatShading: true }),
    wallGray: new THREE.MeshStandardMaterial({ color: 0xb0aea8, roughness: 0.86, flatShading: true }),
    fasciaGray: new THREE.MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.9, flatShading: true }),
    pilasterWhite: new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.82, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({ color: 0x8f342e, roughness: 0.84, flatShading: true }),
    brickRedDark: new THREE.MeshStandardMaterial({ color: 0x6f2520, roughness: 0.88, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x5c5e61, roughness: 0.92, flatShading: true }),
    courtyardPaver: new THREE.MeshStandardMaterial({ color: 0xa49f95, roughness: 0.9, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x24292e, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x233845, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'juinio-hall', mats);

  // 6. South 2F fascia signage ("NATIONAL ENGINEERING CENTER")
  const necSign = makeFacadeSign('NATIONAL ENGINEERING CENTER', 1.65, 0.085, {
    color: '#1e2226',
    bgColor: null,
    fontScale: 0.92,
    fontWeight: '700',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif'
  });
  if (necSign) {
    necSign.position.set(29.85, floorY + 0.376, -26.482);
    group.add(necSign);
  }

  optimizeStaticGroup(group);
  return group;
}
