import { BUILDING_MAP } from '../data/campusCatalog.js';
import { getElevation } from '../data/elevation.js';
import osmData from '../data/upd-osm.json' with { type: 'json' };

const WALK_SPEED_MPS = 1.35;
const DRIVE_SPEED_MPS = 6.5;
const UNITS_TO_METERS = 10;

const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);

function distPair(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function buildAdjacency(mode) {
  const adj = new Map();
  const nodes = osmData.roadNodes;

  for (const id of Object.keys(nodes)) {
    adj.set(id, []);
  }

  for (const road of osmData.roads) {
    const isPedOnly = PEDESTRIAN_HW.has(road.hw);
    if (mode === 'drive' && isPedOnly) continue;

    const list = road.nodes;
    for (let i = 0; i < list.length - 1; i++) {
      const u = list[i];
      const v = list[i + 1];
      const nu = nodes[u];
      const nv = nodes[v];
      if (!nu || !nv) continue;

      const cost = distPair(nu, nv);
      const oneWayDir = mode === 'drive' ? road.oneway : 0;

      if (oneWayDir === 0) {
        adj.get(u).push({ to: v, cost, roadName: road.name || road.hw, bridge: !!road.bridge });
        adj.get(v).push({ to: u, cost, roadName: road.name || road.hw, bridge: !!road.bridge });
      } else if (oneWayDir === 1) {
        adj.get(u).push({ to: v, cost, roadName: road.name || road.hw, bridge: !!road.bridge });
      } else if (oneWayDir === -1) {
        adj.get(v).push({ to: u, cost, roadName: road.name || road.hw, bridge: !!road.bridge });
      }
    }
  }

  for (const [id, edges] of adj.entries()) {
    if (edges.length === 0) adj.delete(id);
  }
  return adj;
}

const ADJACENCY = {
  walk: buildAdjacency('walk'),
  drive: buildAdjacency('drive')
};

function findNearestNode(cx, cz, adj) {
  const nodes = osmData.roadNodes;
  let bestId = null;
  let bestDist = Infinity;
  for (const id of adj.keys()) {
    const p = nodes[id];
    const d = Math.hypot(p[0] - cx, p[1] - cz);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

class MinHeap {
  constructor() {
    this.items = [];
  }
  push(node, priority) {
    this.items.push({ node, priority });
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].priority <= this.items[i].priority) break;
      [this.items[p], this.items[i]] = [this.items[i], this.items[p]];
      i = p;
    }
  }
  pop() {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const len = this.items.length;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        if (l < len && this.items[l].priority < this.items[s].priority) s = l;
        if (r < len && this.items[r].priority < this.items[s].priority) s = r;
        if (s === i) break;
        [this.items[i], this.items[s]] = [this.items[s], this.items[i]];
        i = s;
      }
    }
    return top?.node ?? null;
  }
  get size() {
    return this.items.length;
  }
}

export function findPath(startBuildingId, endBuildingId, mode = 'walk') {
  const startBuilding = BUILDING_MAP[startBuildingId];
  const endBuilding = BUILDING_MAP[endBuildingId];
  if (!startBuilding || !endBuilding) return null;

  if (startBuildingId === endBuildingId) {
    return {
      startBuilding,
      endBuilding,
      mode,
      points: [{ x: startBuilding.cx, y: 0.28, z: startBuilding.cz }],
      roadNames: [],
      distanceMeters: 0,
      durationMinutes: 0,
      usedPedestrianSnap: false
    };
  }

  const adj = ADJACENCY[mode] || ADJACENCY.walk;
  const startNode = findNearestNode(startBuilding.cx, startBuilding.cz, adj);
  const goalNode = findNearestNode(endBuilding.cx, endBuilding.cz, adj);
  if (!startNode || !goalNode) return null;

  const nodes = osmData.roadNodes;
  const goalPos = nodes[goalNode];

  const heap = new MinHeap();
  const cameFrom = new Map();
  const gScore = new Map([[startNode, 0]]);
  const closed = new Set();

  heap.push(startNode, distPair(nodes[startNode], goalPos));

  while (heap.size > 0) {
    const current = heap.pop();
    if (!current || closed.has(current)) continue;

    if (current === goalNode) {
      return reconstruct(startBuilding, endBuilding, mode, cameFrom, current);
    }

    closed.add(current);
    const currentG = gScore.get(current);

    for (const edge of adj.get(current) || []) {
      if (closed.has(edge.to)) continue;
      const tentativeG = currentG + edge.cost;
      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, { prev: current, edge });
        gScore.set(edge.to, tentativeG);
        const h = distPair(nodes[edge.to], goalPos);
        heap.push(edge.to, tentativeG + h);
      }
    }
  }

  if (mode === 'drive') {
    const walkRoute = findPath(startBuildingId, endBuildingId, 'walk');
    if (walkRoute) {
      return { ...walkRoute, usedPedestrianSnap: true };
    }
  }
  return null;
}

function reconstruct(startBuilding, endBuilding, mode, cameFrom, current) {
  const nodes = osmData.roadNodes;
  const nodeIds = [current];
  const edgesUsed = [];

  while (cameFrom.has(current)) {
    const step = cameFrom.get(current);
    edgesUsed.unshift(step.edge);
    current = step.prev;
    nodeIds.unshift(current);
  }

  const points = [{ x: startBuilding.cx, y: getElevation(startBuilding.cx, startBuilding.cz) + 0.28, relY: 0.28, z: startBuilding.cz }];
  let totalUnits = distPair([startBuilding.cx, startBuilding.cz], nodes[nodeIds[0]]);

  for (let i = 0; i < nodeIds.length; i++) {
    const p = nodes[nodeIds[i]];
    const isBridge = (i > 0 && edgesUsed[i - 1]?.bridge) || (i < edgesUsed.length && edgesUsed[i]?.bridge);
    const relY = isBridge ? 0.85 : 0.28;
    points.push({ x: p[0], y: getElevation(p[0], p[1]) + relY, relY, z: p[1] });
    if (i > 0) {
      totalUnits += distPair(nodes[nodeIds[i - 1]], p);
    }
  }

  totalUnits += distPair(nodes[nodeIds[nodeIds.length - 1]], [endBuilding.cx, endBuilding.cz]);
  points.push({ x: endBuilding.cx, y: getElevation(endBuilding.cx, endBuilding.cz) + 0.28, relY: 0.28, z: endBuilding.cz });

  const GENERIC_HW = new Set(['service', 'unclassified', 'residential', 'primary_link', 'secondary_link', 'tertiary_link']);
  const roadNames = [];
  for (const e of edgesUsed) {
    const label = e.roadName && !PEDESTRIAN_HW.has(e.roadName) && !GENERIC_HW.has(e.roadName) ? e.roadName : null;
    if (label && roadNames[roadNames.length - 1] !== label) {
      roadNames.push(label);
    }
  }

  const distanceMeters = Math.round(totalUnits * UNITS_TO_METERS);
  const speed = mode === 'drive' ? DRIVE_SPEED_MPS : WALK_SPEED_MPS;
  const durationMinutes = Math.max(1, Math.round(distanceMeters / speed / 60));

  return {
    startBuilding,
    endBuilding,
    mode,
    points,
    roadNames: roadNames.slice(0, 8),
    distanceMeters,
    durationMinutes,
    usedPedestrianSnap: false
  };
}
