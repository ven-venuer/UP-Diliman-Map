import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo
} from './landmarkUtils.js';

function addRibbonBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, width, mullions = 4) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', width, h, 0.04, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', width - 0.036, h - 0.036, 0.046, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  const tx = -nz;
  const tz = nx;
  for (let i = 1; i < mullions; i++) {
    const off = ((i / mullions) - 0.5) * (width - 0.04);
    parts.addBox('frameDark', 0.02, h - 0.02, 0.052, cx + tx * off + nx * 0.016, cy, cz + tz * off + nz * 0.016, 0, rotY, 0);
  }
  parts.addBox('concreteTrim', width + 0.05, 0.024, 0.075, cx + nx * 0.032, yTop + 0.012, cz + nz * 0.032, 0, rotY, 0);
}

function addShutterBay(parts, cx, cz, nx, nz, rotY, floorY, width = 0.42, height = 0.28) {
  const cy = floorY + height * 0.5;
  parts.addBox('frameDark', width + 0.03, height + 0.02, 0.04, cx + nx * 0.008, cy + 0.005, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('shutterGrey', width, height, 0.045, cx + nx * 0.014, cy, cz + nz * 0.014, 0, rotY, 0);
  for (let r = 1; r <= 3; r++) {
    const sy = floorY + (height * r) / 4;
    parts.addBox('frameDark', width - 0.02, 0.01, 0.052, cx + nx * 0.018, sy, cz + nz * 0.018, 0, rotY, 0);
  }
}

function makeBarrelVaultGeo(spanZ, lengthX, archH, thickness = 0.06, segs = 12) {
  const halfSpan = spanZ * 0.5;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = Math.PI * (1 - t); // PI -> 0 (left to right)
    const x = Math.cos(angle) * halfSpan;
    const y = Math.sin(angle) * archH;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const angle = Math.PI * (1 - t);
    const x = Math.cos(angle) * Math.max(0.1, halfSpan - thickness);
    const y = Math.sin(angle) * Math.max(0.1, archH - thickness);
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: lengthX, bevelEnabled: false });
  geo.translate(0, 0, -lengthX * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function makeArchGableGeo(spanZ, thicknessX, archH, segs = 12) {
  const halfSpan = spanZ * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, 0);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = Math.PI * (1 - t);
    shape.lineTo(Math.cos(angle) * halfSpan, Math.sin(angle) * archH);
  }
  shape.lineTo(halfSpan, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thicknessX, bevelEnabled: false });
  geo.translate(0, 0, -thicknessX * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Bespoke 1:1 low-poly model of UP Gymnasium / CHK Building (osm-way-48348599).
 * Modeled from Street View references along Emilio Jacinto St., Commonwealth Ave., and the NE service lot:
 * - Exact 17-vertex OSM footprint plinth & lower concrete podium grounded to DEM
 * - Iconic East-West green corrugated barrel-vaulted gymnasium roof with arched cream gables
 * - Rooftop monitor / ridge ventilator running along the crown of the vault
 * - Multi-pane clerestory window grids in both East & West arched gable walls
 * - Open 2-tier East colonnade / portico gallery facing Emilio Jacinto St.
 * - South clerestory ribbon windows with green eave canopy & North rolling-shutter service bays
 */
export function buildCHKGym(building, _textures) {
  const outer = cleanRingCCW(building.outer || []);
  const holes = (building.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.04;
  const podiumH = 0.56; // ~5.6m perimeter aisles & colonnade fascia height
  const podiumTopY = floorY + podiumH;

  const parts = new PartCollector();

  // 1. Grounded concrete plinth & base deck on exact 2D OSM footprint
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, floorY + 0.05));

  // Main enclosed lower podium (recess East colonnade wing x > -57.64 so colonnade stays open)
  const enclosedOuter = outer.map(([x, z]) => (x > -57.5 ? [-57.64, z] : [x, z]));
  parts.add('wallCream', makeExtrudedRingGeo(enclosedOuter, holes, floorY + 0.05, podiumTopY - 0.08));

  // Continuous overhanging flat roof/fascia slab across exact OSM footprint
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, podiumTopY - 0.08, podiumTopY));
  parts.add('roofGreen', makeExtrudedRingGeo(outer, holes, podiumTopY, podiumTopY + 0.035));

  // 2. Main East-West Barrel-Vaulted Gymnasium Hall
  const hallCx = -61.44;
  const hallCz = -58.72;
  const hallLenX = 7.52;
  const hallSpanZ = 5.10;
  const archH = 0.72; // Vault crown at floorY + 0.56 + 0.72 = floorY + 1.28 (~12.8m)
  const hallRotY = 0.019; // ~1.1 deg alignment with OSM north/south edges

  const vaultGeo = makeBarrelVaultGeo(hallSpanZ, hallLenX + 0.16, archH, 0.065, 12);
  vaultGeo.rotateY(hallRotY);
  vaultGeo.translate(hallCx, podiumTopY - 0.02, hallCz);
  parts.add('roofGreen', vaultGeo);

  // Inner dark soffit under the barrel vault overhangs at East & West gables
  const soffitGeo = makeBarrelVaultGeo(hallSpanZ - 0.08, hallLenX + 0.12, archH - 0.05, 0.03, 12);
  soffitGeo.rotateY(hallRotY);
  soffitGeo.translate(hallCx, podiumTopY - 0.02, hallCz);
  parts.add('eaveDark', soffitGeo);

  // Cream arched gable end walls at East & West
  const cosR = Math.cos(hallRotY);
  const sinR = Math.sin(hallRotY);
  for (const side of [-1, 1]) {
    const gx = hallCx + cosR * (side * (hallLenX * 0.5 - 0.06));
    const gz = hallCz - sinR * (side * (hallLenX * 0.5 - 0.06));
    const gableGeo = makeArchGableGeo(hallSpanZ - 0.10, 0.14, archH - 0.05, 12);
    gableGeo.rotateY(hallRotY);
    gableGeo.translate(gx, podiumTopY - 0.02, gz);
    parts.add('wallCream', gableGeo);

    // Gable clerestory window grid (upper 2 rows + lower side window)
    const faceX = hallCx + cosR * (side * (hallLenX * 0.5 + 0.01));
    const faceZ = hallCz - sinR * (side * (hallLenX * 0.5 + 0.01));
    const nx = side * cosR;
    const nz = -side * sinR;
    const winRotY = Math.atan2(nx, nz);
    addRibbonBay(parts, faceX, faceZ, nx, nz, winRotY, podiumTopY + 0.36, podiumTopY + 0.52, 1.85, 6);
    addRibbonBay(parts, faceX, faceZ, nx, nz, winRotY, podiumTopY + 0.18, podiumTopY + 0.32, 2.55, 8);
  }

  // Rooftop monitor / ridge ventilator running along the crown of the barrel vault
  const monitorY = podiumTopY - 0.02 + archH;
  parts.addBox('louverDark', hallLenX * 0.84, 0.11, 0.56, hallCx, monitorY + 0.04, hallCz, 0, hallRotY, 0);
  parts.addBox('roofGreen', hallLenX * 0.87, 0.035, 0.68, hallCx, monitorY + 0.11, hallCz, 0, hallRotY, 0);

  // 3. Open 2-Tier East Colonnade / Portico Gallery (x: -57.64..-56.78, z: -60.35..-56.25)
  const colZ0 = -60.26;
  const colZ1 = -56.34;
  const colX = -56.86;
  const midColZ = (colZ0 + colZ1) * 0.5;
  const colSpanZ = colZ1 - colZ0;

  // Recessed dark interior wall behind colonnade
  parts.addBox('interiorDark', 0.04, podiumH - 0.10, colSpanZ, -57.63, floorY + (podiumH - 0.05) * 0.5, midColZ, 0, hallRotY, 0);
  // 2nd-level mezzanine balcony slab + dark balustrade
  const balcY = floorY + 0.27;
  parts.addBox('wallCream', 0.78, 0.045, colSpanZ, -57.24, balcY, midColZ, 0, hallRotY, 0);
  parts.addBox('frameDark', 0.025, 0.08, colSpanZ - 0.06, -56.88, balcY + 0.06, midColZ, 0, hallRotY, 0);

  // 7 square white concrete columns along East colonnade edge
  const colCount = 7;
  for (let i = 0; i < colCount; i++) {
    const t = i / (colCount - 1);
    const pz = colZ0 + (colZ1 - colZ0) * t;
    const colDem = getElevation(colX, pz);
    const bot = Math.min(floorY, colDem - 0.02);
    const h = podiumTopY - 0.06 - bot;
    parts.addBox('wallCream', 0.085, h, 0.085, colX, bot + h * 0.5, pz, 0, hallRotY, 0);
  }

  // 4. Perimeter Facade Details (South, West, North)
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.75) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;

    if (nz > 0.7 && len > 3.0) {
      // Main South facade (facing Emilio Jacinto St.): horizontal clerestory ribbon + green eave canopy
      addRibbonBay(parts, mx, mz, nx, nz, rotY, floorY + 0.30, floorY + 0.45, len * 0.88, 12);
      parts.addBox('roofGreen', len * 0.94, 0.032, 0.24, mx + nx * 0.12, floorY + 0.48, mz + nz * 0.12, 0.08, rotY, 0);
      parts.addBox('eaveDark', len * 0.92, 0.018, 0.20, mx + nx * 0.10, floorY + 0.46, mz + nz * 0.10, 0.08, rotY, 0);
    } else if (nz < -0.7 && len > 3.0) {
      // North service facade: 5 rolling steel shutter bays + sloped green metal awning
      const bays = 5;
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) / bays;
        addShutterBay(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.04, 0.62, 0.28);
      }
      parts.addBox('roofGreen', len * 0.94, 0.035, 0.32, mx + nx * 0.15, floorY + 0.39, mz + nz * 0.15, 0.14, rotY, 0);
    } else if (nx < -0.7 && len > 1.8) {
      // West-projecting bay (facing Commonwealth Ave.): ribbon windows + green eave trim
      addRibbonBay(parts, mx, mz, nx, nz, rotY, floorY + 0.28, floorY + 0.44, len * 0.82, 6);
      parts.addBox('roofGreen', len * 0.92, 0.03, 0.18, mx + nx * 0.09, floorY + 0.48, mz + nz * 0.09, 0.08, rotY, 0);
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8a857b, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xeae5db, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xd9d3c7, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x2b6240, roughness: 0.78, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x1f2524, roughness: 0.9, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.92, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x22282d, roughness: 0.78, flatShading: true }),
    louverDark: new THREE.MeshStandardMaterial({ color: 0x26312d, roughness: 0.85, flatShading: true }),
    shutterGrey: new THREE.MeshStandardMaterial({ color: 0x7b8187, roughness: 0.72, metalness: 0.25, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1c2f3b, roughness: 0.35, metalness: 0.2, flatShading: true })
  };

  const group = parts.buildGroup(building.id || 'chk-gym', mats);
  optimizeStaticGroup(group);
  return group;
}
