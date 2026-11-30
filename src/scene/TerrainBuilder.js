import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BACKGROUND_BUILDINGS, BUILDINGS, OSM_DATA } from '../data/campusCatalog.js';
import { getElevation, TERRAIN_BOUNDS } from '../data/elevation.js';

function ringToVec2(ring, wantClockwise) {
  const vecs = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const isCW = THREE.ShapeUtils.isClockWise(vecs);
  if (isCW !== wantClockwise) vecs.reverse();
  return vecs;
}

/**
 * Bisects triangles whose longest edge exceeds maxEdge so large campus parks/waters
 * follow rolling Copernicus terrain & Sunken Garden depression without bridging across.
 */
function subdivideAndDisplace(geo, yOffset, maxEdge = 2.8) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  const posAttr = nonIdx.attributes.position;
  let tris = [];

  for (let i = 0; i < posAttr.count; i += 3) {
    tris.push([
      [posAttr.getX(i), posAttr.getZ(i)],
      [posAttr.getX(i + 1), posAttr.getZ(i + 1)],
      [posAttr.getX(i + 2), posAttr.getZ(i + 2)]
    ]);
  }

  for (let pass = 0; pass < 4; pass++) {
    const next = [];
    let splitAny = false;
    for (const [a, b, c] of tris) {
      const dab = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const dca = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const maxD = Math.max(dab, dbc, dca);
      if (maxD <= maxEdge) {
        next.push([a, b, c]);
        continue;
      }
      splitAny = true;
      if (dab >= dbc && dab >= dca) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        next.push([a, m, c], [m, b, c]);
      } else if (dbc >= dab && dbc >= dca) {
        const m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
        next.push([a, b, m], [a, m, c]);
      } else {
        const m = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
        next.push([a, b, m], [m, b, c]);
      }
    }
    tris = next;
    if (!splitAny) break;
  }

  const positions = new Float32Array(tris.length * 9);
  const uvs = new Float32Array(tris.length * 6);
  let pi = 0;
  let ui = 0;
  for (const tri of tris) {
    for (const [x, z] of tri) {
      positions[pi++] = x;
      positions[pi++] = getElevation(x, z) + yOffset;
      positions[pi++] = z;
      uvs[ui++] = x * 0.14;
      uvs[ui++] = z * 0.14;
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  return out;
}

function makeTerrainShapeGeo(outer, holes = [], yOffset = 0.03, maxEdge = 2.8) {
  const shape = new THREE.Shape(ringToVec2(outer, false));
  for (const h of holes) {
    if (h && h.length >= 3) {
      shape.holes.push(new THREE.Path(ringToVec2(h, true)));
    }
  }
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(Math.PI / 2);
  const displaced = subdivideAndDisplace(geo, yOffset, maxEdge);
  geo.dispose();
  return displaced;
}

function subdivideLine(pts, maxStep = 2.0) {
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

export class TerrainBuilder {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'CampusTerrain';
    this.parkingOverlayMesh = null;
    this.waterBump = textures.water.bumpMap;

    this._buildGroundBase();
    this._buildWaterSurfaces();
    this._buildOsmParkingOverlay();

    this.scene.add(this.group);
  }

  _createGroundSurfaceTexture(minX, width, minZ, depth) {
    const size = 2048;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const toX = (x) => ((x - minX) / width) * size;
    const toY = (z) => ((z - minZ) / depth) * size;
    const scaleX = size / width;

    // 1. Realistic lush tropical UP Diliman meadow/grass base (replaces pale off-white ground)
    ctx.fillStyle = '#5a7946';
    ctx.fillRect(0, 0, size, size);

    const drawPoly = (outer, holes = []) => {
      ctx.beginPath();
      outer.forEach(([x, z], idx) => {
        if (idx === 0) ctx.moveTo(toX(x), toY(z));
        else ctx.lineTo(toX(x), toY(z));
      });
      ctx.closePath();
      for (const h of holes) {
        if (!h || h.length < 3) continue;
        h.forEach(([x, z], idx) => {
          if (idx === 0) ctx.moveTo(toX(x), toY(z));
          else ctx.lineTo(toX(x), toY(z));
        });
        ctx.closePath();
      }
      ctx.fill('evenodd');
    };

    // 2. Campus parks, Academic Oval, Sunken Garden, forests, athletic pitches & oval track
    for (const p of OSM_DATA.parks) {
      if (p.kind === 'track') {
        ctx.fillStyle = '#b3523b';
      } else if (p.kind === 'pitch' || p.kind === 'stadium') {
        ctx.fillStyle = '#609149';
      } else if (p.kind === 'forest' || p.kind === 'wood' || /arboretum/i.test(p.name || '')) {
        ctx.fillStyle = '#3e6334';
      } else {
        ctx.fillStyle = '#5b8a46';
      }
      drawPoly(p.outer, p.holes || []);
    }

    // Multi-scale organic tropical ground variation (olive/dry grass, canopy shade greens, soil/leaf litter, fine turf grain)
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const patchColors = [
      'rgba(138, 146, 86, 0.14)',
      'rgba(48, 78, 38, 0.16)',
      'rgba(110, 96, 68, 0.10)'
    ];
    for (let i = 0; i < 950; i++) {
      const gx = nextRand() * size;
      const gy = nextRand() * size;
      const r = 8 + nextRand() * 34;
      ctx.fillStyle = patchColors[i % patchColors.length];
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 6500; i++) {
      const sx = nextRand() * size;
      const sy = nextRand() * size;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 58, 26, 0.14)' : 'rgba(164, 174, 112, 0.10)';
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Lush sunlit-to-emerald Sunken Garden bowl radial gradient (all-green, zero brown/stripes)
    const sunken = OSM_DATA.parks.find(p => /sunken garden/i.test(p.name || '') && p.outer.length > 10);
    if (sunken) {
      ctx.save();
      ctx.beginPath();
      sunken.outer.forEach(([x, z], i) => (i === 0 ? ctx.moveTo(toX(x), toY(z)) : ctx.lineTo(toX(x), toY(z))));
      ctx.closePath();
      ctx.clip();
      const gCx = toX(40.5);
      const gCy = toY(-11.5);
      const bowlGrad = ctx.createRadialGradient(gCx, gCy, 0, gCx, gCy, 15.5 * scaleX);
      bowlGrad.addColorStop(0, '#7ab849');
      bowlGrad.addColorStop(0.45, '#5fa13b');
      bowlGrad.addColorStop(0.82, '#448231');
      bowlGrad.addColorStop(1, '#366b28');
      ctx.fillStyle = bowlGrad;
      ctx.fillRect(toX(31), toY(-24), toX(51) - toX(31), toY(2) - toY(-24));
      ctx.restore();
    }

    // Muted concrete/earth footprint pads under active campus buildings (never under parks/water ground landmarks)
    ctx.lineWidth = 2.5;
    for (const b of [...BUILDINGS, ...BACKGROUND_BUILDINGS]) {
      if (!b.outer || b.outer.length < 3 || b.isGroundLandmark) continue;
      ctx.fillStyle = '#7d7b72';
      ctx.strokeStyle = '#6e6c63';
      drawPoly(b.outer, b.holes || []);
      ctx.stroke();
    }

    // 3. Open-air parking lots: dark asphalt-earth underlay blending cleanly under 3D curbed parking lots
    for (const lot of OSM_DATA.parkings) {
      ctx.fillStyle = '#464c52';
      ctx.strokeStyle = '#3a3f45';
      ctx.lineWidth = 2;
      drawPoly(lot.outer, []);
      ctx.stroke();
    }

    // 4. Water bodies (UP Lagoon, ponds) & Katipunan Creek / drainage channels
    for (const w of OSM_DATA.waters) {
      ctx.fillStyle = '#2a5a73';
      ctx.strokeStyle = '#4d6858';
      ctx.lineWidth = 4.2;
      drawPoly(w.outer, w.holes || []);
      ctx.stroke();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of OSM_DATA.streams) {
      if (!s.pts || s.pts.length < 2) continue;
      ctx.beginPath();
      s.pts.forEach(([x, z], i) => {
        if (i === 0) ctx.moveTo(toX(x), toY(z));
        else ctx.lineTo(toX(x), toY(z));
      });
      ctx.strokeStyle = '#536b54';
      ctx.lineWidth = Math.max(2.6, (s.kind === 'river' ? 0.85 : 0.48) * scaleX);
      ctx.stroke();

      ctx.strokeStyle = '#245d78';
      ctx.lineWidth = Math.max(1.6, (s.kind === 'river' ? 0.52 : s.kind === 'canal' ? 0.36 : 0.28) * scaleX);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  _createGroundBumpTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    let seed = 9001;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 4200; i++) {
      const v = Math.round(92 + rand() * 72);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
    const bump = new THREE.CanvasTexture(c);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(95, 95);
    bump.needsUpdate = true;
    return bump;
  }

  _buildGroundBase() {
    // Subdivided Copernicus DEM terrain mesh shared via TERRAIN_BOUNDS
    const { minX, maxX, minZ, maxZ, segX, segZ } = TERRAIN_BOUNDS;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const topGeo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    topGeo.rotateX(-Math.PI / 2);
    topGeo.translate(cx, 0, cz);

    const pos = topGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getElevation(x, z);
      pos.setY(i, y);

      // Subtle hypsometric relief shading (slightly warmer highland ridges, cooler deep valleys)
      const t = Math.max(0, Math.min(1, (y + 4.5) / 6.5));
      colors[i * 3] = 0.84 + t * 0.14;
      colors[i * 3 + 1] = 0.87 + t * 0.11;
      colors[i * 3 + 2] = 0.83 + t * 0.12;
    }
    topGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    topGeo.computeVertexNormals();

    const groundTex = this._createGroundSurfaceTexture(minX, width, minZ, depth);
    const groundBump = this._createGroundBumpTexture();
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      bumpMap: groundBump,
      bumpScale: 0.038,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0
    });
    const topMesh = new THREE.Mesh(topGeo, groundMat);
    topMesh.receiveShadow = true;
    this.group.add(topMesh);

    // Solid geological earth block underneath matching terrain edges
    const earthBase = new THREE.Mesh(
      new THREE.BoxGeometry(width + 2, 3.6, depth + 2),
      new THREE.MeshStandardMaterial({ color: 0x5c4a3c, roughness: 0.98 })
    );
    earthBase.position.set(cx, -8.8, cz);
    this.group.add(earthBase);

    // Build perimeter earth walls connecting terrain edge height down to -7.2
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6b5645, roughness: 0.95, side: THREE.DoubleSide });
    const skirtPos = [];
    const pushQuad = (ax, ay, az, bx, by, bz) => {
      const bot = -7.2;
      skirtPos.push(ax, ay, az, bx, by, bz, bx, bot, bz);
      skirtPos.push(ax, ay, az, bx, bot, bz, ax, bot, az);
    };
    const stepsX = 80;
    for (let i = 0; i < stepsX; i++) {
      const x0 = minX + (i / stepsX) * width;
      const x1 = minX + ((i + 1) / stepsX) * width;
      pushQuad(x0, getElevation(x0, minZ), minZ, x1, getElevation(x1, minZ), minZ);
      pushQuad(x1, getElevation(x1, maxZ), maxZ, x0, getElevation(x0, maxZ), maxZ);
    }
    const stepsZ = 64;
    for (let i = 0; i < stepsZ; i++) {
      const z0 = minZ + (i / stepsZ) * depth;
      const z1 = minZ + ((i + 1) / stepsZ) * depth;
      pushQuad(minX, getElevation(minX, z1), z1, minX, getElevation(minX, z0), z0);
      pushQuad(maxX, getElevation(maxX, z0), z0, maxX, getElevation(maxX, z1), z1);
    }
    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(skirtGeo, wallMat));
  }

  _buildWaterSurfaces() {
    const waterGeos = [];
    for (const w of OSM_DATA.waters) {
      if (!w.outer || w.outer.length < 3) continue;
      try {
        waterGeos.push(makeTerrainShapeGeo(w.outer, w.holes || [], 0.04, 2.0));
      } catch {
        // Skip degenerate water ring
      }
    }
    if (waterGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(waterGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0x1e5c7a,
          roughness: 0.15,
          metalness: 0.36,
          flatShading: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
      );
      m.receiveShadow = true;
      this.group.add(m);
      waterGeos.forEach(g => g.dispose());
    }
  }

  _buildOsmParkingOverlay() {
    const overlayGeos = [];
    for (const lot of OSM_DATA.parkings) {
      if (!lot.outer || lot.outer.some(([x, z]) => x < TERRAIN_BOUNDS.minX + 0.5 || x > TERRAIN_BOUNDS.maxX - 0.5 || z < TERRAIN_BOUNDS.minZ + 0.5 || z > TERRAIN_BOUNDS.maxZ - 0.5)) {
        continue;
      }
      try {
        overlayGeos.push(makeTerrainShapeGeo(lot.outer, [], 0.14));
      } catch {
        // Skip invalid parking shape
      }
    }

    if (overlayGeos.length > 0) {
      this.parkingOverlayMesh = new THREE.Mesh(
        mergeGeometries(overlayGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0x2563eb,
          emissive: 0x1d4ed8,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.85,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          side: THREE.DoubleSide
        })
      );
      this.parkingOverlayMesh.visible = false;
      this.group.add(this.parkingOverlayMesh);
      overlayGeos.forEach(g => g.dispose());
    }
  }

  setTrafficOverlay(visible) {
    if (this.parkingOverlayMesh) {
      this.parkingOverlayMesh.visible = visible;
    }
  }

  update(elapsed) {
    if (this.waterBump) {
      this.waterBump.offset.x = (elapsed * 0.02) % 1;
      this.waterBump.offset.y = (elapsed * 0.015) % 1;
    }
  }
}
