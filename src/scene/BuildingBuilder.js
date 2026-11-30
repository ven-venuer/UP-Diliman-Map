import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BACKGROUND_BUILDINGS, BUILDINGS, CATEGORIES } from '../data/campusCatalog.js';
import { ELEVATION_STATS, TERRAIN_BOUNDS, getElevation } from '../data/elevation.js';
import { buildPalmaHall } from './landmarks/PalmaHall.js';
import { buildQuezonHall } from './landmarks/QuezonHall.js';
import { buildCarillonTower } from './landmarks/CarillonTower.js';
import { buildMelchorHall } from './landmarks/MelchorHall.js';
import { buildMalcolmHall } from './landmarks/MalcolmHall.js';
import { buildGonzalesHall } from './landmarks/GonzalesHall.js';
import { buildBenitezHall } from './landmarks/BenitezHall.js';
import { buildVinzonsHall } from './landmarks/VinzonsHall.js';
import { buildNIP } from './landmarks/NIP.js';
import { buildIChem } from './landmarks/IChem.js';
import { buildIMath } from './landmarks/IMath.js';
import { buildIMMBAN } from './landmarks/IMMBAN.js';
import { buildCSLibrary } from './landmarks/CSLibrary.js';
import { buildNIMBB } from './landmarks/NIMBB.js';
import { buildNIGS } from './landmarks/NIGS.js';
import { buildICE } from './landmarks/ICE.js';
import { buildDMMME } from './landmarks/DMMME.js';
import { buildPalmaPavilion, buildPavilionConnector } from './landmarks/PalmaPavilions.js';
import { buildVargasMuseum } from './landmarks/VargasMuseum.js';
import { buildUniversityTheater } from './landmarks/UniversityTheater.js';
import { buildParishChapel } from './landmarks/ParishChapel.js';
import { buildDiliMall } from './landmarks/DiliMall.js';
import { buildUPGrandstand } from './landmarks/UPGrandstand.js';
import { buildCALNew } from './landmarks/CALNew.js';
import { buildAbelardoHall } from './landmarks/AbelardoHall.js';
import { buildPlaridelHall } from './landmarks/PlaridelHall.js';
import { buildBocoboHall } from './landmarks/BocoboHall.js';
import { buildSchoolOfEconomics } from './landmarks/SchoolOfEconomics.js';
import { buildVirataSchoolBusiness } from './landmarks/VirataSchoolBusiness.js';

const STANDALONE_CUSTOM_MODELS = new Set([
  'palma',
  'quezon',
  'carillon',
  'melchor',
  'malcolm',
  'gonzales',
  'benitez',
  'vinzons',
  'nip',
  'ichem',
  'ichem-research',
  'imath',
  'immban',
  'cslib',
  'csadmin',
  'nimbb',
  'nigs',
  'ice',
  'dmmme',
  'pavilion-1',
  'pavilion-2',
  'pavilion-3',
  'pavilion-4',
  'pavilion-connector',
  'vargas',
  'theater',
  'parish',
  'dilimall',
  'grandstand',
  'cal',
  'abelardo',
  'plaridel',
  'bocobo',
  'economics',
  'vsb'
]);

function ensureWinding(ring, wantClockwise) {
  const vecs = ring.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(vecs) !== wantClockwise) {
    vecs.reverse();
  }
  return vecs;
}

function getBuildingElevationRange(outer, cx, cz) {
  const baseY = getElevation(cx, cz);
  let minY = baseY;
  let maxY = baseY;
  const len = outer.length;
  for (let i = 0; i < len; i++) {
    const [x0, z0] = outer[i];
    const y0 = getElevation(x0, z0);
    if (y0 < minY) minY = y0;
    if (y0 > maxY) maxY = y0;

    const [x1, z1] = outer[(i + 1) % len];
    const ym = getElevation(0.5 * (x0 + x1), 0.5 * (z0 + z1));
    if (ym < minY) minY = ym;
    if (ym > maxY) maxY = ym;
  }
  return { baseY, minY, maxY };
}

function computeBuildingVerticalSpan(outer, h, cx, cz) {
  const { baseY, minY, maxY } = getBuildingElevationRange(outer, cx, cz);
  const nominalH = h || 1.2;
  // Ground floor sits cleanly above highest uphill terrain corner while foundation extends below downhill side
  const groundFloorY = maxY + 0.06;
  const topY = groundFloorY + nominalH;
  const botY = minY - 0.95;
  return { baseY, groundFloorY, minY, maxY, topY, botY, extrudeH: topY - botY };
}

