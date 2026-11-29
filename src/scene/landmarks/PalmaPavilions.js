import * as THREE from 'three';
import {
  PartCollector,
  cleanRingCCW,
  getFootprintElevationRange,
  makeExtrudedRingGeo,
  findEntranceEdge,
  addFootprintFacade,
  makeBrickTexture,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.012) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  if (len < 0.03) return;
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const cyl = new THREE.CylinderGeometry(radius, radius, len, 6);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  cyl.translate(mid.x, mid.y, mid.z);
  parts.add(bucket, cyl);
}

/**
 * 1:1 Mid-Century Cesar Concio Palma Pavilions 1-4 built from sequential perimeter walkaround refs:
 * - Pavilion 1: 3 stories, West AC units on all 3 floors, NW Roces outdoor stairs + red terracotta
 *   & grey stone retaining wall + fence, 2 stacked protruding concrete window boxes on S red brick.
 * - Pavilions 2, 3, 4: 2 stories, bold cantilevered flat roof, 3-part asymmetric South end
 *   (left blank cream concrete + ramp, center red brick + entry canopy + 1 protruding concrete
 *   window box, right 3 vertical concrete stairwell fins).
 * - Pavilion 4: Quirino Ave curved green corrugated sidewalk walkway + South arched entry canopy.
 */
