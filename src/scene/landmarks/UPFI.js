import * as THREE from 'three';
import { getElevation } from '../../data/elevation.js';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  FoliageCollector,
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeBrickTexture,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

function addRecessedWindowBand(parts, cx, cz, nx, nz, rotY, yBot, yTop, width, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', width, h, 0.036, cx + nx * 0.008, cy, cz + nz * 0.008, 0, rotY, 0);
  parts.addBox('glassDark', Math.max(0.06, width - 0.03), Math.max(0.05, h - 0.03), 0.04, cx + nx * 0.012, cy, cz + nz * 0.012, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (width - 0.03);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.018, h - 0.015, 0.048, cx + nx * 0.016 + tx, cy, cz + nz * 0.016 + tz, 0, rotY, 0);
  }
  parts.addBox('concreteCream', width + 0.032, 0.022, 0.056, cx + nx * 0.022, yBot - 0.01, cz + nz * 0.022, 0, rotY, 0);
  parts.addBox('concreteCream', width + 0.04, 0.024, 0.066, cx + nx * 0.026, yTop + 0.01, cz + nz * 0.026, 0, rotY, 0);
}

/**
 * 1:1 low-poly model of UP Film Institute / Cine Adarna (osm-way-149993740).
 * - Preserves exact 8-vertex T-shaped OSM outer footprint
 * - Stepped red-brick massing: 2-story North lobby wing, taller South theater block, & central flytower
 * - North main entrance: wide brutalist dark-concrete canopy ("UPFI FILM CENTER"), brick piers,
 *   wide stepped concrete stairs with handrail, & stepped red-brick planter retaining walls
 * - South facade (Osmeña Ave): 4 full-height brick piers, 2-story dark glass curtain bays, & white center portal
 */
