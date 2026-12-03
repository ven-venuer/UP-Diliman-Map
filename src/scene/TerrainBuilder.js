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
    this.waterMap = null;
    this.waterBump = null;
    this.cartoMesh = null;
    this.cartoMat = null;
    this.topGeo = null;
    this.cartoOverlayMesh = null;
    this.cartoOverlayMat = null;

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

    // 1. Clean solid UP Diliman meadow/grass base (crisp flat-shaded low-poly look)
    ctx.fillStyle = '#688852';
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
        ctx.fillStyle = '#b8563f';
      } else if (p.kind === 'pitch' || p.kind === 'stadium') {
        ctx.fillStyle = '#6b9c52';
      } else if (p.kind === 'forest' || p.kind === 'wood' || /arboretum/i.test(p.name || '')) {
        ctx.fillStyle = '#486d3c';
      } else {
        ctx.fillStyle = '#65944e';
      }
      drawPoly(p.outer, p.holes || []);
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
      ctx.fillStyle = '#858278';
      ctx.strokeStyle = '#757268';
      drawPoly(b.outer, b.holes || []);
      ctx.stroke();
    }

    // 3. Open-air parking lots: dark asphalt-earth underlay blending cleanly under 3D curbed parking lots
    for (const lot of OSM_DATA.parkings) {
      ctx.fillStyle = '#4c5258';
      ctx.strokeStyle = '#3f454b';
      ctx.lineWidth = 2;
      drawPoly(lot.outer, []);
      ctx.stroke();
    }

    // 4. Water bodies (UP Lagoon, ponds) & Katipunan Creek / drainage channels
    for (const w of OSM_DATA.waters) {
      ctx.fillStyle = '#2d617a';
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
    this.topGeo = topGeo;

    const groundTex = this._createGroundSurfaceTexture(minX, width, minZ, depth);
    const groundMat = new THREE.MeshLambertMaterial({
      map: groundTex,
      vertexColors: true,
      flatShading: true
    });
    const topMesh = new THREE.Mesh(topGeo, groundMat);
    topMesh.receiveShadow = true;
    this.group.add(topMesh);

    // Solid geological earth block underneath matching terrain edges
    const earthBase = new THREE.Mesh(
      new THREE.BoxGeometry(width + 2, 3.6, depth + 2),
      new THREE.MeshLambertMaterial({ color: 0x5c4a3c, flatShading: true })
    );
    earthBase.position.set(cx, -8.8, cz);
    this.group.add(earthBase);

    // Build perimeter earth walls connecting terrain edge height down to -7.2
    const wallMat = new THREE.MeshLambertMaterial({
      color: 0x6b5645,
      flatShading: true,
      side: THREE.DoubleSide
    });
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

    // Add subdivided 3D water ribbon geometry for creeks & lagoon channels
    for (const s of OSM_DATA.streams) {
      if (!s.pts || s.pts.length < 2) continue;
      const pts = subdivideLine(s.pts, 1.5);
      const halfW = s.kind === 'river' ? 0.26 : s.kind === 'canal' ? 0.18 : 0.14;
      const pos = [];
      const uvs = [];
      let accum = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.02) continue;
        const nx = (-dz / len) * halfW;
        const nz = (dx / len) * halfW;
        const y1L = getElevation(x1 + nx, z1 + nz) + 0.035;
        const y1R = getElevation(x1 - nx, z1 - nz) + 0.035;
        const y2L = getElevation(x2 + nx, z2 + nz) + 0.035;
        const y2R = getElevation(x2 - nx, z2 - nz) + 0.035;
        const u0 = accum * 0.25;
        accum += len;
        const u1 = accum * 0.25;
        pos.push(x1 + nx, y1L, z1 + nz, x1 - nx, y1R, z1 - nz, x2 + nx, y2L, z2 + nz);
        uvs.push(0, u0, 1, u0, 0, u1);
        pos.push(x1 - nx, y1R, z1 - nz, x2 - nx, y2R, z2 - nz, x2 + nx, y2L, z2 + nz);
        uvs.push(1, u0, 1, u1, 0, u1);
      }
      if (pos.length > 0) {
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        sg.computeVertexNormals();
        waterGeos.push(sg);
      }
    }

    if (waterGeos.length > 0) {
      this.waterMap = this.textures?.water?.map || null;
      this.waterBump = this.textures?.water?.bumpMap || null;
      const m = new THREE.Mesh(
        mergeGeometries(waterGeos, false),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.waterMap,
          bumpMap: this.waterBump,
          bumpScale: 0.035,
          roughness: 0.14,
          metalness: 0.22,
          flatShading: false,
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
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -5,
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

  _ensureCartoBasemap() {
    if (this.cartoMesh) return;
    const { minX, maxX, minZ, maxZ } = TERRAIN_BOUNDS;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const size = 2048;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const toX = (x) => ((x - minX) / width) * size;
    const toY = (z) => ((z - minZ) / depth) * size;

    // 1. Google/Apple Maps neutral land base
    ctx.fillStyle = '#F1F3F4';
    ctx.fillRect(0, 0, size, size);

    const drawPoly = (outer, holes = []) => {
      if (!outer || outer.length < 3) return;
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

    // 2. Parks, fields, forests, track
    for (const p of OSM_DATA.parks) {
      if (p.kind === 'track') {
        ctx.fillStyle = '#E6C9B8';
      } else if (p.kind === 'pitch' || p.kind === 'stadium') {
        ctx.fillStyle = '#B9E4BC';
      } else if (p.kind === 'forest' || p.kind === 'wood' || /arboretum/i.test(p.name || '')) {
        ctx.fillStyle = '#B2DFB5';
      } else {
        ctx.fillStyle = '#C8E6C9';
      }
      drawPoly(p.outer, p.holes || []);
    }

    // 3. Parking lots
    ctx.fillStyle = '#E5E8EC';
    for (const lot of OSM_DATA.parkings || []) {
      drawPoly(lot.outer, lot.holes || []);
    }

    // 4. Water polygons & streams
    ctx.fillStyle = '#AADAFF';
    ctx.strokeStyle = '#8ECAE6';
    ctx.lineWidth = 2;
    for (const w of OSM_DATA.waters || []) {
      drawPoly(w.outer, w.holes || []);
      ctx.stroke();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#AADAFF';
    for (const s of OSM_DATA.streams || []) {
      if (!s.pts || s.pts.length < 2) continue;
      ctx.lineWidth = s.kind === 'river' ? 5 : s.kind === 'canal' ? 3.5 : 2.5;
      ctx.beginPath();
      s.pts.forEach(([x, z], idx) => {
        if (idx === 0) ctx.moveTo(toX(x), toY(z));
        else ctx.lineTo(toX(x), toY(z));
      });
      ctx.stroke();
    }

    // 5. Two-pass cased OSM roads (walkways -> service -> local -> tertiary -> major highways)
    const nodes = OSM_DATA.roadNodes || {};
    const tiers = { walkway: [], service: [], local: [], tertiary: [], major: [] };
    for (const r of OSM_DATA.roads || []) {
      const pts = r.nodes?.map((id) => nodes[id]).filter(Boolean);
      if (!pts || pts.length < 2) continue;
      if (r.hw === 'trunk' || r.hw === 'primary' || r.hw === 'secondary') tiers.major.push(pts);
      else if (r.hw === 'tertiary') tiers.tertiary.push(pts);
      else if (r.hw === 'residential' || r.hw === 'unclassified') tiers.local.push(pts);
      else if (r.hw === 'service') tiers.service.push(pts);
      else tiers.walkway.push(pts);
    }

    const strokePaths = (paths, color, lineWidth) => {
      if (paths.length === 0) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      for (const pts of paths) {
        pts.forEach(([x, z], idx) => {
          if (idx === 0) ctx.moveTo(toX(x), toY(z));
          else ctx.lineTo(toX(x), toY(z));
        });
      }
      ctx.stroke();
    };

    // Walkways (subtle pale paths)
    strokePaths(tiers.walkway, '#E3E6EB', 1.75);
    // Casings
    strokePaths(tiers.service, '#D5DAE0', 4.5);
    strokePaths(tiers.local, '#D0D5DC', 6.5);
    strokePaths(tiers.tertiary, '#D0D5DC', 8);
    strokePaths(tiers.major, '#E0B44A', 10);
    // Road fills
    strokePaths(tiers.service, '#FFFFFF', 3.25);
    strokePaths(tiers.local, '#FFFFFF', 5);
    strokePaths(tiers.tertiary, '#FFFFFF', 6.5);
    strokePaths(tiers.major, '#F9D67A', 7.75);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    this.cartoMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: true
    });
    const geo = new THREE.PlaneGeometry(width, depth);
    geo.rotateX(-Math.PI / 2);
    this.cartoMesh = new THREE.Mesh(geo, this.cartoMat);
    this.cartoMesh.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.cartoMesh.visible = false;
    this.cartoMesh.name = 'CartoBasemap';
    this.scene.add(this.cartoMesh);

    if (this.topGeo) {
      this.cartoOverlayMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      });
      this.cartoOverlayMesh = new THREE.Mesh(this.topGeo, this.cartoOverlayMat);
      this.cartoOverlayMesh.renderOrder = 1;
      this.cartoOverlayMesh.visible = false;
      this.cartoOverlayMesh.name = 'CartoDrapedOverlay';
      this.group.add(this.cartoOverlayMesh);
    }
  }

  prepareCartoBasemap() {
    this._ensureCartoBasemap();
  }

  setCartoBlend(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    const s = a * a * (3 - 2 * a);

    if (a <= 0.001) {
      this.group.visible = true;
      this.group.scale.y = 1;
      if (this.cartoMesh) this.cartoMesh.visible = false;
      if (this.cartoOverlayMesh) this.cartoOverlayMesh.visible = false;
      return;
    }

    this.prepareCartoBasemap();
    if (a >= 0.999) {
      this.group.visible = false;
      if (this.cartoOverlayMesh) this.cartoOverlayMesh.visible = false;
      this.cartoMesh.visible = true;
      this.cartoMat.opacity = 1;
      this.cartoMat.transparent = false;
      return;
    }

    this.group.visible = true;
    this.group.scale.y = Math.max(0.001, 1 - s);
    this.cartoMesh.visible = false;
    if (this.cartoOverlayMesh) {
      this.cartoOverlayMesh.visible = true;
      this.cartoOverlayMat.opacity = s;
    }
  }

  update(elapsed) {
    if (this.waterMap) {
      this.waterMap.offset.x = (elapsed * 0.008) % 1;
      this.waterMap.offset.y = (elapsed * 0.005) % 1;
    }
    if (this.waterBump) {
      this.waterBump.offset.x = (elapsed * 0.02) % 1;
      this.waterBump.offset.y = (elapsed * 0.015) % 1;
    }
  }
}
