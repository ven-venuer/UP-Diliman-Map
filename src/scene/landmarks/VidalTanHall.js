import * as THREE from 'three';
import { optimizeStaticGroup } from '../SceneOptimizer.js';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  makeFacadeSign
} from './landmarkUtils.js';

function addRibbonBay(parts, cx, cz, nx, nz, rotY, yBot, yTop, bayW, mullions = 2) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  parts.addBox('frameDark', bayW, h, 0.032, cx + nx * 0.006, cy, cz + nz * 0.006, 0, rotY, 0);
  parts.addBox('glassDark', bayW - 0.024, h - 0.024, 0.036, cx + nx * 0.01, cy, cz + nz * 0.01, 0, rotY, 0);
  for (let m = 1; m <= mullions; m++) {
    const off = (m / (mullions + 1) - 0.5) * (bayW - 0.024);
    const tx = Math.cos(rotY) * off;
    const tz = -Math.sin(rotY) * off;
    parts.addBox('frameDark', 0.014, h - 0.018, 0.042, cx + nx * 0.012 + tx, cy, cz + nz * 0.012 + tz, 0, rotY, 0);
  }
}

function addSlopedAwning(parts, midX, midZ, nx, nz, rotY, y, len, depth = 0.11) {
  const out = depth * 0.52;
  const cx = midX + nx * out;
  const cz = midZ + nz * out;
  // Dark underside shadow strip + sloped dark-green metal awning
  parts.addBox('eaveDark', len + 0.02, 0.012, depth * 0.92, cx, y - 0.01, cz, 0, rotY, 0);
  const g = new THREE.BoxGeometry(len + 0.03, 0.018, depth);
  g.rotateX(0.26);
  g.rotateY(rotY);
  g.translate(cx, y + 0.004, cz);
  parts.add('awningGreen', g);
}

/**
 * 1:1 low-poly model of Vidal A. Tan Hall (osm-rel-7319915).
 * - Preserves exact 12-vertex OSM outer footprint + central courtyard hole
 * - 3-story cream concrete academic wings (~10.2m) with dark-green 1F wall panels,
 *   vertical cream pilasters, recessed ribbon windows, and 3 tiers of sloped dark-green awnings
 * - Recessed NE main entrance lobby with projecting dark-green canopy & "VIDAL A. TAN HALL" signage
 * - East Velasquez St. facade with 3-story vertical dark-green louvered stairwell bay
 */
