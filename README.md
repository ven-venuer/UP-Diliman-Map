[![UP Diliman Interactive 3D Map](docs/banner.jpg)](https://up-diliman-map.vercel.app/)

# UP Diliman Interactive 3D Map

A browser-based 1:1 low-poly 3D recreation of the **University of the Philippines Diliman** built with Three.js, Vite, and OpenStreetMap. Explore 9,400+ survey-accurate campus buildings, 23 custom architectural landmarks, and A* walking and driving routes in real time.

**[Open Live 3D Map →](https://up-diliman-map.vercel.app/)**

---

## What's Inside

- **1:1 Low-Poly Campus** — Extruded OpenStreetMap footprints for 9,400+ buildings (including 400+ named UP venues and all 25 UPCAT testing sites), grounded on DEM terrain with roads, lane markings, yellow-black curbs, crosswalks, waiting sheds, UP Lagoon, and Sunken Garden.
- **23 Custom Architectural Landmarks** — Flat-shaded 3D models with recessed structural bays and mullions:
  - *Academic Oval:* Quezon Hall & Oblation, Palma Hall & Pavilions, Malcolm Hall, Melchor Hall, Gonzales Hall, Benitez Hall, Vinzons Hall, Vargas Museum
  - *National Science Complex:* CS Library, IMath, NIP, IChem, NIGS, NIMBB, ICE, DMMME, IMMBAN
  - *Campus Icons & Venues:* Carillon Tower, Parish of the Holy Sacrifice, University Theater, UP Grandstand, DiliMall
- **A\* Routing & Search** — Search 400+ buildings by name, abbreviation, or UPCAT number (`1`–`25`), filter by category, and compute walking or one-way-aware driving routes with distance and ETA.
- **Atmosphere & Live Overlays** — Switch between Day, Golden Hour, and Night lighting, toggle Traffic & Parking overlays, snap North with the Compass Rose, and watch animated UP Ikot jeepneys circulate.

## How It Works

```mermaid
flowchart LR
    Data["OpenStreetMap + DEM\n(src/data/)"] --> Scene["SceneManager\n(src/scene/)"]
    Data --> Router["A* Router\n(src/routing/)"]
    Scene --> Builders["Terrain · Roads · Buildings\n23 Landmarks · Foliage · Ikot Traffic"]
    Router --> RouteVis["RouteVisualizer\n(Walk & One-Way Drive)"]
    Builders --> WebGL["Three.js WebGL Viewport\n(src/ui/ + src/main.js)"]
    RouteVis --> WebGL
```

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Refresh baked campus data from Overpass API or DEM elevation:

```bash
node scripts/fetch-osm.mjs
node scripts/fetch-elevation.mjs
```

---

14.6538° N, 121.0685° E · Diliman, Quezon City · [up-diliman-map.vercel.app](https://up-diliman-map.vercel.app/)
