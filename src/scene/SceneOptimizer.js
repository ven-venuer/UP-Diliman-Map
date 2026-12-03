import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const convertedMaterials = new WeakMap();

/**
 * Converts matte MeshStandardMaterial instances into lightweight MeshLambertMaterial
 * while preserving flatShading, maps, transparency, polygonOffset, and emissive flags.
 */
export function toFastMatteMaterial(mat) {
  if (!mat || !mat.isMeshStandardMaterial) return mat;
  if (convertedMaterials.has(mat)) return convertedMaterials.get(mat);

  const canConvert =
    !mat.envMap &&
    !mat.normalMap &&
    !mat.roughnessMap &&
    !mat.metalnessMap;

  if (!canConvert) return mat;

  const lambert = new THREE.MeshLambertMaterial({
    color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
    map: mat.map || null,
    alphaMap: mat.alphaMap || null,
    emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: mat.emissiveMap || null,
    emissiveIntensity: mat.emissiveIntensity ?? 1.0,
    flatShading: true,
    vertexColors: Boolean(mat.vertexColors),
    transparent: Boolean(mat.transparent),
    opacity: mat.opacity ?? 1.0,
    alphaTest: mat.alphaTest ?? 0,
    side: mat.side ?? THREE.FrontSide,
    polygonOffset: Boolean(mat.polygonOffset),
    polygonOffsetFactor: mat.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: mat.polygonOffsetUnits ?? 0,
    depthWrite: mat.depthWrite ?? true,
    fog: mat.fog ?? true
  });
  lambert.userData = { ...(mat.userData || {}) };
  convertedMaterials.set(mat, lambert);
  return lambert;
}

function isEffectivelyVisible(obj, root) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === root) break;
    cur = cur.parent;
  }
  return true;
}

function isStaticBatchableMaterial(mat) {
  if (!mat || Array.isArray(mat) || !mat.isMeshLambertMaterial) return false;
  if (mat.transparent || (mat.opacity ?? 1) < 0.999) return false;
  if ((mat.alphaTest ?? 0) > 0) return false;
  if (mat.map || mat.alphaMap || mat.emissiveMap) return false;
  if (mat.userData?.dynamicNight) return false;
  if (mat.emissive && mat.emissive.getHex() !== 0 && (mat.emissiveIntensity ?? 1) > 0) return false;
  return true;
}

function prepareBakedGeometry(mesh, invGroupMatrix) {
  let geo = mesh.geometry.clone();
  if (geo.index) {
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    geo = nonIdx;
  }

  const pos = geo.attributes.position;
  if (!pos || pos.count === 0) {
    geo.dispose();
    return null;
  }
  const pArr = pos.array;
  for (let i = 0; i < pArr.length; i++) {
    if (!Number.isFinite(pArr[i])) {
      geo.dispose();
      return null;
    }
  }

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const relMat = new THREE.Matrix4().multiplyMatrices(invGroupMatrix, mesh.matrixWorld);
  geo.applyMatrix4(relMat);

  const c = mesh.material.color || new THREE.Color(0xffffff);
  const existingColor = geo.attributes.color;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  if (existingColor) {
    for (let i = 0; i < count; i++) {
      colors[i * 3] = existingColor.getX(i) * c.r;
      colors[i * 3 + 1] = existingColor.getY(i) * c.g;
      colors[i * 3 + 2] = existingColor.getZ(i) * c.b;
    }
  } else {
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
  }

  // Strip mismatched attributes before mergeGeometries
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal') {
      geo.deleteAttribute(attrName);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Converts matte materials to MeshLambertMaterial and merges static opaque untextured
 * meshes within `group` into baked vertex-color draw calls grouped by render state.
 */
export function optimizeStaticGroup(group, { mergeOpaqueUntextured = true, spatialSplit = false } = {}) {
  if (!group) return;
  group.updateMatrixWorld(true);

  const invGroupMatrix = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  group.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    if (obj.userData?.noBatch) return;

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(m => toFastMatteMaterial(m));
      return;
    }

    obj.material = toFastMatteMaterial(obj.material);

    if (!mergeOpaqueUntextured || obj.isInstancedMesh) return;
    if (!isEffectivelyVisible(obj, group)) return;
    if (!isStaticBatchableMaterial(obj.material)) return;

    let quad = 0;
    if (spatialSplit) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        tmpBox.getCenter(tmpCenter);
        quad = (tmpCenter.x >= 0 ? 1 : 0) + (tmpCenter.z >= 0 ? 2 : 0);
      }
    }

    const mat = obj.material;
    const key = [
      quad,
      obj.castShadow ? 1 : 0,
      obj.receiveShadow ? 1 : 0,
      mat.side ?? THREE.FrontSide,
      mat.polygonOffset ? 1 : 0,
      mat.polygonOffsetFactor ?? 0,
      mat.polygonOffsetUnits ?? 0,
      obj.renderOrder ?? 0
    ].join('_');

    if (!buckets.has(key)) {
      buckets.set(key, {
        meshes: [],
        castShadow: Boolean(obj.castShadow),
        receiveShadow: Boolean(obj.receiveShadow),
        side: mat.side ?? THREE.FrontSide,
        polygonOffset: Boolean(mat.polygonOffset),
        polygonOffsetFactor: mat.polygonOffsetFactor ?? 0,
        polygonOffsetUnits: mat.polygonOffsetUnits ?? 0,
        renderOrder: obj.renderOrder ?? 0
      });
    }
    buckets.get(key).meshes.push(obj);
  });

  if (!mergeOpaqueUntextured) return;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const geos = [];
    const mergedMeshes = [];
    for (const mesh of bucket.meshes) {
      const g = prepareBakedGeometry(mesh, invGroupMatrix);
      if (g) {
        geos.push(g);
        mergedMeshes.push(mesh);
      }
    }

    if (geos.length < 2) {
      geos.forEach(g => g.dispose());
      continue;
    }

    const combined = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!combined) continue;

    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
      side: bucket.side,
      polygonOffset: bucket.polygonOffset,
      polygonOffsetFactor: bucket.polygonOffsetFactor,
      polygonOffsetUnits: bucket.polygonOffsetUnits
    });
    const batched = new THREE.Mesh(combined, mat);
    batched.castShadow = bucket.castShadow;
    batched.receiveShadow = bucket.receiveShadow;
    batched.renderOrder = bucket.renderOrder;
    batched.name = `${group.name || 'Group'}_Batched`;

    for (const m of mergedMeshes) {
      m.parent?.remove(m);
      m.geometry?.dispose?.();
    }
    group.add(batched);
  }
}
