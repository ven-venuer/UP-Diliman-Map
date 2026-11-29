import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BUILDING_MAP, OSM_DATA } from '../src/data/campusCatalog.js';

const execFileAsync = promisify(execFile);

const LAT0 = OSM_DATA.meta.lat0;
const LON0 = OSM_DATA.meta.lon0;
const TMP_SV_ROOT = 'C:/Users/reuve/.gemini/antigravity/brain/71f1745a-5768-4ef7-9c9f-69aff54d9cb2/scratch/tmp_sv';
const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);
const SECTOR_INFO = [
  ['n', 0],
  ['ne', 45],
  ['e', 90],
  ['se', 135],
  ['s', 180],
  ['sw', 225],
  ['w', 270],
  ['nw', 315]
];

function worldToLatLon(x, z) {
  return [
    +(LAT0 - z / 11065.0).toFixed(6),
    +(LON0 + x / 10770.0).toFixed(6)
  ];
}

function latLonToWorld(lat, lon) {
  return [
    (lon - LON0) * 10770.0,
    (LAT0 - lat) * 11065.0
  ];
}

function compassBearing(lat1, lon1, lat2, lon2) {
  const toRad = d => (d * Math.PI) / 180;
  const toDeg = r => (r * 180) / Math.PI;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
  return Math.round((toDeg(Math.atan2(y, x)) + 360) % 360);
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function headingDeltaDeg(a, b) {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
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

async function cleanTempDir() {
  await fs.rm(TMP_SV_ROOT, { recursive: true, force: true });
  console.log(`Deleted temporary Street View cache: ${TMP_SV_ROOT}`);
}

function parsePair(raw, flagName) {
  const parts = raw.split(',').map(Number);
  if (parts.length !== 2 || !parts.every(Number.isFinite)) {
    console.error(`Invalid ${flagName} value "${raw}". Expected two numbers like ${flagName}=a,b`);
    process.exit(1);
  }
  return parts;
}

function parseSize(raw) {
  const parts = raw.toLowerCase().split('x').map(n => Math.round(Number(n)));
  if (parts.length !== 2 || !parts.every(n => Number.isFinite(n) && n >= 320 && n <= 4096)) {
    console.error(`Invalid --size value "${raw}". Expected <W>x<H> between 320 and 4096 (e.g. --size=1600x900)`);
    process.exit(1);
  }
  return parts;
}

async function createMapTilesSession(apiKey) {
  const url = `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType: 'streetview', language: 'en-US', region: 'PH' })
  });
  if (!res.ok) {
    throw new Error(`Map Tiles createSession failed: HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchMapTilesMetadata({ apiKey, session, panoId }) {
  const url = `https://tile.googleapis.com/v1/streetview/metadata?session=${encodeURIComponent(session)}&key=${encodeURIComponent(apiKey)}&panoId=${encodeURIComponent(panoId)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Map Tiles metadata failed: HTTP ${res.status}`);
  }
  return res.json();
}

async function downloadMapTile({ apiKey, session, panoId, z, x, y, outPath }) {
  const url = `https://tile.googleapis.com/v1/streetview/tiles/${z}/${x}/${y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(apiKey)}&panoId=${encodeURIComponent(panoId)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Map Tiles tile fetch failed: HTTP ${res.status} at z=${z}, x=${x}, y=${y}`);
  }
  await fs.writeFile(outPath, Buffer.from(await res.arrayBuffer()));
}

