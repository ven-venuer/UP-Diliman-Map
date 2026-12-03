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

export function buildVargasMuseum(b) {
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

  const wallH = 1.18;
  const topY = floorY + wallH;
  const parts = new PartCollector();

  // Wide elevated terrace podium around the footprint + stepped border
  parts.addGroundedBox('terrace', spanX + 0.64, subBotY, floorY + 0.06, spanZ + 0.64, cx, cz);
  parts.addGroundedBox('plinth', spanX + 0.34, floorY + 0.06, floorY + 0.16, spanZ + 0.34, cx, cz);

  // Exact polygon core walls with bronze curtain gallery glass + upper modern concrete panels
  addFootprintFacade(parts, outer, holes, {
    floorY: floorY + 0.16,
    subBotY: floorY + 0.06,
    wallH: wallH - 0.16,
    stories: 2,
    bayTarget: 0.62,
    windowStyle: 'curtain',
    dentils: false,
    plinthMat: 'plinth',
    wallMat: 'wall',
    glassMat: 'glass',
    seamMat: 'wall',
    pilasterMat: 'column',
    mullionMat: 'mullion',
    spandrelMat: 'spandrel',
    capitalMat: 'frieze',
    hoodMat: 'wall',
    roofMat: 'frieze',
    eaveDarkMat: 'eaveDark',
    eaveProtrude: 0.06,
    hasPlinth: false,
    hasFlatRoof: false
  });

  // Bold monumental overhang attic frieze band + flat modernist roof deck matching footprint + slight colonnade collar
  parts.addGroundedBox('frieze', spanX + 0.38, topY - 0.32, topY + 0.06, spanZ + 0.38, cx, cz);
  parts.add('roofDeck', makeExtrudedRingGeo(outer, holes, topY + 0.02, topY + 0.08));
  parts.addGroundedBox('roofDeck', spanX * 0.55, topY + 0.06, topY + 0.18, spanZ * 0.55, cx, cz);

  // Free-standing full-height monumental rectangular perimeter piers (per 03_ne_service_h224.jpg)
  const colW = 0.12;
  const colBot = floorY + 0.14;
  const colTop = topY - 0.28;
  const insetOffX = spanX * 0.5 + 0.13;
  const insetOffZ = spanZ * 0.5 + 0.13;
  const nX = 5;
  const nZ = 5;
  for (let i = 0; i < nX; i++) {
    const px = -insetOffX + (i / (nX - 1)) * (insetOffX * 2);
    parts.addGroundedBox('column', colW, colBot, colTop, colW, cx + px, cz - insetOffZ);
    parts.addGroundedBox('column', colW, colBot, colTop, colW, cx + px, cz + insetOffZ);
  }
  for (let j = 1; j < nZ - 1; j++) {
    const pz = -insetOffZ + (j / (nZ - 1)) * (insetOffZ * 2);
    parts.addGroundedBox('column', colW, colBot, colTop, colW, cx - insetOffX, cz + pz);
    parts.addGroundedBox('column', colW, colBot, colTop, colW, cx + insetOffX, cz + pz);
  }

  // Low concrete planter/parapet walls along terrace perimeter corners + NE Museum Cafe corner enclosure
  parts.addGroundedBox('parapet', 0.92, floorY + 0.06, floorY + 0.32, 0.12, cx - insetOffX + 0.38, cz - insetOffZ);
  parts.addGroundedBox('parapet', 0.12, floorY + 0.06, floorY + 0.32, 0.92, cx - insetOffX, cz - insetOffZ + 0.38);
  parts.addGroundedBox('parapet', 0.92, floorY + 0.06, floorY + 0.32, 0.12, cx + insetOffX - 0.38, cz + insetOffZ);
  parts.addGroundedBox('parapet', 0.96, floorY + 0.06, floorY + 0.48, 0.12, cx + insetOffX - 0.42, cz - insetOffZ);
  parts.addGroundedBox('parapet', 0.12, floorY + 0.06, floorY + 0.48, 0.96, cx + insetOffX, cz - insetOffZ + 0.42);

  // Main East entrance steps facing M. Roxas Ave / Service road (roadDir: [1, 0.03])
  const ent = findEntranceEdge(outer, cx, cz, 1, 0.03);
  if (ent) {
    const stepW = Math.min(1.65, ent.len * 0.72);
    for (let s = 0; s < 3; s++) {
      const sd = 0.28 + (2 - s) * 0.12;
      const sx = ent.midX + ent.nx * (0.28 + sd * 0.5);
      const sz = ent.midZ + ent.nz * (0.28 + sd * 0.5);
      parts.addGroundedBox('terrace', stepW, subBotY, floorY + 0.05 + s * 0.04, 0.16, sx, sz, ent.rotY);
    }
  }

  const mats = {
    terrace: new THREE.MeshStandardMaterial({ color: 0xb7b3aa, roughness: 0.92, flatShading: true }),
    plinth: new THREE.MeshStandardMaterial({ color: 0xc5c1b8, roughness: 0.9, flatShading: true }),
    wall: new THREE.MeshStandardMaterial({ color: 0xe3e0d9, roughness: 0.85, flatShading: true }),
    column: new THREE.MeshStandardMaterial({ color: 0xdad7cf, roughness: 0.82, flatShading: true }),
    frieze: new THREE.MeshStandardMaterial({ color: 0xefece5, roughness: 0.8, flatShading: true }),
    parapet: new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.88, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1c2329, roughness: 0.32, metalness: 0.3, flatShading: true }),
    mullion: new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.7, flatShading: true }),
    spandrel: new THREE.MeshStandardMaterial({ color: 0xc9c5bc, roughness: 0.86, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0xa4a097, roughness: 0.9, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.9, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'vargas-museum', mats);

  if (ent) {
    const sign = makeFacadeSign('VARGAS MUSEUM', 1.65, 0.24, {
      color: '#2b2a28',
      bgColor: null,
      fontScale: 0.95
    });
    sign.position.set(
      cx + spanX * 0.5 + 0.21,
      topY - 0.13,
      cz
    );
    sign.rotation.y = Math.PI * 0.5;
    group.add(sign);
  }

  return group;
}
