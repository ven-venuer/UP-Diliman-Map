import fs from 'node:fs/promises';
import path from 'node:path';

// UP Diliman Campus Bounding Box (covers Commonwealth/Philcoa to UPTC/Katipunan, North to C.P. Garcia)
const BBOX = '14.6445,121.0535,14.6635,121.0790';

// Projection center: Academic Oval center
const LAT0 = 14.6540;
const LON0 = 121.0685;
const UNITS_PER_DEG_LAT = 11065.0; // 1 unit = 10 meters
const UNITS_PER_DEG_LON = 10770.0;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter'
];

const QUERY = `
[out:json][timeout:60];
(
  way["building"](${BBOX});
  relation["building"](${BBOX});
  way["highway"](${BBOX});
  way["leisure"~"park|pitch|track|garden|stadium|recreation_ground"](${BBOX});
  relation["leisure"~"park|pitch|track|garden|stadium|recreation_ground"](${BBOX});
  way["landuse"~"grass|forest|recreation_ground|meadow|village_green"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["waterway"~"stream|river|canal"](${BBOX});
  way["amenity"="parking"](${BBOX});
  way["barrier"~"wall|fence|retaining_wall|hedge"](${BBOX});
);
(._;>;);
out body;
`.trim();

function round2(n) {
  return Math.round(n * 100) / 100;
}

function project(lat, lon) {
  return [
    round2((lon - LON0) * UNITS_PER_DEG_LON),
    round2(-(lat - LAT0) * UNITS_PER_DEG_LAT)
  ];
}

async function fetchOverpass() {
  let lastErr = null;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      console.log(`Querying Overpass endpoint: ${url}...`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 55000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'UP-Diliman-Interactive-3D-Map/1.0'
        },
        body: `data=${encodeURIComponent(QUERY)}`,
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const data = await res.json();
      if (!data.elements || data.elements.length === 0) {
        throw new Error('Empty elements returned');
      }
      console.log(`Received ${data.elements.length} OSM elements from ${url}`);
      return data;
    } catch (err) {
      console.warn(`Failed ${url}: ${err.message}`);
      lastErr = err;
    }
  }
  throw lastErr || new Error('All Overpass endpoints failed');
}

function stitchRings(wayList, wayMap, nodeMap) {
  // Stitch open/closed OSM ways into closed rings of [x, z] coordinates
  const segments = [];
  for (const wId of wayList) {
    const w = wayMap.get(wId);
    if (!w || !w.nodes || w.nodes.length < 2) continue;
    segments.push([...w.nodes]);
  }

  const rings = [];
  while (segments.length > 0) {
    let curr = segments.shift();
    let changed = true;
    while (changed && curr[0] !== curr[curr.length - 1]) {
      changed = false;
      const head = curr[0];
      const tail = curr[curr.length - 1];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg[0] === tail) {
          curr = curr.concat(seg.slice(1));
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[seg.length - 1] === tail) {
          curr = curr.concat(seg.slice(0, -1).reverse());
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[seg.length - 1] === head) {
          curr = seg.slice(0, -1).concat(curr);
          segments.splice(i, 1);
          changed = true;
          break;
        } else if (seg[0] === head) {
          curr = seg.slice(1).reverse().concat(curr);
          segments.splice(i, 1);
          changed = true;
          break;
        }
      }
    }

    if (curr.length >= 4) {
      const coords = [];
      for (let i = 0; i < curr.length - 1; i++) {
        const n = nodeMap.get(curr[i]);
        if (n) coords.push(project(n.lat, n.lon));
      }
      if (coords.length >= 3) rings.push(coords);
    }
  }
  return rings;
}

function polygonCentroid(ring) {
  let sx = 0;
  let sz = 0;
  for (const [x, z] of ring) {
    sx += x;
    sz += z;
  }
  return [round2(sx / ring.length), round2(sz / ring.length)];
}

function polygonArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    area += x1 * z2 - x2 * z1;
  }
  return Math.abs(area) / 2;
}

