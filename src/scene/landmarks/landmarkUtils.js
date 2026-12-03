import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getElevation } from '../../data/elevation.js';

export function normalizeForMerge(raw, uvMode = 0) {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (uvMode === 'keep') {
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
  } else if (typeof uvMode === 'number' && uvMode > 0) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const nx = Math.abs(norm.getX(i)), ny = Math.abs(norm.getY(i)), nz = Math.abs(norm.getZ(i));
      if (ny > nx && ny > nz) {
        uvs[i * 2] = px * uvMode;
        uvs[i * 2 + 1] = pz * uvMode;
      } else if (nx >= nz) {
        uvs[i * 2] = pz * uvMode;
        uvs[i * 2 + 1] = py * uvMode;
      } else {
        uvs[i * 2] = px * uvMode;
        uvs[i * 2 + 1] = py * uvMode;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  } else if (g.attributes.uv) {
    g.deleteAttribute('uv');
  }
  return g;
}

function pointInRingXZ(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function getFootprintElevationRange(outer) {
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const sample = (x, z) => {
    const ey = getElevation(x, z);
    if (ey < minY) minY = ey;
    if (ey > maxY) maxY = ey;
  };
  const len = outer.length;
  for (let i = 0; i < len; i++) {
    const [x0, z0] = outer[i];
    if (x0 < minX) minX = x0; if (x0 > maxX) maxX = x0;
    if (z0 < minZ) minZ = z0; if (z0 > maxZ) maxZ = z0;
    sample(x0, z0);

    const [x1, z1] = outer[(i + 1) % len];
    sample(0.5 * (x0 + x1), 0.5 * (z0 + z1));
    if (Math.hypot(x1 - x0, z1 - z0) > 2.5) {
      sample(0.75 * x0 + 0.25 * x1, 0.75 * z0 + 0.25 * z1);
      sample(0.25 * x0 + 0.75 * x1, 0.25 * z0 + 0.75 * z1);
    }
  }
  for (let ix = 1; ix <= 3; ix++) {
    const gx = minX + ((maxX - minX) * ix) / 4;
    for (let iz = 1; iz <= 3; iz++) {
      const gz = minZ + ((maxZ - minZ) * iz) / 4;
      if (pointInRingXZ(gx, gz, outer)) sample(gx, gz);
    }
  }
  return { minY, maxY };
}

function ensureWinding(ring, wantClockwise) {
  const vecs = ring.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(vecs) !== wantClockwise) vecs.reverse();
  return vecs;
}

export function cleanRingCCW(ring, minEdgeLen = 0.14) {
  const vecs = ensureWinding(ring, false).map(v => [v.x, v.y]);
  const cleaned = [];
  for (const pt of vecs) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= minEdgeLen) {
      cleaned.push(pt);
    }
  }
  if (cleaned.length > 2) {
    const f = cleaned[0];
    const l = cleaned[cleaned.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) < minEdgeLen) cleaned.pop();
  }
  return cleaned;
}

export function makeExtrudedRingGeo(outer, holes, botY, topY) {
  const h = Math.max(0.03, topY - botY);
  const shape = new THREE.Shape(ensureWinding(outer, false));
  for (const hole of holes || []) {
    if (hole && hole.length >= 3) {
      shape.holes.push(new THREE.Path(ensureWinding(hole, true)));
    }
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 4 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, topY, 0);
  return geo;
}

export function findEntranceEdge(outer, cx, cz, dirX, dirZ) {
  const ring = cleanRingCCW(outer);
  const dLen = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / dLen;
  const uz = dirZ / dLen;
  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.45) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const dot = nx * ux + nz * uz;
    if (dot < 0.35) continue;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const forwardDist = (midX - cx) * ux + (midZ - cz) * uz;
    const lateralDist = Math.abs((midX - cx) * (-uz) + (midZ - cz) * ux);
    const score = dot * 3.0 + Math.min(len, 6) * 0.35 + forwardDist * 0.12 - lateralDist * 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = {
        edgeIdx: i,
        ax,
        az,
        bx,
        bz,
        midX,
        midZ,
        len,
        nx,
        nz,
        tx: dx / len,
        tz: dz / len,
        rotY: -Math.atan2(dz, dx),
        faceYaw: Math.atan2(nx, nz)
      };
    }
  }
  return best;
}