export function buildPalmaPavilion(b, label = 'PAVILION 1') {
  const outer = cleanRingCCW(b.outer || []);
  const holes = (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const isPav1 = label === 'PAVILION 1';
  const isPav2 = label === 'PAVILION 2';
  const isPav4 = label === 'PAVILION 4';

  const elev = getFootprintElevationRange(outer);
  const minY = elev.minY ?? 0;
  const maxY = elev.maxY ?? minY;
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = b.cx ?? (minX + maxX) * 0.5;
  const cz = b.cz ?? (minZ + maxZ) * 0.5;

  const stories = isPav1 ? 3 : 2;
  const wallH = isPav1 ? 1.62 : 1.24;
  const floorH = wallH / stories;
  const topY = floorY + wallH;
  const parts = new PartCollector({ uvBuckets: { terracottaBrick: 2.2 } });

  const isOuterSouth = ({ nz, midZ }) => nz > 0.7 && Math.abs(midZ - maxZ) < 0.35;

  addFootprintFacade(parts, outer, holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.78,
    windowStyle: 'ribbon',
    dentils: false,
    plinthMat: 'plinth',
    wallMat: 'wall',
    glassMat: 'glass',
    seamMat: 'spandrel',
    pilasterMat: 'pilaster',
    mullionMat: 'mullion',
    spandrelMat: 'spandrel',
    capitalMat: null,
    hoodMat: 'hood',
    roofMat: 'roofTrim',
    eaveDarkMat: 'eaveDark',
    eaveProtrude: 0.20,
    hasPlinth: true,
    hasFlatRoof: false,
    skipFacadeFn: isOuterSouth
  });

  // Collect ONLY outermost South end edges (`midZ ~ maxZ`, ignoring inner L-notch) & add visor ledges on all other walls
  let southMinX = Infinity, southMaxX = -Infinity, southMaxZ = -Infinity;
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);

    if (nz > 0.7 && Math.abs(midZ - maxZ) < 0.35) {
      southMinX = Math.min(southMinX, ax, bx);
      southMaxX = Math.max(southMaxX, ax, bx);
      southMaxZ = Math.max(southMaxZ, az, bz);
    } else if (len >= 0.6) {
      // Continuous horizontal concrete sun-visor eyebrow ledges across each floor (`Photos 1-4, 8`)
      for (let fl = 0; fl < stories; fl++) {
        parts.addBox(
          'hood',
          len + 0.04,
          0.042,
          0.11,
          midX + nx * 0.065,
          floorY + fl * floorH + floorH * 0.85,
          midZ + nz * 0.065,
          0,
          rotY,
          0
        );
      }
    }
  }

  // Bold, clean cantilevered flat concrete roof slab (no central spine ridge & no rooftop signage)
  parts.add('roofTrim', makeExtrudedRingGeo(outer, holes, topY, topY + 0.095));
  parts.add('roofTop', makeExtrudedRingGeo(outer, holes, topY + 0.08, topY + 0.11));

  // Signature Cesar Concio 3-part asymmetric South end elevation facing Quirino Ave (`Photos 7, 9-13`)
  let pavSignPos = null;
  if (southMaxX > southMinX) {
    const southW = southMaxX - southMinX;
    const southCx = (southMinX + southMaxX) * 0.5;
    const sZ = southMaxZ;

    // Continuous dramatic cantilevered flat concrete roof slab projecting over South end
    parts.addBox('roofTrim', southW + 0.22, 0.10, 0.28, southCx, topY + 0.05, sZ + 0.11);
    parts.addBox('eaveDark', southW + 0.18, 0.035, 0.24, southCx, topY - 0.015, sZ + 0.10);

    // 1. Left ~33% (West): Smooth blank pale cream concrete wall + base wheelchair ramp & guardrail
    const w1 = southW * 0.33;
    const cx1 = southMinX + w1 * 0.5;
    parts.addGroundedBox('wall', w1 + 0.04, subBotY, topY, 0.08, cx1, sZ + 0.02);
    const rampY = Math.max(floorY, getElevation(cx1, sZ + 0.12) + 0.06);
    parts.addGroundedBox('plinth', w1 * 0.92, subBotY, rampY, 0.16, cx1, sZ + 0.11);
    parts.addBox('metalDark', w1 * 0.86, 0.015, 0.015, cx1, rampY + 0.11, sZ + 0.175);
    for (const rpx of [cx1 - w1 * 0.40, cx1, cx1 + w1 * 0.40]) {
      parts.addGroundedBox('metalDark', 0.018, rampY, rampY + 0.11, 0.018, rpx, sZ + 0.175);
    }
    if (isPav2) {
      pavSignPos = { x: cx1, y: floorY + 0.28, z: sZ + 0.068 };
    } else if (isPav1) {
      parts.addBox('roofTrim', 0.22, 0.12, 0.02, cx1 + 0.04, floorY + 0.25, sZ + 0.065);
    }

    // 2. Center ~45%: Terracotta red-brick wall + recessed doorway + protruding white square window boxes
    const w2 = southW * 0.45;
    const cx2 = southMinX + southW * 0.555;
    parts.addGroundedBox('terracottaBrick', w2 + 0.02, subBotY, topY, 0.09, cx2, sZ + 0.025);

    // Recessed ground-floor entrance doorway + projecting flat thin concrete entry canopy
    const doorX = southMinX + southW * 0.44;
    const doorW = Math.min(0.28, w2 * 0.38);
    const doorH = Math.min(0.42, floorH * 0.72);
    parts.addBox('glass', doorW, doorH, 0.04, doorX, floorY + doorH * 0.5 + 0.02, sZ + 0.062);
    parts.addBox('mullion', doorW + 0.03, doorH + 0.02, 0.03, doorX, floorY + doorH * 0.5 + 0.02, sZ + 0.055);
    if (!isPav4) {
      parts.addBox('hood', doorW + 0.14, 0.038, 0.18, doorX, floorY + doorH + 0.06, sZ + 0.13);
    }

    // Protruding white concrete boxed square window frames (`2` stacked on 3-story Pav 1, `1` upper on Pav 2-4)
    const winX = cx2 - w2 * 0.08;
    const boxW = 0.24;
    const boxH = 0.20;
    for (let fl = 1; fl < stories; fl++) {
      const wy = floorY + (fl + 0.52) * floorH;
      parts.addBox('pilaster', boxW, 0.032, 0.085, winX, wy + boxH * 0.5 - 0.016, sZ + 0.075);
      parts.addBox('pilaster', boxW, 0.032, 0.085, winX, wy - boxH * 0.5 + 0.016, sZ + 0.075);
      parts.addBox('pilaster', 0.032, boxH, 0.085, winX - boxW * 0.5 + 0.016, wy, sZ + 0.075);
      parts.addBox('pilaster', 0.032, boxH, 0.085, winX + boxW * 0.5 - 0.016, wy, sZ + 0.075);
      parts.addBox('glass', boxW - 0.05, boxH - 0.05, 0.04, winX, wy, sZ + 0.065);
    }

    // 3. Right ~22% (East): 3 tall vertical cream concrete brise-soleil fins over stairwell louver slits
    const w3 = southW * 0.22;
    const cx3 = southMinX + southW * 0.89;
    parts.addGroundedBox('wall', w3 + 0.04, subBotY, floorY, 0.08, cx3, sZ + 0.02);
    parts.addGroundedBox('glass', w3 - 0.02, floorY, topY - 0.02, 0.06, cx3, sZ + 0.018);
    for (let fl = 1; fl < stories; fl++) {
      parts.addBox('eaveDark', w3, 0.045, 0.07, cx3, floorY + fl * floorH, sZ + 0.025);
    }
    for (let f = 0; f < 3; f++) {
      const fx = southMinX + southW * 0.79 + (f / 2) * (w3 - 0.06);
      parts.addGroundedBox('pilaster', 0.045, floorY, topY, 0.12, fx, sZ + 0.055);
    }

    // Pavilion 4 Quirino Ave curved green corrugated sidewalk walkway + arched entry canopy (`Photos 12-13`)
    if (isPav4) {
      const walkX = southCx + 0.20;
      const walkZ = sZ + 0.24;
      const walkLen = southW + 0.55;
      const walkY = getElevation(walkX, walkZ);
      const arch = new THREE.CylinderGeometry(0.16, 0.16, walkLen, 10, 1, true, 0, Math.PI);
      arch.rotateZ(Math.PI / 2);
      arch.scale(1, 0.65, 1);
      arch.translate(walkX, walkY + 0.42, walkZ);
      parts.add('shedGreen', arch);
      for (const frac of [0.06, 0.35, 0.65, 0.94]) {
        const px = walkX - walkLen * 0.5 + frac * walkLen;
        for (const pzOff of [-0.11, 0.11]) {
          parts.addGroundedBox('metalDark', 0.026, walkY - 0.05, walkY + 0.42, 0.026, px, walkZ + pzOff);
        }
      }
      // Arched entry vestibule canopy over Pavilion 4 South doorway connecting straight to sidewalk walkway
      const entCanopy = new THREE.CylinderGeometry(0.15, 0.15, 0.28, 10, 1, true, 0, Math.PI);
      entCanopy.rotateX(Math.PI / 2);
      entCanopy.scale(1, 0.65, 1);
      entCanopy.translate(doorX, walkY + 0.44, sZ + 0.16);
      parts.add('shedGreen', entCanopy);
    }
  }

  // North end grounded entrance concrete landing step (facing Palma Hall AS Walk, no green billboard canopy)
  const northEnt = findEntranceEdge(outer, cx, cz, 0, -1);
  if (northEnt && northEnt.len > 0.6) {
    const padW = Math.min(northEnt.len * 0.72, 1.65);
    const padD = 0.38;
    const pX = northEnt.midX + northEnt.nx * (padD * 0.5);
    const pZ = northEnt.midZ + northEnt.nz * (padD * 0.5);
    parts.addGroundedBox('plinth', padW, subBotY, floorY + 0.05, padD, pX, pZ, northEnt.rotY);
    parts.addBox('glass', Math.min(padW * 0.72, 1.20), 0.36, 0.04, northEnt.midX + northEnt.nx * 0.02, floorY + 0.22, northEnt.midZ + northEnt.nz * 0.02, 0, northEnt.rotY, 0);
  }

  // Pavilion 1 West edge along A. Roces St: 3 floors of AC units + NW outdoor stairs + retaining walls (`Photos 1-5`)
  const westEnt = isPav1 ? findEntranceEdge(outer, cx, cz, -1, 0) : null;
  if (westEnt && westEnt.len > 2.5) {
    for (let fl = 0; fl < stories; fl++) {
      for (const frac of [0.15, 0.33, 0.50, 0.68, 0.85]) {
        const acX = westEnt.ax + (westEnt.bx - westEnt.ax) * frac + westEnt.nx * 0.06;
        const acZ = westEnt.az + (westEnt.bz - westEnt.az) * frac + westEnt.nz * 0.06;
        const acY = floorY + fl * floorH + floorH * 0.42;
        parts.addBox('acUnit', 0.14, 0.10, 0.075, acX, acY, acZ, 0, westEnt.rotY, 0);
        parts.addBox('acVent', 0.08, 0.06, 0.02, acX + westEnt.nx * 0.04, acY, acZ + westEnt.nz * 0.04, 0, westEnt.rotY, 0);
      }
    }

    // NW outdoor staircase with center silver handrail + red terracotta retaining wall (`Z: 8.85..11.35, X: 2.06..2.52`)
    const wallX = 2.08;
    const stairZ = 9.60;
    const stairBotY = getElevation(wallX, stairZ) + 0.03;
    const stairTopY = floorY - 0.02;
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      const sx = 2.06 + t * 0.44;
      const sy = stairBotY + t * (stairTopY - stairBotY);
      parts.addGroundedBox('plinth', 0.11, subBotY, sy, 0.48, sx, stairZ);
    }
    addAngledRail(parts, 'steelRail', 2.06, stairBotY + 0.14, stairZ, 2.50, stairTopY + 0.14, stairZ, 0.012);
    parts.addGroundedBox('steelRail', 0.018, stairBotY, stairBotY + 0.14, 0.018, 2.08, stairZ);
    parts.addGroundedBox('steelRail', 0.018, stairTopY, stairTopY + 0.14, 0.018, 2.48, stairZ);

    // Red-terracotta retaining wall sections flanking stairs (`Photos 1-2`)
    for (const [zA, zB] of [[8.85, 9.33], [9.87, 11.45]]) {
      const zMid = (zA + zB) * 0.5;
      const yTop = getElevation(wallX, zMid) + 0.34;
      parts.addGroundedBox('terracottaBrick', 0.085, subBotY, yTop, zB - zA, wallX, zMid);
    }

    // Low grey stone retaining wall + thin dark perimeter fence running South to SW corner (`Z: 11.45..16.05`)
    for (let segZ = 11.45; segZ < 16.0; segZ += 0.65) {
      const segEnd = Math.min(16.05, segZ + 0.65);
      const midZ = (segZ + segEnd) * 0.5;
      const wY = getElevation(2.12, midZ) + 0.18;
      parts.addGroundedBox('stoneWall', 0.075, subBotY, wY, segEnd - segZ + 0.01, 2.12, midZ);
      parts.addGroundedBox('metalDark', 0.02, wY, wY + 0.22, 0.02, 2.12, segZ + 0.04);
      parts.addBox('metalDark', 0.012, 0.012, segEnd - segZ, 2.12, wY + 0.20, midZ);
      parts.addBox('metalDark', 0.012, 0.012, segEnd - segZ, 2.12, wY + 0.11, midZ);
    }
  }

  const group = parts.buildGroup(b.id || label.toLowerCase().replace(/\s+/g, '-'), makePavilionMaterials());
  if (pavSignPos) {
    const sign = makeFacadeSign('PAVILION 2', 0.28, 0.13, {
      color: '#ffffff',
      bgColor: '#2c5784',
      subtitle: 'Palma Hall Annex',
      borderColor: '#d9e3ee',
      dividerColor: '#7ea2c6',
      fontScale: 0.96
    });
    sign.position.set(pavSignPos.x, pavSignPos.y, pavSignPos.z);
    group.add(sign);
  }
  return group;
}

