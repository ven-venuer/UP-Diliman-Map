import * as THREE from 'three';
import {
  PartCollector,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign,
  makeStylizedConcreteTex,
  makeStylizedPaverTex,
  makeStylizedWindowGridTex
} from './landmarkUtils.js';

/**
 * Builds a true 4-slope hipped roof prism over an axis-aligned rectangle.
 */
function makeHippedRoofGeo(x0, x1, z0, z1, baseY, ridgeH, overhang = 0.08) {
  const ax0 = x0 - overhang;
  const ax1 = x1 + overhang;
  const az0 = z0 - overhang;
  const az1 = z1 + overhang;
  const w = ax1 - ax0;
  const d = az1 - az0;
  const topY = baseY + ridgeH;

  let r0x, r0z, r1x, r1z;
  if (w >= d) {
    const inset = d * 0.48;
    r0x = ax0 + inset;
    r1x = ax1 - inset;
    r0z = (az0 + az1) * 0.5;
    r1z = r0z;
  } else {
    const inset = w * 0.48;
    r0x = (ax0 + ax1) * 0.5;
    r1x = r0x;
    r0z = az0 + inset;
    r1z = az1 - inset;
  }

  const pos = [];
  const pushTri = (a, b, c) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, dPt) => {
    pushTri(a, b, c);
    pushTri(a, c, dPt);
  };

  const bl = [ax0, baseY, az1];
  const br = [ax1, baseY, az1];
  const tr = [ax1, baseY, az0];
  const tl = [ax0, baseY, az0];
  const r0 = [r0x, topY, r0z];
  const r1 = [r1x, topY, r1z];

  if (w >= d) {
    // South slope, North slope, West hip, East hip
    pushQuad(bl, br, r1, r0);
    pushQuad(tr, tl, r0, r1);
    pushTri(tl, bl, r0);
    pushTri(br, tr, r1);
  } else {
    // West slope, East slope, South hip, North hip
    pushQuad(tl, bl, r0, r1);
    pushQuad(br, tr, r1, r0);
    pushTri(bl, br, r0);
    pushTri(tr, tl, r1);
  }
  // Bottom soffit cap
  pushQuad(tl, tr, br, bl);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Standalone 1:1 low-poly model of the Asian Institute of Tourism (`ait`, OSM `rel-1363334`).
 * Modeled from Street View references (`ait/02`, `03`, `04` from Commonwealth Ave) and
 * the exact 22-vertex OSM courtyard footprint + inner courtyard hole:
 * - 2-story 1970s tropical-modernist institutional & training-hotel courtyard complex.
 * - Grounded stone plinth, recessed ground-floor glazing behind a rhythmic cream concrete
 *   colonnade, overhanging 2nd-story concrete spandrel/lintel bands with dark ribbon glazing
 *   and vertical mullions, and 4-slope hipped terracotta roofs over all wings.
 * - South-West entrance portico facing the Commonwealth Ave arrival driveway with stepped
 *   apron, twin portico columns, glazed entry doors, and "ASIAN INSTITUTE OF TOURISM" signage.
 */
