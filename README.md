# Borderline

**Borderline** is a geography puzzle game about countries, borders, flags, languages, and neighbors. It combines a collection of short game modes with an interactive world map, configurable country pools, daily challenges, and offline-capable Progressive Web App (PWA) support.

The interface is in English.

## Game modes

| Mode | How to play |
| --- | --- |
| **Merge** | Slide and merge compatible countries into larger groups, inspired by tile-merging puzzle games. |
| **Chain** | Connect a starting country to a target by selecting a sequence of countries that share land borders. The shortest path earns the best score. |
| **Odd One Out** | Identify the country that does not share the hidden property with the others. |
| **Neighbors** | Select every land-border neighbor of the target country. |
| **Grow** | Build a connected group of countries, starting from a given seed country. |
| **Locate** | Find named countries on an unlabeled map. |
| **Pairs** | Match six country maps with their corresponding country cards (names, flags, or capitals, depending on the selected card face). |
| **Quartets** | Find four groups of four countries connected by hidden themes. Each puzzle uses one group from each tier and is shared daily by UTC date. |

Most modes support difficulty settings, mistake limits, and hints where applicable. Available options depend on the mode. Quartets always uses the complete playable country pool, has no rule, continent, or difficulty selectors, and keeps the mistake limit. Its daily puzzle is deterministic by UTC date; daily share text contains only a colored-square guess grid.

## Quartets puzzle data and generation

Quartets statically imports `public/assets/aistudio/quartets_data.json`, so curated connections and the generator are included in the offline application bundle. Additional buckets are derived from the existing playable-country dataset (names, capitals, flags, population, borders, languages, currencies, and organizations). Every generated puzzle is checked against all curated and derived candidates for a unique four-group partition before it can be shown. The daily seed is based on the UTC calendar date.

## Geography and compatibility rules

The playable country pool is organized into five selectable continents:

- Africa
- Asia
- Europe
- North America
- South America

Oceania is intentionally excluded from the playable pool.

Depending on the selected mode, countries can be related using these compatibility rules:

- **Land border** — countries share a land border.
- **Language** — countries share a supported language.
- **Flag colors** — flags share a configurable number of colors.
- **Continent** — countries belong to the same continent.
- **Capital initial** — capital names share the required initial.
- **Population tier** — countries fall within the same population tier.
- **Currency** — countries share a currency or configured currency family.
- **Organization** — countries share one of the selected international organizations.

The setup screen lets players choose continents, rules, difficulty, and other mode-specific options. Some modes use a fixed rule by design.

## Getting started

### Requirements

- Node.js compatible with the installed Vite version
- npm
- Git (optional, for version control)

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

Vite serves the app at:

```text
http://localhost:3000
```

The development server is configured to listen on all network interfaces, so it can also be opened from another device on the same network using the development machine's LAN address.

### Run checks

```bash
npm run lint
npm test -- --run
```

### Create a production build

```bash
npm run build
```

The build runs a prebuild step that generates the local SVG flag set and precomputed country map shapes before Vite creates the production bundle in `dist/`.

To preview the production build locally:

```bash
npm run preview
```

## Useful npm scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000. |
| `npm run lint` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the Vitest test suite. |
| `npm test -- --run` | Run the test suite once (CI-style). |
| `npm run build` | Generate map/flag assets and build the production app. |
| `npm run preview` | Preview the production build locally. |
| `npm run build:maps` | Regenerate the precomputed country geometry store. |
| `npm run build:icons` | Generate the PWA and platform icon PNG files. |

## Maps and country geometry

Borderline renders country outlines from a local, precomputed SVG path store.

- Source geometry is built from the `world-atlas` `countries-50m` dataset, using the Natural Earth map data.
- `build-maps.mjs` uses `d3-geo` and `topojson-client` at build time.
- The map projection is Equal Earth.
- The generated data is written to `public/data/country-shapes.json`.
- Each country entry includes its SVG path, bounds, and centroid. A centered single-country variant is also generated where needed.
- The browser fetches this local JSON store; it does not fetch map geometry from a third-party service or perform the projection work at runtime.

To regenerate the geometry store:

```bash
npm run build:maps
```

The default input is `public/assets/aistudio/borderline_data_85bf8817.json`. The generated file is consumed by the map renderer in `src/maps/atlas.ts`.

## Flags and visual assets

Country flags are served as local SVG files from `public/flags/`. SVG keeps flag artwork sharp at different display sizes and map zoom levels.

