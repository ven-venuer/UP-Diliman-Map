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
2. Save organized inspection frames in `images/street-view-refs/<area>/` and keep captures
   in `scratch/tmp_sv/` for user review. **Never run `node scripts/fetch-streetview-ref.mjs --clean`
   or delete Street View reference images unless the user explicitly asks you to.**
3. Never commit raw Street View imagery to git, and never echo `.env` API keys.

---

## 2. Pre-Modeling Proportion, DEM & OSM Checklist

Before writing geometry in `src/scene/`:
1. **Verify OSM ID, Entrance Orientation & Proportions First** (never guess):
   - Cross-check OpenStreetMap + `src/data/upd-osm.json` + `src/data/campusCatalog.js` to confirm
     you are editing the exact building polygon ID (e.g., `UPSE` vs `VSB`) and that the front
     facade, main entrance, and landmark structures (e.g., Sunken Garden Grandstand) face the true compass side.
   - Enforce `1.0 unit = 10.0 meters`: check width-to-height ratios (`~0.32–0.34`/storey), single-lane
     driveway mouth widths (`~0.85–0.95`), narrow yellow-black curb trim (`step ~0.065, halfW ~0.022`),
     and triangulate foreground monuments/hero trunks across both OSM centerlines and multiple angles.
   - Verify storey count on every wing (ground vs upper ribbon glazing, recessed mullions,
     spandrels, roof soffits, low-pitched roofs vs flat parapets, attic vents).
   - Note real street-level context: side car drop-off driveways with flush asphalt-to-concrete
     curb cuts (`RoadBuilder.js` `sidewalkGeos` gaps), yellow-black corner/island curbs, standalone
     brick planter walls, campus sculptures/monuments (`CampusMonuments.js`), perimeter fences
     tracking road outlines, and exact placement of foreground trunks, mature trees, palms, and shrub beds.
2. **Sample DEM elevation across ALL edges** using `getElevation(x, z)`:
   - Ground every plinth, pier, curb, step, and planter down to `subBotY` so nothing floats
     on hillside slopes.
   - Sample `getElevation()` across the *entire* footprint and approach aprons: anchor front entrances
     to local driveway/sidewalk elevation (~3 low steps) and step the rear interior plinth separately
     above uphill terrain (`maxY`) so rear slopes never lift the front entrance onto a cliff.
   - Never cover depressed basins (e.g., reflecting pools) with a full-width terrace slab.
3. **Check `OSM_DATA.roads` and `BACKGROUND_BUILDINGS`**:
   - Confirm curbs, aprons, and stairs clear active road lanes cleanly; subdivide `buildRaisedStrip`
     (`maxStep = 0.25`) on curb-cut roads and intersecting service roads (`hitsOtherRoad(..., 0.14)`)
     so raised curbs never bridge across driveway mouths or arterial lanes.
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
- **Optional `.glb` Asset Pipeline**: Drop raw `.glb` hero/foliage assets in `assets/raw/*.glb` and run `npm run optimize-models` (`scripts/optimize-glb.mjs`) to emit quantized meshes in `public/models/` plus `public/models/manifest.json`; `AssetLoader.js` checks the manifest first so missing models cause zero 404 requests.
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
1. Keep Street View reference captures available in `images/street-view-refs/<area>/` / `scratch/tmp_sv/` (only run `--clean` if explicitly requested).
2. Run `npm run build` (must exit `0`).
3. Run a Node smoke check on the built `THREE.Group` to verify mesh count, triangle count,
   and `THREE.Box3` bounds clear nearby roads/waterways.
4. **Calibrated Car-POV 1:1 Overlap Loop & Live WebGL Verification** (`http://127.0.0.1:5173/`, `0` console/page/HTTP errors, `>= 60 FPS` on `#perf-hud`, working hover highlights, and camera-tracked 2D labels):
   - **Stage 1 (Camera Lock)**: Using `?sv=x,z,heading,pitch,fov,h&labels=0`, place the camera in the **actual driving lane** at Street View car height (`h ~0.32–0.34` above road DEM), wide FOV (`~78°–92°`), and **center-crop** the capture to match the reference photo's exact aspect ratio (never stretch vertically) until road dashes, curbs, and foreground walls align cleanly on a scratch 50/50 composite.
   - **Stage 2 (Geometry & Foliage Lock)**: Iterate modeling proportions, flush curb cuts, signage, monuments, and exact foreground/framing trees, palms, and shrubs until a 50/50 alpha-blended overlay passes visual inspection via `read_file` with no missing structures or ungrounded geometry.
   - **Stage 3 (360° Perimeter & Corner Overviews)**: Capture sequential street-level perimeter shots plus **4 elevated 3/4 corner overview shots** (`NW`, `SW`, `SE`, `NE`) and inspect every shot via `read_file` to catch detached walls, overlapping OSM placeholder boxes, diagonal surface artifacts, or map-border orphans before finishing.
5. **Autonomous One-Building-at-a-Time Batch Loop** (when asked to complete multiple buildings or the full campus):
   - Never batch-generate multiple standalone landmarks in one unverified sweep.
   - Model and verify **one building at a time** (fetching & reading all Street View angles, writing bespoke 3D geometry matching the real architecture, running Stage 1–3 Car-POV 50/50 overlay verification, and only then updating that building to `"verified"` in `src/data/progressStatus.json`).
   - Automatically advance through the queue in self-deployed batches (or parallel `subagents`/`swarm` workers with isolated workspaces) without pausing to ask the user to say `"continue"` until every requested building is genuinely 1:1 complete.