async function fetchMetadata(camLat, camLon, apiKey, radius = 20) {
  const metaUrl = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${camLat},${camLon}&radius=${radius}&source=outdoor&key=${encodeURIComponent(apiKey)}`;
  const metaRes = await fetch(metaUrl);
  if (!metaRes.ok) return { error: `Metadata HTTP ${metaRes.status}` };
  const meta = await metaRes.json();
  if (meta.status !== 'OK' || !meta.location) return { error: `No outdoor Street View: ${meta.status}` };
  return { meta };
}

async function downloadStaticView({ apiKey, panoId, heading, pitch, fov, outPath }) {
  const imgUrl = `https://maps.googleapis.com/maps/api/streetview?size=640x360&pano=${encodeURIComponent(panoId)}&heading=${heading}&pitch=${pitch}&fov=${fov}&key=${encodeURIComponent(apiKey)}`;
  const imgRes = await fetch(imgUrl);
  if (!imgRes.ok) {
    console.warn(`Image HTTP ${imgRes.status} for ${path.basename(outPath)}`);
    return false;
  }
  await fs.writeFile(outPath, Buffer.from(await imgRes.arrayBuffer()));
  return true;
}

function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToPoly(x, z, ring) {
  if (pointInPoly(x, z, ring)) return 0;
  let minD2 = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j];
    const [bx, bz] = ring[i];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function buildFacadeShot({ building, bounds, meta, sectorLabel, roadName, fovOverride, pitchOverride }) {
  const { minX, maxX, minZ, maxZ, estHeightMeters } = bounds;
  const [px, pz] = latLonToWorld(meta.location.lat, meta.location.lng);
  const padX = Math.min(1.6, (maxX - minX) * 0.25);
  const padZ = Math.min(1.6, (maxZ - minZ) * 0.25);
  const tx = Math.max(minX + padX, Math.min(maxX - padX, px));
  const tz = Math.max(minZ + padZ, Math.min(maxZ - padZ, pz));
  const [targetLat, targetLon] = worldToLatLon(tx, tz);
  const heading = compassBearing(meta.location.lat, meta.location.lng, targetLat, targetLon);
  const distMeters = Math.max(6, haversineMeters(meta.location.lat, meta.location.lng, targetLat, targetLon));
  const computedPitch = Math.round(
    Math.min(16, Math.max(5, (Math.atan2(estHeightMeters * 0.42, distMeters) * 180) / Math.PI))
  );
  return {
    panoId: meta.pano_id,
    copyright: meta.copyright || 'unknown',
    date: meta.date || 'unknown',
    roadName: roadName || 'Campus Rd',
    sectorLabel,
    px,
    pz,
    distMeters,
    heading,
    fov: fovOverride ?? 95,
    pitch: pitchOverride ?? computedPitch,
    angle: ((Math.atan2(px - building.cx, -(pz - building.cz)) * 180) / Math.PI + 360) % 360
  };
}

