import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OSM_DATA } from '../data/campusCatalog.js';
import { TERRAIN_BOUNDS, getElevation } from '../data/elevation.js';
import { buildOvalStructures } from './OvalStructures.js';
import { buildCampusMonuments } from './CampusMonuments.js';
import { makeUPBannerTexture } from './landmarks/landmarkUtils.js';
import { optimizeStaticGroup } from './SceneOptimizer.js';
import { loadModelIfPresent } from './AssetLoader.js';

const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);
const QH_BOX = { minX: -44.9, maxX: -34.2, minZ: -16.9, maxZ: -3.2 };

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function insideQhBox(x, z) {
  return x > QH_BOX.minX && x < QH_BOX.maxX && z > QH_BOX.minZ && z < QH_BOX.maxZ;
}

function univMedianZ(x) {
  const t = Math.max(0, Math.min(1, (x + 84) / (-46.8 + 84)));
  return -9.41 + t * (-10.02 + 9.41);
}

function buildSpatialBuildingGrid() {
  const cell = 6;
  const grid = new Map();

  for (const b of OSM_DATA.buildings) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of b.outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const pad = 0.65;
    const box = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };

    const x0 = Math.floor(box.minX / cell);
    const x1 = Math.floor(box.maxX / cell);
    const z0 = Math.floor(box.minZ / cell);
    const z1 = Math.floor(box.maxZ / cell);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = `${cx},${cz}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(box);
      }
    }
  }

  return (x, z) => {
    const list = grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
    if (!list) return false;
    for (const box of list) {
      if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ) return true;
    }
    return false;
  };
}

function buildSpatialRoadCheck() {
  const cell = 8;
  const grid = new Map();
  const nodes = OSM_DATA.roadNodes;

  for (const r of OSM_DATA.roads) {
    const isWalk = PEDESTRIAN_HW.has(r.hw);
    const clearance = isWalk ? 0.38 : 0.88;
    for (let i = 0; i < r.nodes.length - 1; i++) {
      const a = nodes[r.nodes[i]];
      const b = nodes[r.nodes[i + 1]];
      if (!a || !b) continue;
      const seg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], clearance };
      const x0 = Math.floor(Math.min(a[0], b[0]) / cell) - 1;
      const x1 = Math.floor(Math.max(a[0], b[0]) / cell) + 1;
      const z0 = Math.floor(Math.min(a[1], b[1]) / cell) - 1;
      const z1 = Math.floor(Math.max(a[1], b[1]) / cell) + 1;
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const key = `${cx},${cz}`;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(seg);
        }
      }
    }
  }

  return (x, z) => {
    const list = grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
    if (!list) return false;
    for (const s of list) {
      const vx = s.bx - s.ax;
      const vz = s.bz - s.az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / lenSq)) : 0;
      const dist = Math.hypot(x - (s.ax + t * vx), z - (s.az + t * vz));
      if (dist < s.clearance) return true;
    }
    return false;
  };
}

function normGeo(g) {
  const res = g.index ? g.toNonIndexed() : g;
  if (!res.attributes.normal) res.computeVertexNormals();
  if (res.attributes.uv) res.deleteAttribute('uv');
  return res;
}

export class FoliageBuilder {
  constructor(scene, onRequestRender = null) {
    this.scene = scene;
    this.onRequestRender = onRequestRender;
    this.group = new THREE.Group();
    this.group.name = 'CampusFoliage';

    const { trees, palms, hedges, lamps, benches } = this._generateVegetation();
    this.counts = {
      trees: trees.length,
      palms: palms.length,
      hedges: hedges.length,
      lamps: lamps.length,
      benches: benches.length
    };

    this._buildInstancedTrees(trees);
    this._buildInstancedPalms(palms);
    this._buildInstancedHedges(hedges);
    this._buildInstancedLamps(lamps);
    this._buildInstancedBenches(benches);
    this.group.add(buildOvalStructures());
    this.group.add(buildCampusMonuments());
    optimizeStaticGroup(this.group, { mergeOpaqueUntextured: false });

    this.scene.add(this.group);
  }

  _generateVegetation() {
    const hitsBuilding = buildSpatialBuildingGrid();
    const hitsRoad = buildSpatialRoadCheck();

    const isWoodedPark = (p) =>
      p.kind === 'forest' ||
      p.kind === 'wood' ||
      /arboretum|sycip/i.test(p.name || '');

    const isOpenInterior = (p) =>
      p.kind === 'pitch' ||
      p.kind === 'stadium' ||
      /sunken garden|amphitheater|football|basketball|court/i.test(p.name || '');

    const openLawnRings = OSM_DATA.parks
      .filter(isOpenInterior)
      .map(p => p.outer);

    const hitsOpenLawn = (x, z) => {
      for (const ring of openLawnRings) {
        if (pointInRing(x, z, ring)) return true;
      }
      return false;
    };

    const hitsWater = (x, z) => {
      for (const w of OSM_DATA.waters) {
        if (pointInRing(x, z, w.outer)) return true;
      }
      return false;
    };

    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const treeCandidates = [];

    // 1. Campus parks & arboreta (dense interior in forests/wooded parks, shaded park groves in campus greens)
    for (const p of OSM_DATA.parks) {
      if (isOpenInterior(p)) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of p.outer) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const areaApprox = (maxX - minX) * (maxZ - minZ);
      const density = isWoodedPark(p) ? 0.14 : 0.045;
      const count = Math.min(isWoodedPark(p) ? 56 : 24, Math.max(3, Math.floor(areaApprox * density)));
      for (let i = 0; i < count; i++) {
        const tx = minX + rand() * (maxX - minX);
        const tz = minZ + rand() * (maxZ - minZ);
        if (pointInRing(tx, tz, p.outer)) {
          treeCandidates.push({ x: tx, z: tz, scale: 0.72 + rand() * 0.44, kind: i % 3 });
        }
      }
    }

    // 2. Iconic Sunken Garden outer-rim Acacia ring (outside the open grass bowl)
    const sunkenPark = OSM_DATA.parks.find(p => /sunken garden/i.test(p.name || '') && p.outer.length > 10);
    if (sunkenPark) {
      const sCx = sunkenPark.outer.reduce((s, q) => s + q[0], 0) / sunkenPark.outer.length;
      const sCz = sunkenPark.outer.reduce((s, q) => s + q[1], 0) / sunkenPark.outer.length;
      const ring = sunkenPark.outer;
      for (let i = 0; i < ring.length; i++) {
        const [x0, z0] = ring[i];
        const [x1, z1] = ring[(i + 1) % ring.length];
        const segLen = Math.hypot(x1 - x0, z1 - z0);
        const steps = Math.max(1, Math.floor(segLen / 3.0));
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.35) / steps;
          const bx = x0 + (x1 - x0) * t;
          const bz = z0 + (z1 - z0) * t;
          const rx = bx - sCx;
          const rz = bz - sCz;
          const rLen = Math.hypot(rx, rz) || 1;
          treeCandidates.push({
            x: bx + (rx / rLen) * 1.15,
            z: bz + (rz / rLen) * 1.15,
            scale: 0.85 + rand() * 0.35,
            kind: (i + s) % 3
          });
        }
      }
    }

    // 3. University Ave outer lawns, Academic Oval (Roxas/Osmeña), Quirino, Velasquez & Lagoon banks
    for (const r of OSM_DATA.roads) {
      if (!/roxas|osmena|osmeña|university|velasquez|quirino|laurel|apacible|magsaysay/i.test(r.name || '')) continue;
      const isUniv = /university/i.test(r.name || '');
      const latDist = isUniv ? 1.85 : 1.55;
      for (let i = 0; i < r.nodes.length - 1; i++) {
        const a = OSM_DATA.roadNodes[r.nodes[i]];
        const b = OSM_DATA.roadNodes[r.nodes[i + 1]];
        if (!a || !b) continue;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 1.2) continue;
        const nx = -dz / len;
        const nz = dx / len;
        const steps = Math.max(1, Math.floor(len / 3.1));
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const bx = a[0] + dx * t;
          const bz = a[1] + dz * t;
          for (const side of [-1, 1]) {
            treeCandidates.push({
              x: bx + nx * latDist * side,
              z: bz + nz * latDist * side,
              scale: 0.74 + rand() * 0.42,
              kind: (s + (side > 0 ? 1 : 0)) % 3
            });
          }
        }
      }
    }

    // UP Lagoon bank Acacias within 1 km of Quezon Hall
    for (const w of OSM_DATA.waters) {
      const ring = w.outer;
      if (!ring || ring.length < 4) continue;
      if (!ring.some(([x, z]) => Math.hypot(x + 36.56, z + 9.88) <= 65)) continue;
      const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length;
      const cz = ring.reduce((s, q) => s + q[1], 0) / ring.length;
      for (let i = 0; i < ring.length; i += 2) {
        const [x, z] = ring[i];
        const rx = x - cx;
        const rz = z - cz;
        const rLen = Math.hypot(rx, rz) || 1;
        treeCandidates.push({
          x: x + (rx / rLen) * 1.1,
          z: z + (rz / rLen) * 1.1,
          scale: 0.78 + rand() * 0.36,
          kind: i % 3
        });
      }
    }

    const inTerrainBounds = (x, z, margin = 2.8) =>
      x >= TERRAIN_BOUNDS.minX + margin &&
      x <= TERRAIN_BOUNDS.maxX - margin &&
      z >= TERRAIN_BOUNDS.minZ + margin &&
      z <= TERRAIN_BOUNDS.maxZ - margin;

    const trees = treeCandidates.filter(t => {
      if (
        !inTerrainBounds(t.x, t.z, 2.8) ||
        insideQhBox(t.x, t.z) ||
        hitsBuilding(t.x, t.z) ||
        hitsRoad(t.x, t.z) ||
        hitsOpenLawn(t.x, t.z) ||
        hitsWater(t.x, t.z)
      ) {
        return false;
      }
      return true;
    });

    // 4. University Ave center median Royal Palms + low tropical hedges, plus Quezon Hall side lawn palms
    const palms = [];
    const hedges = [];
    for (let x = -83.2; x <= -47.2; x += 2.35) {
      const mz = univMedianZ(x);
      // Leave crisp pedestrian break right before the Oblation Plaza crosswalk
      if (x > -47.6 && x < -45.5) continue;
      hedges.push({ x, z: mz, len: 1.95, rotY: -0.016 });
    }
    for (let x = -82.5; x <= -47.5; x += 3.2) {
      palms.push({ x, z: univMedianZ(x), scale: 0.85 + rand() * 0.25 });
    }
    // Tall slender Royal Palms flanking Quezon Hall N & S front lawns (matching real photos)
    for (const [px, pz, sc] of [
      [-40.4, -13.6, 0.96],
      [-39.1, -13.9, 1.04],
      [-40.6, -6.2, 0.94],
      [-39.2, -5.9, 1.02]
    ]) {
      if (!hitsBuilding(px, pz)) palms.push({ x: px, z: pz, scale: sc });
    }

    // 5. Academic Oval sidewalk lamp posts & park benches along Osmeña / Roxas park verges
    const lamps = [];
    const benches = [];
    const streetClear = (x, z) =>
      inTerrainBounds(x, z, 2.5) && !insideQhBox(x, z) && !hitsBuilding(x, z) && !hitsRoad(x, z) && !hitsWater(x, z);

    for (const r of OSM_DATA.roads) {
      const rName = r.name || '';
      const isOval = /osmeña|osmena|m\. roxas/i.test(rName);
      const isMajorCampusAve =
        isOval || /university ave|a\. roces|quirino|guerrero|regidor|magsaysay|jacinto/i.test(rName);
      if (!isMajorCampusAve) continue;
      for (let i = 0; i < r.nodes.length - 1; i++) {
        const a = OSM_DATA.roadNodes[r.nodes[i]];
        const b = OSM_DATA.roadNodes[r.nodes[i + 1]];
        if (!a || !b) continue;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 2.0) continue;
        const nx = -dz / len;
        const nz = dx / len;
        const roadAngle = Math.atan2(dx, dz);
        const lampSteps = Math.max(1, Math.floor(len / 6.5));
        for (let s = 0; s < lampSteps; s++) {
          const t = (s + 0.5) / lampSteps;
          const bx0 = a[0] + dx * t;
          const bz0 = a[1] + dz * t;
          for (const lat of [0.96, -0.96, 1.55, -1.55]) {
            const lx = bx0 + nx * lat;
            const lz = bz0 + nz * lat;
            if (streetClear(lx, lz) && !lamps.some(p => Math.hypot(p.x - lx, p.z - lz) < 4.5)) {
              lamps.push({ x: lx, z: lz, rotY: roadAngle });
              break;
            }
          }
        }
        if (!isOval) continue;
        const benchSteps = Math.max(1, Math.floor(len / 11.0));
        for (let s = 0; s < benchSteps; s++) {
          const t = (s + 0.25) / benchSteps;
          const bx0 = a[0] + dx * t;
          const bz0 = a[1] + dz * t;
          for (const lat of [1.65, -1.65, 1.25, -1.25]) {
            const bx = bx0 + nx * lat;
            const bz = bz0 + nz * lat;
            if (streetClear(bx, bz) && !benches.some(p => Math.hypot(p.x - bx, p.z - bz) < 6.0)) {
              benches.push({ x: bx, z: bz, rotY: roadAngle + Math.PI / 2 });
              break;
            }
          }
        }
      }
    }

    return { trees, palms, hedges, lamps, benches };
  }

  _buildInstancedTrees(trees) {
    if (trees.length === 0) return;

    const mainTrunk = new THREE.CylinderGeometry(0.075, 0.165, 1.12, 6);
    mainTrunk.translate(0, 0.48, 0);
    const branchSpecs = [
      [0.042, 0.068, 0.62, 0.52, 0.15, 0.16, 0.94, 0.06],
      [0.038, 0.064, 0.56, -0.48, 0.32, -0.15, 0.92, -0.09],
      [0.036, 0.058, 0.52, 0.28, -0.46, 0.04, 0.98, -0.14],
      [0.034, 0.055, 0.48, -0.24, 0.44, -0.05, 0.96, 0.13]
    ];
    const trunkParts = [normGeo(mainTrunk)];
    mainTrunk.dispose();
    for (const [rt, rb, h, rz, rx, tx, ty, tz] of branchSpecs) {
      const b = new THREE.CylinderGeometry(rt, rb, h, 5);
      b.rotateZ(rz);
      b.rotateX(rx);
      b.translate(tx, ty, tz);
      trunkParts.push(normGeo(b));
      b.dispose();
    }
    const trunkGeo = mergeGeometries(trunkParts, false);
    trunkParts.forEach(g => g.dispose());

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a573a, roughness: 0.90, flatShading: true });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    const palette = [0x74ab33, 0x5c942a, 0x447323];
    const buckets = [[], [], []];
    trees.forEach(t => buckets[t.kind % 3].push(t));

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const treeTransforms = [];
    trees.forEach((t, i) => {
      dummy.position.set(t.x, getElevation(t.x, t.z) - 0.05, t.z);
      dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      treeTransforms.push(dummy.matrix.clone());
    });
    this.group.add(trunkInst);

    const proceduralMeshes = [trunkInst];

    // Sculpted 3-lobe angular faceted low-poly crowns (60 tris/tree, maintaining acacia silhouette)
    buckets.forEach((list, kind) => {
      if (list.length === 0) return;
      const lobes = [];
      const specs = [
        [0.54, 0.00, 1.40, 0.00, 1.24, 0.84, 1.18],
        [0.44, 0.44, 1.14, 0.16, 1.16, 0.76, 1.12],
        [0.43, -0.42, 1.12, -0.18, 1.14, 0.74, 1.12]
      ];
      for (const [r, px, py, pz, sx, sy, sz] of specs) {
        const g = new THREE.IcosahedronGeometry(r, 0);
        g.scale(sx, sy, sz);
        g.rotateY(kind * 0.9 + px * 1.4);
        g.translate(px, py, pz);
        lobes.push(normGeo(g));
        g.dispose();
      }

      const canopyGeo = mergeGeometries(lobes, false);
      lobes.forEach(g => g.dispose());

      const canopyMat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        flatShading: true
      });
      const inst = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      list.forEach((t, idx) => {
        dummy.position.set(t.x, getElevation(t.x, t.z) - 0.05, t.z);
        dummy.rotation.set(0, (idx * 2.1) % (Math.PI * 2), 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);

        const dh = (((idx * 37) % 11) - 5) * 0.005;
        const dl = (((idx * 53) % 13) - 6) * 0.01;
        tmpColor.setHex(palette[kind]).offsetHSL(dh, 0, dl);
        inst.setColorAt(idx, tmpColor);
      });
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.group.add(inst);
      proceduralMeshes.push(inst);
    });

    this._trySwapInstancedModel('acacia-tree', treeTransforms, proceduralMeshes);
  }

  _buildInstancedPalms(palms) {
    if (palms.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.048, 0.085, 1.95, 6);
    trunkGeo.translate(0, 0.90, 0);
    const trunkInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x7c7468, roughness: 0.9, flatShading: true }),
      palms.length
    );
    trunkInst.castShadow = true;

    const frondGeos = [];
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const g = new THREE.ConeGeometry(0.24, 0.72, 4);
      g.rotateX(Math.PI * 0.38);
      g.scale(1.0, 0.45, 1.0);
      g.translate(0, 0.02, 0.34);
      g.rotateY(ang);
      g.translate(0, 1.84, 0);
      frondGeos.push(normGeo(g));
      g.dispose();
    }
    const tuft = new THREE.DodecahedronGeometry(0.18, 0);
    tuft.translate(0, 1.88, 0);
    frondGeos.push(normGeo(tuft));
    tuft.dispose();

    const crownGeo = mergeGeometries(frondGeos, false);
    frondGeos.forEach(g => g.dispose());

    const crownInst = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
      palms.length
    );
    crownInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const palmTransforms = [];
    palms.forEach((p, idx) => {
      dummy.position.set(p.x, getElevation(p.x, p.z) - 0.04, p.z);
      dummy.rotation.set(0, (idx * 1.1) % (Math.PI * 2), 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      crownInst.setMatrixAt(idx, dummy.matrix);
      palmTransforms.push(dummy.matrix.clone());

      const dh = (((idx * 29) % 9) - 4) * 0.005;
      const dl = (((idx * 41) % 11) - 5) * 0.009;
      tmpColor.setHex(0x2f7a38).offsetHSL(dh, 0, dl);
      crownInst.setColorAt(idx, tmpColor);
    });
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    this.group.add(trunkInst, crownInst);

    this._trySwapInstancedModel('royal-palm', palmTransforms, [trunkInst, crownInst]);
  }

  _buildInstancedHedges(hedges) {
    if (hedges.length === 0) return;

    const puffs = [];
    for (let k = 0; k < 6; k++) {
      const g = new THREE.DodecahedronGeometry(0.165, 0);
      g.scale(0.85, 0.92 + (k % 2) * 0.14, 1.15);
      g.rotateY(k * 0.7);
      g.translate(-0.40 + (k / 5) * 0.80, 0.13 + (k % 2) * 0.025, (k % 2 === 0 ? 1 : -1) * 0.03);
      puffs.push(normGeo(g));
      g.dispose();
    }
    const hedgeGeo = mergeGeometries(puffs, false);
    puffs.forEach(g => g.dispose());

    const inst = new THREE.InstancedMesh(
      hedgeGeo,
      new THREE.MeshStandardMaterial({ color: 0x5c942a, roughness: 0.86, flatShading: true }),
      hedges.length
    );
    inst.castShadow = false;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    hedges.forEach((h, idx) => {
      dummy.position.set(h.x, getElevation(h.x, h.z) - 0.04, h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.len, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(inst);
  }

  _buildInstancedLamps(lamps) {
    if (lamps.length === 0) return;

    // Grounded concrete plinth (-0.22..+0.14) + realistic 1:1 ~6.6m campus lamp pole
    const plinth = new THREE.BoxGeometry(0.12, 0.36, 0.12);
    plinth.translate(0, -0.04, 0);
    const pole = new THREE.CylinderGeometry(0.018, 0.026, 0.64, 6);
    pole.translate(0, 0.35, 0);
    const arm = new THREE.BoxGeometry(0.24, 0.022, 0.024);
    arm.translate(0, 0.66, 0);
    const bTop = new THREE.BoxGeometry(0.14, 0.012, 0.012);
    bTop.translate(-0.085, 0.55, 0);
    const bBot = new THREE.BoxGeometry(0.14, 0.012, 0.012);
    bBot.translate(-0.085, 0.29, 0);
    const postGeo = mergeGeometries([normGeo(plinth), normGeo(pole), normGeo(arm), normGeo(bTop), normGeo(bBot)], false);
    plinth.dispose(); pole.dispose(); arm.dispose(); bTop.dispose(); bBot.dispose();

    const g1 = new THREE.SphereGeometry(0.042, 6, 5);
    g1.translate(-0.10, 0.64, 0);
    const g2 = new THREE.SphereGeometry(0.042, 6, 5);
    g2.translate(0.10, 0.64, 0);
    const globesGeo = mergeGeometries([normGeo(g1), normGeo(g2)], false);
    g1.dispose(); g2.dispose();

    const bannerGeo = new THREE.PlaneGeometry(0.12, 0.24);
    bannerGeo.translate(-0.085, 0.42, 0);

    const postInst = new THREE.InstancedMesh(
      postGeo,
      new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.68, metalness: 0.25, flatShading: true }),
      lamps.length
    );
    postInst.castShadow = false;

    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.12,
      flatShading: true
    });
    globeMat.userData = { dynamicNight: true, isStreetLamp: true };
    const globesInst = new THREE.InstancedMesh(
      globesGeo,
      globeMat,
      lamps.length
    );

    const bannerTex = makeUPBannerTexture();
    const bannerInst = new THREE.InstancedMesh(
      bannerGeo,
      new THREE.MeshStandardMaterial({
        color: bannerTex ? 0xffffff : 0x9c3230,
        map: bannerTex,
        side: THREE.DoubleSide,
        roughness: 0.74
      }),
      lamps.length
    );
    bannerInst.castShadow = false;

    const dummy = new THREE.Object3D();
    lamps.forEach((l, idx) => {
      dummy.position.set(l.x, getElevation(l.x, l.z) - 0.04, l.z);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
      globesInst.setMatrixAt(idx, dummy.matrix);
      bannerInst.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(postInst, globesInst, bannerInst);
  }

  _buildInstancedBenches(benches) {
    if (benches.length === 0) return;

    const top = new THREE.BoxGeometry(0.36, 0.045, 0.13);
    top.translate(0, 0.13, 0);
    const l1 = new THREE.BoxGeometry(0.06, 0.14, 0.11);
    l1.translate(-0.12, 0.05, 0);
    const l2 = new THREE.BoxGeometry(0.06, 0.14, 0.11);
    l2.translate(0.12, 0.05, 0);
    const benchGeo = mergeGeometries([normGeo(top), normGeo(l1), normGeo(l2)], false);
    top.dispose(); l1.dispose(); l2.dispose();

    const inst = new THREE.InstancedMesh(
      benchGeo,
      new THREE.MeshStandardMaterial({ color: 0x8f7e6d, roughness: 0.88, flatShading: true }),
      benches.length
    );
    inst.castShadow = false;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    benches.forEach((b, idx) => {
      dummy.position.set(b.x, getElevation(b.x, b.z) - 0.04, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(inst);
  }

  async _trySwapInstancedModel(name, transforms, proceduralMeshes) {
    if (typeof window === 'undefined' || transforms.length === 0) return;
    const model = await loadModelIfPresent(name);
    if (!model) return;

    const loadedMeshes = [];
    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const geo = obj.geometry.clone();
      geo.applyMatrix4(obj.matrixWorld);
      const inst = new THREE.InstancedMesh(geo, obj.material, transforms.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < transforms.length; i++) {
        inst.setMatrixAt(i, transforms[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      loadedMeshes.push(inst);
    });

    if (loadedMeshes.length === 0) return;
    proceduralMeshes.forEach((m) => {
      m.visible = false;
    });
    loadedMeshes.forEach((m) => this.group.add(m));
    this.onRequestRender?.();
  }
}