export function addFootprintFacade(parts, outer, holes, opts) {
  const {
    floorY,
    subBotY,
    wallH,
    stories = 3,
    bayTarget = 0.85,
    windowStyle = 'punched', // 'ribbon' | 'punched' | 'panel' | 'curtain'
    dentils = false,
    plinthMat = 'concreteCream',
    wallMat = 'concreteCream',
    glassMat = 'glassSlate',
    seamMat = 'interiorDark',
    pilasterMat = 'concreteWhite',
    mullionMat = null,
    spandrelMat = 'concreteCream',
    capitalMat = null,
    hoodMat = null,
    roofMat = 'roofSlate',
    eaveDarkMat = 'interiorDark',
    eaveProtrude = 0.07,
    hasPlinth = true,
    hasFlatRoof = true,
    skipEdgeIndices = null,
    skipFacadeFn = null
  } = opts;

  if (hasPlinth) {
    parts.add(plinthMat, makeExtrudedRingGeo(outer, holes, subBotY, floorY + 0.05));
  }
  // Extrude SOLID exterior wall core matching exact 2D polygon (no fake black glass blocks)
  parts.add(wallMat, makeExtrudedRingGeo(outer, holes, floorY + 0.02, floorY + wallH - 0.02));
  if (hasFlatRoof && roofMat) {
    parts.add(roofMat, makeExtrudedRingGeo(outer, holes, floorY + wallH + 0.02, floorY + wallH + 0.09));
  }

  const ring = cleanRingCCW(outer);
  const skipSet = skipEdgeIndices ? new Set(skipEdgeIndices) : null;
  const floorH = wallH / stories;
  const addEdgeBox = (mat, len, h, thick, x, y, z, rotY) => {
    if (!mat) return;
    parts.addBox(mat, len, h, thick, x, y, z, 0, rotY, 0);
  };

  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.22) continue;

    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const isSkippedEdge = Boolean(
      (skipSet && skipSet.has(i)) ||
      (skipFacadeFn && skipFacadeFn({ edgeIdx: i, ax, az, bx, bz, midX, midZ, nx, nz, len }))
    );

    // Horizontal slabs, eaves, dentils & weather hoods
    for (let fl = 0; fl <= stories; fl++) {
      const sy = floorY + fl * floorH;
      const isRoof = fl === stories;
      if (isSkippedEdge && !isRoof) continue;
      if (spandrelMat && (isRoof || windowStyle !== 'panel')) {
        const bandProtrude = isRoof ? eaveProtrude * 0.52 : 0.028;
        const bandThick = isRoof ? eaveProtrude * 1.1 : 0.062;
        addEdgeBox(
          spandrelMat,
          len + 0.06,
          isRoof ? 0.095 : 0.085,
          bandThick,
          midX + nx * bandProtrude,
          sy,
          midZ + nz * bandProtrude,
          rotY
        );
      }
      if (isRoof && eaveDarkMat) {
        addEdgeBox(
          eaveDarkMat,
          len + 0.04,
          0.04,
          eaveProtrude * 0.9,
          midX + nx * eaveProtrude * 0.44,
          sy - 0.055,
          midZ + nz * eaveProtrude * 0.44,
          rotY
        );
      }
      if (!isRoof && dentils && fl > 0 && len >= 0.65) {
        const dCount = Math.max(2, Math.floor(len / 0.26));
        for (let k = 0; k < dCount; k++) {
          const dt = (k + 0.5) / dCount;
          const kx = ax + dx * dt + nx * 0.038;
          const kz = az + dz * dt + nz * 0.038;
          addEdgeBox(spandrelMat || wallMat, 0.06, 0.055, 0.065, kx, sy - 0.058, kz, rotY);
        }
      }
      if (!isRoof && windowStyle === 'panel' && fl > 0) {
        addEdgeBox(seamMat, len, 0.016, 0.014, midX + nx * 0.008, sy, midZ + nz * 0.008, rotY);
      }
    }

    if (isSkippedEdge || len < 0.45) continue;
    const bays = Math.max(1, Math.round(len / bayTarget));
    const step = len / bays;

    for (let fl = 0; fl < stories; fl++) {
      const sy = floorY + fl * floorH;
      if (windowStyle === 'ribbon') {
        const winH = floorH * 0.36;
        const winY = sy + floorH * 0.66;
        addEdgeBox(glassMat, Math.max(0.18, len - 0.16), winH, 0.022, midX + nx * 0.011, winY, midZ + nz * 0.011, rotY);
        if (mullionMat) {
          for (let bIdx = 0; bIdx < bays; bIdx++) {
            const mt = (bIdx + 0.5) / bays;
            addEdgeBox(mullionMat, 0.028, winH, 0.032, ax + dx * mt + nx * 0.014, winY, az + dz * mt + nz * 0.014, rotY);
          }
        }
      } else if (windowStyle === 'curtain') {
        const winH = floorH * 0.64;
        const winY = sy + floorH * 0.50;
        addEdgeBox(glassMat, Math.max(0.18, len - 0.12), winH, 0.022, midX + nx * 0.011, winY, midZ + nz * 0.011, rotY);
      } else if (windowStyle === 'punched') {
        const winW = step * 0.58;
        const winH = floorH * 0.54;
        const winY = sy + floorH * 0.52;
        for (let bIdx = 0; bIdx < bays; bIdx++) {
          const bt = (bIdx + 0.5) / bays;
          const wx = ax + dx * bt + nx * 0.011;
          const wz = az + dz * bt + nz * 0.011;
          addEdgeBox(glassMat, winW, winH, 0.020, wx, winY, wz, rotY);
          if (hoodMat) {
            addEdgeBox(hoodMat, winW + 0.04, 0.028, 0.085, wx + nx * 0.032, winY + winH * 0.54, wz + nz * 0.032, rotY);
          }
          if (mullionMat) {
            addEdgeBox(mullionMat, 0.026, winH, 0.026, wx + nx * 0.008, winY, wz + nz * 0.008, rotY);
            addEdgeBox(mullionMat, winW, 0.024, 0.026, wx + nx * 0.008, winY, wz + nz * 0.008, rotY);
          }
        }
      }
    }

    for (let bIdx = 0; bIdx <= bays; bIdx++) {
      const t = bIdx / bays;
      const px = ax + dx * t;
      const pz = az + dz * t;
      if (windowStyle === 'panel') {
        addEdgeBox(seamMat, 0.016, wallH - 0.06, 0.014, px + nx * 0.008, floorY + wallH * 0.5, pz + nz * 0.008, rotY);
      } else {
        addEdgeBox(pilasterMat, 0.085, wallH + 0.01, 0.075, px + nx * 0.022, floorY + wallH * 0.5, pz + nz * 0.022, rotY);
        if (capitalMat) {
          for (let fl = 1; fl <= stories; fl++) {
            addEdgeBox(capitalMat, 0.13, 0.048, 0.11, px + nx * 0.028, floorY + fl * floorH - 0.025, pz + nz * 0.028, rotY);
          }
        }
      }
      if (mullionMat && windowStyle === 'curtain' && bIdx < bays) {
        const mt = (bIdx + 0.5) / bays;
        const mx = ax + dx * mt + nx * 0.018;
        const mz = az + dz * mt + nz * 0.018;
        addEdgeBox(mullionMat, 0.03, wallH - 0.12, 0.036, mx, floorY + wallH * 0.5, mz, rotY);
      }
    }
  }
}

