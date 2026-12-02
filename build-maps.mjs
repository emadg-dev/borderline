// Precompute every country path into one shared Equal Earth coordinate space.
// The browser only fetches this compact SVG path store; it does no projection work.
import fs from 'node:fs/promises';
import path from 'node:path';
import {feature} from 'topojson-client';
import {geoEqualEarth, geoPath, geoArea, geoCentroid} from 'd3-geo';

const dataPath = process.argv[2] ?? './public/assets/aistudio/borderline_data_85bf8817.json';
const outFile = process.argv[3] ?? './public/data/country-shapes.json';
const topoPath = path.join(process.cwd(), 'node_modules', 'world-atlas', 'countries-50m.json');

const SCALE = 3000;
const MIN_REL_AREA = 0.05;
const TINY = new Set(['AND', 'LIE', 'MCO', 'SMR', 'VAT']);
const NAME_ALIASES = {MKD: 'Macedonia', VAT: 'Vatican'};
const LABEL_LON_LAT = {
  'North America': [-102, 42],
  'South America': [-60, -16],
  Europe: [15, 52],
  Africa: [20, 4],
  Asia: [92, 40],
};

const norm = (value) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const round = (value) => Math.round(value * 100) / 100;
const data = JSON.parse(await fs.readFile(dataPath, 'utf8'));
const topo = JSON.parse(await fs.readFile(topoPath, 'utf8'));
const playableCountries = data.countries.filter((country) => country.cont !== 'Oceania');
const clips = data.mapHints?.clip ?? {};
const features = feature(topo, topo.objects.countries).features;
const byName = new Map(features.map((item) => [norm(item.properties.name), item]));
const projection = geoEqualEarth().rotate([-10, 0]).scale(SCALE).translate([0, 0]);
const makePath = (geometry, tiny = false, project = projection) =>
  geoPath(project).digits(tiny ? 3 : 1)(geometry);
const polygonFeature = (coordinates) => ({
  type: 'Feature',
  properties: {},
  geometry: {type: 'Polygon', coordinates},
});
const inside = (point, box) =>
  point[0] >= box.lonMin && point[0] <= box.lonMax &&
  point[1] >= box.latMin && point[1] <= box.latMax;

const shapes = {};
const unmatched = [];
const usedNames = new Set();

for (const country of playableCountries) {
  const lookupName = country.mapName ?? NAME_ALIASES[country.id] ?? country.n;
  const raw = byName.get(norm(lookupName));
  if (!raw) {
    unmatched.push(`${country.id} (${lookupName})`);
    continue;
  }

  let polygons = raw.geometry.type === 'Polygon'
    ? [raw.geometry.coordinates]
    : raw.geometry.coordinates;
  const clip = clips[country.id];
  if (clip) {
    polygons = polygons.filter((polygon) =>
      inside(geoCentroid(polygonFeature(polygon)), clip));
  }
  if (!polygons.length) {
    unmatched.push(`${country.id} (no geometry after clipping)`);
    continue;
  }

  const areas = polygons.map((polygon) => {
    const rawArea = geoArea(polygonFeature(polygon));
    return rawArea > 2 * Math.PI ? 4 * Math.PI - rawArea : rawArea;
  });
  const maxArea = Math.max(...areas);
  polygons = polygons.filter((_, index) => areas[index] >= maxArea * MIN_REL_AREA);
  const geometry = {type: 'MultiPolygon', coordinates: polygons};
  const tiny = TINY.has(country.id);
  const d = makePath(geometry, tiny);
  const pathGenerator = geoPath(projection).digits(tiny ? 3 : 1);
  const [[x0, y0], [x1, y1]] = pathGenerator.bounds(geometry);
  const [cx, cy] = pathGenerator.centroid(geometry);
  const record = {
    d,
    b: [round(x0), round(y0), round(x1), round(y1)],
    c: [round(cx), round(cy)],
  };

  // Russia crosses the antimeridian. Keep a precomputed, centered single-country
  // variant for tiles/cards; merged maps continue to use the shared projection.
  if (country.id === 'RUS') {
    const rotated = geoEqualEarth().rotate(data.mapHints?.rotate?.RUS ?? [-100, 0])
      .scale(SCALE).translate([0, 0]);
    const rotatedPath = geoPath(rotated).digits(1);
    const [[sx0, sy0], [sx1, sy1]] = rotatedPath.bounds(geometry);
    record.single = {
      d: geoPath(rotated).digits(1)(geometry),
      b: [round(sx0), round(sy0), round(sx1), round(sy1)],
    };
  }

  shapes[country.id] = record;
  usedNames.add(norm(raw.properties.name));
}

// Keep the rest of the world as non-interactive context for pool/continent maps.
const context = [];
const contextBounds = [];
for (const raw of features) {
  const name = raw.properties?.name;
  if (!name || name === 'Antarctica' || usedNames.has(norm(name))) continue;
  const pathGenerator = geoPath(projection).digits(1);
  const d = pathGenerator(raw.geometry);
  if (d) {
    context.push(d);
    const [[x0, y0], [x1, y1]] = pathGenerator.bounds(raw.geometry);
    contextBounds.push([x0, y0, x1, y1]);
  }
}

const labelCoords = Object.fromEntries(
  Object.entries(LABEL_LON_LAT).map(([name, lonLat]) => {
    const point = projection(lonLat);
    return [name, point ? point.map(round) : [0, 0]];
  })
);
const allBounds = [
  ...Object.values(shapes).map((shape) => shape.b),
  ...contextBounds,
];
const bounds = allBounds.reduce((result, box) => [
  Math.min(result[0], box[0]),
  Math.min(result[1], box[1]),
  Math.max(result[2], box[2]),
  Math.max(result[3], box[3]),
], [Infinity, Infinity, -Infinity, -Infinity]);

const output = {
  meta: {
    projection: 'Equal Earth',
    scale: SCALE,
    source: 'world-atlas countries-50m (Natural Earth)',
    countryCount: Object.keys(shapes).length,
    contextCount: context.length,
    bounds: bounds.map(round),
    labelCoords,
  },
  shapes,
  context,
};

await fs.mkdir(path.dirname(outFile), {recursive: true});
const json = JSON.stringify(output);
await fs.writeFile(outFile, json);
console.log(`Generated ${Object.keys(shapes).length}/${playableCountries.length} playable country shapes and ${context.length} context shapes (${(json.length / 1024).toFixed(0)} KB).`);
if (unmatched.length) {
  console.error('Unmatched countries:\n' + unmatched.join('\n'));
  process.exitCode = 1;
}
