import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  findEntranceEdge,
  makeFacadeSign
} from './landmarkUtils.js';

export function buildParishChapel(b) {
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
  const radiusX = (maxX - minX) * 0.5;
  const radiusZ = (maxZ - minZ) * 0.5;
  const rBase = Math.min(radiusX, radiusZ);

  const parts = new PartCollector();

  // Circular Locsin podium base matching exact 29-vertex OSM footprint
  parts.add('stoneBase', makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.14));
  parts.addCylinder('plinth', rBase * 0.92, rBase * 0.95, 0.14, 24, cx, floorY + 0.2, cz);

  // Inner circular sanctuary stained-glass / louvered liturgical drum
  const drumTop = floorY + 0.72;
  parts.addCylinder('stainedGlass', rBase * 0.72, rBase * 0.72, 0.50, 24, cx, floorY + 0.44, cz);
  // Thin perimeter concrete eave ring cantilevered over altar ambulatory
  parts.addCylinder('domeWhite', rBase * 0.94, rBase * 0.96, 0.08, 24, cx, drumTop - 0.06, cz);
  parts.addCylinder('eaveDark', rBase * 0.91, rBase * 0.91, 0.05, 24, cx, drumTop - 0.1, cz);

  // 16 signature Locsin perimeter concrete structural piers radiating around circular base
  const numPiers = 16;
  const pierR = rBase * 0.89;
  for (let i = 0; i < numPiers; i++) {
    const a = (i / numPiers) * Math.PI * 2;
    const px = cx + Math.cos(a) * pierR;
    const pz = cz + Math.sin(a) * pierR;
    parts.addGroundedBox('pierConcrete', 0.12, floorY + 0.18, drumTop + 0.05, 0.24, px, pz, -a);
  }

  // Iconic thin-shell white concrete dome (Locsin shell profile via scaled half-sphere)
  const domeGeo = new THREE.SphereGeometry(rBase * 0.86, 24, 9, 0, Math.PI * 2, 0, Math.PI * 0.42);
  domeGeo.scale(radiusX / rBase, 0.48, radiusZ / rBase);
  domeGeo.translate(cx, drumTop - 0.30, cz);
  parts.add('domeWhite', domeGeo);

  // Skylight oculus lantern ring + lit core + bronze/white rooftop cross at apex
  const apexY = drumTop - 0.30 + rBase * 0.86 * 0.48;
  parts.addCylinder('pierConcrete', rBase * 0.2, rBase * 0.22, 0.14, 16, cx, apexY - 0.04, cz);
  parts.addCylinder('stainedGlass', rBase * 0.17, rBase * 0.17, 0.06, 16, cx, apexY + 0.03, cz);
  parts.addBox('crossMetal', 0.05, 0.36, 0.05, cx, apexY + 0.22, cz);
  parts.addBox('crossMetal', 0.22, 0.05, 0.05, cx, apexY + 0.28, cz);

  // East curved emerald-green corrugated covered entrance walkway facing F. Agoncillo St
  const ent = findEntranceEdge(outer, cx, cz, 1, 0);
  const entX = ent ? ent.midX : cx + rBase * 0.92;
  const entZ = ent ? ent.midZ : cz;
  const walkLen = 1.35;
  const walkW = 0.86;
  const wx = entX + walkLen * 0.45;
  const wz = entZ;
  parts.addGroundedBox('stoneBase', walkLen, subBotY, floorY + 0.08, walkW + 0.1, wx, wz);
  const archRoof = new THREE.CylinderGeometry(walkW * 0.5, walkW * 0.5, walkLen, 10, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
  archRoof.rotateZ(Math.PI * 0.5);
  archRoof.rotateX(-Math.PI * 0.5);
  archRoof.translate(wx, floorY + 0.14, wz);
  parts.add('greenAwning', archRoof);

  for (const dx of [-0.45, 0.05, 0.55]) {
    for (const side of [-1, 1]) {
      parts.addGroundedBox('darkPost', 0.05, floorY + 0.08, floorY + 0.50, 0.05, wx + dx, wz + side * (walkW * 0.42));
    }
  }

  const mats = {
    stoneBase: new THREE.MeshStandardMaterial({ color: 0xaaa59c, roughness: 0.92, flatShading: true }),
    plinth: new THREE.MeshStandardMaterial({ color: 0xd0ccc2, roughness: 0.88, flatShading: true }),
    pierConcrete: new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.82, flatShading: true }),
    domeWhite: new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.78, flatShading: true }),
    stainedGlass: new THREE.MeshStandardMaterial({ color: 0x1d2938, roughness: 0.35, metalness: 0.25, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x2a2926, roughness: 0.9, flatShading: true }),
    greenAwning: new THREE.MeshStandardMaterial({ color: 0x1f6e49, roughness: 0.68, flatShading: true, side: THREE.DoubleSide }),
    darkPost: new THREE.MeshStandardMaterial({ color: 0x26322b, roughness: 0.85, flatShading: true }),
    crossMetal: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.45, metalness: 0.45, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'parish-holy-sacrifice', mats);

  const sign = makeFacadeSign('PARISH OF THE HOLY SACRIFICE', 0.96, 0.12, {
    color: '#ffffff',
    bgColor: '#1f6e49',
    fontScale: 0.85
  });
  sign.position.set(wx + walkLen * 0.50 + 0.02, floorY + 0.44, wz);
  sign.rotation.y = Math.PI * 0.5;
  group.add(sign);

  return group;
}