export function makeFacadeSign(text, w, h, opts = {}) {
  if (typeof document === 'undefined') return new THREE.Object3D();
  if (w && typeof w === 'object') {
    opts = w;
    w = opts.w ?? opts.width ?? 1.2;
    h = opts.h ?? opts.height ?? 0.24;
  }
  w = Number.isFinite(w) && w > 0.02 ? w : 1.2;
  h = Number.isFinite(h) && h > 0.02 ? h : 0.24;
  const {
    color = '#4a3f35',
    bgColor = null,
    subtitle = null,
    fontFamily = null,
    fontScale = 1,
    fontWeight = null,
    align = 'center',
    borderColor = null,
    dividerColor = null,
    sealColor = null,
    sealRing = '#1e3a8a'
  } = opts;

  const c = document.createElement('canvas');
  const aspect = Math.max(0.4, w / Math.max(0.02, h));
  let pxH = sealColor ? 384 : 256;
  let pxW = Math.round(pxH * aspect);
  if (pxW > 2048) {
    pxW = 2048;
    pxH = Math.max(64, Math.round(pxW / aspect));
  } else if (pxW < 256) {
    pxW = 256;
    pxH = Math.max(64, Math.round(pxW / aspect));
  }
  c.width = pxW;
  c.height = pxH;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, pxW, pxH);

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, pxW, pxH);
  }
  if (borderColor) {
    const bw = Math.max(4, Math.round(pxH * 0.028));
    ctx.lineWidth = bw;
    ctx.strokeStyle = borderColor;
    ctx.strokeRect(bw * 0.5 + 4, bw * 0.5 + 4, pxW - bw - 8, pxH - bw - 8);
  }
  if (sealColor) {
    ctx.beginPath();
    ctx.arc(pxW / 2, pxH * 0.34, pxH * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = sealColor;
    ctx.fill();
    ctx.lineWidth = Math.max(6, Math.round(pxH * 0.04));
    ctx.strokeStyle = sealRing;
    ctx.stroke();
  }

  const family = fontFamily || (!bgColor
    ? 'Georgia, "Times New Roman", serif'
    : 'Inter, "Segoe UI", Helvetica, Arial, sans-serif');
  const weight = fontWeight || (!bgColor ? '600' : '700');
  const padX = Math.round(pxH * 0.14);
  const maxTextW = pxW - padX * 2;
  const drawX = align === 'left' ? padX : pxW / 2;

  const fitFont = (str, startPx, fWeight) => {
    let px = Math.round(startPx);
    while (px > 14) {
      ctx.font = `${fWeight} ${px}px ${family}`;
      if (ctx.measureText(str).width <= maxTextW) break;
      px = Math.floor(px * 0.9);
    }
    return px;
  };

  ctx.fillStyle = color;
  ctx.textAlign = align === 'left' ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  const setReliefShadow = (on) => {
    if (on && !bgColor) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowOffsetY = Math.max(1, Math.round(pxH * 0.025));
      ctx.shadowBlur = Math.max(1, Math.round(pxH * 0.015));
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowOffsetY = 0;
      ctx.shadowBlur = 0;
    }
  };

  if (subtitle && !sealColor) {
    fitFont(text, pxH * 0.34 * fontScale, weight);
    setReliefShadow(true);
    ctx.fillText(text, drawX, pxH * 0.35);
    setReliefShadow(false);
    if (dividerColor) {
      ctx.strokeStyle = dividerColor;
      ctx.lineWidth = Math.max(2, Math.round(pxH * 0.015));
      ctx.beginPath();
      ctx.moveTo(padX, pxH * 0.56);
      ctx.lineTo(pxW - padX, pxH * 0.56);
      ctx.stroke();
    }
    fitFont(subtitle, pxH * 0.19 * fontScale, '500');
    setReliefShadow(true);
    ctx.fillText(subtitle, drawX, pxH * 0.74);
    setReliefShadow(false);
  } else {
    const startPx = pxH * (sealColor ? 0.24 : 0.48) * fontScale;
    fitFont(text, startPx, weight);
    setReliefShadow(true);
    ctx.fillText(text, drawX, sealColor ? pxH * 0.79 : pxH * 0.51);
    setReliefShadow(false);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  signMesh.userData.isFacadeSign = true;
  return signMesh;
}

