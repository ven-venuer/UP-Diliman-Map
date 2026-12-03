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
    bx /= bl;
    bz /= bl;
    const scale = dist / Math.max(0.45, bx * n1x + bz * n1z);
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

function makeHippedRoofGeo(xMin, xMax, zMin, zMax, baseY, peakY, overhang = 0.09) {
  const x0 = xMin - overhang;
  const x1 = xMax + overhang;
  const z0 = zMin - overhang;
  const z1 = zMax + overhang;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;

  let rx0, rx1, rz0, rz1;
  if (d >= w) {
    const inset = Math.min(w * 0.45, d * 0.25);
    rx0 = cx;
    rx1 = cx;
    rz0 = z0 + inset;
    rz1 = z1 - inset;
  } else {
    const inset = Math.min(d * 0.45, w * 0.25);
    rx0 = x0 + inset;
    rx1 = x1 - inset;
    rz0 = cz;
    rz1 = cz;
  }

  const pts = [
    x0, baseY, z0,  x1, baseY, z0,  rx1, peakY, rz0,
    x0, baseY, z0,  rx1, peakY, rz0, rx0, peakY, rz0,
    x1, baseY, z0,  x1, baseY, z1,  rx1, peakY, rz1,
    x1, baseY, z0,  rx1, peakY, rz1, rx1, peakY, rz0,
    x1, baseY, z1,  x0, baseY, z1,  rx0, peakY, rz1,
    x1, baseY, z1,  rx0, peakY, rz1, rx1, peakY, rz1,
    x0, baseY, z1,  x0, baseY, z0,  rx0, peakY, rz0,
    x0, baseY, z1,  rx0, peakY, rz0, rx0, peakY, rz1
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.computeVertexNormals();
  return geo;
}

function addLouverWindowBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, hasEyebrow = false) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const winW = Math.max(0.14, bayW - 0.07);

  parts.addBox('frameDark', winW, h, 0.024, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', winW - 0.022, h - 0.022, 0.028, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);

  // Horizontal jalousie/louver slats
  for (const frac of [0.28, 0.52, 0.76]) {
    parts.addBox('frameDark', winW - 0.02, 0.011, 0.032, cx + nx * 0.015, yBot + h * frac, cz + nz * 0.015, 0, rotY, 0);
  }
  // Center vertical mullion
  parts.addBox('frameDark', 0.014, h - 0.016, 0.032, cx + nx * 0.015, cy, cz + nz * 0.015, 0, rotY, 0);

  // Sill & optional 2F concrete eyebrow sun-shade
  parts.addBox('pilasterTan', winW + 0.02, 0.018, 0.042, cx + nx * 0.02, yBot - 0.008, cz + nz * 0.02, 0, rotY, 0);
  if (hasEyebrow) {
    parts.addBox('pilasterTan', winW + 0.04, 0.022, 0.075, cx + nx * 0.036, yTop + 0.012, cz + nz * 0.036, 0, rotY, 0);
  }
}