export function buildUPFI(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.03;
  const lobbyH = 0.56;
  const theaterH = 0.76;
  const flytowerTopY = floorY + 1.08;

  const parts = new PartCollector({ uvBuckets: { brickRed: 0.9 } });
  const foliage = new FoliageCollector(14999);

  // 1. Grounded plinth & exact 2D OSM footprint base shell
  parts.add('plinth', makeExtrudedRingGeo(outer, holes, subBotY, floorY));
  parts.add('brickRed', makeExtrudedRingGeo(outer, holes, floorY, floorY + lobbyH));

  // North lobby wing roof cap
  const lobbyRoofY = floorY + lobbyH;
  parts.addBox('eaveDark', 1.72, 0.024, 2.42, -15.89, lobbyRoofY + 0.01, -34.47, 0, 0.008, 0);
  parts.addBox('canopyDark', 1.76, 0.04, 2.46, -15.89, lobbyRoofY + 0.04, -34.47, 0, 0.008, 0);

  // 2. Taller 2-story South theater block (inside Southern rectangle of OSM footprint)
  const thCx = -15.945;
  const thCz = -30.635;
  const thW = 2.57;
  const thD = 5.31;
  const thRotY = 0.009;
  const thTopY = floorY + theaterH;
  parts.addBox('brickRed', thW, theaterH - lobbyH + 0.04, thD, thCx, floorY + (lobbyH + theaterH) * 0.5 - 0.01, thCz, 0, thRotY, 0);
  parts.addBox('eaveDark', thW + 0.14, 0.028, thD + 0.14, thCx, thTopY + 0.01, thCz, 0, thRotY, 0);
  parts.addBox('canopyDark', thW + 0.18, 0.048, thD + 0.18, thCx, thTopY + 0.048, thCz, 0, thRotY, 0);

  // 3. Central auditorium flytower / clerestory mass
  const ftW = 1.66;
  const ftD = 3.25;
  const ftCz = -30.72;
  const ftH = flytowerTopY - thTopY;
  parts.addBox('brickRed', ftW, ftH, ftD, thCx, thTopY + ftH * 0.5, ftCz, 0, thRotY, 0);
  parts.addBox('canopyDark', ftW + 0.08, 0.045, ftD + 0.08, thCx, flytowerTopY + 0.02, ftCz, 0, thRotY, 0);
  parts.addBox('eaveDark', ftW - 0.14, 0.035, ftD - 0.18, thCx, flytowerTopY + 0.058, ftCz, 0, thRotY, 0);
  // Subtle rooftop mechanical louver box
  parts.addBox('metalDark', 0.48, 0.065, 0.62, thCx + 0.18, flytowerTopY + 0.075, ftCz + 0.45, 0, thRotY, 0);

  // 4. North Main Entrance Canopy, Steps, & Retaining Planter Walls (Edge 1, z ~ -35.65)
  const nCx = -15.885;
  const nCz = -35.645;
  const nRotY = -0.0063;
  const canopyBotY = floorY + 0.29;
  const canopyH = 0.14;
  const canopyW = 2.48;
  const canopyD = 0.86;
  const canopyZ = nCz - 0.34;

  // Brutalist dark-concrete overhanging canopy slab & soffit
  parts.addBox('eaveDark', canopyW - 0.06, 0.025, canopyD - 0.06, nCx, canopyBotY + 0.01, canopyZ, 0, nRotY, 0);
  parts.addBox('canopyDark', canopyW, canopyH, canopyD, nCx, canopyBotY + canopyH * 0.5 + 0.01, canopyZ, 0, nRotY, 0);
  parts.addBox('metalDark', canopyW + 0.02, 0.022, canopyD + 0.02, nCx, canopyBotY + canopyH + 0.02, canopyZ, 0, nRotY, 0);
  // Two small angled sign light brackets above canopy
  for (const lx of [-0.52, 0.52]) {
    parts.addBox('metalDark', 0.025, 0.055, 0.09, nCx + lx, canopyBotY + canopyH + 0.045, canopyZ - canopyD * 0.42, 0.35, nRotY, 0);
  }

  // 4 square red-brick canopy columns
  for (const px of [-0.98, -0.34, 0.34, 0.98]) {
    parts.addGroundedBox('brickRed', 0.11, subBotY, canopyBotY + 0.02, 0.11, nCx + px, nCz - 0.52, nRotY);
  }

  // Recessed North lobby glass doors, poster boards, & low brick planter under canopy
  parts.addBox('frameDark', 1.18, 0.25, 0.05, nCx, floorY + 0.14, nCz - 0.01, 0, nRotY, 0);
  parts.addBox('glassDark', 1.12, 0.22, 0.056, nCx, floorY + 0.14, nCz - 0.015, 0, nRotY, 0);
  for (const mx of [-0.36, 0, 0.36]) {
    parts.addBox('frameDark', 0.018, 0.23, 0.064, nCx + mx, floorY + 0.14, nCz - 0.018, 0, nRotY, 0);
  }
  // Center brick planter box & 2 vertical poster display boards
  parts.addGroundedBox('brickRed', 0.72, subBotY, floorY + 0.08, 0.16, nCx, nCz - 0.18, nRotY);
  foliage.addHedgeLine(nCx - 0.32, nCz - 0.18, nCx + 0.32, nCz - 0.18, floorY + 0.08, 0.065, 0.08);
  for (const bx of [-0.46, 0.46]) {
    parts.addBox('frameDark', 0.11, 0.21, 0.03, nCx + bx, floorY + 0.13, nCz - 0.22, 0, nRotY, 0);
    parts.addBox('posterAccent', 0.085, 0.16, 0.034, nCx + bx, floorY + 0.135, nCz - 0.225, 0, nRotY, 0);
  }

  // Wide North concrete landing & 4 stepped risers grounded to North apron DEM
  const apronDemY = getElevation(nCx, nCz - 0.88);
  parts.addGroundedBox('plinth', 2.15, subBotY, floorY + 0.02, 0.48, nCx, nCz - 0.26, nRotY);
  for (let s = 0; s < 4; s++) {
    const stepTop = floorY - s * ((floorY - apronDemY + 0.01) / 4);
    const stepZ = nCz - 0.54 - s * 0.095;
    parts.addGroundedBox('plinth', 2.08, subBotY, stepTop, 0.11, nCx, stepZ, nRotY);
  }
  // Right-side (West) black metal stair handrail
  parts.addBox('metalDark', 0.016, 0.075, 0.42, nCx - 0.96, floorY + 0.04, nCz - 0.68, -0.22, nRotY, 0);

  // Stepped red-brick retaining planter walls flanking both sides of the North entrance
  for (const side of [-1, 1]) {
    const wx = nCx + side * 1.38;
    parts.addGroundedBox('brickRed', 0.68, subBotY, floorY + 0.12, 0.22, wx, nCz - 0.32, nRotY);
    parts.addGroundedBox('brickRed', 0.52, subBotY, floorY + 0.07, 0.36, wx + side * 0.12, nCz - 0.62, nRotY);
    foliage.addHedgeLine(wx - 0.26, nCz - 0.32, wx + 0.26, nCz - 0.32, floorY + 0.12, 0.08, 0.10);
  }

  // 5. Perimeter Facades: South Glazed Curtain Bays + Portal, East & West Pilasters & Ribbon Windows
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len, nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;

    if (len > 2.2 && nz > 0.8) {
      // South facade facing Osmeña Ave: 4 tall brick piers, 2 side curtain-wall bays, & white center portal
      const pierOffsets = [-0.47, -0.17, 0.17, 0.47];
      for (const tOff of pierOffsets) {
        const px = midX + (dx / len) * (len * tOff) + nx * 0.03;
        const pz = midZ + (dz / len) * (len * tOff) + nz * 0.03;
        parts.addGroundedBox('brickRed', 0.16, floorY - 0.02, thTopY + 0.02, 0.12, px, pz, rotY);
      }

      // Left & Right 2-story dark glass curtain wall bays
      for (const sideOff of [-0.32, 0.32]) {
        const bxPos = midX + (dx / len) * (len * sideOff);
        const bzPos = midZ + (dz / len) * (len * sideOff);
        addRecessedWindowBand(parts, bxPos, bzPos, nx, nz, rotY, floorY + 0.08, floorY + 0.64, 0.58, 2);
      }

      // Center white/cream projecting entrance portal & canopy
      parts.addBox('concreteCream', 0.72, 0.40, 0.16, midX + nx * 0.06, floorY + 0.21, midZ + nz * 0.06, 0, rotY, 0);
      parts.addBox('frameDark', 0.54, 0.26, 0.17, midX + nx * 0.07, floorY + 0.14, midZ + nz * 0.07, 0, rotY, 0);
      parts.addBox('glassDark', 0.48, 0.23, 0.18, midX + nx * 0.075, floorY + 0.14, midZ + nz * 0.075, 0, rotY, 0);
      // Grounded South apron landing
      const sDemY = getElevation(midX, midZ + 0.35);
      parts.addGroundedBox('plinth', 1.05, Math.min(subBotY, sDemY - 0.25), floorY + 0.01, 0.42, midX + nx * 0.21, midZ + nz * 0.21, rotY);
    } else if (len > 4.5 && Math.abs(nx) > 0.8) {
      // East (Edge 4) & West (Edge 6) theater side walls: 5 bays with brick pilasters & upper ribbon windows
      const bays = 5;
      for (let bIdx = 0; bIdx <= bays; bIdx++) {
        const t = 0.04 + (bIdx / bays) * 0.92;
        const px = ax + dx * t + nx * 0.025;
        const pz = az + dz * t + nz * 0.025;
        parts.addGroundedBox('brickRed', 0.14, floorY, thTopY + 0.02, 0.08, px, pz, rotY);
      }
      for (let bIdx = 0; bIdx < bays; bIdx++) {
        const t = (bIdx + 0.5) / bays;
        const wx = ax + dx * t;
        const wz = az + dz * t;
        addRecessedWindowBand(parts, wx, wz, nx, nz, rotY, floorY + 0.48, floorY + 0.65, 0.62, 2);
      }
    } else if (len > 1.8 && Math.abs(nx) > 0.8 && midZ < -33.2) {
      // East & West walls of North lobby wing
      for (const t of [0.28, 0.72]) {
        addRecessedWindowBand(parts, ax + dx * t, az + dz * t, nx, nz, rotY, floorY + 0.32, floorY + 0.48, 0.56, 2);
      }
    }
  }

  const brickTex = makeBrickTexture();
  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8d887f, roughness: 0.9, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({
      color: 0xb6523b,
      map: brickTex.map || null,
      bumpMap: brickTex.bumpMap || null,
      bumpScale: 0.015,
      roughness: 0.88,
      flatShading: true
    }),
    canopyDark: new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.92, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.9, flatShading: true }),
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.84, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1b303d, roughness: 0.35, metalness: 0.22, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.68, metalness: 0.25, flatShading: true }),
    posterAccent: new THREE.MeshStandardMaterial({ color: 0x9b3330, roughness: 0.75, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'upfi', mats);

  const shrubMesh = foliage.buildMesh();
  if (shrubMesh) group.add(shrubMesh);

  // 6. Crisp Facade Signage
  const northSign = makeFacadeSign('UPFI  FILM CENTER', 1.62, 0.105, {
    color: '#e8cb70',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    fontWeight: '700',
    fontScale: 0.92
  });
  if (northSign) {
    northSign.position.set(nCx, canopyBotY + canopyH * 0.54, canopyZ - canopyD * 0.5 - 0.008);
    northSign.rotation.y = Math.PI + nRotY;
    group.add(northSign);
  }

  const southSign = makeFacadeSign('FILM CENTER', 0.64, 0.055, {
    color: '#2a2e33',
    fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif',
    fontWeight: '700',
    fontScale: 0.9
  });
  if (southSign) {
    southSign.position.set(-15.97, floorY + 0.36, -27.84);
    southSign.rotation.y = 0.008;
    group.add(southSign);
  }

  optimizeStaticGroup(group);
  return group;
}