const _texCache = {};

export function makeBrickTexture() {
  if (_texCache.brick) return _texCache.brick;
  if (typeof document === 'undefined') return { map: null, bumpMap: null };

  const W = 256, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = W; bc.height = H;
  const bCtx = bc.getContext('2d');

  ctx.fillStyle = '#8b4332';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, W, H);

  const rows = 16, cols = 8;
  const rh = H / rows, cw = W / cols;
  const palette = ['#b64d36', '#ac4631', '#bf563e', '#a33f2b', '#b85038'];
  let seed = 17;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + offset + 1.5;
      const y = r * rh + 1.5;
      ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
      ctx.fillRect(x, y, cw - 3, rh - 3);
      const bVal = Math.round(185 + rnd() * 50);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x, y, cw - 3, rh - 3);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  _texCache.brick = { map, bumpMap };
  return _texCache.brick;
}

export function makeFlagstoneTexture() {
  if (_texCache.flagstone) return _texCache.flagstone;
  if (typeof document === 'undefined') return { map: null, bumpMap: null };

  const W = 256, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = W; bc.height = H;
  const bCtx = bc.getContext('2d');

  ctx.fillStyle = '#a89b86';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, W, H);

  const n = 4, sz = W / n;
  const shades = ['#ded3c0', '#d6cab6', '#e3d8c6', '#d2c5b0'];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      const idx = (r * 3 + k * 5) % shades.length;
      ctx.fillStyle = shades[idx];
      ctx.fillRect(k * sz + 2.5, r * sz + 2.5, sz - 5, sz - 5);
      bCtx.fillStyle = '#dfdfdf';
      bCtx.fillRect(k * sz + 2.5, r * sz + 2.5, sz - 5, sz - 5);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  _texCache.flagstone = { map, bumpMap };
  return _texCache.flagstone;
}

