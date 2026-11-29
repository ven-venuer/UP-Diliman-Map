import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  findEntranceEdge
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addAngledBeam(parts, bucket, x1, y1, z1, x2, y2, z2, w = 0.075, d = 0.085) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.03) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const geo = new THREE.BoxGeometry(w, len, d);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  geo.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, geo);
}

function makeHippedRoofGeo(bw, bd, ridgeW, h) {
  const hw = bw * 0.5;
  const hd = bd * 0.5;
  const hrw = Math.max(0.05, ridgeW * 0.5);

  const v0 = [-hw, 0, hd];
  const v1 = [hw, 0, hd];
  const v2 = [hw, 0, -hd];
  const v3 = [-hw, 0, -hd];
  const r0 = [-hrw, h, 0];
  const r1 = [hrw, h, 0];

  const pos = new Float32Array([
    // South (+Z) trapezoidal slope
    ...v0, ...v1, ...r1,
    ...v0, ...r1, ...r0,
    // North (-Z) trapezoidal slope
    ...v2, ...v3, ...r0,
    ...v2, ...r0, ...r1,
    // East (+X) triangular hip
    ...v1, ...v2, ...r1,
    // West (-X) triangular hip
    ...v3, ...v0, ...r0,
    // Flat underside
    ...v0, ...v3, ...v2,
    ...v0, ...v2, ...v1
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function addShrubMound(parts, coords, minR = 0.11, maxR = 0.17) {
  coords.forEach(([x, y, z], idx) => {
    const r = minR + ((idx * 37) % 10) * 0.1 * (maxR - minR);
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1.22, 0.82, 1.12);
    g.rotateY(idx * 0.75);
    g.translate(x, y, z);
    parts.add(idx % 2 === 0 ? 'hedgeDark' : 'hedgeBright', g);
  });
}

function addOvalBench(parts, x, z, ry = 0) {
  // Paired terracotta-red concrete UP benches with subtle relief slabs on packed earth pad (`b6b83437`, `18b00c20`)
  const by = getElevation(x, z);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  parts.addGroundedBox('earthPad', 0.72, by - 0.12, by + 0.015, 0.56, x, z, ry);
  for (const offset of [-0.14, 0.14]) {
    const bx = x + s * offset;
    const bz = z + c * offset;
    parts.addGroundedBox('terracottaBench', 0.08, by, by + 0.12, 0.14, bx - c * 0.18, bz + s * 0.18, ry);
    parts.addGroundedBox('terracottaBench', 0.08, by, by + 0.12, 0.14, bx + c * 0.18, bz - s * 0.18, ry);
    parts.addBox('terracottaBench', 0.54, 0.048, 0.16, bx, by + 0.135, bz, 0, ry, 0);
  }
}

function addStreetCart(parts, x, z, ry = 0) {
  const cy = getElevation(x, z);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  parts.addGroundedBox('cartYellow', 0.24, cy + 0.04, cy + 0.18, 0.15, x, z, ry);
  parts.addBox('glassSlate', 0.20, 0.08, 0.12, x, cy + 0.22, z, 0, ry, 0);
  for (const side of [-1, 1]) {
    const wGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10);
    wGeo.rotateZ(Math.PI / 2);
    wGeo.rotateY(ry);
    wGeo.translate(x + c * side * 0.13, cy + 0.055, z - s * side * 0.13);
    parts.add('metalDark', wGeo);
  }
  parts.addCylinder('steelRail', 0.010, 0.010, 0.34, 6, x, cy + 0.34, z);
  const umb = new THREE.ConeGeometry(0.24, 0.10, 8);
  umb.translate(x, cy + 0.50, z);
  parts.add('flagBlue', umb);
}

function addWaitingShed(parts, x, z, w = 1.15, ry = 0) {
  const sy = getElevation(x, z) + 0.04;
  parts.addGroundedBox('plinth', w + 0.08, sy - 0.35, sy + 0.04, 0.44, x, z, ry);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  for (const px of [-w * 0.42, w * 0.42]) {
    for (const pz of [-0.15, 0.15]) {
      parts.addGroundedBox('metalDark', 0.032, sy + 0.02, sy + 0.44, 0.032, x + px * c + pz * s, z - px * s + pz * c);
    }
  }
  const arch = new THREE.CylinderGeometry(0.21, 0.21, w, 10, 1, true, 0, Math.PI);
  arch.rotateZ(Math.PI / 2);
  arch.rotateY(ry);
  arch.scale(1, 0.65, 1);
  arch.translate(x, sy + 0.44, z);
  parts.add('shedGreen', arch);
}

/**
 * 1:1 Architect Froilan Hong UP Grandstand & East Ceremonial Plaza
 * (`sunken_east_grandstand_8k/w_270`, `sw_225`):
 * - Stage podium & 3 bowl steps over exact OSM polygon (`X: 46.07..46.78, Z: -12.69..-11.43`)
 * - 4 outward-splayed diagonal concrete buttress struts + tie beams + low East screen
 * - Smooth steeply pitched dark-brown clay-tile hipped roof (no tiered wedding-cake pyramid or billboard)
 * - East brick ceremonial plaza (`X: 46.78..48.85`) clear of Oval asphalt (`X >= 49.12`),
 *   Art-Deco flagpole pedestal, tubular stainless guardrails, tropical shrubs & Sunken Garden rim benches.
 */
export function buildUPGrandstand(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const elev = getFootprintElevationRange(outer);
  const minY = elev.minY ?? 0;
  const maxY = elev.maxY ?? minY;
  const stageY = maxY + 0.22;
  const subBotY = minY - 0.65;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = b.cx ?? (minX + maxX) * 0.5;
  const cz = b.cz ?? (minZ + maxZ) * 0.5;

  const parts = new PartCollector();

  // Stage podium grounded cleanly following exact 6-vertex OSM polygon
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, stageY));
  parts.add('concreteCream', makeExtrudedRingGeo(outer, holes, stageY - 0.05, stageY + 0.02));

  const ent = findEntranceEdge(outer, cx, cz, -1, 0);
  const nx = ent ? ent.nx : -1;
  const nz = ent ? ent.nz : 0;
  const tx = ent ? ent.tx : 0;
  const tz = ent ? ent.tz : 1;
  const rotY = ent ? ent.rotY : Math.PI * 0.5;
  const frontX = ent ? ent.midX : minX;
  const frontZ = ent ? ent.midZ : cz;
  const stageW = Math.max(1.26, ent ? ent.len : maxZ - minZ);
  const stageD = Math.max(0.75, maxX - minX);

  // 3 wide entrance steps descending West onto Sunken Garden grass bowl
  for (let s = 0; s < 3; s++) {
    const dist = 0.14 + s * 0.14;
    const stepTop = stageY - 0.05 - s * 0.07;
    parts.addGroundedBox(
      'concreteCream',
      stageW * 0.90,
      subBotY,
      stepTop,
      0.16,
      frontX + nx * dist,
      frontZ + nz * dist,
      rotY
    );
  }

  // 4 splayed diagonal concrete A-frame buttress struts + horizontal tie beams + low East screen (`w_270`)
  const roofEaveY = stageY + 0.74;
  const roofW = stageW + 0.68;
  const roofD = stageD + 0.72;
  const baseSpanW = stageW * 0.30;
  const topSpanW = roofW * 0.40;
  const baseDepth = stageD * 0.25;
  const topDepth = roofD * 0.36;

  for (const fb of [1, -1]) {
    for (const side of [-1, 1]) {
      const x1 = cx + nx * (baseDepth * fb) + tx * (baseSpanW * side);
      const z1 = cz + nz * (baseDepth * fb) + tz * (baseSpanW * side);
      const x2 = cx + nx * (topDepth * fb) + tx * (topSpanW * side);
      const z2 = cz + nz * (topDepth * fb) + tz * (topSpanW * side);
      addAngledBeam(parts, 'concreteCream', x1, stageY, z1, x2, roofEaveY, z2, 0.085, 0.095);
    }
    // Lower tie beam + upper fascia beam
    const bx = cx + nx * (topDepth * fb * 0.95);
    const bz = cz + nz * (topDepth * fb * 0.95);
    parts.addBox('concreteCream', roofW * 0.86, 0.065, 0.09, bx, roofEaveY - 0.03, bz, 0, rotY, 0);
  }
  for (const side of [-1, 1]) {
    parts.addBox(
      'concreteCream',
      0.085,
      0.07,
      roofD * 0.78,
      cx + tx * (topSpanW * side),
      roofEaveY - 0.025,
      cz + tz * (topSpanW * side),
      0,
      rotY,
      0
    );
  }

  // Low rear screen wall along East edge (keeping bowl vista open)
  parts.addGroundedBox(
    'plinth',
    stageW * 0.72,
    stageY,
    stageY + 0.32,
    0.09,
    cx + nx * (-stageD * 0.36),
    cz + nz * (-stageD * 0.36),
    rotY
  );

  // Smooth steeply pitched dark-brown clay-tile hipped roof (`w_270`) over dark soffit & crisp overhang trim
  parts.addBox('eaveDark', roofW * 0.94, 0.04, roofD * 0.94, cx, roofEaveY + 0.02, cz, 0, rotY, 0);
  parts.addBox('concreteCream', roofW, 0.05, roofD, cx, roofEaveY + 0.055, cz, 0, rotY, 0);

  const pyrH = 0.52;
  const hipGeo = makeHippedRoofGeo(roofW - 0.04, roofD - 0.04, roofW - roofD * 0.68, pyrH);
  hipGeo.rotateY(rotY);
  hipGeo.translate(cx, roofEaveY + 0.08, cz);
  parts.add('clayTileDark', hipGeo);
  parts.addBox('clayRidge', Math.max(0.2, roofW - roofD * 0.68) + 0.08, 0.035, 0.055, cx, roofEaveY + 0.08 + pyrH, cz, 0, rotY, 0);

  // ---------------------------------------------------------------------------
  // EAST CEREMONIAL BRICK PLAZA (`X: 46.78..48.85`, clear of Oval asphalt `>= 49.12`)
  // ---------------------------------------------------------------------------
  const plazaX0 = 46.78;
  const plazaX1 = 48.85;
  const plazaW = plazaX1 - plazaX0;
  const plazaCx = (plazaX0 + plazaX1) * 0.5;
  const plazaCz = -12.06;
  const plazaD = 1.24;
  const plazaTopY = Math.max(maxY, getElevation(plazaX1, plazaCz)) + 0.04;

  parts.addGroundedBox('brickPaver', plazaW, subBotY, plazaTopY, plazaD, plazaCx, plazaCz);
  // Crisp pale concrete border curbstones & expansion strip (`w_270`)
  parts.addGroundedBox('concreteCream', plazaW + 0.04, subBotY, plazaTopY + 0.015, 0.075, plazaCx, plazaCz - plazaD * 0.5);
  parts.addGroundedBox('concreteCream', plazaW + 0.04, subBotY, plazaTopY + 0.015, 0.075, plazaCx, plazaCz + plazaD * 0.5);
  parts.addGroundedBox('concreteCream', 0.07, subBotY, plazaTopY + 0.015, plazaD + 0.06, 47.72, plazaCz);

  // Art-Deco stepped concrete flagpole monument pedestal (`X = 48.10, Z = -12.06`) + flagpole + PH flag
  const fpX = 48.10;
  const fpZ = -12.06;
  parts.addGroundedBox('plinth', 0.30, subBotY, plazaTopY + 0.16, 0.30, fpX, fpZ);
  parts.addGroundedBox('concreteCream', 0.20, plazaTopY + 0.16, plazaTopY + 0.36, 0.20, fpX, fpZ);
  parts.addGroundedBox('concreteCream', 0.11, plazaTopY + 0.36, plazaTopY + 0.44, 0.11, fpX, fpZ);
  parts.addCylinder('steelRail', 0.018, 0.024, 2.75, 8, fpX, plazaTopY + 0.44 + 1.375, fpZ);
  parts.addBox('flagBlue', 0.24, 0.08, 0.015, fpX + 0.12, plazaTopY + 2.98, fpZ);
  parts.addBox('flagRed', 0.24, 0.08, 0.015, fpX + 0.12, plazaTopY + 2.90, fpZ);
  parts.addBox('concreteCream', 0.07, 0.16, 0.018, fpX + 0.035, plazaTopY + 2.94, fpZ);

  // Lush N/S flanking tropical shrub beds & stainless steel tubular safety guardrails (`w_270`)
  addShrubMound(parts, [
    [47.15, plazaTopY + 0.11, -12.88],
    [47.48, plazaTopY + 0.13, -12.95],
    [47.82, plazaTopY + 0.10, -12.88],
    [47.18, plazaTopY + 0.12, -11.22],
    [47.55, plazaTopY + 0.13, -11.20],
    [47.88, plazaTopY + 0.10, -11.24]
  ], 0.11, 0.17);
  parts.addGroundedBox('steelRail', 0.95, plazaTopY + 0.12, plazaTopY + 0.145, 0.018, 47.35, -12.74);
  parts.addGroundedBox('steelRail', 0.95, plazaTopY + 0.06, plazaTopY + 0.08, 0.018, 47.35, -12.74);
  for (const rx of [46.90, 47.35, 47.80]) {
    parts.addGroundedBox('steelRail', 0.018, plazaTopY, plazaTopY + 0.15, 0.018, rx, -12.74);
  }

  // Paired terracotta-red concrete Academic Oval benches around East, South & North Sunken Garden rims
  addOvalBench(parts, 48.45, -10.30, Math.PI * 0.5);
  addOvalBench(parts, 48.45, -13.80, Math.PI * 0.5);
  addOvalBench(parts, 38.80, -0.15, 0);
  addOvalBench(parts, 43.00, -0.25, 0);
  addOvalBench(parts, 38.80, -22.35, 0);
  addOvalBench(parts, 43.00, -22.35, 0);

  // Classic UP street-food / sorbetes carts beside East & South rims (`b9a47714`)
  addStreetCart(parts, 48.25, -10.85, Math.PI * 0.5);
  addStreetCart(parts, 40.60, -0.25, 0);

  // Curved green corrugated-roof Academic Oval waiting sheds clear of Roxas & Osmena road asphalt
  addWaitingShed(parts, 36.20, 2.05, 1.15, 0);
  addWaitingShed(parts, 42.45, -24.85, 1.15, 0);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0xb0aa9e, roughness: 0.92, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.85, flatShading: true }),
    brickPaver: new THREE.MeshStandardMaterial({ color: 0x9c6d63, roughness: 0.90, flatShading: true }),
    earthPad: new THREE.MeshStandardMaterial({ color: 0x877b66, roughness: 0.95, flatShading: true }),
    terracottaBench: new THREE.MeshStandardMaterial({ color: 0x9e4235, roughness: 0.86, flatShading: true }),
    clayTileDark: new THREE.MeshStandardMaterial({ color: 0x6b4b3a, roughness: 0.84, flatShading: true }),
    clayRidge: new THREE.MeshStandardMaterial({ color: 0x563b2d, roughness: 0.82, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.90, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x354d5c, roughness: 0.30, metalness: 0.22, flatShading: true }),
    shedGreen: new THREE.MeshStandardMaterial({ color: 0x2f6d4f, roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.50, metalness: 0.40, flatShading: true }),
    cartYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55, flatShading: true }),
    hedgeDark: new THREE.MeshStandardMaterial({ color: 0x35612e, roughness: 0.90, flatShading: true }),
    hedgeBright: new THREE.MeshStandardMaterial({ color: 0x4c803b, roughness: 0.88, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.42, metalness: 0.45, flatShading: true }),
    flagBlue: new THREE.MeshStandardMaterial({ color: 0x2c5784, roughness: 0.65, flatShading: true }),
    flagRed: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, flatShading: true })
  };

  return parts.buildGroup(b.id || 'up-grandstand', mats);
}
