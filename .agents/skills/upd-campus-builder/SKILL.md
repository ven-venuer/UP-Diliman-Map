---
name: upd-campus-builder
description: >-
  End-to-end 1:1 UP Diliman low-poly 3D recreation runbook covering standalone campus
  buildings, roads, road markings, sidewalks, curbs, vegetation/trees, and street
  furniture using automated rectilinear Google Street View references, DEM/OSM alignment,
  Ponytail anti-bloat JS discipline, and live WebGL visual verification.
---

# UP Diliman 1:1 Low-Poly Campus Builder

Use this workflow whenever rebuilding or upgrading UP Diliman buildings, road corridors,
markings, waiting sheds, or trees in this project.

## 1. Automated Street View & 360° Reference Capture

Never ask the user to manually screenshot Google Maps Street View. Always fetch
undistorted **16:9 widescreen crops** (`size=640x360`, default `fov=95`) automatically
with `scripts/fetch-streetview-ref.mjs`, simulating driving along adjacent OSM roads and
filtering out non-Google user photospheres:

- **Road-driving building facade & massing** (walks surrounding non-pedestrian OSM roads every ~26 m, keeps official `© Google` panos, picks up to 8 compass sectors, and aims perpendicularly into each facade wall):
  ```bash
  node scripts/fetch-streetview-ref.mjs <building-id>
  ```
- **360° street-level panorama ring** (4 overlapping wide-angle `fov=95` cardinal tiles at
  `0°, 90°, 180°, 270°`) for roads, roundabouts, waiting sheds, and trees:
  ```bash
  node scripts/fetch-streetview-ref.mjs --360 --world=<x>,<z> --pitch=2 --label=<name>
  ```
- **Road markings, crosswalks, bike lanes & curbs** (angled downward onto pavement):
  ```bash
  node scripts/fetch-streetview-ref.mjs --360 --world=<x>,<z> --pitch=-10 --label=<name>
  ```
- You can also pass `--latlon=<lat>,<lon>`, `--fov=<20..100>`, `--label=<name>`, or `<building-id> --360`.

### Multi-Source Visual Inspection & Street Context Rules
- **Sequential perimeter walkaround (mandatory)**: Circle around the entire building perimeter in sequential order (e.g., N -> NW corner -> W -> SW corner -> S bay-by-bay -> SE corner -> E -> NE corner), capturing multiple 8K `--pano` frames along every bordering street and corner intersection so floor counts, rear/side elevations, stairwells, retaining walls, and connecting wings stay 100% consistent with zero guesswork.
- **Recreate visible street-level context**: Always inspect and model sidewalks, yellow pedestrian safety railings, covered green-roof walkways/waiting sheds, campus gateway arches, stepped retaining planter walls, roadside kiosks, and gazebos visible in the widescreen driving frames.
- **Supplement with web architectural references**: For flagship landmarks (`Palma`, `Benitez`, `Vinzons`, `NIP`, `IMath`, `IC`, `ICE`, `DMMME`, libraries, etc.), run targeted `search_web` queries for close-up architectural photos/descriptions whenever trees or setbacks obscure facade geometry.

### Temporary Storage Rule (Strict)
1. Inspect the fetched JPEGs with `read_file` to measure real proportions, bay counts,
   tree silhouettes, curb colors, and lane stripes.
2. **Keep temporary captures in `scratch/tmp_sv/` for user verification when requested, then delete** via:
   ```bash
   node scripts/fetch-streetview-ref.mjs --clean
   ```
3. Confirm the cache directory is removed and **never** commit or echo the `.env` API key.

---

## 2. Pre-Modeling Proportion, DEM & OSM Checklist

Before writing geometry in `src/scene/`:
1. **Verify real proportions first** (do not guess from coarse OSM footprints):
   - Check width-to-height ratios (e.g., open colonnade proportions vs flanking piers).
   - Verify storey count on every wing (ground vs upper ribbon glazing, recessed mullions,
     spandrels, roof soffits, low-pitched roofs vs flat parapets, attic vents).
   - Note real surface markings: green/red bike-jogger lane stripes, yellow-black island
     curbs, median planters, crosswalk bars, acacia/royal-palm canopies, waiting sheds.
2. **Sample DEM elevation across ALL edges** using `getElevation(x, z)`:
   - Ground every plinth, pier, curb, step, and planter down to `subBotY` so nothing floats
     on hillside slopes.
   - Sample `getElevation()` across the *entire* footprint and approach aprons (west, east,
     north, south corners) so steps and terraces stay cleanly above the highest adjacent
     terrain without diagonal grass clipping.
   - Never cover depressed basins (e.g., reflecting pools) with a full-width terrace slab.
3. **Check `OSM_DATA.roads` and `BACKGROUND_BUILDINGS`**:
   - Confirm curbs and stairs clear active road lanes cleanly.
   - Suppress tiny stray unnamed OSM polygons in `src/data/campusCatalog.js`
     (`EXCLUDED_BG_OSM_IDS`) when they collide with rebuilt plazas or lawns.

---

## 3. Low-Poly Architectural Game Style & Code Discipline

- **Visual Style**: Matte flat-shaded geometry (`flatShading: true`), clean solid palette
  (`concreteWhite`, `concreteCream`, `terracotta`, `slateStone`, `glassSlate`, `hedgeGreen`,
  etc.), real recessed 3D frames/mullions/louvers (no flat procedural window bitmaps).
- **Draw Calls**: Merge static geometry per material with `PartCollector` +
  `mergeGeometries` (~10–15 meshes per landmark) and disable raw-OSM selection extrusion on
  custom landmarks in `src/scene/BuildingBuilder.js`.
- **2D OSM Footprint Preservation (Mandatory)**: Every standalone landmark must preserve its
  exact top-down 2D OSM polygon silhouette (`b.outer` + `b.holes`) using
  `addFootprintFacade` / `makeExtrudedRingGeo` in `src/scene/landmarks/landmarkUtils.js` so
  buildings never change shape when viewed from above, layering bespoke 3D roofs, drums,
  porticos, steps, and `makeFacadeSign` lettering directly onto the true polygon edges.
- **Ponytail Anti-Bloat Discipline (JS/TS only)**:
  - Write only the minimal, direct code needed—no speculative factory layers, unused config
    options, or redundant dependencies.
  - Keep functions flat and readable; only extract helpers when two concrete callers share
    exact geometry math.
  - **Exception**: Never cut visible 3D architectural parts, proportions, road markings, or
    vegetation details in the name of minimalism—keep the *code* simple, keep the *3D model*
    faithful.

---

## 4. Mandatory Verification Gate

Every landmark, road, marking, or vegetation change must pass all checks before finishing:
1. Delete any temporary Street View images (`node scripts/fetch-streetview-ref.mjs --clean`).
2. Run `npm run build` (must exit `0`).
3. Run a Node smoke check on the built `THREE.Group` to verify mesh count, triangle count,
   and `THREE.Box3` bounds clear nearby roads/waterways.
4. Inspect live on `http://127.0.0.1:5173/` using **16:9 widescreen** browser verification (`0` console errors,
   `0` uncaught page errors, `0` failed requests): capture **two verification rings** and inspect every shot via `read_file` before finishing:
   - Sequential street-level perimeter shots matching the real Street View walkaround
   - **4 elevated 3/4 corner overview shots** (`NW`, `SW`, `SE`, `NE`) so any detached wall, blank plinth gap, courtyard mismatch, or unstyled procedural texture block is caught immediately.
