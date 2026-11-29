import * as THREE from 'three';

function createRng(seed = 1337) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { isColor = true, repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function addNoise(ctx, w, h, amount = 12, seed = 99) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rand = createRng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function createFacadeTextures(theme) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const emis = makeCanvas(size, size);

  const dCtx = diff.getContext('2d');
  const bCtx = bump.getContext('2d');
  const eCtx = emis.getContext('2d');
  const rand = createRng(theme.seed);

  // Base wall fill
  dCtx.fillStyle = theme.wall;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Architectural floor repetition (3 stories per tile for realistic multi-story scale)
  const rows = theme.rows || 3;
  const cols = theme.cols;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const ry = r * rowH;

    // Slab spandrel band & concrete sun-breaker overhang shadow
    dCtx.fillStyle = theme.spandrel;
    dCtx.fillRect(0, ry, size, rowH * 0.28);
    dCtx.fillStyle = 'rgba(0,0,0,0.09)';
    dCtx.fillRect(0, ry + rowH * 0.28, size, 4);

    bCtx.fillStyle = '#ebebeb';
    bCtx.fillRect(0, ry, size, rowH * 0.28);

    if (theme.ribbon) {
      // Continuous horizontal window bay with subtle horizontal steel louvers & recessed mullions
      const wy = ry + rowH * 0.32;
      const wh = rowH * 0.56;
      const grad = dCtx.createLinearGradient(0, wy, 0, wy + wh);
      grad.addColorStop(0, theme.glassTop);
      grad.addColorStop(1, theme.glassBot);
      dCtx.fillStyle = grad;
      dCtx.fillRect(0, wy, size, wh);

      // Horizontal awning/louver mid-rail like UP Palma/Melchor/Gonzales steel windows
      dCtx.fillStyle = 'rgba(255,255,255,0.16)';
      dCtx.fillRect(0, wy + wh * 0.34, size, 2);
      dCtx.fillRect(0, wy + wh * 0.68, size, 2);

      bCtx.fillStyle = '#5c5c5c';
      bCtx.fillRect(0, wy, size, wh);

      for (let c = 0; c < cols; c++) {
        const cx = c * colW;
        const pierW = c % 2 === 0 ? 7 : 4;
        dCtx.fillStyle = c % 2 === 0 ? theme.wall : theme.mullion;
        dCtx.fillRect(cx, wy - 2, pierW, wh + 4);
        bCtx.fillStyle = '#e0e0e0';
        bCtx.fillRect(cx, wy, pierW, wh);

        if (rand() > 0.38) {
          eCtx.fillStyle = rand() > 0.25 ? '#fde68a' : '#bae6fd';
          eCtx.fillRect(cx + pierW + 2, wy + 4, colW - pierW - 6, wh - 8);
        }
      }

      // Concrete sill under windows
      dCtx.fillStyle = theme.sill;
      dCtx.fillRect(0, wy + wh, size, rowH * 0.08);
    } else {
      // Neo-Classical or traditional multi-pane architectural punched windows
      const padX = colW * 0.22;
      const winW = colW - padX * 2;
      const wy = ry + rowH * 0.32;
      const wh = rowH * 0.54;

      for (let c = 0; c < cols; c++) {
        const wx = c * colW + padX;

        dCtx.fillStyle = theme.mullion;
        dCtx.fillRect(wx - 2, wy - 2, winW + 4, wh + 4);

        const grad = dCtx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, theme.glassTop);
        grad.addColorStop(1, theme.glassBot);
        dCtx.fillStyle = grad;
        dCtx.fillRect(wx, wy, winW, wh);

        // Classical transoms & vertical bar
        dCtx.fillStyle = theme.mullion;
        dCtx.fillRect(wx + winW * 0.5 - 1, wy, 2, wh);
        dCtx.fillRect(wx, wy + wh * 0.36, winW, 2);

        dCtx.fillStyle = theme.sill;
        dCtx.fillRect(wx - 3, wy + wh + 2, winW + 6, 4);

        bCtx.fillStyle = '#525252';
        bCtx.fillRect(wx, wy, winW, wh);
        bCtx.fillStyle = '#ffffff';
        bCtx.fillRect(wx - 3, wy + wh + 2, winW + 6, 4);

        if (rand() > 0.38) {
          eCtx.fillStyle = rand() > 0.2 ? '#fef08a' : '#fed7aa';
          eCtx.fillRect(wx + 2, wy + 2, winW - 4, wh - 4);
        }
      }
    }
  }

  addNoise(dCtx, size, size, 9, theme.seed + 7);
  addNoise(bCtx, size, size, 8, theme.seed + 13);

  return {
    map: toTexture(diff, { isColor: true }),
    bumpMap: toTexture(bump, { isColor: false }),
    emissiveMap: toTexture(emis, { isColor: true })
  };
}

