import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo
} from './landmarkUtils.js';

function offsetRing(ring, dist) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = ring[(i - 1 + n) % n];
    const [cx, cz] = ring[i];
    const [nx, nz] = ring[(i + 1) % n];
    const d1x = cx - px;
    const d1z = cz - pz;
    const l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = nx - cx;
    const d2z = nz - cz;
    const l2 = Math.hypot(d2x, d2z) || 1;
    // Outward normals for CCW ring in XZ
    const n1x = d1z / l1;
    const n1z = -d1x / l1;
    const n2x = d2z / l2;
    const n2z = -d2x / l2;
    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const dot = Math.max(0.45, bx * n1x + bz * n1z);
    const scale = dist / dot;
    out.push([cx + bx * scale, cz + bz * scale]);
  }
  return out;
}

/**
 * Horizontal gridded dark-glass awning/louver studio window bay.
 */
function addStudioWindowBay(parts, cx, cz, nx, nz, tx, tz, rotY, yBot, yTop, bayW, {
  hBars = 3,
  vMullions = 2,
  hasAC = false
} = {}) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;

  // Outer dark steel frame + recessed dark glass pane
  parts.addBox('frameDark', bayW, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.026, h - 0.026, 0.04, cx + nx * 0.011, cy, cz + nz * 0.011, 0, rotY, 0);

  // Horizontal steel louver / sash bars
  for (let r = 1; r <= hBars; r++) {
    const ry = yBot + (h * r) / (hBars + 1);
    parts.addBox('frameDark', bayW - 0.016, 0.01, 0.046, cx + nx * 0.014, ry, cz + nz * 0.014, 0, rotY, 0);
  }

  // Vertical mullions
  for (let c = 1; c <= vMullions; c++) {
    const u = ((c / (vMullions + 1)) - 0.5) * (bayW - 0.03);
    parts.addBox(
      'frameDark',
      0.012,
      h - 0.016,
      0.046,
      cx + tx * u + nx * 0.014,
      cy,
      cz + tz * u + nz * 0.014,
      0,
      rotY,
      0
    );
  }

  // Concrete sill ledge
  parts.addBox('concreteTrim', bayW + 0.03, 0.022, 0.056, cx + nx * 0.024, yBot - 0.011, cz + nz * 0.024, 0, rotY, 0);

  if (hasAC) {
    const acU = bayW * 0.22;
    parts.addBox(
      'acUnit',
      0.064,
      0.046,
      0.045,
      cx + tx * acU + nx * 0.026,
      yBot + 0.032,
      cz + tz * acU + nz * 0.026,
      0,
      rotY,
      0
    );
  }
}

/**
 * Tall vertical studio window + ochre/tan service door bay (West facade, 05_w_service_h90.jpg).
 */
function addServiceDoorBay(parts, cx, cz, nx, nz, tx, tz, rotY, floorY, subBotY, doorBucket = 'doorOchre') {
  const doorW = 0.115;
  const doorH = 0.235;
  const cy = floorY + doorH * 0.5;

  // Door frame & leaf
  parts.addBox('frameDark', doorW + 0.024, doorH + 0.018, 0.038, cx + nx * 0.008, cy + 0.006, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox(doorBucket, doorW, doorH, 0.042, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  // Concrete lintel/track bar above door
  parts.addBox('concreteTrim', doorW + 0.06, 0.02, 0.06, cx + nx * 0.024, floorY + doorH + 0.018, cz + nz * 0.024, 0, rotY, 0);

  // Flanking tall vertical gridded windows
  for (const side of [-1, 1]) {
    const wx = cx + tx * (side * 0.125);
    const wz = cz + tz * (side * 0.125);
    addStudioWindowBay(parts, wx, wz, nx, nz, tx, tz, rotY, floorY + 0.06, floorY + 0.295, 0.095, {
      hBars: 4,
      vMullions: 1
    });
  }

  // Grounded concrete threshold step
  const stepX = cx + nx * 0.06;
  const stepZ = cz + nz * 0.06;
  const stepDem = getElevation(stepX, stepZ);
  const stepTop = Math.max(stepDem + 0.02, floorY - 0.015);
  parts.addBox('plinth', 0.26, stepTop - subBotY, 0.11, stepX, (subBotY + stepTop) * 0.5, stepZ, 0, rotY, 0);
}

/**
 * Low concrete curb + rust-brown steel-frame perimeter fence segment grounded to DEM.
 */
function addPerimeterFenceSegment(parts, x1, z1, x2, z2, subBotY) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.15) return;
  const mx = (x1 + x2) * 0.5;
  const mz = (z1 + z2) * 0.5;
  const rotY = -Math.atan2(dz, dx);
  const y1 = getElevation(x1, z1);
  const y2 = getElevation(x2, z2);
  const baseTop = Math.max(y1, y2) + 0.055;

  // Grounded low concrete curb wall
  parts.addBox('plinth', len, baseTop - subBotY, 0.042, mx, (subBotY + baseTop) * 0.5, mz, 0, rotY, 0);

  // Fence posts
  const panels = Math.max(1, Math.round(len / 0.34));
  for (let i = 0; i <= panels; i++) {
    const t = i / panels;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    const py = getElevation(px, pz);
    const postTop = Math.max(baseTop, py + 0.055) + 0.145;
    parts.addBox('fenceRust', 0.02, postTop - baseTop + 0.02, 0.02, px, (baseTop + postTop) * 0.5, pz, 0, rotY, 0);
  }

  // Top & mid horizontal steel rails
  parts.addBox('fenceRust', len, 0.016, 0.016, mx, baseTop + 0.14, mz, 0, rotY, 0);
  parts.addBox('fenceRust', len, 0.012, 0.012, mx, baseTop + 0.072, mz, 0, rotY, 0);
}

