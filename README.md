[![UP Lakbay — UP Diliman](docs/banner.jpg)](https://up-diliman-map.vercel.app/)

# UP Lakbay

> *lakbay* (n.) — Filipino: *journey, travel, exploration*

A 1:1 low-poly 3D journey through the **University of the Philippines Diliman** campus, built with Three.js, Vite, and OpenStreetMap.

[![Launch](https://img.shields.io/badge/Launch-up--diliman--map.vercel.app-7B1113?style=for-the-badge&logo=vercel&logoColor=white)](https://up-diliman-map.vercel.app/)
[![Three.js](https://img.shields.io/badge/Three.js-0.170-18181B?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-014421?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-Data-014421?style=for-the-badge&logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org/)

## Features

- **1:1 Low-Poly Campus** — 9,400+ real-world building footprints, DEM-grounded terrain, roads, lane markings, yellow-black curbs, crosswalks, UP Lagoon, and Sunken Garden.
- **23 Custom Landmarks** — Flat-shaded 3D models for Quezon Hall & the Oblation, Palma Hall, Malcolm Hall, Melchor Hall, Carillon Tower, Parish of the Holy Sacrifice, University Theater, UP Grandstand, National Science Complex buildings, and more.
- **Search & UPCAT Lookup** — Search 400+ named buildings by name, abbreviation, category, or UPCAT venue number (`1`–`25`).
- **A\* Campus Routing** — Walking and one-way-aware driving directions with distance and ETA.
- **Atmosphere & Overlays** — Day, Golden Hour, and Night lighting modes, Traffic & Parking overlay, Compass Rose, and animated UP Ikot jeepneys.

## Controls

| Action | Input |
| --- | --- |
| Orbit / Rotate | Left-click + drag |
| Pan | Right-click + drag |
| Zoom | Scroll wheel |
| Inspect Building | Click any building or label |
| Align North | Click the Compass Rose |

## Tech Stack

- **3D Rendering:** Three.js
- **Build & Dev:** Vite
- **Map Data:** OpenStreetMap (Overpass API) & DEM elevation
- **Hosting:** Vercel

## Local Development

```bash
git clone https://github.com/ven-venuer/up-lakbay.git
cd up-lakbay
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Attribution

Map geometry and road network data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

