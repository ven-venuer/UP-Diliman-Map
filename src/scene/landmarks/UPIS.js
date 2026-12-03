import * as THREE from 'three';
import {
  PartCollector,
  getFootprintElevationRange,
  makeFacadeSign
} from './landmarkUtils.js';

/**
 * Helper to add a pitched gable/hipped roof with overhanging green fascia,
 * dark soffit, and exposed concrete rafter beams along the eaves.
 */
function addGreenFasciaPitchedRoof(parts, {
  cx, cz, len, wid, baseY, ridgeH = 0.18, overhang = 0.16,
  axis = 'x', bayPitch = 0.90, rotY = 0
}) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx, lz) => [cx + lx * cos - lz * sin, cz + lx * sin + lz * cos];

  const halfL = len * 0.5 + overhang;
  const halfW = wid * 0.5 + overhang;
  const slopeW = Math.hypot(halfW, ridgeH);
  const slopeAng = Math.atan2(ridgeH, halfW);
  const midY = baseY + ridgeH * 0.5;

  // Two roof slopes (corrugated metal) + dark soffit undersides + green fascia trims
  if (axis === 'x') {
    for (const side of [-1, 1]) {
      const [sx, sz] = toWorld(0, side * halfW * 0.5);
      // Main roof slope (positive X rotation tilts +Z down toward eave, -Z up toward ridge)
      parts.addBox('roofSlate', halfL * 2, 0.028, slopeW, sx, midY + 0.018, sz, side * slopeAng, rotY, 0);
      // Dark eave soffit
      const [ex, ez] = toWorld(0, side * (wid * 0.5 + overhang * 0.52));
      parts.addBox('eaveDark', halfL * 2 - 0.02, 0.018, overhang * 1.05, ex, baseY + 0.005, ez, 0, rotY, 0);
      // Green fascia board along eave
      const [fx, fz] = toWorld(0, side * (halfW - 0.01));
      parts.addBox('roofGreen', halfL * 2 + 0.02, 0.055, 0.028, fx, baseY + 0.018, fz, 0, rotY, 0);
    }
    // Ridge cap
    parts.addBox('roofGreen', halfL * 2 - 0.04, 0.036, 0.08, cx, baseY + ridgeH + 0.026, cz, 0, rotY, 0);
    // Gable end triangles tucked cleanly under A-frame slopes
    for (const end of [-1, 1]) {
      const [gx, gz] = toWorld(end * (len * 0.5), 0);
      parts.addPedimentGable('concreteCream', wid - 0.04, ridgeH - 0.01, 0.06, gx, baseY, gz, 'x');
    }
    // Exposed concrete rafter/corbel beams under both eaves
    const nBays = Math.max(2, Math.round(len / bayPitch));
    const step = len / nBays;
    for (let i = 0; i <= nBays; i++) {
      const lx = -len * 0.5 + i * step;
      for (const side of [-1, 1]) {
        const [rx, rz] = toWorld(lx, side * (wid * 0.5 + overhang * 0.45));
        parts.addBox('concreteWhite', 0.048, 0.085, overhang * 0.95, rx, baseY - 0.035, rz, 0, rotY, 0);
      }
    }
  } else {
    // Roof ridge runs along Z
    for (const side of [-1, 1]) {
      const [sx, sz] = toWorld(side * halfW * 0.5, 0);
      parts.addBox('roofSlate', slopeW, 0.028, halfL * 2, sx, midY + 0.018, sz, 0, rotY, -side * slopeAng);
      const [ex, ez] = toWorld(side * (wid * 0.5 + overhang * 0.52), 0);
      parts.addBox('eaveDark', overhang * 1.05, 0.018, halfL * 2 - 0.02, ex, baseY + 0.005, ez, 0, rotY, 0);
      const [fx, fz] = toWorld(side * (halfW - 0.01), 0);
      parts.addBox('roofGreen', 0.028, 0.055, halfL * 2 + 0.02, fx, baseY + 0.018, fz, 0, rotY, 0);
    }
    parts.addBox('roofGreen', 0.08, 0.036, halfL * 2 - 0.04, cx, baseY + ridgeH + 0.026, cz, 0, rotY, 0);
    for (const end of [-1, 1]) {
      const [gx, gz] = toWorld(0, end * (len * 0.5));
      parts.addPedimentGable('concreteCream', wid - 0.04, ridgeH - 0.01, 0.06, gx, baseY, gz, 'z');
    }
    const nBays = Math.max(2, Math.round(len / bayPitch));
    const step = len / nBays;
    for (let i = 0; i <= nBays; i++) {
      const lz = -len * 0.5 + i * step;
      for (const side of [-1, 1]) {
        const [rx, rz] = toWorld(side * (wid * 0.5 + overhang * 0.45), lz);
        parts.addBox('concreteWhite', overhang * 0.95, 0.085, 0.048, rx, baseY - 0.035, rz, 0, rotY, 0);
      }
    }
  }
}

