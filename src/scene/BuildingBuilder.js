import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BACKGROUND_BUILDINGS, BUILDINGS, CATEGORIES } from '../data/campusCatalog.js';
import { ELEVATION_STATS, TERRAIN_BOUNDS, getElevation } from '../data/elevation.js';
import {
  appendStylizedBuilding,
  buildGeometryFromPositions,
  createBucketStore,
  createStylizedMaterials
} from './StylizedBuildingKit.js';
import { optimizeStaticGroup } from './SceneOptimizer.js';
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
import { buildSchoolOfEconomics, buildUPSEMain } from './landmarks/SchoolOfEconomics.js';
import { buildVirataSchoolBusiness } from './landmarks/VirataSchoolBusiness.js';
import { buildAIT } from './landmarks/AIT.js';
import { buildSOLAIR } from './landmarks/SOLAIR.js';
import { buildSURP } from './landmarks/SURP.js';
import { buildCFA } from './landmarks/CFA.js';
import { buildGyudFood } from './landmarks/GyudFood.js';
import { buildArchitecture } from './landmarks/Architecture.js';
import { buildStatistics } from './landmarks/Statistics.js';
import { buildOUR } from './landmarks/OUR.js';
import { buildAdmissions } from './landmarks/Admissions.js';
import { buildUPIS } from './landmarks/UPIS.js';
import { buildCHE } from './landmarks/CHE.js';
import { buildPAGASA } from './landmarks/PAGASA.js';
import { buildInstituteOfBiology } from './landmarks/InstituteOfBiology.js';
import { buildMarineScienceInstitute } from './landmarks/MarineScienceInstitute.js';
import { buildIESM } from './landmarks/IESM.js';
import { buildCSRC } from './landmarks/CSRC.js';
import { buildEEEI } from './landmarks/EEEI.js';
import { buildEEEI2 } from './landmarks/EEEI2.js';
import { buildAECH } from './landmarks/AECH.js';
import { buildDChE } from './landmarks/DChE.js';
import { buildPhilippineGenomeCenter } from './landmarks/PhilippineGenomeCenter.js';
import { buildNISMED } from './landmarks/NISMED.js';
import { buildASTI } from './landmarks/ASTI.js';
import { buildEEEB } from './landmarks/EEEB.js';
import { buildUPHS } from './landmarks/UPHS.js';
import { buildKalayaanHall } from './landmarks/KalayaanHall.js';
import { buildBahayNgAlumni } from './landmarks/BahayNgAlumni.js';
import { buildCHKGym } from './landmarks/CHKGym.js';
import { buildGTToyota } from './landmarks/GTToyota.js';
import { buildLagmayHall } from './landmarks/LagmayHall.js';
import { buildUniversityHotel } from './landmarks/UniversityHotel.js';
import { buildMolaveHall } from './landmarks/MolaveHall.js';
import { buildYakalHall } from './landmarks/YakalHall.js';
import { buildKamiaHall } from './landmarks/KamiaHall.js';
import { buildRomuloHall } from './landmarks/RomuloHall.js';
import { buildVarsityTrainingCenter } from './landmarks/VarsityTrainingCenter.js';
import { buildJuinioHall } from './landmarks/JuinioHall.js';
import { buildIEMEBuilding } from './landmarks/IEMEBuilding.js';
import { buildMechEngDept } from './landmarks/MechEngDept.js';
import { buildNCTS } from './landmarks/NCTS.js';
import { buildUPFI } from './landmarks/UPFI.js';
import { buildBentonHall } from './landmarks/BentonHall.js';
import { buildIpilHall } from './landmarks/IpilHall.js';
import { buildIlangIlangHall } from './landmarks/IlangIlangHall.js';
import { buildSampaguitaHall } from './landmarks/SampaguitaHall.js';
import { buildCSWCD } from './landmarks/CSWCD.js';
import { buildSLIS } from './landmarks/SLIS.js';
import { buildBalayKalinaw } from './landmarks/BalayKalinaw.js';
import { buildMirandaHall } from './landmarks/MirandaHall.js';
import { buildVidalTanHall } from './landmarks/VidalTanHall.js';
import { buildAlbertHall } from './landmarks/AlbertHall.js';
import { buildArchBldg2 } from './landmarks/ArchBldg2.js';
import { buildExecutiveHouse } from './landmarks/ExecutiveHouse.js';
import { buildVetHospital } from './landmarks/VetHospital.js';

