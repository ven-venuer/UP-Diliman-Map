import * as THREE from 'three';
import { BUILDING_MAP } from './data/campusCatalog.js';
import { getElevation } from './data/elevation.js';
import { findPath } from './routing/Pathfinder.js';
import { SceneManager } from './scene/SceneManager.js';
import { TextureFactory } from './scene/TextureFactory.js';
import { TerrainBuilder } from './scene/TerrainBuilder.js';
import { RoadBuilder } from './scene/RoadBuilder.js';
import { BarrierBuilder } from './scene/BarrierBuilder.js';
import { BuildingBuilder } from './scene/BuildingBuilder.js';
import { FoliageBuilder } from './scene/FoliageBuilder.js';
import { TrafficAnimator } from './scene/TrafficAnimator.js';
import { LabelManager } from './scene/LabelManager.js';
import { RouteVisualizer } from './scene/RouteVisualizer.js';
import { UIController } from './ui/UIController.js';

function initApp() {
  const canvas = document.getElementById('scene-canvas');
  const labelsLayer = document.getElementById('labels-layer');
  const perfHud = document.getElementById('perf-hud');

  let ui;
  let buildingBuilder;
  let labelManager;

  const sceneMgr = new SceneManager(canvas, {
    onCameraUpdate: (azimuth, lat, lon, metersPerPixel) => {
      ui?.updateCameraReadout(azimuth, lat, lon, metersPerPixel);
    },
    onLightingChange: (mode) => {
      const isNight = mode === 'night';
      buildingBuilder?.setNightMode(isNight);
      document.body.classList.toggle('theme-night', isNight);
    },
    onStreetViewChange: (active) => {
      ui?.setStreetViewActive(active);
    },
    onPerfUpdate: ({ fps, frameMs, renderMs, calls, triangles, idle }) => {
      if (!perfHud) return;
      const trisK = `${Math.round(triangles / 1000)}k`;
      perfHud.textContent = idle
        ? `IDLE · last ${frameMs.toFixed(1)}ms (cpu ${renderMs.toFixed(1)}ms) · ${calls} DC · ${trisK} tris`
        : `${fps} FPS · ${frameMs.toFixed(1)}ms (cpu ${renderMs.toFixed(1)}ms) · ${calls} DC · ${trisK} tris`;
    }
  });

  const textures = new TextureFactory();
  const terrainBuilder = new TerrainBuilder(sceneMgr.scene, textures);
  const roadBuilder = new RoadBuilder(sceneMgr.scene, textures);
  const barrierBuilder = new BarrierBuilder(sceneMgr.scene, textures);
  const foliageBuilder = new FoliageBuilder(sceneMgr.scene, () => sceneMgr.requestRender());
  window.addEventListener('upd-asset-loaded', () => sceneMgr.requestRender());
  const trafficAnimator = new TrafficAnimator(sceneMgr.scene);
  trafficAnimator.setVisible(false);
  const routeVisualizer = new RouteVisualizer(sceneMgr.scene);
  sceneMgr.setRoadSnapper((x, z, maxDist) => roadBuilder.findNearestRoad(x, z, maxDist));

  function selectBuilding(id) {
    const b = BUILDING_MAP[id];
    if (!b) return;
    buildingBuilder.setSelected(id);
    labelManager.setSelected(id);
    ui.showBuildingInfo(id);
    sceneMgr.setContinuousRender('selection', true);

    const target = new THREE.Vector3(b.cx, getElevation(b.cx, b.cz) + 0.5, b.cz);
    const offset = new THREE.Vector3(-13, 16, 22);
    sceneMgr.flyTo(target, offset, 720);
  }

  function clearSelection() {
    buildingBuilder.setSelected(null);
    labelManager.setSelected(null);
    ui.clearSelectionUI();
    sceneMgr.setContinuousRender('selection', false);
    sceneMgr.requestRender();
  }

  const detailState = {
    current: 'high3d',
    from: 'high3d',
    to: 'high3d',
    active: false,
    startAt: 0,
    duration: 850
  };

  const isCarto = (m) => m === 'flat2d' || m === 'blocks3d';
  const modeShadow = (m) => (m === 'high3d' ? 1.0 : m === 'blocks3d' ? 0.45 : 0.0);
  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const fadeMatCache = new WeakMap();
  const getGroupFadeMats = (group) => {
    if (fadeMatCache.has(group)) return fadeMatCache.get(group);
    const list = [];
    const seen = new Set();
    group.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        list.push({ mat: m, origTransparent: m.transparent, origOpacity: m.opacity ?? 1 });
      }
    });
    fadeMatCache.set(group, list);
    return list;
  };

  const setGroupFade = (group, fade) => {
    if (fade <= 0.01) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const mats = getGroupFadeMats(group);
    if (fade >= 0.999) {
      for (const entry of mats) {
        entry.mat.transparent = entry.origTransparent;
        entry.mat.opacity = entry.origOpacity;
      }
      return;
    }
    for (const entry of mats) {
      entry.mat.transparent = true;
      entry.mat.opacity = entry.origOpacity * fade;
    }
  };

  function applyWorldFlatness(cartoAlpha, shadowStrength = 1 - cartoAlpha) {
    terrainBuilder.setCartoBlend(cartoAlpha);
    sceneMgr.setCartoAtmosphere(cartoAlpha, shadowStrength);
    const roadFade = 1 - smoothstep(0.08, 0.72, cartoAlpha);
    const propFade = 1 - smoothstep(0.0, 0.58, cartoAlpha);
    const scaleY = Math.max(0.005, 1 - cartoAlpha * 0.995);
    roadBuilder.group.scale.y = scaleY;
    setGroupFade(roadBuilder.group, roadFade);
    foliageBuilder.group.scale.y = scaleY;
    setGroupFade(foliageBuilder.group, propFade);
    barrierBuilder.group.scale.y = scaleY;
    setGroupFade(barrierBuilder.group, propFade);
  }

  function setDetailMode(mode, { instant = false } = {}) {
    if (!['flat2d', 'blocks3d', 'high3d'].includes(mode)) return;
    if (mode !== 'high3d' && sceneMgr.isStreetView()) {
      sceneMgr.exitStreetView({ restoreCamera: false, animate: false });
    }
    const prev = detailState.active ? detailState.to : detailState.current;
    buildingBuilder.prepareDetailMode(mode);
    if (isCarto(mode) || isCarto(prev)) {
      terrainBuilder.prepareCartoBasemap();
    }
    labelManager?.setDetailMode(mode);
    sceneMgr.setFlatMode(isCarto(mode));
    ui?.setDetailModeActive(mode);

    if (mode === 'flat2d') {
      sceneMgr.setTiltTarget(0.085, instant ? 0 : 880);
    } else if (prev === 'flat2d') {
      sceneMgr.setTiltTarget(0.90, instant ? 0 : 880);
    }

    if (instant || prev === mode) {
      detailState.active = false;
      detailState.current = mode;
      detailState.from = mode;
      detailState.to = mode;
      buildingBuilder.applyDetailModeTransition(mode, mode, 1);
      applyWorldFlatness(isCarto(mode) ? 1 : 0, modeShadow(mode));
      sceneMgr.setContinuousRender('viewMode', false);
      sceneMgr.requestShadowUpdate();
      sceneMgr.requestRender();
      return;
    }

    detailState.from = prev;
    detailState.to = mode;
    detailState.active = true;
    detailState.startAt = performance.now();
    sceneMgr.setContinuousRender('viewMode', true);
  }

  buildingBuilder = new BuildingBuilder(sceneMgr.scene, sceneMgr.camera, canvas, textures, {
    onSelect: selectBuilding,
    onDeselect: clearSelection,
    onRequestRender: () => sceneMgr.requestRender()
  });
  sceneMgr.setBuildingCollider((x, z, pad) =>
    buildingBuilder.getBuildingRoofAt(x, z, pad, isCarto(detailState.active ? detailState.to : detailState.current))
  );

  labelManager = new LabelManager(labelsLayer, sceneMgr.camera, canvas, selectBuilding);

  ui = new UIController({
    onSelectBuilding: selectBuilding,
    onResetOverview: () => sceneMgr.setPreset('overview'),
    onClearSelection: () => {
      buildingBuilder.setSelected(null);
      labelManager.setSelected(null);
      sceneMgr.setContinuousRender('selection', false);
      sceneMgr.requestRender();
    },
    onCategoryFilter: (activeCategories) => {
      buildingBuilder.applyCategoryFilter(activeCategories);
      labelManager.applyCategoryFilter(activeCategories);
      sceneMgr.requestShadowUpdate();
    },
    onComputeRoute: (startId, endId, mode) => {
      const route = findPath(startId, endId, mode);
      ui.showRouteSummary(route);
      if (route) {
        routeVisualizer.showRoute(route);
        sceneMgr.setContinuousRender('route', true);
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const pt of route.points) {
          minX = Math.min(minX, pt.x);
          maxX = Math.max(maxX, pt.x);
          minZ = Math.min(minZ, pt.z);
          maxZ = Math.max(maxZ, pt.z);
        }
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const span = Math.max(20, Math.hypot(maxX - minX, maxZ - minZ));
        sceneMgr.flyTo(
          new THREE.Vector3(cx, getElevation(cx, cz), cz),
          new THREE.Vector3(-span * 0.42, span * 0.68 + 10, span * 0.65 + 12),
          780
        );
      } else {
        sceneMgr.setContinuousRender('route', false);
        sceneMgr.requestRender();
      }
    },
    onClearRoute: () => {
      routeVisualizer.clear();
      sceneMgr.setContinuousRender('route', false);
      sceneMgr.requestRender();
    },
    onCameraPreset: (preset) => {
      sceneMgr.setPreset(preset);
    },
    onLighting: (mode) => {
      sceneMgr.setLighting(mode);
    },
    onToggleTraffic: (visible) => {
      roadBuilder.setTrafficOverlay(visible);
      terrainBuilder.setTrafficOverlay(visible);
      labelManager.setTrafficMode(visible);
      sceneMgr.requestRender();
    },
    onToggleLabels: (visible) => {
      labelManager.setVisible(visible);
      sceneMgr.requestRender();
    },
    onToggleIkot: (visible) => {
      trafficAnimator.setVisible(visible);
      sceneMgr.setContinuousRender('ikot', visible);
    },
    onTogglePerf: (visible) => {
      if (perfHud) perfHud.hidden = !visible;
    },
    onResetNorth: () => {
      sceneMgr.resetNorth();
    },
    onZoom: (factor) => {
      sceneMgr.zoomBy(factor);
    },
    onToggleTilt: () => sceneMgr.toggle2D3D(),
    onDetailMode: (mode) => setDetailMode(mode),
    onToggleStreetView: () => {
      if (sceneMgr.isStreetView()) {
        sceneMgr.exitStreetView({ restoreCamera: true, animate: true });
      } else {
        const activeMode = detailState.active ? detailState.to : detailState.current;
        if (activeMode !== 'high3d') setDetailMode('high3d', { instant: true });
        const snap = roadBuilder.findNearestRoad(sceneMgr.controls.target.x, sceneMgr.controls.target.z, 30);
        const sx = snap ? snap.x : sceneMgr.controls.target.x;
        const sz = snap ? snap.z : sceneMgr.controls.target.z;
        const dx = sx - sceneMgr.camera.position.x;
        const dz = sz - sceneMgr.camera.position.z;
        const headingDeg = snap ? snap.headingDeg : THREE.MathUtils.radToDeg(Math.atan2(dx, -dz));
        sceneMgr.enterStreetView(sx, sz, headingDeg, 4, 68, 0.34, { animate: true });
      }
    },
    onPegmanDragStart: () => {
      const activeMode = detailState.active ? detailState.to : detailState.current;
      roadBuilder.setStreetViewOverlay(true, isCarto(activeMode));
      sceneMgr.requestRender();
    },
    onPegmanDragMove: (clientX, clientY) => {
      const hit = sceneMgr.raycastGround(clientX, clientY, 0);
      const snap = hit ? roadBuilder.findNearestRoad(hit.x, hit.z, 18) : null;
      if (snap) {
        const activeMode = detailState.active ? detailState.to : detailState.current;
        sceneMgr.showPegmanDropMarker(snap.x, snap.z, isCarto(activeMode));
      } else {
        sceneMgr.hidePegmanDropMarker();
      }
    },
    onPegmanDrop: (clientX, clientY, cancelled) => {
      roadBuilder.setStreetViewOverlay(false);
      sceneMgr.hidePegmanDropMarker();
      if (cancelled) return;
      const hit = sceneMgr.raycastGround(clientX, clientY, 0);
      const snap = hit ? roadBuilder.findNearestRoad(hit.x, hit.z, 18) : null;
      if (!snap) return;
      const activeMode = detailState.active ? detailState.to : detailState.current;
      if (activeMode !== 'high3d') setDetailMode('high3d', { instant: true });
      sceneMgr.enterStreetView(snap.x, snap.z, snap.headingDeg, 4, 68, 0.34, { animate: true });
    },
    onExitStreetView: () => {
      sceneMgr.exitStreetView({ restoreCamera: true, animate: true });
    }
  });

  sceneMgr.onTick((dt, elapsed, cameraMoved) => {
    if (detailState.active) {
      const rawT = Math.min(1, (performance.now() - detailState.startAt) / detailState.duration);
      const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      buildingBuilder.applyDetailModeTransition(detailState.from, detailState.to, eased);

      const fromCarto = isCarto(detailState.from) ? 1 : 0;
      const toCarto = isCarto(detailState.to) ? 1 : 0;
      const fromShadow = modeShadow(detailState.from);
      const toShadow = modeShadow(detailState.to);
      applyWorldFlatness(
        fromCarto + (toCarto - fromCarto) * eased,
        fromShadow + (toShadow - fromShadow) * eased
      );

      if (rawT >= 1) {
        detailState.active = false;
        detailState.current = detailState.to;
        labelManager.markDirty();
        sceneMgr.setContinuousRender('viewMode', false);
        sceneMgr.requestShadowUpdate();
      }
    }
    terrainBuilder.update(elapsed);
    buildingBuilder.update(dt, elapsed);
    trafficAnimator.update(elapsed);
    routeVisualizer.update(elapsed);
    labelManager.update(cameraMoved);
  });

  const params = new URLSearchParams(window.location.search);
  if (perfHud && (params.get('perf') === '1' || params.get('debug') === '1')) {
    perfHud.hidden = false;
    document.getElementById('toggle-perf')?.classList.add('active');
  }
  const modeParam = params.get('mode');
  if (modeParam) {
    setDetailMode(modeParam, { instant: true });
  }
  if (params.get('labels') === '0') {
    labelManager.setVisible(false);
  }
  const camParam = params.get('cam');
  if (camParam) {
    const nums = camParam.split(',').map(Number);
    if (nums.length === 6 && nums.every(Number.isFinite)) {
      const [px, pyOff, pz, tx, tyOff, tz] = nums;
      const baseY = getElevation(px, pz);
      sceneMgr._flyAnim = null;
      sceneMgr.camera.position.set(px, baseY + pyOff, pz);
      sceneMgr.controls.target.set(tx, baseY + tyOff, tz);
      sceneMgr.controls.enableDamping = false;
      sceneMgr.controls.update();
      sceneMgr.controls.enableDamping = true;
      labelManager.update(true);
    }
  }

  const svParam = params.get('sv');
  if (svParam) {
    const nums = svParam.split(',').map(Number);
    if (nums.length >= 2 && nums.every(Number.isFinite)) {
      const [sx, sz, heading = 0, pitch = 4, fov = 68, h = 0.34] = nums;
      sceneMgr.enterStreetView(sx, sz, heading, pitch, fov, h);
      labelManager.update(true);
    }
  }

  sceneMgr.start();

  const splash = document.getElementById('startup-splash');
  const skipIntro = Boolean(svParam || modeParam || params.get('instant') === '1');
  if (skipIntro) {
    if (splash) splash.remove();
  } else {
    sceneMgr.playStartupFlyIn();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (splash) {
          splash.classList.add('is-done');
          setTimeout(() => splash.remove(), 520);
        }
      });
    });
  }

  // Staggered background pre-warming so first switch to 2D Flat / 3D Blocks is instant
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 120));
  setTimeout(() => idle(() => terrainBuilder.prepareCartoBasemap()), 350);
  setTimeout(() => idle(() => buildingBuilder.prewarmMode('flat2d')), 700);
  setTimeout(() => idle(() => buildingBuilder.prewarmMode('blocks3d')), 1050);

  // Diagnostics helper for verifying draw calls, FPS, and street-level camera placement
  window.__UPD_MAP__ = {
    getStats: () => sceneMgr.getRenderStats(),
    selectBuilding,
    setDetailMode,
    setView(px, py, pz, tx, ty, tz) {
      sceneMgr._flyAnim = null;
      sceneMgr.camera.position.set(px, py, pz);
      sceneMgr.controls.target.set(tx, ty, tz);
      sceneMgr.controls.update();
      sceneMgr.requestRender();
    },
    enterStreetView: (x, z, heading = 0, pitch = 4, fov = 68, h = 0.34) =>
      sceneMgr.enterStreetView(x, z, heading, pitch, fov, h),
    exitStreetView: () => sceneMgr.exitStreetView(),
    getElevation
  };
}

initApp();