function buildExtrudedParts(outer, holes, h, cx, cz) {
  const shape = new THREE.Shape(ensureWinding(outer, false));
  for (const hole of holes || []) {
    if (hole && hole.length >= 3) {
      shape.holes.push(new THREE.Path(ensureWinding(hole, true)));
    }
  }

  const { baseY, groundFloorY, minY, maxY, topY, botY, extrudeH } = computeBuildingVerticalSpan(outer, h, cx, cz);
  const raw = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeH,
    bevelEnabled: false,
    curveSegments: 4
  });
  raw.rotateX(Math.PI / 2);
  raw.translate(0, topY, 0);

  const geo = raw.index ? raw.toNonIndexed() : raw;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  const roofPos = [];
  const roofNorm = [];
  const roofUv = [];

  const wallPos = [];
  const wallNorm = [];
  const wallUv = [];

  for (let i = 0; i < pos.count; i += 3) {
    const ny = norm.getY(i);
    if (ny > 0.65) {
      for (let k = 0; k < 3; k++) {
        const px = pos.getX(i + k);
        const py = pos.getY(i + k);
        const pz = pos.getZ(i + k);
        roofPos.push(px, py, pz);
        roofNorm.push(norm.getX(i + k), ny, norm.getZ(i + k));
        roofUv.push((px - cx) * 0.32, (pz - cz) * 0.32);
      }
    } else if (ny < -0.65) {
      continue;
    } else {
      const nx = norm.getX(i);
      const nz = norm.getZ(i);
      const tLen = Math.hypot(nx, nz) || 1;
      const tx = -nz / tLen;
      const tz = nx / tLen;
      for (let k = 0; k < 3; k++) {
        const px = pos.getX(i + k);
        const py = pos.getY(i + k);
        const pz = pos.getZ(i + k);
        wallPos.push(px, py, pz);
        wallNorm.push(norm.getX(i + k), norm.getY(i + k), norm.getZ(i + k));
        wallUv.push((px * tx + pz * tz) * 0.24, (py - groundFloorY) * 0.58);
      }
    }
  }

  raw.dispose();

  const makeGeo = (p, n, u) => {
    if (p.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    return g;
  };

  return {
    roofGeo: makeGeo(roofPos, roofNorm, roofUv),
    wallGeo: makeGeo(wallPos, wallNorm, wallUv),
    baseY,
    groundFloorY,
    minY,
    maxY,
    topY,
    botY
  };
}

function ringBounds(outer) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };
}

/**
 * Intersects a building polygon at a given axis line (e.g., x = coord returning [minZ, maxZ],
 * or z = coord returning [minX, maxX]) so porticos & steps attach flush against recessed wings.
 */
function intersectPolygonAtCoord(outer, axis, coord) {
  const hits = [];
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const p0 = axis === 'z' ? a[0] : a[1];
    const q0 = axis === 'z' ? a[1] : a[0];
    const p1 = axis === 'z' ? b[0] : b[1];
    const q1 = axis === 'z' ? b[1] : b[0];
    if (p0 === p1) continue;
    if ((p0 <= coord && p1 >= coord) || (p1 <= coord && p0 >= coord)) {
      const t = (coord - p0) / (p1 - p0);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      hits.push({ val: q0 + t * (q1 - q0), dx, dz });
    }
  }
  if (hits.length === 0) return null;
  let minHit = hits[0];
  let maxHit = hits[0];
  for (const h of hits) {
    if (h.val < minHit.val) minHit = h;
    if (h.val > maxHit.val) maxHit = h;
  }
  return { min: minHit.val, max: maxHit.val, minHit, maxHit };
}

function wallAngleFromSegment(dx, dz) {
  let sx = dx;
  let sz = dz;
  if (sx < 0) {
    sx = -sx;
    sz = -sz;
  }
  return Math.atan2(-sz, sx);
}