function createRoofTextures(style) {
  const size = 256;
  const diff = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const dCtx = diff.getContext('2d');
  const bCtx = bump.getContext('2d');

  if (style === 'terracotta') {
    dCtx.fillStyle = '#9c412c';
    dCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);

    const rows = 16;
    const cols = 12;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      dCtx.fillStyle = r % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,215,180,0.08)';
      dCtx.fillRect(0, r * rh, size, 3);
      bCtx.fillStyle = '#cfcfcf';
      bCtx.fillRect(0, r * rh, size, 4);
      for (let c = 0; c < cols; c++) {
        dCtx.fillStyle = 'rgba(40,10,5,0.16)';
        dCtx.fillRect(c * cw, r * rh, 2, rh);
      }
    }
    addNoise(dCtx, size, size, 16, 301);
  } else if (style === 'metal') {
    dCtx.fillStyle = '#475569';
    dCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#999999';
    bCtx.fillRect(0, 0, size, size);

    const seams = 16;
    const sw = size / seams;
    for (let i = 0; i < seams; i++) {
      dCtx.fillStyle = 'rgba(255,255,255,0.08)';
      dCtx.fillRect(i * sw, 0, 2, size);
      dCtx.fillStyle = 'rgba(15,23,42,0.22)';
      dCtx.fillRect(i * sw + 2, 0, 2, size);
      bCtx.fillStyle = '#f0f0f0';
      bCtx.fillRect(i * sw, 0, 3, size);
    }
    addNoise(dCtx, size, size, 8, 401);
  } else {
    // Architectural concrete rooftop membrane
    dCtx.fillStyle = '#cfd6de';
    dCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#a0a0a0';
    bCtx.fillRect(0, 0, size, size);

    dCtx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    dCtx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      const p = (i * size) / 4;
      dCtx.beginPath();
      dCtx.moveTo(p, 0);
      dCtx.lineTo(p, size);
      dCtx.stroke();
      dCtx.beginPath();
      dCtx.moveTo(0, p);
      dCtx.lineTo(size, p);
      dCtx.stroke();
    }
    addNoise(dCtx, size, size, 14, 501);
    addNoise(bCtx, size, size, 16, 502);
  }

  return {
    map: toTexture(diff, { isColor: true }),
    bumpMap: toTexture(bump, { isColor: false })
  };
}

function createGroundTexture(kind) {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bCtx = b.getContext('2d');
  const rand = createRng(kind === 'grass' ? 701 : kind === 'asphalt' ? 702 : 703);

  if (kind === 'grass') {
    ctx.fillStyle = '#7bb65b';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);

    // Subtle organic turf patches
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(101, 163, 68, 0.28)' : 'rgba(148, 204, 108, 0.24)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 8 + rand() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    addNoise(ctx, size, size, 14, 711);
    addNoise(bCtx, size, size, 18, 712);
    return {
      map: toTexture(c, { isColor: true, repeatX: 28, repeatY: 20 }),
      bumpMap: toTexture(b, { isColor: false, repeatX: 28, repeatY: 20 })
    };
  }

  if (kind === 'asphalt') {
    ctx.fillStyle = '#c4cad2';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    addNoise(ctx, size, size, 22, 811);
    addNoise(bCtx, size, size, 32, 812);
    return {
      map: toTexture(c, { isColor: true }),
      bumpMap: toTexture(b, { isColor: false })
    };
  }

  // Water ripple bump texture
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const v = Math.round(128 + Math.sin((x / size) * Math.PI * 4) * Math.cos((y / size) * Math.PI * 4) * 55);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 8, 8);
    }
  }
  return {
    bumpMap: toTexture(b, { isColor: false, repeatX: 4, repeatY: 4 })
  };
}

