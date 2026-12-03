import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, OSM_DATA } from '../data/campusCatalog.js';
import { TERRAIN_BOUNDS, getElevation } from '../data/elevation.js';
import { optimizeStaticGroup } from './SceneOptimizer.js';

function subdividePolyline(pts, maxStep = 2.0) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }
  return out;
}

function addBoxSegment(list, x1, z1, x2, z2, yOffset, height, thickness) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.04) return;
  const y1 = getElevation(x1, z1);
  const y2 = getElevation(x2, z2);
  const halfT = thickness * 0.5;
  const nx = (-dz / len) * halfT;
  const nz = (dx / len) * halfT;

  const y1Top = y1 + yOffset + height * 0.5;
  const y2Top = y2 + yOffset + height * 0.5;
  const y1Bot = y1 + Math.min(0, yOffset - height * 0.5) - 0.25;
  const y2Bot = y2 + Math.min(0, yOffset - height * 0.5) - 0.25;

  // 8 corners of terrain-following sloped prism
  const p0 = [x1 + nx, y1Top, z1 + nz];
  const p1 = [x1 - nx, y1Top, z1 - nz];
  const p2 = [x2 + nx, y2Top, z2 + nz];
  const p3 = [x2 - nx, y2Top, z2 - nz];
  const b0 = [x1 + nx, y1Bot, z1 + nz];
  const b1 = [x1 - nx, y1Bot, z1 - nz];
  const b2 = [x2 + nx, y2Bot, z2 + nz];
  const b3 = [x2 - nx, y2Bot, z2 - nz];

  const pos = [
    // Top
    ...p0, ...p1, ...p2, ...p1, ...p3, ...p2,
    // Left side (+n)
    ...b0, ...p0, ...p2, ...b0, ...p2, ...b2,
    // Right side (-n)
    ...p1, ...b1, ...p3, ...b1, ...b3, ...p3,
    // Start cap
    ...b1, ...p1, ...p0, ...b1, ...p0, ...b0,
    // End cap
    ...p2, ...p3, ...b3, ...p2, ...b3, ...b2
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uvs = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length; i += 3) {
    uvs[(i / 3) * 2] = (pos[i] + pos[i + 2]) * 0.5;
    uvs[(i / 3) * 2 + 1] = pos[i + 1] * 2.0;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  list.push(geo);
}