/**
 * Add a louvered sun-breaker window bay (recessed dark interior + grey horizontal louver slats + center mullion).
 */
function addLouveredWindowBay(parts, cx, cy, cz, w, h, rotY = 0, slats = 5) {
  // Dark recessed window backing
  parts.addBox('interiorDark', w, h, 0.03, cx, cy, cz, 0, rotY, 0);
  // Center vertical mullion
  parts.addBox('mullionDark', 0.022, h + 0.01, 0.045, cx, cy, cz, 0, rotY, 0);
  // Top & bottom frames
  parts.addBox('mullionDark', w + 0.02, 0.022, 0.045, cx, cy + h * 0.5, cz, 0, rotY, 0);
  parts.addBox('mullionDark', w + 0.02, 0.022, 0.045, cx, cy - h * 0.5, cz, 0, rotY, 0);
  // Horizontal grey louver slats
  const step = h / (slats + 1);
  for (let i = 1; i <= slats; i++) {
    const sy = cy - h * 0.5 + i * step;
    parts.addBox('louverGrey', w - 0.02, 0.014, 0.042, cx, sy, cz, 0, rotY, 0);
  }
}

/**
 * Add a 3-bar horizontal steel railing for open-corridor balconies/stairwells.
 */
function addHorizontalRailing(parts, cx, baseY, cz, span, h = 0.10, rotY = 0) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx) => [cx + lx * cos, cz + lx * sin];

  for (const frac of [0.35, 0.68, 1.0]) {
    parts.addBox('railingDark', span, 0.014, 0.022, cx, baseY + h * frac, cz, 0, rotY, 0);
  }
  const nPosts = Math.max(2, Math.round(span / 0.45) + 1);
  for (let i = 0; i < nPosts; i++) {
    const lx = -span * 0.5 + (i / (nPosts - 1)) * span;
    const [px, pz] = toWorld(lx);
    parts.addBox('railingDark', 0.018, h, 0.024, px, baseY + h * 0.5, pz, 0, rotY, 0);
  }
}

/**
 * 1:1 UP Integrated School (UPIS, OSM way-393078054).
 * Bespoke low-poly architectural model verified against 8 multi-angle Street View references:
 * - North Wing (2 stories): green-fascia overhanging pitched roof with exposed concrete rafter beams,
 *   red-brick NW corner section, cream concrete classroom bays, tall grey horizontal louvered grilles.
 * - East Wing (3 stories): cream concrete bays + Katipunan projecting stairwell/service towers +
 *   SE open-corridor stairwell with horizontal steel railings + inner courtyard open corridors.
 * - South Wing (3 stories): iconic West Hero Facade with twin red-brick end towers, UPIS crest/signage,
 *   3-story open-corridor loggia with horizontal railings, green-fascia pitched classroom wing,
 *   and inner courtyard balconies.
 * - Compound context (clear of roads): West green-roofed covered walkway, courtyard hedges/monument,
 *   SW guardhouse, and Shuster St North perimeter fence.
 */
