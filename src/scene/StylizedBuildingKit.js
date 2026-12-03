import * as THREE from 'three';

const PLINTH_OVER_GROUND = 0.14;
const PLINTH_OUTSET = 0.025;
const WINDOW_OUTSET = 0.018;
const BREAKER_OUTSET = 0.065;
const PARAPET_HEIGHT = 0.16;
const PARAPET_OUTSET = 0.045;
const ROOF_INSET_Y = 0.04;

export function createStylizedMaterials() {
  const windowBand = new THREE.MeshLambertMaterial({
    color: 0x2d3b46,
    emissive: new THREE.Color(0xfde68a),
    emissiveIntensity: 0.0,
    flatShading: true
  });
  windowBand.userData = { dynamicNight: true };

  return {
    plinth: new THREE.MeshLambertMaterial({
      color: 0xc8b9a6,
      flatShading: true
    }),
    wallAcademic: new THREE.MeshLambertMaterial({
      color: 0xf2dfb4,
      flatShading: true
    }),
    wallResidential: new THREE.MeshLambertMaterial({
      color: 0xe7d5ba,
      flatShading: true
    }),
    windowBand,
    trim: new THREE.MeshLambertMaterial({
      color: 0xfaf0dc,
      flatShading: true
    }),
    roofFlat: new THREE.MeshLambertMaterial({
      color: 0xd8cfc0,
      flatShading: true
    }),
    roofTerracotta: new THREE.MeshLambertMaterial({
      color: 0xa84e38,
      flatShading: true
    }),
    roofMetal: new THREE.MeshLambertMaterial({
      color: 0x64748b,
      flatShading: true
    })
  };
}

export function createBucketStore() {
  return {
    plinth: [],
    wallAcademic: [],
    wallResidential: [],
    windowBand: [],
    trim: [],
    roofFlat: [],
    roofTerracotta: [],
    roofMetal: []
  };
}

export function buildGeometryFromPositions(posArray) {
  if (!posArray || posArray.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArray, 3));
  geo.computeVertexNormals();
  return geo;
}

function cleanRing(ring) {
  if (!ring || ring.length < 3) return null;
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i];
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (out.length > 0) {
      const prev = out[out.length - 1];
      if (Math.hypot(x - prev[0], z - prev[1]) < 1e-4) continue;
    }
    out.push([x, z]);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-4) {
      out.pop();
    }
  }
  return out.length >= 3 ? out : null;
}

function signedAreaXZ(ring) {
  let sum = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % n];
    sum += x0 * z1 - x1 * z0;
  }
  return 0.5 * sum;
}

// Canonical orientation: outer has area < 0 (CCW viewed from +Y), holes have area > 0.
// Under this convention, (-dz / len, dx / len) always points from building mass into open air.
function orientRingXZ(ring, wantPositiveArea) {
  const area = signedAreaXZ(ring);
  if (Math.abs(area) < 1e-7) return null;
  if ((area > 0) !== wantPositiveArea) {
    return [...ring].reverse();
  }
  return ring;
}

function ringPerimeter(ring) {
  let p = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % n];
    p += Math.hypot(x1 - x0, z1 - z0);
  }
  return p;
}

function offsetRingXZ(ring, amount, maxMiter = 1.8) {
  if (!amount) return ring;
  const n = ring.length;
  const normals = new Array(n);
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % n];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    normals[i] = [-dz / len, dx / len];
  }

  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const nPrev = normals[(i - 1 + n) % n];
    const nCurr = normals[i];
    const mx = nPrev[0] + nCurr[0];
    const mz = nPrev[1] + nCurr[1];
    const mLenSq = mx * mx + mz * mz;
    if (mLenSq < 1e-6) {
      out[i] = [ring[i][0] + nCurr[0] * amount, ring[i][1] + nCurr[1] * amount];
      continue;
    }
    const dot = nPrev[0] * nCurr[0] + nPrev[1] * nCurr[1];
    const invCosHalf = Math.min(maxMiter, Math.sqrt(2 / Math.max(0.2, 1 + dot)));
    const scale = (amount * invCosHalf) / Math.sqrt(mLenSq);
    out[i] = [ring[i][0] + mx * scale, ring[i][1] + mz * scale];
  }
  return out;
}