function findFlushPortalPlacement(outer, bounds, axis, centerCoord, side) {
  const centerHit = intersectPolygonAtCoord(outer, axis, centerCoord);
  if (centerHit) {
    const chosen = side === 'min' ? centerHit.minHit : centerHit.maxHit;
    return {
      coord: centerCoord,
      wall: chosen.val,
      angle: wallAngleFromSegment(chosen.dx, chosen.dz)
    };
  }
  return {
    coord: centerCoord,
    wall: side === 'min'
      ? (axis === 'z' ? bounds.minZ : bounds.minX)
      : (axis === 'z' ? bounds.maxZ : bounds.maxX),
    angle: 0
  };
}

function expandRing(ring, amount) {
  if (!ring || ring.length < 3) return ring;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of ring) {
    cx += x;
    cz += z;
  }
  cx /= ring.length;
  cz /= ring.length;
  return ring.map(([x, z]) => {
    const dx = x - cx;
    const dz = z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return [x + (dx / len) * amount, z + (dz / len) * amount];
  });
}

function makeHighlightGeo(b) {
  const shape = new THREE.Shape(ensureWinding(expandRing(b.outer, 0.055), false));
  for (const hole of b.holes || []) {
    if (hole && hole.length >= 3) {
      shape.holes.push(new THREE.Path(ensureWinding(expandRing(hole, -0.045), true)));
    }
  }
  const { topY, botY } = computeBuildingVerticalSpan(b.outer, b.h || 1.2, b.cx, b.cz);
  const hlTop = topY + 0.08;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: hlTop - botY, bevelEnabled: false, curveSegments: 3 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, hlTop, 0);
  return geo;
}

export class BuildingBuilder {
  constructor(scene, camera, canvas, textures, callbacks = {}) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.textures = textures;
    this.callbacks = callbacks;

    this.group = new THREE.Group();
    this.group.name = 'CampusBuildings';

    this.categoryGroups = {};
    for (const cat of Object.keys(CATEGORIES)) {
      const cg = new THREE.Group();
      cg.name = `Cat_${cat}`;
      this.categoryGroups[cat] = cg;
      this.group.add(cg);
    }