export function makeUPBannerTexture() {
  if (_texCache.upBanner) return _texCache.upBanner;
  if (typeof document === 'undefined') return null;

  const W = 128, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#9c3230';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#73211f';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Cream/gold stylized Oblation crest emblem (`67a51ca2`)
  ctx.strokeStyle = '#f3dfcc';
  ctx.fillStyle = '#f3dfcc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.14);
  ctx.lineTo(W * 0.78, H * 0.30);
  ctx.lineTo(W * 0.5, H * 0.46);
  ctx.lineTo(W * 0.22, H * 0.30);
  ctx.closePath();
  ctx.stroke();

  // Simplified Oblation silhouette + sunburst bars inside diamond
  ctx.fillRect(W * 0.46, H * 0.24, W * 0.08, H * 0.16);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.22, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W * 0.32, H * 0.22);
  ctx.lineTo(W * 0.5, H * 0.28);
  ctx.lineTo(W * 0.68, H * 0.22);
  ctx.stroke();

  ctx.fillStyle = '#ead2bd';
  ctx.font = '700 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UP', W * 0.5, H * 0.64);
  ctx.font = '600 13px sans-serif';
  ctx.fillText('DILIMAN', W * 0.5, H * 0.78);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _texCache.upBanner = tex;
  return tex;
}

export class PartCollector {
  constructor(opts = {}) {
    this.buckets = new Map();
    this.uvBuckets = opts.uvBuckets || null;
  }

  add(bucketName, geo) {
    if (!geo) return;
    if (!this.buckets.has(bucketName)) this.buckets.set(bucketName, []);
    const uvScale = this.uvBuckets?.[bucketName] || 0;
    this.buckets.get(bucketName).push(normalizeForMerge(geo, uvScale));
  }

  addBox(bucketName, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    this.add(bucketName, g);
  }

  addGroundedBox(bucketName, w, botY, topY, d, x, z, ry = 0) {
    const h = Math.max(0.05, topY - botY);
    this.addBox(bucketName, w, h, d, x, botY + h * 0.5, z, 0, ry, 0);
  }

  addCylinder(bucketName, rt, rb, h, segs, x, y, z, ry = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.add(bucketName, g);
  }

