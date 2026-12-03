import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  findEntranceEdge,
  addFootprintFacade,
  makeFacadeSign
} from './landmarkUtils.js';

export function buildUniversityTheater(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const elev = getFootprintElevationRange(outer);
  const minY = elev.minY ?? 0;
  const maxY = elev.maxY ?? minY;
  const floorY = maxY + 0.04;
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
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const wallH = 1.24;
  const topY = floorY + wallH;
  const parts = new PartCollector();

  // Exact 22-vertex OSM auditorium footprint in warm terracotta brick (matching 04_s_osme_a_avenue_h360.jpg)
  addFootprintFacade(parts, outer, holes, {
    floorY,
    subBotY,
    wallH,
    stories: 3,
    bayTarget: 1.05,
    windowStyle: 'punched',
    dentils: false,
    plinthMat: 'plinth',
    wallMat: 'brick',
    glassMat: 'darkGlass',
    seamMat: 'spandrel',
    pilasterMat: 'brickTrim',
    mullionMat: 'mullion',
    spandrelMat: 'concreteWall',
    capitalMat: 'fascia',
    hoodMat: 'fascia',
    roofMat: 'roofDeck',
    eaveDarkMat: 'eaveDark',
    eaveProtrude: 0.06,
    hasPlinth: true,
    hasFlatRoof: false
  });

  // Upper parapet coping + dark flat roof matching exact 22-vertex footprint
  parts.add('fascia', makeExtrudedRingGeo(outer, holes, topY - 0.16, topY + 0.04));
  parts.add('roofDeck', makeExtrudedRingGeo(outer, holes, topY + 0.04, topY + 0.1));

  // Rear / North red-brick stage fly tower cleanly within rear half
  const flyW = Math.min(spanX * 0.52, 2.95);
  const flyD = Math.min(spanZ * 0.34, 3.15);
  const flyX = cx;
  const flyZ = cz - spanZ * 0.16;
  const flyTop = topY + 0.68;
  parts.addGroundedBox('brick', flyW, topY, flyTop, flyD, flyX, flyZ);
  parts.addGroundedBox('fascia', flyW + 0.12, flyTop - 0.14, flyTop + 0.05, flyD + 0.12, flyX, flyZ);
  parts.addGroundedBox('roofDeck', flyW * 0.86, flyTop + 0.05, flyTop + 0.12, flyD * 0.86, flyX, flyZ);

  // Grand South entrance facing Osmena Ave (roadDir: [0, 1]) per theater_drive/04_s_osme_a_avenue_h360.jpg
  const ent = findEntranceEdge(outer, cx, cz, 0, 1);
  if (ent) {
    const centerW = Math.min(Math.max(ent.len * 0.58, 2.4), 3.1);
    const frontX = ent.midX + ent.nx * 0.22;
    const frontZ = ent.midZ + ent.nz * 0.22;

    // Wide low entrance stairs & granite landing spanning South plaza
    parts.addGroundedBox('plinth', centerW + 0.7, subBotY, floorY + 0.1, 0.95, ent.midX + ent.nx * 0.45, ent.midZ + ent.nz * 0.45, ent.rotY);
    parts.addGroundedBox('plinth', centerW + 0.45, floorY + 0.1, floorY + 0.18, 0.55, ent.midX + ent.nx * 0.28, ent.midZ + ent.nz * 0.28, ent.rotY);

    // Twin monumental terracotta-brick flanking stairwell towers left & right of South lobby
    const towerW = Math.min(1.15, spanX * 0.2);
    const towerD = 1.25;
    const towerOff = centerW * 0.5 + towerW * 0.52;
    const towerTop = topY + 0.28;
    for (const side of [-1, 1]) {
      const tx = ent.midX + ent.tx * (towerOff * side) - ent.nx * 0.26;
      const tz = ent.midZ + ent.tz * (towerOff * side) - ent.nz * 0.26;
      parts.addGroundedBox('brick', towerW, subBotY, towerTop, towerD, tx, tz, ent.rotY);
      parts.addGroundedBox('fascia', towerW + 0.08, towerTop, towerTop + 0.07, towerD + 0.08, tx, tz, ent.rotY);
    }

    // Recessed grey pebble-wash concrete center lobby block with 3 tall dark glass bays + 4 vertical fins
    parts.addGroundedBox('concreteWall', centerW, floorY + 0.18, topY + 0.2, 0.46, ent.midX, ent.midZ, ent.rotY);
    parts.addGroundedBox('roofDeck', centerW + 0.08, topY + 0.04, topY + 0.28, 0.56, ent.midX, ent.midZ, ent.rotY);
    for (let k = 0; k < 3; k++) {
      const u = (k - 1) * (centerW * 0.29);
      const gx = ent.midX + ent.tx * u + ent.nx * 0.21;
      const gz = ent.midZ + ent.tz * u + ent.nz * 0.21;
      parts.addGroundedBox('darkGlass', centerW * 0.23, floorY + 0.68, topY - 0.08, 0.1, gx, gz, ent.rotY);
      parts.addGroundedBox('darkGlass', centerW * 0.24, floorY + 0.16, floorY + 0.52, 0.12, gx, gz, ent.rotY);
    }
    for (let f = 0; f < 4; f++) {
      const u = (-0.5 + f / 3) * (centerW * 0.92);
      const fx = ent.midX + ent.tx * u + ent.nx * 0.24;
      const fz = ent.midZ + ent.tz * u + ent.nz * 0.24;
      parts.addGroundedBox('fascia', 0.12, floorY + 0.60, topY + 0.04, 0.18, fx, fz, ent.rotY);
    }

    // Projecting thick grey pebble-wash concrete porte-cochere slab canopy
    const canopyD = 0.78;
    const cX = ent.midX + ent.nx * (canopyD * 0.55);
    const cZ = ent.midZ + ent.nz * (canopyD * 0.55);
    parts.addBox('concreteWall', centerW + 0.24, 0.18, canopyD, cX, floorY + 0.58, cZ, 0, ent.rotY, 0);
    parts.addBox('eaveDark', centerW + 0.12, 0.05, canopyD * 0.92, cX, floorY + 0.47, cZ, 0, ent.rotY, 0);
  }

  // West pebble-wash concrete fascia canopy + louvre bay accent facing service road (06_w_service_h90.jpg)
  const westEnt = findEntranceEdge(outer, cx, cz, -1, 0);
  if (westEnt && westEnt.len > 1.0) {
    const wLen = Math.min(westEnt.len * 0.58, 2.2);
    const wx = westEnt.midX + westEnt.nx * 0.28;
    const wz = westEnt.midZ + westEnt.nz * 0.28;
    parts.addBox('concreteWall', wLen, 0.28, 0.52, wx, floorY + 0.72, wz, 0, westEnt.rotY, 0);
    parts.addGroundedBox('brick', wLen * 0.75, floorY + 0.04, floorY + 0.56, 0.14, westEnt.midX + westEnt.nx * 0.04, westEnt.midZ + westEnt.nz * 0.04, westEnt.rotY);
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x9f9b94, roughness: 0.92, flatShading: true }),
    brick: new THREE.MeshStandardMaterial({ color: 0xb05139, roughness: 0.86, flatShading: true }),
    brickTrim: new THREE.MeshStandardMaterial({ color: 0x9d442f, roughness: 0.86, flatShading: true }),
    concreteWall: new THREE.MeshStandardMaterial({ color: 0x8e8980, roughness: 0.9, flatShading: true }),
    fascia: new THREE.MeshStandardMaterial({ color: 0xa6a096, roughness: 0.88, flatShading: true }),
    darkGlass: new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.38, metalness: 0.22, flatShading: true }),
    mullion: new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.7, flatShading: true }),
    spandrel: new THREE.MeshStandardMaterial({ color: 0x7b766f, roughness: 0.9, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x5c5954, roughness: 0.92, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x242220, roughness: 0.92, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'university-theater', mats);

  if (ent) {
    const sign = makeFacadeSign('UNIVERSITY THEATER', 2.15, 0.24, {
      color: '#f5f2eb',
      bgColor: '#693428',
      fontScale: 0.92
    });
    sign.position.set(
      ent.midX + ent.nx * 0.97,
      floorY + 0.58,
      ent.midZ + ent.nz * 0.97
    );
    sign.rotation.y = ent.faceYaw;
    group.add(sign);
  }

  return group;
}
