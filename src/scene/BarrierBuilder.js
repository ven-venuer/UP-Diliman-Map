import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OSM_DATA } from '../data/campusCatalog.js';
import { getElevation } from '../data/elevation.js';

function subdividePolyline(pts, maxStep = 2.0) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }
  return out;
}

function addBoxSegment(list, x1, z1, x2, z2, yOffset, height, thickness) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.04) return;
  const y1 = getElevation(x1, z1);
  const y2 = getElevation(x2, z2);
  const midY = (y1 + y2) / 2;
  // Slightly embed bottom so sloped endpoints never float above hillside
  const extraEmbed = Math.abs(y2 - y1) * 0.6 + 0.05;
  const h = height + extraEmbed;
  const geo = new THREE.BoxGeometry(thickness, h, len);
  geo.rotateY(Math.atan2(dx, dz));
  geo.translate((x1 + x2) / 2, midY + yOffset - extraEmbed * 0.5, (z1 + z2) / 2);
  list.push(geo.index ? geo.toNonIndexed() : geo);
}

function addFencePanel(list, x1, z1, x2, z2, yBotRel, yTopRel, repeatPerUnit = 2.2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;

  const y1 = getElevation(x1, z1);
  const y2 = getElevation(x2, z2);

  const uMax = len * repeatPerUnit;
  const positions = [
    x1, y1 + yBotRel, z1,
    x2, y2 + yBotRel, z2,
    x2, y2 + yTopRel, z2,

    x1, y1 + yBotRel, z1,
    x2, y2 + yTopRel, z2,
    x1, y1 + yTopRel, z1
  ];
  const nx = -dz / len;
  const nz = dx / len;
  const normals = [
    nx, 0, nz, nx, 0, nz, nx, 0, nz,
    nx, 0, nz, nx, 0, nz, nx, 0, nz
  ];
  const uvs = [
    0, 0,
    uMax, 0,
    uMax, 1,
    0, 0,
    uMax, 1,
    0, 1
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  list.push(geo);
}

const CAMPUS_PERIMETER_SUPPLEMENTS = [
  { kind: 'fence', pts: [[60.8, -38.5], [60.95, -28.6]] },
  { kind: 'fence', pts: [[61.0, -27.0], [61.0, -18.9]] },
  { kind: 'fence', pts: [[61.0, -17.1], [60.95, -10.5]] },
  { kind: 'fence', pts: [[60.95, -9.1], [60.85, 3.8]] },
  { kind: 'fence', pts: [[60.48, 5.2], [60.42, 14.9]] },
  { kind: 'fence', pts: [[60.35, 16.4], [60.35, 61.8]] },

  { kind: 'fence', pts: [[-79.3, 75.2], [-67.3, 73.2]] },
  { kind: 'fence', pts: [[-65.5, 72.8], [-46.1, 69.5]] },
  { kind: 'fence', pts: [[-44.5, 69.2], [-40.5, 68.9]] },
  { kind: 'fence', pts: [[5.8, 72.0], [29.1, 67.5]] },
  { kind: 'fence', pts: [[31.1, 66.9], [47.1, 62.7]] },
  { kind: 'fence', pts: [[48.4, 62.5], [60.35, 61.8]] }
];

export class BarrierBuilder {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'CampusBarriers';

    this._buildBarriers();
    this.scene.add(this.group);
  }

  _buildBarriers() {
    const barriers = [...(OSM_DATA.barriers || []), ...CAMPUS_PERIMETER_SUPPLEMENTS];
    if (barriers.length === 0) return;

    const maroonGeos = [];
    const creamGeos = [];
    const pillarMaroonGeos = [];
    const ironFenceGeos = [];
    const hedgeGeos = [];

    const pillarStep = 1.25;

    for (const bar of barriers) {
      if (!bar.pts || bar.pts.length < 2) continue;
      const pts = subdividePolyline(bar.pts, 2.0);

      if (bar.kind === 'hedge') {
        for (let i = 0; i < pts.length - 1; i++) {
          addBoxSegment(hedgeGeos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.12, 0.22, 0.16);
        }
        continue;
      }

      const isWallOnly = bar.kind === 'retaining_wall';
      const baseH = isWallOnly ? 0.28 : 0.16;

      let distAccum = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.05) continue;

        addBoxSegment(maroonGeos, x1, z1, x2, z2, baseH / 2, baseH, 0.085);
        addBoxSegment(creamGeos, x1, z1, x2, z2, baseH + 0.015, 0.03, 0.10);

        if (!isWallOnly) {
          addFencePanel(ironFenceGeos, x1, z1, x2, z2, baseH + 0.03, 0.41, 2.3);

          const angle = Math.atan2(dx, dz);
          const count = Math.max(1, Math.floor((distAccum + segLen) / pillarStep) - Math.floor(distAccum / pillarStep));
          const addPillar = (px, pz) => {
            const py = getElevation(px, pz);
            const pGeo = new THREE.BoxGeometry(0.14, 0.50, 0.14);
            pGeo.rotateY(angle);
            pGeo.translate(px, py + 0.19, pz);
            creamGeos.push(pGeo.index ? pGeo.toNonIndexed() : pGeo);

            const capGeo = new THREE.BoxGeometry(0.18, 0.04, 0.18);
            capGeo.rotateY(angle);
            capGeo.translate(px, py + 0.45, pz);
            creamGeos.push(capGeo.index ? capGeo.toNonIndexed() : capGeo);

            const trimGeo = new THREE.BoxGeometry(0.15, 0.21, 0.09);
            trimGeo.rotateY(angle);
            trimGeo.translate(px, py + 0.29, pz);
            pillarMaroonGeos.push(trimGeo.index ? trimGeo.toNonIndexed() : trimGeo);
          };

          if (i === 0) addPillar(x1, z1);
          for (let k = 1; k <= count; k++) {
            const targetD = (Math.floor(distAccum / pillarStep) + k) * pillarStep - distAccum;
            const t = targetD / segLen;
            if (t > 0.06 && t < 0.96) {
              addPillar(x1 + dx * t, z1 + dz * t);
            }
          }
          if (i === pts.length - 2) addPillar(x2, z2);
        }

        distAccum += segLen;
      }
    }

    const addMerged = (geos, mat, cast = true) => {
      if (geos.length === 0) return;
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      this.group.add(m);
      geos.forEach(g => g.dispose());
    };

    addMerged(maroonGeos, new THREE.MeshStandardMaterial({ map: this.textures.wallMaroon, roughness: 0.88, metalness: 0.02 }));
    addMerged(creamGeos, new THREE.MeshStandardMaterial({ map: this.textures.wallCream, roughness: 0.85, metalness: 0.02 }));
    addMerged(pillarMaroonGeos, new THREE.MeshStandardMaterial({ color: 0x8a2822, roughness: 0.85 }));
    addMerged(
      ironFenceGeos,
      new THREE.MeshStandardMaterial({
        map: this.textures.ironFence,
        alphaTest: 0.45,
        transparent: false,
        roughness: 0.5,
        metalness: 0.55,
        side: THREE.DoubleSide
      }),
      false
    );
    addMerged(hedgeGeos, new THREE.MeshStandardMaterial({ color: 0x2e6f34, roughness: 0.92 }));
  }
}
