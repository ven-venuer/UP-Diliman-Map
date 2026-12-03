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

export function buildDiliMall(b) {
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

  const wallH = 1.36;
  const topY = floorY + wallH;
  const parts = new PartCollector();

  // Contemporary 4-story open-corridor white concrete mall matching exact 6-vertex OSM polygon
  addFootprintFacade(parts, outer, holes, {
    floorY,
    subBotY,
    wallH,
    stories: 4,
    bayTarget: 0.92,
    windowStyle: 'ribbon',
    dentils: false,
    plinthMat: 'plinth',
    wallMat: 'whiteConcrete',
    glassMat: 'galleryShadow',
    seamMat: 'slabEdge',
    pilasterMat: 'pierWhite',
    mullionMat: 'railGray',
    spandrelMat: 'railGray',
    capitalMat: 'slabEdge',
    hoodMat: 'slabEdge',
    roofMat: 'roofDeck',
    eaveDarkMat: 'eaveDark',
    eaveProtrude: 0.1,
    hasPlinth: true,
    hasFlatRoof: false
  });

  // Flat parapet deck + stepped penthouse utility core
  parts.add('pierWhite', makeExtrudedRingGeo(outer, holes, topY, topY + 0.12));
  parts.add('roofDeck', makeExtrudedRingGeo(outer, holes, topY + 0.06, topY + 0.11));
  parts.addGroundedBox('whiteConcrete', spanX * 0.34, topY + 0.08, topY + 0.30, spanZ * 0.48, cx, cz);
  parts.addGroundedBox('roofDeck', spanX * 0.36, topY + 0.30, topY + 0.35, spanZ * 0.5, cx, cz);

  // Maroon signage board backing along South Laurel Ave main facade
  const ent = findEntranceEdge(outer, cx, cz, 0, 1);
  if (ent) {
    const signW = Math.min(3.2, ent.len * 0.55);
    parts.addBox(
      'maroonFascia',
      signW,
      0.34,
      0.08,
      ent.midX + ent.nx * 0.1,
      topY - 0.08,
      ent.midZ + ent.nz * 0.1,
      0,
      ent.rotY,
      0
    );

    // Sidewalk waiting shed / covered canopy shelter on Laurel Ave edge
    const shedX = ent.midX + ent.nx * 0.78;
    const shedZ = ent.midZ + ent.nz * 0.78;
    parts.addGroundedBox('plinth', 1.85, subBotY, floorY + 0.05, 0.55, shedX, shedZ, ent.rotY);
    parts.addBox('steelShelter', 1.75, 0.06, 0.5, shedX, floorY + 0.46, shedZ, 0, ent.rotY, 0);
    for (const s of [-0.72, 0.72]) {
      parts.addGroundedBox(
        'steelShelter',
        0.06,
        floorY + 0.05,
        floorY + 0.46,
        0.06,
        shedX + ent.tx * s,
        shedZ + ent.tz * s
      );
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0xbcb9b2, roughness: 0.9, flatShading: true }),
    whiteConcrete: new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.84, flatShading: true }),
    pierWhite: new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.8, flatShading: true }),
    slabEdge: new THREE.MeshStandardMaterial({ color: 0xe3e1da, roughness: 0.82, flatShading: true }),
    galleryShadow: new THREE.MeshStandardMaterial({ color: 0x202730, roughness: 0.52, metalness: 0.15, flatShading: true }),
    railGray: new THREE.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.65, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x9e9d98, roughness: 0.9, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x292d33, roughness: 0.9, flatShading: true }),
    maroonFascia: new THREE.MeshStandardMaterial({ color: 0x7b1113, roughness: 0.7, flatShading: true }),
    steelShelter: new THREE.MeshStandardMaterial({ color: 0x2d333b, roughness: 0.72, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'dilimall', mats);

  if (ent) {
    const sign = makeFacadeSign('DILIMALL', 2.8, 0.3, {
      color: '#ffffff',
      bgColor: null,
      fontScale: 1.05
    });
    sign.position.set(
      ent.midX + ent.nx * 0.16,
      topY - 0.08,
      ent.midZ + ent.nz * 0.16
    );
    sign.rotation.y = ent.faceYaw;
    group.add(sign);
  }

  return group;
}
