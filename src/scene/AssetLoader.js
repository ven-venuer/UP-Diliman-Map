import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { optimizeStaticGroup } from './SceneOptimizer.js';

let manifestPromise = null;
let loaderInstance = null;
const modelCache = new Map();

function getManifest() {
  if (manifestPromise) return manifestPromise;
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    manifestPromise = Promise.resolve(new Set());
    return manifestPromise;
  }

  manifestPromise = fetch('/models/manifest.json')
    .then((res) => (res.ok ? res.json() : []))
    .then((list) => new Set(Array.isArray(list) ? list : []))
    .catch(() => new Set());
  return manifestPromise;
}

function getLoader() {
  if (loaderInstance) return loaderInstance;
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  const gltf = new GLTFLoader();
  gltf.setDRACOLoader(draco);
  loaderInstance = gltf;
  return loaderInstance;
}

/**
 * Loads an optimized .glb model from /models/<name>.glb only if listed in
 * /models/manifest.json (zero 404 requests when no .glb assets are present).
 */
export async function loadModelIfPresent(name) {
  if (!name || typeof window === 'undefined') return null;
  const manifest = await getManifest();
  if (!manifest.has(name)) return null;

  if (!modelCache.has(name)) {
    const p = getLoader()
      .loadAsync(`/models/${name}.glb`)
      .then((gltf) => {
        const root = gltf.scene;
        optimizeStaticGroup(root, { mergeOpaqueUntextured: false });
        return root;
      })
      .catch(() => null);
    modelCache.set(name, p);
  }

  const template = await modelCache.get(name);
  return template ? template.clone(true) : null;
}
