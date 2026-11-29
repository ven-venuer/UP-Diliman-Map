# UP Diliman Interactive 3D Map

An interactive, survey-accurate 3D campus map of the **University of the Philippines Diliman** built with **Three.js**, **Vite**, and real **OpenStreetMap** geometry.

## Features

- **Real OpenStreetMap 3D Campus** — Extruded real-world footprints for 9,400+ campus and surrounding buildings (including 400+ named UP buildings and all 25 UPCAT 2026 testing venues), real roads, walkways, parks, Katipunan Creek, UP Lagoon, Sunken Garden, and campus parking lots.
- **Procedural PBR Textures & Custom Landmarks** — Tileable architectural concrete, glass curtain-wall, warm stucco, and lab facades with bump maps and night window illumination, terracotta/metal/concrete roofs, rippled water, and custom 3D models for Quezon Hall & the Oblation, Parish of the Holy Sacrifice, UP Carillon Tower, PAGASA Observatory, and the Katipunan Footbridge.
- **Interactive Camera & Inspection** — Orbit, zoom, pan, click any named building or projected label to focus and inspect details, jump via camera presets (`Overview`, `Oval`, `Science`, `North`, `Top`), or click the live Compass Rose to align North.
- **Search & Category Filtering** — Search across 400+ buildings by name, abbreviation, or UPCAT number (`1`–`25`), and filter by category.
- **A\* Walking & Driving Navigation** — Real OSM road-graph pathfinding with distance and ETA, supporting bidirectional walking paths and one-way-aware driving routes.
- **Live Campus Overlays** — Toggleable Traffic & Parking overlay (Two-Way Orange, One-Way Green with directional arrows, Parking Blue), Day / Golden Hour / Night lighting modes, labels, and animated UP Ikot jeepneys.

## Getting Started

```bash
npm install
npm run dev
```

Refresh the baked OpenStreetMap dataset (`src/data/upd-osm.json`) from Overpass API:

```bash
node scripts/fetch-osm.mjs
```

Build for production:

```bash
npm run build
```
