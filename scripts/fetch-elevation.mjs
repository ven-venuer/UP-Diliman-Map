import fs from 'node:fs/promises';
import path from 'node:path';

const LAT0 = 14.6540;
const LON0 = 121.0685;
const UNITS_PER_DEG_LAT = 11065.0;
const UNITS_PER_DEG_LON = 10770.0;

const COLS = 45;
const ROWS = 37;
const MIN_X = -160;
const MAX_X = 155;
const MIN_Z = -125;
const MAX_Z = 130;

function worldToLatLon(x, z) {
  return [
    +(LAT0 - z / UNITS_PER_DEG_LAT).toFixed(6),
    +(LON0 + x / UNITS_PER_DEG_LON).toFixed(6)
  ];
}

async function fetchBatchOpenTopoData(points) {
  const locs = points.map(([lat, lon]) => `${lat},${lon}`).join('|');
  const res = await fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${locs}`, {
    headers: { 'User-Agent': 'UP-Diliman-3D-Map/1.0' }
  });
  if (!res.ok) throw new Error(`OpenTopoData HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json.results) || json.results.length !== points.length) {
    throw new Error('Unexpected OpenTopoData payload length');
  }
  return json.results.map(r => (typeof r.elevation === 'number' ? r.elevation : 68));
}

async function fetchBatchDem(points, attempt = 0) {
  const lats = points.map(p => p[0]).join(',');
  const lons = points.map(p => p[1]).join(',');
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UP-Diliman-3D-Map/1.0' }
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.elevation) && json.elevation.length === points.length) {
        return json.elevation;
      }
    }
  } catch {
    // Fall back to SRTM 30m via OpenTopoData
  }
  await new Promise(r => setTimeout(r, 1150));
  return fetchBatchOpenTopoData(points);
}

async function main() {
  const coords = [];
  for (let r = 0; r < ROWS; r++) {
    const z = MIN_Z + (r / (ROWS - 1)) * (MAX_Z - MIN_Z);
    for (let c = 0; c < COLS; c++) {
      const x = MIN_X + (c / (COLS - 1)) * (MAX_X - MIN_X);
      coords.push(worldToLatLon(x, z));
    }
  }

  const values = [];
  const batchSize = 95;
  for (let i = 0; i < coords.length; i += batchSize) {
    if (i > 0) await new Promise(r => setTimeout(r, 1100));
    const chunk = coords.slice(i, i + batchSize);
    console.log(`Fetching DEM batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(coords.length / batchSize)} (${chunk.length} pts)...`);
    const elevs = await fetchBatchDem(chunk);
    values.push(...elevs.map(v => Math.round(v * 10) / 10));
  }

  const minMeters = Math.min(...values);
  const maxMeters = Math.max(...values);
  // Center reference at Academic Oval center cell
  const centerIdx = Math.floor(ROWS / 2) * COLS + Math.floor(COLS / 2);
  const baseMeters = values[centerIdx];

  const out = {
    source: 'Open-Meteo Copernicus GLO-30 DEM',
    cols: COLS,
    rows: ROWS,
    minX: MIN_X,
    maxX: MAX_X,
    minZ: MIN_Z,
    maxZ: MAX_Z,
    baseMeters,
    minMeters,
    maxMeters,
    values
  };

  const outPath = path.resolve('src/data/upd-elevation.json');
  await fs.writeFile(outPath, JSON.stringify(out), 'utf8');
  console.log(`Saved ${values.length} elevation samples to ${outPath}`);
  console.log(`Elevation range: ${minMeters}m – ${maxMeters}m ASL (Oval base: ${baseMeters}m)`);
}

main().catch((err) => {
  console.error('Elevation fetch failed:', err);
  process.exit(1);
});
