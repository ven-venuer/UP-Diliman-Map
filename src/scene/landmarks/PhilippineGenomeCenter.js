import * as THREE from 'three';
import {
  FoliageCollector,
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * 1:1 Low-Poly Recreation of UP Diliman's Philippine Genome Center (PGC)
 * (`osm-way-499040277`, cx: 33.9, cz: 27.77).
 *
 * Calibrated from Google Street View refs (`03_s_a_maria_regidor_street_h360.jpg`,
 * `02_e_a_maria_regidor_street_h270.jpg`, `04_sw_a_maria_regidor_street_h25.jpg`):
 * - Exact 10-vertex OSM footprint split authentically into the 3-storey East Main
 *   Block (x: 33.62..37.41) and the 2-storey curved West Wing (x: 31.47..33.71).
 * - South main facade: dramatic slanted-edge dark-glass curtain-wall atrium with
 *   cantilevered dark canopy + 4 diagonal steel tie-rods, flanked by 3 storeys of
 *   grouped horizontal ribbon windows, wheelchair ramp, and rooftop HVAC penthouses.
 * - East facade: tall white concrete wall with stepped NE stairwell core and 3 floors
 *   of small paired/tripled punched windows.
 */
export function buildPhilippineGenomeCenter(b) {
  const mats = {
    wallWhite: new THREE.MeshStandardMaterial({ color: 0xf0efe9, roughness: 0.84, flatShading: true }),
    wallTrim: new THREE.MeshStandardMaterial({ color: 0xd8d6ce, roughness: 0.86, flatShading: true }),
    plinthStone: new THREE.MeshStandardMaterial({ color: 0xc5c3bb, roughness: 0.90, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.88, flatShading: true }),
    glassAtrium: new THREE.MeshStandardMaterial({ color: 0x1a2a35, roughness: 0.22, metalness: 0.30, flatShading: true }),
    glassWindow: new THREE.MeshStandardMaterial({ color: 0x223340, roughness: 0.28, metalness: 0.22, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.45, metalness: 0.38, flatShading: true }),
    steelRod: new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.35, metalness: 0.55, flatShading: true }),
    hvacMetal: new THREE.MeshStandardMaterial({ color: 0xb7bcc2, roughness: 0.62, metalness: 0.25, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer);
  const floorY = maxY + 0.05;
  const subBotY = minY - 0.65;

  const floorH = 0.365;
  const wallH2 = floorH * 2 + 0.06; // 2-storey West wing (~0.79)
  const wallH3 = floorH * 3 + 0.09; // 3-storey East main block (~1.185)
  const topY2 = floorY + wallH2;
  const topY3 = floorY + wallH3;

  // 1. Grounded plinth & full 2-storey base shell matching exact 2D OSM footprint
  parts.add('plinthStone', makeExtrudedRingGeo(b.outer, b.holes, subBotY, floorY + 0.03));
  parts.add('wallWhite', makeExtrudedRingGeo(b.outer, b.holes, floorY + 0.02, topY2 - 0.02));
  parts.add('roofDeck', makeExtrudedRingGeo(b.outer, b.holes, topY2 - 0.02, topY2 + 0.01));

  // Parapet coping around 2-storey West wing perimeter
  const ring = cleanRingCCW(b.outer);
  for (let i = 3; i <= 8; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.12) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    parts.addBox('wallTrim', len + 0.04, 0.05, 0.09, mx - nx * 0.02, topY2 + 0.02, mz - nz * 0.02, 0, rotY, 0);
  }

  // 2. 3-Storey East Main Block core (x: 33.62..37.41, z: 25.33..27.81)
  const eastOuter = [
    [37.34, 25.33],
    [37.41, 27.31],
    [37.13, 27.67],
    [33.71, 27.81],
    [33.62, 25.57]
  ];
  parts.add('wallWhite', makeExtrudedRingGeo(eastOuter, [], topY2 - 0.03, topY3 - 0.02));
  parts.add('roofDeck', makeExtrudedRingGeo(eastOuter, [], topY3 - 0.02, topY3 + 0.01));

  // 3-storey parapet coping & horizontal cornice reveal
  for (let i = 0; i < eastOuter.length; i++) {
    const [ax, az] = eastOuter[i];
    const [bx, bz] = eastOuter[(i + 1) % eastOuter.length];
    if (i === 4) continue; // internal seam between East & West wings
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    parts.addBox('wallTrim', len + 0.04, 0.055, 0.09, mx - nx * 0.02, topY3 + 0.02, mz - nz * 0.02, 0, rotY, 0);
    parts.addBox('wallTrim', len + 0.02, 0.02, 0.024, mx + nx * 0.008, floorY + floorH * 3 + 0.01, mz + nz * 0.008, 0, rotY, 0);
  }

  // 3. South Main Facade (edge 2: [37.13, 27.67] -> [33.71, 27.81], facing South)
  // Note: In CCW winding, edge 2 goes East -> West, so let's parameterize from West (pW) to East (pE)
  const pW = [33.71, 27.81];
  const pE = [37.13, 27.67];
  const sdx = pE[0] - pW[0];
  const sdz = pE[1] - pW[1];
  const sLen = Math.hypot(sdx, sdz); // ~3.42
  const stx = sdx / sLen;
  const stz = sdz / sLen;
  const snx = -stz; // outward South normal (~ +0.04, +1.00)
  const snz = stx;
  const sRotY = -Math.atan2(sdz, sdx);

  const sPt = (t, out = 0) => [
    pW[0] + stx * (t * sLen) + snx * out,
    pW[1] + stz * (t * sLen) + snz * out
  ];

  // 3a. Slanted-edge Dark-Glass Curtain-Wall Atrium (t = 0.03..0.37 at base, tapering to 0.03..0.31 at top)
  const atrShape = new THREE.Shape([
    new THREE.Vector2(0.03 * sLen, floorY + 0.02),
    new THREE.Vector2(0.37 * sLen, floorY + 0.02),
    new THREE.Vector2(0.31 * sLen, floorY + floorH * 3 - 0.01),
    new THREE.Vector2(0.03 * sLen, floorY + floorH * 3 - 0.01)
  ]);
  const atrGeo = new THREE.ExtrudeGeometry(atrShape, { depth: 0.03, bevelEnabled: false });
  atrGeo.rotateY(sRotY);
  atrGeo.translate(pW[0] - snx * 0.012, 0, pW[1] - snz * 0.012);
  parts.add('glassAtrium', atrGeo);

  // Atrium vertical mullions (5 bays) & horizontal transoms
  for (let m = 0; m <= 5; m++) {
    const frac = m / 5;
    const tBot = 0.03 + frac * 0.34;
    const tTop = 0.03 + frac * 0.28;
    const x0 = pW[0] + stx * (tBot * sLen) + snx * 0.018;
    const z0 = pW[1] + stz * (tBot * sLen) + snz * 0.018;
    const x1 = pW[0] + stx * (tTop * sLen) + snx * 0.018;
    const z1 = pW[1] + stz * (tTop * sLen) + snz * 0.018;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const dy = floorH * 3 - 0.03;
    const dl = Math.hypot(x1 - x0, z1 - z0);
    const tiltZ = Math.atan2(x1 - x0, dy);
    parts.addBox('mullionDark', 0.018, Math.hypot(dy, dl), 0.024, mx, floorY + 0.02 + dy * 0.5, mz, 0, sRotY, -tiltZ);
  }
  for (const hFrac of [0.32, 0.64, 0.90, 0.99]) {
    const y = floorY + floorH * 3 * hFrac;
    const tRight = 0.37 - hFrac * 0.06;
    const w = (tRight - 0.03) * sLen;
    const [mx, mz] = sPt((0.03 + tRight) * 0.5, 0.018);
    parts.addBox('mullionDark', w, 0.018, 0.024, mx, y, mz, 0, sRotY, 0);
  }

  // Cantilevered Dark Entrance Canopy + 4 diagonal steel tie-rods
  const canW = 0.36 * sLen;
  const canD = 0.28;
  const canY = floorY + 0.34;
  const [canX, canZ] = sPt(0.195, canD * 0.5);
  parts.addBox('mullionDark', canW, 0.028, canD, canX, canY, canZ, 0, sRotY, 0);

  for (const rt of [0.06, 0.15, 0.24, 0.32]) {
    const [rx0, rz0] = sPt(rt, 0.02);
    const [rx1, rz1] = sPt(rt, canD - 0.03);
    const ry0 = canY + 0.18;
    const ry1 = canY + 0.01;
    const rLen = Math.hypot(rx1 - rx0, ry1 - ry0, rz1 - rz0);
    const pitch = Math.atan2(ry0 - ry1, Math.hypot(rx1 - rx0, rz1 - rz0));
    parts.addBox(
      'steelRod',
      0.01,
      0.01,
      rLen,
      (rx0 + rx1) * 0.5,
      (ry0 + ry1) * 0.5,
      (rz0 + rz1) * 0.5,
      pitch,
      sRotY,
      0
    );
  }

  // 3b. Grouped 3-Storey Ribbon Windows on Right Two-Thirds of South Facade
  const addWindowBand = (tStart, tEnd, yCenter, winH, panes) => {
    const w = (tEnd - tStart) * sLen;
    const [wx, wz] = sPt((tStart + tEnd) * 0.5, 0.012);
    parts.addBox('glassWindow', w, winH, 0.022, wx, yCenter, wz, 0, sRotY, 0);
    parts.addBox('mullionDark', w + 0.02, 0.016, 0.028, wx, yCenter + winH * 0.5, wz, 0, sRotY, 0);
    parts.addBox('mullionDark', w + 0.02, 0.016, 0.028, wx, yCenter - winH * 0.5, wz, 0, sRotY, 0);
    for (let p = 0; p <= panes; p++) {
      const pt = tStart + (tEnd - tStart) * (p / panes);
      const [px, pz] = sPt(pt, 0.016);
      parts.addBox('mullionDark', 0.016, winH, 0.026, px, yCenter, pz, 0, sRotY, 0);
    }
  };

  for (let fl = 0; fl < 3; fl++) {
    const wy = floorY + fl * floorH + floorH * 0.55;
    const wh = floorH * 0.44;
    if (fl === 0) {
      addWindowBand(0.45, 0.65, wy, wh, 4);
      addWindowBand(0.69, 0.83, wy, wh, 3);
      addWindowBand(0.85, 0.96, wy, wh, 2);
    } else {
      addWindowBand(0.42, 0.65, wy, wh, 5);
      addWindowBand(0.69, 0.83, wy, wh, 3);
      addWindowBand(0.85, 0.96, wy, wh, 2);
    }
  }

  // Ground-floor concrete wheelchair ramp & steel railing in front of South windows
  const [rampX, rampZ] = sPt(0.46, 0.09);
  parts.addBox('plinthStone', 0.55, 0.06, 0.14, rampX, floorY + 0.01, rampZ, 0, sRotY, 0);
  parts.addBox('steelRod', 0.55, 0.012, 0.012, rampX, floorY + 0.12, rampZ + 0.055, 0, sRotY, 0);
  for (const rt of [0.38, 0.46, 0.54]) {
    const [px, pz] = sPt(rt, 0.145);
    parts.addBox('steelRod', 0.012, 0.10, 0.012, px, floorY + 0.07, pz, 0, sRotY, 0);
  }

  // 4. East Facade (`edge 0`: [37.34, 25.33] -> [37.41, 27.31], facing East)
  const eN = [37.34, 25.33];
  const eS = [37.41, 27.31];
  const edx = eS[0] - eN[0];
  const edz = eS[1] - eN[1];
  const eLen = Math.hypot(edx, edz); // ~1.98
  const enx = edz / eLen;
  const enz = -edx / eLen;
  const eRotY = -Math.atan2(edz, edx);

  // Stepped NE stairwell/service core (t = 0.0..0.34 from North)
  const coreLen = eLen * 0.34;
  const coreX = eN[0] + edx * 0.17 + enx * 0.025;
  const coreZ = eN[1] + edz * 0.17 + enz * 0.025;
  parts.addGroundedBox('wallWhite', coreLen, subBotY, topY3 + 0.07, 0.06, coreX, coreZ, eRotY);
  parts.addBox('wallTrim', coreLen + 0.02, 0.03, 0.07, coreX, topY3 + 0.08, coreZ, 0, eRotY, 0);
  for (const fl of [1, 2, 3]) {
    parts.addBox('wallTrim', coreLen, 0.018, 0.072, coreX, floorY + fl * floorH, coreZ, 0, eRotY, 0);
  }

  // 3 floors of small punched windows on South-East side (visible in 02_e)
  for (let fl = 0; fl < 3; fl++) {
    const wy = floorY + fl * floorH + floorH * 0.54;
    for (const wt of [0.46, 0.62, 0.78]) {
      const wx = eN[0] + edx * wt + enx * 0.012;
      const wz = eN[1] + edz * wt + enz * 0.012;
      parts.addBox('glassWindow', 0.075, 0.14, 0.022, wx, wy, wz, 0, eRotY, 0);
      parts.addBox('mullionDark', 0.085, 0.15, 0.016, wx - enx * 0.004, wy, wz - enz * 0.004, 0, eRotY, 0);
    }
  }

  // 5. West 2-Storey Wing Ribbon Windows & Connector Bay (edges 3..8)
  for (let i = 3; i <= 8; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;

    for (let fl = 0; fl < 2; fl++) {
      const wy = floorY + fl * floorH + floorH * 0.54;
      const wh = floorH * 0.42;
      const ww = Math.max(0.18, len - 0.14);
      parts.addBox('glassWindow', ww, wh, 0.022, mx + nx * 0.011, wy, mz + nz * 0.011, 0, rotY, 0);
      const bays = Math.max(1, Math.round(ww / 0.32));
      for (let k = 0; k <= bays; k++) {
        const t = (k / bays - 0.5) * ww;
        const px = mx + (dx / len) * t + nx * 0.015;
        const pz = mz + (dz / len) * t + nz * 0.015;
        parts.addBox('mullionDark', 0.016, wh, 0.026, px, wy, pz, 0, rotY, 0);
      }
    }
  }

  // 6. North Rear Facade Windows (`edge 9`: [31.47, 25.71] -> [37.34, 25.33])
  const nW = [31.47, 25.71];
  const nE = [37.34, 25.33];
  const ndx = nE[0] - nW[0];
  const ndz = nE[1] - nW[1];
  const nLen = Math.hypot(ndx, ndz);
  const nnx = ndz / nLen;
  const nnz = -ndx / nLen; // outward North (~ -0.06, -1.00)
  const nRotY = -Math.atan2(ndz, ndx);

  for (let fl = 0; fl < 3; fl++) {
    const wy = floorY + fl * floorH + floorH * 0.54;
    const wh = floorH * 0.40;
    const tStart = fl === 2 ? 0.38 : 0.06;
    const tEnd = 0.94;
    const ww = (tEnd - tStart) * nLen;
    const tc = (tStart + tEnd) * 0.5;
    const wx = nW[0] + ndx * tc + nnx * 0.011;
    const wz = nW[1] + ndz * tc + nnz * 0.011;
    parts.addBox('glassWindow', ww, wh, 0.022, wx, wy, wz, 0, nRotY, 0);
  }

  // 7. Rooftop Mechanical Penthouse & HVAC Units on 3-Storey Main Roof
  parts.addBox('wallTrim', 0.85, 0.16, 0.65, 35.65, topY3 + 0.09, 26.25, 0, sRotY, 0);
  parts.addBox('hvacMetal', 0.28, 0.12, 0.22, 34.85, topY3 + 0.07, 26.20, 0, sRotY, 0);
  parts.addBox('hvacMetal', 0.28, 0.12, 0.22, 35.20, topY3 + 0.07, 26.18, 0, sRotY, 0);

  const group = parts.buildGroup('Landmark_PhilippineGenomeCenter', mats);

  // 8. Front South Planter Shrubs (tightly hugging South wall, clear of driveway)
  const foliage = new FoliageCollector(49904);
  foliage.addHedgeLine(34.95, 27.95, 35.85, 27.91, floorY, 0.11, 0.11);
  foliage.addHedgeLine(36.20, 27.90, 37.05, 27.86, floorY, 0.11, 0.11);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // 9. Legible Facade Signage
  const sign = makeFacadeSign('PHILIPPINE GENOME CENTER', 1.45, 0.14, {
    color: '#1f2933',
    fontWeight: '700',
    fontScale: 0.92
  });
  const [sx, sz] = sPt(0.68, 0.026);
  sign.position.set(sx, floorY + floorH * 3 + 0.04, sz);
  sign.rotation.y = sRotY;
  group.add(sign);

  return group;
}
