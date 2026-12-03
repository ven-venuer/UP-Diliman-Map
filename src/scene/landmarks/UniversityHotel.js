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

function addLowPitchedWingRoof(parts, minX, maxX, minZ, maxZ, baseY, peakH) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  // Two-tier stepped low-slope roof plates + central ridge cap for clean flat-shaded low-poly look
  parts.addBox('roofSlate', w, 0.055, d, cx, baseY + 0.028, cz);
  parts.addBox('roofSlate', w * 0.84, 0.055, d * 0.68, cx, baseY + 0.082, cz);
  parts.addBox('roofSlate', w * 0.66, peakH - 0.11, d * 0.34, cx, baseY + 0.11 + (peakH - 0.11) * 0.5, cz);
}

/**
 * Bespoke 1:1 low-poly model of UP Diliman University Hotel (osm-way-80346519).
 * Modeled from Street View references along the South service driveway, Gomburza St., and Mabini St.:
 * - 3-story stepped-bar modernist massing on exact 11-vertex OSM footprint
 * - Continuous bold white concrete horizontal spandrel bands & overhanging roof eaves
 * - Recessed dark-bronze ribbon glazing with regular vertical mullions along N & S facades
 * - Dark stone/brick windowless end walls with vertical concrete fins & stepped West parapet
 * - Projecting South porte-cochere entrance canopy with "UNIVERSITY HOTEL" signage
 */