export function buildVidalTanHall(b, _textures) {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const { minY, maxY } = getFootprintElevationRange(outer);
  const subBotY = minY - 0.65;
  const floorY = maxY + 0.02;
  const stories = 3;
  const storeyH = 0.34;
  const wallH = stories * storeyH; // 1.02 units (~10.2m)
  const topY = floorY + wallH;

  const parts = new PartCollector();

  // 1. Grounded plinth, courtyard slab, main 3-story cream core, and parapet roof
  parts.add('plinth', makeExtrudedRingGeo(outer, [], subBotY, floorY));
  parts.add('wallCream', makeExtrudedRingGeo(outer, holes, floorY, topY));
  parts.add('concreteTrim', makeExtrudedRingGeo(outer, holes, topY, topY + 0.045));
  parts.add('roofSlate', makeExtrudedRingGeo(outer, holes, topY + 0.045, topY + 0.075));

  // 2. Perimeter facades along exact OSM edges
  let entranceEdge = null;

  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.3) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Identify recessed North main entrance edge (Edge 10: mid ~ [-1.57, 20.545], nz < -0.8, len ~ 1.24)
    if (nz < -0.8 && len > 0.9 && len < 1.8 && midX > -2.5) {
      entranceEdge = { ax, az, bx, bz, dx, dz, len, nx, nz, rotY, midX, midZ };
      continue;
    }

    // Main 3-story academic facades (North wing Edge 8, South wing Edge 2, West Edge 5 & 7, East Edge 11)
    const isMajorWing = len >= 1.0;
    const isEastStairWall = nx > 0.8 && len > 1.8;

    if (isEastStairWall) {
      // East facade facing Velasquez St: 3-story vertical dark-green louvered stairwell shaft + side entry canopy
      parts.addBox('awningGreen', 0.34, wallH - 0.04, 0.045, midX + nx * 0.015, floorY + wallH * 0.5, midZ + nz * 0.015, 0, rotY, 0);
      for (let l = 0; l < 14; l++) {
        const ly = floorY + 0.08 + l * 0.068;
        parts.addBox('frameDark', 0.28, 0.016, 0.056, midX + nx * 0.02, ly, midZ + nz * 0.02, 0, rotY, 0);
      }
      // Small side entry canopy on East wall
      const sideT = 0.24;
      const sx = ax + dx * sideT;
      const sz = az + dz * sideT;
      addSlopedAwning(parts, sx, sz, nx, nz, rotY, floorY + 0.31, 0.48, 0.14);
      addRibbonBay(parts, sx, sz, nx, nz, rotY, floorY + 0.02, floorY + 0.26, 0.28, 1);
      continue;
    }

    if (!isMajorWing) continue;

    // Bay layout: ~0.42 units (4.2m) per structural bay
    const bays = Math.max(2, Math.round(len / 0.42));
    const step = len / bays;

    // 3 tiers of continuous sloped dark-green metal awnings
    for (let fl = 1; fl <= stories; fl++) {
      addSlopedAwning(parts, midX, midZ, nx, nz, rotY, floorY + fl * storeyH - 0.01, len, fl === stories ? 0.12 : 0.105);
    }

    // Vertical cream pilasters at bay boundaries
    for (let p = 0; p <= bays; p++) {
      const t = p / bays;
      const px = ax + dx * t + nx * 0.02;
      const pz = az + dz * t + nz * 0.02;
      parts.addBox('concreteTrim', 0.048, wallH + 0.02, 0.046, px, floorY + wallH * 0.5, pz, 0, rotY, 0);
    }

    // Window bays & 1F dark-green lower wall panels
    const bayW = Math.max(0.22, step - 0.06);
    for (let j = 0; j < bays; j++) {
      const t = (j + 0.5) / bays;
      const bxj = ax + dx * t;
      const bzj = az + dz * t;

      // 1F: Dark-green lower wall panel + upper ribbon window
      parts.addBox('panelGreen', bayW, 0.17, 0.024, bxj + nx * 0.01, floorY + 0.095, bzj + nz * 0.01, 0, rotY, 0);
      addRibbonBay(parts, bxj, bzj, nx, nz, rotY, floorY + 0.19, floorY + 0.30, bayW, 2);

      // 2F & 3F: Cream spandrel + recessed ribbon windows
      for (let fl = 1; fl < stories; fl++) {
        const sy = floorY + fl * storeyH;
        parts.addBox('concreteTrim', bayW + 0.01, 0.032, 0.028, bxj + nx * 0.012, sy + 0.155, bzj + nz * 0.012, 0, rotY, 0);
        addRibbonBay(parts, bxj, bzj, nx, nz, rotY, sy + 0.17, sy + 0.30, bayW, 2);
      }
    }
  }

  // 3. Recessed North Main Entrance Lobby & Canopy ("VIDAL A. TAN HALL")
  if (entranceEdge) {
    const { nx, nz, rotY, midX, midZ, len } = entranceEdge;
    const canopyW = len - 0.06;
    const canopyD = 0.42;
    const canopyY = floorY + 0.34;
    const cCx = midX + nx * (canopyD * 0.5);
    const cCz = midZ + nz * (canopyD * 0.5);

    // Grounded entrance terrace & wide approach steps
    parts.addGroundedBox('plinth', canopyW + 0.08, subBotY, floorY - 0.01, canopyD + 0.12, cCx, cCz, rotY);
    parts.addGroundedBox('plinth', canopyW * 0.72, subBotY, floorY - 0.04, 0.14, midX + nx * (canopyD + 0.12), midZ + nz * (canopyD + 0.12), rotY);

    // Recessed glass entrance doors & framing piers
    addRibbonBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.01, floorY + 0.29, canopyW * 0.74, 4);
    parts.addBox('concreteTrim', 0.07, 0.34, 0.06, midX - Math.cos(rotY) * (canopyW * 0.43) + nx * 0.02, floorY + 0.17, midZ + Math.sin(rotY) * (canopyW * 0.43) + nz * 0.02, 0, rotY, 0);
    parts.addBox('concreteTrim', 0.07, 0.34, 0.06, midX + Math.cos(rotY) * (canopyW * 0.43) + nx * 0.02, floorY + 0.17, midZ - Math.sin(rotY) * (canopyW * 0.43) + nz * 0.02, 0, rotY, 0);

    // Projecting sloped dark-green entrance canopy + dark soffit + fascia
    parts.addBox('eaveDark', canopyW, 0.02, canopyD, cCx, canopyY - 0.01, cCz, 0, rotY, 0);
    parts.addBox('awningGreen', canopyW + 0.04, 0.055, canopyD + 0.03, cCx, canopyY + 0.025, cCz, 0, rotY, 0);
    const roofG = new THREE.BoxGeometry(canopyW + 0.02, 0.04, canopyD + 0.02);
    roofG.rotateX(0.14);
    roofG.rotateY(rotY);
    roofG.translate(cCx, canopyY + 0.065, cCz);
    parts.add('awningGreen', roofG);

    // Upper lobby 2F/3F ribbon windows behind the canopy
    addRibbonBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.50, floorY + 0.64, canopyW * 0.78, 3);
    addRibbonBay(parts, midX, midZ, nx, nz, rotY, floorY + 0.84, floorY + 0.98, canopyW * 0.78, 3);
  }

  // 4. Inner courtyard window bands (Hole 0)
  for (const hole of holes) {
    for (let i = 0; i < hole.length; i++) {
      const [ax, az] = hole[i];
      const [bx, bz] = hole[(i + 1) % hole.length];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const nx = -dz / len, nz = dx / len;
      const rotY = -Math.atan2(-dz, -dx);
      const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
      for (let fl = 0; fl < stories; fl++) {
        const sy = floorY + fl * storeyH;
        addRibbonBay(parts, midX, midZ, nx, nz, rotY, sy + 0.16, sy + 0.28, len - 0.16, 2);
      }
    }
  }

  const mats = {
    plinth: new THREE.MeshStandardMaterial({ color: 0x8b867d, roughness: 0.9, flatShading: true }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xe7dfc9, roughness: 0.85, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.82, flatShading: true }),
    panelGreen: new THREE.MeshStandardMaterial({ color: 0x1d4a3a, roughness: 0.84, flatShading: true }),
    awningGreen: new THREE.MeshStandardMaterial({ color: 0x215242, roughness: 0.72, metalness: 0.12, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x8e959c, roughness: 0.8, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.9, flatShading: true }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.78, flatShading: true }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1d313e, roughness: 0.35, metalness: 0.22, flatShading: true })
  };

  const group = parts.buildGroup(b.id || 'vidal-tan-hall', mats);

  // 5. Crisp 3D fascia signage on North entrance canopy ("VIDAL A. TAN HALL")
  if (entranceEdge) {
    const { nx, nz, rotY, midX, midZ, len } = entranceEdge;
    const canopyD = 0.42;
    const sign = makeFacadeSign('VIDAL A. TAN HALL', {
      w: Math.min(1.05, len - 0.12),
      h: 0.052,
      bgColor: '#215242',
      textColor: '#f5f2ea',
      fontScale: 0.92
    });
    if (sign) {
      sign.position.set(midX + nx * (canopyD + 0.025), floorY + 0.366, midZ + nz * (canopyD + 0.025));
      sign.rotation.y = rotY;
      group.add(sign);
    }
  }

  optimizeStaticGroup(group);
  return group;
}
