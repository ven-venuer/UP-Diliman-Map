import * as THREE from 'three';
import { BUILDINGS, CATEGORIES, latLonToWorld } from '../data/campusCatalog.js';
import { getElevation } from '../data/elevation.js';

const CAMPUS_GATES = [
  { label: 'University Ave Portal', lat: 14.6518, lon: 121.0572 },
  { label: 'Commonwealth / AIT', lat: 14.6592, lon: 121.0604 },
  { label: 'UPIS / Katipunan Gate', lat: 14.6520, lon: 121.0755 },
  { label: 'C.P. Garcia / Velasquez', lat: 14.6470, lon: 121.0695 },
  { label: 'C.P. Garcia / Science Complex', lat: 14.6474, lon: 121.0734 }
];

const PRIORITY_IDS = new Set([
  'quezon-hall',
  'gonzales-hall',
  'dilimall',
  'benitez-hall',
  'vargas-museum',
  'vinzons-hall',
  'university-theater',
  'sunken-garden',
  'up-lagoon',
  'parish-holy-sacrifice',
  'carillon',
  'pagasa',
  'our',
  'admissions',
  'gyud-food'
]);

export class LabelManager {
  constructor(containerEl, camera, canvas, onSelectBuilding) {
    this.container = containerEl;
    this.camera = camera;
    this.canvas = canvas;
    this.onSelectBuilding = onSelectBuilding;

    this.visible = true;
    this.showGates = false;
    this.detailMode = 'high3d';
    this.activeCategories = new Set(Object.keys(CATEGORIES));
    this.selectedId = null;
    this._dirty = true;

    this.priorityItems = [];
    this.secondaryData = [];
    this.secondaryPool = [];
    this.gateItems = [];

    this._projVec = new THREE.Vector3();
    this._viewW = canvas.clientWidth || window.innerWidth;
    this._viewH = canvas.clientHeight || window.innerHeight;

    window.addEventListener('resize', () => {
      this._viewW = this.canvas.clientWidth || window.innerWidth;
      this._viewH = this.canvas.clientHeight || window.innerHeight;
      this._dirty = true;
    });

    this._createLabels();
  }