export function buildUPIS(b) {
  const mats = {
    concreteCream: new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.87, flatShading: true }),
    concreteWhite: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.84, flatShading: true }),
    corridorBack: new THREE.MeshStandardMaterial({ color: 0xbdb5a3, roughness: 0.90, flatShading: true }),
    plinthGrey: new THREE.MeshStandardMaterial({ color: 0x9b968d, roughness: 0.90, flatShading: true }),
    brickRed: new THREE.MeshStandardMaterial({ color: 0x984637, roughness: 0.86, flatShading: true }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x26593a, roughness: 0.78, flatShading: true }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x4c5954, roughness: 0.82, flatShading: true }),
    eaveDark: new THREE.MeshStandardMaterial({ color: 0x212724, roughness: 0.92, flatShading: true }),
    louverGrey: new THREE.MeshStandardMaterial({ color: 0x6f777d, roughness: 0.72, metalness: 0.25, flatShading: true }),
    mullionDark: new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.78, flatShading: true }),
    railingDark: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.65, metalness: 0.35, flatShading: true }),
    interiorDark: new THREE.MeshStandardMaterial({ color: 0x1b2128, roughness: 0.94, flatShading: true }),
    hedgeGreen: new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.90, flatShading: true })
  };

  const parts = new PartCollector();
  const { minY, maxY } = getFootprintElevationRange(b.outer || []);
  const floorY = maxY + 0.04;
  const subBotY = minY - 0.65;
  const floorH = 0.36;

  // Global tiny CCW tilt (~0.72 deg) matching OSM edges
  const tilt = 0.0125;

  // =========================================================================
  // 1. NORTH WING (2 stories, X: 54.93..59.48, Z: 5.68..7.44)
  // =========================================================================
  {
    const nMinX = 54.93, nMaxX = 59.48, nMinZ = 5.69, nMaxZ = 7.43;
    const nw = nMaxX - nMinX;
    const nd = nMaxZ - nMinZ;
    const ncx = (nMinX + nMaxX) * 0.5;
    const ncz = (nMinZ + nMaxZ) * 0.5;
    const nWallH = floorH * 2; // 0.72 (2 stories)
    const nTopY = floorY + nWallH;

    // Grounded plinth
    parts.addGroundedBox('plinthGrey', nw + 0.08, subBotY, floorY + 0.02, nd + 0.08, ncx, ncz, tilt);

    // West red-brick corner/end section (X: 54.93..56.08)
    const brickW = 1.15;
    const brickCx = nMinX + brickW * 0.5;
    parts.addGroundedBox('brickRed', brickW, floorY, nTopY, nd, brickCx, ncz, tilt);

    // Cream concrete classroom body (X: 56.08..59.48)
    const creamW = nw - brickW;
    const creamCx = nMinX + brickW + creamW * 0.5;
    parts.addGroundedBox('concreteCream', creamW, floorY, nTopY, nd, creamCx, ncz, tilt);

    // Exposed concrete pilasters & floor spandrel band along North & South faces
    parts.addBox('concreteWhite', nw + 0.03, 0.055, nd + 0.03, ncx, floorY + floorH, ncz, 0, tilt, 0);
    const nBays = 4;
    const bayStep = nw / nBays;
    for (let i = 0; i <= nBays; i++) {
      const px = nMinX + i * bayStep;
      const pilMat = i === 0 ? 'brickRed' : 'concreteWhite';
      for (const pz of [nMinZ + 0.01, nMaxZ - 0.01]) {
        parts.addGroundedBox(pilMat, 0.11, floorY, nTopY, 0.08, px, pz, tilt);
      }
      if (i < nBays) {
        const bx = px + bayStep * 0.5;
        // North face (facing Shuster St): tall grey horizontal louvered grilles on F1 & F2
        addLouveredWindowBay(parts, bx, floorY + floorH * 1.50, nMinZ - 0.01, bayStep * 0.68, floorH * 0.64, tilt, 6);
        addLouveredWindowBay(parts, bx, floorY + floorH * 0.52, nMinZ - 0.01, bayStep * 0.68, floorH * 0.62, tilt, 5);
        // South courtyard face: louvered windows
        addLouveredWindowBay(parts, bx, floorY + floorH * 1.50, nMaxZ + 0.01, bayStep * 0.64, floorH * 0.56, tilt, 5);
      }
    }

    // Green-fascia overhanging pitched roof with exposed concrete rafter beams
    addGreenFasciaPitchedRoof(parts, {
      cx: ncx, cz: ncz, len: nw, wid: nd, baseY: nTopY,
      ridgeH: 0.16, overhang: 0.16, axis: 'x', bayPitch: bayStep, rotY: tilt
    });
  }

  // =========================================================================
  // 2. EAST WING (3 stories, X: 57.33..59.56, Z: 7.42..14.39 + East towers)
  // =========================================================================
  {
    const eMinX = 57.34, eMaxX = 59.54, eMinZ = 7.42, eMaxZ = 14.38;
    const ew = eMaxX - eMinX;
    const ed = eMaxZ - eMinZ;
    const ecx = (eMinX + eMaxX) * 0.5;
    const ecz = (eMinZ + eMaxZ) * 0.5;
    const eWallH = floorH * 3; // 1.08 (3 stories)
    const eTopY = floorY + eWallH;

    // Grounded plinth
    parts.addGroundedBox('plinthGrey', ew + 0.08, subBotY, floorY + 0.02, ed + 0.08, ecx, ecz, tilt);

    // Main 3-story body (recessed slightly on West inner side for open corridor)
    parts.addGroundedBox('concreteCream', ew - 0.24, floorY, eTopY, ed, ecx + 0.12, ecz, tilt);

    // Inner (West/courtyard) open-corridor floor slabs + columns + railings
    for (let fl = 1; fl <= 2; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', 0.34, 0.055, ed, eMinX + 0.17, sy, ecz, 0, tilt, 0);
      addHorizontalRailing(parts, eMinX + 0.02, sy + 0.028, ecz, ed - 0.20, 0.10, Math.PI * 0.5 + tilt);
    }

    // East & West structural bay columns + East facade louvered classroom windows
    const eBays = 7;
    const eStep = ed / eBays;
    for (let i = 0; i <= eBays; i++) {
      const pz = eMinZ + i * eStep;
      parts.addGroundedBox('concreteWhite', 0.10, floorY, eTopY, 0.11, eMaxX - 0.01, pz, tilt);
      parts.addGroundedBox('concreteWhite', 0.10, floorY, eTopY, 0.11, eMinX + 0.03, pz, tilt);
      if (i < eBays) {
        const bz = pz + eStep * 0.5;
        for (let fl = 0; fl < 3; fl++) {
          const wy = floorY + (fl + 0.54) * floorH;
          addLouveredWindowBay(parts, eMaxX + 0.01, wy, bz, eStep * 0.66, floorH * 0.54, Math.PI * 0.5 + tilt, 4);
        }
      }
    }

    // Green-fascia overhanging pitched roof along East Wing (Z: 7.42..12.75)
    const roofLen = 12.75 - eMinZ;
    addGreenFasciaPitchedRoof(parts, {
      cx: ecx, cz: eMinZ + roofLen * 0.5, len: roofLen, wid: ew, baseY: eTopY,
      ridgeH: 0.18, overhang: 0.16, axis: 'z', bayPitch: eStep, rotY: tilt
    });

    // Projecting East stairwell/service tower (b.outer: X: 59.50..60.21, Z: 7.72..8.64)
    parts.addGroundedBox('plinthGrey', 0.76, subBotY, floorY + 0.02, 0.96, 59.86, 8.18, tilt);
    parts.addGroundedBox('concreteCream', 0.70, floorY, eTopY + 0.06, 0.90, 59.86, 8.18, tilt);
    parts.addBox('roofGreen', 0.84, 0.05, 1.04, 59.86, eTopY + 0.08, 8.18, 0, tilt, 0);
    addLouveredWindowBay(parts, 60.22, floorY + floorH * 1.5, 8.18, 0.54, floorH * 0.55, Math.PI * 0.5 + tilt, 5);
    addLouveredWindowBay(parts, 60.22, floorY + floorH * 2.5, 8.18, 0.54, floorH * 0.55, Math.PI * 0.5 + tilt, 5);

    // Mid-East projecting pier/service bay (b.outer: X: 59.54..60.01, Z: 10.95..11.42)
    parts.addGroundedBox('concreteCream', 0.46, subBotY, eTopY, 0.46, 59.77, 11.18, tilt);

    // SE corner 3-story open-corridor stairwell tower (b.outer: X: 57.36..59.65, Z: 12.73..14.39)
    const seCx = 58.52, seCz = 13.56, seW = 2.24, seD = 1.66;
    parts.addGroundedBox('plinthGrey', seW + 0.08, subBotY, floorY + 0.02, seD + 0.08, seCx, seCz, tilt);
    // Recessed stairwell core
    parts.addGroundedBox('corridorBack', seW - 0.55, floorY, eTopY + 0.08, seD - 0.45, seCx - 0.15, seCz - 0.10, tilt);
    // Open-corridor slabs, columns & dark horizontal railings on SE corner
    for (let fl = 1; fl <= 3; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', seW + 0.06, 0.06, seD + 0.06, seCx, sy, seCz, 0, tilt, 0);
      if (fl < 3) {
        addHorizontalRailing(parts, seCx + seW * 0.5 + 0.01, sy + 0.03, seCz, seD - 0.14, 0.11, Math.PI * 0.5 + tilt);
        addHorizontalRailing(parts, seCx, sy + 0.03, seCz + seD * 0.5 + 0.01, seW - 0.14, 0.11, tilt);
      }
    }
    for (const cxOff of [-seW * 0.48, 0, seW * 0.48]) {
      for (const czOff of [-seD * 0.48, seD * 0.48]) {
        parts.addGroundedBox('concreteWhite', 0.11, floorY, eTopY + 0.08, 0.11, seCx + cxOff, seCz + czOff, tilt);
      }
    }
    // Flat parapet cap on SE corner tower
    parts.addBox('concreteWhite', seW + 0.12, 0.08, seD + 0.12, seCx, eTopY + 0.06, seCz, 0, tilt, 0);
  }

  // =========================================================================
  // 3. SOUTH WING (3 stories, X: 49.89..57.40, Z: 11.90..14.72)
  // =========================================================================
  {
    const sMinX = 49.89, sMaxX = 57.40, sMinZ = 12.14, sMaxZ = 14.56;
    const sw = sMaxX - sMinX;
    const sd = sMaxZ - sMinZ;
    const scx = (sMinX + sMaxX) * 0.5;
    const scz = (sMinZ + sMaxZ) * 0.5;
    const sWallH = floorH * 3; // 1.08 (3 stories)
    const sTopY = floorY + sWallH;

    // Grounded plinth (including slight south step X: 53.80..56.15, Z: 14.42..14.72)
    parts.addGroundedBox('plinthGrey', sw + 0.08, subBotY, floorY + 0.02, sd + 0.08, scx, scz, tilt);
    parts.addGroundedBox('plinthGrey', 2.36, subBotY, floorY + 0.02, 0.34, 54.97, 14.56, tilt);

    // --- A. West Hero Facade: Twin Red-Brick End Towers + 3-Story Open-Corridor Loggia ---
    const towerD = 0.72;
    const towerW = 0.52;
    const towerCx = sMinX + towerD * 0.5;
    const towerTopY = sTopY + 0.10;

    // North & South red-brick corner towers
    for (const tz of [sMinZ + towerW * 0.5, sMaxZ - towerW * 0.5]) {
      parts.addGroundedBox('brickRed', towerD, floorY, towerTopY, towerW, towerCx, tz, tilt);
      parts.addBox('concreteWhite', towerD + 0.05, 0.04, towerW + 0.05, towerCx, towerTopY + 0.02, tz, 0, tilt, 0);
    }

    // Recessed 3-story open-corridor loggia between the brick towers (Z: 12.66..14.04)
    const loggiaSpan = sd - towerW * 2;
    parts.addGroundedBox('corridorBack', 0.24, floorY, sTopY, loggiaSpan + 0.04, sMinX + towerD - 0.12, scz, tilt);
    for (let fl = 1; fl <= 3; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', towerD + 0.04, 0.055, loggiaSpan + 0.02, towerCx, sy, scz, 0, tilt, 0);
      if (fl < 3) {
        addHorizontalRailing(parts, sMinX + 0.03, sy + 0.028, scz, loggiaSpan - 0.04, 0.105, Math.PI * 0.5 + tilt);
      }
    }
    // Central concrete pier in the West open-corridor loggia
    parts.addGroundedBox('concreteWhite', 0.10, floorY, sTopY, 0.10, sMinX + 0.06, scz, tilt);
    // Flat overhanging concrete roof slab over the West loggia
    parts.addBox('concreteWhite', towerD + 0.14, 0.065, loggiaSpan + 0.04, towerCx - 0.04, sTopY + 0.03, scz, 0, tilt, 0);

    // --- B. Main Classroom Wing (X: 50.61..57.40) ---
    const mainMinX = sMinX + towerD;
    const mainW = sMaxX - mainMinX;
    const mainCx = (mainMinX + sMaxX) * 0.5;
    // Recessed classroom core leaving North (courtyard) open corridor
    parts.addGroundedBox('concreteCream', mainW, floorY, sTopY, sd - 0.28, mainCx, scz + 0.14, tilt);

    // North (inner courtyard) 3-story open-corridor balconies + horizontal railings
    for (let fl = 1; fl <= 2; fl++) {
      const sy = floorY + fl * floorH;
      parts.addBox('concreteWhite', mainW, 0.055, 0.34, mainCx, sy, sMinZ + 0.17, 0, tilt, 0);
      addHorizontalRailing(parts, mainCx, sy + 0.028, sMinZ + 0.02, mainW - 0.16, 0.10, tilt);
    }

    // South (Quirino Ave) & North (courtyard) pilasters + louvered windows
    const sBays = 7;
    const sStep = mainW / sBays;
    for (let i = 0; i <= sBays; i++) {
      const px = mainMinX + i * sStep;
      parts.addGroundedBox('concreteWhite', 0.10, floorY, sTopY, 0.10, px, sMaxZ - 0.01, tilt);
      parts.addGroundedBox('concreteWhite', 0.10, floorY, sTopY, 0.10, px, sMinZ + 0.03, tilt);
      if (i < sBays) {
        const bx = px + sStep * 0.5;
        for (let fl = 0; fl < 3; fl++) {
          const wy = floorY + (fl + 0.54) * floorH;
          addLouveredWindowBay(parts, bx, wy, sMaxZ + 0.01, sStep * 0.66, floorH * 0.54, tilt, 4);
        }
      }
    }

    // Green-fascia overhanging pitched roof over main South Wing classroom bays
    addGreenFasciaPitchedRoof(parts, {
      cx: mainCx, cz: scz, len: mainW, wid: sd, baseY: sTopY,
      ridgeH: 0.18, overhang: 0.16, axis: 'x', bayPitch: sStep, rotY: tilt
    });
  }

  // =========================================================================
  // 4. COMPOUND CONTEXT (Strictly Clear of Roads!)
  // =========================================================================
  // West Courtyard Entrance Path, Hedges & Small White Pedestal Monument (06_w_a_maria_regidor_street_h90)
  parts.addGroundedBox('plinthGrey', 1.15, subBotY, floorY - 0.01, 0.44, 49.32, 13.35, tilt);
  parts.addGroundedBox('hedgeGreen', 0.65, floorY - 0.02, floorY + 0.09, 0.24, 49.45, 12.60, tilt);
  parts.addGroundedBox('concreteWhite', 0.12, floorY - 0.02, floorY + 0.18, 0.12, 49.45, 12.78, tilt);

  // West Green-Roofed Covered Walkway / Canopy (X ~49.35, Z: 9.80..12.17)
  const canLen = 2.35;
  const canCz = 10.98;
  const canCx = 49.35;
  parts.addGroundedBox('plinthGrey', 0.34, subBotY, floorY - 0.01, canLen, canCx, canCz, tilt);
  parts.addBox('roofGreen', 0.42, 0.04, canLen + 0.08, canCx, floorY + 0.30, canCz, 0, tilt, 0);
  for (let i = 0; i < 4; i++) {
    const pz = 9.95 + i * 0.68;
    parts.addGroundedBox('railingDark', 0.03, floorY - 0.01, floorY + 0.29, 0.03, canCx - 0.14, pz, tilt);
    parts.addGroundedBox('railingDark', 0.03, floorY - 0.01, floorY + 0.29, 0.03, canCx + 0.14, pz, tilt);
  }

  // SW Guardhouse (05_sw_quirino_avenue_h60, clear of Quirino Ave Z >= 15.2 & service road X <= 48.6)
  parts.addGroundedBox('concreteCream', 0.40, subBotY, floorY + 0.26, 0.26, 49.25, 14.90, tilt);
  parts.addBox('roofSlate', 0.50, 0.035, 0.36, 49.25, floorY + 0.28, 14.90, 0, tilt, 0);

  // North Perimeter Fence along Shuster St (07_nw_shuster_street_h174, Z = 5.36, clear of Shuster St Z <= 5.15)
  const fenceLen = 4.70;
  const fenceCx = 57.20;
  const fenceCz = 5.36;
  parts.addGroundedBox('plinthGrey', fenceLen, subBotY, floorY + 0.04, 0.06, fenceCx, fenceCz, tilt);
  const nPosts = 7;
  for (let i = 0; i < nPosts; i++) {
    const px = fenceCx - fenceLen * 0.5 + (i / (nPosts - 1)) * fenceLen;
    parts.addGroundedBox('concreteWhite', 0.08, floorY, floorY + 0.20, 0.08, px, fenceCz, tilt);
  }
  parts.addBox('railingDark', fenceLen, 0.016, 0.02, fenceCx, floorY + 0.16, fenceCz, 0, tilt, 0);
  parts.addBox('railingDark', fenceLen, 0.016, 0.02, fenceCx, floorY + 0.09, fenceCz, 0, tilt, 0);

  const group = parts.buildGroup(b.id || 'upis', mats);

  // UPIS Crest & Facade Sign on North Red-Brick Tower facing West (-X)
  const sign = makeFacadeSign('UP INTEGRATED SCHOOL', 0.46, 0.22, {
    color: '#f7ead9',
    bgColor: '#984637',
    sealColor: '#f7ead9',
    sealRing: '#7b1113',
    fontScale: 0.9
  });
  sign.position.set(49.875, floorY + floorH * 1.48, 12.43);
  sign.rotation.y = -Math.PI * 0.5 + tilt;
  group.add(sign);

  return group;
}
