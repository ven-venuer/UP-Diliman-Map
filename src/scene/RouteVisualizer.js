import * as THREE from 'three';
import { getElevation } from '../data/elevation.js';

export class RouteVisualizer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'RouteOverlay';

    this.curve = null;
    this.pulseBead = null;
    this.startPin = null;
    this.endPin = null;
    this.tubeMesh = null;

    this.scene.add(this.group);
  }

  showRoute(route) {
    this.clear();
    if (!route || !route.points || route.points.length < 2) return;

    const vecs = [];
    for (let i = 0; i < route.points.length; i++) {
      const curr = route.points[i];
      if (i === 0) {
        vecs.push(new THREE.Vector3(curr.x, curr.y, curr.z));
        continue;
      }
      const prev = route.points[i - 1];
      const len = Math.hypot(curr.x - prev.x, curr.z - prev.z);
      const steps = Math.max(1, Math.ceil(len / 2.0));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const px = prev.x + (curr.x - prev.x) * t;
        const pz = prev.z + (curr.z - prev.z) * t;
        const relY = (prev.relY ?? 0.28) + ((curr.relY ?? 0.28) - (prev.relY ?? 0.28)) * t;
        vecs.push(new THREE.Vector3(px, getElevation(px, pz) + relY, pz));
      }
    }
    const path = new THREE.CurvePath();
    for (let i = 0; i < vecs.length - 1; i++) {
      if (vecs[i].distanceTo(vecs[i + 1]) > 0.01) {
        path.add(new THREE.LineCurve3(vecs[i], vecs[i + 1]));
      }
    }
    if (path.curves.length === 0) return;

    this.curve = path;
    const segments = Math.max(40, vecs.length * 6);
    const tubeGeo = new THREE.TubeGeometry(path, segments, 0.28, 6, false);
    const tubeColor = route.mode === 'drive' ? 0x0ea5e9 : 0x22c55e;
    const tubeMat = new THREE.MeshStandardMaterial({
      color: tubeColor,
      emissive: tubeColor,
      emissiveIntensity: 0.45,
      roughness: 0.35
    });
    this.tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.tubeMesh.castShadow = true;
    this.group.add(this.tubeMesh);

    this.pulseBead = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.group.add(this.pulseBead);

    const s = route.startBuilding;
    const e = route.endBuilding;
    this.startPin = this._createPin(0x16a34a, s.cx, getElevation(s.cx, s.cz) + (s.h || 1.5) + 1.8, s.cz);
    this.endPin = this._createPin(0x7b1113, e.cx, getElevation(e.cx, e.cz) + (e.h || 1.5) + 2.0, e.cz);
    this.group.add(this.startPin, this.endPin);
  }

  _createPin(colorHex, x, y, z) {
    const pin = new THREE.Group();
    pin.position.set(x, y, z);
    pin.userData.baseY = y;

    const head = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.3,
        flatShading: true,
        roughness: 0.4
      })
    );
    head.position.y = 0.8;
    pin.add(head);

    const stem = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.1, 5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true })
    );
    stem.rotation.x = Math.PI;
    stem.position.y = -0.1;
    pin.add(stem);

    return pin;
  }

  clear() {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    this.curve = null;
    this.pulseBead = null;
    this.startPin = null;
    this.endPin = null;
    this.tubeMesh = null;
  }

  update(elapsed) {
    if (this.curve && this.pulseBead) {
      const t = (elapsed * 0.22) % 1;
      const pt = this.curve.getPointAt(t);
      this.pulseBead.position.copy(pt);
      this.pulseBead.position.y += 0.3;
      this.pulseBead.rotation.y = elapsed * 3;
    }
    if (this.startPin) {
      this.startPin.position.y = this.startPin.userData.baseY + Math.sin(elapsed * 3) * 0.28;
      this.startPin.rotation.y = elapsed * 1.4;
    }
    if (this.endPin) {
      this.endPin.position.y = this.endPin.userData.baseY + Math.sin(elapsed * 3 + 1.5) * 0.28;
      this.endPin.rotation.y = -elapsed * 1.4;
    }
  }
}
