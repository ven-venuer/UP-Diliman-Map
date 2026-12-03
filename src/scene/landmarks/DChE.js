import * as THREE from 'three';
import {
  FoliageCollector,
  PartCollector,
  addFootprintFacade,
  findEntranceEdge,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';
import { getElevation } from '../../data/elevation.js';

function addAngledRail(parts, bucket, x1, y1, z1, x2, y2, z2, radius = 0.011) {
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
 * 1:1 Low-Poly Landmark for UP Diliman Department of Chemical Engineering (DChE).
 * Modeled from 360° & road-drive Street View refs (`osm-rel-8092950`, cx: -14.3, cz: 64.6):
 * - Exact 2D OSM footprint with interior courtyard hole (`b.outer` + `b.holes`)
 * - 4-storey off-white concrete academic block with dark-bronze mullioned punched windows,
 *   projecting concrete sunshade eyebrows, vertical pilasters/downspouts, and flat roof parapet
 * - SW 3-storey glass curtain-wall lobby tower, cantilevered flat entrance canopy with
 *   diagonal steel tension tie rods, dark grille entrance doors, and accessible steel-railed ramp
 * - West ribbed wall + NW colonnade walkway with cylindrical columns and roof railing
 * - Front hedge planter bed, ornamental palm, and blue UP Diliman building marker sign
 */
export function buildDChE(b) {
  const mats = {
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xefede7, roughness: 0.86, flatShading: true }),
    concreteTrim: new THREE.MeshStandardMaterial({ color: 0xdfdcd4, roughness: 0.84, flatShading: true }),
    roofDeck: new THREE.MeshStandardMaterial({ color: 0x7b8085, roughness: 0.88, flatShading: true }),
    glassSlate: new THREE.MeshStandardMaterial({ color: 0x263844, roughness: 0.26, metalness: 0.22, flatShading: true }),
    mullionBronze: new THREE.MeshStandardMaterial({ color: 0x4f3a2f, roughness: 0.62, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.92, flatShading: true }),
    metalSilver: new THREE.MeshStandardMaterial({ color: 0xb2bac2, roughness: 0.42, metalness: 0.48, flatShading: true }),
    signBlue: new THREE.MeshStandardMaterial({ color: 0x194d88, roughness: 0.65, flatShading: true }),
    palmTrunk: new THREE.MeshStandardMaterial({ color: 0x5c4f3f, roughness: 0.92, flatShading: true }),
    palmLeaf: new THREE.MeshStandardMaterial({ color: 0x4f843a, roughness: 0.88, flatShading: true })
  };

  const parts = new PartCollector();
  const foliage = new FoliageCollector(8092950);
  const { minY, maxY } = getFootprintElevationRange(b.outer);

  // Anchor above both uphill terrain AND raised sidewalk/road grade (elev + 0.135)
  const frontEdge = findEntranceEdge(b.outer, b.cx, b.cz, -0.43, 0.90);
  const frontElev = frontEdge ? getElevation(frontEdge.midX, frontEdge.midZ) : minY;
  const floorY = Math.max(maxY, frontElev) + 0.15;
  const subBotY = Math.min(minY, frontElev) - 0.65;
  const wallH = 1.44; // 4 storeys * 0.36 (14.4 m)

  addFootprintFacade(parts, b.outer, b.holes, {
    floorY,
    subBotY,
    wallH,
    stories: 4,
    bayTarget: 0.74,
    windowStyle: 'punched',
    plinthMat: 'concreteTrim',
    wallMat: 'concreteWhite',
    glassMat: 'glassSlate',
    pilasterMat: 'concreteWhite',
    mullionMat: 'mullionBronze',
    hoodMat: 'concreteTrim',
    spandrelMat: 'concreteTrim',
    roofMat: 'roofDeck',
    eaveDarkMat: 'interiorDark',
    eaveProtrude: 0.06
  });

  let canopySign = null;
  let monumentSign = null;

  if (frontEdge) {
    const { ax, az, bx, bz, midX, midZ, len, nx, nz, tx, tz, rotY, faceYaw } = frontEdge;

    // Locate SW lobby bay near the west end of frontEdge (t ~ 0.83 from a->b, or check which end is further west)
    const aWest = ax < bx;
    const lobbyDir = aWest ? -1 : 1; // direction along t toward west end
    const lobbyCenterX = midX + tx * (lobbyDir * (len * 0.34));
    const lobbyCenterZ = midZ + tz * (lobbyDir * (len * 0.34));
    const lobbyGroundY = getElevation(lobbyCenterX + nx * 0.25, lobbyCenterZ + nz * 0.25);

    // 1. SW 3-Storey Glass Curtain-Wall Lobby Tower + Dark Grille Entrance
    const lobbyW = 0.78;
    const lobbyTopY = floorY + 1.32;
    parts.addBox('concreteWhite', lobbyW + 0.14, 1.34, 0.10, lobbyCenterX + nx * 0.02, floorY + 0.67, lobbyCenterZ + nz * 0.02, 0, rotY, 0);
    parts.addBox('glassSlate', lobbyW, 0.92, 0.04, lobbyCenterX + nx * 0.06, floorY + 0.82, lobbyCenterZ + nz * 0.06, 0, rotY, 0);
    parts.addBox('interiorDark', lobbyW * 0.86, 0.32, 0.05, lobbyCenterX + nx * 0.05, floorY + 0.16, lobbyCenterZ + nz * 0.05, 0, rotY, 0);

    // 4 vertical + 4 horizontal bronze mullions across the 3-storey lobby glazing
    for (const mx of [-0.36, -0.12, 0.12, 0.36]) {
      parts.addBox('mullionBronze', 0.022, 1.24, 0.05, lobbyCenterX + tx * mx + nx * 0.07, floorY + 0.66, lobbyCenterZ + tz * mx + nz * 0.07, 0, rotY, 0);
    }
    for (const my of [floorY + 0.34, floorY + 0.65, floorY + 0.96, lobbyTopY - 0.04]) {
      parts.addBox('mullionBronze', lobbyW, 0.022, 0.05, lobbyCenterX + nx * 0.07, my, lobbyCenterZ + nz * 0.07, 0, rotY, 0);
    }

    // 2. Cantilevered Flat Entrance Canopy + Diagonal Steel Tension Tie Rods
    const canopyY = floorY + 0.36;
    const canopyD = 0.36;
    const canopyX = lobbyCenterX + nx * (canopyD * 0.5 + 0.04);
    const canopyZ = lobbyCenterZ + nz * (canopyD * 0.5 + 0.04);
    parts.addBox('concreteTrim', lobbyW + 0.12, 0.065, canopyD, canopyX, canopyY, canopyZ, 0, rotY, 0);
    parts.addBox('interiorDark', lobbyW + 0.08, 0.025, canopyD - 0.04, canopyX, canopyY - 0.04, canopyZ, 0, rotY, 0);
    for (const ts of [-0.36, 0.36]) {
      addAngledRail(
        parts, 'metalSilver',
        lobbyCenterX + tx * ts + nx * 0.06, floorY + 0.64, lobbyCenterZ + tz * ts + nz * 0.06,
        canopyX + tx * ts + nx * (canopyD * 0.42), canopyY + 0.03, canopyZ + tz * ts + nz * (canopyD * 0.42),
        0.009
      );
    }
    canopySign = {
      x: canopyX + nx * (canopyD * 0.52),
      y: canopyY,
      z: canopyZ + nz * (canopyD * 0.52),
      yaw: faceYaw
    };

    // 3. Accessible Concrete Ramp + Silver Steel Handrails (tucked inside setback, clear of road/curb)
    const rampDir = -lobbyDir;
    const rampX = lobbyCenterX + tx * (rampDir * 0.76) + nx * 0.08;
    const rampZ = lobbyCenterZ + tz * (rampDir * 0.76) + nz * 0.08;
    parts.addGroundedBox('concreteTrim', 0.85, subBotY, floorY + 0.01, 0.14, rampX, rampZ, rotY);
    for (const ro of [0.03, 0.12]) {
      addAngledRail(
        parts, 'metalSilver',
        rampX - tx * (rampDir * 0.40) + nx * ro, floorY + 0.10, rampZ - tz * (rampDir * 0.40) + nz * ro,
        rampX + tx * (rampDir * 0.40) + nx * ro, lobbyGroundY + 0.14, rampZ + tz * (rampDir * 0.40) + nz * ro,
        0.008
      );
    }

    // 4. Front Hedge Planter Bed & Ornamental Palm along Classroom Bays
    const bedStartX = lobbyCenterX + tx * (rampDir * 1.25) + nx * 0.12;
    const bedStartZ = lobbyCenterZ + tz * (rampDir * 1.25) + nz * 0.12;
    const bedEndX = lobbyCenterX + tx * (rampDir * 2.15) + nx * 0.12;
    const bedEndZ = lobbyCenterZ + tz * (rampDir * 2.15) + nz * 0.12;
    const bedY = getElevation((bedStartX + bedEndX) * 0.5, (bedStartZ + bedEndZ) * 0.5);
    foliage.addHedgeLine(bedStartX, bedStartZ, bedEndX, bedEndZ, bedY, 0.08, 0.08);
    const palmX = (bedStartX + bedEndX) * 0.5;
    const palmZ = (bedStartZ + bedEndZ) * 0.5;
    parts.addCylinder('palmTrunk', 0.025, 0.035, 0.24, 6, palmX, bedY + 0.12, palmZ);
    for (let f = 0; f < 5; f++) {
      const ang = (f / 5) * Math.PI * 2;
      const frond = new THREE.BoxGeometry(0.08, 0.015, 0.22);
      frond.rotateX(-0.32);
      frond.rotateY(ang);
      frond.translate(palmX + Math.sin(ang) * 0.09, bedY + 0.25, palmZ + Math.cos(ang) * 0.09);
      parts.add('palmLeaf', frond);
    }

    // 5. Blue UP Diliman Building Marker Sign at SW Corner (elevated cleanly above sidewalk curb)
    const signBedX = lobbyCenterX + tx * (lobbyDir * 0.58) + nx * 0.15;
    const signBedZ = lobbyCenterZ + tz * (lobbyDir * 0.58) + nz * 0.15;
    const signBedY = Math.max(getElevation(signBedX, signBedZ), frontElev) + 0.14;
    foliage.addShrub(signBedX - tx * (lobbyDir * 0.16), signBedY - 0.10, signBedZ - tz * (lobbyDir * 0.16), 0.07);
    for (const ps of [-0.11, 0.11]) {
      parts.addGroundedBox('metalSilver', 0.016, subBotY, signBedY + 0.18, 0.016, signBedX + tx * ps, signBedZ + tz * ps, rotY);
    }
    parts.addBox('signBlue', 0.28, 0.12, 0.022, signBedX, signBedY + 0.15, signBedZ, 0, rotY, 0);
    monumentSign = {
      x: signBedX + nx * 0.016,
      y: signBedY + 0.15,
      z: signBedZ + nz * 0.016,
      yaw: faceYaw
    };
  }

  // 6. West Ribbed Facade + NW Covered Colonnade (`06_w_service_h90.jpg` & `07_nw_service_h103.jpg`)
  const westEdge = findEntranceEdge(b.outer, b.cx, b.cz, -0.90, -0.44);
  if (westEdge) {
    const { midX, midZ, nx, nz, tx, tz, rotY } = westEdge;
    // 5 vertical concrete ribs along the west facade
    for (let r = -2; r <= 2; r++) {
      parts.addGroundedBox(
        'concreteWhite', 0.06, floorY, floorY + wallH, 0.06,
        midX + tx * (r * 0.38) + nx * 0.03, midZ + tz * (r * 0.38) + nz * 0.03, rotY
      );
    }
    // NW Covered Walkway / Colonnade extending from the north end of the west wall
    const colDir = westEdge.az < westEdge.bz ? -1 : 1;
    const colStartX = midX + tx * (colDir * (westEdge.len * 0.5 + 0.22)) + nx * 0.18;
    const colStartZ = midZ + tz * (colDir * (westEdge.len * 0.5 + 0.22)) + nz * 0.18;
    const colTopY = floorY + 0.44;
    parts.addBox('concreteTrim', 0.62, 0.08, 0.42, colStartX, colTopY, colStartZ, 0, rotY, 0);
    parts.addBox('metalSilver', 0.60, 0.018, 0.018, colStartX + nx * 0.19, colTopY + 0.07, colStartZ + nz * 0.19, 0, rotY, 0);
    for (const cxOff of [-0.24, 0, 0.24]) {
      for (const czOff of [-0.15, 0.15]) {
        const px = colStartX + tx * cxOff + nx * czOff;
        const pz = colStartZ + tz * cxOff + nz * czOff;
        const py = getElevation(px, pz);
        parts.addCylinder('concreteWhite', 0.026, 0.028, colTopY - py + 0.04, 8, px, (py + colTopY) * 0.5, pz);
      }
    }
  }

  const group = parts.buildGroup('Landmark_DChE', mats);
  const foliageMesh = foliage.buildMesh();
  if (foliageMesh) group.add(foliageMesh);

  if (canopySign) {
    const sign = makeFacadeSign('DEPARTMENT OF CHEMICAL ENGINEERING', 0.78, 0.06, { color: '#24292f' });
    sign.position.set(canopySign.x, canopySign.y, canopySign.z);
    sign.rotation.y = canopySign.yaw;
    group.add(sign);
  }
  if (monumentSign) {
    const mSign = makeFacadeSign('DChE', 0.24, 0.09, { color: '#ffffff' });
    mSign.position.set(monumentSign.x, monumentSign.y, monumentSign.z);
    mSign.rotation.y = monumentSign.yaw;
    group.add(mSign);
  }

  return group;
}
