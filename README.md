<div align="center">

<a href="https://up-diliman-map.vercel.app/">
  <img src="docs/banner.svg" alt="UP Diliman Interactive 3D Map Banner" width="100%" />
</a>

<br/>

[![Live Map](https://img.shields.io/badge/Launch_3D_Map-up--diliman--map.vercel.app-7B1113?style=for-the-badge&logo=vercel&logoColor=white)](https://up-diliman-map.vercel.app/)
[![Three.js](https://img.shields.io/badge/Three.js-0.170-18181B?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-014421?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-Overpass_API-014421?style=flat-square&logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org/)

[**Launch 3D Map**](https://up-diliman-map.vercel.app/) · [**Architecture**](#-architecture-pipeline) · [**Landmarks**](#-custom-landmarks-catalog) · [**Local Setup**](#-quick-start) · [**Issues**](https://github.com/ven-venuer/UP-Diliman-Map/issues)

</div>

---

## Campus by the Numbers

| <div align="center">9,400+</div> | <div align="center">23</div> | <div align="center">400+</div> | <div align="center">A*</div> |
| :---: | :---: | :---: | :---: |
| **Real OSM Buildings**<br/>Survey-accurate campus & surrounding footprints | **Custom 3D Landmarks**<br/>Hand-crafted flat-shaded architectural models | **Searchable Venues**<br/>Named UP buildings & 25 UPCAT testing sites | **Smart Routing**<br/>Walking walkways & one-way-aware driving ETA |

---

## Core Experience

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏛️ 1:1 Low-Poly Architecture</h3>
      Matte flat-shaded architectural craft (<code>flatShading</code>) with recessed 3D structural bays, mullions, colonnades, and merged per-material geometry via <code>PartCollector</code>.
    </td>
    <td width="50%" valign="top">
      <h3>🗺️ Survey-Accurate Campus</h3>
      Grounded against real DEM terrain elevation and OpenStreetMap geometry—complete with lane markings, yellow-black curbs, crosswalks, waiting sheds, UP Lagoon, and Sunken Garden.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 Smart Navigation &amp; Search</h3>
      Find any venue across 400+ buildings by name, abbreviation, or UPCAT number (<code>1</code>–<code>25</code>), filter by category, and compute A* walking or one-way-aware driving routes.
    </td>
    <td width="50%" valign="top">
      <h3>🌤️ Live Atmosphere &amp; Overlays</h3>
      Switch between <strong>Day</strong>, <strong>Golden Hour</strong>, and <strong>Night</strong> modes, inspect live Traffic &amp; Parking overlays, snap to North on the Compass Rose, and watch UP Ikot jeepneys circulate.
    </td>
  </tr>
</table>

---

## Custom Landmarks Catalog

<details>
<summary><strong>Explore all 23 bespoke 3D landmark modules across Academic Oval, Science Complex, and Campus Icons</strong></summary>

<br/>

| Campus Zone | Landmark Modules (`src/scene/landmarks/`) |
| --- | --- |
| **Academic Oval** | `QuezonHall.js` · `PalmaHall.js` · `PalmaPavilions.js` · `MalcolmHall.js` · `MelchorHall.js` · `GonzalesHall.js` · `BenitezHall.js` · `VinzonsHall.js` · `VargasMuseum.js` |
| **National Science Complex** | `CSLibrary.js` · `IMath.js` · `NIP.js` · `IChem.js` · `NIGS.js` · `NIMBB.js` · `ICE.js` · `DMMME.js` · `IMMBAN.js` |
| **Arts, Athletics &amp; Icons** | `CarillonTower.js` · `ParishChapel.js` · `UniversityTheater.js` · `UPGrandstand.js` · `DiliMall.js` |

</details>

---

## Architecture Pipeline

```mermaid
flowchart LR
    Data["OpenStreetMap + DEM\n(src/data/)"] --> Scene["SceneManager\n(src/scene/)"]
    Data --> Router["A* Router\n(src/routing/)"]
    Scene --> Builders["Terrain · Roads · Buildings\n23 Landmarks · Foliage · Ikot Traffic"]
    Router --> RouteVis["RouteVisualizer\n(Walk & One-Way Drive)"]
    Builders --> WebGL["Three.js WebGL Viewport\n(src/ui/ + src/main.js)"]
    RouteVis --> WebGL
```

---

## Quick Start

```bash
# Install dependencies
npm install

# Start Vite dev server
npm run dev

# Build production bundle (dist/)
npm run build
```

Refresh campus map or elevation datasets when needed:

```bash
node scripts/fetch-osm.mjs        # Fetch OpenStreetMap geometry via Overpass API
node scripts/fetch-elevation.mjs  # Refresh terrain elevation grid
```

<details>
<summary><strong>Project Map — Directory Layout</strong></summary>

```text
├── docs/
│   └── banner.svg                # Custom low-poly SVG hero banner
├── scripts/
│   ├── fetch-osm.mjs             # Overpass API campus dataset builder
│   ├── fetch-elevation.mjs       # DEM terrain elevation sampler
│   ├── fetch-photos.mjs          # Landmark photo reference helper
│   ├── fetch-streetview-ref.mjs  # Temporary rectilinear Street View inspector
│   └── stitch-streetview-pano.py # 360° reference panorama utility
├── src/
│   ├── data/                     # Baked OSM + elevation datasets
│   ├── routing/                  # A* campus graph router
│   ├── scene/
│   │   ├── landmarks/            # 23 custom UP Diliman 3D landmarks
│   │   ├── TerrainBuilder.js     # DEM terrain & lagoon/creek ground
│   │   ├── RoadBuilder.js        # OSM roads, markings, curbs, crosswalks
│   │   ├── BuildingBuilder.js    # Extruded campus buildings & PBR facades
│   │   ├── FoliageBuilder.js     # Acacia trees, palms & campus greenery
│   │   ├── BarrierBuilder.js     # Fences, bollards & campus barriers
│   │   ├── OvalStructures.js     # Academic Oval plaza structures
│   │   ├── RouteVisualizer.js    # 3D pathfinding overlay
│   │   ├── TrafficAnimator.js    # Animated UP Ikot jeepneys
│   │   ├── LabelManager.js       # 3D-to-screen building labels
│   │   ├── TextureFactory.js     # Procedural architectural textures
│   │   └── SceneManager.js       # Three.js lighting, camera & lifecycle
│   ├── styles/                   # Viewport & HUD stylesheets
│   ├── ui/                       # Search, inspector, routing & mode controls
│   └── main.js                   # Application entry point
├── index.html
└── package.json
```

</details>

---

<div align="center">

**14.6538° N, 121.0685° E** · Diliman, Quezon City

[up-diliman-map.vercel.app](https://up-diliman-map.vercel.app/)

</div>
