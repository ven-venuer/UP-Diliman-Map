import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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
    this.scene.background = new THREE.Color(LIGHTING_PRESETS.day.sky);
    this.scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.day.fog, LIGHTING_PRESETS.day.fogDensity);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.06, 650);
    this.camera.position.copy(CAMERA_PRESETS.overview.position);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static campus shadows do not need 2048x2048 re-rendering every frame
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS.day.exposure;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(CAMERA_PRESETS.overview.target);
    this.controls.screenSpacePanning = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.14;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 195;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.015;
    this.controls.minPolarAngle = 0.08;
    this.controls.panSpeed = 1.05;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 1.15;

    this.controls.addEventListener('start', () => {
      this._flyAnim = null;
    });

    this._setupLights();
    this._flyAnim = null;
    this._tickListeners = [];
    this._lightingMode = 'day';
    this._clock = new THREE.Clock();
    this._lastCamHash = '';

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);

    this.controls.update();
  }

  _setupLights() {
    const p = LIGHTING_PRESETS.day;
    this.hemiLight = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(p.sunColor, p.sunIntensity);
    this.sunLight.position.copy(p.sunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    const d = 112;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.35);
    this.fillLight.position.set(-75, 45, -75);
    this.scene.add(this.fillLight);
  }

  requestShadowUpdate() {
    this.renderer.shadowMap.needsUpdate = true;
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
    this.requestShadowUpdate();
    this.callbacks.onLightingChange?.(mode);
  }

  getLightingMode() {
    return this._lightingMode;
  }

  flyTo(targetPos, cameraOffset = new THREE.Vector3(-18, 24, 28), durationMs = 760) {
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
  }

  setPreset(presetName) {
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
  }

  resetNorth() {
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

  toggle2D3D() {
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

  onTick(fn) {
    this._tickListeners.push(fn);
  }

  getRenderStats() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles
    };
  }

  _clampControls() {
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -135, 125);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -100, 110);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -1, 12);
  }

  _handleResize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  start() {
    const animate = (now) => {
      this._rafId = requestAnimationFrame(animate);
      const dt = Math.min(this._clock.getDelta(), 0.05);
      const elapsed = this._clock.elapsedTime;

      if (this._flyAnim) {
        const t = Math.min((now - this._flyAnim.startTime) / this._flyAnim.duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        this.camera.position.lerpVectors(this._flyAnim.startPos, this._flyAnim.endPos, ease);
        this.controls.target.lerpVectors(this._flyAnim.startTarget, this._flyAnim.endTarget, ease);
        if (t >= 1) this._flyAnim = null;
      }

      this.controls.update();
      this._clampControls();

      const camHash = `${this.camera.position.x.toFixed(2)},${this.camera.position.y.toFixed(2)},${this.camera.position.z.toFixed(2)},${this.controls.target.x.toFixed(2)},${this.controls.target.z.toFixed(2)}`;
      const cameraMoved = camHash !== this._lastCamHash;
      if (cameraMoved) {
        this._lastCamHash = camHash;
        const dx = this.camera.position.x - this.controls.target.x;
        const dz = this.camera.position.z - this.controls.target.z;
        const azimuth = Math.atan2(dx, dz);
        const lat = 14.6540 - this.controls.target.z / 11065.0;
        const lon = 121.0685 + this.controls.target.x / 10770.0;
        this.callbacks.onCameraUpdate?.(azimuth, lat, lon);
      }

      for (const fn of this._tickListeners) {
        fn(dt, elapsed, cameraMoved);
      }

      this.renderer.render(this.scene, this.camera);
    };
    this._rafId = requestAnimationFrame(animate);
  }

  dispose() {
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