async function collectRoadDriveStops(building, apiKey, fovOverride, pitchOverride) {
  const xs = building.outer.map(p => p[0]);
  const zs = building.outer.map(p => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const bounds = { minX, maxX, minZ, maxZ, estHeightMeters: (building.h || 1.6) * 10 };

  const rawSamples = [];
  for (const road of OSM_DATA.roads || []) {
    if (PEDESTRIAN_HW.has(road.hw)) continue;
    const nodes = road.nodes || [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = OSM_DATA.roadNodes[nodes[i]];
      const b = OSM_DATA.roadNodes[nodes[i + 1]];
      if (!a || !b) continue;
      const [ax, az] = a;
      const [bx, bz] = b;
      const sMinX = Math.min(ax, bx), sMaxX = Math.max(ax, bx);
      const sMinZ = Math.min(az, bz), sMaxZ = Math.max(az, bz);
      const segDx = Math.max(minX - sMaxX, 0, sMinX - maxX);
      const segDz = Math.max(minZ - sMaxZ, 0, sMinZ - maxZ);
      if (Math.hypot(segDx, segDz) > 8.5) continue;

      const segLen = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(segLen / 2.6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const d = distToPoly(x, z, building.outer);
        if (d >= 0.05 && d <= 8.5) {
          rawSamples.push({ x, z, dist: d, roadName: road.name || road.hw || 'Campus Rd' });
        }
      }
    }
  }

  rawSamples.sort((a, b) => {
    const aNamed = a.roadName && a.roadName !== 'service' && a.roadName !== 'unclassified' ? 0 : 1;
    const bNamed = b.roadName && b.roadName !== 'service' && b.roadName !== 'unclassified' ? 0 : 1;
    return aNamed - bNamed || a.dist - b.dist;
  });

  const driveStops = [];
  for (const pt of rawSamples) {
    if (driveStops.some(k => Math.hypot(k.x - pt.x, k.z - pt.z) < 2.2)) continue;
    driveStops.push(pt);
  }

  const metaResults = [];
  for (let i = 0; i < driveStops.length; i += 6) {
    const batch = driveStops.slice(i, i + 6);
    const settled = await Promise.all(batch.map(async (stop) => {
      const [lat, lon] = worldToLatLon(stop.x, stop.z);
      const res = await fetchMetadata(lat, lon, apiKey, 20);
      return { stop, ...res };
    }));
    metaResults.push(...settled);
  }

  const byPano = new Map();
  let skippedPhotospheres = 0;
  for (const res of metaResults) {
    if (res.error || !res.meta) continue;
    const { meta, stop } = res;
    if (!/google/i.test(meta.copyright || '')) {
      skippedPhotospheres++;
      continue;
    }
    if (byPano.has(meta.pano_id)) continue;

    const [px, pz] = latLonToWorld(meta.location.lat, meta.location.lng);
    const actualDist = distToPoly(px, pz, building.outer);
    if (actualDist < 0.05 || actualDist > 8.8) continue;

    const angle = ((Math.atan2(px - building.cx, -(pz - building.cz)) * 180) / Math.PI + 360) % 360;
    const sectorIdx = Math.floor(((angle + 22.5) % 360) / 45);
    const [sectorLabel, sectorCenter] = SECTOR_INFO[sectorIdx];
    const recentBoost = meta.date && meta.date >= '2020' ? 0 : 100;
    const farPenalty = actualDist > 5.2 ? 20 : 0;
    const score = recentBoost + farPenalty + Math.abs(actualDist - 2.3) + headingDeltaDeg(angle, sectorCenter) * 0.025;

    byPano.set(meta.pano_id, {
      sectorIdx,
      score,
      shot: buildFacadeShot({ building, bounds, meta, sectorLabel, roadName: stop.roadName, fovOverride, pitchOverride })
    });
  }

  if (skippedPhotospheres > 0) {
    console.log(`Filtered out ${skippedPhotospheres} non-Google user photosphere(s).`);
  }

  const candidates = Array.from(byPano.values());
  if (candidates.length === 0) return { shots: [], bounds };

  const bestBySector = new Map();
  for (const c of candidates) {
    const cur = bestBySector.get(c.sectorIdx);
    if (!cur || c.score < cur.score) bestBySector.set(c.sectorIdx, c);
  }

  const selected = Array.from(bestBySector.values()).sort((a, b) => a.shot.angle - b.shot.angle);
  if (selected.length < 8) {
    const pickedIds = new Set(selected.map(s => s.shot.panoId));
    const extras = candidates
      .filter(c => !pickedIds.has(c.shot.panoId))
      .sort((a, b) => a.score - b.score);
    for (const c of extras) {
      if (selected.length >= 8) break;
      const tooSimilar = selected.some((s) => {
        const dp = Math.hypot(s.shot.px - c.shot.px, s.shot.pz - c.shot.pz);
        return dp < 2.8 || (dp < 4.5 && headingDeltaDeg(s.shot.heading, c.shot.heading) < 18);
      });
      if (tooSimilar) continue;
      selected.push(c);
    }
    selected.sort((a, b) => a.shot.angle - b.shot.angle);
  }

  return { shots: selected.map(s => s.shot), bounds };
}

async function runPanoMode({
  apiKey,
  building,
  targetId,
  worldCoords,
  latLonCoords,
  panoIdArg,
  requestedZoom,
  labelOverride,
  fovOverride,
  pitchOverride,
  includeGround,
  cropSize
}) {
  let panoId = panoIdArg;
  let defaultLabel = panoIdArg ? `pano_${panoIdArg.slice(0, 12)}` : 'pano_capture';

  if (!panoId) {
    let camLat;
    let camLon;
    if (worldCoords) {
      [camLat, camLon] = worldToLatLon(worldCoords[0], worldCoords[1]);
      defaultLabel = `pano_${worldCoords[0]}_${worldCoords[1]}`;
    } else if (latLonCoords) {
      [camLat, camLon] = latLonCoords;
      defaultLabel = `pano_${latLonCoords[0]}_${latLonCoords[1]}`;
    } else if (building) {
      const xs = building.outer.map(p => p[0]);
      const halfW = (Math.max(...xs) - Math.min(...xs)) * 0.5;
      [camLat, camLon] = worldToLatLon(building.cx - (halfW + 7.5), building.cz);
      defaultLabel = `${targetId}_pano`;
    }

    const { meta: svMeta, error } = await fetchMetadata(camLat, camLon, apiKey, 35);
    if (error) {
      throw new Error(error);
    }
    panoId = svMeta.pano_id;
  }

  const sessionRes = await createMapTilesSession(apiKey);
  const session = sessionRes.session;
  const meta = await fetchMapTilesMetadata({ apiKey, session, panoId });

  const imageWidth = Number(meta.imageWidth);
  const imageHeight = Number(meta.imageHeight);
  const tileWidth = Number(meta.tileWidth || sessionRes.tileWidth || 512);
  const tileHeight = Number(meta.tileHeight || sessionRes.tileHeight || 512);

  const maxZ = Math.max(0, Math.ceil(Math.log2(imageWidth / tileWidth)));
  const z = Math.max(0, Math.min(requestedZoom, maxZ));
  const scale = 2 ** (maxZ - z);
  const validW = Math.round(imageWidth / scale);
  const validH = Math.round(imageHeight / scale);
  const cols = Math.ceil(validW / tileWidth);
  const rows = Math.ceil(validH / tileHeight);

  const folderName = labelOverride || defaultLabel;
  const outDir = path.join(TMP_SV_ROOT, folderName);
  const tilesDir = path.join(outDir, '_tiles');
  await fs.mkdir(tilesDir, { recursive: true });

  const queue = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      queue.push({ x, y });
    }
  }

  console.log(
    `Fetching ${queue.length} Street View tiles (${cols}x${rows}, z=${z}/${maxZ} -> ${validW}x${validH}) for panoId="${panoId}"...`
  );

  let cursor = 0;
  const concurrency = Math.min(8, queue.length);
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (cursor < queue.length) {
        const { x, y } = queue[cursor++];
        const outPath = path.join(tilesDir, `tile_${x}_${y}.jpg`);
        await downloadMapTile({ apiKey, session, panoId, z, x, y, outPath });
      }
    })
  );

  const [cropW, cropH] = cropSize;
  const basePitch = pitchOverride ?? 2;
  const baseFov = fovOverride ?? 75;
  const outPano = path.join(outDir, `pano_${validW}x${validH}.jpg`);

  const views = SECTOR_INFO.map(([sector, heading]) => ({
    name: `${sector}_${String(heading).padStart(3, '0')}`,
    out: path.join(outDir, `${sector}_${String(heading).padStart(3, '0')}_fov${baseFov}_p${basePitch}.jpg`),
    heading,
    pitch: basePitch,
    fov: baseFov,
    width: cropW,
    height: cropH
  }));

  if (includeGround) {
    const groundDirs = [
      ['n_ground', 0],
      ['e_ground', 90],
      ['s_ground', 180],
      ['w_ground', 270]
    ];
    for (const [label, heading] of groundDirs) {
      views.push({
        name: `${label}_${String(heading).padStart(3, '0')}`,
        out: path.join(outDir, `${label}_${String(heading).padStart(3, '0')}_fov85_p-12.jpg`),
        heading,
        pitch: -12,
        fov: 85,
        width: cropW,
        height: cropH
      });
    }
  }

  const manifestPath = path.join(tilesDir, 'manifest.json');
  await fs.writeFile(
    manifestPath,
    JSON.stringify(
      {
        tiles_dir: tilesDir,
        cols,
        rows,
        tile_w: tileWidth,
        tile_h: tileHeight,
        valid_w: validW,
        valid_h: validH,
        out_pano: outPano,
        pano_heading: Number(meta.heading ?? 0),
        views
      },
      null,
      2
    )
  );

  const stitchScript = path.resolve('scripts/stitch-streetview-pano.py');
  const { stdout, stderr } = await execFileAsync('python', [stitchScript, manifestPath], {
    maxBuffer: 10 * 1024 * 1024
  });
  if (stderr && stderr.trim()) {
    console.warn(stderr.trim());
  }

  const worldPos =
    Number.isFinite(meta.lat) && Number.isFinite(meta.lng)
      ? latLonToWorld(meta.lat, meta.lng).map(v => +v.toFixed(3))
      : null;

  await fs.writeFile(
    path.join(outDir, 'meta.json'),
    JSON.stringify(
      {
        panoId,
        lat: meta.lat ?? null,
        lng: meta.lng ?? null,
        world: worldPos,
        heading: meta.heading ?? null,
        tilt: meta.tilt ?? null,
        roll: meta.roll ?? null,
        date: meta.date ?? null,
        copyright: meta.copyright ?? null,
        imageWidth,
        imageHeight,
        tileWidth,
        tileHeight,
        requestedZoom,
        usedZoom: z,
        maxZoom: maxZ,
        stitchedWidth: validW,
        stitchedHeight: validH,
        cols,
        rows,
        panoFile: path.basename(outPano),
        views: views.map(v => ({
          file: path.basename(v.out),
          heading: v.heading,
          pitch: v.pitch,
          fov: v.fov,
          width: v.width,
          height: v.height
        }))
      },
      null,
      2
    )
  );

  await fs.rm(tilesDir, { recursive: true, force: true });

  const stitchInfo = JSON.parse(stdout.trim());
  console.log(
    `Stitched full ${stitchInfo.panoWidth}x${stitchInfo.panoHeight} panorama -> ${stitchInfo.panoPath} + ${stitchInfo.viewsRendered} rectilinear crops in "${outDir}" (${meta.copyright || 'unknown'}, date: ${meta.date || 'unknown'}, centerHeading: ${meta.heading ?? 0}°, world: ${worldPos ? worldPos.join(',') : 'n/a'}).`
  );
}

