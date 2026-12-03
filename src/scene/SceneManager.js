import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getElevation } from '../data/elevation.js';

export const CAMERA_PRESETS = {
  overview: {
    position: new THREE.Vector3(-42, 58, 78),
    target: new THREE.Vector3(6, 0, 4)
  },
  oval: {
    position: new THREE.Vector3(-24, 30, 42),
    target: new THREE.Vector3(10, 0, -6)
  },
  nsc: {
    position: new THREE.Vector3(18, 28, 86),
    target: new THREE.Vector3(38, 0, 48)
  },
  north: {
    position: new THREE.Vector3(-8, 32, -8),
    target: new THREE.Vector3(10, 0, -45)
  },
  topdown: {
    position: new THREE.Vector3(4, 152, 16),
    target: new THREE.Vector3(4, 0, 4)
  }
};

const LIGHTING_PRESETS = {
  day: {
    sky: 0xe6eef6,
    fog: 0xe6eef6,
    fogDensity: 0.0018,
    hemiSky: 0xcbe4fa,
    hemiGround: 0x5c7f5a,
    hemiIntensity: 1.08,
    sunColor: 0xfff8e7,
    sunIntensity: 2.2,
    sunPos: new THREE.Vector3(72, 108, 65),
    exposure: 1.05
  },
  golden: {
    sky: 0xfadbb5,
    fog: 0xfadbb5,
    fogDensity: 0.0022,
    hemiSky: 0xfdba74,
    hemiGround: 0x3b4942,
    hemiIntensity: 0.96,
    sunColor: 0xff9e5e,
    sunIntensity: 2.45,
    sunPos: new THREE.Vector3(-105, 42, 68),
    exposure: 1.02
  },
  night: {
    sky: 0x0b1220,
    fog: 0x0b1220,
    fogDensity: 0.0028,
    hemiSky: 0x3b5998,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.72,
    sunColor: 0x93c5fd,
    sunIntensity: 0.88,
    sunPos: new THREE.Vector3(-60, 88, -50),
    exposure: 1.15
  }
};

