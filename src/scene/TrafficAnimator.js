import * as THREE from 'three';
import { OSM_DATA, latLonToWorld } from '../data/campusCatalog.js';
import { getElevation } from '../data/elevation.js';

// Real UP Diliman Academic Oval loop GPS waypoints for Ikot Jeepney animation
const IKOT_LATLONS = [
  [14.65595, 121.06473], // Osmeña NW curve near Abelardo Hall (-40.4, -21.3)
  [14.65540, 121.06448], // Osmeña southbound outside Quezon North lawn (-43.1, -15.2)
  [14.65506, 121.06430], // Oblation roundabout NW entry (-45.0, -11.4)
  [14.65492, 121.06425], // Oblation roundabout West curve (-45.5, -10.1)
  [14.65476, 121.06427], // Oblation roundabout SW exit (-45.3, -8.4)
  [14.65465, 121.06442], // Roxas southbound outside Oblation South lawn (-43.7, -6.9)
  [14.65389, 121.06480], // Roxas / Fine Arts SW corner (-39.5, +1.6)
  [14.6534, 121.0680],   // Roxas CAL
  [14.6535, 121.0702],   // Roxas Palma
  [14.6537, 121.0721],   // Roxas Benitez
  [14.6546, 121.0731],   // East Curve Sunken Garden
  [14.6557, 121.0729],   // Vinzons / VSB
  [14.6563, 121.0715],   // Osmeña Law
  [14.6563, 121.0695],   // Osmeña Melchor
  [14.6561, 121.0671]    // Osmeña Theater / Carillon
];

export class TrafficAnimator {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'IkotJeepneys';

    const pts = IKOT_LATLONS.map(([lat, lon]) => {
      const [x, z] = latLonToWorld(lat, lon);
      return new THREE.Vector3(x, getElevation(x, z) + 0.16, z);
    });
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.35);

    this.jeeps = [];
    const count = 4;
    for (let i = 0; i < count; i++) {
      const jeep = this._createJeepney();
      this.jeeps.push({ mesh: jeep, offset: i / count });
      this.group.add(jeep);
    }

    this.scene.add(this.group);
  }

  _createJeepney() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.24, 0.85),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, flatShading: true, roughness: 0.65 })
    );
    body.position.y = 0.16;
    body.castShadow = true;
    g.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.08, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x7b1113, flatShading: true })
    );
    stripe.position.y = 0.15;
    g.add(stripe);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(0.43, 0.05, 0.88),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, flatShading: true })
    );
    roof.position.y = 0.34;
    roof.castShadow = true;
    g.add(roof);

    return g;
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  update(elapsed) {
    if (!this.group.visible) return;
    // Also subtly make sure OSM_DATA reference keeps bundle clean
    if (!OSM_DATA.roads.length) return;
    const speed = 0.02;
    for (const j of this.jeeps) {
      const t = (elapsed * speed + j.offset) % 1;
      const pos = this.curve.getPointAt(t);
      const look = this.curve.getPointAt((t + 0.006) % 1);
      j.mesh.position.copy(pos);
      j.mesh.lookAt(look);
    }
  }
}
