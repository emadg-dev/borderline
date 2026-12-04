// Build candidate sea connections (minimum vertex-to-vertex great-circle distance <= 200km).
// This script is intentionally separate from build/prebuild: run it manually and review its diff.
import fs from 'node:fs/promises';
import path from 'node:path';
import {feature, neighbors} from 'topojson-client';
import {geoArea, geoCentroid, geoDistance} from 'd3-geo';

if (Number.parseInt(process.versions.node.split('.')[0], 10) < 18) {
  throw new Error('build-links.mjs requires Node.js 18 or newer.');
}
const root = process.cwd();
const basePath = path.resolve(root, process.argv[2] ?? 'borderline_data.json');
const extensionPath = path.resolve(root, process.argv[3] ?? 'borderline_data.extension.json');
const topoPath = path.join(root, 'node_modules', 'world-atlas', 'countries-50m.json');
const EARTH_RADIUS_KM = 6371.0088;
const MAX_KM = 200;
const norm = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const base = JSON.parse(await fs.readFile(basePath, 'utf8'));
const extension = JSON.parse(await fs.readFile(extensionPath, 'utf8'));
const countries = [...base.countries, ...(extension.countries ?? [])];
const deepMerge = (a, b) => {
  if (Array.isArray(a) && Array.isArray(b)) return [...new Set([...a, ...b])];
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const out = {...a};
    for (const [key, value] of Object.entries(b)) out[key] = key in out ? deepMerge(out[key], value) : value;
    return out;
  }
  return b ?? a;
};
const hints = deepMerge(base.mapHints ?? {}, extension.mapHints ?? {});
const topo = JSON.parse(await fs.readFile(topoPath, 'utf8'));
const topo10 = JSON.parse(await fs.readFile(path.join(root, 'node_modules', 'world-atlas', 'countries-10m.json'), 'utf8'));
const features = feature(topo, topo.objects.countries).features;
const features10 = feature(topo10, topo10.objects.countries).features;
const indexFeatures = (items) => new Map(items.filter((f) => f.properties?.name).map((f) => [norm(f.properties.name), f]));
const byName = indexFeatures(features);
const byName10 = indexFeatures(features10);
const aliases = {MKD: 'Macedonia', VAT: 'Vatican', COD: 'Democratic Republic of the Congo', COG: 'Republic of the Congo'};
const polygonFeature = (coordinates) => ({type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates}});
const correctedArea = (polygon) => {
  const area = geoArea(polygonFeature(polygon));
  return area > 2 * Math.PI ? 4 * Math.PI - area : area;
};
const GRID_CELL_KM = MAX_KM;
const toCartesian = ([lon, lat]) => {
  const lambda = lon * Math.PI / 180;
  const phi = lat * Math.PI / 180;
  const cosPhi = Math.cos(phi);
  return [
    EARTH_RADIUS_KM * cosPhi * Math.cos(lambda),
    EARTH_RADIUS_KM * cosPhi * Math.sin(lambda),
    EARTH_RADIUS_KM * Math.sin(phi),
  ];
};
const cellKey = (x, y, z) => `${Math.floor(x / GRID_CELL_KM)},${Math.floor(y / GRID_CELL_KM)},${Math.floor(z / GRID_CELL_KM)}`;
const buildVertexGrid = (points) => {
  const grid = new Map();
  for (const point of points) {
    const xyz = toCartesian(point);
    const key = cellKey(...xyz);
    const bucket = grid.get(key);
    if (bucket) bucket.push(point);
    else grid.set(key, [point]);
  }
  return grid;
};
const minimumVertexDistanceKm = (pointsA, gridB) => {
  let minKm = Infinity;
  for (const pointA of pointsA) {
    const [x, y, z] = toCartesian(pointA);
    const ix = Math.floor(x / GRID_CELL_KM);
    const iy = Math.floor(y / GRID_CELL_KM);
    const iz = Math.floor(z / GRID_CELL_KM);
    // A great-circle distance <= 200km implies a 3D chord distance <= 200km.
    // With 200km cells, every qualifying vertex must be in one of these 27 buckets.
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = gridB.get(`${ix + dx},${iy + dy},${iz + dz}`);
          if (!bucket) continue;
          for (const pointB of bucket) {
            const km = geoDistance(pointA, pointB) * EARTH_RADIUS_KM;
            if (km < minKm) minKm = km;
            if (minKm <= 0.001) return minKm;
          }
        }
      }
    }
  }
  return minKm;
};
const geometryById = new Map();
for (const country of countries) {
  const name = country.mapName ?? aliases[country.id] ?? country.n;
  let raw = byName.get(norm(name));
  if (!raw) raw = byName10.get(norm(name));
  let polygons;
  if (raw) {
    polygons = raw.geometry.type === 'Polygon' ? [raw.geometry.coordinates] : raw.geometry.coordinates;
  } else if (country.id === 'VCT') {
    const islandCenters = [
      [-61.20, 13.25, 0.075, 0.035], [-61.13, 13.00, 0.018, 0.012],
      [-61.18, 12.89, 0.014, 0.010], [-61.33, 12.70, 0.016, 0.011],
      [-61.38, 12.65, 0.012, 0.009], [-61.43, 12.60, 0.018, 0.012],
      [-61.40, 12.53, 0.012, 0.009],
    ];
    polygons = islandCenters.map(([lon, lat, dx, dy]) => [[
      [lon - dx, lat - dy], [lon + dx, lat - dy],
      [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy],
    ]]);
  } else {
    continue;
  }
  const clip = hints.clip?.[country.id];
  if (clip) polygons = polygons.filter((polygon) => {
    const [lon, lat] = geoCentroid(polygonFeature(polygon));
    return lon >= clip.lonMin && lon <= clip.lonMax && lat >= clip.latMin && lat <= clip.latMax;
  });
  const areas = polygons.map(correctedArea);
  const maxArea = Math.max(0, ...areas);
  if (!new Set(hints.keepAllPolygons ?? []).has(country.id)) {
    const threshold = Number(hints.minRelArea?.[country.id] ?? 0.05);
    polygons = polygons.filter((polygon, i) => areas[i] >= maxArea * threshold);
  }
  const points = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (const point of ring) points.push(point);
    }
  }
  if (!points.length) continue;
  const center = geoCentroid({type: 'MultiPoint', coordinates: points});
  const radius = Math.max(...points.map((point) => geoDistance(center, point))) * EARTH_RADIUS_KM;
  geometryById.set(country.id, {points, center, radius});
}
const vertexGridById = new Map(
  [...geometryById].map(([countryId, geometry]) => [countryId, buildVertexGrid(geometry.points)])
);
const borderPairs = new Set();
for (const country of countries) {
  for (const neighbor of country.b ?? []) {
    borderPairs.add([country.id, neighbor].sort().join(':'));
  }
}
// Fixed engineered crossings are already represented at the fixed-link level.
for (const [a, b] of extension.links?.fixed ?? []) {
  borderPairs.add([a, b].sort().join(':'));
}
// The base game adjacency list is curated and is not a complete cartographic topology.
// Exclude every true shared land boundary from World Atlas at both available scales.
const countryIdByTopoName = new Map(
  countries.map((country) => [
    norm(country.mapName ?? aliases[country.id] ?? country.n),
    country.id,
  ])
);
const addTopologyLandPairs = (topology) => {
  const geometries = topology.objects.countries.geometries;
  const adjacency = neighbors(geometries);
  for (let i = 0; i < geometries.length; i++) {
    const idA = countryIdByTopoName.get(norm(geometries[i].properties?.name));
    if (!idA) continue;
    for (const j of adjacency[i]) {
      const idB = countryIdByTopoName.get(norm(geometries[j].properties?.name));
      if (idB && idA !== idB) borderPairs.add([idA, idB].sort().join(':'));
    }
  }
};
addTopologyLandPairs(topo);
addTopologyLandPairs(topo10);
const existingSea = new Map((extension.links?.sea ?? []).map((link) => [[link[0], link[1]].sort().join(':'), link]));
const sea = [];
const missingGeometry = [];
let tested = 0;
for (let i = 0; i < countries.length; i++) {
  const a = countries[i];
  const ga = geometryById.get(a.id);
  if (!ga) { missingGeometry.push(a.id); continue; }
  for (let j = i + 1; j < countries.length; j++) {
    const b = countries[j];
    const pairKey = [a.id, b.id].sort().join(':');
    if (borderPairs.has(pairKey)) continue;
    const gb = geometryById.get(b.id);
    if (!gb) continue;
    const centerDistance = geoDistance(ga.center, gb.center) * EARTH_RADIUS_KM;
    if (Math.max(0, centerDistance - ga.radius - gb.radius) > MAX_KM) continue;
    tested++;
    // Exact minimum among all vertex pairs that can satisfy the 200km threshold.
    // Spatial hashing avoids the prohibitively expensive all-vertices Cartesian product.
    const minKm = minimumVertexDistanceKm(ga.points, vertexGridById.get(b.id));
    // Keep point-only contacts as 0km candidates when TopoJSON confirms
    // that the pair does not share a land-boundary arc.
    if (minKm <= MAX_KM) {
      const previous = existingSea.get(pairKey);
      sea.push([a.id, b.id, Math.round(minKm * 10) / 10, ...(previous?.[3] ? [previous[3]] : [])]);
    }
  }
}
sea.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
extension.links = {...(extension.links ?? {}), sea};
await fs.writeFile(extensionPath, JSON.stringify(extension, null, 2) + '\n', 'utf8');
console.log(`Wrote ${sea.length} sea connections within ${MAX_KM}km to ${path.basename(extensionPath)}.`);
console.log(`Bounding-sphere candidate pairs evaluated: ${tested}.`);
if (missingGeometry.length) console.warn('Countries without 50m geometry:', missingGeometry.join(', '));
console.log('Review the extension JSON diff before accepting these generated candidates.');