function addFencePanel(list, x1, z1, x2, z2, yBotRel, yTopRel, repeatPerUnit = 2.2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;

  const y1 = getElevation(x1, z1);
  const y2 = getElevation(x2, z2);

  const uMax = len * repeatPerUnit;
  const positions = [
    x1, y1 + yBotRel, z1,
    x2, y2 + yBotRel, z2,
    x2, y2 + yTopRel, z2,

    x1, y1 + yBotRel, z1,
    x2, y2 + yTopRel, z2,
    x1, y1 + yTopRel, z1
  ];
  const nx = -dz / len;
  const nz = dx / len;
  const normals = [
    nx, 0, nz, nx, 0, nz, nx, 0, nz,
    nx, 0, nz, nx, 0, nz, nx, 0, nz
  ];
  const uvs = [
    0, 0,
    uMax, 0,
    uMax, 1,
    0, 0,
    uMax, 1,
    0, 1
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  list.push(geo);
}

const EXCLUDED_CPG_OUTER_WAYS = new Set(['way-29251486', 'way-1309426182']);
const KATIPUNAN_INNER_WAYS = new Set(['way-617654364', 'way-616937688', 'way-705391620']);

function roadHalfWidth(hw) {
  if (hw === 'primary' || hw === 'trunk') return 0.78;
  if (hw === 'secondary') return 0.63;
  if (hw === 'tertiary') return 0.53;
  return 0.42;
}

function buildCampusRoadSegments() {
  const segs = [];
  const nodes = OSM_DATA.roadNodes;
  for (const r of OSM_DATA.roads) {
    const isPed = r.hw === 'footway' || r.hw === 'path' || r.hw === 'steps' || r.hw === 'pedestrian' || r.hw === 'cycleway';
    for (let i = 0; i < r.nodes.length - 1; i++) {
      const a = nodes[r.nodes[i]];
      const b = nodes[r.nodes[i + 1]];
      if (!a || !b) continue;
      segs.push({ id: r.id, ax: a[0], az: a[1], bx: b[0], bz: b[1], isPed, hw: r.hw });
    }
  }
  return segs;
}

function distToSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function buildRoadFollowingPerimeterWalls(roadSegs, existingBarriers) {
  const nodes = OSM_DATA.roadNodes;
  const perimeterRoads = OSM_DATA.roads.filter(r => {
    if (KATIPUNAN_INNER_WAYS.has(r.id)) return true;
    if (/carlos p\. garcia/i.test(r.name || '') && !EXCLUDED_CPG_OUTER_WAYS.has(r.id)) return true;
    return false;
  });

  const isBlocked = (mx, mz, parentId) => {
    if (
      mx < TERRAIN_BOUNDS.minX + 1.5 ||
      mx > TERRAIN_BOUNDS.maxX - 1.5 ||
      mz < TERRAIN_BOUNDS.minZ + 1.5 ||
      mz > TERRAIN_BOUNDS.maxZ - 1.5
    ) {
      return true;
    }
    for (const s of roadSegs) {
      if (s.id === parentId) continue;
      // Ignore outer parallel carriageway of same perimeter avenue
      if (s.isPed) {
        if (distToSeg(mx, mz, s.ax, s.az, s.bx, s.bz) < 0.72) return true;
      } else if (distToSeg(mx, mz, s.ax, s.az, s.bx, s.bz) < 1.35) {
        return true;
      }
    }
    for (const eb of existingBarriers) {
      if (!eb.pts || eb.pts.length < 2) continue;
      for (let i = 0; i < eb.pts.length - 1; i++) {
        if (distToSeg(mx, mz, eb.pts[i][0], eb.pts[i][1], eb.pts[i + 1][0], eb.pts[i + 1][1]) < 1.35) {
          return true;
        }
      }
    }
    return false;
  };

  const generated = [];
  for (const r of perimeterRoads) {
    const rawPts = r.nodes.map(id => nodes[id]).filter(Boolean);
    if (rawPts.length < 2) continue;
    const pts = subdividePolyline(rawPts, 1.4);
    const offset = roadHalfWidth(r.hw) + 0.38;

    let curRun = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;

      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      // Pick normal pointing inward toward campus center (0, -10)
      let nx = -dz / len;
      let nz = dx / len;
      if (nx * (0 - mx) + nz * (-10 - mz) < 0) {
        nx = -nx;
        nz = -nz;
      }

      const wx1 = x1 + nx * offset;
      const wz1 = z1 + nz * offset;
      const wx2 = x2 + nx * offset;
      const wz2 = z2 + nz * offset;
      const wmx = (wx1 + wx2) * 0.5;
      const wmz = (wz1 + wz2) * 0.5;

      if (isBlocked(wmx, wmz, r.id)) {
        if (curRun.length > 1) generated.push({ kind: 'fence', pts: curRun });
        curRun = [];
      } else {
        if (curRun.length === 0) curRun.push([wx1, wz1]);
        curRun.push([wx2, wz2]);
      }
    }
    if (curRun.length > 1) generated.push({ kind: 'fence', pts: curRun });
  }
  return generated;
}

export class BarrierBuilder {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'CampusBarriers';

