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

  let ui;
  let buildingBuilder;
  let labelManager;

  const sceneMgr = new SceneManager(canvas, {
    onCameraUpdate: (azimuth, lat, lon) => {
      ui?.updateCameraReadout(azimuth, lat, lon);
    },
    onLightingChange: (mode) => {
      const isNight = mode === 'night';
      buildingBuilder?.setNightMode(isNight);
      document.body.classList.toggle('theme-night', isNight);
    }
  });

  const textures = new TextureFactory();
  const terrainBuilder = new TerrainBuilder(sceneMgr.scene, textures);
  const roadBuilder = new RoadBuilder(sceneMgr.scene, textures);
  new BarrierBuilder(sceneMgr.scene, textures);
  new FoliageBuilder(sceneMgr.scene);
  const trafficAnimator = new TrafficAnimator(sceneMgr.scene);
  trafficAnimator.setVisible(false);
  const routeVisualizer = new RouteVisualizer(sceneMgr.scene);

  function selectBuilding(id) {
    const b = BUILDING_MAP[id];
    if (!b) return;
    buildingBuilder.setSelected(id);
    labelManager.setSelected(id);
    ui.showBuildingInfo(id);

    const target = new THREE.Vector3(b.cx, getElevation(b.cx, b.cz) + 0.5, b.cz);
    const offset = new THREE.Vector3(-13, 16, 22);
    sceneMgr.flyTo(target, offset, 720);
  }

  function clearSelection() {
    buildingBuilder.setSelected(null);
    labelManager.setSelected(null);
    ui.clearSelectionUI();
  }

  buildingBuilder = new BuildingBuilder(sceneMgr.scene, sceneMgr.camera, canvas, textures, {
    onSelect: selectBuilding,
    onDeselect: clearSelection
  });

  labelManager = new LabelManager(labelsLayer, sceneMgr.camera, canvas, selectBuilding);

  ui = new UIController({
    onSelectBuilding: selectBuilding,
    onClearSelection: () => {
      buildingBuilder.setSelected(null);
      labelManager.setSelected(null);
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
      }
    },
    onClearRoute: () => {
      routeVisualizer.clear();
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
    },
    onToggleLabels: (visible) => {
      labelManager.setVisible(visible);
    },
    onToggleIkot: (visible) => {
      trafficAnimator.setVisible(visible);
    },
    onResetNorth: () => {
      sceneMgr.resetNorth();
    },
    onZoom: (factor) => {
      sceneMgr.zoomBy(factor);
    },
    onToggleTilt: () => sceneMgr.toggle2D3D()
  });

  sceneMgr.onTick((dt, elapsed, cameraMoved) => {
    terrainBuilder.update(elapsed);
    buildingBuilder.update(dt, elapsed);
    trafficAnimator.update(elapsed);
    routeVisualizer.update(elapsed);
    labelManager.update(cameraMoved);
  });

  const params = new URLSearchParams(window.location.search);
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

  sceneMgr.start();

  // Diagnostics helper for verifying draw calls, FPS, and street-level camera placement
  window.__UPD_MAP__ = {
    getStats: () => sceneMgr.getRenderStats(),
    selectBuilding,
    setView(px, py, pz, tx, ty, tz) {
      sceneMgr._flyAnim = null;
      sceneMgr.camera.position.set(px, py, pz);
      sceneMgr.controls.target.set(tx, ty, tz);
      sceneMgr.controls.update();
    },
    getElevation
  };
}

initApp();