    // Shared texture materials (total ~8 materials instead of 800!)
    this.facadeMaterials = {
      concreteClassic: this.textures.getFacadeMaterial('concreteClassic'),
      neoclassical: this.textures.getFacadeMaterial('neoclassical'),
      modernGlass: this.textures.getFacadeMaterial('modernGlass'),
      brickWarm: this.textures.getFacadeMaterial('brickWarm'),
      industrialLab: this.textures.getFacadeMaterial('industrialLab')
    };
    this.roofMaterials = {
      concrete: this.textures.getRoofMaterial('concrete'),
      terracotta: this.textures.getRoofMaterial('terracotta'),
      metal: this.textures.getRoofMaterial('metal')
    };
    this.customMaterials = {
      stone: new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.8 }),
      creamTrim: new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.78 }),
      terracottaBrick: new THREE.MeshStandardMaterial({ color: 0x9b3b2d, roughness: 0.84 }),
      slateDark: new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.75 }),
      maroon: new THREE.MeshStandardMaterial({ color: 0x7b1113, roughness: 0.72 }),
      bronze: new THREE.MeshStandardMaterial({ color: 0x92400e, metalness: 0.55, roughness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x3a5d75, roughness: 0.28, metalness: 0.25 }),
      shellDome: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.58 })
    };

    this.activeCategories = new Set(Object.keys(CATEGORIES));
    this.hoveredId = null;
    this.selectedId = null;

    // Reusable highlight meshes & pulsing ground ring
    this.hoverMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    this.hoverMesh.renderOrder = 8;
    this.hoverMesh.visible = false;
    this.group.add(this.hoverMesh);

    this.selectedMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0x7b1113,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    this.selectedMesh.renderOrder = 8;
    this.selectedMesh.visible = false;
    this.group.add(this.selectedMesh);

    this.selectionRing = this._createSelectionRing();
    this.group.add(this.selectionRing);

    this._spatialGrid = new Map();
    this._cellSize = 8;

    this._buildBackgroundMerged();
    this._buildInteractiveMerged();
    this._buildSpatialIndex();
    this._setupPointerEvents();

    this.scene.add(this.group);
  }

  _createSelectionRing() {
    const geo = new THREE.RingGeometry(1.0, 1.24, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.2;
    m.visible = false;
    return m;
  }

  _buildBackgroundMerged() {
    const wallBuckets = { concreteClassic: [], brickWarm: [], modernGlass: [], industrialLab: [] };
    const roofBuckets = { concrete: [], terracotta: [], metal: [] };

    const minBx = TERRAIN_BOUNDS.minX + 0.5;
    const maxBx = TERRAIN_BOUNDS.maxX - 0.5;
    const minBz = TERRAIN_BOUNDS.minZ + 0.5;
    const maxBz = TERRAIN_BOUNDS.maxZ - 0.5;

    for (const b of BACKGROUND_BUILDINGS) {
      if (!b.outer || b.outer.some(([x, z]) => x < minBx || x > maxBx || z < minBz || z > maxBz)) {
        continue;
      }
      try {
        const { roofGeo, wallGeo } = buildExtrudedParts(b.outer, b.holes, b.h, b.cx, b.cz);
        if (wallGeo) (wallBuckets[b.facadeTheme] || wallBuckets.industrialLab).push(wallGeo);
        if (roofGeo) (roofBuckets[b.roofStyle] || roofBuckets.concrete).push(roofGeo);
      } catch {
        // Ignore degenerate OSM polygon
      }
    }

    for (const [theme, geos] of Object.entries(wallBuckets)) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      const m = new THREE.Mesh(merged, this.facadeMaterials[theme]);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      geos.forEach(g => g.dispose());
    }

    for (const [style, geos] of Object.entries(roofBuckets)) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      const m = new THREE.Mesh(merged, this.roofMaterials[style]);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      geos.forEach(g => g.dispose());
    }
  }

  _buildInteractiveMerged() {
    // Group extruded buildings per category & material so category filtering is 1 boolean toggle & total draw calls stay ~24!
    const catBuckets = {};
    for (const cat of Object.keys(CATEGORIES)) {
      catBuckets[cat] = {
        walls: { concreteClassic: [], neoclassical: [], modernGlass: [], brickWarm: [], industrialLab: [] },
        roofs: { concrete: [], terracotta: [], metal: [] },
        hvacs: []
      };
    }

    for (const b of BUILDINGS) {
      const cg = this.categoryGroups[b.category];
      if (!cg || b.isGroundLandmark) continue;

      if (b.customModel) {
        this._buildCustomLandmark(cg, b);
        continue;
      }

      try {
        const { roofGeo, wallGeo, topY } = buildExtrudedParts(b.outer, b.holes, b.h, b.cx, b.cz);
        const bucket = catBuckets[b.category];
        if (wallGeo) (bucket.walls[b.facadeTheme] || bucket.walls.concreteClassic).push(wallGeo);
        if (roofGeo) (bucket.roofs[b.roofStyle] || bucket.roofs.concrete).push(roofGeo);

        const bounds = ringBounds(b.outer);
        if (bounds.w > 3.2 && bounds.d > 2.2) {
          const hvac = new THREE.BoxGeometry(0.9, 0.24, 0.7);
          hvac.translate(b.cx, topY + 0.12, b.cz);
          bucket.hvacs.push(hvac.index ? hvac.toNonIndexed() : hvac);
        }
      } catch {
        // Ignore degenerate polygon
      }
    }

    const hvacMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7, metalness: 0.3 });

    for (const [cat, bucket] of Object.entries(catBuckets)) {
      const cg = this.categoryGroups[cat];
      for (const [theme, geos] of Object.entries(bucket.walls)) {
        if (geos.length === 0) continue;
        const m = new THREE.Mesh(mergeGeometries(geos, false), this.facadeMaterials[theme]);
        m.castShadow = true;
        m.receiveShadow = true;
        cg.add(m);
        geos.forEach(g => g.dispose());
      }
      for (const [style, geos] of Object.entries(bucket.roofs)) {
        if (geos.length === 0) continue;
        const m = new THREE.Mesh(mergeGeometries(geos, false), this.roofMaterials[style]);
        m.castShadow = true;
        m.receiveShadow = true;
        cg.add(m);
        geos.forEach(g => g.dispose());
      }
      if (bucket.hvacs.length > 0) {
        const m = new THREE.Mesh(mergeGeometries(bucket.hvacs, false), hvacMat);
        m.castShadow = true;
        cg.add(m);
        bucket.hvacs.forEach(g => g.dispose());
      }
    }
  }

  _buildCustomLandmark(g, b) {
    const {
      stone: stoneMat,
      creamTrim: creamMat,
      terracottaBrick: brickMat,
      slateDark: slateMat,
      maroon: maroonMat,
      bronze: bronzeMat,
      glass: glassMat,
      shellDome: domeMat
    } = this.customMaterials;
    const concreteMat = this.facadeMaterials.concreteClassic;
    const bounds = ringBounds(b.outer);

    const add = (mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };

    const addBox = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      return add(m);
    };

    const addGroundedBox = (w, botY, topY, d, x, z, mat) => {
      const h = Math.max(0.14, topY - botY);
      return addBox(w, h, d, x, botY + h / 2, z, mat);
    };

    // Builds realistic multi-tier descending steps grounded smoothly into any sloped terrain
    const addStepsZ = (cx, wallZ, dir, width, depth, topStepY, botTerrainY, mat) => {
      const tiers = 4;
      const tierD = depth / tiers;
      const stepDrop = Math.max(0.06, (topStepY - (botTerrainY - 0.1)) / tiers);
      for (let i = 0; i < tiers; i++) {
        const yTop = topStepY - i * stepDrop;
        const zMid = wallZ + dir * ((i + 0.5) * tierD);
        addGroundedBox(width, botTerrainY - 0.35, yTop, tierD + 0.04, cx, zMid, mat);
      }
    };

    const addStepsX = (wallX, cz, dir, depthX, widthZ, topStepY, botTerrainY, mat) => {
      const tiers = 4;
      const tierX = depthX / tiers;
      const stepDrop = Math.max(0.06, (topStepY - (botTerrainY - 0.1)) / tiers);
      for (let i = 0; i < tiers; i++) {
        const yTop = topStepY - i * stepDrop;
        const xMid = wallX + dir * ((i + 0.5) * tierX);
        addGroundedBox(tierX + 0.04, botTerrainY - 0.35, yTop, widthZ, xMid, cz, mat);
      }
    };

    const addExtruded = (wMat, rMat, overrideH) => {
      const span = buildExtrudedParts(b.outer, b.holes, overrideH ?? b.h, b.cx, b.cz);
      if (span.wallGeo) add(new THREE.Mesh(span.wallGeo, wMat));
      if (span.roofGeo) add(new THREE.Mesh(span.roofGeo, rMat));
      return span;
    };

    if (b.customModel === 'quezon') {
      g.add(buildQuezonHall(b));
      return;
    }

    if (b.customModel === 'parish') {
      g.add(buildParishChapel(b));
      return;
    }

    if (b.customModel === 'carillon') {
      g.add(buildCarillonTower(b));
      return;
    }

    if (b.customModel === 'observatory') {
      const span = addExtruded(concreteMat, this.roofMaterials.concrete, 0.95);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        domeMat
      );
      dome.position.set(b.cx, span.topY, b.cz);
      add(dome);
      return;
    }

    if (b.customModel === 'palma') {
      g.add(buildPalmaHall(b));
      return;
    }

    if (b.customModel === 'melchor') {
      g.add(buildMelchorHall(b));
      return;
    }

    if (b.customModel === 'malcolm') {
      g.add(buildMalcolmHall(b));
      return;
    }

    if (b.customModel === 'benitez') {
      g.add(buildBenitezHall(b));
      return;
    }

    if (b.customModel === 'gonzales') {
      g.add(buildGonzalesHall(b));
      return;
    }

    if (b.customModel === 'dilimall') {
      g.add(buildDiliMall(b));
      return;
    }

    if (b.customModel === 'vargas') {
      g.add(buildVargasMuseum(b));
      return;
    }

    if (b.customModel === 'vinzons') {
      g.add(buildVinzonsHall(b));
      return;
    }

    if (b.customModel === 'theater') {
      g.add(buildUniversityTheater(b));
      return;
    }

    if (b.customModel === 'nip') {
      g.add(buildNIP(b));
      return;
    }

    if (b.customModel === 'ichem') {
      g.add(buildIChem(b, false));
      return;
    }

    if (b.customModel === 'ichem-research') {
      g.add(buildIChem(b, true));
      return;
    }

    if (b.customModel === 'imath') {
      g.add(buildIMath(b));
      return;
    }

    if (b.customModel === 'immban') {
      g.add(buildIMMBAN(b));
      return;
    }

    if (b.customModel === 'cslib') {
      g.add(buildCSLibrary(b, false));
      return;
    }

    if (b.customModel === 'csadmin') {
      g.add(buildCSLibrary(b, true));
      return;
    }

    if (b.customModel === 'nimbb') {
      g.add(buildNIMBB(b));
      return;
    }

    if (b.customModel === 'nigs') {
      g.add(buildNIGS(b));
      return;
    }

    if (b.customModel === 'ice') {
      g.add(buildICE(b));
      return;
    }

    if (b.customModel === 'dmmme') {
      g.add(buildDMMME(b));
      return;
    }

    if (b.customModel === 'pavilion-1') {
      g.add(buildPalmaPavilion(b, 'PAVILION 1'));
      return;
    }

    if (b.customModel === 'pavilion-2') {
      g.add(buildPalmaPavilion(b, 'PAVILION 2'));
      return;
    }

    if (b.customModel === 'pavilion-3') {
      g.add(buildPalmaPavilion(b, 'PAVILION 3'));
      return;
    }

    if (b.customModel === 'pavilion-4') {
      g.add(buildPalmaPavilion(b, 'PAVILION 4'));
      return;
    }

    if (b.customModel === 'pavilion-connector') {
      g.add(buildPavilionConnector(b));
      return;
    }

    if (b.customModel === 'grandstand') {
      g.add(buildUPGrandstand(b));
      return;
    }

    if (b.customModel === 'cal') {
      g.add(buildCALNew(b));
      return;
    }

    if (b.customModel === 'abelardo') {
      g.add(buildAbelardoHall(b));
      return;
    }

    if (b.customModel === 'plaridel') {
      g.add(buildPlaridelHall(b));
      return;
    }

    if (b.customModel === 'bocobo') {
      g.add(buildBocoboHall(b));
      return;
    }

    if (b.customModel === 'economics') {
      g.add(buildSchoolOfEconomics(b));
      return;
    }

    if (b.customModel === 'vsb') {
      g.add(buildVirataSchoolBusiness(b));
      return;
    }
  }

  _buildSpatialIndex() {
    const cell = this._cellSize;
    this._byId = new Map();

    for (const b of BUILDINGS) {
      const bounds = ringBounds(b.outer);
      const pad = 0.6;
      const { baseY, minY, maxY, topY, botY } = computeBuildingVerticalSpan(b.outer, b.h || 1.2, b.cx, b.cz);
      const extraH = b.customModel === 'carillon' ? 5.6 : b.customModel === 'parish' ? 3.2 : b.customModel === 'theater' ? 1.8 : 0.8;
      const box3 = new THREE.Box3(
        new THREE.Vector3(bounds.minX - pad, botY, bounds.minZ - pad),
        new THREE.Vector3(bounds.maxX + pad, Math.max(topY, baseY) + extraH, bounds.maxZ + pad)
      );
      const entry = { building: b, bounds, box3, baseY, minY, maxY, topY };
      this._byId.set(b.id, entry);

      const x0 = Math.floor((bounds.minX - 1) / cell);
      const x1 = Math.floor((bounds.maxX + 1) / cell);
      const z0 = Math.floor((bounds.minZ - 1) / cell);
      const z1 = Math.floor((bounds.maxZ + 1) / cell);

      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          if (!this._spatialGrid.has(key)) this._spatialGrid.set(key, []);
          this._spatialGrid.get(key).push(entry);
        }
      }
    }
  }

  _setupPointerEvents() {
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const topPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(ELEVATION_STATS.maxY + 7.5));
    const botPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(ELEVATION_STATS.minY - 1.5));
    const pTop = new THREE.Vector3();
    const pBot = new THREE.Vector3();
    const hitPt = new THREE.Vector3();

    let rect = this.canvas.getBoundingClientRect();
    window.addEventListener('resize', () => {
      rect = this.canvas.getBoundingClientRect();
    });

    const pickFast = (clientX, clientY) => {
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, this.camera);

      const ray = raycaster.ray;
      if (!ray.intersectPlane(botPlane, pBot)) return null;
      if (!ray.intersectPlane(topPlane, pTop)) pTop.copy(pBot);

      const cell = this._cellSize;
      const minGx = Math.floor(Math.min(pTop.x, pBot.x) / cell);
      const maxGx = Math.floor(Math.max(pTop.x, pBot.x) / cell);
      const minGz = Math.floor(Math.min(pTop.z, pBot.z) / cell);
      const maxGz = Math.floor(Math.max(pTop.z, pBot.z) / cell);

      // Guard against shallow horizon rays spanning too many cells
      if ((maxGx - minGx) * (maxGz - minGz) > 64) {
        return null;
      }

      const tested = new Set();
      let bestId = null;
      let bestDistSq = Infinity;

      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const list = this._spatialGrid.get(`${gx},${gz}`);
          if (!list) continue;
          for (const entry of list) {
            const b = entry.building;
            if (tested.has(b.id) || !this.activeCategories.has(b.category)) continue;
            tested.add(b.id);

            if (ray.intersectBox(entry.box3, hitPt)) {
              const dSq = hitPt.distanceToSquared(this.camera.position);
              // Ground landmarks yield priority to actual 3D buildings overlapping or above them
              const score = b.isGroundLandmark ? dSq + 150 : dSq;
              if (score < bestDistSq) {
                bestDistSq = score;
                bestId = b.id;
              }
            }
          }
        }
      }
      return bestId;
    };

    let downX = 0;
    let downY = 0;
    let isDragging = false;
    let hoverRaf = 0;

    this.canvas.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      isDragging = true;
    });

    window.addEventListener('pointerup', () => {
      isDragging = false;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      // Zero work during camera orbit/pan so dragging feels completely instant
      if (isDragging || hoverRaf) return;
      const cx = e.clientX;
      const cy = e.clientY;
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        if (isDragging) return;
        const hitId = pickFast(cx, cy);
        if (hitId !== this.hoveredId) {
          this._setHover(hitId);
          this.canvas.style.cursor = hitId ? 'pointer' : 'grab';
        }
      });
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const hitId = pickFast(e.clientX, e.clientY);
      if (hitId) {
        this.callbacks.onSelect?.(hitId);
      } else if (this.selectedId) {
        this.callbacks.onDeselect?.();
      }
    });
  }

  _setHover(id) {
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    if (!id || id === this.selectedId) {
      this.hoverMesh.visible = false;
      return;
    }
    const entry = this._byId.get(id);
    if (!entry || entry.building.isGroundLandmark || STANDALONE_CUSTOM_MODELS.has(entry.building.customModel)) {
      this.hoverMesh.visible = false;
      return;
    }
    this.hoverMesh.geometry.dispose();
    this.hoverMesh.geometry = makeHighlightGeo(entry.building);
    this.hoverMesh.visible = true;
  }

  setSelected(id) {
    this.selectedId = id;
    if (id === this.hoveredId) {
      this.hoverMesh.visible = false;
    }

    if (id && this._byId.has(id)) {
      const entry = this._byId.get(id);
      const b = entry.building;
      if (!b.isGroundLandmark && !STANDALONE_CUSTOM_MODELS.has(b.customModel)) {
        this.selectedMesh.geometry.dispose();
        this.selectedMesh.geometry = makeHighlightGeo(b);
        this.selectedMesh.visible = true;
      } else {
        this.selectedMesh.visible = false;
      }
      const r = Math.max(1.8, Math.max(entry.bounds.w, entry.bounds.d) * 0.65);
      this.selectionRing.position.set(b.cx, entry.maxY + 0.12, b.cz);
      this.selectionRing.scale.set(r, 1, r);
      this.selectionRing.visible = true;
    } else {
      this.selectedMesh.visible = false;
      this.selectionRing.visible = false;
    }
  }

  setNightMode(isNight) {
    for (const m of Object.values(this.facadeMaterials)) {
      m.emissiveIntensity = isNight ? 1.25 : 0.03;
    }
  }

  applyCategoryFilter(activeCategories) {
    this.activeCategories = new Set(activeCategories);
    for (const [cat, cg] of Object.entries(this.categoryGroups)) {
      cg.visible = this.activeCategories.has(cat);
    }
  }

  update(_dt, elapsed) {
    if (this.selectionRing.visible) {
      const entry = this._byId.get(this.selectedId);
      if (entry) {
        const pulse = 1 + Math.sin(elapsed * 4.2) * 0.06;
        const r = Math.max(1.8, Math.max(entry.bounds.w, entry.bounds.d) * 0.65) * pulse;
        this.selectionRing.scale.set(r, 1, r);
      }
    }
  }
}