async function main() {
  const args = process.argv.slice(2);
  let targetId = null;
  let is360 = false;
  let isPano = false;
  let isPass = false;
  let passFrom = null;
  let passTo = null;
  let passLook = null;
  let passSteps = 6;
  let worldCoords = null;
  let latLonCoords = null;
  let panoIdArg = null;
  let zoomArg = 4;
  let cropSize = [1600, 900];
  let includeGround = true;
  let labelOverride = null;
  let fovOverride = null;
  let pitchOverride = null;

  for (const a of args) {
    if (a === '--clean') {
      await cleanTempDir();
      return;
    }
    if (a === '--360') {
      is360 = true;
    } else if (a === '--pano') {
      isPano = true;
    } else if (a === '--ground') {
      includeGround = true;
    } else if (a === '--no-ground') {
      includeGround = false;
    } else if (a === '--pass') {
      isPass = true;
    } else if (a.startsWith('--from=')) {
      passFrom = parsePair(a.slice(7), '--from');
    } else if (a.startsWith('--to=')) {
      passTo = parsePair(a.slice(5), '--to');
    } else if (a.startsWith('--look=')) {
      passLook = parsePair(a.slice(7), '--look');
    } else if (a.startsWith('--steps=')) {
      const val = Math.round(Number(a.slice(8)));
      if (Number.isFinite(val)) passSteps = Math.min(20, Math.max(2, val));
    } else if (a.startsWith('--world=')) {
      worldCoords = parsePair(a.slice(8), '--world');
    } else if (a.startsWith('--latlon=')) {
      latLonCoords = parsePair(a.slice(9), '--latlon');
    } else if (a.startsWith('--pano-id=')) {
      panoIdArg = a.slice(10).trim();
    } else if (a.startsWith('--zoom=')) {
      const val = Math.round(Number(a.slice(7)));
      if (Number.isFinite(val)) zoomArg = Math.min(5, Math.max(0, val));
    } else if (a.startsWith('--size=')) {
      cropSize = parseSize(a.slice(7));
    } else if (a.startsWith('--label=')) {
      labelOverride = a.slice(8).replace(/[^a-zA-Z0-9_-]+/g, '_');
    } else if (a.startsWith('--fov=')) {
      const val = Number(a.slice(6));
      if (Number.isFinite(val)) fovOverride = Math.min(100, Math.max(20, val));
    } else if (a.startsWith('--pitch=')) {
      const val = Number(a.slice(8));
      if (Number.isFinite(val)) pitchOverride = Math.min(45, Math.max(-45, val));
    } else if (!a.startsWith('--') && !targetId) {
      targetId = a;
    }
  }

  if ((!targetId && !worldCoords && !latLonCoords && !panoIdArg && !(isPass && passFrom && passTo)) || args.includes('--help')) {
    console.error(
      'Usage:\n' +
      '  node scripts/fetch-streetview-ref.mjs <building-id> [--fov=95] [--pitch=8]\n' +
      '  node scripts/fetch-streetview-ref.mjs --pano --world=<x>,<z> [--zoom=4] [--label=name] [--pitch=2] [--fov=75] [--size=1600x900]\n' +
      '  node scripts/fetch-streetview-ref.mjs --pano --latlon=<lat>,<lon> [--zoom=4] [--label=name]\n' +
      '  node scripts/fetch-streetview-ref.mjs --pano --pano-id=<id> [--zoom=4] [--label=name]\n' +
      '  node scripts/fetch-streetview-ref.mjs --360 --world=<x>,<z> [--pitch=2|-10] [--fov=95] [--label=name]\n' +
      '  node scripts/fetch-streetview-ref.mjs --360 --latlon=<lat>,<lon> [--pitch=2|-10] [--fov=95] [--label=name]\n' +
      '  node scripts/fetch-streetview-ref.mjs <building-id> --360 [--pitch=2|-10]\n' +
      '  node scripts/fetch-streetview-ref.mjs --pass --from=<x1,z1> --to=<x2,z2> [--look=<x,z>] [--steps=6] [--label=name] [--fov=85] [--pitch=4]\n' +
      '  node scripts/fetch-streetview-ref.mjs --clean'
    );
    process.exit(args.includes('--help') ? 0 : 1);
  }

  const apiKey = await loadApiKey();
  if (!apiKey) {
    console.error('Missing GOOGLE_MAPS_API_KEY. Set it in .env (see .env.example) or as an environment variable.');
    process.exit(1);
  }

  const building = targetId ? BUILDING_MAP[targetId] : null;
  if (targetId && !building) {
    console.error(`Unknown building id "${targetId}". Sample IDs: quezon-hall, melchor-hall, malcolm-hall, palma-hall, benitez-hall, gonzales-hall, dilimall, nip`);
    process.exit(1);
  }

  if (isPano) {
    await runPanoMode({
      apiKey,
      building,
      targetId,
      worldCoords,
      latLonCoords,
      panoIdArg,
      requestedZoom: zoomArg,
      labelOverride,
      fovOverride,
      pitchOverride,
      includeGround,
      cropSize
    });
    return;
  }

  if (isPass) {
    const folderName = labelOverride || `pass_${passFrom[0]}_${passFrom[1]}_to_${passTo[0]}_${passTo[1]}`;
    const outDir = path.join(TMP_SV_ROOT, folderName);
    await fs.mkdir(outDir, { recursive: true });

    const fov = fovOverride ?? 85;
    const pitch = pitchOverride ?? 4;
    const dx = passTo[0] - passFrom[0];
    const dz = passTo[1] - passFrom[1];
    const roadLen = Math.hypot(dx, dz) || 1;
    const perpX = -dz / roadLen;
    const perpZ = dx / roadLen;

    const seenPanoIds = new Set();
    const saved = [];
    for (let i = 0; i < passSteps; i++) {
      const t = passSteps > 1 ? i / (passSteps - 1) : 0.5;
      const wx = passFrom[0] + dx * t;
      const wz = passFrom[1] + dz * t;
      const [camLat, camLon] = worldToLatLon(wx, wz);
      const { meta, error } = await fetchMetadata(camLat, camLon, apiKey, 28);
      if (error) continue;
      if (meta.copyright && !/google/i.test(meta.copyright)) continue;
      if (seenPanoIds.has(meta.pano_id)) continue;
      seenPanoIds.add(meta.pano_id);

      const [tLat, tLon] = passLook
        ? worldToLatLon(passLook[0], passLook[1])
        : worldToLatLon(wx + perpX * 8, wz + perpZ * 8);
      const heading = compassBearing(meta.location.lat, meta.location.lng, tLat, tLon);
      const outPath = path.join(outDir, `pass_${String(saved.length + 1).padStart(2, '0')}_h${heading}.jpg`);
      const ok = await downloadStaticView({ apiKey, panoId: meta.pano_id, heading, pitch, fov, outPath });
      if (ok) {
        saved.push(outPath);
        console.log(`Saved linear pass shot: ${outPath} (size=640x360, ${meta.copyright || 'unknown'}, date: ${meta.date || 'unknown'}, heading: ${heading}, pitch: ${pitch}, fov: ${fov})`);
      }
    }
    console.log(`Fetched ${saved.length} linear Point A -> Point B road-pass shots for "${folderName}". Keep or clean with: node scripts/fetch-streetview-ref.mjs --clean`);
    return;
  }

  if (is360) {
    let camLat;
    let camLon;
    let defaultLabel;
    if (worldCoords) {
      [camLat, camLon] = worldToLatLon(worldCoords[0], worldCoords[1]);
      defaultLabel = `pano_${worldCoords[0]}_${worldCoords[1]}`;
    } else if (latLonCoords) {
      [camLat, camLon] = latLonCoords;
      defaultLabel = `pano_${latLonCoords[0]}_${latLonCoords[1]}`;
    } else {
      const xs = building.outer.map(p => p[0]);
      const halfW = (Math.max(...xs) - Math.min(...xs)) * 0.5;
      [camLat, camLon] = worldToLatLon(building.cx - (halfW + 7.5), building.cz);
      defaultLabel = `${targetId}_360`;
    }

    const { meta, error } = await fetchMetadata(camLat, camLon, apiKey, 45);
    if (error) {
      console.error(error);
      process.exit(1);
    }

    const folderName = labelOverride || defaultLabel;
    const outDir = path.join(TMP_SV_ROOT, folderName);
    await fs.mkdir(outDir, { recursive: true });

    const fov = fovOverride ?? 95;
    const pitch = pitchOverride ?? 2;
    const headings = [0, 90, 180, 270];
    const saved = [];
    for (const heading of headings) {
      const outPath = path.join(outDir, `ring_h${String(heading).padStart(3, '0')}_fov${fov}_p${pitch}.jpg`);
      const ok = await downloadStaticView({ apiKey, panoId: meta.pano_id, heading, pitch, fov, outPath });
      if (ok) {
        saved.push(outPath);
        console.log(`Saved 360 ring tile: ${outPath} (size=640x360, ${meta.copyright || 'unknown'}, date: ${meta.date || 'unknown'}, heading: ${heading}, pitch: ${pitch}, fov: ${fov})`);
      }
    }
    console.log(`Fetched ${saved.length}/4 overlapping 360° widescreen tiles for "${folderName}" at (${meta.location.lat}, ${meta.location.lng}). Delete after inspection with: node scripts/fetch-streetview-ref.mjs --clean`);
    return;
  }

  const outDir = path.join(TMP_SV_ROOT, labelOverride || targetId);
  await fs.mkdir(outDir, { recursive: true });

  const { shots: roadShots, bounds } = await collectRoadDriveStops(building, apiKey, fovOverride, pitchOverride);
  const saved = [];

  if (roadShots.length > 0) {
    for (let i = 0; i < roadShots.length; i++) {
      const s = roadShots[i];
      const roadSlug = s.roadName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'road';
      const outPath = path.join(outDir, `${String(i + 1).padStart(2, '0')}_${s.sectorLabel}_${roadSlug}_h${s.heading}.jpg`);
      const ok = await downloadStaticView({ apiKey, panoId: s.panoId, heading: s.heading, pitch: s.pitch, fov: s.fov, outPath });
      if (ok) {
        saved.push(outPath);
        console.log(
          `Saved road drive shot: ${outPath} (size=640x360, road: "${s.roadName}", ${s.copyright}, date: ${s.date}, dist: ${Math.round(s.distMeters)}m, heading: ${s.heading}, pitch: ${s.pitch}, fov: ${s.fov})`
        );
      }
    }
    console.log(`Fetched ${saved.length} widescreen Google Street View road-drive shots for "${building.name}". Keep or clean with: node scripts/fetch-streetview-ref.mjs --clean`);
    return;
  }

  console.log(`No official Google road-drive panos within 52m for "${building.name}"; falling back to wider radius=45 perimeter lookup.`);
  const halfW = (bounds.maxX - bounds.minX) * 0.5;
  const halfD = (bounds.maxZ - bounds.minZ) * 0.5;
  const offsets = [
    ['n', 0, -(halfD + 4.5)],
    ['s', 0, halfD + 4.5],
    ['w', -(halfW + 6.5), 0],
    ['e', halfW + 4.8, 0]
  ];

  const seenPanoHeadings = [];
  for (const [label, dx, dz] of offsets) {
    const [camLat, camLon] = worldToLatLon(building.cx + dx, building.cz + dz);
    const { meta, error } = await fetchMetadata(camLat, camLon, apiKey, 45);
    if (error) continue;
    const shot = buildFacadeShot({ building, bounds, meta, sectorLabel: label, roadName: 'perimeter', fovOverride, pitchOverride });
    if (seenPanoHeadings.some(p => p.panoId === shot.panoId && headingDeltaDeg(p.heading, shot.heading) < 15)) continue;
    seenPanoHeadings.push({ panoId: shot.panoId, heading: shot.heading });

    const outPath = path.join(outDir, `fallback_${label}_h${shot.heading}_fov${shot.fov}.jpg`);
    const ok = await downloadStaticView({ apiKey, panoId: shot.panoId, heading: shot.heading, pitch: shot.pitch, fov: shot.fov, outPath });
    if (ok) {
      saved.push(outPath);
      console.log(`Saved fallback shot: ${outPath} (size=640x360, ${shot.copyright}, date: ${shot.date}, dist: ${Math.round(shot.distMeters)}m, heading: ${shot.heading}, pitch: ${shot.pitch}, fov: ${shot.fov})`);
    }
  }

  console.log(`Fetched ${saved.length} fallback Street View shots for "${building.name}". Keep or clean with: node scripts/fetch-streetview-ref.mjs --clean`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
