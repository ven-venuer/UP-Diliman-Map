import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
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
    const d1x = cx - px;
    const d1z = cz - pz;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx;
    const d2z = nz - cz;
    const l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = d1z / l1;
    const n1z = -d1x / l1;
    const n2x = d2z / l2;
    const n2z = -d2x / l2;
    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const dot = Math.max(0.45, bx * n1x + bz * n1z);
    const scale = dist / dot;
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function addSlitWindow(parts, cx, cz, nx, nz, rotY, yBot, yTop, w = 0.068) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', w + 0.022, h + 0.022, 0.036, cx + nx * 0.004, cy, cz + nz * 0.004, 0, rotY, 0);
  parts.addBox('glassDark', w, h, 0.04, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('concreteMid', w + 0.034, 0.018, 0.056, cx + nx * 0.018, yBot - 0.009, cz + nz * 0.018, 0, rotY, 0);
  parts.addBox('concreteMid', w + 0.034, 0.018, 0.056, cx + nx * 0.018, yTop + 0.009, cz + nz * 0.018, 0, rotY, 0);
}

function addNorthEntranceStairs(parts, midX, midZ, nx, nz, tx, tz, rotY, podiumY, subBotY) {
  const stairW = 0.94;
  const runLen = 0.54;
  const courtX = midX + nx * (runLen + 0.28);
  const courtZ = midZ + nz * (runLen + 0.28);
  const courtY = Math.min(podiumY - 0.11, getElevation(courtX, courtZ) + 0.012);

  // Paved front entry court grounded to subBotY
  parts.addGroundedBox('paverCourt', stairW + 0.72, subBotY, courtY, 0.78, courtX, courtZ, rotY);

  // 6 wide concrete steps rising from front court to podiumY
  const steps = 6;
  for (let s = 0; s < steps; s++) {
    const frac = (s + 0.5) / steps;
    const stepTop = courtY + ((podiumY - courtY) * (s + 1)) / steps;
    const dist = runLen * (1 - frac);
    const sx = midX + nx * dist;
    const sz = midZ + nz * dist;
    parts.addGroundedBox('concreteMid', stairW, subBotY, stepTop, runLen / steps + 0.02, sx, sz, rotY);
  }

  // Flared concrete cheek walls / balustrades flanking the grand staircase
  for (const side of [-1, 1]) {
    const wx = midX + tx * (side * (stairW * 0.5 + 0.04)) + nx * (runLen * 0.48);
    const wz = midZ + tz * (side * (stairW * 0.5 + 0.04)) + nz * (runLen * 0.48);
    parts.addGroundedBox('concreteDark', 0.065, subBotY, podiumY + 0.09, runLen + 0.12, wx, wz, rotY);
    // Low sloped/stepped front cheek cap
    const fx = midX + tx * (side * (stairW * 0.5 + 0.04)) + nx * (runLen + 0.06);
    const fz = midZ + tz * (side * (stairW * 0.5 + 0.04)) + nz * (runLen + 0.06);
    parts.addGroundedBox('concreteMid', 0.072, subBotY, courtY + 0.11, 0.14, fx, fz, rotY);
  }
}

/**
 * Bespoke 1:1 low-poly model of Romulo Hall (osm-way-30605391, UP Diliman).
 * Designed by National Artist Juan Nakpil in brutalist Neo-Vernacular Modernism:
 * - Cruciform 2D OSM footprint with recessed ground-floor portico & perimeter columns
 * - Grand North entrance staircase with flared concrete cheek walls facing Magsaysay Ave
 * - Heavy cantilevered weathered-concrete upper volume with vertical slit windows & "ROMULO HALL" sign
 * - Vertical ribbed concrete fins & upper clerestory glass ribbon on projecting East/West wings
 * - Steep truncated pyramidal concrete/slate roof rising above the central parapet
 */