function pushTri(arr, ax, ay, az, bx, by, bz, cx, cy, cz) {
  arr.push(ax, ay, az, bx, by, bz, cx, cy, cz);
}

function pushBandQuads(
  arr,
  baseRing,
  y0,
  y1,
  outset = 0,
  { capTop = false, capBottom = false, innerWallFromY = null } = {}
) {
  const ring = outset !== 0 ? offsetRingXZ(baseRing, outset) : baseRing;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % n];
    pushTri(arr, x0, y0, z0, x1, y0, z1, x1, y1, z1);
    pushTri(arr, x0, y0, z0, x1, y1, z1, x0, y1, z0);

    const [bx0, bz0] = baseRing[i];
    const [bx1, bz1] = baseRing[(i + 1) % n];
    if (capTop && outset > 0) {
      pushTri(arr, x0, y1, z0, x1, y1, z1, bx1, y1, bz1);
      pushTri(arr, x0, y1, z0, bx1, y1, bz1, bx0, y1, bz0);
    }
    if (capBottom && outset > 0) {
      pushTri(arr, bx0, y0, bz0, bx1, y0, bz1, x1, y0, z1);
      pushTri(arr, bx0, y0, bz0, x1, y0, z1, x0, y0, z0);
    }
    if (innerWallFromY !== null && innerWallFromY < y1) {
      // Inward-facing inner parapet face sealing the recessed roof deck
      pushTri(arr, bx1, innerWallFromY, bz1, bx0, innerWallFromY, bz0, bx0, y1, bz0);
      pushTri(arr, bx1, innerWallFromY, bz1, bx0, y1, bz0, bx1, y1, bz1);
    }
  }
}

function pushFlatCap(arr, outer, holes, y, faceUp = true) {
  const contour = outer.map(([x, z]) => new THREE.Vector2(x, z));
  const holeVecs = holes.map(h => h.map(([x, z]) => new THREE.Vector2(x, z)));
  const tris = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  const pts = contour.concat(...holeVecs);
  for (let i = 0; i < tris.length; i++) {
    const [ia, ib, ic] = tris[i];
    const a = pts[ia];
    const b = pts[ib];
    const c = pts[ic];
    if (!a || !b || !c) continue;
    // triangulateShape returns CCW in 2D (x, z); swapping b and c flips normal to +Y
    if (faceUp) {
      pushTri(arr, a.x, y, a.y, c.x, y, c.y, b.x, y, b.y);
    } else {
      pushTri(arr, a.x, y, a.y, b.x, y, b.y, c.x, y, c.y);
    }
  }
}