The flag build script maps the ISO alpha-2 and alpha-3 country codes in the country dataset to the installed `flag-icons` SVG assets. Iran uses the project's own artwork in `scripts/assets/irn-lion-sun.svg`. A generated `public/flags/manifest.json` records the output set.

Flag generation is part of the normal production prebuild:

```bash
node scripts/build-flags.mjs
```

Brand source assets live in `brand/`. PWA and platform icon PNGs can be regenerated with:

```bash
npm run build:icons
```

## Project structure

```text
.
├── brand/                  # Brand identity and source icon artwork
├── public/
│   ├── assets/              # Source country/game data
│   ├── data/                # Generated country geometry
│   ├── flags/               # Generated local SVG flags
│   ├── icons/               # PWA and platform icons
│   ├── manifest.webmanifest # PWA manifest
│   └── sw.js                # Service worker
├── scripts/                 # Asset generation scripts
├── src/
│   ├── brand/               # Brand components and tokens
│   ├── components/          # Shared React components
│   ├── data/                # Country data access and selectors
│   ├── game/                # Merge game engine and pool validation
│   ├── maps/                # Map data loading, caching, and rendering
│   ├── modes/               # Puzzle mode definitions and logic
│   ├── pwa/                 # PWA registration and helpers
│   ├── rules/               # Country compatibility evaluators
│   ├── types/               # Shared TypeScript types
│   ├── ui/                  # Screens and mode-specific UI
│   └── utils/               # Shared utilities
├── build-maps.mjs           # Country geometry generation
├── index.html
├── package.json
├── vite.config.ts
└── wrangler.jsonc           # Cloudflare Worker/static asset configuration
```

## Architecture notes

### Puzzle modes

Each game mode is implemented as a separate module under `src/modes/`. A mode defines its metadata, puzzle creation, validation, and action checking. Shared mode contracts and seeded random-number utilities live alongside the mode implementations.

The application coordinates the active mode and shared screens in `src/App.tsx`. Mode-specific screens and interactions live under `src/ui/modes/`.

### Rules and graph operations

Compatibility evaluators are implemented independently under `src/rules/`. The shared graph utilities in `src/modes/graph.ts` are used by modes that need country connectivity and shortest paths.

### Local-first map rendering

Country geometry and flag artwork are included in the deployed static assets. This avoids depending on a live map tile provider for the core game map and allows the map to remain available offline after the required assets have been cached.

### Persistence

Player setup preferences, settings, scores, and statistics are stored locally in the browser. The project does not require a hosted application database for its current gameplay features.

## Progressive Web App

Borderline includes a web app manifest and a versioned service worker.

- The app can be installed from supported browsers.
- The service worker precaches the app shell, manifest, brand assets, country shapes, and local flags.
- Production JavaScript and CSS assets are discovered from the built HTML during installation.
- Offline cold launch is supported after the required assets have been successfully cached.
- Installability and service-worker behavior require HTTPS; browsers also treat `localhost` as a secure context.

PWA configuration lives in `public/manifest.webmanifest` and `public/sw.js`, with registration helpers under `src/pwa/`.

## Deployment

The project is configured for Cloudflare Workers static assets and Cloudflare Pages.

Build before deploying:

```bash
npm run build
```

### Cloudflare Worker

Deploy the Worker and its static assets using Wrangler:

```bash
npx wrangler deploy
```

The Worker configuration is in `wrangler.jsonc`; it serves the production files from `dist/` and uses single-page application fallback behavior.

### Cloudflare Pages

Deploy the generated static site:

```bash
npx wrangler pages deploy ./dist --project-name=borderline --branch=main
```

The Pages project must already exist in the Cloudflare account. The command above deploys the contents of `dist/` to the `main` branch.

## Development guidelines

- Keep the app interface in English.
- Keep map geometry and flag assets local; avoid adding a runtime dependency on third-party map tiles for core gameplay.
- Update or add tests when changing game rules, puzzle generation, scoring, or user interactions.
- Run `npm run lint`, `npm test -- --run`, and `npm run build` before committing changes.
- Do not commit generated local data or personal files unless they are explicitly part of the change.

## License and data attribution

Check the licenses and attribution requirements of the source country dataset, `world-atlas`, `flag-icons`, and any bundled artwork before redistributing modified or standalone copies. The project's Iran flag artwork is maintained in `scripts/assets/irn-lion-sun.svg`.
