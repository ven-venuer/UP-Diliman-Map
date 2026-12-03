import * as THREE from 'three';
import { getElevation } from '../data/elevation.js';
import { PartCollector } from './landmarks/landmarkUtils.js';
import { optimizeStaticGroup } from './SceneOptimizer.js';

function addOrientedPart(parts, bucket, geo, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  parts.add(bucket, geo);
}

/**
 * Low-poly 1:1 UP Diliman outdoor sculptures and commemorative campus monuments:
 * - The Spirit of Business (Napoleon Abueva, in front of Virata School of Business)
 * - College of Engineering Sundial (Melchor Hall front lawn)
 * - Mechanical Engineering Flywheel & Piston Monument (DME courtyard)
 * - UPLift (Ferdinand Cacnio, University Theater plaza)
 * - Siyam na Diwata ng Sining (Napoleon Abueva, Bulwagang Rizal lawn)
 * - Tribute to Higher Education / UP Gateway (University Ave portal)
 * - Three Women Sewing the First Filipino Flag (Gonzales Hall lawn)
 */
export function buildCampusMonuments() {
  const mats = {
    stoneLight: new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.88, flatShading: true }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.9, flatShading: true }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.65, flatShading: true }),
    steelSilver: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.55, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x7c5329, roughness: 0.62, flatShading: true }),
    brickWarm: new THREE.MeshStandardMaterial({ color: 0x9a4b37, roughness: 0.88, flatShading: true }),
    greenBase: new THREE.MeshStandardMaterial({ color: 0x2e6b3e, roughness: 0.88, flatShading: true }),
    maroon: new THREE.MeshStandardMaterial({ color: 0x8b1e24, roughness: 0.82, flatShading: true }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: 0xf1f3f4, roughness: 0.78, flatShading: true })
  };

  const parts = new PartCollector();

  // 1. The Spirit of Business ("Ray Gun", Napoleon Abueva 1979) — directly in front of VSB center entrance `(50.46, -13.92)` pointing SOUTH (+Z)
  {
    const x = 50.46;
    const z = -13.92;
    const by = getElevation(x, z) + 0.115;
    // Compact 1:1 dark charcoal stepped pedestal (height ~0.28 above planter, matching marquee bottom in Street View)
    parts.addGroundedBox('stoneDark', 0.14, by - 0.22, by + 0.04, 0.18, x, z + 0.02);
    parts.addGroundedBox('stoneDark', 0.11, by + 0.03, by + 0.08, 0.13, x, z + 0.01);
    addOrientedPart(parts, 'stoneDark', new THREE.CylinderGeometry(0.034, 0.058, 0.28, 4), x, by + 0.21, z - 0.02, 0, Math.PI * 0.25, 0);
    // Compact angled circular concave radar dish on North (-Z) side facing South (+Z)
    addOrientedPart(parts, 'steelDark', new THREE.CylinderGeometry(0.105, 0.044, 0.032, 12), x, by + 0.34, z - 0.03, Math.PI * 0.43, 0, 0);
    addOrientedPart(parts, 'steelSilver', new THREE.CylinderGeometry(0.088, 0.088, 0.012, 12), x, by + 0.34, z - 0.018, Math.PI * 0.43, 0, 0);
    // Compact cluster of 9 stepped metallic steel conical spears pointing South (+Z) and slightly upward (~8 deg)
    const pitchUp = Math.PI * 0.5 - 0.14;
    const spears = [
      [0.00, 0.34, 0.13, 0.019, 0.28, 0.00],
      [-0.036, 0.37, 0.10, 0.015, 0.23, -0.04],
      [0.036, 0.32, 0.11, 0.015, 0.24, 0.04],
      [-0.025, 0.31, 0.09, 0.013, 0.20, -0.02],
      [0.030, 0.38, 0.09, 0.013, 0.19, 0.03],
      [0.00, 0.39, 0.19, 0.011, 0.19, 0.00],
      [0.010, 0.34, 0.22, 0.011, 0.18, 0.02],
      [-0.018, 0.36, 0.16, 0.010, 0.17, -0.01],
      [0.022, 0.35, 0.15, 0.010, 0.17, 0.02]
    ];
    for (const [dx, dy, dz, rad, len, yaw] of spears) {
      addOrientedPart(
        parts,
        'steelSilver',
        new THREE.ConeGeometry(rad, len, 6),
        x + dx,
        by + dy + dz * 0.12,
        z + dz,
        pitchUp,
        yaw,
        0
      );
      addOrientedPart(
        parts,
        'steelDark',
        new THREE.CylinderGeometry(rad * 0.9, rad * 0.9, 0.028, 6),
        x + dx,
        by + dy + dz * 0.06,
        z + dz - len * 0.32,
        pitchUp,
        yaw,
        0
      );
    }
  }

  // 2. College of Engineering Sundial — Melchor Hall front lawn `(9.79, -22.25)`
  {
    const x = 9.79;
    const z = -22.25;
    const by = getElevation(x, z);
    addOrientedPart(parts, 'stoneLight', new THREE.CylinderGeometry(0.46, 0.50, 0.12, 10), x, by - 0.02, z);
    addOrientedPart(parts, 'stoneLight', new THREE.CylinderGeometry(0.14, 0.17, 0.38, 8), x, by + 0.22, z);
    // Tilted equatorial bronze dial ring & gnomon needle
    addOrientedPart(parts, 'bronze', new THREE.TorusGeometry(0.19, 0.022, 5, 12), x, by + 0.48, z, -Math.PI * 0.32, 0, 0);
    addOrientedPart(parts, 'steelDark', new THREE.CylinderGeometry(0.014, 0.018, 0.36, 6), x, by + 0.50, z, Math.PI * 0.18, 0, 0);
  }

  // 3. Engineering Crescent & Beam Monument — 860 Apacible St grassy West embankment `(21.55, -32.45)`
  {
    const x = 21.55;
    // South green-base pedestal with white cap & maroon emblem
    const zS = -31.75;
    const byS = getElevation(x, zS);
    parts.addGroundedBox('greenBase', 0.24, byS - 0.16, byS + 0.10, 0.24, x, zS);
    parts.addGroundedBox('whiteTrim', 0.27, byS + 0.09, byS + 0.19, 0.27, x, zS);
    parts.addGroundedBox('maroon', 0.10, byS + 0.11, byS + 0.17, 0.28, x, zS);

    // Middle green-base pedestal with circular white/maroon medallion
    const zM = -32.45;
    const byM = getElevation(x, zM);
    parts.addGroundedBox('greenBase', 0.22, byM - 0.16, byM + 0.09, 0.22, x, zM);
    addOrientedPart(parts, 'whiteTrim', new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), x, byM + 0.17, zM, 0, 0, Math.PI * 0.5);
    addOrientedPart(parts, 'maroon', new THREE.CylinderGeometry(0.065, 0.065, 0.07, 10), x, byM + 0.17, zM, 0, 0, Math.PI * 0.5);

    // North green-base pedestal supporting open white/maroon curved crescent arch
    const zN = -33.15;
    const byN = getElevation(x, zN);
    parts.addGroundedBox('greenBase', 0.26, byN - 0.16, byN + 0.08, 0.26, x, zN);
    addOrientedPart(
      parts,
      'whiteTrim',
      new THREE.TorusGeometry(0.28, 0.042, 6, 16, Math.PI * 1.42),
      x,
      byN + 0.34,
      zN,
      0,
      Math.PI * 0.5,
      -Math.PI * 0.72
    );
    addOrientedPart(
      parts,
      'maroon',
      new THREE.TorusGeometry(0.28, 0.022, 5, 14, Math.PI * 1.25),
      x + 0.026,
      byN + 0.34,
      zN,
      0,
      Math.PI * 0.5,
      -Math.PI * 0.65
    );

    // Angled red-and-white diagonal beam spanning South pedestal up into North crescent arch
    const beamLen = 1.52;
    const midY = (byS + 0.15 + byN + 0.40) * 0.5;
    addOrientedPart(parts, 'maroon', new THREE.BoxGeometry(0.055, 0.065, beamLen), x + 0.04, midY, zM, -0.17, 0, 0);
    addOrientedPart(parts, 'whiteTrim', new THREE.BoxGeometry(0.06, 0.068, beamLen * 0.34), x + 0.04, midY, zM, -0.17, 0, 0);
  }

  // 4. UPLift (Ferdinand Cacnio) — University Theater front plaza `(-26.19, -24.15)`
  {
    const x = -26.19;
    const z = -24.15;
    const by = getElevation(x, z);
    parts.addGroundedBox('stoneDark', 0.48, by - 0.18, by + 0.12, 0.48, x, z);
    parts.addGroundedBox('stoneLight', 0.34, by + 0.10, by + 0.24, 0.34, x, z);
    // Soaring bronze human silhouette with sweeping upward wings
    addOrientedPart(parts, 'bronze', new THREE.CylinderGeometry(0.045, 0.065, 0.46, 7), x, by + 0.47, z);
    addOrientedPart(parts, 'bronze', new THREE.IcosahedronGeometry(0.052, 0), x, by + 0.74, z);
    addOrientedPart(parts, 'bronze', new THREE.BoxGeometry(0.04, 0.44, 0.12), x - 0.14, by + 0.66, z, 0, 0, -0.45);
    addOrientedPart(parts, 'bronze', new THREE.BoxGeometry(0.04, 0.44, 0.12), x + 0.14, by + 0.66, z, 0, 0, 0.45);
  }

  // 5. Siyam na Diwata ng Sining (Nine Muses, Napoleon Abueva) — Bulwagang Rizal garden `(-5.10, 5.45)`
  {
    const x = -5.10;
    const z = 5.45;
    const by = getElevation(x, z);
    addOrientedPart(parts, 'stoneLight', new THREE.CylinderGeometry(0.76, 0.82, 0.14, 12), x, by - 0.02, z);
    addOrientedPart(parts, 'stoneLight', new THREE.CylinderGeometry(0.46, 0.52, 0.12, 10), x, by + 0.08, z);
    for (let m = 0; m < 9; m++) {
      const ang = -Math.PI * 0.85 + (m / 8) * Math.PI * 0.70;
      const r = 0.56;
      const mx = x + Math.cos(ang) * r;
      const mz = z - Math.sin(ang) * r;
      parts.addGroundedBox('bronze', 0.06, by + 0.04, by + 0.34 + (m % 3) * 0.04, 0.06, mx, mz);
      addOrientedPart(parts, 'bronze', new THREE.IcosahedronGeometry(0.036, 0), mx, by + 0.38 + (m % 3) * 0.04, mz);
    }
  }

  // 6. UP Gateway / Tribute to Higher Education (Napoleon Abueva) — University Ave portal `X = -82.5`
  for (const [gz, tiltSign] of [[-11.8, 1], [-7.2, -1]]) {
    const gx = -82.5;
    const gy = getElevation(gx, gz);
    parts.addGroundedBox('stoneLight', 0.90, gy - 0.25, gy + 0.18, 0.42, gx, gz);
    // Angled soaring cantilevered wing pylon leaning inward over University Ave
    addOrientedPart(
      parts,
      'stoneLight',
      new THREE.BoxGeometry(0.72, 1.45, 0.18),
      gx,
      gy + 0.84,
      gz + tiltSign * 0.22,
      tiltSign * 0.32,
      0,
      0
    );
    parts.addGroundedBox('brickWarm', 0.58, gy + 0.16, gy + 0.65, 0.12, gx, gz - tiltSign * 0.04);
  }

  // 7. Three Women Sewing the First Filipino Flag (Tres Marias) — Gonzales Hall west lawn `(24.75, -10.35)`
  {
    const x = 24.75;
    const z = -10.35;
    const by = getElevation(x, z);
    addOrientedPart(parts, 'stoneLight', new THREE.CylinderGeometry(0.42, 0.46, 0.14, 10), x, by - 0.02, z);
    for (const [dx, dz, h] of [[-0.14, -0.06, 0.36], [0.02, 0.12, 0.38], [0.16, -0.05, 0.34]]) {
      addOrientedPart(parts, 'bronze', new THREE.CylinderGeometry(0.035, 0.055, h, 6), x + dx, by + 0.05 + h * 0.5, z + dz);
      addOrientedPart(parts, 'bronze', new THREE.IcosahedronGeometry(0.035, 0), x + dx, by + 0.07 + h, z + dz);
    }
    // Unfurled sculpted flag banner held between them
    addOrientedPart(parts, 'stoneLight', new THREE.BoxGeometry(0.28, 0.03, 0.18), x + 0.01, by + 0.28, z + 0.01, 0.18, 0.3, 0.12);
  }

  const group = parts.buildGroup('CampusMonuments', mats);
  optimizeStaticGroup(group);
  return group;
}