function createIronFenceTexture() {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#1f242b';
  // Top and bottom horizontal rails
  ctx.fillRect(0, 20, w, 7);
  ctx.fillRect(0, h - 14, w, 7);

  // Vertical iron pickets with subtle pointed finial tips
  const count = 12;
  const spacing = w / count;
  for (let i = 0; i < count; i++) {
    const x = Math.round(i * spacing + spacing * 0.5 - 3);
    ctx.fillRect(x, 12, 6, h - 12);
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 3, 2);
    ctx.lineTo(x + 6, 12);
    ctx.closePath();
    ctx.fill();
  }

  return toTexture(c, { isColor: true, anisotropy: 8 });
}

function createWeatheredWallTexture(baseHex, seed) {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  // Subtle horizontal concrete form lines
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, size * 0.5, size, 2);
  addNoise(ctx, size, size, 14, seed);
  return toTexture(c, { isColor: true });
}

export class TextureFactory {
  constructor() {
    this.facades = {
      concreteClassic: createFacadeTextures({
        seed: 101,
        wall: '#e6e0d4',
        spandrel: '#d9d1c2',
        mullion: '#8b857b',
        sill: '#cdc5b6',
        glassTop: '#4c6070',
        glassBot: '#2f3e4b',
        rows: 3,
        cols: 8,
        ribbon: true
      }),
      neoclassical: createFacadeTextures({
        seed: 155,
        wall: '#eee5d4',
        spandrel: '#e2d7c0',
        mullion: '#5e564c',
        sill: '#d2c5ab',
        glassTop: '#3e5363',
        glassBot: '#273642',
        rows: 3,
        cols: 6,
        ribbon: false
      }),
      modernGlass: createFacadeTextures({
        seed: 202,
        wall: '#e6eaee',
        spandrel: '#d4dce4',
        mullion: '#94a3b8',
        sill: '#dce2e8',
        glassTop: '#4b7896',
        glassBot: '#29485f',
        rows: 3,
        cols: 6,
        ribbon: true
      }),
      brickWarm: createFacadeTextures({
        seed: 303,
        wall: '#c77c64',
        spandrel: '#e6dacb',
        mullion: '#4f3a30',
        sill: '#b66953',
        glassTop: '#354b5c',
        glassBot: '#21313d',
        rows: 3,
        cols: 6,
        ribbon: false
      }),
      industrialLab: createFacadeTextures({
        seed: 404,
        wall: '#dedfe2',
        spandrel: '#cfd3d8',
        mullion: '#64748b',
        sill: '#b8bec7',
        glassTop: '#465e73',
        glassBot: '#2b3d4c',
        rows: 3,
        cols: 6,
        ribbon: true
      })
    };

    this.roofs = {
      terracotta: createRoofTextures('terracotta'),
      metal: createRoofTextures('metal'),
      concrete: createRoofTextures('concrete')
    };

    this.grass = createGroundTexture('grass');
    this.asphalt = createGroundTexture('asphalt');
    this.water = createGroundTexture('water');
    this.ironFence = createIronFenceTexture();
    this.wallMaroon = createWeatheredWallTexture('#9e342b', 901);
    this.wallCream = createWeatheredWallTexture('#e5dac8', 902);
  }

  getFacadeMaterial(themeName, { clone = false } = {}) {
    const set = this.facades[themeName] || this.facades.concreteClassic;
    return new THREE.MeshStandardMaterial({
      map: set.map,
      bumpMap: set.bumpMap,
      bumpScale: 0.04,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: set.emissiveMap,
      emissiveIntensity: 0.03,
      roughness: themeName === 'modernGlass' ? 0.55 : 0.82,
      metalness: themeName === 'modernGlass' ? 0.2 : 0.05
    });
  }

  getRoofMaterial(roofName) {
    const set = this.roofs[roofName] || this.roofs.concrete;
    return new THREE.MeshStandardMaterial({
      map: set.map,
      bumpMap: set.bumpMap,
      bumpScale: 0.05,
      roughness: roofName === 'metal' ? 0.52 : 0.85,
      metalness: roofName === 'metal' ? 0.25 : 0.05
    });
  }
}