function isConvexQuadXZ(quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = quad[i];
    const [bx, bz] = quad[(i + 1) % 4];
    const [cx, cz] = quad[(i + 2) % 4];
    const cross = (bx - ax) * (cz - bz) - (bz - az) * (cx - bx);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function tryPushHippedRoof(arr, outer, topY, eaveOutset = 0.07, { skipUnderside = false } = {}) {
  if (outer.length !== 4 || !isConvexQuadXZ(outer)) return false;

  const d01 = Math.hypot(outer[1][0] - outer[0][0], outer[1][1] - outer[0][1]);
  const d12 = Math.hypot(outer[2][0] - outer[1][0], outer[2][1] - outer[1][1]);
  const d23 = Math.hypot(outer[3][0] - outer[2][0], outer[3][1] - outer[2][1]);
  const d30 = Math.hypot(outer[0][0] - outer[3][0], outer[0][1] - outer[3][1]);

  const spanA = 0.5 * (d01 + d23);
  const spanB = 0.5 * (d12 + d30);
  const shortSpan = Math.min(spanA, spanB);
  const longSpan = Math.max(spanA, spanB);
  if (shortSpan < 0.35) return false;

  // Rotate indices by 1 if pair (1-2, 3-0) is longer so [q0->q1] is always along the long axis
  const shifted = spanB > spanA ? [outer[1], outer[2], outer[3], outer[0]] : outer;
  const q = offsetRingXZ(shifted, eaveOutset, 1.5);

  const sMidX = 0.5 * (q[3][0] + q[0][0]);
  const sMidZ = 0.5 * (q[3][1] + q[0][1]);
  const eMidX = 0.5 * (q[1][0] + q[2][0]);
  const eMidZ = 0.5 * (q[1][1] + q[2][1]);

  const ax = eMidX - sMidX;
  const az = eMidZ - sMidZ;
  const axLen = Math.hypot(ax, az);
  if (axLen < 0.35) return false;
  const ux = ax / axLen;
  const uz = az / axLen;

  const inset = Math.min(axLen * 0.42, (shortSpan + eaveOutset * 2) * 0.46);
  const rx0 = sMidX + ux * inset;
  const rz0 = sMidZ + uz * inset;
  const rx1 = eMidX - ux * inset;
  const rz1 = eMidZ - uz * inset;

  const baseY = topY - 0.02;
  const ridgeH = THREE.MathUtils.clamp((longSpan > 1.2 ? shortSpan : longSpan) * 0.24, 0.16, 0.52);
  const peakY = baseY + ridgeH;

  // Two hip triangles on the short ends
  pushTri(arr, q[3][0], baseY, q[3][1], q[0][0], baseY, q[0][1], rx0, peakY, rz0);
  pushTri(arr, q[1][0], baseY, q[1][1], q[2][0], baseY, q[2][1], rx1, peakY, rz1);

  // Two sloped trapezoid sides
  pushTri(arr, q[0][0], baseY, q[0][1], q[1][0], baseY, q[1][1], rx1, peakY, rz1);
  pushTri(arr, q[0][0], baseY, q[0][1], rx1, peakY, rz1, rx0, peakY, rz0);

  pushTri(arr, q[2][0], baseY, q[2][1], q[3][0], baseY, q[3][1], rx0, peakY, rz0);
  pushTri(arr, q[2][0], baseY, q[2][1], rx0, peakY, rz0, rx1, peakY, rz1);

  // Underside eave seal facing -Y (skipped on ultra-lean background houses)
  if (!skipUnderside) {
    pushTri(arr, q[0][0], baseY, q[0][1], q[2][0], baseY, q[2][1], q[1][0], baseY, q[1][1]);
    pushTri(arr, q[0][0], baseY, q[0][1], q[3][0], baseY, q[3][1], q[2][0], baseY, q[2][1]);
  }

  return true;
}

/**
 * Appends clean matte flat-shaded 3D geometry for a generic OSM building into material buckets.
 */
export function appendStylizedBuilding(b, span, buckets, { isBackground = false } = {}) {
  const cleanedOuter = cleanRing(b.outer);
  if (!cleanedOuter) return;
  const outer = orientRingXZ(cleanedOuter, false);
  if (!outer) return;

  const holes = [];
  for (const h of b.holes || []) {
    const ch = cleanRing(h);
    if (!ch) continue;
    const oh = orientRingXZ(ch, true);
    if (oh) holes.push(oh);
  }

  const { groundFloorY, topY, botY } = span;
  const nominalH = topY - groundFloorY;
  const plinthTopY = Math.min(topY - 0.08, groundFloorY + PLINTH_OVER_GROUND);

  const isResidential =
    isBackground ||
    b.category === 'dorm' ||
    b.category === 'residential' ||
    b.facadeTheme === 'brickWarm';

  const wallBucket = isResidential ? buckets.wallResidential : buckets.wallAcademic;
  const inUpdCampus = b.cx >= -88 && b.cx <= 62 && b.cz >= -78 && b.cz <= 76;
  const isDetailedCampus = !isBackground || inUpdCampus || nominalH >= 1.5;

  if (isDetailedCampus) {
    // 1. Ground plinth / DEM slope foundation skirt
    pushBandQuads(buckets.plinth, outer, botY, plinthTopY, PLINTH_OUTSET, { capTop: true });
    for (const h of holes) {
      pushBandQuads(buckets.plinth, h, botY, plinthTopY, PLINTH_OUTSET, { capTop: true });
    }

    // 2. Clean matte main exterior walls
    pushBandQuads(wallBucket, outer, plinthTopY, topY, 0);
    for (const h of holes) {
      pushBandQuads(wallBucket, h, plinthTopY, topY, 0);
    }

    const wallH = topY - plinthTopY;

    // 3a. Academic / multi-storey 3D window bands & horizontal sun-breakers (brise-soleil)
    const addBreakers = !isBackground || nominalH >= 1.5;
    if (wallH >= 0.24) {
      const storeys = Math.max(1, Math.min(8, Math.round(nominalH / 0.62)));
      const bandH = wallH / storeys;
      for (let s = 0; s < storeys; s++) {
        const sy0 = plinthTopY + s * bandH;
        const winY0 = sy0 + bandH * 0.24;
        const winY1 = sy0 + bandH * 0.68;
        if (winY1 - winY0 < 0.06) continue;

        pushBandQuads(buckets.windowBand, outer, winY0, winY1, WINDOW_OUTSET);
        for (const h of holes) {
          pushBandQuads(buckets.windowBand, h, winY0, winY1, WINDOW_OUTSET);
        }

        if (addBreakers) {
          const ledgeH = Math.min(0.065, bandH * 0.14);
          const ledgeY0 = winY1;
          const ledgeY1 = Math.min(plinthTopY + (s + 1) * bandH - 0.015, ledgeY0 + ledgeH);
          if (ledgeY1 > ledgeY0 + 0.015) {
            pushBandQuads(buckets.trim, outer, ledgeY0, ledgeY1, BREAKER_OUTSET, {
              capTop: true,
              capBottom: true
            });
          }
        }
      }
    }

    // 4a. Stepped 3D roof parapet rim & recessed roof deck
    const campusTerracotta = isBackground && inUpdCampus && ((Math.abs(Math.round(b.cx * 3 + b.cz * 7)) % 3) !== 0);
    const useSmallHipped =
      (b.category === 'dorm' || b.roofStyle === 'terracotta' || campusTerracotta) &&
      nominalH < 1.35 &&
      holes.length === 0 &&
      tryPushHippedRoof(
        b.roofStyle === 'metal' ? buckets.roofMetal : buckets.roofTerracotta,
        outer,
        topY,
        0.07
      );

    if (!useSmallHipped) {
      const parapetTopY = topY + PARAPET_HEIGHT;
      const roofBucket =
        b.roofStyle === 'terracotta'
          ? buckets.roofTerracotta
          : b.roofStyle === 'metal'
            ? buckets.roofMetal
            : buckets.roofFlat;

      const roofDeckY = topY + ROOF_INSET_Y;
      pushBandQuads(buckets.trim, outer, topY, parapetTopY, PARAPET_OUTSET, {
        capTop: true,
        capBottom: true,
        innerWallFromY: roofDeckY
      });
      pushFlatCap(roofBucket, outer, holes, roofDeckY, true);
    }
  } else {
    // Lean geometry for off-campus small background buildings (extends wall directly to botY)
    pushBandQuads(wallBucket, outer, botY, topY, 0);
    for (const h of holes) {
      pushBandQuads(wallBucket, h, botY, topY, 0);
    }

    const hippedBucket = b.roofStyle === 'metal' ? buckets.roofMetal : buckets.roofTerracotta;
    const didHipped =
      holes.length === 0 &&
      b.roofStyle !== 'concrete' &&
      tryPushHippedRoof(hippedBucket, outer, topY, 0.07, { skipUnderside: true });

    if (!didHipped) {
      const flatBucket =
        b.roofStyle === 'terracotta'
          ? buckets.roofTerracotta
          : b.roofStyle === 'metal'
            ? buckets.roofMetal
            : buckets.roofFlat;
      pushFlatCap(flatBucket, outer, holes, topY, true);
    }
  }
}
