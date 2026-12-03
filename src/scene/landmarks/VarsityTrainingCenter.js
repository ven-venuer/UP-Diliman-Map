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

function makeArcBandGeo(rInner, rOuter, height, startAng, endAng, segs = 14) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = startAng + ((endAng - startAng) * i) / segs;
    const x = Math.cos(a) * rOuter;
    const y = Math.sin(a) * rOuter;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startAng + ((endAng - startAng) * i) / segs;
    shape.lineTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height * 0.5, 0);
  return geo;
}

function addTwoStoryWindowBay(parts, cx, cz, nx, nz, rotY, floorY, bayW, mullions = 3) {
  const bands = [
    [floorY + 0.11, floorY + 0.27],
    [floorY + 0.43, floorY + 0.61]
  ];
  const tx = -nz;
  const tz = nx;
  for (const [yBot, yTop] of bands) {
    const h = yTop - yBot;
    const cy = (yBot + yTop) * 0.5;
    parts.addBox('frameDark', bayW, h, 0.04, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
    parts.addBox('glassDark', bayW - 0.032, h - 0.032, 0.044, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
    for (let i = 1; i < mullions; i++) {
      const off = ((i / mullions) - 0.5) * (bayW - 0.036);
      parts.addBox('frameLight', 0.016, h - 0.02, 0.048, cx + tx * off + nx * 0.015, cy, cz + tz * off + nz * 0.015, 0, rotY, 0);
    }
  }
}

/**
 * Bespoke 1:1 low-poly model of UP Diliman Varsity Training Center (osm-rel-12333468).
 * Modeled from Street View references along Magsaysay Ave. & Emilio Jacinto St.:
 * - 2-story white concrete courtyard building on exact 8-vertex OSM outer + 1-hole footprint
 * - Thick UP Maroon top parapet/fascia and maroon vertical bay pilasters
 * - Signature South semi-circular 2-story entrance portico on Magsaysay Ave. with 4 maroon piers,
 *   curved maroon canopy & mid-level beam, curved 2-story glass curtain wall, and facade sign
 * - Raised central roof monitor over the south training hall & circular SE forecourt planter ring
 */
export function buildVarsityTrainingCenter(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.55;
  const floorY = maxY + 0.03;
  const wallH = 0.72;
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth, 2-story white concrete core, UP Maroon parapet, and dark slate roof
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallWhite', makeExtrudedRingGeo(outer, holes, floorY, topY));
  parts.add('maroon', makeExtrudedRingGeo(offsetRing(outer, 0.032), holes, topY - 0.02, topY + 0.12));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, topY + 0.08, topY + 0.115));

  // Raised central roof monitor / clerestory above south training hall
  const monCx = -73.85;
  const monCz = -43.82;
  parts.addBox('wallWhite', 2.35, 0.09, 0.96, monCx, topY + 0.155, monCz);
  parts.addBox('maroon', 2.42, 0.045, 1.02, monCx, topY + 0.21, monCz);
  parts.addBox('roofSlate', 2.34, 0.025, 0.94, monCx, topY + 0.235, monCz);

  let signSpec = null;

  // 2. Exterior facades
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const tx = dx / len;
    const tz = dz / len;
    const rotY = -Math.atan2(dz, dx);

    const isSouthMain = nz > 0.7 && len > 3.5;

    if (isSouthMain) {
      // Main South facade facing Magsaysay Ave.: curved 2-story entrance portico at t = 0.36
      const pt = 0.36;
      const pcx = ax + dx * pt;
      const pcz = az + dz * pt;
      const portR = 0.66;
      const baseAngle = Math.atan2(nz, nx);
      const startA = baseAngle - Math.PI * 0.52;
      const endA = baseAngle + Math.PI * 0.52;

      // Grounded semi-circular entry plinth & approach apron
      const apronGeo = makeArcBandGeo(0.02, portR + 0.14, floorY - subBotY, startA, endA, 14);
      apronGeo.translate(pcx, (subBotY + floorY) * 0.5, pcz);
      parts.add('plinth', apronGeo);

      const walkCx = pcx + nx * (portR + 0.42);
      const walkCz = pcz + nz * (portR + 0.42);
      const walkDem = getElevation(walkCx, walkCz);
      parts.addGroundedBox('plinth', 0.85, walkDem - 0.15, floorY - 0.01, 0.72, walkCx, walkCz, rotY);

      // Curved maroon top canopy & mid-level 2nd-floor spandrel beam
      const canopyGeo = makeArcBandGeo(portR - 0.14, portR + 0.04, 0.15, startA, endA, 16);
      canopyGeo.translate(pcx, topY + 0.045, pcz);
      parts.add('maroon', canopyGeo);

      const soffitGeo = makeArcBandGeo(portR - 0.13, portR + 0.02, 0.025, startA, endA, 16);
      soffitGeo.translate(pcx, topY - 0.035, pcz);
      parts.add('wallWhite', soffitGeo);

      const midBeamGeo = makeArcBandGeo(portR - 0.08, portR + 0.02, 0.08, startA, endA, 16);
      midBeamGeo.translate(pcx, floorY + 0.365, pcz);
      parts.add('maroon', midBeamGeo);

      // 4 square maroon piers supporting the curved portico
      for (const frac of [0.16, 0.39, 0.61, 0.84]) {
        const a = startA + (endA - startA) * frac;
        const px = pcx + Math.cos(a) * (portR - 0.03);
        const pz = pcz + Math.sin(a) * (portR - 0.03);
        parts.addBox('maroon', 0.075, wallH + 0.04, 0.075, px, floorY + wallH * 0.5, pz, 0, -a, 0);
      }

      // Recessed curved 2-story glass curtain wall + vertical mullions + double doors
      const glassR = portR - 0.21;
      const glassGeo = makeArcBandGeo(glassR - 0.025, glassR, wallH - 0.06, startA + 0.08, endA - 0.08, 12);
      glassGeo.translate(pcx, floorY + (wallH - 0.04) * 0.5, pcz);
      parts.add('glassDark', glassGeo);

      for (let m = 0; m <= 8; m++) {
        const a = startA + 0.1 + ((endA - startA - 0.2) * m) / 8;
        const mx = pcx + Math.cos(a) * glassR;
        const mz = pcz + Math.sin(a) * glassR;
        parts.addBox('frameLight', 0.018, wallH - 0.06, 0.035, mx, floorY + (wallH - 0.04) * 0.5, mz, 0, -a, 0);
      }
      const transomGeo = makeArcBandGeo(glassR - 0.02, glassR + 0.015, 0.024, startA + 0.08, endA - 0.08, 12);
      transomGeo.translate(pcx, floorY + 0.36, pcz);
      parts.add('frameLight', transomGeo);

      // Sign board centered on the curved mid-level beam
      signSpec = {
        x: pcx + nx * (portR + 0.032),
        y: floorY + 0.365,
        z: pcz + nz * (portR + 0.032),
        rotY,
        w: 0.44,
        h: 0.095
      };

      // West flank bays (t: 0.03..0.18) and East flank bays (t: 0.55..0.97)
      const flankSegments = [
        [0.02, 0.18, 1],
        [0.54, 0.98, 5]
      ];
      for (const [t0, t1, count] of flankSegments) {
        const segLen = (t1 - t0) * len;
        const bayW = segLen / count;
        for (let bIdx = 0; bIdx <= count; bIdx++) {
          const t = t0 + ((t1 - t0) * bIdx) / count;
          parts.addBox('maroon', 0.065, wallH + 0.02, 0.065, ax + dx * t + nx * 0.02, floorY + wallH * 0.5, az + dz * t + nz * 0.02, 0, rotY, 0);
          if (bIdx < count) {
            const mt = t0 + ((t1 - t0) * (bIdx + 0.5)) / count;
            addTwoStoryWindowBay(parts, ax + dx * mt, az + dz * mt, nx, nz, rotY, floorY, bayW * 0.78, 3);
          }
        }
      }
    } else {
      // Other exterior walls: maroon vertical pilasters & 2-story ribbon windows on long walls
      const bays = Math.max(1, Math.round(len / 0.78));
      const bayW = len / bays;
      for (let bIdx = 0; bIdx <= bays; bIdx++) {
        const t = bIdx / bays;
        parts.addBox('maroon', 0.06, wallH + 0.02, 0.06, ax + dx * t + nx * 0.018, floorY + wallH * 0.5, az + dz * t + nz * 0.018, 0, rotY, 0);
        if (bIdx < bays && len > 1.2) {
          const mt = (bIdx + 0.5) / bays;
          addTwoStoryWindowBay(parts, ax + dx * mt, az + dz * mt, nx, nz, rotY, floorY, bayW * 0.72, 2);
        }
      }
    }

    // Suppress unused variable lint if any
    void tx;
    void tz;
  }

  // 3. Inner courtyard windows
  for (const hole of holes) {
    for (let i = 0; i < hole.length; i++) {
      const [ax, az] = hole[i];
      const [bx, bz] = hole[(i + 1) % hole.length];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) continue;
      // Hole is CCW in cleanRingCCW, so inward normal into courtyard is (-dz/len, dx/len)
      const nx = -dz / len;
      const nz = dx / len;
      const rotY = -Math.atan2(dz, dx);
      const bays = Math.max(2, Math.round(len / 0.85));
      const bayW = len / bays;
      for (let bIdx = 0; bIdx < bays; bIdx++) {
        const mt = (bIdx + 0.5) / bays;
        addTwoStoryWindowBay(parts, ax + dx * mt, az + dz * mt, nx, nz, rotY, floorY, bayW * 0.68, 2);
      }
    }
  }

  // 4. SE circular white-painted concrete planter ring visible in Magsaysay Ave. Street View
  const planX = -71.95;
  const planZ = -42.18;
  const planDem = getElevation(planX, planZ);
  const ringGeo = makeArcBandGeo(0.28, 0.34, 0.09, 0, Math.PI * 2, 16);
  ringGeo.translate(planX, planDem + 0.04, planZ);
  parts.add('wallWhite', ringGeo);
  parts.addCylinder('soilDark', 0.28, 0.28, 0.06, 14, planX, planDem + 0.03, planZ);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9, flatShading: true }),
    wallWhite: new THREE.MeshStandardMaterial({ color: 0xebe9e3, roughness: 0.84, flatShading: true }),
    maroon: new THREE.MeshStandardMaterial({ color: 0x7b2430, roughness: 0.78, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.88, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.75, flatShading: true }),
    frameLight: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.6, metalness: 0.2, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1a2d3a, roughness: 0.32, metalness: 0.22, flatShading: true }),
    soilDark: new THREE.MeshStandardMaterial({ color: 0x4b3d30, roughness: 0.95, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'varsity-training-center', mats);

  if (signSpec) {
    const sign = makeFacadeSign('UP DILIMAN', signSpec.w, signSpec.h, {
      subtitle: 'VARSITY TRAINING CENTER',
      bgColor: '#f2efe9',
      color: '#7b2430',
      borderColor: '#7b2430',
      dividerColor: '#7b2430',
      fontWeight: '700'
    });
    sign.position.set(signSpec.x, signSpec.y, signSpec.z);
    sign.rotation.y = signSpec.rotY;
    group.add(sign);
  }

  optimizeStaticGroup(group);
  return group;
}