    this._buildBarriers();
    optimizeStaticGroup(this.group);
    this.scene.add(this.group);
  }

  _buildBarriers() {
    const roadSegs = buildCampusRoadSegments();
    // Keep genuine campus-area OSM barriers (exclude off-campus suburbs, off-terrain edges, and road/building crossings)
    const bldgBoxes = BUILDINGS.filter(b => b.outer && b.outer.length >= 3 && !b.isGroundLandmark).map(b => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of b.outer) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      return { x0, x1, z0, z1 };
    });
    const segBlocked = (mx, mz) => {
      for (const s of roadSegs) {
        if (!s.isPed && distToSeg(mx, mz, s.ax, s.az, s.bx, s.bz) < roadHalfWidth(s.hw) + 0.22) {
          return true;
        }
      }
      for (const bb of bldgBoxes) {
        if (mx >= bb.x0 - 0.05 && mx <= bb.x1 + 0.05 && mz >= bb.z0 - 0.05 && mz <= bb.z1 + 0.05) {
          return true;
        }
      }
      return false;
    };

    const rawOsm = [];
    for (const bar of (OSM_DATA.barriers || [])) {
      if (!bar.pts || bar.pts.length < 2) continue;
      const inCampus = bar.pts.every(([x, z]) =>
        x >= -112 && x <= 63.5 && z >= -95 && z <= 77 &&
        x >= TERRAIN_BOUNDS.minX + 1.5 && x <= TERRAIN_BOUNDS.maxX - 1.5 &&
        z >= TERRAIN_BOUNDS.minZ + 1.5 && z <= TERRAIN_BOUNDS.maxZ - 1.5
      );
      if (!inCampus) continue;
      const mid = bar.pts[Math.floor(bar.pts.length / 2)];
      let onHighway = false;
      for (const s of roadSegs) {
        if (!s.isPed && (s.hw === 'primary' || s.hw === 'trunk') && distToSeg(mid[0], mid[1], s.ax, s.az, s.bx, s.bz) < 0.95) {
          onHighway = true;
          break;
        }
      }
      if (onHighway) continue;

      const segs = subdividePolyline(bar.pts, 1.4);
      let curRun = [];
      for (let i = 0; i < segs.length - 1; i++) {
        const mx = (segs[i][0] + segs[i + 1][0]) * 0.5;
        const mz = (segs[i][1] + segs[i + 1][1]) * 0.5;
        if (segBlocked(mx, mz)) {
          if (curRun.length > 1) rawOsm.push({ ...bar, pts: curRun });
          curRun = [];
        } else {
          if (curRun.length === 0) curRun.push(segs[i]);
          curRun.push(segs[i + 1]);
        }
      }
      if (curRun.length > 1) rawOsm.push({ ...bar, pts: curRun });
    }

    const perimeterWalls = buildRoadFollowingPerimeterWalls(roadSegs, rawOsm);
    const barriers = [...rawOsm, ...perimeterWalls];
    if (barriers.length === 0) return;

    const maroonGeos = [];
    const creamGeos = [];
    const pillarMaroonGeos = [];
    const ironFenceGeos = [];
    const hedgeGeos = [];

    const pillarStep = 1.25;

    for (const bar of barriers) {
      if (!bar.pts || bar.pts.length < 2) continue;
      const pts = subdividePolyline(bar.pts, 2.0);

      if (bar.kind === 'hedge') {
        for (let i = 0; i < pts.length - 1; i++) {
          addBoxSegment(hedgeGeos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.12, 0.22, 0.16);
        }
        continue;
      }

      const isWallOnly = bar.kind === 'retaining_wall';
      const baseH = isWallOnly ? 0.28 : 0.16;

      let distAccum = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.05) continue;

        addBoxSegment(maroonGeos, x1, z1, x2, z2, baseH / 2, baseH, 0.085);
        addBoxSegment(creamGeos, x1, z1, x2, z2, baseH + 0.015, 0.03, 0.10);

        if (!isWallOnly) {
          addFencePanel(ironFenceGeos, x1, z1, x2, z2, baseH + 0.03, 0.41, 2.3);

          const angle = Math.atan2(dx, dz);
          const count = Math.max(1, Math.floor((distAccum + segLen) / pillarStep) - Math.floor(distAccum / pillarStep));
          const addPillar = (px, pz) => {
            const py = getElevation(px, pz);
            const pGeo = new THREE.BoxGeometry(0.14, 0.70, 0.14);
            pGeo.rotateY(angle);
            pGeo.translate(px, py + 0.10, pz);
            creamGeos.push(pGeo.index ? pGeo.toNonIndexed() : pGeo);

            const capGeo = new THREE.BoxGeometry(0.18, 0.04, 0.18);
            capGeo.rotateY(angle);
            capGeo.translate(px, py + 0.45, pz);
            creamGeos.push(capGeo.index ? capGeo.toNonIndexed() : capGeo);

            const trimGeo = new THREE.BoxGeometry(0.15, 0.21, 0.09);
            trimGeo.rotateY(angle);
            trimGeo.translate(px, py + 0.29, pz);
            pillarMaroonGeos.push(trimGeo.index ? trimGeo.toNonIndexed() : trimGeo);
          };

          if (i === 0) addPillar(x1, z1);
          for (let k = 1; k <= count; k++) {
            const targetD = (Math.floor(distAccum / pillarStep) + k) * pillarStep - distAccum;
            const t = targetD / segLen;
            if (t > 0.06 && t < 0.96) {
              addPillar(x1 + dx * t, z1 + dz * t);
            }
          }
          if (i === pts.length - 2) addPillar(x2, z2);
        }

        distAccum += segLen;
      }
    }

    const addMerged = (geos, mat, cast = true) => {
      if (geos.length === 0) return;
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      this.group.add(m);
      geos.forEach(g => g.dispose());
    };

    addMerged(maroonGeos, new THREE.MeshStandardMaterial({ map: this.textures.wallMaroon, roughness: 0.88, metalness: 0.02 }));
    addMerged(creamGeos, new THREE.MeshStandardMaterial({ map: this.textures.wallCream, roughness: 0.85, metalness: 0.02 }));
    addMerged(pillarMaroonGeos, new THREE.MeshStandardMaterial({ color: 0x8a2822, roughness: 0.85 }));
    addMerged(
      ironFenceGeos,
      new THREE.MeshStandardMaterial({
        map: this.textures.ironFence,
        alphaTest: 0.45,
        transparent: false,
        roughness: 0.5,
        metalness: 0.55,
        side: THREE.DoubleSide
      }),
      false
    );
    addMerged(hedgeGeos, new THREE.MeshStandardMaterial({ color: 0x2e6f34, roughness: 0.92 }));
  }
}