export class SceneManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this._lightingMode = 'day';
    this._cartoBgColor = new THREE.Color(0xf1f3f4);
    this._tmpBgColor = new THREE.Color();
    this.scene.background = new THREE.Color(LIGHTING_PRESETS.day.sky);
    this.scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.day.fog, LIGHTING_PRESETS.day.fogDensity);

    const isMobile =
      (typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768)) ||
      false;

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.06, 650);
    this.camera.position.copy(CAMERA_PRESETS.overview.position);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.15));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Static campus shadows do not need re-rendering every frame
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS.day.exposure;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(CAMERA_PRESETS.overview.target);
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.ROTATE
    };
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 195;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.015;
    this.controls.minPolarAngle = 0.08;
    this.controls.panSpeed = 1.15;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 1.25;
    if (isMobile) {
      this.controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE
      };
    }

    this._isMobile = isMobile;
    this._needsRender = true;
    this._activeAnimations = new Set();
    this._renderCount = 0;
    this._hasLastCam = false;
    this._lastCam = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0 };
    this._lastActiveRenderAt = 0;
    this._prevRenderedFrame = false;
    this._avgRenderMs = 0;
    this._avgFrameMs = 16.7;
    this._lastPerfEmit = 0;
    this._lastIdleEmitted = null;

    this.controls.addEventListener('start', () => {
      this._flyAnim = null;
      this.requestRender();
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this._setupLights();
    this._flyAnim = null;
    this._streetView = null;
    this._svAnim = null;
    this._svGlide = null;
    this._roadSnapper = null;
    this._buildingCollider = null;
    this._isFlatMode = false;
    this._svKeys = new Set();
    this._setupStreetViewMarkers();
    this._bindStreetViewEvents();
    this._tickListeners = [];
    this._lightingMode = 'day';
    this._clock = new THREE.Clock();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);

    this._raycaster = new THREE.Raycaster();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._dblHit = new THREE.Vector3();

    this._onMapPointerDown = () => {
      if (!this._streetView) this.canvas.classList.add('is-dragging');
    };
    this._onMapPointerUp = () => {
      this.canvas.classList.remove('is-dragging');
    };
    this._onMapDblClick = (e) => {
      if (this._streetView) return;
      const rect = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(ndc, this.camera);
      if (!this._raycaster.ray.intersectPlane(this._groundPlane, this._dblHit)) return;
      const nextTarget = new THREE.Vector3(
        THREE.MathUtils.clamp(this._dblHit.x, -135, 125),
        this.controls.target.y,
        THREE.MathUtils.clamp(this._dblHit.z, -100, 110)
      );
      const offset = this.camera.position.clone().sub(this.controls.target);
      const nextDist = THREE.MathUtils.clamp(offset.length() * 0.55, this.controls.minDistance, this.controls.maxDistance);
      offset.setLength(nextDist);
      this.flyTo(nextTarget, offset, 360);
    };
    this._onMapKeyDown = (e) => {
      if (this._streetView) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        this.zoomBy(0.72);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.zoomBy(1.38);
      }
    };
    this.canvas.addEventListener('pointerdown', this._onMapPointerDown);
    window.addEventListener('pointerup', this._onMapPointerUp);
    window.addEventListener('pointercancel', this._onMapPointerUp);
    this.canvas.addEventListener('dblclick', this._onMapDblClick);
    window.addEventListener('keydown', this._onMapKeyDown);

    this.controls.update();
  }

  _setupLights() {
    const p = LIGHTING_PRESETS.day;
    this.hemiLight = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(p.sunColor, p.sunIntensity);
    this.sunLight.position.copy(p.sunPos);
    this.sunLight.castShadow = true;
    const shadowSize = this._isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    const d = 112;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.35);
    this.fillLight.position.set(-75, 45, -75);
    this.scene.add(this.fillLight);
  }

  requestRender() {
    this._needsRender = true;
  }

  setContinuousRender(key, active) {
    if (active) {
      this._activeAnimations.add(key);
      this._needsRender = true;
    } else {
      this._activeAnimations.delete(key);
    }
  }

  requestShadowUpdate() {
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  setCartoAtmosphere(alpha, shadowStrength = 1 - alpha) {
    if (this.sunLight?.shadow) {
      this.sunLight.shadow.intensity = THREE.MathUtils.clamp(shadowStrength, 0, 1);
    }
    if (this._lightingMode === 'night') return;
    const preset = LIGHTING_PRESETS[this._lightingMode] || LIGHTING_PRESETS.day;
    const a = Math.max(0, Math.min(1, alpha));
    this._tmpBgColor.setHex(preset.sky).lerp(this._cartoBgColor, a);
    this.scene.background.copy(this._tmpBgColor);
    this.scene.fog.color.copy(this._tmpBgColor);
    this.scene.fog.density = preset.fogDensity * (1 - 0.65 * a);
  }

  setLighting(mode) {
    const preset = LIGHTING_PRESETS[mode] || LIGHTING_PRESETS.day;
    this._lightingMode = mode;
    this.scene.background.setHex(preset.sky);
    this.scene.fog.color.setHex(preset.fog);
    this.scene.fog.density = preset.fogDensity;

    this.hemiLight.color.setHex(preset.hemiSky);
    this.hemiLight.groundColor.setHex(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.sunLight.color.setHex(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.sunLight.position.copy(preset.sunPos);
    this.fillLight.intensity = mode === 'night' ? 0.25 : 0.35;

    this.renderer.toneMappingExposure = preset.exposure;

    const seenMats = new Set();
    this.scene.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || seenMats.has(mat) || !mat.userData?.dynamicNight) continue;
        seenMats.add(mat);
        if (mat.userData.isStreetLamp) {
          mat.emissiveIntensity = mode === 'night' ? 1.85 : mode === 'golden' ? 0.65 : 0.12;
        } else {
          mat.emissiveIntensity = mode === 'night' ? 0.55 : mode === 'golden' ? 0.18 : 0.0;
        }
      }
    });

    this.requestShadowUpdate();
    this.requestRender();
    this.callbacks.onLightingChange?.(mode);
  }

  getLightingMode() {
    return this._lightingMode;
  }

  flyTo(targetPos, cameraOffset = new THREE.Vector3(-18, 24, 28), durationMs = 760) {
    if (this._streetView) this.exitStreetView({ restoreCamera: false });
    const endTarget = targetPos.clone();
    const endPos = targetPos.clone().add(cameraOffset);
    this._flyAnim = {
      startTime: performance.now(),
      duration: durationMs,
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos,
      endTarget
    };
    this.requestRender();
  }

  setPreset(presetName) {
    if (this._streetView) this.exitStreetView({ restoreCamera: false });
    const preset = CAMERA_PRESETS[presetName];
    if (!preset) return;
    this._flyAnim = {
      startTime: performance.now(),
      duration: 780,
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: preset.position.clone(),
      endTarget: preset.target.clone()
    };
    this.requestRender();
  }

  resetNorth() {
    if (this._streetView) {
      this._streetView.yaw = 0;
      this._streetView.pitch = THREE.MathUtils.degToRad(4);
      this._applyStreetViewTransform();
      this.requestRender();
      return;
    }
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const dist = offset.length();
    const polar = Math.acos(THREE.MathUtils.clamp(offset.y / dist, -1, 1));
    const newOffset = new THREE.Vector3(
      0,
      dist * Math.cos(polar),
      Math.max(4, dist * Math.sin(polar))
    );
    this.flyTo(target, newOffset, 600);
  }

  zoomBy(factor) {
    if (this._streetView) {
      this._streetView.fov = THREE.MathUtils.clamp(this._streetView.fov * factor, 35, 95);
      this.camera.fov = this._streetView.fov;
      this.camera.updateProjectionMatrix();
      this.requestRender();
      return;
    }
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const dist = THREE.MathUtils.clamp(
      offset.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(dist);
    this.flyTo(target, offset, 240);
  }

  setTiltTarget(nextPolar, durationMs = 680) {
    if (this._streetView) this.exitStreetView({ restoreCamera: false });
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const dist = offset.length();
    const currentPolar = Math.acos(THREE.MathUtils.clamp(offset.y / dist, -1, 1));
    if (Math.abs(currentPolar - nextPolar) < 0.04) return;
    const horizAz = Math.atan2(offset.x, offset.z);
    const horizLen = dist * Math.sin(nextPolar);
    const newOffset = new THREE.Vector3(
      horizLen * Math.sin(horizAz),
      dist * Math.cos(nextPolar),
      horizLen * Math.cos(horizAz)
    );
    this.flyTo(target, newOffset, durationMs);
  }

  toggle2D3D() {
    if (this._streetView) this.exitStreetView({ restoreCamera: false });
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const dist = offset.length();
    const currentPolar = Math.acos(THREE.MathUtils.clamp(offset.y / dist, -1, 1));
    const isCurrently2D = currentPolar < 0.28;
    const nextPolar = isCurrently2D ? 0.92 : 0.085;
    const horizAz = Math.atan2(offset.x, offset.z);
    const horizLen = dist * Math.sin(nextPolar);
    const newOffset = new THREE.Vector3(
      horizLen * Math.sin(horizAz),
      dist * Math.cos(nextPolar),
      horizLen * Math.cos(horizAz)
    );
    this.flyTo(target, newOffset, 550);
    return isCurrently2D ? '3D' : '2D';
  }

  _setupStreetViewMarkers() {
    this._svGroundDisc = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.27, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    outer.rotation.x = -Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
    );
    inner.rotation.x = -Math.PI / 2;
    this._svGroundDisc.add(outer, inner);
    this._svGroundDisc.visible = false;
    this._svGroundDisc.renderOrder = 6;
    this.scene.add(this._svGroundDisc);

    this._pegmanDropRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.52, 28),
      new THREE.MeshBasicMaterial({ color: 0x00b4d8, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
    );
    this._pegmanDropRing.rotation.x = -Math.PI / 2;
    this._pegmanDropRing.visible = false;
    this._pegmanDropRing.renderOrder = 6;
    this.scene.add(this._pegmanDropRing);
  }

  setRoadSnapper(fn) {
    this._roadSnapper = fn;
  }

  setBuildingCollider(fn) {
    this._buildingCollider = fn;
  }

  setFlatMode(isFlat) {
    this._isFlatMode = Boolean(isFlat);
  }

  raycastGround(clientX, clientY, planeY = 0) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(ndc, this.camera);
    this._groundPlane.constant = -planeY;
    const hit = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(this._groundPlane, hit)) return null;
    this._groundPlane.constant = 0;
    return hit;
  }

  showPegmanDropMarker(x, z, flatMode = false) {
    const y = flatMode ? 0.06 : getElevation(x, z) + 0.08;
    this._pegmanDropRing.position.set(x, y, z);
    this._pegmanDropRing.visible = true;
    this.requestRender();
  }

  hidePegmanDropMarker() {
    if (this._pegmanDropRing.visible) {
      this._pegmanDropRing.visible = false;
      this.requestRender();
    }
  }

  playStartupFlyIn() {
    const endTarget = CAMERA_PRESETS.overview.target.clone();
    const endOffset = CAMERA_PRESETS.overview.position.clone().sub(endTarget);
    const startOffset = endOffset.clone().multiplyScalar(1.55);
    this.camera.position.copy(endTarget).add(startOffset);
    this.controls.target.copy(endTarget);
    this.controls.update();
    this.flyTo(endTarget, endOffset, 1250);
  }

  isStreetView() {
    return this._streetView !== null;
  }

  enterStreetView(x, z, headingDeg = 0, pitchDeg = 4, fov = 65, eyeHeight = 0.34, { animate = true } = {}) {
    const px = Number.isFinite(x) ? x : this.controls.target.x;
    const pz = Number.isFinite(z) ? z : this.controls.target.z;
    const saved = this._streetView?.saved || {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
      fov: this.camera.fov
    };

    const wasAlreadySV = this._streetView !== null;
    this._flyAnim = null;
    this._svGlide = null;
    this.controls.enabled = false;
    this._svKeys.clear();
    this.setContinuousRender('streetview-move', false);

    const clampedX = THREE.MathUtils.clamp(px, -150, 145);
    const clampedZ = THREE.MathUtils.clamp(pz, -115, 120);
    const clampedFov = THREE.MathUtils.clamp(fov, 35, 95);
    const clampedEye = THREE.MathUtils.clamp(Number.isFinite(eyeHeight) ? eyeHeight : 0.34, 0.18, 0.65);
    const yaw = -THREE.MathUtils.degToRad(headingDeg);
    const pitch = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(pitchDeg, -35, 55));

    this._streetView = {
      x: clampedX,
      z: clampedZ,
      yaw,
      pitch,
      fov: clampedFov,
      eyeHeight: clampedEye,
      saved
    };

    if (animate && !wasAlreadySV) {
      const startPos = this.camera.position.clone();
      const startQuat = this.camera.quaternion.clone();
      const startFov = this.camera.fov;
      const endPos = new THREE.Vector3(clampedX, getElevation(clampedX, clampedZ) + clampedEye, clampedZ);
      const endQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      this._svAnim = {
        mode: 'enter',
        startTime: performance.now(),
        duration: 850,
        startPos,
        startQuat,
        startFov,
        endPos,
        endQuat,
        endFov: clampedFov
      };
      this.setContinuousRender('sv-anim', true);
    } else {
      this._svAnim = null;
      this.camera.fov = clampedFov;
      this.camera.updateProjectionMatrix();
      this._applyStreetViewTransform();
    }

    this.canvas.style.cursor = 'grab';
    this.requestRender();
    this.callbacks.onStreetViewChange?.(true);
  }

  exitStreetView({ restoreCamera = true, animate = true } = {}) {
    if (!this._streetView) return;
    const saved = this._streetView.saved;
    this._streetView = null;
    this._svGlide = null;
    this._svGroundDisc.visible = false;
    this._svKeys.clear();
    this.setContinuousRender('streetview-move', false);
    this.setContinuousRender('sv-glide', false);

    this.camera.rotation.order = 'XYZ';
    if (restoreCamera && animate && saved) {
      const startPos = this.camera.position.clone();
      const startQuat = this.camera.quaternion.clone();
      const startFov = this.camera.fov;
      const endPos = saved.pos.clone();
      const endFov = saved.fov || 42;
      const lookMat = new THREE.Matrix4().lookAt(endPos, saved.target, new THREE.Vector3(0, 1, 0));
      const endQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
      this._svAnim = {
        mode: 'exit',
        startTime: performance.now(),
        duration: 700,
        startPos,
        startQuat,
        startFov,
        endPos,
        endQuat,
        endFov,
        savedTarget: saved.target.clone()
      };
      this.setContinuousRender('sv-anim', true);
    } else {
      this._svAnim = null;
      if (restoreCamera && saved) {
        this.camera.position.copy(saved.pos);
        this.controls.target.copy(saved.target);
        this.camera.fov = saved.fov || 42;
      } else {
        this.camera.fov = 42;
      }
      this.camera.updateProjectionMatrix();
      this.controls.enabled = true;
      this.controls.update();
    }

    this.requestRender();
    this.callbacks.onStreetViewChange?.(false);
  }

  _applyStreetViewTransform() {
    const sv = this._streetView;
    if (!sv) return;
    const y = getElevation(sv.x, sv.z) + (sv.eyeHeight ?? 0.34);
    this.camera.position.set(sv.x, y, sv.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(sv.pitch, sv.yaw, 0);
  }

  _bindStreetViewEvents() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let downX = 0;
    let downY = 0;
    let movedDist = 0;

    this._svOnPointerDown = (e) => {
      if (!this._streetView || this._svAnim || e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      downX = e.clientX;
      downY = e.clientY;
      movedDist = 0;
      this.canvas.style.cursor = 'grabbing';
    };

    this._svOnPointerMove = (e) => {
      if (!this._streetView || this._svAnim) return;
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        movedDist = Math.max(movedDist, Math.hypot(e.clientX - downX, e.clientY - downY));
        this._streetView.yaw += dx * 0.0042;
        this._streetView.pitch = THREE.MathUtils.clamp(
          this._streetView.pitch + dy * 0.0036,
          THREE.MathUtils.degToRad(-35),
          THREE.MathUtils.degToRad(55)
        );
        this._applyStreetViewTransform();
        this.requestRender();
        return;
      }

      if (e.target === this.canvas && this._roadSnapper) {
        const sv = this._streetView;
        const hit = this.raycastGround(e.clientX, e.clientY, getElevation(sv.x, sv.z));
        const snap = hit ? this._roadSnapper(hit.x, hit.z, 6) : null;
        if (snap) {
          const d = Math.hypot(snap.x - sv.x, snap.z - sv.z);
          if (d >= 1.2 && d <= 22) {
            this._svGroundDisc.position.set(snap.x, getElevation(snap.x, snap.z) + 0.06, snap.z);
            this._svGroundDisc.visible = true;
            this.canvas.style.cursor = 'pointer';
            this.requestRender();
            return;
          }
        }
        if (this._svGroundDisc.visible) {
          this._svGroundDisc.visible = false;
          this.canvas.style.cursor = 'grab';
          this.requestRender();
        }
      }
    };

    this._svOnPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      if (!this._streetView) return;
      if (movedDist < 6 && this._svGroundDisc.visible) {
        const sv = this._streetView;
        this._svGlide = {
          startTime: performance.now(),
          duration: 420,
          startX: sv.x,
          startZ: sv.z,
          endX: this._svGroundDisc.position.x,
          endZ: this._svGroundDisc.position.z,
          baseFov: sv.fov
        };
        this._svGroundDisc.visible = false;
        this.setContinuousRender('sv-glide', true);
      }
      this.canvas.style.cursor = this._svGroundDisc.visible ? 'pointer' : 'grab';
    };

    this._svOnWheel = (e) => {
      if (!this._streetView) return;
      e.preventDefault();
      this._streetView.fov = THREE.MathUtils.clamp(this._streetView.fov + e.deltaY * 0.03, 35, 95);
      this.camera.fov = this._streetView.fov;
      this.camera.updateProjectionMatrix();
      this.requestRender();
    };

    this._svOnKeyDown = (e) => {
      if (!this._streetView) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        this.exitStreetView();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
        this._svKeys.add(e.code);
        this.setContinuousRender('streetview-move', true);
      }
    };

    this._svOnKeyUp = (e) => {
      if (!this._svKeys.has(e.code)) return;
      this._svKeys.delete(e.code);
      if (this._svKeys.size === 0 || (this._svKeys.size === 1 && (this._svKeys.has('ShiftLeft') || this._svKeys.has('ShiftRight')))) {
        this.setContinuousRender('streetview-move', false);
      }
    };

    this.canvas.addEventListener('pointerdown', this._svOnPointerDown);
    window.addEventListener('pointermove', this._svOnPointerMove);
    window.addEventListener('pointerup', this._svOnPointerUp);
    this.canvas.addEventListener('wheel', this._svOnWheel, { passive: false });
    window.addEventListener('keydown', this._svOnKeyDown);
    window.addEventListener('keyup', this._svOnKeyUp);
  }

  _stepStreetViewDrive(dt) {
    const sv = this._streetView;
    if (!sv || this._svKeys.size === 0) return false;
    const keys = this._svKeys;
    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (fwd === 0 && strafe === 0) return false;

    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 7.5 : 3.5) * dt;
    const sinY = Math.sin(sv.yaw);
    const cosY = Math.cos(sv.yaw);
    let vx = -sinY * fwd + cosY * strafe;
    let vz = -cosY * fwd - sinY * strafe;
    const len = Math.hypot(vx, vz) || 1;
    const stepX = (vx / len) * speed;
    const stepZ = (vz / len) * speed;
    const nx = THREE.MathUtils.clamp(sv.x + stepX, -150, 145);
    const nz = THREE.MathUtils.clamp(sv.z + stepZ, -115, 120);
    if (!this._buildingCollider || this._buildingCollider(nx, nz, 0.30) === null) {
      sv.x = nx;
      sv.z = nz;
    } else if (this._buildingCollider(nx, sv.z, 0.30) === null) {
      sv.x = nx;
    } else if (this._buildingCollider(sv.x, nz, 0.30) === null) {
      sv.z = nz;
    }
    this._applyStreetViewTransform();
    return true;
  }

  onTick(fn) {
    this._tickListeners.push(fn);
  }

  getRenderStats() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      renders: this._renderCount
    };
  }

  _clampControls() {
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -135, 125);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -100, 110);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -1, 12);

    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    const groundY = this._isFlatMode ? 0 : getElevation(px, pz);
    let minCamY = groundY + 0.40;
    if (this._buildingCollider) {
      const roofY = this._buildingCollider(px, pz, 0.38);
      if (roofY !== null) {
        minCamY = Math.max(minCamY, roofY + 0.48);
      }
    }
    if (this.camera.position.y < minCamY) {
      this.camera.position.y = minCamY;
    }
  }

  _handleResize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  start() {
    const animate = (now) => {
      this._rafId = requestAnimationFrame(animate);
      const dt = Math.min(this._clock.getDelta(), 0.05);
      const elapsed = this._clock.elapsedTime;

      const wasFlying = this._flyAnim !== null;
      if (this._flyAnim && !this._streetView) {
        const t = Math.min((now - this._flyAnim.startTime) / this._flyAnim.duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        this.camera.position.lerpVectors(this._flyAnim.startPos, this._flyAnim.endPos, ease);
        this.controls.target.lerpVectors(this._flyAnim.startTarget, this._flyAnim.endTarget, ease);
        if (t >= 1) this._flyAnim = null;
      }

      if (this._svAnim) {
        const t = Math.min((now - this._svAnim.startTime) / this._svAnim.duration, 1);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.camera.position.lerpVectors(this._svAnim.startPos, this._svAnim.endPos, ease);
        this.camera.quaternion.slerpQuaternions(this._svAnim.startQuat, this._svAnim.endQuat, ease);
        this.camera.fov = this._svAnim.startFov + (this._svAnim.endFov - this._svAnim.startFov) * ease;
        this.camera.updateProjectionMatrix();
        if (t >= 1) {
          const finished = this._svAnim;
          this._svAnim = null;
          this.setContinuousRender('sv-anim', false);
          if (finished.mode === 'enter') {
            this._applyStreetViewTransform();
          } else if (finished.mode === 'exit') {
            this.controls.target.copy(finished.savedTarget);
            this.controls.enabled = true;
            this.controls.update();
          }
        }
      } else if (this._streetView) {
        if (this._svGlide) {
          const t = Math.min((now - this._svGlide.startTime) / this._svGlide.duration, 1);
          const ease = 1 - Math.pow(1 - t, 3);
          const nx = this._svGlide.startX + (this._svGlide.endX - this._svGlide.startX) * ease;
          const nz = this._svGlide.startZ + (this._svGlide.endZ - this._svGlide.startZ) * ease;
          if (this._buildingCollider && this._buildingCollider(nx, nz, 0.30) !== null) {
            this.camera.fov = this._svGlide.baseFov;
            this.camera.updateProjectionMatrix();
            this._svGlide = null;
            this.setContinuousRender('sv-glide', false);
          } else {
            this._streetView.x = nx;
            this._streetView.z = nz;
            this.camera.fov = this._svGlide.baseFov - 6 * Math.sin(t * Math.PI);
            this.camera.updateProjectionMatrix();
            this._applyStreetViewTransform();
            if (t >= 1) {
              this.camera.fov = this._svGlide.baseFov;
              this.camera.updateProjectionMatrix();
              this._svGlide = null;
              this.setContinuousRender('sv-glide', false);
            }
          }
        } else {
          this._stepStreetViewDrive(dt);
        }
      } else {
        this.controls.update();
        this._clampControls();
      }

      const p = this.camera.position;
      const sv = this._streetView;
      const tx = sv ? p.x - Math.sin(sv.yaw) : this.controls.target.x;
      const ty = sv ? p.y + Math.sin(sv.pitch) : this.controls.target.y;
      const tz = sv ? p.z - Math.cos(sv.yaw) : this.controls.target.z;
      const lc = this._lastCam;
      const cameraMoved =
        !this._hasLastCam ||
        Math.abs(p.x - lc.px) > 1e-4 ||
        Math.abs(p.y - lc.py) > 1e-4 ||
        Math.abs(p.z - lc.pz) > 1e-4 ||
        Math.abs(tx - lc.tx) > 1e-4 ||
        Math.abs(ty - lc.ty) > 1e-4 ||
        Math.abs(tz - lc.tz) > 1e-4;

      if (cameraMoved) {
        this._hasLastCam = true;
        lc.px = p.x;
        lc.py = p.y;
        lc.pz = p.z;
        lc.tx = tx;
        lc.ty = ty;
        lc.tz = tz;
        const dx = p.x - tx;
        const dz = p.z - tz;
        const azimuth = Math.atan2(dx, dz);
        const refX = sv ? p.x : tx;
        const refZ = sv ? p.z : tz;
        const lat = 14.6540 - refZ / 11065.0;
        const lon = 121.0685 + refX / 10770.0;
        const camDist = sv ? 1.5 : p.distanceTo(this.controls.target);
        const worldHeight = 2 * camDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
        const metersPerPixel = (worldHeight * 10) / Math.max(1, this.canvas.clientHeight || window.innerHeight);
        this.callbacks.onCameraUpdate?.(azimuth, lat, lon, metersPerPixel);
      }

      if (cameraMoved || wasFlying || this._needsRender || this._activeAnimations.size > 0) {
        this._needsRender = false;
        const rStart = performance.now();
        for (const fn of this._tickListeners) {
          fn(dt, elapsed, cameraMoved || wasFlying);
        }
        this.renderer.render(this.scene, this.camera);
        const renderMs = performance.now() - rStart;
        if (this._prevRenderedFrame && this._lastActiveRenderAt > 0) {
          const interval = now - this._lastActiveRenderAt;
          if (interval > 1 && interval < 110) {
            this._avgFrameMs = this._avgFrameMs * 0.8 + interval * 0.2;
          }
        }
        this._prevRenderedFrame = true;
        this._lastActiveRenderAt = now;
        if (this._renderCount > 1 || renderMs < 80) {
          this._avgRenderMs = this._avgRenderMs ? this._avgRenderMs * 0.75 + renderMs * 0.25 : renderMs;
        }
        this._renderCount++;
      } else {
        this._prevRenderedFrame = false;
      }

      const idle = this._lastActiveRenderAt > 0 && now - this._lastActiveRenderAt > 350;
      if (now - this._lastPerfEmit >= 250 || idle !== this._lastIdleEmitted) {
        this._lastPerfEmit = now;
        this._lastIdleEmitted = idle;
        const fps = this._avgFrameMs > 0 ? Math.min(144, Math.round(1000 / this._avgFrameMs)) : 60;
        this.callbacks.onPerfUpdate?.({
          fps,
          frameMs: this._avgFrameMs,
          renderMs: this._avgRenderMs,
          calls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          idle
        });
      }
    };
    this._rafId = requestAnimationFrame(animate);
  }

  dispose() {
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onMapPointerDown);
    window.removeEventListener('pointerup', this._onMapPointerUp);
    window.removeEventListener('pointercancel', this._onMapPointerUp);
    this.canvas.removeEventListener('dblclick', this._onMapDblClick);
    window.removeEventListener('keydown', this._onMapKeyDown);
    this.canvas.removeEventListener('pointerdown', this._svOnPointerDown);
    window.removeEventListener('pointermove', this._svOnPointerMove);
    window.removeEventListener('pointerup', this._svOnPointerUp);
    this.canvas.removeEventListener('wheel', this._svOnWheel);
    window.removeEventListener('keydown', this._svOnKeyDown);
    window.removeEventListener('keyup', this._svOnKeyUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
