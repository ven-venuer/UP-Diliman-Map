import fs from 'node:fs/promises';
import path from 'node:path';
import { OSM_DATA } from '../src/data/campusCatalog.js';

const LAT0 = OSM_DATA.meta.lat0;
const LON0 = OSM_DATA.meta.lon0;
const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);

const SVG_OUT_PATH = 'C:/Users/reuve/.gemini/antigravity/brain/71f1745a-5768-4ef7-9c9f-69aff54d9cb2/upd-streetview-coverage-map.svg';
const JSON_OUT_PATH = path.resolve('src/data/streetview-coverage.json');

const BOUNDARY = [
  [-105, -20],
  [-75, -44],
  [-35, -76],
  [8, -108],
  [52, -78],
  [62, -45],
  [62, 65],
  [5, 76],
  [-65, 76],
  [-105, 50]
];

const ZONES = {
  zone1_oblation_univ_ave: { label: 'Zone 1: Oblation, Univ Ave & Quezon Hall', color: '#7b1113' },
  zone2_oval_north: { label: 'Zone 2: Academic Oval North & Lagoon', color: '#0369a1' },
  zone3_oval_south_sunken: { label: 'Zone 3: Oval South & Sunken Garden', color: '#15803d' },
  zone4_north_chapel_chk: { label: 'Zone 4: UP Chapel, Area 2, CHK & Roces', color: '#7e22ce' },
  zone5_science_complex: { label: 'Zone 5: Science Complex, Quirino & Velasquez', color: '#b45309' },
  zone6_south_west: { label: 'Zone 6: E. Jacinto, Village B & Fine Arts', color: '#be185d' },
  zone7_perimeter: { label: 'Zone 7: Commonwealth / Katipunan / CP Garcia', color: '#475569' }
};

function worldToLatLon(x, z) {
  return [+(LAT0 - z / 11065.0).toFixed(6), +(LON0 + x / 10770.0).toFixed(6)];
}

function latLonToWorld(lat, lon) {
  return [+((lon - LON0) * 10770.0).toFixed(3), +((LAT0 - lat) * 11065.0).toFixed(3)];
}

function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function classifyZone(x, z) {
  if (x < -28 && z >= -20 && z <= 6) return 'zone1_oblation_univ_ave';
  if (x >= -28 && x <= 55 && z >= -32 && z < -6) return 'zone2_oval_north';
  if (x >= -44 && x <= 55 && z >= -6 && z <= 14) return 'zone3_oval_south_sunken';
  if (z < -32 || (x >= -68 && x < -28 && z < -20)) return 'zone4_north_chapel_chk';
  if (x >= -20 && x <= 62 && z > 14) return 'zone5_science_complex';
  if ((x < -20 && z > 6) || x < -68) return 'zone6_south_west';
  return 'zone7_perimeter';
}

function distToSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function escXml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function loadApiKey() {
  if (process.env.GOOGLE_MAPS_API_KEY) return process.env.GOOGLE_MAPS_API_KEY.trim();
  try {
    const raw = await fs.readFile(path.resolve('.env'), 'utf8');
    const match = raw.match(/^\s*GOOGLE_MAPS_API_KEY\s*=\s*(.+?)\s*$/m);
    if (match && !match[1].includes('your_google_maps_api_key_here')) {
      return match[1].replace(/^["']|["']$/g, '').trim();
    }
  } catch {
    // No .env file present
  }
  return null;
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const results = new Array(items.length);
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

function buildSvgMap({ segments, coveredSegments, panos, zoneCounts }) {
  const width = 1440;
  const height = 1080;
  const mapMinX = -114;
  const mapMaxX = 72;
  const mapMinZ = -115;
  const mapMaxZ = 84;
  const padL = 36;
  const padT = 82;
  const mapW = 910;
  const mapH = height - padT - 36;

  const scale = Math.min(mapW / (mapMaxX - mapMinX), mapH / (mapMaxZ - mapMinZ));
  const sx = x => +(padL + (x - mapMinX) * scale).toFixed(1);
  const sz = z => +(padT + (z - mapMinZ) * scale).toFixed(1);
  const ptsStr = pts => pts.map(([x, z]) => `${sx(x)},${sz(z)}`).join(' ');

  const boxX = padL - 8;
  const boxY = padT - 8;
  const boxW = Math.round((mapMaxX - mapMinX) * scale + 16);
  const boxH = Math.round((mapMaxZ - mapMinZ) * scale + 16);

  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Arial, sans-serif">`,
    `<defs><clipPath id="mapClip"><rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="10" /></clipPath></defs>`,
    `<rect width="${width}" height="${height}" fill="#f8fafc" />`,
    `<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="10" fill="#eef2f6" stroke="#cbd5e1" stroke-width="1.5" />`
  ];

  // Top Header
  lines.push(`<text x="36" y="38" font-size="24" font-weight="700" fill="#0f172a">UP Diliman — 3D Conversion Boundary &amp; Google Street View Path Trace</text>`);
  lines.push(`<text x="36" y="62" font-size="13.5" fill="#475569">Free Metadata API scan ($0.00): ${panos.length} unique Street View panoramas across ${coveredSegments.length}/${segments.length} road segments inside boundary</text>`);
  lines.push(`<g clip-path="url(#mapClip)">`);

  // Parks & open greens
  for (const p of OSM_DATA.parks) {
    if (!p.outer || p.outer.length < 3) continue;
    const fill = p.kind === 'forest' || p.kind === 'wood' ? '#bbf7d0' : '#dcfce7';
    lines.push(`<polygon points="${ptsStr(p.outer)}" fill="${fill}" stroke="#86efac" stroke-width="0.6" />`);
  }

  // Water & streams
  for (const w of OSM_DATA.waters) {
    if (!w.outer || w.outer.length < 3) continue;
    lines.push(`<polygon points="${ptsStr(w.outer)}" fill="#bae6fd" stroke="#38bdf8" stroke-width="0.8" />`);
  }
  for (const st of OSM_DATA.streams || []) {
    if (!st.pts || st.pts.length < 2) continue;
    lines.push(`<polyline points="${ptsStr(st.pts)}" fill="none" stroke="#7dd3fc" stroke-width="1.4" opacity="0.85" />`);
  }

  // Buildings inside / around boundary
  for (const b of OSM_DATA.buildings) {
    if (!b.outer || b.outer.length < 3) continue;
    lines.push(`<polygon points="${ptsStr(b.outer)}" fill="#cbd5e1" stroke="#94a3b8" stroke-width="0.5" />`);
  }

  // Uncovered / non-Street-View OSM paths inside view
  for (const seg of segments) {
    if (seg.covered) continue;
    lines.push(`<line x1="${sx(seg.ax)}" y1="${sz(seg.az)}" x2="${sx(seg.bx)}" y2="${sz(seg.bz)}" stroke="#94a3b8" stroke-width="1.2" opacity="0.55" />`);
  }

  // Covered Google Street View Paths (vivid blue matching Google Maps)
  for (const seg of coveredSegments) {
    lines.push(`<line x1="${sx(seg.ax)}" y1="${sz(seg.az)}" x2="${sx(seg.bx)}" y2="${sz(seg.bz)}" stroke="#0284c7" stroke-width="2.8" stroke-linecap="round" opacity="0.92" />`);
  }

  // Deduplicated unique 360 Street View checkpoint dots
  for (const p of panos) {
    const zColor = ZONES[p.zone]?.color || '#0369a1';
    lines.push(`<circle cx="${sx(p.x)}" cy="${sz(p.z)}" r="2.2" fill="#0ea5e9" stroke="${zColor}" stroke-width="0.9" />`);
  }

  // Exact 3D Conversion Boundary polygon
  lines.push(`<polygon points="${ptsStr(BOUNDARY)}" fill="none" stroke="#7b1113" stroke-width="3.2" stroke-dasharray="10,6" />`);

  // Campus Landmark Callouts
  const callouts = [
    [-36.6, -9.9, 'Quezon Hall / Oblation'],
    [-8.9, 1.8, 'Palma Hall (AS)'],
    [-11.8, -21.2, 'Melchor Hall'],
    [13.4, -22.2, 'Malcolm Hall'],
    [8.0, -4.6, 'Main Library'],
    [40.4, -11.3, 'Sunken Garden'],
    [-12.0, -39.5, 'UP Chapel'],
    [-40.5, -36.5, 'Area 2 / DiliMall'],
    [22.0, 42.0, 'Science Complex'],
    [-64.0, -32.0, 'UP CHK']
  ];
  for (const [lx, lz, title] of callouts) {
    lines.push(`<rect x="${sx(lx) - 4}" y="${sz(lz) - 11}" width="${title.length * 6.3 + 8}" height="15" rx="3" fill="rgba(255,255,255,0.88)" stroke="#cbd5e1" stroke-width="0.6" />`);
    lines.push(`<text x="${sx(lx)}" y="${sz(lz)}" font-size="10.5" font-weight="600" fill="#1e293b">${escXml(title)}</text>`);
  }

  // Right-side Legend & 7-Zone Stats Panel (outside clipped map group)
  lines.push(`</g>`);
  const px = boxX + boxW + 20;
  const panelW = width - px - 24;
  lines.push(`<rect x="${px}" y="${boxY}" width="${panelW}" height="${boxH}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />`);
  lines.push(`<text x="${px + 18}" y="${padT + 22}" font-size="16" font-weight="700" fill="#0f172a">3D Conversion Plan &amp; Stats</text>`);

  const legendY = padT + 46;
  lines.push(`<line x1="${px + 18}" y1="${legendY}" x2="${px + 48}" y2="${legendY}" stroke="#7b1113" stroke-width="3" stroke-dasharray="7,4" />`);
  lines.push(`<text x="${px + 58}" y="${legendY + 4}" font-size="12" fill="#1e293b">UP Diliman 3D Boundary</text>`);

  lines.push(`<line x1="${px + 18}" y1="${legendY + 24}" x2="${px + 48}" y2="${legendY + 24}" stroke="#0284c7" stroke-width="3" />`);
  lines.push(`<text x="${px + 58}" y="${legendY + 28}" font-size="12" fill="#1e293b">Street View Traced Road (${coveredSegments.length})</text>`);

  lines.push(`<circle cx="${px + 33}" cy="${legendY + 48}" r="3.5" fill="#0ea5e9" stroke="#0369a1" stroke-width="1" />`);
  lines.push(`<text x="${px + 58}" y="${legendY + 52}" font-size="12" fill="#1e293b">Unique 360° Pano ID (${panos.length})</text>`);

  lines.push(`<line x1="${px + 18}" y1="${legendY + 72}" x2="${px + 48}" y2="${legendY + 72}" stroke="#94a3b8" stroke-width="1.6" />`);
  lines.push(`<text x="${px + 58}" y="${legendY + 76}" font-size="12" fill="#475569">No Street View (${segments.length - coveredSegments.length})</text>`);

  let yCursor = legendY + 114;
  lines.push(`<text x="${px + 18}" y="${yCursor}" font-size="14" font-weight="700" fill="#0f172a">7-Zone Breakdown</text>`);
  yCursor += 22;

  for (const [zid, info] of Object.entries(ZONES)) {
    const zc = zoneCounts[zid] || { coveredSegs: 0, totalSegs: 0, panos: 0 };
    lines.push(`<rect x="${px + 18}" y="${yCursor - 11}" width="10" height="10" rx="2" fill="${info.color}" />`);
    lines.push(`<text x="${px + 34}" y="${yCursor - 2}" font-size="11.5" font-weight="600" fill="#0f172a">${escXml(info.label)}</text>`);
    lines.push(`<text x="${px + 34}" y="${yCursor + 14}" font-size="11" fill="#475569">${zc.panos} unique panos · ${zc.coveredSegs}/${zc.totalSegs} segs covered</text>`);
    yCursor += 42;
  }

  lines.push(`</svg>`);
  return lines.join('\n');
}

async function main() {
  const apiKey = await loadApiKey();
  if (!apiKey) {
    console.error('Missing GOOGLE_MAPS_API_KEY in .env or environment.');
    process.exit(1);
  }

  const nodes = OSM_DATA.roadNodes;
  const eligibleSegments = [];
  const samplePoints = [];
  const dedupCell = 3.5;
  const grid = new Map();

  const isTooClose = (x, z) => {
    const cx = Math.floor(x / dedupCell);
    const cz = Math.floor(z / dedupCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const p of list) {
          if (Math.hypot(p.x - x, p.z - z) < dedupCell) return true;
        }
      }
    }
    return false;
  };

  const addSample = (x, z, roadName) => {
    if (!pointInPoly(x, z, BOUNDARY) || isTooClose(x, z)) return;
    const cx = Math.floor(x / dedupCell);
    const cz = Math.floor(z / dedupCell);
    const key = `${cx},${cz}`;
    const [lat, lon] = worldToLatLon(x, z);
    const entry = { x: +x.toFixed(2), z: +z.toFixed(2), lat, lon, roadName: roadName || '' };
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(entry);
    samplePoints.push(entry);
  };

  for (const road of OSM_DATA.roads) {
    if (PEDESTRIAN_HW.has(road.hw) && !road.name) continue;
    const pts = road.nodes.map(id => nodes[id]).filter(Boolean);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (!pointInPoly(mx, mz, BOUNDARY)) continue;

      const zone = classifyZone(mx, mz);
      eligibleSegments.push({
        id: road.id,
        hw: road.hw,
        name: road.name || '',
        zone,
        ax: +ax.toFixed(2),
        az: +az.toFixed(2),
        bx: +bx.toFixed(2),
        bz: +bz.toFixed(2),
        covered: false
      });

      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(len / 5.0));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        addSample(ax + (bx - ax) * t, az + (bz - az) * t, road.name);
      }
    }
  }

  console.log(`Querying Street View Metadata API ($0.00) for ${samplePoints.length} deduplicated road points across ${eligibleSegments.length} segments inside boundary...`);

  let fatalError = null;
  const panoMap = new Map();

  await runPool(samplePoints, 12, async (pt) => {
    if (fatalError) return;
    const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${pt.lat},${pt.lon}&radius=35&source=outdoor&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) {
      fatalError = `Metadata HTTP ${res.status}`;
      return;
    }
    const meta = await res.json();
    if (meta.status === 'REQUEST_DENIED' || meta.status === 'OVER_QUERY_LIMIT') {
      fatalError = `Metadata API error: ${meta.status}${meta.error_message ? ` - ${meta.error_message}` : ''}`;
      return;
    }
    if (meta.status !== 'OK' || !meta.location || !meta.pano_id) return;

    const [wx, wz] = latLonToWorld(meta.location.lat, meta.location.lng);
    if (!pointInPoly(wx, wz, BOUNDARY)) return;
    if (!panoMap.has(meta.pano_id)) {
      panoMap.set(meta.pano_id, {
        panoId: meta.pano_id,
        lat: meta.location.lat,
        lon: meta.location.lng,
        x: wx,
        z: wz,
        date: meta.date || null,
        zone: classifyZone(wx, wz),
        roadName: pt.roadName
      });
    }
  });

  if (fatalError) {
    console.error(fatalError);
    process.exit(1);
  }

  const panos = Array.from(panoMap.values());
  // Spatial index over unique panos for fast segment-coverage tagging
  const panoCell = 4.5;
  const panoGrid = new Map();
  for (const p of panos) {
    const key = `${Math.floor(p.x / panoCell)},${Math.floor(p.z / panoCell)}`;
    if (!panoGrid.has(key)) panoGrid.set(key, []);
    panoGrid.get(key).push(p);
  }

  const zoneCounts = {};
  for (const zid of Object.keys(ZONES)) zoneCounts[zid] = { totalSegs: 0, coveredSegs: 0, panos: 0 };
  for (const p of panos) zoneCounts[p.zone].panos++;

  const coveredSegments = [];
  for (const seg of eligibleSegments) {
    zoneCounts[seg.zone].totalSegs++;
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / panoCell) - 1;
    const x1 = Math.floor(Math.max(seg.ax, seg.bx) / panoCell) + 1;
    const z0 = Math.floor(Math.min(seg.az, seg.bz) / panoCell) - 1;
    const z1 = Math.floor(Math.max(seg.az, seg.bz) / panoCell) + 1;

    let hit = false;
    for (let cx = x0; cx <= x1 && !hit; cx++) {
      for (let cz = z0; cz <= z1 && !hit; cz++) {
        const nearby = panoGrid.get(`${cx},${cz}`);
        if (!nearby) continue;
        for (const p of nearby) {
          if (distToSeg(p.x, p.z, seg.ax, seg.az, seg.bx, seg.bz) <= 3.8) {
            hit = true;
            break;
          }
        }
      }
    }
    if (hit) {
      seg.covered = true;
      zoneCounts[seg.zone].coveredSegs++;
      coveredSegments.push(seg);
    }
  }

  const stats = {
    sampledPoints: samplePoints.length,
    totalSegments: eligibleSegments.length,
    coveredSegments: coveredSegments.length,
    coveragePct: +((coveredSegments.length / Math.max(1, eligibleSegments.length)) * 100).toFixed(1),
    uniquePanos: panos.length,
    zoneCounts
  };

  await fs.writeFile(
    JSON_OUT_PATH,
    JSON.stringify({ generatedAt: new Date().toISOString(), boundary: BOUNDARY, zones: ZONES, stats, coveredSegments, panos }, null, 2)
  );
  const svg = buildSvgMap({ segments: eligibleSegments, coveredSegments, panos, zoneCounts });
  await fs.writeFile(SVG_OUT_PATH, svg);

  console.log(`Saved coverage manifest: ${JSON_OUT_PATH}`);
  console.log(`Saved 2D boundary + blue Street View SVG: ${SVG_OUT_PATH}`);
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
