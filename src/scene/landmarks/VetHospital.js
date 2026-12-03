import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  FoliageCollector,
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
    bx /= bl; bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.028, h - 0.028, 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = ((m / (mullions + 1)) - 0.5) * (bayW - 0.028);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.018, 0.046, cx + nx * 0.014 + tx, cy, cz + nz * 0.014 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', bayW + 0.032, 0.018, 0.056, cx + nx * 0.022, yBot - 0.009, cz + nz * 0.022, 0, rotY, 0);
  parts.addBox('concreteTrim', bayW + 0.04, 0.02, 0.068, cx + nx * 0.028, yTop + 0.01, cz + nz * 0.028, 0, rotY, 0);
}

function addDoorBay(parts, cx, cz, nx, nz, rotY, floorY, doorW = 0.24, doorH = 0.24) {
  const cy = floorY + doorH * 0.5;
  parts.addBox('frameDark', doorW + 0.03, doorH + 0.02, 0.04, cx + nx * 0.008, cy + 0.01, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', doorW, doorH, 0.044, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  parts.addBox('concreteTrim', 0.016, doorH - 0.01, 0.05, cx + nx * 0.016, cy, cz + nz * 0.016, 0, rotY, 0);
  parts.addBox('concreteTrim', doorW + 0.046, 0.02, 0.066, cx + nx * 0.024, floorY + doorH + 0.018, cz + nz * 0.024, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of UP Veterinary Teaching Hospital - Diliman Station (osm-way-126381528).
 * - Preserves exact 12-vertex OSM footprint (x: -84.36..-78.22, z: 21.28..24.69)
 * - Anchors North front entrance floorY to the North service road/sidewalk DEM (-0.68) while stepping
 *   the plinth down to subBotY and keeping the roof cleanly above the uphill South rear terrain (-0.48)
 * - 1-story cream-beige pavilion (~3.6m) with overhanging eaves, low-pitched weathered corrugated roof,
 *   west-center projecting pitched-roof entrance porch & ramp, continuous ribbon windows with concrete piers,
 *   freestanding dark-maroon signboard, and low galvanized wire-mesh front perimeter fence
 */
export function buildVetHospital(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  // Anchor North front entrance to local sidewalk elevation (~-0.80..-0.65) rather than uphill South rear (-0.48)
  const floorY = -0.68;
  const wallH = 0.36; // ~3.6m 1-story hospital pavilion
  const topY = Math.max(floorY + wallH, maxY + 0.16);

  const parts = new PartCollector();
  const foliage = new FoliageCollector(126381);

  // 1. Grounded perimeter plinth & main 1-story cream-beige concrete mass
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging perimeter eaves & low-pitched weathered corrugated metal roof
  const eaveOuter = offsetRing(outer, 0.08);
  const roofInner = offsetRing(outer, 0.03);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.01, topY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.044));
  parts.add('roofMetal', makeExtrudedRingGeo(roofInner, holes, topY + 0.044, topY + 0.082));

  // Low-pitched longitudinal ridge along main east-west wing
  parts.addBox('roofMetal', 5.85, 0.055, 2.35, -81.28, topY + 0.105, 23.22, 0, -0.028, 0);
  parts.addBox('roofMetal', 5.85, 0.035, 0.85, -81.28, topY + 0.145, 23.22, 0, -0.028, 0);

  // NW corner slightly taller utility/end bay overhang (visible in 04_w_service_h109.jpg behind van)
  parts.addBox('wallCream', 0.68, 0.08, 0.72, -84.02, topY + 0.02, 22.30, 0, -0.028, 0);
  parts.addBox('concreteTrim', 0.82, 0.042, 0.86, -84.04, topY + 0.075, 22.28, 0, -0.028, 0);

  // 3. West-center projecting entrance porch & pitched corrugated roof (Edge 4: x = -82.25..-81.71, z = 21.28)
  const porchCx = -81.98;
  const porchCz = 21.22;
  const porchW = 0.62;
  const porchD = 0.26;
  const porchBaseY = getElevation(porchCx, porchCz);
  parts.addGroundedBox('plinth', porchW + 0.06, subBotY, floorY - 0.015, porchD + 0.14, porchCx, porchCz - 0.03, 0.03);
  // Concrete wheelchair/entry ramp extending West along front of porch (visible next to white SUV in 05)
  parts.addGroundedBox('plinth', 0.40, subBotY, porchBaseY + 0.04, 0.14, porchCx - 0.46, porchCz - 0.04, 0.03);
  parts.addBox('fenceMetal', 0.40, 0.014, 0.014, porchCx - 0.46, porchBaseY + 0.11, porchCz - 0.10, 0, 0.03, 0);

  // Porch posts & pitched brownish-rust corrugated metal canopy
  for (const sx of [-0.26, 0.26]) {
    parts.addBox('frameDark', 0.028, 0.30, 0.028, porchCx + sx, floorY + 0.14, porchCz - 0.09, 0, 0.03, 0);
  }
  parts.addBox('eaveDark', porchW + 0.12, 0.018, porchD + 0.16, porchCx, floorY + 0.30, porchCz - 0.02, 0, 0.03, 0);
  parts.addBox('roofPorch', porchW + 0.14, 0.032, porchD + 0.20, porchCx, floorY + 0.325, porchCz - 0.02, 0.08, 0.03, 0);
  parts.addBox('roofPorch', porchW + 0.12, 0.042, 0.14, porchCx, floorY + 0.355, porchCz + 0.03, 0, 0.03, 0);

  // 4. Perimeter facade windows, doors, piers & downspouts matching exact OSM edges
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    if (nz < -0.8) {
      // North front edges facing the service road
      if (Math.abs((ax + bx) * 0.5 - porchCx) < 0.35 && len < 0.7) {
        // Projecting entrance porch front (Edge 4)
        addDoorBay(parts, (ax + bx) * 0.5, (az + bz) * 0.5, nx, nz, rotY, floorY, 0.26, 0.24);
      } else if (len >= 0.85) {
        // Long North front wings (Edge 0 West, Edge 6 Center-East, Edge 8 East)
        const bays = Math.max(2, Math.round(len / 0.58));
        for (let j = 0; j < bays; j++) {
          const t = (j + 0.5) / bays;
          const px = ax + dx * t, pz = az + dz * t;
          const bayW = (len / bays) * 0.74;
          addWindowBay(parts, px, pz, nx, nz, rotY, floorY + 0.12, floorY + 0.27, bayW, 2);
        }
        // Concrete structural piers & vertical downspouts between bays
        for (let p = 0; p <= bays; p++) {
          const t = p / bays;
          const px = ax + dx * t + nx * 0.018;
          const pz = az + dz * t + nz * 0.018;
          parts.addBox('concreteTrim', 0.055, wallH, 0.045, px, floorY + wallH * 0.5, pz, 0, rotY, 0);
          if (p > 0 && p < bays && p % 2 === 0) {
            parts.addBox('pipeGray', 0.018, wallH - 0.04, 0.018, px + nx * 0.026, floorY + wallH * 0.5, pz + nz * 0.026, 0, rotY, 0);
          }
        }
      }
    } else if (nx > 0.8 || nx < -0.8) {
      // East (Edge 9) and West (Edge 11) side facades
      if (len > 1.2) {
        const bays = Math.max(2, Math.round(len / 0.75));
        for (let j = 0; j < bays; j++) {
          const t = (j + 0.5) / bays;
          addWindowBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.13, floorY + 0.27, 0.36, 1);
        }
      }
    } else if (nz > 0.8 && len > 2.0) {
      // South rear uphill facade (Edge 10): upper clerestory/punched windows cleanly above uphill terrain
      const bays = Math.max(4, Math.round(len / 0.85));
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addWindowBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.23, floorY + 0.33, 0.42, 2);
      }
    }
  }

  // 5. Low galvanized wire-mesh perimeter fence along North lawn edge (z ~ 21.14..21.48)
  const fenceRuns = [
    [-84.25, 21.42, -82.45, 21.38],
    [-81.55, 21.36, -78.35, 21.28]
  ];
  for (const [fx0, fz0, fx1, fz1] of fenceRuns) {
    const flen = Math.hypot(fx1 - fx0, fz1 - fz0);
    const fRot = -Math.atan2(fz1 - fz0, fx1 - fx0);
    const posts = Math.max(3, Math.round(flen / 0.30));
    for (let k = 0; k <= posts; k++) {
      const t = k / posts;
      const px = fx0 + (fx1 - fx0) * t;
      const pz = fz0 + (fz1 - fz0) * t;
      const py = getElevation(px, pz);
      parts.addBox('fenceMetal', 0.016, 0.11, 0.016, px, py + 0.055, pz, 0, fRot, 0);
      if (k < posts) {
        const nx = fx0 + (fx1 - fx0) * ((k + 0.5) / posts);
        const nz = fz0 + (fz1 - fz0) * ((k + 0.5) / posts);
        const ny = getElevation(nx, nz);
        const segLen = flen / posts;
        parts.addBox('fenceMetal', segLen, 0.012, 0.012, nx, ny + 0.10, nz, 0, fRot, 0);
        parts.addBox('fenceMetal', segLen, 0.012, 0.012, nx, ny + 0.025, nz, 0, fRot, 0);
      }
    }
  }

  // 6. Freestanding dark-maroon Hospital Signboard in front of Edge 6 (x = -80.45, z = 21.24)
  const signX = -80.45;
  const signZ = 21.24;
  const signGroundY = getElevation(signX, signZ);
  const signYaw = Math.PI + 0.028; // Facing North toward service road
  for (const sx of [-0.18, 0.18]) {
    parts.addBox('fenceMetal', 0.022, 0.28, 0.022, signX + sx, signGroundY + 0.14, signZ, 0, 0.028, 0);
  }
  parts.addBox('signBoard', 0.56, 0.23, 0.028, signX, signGroundY + 0.20, signZ, 0, 0.028, 0);

  // 7. Front lawn shrubs flanking the signboard & along foundation wall (as seen in Street View)
  for (const [sx, sz, r] of [
    [-80.85, 21.48, 0.085],
    [-80.02, 21.46, 0.085],
    [-79.45, 21.45, 0.075],
    [-83.85, 21.65, 0.09],
    [-83.15, 21.62, 0.08]
  ]) {
    foliage.addShrub(sx, getElevation(sx, sz), sz, r);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xe5dcc8, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xdad2c2, roughness: 0.84, flatShading: true }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x7c6d61, roughness: 0.78, metalness: 0.15, flatShading: true }),
    roofPorch: new THREE.MeshStandardMaterial({ color: 0x7a5446, roughness: 0.78, metalness: 0.15, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x2a2022, roughness: 0.8, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1c2b36, roughness: 0.35, metalness: 0.22, flatShading: true }),
    pipeGray: new THREE.MeshStandardMaterial({ color: 0xb6b2a8, roughness: 0.78, flatShading: true }),
    fenceMetal: new THREE.MeshStandardMaterial({ color: 0xa4aab0, roughness: 0.65, metalness: 0.3, flatShading: true }),
    signBoard: new THREE.MeshStandardMaterial({ color: 0x221116, roughness: 0.75, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'vet-hospital', mats);
  const shrubMesh = foliage.buildMesh();
  if (shrubMesh) group.add(shrubMesh);

  // Crisp 3D signboard text facing the North service road
  const signFace = makeFacadeSign('VETERINARY TEACHING HOSPITAL', {
    w: 0.54,
    h: 0.21,
    bgColor: '#221116',
    textColor: '#f8f5ef',
    subtitle: 'DILIMAN STATION · UP CVM',
    dividerColor: '#b9975b',
    fontScale: 0.88
  });
  if (signFace) {
    signFace.position.set(signX, signGroundY + 0.20, signZ - 0.016);
    signFace.rotation.y = signYaw;
    group.add(signFace);
  }

  optimizeStaticGroup(group);
  return group;
}