export function buildRomuloHall(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const podiumY = maxY + 0.04;
  const gfH = 0.40;
  const upperBotY = podiumY + gfH;
  const upperH = 0.52;
  const upperTopY = upperBotY + upperH;

  const parts = new PartCollector();

  // 1. Grounded podium & recessed ground-floor core (creates deep cantilevered overhang)
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, podiumY));
  const gfInner = offsetRing(outer, -0.22);
  parts.add('concreteDark', makeExtrudedRingGeo(gfInner, holes, podiumY, upperBotY));

  // 2. Cantilevered upper brutalist volume on exact 2D OSM footprint
  const soffitRing = offsetRing(outer, -0.01);
  parts.add('soffitDark', makeExtrudedRingGeo(soffitRing, holes, upperBotY - 0.012, upperBotY + 0.012));
  parts.add('concreteDark', makeExtrudedRingGeo(outer, holes, upperBotY + 0.012, upperTopY));

  // Parapet coping rim around upper roof edge
  const parapetOuter = offsetRing(outer, 0.025);
  parts.add('concreteMid', makeExtrudedRingGeo(parapetOuter, holes, upperTopY, upperTopY + 0.045));

  // 3. Steep Neo-Vernacular pyramidal roof over the central hall
  const roofBaseY = upperTopY + 0.045;
  parts.addBox('soffitDark', 2.48, 0.04, 2.86, building.cx, roofBaseY + 0.02, building.cz);
  const pyrGeo = new THREE.ConeGeometry(1.72, 0.36, 4);
  pyrGeo.rotateY(Math.PI / 4);
  pyrGeo.scale(1.02, 1.0, 1.18);
  pyrGeo.translate(building.cx, roofBaseY + 0.22, building.cz);
  parts.add('roofSlate', pyrGeo);
  parts.addBox('concreteMid', 0.24, 0.04, 0.28, building.cx, roofBaseY + 0.39, building.cz);

  // 4. Facade details, colonnade piers, slit windows, ribbed wings & grand North stairs
  let signPlacement = null;

  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    const slitBot = upperBotY + 0.14;
    const slitTop = upperTopY - 0.10;

    if (len > 2.4 && nz < -0.7) {
      // North facade facing Magsaysay Avenue (main entrance)
      addNorthEntranceStairs(parts, midX, midZ, nx, nz, tx, tz, rotY, podiumY, subBotY);

      // Recessed narra/molave double doors in central ground-floor portico
      const doorCx = midX - nx * 0.20;
      const doorCz = midZ - nz * 0.20;
      parts.addBox('frameDark', 0.34, 0.33, 0.04, doorCx, podiumY + 0.165, doorCz, 0, rotY, 0);
      parts.addBox('doorWood', 0.28, 0.30, 0.045, doorCx + nx * 0.005, podiumY + 0.15, doorCz + nz * 0.005, 0, rotY, 0);

      // Heavy brutalist concrete columns supporting the cantilevered upper box
      for (const t of [0.06, 0.28, 0.72, 0.94]) {
        const px = ax + dx * t - nx * 0.06;
        const pz = az + dz * t - nz * 0.06;
        parts.addGroundedBox('concreteDark', 0.075, podiumY, upperBotY + 0.01, 0.075, px, pz, rotY);
      }

      // Paired vertical slit windows on the cantilevered upper facade
      for (const t of [0.14, 0.34, 0.40, 0.60, 0.66, 0.84, 0.90]) {
        addSlitWindow(parts, ax + dx * t, az + dz * t, nx, nz, rotY, slitBot, slitTop, 0.062);
      }

      signPlacement = {
        x: midX + nx * 0.022,
        y: upperBotY + 0.075,
        z: midZ + nz * 0.022,
        faceYaw: Math.atan2(nx, nz)
      };
    } else if (len > 2.4 && nz > 0.7) {
      // South facade (rear)
      for (const t of [0.08, 0.32, 0.68, 0.92]) {
        const px = ax + dx * t - nx * 0.06;
        const pz = az + dz * t - nz * 0.06;
        parts.addGroundedBox('concreteDark', 0.075, podiumY, upperBotY + 0.01, 0.075, px, pz, rotY);
      }
      for (const t of [0.16, 0.24, 0.44, 0.56, 0.76, 0.84]) {
        addSlitWindow(parts, ax + dx * t, az + dz * t, nx, nz, rotY, slitBot, slitTop, 0.065);
      }
    } else if (len > 1.2 && Math.abs(nx) > 0.7) {
      // West & East projecting wing faces: vertical ribbed brutalist concrete + upper clerestory ribbon
      const ribCount = Math.max(4, Math.floor(len / 0.12));
      for (let r = 1; r < ribCount; r++) {
        const t = r / ribCount;
        const rx = ax + dx * t + nx * 0.012;
        const rz = az + dz * t + nz * 0.012;
        parts.addGroundedBox('concreteMid', 0.024, upperBotY + 0.02, upperTopY - 0.12, 0.026, rx, rz, rotY);
      }
      // Upper horizontal clerestory glass ribbon
      parts.addBox('frameDark', len - 0.14, 0.095, 0.036, midX + nx * 0.006, upperTopY - 0.065, midZ + nz * 0.006, 0, rotY, 0);
      parts.addBox('glassDark', len - 0.18, 0.075, 0.04, midX + nx * 0.01, upperTopY - 0.065, midZ + nz * 0.01, 0, rotY, 0);
      // Ground-floor corner piers under wing cantilever
      for (const t of [0.08, 0.92]) {
        parts.addGroundedBox('concreteDark', 0.07, podiumY, upperBotY + 0.01, 0.07, ax + dx * t - nx * 0.06, az + dz * t - nz * 0.06, rotY);
      }
    } else if (len > 0.7) {
      // Side walls flanking the projecting wings
      addSlitWindow(parts, midX, midZ, nx, nz, rotY, slitBot, slitTop, 0.065);
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x4d4a45, roughness: 0.92, flatShading: true }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x595650, roughness: 0.9, flatShading: true }),
    concreteMid: new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.88, flatShading: true }),
    soffitDark: new THREE.MeshStandardMaterial({ color: 0x262523, roughness: 0.95, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x636058, roughness: 0.88, flatShading: true }),
    paverCourt: new THREE.MeshStandardMaterial({ color: 0x7d776d, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x232629, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1b2833, roughness: 0.38, metalness: 0.2, flatShading: true }),
    doorWood: new THREE.MeshStandardMaterial({ color: 0x4a2e1f, roughness: 0.8, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'romulo-hall', mats);

  if (signPlacement) {
    const signMesh = makeFacadeSign('ROMULO HALL', 0.82, 0.14, {
      color: '#e8e2d5',
      bgColor: null,
      weight: '700',
      fontScale: 0.95
    });
    signMesh.position.set(signPlacement.x, signPlacement.y, signPlacement.z);
    signMesh.rotation.y = signPlacement.faceYaw;
    group.add(signMesh);
  }

  optimizeStaticGroup(group);
  return group;
}
