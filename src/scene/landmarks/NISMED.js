import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  FoliageCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeStylizedConcreteTex,
  makeStylizedWindowGridTex,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Bespoke 1:1 low-poly model of UP Diliman's National Institute for Science and
 * Mathematics Education Development (NISMED / Dolores F. Hernandez STTC,
 * `osm-way-46918499`), modeled from Street View refs (`osm-way-46918499/01..08`
 * & `pano_-10.1_25.3`):
 * - Exact 2D OSM footprint with straight East wings, East courtyard notch,
 *   South projecting core, and rounded West auditorium drum
 * - 3-storey Brutalist-modernist concrete massing: continuous ribbon windows on
 *   ground floor, cantilevered upper balcony slabs with concrete parapets,
 *   wood-slatted soffits, and white horizontal tubular metal railings
 * - Solid vertical-ribbed 3rd-floor curved auditorium drum on the West end
 * - Recessed ground-floor piers under cantilevered East wings
 * - North main entrance porte-cochere with barrel-vaulted translucent canopy
 *   spanning over the service driveway to cylindrical outer columns, wood soffit,
 *   glass double doors, and NISMED / Dolores F. Hernandez STTC signage
 * - NW roadside "UP NISMED" travertine monument sign & entrance planter shrubs
 */
export function buildNISMED(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const texConcrete = makeStylizedConcreteTex('#b9b4aa', '#969187', 461);
  const texConcreteDark = makeStylizedConcreteTex('#8e8980', '#706c64', 462);
  const texTravertine = makeStylizedConcreteTex('#ded7c8', '#c6beae', 463);
  const texGlass = makeStylizedWindowGridTex(4, 2, 1.0, 1.0);

  const mats = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texConcrete, roughness: 0.90, flatShading: true }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texConcreteDark, roughness: 0.92, flatShading: true }),
    travertine: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTravertine, roughness: 0.85, flatShading: true }),
    woodSoffit: new THREE.MeshStandardMaterial({ color: 0x7c5638, roughness: 0.86, flatShading: true }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0x9b543c, roughness: 0.90, flatShading: true }),
    glassGrid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texGlass, roughness: 0.28, metalness: 0.22, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1c2329, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.65, metalness: 0.30, flatShading: true }),
    mullionAlum: new THREE.MeshStandardMaterial({ color: 0x6c7c7b, roughness: 0.55, metalness: 0.35, flatShading: true }),
    railWhite: new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.50, metalness: 0.35, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.92, flatShading: true }),
    canopyGlass: new THREE.MeshStandardMaterial({
      color: 0xdce6e8,
      roughness: 0.32,
      metalness: 0.12,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      flatShading: true
    })
  };

  const parts = new PartCollector({
    uvBuckets: { concrete: 0.38, concreteDark: 0.42, travertine: 0.5, glassGrid: 0.55 }
  });

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const flH = 0.35; // ~3.5m per storey
  const fl2Y = floorY + flH;
  const fl3Y = floorY + flH * 2;
  const wallTop = floorY + flH * 3; // +1.05
  const roofTop = wallTop + 0.09;   // +1.14

  // Local frame anchored along the straight North facade:
  // NE corner (-5.19, 23.03) -> NW straight corner (-12.20, 23.24)
  // Let origin be (-12.20, 23.24), +lx toward East (-5.19, 23.03), +lz toward South
  const ox = -12.20;
  const oz = 23.24;
  const dxN = -5.19 - (-12.20); // 7.01
  const dzN = 23.03 - 23.24;    // -0.21
  const ry = -Math.atan2(dzN, dxN); // ~ +0.030 rad
  const cosR = Math.cos(ry);
  const sinR = Math.sin(ry);
  const toWorld = (lx, lz) => [ox + lx * cosR + lz * sinR, oz - lx * sinR + lz * cosR];
  const addLocalBox = (bucket, w, botY, topY, d, lx, lz, extraRy = 0) => {
    const [wx, wz] = toWorld(lx, lz);
    parts.addGroundedBox(bucket, w, botY, topY, d, wx, wz, ry + extraRy);
  };

  // 1. Grounded plinth & main 3-storey core on exact OSM footprint
  parts.add('concreteDark', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('concrete', makeExtrudedRingGeo(outer, holes, floorY, wallTop));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, wallTop, roofTop - 0.04));

  // Terracotta tiled apron along North facade (clear of service road way-499040285 at z~22.65)
  addLocalBox('terracotta', 6.95, subBotY, floorY + 0.015, 0.24, 3.48, -0.13);

  // 2. Straight North & South wings: cantilevered balcony slabs, wood soffits,
  // concrete parapet walls, white tubular railings & recessed ribbon glazing
  const wingLen = 7.01;
  const wingDepth = 3.50;

  // Roof fascia overhang & top metal guardrail along straight North & South edges
  addLocalBox('concrete', wingLen + 0.14, wallTop - 0.02, roofTop, 0.26, wingLen * 0.5, -0.05);
  addLocalBox('woodSoffit', wingLen + 0.10, wallTop - 0.035, wallTop - 0.018, 0.22, wingLen * 0.5, -0.04);
  addLocalBox('concrete', wingLen + 0.14, wallTop - 0.02, roofTop, 0.26, wingLen * 0.5, wingDepth + 0.05);
  addLocalBox('railWhite', wingLen, roofTop, roofTop + 0.018, 0.016, wingLen * 0.5, -0.14);
  addLocalBox('railWhite', wingLen, roofTop + 0.045, roofTop + 0.062, 0.016, wingLen * 0.5, -0.14);

  // Floor 2 & Floor 3 cantilevered walkways + parapets + white railings on North & South
  for (const fy of [fl2Y, fl3Y]) {
    // North cantilevered slab + wood soffit + upturned concrete parapet + 2-bar white railing
    addLocalBox('concrete', wingLen + 0.10, fy - 0.02, fy + 0.03, 0.22, wingLen * 0.5, -0.05);
    addLocalBox('woodSoffit', wingLen + 0.08, fy - 0.032, fy - 0.018, 0.18, wingLen * 0.5, -0.04);
    addLocalBox('concreteDark', wingLen + 0.10, fy + 0.03, fy + 0.115, 0.045, wingLen * 0.5, -0.13);
    addLocalBox('railWhite', wingLen, fy + 0.115, fy + 0.130, 0.015, wingLen * 0.5, -0.13);
    addLocalBox('railWhite', wingLen, fy + 0.152, fy + 0.168, 0.015, wingLen * 0.5, -0.13);

    // South cantilevered slab + parapet + white railing
    addLocalBox('concrete', wingLen + 0.10, fy - 0.02, fy + 0.03, 0.22, wingLen * 0.5, wingDepth + 0.05);
    addLocalBox('concreteDark', wingLen + 0.10, fy + 0.03, fy + 0.115, 0.045, wingLen * 0.5, wingDepth + 0.13);
    addLocalBox('railWhite', wingLen, fy + 0.115, fy + 0.130, 0.015, wingLen * 0.5, wingDepth + 0.13);
    addLocalBox('railWhite', wingLen, fy + 0.152, fy + 0.168, 0.015, wingLen * 0.5, wingDepth + 0.13);
  }

  // Railing posts along North & South balconies
  const postCount = 20;
  for (let i = 0; i <= postCount; i++) {
    const lx = (i / postCount) * wingLen;
    for (const fy of [fl2Y, fl3Y]) {
      addLocalBox('railWhite', 0.016, fy + 0.115, fy + 0.168, 0.016, lx, -0.13);
      addLocalBox('railWhite', 0.016, fy + 0.115, fy + 0.168, 0.016, lx, wingDepth + 0.13);
    }
    addLocalBox('railWhite', 0.016, roofTop, roofTop + 0.062, 0.016, lx, -0.14);
  }

  // Ground-floor & upper-floor ribbon windows + structural pilasters on North & South
  const bays = 12;
  const bayW = (wingLen - 0.20) / bays;
  const entLx = 2.45; // Main entrance centered around lx = 2.45 (world x ~ -9.75)

  for (let i = 0; i < bays; i++) {
    const cxBay = 0.10 + (i + 0.5) * bayW;
    const isEntranceBay = Math.abs(cxBay - entLx) < 0.72;

    // North facade glazing
    if (!isEntranceBay) {
      // Ground floor ribbon window with aluminum frame & horizontal louver bar
      addLocalBox('glassGrid', bayW - 0.07, floorY + 0.13, fl2Y - 0.04, 0.024, cxBay, -0.012);
      addLocalBox('mullionAlum', bayW - 0.05, floorY + 0.125, floorY + 0.142, 0.036, cxBay, -0.015);
      addLocalBox('mullionAlum', bayW - 0.05, floorY + 0.22, floorY + 0.235, 0.034, cxBay, -0.015);
      addLocalBox('mullionAlum', 0.022, floorY + 0.13, fl2Y - 0.04, 0.034, cxBay, -0.015);
    }
    // Floor 2 & 3 recessed ribbon windows
    for (const fy of [fl2Y, fl3Y]) {
      addLocalBox('glassGrid', bayW - 0.07, fy + 0.11, fy + flH - 0.04, 0.024, cxBay, -0.012);
      addLocalBox('mullionAlum', 0.022, fy + 0.11, fy + flH - 0.04, 0.032, cxBay, -0.015);
    }

    // South facade glazing (skip projecting stair core lx ~ 1.7..2.5)
    const isSouthCore = cxBay > 1.55 && cxBay < 2.65;
    if (!isSouthCore) {
      addLocalBox('glassGrid', bayW - 0.07, floorY + 0.13, fl2Y - 0.04, 0.024, cxBay, wingDepth + 0.012);
      for (const fy of [fl2Y, fl3Y]) {
        addLocalBox('glassGrid', bayW - 0.07, fy + 0.11, fy + flH - 0.04, 0.024, cxBay, wingDepth + 0.012);
      }
    }
  }

  // Structural pilasters between bays (North & South)
  for (let i = 0; i <= bays; i++) {
    const px = 0.10 + i * bayW;
    addLocalBox('concrete', 0.065, floorY, wallTop, 0.05, px, -0.018);
    if (px < 1.55 || px > 2.65) {
      addLocalBox('concrete', 0.065, floorY, wallTop, 0.05, px, wingDepth + 0.018);
    }
  }

  // South projecting stairwell core (lx = 1.68..2.48, lz = 3.50..3.92) stacked vertical windows
  for (const wy of [floorY + 0.12, fl2Y + 0.08, fl3Y + 0.08]) {
    addLocalBox('glassGrid', 0.14, wy, wy + 0.20, 0.024, 2.08, wingDepth + 0.43);
    addLocalBox('mullionAlum', 0.16, wy - 0.01, wy + 0.01, 0.035, 2.08, wingDepth + 0.435);
  }

  // 3. East End Cantilevered Wings & Courtyard Notch (02_e_velasquez_street_h279.jpg)
  // North-East wing (lx ~ 5.75..7.01, lz ~ 0.0..1.05) & South-East wing (lz ~ 2.15..3.50)
  for (const fy of [fl2Y, fl3Y, wallTop]) {
    const isRoof = fy === wallTop;
    const hSlab = isRoof ? 0.09 : 0.11;
    // NE wing east face overhang
    addLocalBox('concrete', 0.16, fy - 0.02, fy + hSlab, 1.24, wingLen + 0.04, 0.58);
    // SE wing east face overhang
    addLocalBox('concrete', 0.16, fy - 0.02, fy + hSlab, 1.46, wingLen + 0.04, 2.82);
    if (!isRoof) {
      addLocalBox('railWhite', 0.015, fy + hSlab, fy + hSlab + 0.05, 1.22, wingLen + 0.10, 0.58);
      addLocalBox('railWhite', 0.015, fy + hSlab, fy + hSlab + 0.05, 1.44, wingLen + 0.10, 2.82);
    }
  }
  // Courtyard notch inner glazing & balcony ledges
  addLocalBox('glassGrid', 0.024, floorY + 0.12, fl2Y - 0.04, 0.80, 5.74, 1.60);
  addLocalBox('glassGrid', 0.024, fl2Y + 0.10, fl3Y - 0.04, 0.80, 5.74, 1.60);

  // 4. Rounded West Auditorium Drum (06_w_quirino_avenue_h90.jpg & 04_sw_service_h7.jpg)
  // Arc center around world (-11.82, 24.99), radius ~1.77
  const drumCx = -11.82;
  const drumCz = 24.99;
  const drumR = 1.77;
  const arcSteps = 18;
  // Angle from NW (-12.20, 23.24) counter-clockwise through West (-13.59, 24.94) to SW (-12.32, 26.75)
  const angStart = Math.atan2(23.24 - drumCz, -12.20 - drumCx); // ~ -1.78 rad
  const angEnd = Math.atan2(26.75 - drumCz, -12.32 - drumCx);   // ~ +1.85 rad
  // Sweep through PI (West)
  const sweep = -((Math.PI * 2) - (angEnd - angStart)); // negative sweep through -PI

  for (let i = 0; i < arcSteps; i++) {
    const t0 = i / arcSteps;
    const t1 = (i + 1) / arcSteps;
    const a0 = angStart + sweep * t0;
    const a1 = angStart + sweep * t1;
    const am = 0.5 * (a0 + a1);
    const segLen = drumR * Math.abs(a1 - a0) + 0.03;
    const segRot = -am + Math.PI * 0.5;
    const sx = drumCx + Math.cos(am) * (drumR + 0.01);
    const sz = drumCz + Math.sin(am) * (drumR + 0.01);

    // Ground-floor curved ribbon windows
    parts.addGroundedBox('glassGrid', segLen, floorY + 0.13, fl2Y - 0.04, 0.025, sx, sz, segRot);
    parts.addGroundedBox('mullionAlum', segLen, floorY + 0.21, floorY + 0.225, 0.036, sx, sz, segRot);

    // Floor 2 curved balcony slab + parapet + white railing + recessed corridor glass
    const bx = drumCx + Math.cos(am) * (drumR + 0.08);
    const bz = drumCz + Math.sin(am) * (drumR + 0.08);
    parts.addGroundedBox('concrete', segLen + 0.02, fl2Y - 0.02, fl2Y + 0.03, 0.18, bx, bz, segRot);
    parts.addGroundedBox('concreteDark', segLen + 0.02, fl2Y + 0.03, fl2Y + 0.11, 0.045, bx, bz, segRot);
    parts.addGroundedBox('railWhite', segLen, fl2Y + 0.11, fl2Y + 0.125, 0.015, bx, bz, segRot);
    parts.addGroundedBox('railWhite', segLen, fl2Y + 0.148, fl2Y + 0.163, 0.015, bx, bz, segRot);
    parts.addGroundedBox('glassGrid', segLen, fl2Y + 0.10, fl3Y - 0.04, 0.025, sx, sz, segRot);

    // Floor 3: Tall solid curved concrete auditorium drum with vertical concrete ribs
    const dx3 = drumCx + Math.cos(am) * (drumR + 0.08);
    const dz3 = drumCz + Math.sin(am) * (drumR + 0.08);
    parts.addGroundedBox('concrete', segLen + 0.02, fl3Y - 0.02, roofTop, 0.18, dx3, dz3, segRot);
    parts.addGroundedBox('railWhite', segLen, roofTop, roofTop + 0.018, 0.015, dx3, dz3, segRot);
    parts.addGroundedBox('railWhite', segLen, roofTop + 0.045, roofTop + 0.06, 0.015, dx3, dz3, segRot);

    // Vertical fluted concrete ribs on the 3rd-floor drum (2 ribs per arc segment)
    for (const rt of [0.25, 0.75]) {
      const ra = a0 + (a1 - a0) * rt;
      const rx = drumCx + Math.cos(ra) * (drumR + 0.175);
      const rz = drumCz + Math.sin(ra) * (drumR + 0.175);
      parts.addGroundedBox('concreteDark', 0.032, fl3Y + 0.02, roofTop - 0.02, 0.025, rx, rz, -ra + Math.PI * 0.5);
    }
  }

  // 5. Main North Entrance & Barrel-Vaulted Porte-Cochere (ring_h000 / h180 / h090 / h270)
  // Inner recessed glass double doors + two square concrete columns + wood-slatted soffit
  addLocalBox('interiorDark', 0.78, floorY + 0.02, fl2Y - 0.04, 0.14, entLx, 0.04);
  addLocalBox('glassGrid', 0.68, floorY + 0.02, fl2Y - 0.05, 0.03, entLx, -0.02);
  addLocalBox('frameDark', 0.03, floorY + 0.02, fl2Y - 0.05, 0.04, entLx, -0.025);
  addLocalBox('concrete', 0.12, floorY, fl2Y - 0.01, 0.12, entLx - 0.38, -0.14);
  addLocalBox('concrete', 0.12, floorY, fl2Y - 0.01, 0.12, entLx + 0.38, -0.14);

  // Flanking concrete entrance sign walls (left: NISMED, right: Dolores F. Hernandez STTC)
  addLocalBox('concrete', 0.62, floorY, fl2Y - 0.02, 0.08, entLx - 0.76, -0.02);
  addLocalBox('concrete', 0.62, floorY, fl2Y - 0.02, 0.08, entLx + 0.76, -0.02);

  // Flat entrance soffit + outer porte-cochere columns north of service driveway (lz = -0.88)
  addLocalBox('concrete', 1.65, fl2Y - 0.04, fl2Y + 0.02, 0.34, entLx, -0.18);
  addLocalBox('woodSoffit', 1.60, fl2Y - 0.048, fl2Y - 0.032, 0.30, entLx, -0.18);

  // Two cylindrical columns on north edge of driveway (lz = -0.88 -> world z ~ 22.30, clear of asphalt!)
  for (const colOffset of [-0.48, 0.48]) {
    const [cxCol, czCol] = toWorld(entLx + colOffset, -0.88);
    const colBase = getElevation(cxCol, czCol) - 0.12;
    parts.addCylinder('concrete', 0.055, 0.058, fl2Y - colBase, 10, cxCol, (colBase + fl2Y) * 0.5, czCol);
  }
  // Longitudinal beam connecting outer columns
  addLocalBox('concreteDark', 1.12, fl2Y - 0.04, fl2Y + 0.02, 0.10, entLx, -0.88);

  // Barrel-vaulted translucent canopy spanning between building (lz=-0.34) and outer beam (lz=-0.88)
  const archSegs = 8;
  const archSpan = 0.96;
  const archRise = 0.16;
  const archDepth = 0.56;
  const archCenterLz = -0.61;
  for (let i = 0; i < archSegs; i++) {
    const t0 = i / archSegs;
    const t1 = (i + 1) / archSegs;
    const a0 = Math.PI * t0;
    const a1 = Math.PI * t1;
    const am = 0.5 * (a0 + a1);
    const ax0 = -Math.cos(a0) * (archSpan * 0.5);
    const ay0 = Math.sin(a0) * archRise;
    const ax1 = -Math.cos(a1) * (archSpan * 0.5);
    const ay1 = Math.sin(a1) * archRise;
    const segW = Math.hypot(ax1 - ax0, ay1 - ay0) + 0.015;
    const segTilt = Math.atan2(ay1 - ay0, ax1 - ax0);
    const [wx, wz] = toWorld(entLx + 0.5 * (ax0 + ax1), archCenterLz);
    const wy = fl2Y + 0.01 + 0.5 * (ay0 + ay1);
    parts.addBox('canopyGlass', segW, 0.015, archDepth, wx, wy, wz, 0, ry, segTilt);
    // Steel arch ribs at front & back
    if (i % 2 === 0 || i === archSegs - 1) {
      parts.addBox('frameDark', segW, 0.026, 0.025, wx, wy - 0.005, wz, 0, ry, segTilt);
    }
  }

  // 6. NW Roadside "UP NISMED" Travertine Monument Sign (07_nw_quirino_avenue_h175.jpg)
  // Positioned beside the West driveway entrance, clear of Quirino Ave and service road
  const monX = -11.42;
  const monZ = 22.12;
  const monBaseY = getElevation(monX, monZ) - 0.10;
  const monRot = 0.55; // angled toward NW / Quirino Ave
  parts.addGroundedBox('travertine', 0.30, monBaseY, monBaseY + 0.29, 0.065, monX, monZ, monRot);
  parts.addGroundedBox('terracotta', 0.32, monBaseY, monBaseY + 0.04, 0.11, monX, monZ, monRot);

  // 7. Shrubs & Planters (driveway planter & monument bed)
  const foliage = new FoliageCollector(46918);
  const [pX0, pZ0] = toWorld(entLx - 0.55, -0.95);
  const [pX1, pZ1] = toWorld(entLx + 0.55, -0.95);
  foliage.addHedgeLine(pX0, pZ0, pX1, pZ1, getElevation(pX0, pZ0), 0.06, 0.07);
  foliage.addHedgeLine(monX - 0.12, monZ - 0.08, monX + 0.12, monZ + 0.06, monBaseY + 0.04, 0.05, 0.06);

  const group = parts.buildGroup(`NISMED_${b.id}`, mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  // 8. Crisp Signage Meshes
  // Left entrance wall sign: NISMED full name
  const [s1x, s1z] = toWorld(entLx - 0.76, -0.065);
  const signMain = makeFacadeSign('NATIONAL INSTITUTE FOR SCIENCE AND', 0.54, 0.14, {
    subtitle: 'MATHEMATICS EDUCATION DEVELOPMENT',
    color: '#d4b468',
    fontWeight: '700',
    align: 'left'
  });
  signMain.position.set(s1x, floorY + 0.18, s1z);
  signMain.rotation.y = ry + Math.PI;
  group.add(signMain);

  // Right entrance wall sign: Dolores F. Hernandez STTC
  const [s2x, s2z] = toWorld(entLx + 0.76, -0.065);
  const signSttc = makeFacadeSign('Dolores F. Hernandez', 0.52, 0.14, {
    subtitle: 'SCIENCE TEACHER TRAINING CENTER',
    color: '#d4b468',
    fontWeight: '700',
    align: 'left'
  });
  signSttc.position.set(s2x, floorY + 0.18, s2z);
  signSttc.rotation.y = ry + Math.PI;
  group.add(signSttc);

  // Roadside monument sign: "UP NISMED"
  const monSign = makeFacadeSign('UP NISMED', 0.25, 0.11, {
    color: '#46413b',
    fontWeight: '700'
  });
  monSign.position.set(monX - Math.sin(monRot) * 0.036, monBaseY + 0.15, monZ - Math.cos(monRot) * 0.036);
  monSign.rotation.y = monRot + Math.PI;
  group.add(monSign);

  return group;
}