function parseHeight(tags) {
  if (tags.height) {
    const m = parseFloat(String(tags.height).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(m) && m > 0) return round2(Math.max(0.4, m / 10)); // 1 unit = 10m
  }
  if (tags['building:levels']) {
    const lv = parseFloat(tags['building:levels']);
    if (!Number.isNaN(lv) && lv > 0) return round2(Math.max(0.45, lv * 0.42)); // ~4.2m per floor visually crisp
  }
  return null;
}

function processOSM(raw) {
  const nodeMap = new Map();
  const wayMap = new Map();
  const relList = [];

  for (const el of raw.elements) {
    if (el.type === 'node') nodeMap.set(el.id, el);
    else if (el.type === 'way') wayMap.set(el.id, el);
    else if (el.type === 'relation') relList.push(el);
  }

  const relationMemberWays = new Set();
  for (const rel of relList) {
    for (const m of rel.members || []) {
      if (m.type === 'way') relationMemberWays.add(m.ref);
    }
  }

  const buildings = [];
  const parks = [];
  const waters = [];
  const streams = [];
  const parkings = [];
  const barriers = [];
  const roads = [];
  const roadNodes = {};

  function addBuilding(id, tags, outer, holes = []) {
    if (!outer || outer.length < 3) return;
    if (polygonArea(outer) < 0.04) return; // skip tiny artifacts
    const [cx, cz] = polygonCentroid(outer);
    const height = parseHeight(tags);
    const levels = tags['building:levels'] ? parseInt(tags['building:levels'], 10) || null : null;

    const entry = {
      id,
      cx,
      cz,
      outer,
      ...(holes.length ? { holes } : {}),
      ...(tags.name ? { name: tags.name } : {}),
      ...(tags.short_name ? { shortName: tags.short_name } : {}),
      ...(tags.alt_name ? { altName: tags.alt_name } : {}),
      ...(tags.building && tags.building !== 'yes' ? { kind: tags.building } : {}),
      ...(tags.amenity ? { amenity: tags.amenity } : {}),
      ...(tags['roof:shape'] ? { roofShape: tags['roof:shape'] } : {}),
      ...(height ? { h: height } : {}),
      ...(levels ? { levels } : {})
    };
    buildings.push(entry);
  }

  // Process relations (multipolygons: courtyard buildings, parks, water)
  for (const rel of relList) {
    const tags = rel.tags || {};
    const outerWays = (rel.members || []).filter(m => m.type === 'way' && m.role === 'outer').map(m => m.ref);
    const innerWays = (rel.members || []).filter(m => m.type === 'way' && m.role === 'inner').map(m => m.ref);
    if (outerWays.length === 0) continue;

    const outers = stitchRings(outerWays, wayMap, nodeMap);
    const inners = stitchRings(innerWays, wayMap, nodeMap);
    if (outers.length === 0) continue;

    if (tags.building) {
      addBuilding(`rel-${rel.id}`, tags, outers[0], inners);
    } else if (tags.natural === 'water') {
      waters.push({ id: `rel-${rel.id}`, name: tags.name || '', outer: outers[0], holes: inners });
    } else if (tags.leisure || tags.landuse) {
      parks.push({
        id: `rel-${rel.id}`,
        name: tags.name || '',
        kind: tags.leisure || tags.landuse,
        outer: outers[0],
        holes: inners
      });
    }
  }

  // Process standalone ways
  for (const w of wayMap.values()) {
    const tags = w.tags || {};
    const isClosed = w.nodes && w.nodes.length >= 4 && w.nodes[0] === w.nodes[w.nodes.length - 1];

    const wayToRing = () => {
      const pts = [];
      for (let i = 0; i < w.nodes.length - 1; i++) {
        const n = nodeMap.get(w.nodes[i]);
        if (n) pts.push(project(n.lat, n.lon));
      }
      return pts;
    };

    if (tags.building && isClosed) {
      if (relationMemberWays.has(w.id) && !tags.name) continue;
      addBuilding(`way-${w.id}`, tags, wayToRing());
      continue;
    }

    if (tags.amenity === 'parking' && isClosed) {
      const ring = wayToRing();
      if (ring.length >= 3) {
        const [cx, cz] = polygonCentroid(ring);
        parkings.push({ id: `way-${w.id}`, name: tags.name || '', cx, cz, outer: ring });
      }
      continue;
    }

    if ((tags.natural === 'water' || tags.leisure === 'swimming_pool') && isClosed) {
      const ring = wayToRing();
      if (ring.length >= 3) {
        waters.push({ id: `way-${w.id}`, name: tags.name || '', outer: ring, holes: [] });
      }
      continue;
    }

    if (tags.waterway && ['stream', 'river', 'canal'].includes(tags.waterway)) {
      const pts = [];
      for (const nId of w.nodes) {
        const n = nodeMap.get(nId);
        if (n) pts.push(project(n.lat, n.lon));
      }
      if (pts.length >= 2) {
        streams.push({ id: `way-${w.id}`, name: tags.name || '', kind: tags.waterway, pts });
      }
      continue;
    }

    if ((tags.leisure || tags.landuse) && isClosed && !tags.building) {
      const ring = wayToRing();
      if (ring.length >= 3 && polygonArea(ring) > 0.2) {
        parks.push({
          id: `way-${w.id}`,
          name: tags.name || '',
          kind: tags.leisure || tags.landuse,
          outer: ring,
          holes: []
        });
      }
      continue;
    }

    if (tags.barrier && !tags.building && ['wall', 'fence', 'retaining_wall', 'hedge'].includes(tags.barrier)) {
      const pts = [];
      for (const nId of w.nodes) {
        const n = nodeMap.get(nId);
        if (n) pts.push(project(n.lat, n.lon));
      }
      if (pts.length >= 2) {
        barriers.push({ id: `way-${w.id}`, kind: tags.barrier, pts });
      }
      continue;
    }

    if (tags.highway && !['proposed', 'construction', 'bus_guideway'].includes(tags.highway)) {
      // Skip pedestrian polygon areas (already handled or unnecessary as polyline edge)
      if (tags.area === 'yes' && isClosed) continue;
      const nodeIds = [];
      for (const nId of w.nodes) {
        const n = nodeMap.get(nId);
        if (!n) continue;
        const key = String(nId);
        if (!roadNodes[key]) {
          roadNodes[key] = project(n.lat, n.lon);
        }
        nodeIds.push(key);
      }
      if (nodeIds.length >= 2) {
        roads.push({
          id: `way-${w.id}`,
          hw: tags.highway,
          name: tags.name || '',
          oneway: tags.oneway === 'yes' ? 1 : tags.oneway === '-1' ? -1 : 0,
          bridge: tags.bridge === 'yes' ? 1 : 0,
          nodes: nodeIds
        });
      }
    }
  }

  return {
    meta: {
      lat0: LAT0,
      lon0: LON0,
      bbox: BBOX,
      generatedAt: new Date().toISOString(),
      counts: {
        buildings: buildings.length,
        namedBuildings: buildings.filter(b => b.name).length,
        roads: roads.length,
        roadNodes: Object.keys(roadNodes).length,
        parks: parks.length,
        waters: waters.length,
        streams: streams.length,
        parkings: parkings.length,
        barriers: barriers.length
      }
    },
    buildings,
    parks,
    waters,
    streams,
    parkings,
    barriers,
    roadNodes,
    roads
  };
}

async function main() {
  const raw = await fetchOverpass();
  const processed = processOSM(raw);
  const outPath = path.resolve('src/data/upd-osm.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(processed), 'utf8');
  console.log('Saved UP Diliman OSM dataset:', processed.meta.counts);
  const stat = await fs.stat(outPath);
  console.log(`File size: ${(stat.size / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error('Failed to fetch OSM data:', err);
  process.exit(1);
});
