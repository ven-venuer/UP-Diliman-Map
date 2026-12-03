# UP Diliman Interactive 3D Map — Agent Rules

## Scope & Visual Target
- We are building a **1:1 low-poly 3D recreation of UP Diliman**: campus landmarks (`src/scene/landmarks/*.js`), accurate roads, lane markings, yellow-black curbs, crosswalks, waiting sheds, vegetation, and trees (`src/scene/RoadBuilder.js`, `src/scene/TerrainBuilder.js`).
- Enforce true **1:1 map scale (`1.0 world unit = 10.0 meters`)**: match real storey heights (~`0.32–0.34`/floor), single-lane driveway mouths (~`0.85–0.95` wide), narrow yellow-black curb trim (`halfW ~0.022`), and true monument/palm heights.
- Keep the matte flat-shaded low-poly architectural style (`flatShading: true`), exact top-down OSM footprints/orientations, true building proportions (never stretched or toy-like), legible 3D/crisp signage, recessed 3D structural bays/mullions (no flat procedural window textures), and merged per-material geometry (`PartCollector` + `mergeGeometries`).
- Always model real street-level context visible in references: flush driveway curb cuts, alternating yellow-black flared curbs, standalone planter islands, perimeter walls aligned to roads, campus sculptures/monuments (`src/scene/CampusMonuments.js`), and specific foreground trees, palms, and shrub beds (never placeholder trees or bare lawns where foliage exists).
- **Triangulate foreground placement across OSM + multiple angles**: never place foreground monuments or hero trunks from one oblique photo alone—verify both head-on center alignment and side-angle parallax.
- **Coordinate-first placement against OSM**: never guess `(x, z)` coordinates for monuments, sculptures, or street furniture. Verify every coordinate against `OSM_DATA.roads` (accounting for road + sidewalk width), `OSM_DATA.parkings`, and `BUILDINGS` polygons before writing placement code.
- **Relocate and correct instead of silently deleting**: when a real-world campus monument or feature is flagged as misplaced, research its true campus location and relocate/remodel it accurately rather than deleting it, unless deletion is explicitly requested.

## Street View Reference Workflow & Retention
- Never ask the user to manually screenshot Street View. Use `scripts/fetch-streetview-ref.mjs` for undistorted **16:9 widescreen** views (`<building-id>`) and overlapping 360° street-level perimeter/intersection rings (`--360 --world=<x>,<z>`, `--pitch=-10` for road markings/curbs or `--pitch=2` for buildings/trees), plus `search_web`/floor-plan lookups when foliage obscures details.
- **Never delete reference images (`--clean`) without explicit user approval.** Keep organized inspection folders in `images/street-view-refs/<area>/` and temporary captures in `scratch/tmp_sv/` until the user finishes reviewing them.
- Never commit raw Street View imagery to git, and never echo `GOOGLE_MAPS_API_KEY` from `.env`.

## Performance, Grounding & UI Integrity
- **Zero-Downgrade Optimization**: Maintain `>= 60 FPS` and `< 10-15ms` frame time without introducing visual artifacts (no diagonal face/roof lines, no z-fighting white glitches, no flickery hover states, no frozen screen-space labels, and no orphaned roads/trees at map borders).
- **Strict Grounding & Clean Slate**: Sample terrain `getElevation(x, z)` across every edge/corner so nothing floats or sinks, step hillside plinths so uphill rear terrain never forces front entrances onto a cliff, suppress colliding placeholder OSM boxes (`EXCLUDED_BG_OSM_IDS`), and verify no clipping into roads or adjacent wings.
- **Original UI & Docs**: Keep UI crisp, minimal, non-"vibe-coded" Google Maps + UP themed; never copy external project layouts (e.g., `uplbtools`) into the README or UI.

## Code Style (Ponytail Anti-Bloat Discipline)
- Keep JS modules flat, minimal, and dependency-free—no speculative abstractions, dead wrappers, or premature helpers.
- Keep **JS plumbing minimal**, never strip out 3D architectural detail, road markings, or terrain grounding needed for a faithful 1:1 UP Diliman likeness.

## Workflow & Verification
- Follow `.agents/skills/upd-campus-builder/SKILL.md` for all landmark, road, marking, and vegetation rebuilds.
- **Never fake or batch-template landmarks**: never rush multiple standalone landmarks in one pass with generic `addFootprintFacade` wrappers or guessed canopies/signs, and never mark a building `"verified"` in `src/data/progressStatus.json` without inspecting its multi-angle Street View refs and passing a 50/50 Car-POV overlay.
- **Autonomous batch execution**: when asked to finish many buildings or the whole campus, do not cut quality to finish in one turn and do not stop to ask `"continue?"` — automatically deploy your own batches (sequentially or via subagents/swarm) **one building at a time** at full 1:1 fidelity until the full request is genuinely complete.
- Never claim 1:1 overlap or ship an uncalibrated pass: calibrate Car-POV in the **actual driving lane** (`eyeHeight ~0.32–0.34` above DEM, wide Street View FOV `~78°–92°`), center-crop captures to the exact reference aspect ratio (never stretch), verify 50/50 alpha-blended overlays directly via `read_file` without adding debug sliders/checkers to the app UI, run `npm run build` (exit `0`), audit `Box3` bounds/elevations, and verify live in browser (`0` console/HTTP errors) before finishing.
- **Visual truth is the finish gate**: `npm run build`, `0` console/HTTP errors, and road clearance are necessary but **never sufficient** to finish visual 3D work. Inspect every verification screenshot against the real-world reference; if orientation, slope, proportions, or ground/parking/road placement visibly diverge, reject the pass and fix it before replying.
