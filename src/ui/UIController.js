import { BUILDINGS, BUILDING_MAP, CATEGORIES } from '../data/campusCatalog.js';

export class UIController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.selectedChip = null; // null = all categories shown (clean white chips like Google Maps)
    this.activeListFilter = 'all'; // 'all' | 'upcat' | 'landmarks'
    this.travelMode = 'walk';
    this.selectedId = null;
    this.trafficOn = false;

    this._el = {
      // Rail
      railMenu: document.getElementById('rail-menu'),
      railTraffic: document.getElementById('rail-traffic'),
      railHome: document.getElementById('rail-up-home'),
      // Search
      searchBar: document.getElementById('search-bar'),
      searchInput: document.getElementById('search-input'),
      searchClear: document.getElementById('search-clear'),
      searchResults: document.getElementById('search-results'),
      openDirectionsBtn: document.getElementById('open-directions-btn'),
      // Chips
      categoryChips: document.getElementById('category-chips'),
      // Unified Side Sheet
      sideSheet: document.getElementById('side-sheet'),
      sheetGrabber: document.getElementById('sheet-grabber'),
      sheetTitle: document.getElementById('sheet-title'),
      sheetClose: document.getElementById('sheet-close'),
      sheetPlace: document.getElementById('sheet-place'),
      sheetDirections: document.getElementById('sheet-directions'),
      sheetList: document.getElementById('sheet-list'),
      // Place Details
      placeHero: document.getElementById('place-hero'),
      infoPhoto: document.getElementById('info-photo'),
      infoPhotoCredit: document.getElementById('info-photo-credit'),
      infoUpcat: document.getElementById('info-upcat'),
      infoName: document.getElementById('info-name'),
      infoCat: document.getElementById('info-cat'),
      infoAbbr: document.getElementById('info-abbr'),
      infoArea: document.getElementById('info-area'),
      infoDesc: document.getElementById('info-desc'),
      infoFrom: document.getElementById('info-from'),
      infoTo: document.getElementById('info-to'),
      infoFocus: document.getElementById('info-focus'),
      // Directions
      navStart: document.getElementById('nav-start'),
      navEnd: document.getElementById('nav-end'),
      navFind: document.getElementById('nav-find'),
      navSwap: document.getElementById('nav-swap'),
      navClear: document.getElementById('nav-clear'),
      routeSummary: document.getElementById('route-summary'),
      // Directory List
      listSubtitle: document.getElementById('list-subtitle'),
      directoryCount: document.getElementById('directory-count'),
      directoryList: document.getElementById('directory-list'),
      // Bottom-left Layers
      layersBtn: document.getElementById('layers-btn'),
      layersPopover: document.getElementById('layers-popover'),
      toggleTraffic: document.getElementById('toggle-traffic'),
      toggleLabels: document.getElementById('toggle-labels'),
      toggleIkot: document.getElementById('toggle-ikot'),
      togglePerf: document.getElementById('toggle-perf'),
      trafficLegend: document.getElementById('traffic-legend'),
      // Bottom-right Controls & Credits
      streetviewBtn: document.getElementById('streetview-btn'),
      pegmanGhost: document.getElementById('pegman-drag-ghost'),
      recenterBtn: document.getElementById('recenter-btn'),
      svBanner: document.getElementById('sv-banner'),
      svExitBtn: document.getElementById('sv-exit-btn'),
      compassBtn: document.getElementById('compass-btn'),
      compassSvg: document.getElementById('compass-svg'),
      tiltBtn: document.getElementById('tilt-btn'),
      zoomIn: document.getElementById('zoom-in'),
      zoomOut: document.getElementById('zoom-out'),
      coordReadout: document.getElementById('coord-readout'),
      scaleLabel: document.getElementById('scale-label'),
      scaleLine: document.getElementById('scale-line'),
      creatorBtn: document.getElementById('creator-profile-btn'),
      creditsPopover: document.getElementById('credits-popover')
    };

    this._buildCategoryChips();
    this._populateSelects();
    this._bindEvents();

    this._el.infoPhoto?.addEventListener('error', () => {
      this._el.infoPhoto.hidden = true;
      this._el.infoPhotoCredit.hidden = true;
      this._el.placeHero?.classList.remove('has-photo');
    });
  }

  _getActiveCategorySet() {
    if (!this.selectedChip) return new Set(Object.keys(CATEGORIES));
    return new Set([this.selectedChip]);
  }

  _buildCategoryChips() {
    const shortLabels = {
      academic: 'Academic',
      science: 'Science & Engg',
      administration: 'Admin',
      landmark: 'Landmarks',
      dormitory: 'Dorms',
      facility: 'Facilities'
    };

    for (const cat of Object.values(CATEGORIES)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.cat = cat.id;
      chip.innerHTML = `<span class="chip-dot" style="background:${cat.color}"></span>${shortLabels[cat.id] || cat.label}`;
      this._el.categoryChips.appendChild(chip);
    }

    this._el.categoryChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const catId = btn.dataset.cat;
      this.selectedChip = this.selectedChip === catId ? null : catId;

      for (const chip of this._el.categoryChips.querySelectorAll('.chip')) {
        chip.classList.toggle('active', chip.dataset.cat === this.selectedChip);
      }

      const activeSet = this._getActiveCategorySet();
      this.callbacks.onCategoryFilter?.(activeSet);

      if (!this._el.sideSheet.hidden && !this._el.sheetList.hidden) {
        this._renderList();
      }
    });
  }

  _populateSelects() {
    const sorted = [...BUILDINGS].sort((a, b) => {
      if (a.upcatNo != null && b.upcatNo != null) return a.upcatNo - b.upcatNo;
      if (a.upcatNo != null) return -1;
      if (b.upcatNo != null) return 1;
      return a.name.localeCompare(b.name);
    });

    for (const b of sorted) {
      const label = b.upcatNo != null
        ? `#${String(b.upcatNo).padStart(2, '0')} ${b.shortName} (${b.abbr})`
        : `${b.shortName} (${b.abbr})`;
      this._el.navStart.add(new Option(label, b.id));
      this._el.navEnd.add(new Option(label, b.id));
    }
  }

  _renderList() {
    let items = BUILDINGS;
    if (this.activeListFilter === 'upcat') {
      items = BUILDINGS.filter(b => b.upcatNo != null).sort((a, b) => a.upcatNo - b.upcatNo);
      this._el.listSubtitle.textContent = 'UPCAT 2026 testing venues (#01–#25)';
    } else if (this.activeListFilter === 'landmarks') {
      items = BUILDINGS.filter(b => b.category === 'landmark' || b.category === 'administration');
      this._el.listSubtitle.textContent = 'Iconic UP Diliman landmarks & halls';
    } else {
      const active = this._getActiveCategorySet();
      items = BUILDINGS.filter(b => active.has(b.category));
      this._el.listSubtitle.textContent = this.selectedChip
        ? `Filtered: ${CATEGORIES[this.selectedChip].label}`
        : 'All mapped campus buildings';
    }

    this._el.directoryCount.textContent = String(items.length);
    this._el.directoryList.innerHTML = '';

    const frag = document.createDocumentFragment();
    for (const b of items) {
      const cat = CATEGORIES[b.category];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dir-item';
      if (b.id === this.selectedId) item.classList.add('active');
      item.dataset.id = b.id;

      const badge = b.upcatNo != null
        ? `<span class="upcat-num">${b.upcatNo}</span>`
        : `<span class="chip-dot" style="background:${cat.color};margin:0 8px;"></span>`;

      item.innerHTML = `
        ${badge}
        <div>
          <div class="item-title">${b.name}</div>
          <div class="item-sub">${b.abbr} &middot; ${b.area}</div>
        </div>
      `;
      item.addEventListener('click', () => {
        this.callbacks.onSelectBuilding?.(b.id);
      });
      frag.appendChild(item);
    }
    this._el.directoryList.appendChild(frag);
  }

  _setRailActive(railName) {
    document.querySelectorAll('.rail-item[data-rail]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.rail === railName);
    });
  }

  openSheet(viewName, titleText) {
    this._el.sideSheet.hidden = false;
    document.body.classList.add('sheet-open');
    this._el.sheetTitle.textContent = titleText;
    this._el.sheetPlace.hidden = viewName !== 'place';
    this._el.sheetDirections.hidden = viewName !== 'directions';
    this._el.sheetList.hidden = viewName !== 'list';
  }

  closeSheet() {
    this._el.sideSheet.hidden = true;
    this._el.sideSheet.classList.remove('sheet-expanded');
    document.body.classList.remove('sheet-open');
    this._setRailActive(null);
  }

  _toggleTrafficState() {
    this.trafficOn = !this.trafficOn;
    this._el.toggleTraffic.classList.toggle('active', this.trafficOn);
    this._el.railTraffic.classList.toggle('active', this.trafficOn);
    this._el.trafficLegend.hidden = !this.trafficOn;
    this.callbacks.onToggleTraffic?.(this.trafficOn);
  }

  _bindEvents() {
    // Rail buttons
    this._el.railMenu.addEventListener('click', () => {
      if (this._el.sideSheet.hidden) {
        this.activeListFilter = 'all';
        this._renderList();
        this._setRailActive('explore');
        this.openSheet('list', 'Explore UP Diliman');
      } else {
        this.closeSheet();
      }
    });

    document.querySelectorAll('.rail-item[data-rail]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.rail;
        if (window.innerWidth <= 768 && !this._el.sideSheet.hidden && btn.classList.contains('active')) {
          this.closeSheet();
          return;
        }
        if (mode === 'directions') {
          this._setRailActive('directions');
          this.openSheet('directions', 'Directions');
          return;
        }
        if (mode === 'upcat') {
          this.activeListFilter = 'upcat';
          this._renderList();
          this._setRailActive('upcat');
          this.openSheet('list', 'UPCAT 2026 Venues');
          return;
        }
        if (mode === 'landmarks') {
          this.activeListFilter = 'landmarks';
          this._renderList();
          this._setRailActive('landmarks');
          this.openSheet('list', 'UP Landmarks & Halls');
          return;
        }
        this.activeListFilter = 'all';
        this._renderList();
        this._setRailActive('explore');
        this.openSheet('list', 'Explore UP Diliman');
      });
    });

    this._el.railTraffic.addEventListener('click', () => this._toggleTrafficState());
    this._el.toggleTraffic.addEventListener('click', () => this._toggleTrafficState());

    this._el.railHome.addEventListener('click', () => {
      this.closeSheet();
      this.callbacks.onClearSelection?.();
      this.callbacks.onCameraPreset?.('overview');
      document.querySelectorAll('[data-preset]').forEach(b => {
        b.classList.toggle('active', b.dataset.preset === 'overview');
      });
    });

    this._el.sheetClose.addEventListener('click', () => {
      const wasPlace = !this._el.sheetPlace.hidden;
      this.closeSheet();
      if (wasPlace) {
        this.callbacks.onClearSelection?.();
      }
    });

    this._el.sheetGrabber?.addEventListener('click', () => {
      this._el.sideSheet.classList.toggle('sheet-expanded');
    });

    let swipeY = null;
    this._el.sheetGrabber?.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) swipeY = e.touches[0].clientY;
    }, { passive: true });
    this._el.sheetGrabber?.addEventListener('touchend', (e) => {
      if (swipeY == null || e.changedTouches.length === 0) return;
      const dy = e.changedTouches[0].clientY - swipeY;
      swipeY = null;
      if (dy < -36) {
        this._el.sideSheet.classList.add('sheet-expanded');
      } else if (dy > 44) {
        if (this._el.sideSheet.classList.contains('sheet-expanded')) {
          this._el.sideSheet.classList.remove('sheet-expanded');
        } else {
          const wasPlace = !this._el.sheetPlace.hidden;
          this.closeSheet();
          if (wasPlace) this.callbacks.onClearSelection?.();
        }
      }
    }, { passive: true });

    // Search bar
    this._el.searchInput.addEventListener('input', () => {
      const q = this._el.searchInput.value.trim().toLowerCase();
      this._el.searchClear.hidden = q.length === 0;
      if (!q) {
        this._el.searchResults.hidden = true;
        this._el.searchBar.classList.remove('has-dropdown');
        return;
      }
      const numQ = Number.parseInt(q.replace('#', ''), 10);
      const matches = BUILDINGS.filter(b => {
        if (!Number.isNaN(numQ) && b.upcatNo === numQ) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          b.shortName.toLowerCase().includes(q) ||
          b.abbr.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q)
        );
      }).slice(0, 8);

      this._renderSearchResults(matches);
    });

    this._el.searchClear.addEventListener('click', () => {
      this._el.searchInput.value = '';
      this._el.searchClear.hidden = true;
      this._el.searchResults.hidden = true;
      this._el.searchBar.classList.remove('has-dropdown');
    });

    this._el.openDirectionsBtn.addEventListener('click', () => {
      this._setRailActive('directions');
      this.openSheet('directions', 'Directions');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#search-bar')) {
        this._el.searchResults.hidden = true;
        this._el.searchBar.classList.remove('has-dropdown');
      }
      if (!e.target.closest('.layers-anchor')) {
        this._el.layersPopover.hidden = true;
        this._el.layersBtn.setAttribute('aria-expanded', 'false');
      }
    });

    // Place Details actions
    this._el.infoTo.addEventListener('click', () => {
      if (!this.selectedId) return;
      this._el.navEnd.value = this.selectedId;
      this._setRailActive('directions');
      this.openSheet('directions', 'Directions');
      if (this._el.navStart.value) this._triggerRoute();
    });

    this._el.infoFrom.addEventListener('click', () => {
      if (!this.selectedId) return;
      this._el.navStart.value = this.selectedId;
      this._setRailActive('directions');
      this.openSheet('directions', 'Directions');
      if (this._el.navEnd.value) this._triggerRoute();
    });

    this._el.infoFocus.addEventListener('click', () => {
      if (this.selectedId) this.callbacks.onSelectBuilding?.(this.selectedId);
    });

    // Directions actions
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.travelMode = btn.dataset.mode;
        if (this._el.navStart.value && this._el.navEnd.value) this._triggerRoute();
      });
    });

    this._el.navFind.addEventListener('click', () => this._triggerRoute());
    this._el.navSwap.addEventListener('click', () => {
      const t = this._el.navStart.value;
      this._el.navStart.value = this._el.navEnd.value;
      this._el.navEnd.value = t;
      if (this._el.navStart.value && this._el.navEnd.value) this._triggerRoute();
    });
    this._el.navClear.addEventListener('click', () => {
      this._el.navStart.value = '';
      this._el.navEnd.value = '';
      this._el.routeSummary.hidden = true;
      this.callbacks.onClearRoute?.();
    });

    // Layers Popover
    this._el.layersBtn.addEventListener('click', () => {
      const opening = this._el.layersPopover.hidden;
      this._el.layersPopover.hidden = !opening;
      this._el.layersBtn.setAttribute('aria-expanded', String(opening));
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onCameraPreset?.(btn.dataset.preset);
      });
    });

    document.querySelectorAll('[data-light]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-light]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onLighting?.(btn.dataset.light);
      });
    });

    document.querySelectorAll('[data-detail-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.detailMode;
        this.setDetailModeActive(mode);
        this.callbacks.onDetailMode?.(mode);
      });
    });

    this._el.toggleLabels.addEventListener('click', () => {
      const next = !this._el.toggleLabels.classList.contains('active');
      this._el.toggleLabels.classList.toggle('active', next);
      this.callbacks.onToggleLabels?.(next);
    });

    this._el.toggleIkot.addEventListener('click', () => {
      const next = !this._el.toggleIkot.classList.contains('active');
      this._el.toggleIkot.classList.toggle('active', next);
      this.callbacks.onToggleIkot?.(next);
    });

    this._el.togglePerf?.addEventListener('click', () => {
      const next = !this._el.togglePerf.classList.contains('active');
      this._el.togglePerf.classList.toggle('active', next);
      this.callbacks.onTogglePerf?.(next);
    });

    // Bottom-right controls, Pegman drag-and-drop & Creator credits
    let pegDrag = null;
    this._el.streetviewBtn?.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      pegDrag = { startX: e.clientX, startY: e.clientY, lastX: e.clientX, dragging: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (!pegDrag) return;
      const dist = Math.hypot(e.clientX - pegDrag.startX, e.clientY - pegDrag.startY);
      if (!pegDrag.dragging && dist >= 6) {
        pegDrag.dragging = true;
        if (this._el.pegmanGhost) this._el.pegmanGhost.hidden = false;
        this.callbacks.onPegmanDragStart?.();
      }
      if (pegDrag.dragging) {
        const tilt = Math.max(-18, Math.min(18, (e.clientX - pegDrag.lastX) * 1.4));
        pegDrag.lastX = e.clientX;
        if (this._el.pegmanGhost) {
          this._el.pegmanGhost.style.left = `${e.clientX}px`;
          this._el.pegmanGhost.style.top = `${e.clientY}px`;
          this._el.pegmanGhost.style.transform = `translate(-50%, -85%) rotate(${tilt.toFixed(1)}deg)`;
        }
        this.callbacks.onPegmanDragMove?.(e.clientX, e.clientY);
      }
    });
    const finishPegDrag = (e, cancelled = false) => {
      if (!pegDrag) return;
      const wasDragging = pegDrag.dragging;
      pegDrag = null;
      if (this._el.pegmanGhost) this._el.pegmanGhost.hidden = true;
      if (!wasDragging) {
        if (!cancelled) this.callbacks.onToggleStreetView?.();
      } else {
        this.callbacks.onPegmanDrop?.(e.clientX, e.clientY, cancelled);
      }
    };
    window.addEventListener('pointerup', (e) => finishPegDrag(e, false));
    window.addEventListener('pointercancel', (e) => finishPegDrag(e, true));

    this._el.recenterBtn?.addEventListener('click', () => this.callbacks.onResetOverview?.());
    this._el.svExitBtn?.addEventListener('click', () => this.callbacks.onExitStreetView?.());
    this._el.compassBtn.addEventListener('click', () => this.callbacks.onResetNorth?.());
    this._el.zoomIn.addEventListener('click', () => this.callbacks.onZoom?.(0.75));
    this._el.zoomOut.addEventListener('click', () => this.callbacks.onZoom?.(1.33));
    this._el.tiltBtn.addEventListener('click', () => {
      const mode = this.callbacks.onToggleTilt?.();
      if (mode) {
        this._el.tiltBtn.textContent = mode;
        this._el.tiltBtn.classList.toggle('active', mode === '3D');
      }
    });

    this._el.creatorBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const opening = this._el.creditsPopover.hidden;
      this._el.creditsPopover.hidden = !opening;
      this._el.creatorBtn.setAttribute('aria-expanded', String(opening));
    });

    document.addEventListener('click', (e) => {
      if (this._el.creditsPopover && !this._el.creditsPopover.hidden) {
        if (!e.target.closest('.creator-anchor')) {
          this._el.creditsPopover.hidden = true;
          this._el.creatorBtn?.setAttribute('aria-expanded', 'false');
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this._el.searchResults.hidden = true;
        this._el.searchBar.classList.remove('has-dropdown');
        this._el.layersPopover.hidden = true;
        if (this._el.creditsPopover) {
          this._el.creditsPopover.hidden = true;
          this._el.creatorBtn?.setAttribute('aria-expanded', 'false');
        }
        this.closeSheet();
        this.callbacks.onClearSelection?.();
      }
    });
  }

  setDetailModeActive(mode) {
    document.querySelectorAll('[data-detail-mode]').forEach((b) => {
      const active = b.dataset.detailMode === mode;
      b.classList.toggle('active', active);
      if (b.hasAttribute('aria-selected')) {
        b.setAttribute('aria-selected', String(active));
      }
    });
    if (this._el.tiltBtn) {
      const is2d = mode === 'flat2d';
      this._el.tiltBtn.textContent = is2d ? '2D' : '3D';
      this._el.tiltBtn.classList.toggle('active', !is2d);
    }
  }

  _renderSearchResults(matches) {
    this._el.searchResults.innerHTML = '';
    if (matches.length === 0) {
      this._el.searchResults.innerHTML = '<div class="item-sub" style="padding:10px 18px;">No matching places in UP Diliman.</div>';
      this._el.searchResults.hidden = false;
      this._el.searchBar.classList.add('has-dropdown');
      return;
    }

    for (const b of matches) {
      const cat = CATEGORIES[b.category];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'search-item';
      const badge = b.upcatNo != null
        ? `<span class="upcat-num">${b.upcatNo}</span>`
        : `<span class="chip-dot" style="background:${cat.color};margin:0 8px;"></span>`;
      item.innerHTML = `
        ${badge}
        <div>
          <div class="item-title">${b.name}</div>
          <div class="item-sub">${b.abbr} &middot; ${b.area}</div>
        </div>
      `;
      item.addEventListener('click', () => {
        this._el.searchResults.hidden = true;
        this._el.searchBar.classList.remove('has-dropdown');
        this._el.searchInput.value = b.shortName;
        this._el.searchClear.hidden = false;
        this.callbacks.onSelectBuilding?.(b.id);
      });
      this._el.searchResults.appendChild(item);
    }
    this._el.searchResults.hidden = false;
    this._el.searchBar.classList.add('has-dropdown');
  }

  setStreetViewActive(active) {
    this._el.streetviewBtn?.classList.toggle('active', Boolean(active));
    if (this._el.svBanner) {
      this._el.svBanner.hidden = !active;
    }
  }

  _triggerRoute() {
    const startId = this._el.navStart.value;
    const endId = this._el.navEnd.value;
    if (!startId || !endId) return;
    this.callbacks.onComputeRoute?.(startId, endId, this.travelMode);
  }

  showBuildingInfo(id) {
    const b = BUILDING_MAP[id];
    if (!b) return;
    this.selectedId = id;
    const cat = CATEGORIES[b.category];

    if (b.photo && b.photo.url) {
      this._el.infoPhoto.src = b.photo.url;
      this._el.infoPhoto.alt = b.name;
      this._el.infoPhoto.hidden = false;
      this._el.placeHero?.classList.add('has-photo');
      const credit = b.photo.credit || b.photo.attribution;
      if (credit) {
        this._el.infoPhotoCredit.textContent = credit;
        this._el.infoPhotoCredit.title = b.photo.title || b.name;
        this._el.infoPhotoCredit.hidden = false;
      } else {
        this._el.infoPhotoCredit.hidden = true;
      }
    } else {
      this._el.infoPhoto.hidden = true;
      this._el.infoPhoto.removeAttribute('src');
      this._el.infoPhotoCredit.hidden = true;
      this._el.placeHero?.classList.remove('has-photo');
    }

    if (b.upcatNo != null) {
      this._el.infoUpcat.textContent = `UPCAT Venue #${String(b.upcatNo).padStart(2, '0')}`;
      this._el.infoUpcat.hidden = false;
    } else {
      this._el.infoUpcat.hidden = true;
    }

    this._el.infoName.textContent = b.name;
    this._el.infoCat.textContent = cat.label;
    this._el.infoAbbr.textContent = b.abbr;
    this._el.infoArea.textContent = b.area;
    this._el.infoDesc.textContent = b.description;

    this._setRailActive(null);
    this.openSheet('place', 'Campus Place');
  }

  clearSelectionUI() {
    this.selectedId = null;
    if (!this._el.sideSheet.hidden && !this._el.sheetPlace.hidden) {
      this.closeSheet();
    }
  }

  showRouteSummary(route) {
    if (!route) {
      this._el.routeSummary.innerHTML = '<strong>No path found</strong> for this mode.';
      this._el.routeSummary.hidden = false;
      return;
    }
    const distLabel = route.distanceMeters >= 1000
      ? `${(route.distanceMeters / 1000).toFixed(2)} km`
      : `${route.distanceMeters} m`;
    const modeLabel = route.mode === 'drive' ? 'Drive' : 'Walk';
    const snapNote = route.usedPedestrianSnap
      ? '<div class="route-roads" style="margin-top:4px;">Pedestrian zone — fallback to walk path.</div>'
      : '';
    const via = route.roadNames.length > 0 ? `Via ${route.roadNames.join(' → ')}` : 'Direct campus access';

    this._el.routeSummary.innerHTML = `
      <div class="route-metrics">${route.durationMinutes} min (${distLabel}) &middot; ${modeLabel}</div>
      <div class="route-roads">${via}</div>
      ${snapNote}
    `;
    this._el.routeSummary.hidden = false;
  }

  updateCameraReadout(azimuthRad, lat, lon, metersPerPixel) {
    const deg = (azimuthRad * 180) / Math.PI;
    this._el.compassSvg.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    if (lat != null && lon != null && this._el.coordReadout) {
      this._el.coordReadout.textContent = `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`;
    }
    if (metersPerPixel > 0 && this._el.scaleLabel && this._el.scaleLine) {
      const steps = [10, 20, 50, 100, 200, 500, 1000, 2000];
      let chosen = steps[steps.length - 1];
      let px = 80;
      for (const m of steps) {
        const w = m / metersPerPixel;
        if (w >= 48 && w <= 112) {
          chosen = m;
          px = w;
          break;
        }
        if (w > 112) {
          chosen = m;
          px = Math.min(112, Math.max(48, w));
          break;
        }
      }
      this._el.scaleLabel.textContent = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} m`;
      this._el.scaleLine.style.width = `${Math.round(px)}px`;
    }
  }
}