const ID_BUILDERS = {
  'osm-rel-5768040': buildUPHS,
  'osm-rel-536071': buildKalayaanHall,
  'osm-way-27835934': buildBahayNgAlumni,
  'osm-way-48348599': buildCHKGym,
  'osm-way-97654139': buildGTToyota,
  'osm-way-30605395': buildLagmayHall,
  'osm-way-80346519': buildUniversityHotel,
  'osm-way-30605411': buildMolaveHall,
  'osm-way-37022557': buildYakalHall,
  'osm-way-40671357': buildKamiaHall,
  'osm-way-30605391': buildRomuloHall,
  'osm-rel-12333468': buildVarsityTrainingCenter,
  'osm-rel-71327': buildJuinioHall,
  'osm-way-183168114': buildIEMEBuilding,
  'osm-way-98329821': buildMechEngDept,
  'osm-rel-2021715': buildNCTS,
  'osm-way-149993740': buildUPFI,
  'osm-way-33782702': buildBentonHall,
  'osm-way-40622884': buildIpilHall,
  'osm-way-126374390': buildIlangIlangHall,
  'osm-way-40671358': buildSampaguitaHall,
  'osm-way-98309750': buildCSWCD,
  'osm-way-97654146': buildSLIS,
  'osm-way-93885874': buildBalayKalinaw,
  'osm-way-40670792': buildMirandaHall,
  'osm-rel-7319915': buildVidalTanHall,
  'osm-way-149993730': buildAlbertHall,
  'osm-rel-1749294': buildArchBldg2,
  'osm-way-117163471': buildExecutiveHouse,
  'osm-way-126381528': buildVetHospital
};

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
  'upse-main',
  'vsb',
  'ait',
  'solair',
  'surp',
  'cfa',
  'gyud-food',
  'architecture',
  'statistics',
  'our',
  'admissions',
  'upis',
  'che',
  'observatory',
  'biology',
  'msi',
  'iesm',
  'csrc',
  'eeei',
  'eeei-2',
  'aech',
  'dche',
  'pgc',
  'nismed',
  'asti',
  'eeeb'
]);

function ensureWinding(ring, wantClockwise) {
  const vecs = ring.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(vecs) !== wantClockwise) {
    vecs.reverse();
  }
  return vecs;
}