  addPedimentGable(bucketName, width, height, depth, x, baseY, z, axis = 'z') {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const shape = new THREE.Shape([
      new THREE.Vector2(-hw, 0),
      new THREE.Vector2(hw, 0),
      new THREE.Vector2(0, height)
    ]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: hd * 2, bevelEnabled: false });
    if (axis === 'x') {
      g.rotateY(Math.PI / 2);
      g.translate(x - hd, baseY, z);
    } else {
      g.translate(x, baseY, z - hd);
    }
    this.add(bucketName, g);
  }

  buildGroup(groupName, materials) {
    const group = new THREE.Group();
    group.name = groupName;
    for (const [name, geos] of this.buckets.entries()) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, materials[name]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      geos.forEach(g => g.dispose());
    }
    return group;
  }
}

export function makeStylizedConcreteTex(hexBase, hexShadow, seed = 101) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, hexShadow);
  g.addColorStop(0.09, hexBase);
  g.addColorStop(0.91, hexBase);
  g.addColorStop(1.0, hexShadow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  let s = seed >>> 0;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,250,238,0.024)' : 'rgba(90,72,56,0.018)';
    ctx.fillRect(r() * 256, r() * 256, 12 + r() * 24, 6 + r() * 14);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeStylizedWindowGridTex(cols = 4, rows = 3, rx = 1, ry = 1) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1c2f42');
  g.addColorStop(0.55, '#2d4961');
  g.addColorStop(1.0, '#446885');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(10,16,22,0.34)';
  ctx.fillRect(0, 0, 256, 40);
  ctx.fillStyle = '#202730';
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let i = 0; i <= cols; i++) ctx.fillRect(i * cw - 3, 0, 6, 256);
  for (let j = 0; j <= rows; j++) ctx.fillRect(0, j * rh - 3, 256, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

export function makeStylizedPaverTex(baseHex = '#cfc4b2', lineRgba = 'rgba(85,72,58,0.30)', diagonal = false) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = lineRgba;
  ctx.lineWidth = 3;
  if (diagonal) {
    for (let i = -256; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class FoliageCollector {
  constructor(seed = 41001) {
    this.seed = seed >>> 0;
    this.puffs = [];
    this.palette = [0x619428, 0x4f7f20, 0x3e6917, 0x76a834, 0x2f5412];
    this._obj = new THREE.Object3D();
  }

  _rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  addPuff(x, y, z, sx, sy, sz, col = this.palette[this.puffs.length % this.palette.length]) {
    this._obj.position.set(x, y, z);
    this._obj.rotation.set(this._rand() * 3.14, this._rand() * 3.14, this._rand() * 3.14);
    this._obj.scale.set(sx, sy, sz);
    this._obj.updateMatrix();
    this.puffs.push({ m: this._obj.matrix.clone(), c: new THREE.Color(col) });
  }

  addHedgeLine(x0, z0, x1, z1, yBase, height = 0.08, width = 0.09) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.ceil(len / 0.09));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      const r = width * (0.55 + this._rand() * 0.22);
      const col = this.palette[this._rand() > 0.45 ? 0 : 1];
      this.addPuff(px, yBase + height * 0.55, pz, r, height * 0.72, r, col);
    }
  }

  addShrub(x, yBase, z, r = 0.08) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + this._rand() * 0.6;
      const d = r * 0.35;
      const col = this.palette[i % 4];
      this.addPuff(x + Math.cos(a) * d, yBase + r * 0.55, z + Math.sin(a) * d, r * 0.65, r * 0.52, r * 0.65, col);
    }
    this.addPuff(x, yBase + r * 0.9, z, r * 0.55, r * 0.48, r * 0.55, this.palette[3]);
  }

  buildMesh() {
    if (this.puffs.length === 0) return null;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x1e3810, emissiveIntensity: 0.14, flatShading: true });
    const inst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat, this.puffs.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < this.puffs.length; i++) {
      inst.setMatrixAt(i, this.puffs[i].m);
      inst.setColorAt(i, this.puffs[i].c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }
}