export function buildUniversityHotel(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const stories = 3;
  const floorH = 0.34;
  const wallH = stories * floorH; // ~1.02 units (~10.2m for 3 stories)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth & main 3-story structural core on exact OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.04));
  parts.add('wallWhite', makeExtrudedRingGeo(outer, holes, floorY + 0.02, topY - 0.02));

  // 2. Overhanging white roof fascia, dark eave soffit, and stepped low-slope slate roofs
  const eaveOuter = offsetRing(outer, 0.085);
  const soffitOuter = offsetRing(outer, 0.075);
  parts.add('eaveDark', makeExtrudedRingGeo(soffitOuter, holes, topY - 0.045, topY - 0.005));
  parts.add('wallWhite', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.005, topY + 0.075));

  // Wing roofs matching the offset-bar OSM footprint (West wing & East wing)
  addLowPitchedWingRoof(parts, 44.40, 48.42, -79.76, -77.88, topY + 0.075, 0.16);
  addLowPitchedWingRoof(parts, 46.84, 50.84, -80.82, -78.84, topY + 0.075, 0.16);

  // Subtle rooftop stairwell/mechanical bulkheads
  parts.addBox('stoneDark', 0.55, 0.16, 0.50, 44.75, topY + 0.18, -78.85);
  parts.addBox('stoneDark', 0.55, 0.16, 0.50, 50.45, topY + 0.18, -79.85);

  // 3. Edge-by-edge architectural detailing
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.22) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    if (Math.abs(nz) > 0.7 && len > 1.5) {
      // Long North / South ribbon-window facades
      // Ground-floor planter/base ledge
      parts.addBox('plinth', len + 0.04, 0.08, 0.08, midX + nx * 0.03, floorY + 0.04, midZ + nz * 0.03, 0, rotY, 0);

      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * floorH;
        const winH = fl === 0 ? 0.21 : 0.19;
        const winY = sy + (fl === 0 ? 0.19 : 0.21);

        // Recessed dark-bronze ribbon glazing
        parts.addBox('glassDark', len - 0.14, winH, 0.025, midX + nx * 0.012, winY, midZ + nz * 0.012, 0, rotY, 0);

        // Vertical dark mullions every ~0.36 units
        const bays = Math.max(3, Math.round((len - 0.16) / 0.36));
        for (let bIdx = 0; bIdx <= bays; bIdx++) {
          const mt = 0.04 + (0.92 * bIdx) / bays;
          const mx = ax + dx * mt + nx * 0.018;
          const mz = az + dz * mt + nz * 0.018;
          parts.addBox('frameDark', 0.024, winH + 0.01, 0.036, mx, winY, mz, 0, rotY, 0);
        }

        // Bold protruding white concrete horizontal spandrel bands above 1st & 2nd floors
        if (fl < stories - 1) {
          const spandrelY = sy + floorH - 0.01;
          parts.addBox('wallWhite', len + 0.08, 0.105, 0.09, midX + nx * 0.035, spandrelY, midZ + nz * 0.035, 0, rotY, 0);
          parts.addBox('eaveDark', len + 0.06, 0.025, 0.06, midX + nx * 0.025, spandrelY - 0.062, midZ + nz * 0.025, 0, rotY, 0);
        }
      }
    } else if (Math.abs(nx) > 0.7 && len > 0.65) {
      // East / West dark stone/brick end walls & stepped wing walls
      const isWestEnd = nx < -0.7 && midX < 45.0;
      const wallTop = isWestEnd ? topY + 0.13 : topY;
      parts.addBox('stoneDark', len + 0.04, wallTop - floorY, 0.055, midX + nx * 0.022, (floorY + wallTop) * 0.5, midZ + nz * 0.022, 0, rotY, 0);

      // Vertical stone/concrete buttress fins
      const finCount = len > 1.5 ? 3 : 2;
      for (let f = 0; f < finCount; f++) {
        const ft = (f + 0.5) / finCount;
        const fx = ax + dx * ft + nx * 0.05;
        const fz = az + dz * ft + nz * 0.05;
        parts.addBox('stoneDark', 0.09, wallTop - floorY + 0.02, 0.06, fx, (floorY + wallTop) * 0.5, fz, 0, rotY, 0);
      }

      // Vertical stairwell louver slits on East & inner step walls
      if (!isWestEnd && len > 0.85) {
        for (let fl = 0; fl < stories; fl++) {
          const ly = floorY + fl * floorH + 0.18;
          parts.addBox('frameDark', 0.24, 0.14, 0.03, midX + nx * 0.042, ly, midZ + nz * 0.042, 0, rotY, 0);
        }
      }
    }
  }

  // 4. Main Entrance Porte-Cochere / Canopy on South facade (West wing, x ~ 47.35..48.45, z = -77.81)
  const canopyCx = 47.88;
  const canopyZ = -77.81;
  const canopyW = 1.18;
  const canopyD = 0.52;
  const canopyMidZ = canopyZ + canopyD * 0.5;
  const apronDem = getElevation(canopyCx, canopyMidZ + 0.12);
  const apronY = Math.max(apronDem + 0.02, floorY - 0.03);

  // Grounded entrance concrete apron & step
  parts.addGroundedBox('plinth', canopyW + 0.24, subBotY, apronY, canopyD + 0.24, canopyCx, canopyMidZ + 0.04);
  parts.addBox('wallWhite', canopyW + 0.10, 0.025, canopyD + 0.10, canopyCx, apronY + 0.012, canopyMidZ + 0.02);

  // Canopy slab aligned with 2nd floor spandrel band + dark soffit
  const canopyY = floorY + floorH;
  parts.addBox('eaveDark', canopyW - 0.04, 0.028, canopyD - 0.02, canopyCx, canopyY - 0.058, canopyMidZ);
  parts.addBox('wallWhite', canopyW, 0.095, canopyD, canopyCx, canopyY, canopyMidZ);

  // Canopy support columns
  const colH = canopyY - 0.04 - apronY;
  for (const sx of [-canopyW * 0.42, canopyW * 0.42]) {
    parts.addBox('wallWhite', 0.065, colH, 0.065, canopyCx + sx, apronY + colH * 0.5, canopyZ + canopyD - 0.07);
  }

  // Recessed glass lobby entrance doors under canopy
  parts.addBox('frameDark', 0.62, 0.28, 0.04, canopyCx, floorY + 0.14, canopyZ + 0.02);
  parts.addBox('glassDark', 0.56, 0.25, 0.045, canopyCx, floorY + 0.14, canopyZ + 0.025);

  // 5. Recessed East-wing ground-floor covered walkway canopy (visible right of main canopy in SV 04)
  const ewCx = 49.70;
  const ewZ = -78.775;
  const ewW = 1.85;
  const ewD = 0.34;
  const ewDem = getElevation(ewCx, ewZ + ewD);
  const ewApronY = Math.max(ewDem + 0.02, floorY - 0.03);
  parts.addGroundedBox('plinth', ewW, subBotY, ewApronY, ewD + 0.08, ewCx, ewZ + ewD * 0.5);
  parts.addBox('wallWhite', ewW, 0.045, ewD, ewCx, floorY + 0.29, ewZ + ewD * 0.5);
  for (const px of [ewCx - 0.78, ewCx, ewCx + 0.78]) {
    const pH = floorY + 0.27 - ewApronY;
    parts.addBox('frameDark', 0.032, pH, 0.032, px, ewApronY + pH * 0.5, ewZ + ewD - 0.04);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x736c63, roughness: 0.9, flatShading: true }),
    wallWhite: new THREE.MeshStandardMaterial({ color: 0xefebe2, roughness: 0.84, flatShading: true }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x453b35, roughness: 0.9, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x474e55, roughness: 0.86, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x29211c, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d2b36, roughness: 0.32, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'osm-way-80346519', mats);

  // "UNIVERSITY HOTEL" sign on the South face of the main entrance canopy
  const signMesh = makeFacadeSign('UNIVERSITY HOTEL', 0.98, 0.13, {
    color: '#38291d',
    fontWeight: '700',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif'
  });
  signMesh.position.set(canopyCx, canopyY + 0.002, canopyZ + canopyD + 0.006);
  group.add(signMesh);

  optimizeStaticGroup(group);
  return group;
}
