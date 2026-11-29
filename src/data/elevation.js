import elevData from './upd-elevation.json' with { type: 'json' };

const VERTICAL_SCALE = 0.085; // realistic gentle UP Diliman topography (world units per meter)

export const TERRAIN_BOUNDS = {
  minX: -160,
  maxX: 155,
  minZ: -125,
  maxZ: 130,
  segX: 200,
  segZ: 160
};

const { cols, rows, minX, maxX, minZ, maxZ, baseMeters, minMeters, maxMeters, values } = elevData;
const spanX = maxX - minX;
const spanZ = maxZ - minZ;

function sampleRawElevation(x, z) {
  const u = Math.max(0, Math.min(1, (x - minX) / spanX)) * (cols - 1);
  const v = Math.max(0, Math.min(1, (z - minZ) / spanZ)) * (rows - 1);

  const c0 = Math.floor(u);
  const r0 = Math.floor(v);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);

  const tx = u - c0;
  const tz = v - r0;

  const h00 = values[r0 * cols + c0];
  const h10 = values[r0 * cols + c1];
  const h01 = values[r1 * cols + c0];
  const h11 = values[r1 * cols + c1];

  const h0 = h00 + (h10 - h00) * tx;
  const h1 = h01 + (h11 - h01) * tx;
  let y = (h0 + (h1 - h0) * tz - baseMeters) * VERTICAL_SCALE;

  // Sculpt UP Sunken Garden flat-bottomed steep-rimmed bowl (center ~ 40.45, -11.32)
  const sgNorm = Math.hypot((x - 40.45) / 8.3, (z + 11.32) / 11.3);
  if (sgNorm < 1) {
    const t = Math.max(0, (sgNorm - 0.62) / 0.38);
    y -= 0.85 * 0.5 * (1 + Math.cos(Math.PI * t));
  }

  // Sculpt UP Lagoon depression (center ~ -11.63, -10.09)
  const lgNorm = Math.hypot((x + 11.63) / 7.2, (z + 10.09) / 2.3);
  if (lgNorm < 1) {
    const t = Math.max(0, (lgNorm - 0.35) / 0.65);
    y -= 0.42 * 0.5 * (1 + Math.cos(Math.PI * t));
  }

  return y;
}

const tWidth = TERRAIN_BOUNDS.maxX - TERRAIN_BOUNDS.minX;
const tDepth = TERRAIN_BOUNDS.maxZ - TERRAIN_BOUNDS.minZ;
const gridCols = TERRAIN_BOUNDS.segX + 1;
const dxGrid = tWidth / TERRAIN_BOUNDS.segX;
const dzGrid = tDepth / TERRAIN_BOUNDS.segZ;

export const TERRAIN_HEIGHTS = new Float32Array(gridCols * (TERRAIN_BOUNDS.segZ + 1));
for (let iz = 0; iz <= TERRAIN_BOUNDS.segZ; iz++) {
  const vz = TERRAIN_BOUNDS.minZ + iz * dzGrid;
  for (let ix = 0; ix <= TERRAIN_BOUNDS.segX; ix++) {
    const vx = TERRAIN_BOUNDS.minX + ix * dxGrid;
    TERRAIN_HEIGHTS[iz * gridCols + ix] = sampleRawElevation(vx, vz);
  }
}

/**
 * Returns exact world Y on TerrainBuilder's rendered PlaneGeometry triangle mesh
 * using Three.js's exact quad diagonal split ([0,2,1] / [2,3,1] -> fx + fz <= 1).
 */
export function getElevation(x, z) {
  const gx = ((x - TERRAIN_BOUNDS.minX) / tWidth) * TERRAIN_BOUNDS.segX;
  const gz = ((z - TERRAIN_BOUNDS.minZ) / tDepth) * TERRAIN_BOUNDS.segZ;

  const ix = Math.max(0, Math.min(TERRAIN_BOUNDS.segX - 1, Math.floor(gx)));
  const iz = Math.max(0, Math.min(TERRAIN_BOUNDS.segZ - 1, Math.floor(gz)));
  const fx = Math.max(0, Math.min(1, gx - ix));
  const fz = Math.max(0, Math.min(1, gz - iz));

  const i00 = iz * gridCols + ix;
  const h00 = TERRAIN_HEIGHTS[i00];
  const h10 = TERRAIN_HEIGHTS[i00 + 1];
  const h01 = TERRAIN_HEIGHTS[i00 + gridCols];
  const h11 = TERRAIN_HEIGHTS[i00 + gridCols + 1];

  if (fx + fz <= 1) {
    return h00 + fx * (h10 - h00) + fz * (h01 - h00);
  }
  return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

export const ELEVATION_STATS = {
  minMeters,
  maxMeters,
  baseMeters,
  minY: (minMeters - baseMeters) * VERTICAL_SCALE - 0.95,
  maxY: (maxMeters - baseMeters) * VERTICAL_SCALE
};