function makePavilionMaterials() {
  const brickTex = makeBrickTexture();
  return {
    plinth: new THREE.MeshStandardMaterial({ color: 0xc2b6a0, roughness: 0.88, flatShading: true }),
    wall: new THREE.MeshStandardMaterial({ color: 0xe7d9bc, roughness: 0.85, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x3b5a70, roughness: 0.28, metalness: 0.22, flatShading: true }),
    spandrel: new THREE.MeshStandardMaterial({ color: 0xdfd0b2, roughness: 0.85, flatShading: true }),
    pilaster: new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.82, flatShading: true }),
    mullion: new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.65, flatShading: true }),
    hood: new THREE.MeshStandardMaterial({ color: 0xebdec4, roughness: 0.82, flatShading: true }),
    roofTrim: new THREE.MeshStandardMaterial({ color: 0xe2d4b8, roughness: 0.84, flatShading: true }),
    roofTop: new THREE.MeshStandardMaterial({ color: 0xc9bba0, roughness: 0.88, flatShading: true }),
    terracottaBrick: brickTex.map
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: brickTex.map,
          bumpMap: brickTex.bumpMap,
          bumpScale: 0.025,
          roughness: 0.84,
          flatShading: true
        })
      : new THREE.MeshStandardMaterial({ color: 0xb24a34, roughness: 0.84, flatShading: true }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x9c9282, roughness: 0.90, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x3b4552, roughness: 0.88, flatShading: true }),
    shedGreen: new THREE.MeshStandardMaterial({ color: 0x2f6d4f, roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.55, metalness: 0.35, flatShading: true }),
    steelRail: new THREE.MeshStandardMaterial({ color: 0xc2cbd4, roughness: 0.40, metalness: 0.45, flatShading: true }),
    signBlue: new THREE.MeshStandardMaterial({ color: 0x2c5784, roughness: 0.52, flatShading: true }),
    acUnit: new THREE.MeshStandardMaterial({ color: 0xf0eee9, roughness: 0.65, flatShading: true }),
    acVent: new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.75, flatShading: true })
  };
}