export function buildAIT(b) {
  const texCream = makeStylizedConcreteTex('#ebe4d6', '#cfc6b4', 801);
  const texWarmWall = makeStylizedConcreteTex('#e2d9c8', '#c6bba7', 802);
  const texTerraRoof = makeStylizedConcreteTex('#8e3f2d', '#692a1c', 803);
  const texPaver = makeStylizedPaverTex('#cbbba5', 'rgba(80,64,50,0.32)', false, 804);
  const texGlass = makeStylizedWindowGridTex(4, 2, 1, 1);

  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCream, roughness: 0.88, flatShading: true }),
    warmWall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWarmWall, roughness: 0.90, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0x7a7e82, roughness: 0.92, flatShading: true }),
    stepDark: new THREE.MeshStandardMaterial({ color: 0x55595e, roughness: 0.90, flatShading: true }),
    courtyardPaver: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texPaver, roughness: 0.86, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.30, metalness: 0.20, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x192026, roughness: 0.94, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x2b3137, roughness: 0.76, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.88, flatShading: true }),
    roofTerra: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTerraRoof, roughness: 0.85, flatShading: true }),
    acCasing: new THREE.MeshStandardMaterial({ color: 0xd6cfc0, roughness: 0.78, flatShading: true }),
    planterGreen: new THREE.MeshStandardMaterial({ color: 0x4b7440, roughness: 0.90, flatShading: true }),
    signBoard: new THREE.MeshStandardMaterial({ color: 0x5c1820, roughness: 0.72, flatShading: true })
  };

  const parts = new PartCollector({
    uvBuckets: {
      concreteCream: 0.35,
      warmWall: 0.35,
      roofTerra: 0.45,
      courtyardPaver: 0.50,
      glassGrid: 0.70
    }
  });

  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const gfH = 0.35; // ~3.5m ground-floor colonnade height
  const gfTopY = floorY + gfH;
  const slabH = 0.06;
  const sfBotY = gfTopY + slabH;
  const sfH = 0.34; // ~3.4m second-story height
  const sfTopY = sfBotY + sfH;

  // 1. Grounded stone plinth over the exact 22-vertex OSM polygon + inner courtyard hole
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.02));

  // Inner courtyard paved floor & central planter
  const hole = b.holes[0];
  const hXs = hole.map(p => p[0]);
  const hZs = hole.map(p => p[1]);
  const hx0 = Math.min(...hXs);
  const hx1 = Math.max(...hXs);
  const hz0 = Math.min(...hZs);
  const hz1 = Math.max(...hZs);
  const hcx = (hx0 + hx1) * 0.5;
  const hcz = (hz0 + hz1) * 0.5;
  parts.addBox('courtyardPaver', (hx1 - hx0) + 0.06, floorY - subBotY, (hz1 - hz0) + 0.06, hcx, (subBotY + floorY) * 0.5, hcz);
  parts.addBox('concreteCream', 0.72, 0.06, 0.38, hcx, floorY + 0.03, hcz);
  parts.addBox('planterGreen', 0.62, 0.08, 0.28, hcx, floorY + 0.06, hcz);

  // 2. Rectangular wing zones matching the exact 22-vertex OSM footprint
  const wings = [
    { name: 'northBar',    x0: -82.27, x1: -74.92, z0: -78.92, z1: -77.07, ridgeH: 0.30, ov: 0.08 },
    { name: 'northNeck',   x0: -80.57, x1: -75.90, z0: -77.13, z1: -75.44, ridgeH: 0.25, ov: 0.03 },
    { name: 'westWing',    x0: -82.40, x1: -79.56, z0: -75.77, z1: -71.64, ridgeH: 0.29, ov: 0.06 },
    { name: 'eastCore',    x0: -77.21, x1: -75.32, z0: -75.44, z1: -71.62, ridgeH: 0.27, ov: 0.04 },
    { name: 'southBridge', x0: -80.83, x1: -76.36, z0: -73.21, z1: -71.62, ridgeH: 0.24, ov: 0.03 },
    { name: 'eastProj',    x0: -75.90, x1: -72.86, z0: -75.44, z1: -74.06, ridgeH: 0.24, ov: 0.08 },
    { name: 'seWing',      x0: -76.36, x1: -73.07, z0: -72.79, z1: -70.85, ridgeH: 0.27, ov: 0.08 },
    { name: 'swPortico',   x0: -80.84, x1: -79.46, z0: -71.64, z1: -70.64, ridgeH: 0.22, ov: 0.05 }
  ];

  // Recessed ground-floor core (inset 0.16 under the colonnade) & recessed 2nd-floor glazing core
  for (const w of wings) {
    const cx = (w.x0 + w.x1) * 0.5;
    const cz = (w.z0 + w.z1) * 0.5;
    const ww = w.x1 - w.x0;
    const wd = w.z1 - w.z0;

    // Ground-floor recessed core (sill + dark glazing + lintel)
    const gfW = Math.max(0.4, ww - 0.32);
    const gfD = Math.max(0.4, wd - 0.32);
    parts.addBox('warmWall', gfW, 0.08, gfD, cx, floorY + 0.04, cz);
    parts.addBox('interiorDark', gfW - 0.02, gfH - 0.14, gfD - 0.02, cx, floorY + 0.08 + (gfH - 0.14) * 0.5, cz);
    parts.addBox('glassGrid', gfW, gfH - 0.14, gfD, cx, floorY + 0.08 + (gfH - 0.14) * 0.5, cz);
    parts.addBox('warmWall', gfW, 0.06, gfD, cx, gfTopY - 0.03, cz);

    // Second-floor recessed glazing band behind mullions
    const sfW = Math.max(0.4, ww - 0.10);
    const sfD = Math.max(0.4, wd - 0.10);
    const glH = sfH - 0.16;
    const glY = sfBotY + 0.09 + glH * 0.5;
    parts.addBox('interiorDark', sfW - 0.02, glH, sfD - 0.02, cx, glY, cz);
    parts.addBox('glassGrid', sfW, glH, sfD, cx, glY, cz);

    // Eave soffit & 4-slope hipped terracotta roof
    parts.addBox('eaveDark', ww + w.ov * 2, 0.04, wd + w.ov * 2, cx, sfTopY + 0.02, cz);
    parts.add('roofTerra', makeHippedRoofGeo(w.x0, w.x1, w.z0, w.z1, sfTopY + 0.04, w.ridgeH, w.ov));
  }

  // 3. Exact 2nd-story overhanging slab, spandrel band & top lintel via 22-vertex ring
  parts.add('concreteCream', makeExtrudedRingGeo(b.outer, b.holes, gfTopY, sfBotY));
  parts.add('warmWall', makeExtrudedRingGeo(b.outer, b.holes, sfBotY, sfBotY + 0.09));
  parts.add('concreteCream', makeExtrudedRingGeo(b.outer, b.holes, sfTopY - 0.07, sfTopY));

  // 4. Rhythmic ground-floor colonnade piers + 2nd-floor vertical mullions along all perimeter & courtyard edges
  const addEdgeBays = (ring, insetSign = 1) => {
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;

      const ux = dx / len;
      const uz = dz / len;
      // Inward normal for CCW outer ring (or outward into building for CW hole)
      const nx = -uz * insetSign;
      const nz = ux * insetSign;
      const rotY = -Math.atan2(dz, dx);

      const bayCount = Math.max(1, Math.round(len / 0.52));
      for (let k = 0; k <= bayCount; k++) {
        const t = k / bayCount;
        const px = ax + dx * t + nx * 0.045;
        const pz = az + dz * t + nz * 0.045;

        // Ground-floor square concrete colonnade pier
        parts.addBox('concreteCream', 0.08, gfH, 0.08, px, floorY + gfH * 0.5, pz, 0, rotY, 0);

        // Second-floor vertical mullion/pilaster aligned to pier
        parts.addBox('concreteCream', 0.065, sfH - 0.14, 0.065, px, sfBotY + 0.09 + (sfH - 0.14) * 0.5, pz, 0, rotY, 0);

        // Subtle protruding AC box on select 2nd-floor bays
        if (k > 0 && k < bayCount && k % 3 === 1 && len > 1.8) {
          const mx = ax + dx * ((k + 0.5) / bayCount) - nx * 0.02;
          const mz = az + dz * ((k + 0.5) / bayCount) - nz * 0.02;
          const acY = sfBotY + 0.125;
          parts.addBox('acCasing', 0.07, 0.045, 0.06, mx, acY, mz, 0, rotY, 0);
          parts.addBox('mullionDark', 0.055, 0.032, 0.015, mx - nx * 0.028, acY, mz - nz * 0.028, 0, rotY, 0);
        }
      }
    }
  };

  addEdgeBays(b.outer, 1);
  addEdgeBays(b.holes[0], 1);

  // 5. Commonwealth Ave South-West Entrance Portico (x: -80.84..-79.46, z: -70.37 facing driveway)
  const entX = -80.15;
  const entZ = -70.37;
  // 2-step concrete entrance apron & landing
  parts.addBox('stepDark', 1.18, floorY - subBotY + 0.01, 0.28, entX, (subBotY + floorY + 0.01) * 0.5, entZ + 0.12);
  parts.addBox('plinthStone', 1.30, floorY - subBotY - 0.03, 0.34, entX, (subBotY + floorY - 0.03) * 0.5, entZ + 0.16);

  // Projecting entrance canopy & twin portico columns
  const canopyY = gfTopY + 0.02;
  parts.addBox('concreteCream', 1.12, 0.07, 0.30, entX, canopyY, entZ + 0.13);
  parts.addBox('eaveDark', 1.16, 0.025, 0.33, entX, canopyY + 0.04, entZ + 0.13);
  parts.addBox('concreteCream', 0.09, gfH, 0.09, entX - 0.46, floorY + gfH * 0.5, entZ + 0.22);
  parts.addBox('concreteCream', 0.09, gfH, 0.09, entX + 0.46, floorY + gfH * 0.5, entZ + 0.22);

  // Recessed glazed double entrance doors
  parts.addBox('mullionDark', 0.48, 0.26, 0.06, entX, floorY + 0.13, entZ - 0.05);
  parts.addBox('glassGrid', 0.42, 0.23, 0.07, entX, floorY + 0.13, entZ - 0.04);

  // Entrance sign backing plate
  parts.addBox('signBoard', 0.88, 0.10, 0.02, entX, canopyY + 0.01, entZ + 0.285);

  const group = parts.buildGroup('ait', mats);
  group.name = 'landmark_ait';

  // Crisp 3D facade sign on South-West Entrance Portico
  const sign = makeFacadeSign('ASIAN INSTITUTE OF TOURISM', 0.84, 0.09, {
    bgColor: '#5c1820',
    color: '#f5efe2',
    subtitle: 'UNIVERSITY OF THE PHILIPPINES DILIMAN',
    borderColor: '#d4b475',
    fontScale: 0.92
  });
  sign.position.set(entX, canopyY + 0.01, entZ + 0.298);
  group.add(sign);

  return group;
}