function pointInRingXZ(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function getBuildingElevationRange(outer, cx, cz) {
  const baseY = getElevation(cx, cz);
  let minY = baseY;
  let maxY = baseY;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const sample = (x, z) => {
    const y = getElevation(x, z);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  const len = outer.length;
  for (let i = 0; i < len; i++) {
    const [x0, z0] = outer[i];
    if (x0 < minX) minX = x0; if (x0 > maxX) maxX = x0;
    if (z0 < minZ) minZ = z0; if (z0 > maxZ) maxZ = z0;
    sample(x0, z0);

    const [x1, z1] = outer[(i + 1) % len];
    sample(0.5 * (x0 + x1), 0.5 * (z0 + z1));
    if (Math.hypot(x1 - x0, z1 - z0) > 2.5) {
      sample(0.75 * x0 + 0.25 * x1, 0.75 * z0 + 0.25 * z1);
      sample(0.25 * x0 + 0.75 * x1, 0.25 * z0 + 0.75 * z1);
    }
  }
  for (let ix = 1; ix <= 3; ix++) {
    const gx = minX + ((maxX - minX) * ix) / 4;
    for (let iz = 1; iz <= 3; iz++) {
      const gz = minZ + ((maxZ - minZ) * iz) / 4;
      if (pointInRingXZ(gx, gz, outer)) sample(gx, gz);
    }
  }
  return { baseY, minY, maxY };
}

function computeBuildingVerticalSpan(outer, h, cx, cz) {
  const { baseY, minY, maxY } = getBuildingElevationRange(outer, cx, cz);
  const nominalH = h || 1.2;
  // Ground floor sits cleanly above highest uphill/interior terrain sample while foundation extends below downhill side
  const groundFloorY = maxY + 0.12;
  const topY = groundFloorY + nominalH;
  const botY = minY - 1.25;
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
  const shape = new THREE.Shape(ensureWinding(expandRing(b.outer, 0.08), false));
  for (const hole of b.holes || []) {
    if (hole && hole.length >= 3) {
      shape.holes.push(new THREE.Path(ensureWinding(expandRing(hole, -0.045), true)));
    }
  }
  const { topY, botY } = computeBuildingVerticalSpan(b.outer, b.h || 1.2, b.cx, b.cz);
  const hlTop = topY + 0.22;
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

    this.detailedGroup = new THREE.Group();
    this.detailedGroup.name = 'Detailed3DBuildings';
    this.group.add(this.detailedGroup);

    this.blocks3dGroup = null;
    this.blocks3dCatGroups = {};
    this.blocks3dMats = [];
    this._fadeMatCache = new WeakMap();
    this.flat2dGroup = null;
    this.flat2dCatGroups = {};
    this.flat2dMaterials = [];
    this.detailMode = 'high3d';

    this.categoryGroups = {};
    for (const cat of Object.keys(CATEGORIES)) {
      const cg = new THREE.Group();
      cg.name = `Cat_${cat}`;
      this.categoryGroups[cat] = cg;
      this.detailedGroup.add(cg);
    }

    this.stylizedMaterials = createStylizedMaterials();

    // Shared texture materials (kept for observatory fallback & custom landmarks)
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
    this.hoverMesh.userData.noBatch = true;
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
    this.selectedMesh.userData.noBatch = true;
    this.group.add(this.selectedMesh);

    this._spatialGrid = new Map();
    this._cellSize = 8;
    this._colliderGrid = new Map();
    this._colliderCell = 10;
    this._facadeSigns = [];
    this._lastSignCam = new THREE.Vector3(1e9, 1e9, 1e9);

    this._buildBackgroundMerged();
    this._buildInteractiveMerged();
    this._buildSpatialIndex();
    this._buildColliderIndex();
    this._setupPointerEvents();

    this.scene.add(this.group);
  }

  _buildBackgroundMerged() {
    const quadBuckets = [
      createBucketStore(),
      createBucketStore(),
      createBucketStore(),
      createBucketStore()
    ];

    const minBx = TERRAIN_BOUNDS.minX + 0.5;
    const maxBx = TERRAIN_BOUNDS.maxX - 0.5;
    const minBz = TERRAIN_BOUNDS.minZ + 0.5;
    const maxBz = TERRAIN_BOUNDS.maxZ - 0.5;

    for (const b of BACKGROUND_BUILDINGS) {
      if (!b.outer || b.outer.some(([x, z]) => x < minBx || x > maxBx || z < minBz || z > maxBz)) {
        continue;
      }
      try {
        const qIdx = (b.cx >= 0 ? 1 : 0) + (b.cz >= 0 ? 2 : 0);
        const span = computeBuildingVerticalSpan(b.outer, b.h, b.cx, b.cz);
        appendStylizedBuilding(b, span, quadBuckets[qIdx], { isBackground: true });
      } catch {
        // Ignore degenerate OSM polygon
      }
    }

    quadBuckets.forEach((buckets, qi) => {
      const qGroup = new THREE.Group();
      qGroup.name = `BackgroundQuad_${qi}`;
      for (const [key, arr] of Object.entries(buckets)) {
        const geo = buildGeometryFromPositions(arr);
        if (!geo) continue;
        const m = new THREE.Mesh(geo, this.stylizedMaterials[key]);
        m.castShadow = false;
        m.receiveShadow = false;
        qGroup.add(m);
      }
      if (qGroup.children.length > 0) {
        optimizeStaticGroup(qGroup);
        this.detailedGroup.add(qGroup);
      }
    });
  }

  _buildInteractiveMerged() {
    // Group extruded buildings per category & material so category filtering is 1 boolean toggle & draw calls stay lean
    const bucketKeys = Object.keys(createBucketStore());
    const catBuckets = {};
    for (const cat of Object.keys(CATEGORIES)) {
      catBuckets[cat] = { ...createBucketStore(), hvacs: [] };
    }

    for (const b of BUILDINGS) {
      const cg = this.categoryGroups[b.category];
      if (!cg || b.isGroundLandmark) continue;

      if (b.customModel || ID_BUILDERS[b.id]) {
        this._buildCustomLandmark(cg, b);
        continue;
      }

      try {
        const span = computeBuildingVerticalSpan(b.outer, b.h, b.cx, b.cz);
        const bucket = catBuckets[b.category];
        appendStylizedBuilding(b, span, bucket, { isBackground: false });

        const bounds = ringBounds(b.outer);
        const nominalH = b.h || 1.2;
        const isSmallPitched =
          (b.category === 'dorm' || b.roofStyle === 'terracotta') &&
          nominalH < 1.35 &&
          (!b.holes || b.holes.length === 0) &&
          b.outer.length === 4;
        if (!isSmallPitched && bounds.w > 3.2 && bounds.d > 2.2) {
          const hvac = new THREE.BoxGeometry(0.9, 0.24, 0.7);
          hvac.translate(b.cx, span.topY + 0.16, b.cz);
          bucket.hvacs.push(hvac.index ? hvac.toNonIndexed() : hvac);
        }
      } catch {
        // Ignore degenerate polygon
      }
    }

    const hvacMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.72,
      metalness: 0.22,
      flatShading: true
    });

    for (const [cat, bucket] of Object.entries(catBuckets)) {
      const cg = this.categoryGroups[cat];
      for (const key of bucketKeys) {
        const geo = buildGeometryFromPositions(bucket[key]);
        if (!geo) continue;
        const m = new THREE.Mesh(geo, this.stylizedMaterials[key]);
        m.castShadow = key !== 'windowBand';
        m.receiveShadow = true;
        cg.add(m);
      }
      if (bucket.hvacs.length > 0) {
        const m = new THREE.Mesh(mergeGeometries(bucket.hvacs, false), hvacMat);
        m.castShadow = true;
        cg.add(m);
        bucket.hvacs.forEach(g => g.dispose());
      }
      optimizeStaticGroup(cg, { spatialSplit: true });
      cg.traverse((obj) => {
        if (obj.isMesh && obj.userData?.isFacadeSign) {
          obj.updateMatrixWorld(true);
          const pos = new THREE.Vector3();
          obj.getWorldPosition(pos);
          if (pos.lengthSq() < 1e-4 && obj.geometry) {
            obj.geometry.computeBoundingBox();
            obj.geometry.boundingBox?.getCenter(pos);
          }
          this._facadeSigns.push({ mesh: obj, x: pos.x, z: pos.z });
        }
      });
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

    const idBuilder = ID_BUILDERS[b.id];
    if (idBuilder) {
      const built = idBuilder(b);
      if (built) g.add(built);
      return;
    }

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

    if (b.customModel === 'upse-main') {
      g.add(buildUPSEMain(b));
      return;
    }

    if (b.customModel === 'vsb') {
      g.add(buildVirataSchoolBusiness(b));
      return;
    }

    const corridorBuilders = {
      ait: buildAIT,
      solair: buildSOLAIR,
      surp: buildSURP,
      cfa: buildCFA,
      'gyud-food': buildGyudFood,
      architecture: buildArchitecture,
      statistics: buildStatistics,
      our: buildOUR,
      admissions: buildAdmissions,
      upis: buildUPIS,
      che: buildCHE,
      observatory: buildPAGASA,
      biology: buildInstituteOfBiology,
      msi: buildMarineScienceInstitute,
      iesm: buildIESM,
      csrc: buildCSRC,
      eeei: buildEEEI,
      'eeei-2': buildEEEI2,
      aech: buildAECH,
      dche: buildDChE,
      pgc: buildPhilippineGenomeCenter,
      nismed: buildNISMED,
      asti: buildASTI,
      eeeb: buildEEEB
    };
    const buildCorridor = corridorBuilders[b.customModel];
    if (buildCorridor) {
      const built = buildCorridor(b);
      if (built) g.add(built);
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
      this.callbacks.onRequestRender?.();
      return;
    }
    const entry = this._byId.get(id);
    if (!entry || entry.building.isGroundLandmark || STANDALONE_CUSTOM_MODELS.has(entry.building.customModel)) {
      this.hoverMesh.visible = false;
      this.callbacks.onRequestRender?.();
      return;
    }
    this.hoverMesh.geometry.dispose();
    this.hoverMesh.geometry = makeHighlightGeo(entry.building);
    this.hoverMesh.visible = true;
    this.callbacks.onRequestRender?.();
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
    } else {
      this.selectedMesh.visible = false;
    }
    this.callbacks.onRequestRender?.();
  }

  setNightMode(isNight) {
    for (const m of Object.values(this.facadeMaterials)) {
      m.emissiveIntensity = isNight ? 1.25 : 0.03;
    }
    this.stylizedMaterials.windowBand.emissiveIntensity = isNight ? 0.95 : 0.0;
  }

  _ensureBlocks3D() {
    if (this.blocks3dGroup) return;
    const grp = new THREE.Group();
    grp.name = 'Blocks3DBuildings';

    const campusWallMat = new THREE.MeshLambertMaterial({ color: 0xe4e7ec, emissive: 0xe8ecf0, emissiveIntensity: 0, flatShading: true });
    const campusRoofMat = new THREE.MeshLambertMaterial({ color: 0xf5f7fa, emissive: 0xe8ecf0, emissiveIntensity: 0, flatShading: true });
    const bgMat = new THREE.MeshLambertMaterial({ color: 0xdde1e6, emissive: 0xe8ecf0, emissiveIntensity: 0, flatShading: true });
    this.blocks3dMats = [campusWallMat, campusRoofMat, bgMat];

    const pushMassing = (outer, holes, botY, topY, wallArr, roofArr) => {
      if (!outer || outer.length < 3) return;
      const shape = new THREE.Shape(ensureWinding(outer, false));
      for (const h of holes || []) {
        if (h && h.length >= 3) shape.holes.push(new THREE.Path(ensureWinding(h, true)));
      }
      const raw = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.08, topY - botY), bevelEnabled: false, curveSegments: 2 });
      raw.rotateX(Math.PI / 2);
      raw.translate(0, topY, 0);
      const geo = raw.index ? raw.toNonIndexed() : raw;
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      for (let i = 0; i < pos.count; i += 3) {
        const ny = (norm.getY(i) + norm.getY(i + 1) + norm.getY(i + 2)) / 3;
        if (ny < -0.5) continue;
        const target = ny > 0.5 && roofArr ? roofArr : wallArr;
        for (let k = 0; k < 3; k++) {
          target.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
        }
      }
      raw.dispose();
      if (geo !== raw) geo.dispose();
    };

    const catWalls = {};
    const catRoofs = {};
    for (const cat of Object.keys(CATEGORIES)) {
      catWalls[cat] = [];
      catRoofs[cat] = [];
    }
    for (const b of BUILDINGS) {
      if (b.isGroundLandmark || !b.outer) continue;
      try {
        const topY = Math.max(0.38, b.h || 1.1);
        pushMassing(b.outer, b.holes, 0, topY, catWalls[b.category], catRoofs[b.category]);
      } catch {
        // Skip invalid footprint
      }
    }
    for (const cat of Object.keys(CATEGORIES)) {
      const cg = new THREE.Group();
      cg.name = `BlocksCat_${cat}`;
      cg.visible = this.activeCategories.has(cat);
      const wGeo = buildGeometryFromPositions(catWalls[cat]);
      if (wGeo) {
        const wm = new THREE.Mesh(wGeo, campusWallMat);
        wm.castShadow = true;
        wm.receiveShadow = true;
        cg.add(wm);
      }
      const rGeo = buildGeometryFromPositions(catRoofs[cat]);
      if (rGeo) {
        const rm = new THREE.Mesh(rGeo, campusRoofMat);
        rm.receiveShadow = true;
        cg.add(rm);
      }
      this.blocks3dCatGroups[cat] = cg;
      grp.add(cg);
    }

    const minBx = TERRAIN_BOUNDS.minX + 0.5;
    const maxBx = TERRAIN_BOUNDS.maxX - 0.5;
    const minBz = TERRAIN_BOUNDS.minZ + 0.5;
    const maxBz = TERRAIN_BOUNDS.maxZ - 0.5;
    const bgArr = [];
    for (const b of BACKGROUND_BUILDINGS) {
      if (!b.outer || b.outer.some(([x, z]) => x < minBx || x > maxBx || z < minBz || z > maxBz)) continue;
      try {
        const topY = Math.max(0.38, b.h || 1.1);
        pushMassing(b.outer, b.holes, 0, topY, bgArr, null);
      } catch {
        // Skip invalid background footprint
      }
    }
    const bgGeo = buildGeometryFromPositions(bgArr);
    if (bgGeo) {
      const bm = new THREE.Mesh(bgGeo, bgMat);
      bm.receiveShadow = true;
      grp.add(bm);
    }

    grp.visible = false;
    this.blocks3dGroup = grp;
    this.group.add(grp);
  }

  _ensureFlat2D() {
    if (this.flat2dGroup) return;
    const grp = new THREE.Group();
    grp.name = 'Flat2DBuildings';

    const pushFlat = (outer, holes, y, arr) => {
      if (!outer || outer.length < 3) return;
      const shape = new THREE.Shape(ensureWinding(outer, false));
      for (const h of holes || []) {
        if (h && h.length >= 3) shape.holes.push(new THREE.Path(ensureWinding(h, true)));
      }
      const raw = new THREE.ShapeGeometry(shape);
      raw.rotateX(Math.PI / 2);
      const geo = raw.index ? raw.toNonIndexed() : raw;
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        arr.push(pos.getX(i), y, pos.getZ(i));
      }
      raw.dispose();
      if (geo !== raw) geo.dispose();
    };

    const catArrs = {};
    for (const cat of Object.keys(CATEGORIES)) catArrs[cat] = [];
    for (const b of BUILDINGS) {
      if (b.isGroundLandmark || !b.outer) continue;
      try {
        pushFlat(b.outer, b.holes, 0.025, catArrs[b.category]);
      } catch {
        // Skip invalid footprint
      }
    }

    for (const [cat, info] of Object.entries(CATEGORIES)) {
      const cg = new THREE.Group();
      cg.name = `FlatCat_${cat}`;
      cg.visible = this.activeCategories.has(cat);
      const geo = buildGeometryFromPositions(catArrs[cat]);
      if (geo) {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(info.color).lerp(new THREE.Color(0xe6ebf0), 0.86),
          transparent: true,
          opacity: 1,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3
        });
        this.flat2dMaterials.push(mat);
        const m = new THREE.Mesh(geo, mat);
        m.renderOrder = 3;
        cg.add(m);
      }
      this.flat2dCatGroups[cat] = cg;
      grp.add(cg);
    }

    const minBx = TERRAIN_BOUNDS.minX + 0.5;
    const maxBx = TERRAIN_BOUNDS.maxX - 0.5;
    const minBz = TERRAIN_BOUNDS.minZ + 0.5;
    const maxBz = TERRAIN_BOUNDS.maxZ - 0.5;
    const bgArr = [];
    for (const b of BACKGROUND_BUILDINGS) {
      if (!b.outer || b.outer.some(([x, z]) => x < minBx || x > maxBx || z < minBz || z > maxBz)) continue;
      try {
        pushFlat(b.outer, b.holes, 0.018, bgArr);
      } catch {
        // Skip invalid background footprint
      }
    }
    const bgGeo = buildGeometryFromPositions(bgArr);
    if (bgGeo) {
      const bgMat = new THREE.MeshBasicMaterial({
        color: 0xe2e6eb,
        transparent: true,
        opacity: 1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      this.flat2dMaterials.push(bgMat);
      const bm = new THREE.Mesh(bgGeo, bgMat);
      bm.renderOrder = 2;
      grp.add(bm);
    }

    grp.visible = false;
    this.flat2dGroup = grp;
    this.group.add(grp);
  }

  prewarmMode(mode) {
    if (mode === 'blocks3d') this._ensureBlocks3D();
    else if (mode === 'flat2d') this._ensureFlat2D();
  }

  prepareDetailMode(mode) {
    if (mode === 'blocks3d' || this.detailMode === 'blocks3d') this._ensureBlocks3D();
    if (mode === 'flat2d' || this.detailMode === 'flat2d') this._ensureFlat2D();
    this.detailMode = mode;
  }

  _getFadeMats(group) {
    if (this._fadeMatCache.has(group)) return this._fadeMatCache.get(group);
    const list = [];
    const seen = new Set();
    group.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        list.push({
          mat: m,
          origTransparent: m.transparent,
          origOpacity: m.opacity ?? 1,
          origDepthWrite: m.depthWrite
        });
      }
    });
    this._fadeMatCache.set(group, list);
    return list;
  }

  _applyGroupFade(group, fade) {
    if (!group) return;
    if (fade <= 0.01) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const mats = this._getFadeMats(group);
    if (fade >= 0.999) {
      for (const e of mats) {
        e.mat.transparent = e.origTransparent;
        e.mat.opacity = e.origOpacity;
        e.mat.depthWrite = e.origDepthWrite;
      }
      return;
    }
    for (const e of mats) {
      e.mat.transparent = true;
      e.mat.opacity = e.origOpacity * fade;
      e.mat.depthWrite = fade > 0.55 ? e.origDepthWrite : false;
    }
  }

  applyDetailModeTransition(fromMode, toMode, easedT) {
    const get3DGroup = (m) => (m === 'blocks3d' ? this.blocks3dGroup : m === 'high3d' ? this.detailedGroup : null);
    const setFlatOpacity = (op) => {
      if (!this.flat2dGroup) return;
      this.flat2dGroup.visible = op > 0.01;
      for (const mat of this.flat2dMaterials) mat.opacity = op;
    };
    const setBlocksUnshade = (amount) => {
      for (const m of this.blocks3dMats) {
        m.emissiveIntensity = amount;
      }
    };
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    if (fromMode === toMode) {
      setBlocksUnshade(0);
      if (this.detailedGroup) {
        this.detailedGroup.scale.y = 1;
        this._applyGroupFade(this.detailedGroup, toMode === 'high3d' ? 1 : 0);
      }
      if (this.blocks3dGroup) {
        this.blocks3dGroup.scale.y = 1;
        this._applyGroupFade(this.blocks3dGroup, toMode === 'blocks3d' ? 1 : 0);
      }
      setFlatOpacity(toMode === 'flat2d' ? 1 : 0);
      return;
    }

    if (toMode === 'flat2d') {
      const outG = get3DGroup(fromMode);
      const otherG = get3DGroup(fromMode === 'high3d' ? 'blocks3d' : 'high3d');
      if (otherG) otherG.visible = false;
      if (outG) {
        outG.scale.y = Math.max(0.04, 1 - easedT * 0.96);
        this._applyGroupFade(outG, 1 - smoothstep(0.18, 0.82, easedT));
      }
      setBlocksUnshade(fromMode === 'blocks3d' ? smoothstep(0, 0.65, easedT) * 0.55 : 0);
      setFlatOpacity(smoothstep(0.15, 0.78, easedT));
      return;
    }

    if (fromMode === 'flat2d') {
      const inG = get3DGroup(toMode);
      const otherG = get3DGroup(toMode === 'high3d' ? 'blocks3d' : 'high3d');
      if (otherG) otherG.visible = false;
      if (inG) {
        inG.scale.y = 0.04 + easedT * 0.96;
        this._applyGroupFade(inG, smoothstep(0.18, 0.82, easedT));
      }
      setBlocksUnshade(toMode === 'blocks3d' ? (1 - smoothstep(0.25, 0.9, easedT)) * 0.55 : 0);
      setFlatOpacity(1 - smoothstep(0.22, 0.85, easedT));
      return;
    }

    // Smooth cross-dissolve between blocks3d <-> high3d
    setFlatOpacity(0);
    setBlocksUnshade(0);
    const outG = get3DGroup(fromMode);
    const inG = get3DGroup(toMode);
    if (outG) {
      outG.scale.y = 1 - easedT * 0.35;
      this._applyGroupFade(outG, 1 - smoothstep(0.0, 0.55, easedT));
    }
    if (inG) {
      inG.scale.y = 0.65 + easedT * 0.35;
      this._applyGroupFade(inG, smoothstep(0.35, 0.95, easedT));
    }
  }

  applyCategoryFilter(activeCategories) {
    this.activeCategories = new Set(activeCategories);
    for (const [cat, cg] of Object.entries(this.categoryGroups)) {
      cg.visible = this.activeCategories.has(cat);
    }
    for (const [cat, cg] of Object.entries(this.blocks3dCatGroups)) {
      cg.visible = this.activeCategories.has(cat);
    }
    for (const [cat, cg] of Object.entries(this.flat2dCatGroups)) {
      cg.visible = this.activeCategories.has(cat);
    }
  }

  _buildColliderIndex() {
    const addPoly = (outer, maxY, flatH) => {
      if (!outer || outer.length < 3) return;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of outer) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const rec = { outer, minX, maxX, minZ, maxZ, maxY, flatH };
      const c0 = Math.floor((minX - 1) / this._colliderCell);
      const c1 = Math.floor((maxX + 1) / this._colliderCell);
      const r0 = Math.floor((minZ - 1) / this._colliderCell);
      const r1 = Math.floor((maxZ + 1) / this._colliderCell);
      for (let c = c0; c <= c1; c++) {
        for (let r = r0; r <= r1; r++) {
          const key = `${c},${r}`;
          if (!this._colliderGrid.has(key)) this._colliderGrid.set(key, []);
          this._colliderGrid.get(key).push(rec);
        }
      }
    };

    for (const b of BUILDINGS) {
      if (b.isGroundLandmark || !b.outer) continue;
      const entry = this._byId.get(b.id);
      const span = entry ? entry.maxY : computeBuildingVerticalSpan(b.outer, b.h, b.cx, b.cz).topY;
      addPoly(b.outer, span, Math.max(0.38, b.h || 1.1));
    }
    for (const b of BACKGROUND_BUILDINGS) {
      if (!b.outer) continue;
      const span = computeBuildingVerticalSpan(b.outer, b.h, b.cx, b.cz);
      addPoly(b.outer, span.topY, Math.max(0.38, b.h || 1.1));
    }
  }

  getBuildingRoofAt(x, z, pad = 0.35, flatBase = false) {
    const key = `${Math.floor(x / this._colliderCell)},${Math.floor(z / this._colliderCell)}`;
    const list = this._colliderGrid.get(key);
    if (!list) return null;
    const padSq = pad * pad;
    let highest = null;

    for (const rec of list) {
      if (x < rec.minX - pad || x > rec.maxX + pad || z < rec.minZ - pad || z > rec.maxZ + pad) continue;
      let inside = false;
      const pts = rec.outer;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i];
        const [xj, zj] = pts[j];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) {
          inside = !inside;
        }
      }
      if (!inside && pad > 0) {
        for (let i = 0; i < pts.length; i++) {
          const [ax, az] = pts[i];
          const [bx, bz] = pts[(i + 1) % pts.length];
          const dx = bx - ax;
          const dz = bz - az;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
          const px = ax + t * dx;
          const pz = az + t * dz;
          if ((x - px) * (x - px) + (z - pz) * (z - pz) <= padSq) {
            inside = true;
            break;
          }
        }
      }
      if (inside) {
        const y = flatBase ? rec.flatH : rec.maxY;
        if (highest === null || y > highest) highest = y;
      }
    }
    return highest;
  }

  update(_dt, _elapsed) {
    if (this._facadeSigns.length > 0 && this.detailedGroup.visible) {
      if (this.camera.position.distanceToSquared(this._lastSignCam) > 1.5) {
        this._lastSignCam.copy(this.camera.position);
        const cx = this.camera.position.x;
        const cz = this.camera.position.z;
        const maxDistSq = 54 * 54;
        for (const s of this._facadeSigns) {
          const dx = s.x - cx;
          const dz = s.z - cz;
          s.mesh.visible = dx * dx + dz * dz < maxDistSq;
        }
      }
    }
  }
}