const CONNECTOR_SPANS = {
  'way-808237897': [4.71, 8.77, 13.38, 14.83],
  'osm-way-808237897': [4.71, 8.77, 13.38, 14.83],
  'way-808237896': [11.08, 13.64, 10.29, 11.71],
  'osm-way-808237896': [11.08, 13.64, 10.29, 11.71],
  'way-129624173': [15.99, 19.87, 13.34, 14.87],
  'osm-way-129624173': [15.99, 19.87, 13.34, 14.87]
};

/**
 * 2-story flat-shaded mid-century cream concrete courtyard gallery connecting Palma Pavilions 1-4
 * (`Photos 8 & 11`: snapped flush wall-to-wall between Pavilions, cantilevered N/S roof slab,
 * horizontal floor sun visors, ground entrance canopy).
 */
export function buildPavilionConnector(b) {
  const span = CONNECTOR_SPANS[b.id] || CONNECTOR_SPANS[b.osmId];
  const rawOuter = cleanRingCCW(b.outer || []);
  const outer = span
    ? cleanRingCCW([[span[0], span[3]], [span[1], span[3]], [span[1], span[2]], [span[0], span[2]]])
    : rawOuter;
  const holes = span ? [] : (b.holes || []).map(cleanRingCCW);
  if (outer.length < 3) return null;

  const elev = getFootprintElevationRange(outer);
  const minY = elev.minY ?? 0;
  const maxY = elev.maxY ?? minY;
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.55;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outer) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const stories = 2;
  const wallH = 1.12;
  const floorH = wallH / stories;
  const topY = floorY + wallH;
  const parts = new PartCollector({ uvBuckets: { terracottaBrick: 2.2 } });
  const isEndWall = ({ nx }) => Math.abs(nx) > 0.7;

  addFootprintFacade(parts, outer, holes, {
    floorY,
    subBotY,
    wallH,
    stories,
    bayTarget: 0.72,
    windowStyle: 'ribbon',
    dentils: false,
    plinthMat: 'plinth',
    wallMat: 'wall',
    glassMat: 'glass',
    seamMat: 'spandrel',
    pilasterMat: 'pilaster',
    mullionMat: 'mullion',
    spandrelMat: 'spandrel',
    capitalMat: null,
    hoodMat: 'hood',
    roofMat: 'roofTrim',
    eaveDarkMat: null,
    eaveProtrude: 0.0,
    hasPlinth: true,
    hasFlatRoof: false,
    skipFacadeFn: isEndWall
  });

  // Continuous horizontal concrete sun-visor eyebrow ledges & cantilevered roof eaves on N/S walls ONLY
  for (let i = 0; i < outer.length; i++) {
    const [ax, az] = outer[i];
    const [bx, bz] = outer[(i + 1) % outer.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const nx = dz / len;
    const nz = -dx / len;
    if (Math.abs(nx) > 0.7) continue;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const rotY = -Math.atan2(dz, dx);
    for (let fl = 0; fl < stories; fl++) {
      parts.addBox('hood', len - 0.02, 0.038, 0.09, midX + nx * 0.05, floorY + fl * floorH + floorH * 0.85, midZ + nz * 0.05, 0, rotY, 0);
    }
    parts.addBox('roofTrim', len, 0.085, 0.16, midX + nx * 0.08, topY + 0.04, midZ + nz * 0.08, 0, rotY, 0);
    parts.addBox('eaveDark', len - 0.02, 0.03, 0.12, midX + nx * 0.06, topY - 0.015, midZ + nz * 0.06, 0, rotY, 0);
  }

  parts.add('roofTrim', makeExtrudedRingGeo(outer, holes, topY, topY + 0.085));
  parts.add('roofTop', makeExtrudedRingGeo(outer, holes, topY + 0.075, topY + 0.10));

  // Grounded South entrance landing & flat concrete entry canopy facing the courtyard (`Photos 8 & 11`)
  const southEnt = findEntranceEdge(outer, cx, cz, 0, 1);
  if (southEnt && southEnt.len > 0.6) {
    const canW = Math.min(1.15, southEnt.len * 0.52);
    const canD = 0.28;
    const cX = southEnt.midX + southEnt.nx * (canD * 0.5);
    const cZ = southEnt.midZ + southEnt.nz * (canD * 0.5);
    parts.addGroundedBox('plinth', canW + 0.12, subBotY, floorY + 0.04, canD + 0.08, cX, cZ, southEnt.rotY);
    parts.addBox('glass', canW * 0.68, 0.34, 0.04, southEnt.midX + southEnt.nx * 0.02, floorY + 0.19, southEnt.midZ + southEnt.nz * 0.02, 0, southEnt.rotY, 0);
    parts.addBox('mullion', canW * 0.72, 0.36, 0.03, southEnt.midX + southEnt.nx * 0.015, floorY + 0.19, southEnt.midZ + southEnt.nz * 0.015, 0, southEnt.rotY, 0);
    parts.addBox('hood', canW, 0.045, canD, cX, floorY + floorH * 0.78, cZ, 0, southEnt.rotY, 0);
  }

  return parts.buildGroup(b.id || 'pavilion-connector', makePavilionMaterials());
}