  _makeButton(b) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'map-label';
    const catColor = CATEGORIES[b?.category]?.color || '#7b1113';
    const dot = document.createElement('span');
    dot.className = 'label-dot';
    dot.style.background = catColor;
    const txt = document.createElement('span');
    txt.className = 'label-txt';
    txt.textContent = b ? b.shortName : '';
    el.append(dot, txt);
    el.style.display = 'none';
    this.container.appendChild(el);
    return el;
  }

  _createLabels() {
    for (const b of BUILDINGS) {
      const isPriority = b.upcatNo != null || PRIORITY_IDS.has(b.id);
      const anchor = new THREE.Vector3(b.cx, getElevation(b.cx, b.cz) + (b.h || 1.2) + 0.85, b.cz);

      if (isPriority) {
        const el = this._makeButton(b);
        el.title = `${b.name} (${b.abbr})`;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onSelectBuilding?.(b.id);
        });
        this.priorityItems.push({
          building: b,
          el,
          anchor,
          lastShown: false,
          lastX: -9999,
          lastY: -9999,
          lastCompact: false
        });
      } else {
        this.secondaryData.push({ building: b, anchor });
      }
    }

    // Fixed pool of 16 DOM slots for secondary buildings (zero 380-element DOM churn!)
    for (let i = 0; i < 16; i++) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'map-label secondary';
      el.style.display = 'none';
      const dot = document.createElement('span');
      dot.className = 'label-dot';
      const span = document.createElement('span');
      span.className = 'label-txt';
      el.append(dot, span);
      const slot = { el, dot, span, buildingId: null, lastShown: false, lastX: -9999, lastY: -9999 };
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (slot.buildingId) this.onSelectBuilding?.(slot.buildingId);
      });
      this.container.appendChild(el);
      this.secondaryPool.push(slot);
    }

    for (const g of CAMPUS_GATES) {
      const [x, z] = latLonToWorld(g.lat, g.lon);
      const el = document.createElement('div');
      el.className = 'gate-label';
      el.textContent = g.label;
      el.style.display = 'none';
      this.container.appendChild(el);
      this.gateItems.push({ el, x, z, anchor: new THREE.Vector3(x, getElevation(x, z) + 1.0, z), lastShown: false, lastX: -9999, lastY: -9999 });
    }
  }

  _anchorY(b) {
    if (this.detailMode === 'flat2d') return 0.12;
    if (this.detailMode === 'blocks3d') return Math.max(0.38, b.h || 1.2) + 0.25;
    return getElevation(b.cx, b.cz) + (b.h || 1.2) + 0.75;
  }

  setDetailMode(mode) {
    if (this.detailMode === mode) return;
    this.detailMode = mode;
    for (const item of this.priorityItems) {
      item.anchor.y = this._anchorY(item.building);
    }
    for (const sec of this.secondaryData) {
      sec.anchor.y = this._anchorY(sec.building);
    }
    for (const g of this.gateItems) {
      g.anchor.y = mode === 'high3d' ? getElevation(g.x, g.z) + 1.0 : 0.15;
    }
    this._dirty = true;
  }

  setVisible(visible) {
    this.visible = visible;
    this.container.style.display = visible ? 'block' : 'none';
    this._dirty = true;
  }

  setTrafficMode(active) {
    this.showGates = active;
    this._dirty = true;
  }

  setSelected(id) {
    this.selectedId = id;
    for (const item of this.priorityItems) {
      item.el.classList.toggle('is-selected', item.building.id === id);
    }
    this._dirty = true;
  }

  applyCategoryFilter(activeCategories) {
    this.activeCategories = new Set(activeCategories);
    this._dirty = true;
  }

  markDirty() {
    this._dirty = true;
  }

  _hideSlot(item) {
    if (item.lastShown) {
      item.el.style.display = 'none';
      item.lastShown = false;
    }
  }

  update(cameraMoved = true) {
    if (!this.visible) return;
    if (!cameraMoved && !this._dirty) return;
    this._dirty = false;
    this.camera.updateMatrixWorld();

    const w = this._viewW;
    const h = this._viewH;
    const camDistToCenter = this.camera.position.length();

    // Build unified projected candidates sorted nearest/selected-first, then run AABB collision culling
    const placedBoxes = [];
    const estimateHalfW = (text) => Math.max(36, Math.min(115, (text?.length || 8) * 3.4 + 14));
    const hitsPlaced = (sx, sy, halfW, height = 22) => {
      const x0 = sx - halfW - 6;
      const x1 = sx + halfW + 6;
      const y0 = sy - height - 5;
      const y1 = sy + 5;
      for (const box of placedBoxes) {
        if (x0 < box.x1 && x1 > box.x0 && y0 < box.y1 && y1 > box.y0) return true;
      }
      placedBoxes.push({ x0, x1, y0, y1 });
      return false;
    };

    const priorityCandidates = [];
    const maxPriorityDist = camDistToCenter < 55 ? 105 : 260;

    for (const item of this.priorityItems) {
      const b = item.building;
      if (!this.activeCategories.has(b.category)) {
        this._hideSlot(item);
        continue;
      }

      const dist = this.camera.position.distanceTo(item.anchor);
      if (b.id !== this.selectedId && dist > maxPriorityDist) {
        this._hideSlot(item);
        continue;
      }

      this._projVec.copy(item.anchor).project(this.camera);
      if (this._projVec.z > 1 || this._projVec.z < -1) {
        this._hideSlot(item);
        continue;
      }

      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;

      if (sx < 36 || sx > w - 36 || sy < 68 || sy > h - 42) {
        this._hideSlot(item);
        continue;
      }

      const compact = camDistToCenter > 108 && b.upcatNo != null && b.id !== this.selectedId;
      priorityCandidates.push({
        item,
        b,
        sx,
        sy,
        dist,
        compact,
        sortKey: b.id === this.selectedId ? -1000 : dist
      });
    }

    priorityCandidates.sort((a, b) => a.sortKey - b.sortKey);

    let totalVisible = 0;
    const maxTotalVisible = camDistToCenter < 40 ? 28 : camDistToCenter < 75 ? 22 : 16;

    for (const c of priorityCandidates) {
      const { item, b, sx, sy, compact } = c;
      const halfW = compact ? 18 : estimateHalfW(b.shortName);
      if (b.id !== this.selectedId && (totalVisible >= maxTotalVisible || hitsPlaced(sx, sy, halfW))) {
        this._hideSlot(item);
        continue;
      }
      if (b.id === this.selectedId) {
        placedBoxes.push({ x0: sx - halfW - 6, x1: sx + halfW + 6, y0: sy - 34, y1: sy + 5 });
      }
      totalVisible++;

      if (compact !== item.lastCompact) {
        item.el.classList.toggle('compact', compact);
        item.lastCompact = compact;
      }
      if (!item.lastShown) {
        item.el.style.display = 'inline-flex';
        item.lastShown = true;
      }
      if (Math.abs(sx - item.lastX) >= 0.4 || Math.abs(sy - item.lastY) >= 0.4) {
        item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        item.lastX = sx;
        item.lastY = sy;
      }
    }

    // 2. Populate nearest non-overlapping secondary campus buildings when zoomed in
    const candidates = [];
    for (const sec of this.secondaryData) {
      const b = sec.building;
      if (!this.activeCategories.has(b.category)) continue;
      const dist = this.camera.position.distanceTo(sec.anchor);
      if (dist > 68 && b.id !== this.selectedId) continue;

      this._projVec.copy(sec.anchor).project(this.camera);
      if (this._projVec.z > 1 || this._projVec.z < -1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      if (sx < 40 || sx > w - 40 || sy < 72 || sy > h - 48) continue;

      candidates.push({ b, sx, sy, dist: b.id === this.selectedId ? 0 : dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);

    const visibleSecondary = [];
    for (const c of candidates) {
      if (c.b.id !== this.selectedId && visibleSecondary.length >= this.secondaryPool.length) break;
      if (c.b.id !== this.selectedId && (totalVisible >= maxTotalVisible + 4 || hitsPlaced(c.sx, c.sy, estimateHalfW(c.b.shortName)))) {
        continue;
      }
      if (c.b.id === this.selectedId) {
        const hw = estimateHalfW(c.b.shortName);
        placedBoxes.push({ x0: c.sx - hw - 6, x1: c.sx + hw + 6, y0: c.sy - 32, y1: c.sy + 5 });
      }
      visibleSecondary.push(c);
      totalVisible++;
    }

    for (let i = 0; i < this.secondaryPool.length; i++) {
      const slot = this.secondaryPool[i];
      const match = visibleSecondary[i];
      if (!match) {
        this._hideSlot(slot);
        slot.buildingId = null;
        continue;
      }
      if (slot.buildingId !== match.b.id) {
        slot.buildingId = match.b.id;
        slot.dot.style.background = CATEGORIES[match.b.category]?.color || '#7b1113';
        slot.span.textContent = match.b.shortName;
        slot.el.title = `${match.b.name} (${match.b.abbr})`;
      }
      slot.el.classList.toggle('is-selected', match.b.id === this.selectedId);
      if (!slot.lastShown) {
        slot.el.style.display = 'inline-flex';
        slot.lastShown = true;
      }
      if (Math.abs(match.sx - slot.lastX) >= 0.4 || Math.abs(match.sy - slot.lastY) >= 0.4) {
        slot.el.style.transform = `translate3d(${match.sx.toFixed(1)}px, ${match.sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        slot.lastX = match.sx;
        slot.lastY = match.sy;
      }
    }

    // 3. Gate badges (visible only in Traffic mode)
    for (const g of this.gateItems) {
      if (!this.showGates) {
        this._hideSlot(g);
        continue;
      }
      this._projVec.copy(g.anchor).project(this.camera);
      if (this._projVec.z > 1 || this._projVec.z < -1) {
        this._hideSlot(g);
        continue;
      }
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) {
        this._hideSlot(g);
        continue;
      }
      if (!g.lastShown) {
        g.el.style.display = 'inline-flex';
        g.lastShown = true;
      }
      if (Math.abs(sx - g.lastX) >= 0.4 || Math.abs(sy - g.lastY) >= 0.4) {
        g.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        g.lastX = sx;
        g.lastY = sy;
      }
    }
  }
}
