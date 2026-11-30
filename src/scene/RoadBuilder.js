import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OSM_DATA } from '../data/campusCatalog.js';
import { TERRAIN_BOUNDS, getElevation } from '../data/elevation.js';

const ROAD_BOUNDS = {
  minX: TERRAIN_BOUNDS.minX + 0.65,
  maxX: TERRAIN_BOUNDS.maxX - 0.65,
  minZ: TERRAIN_BOUNDS.minZ + 0.65,
  maxZ: TERRAIN_BOUNDS.maxZ - 0.65
};

function clipSegmentToBox(ax, az, bx, bz, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const p = [-dx, dx, -dz, dz];
  const q = [ax - box.minX, box.maxX - ax, az - box.minZ, box.maxZ - az];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return null;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [ax + t0 * dx, az + t0 * dz],
    [ax + t1 * dx, az + t1 * dz]
  ];
}

function clipPolylineToBounds(pts, box = ROAD_BOUNDS) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegmentToBox(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], box);
    if (!seg) {
      if (cur.length > 1) runs.push(cur);
      cur = [];
      continue;
    }
    const [p0, p1] = seg;
    if (cur.length === 0) {
      cur.push(p0, p1);
    } else {
      const last = cur[cur.length - 1];
      if (Math.hypot(p0[0] - last[0], p0[1] - last[1]) < 0.05) {
        cur.push(p1);
      } else {
        if (cur.length > 1) runs.push(cur);
        cur = [p0, p1];
      }
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function buildBuildingProximityCheck() {
  const cell = 16;
  const grid = new Map();
  for (const b of OSM_DATA.buildings) {
    const gx = Math.floor(b.cx / cell);
    const gz = Math.floor(b.cz / cell);
    const key = `${gx},${gz}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([b.cx, b.cz]);
  }
  return (x, z, radius = 15) => {
    const gx0 = Math.floor((x - radius) / cell);
    const gx1 = Math.floor((x + radius) / cell);
    const gz0 = Math.floor((z - radius) / cell);
    const gz1 = Math.floor((z + radius) / cell);
    const rSq = radius * radius;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = grid.get(`${gx},${gz}`);
        if (!list) continue;
        for (const [bx, bz] of list) {
          const dx = bx - x;
          const dz = bz - z;
          if (dx * dx + dz * dz <= rSq) return true;
        }
      }
    }
    return false;
  };
}

const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);
const QH_PLAZA_BOX = { minX: -44.6, maxX: -34.2, minZ: -16.8, maxZ: -3.2 };
const QH_BUILDING_BOX = { minX: -38.55, maxX: -35.30, minZ: -16.65, maxZ: -3.45 };
const QH_CENTER = { x: -36.56, z: -9.88 };

function roadWidth(hw) {
  switch (hw) {
    case 'primary':
    case 'trunk':
      return 1.55;
    case 'secondary':
      return 1.25;
    case 'tertiary':
      return 1.05;
    case 'residential':
    case 'unclassified':
      return 0.82;
    case 'service':
      return 0.46;
    default:
      return 0.36;
  }
}

function subdividePolyline(rawPts, maxStep = 1.0) {
  const clean = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(rawPts[i][0] - prev[0], rawPts[i][1] - prev[1]) >= 0.03) {
      clean.push(rawPts[i]);
    }
  }
  if (clean.length < 2) return clean;
  const out = [clean[0]];
  for (let i = 0; i < clean.length - 1; i++) {
    const [x1, z1] = clean[i];
    const [x2, z2] = clean[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }
  return out;
}

function splitOutsideBox(pts, box) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a[0] + b[0]) * 0.5;
    const mz = (a[1] + b[1]) * 0.5;
    const inside = mx > box.minX && mx < box.maxX && mz > box.minZ && mz < box.maxZ;
    if (!inside) {
      if (cur.length === 0) cur.push(a);
      cur.push(b);
    } else if (cur.length > 1) {
      runs.push(cur);
      cur = [];
    } else {
      cur = [];
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function computeMiterFrames(pts) {
  const segNormals = [];
  const segLens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dz = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dz) || 1;
    segLens.push(len);
    segNormals.push([-dz / len, dx / len]);
  }
  const miters = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) {
      miters.push(segNormals[0]);
    } else if (i === pts.length - 1) {
      miters.push(segNormals[segNormals.length - 1]);
    } else {
      const n0 = segNormals[i - 1];
      const n1 = segNormals[i];
      const bx = n0[0] + n1[0];
      const bz = n0[1] + n1[1];
      const bLen = Math.hypot(bx, bz);
      if (bLen < 1e-4) {
        miters.push(n1);
      } else {
        const ux = bx / bLen;
        const uz = bz / bLen;
        const dot = ux * n1[0] + uz * n1[1];
        const scale = dot > 0.25 ? Math.min(1.5, 1.0 / dot) : 1.5;
        miters.push([ux * scale, uz * scale]);
      }
    }
  }
  return { miters, segLens };
}

function buildRibbon(rawPts, halfW, yOffset = 0, bridgeLift = 0, lateralOffset = 0) {
  const pts = subdividePolyline(rawPts, 0.75);
  if (pts.length < 2) return null;

  const { miters, segLens } = computeMiterFrames(pts);
  const left = [];
  const right = [];
  const uVals = [0];
  let accum = 0;

  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      accum += segLens[i - 1];
      uVals.push(accum * 0.5);
    }
    const [px, pz] = pts[i];
    const [mx, mz] = miters[i];
    const cx = px + mx * lateralOffset;
    const cz = pz + mz * lateralOffset;
    left.push([cx + mx * halfW, cz + mz * halfW]);
    right.push([cx - mx * halfW, cz - mz * halfW]);
  }

  const positions = [];
  const uvs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1L, z1L] = left[i];
    const [x1R, z1R] = right[i];
    const [x2L, z2L] = left[i + 1];
    const [x2R, z2R] = right[i + 1];

    const y1L = getElevation(x1L, z1L) + yOffset + bridgeLift;
    const y1R = getElevation(x1R, z1R) + yOffset + bridgeLift;
    const y2L = getElevation(x2L, z2L) + yOffset + bridgeLift;
    const y2R = getElevation(x2R, z2R) + yOffset + bridgeLift;

    const u0 = uVals[i];
    const u1 = uVals[i + 1];

    positions.push(x1L, y1L, z1L, x1R, y1R, z1R, x2L, y2L, z2L);
    uvs.push(0, u0, 1, u0, 0, u1);

    positions.push(x1R, y1R, z1R, x2R, y2R, z2R, x2L, y2L, z2L);
    uvs.push(1, u0, 1, u1, 0, u1);
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildEndCap(x, z, radius, yOffset = 0, bridgeLift = 0) {
  const segs = 8;
  const cy = getElevation(x, z) + yOffset + bridgeLift;
  const positions = [];
  const uvs = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = x + Math.cos(a0) * radius;
    const z0 = z + Math.sin(a0) * radius;
    const x1 = x + Math.cos(a1) * radius;
    const z1 = z + Math.sin(a1) * radius;
    const y0 = getElevation(x0, z0) + yOffset + bridgeLift;
    const y1 = getElevation(x1, z1) + yOffset + bridgeLift;
    positions.push(x, cy, z, x0, y0, z0, x1, y1, z1);
    uvs.push(0.5, 0.5, 0.5 + 0.5 * Math.cos(a0), 0.5 + 0.5 * Math.sin(a0), 0.5 + 0.5 * Math.cos(a1), 0.5 + 0.5 * Math.sin(a1));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function pushFlatQuad(positions, cx, cz, dirX, dirZ, halfW, halfL, yOffset) {
  const nx = -dirZ;
  const nz = dirX;
  const x0L = cx - dirX * halfL + nx * halfW;
  const z0L = cz - dirZ * halfL + nz * halfW;
  const x0R = cx - dirX * halfL - nx * halfW;
  const z0R = cz - dirZ * halfL - nz * halfW;
  const x1L = cx + dirX * halfL + nx * halfW;
  const z1L = cz + dirZ * halfL + nz * halfW;
  const x1R = cx + dirX * halfL - nx * halfW;
  const z1R = cz + dirZ * halfL - nz * halfW;

  const y0L = getElevation(x0L, z0L) + yOffset;
  const y0R = getElevation(x0R, z0R) + yOffset;
  const y1L = getElevation(x1L, z1L) + yOffset;
  const y1R = getElevation(x1R, z1R) + yOffset;

  positions.push(x0L, y0L, z0L, x0R, y0R, z0R, x1L, y1L, z1L);
  positions.push(x0R, y0R, z0R, x1R, y1R, z1R, x1L, y1L, z1L);
}

function sampleAlongPolyline(rawPts, stepDist, fn) {
  const pts = subdividePolyline(rawPts, 0.8);
  if (pts.length < 2) return;
  let nextSample = stepDist * 0.5;
  let accum = 0;
  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const dirX = dx / len;
    const dirZ = dz / len;
    while (nextSample <= accum + len) {
      const t = (nextSample - accum) / len;
      fn(x1 + dx * t, z1 + dz * t, dirX, dirZ, idx++);
      nextSample += stepDist;
    }
    accum += len;
  }
}

function pointInPoly2D(x, z, ring) {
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

function distToSegSq(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
  const px = ax + dx * t;
  const pz = az + dz * t;
  return (x - px) ** 2 + (z - pz) ** 2;
}

function buildVehicularIndex(nodes) {
  const cellSize = 5;
  const grid = new Map();
  const parkBboxes = (OSM_DATA.parkings || [])
    .filter(p => p.outer && p.outer.length >= 3)
    .map((p) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of p.outer) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      return { outer: p.outer, minX, maxX, minZ, maxZ };
    });

  for (const road of OSM_DATA.roads) {
    if (PEDESTRIAN_HW.has(road.hw)) continue;
    const hw = roadWidth(road.hw) * 0.5;
    const pts = road.nodes;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = nodes[pts[i]];
      const b = nodes[pts[i + 1]];
      if (!a || !b) continue;
      const seg = { roadId: road.id, ax: a[0], az: a[1], bx: b[0], bz: b[1], halfW: hw };
      const minC = Math.floor((Math.min(a[0], b[0]) - hw - 0.5) / cellSize);
      const maxC = Math.floor((Math.max(a[0], b[0]) + hw + 0.5) / cellSize);
      const minR = Math.floor((Math.min(a[1], b[1]) - hw - 0.5) / cellSize);
      const maxR = Math.floor((Math.max(a[1], b[1]) + hw + 0.5) / cellSize);
      for (let cx = minC; cx <= maxC; cx++) {
        for (let cz = minR; cz <= maxR; cz++) {
          const key = `${cx},${cz}`;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(seg);
        }
      }
    }
  }

  return {
    hitsOtherRoad(x, z, skipRoadId = null, pad = -0.01) {
      const key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
      const list = grid.get(key);
      if (!list) return false;
      for (const s of list) {
        if (s.roadId === skipRoadId) continue;
        const r = s.halfW + pad;
        if (r > 0 && distToSegSq(x, z, s.ax, s.az, s.bx, s.bz) <= r * r) return true;
      }
      return false;
    },
    inParking(x, z) {
      for (const p of parkBboxes) {
        if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && pointInPoly2D(x, z, p.outer)) {
          return true;
        }
      }
      return false;
    }
  };
}

function pushQuadPos(positions, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
  positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, bx, by, bz, dx, dy, dz, cx, cy, cz);
}

function buildRaisedStrip(rawPts, innerOff, outerOff, botYOff, topYOff, bridgeLift, skipTest = null) {
  const pts = subdividePolyline(rawPts, 0.75);
  if (pts.length < 2) return null;

  const { miters } = computeMiterFrames(pts);
  const inPts = [];
  const outPts = [];
  for (let i = 0; i < pts.length; i++) {
    const [px, pz] = pts[i];
    const [mx, mz] = miters[i];
    inPts.push([px + mx * innerOff, pz + mz * innerOff]);
    outPts.push([px + mx * outerOff, pz + mz * outerOff]);
  }

  const positions = [];
  const midOff = (innerOff + outerOff) * 0.5;
  let prevDrawn = false;
  let lastCap = null;

  for (let i = 0; i < pts.length - 1; i++) {
    const mx = 0.5 * (pts[i][0] + pts[i + 1][0]) + 0.5 * (miters[i][0] + miters[i + 1][0]) * midOff;
    const mz = 0.5 * (pts[i][1] + pts[i + 1][1]) + 0.5 * (miters[i][1] + miters[i + 1][1]) * midOff;
    const blocked = skipTest ? skipTest(mx, mz) : false;
    if (blocked) {
      if (prevDrawn && lastCap) {
        pushQuadPos(positions, ...lastCap.inT, ...lastCap.outT, ...lastCap.inB, ...lastCap.outB);
      }
      prevDrawn = false;
      lastCap = null;
      continue;
    }

    const [ix0, iz0] = inPts[i];
    const [ox0, oz0] = outPts[i];
    const [ix1, iz1] = inPts[i + 1];
    const [ox1, oz1] = outPts[i + 1];

    const yI0 = getElevation(ix0, iz0) + bridgeLift;
    const yO0 = getElevation(ox0, oz0) + bridgeLift;
    const yI1 = getElevation(ix1, iz1) + bridgeLift;
    const yO1 = getElevation(ox1, oz1) + bridgeLift;

    const i0T = [ix0, yI0 + topYOff, iz0], i0B = [ix0, yI0 + botYOff, iz0];
    const o0T = [ox0, yO0 + topYOff, oz0], o0B = [ox0, yO0 + botYOff, oz0];
    const i1T = [ix1, yI1 + topYOff, iz1], i1B = [ix1, yI1 + botYOff, iz1];
    const o1T = [ox1, yO1 + topYOff, oz1], o1B = [ox1, yO1 + botYOff, oz1];

    if (!prevDrawn) {
      pushQuadPos(positions, ...i0T, ...o0T, ...i0B, ...o0B);
    }
    pushQuadPos(positions, ...i0T, ...o0T, ...i1T, ...o1T); // Top walkable surface
    pushQuadPos(positions, ...i0T, ...i1T, ...i0B, ...i1B); // Inner road-facing vertical curb
    pushQuadPos(positions, ...o0T, ...o1T, ...o0B, ...o1B); // Outer edge skirt
    prevDrawn = true;
    lastCap = { inT: i1T, outT: o1T, inB: i1B, outB: o1B };
  }

  if (prevDrawn && lastCap) {
    pushQuadPos(positions, ...lastCap.inT, ...lastCap.outT, ...lastCap.inB, ...lastCap.outB);
  }
  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function makeParkingSurfaceGeo(outer, yOffset = 0.075, maxEdge = 2.2) {
  const vecs = outer.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(vecs)) vecs.reverse();
  const shape = new THREE.Shape(vecs);
  const raw = new THREE.ShapeGeometry(shape);
  raw.rotateX(Math.PI / 2);
  const nonIdx = raw.index ? raw.toNonIndexed() : raw;
  const posAttr = nonIdx.attributes.position;
  let tris = [];
  for (let i = 0; i < posAttr.count; i += 3) {
    tris.push([
      [posAttr.getX(i), posAttr.getZ(i)],
      [posAttr.getX(i + 1), posAttr.getZ(i + 1)],
      [posAttr.getX(i + 2), posAttr.getZ(i + 2)]
    ]);
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = [];
    let split = false;
    for (const [a, b, c] of tris) {
      const dab = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const dca = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (Math.max(dab, dbc, dca) <= maxEdge) {
        next.push([a, b, c]);
        continue;
      }
      split = true;
      if (dab >= dbc && dab >= dca) {
        const m = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        next.push([a, m, c], [m, b, c]);
      } else if (dbc >= dab && dbc >= dca) {
        const m = [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5];
        next.push([a, b, m], [a, m, c]);
      } else {
        const m = [(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5];
        next.push([a, b, m], [m, b, c]);
      }
    }
    tris = next;
    if (!split) break;
  }
  const positions = new Float32Array(tris.length * 9);
  const uvs = new Float32Array(tris.length * 6);
  let pi = 0, ui = 0;
  for (const tri of tris) {
    for (const [x, z] of tri) {
      positions[pi++] = x;
      positions[pi++] = getElevation(x, z) + yOffset;
      positions[pi++] = z;
      uvs[ui++] = x * 0.4;
      uvs[ui++] = z * 0.4;
    }
  }
  raw.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export class RoadBuilder {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'CampusRoads';

    this.trafficGroup = new THREE.Group();
    this.trafficGroup.name = 'TrafficOverlay';
    this.trafficGroup.visible = false;

    this.roadIndex = buildVehicularIndex(OSM_DATA.roadNodes);
    this._buildOsmRoads();
    this._buildParkingLots();
    this._buildRoadMarkings();
    this._buildKatipunanFootbridge();

    this.group.add(this.trafficGroup);
    this.scene.add(this.group);
  }

  _buildOsmRoads() {
    const majorGeos = [];
    const streetGeos = [];
    const walkGeos = [];
    const sidewalkGeos = [];
    const roadCurbGeos = [];

    const twoWayOverlay = [];
    const oneWayOverlay = [];
    const arrowGeos = [];

    const nodes = OSM_DATA.roadNodes;
    const hasBuildingNear = buildBuildingProximityCheck();
    const isArterial = (hw) => hw === 'primary' || hw === 'secondary' || hw === 'trunk' || hw === 'tertiary';
    const isQhInterior = (x, z) =>
      x > QH_PLAZA_BOX.minX && x < QH_PLAZA_BOX.maxX && z > QH_PLAZA_BOX.minZ && z < QH_PLAZA_BOX.maxZ;

    for (const road of OSM_DATA.roads) {
      const rawPts = road.nodes.map(id => nodes[id]).filter(Boolean);
      if (rawPts.length < 2) continue;

      const isWalk = PEDESTRIAN_HW.has(road.hw);
      const w = roadWidth(road.hw);
      const clippedRuns = clipPolylineToBounds(rawPts, ROAD_BOUNDS);
      if (clippedRuns.length === 0) continue;

      const runs = [];
      for (const cr of clippedRuns) {
        if (!isArterial(road.hw)) {
          const mid = cr[Math.floor(cr.length / 2)];
          const inOuterFringe = cr.some(([x, z]) => x > 118 || x < -146 || z > 98 || z < -102);
          if (inOuterFringe && !hasBuildingNear(mid[0], mid[1], 14) && !hasBuildingNear(cr[0][0], cr[0][1], 14) && !hasBuildingNear(cr[cr.length - 1][0], cr[cr.length - 1][1], 14)) {
            continue;
          }
        }
        const split = isWalk
          ? splitOutsideBox(cr, QH_PLAZA_BOX)
          : road.hw === 'service'
            ? splitOutsideBox(cr, QH_BUILDING_BOX)
            : [cr];
        runs.push(...split);
      }

      for (const pts of runs) {
        if (pts.length < 2) continue;
        const isPerimeterBridge = road.bridge && (Math.abs(pts[0][0]) > 65 || Math.abs(pts[0][1]) > 70);
        const bridgeLift = isPerimeterBridge ? 0.45 : road.bridge ? 0.05 : 0;

        if (isWalk) {
          const g = buildRibbon(pts, w * 0.5, 0.068, bridgeLift);
          if (g) {
            walkGeos.push(g);
            walkGeos.push(buildEndCap(pts[0][0], pts[0][1], w * 0.5, 0.068, bridgeLift));
            walkGeos.push(buildEndCap(pts[pts.length - 1][0], pts[pts.length - 1][1], w * 0.5, 0.068, bridgeLift));
          }
        } else {
          const halfW = w * 0.5;
          const isMajor = road.hw === 'primary' || road.hw === 'secondary' || road.hw === 'trunk';
          const yOff = isMajor ? 0.095 : 0.085;
          const roadGeo = buildRibbon(pts, halfW, yOff, bridgeLift);
          if (roadGeo) {
            const bucket = isMajor ? majorGeos : streetGeos;
            bucket.push(roadGeo);
            bucket.push(buildEndCap(pts[0][0], pts[0][1], halfW, yOff, bridgeLift));
            bucket.push(buildEndCap(pts[pts.length - 1][0], pts[pts.length - 1][1], halfW, yOff, bridgeLift));
          }

          // 3D raised continuous concrete sidewalks & curbs bordering streets (with intersection/parking curb cuts)
          if (bridgeLift < 0.1) {
            const isService = road.hw === 'service';
            const stripW = isService ? 0.09 : 0.24;
            const topOff = isService ? yOff + 0.025 : yOff + 0.035;
            const botOff = yOff - 0.04;
            const skipTest = (mx, mz) =>
              isQhInterior(mx, mz) ||
              this.roadIndex.hitsOtherRoad(mx, mz, road.id, -0.01) ||
              this.roadIndex.inParking(mx, mz);

            for (const side of [-1, 1]) {
              const sGeo = buildRaisedStrip(pts, side * halfW, side * (halfW + stripW), botOff, topOff, bridgeLift, skipTest);
              if (sGeo) {
                if (isService) roadCurbGeos.push(sGeo);
                else sidewalkGeos.push(sGeo);
              }
            }
          }

          const ovGeo = buildRibbon(pts, w * 0.36, road.oneway !== 0 ? 0.165 : 0.16, bridgeLift);
          if (ovGeo) {
            if (road.oneway !== 0) {
              oneWayOverlay.push(ovGeo);
              this._addDirectionArrow(pts, road.oneway, arrowGeos, bridgeLift);
            } else {
              twoWayOverlay.push(ovGeo);
            }
          }
        }
      }
    }

    if (roadCurbGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(roadCurbGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0xbcc3cc,
          roughness: 0.9,
          flatShading: true,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      roadCurbGeos.forEach(g => g.dispose());
    }

    if (sidewalkGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(sidewalkGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0xcbc7bd,
          roughness: 0.9,
          flatShading: true,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      sidewalkGeos.forEach(g => g.dispose());
    }

    if (walkGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(walkGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0xd4cec2,
          roughness: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      walkGeos.forEach(g => g.dispose());
    }

    if (streetGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(streetGeos, false),
        new THREE.MeshStandardMaterial({
          map: this.textures.asphalt.map,
          bumpMap: this.textures.asphalt.bumpMap,
          bumpScale: 0.02,
          color: 0x4b535d,
          roughness: 0.88,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      streetGeos.forEach(g => g.dispose());
    }

    if (majorGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(majorGeos, false),
        new THREE.MeshStandardMaterial({
          map: this.textures.asphalt.map,
          bumpMap: this.textures.asphalt.bumpMap,
          bumpScale: 0.025,
          color: 0x525a64,
          roughness: 0.84,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      majorGeos.forEach(g => g.dispose());
    }

    if (twoWayOverlay.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(twoWayOverlay, false),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.25,
          side: THREE.DoubleSide
        })
      );
      this.trafficGroup.add(m);
      twoWayOverlay.forEach(g => g.dispose());
    }

    if (oneWayOverlay.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(oneWayOverlay, false),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x16a34a,
          emissiveIntensity: 0.3,
          side: THREE.DoubleSide
        })
      );
      this.trafficGroup.add(m);
      oneWayOverlay.forEach(g => g.dispose());
    }

    if (arrowGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(arrowGeos, false),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      this.trafficGroup.add(m);
      arrowGeos.forEach(g => g.dispose());
    }
  }

  _buildParkingLots() {
    const surfaceGeos = [];
    const curbGeos = [];
    const bayLinePositions = [];

    for (const lot of OSM_DATA.parkings || []) {
      const raw = lot.outer;
      if (!raw || raw.length < 3) continue;
      if (raw.some(([x, z]) => x < ROAD_BOUNDS.minX || x > ROAD_BOUNDS.maxX || z < ROAD_BOUNDS.minZ || z > ROAD_BOUNDS.maxZ)) {
        continue;
      }

      const vecs = raw.map(([x, z]) => new THREE.Vector2(x, z));
      if (THREE.ShapeUtils.isClockWise(vecs)) vecs.reverse();
      const ring = [];
      for (const v of vecs) {
        const prev = ring[ring.length - 1];
        if (!prev || Math.hypot(v.x - prev[0], v.y - prev[1]) >= 0.15) {
          ring.push([v.x, v.y]);
        }
      }
      if (ring.length > 2 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.15) {
        ring.pop();
      }
      if (ring.length < 3) continue;

      try {
        surfaceGeos.push(makeParkingSurfaceGeo(ring, 0.075, 2.2));
      } catch {
        continue;
      }

      const closed = [...ring, ring[0]];
      const curbSkip = (mx, mz) => this.roadIndex.hitsOtherRoad(mx, mz, null, 0.04);
      const curbGeo = buildRaisedStrip(closed, 0.0, -0.07, 0.035, 0.12, 0, curbSkip);
      if (curbGeo) curbGeos.push(curbGeo);

      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i];
        const [bx, bz] = ring[(i + 1) % ring.length];
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 1.2) continue;

        const emx = (ax + bx) * 0.5;
        const emz = (az + bz) * 0.5;
        if (this.roadIndex.hitsOtherRoad(emx, emz, null, 0.08)) continue;

        const tx = dx / len;
        const tz = dz / len;
        // For isClockWise === false ring in XZ, inward normal is (-tz, tx)
        const inX = -tz;
        const inZ = tx;
        const inset = 0.48;
        if (len < inset * 2 + 0.5) continue;
        const count = Math.floor((len - inset * 2) / 0.27);
        if (count < 2) continue;

        for (let k = 0; k <= count; k++) {
          const u = inset + (k / count) * (len - inset * 2);
          const bx0 = ax + tx * u;
          const bz0 = az + tz * u;
          if (this.roadIndex.hitsOtherRoad(bx0, bz0, null, 0.05)) continue;
          let stallLen = 0;
          if (pointInPoly2D(bx0 + inX * 0.44, bz0 + inZ * 0.44, ring)) stallLen = 0.40;
          else if (pointInPoly2D(bx0 + inX * 0.28, bz0 + inZ * 0.28, ring)) stallLen = 0.24;
          if (stallLen <= 0) continue;

          pushFlatQuad(
            bayLinePositions,
            bx0 + inX * (0.06 + stallLen * 0.5),
            bz0 + inZ * (0.06 + stallLen * 0.5),
            inX,
            inZ,
            0.014,
            stallLen * 0.5,
            0.084
          );
        }
      }
    }

    if (surfaceGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(surfaceGeos, false),
        new THREE.MeshStandardMaterial({
          map: this.textures.asphalt.map,
          bumpMap: this.textures.asphalt.bumpMap,
          bumpScale: 0.015,
          color: 0x454d57,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      surfaceGeos.forEach(g => g.dispose());
    }

    if (curbGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(curbGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0xc2c6cc,
          roughness: 0.9,
          flatShading: true,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      curbGeos.forEach(g => g.dispose());
    }

    if (bayLinePositions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bayLinePositions, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.82,
          flatShading: true,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          side: THREE.DoubleSide
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
    }
  }

  _buildRoadMarkings() {
    const whitePositions = [];
    const greenBikeGeos = [];
    const tealBikeGeos = [];
    const redJoggerGeos = [];
    const yellowPositions = [];
    const darkPositions = [];

    const markY = 0.102;
    const univCutoffBox = { minX: -46.6, maxX: 999, minZ: -999, maxZ: 999 };
    const roundaboutCutBox = { minX: -46.8, maxX: -44.2, minZ: -12.0, maxZ: -8.2 };
    const nodes = OSM_DATA.roadNodes;
    const nearQuezon = pts => pts.some(([x, z]) => Math.hypot(x - QH_CENTER.x, z - QH_CENTER.z) <= 135);

    for (const road of OSM_DATA.roads) {
      const name = road.name || '';
      if (!/university avenue|osmeña|osmena|m\. roxas|quirino|velasquez|regidor|carlos p\. garcia/i.test(name)) continue;
      if (PEDESTRIAN_HW.has(road.hw)) continue;

      const rawMarkPts = road.nodes.map(id => nodes[id]).filter(Boolean);
      if (rawMarkPts.length < 2 || !nearQuezon(rawMarkPts)) continue;
      const clippedMark = clipPolylineToBounds(rawMarkPts, ROAD_BOUNDS);
      if (clippedMark.length === 0) continue;
      const pts = clippedMark[0];

      const isUniv = /university avenue/i.test(name);
      const isOval = /osmeña|osmena|m\. roxas/i.test(name);
      const isRegidor = /regidor/i.test(name);

      // Dashed white lane dividers along main UP campus avenues & service/collector streets
      if (isUniv) {
        const univRuns = splitOutsideBox(pts, univCutoffBox);
        for (const uPts of univRuns) {
          sampleAlongPolyline(uPts, 0.72, (cx, cz, dx, dz) => {
            pushFlatQuad(whitePositions, cx, cz, dx, dz, 0.022, 0.20, markY);
          });
          // Inner shoulder green bike lane stripe + crisp yellow-black curbs along University Avenue
          const bikeGeo = buildRibbon(uPts, 0.045, markY, 0, -0.36);
          if (bikeGeo) greenBikeGeos.push(bikeGeo);
          sampleAlongPolyline(uPts, 0.42, (cx, cz, dx, dz, idx) => {
            if (cx < -85) return;
            const nx = -dz;
            const nz = dx;
            for (const side of [-0.815, 0.815]) {
              pushFlatQuad(idx % 2 === 0 ? yellowPositions : darkPositions, cx + nx * side, cz + nz * side, dx, dz, 0.042, 0.19, 0.132);
            }
          });
        }
      } else if (isRegidor) {
        // Painted yellow-black curb along A. Maria Regidor & NIP front service road near NSC East landmarks
        if (road.id === 'way-5095080' || road.id === 'way-732008950' || road.id === 'way-899806275') {
          sampleAlongPolyline(pts, 0.44, (cx, cz, dx, dz, idx) => {
            if (cx < 44 || cx > 57.2) return;
            const nx = -dz;
            const nz = dx;
            const bucket = idx % 2 === 0 ? yellowPositions : darkPositions;
            pushFlatQuad(bucket, cx + nx * 0.275, cz + nz * 0.275, dx, dz, 0.044, 0.20, 0.112);
          });
        }
      } else {
        if (road.hw === 'service') continue;
        const markRuns = isOval ? splitOutsideBox(pts, roundaboutCutBox) : [pts];
        for (const mPts of markRuns) {
          sampleAlongPolyline(mPts, 0.78, (cx, cz, dx, dz) => {
            pushFlatQuad(whitePositions, cx, cz, dx, dz, 0.020, 0.21, markY);
          });
          // Parallel UP teal-blue bike lane + red jogger stripe along Academic Oval (outside Oblation roundabout junction)
          if (isOval) {
            const gStripe = buildRibbon(mPts, 0.042, markY, 0, 0.34);
            const rStripe = buildRibbon(mPts, 0.042, markY, 0, 0.44);
            if (gStripe) tealBikeGeos.push(gStripe);
            if (rStripe) redJoggerGeos.push(rStripe);
          }
        }
      }
    }

    // Continuous yellow-black curb accent along NIP North frontage service road (`way-37201474`)
    const nipFrontRd = (OSM_DATA.roads || []).find(r => r.id === 'way-37201474');
    if (nipFrontRd) {
      const pts = nipFrontRd.nodes.map(id => nodes[id]).filter(Boolean);
      if (pts.length >= 2) {
        sampleAlongPolyline(pts, 0.42, (cx, cz, dx, dz, idx) => {
          const nx = -dz;
          const nz = dx;
          const kx = cx - nx * 0.275;
          const kz = cz - nz * 0.275;
          if (this.roadIndex.inParking(kx, kz)) return;
          const bucket = idx % 2 === 0 ? yellowPositions : darkPositions;
          pushFlatQuad(bucket, kx, kz, dx, dz, 0.044, 0.19, 0.112);
        });
      }
    }

    // Yellow-black drop-off curb along CS Library West loop (`way-29251515`)
    const csLibLoop = (OSM_DATA.roads || []).find(r => r.id === 'way-29251515');
    if (csLibLoop) {
      const pts = csLibLoop.nodes.map(id => nodes[id]).filter(Boolean);
      if (pts.length >= 2) {
        sampleAlongPolyline(pts, 0.40, (cx, cz, dx, dz, idx) => {
          if (cz < 50.85 || cz > 54.25 || cx < 5.6) return;
          const nx = -dz;
          const nz = dx;
          const kx = cx + nx * 0.275;
          const kz = cz + nz * 0.275;
          if (this.roadIndex.inParking(kx, kz)) return;
          const bucket = idx % 2 === 0 ? yellowPositions : darkPositions;
          pushFlatQuad(bucket, kx, kz, dx, dz, 0.044, 0.18, 0.112);
        });
      }
    }

    // Key 1:1 UP Diliman zebra crosswalks (Oblation approach, Palma/Roxas, Melchor/Osmeña, NSC Science Complex)
    const crosswalks = [
      [-46.2, -11.0, 1, 0],
      [-46.2, -9.05, 1, 0],
      [-56.0, -10.85, 1, 0],
      [-56.0, -9.18, 1, 0],
      [-10.5, 1.3, 1, 0],    // Palma Hall / Roxas Ave crossing
      [12.60, -23.62, 1, 0], // Melchor Hall / Osmeña Ave Engineering Steps crossing
      [41.55, 47.90, 0.78, -0.62], // NSC West roundabout crossing (nip_8k_test/nw_315)
      [44.65, 38.12, 0.98, -0.18], // IChem West / Regidor crossing
      [48.20, 47.38, 0.99, 0.12]   // NIP North approach crossing
    ];
    for (const [x, z, dx, dz] of crosswalks) {
      const nx = -dz;
      const nz = dx;
      for (let bar = -2; bar <= 2; bar++) {
        pushFlatQuad(whitePositions, x + nx * (bar * 0.15), z + nz * (bar * 0.15), dx, dz, 0.040, 0.15, markY + 0.004);
      }
    }

    const markPolyOpts = {
      roughness: 0.80,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      side: THREE.DoubleSide
    };

    if (whitePositions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(whitePositions, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ ...markPolyOpts, color: 0xf1f5f9 }));
      m.receiveShadow = true;
      this.group.add(m);
    }

    if (greenBikeGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(greenBikeGeos, false), new THREE.MeshStandardMaterial({ ...markPolyOpts, color: 0x16a34a }));
      m.receiveShadow = true;
      this.group.add(m);
      greenBikeGeos.forEach(g => g.dispose());
    }

    if (tealBikeGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(tealBikeGeos, false), new THREE.MeshStandardMaterial({ ...markPolyOpts, color: 0x0284c7 }));
      m.receiveShadow = true;
      this.group.add(m);
      tealBikeGeos.forEach(g => g.dispose());
    }

    if (redJoggerGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(redJoggerGeos, false), new THREE.MeshStandardMaterial({ ...markPolyOpts, color: 0xb91c1c }));
      m.receiveShadow = true;
      this.group.add(m);
      redJoggerGeos.forEach(g => g.dispose());
    }

    const curbCountY = yellowPositions.length / 3;
    const curbCountD = darkPositions.length / 3;
    if (curbCountY + curbCountD > 0) {
      const allPos = new Float32Array((curbCountY + curbCountD) * 3);
      allPos.set(yellowPositions, 0);
      allPos.set(darkPositions, yellowPositions.length);
      const colors = new Float32Array((curbCountY + curbCountD) * 3);
      for (let i = 0; i < curbCountY; i++) {
        colors[i * 3] = 0.918; colors[i * 3 + 1] = 0.702; colors[i * 3 + 2] = 0.031;
      }
      for (let i = curbCountY; i < curbCountY + curbCountD; i++) {
        colors[i * 3] = 0.122; colors[i * 3 + 1] = 0.161; colors[i * 3 + 2] = 0.216;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ ...markPolyOpts, vertexColors: true }));
      m.receiveShadow = true;
      this.group.add(m);
    }
  }

  _addDirectionArrow(pts, oneway, arrowGeos, bridgeLift) {
    const midIdx = Math.floor((pts.length - 1) / 2);
    const a = pts[midIdx];
    const b = pts[midIdx + 1];
    if (!a || !b) return;
    const dx = (b[0] - a[0]) * oneway;
    const dz = (b[1] - a[1]) * oneway;
    if (Math.hypot(dx, dz) < 0.3) return;

    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    const my = getElevation(mx, mz) + 0.165 + bridgeLift;

    const arrow = new THREE.ConeGeometry(0.32, 0.7, 3);
    arrow.rotateX(Math.PI / 2);
    arrow.scale(1, 0.18, 1);
    arrow.rotateY(Math.atan2(dx, dz));
    arrow.translate(mx, my, mz);
    arrowGeos.push(arrow.index ? arrow.toNonIndexed() : arrow);
  }

  _buildKatipunanFootbridge() {
    // Only build raised steel pedestrian overpasses for real perimeter arterial highways (Katipunan / Commonwealth)
    const footbridges = OSM_DATA.roads.filter(r => r.bridge && PEDESTRIAN_HW.has(r.hw));
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x7b1113, roughness: 0.65 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.5 });

    for (const fb of footbridges) {
      const a = OSM_DATA.roadNodes[fb.nodes[0]];
      const b = OSM_DATA.roadNodes[fb.nodes[fb.nodes.length - 1]];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 1.2 || len > 16) continue;

      const midX = (a[0] + b[0]) / 2;
      const midZ = (a[1] + b[1]) / 2;
      // Never spawn floating elevated beams inside the Academic Oval or outside terrain bounds
      if (Math.abs(midX) <= 65 && Math.abs(midZ) <= 70) continue;
      if (midX < ROAD_BOUNDS.minX + 1 || midX > ROAD_BOUNDS.maxX - 1 || midZ < ROAD_BOUNDS.minZ + 1 || midZ > ROAD_BOUNDS.maxZ - 1) continue;

      const yA = getElevation(a[0], a[1]);
      const yB = getElevation(b[0], b[1]);
      const baseY = Math.max(yA, yB, getElevation(midX, midZ));
      const minY = Math.min(yA, yB);
      const angle = Math.atan2(dx, dz);

      const g = new THREE.Group();
      g.position.set(midX, baseY, midZ);
      g.rotation.y = angle;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, len), steelMat);
      deck.position.y = 0.82;
      deck.castShadow = true;
      g.add(deck);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, len), canopyMat);
      roof.position.y = 1.25;
      roof.castShadow = true;
      g.add(roof);

      // Grounded support piers at both ends reaching down into terrain
      const legBotLocal = minY - baseY - 0.6;
      const legTopLocal = 1.25;
      const legH = legTopLocal - legBotLocal;
      for (const endZ of [-len * 0.44, len * 0.44]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, legH, 0.24), steelMat);
        pier.position.set(0, legBotLocal + legH / 2, endZ);
        pier.castShadow = true;
        g.add(pier);
      }

      this.group.add(g);
    }
  }

  setTrafficOverlay(visible) {
    this.trafficGroup.visible = visible;
  }
}
