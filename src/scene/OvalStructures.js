import * as THREE from 'three';
import { getElevation } from '../data/elevation.js';
import { PartCollector } from './landmarks/landmarkUtils.js';

function addYellowRailChain(parts, points) {
  const stepMax = 0.42;
  const sampled = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / stepMax));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  }
  sampled.push(points[points.length - 1]);

  for (const [px, pz] of sampled) {
    const py = getElevation(px, pz);
    parts.addGroundedBox('safetyYellow', 0.032, py - 0.08, py + 0.19, 0.032, px, pz);
  }

  for (let i = 0; i < sampled.length - 1; i++) {
    const [x0, z0] = sampled[i];
    const [x1, z1] = sampled[i + 1];
    const y0 = getElevation(x0, z0);
    const y1 = getElevation(x1, z1);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dy = y1 - y0;
    const horiz = Math.hypot(dx, dz);
    if (horiz < 1e-4) continue;
    const len = Math.hypot(horiz, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const my = (y0 + y1) * 0.5;

    for (const hOff of [0.09, 0.175]) {
      const bar = new THREE.BoxGeometry(0.026, 0.024, len + 0.02);
      if (pitch) bar.rotateX(pitch);
      if (yaw) bar.rotateY(yaw);
      bar.translate(mx, my + hOff, mz);
      parts.add('safetyYellow', bar);
    }
  }
}

function addArchedWalkway(parts, xCenter, zStart, zEnd, width = 0.46) {
  const segLen = Math.abs(zEnd - zStart);
  const zMid = (zStart + zEnd) * 0.5;
  const yStart = getElevation(xCenter, zStart);
  const yEnd = getElevation(xCenter, zEnd);
  const padMin = Math.min(yStart, yEnd) - 0.15;
  const padMax = Math.max(yStart, yEnd) + 0.03;

  parts.addGroundedBox('concreteCream', width + 0.06, padMin, padMax, segLen + 0.08, xCenter, zMid);

  const postCount = Math.max(2, Math.round(segLen / 0.9) + 1);
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1);
    const pz = zStart + (zEnd - zStart) * t;
    const py = getElevation(xCenter, pz);
    parts.addGroundedBox('metalDark', 0.04, py - 0.05, py + 0.48, 0.04, xCenter - width * 0.4, pz);
    parts.addGroundedBox('metalDark', 0.04, py - 0.05, py + 0.48, 0.04, xCenter + width * 0.4, pz);
    parts.addBox('metalDark', width * 0.84, 0.03, 0.03, xCenter, py + 0.46, pz);
  }

  const rad = width * 0.52;
  const slopePitch = -Math.atan2(yEnd - yStart, segLen);
  const midY = (yStart + yEnd) * 0.5;
  const canopy = new THREE.CylinderGeometry(rad, rad, Math.hypot(segLen, yEnd - yStart) + 0.08, 8, 1, true, 0, Math.PI);
  canopy.rotateZ(Math.PI / 2);
  canopy.rotateY(Math.PI / 2);
  canopy.scale(1, 0.55, 1);
  if (slopePitch) canopy.rotateX(slopePitch);
  canopy.translate(xCenter, midY + 0.47, zMid);
  parts.add('canopyGreen', canopy);
}

/**
 * Low-poly 1:1 UP Academic Oval & A. Roces Sr. Ave streetscape structures:
 * covered gateway arch, green corrugated walkways, yellow pedestrian guardrails,
 * and the Roxas/Roces island kiosk.
 */