/**
 * Bespoke 1:1 low-poly model for College of Fine Arts / Bartlett Hall (way-149993694).
 * Modeled from Street View references (02_ne_emilio_jacinto_street_h246.jpg, 03_e_emilio_jacinto_street_h286.jpg,
 * 05_w_service_h90.jpg) over the exact 5-vertex OSM footprint:
 * - Low-slung 1-story modernist concrete studio wing (wallH = 0.37, ~3.7m) with exposed concrete columns & tie-beam
 * - Horizontal gridded dark-glass awning/louver windows with concrete sills and window AC units
 * - Gently pitched corrugated/weathered-slate roof with overhanging dark soffit & crisp light fascia
 * - Raised clerestory/monitor roof volume with horizontal clerestory glazing & concrete piers (05_w_service_h90.jpg)
 * - West service door & tall studio windows + grounded perimeter fence context along the SE/E edge
 */
export function buildCFA(b) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const wallH = 0.37; // ~3.7m 1-story modernist studio wing
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded concrete plinth & main studio volume on exact 5-vertex OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallConcrete', makeExtrudedRingGeo(outer, holes, floorY, topY));

  // 2. Overhanging eaves + gently pitched corrugated/slate roof along E-W long axis
  const eaveOuter = offsetRing(outer, 0.072);
  const roofInner = offsetRing(outer, 0.045);
  parts.add('eaveDark', makeExtrudedRingGeo(eaveOuter, holes, topY - 0.01, topY + 0.012));
  parts.add('concreteTrim', makeExtrudedRingGeo(eaveOuter, holes, topY + 0.012, topY + 0.042));
  parts.add('roofCorrugated', makeExtrudedRingGeo(roofInner, holes, topY + 0.042, topY + 0.072));

  // Long-axis pitched roof slopes (E-W axis aligned to Edge 1->2)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [px, pz] of outer) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const axisRotY = 0.027; // aligns with ~-1.58 deg E-W edges
  const slopeRise = 0.14;
  const halfSlopeW = spanZ * 0.52;
  const slopeAngle = Math.atan2(slopeRise, halfSlopeW);
  const slopeLen = Math.hypot(halfSlopeW, slopeRise);

  // North & South pitched roof planes
  for (const side of [-1, 1]) {
    parts.addBox(
      'roofCorrugated',
      spanX + 0.04,
      0.028,
      slopeLen,
      cx,
      topY + 0.072 + slopeRise * 0.5,
      cz + side * (halfSlopeW * 0.5),
      side * slopeAngle,
      axisRotY,
      0
    );
  }
  // Ridge cap
  parts.addBox('concreteTrim', spanX + 0.05, 0.024, 0.08, cx, topY + 0.072 + slopeRise + 0.006, cz, 0, axisRotY, 0);

  // 3. Raised Clerestory / Monitor Roof (visible in 05_w_service_h90.jpg)
  const monW = 1.85;
  const monD = 1.02;
  const monCx = cx - 0.14;
  const monCz = cz;
  const monBotY = topY + 0.09;
  const monH = 0.28;
  const monTopY = monBotY + monH;

  // Monitor core wall + exposed concrete corner/bay piers
  parts.addBox('wallConcrete', monW, monH, monD, monCx, monBotY + monH * 0.5, monCz, 0, axisRotY, 0);
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 1]) {
      const px = monCx + sx * (monW * 0.48);
      const pz = monCz + sz * (monD * 0.48);
      parts.addBox('concreteTrim', 0.052, monH + 0.01, 0.052, px, monBotY + monH * 0.5, pz, 0, axisRotY, 0);
    }
  }
  // Horizontal dark-glass clerestory windows on South, North, and West faces of the monitor
  for (const side of [-1, 1]) {
    parts.addBox('frameDark', monW * 0.86, 0.13, 0.025, monCx, monTopY - 0.10, monCz + side * (monD * 0.5 + 0.005), 0, axisRotY, 0);
    parts.addBox('glassDark', monW * 0.84, 0.11, 0.03, monCx, monTopY - 0.10, monCz + side * (monD * 0.5 + 0.008), 0, axisRotY, 0);
  }
  parts.addBox('frameDark', 0.025, 0.13, monD * 0.82, monCx - monW * 0.5 - 0.005, monTopY - 0.10, monCz, 0, axisRotY, 0);
  parts.addBox('glassDark', 0.03, 0.11, monD * 0.80, monCx - monW * 0.5 - 0.008, monTopY - 0.10, monCz, 0, axisRotY, 0);

  // Monitor overhanging white fascia, dark soffit, & corrugated roof cap
  parts.addBox('eaveDark', monW + 0.16, 0.018, monD + 0.16, monCx, monTopY + 0.005, monCz, 0, axisRotY, 0);
  parts.addBox('concreteTrim', monW + 0.17, 0.036, monD + 0.17, monCx, monTopY + 0.03, monCz, 0, axisRotY, 0);
  parts.addBox('roofCorrugated', monW + 0.12, 0.028, monD + 0.12, monCx, monTopY + 0.056, monCz, 0, axisRotY, 0);

  // 4. Facade architectural bays per footprint edge (identified by outward normal)
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;

    const tx = dx / len;
    const tz = dz / len;
    // Outward normal for CCW ring in XZ
    const nx = tz;
    const nz = -tx;
    const rotY = -Math.atan2(dz, dx);

    // Continuous exposed concrete tie-beam / lintel along top of wall
    parts.addBox(
      'concreteTrim',
      len + 0.02,
      0.048,
      0.044,
      (ax + bx) * 0.5 + nx * 0.012,
      topY - 0.024,
      (az + bz) * 0.5 + nz * 0.012,
      0,
      rotY,
      0
    );

    if (len < 0.55) {
      // Short notch edge (Edge 3->4, 0.39 units): corner column only
      parts.addBox('concreteTrim', 0.052, wallH, 0.052, ax + nx * 0.014, floorY + wallH * 0.5, az + nz * 0.014, 0, rotY, 0);
      continue;
    }

    const isWest = nx < -0.7;
    const isEast = nx > 0.7;
    const isSouth = nz > 0.7;

    const bays = isWest ? 5 : isEast ? 4 : 7;
    const baySpan = len / bays;

    // Exposed concrete structural columns at bay boundaries
    for (let k = 0; k <= bays; k++) {
      const t = k / bays;
      const px = ax + dx * t + nx * 0.016;
      const pz = az + dz * t + nz * 0.016;
      parts.addBox('concreteTrim', 0.048, wallH, 0.052, px, floorY + wallH * 0.5, pz, 0, rotY, 0);
    }

    for (let j = 0; j < bays; j++) {
      const t = (j + 0.5) / bays;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const winW = baySpan - 0.075;

      if (isWest && j === 2) {
        // West service entrance bay (05_w_service_h90.jpg)
        addServiceDoorBay(parts, px, pz, nx, nz, tx, tz, rotY, floorY, subBotY);
      } else if (isWest) {
        // Tall vertical gridded studio windows on West facade
        addStudioWindowBay(parts, px, pz, nx, nz, tx, tz, rotY, floorY + 0.06, floorY + 0.295, winW, {
          hBars: 4,
          vMullions: 2
        });
      } else if (isSouth && j === 2) {
        // South service door facing service road
        addServiceDoorBay(parts, px, pz, nx, nz, tx, tz, rotY, floorY, subBotY);
      } else {
        // Horizontal gridded dark-glass awning/louver windows (02_ne_emilio_jacinto_street_h246.jpg)
        addStudioWindowBay(parts, px, pz, nx, nz, tx, tz, rotY, floorY + 0.11, floorY + 0.30, winW, {
          hBars: 3,
          vMullions: 2,
          hasAC: (isSouth && (j === 1 || j === 4)) || (isEast && j === 1)
        });
      }
    }

    // Small utility/breaker box on East facade near SE corner (02_ne_emilio_jacinto_street_h246.jpg)
    if (isEast) {
      const ux = bx - tx * 0.14 + nx * 0.025;
      const uz = bz - tz * 0.14 + nz * 0.025;
      parts.addBox('acUnit', 0.06, 0.08, 0.032, ux, floorY + 0.15, uz, 0, rotY, 0);
    }
  }

  // 5. Perimeter fence context along East & SE corner (02_ne_emilio_jacinto_street_h246.jpg)
  // Kept clear of North neighbor (osm-way-118719657) and South service road (z ~ 19.88)
  addPerimeterFenceSegment(parts, -69.62, 17.55, -69.60, 19.62, subBotY);
  addPerimeterFenceSegment(parts, -69.60, 19.62, -70.65, 19.72, subBotY);

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.9, flatShading: true }),
    wallConcrete: new THREE.MeshStandardMaterial({ color: 0xe4e0d8, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xd5d0c7, roughness: 0.85, flatShading: true }),
    roofCorrugated: new THREE.MeshStandardMaterial({ color: 0x736c63, roughness: 0.88, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.76, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1b2b34, roughness: 0.34, metalness: 0.22, flatShading: true }),
    doorOchre: new THREE.MeshStandardMaterial({ color: 0xb89c6a, roughness: 0.78, flatShading: true }),
    acUnit: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.72, flatShading: true }),
    fenceRust: new THREE.MeshStandardMaterial({ color: 0x7d4536, roughness: 0.78, flatShading: true })
  };

  return parts.buildGroup(b.id || 'cfa', mats);
}
