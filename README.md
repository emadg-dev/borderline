# Borderline

A geography puzzle game about borders, languages and neighbors.

## Local development

- Install dependencies with `npm install`.
- Start the development server with `npm run dev`.
- Run checks with `npm run lint` and `npm test`.
- Create a production build with `npm run build`.

## Progressive Web App

The production app includes a web app manifest and a versioned service worker. Installability and offline behavior require the app to be served over **HTTPS** (localhost is also treated as a secure context by browsers).

The service worker precaches the app shell, manifest, local brand SVGs, local map data and the local flag set. JavaScript and CSS assets are discovered from the production HTML during installation so a previously installed app can cold-launch offline.

PNG icon exports are not included yet. The manifest currently references the available SVG icons with `sizes: "any"`; export raster icons before relying on platform-specific PNG icon requirements.
