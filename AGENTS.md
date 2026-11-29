# UP Diliman Interactive 3D Map — Agent Rules

## Scope & Visual Target
- We are building a **1:1 low-poly 3D recreation of UP Diliman**: campus landmarks (`src/scene/landmarks/*.js`), accurate roads, lane markings, yellow-black curbs, crosswalks, waiting sheds, vegetation, and trees (`src/scene/RoadBuilder.js`, `src/scene/TerrainBuilder.js`).
- Keep the matte flat-shaded low-poly architectural style (`flatShading: true`), recessed 3D structural bays/mullions (no flat procedural window textures), and merged per-material geometry (`PartCollector` + `mergeGeometries`).

## Street View Reference Workflow (Strictly Temporary)
- Use `scripts/fetch-streetview-ref.mjs` to inspect undistorted rectilinear building views (`<building-id>`) and overlapping 360° street-level rings (`--360 --world=<x>,<z>`, using `--pitch=-10` for road markings/curbs or `--pitch=2` for buildings/trees).
- Keep temporary reference images in `scratch/tmp_sv/` until the user has verified what the agent is seeing (when requested), then delete via `node scripts/fetch-streetview-ref.mjs --clean`.
- Never store or commit Street View imagery, and never echo `GOOGLE_MAPS_API_KEY` from `.env`.

## Code Style (Ponytail Anti-Bloat Discipline)
- Keep JS modules flat, minimal, and dependency-free—no speculative abstractions, dead wrappers, or premature helpers.
- Keep **JS plumbing minimal**, never strip out 3D architectural detail, road markings, or terrain grounding needed for a faithful 1:1 UP Diliman likeness.

## Workflow & Verification
- Follow `.agents/skills/upd-campus-builder/SKILL.md` for all landmark, road, marking, and vegetation rebuilds.
- Always run `npm run build` (exit `0`), verify `Box3` bounds/elevations against DEM + OSM roads, and visually inspect the live map at eye level before finishing.