function addSampaguitaFacadeEdge(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, opts = {}) {
  const bayCount = Math.max(1, Math.round(len / 0.48));
  const bayW = len / bayCount;
  const tx = dx / len;
  const tz = dz / len;
  const { isNorthFront = false, isWestLink = false } = opts;

  for (let fl = 0; fl < stories; fl++) {
    const fy = floorY + fl * floorH;
    const winBot = fy + 0.115;
    const winTop = fy + floorH - 0.038;

    for (let j = 0; j < bayCount; j++) {
      const t = (j + 0.5) / bayCount;
      const bx = ax + dx * t;
      const bz = az + dz * t;

      // North Wing East-end bay (j === bayCount - 1) is the main entrance
      if (isNorthFront && fl === 0 && j === bayCount - 1) {
        parts.addBox('frameDark', 0.24, 0.25, 0.026, bx + nx * 0.01, fy + 0.125, bz + nz * 0.01, 0, rotY, 0);
        parts.addBox('doorWood', 0.20, 0.23, 0.03, bx + nx * 0.014, fy + 0.115, bz + nz * 0.014, 0, rotY, 0);
        parts.addBox('frameDark', 0.014, 0.23, 0.034, bx + nx * 0.017, fy + 0.115, bz + nz * 0.017, 0, rotY, 0);
      } else if (isWestLink && fl === 0 && j >= bayCount - 2) {
        // Ground-floor recessed doorway under the West link porch
        if (j === bayCount - 1) {
          parts.addBox('frameDark', 0.20, 0.23, 0.026, bx + nx * 0.01, fy + 0.115, bz + nz * 0.01, 0, rotY, 0);
          parts.addBox('doorWood', 0.17, 0.21, 0.03, bx + nx * 0.014, fy + 0.105, bz + nz * 0.014, 0, rotY, 0);
        } else {
          addLouverWindowBay(parts, bx, bz, nx, nz, rotY, winBot, winTop, bayW, false);
        }
      } else {
        addLouverWindowBay(parts, bx, bz, nx, nz, rotY, winBot, winTop, bayW, fl === 1);
      }

      // Vertical concrete pilaster between bays
      if (j > 0) {
        const px = ax + dx * (j / bayCount);
        const pz = az + dz * (j / bayCount);
        parts.addBox('pilasterTan', 0.044, floorH, 0.048, px + nx * 0.02, fy + floorH * 0.5, pz + nz * 0.02, 0, rotY, 0);
      }
    }

    // End corner pilasters
    for (const endT of [0.018, 0.982]) {
      parts.addBox(
        'pilasterTan',
        0.056,
        floorH,
        0.052,
        ax + tx * (len * endT) + nx * 0.02,
        fy + floorH * 0.5,
        az + tz * (len * endT) + nz * 0.02,
        0,
        rotY,
        0
      );
    }
  }

  // Horizontal mid-floor slab band & overhanging green roof fascia
  const midX = ax + dx * 0.5;
  const midZ = az + dz * 0.5;
  parts.addBox('pilasterTan', len + 0.04, 0.052, 0.058, midX + nx * 0.024, floorY + floorH, midZ + nz * 0.024, 0, rotY, 0);

  const roofY = floorY + stories * floorH;
  parts.addBox('roofGreen', len + 0.16, 0.058, 0.14, midX + nx * 0.058, roofY + 0.015, midZ + nz * 0.058, 0, rotY, 0);
  parts.addBox('eaveDark', len + 0.14, 0.022, 0.12, midX + nx * 0.05, roofY - 0.02, midZ + nz * 0.05, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of Sampaguita Residence Hall (osm-way-40671358).
 * - Preserves exact 10-vertex OSM footprint along Quirino Ave & service driveway
 * - 2-story cream-and-tan concrete dormitory wings with horizontal jalousie windows,
 *   vertical pilasters, 2F concrete eyebrow ledges, and dark green hipped roof eaves
 * - Main North entrance at East bay of North wing with concrete steps & facade signage
 * - Grounded West link porch canopy facing the service driveway turnaround
 */
export function buildSampaguitaHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.025;
  const stories = 2;
  const floorH = 0.33;
  const wallH = stories * floorH; // 0.66 (~6.6m)
  const topY = floorY + wallH;

  const parts = new PartCollector();
  const foliage = new FoliageCollector(406713);

  // 1. Grounded plinth & main 2-story cream concrete core
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging dark-green eave trim & low-pitched hipped roofs over wings
  const eaveOuter = offsetRing(outer, 0.085);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.015, topY + 0.008));
  parts.add('roofGreen', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.008, topY + 0.048));

  // North wing hipped roof
  parts.add('roofGreen', makeHippedRoofGeo(28.68, 33.58, 18.63, 19.95, topY + 0.045, topY + 0.185, 0.08));
  // West/South wing hipped roof
  parts.add('roofGreen', makeHippedRoofGeo(24.08, 31.09, 20.69, 22.06, topY + 0.045, topY + 0.195, 0.08));
  // Connecting link hipped roof
  parts.add('roofGreen', makeHippedRoofGeo(28.68, 31.09, 19.65, 21.76, topY + 0.045, topY + 0.175, 0.06));

  // 3. Perimeter facade bays, pilasters, louvers & foundation shrub beds
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);

    const isNorthFront = len > 4.5 && nz < -0.9 && Math.abs(az - 18.63) < 0.25;
    const isWestLink = len > 1.8 && nx < -0.9 && Math.abs(ax - 28.68) < 0.25;

    addSampaguitaFacadeEdge(parts, ax, az, dx, dz, nx, nz, len, rotY, floorY, floorH, stories, {
      isNorthFront,
      isWestLink
    });

    // Low foundation hedge/shrubs along North lawn & service driveway walls
    if ((isNorthFront || (len > 4.2 && nz < -0.9)) && len > 3.0) {
      const startT = isNorthFront ? 0.04 : 0.05;
      const endT = isNorthFront ? 0.86 : 0.95;
      const off = 0.09;
      const hx0 = ax + dx * startT + nx * off;
      const hz0 = az + dz * startT + nz * off;
      const hx1 = ax + dx * endT + nx * off;
      const hz1 = az + dz * endT + nz * off;
      const hy = getElevation((hx0 + hx1) * 0.5, (hz0 + hz1) * 0.5);
      foliage.addHedgeLine(hx0, hz0, hx1, hz1, hy, 0.075, 0.08);
    }
  }

  // 4. Main North Entrance (East bay of North wing: x ~ 33.33, z = 18.63)
  const entX = 33.33;
  const entZ = 18.63;
  const entGroundY = getElevation(entX, entZ - 0.35);
  // Concrete landing & 3 approach steps
  parts.addGroundedBox('plinth', 0.44, subBotY, floorY - 0.01, 0.26, entX, entZ - 0.13, 0);
  for (let s = 0; s < 3; s++) {
    const stepTop = floorY - 0.01 - (s + 1) * ((floorY - 0.01 - entGroundY) / 3.5);
    if (stepTop > entGroundY + 0.01) {
      parts.addGroundedBox('pilasterTan', 0.40, subBotY, stepTop, 0.09, entX, entZ - 0.28 - s * 0.075, 0);
    }
  }
  // Low flanking entrance cheek walls
  for (const side of [-0.21, 0.21]) {
    parts.addGroundedBox('pilasterTan', 0.045, subBotY, floorY + 0.08, 0.28, entX + side, entZ - 0.14, 0);
  }

  // 5. West Link Covered Porch Canopy (facing service driveway at x = 28.68, z ~ 20.18)
  const porchX = 28.50;
  const porchZ = 20.22;
  const porchBotY = getElevation(porchX - 0.15, porchZ);
  parts.addGroundedBox('plinth', 0.36, subBotY, floorY - 0.01, 0.88, porchX, porchZ, 0);
  parts.addBox('roofGreen', 0.42, 0.042, 0.96, porchX - 0.02, floorY + 0.30, porchZ, 0, 0, 0);
  parts.addBox('eaveDark', 0.40, 0.016, 0.92, porchX - 0.02, floorY + 0.275, porchZ, 0, 0, 0);
  for (const pzOff of [-0.38, 0.38]) {
    parts.addBox('pilasterTan', 0.036, floorY + 0.28 - porchBotY, 0.036, 28.34, (porchBotY + floorY + 0.28) * 0.5, porchZ + pzOff, 0, 0, 0);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8b857b, roughness: 0.92, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xede4d0, roughness: 0.86, flatShading: true }),
    pilasterTan: new THREE.MeshStandardMaterial({ color: 0xdfd3be, roughness: 0.84, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x26482e, roughness: 0.78, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x1e2428, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d2b35, roughness: 0.36, metalness: 0.22, flatShading: true }),
    doorWood: new THREE.MeshStandardMaterial({ color: 0x6b442b, roughness: 0.78, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'sampaguita-hall', mats);

  const shrubMesh = foliage.buildMesh();
  if (shrubMesh) group.add(shrubMesh);

  // 6. Main North Entrance Fascia Sign ("SAMPAGUITA RESIDENCE HALL")
  const sign = makeFacadeSign('SAMPAGUITA RESIDENCE HALL', {
    w: 0.46,
    h: 0.048,
    bgColor: '#4a1f1d',
    textColor: '#f6efe4',
    fontScale: 0.88
  });
  if (sign) {
    sign.position.set(entX, floorY + floorH, entZ - 0.056);
    sign.rotation.y = Math.PI;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