export function buildOvalStructures() {
  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.88, flatShading: true }),
    maroonPier: new THREE.MeshStandardMaterial({ color: 0x8c2d25, roughness: 0.78, flatShading: true }),
    terracottaRoof: new THREE.MeshStandardMaterial({ color: 0xb5654e, roughness: 0.82, flatShading: true }),
    canopyGreen: new THREE.MeshStandardMaterial({ color: 0x2f6d4f, roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
    safetyYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.58, metalness: 0.15, flatShading: true }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.48, metalness: 0.42, flatShading: true }),
    umbrellaRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.68, flatShading: true }),
    umbrellaBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.68, flatShading: true })
  };

  const parts = new PartCollector();

  // 1. A. Roces Sr. Ave Covered Gateway Arch (centered across Roces at x=1.35, z=4.10)
  const archX = 1.35;
  const archZ = 4.10;
  const yPierW = getElevation(archX - 0.62, archZ);
  const yPierE = getElevation(archX + 0.62, archZ);
  const archBaseBot = Math.min(yPierW, yPierE) - 0.35;
  const archCrown = Math.max(yPierW, yPierE, getElevation(archX, archZ)) + 0.08;
  const archTopY = archCrown + 0.92;

  for (const sx of [-0.62, 0.62]) {
    parts.addGroundedBox('maroonPier', 0.22, archBaseBot, archTopY, 0.24, archX + sx, archZ);
    parts.addBox('concreteCream', 0.26, 0.14, 0.28, archX + sx, archCrown + 0.06, archZ);
    parts.addBox('concreteCream', 0.26, 0.08, 0.28, archX + sx, archTopY - 0.02, archZ);
  }
  parts.addBox('maroonPier', 1.48, 0.14, 0.44, archX, archTopY + 0.04, archZ);
  parts.addBox('concreteCream', 1.54, 0.05, 0.50, archX, archTopY + 0.12, archZ);
  parts.addPedimentGable('canopyGreen', 1.64, 0.24, 0.72, archX, archTopY + 0.14, archZ, 'z');

  // 2. Green Corrugated-Roof Walkways along West Sidewalk of A. Roces Sr. Ave
  addArchedWalkway(parts, 0.48, 2.25, 3.68, 0.40);
  addArchedWalkway(parts, 0.48, 4.52, 7.45, 0.40);

  // 3. Yellow Pedestrian Safety Railings at Roxas/Roces Corners & Palma Waiting Shed Drop-off
  addYellowRailChain(parts, [
    [3.85, 1.86],
    [2.25, 1.92],
    [1.86, 2.28],
    [1.84, 3.55]
  ]);
  addYellowRailChain(parts, [
    [-0.55, 1.92],
    [0.76, 1.96],
    [0.88, 2.34],
    [0.88, 3.60]
  ]);
  addYellowRailChain(parts, [
    [18.15, 1.72],
    [19.95, 1.72]
  ]);

  // 4. Roxas / Roces Triangular Green Island Kiosk & 3 Umbrella Tables (x=2.75, z=0.15)
  const kX = 2.75;
  const kZ = 0.15;
  const kY = getElevation(kX, kZ);
  parts.addGroundedBox('concreteCream', 0.96, kY - 0.25, kY + 0.04, 0.74, kX, kZ);
  parts.addGroundedBox('maroonPier', 0.74, kY + 0.03, kY + 0.28, 0.50, kX, kZ);
  for (const dx of [-0.36, 0.36]) {
    for (const dz of [-0.24, 0.24]) {
      parts.addGroundedBox('metalDark', 0.04, kY + 0.04, kY + 0.54, 0.04, kX + dx, kZ + dz);
    }
  }
  parts.addPedimentGable('canopyGreen', 1.06, 0.20, 0.84, kX, kY + 0.54, kZ, 'z');

  const umbrellas = [
    [2.05, 0.25, 'umbrellaRed'],
    [3.42, 0.30, 'umbrellaBlue'],
    [2.72, -0.38, 'safetyYellow']
  ];
  for (const [ux, uz, matKey] of umbrellas) {
    const uy = getElevation(ux, uz);
    parts.addGroundedBox('metalDark', 0.03, uy - 0.08, uy + 0.44, 0.03, ux, uz);
    parts.addBox('concreteCream', 0.22, 0.03, 0.22, ux, uy + 0.17, uz);
    const canopy = new THREE.ConeGeometry(0.24, 0.12, 6);
    canopy.translate(ux, uy + 0.45, uz);
    parts.add(matKey, canopy);
  }

  return parts.buildGroup('CampusOvalStructures', mats);
}
