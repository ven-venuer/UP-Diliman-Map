<div align="center">

# UP Diliman Interactive 3D Map

An interactive, low-poly 3D campus map of the **University of the Philippines Diliman** built with **Three.js**, **Vite**, and real **OpenStreetMap** geometry.

[![Live Demo](https://img.shields.io/badge/Live_Demo-up--diliman--map.vercel.app-7b1113?style=for-the-badge&logo=vercel&logoColor=white)](https://up-diliman-map.vercel.app/)
[![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![OpenStreetMap](https://img.shields.io/badge/Data-OpenStreetMap-7EBC6F?style=for-the-badge&logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org/)

[Live Demo](https://up-diliman-map.vercel.app/) · [Report Bug](https://github.com/ven-venuer/UP-Diliman-Map/issues) · [Request Feature](https://github.com/ven-venuer/UP-Diliman-Map/issues)

</div>

---

## About

**UP Diliman Interactive 3D Map** is a browser-based 3D campus explorer for the University of the Philippines Diliman. It pairs survey-accurate OpenStreetMap footprints, roads, and terrain with custom low-poly architectural landmarks, A* campus routing, and real-time lighting presets.

## Features

- **1:1 Low-Poly 3D Campus** — Real-world OpenStreetMap footprints for 9,400+ buildings (400+ named UP buildings and 25 UPCAT testing venues), roads, walkways, curbs, crosswalks, UP Lagoon, Sunken Garden, and parking lots.
- **Custom Architectural Landmarks** — Hand-crafted low-poly 3D models for Quezon Hall & the Oblation, Palma Hall & Pavilions, Malcolm Hall, Melchor Hall, Gonzales Hall, Benitez Hall, Vargas Museum, Vinzons Hall, Carillon Tower, Parish of the Holy Sacrifice, University Theater, UP Grandstand, DiliMall, CS Library, IMath, NIP, IChem, NIGS, NIMBB, ICE, DMMME, and IMMBAN.
- **Search & Category Filtering** — Search across 400+ buildings by name, abbreviation, or UPCAT venue number (`1`–`25`), and filter by category.
- **A\* Walking & Driving Navigation** — Real OSM road-graph pathfinding with distance and ETA, supporting bidirectional walkways and one-way-aware driving routes.
- **Interactive Camera & Overlays** — Orbit, zoom, pan, click buildings or labels to inspect details, jump via presets (`Overview`, `Oval`, `Science`, `North`, `Top`), align North via the Compass Rose, and toggle Traffic & Parking overlays, Day / Golden Hour / Night modes, and animated UP Ikot jeepneys.

## Tech Stack

| Layer | Technology |
| --- | --- |
| 3D Engine | [Three.js](https://threejs.org/) |
| Build Tool | [Vite](https://vitejs.dev/) |
| Map & Road Data | [OpenStreetMap](https://www.openstreetmap.org/) (Overpass API) |
| Hosting | [Vercel](https://up-diliman-map.vercel.app/) |

## Project Structure

```text
├── src/
│   ├── data/               # Baked OpenStreetMap campus dataset (upd-osm.json)
│   └── scene/
│       └── landmarks/      # Custom low-poly 3D landmark builders
├── scripts/
│   └── fetch-osm.mjs       # Overpass API dataset fetcher
├── index.html
└── package.json
```

## Getting Started

```bash
# Install dependencies
npm install

# Start local development server
npm run dev

# Build for production
npm run build
```

To refresh the baked OpenStreetMap dataset (`src/data/upd-osm.json`) from Overpass API:

```bash
node scripts/fetch-osm.mjs
```

## Deployment

Deployed on **Vercel** at [up-diliman-map.vercel.app](https://up-diliman-map.vercel.app/). Every push to `main` triggers an automatic production build (`npm run build` → `dist/`).
