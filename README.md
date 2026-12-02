# Borderline

A geography puzzle game about borders, languages and neighbors.

## Local development

- Install dependencies with `npm install`.
- Start the development server with `npm run dev`.
- Run checks with `npm run lint` and `npm test`.
- Regenerate the precomputed map store with `npm run build:maps`.
- Create a production build with `npm run build` (the prebuild step generates local flags and map shapes).

## Map data

Country geometry is precomputed at build time into `public/data/country-shapes.json`. The browser fetches this local SVG path store once; it does not fetch remote map data or run TopoJSON/projection code at runtime. Country paths share one Equal Earth coordinate space so single-country tiles, merged tiles, detail popups, continent selection and Locate all use the same renderer. Locate supports pointer pan, wheel/pinch zoom and country hit-testing.

The active playable dataset contains 154 countries across five selectable continents. Oceania is excluded from the playable pool; its landmasses remain only as non-interactive geographic context where appropriate.

## Progressive Web App

The production app includes a web app manifest and a versioned service worker. Installability and offline behavior require the app to be served over **HTTPS** (localhost is also treated as a secure context by browsers).

The service worker precaches the app shell, manifest, local brand assets, precomputed country shapes and local flag set. JavaScript and CSS assets are discovered from the production HTML during installation so a previously installed app can cold-launch offline.

The manifest includes raster PNG icons for standard, maskable, monochrome and Apple touch icon use.
