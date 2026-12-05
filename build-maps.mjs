// Borderline map asset builder v2.
// Builds the complete 194-country shape store from the immutable base + extension.
import fs from 'node:fs/promises';
import path from 'node:path';
import {feature} from 'topojson-client';
import {geoEqualEarth, geoPath, geoArea, geoCentroid, geoDistance} from 'd3-geo';

const root = process.cwd();
const basePath = path.resolve(root, process.argv[2] ?? 'borderline_data.json');
const extensionPath = path.resolve(root, process.argv[3] ?? 'borderline_data.extension.json');
const outFile = path.resolve(root, process.argv[4] ?? 'public/data/country-shapes.json');
const atlasDir = path.join(root, 'node_modules', 'world-atlas');
const SCALE = 3000;
const WORLD_ROTATION = [-10, 0];
const NAME_ALIASES = {MKD: 'Macedonia', VAT: 'Vatican', COD: 'Democratic Republic of the Congo', COG: 'Republic of the Congo'};
const LABEL_LON_LAT = {
  'North America': [-102, 42], 'South America': [-60, -16],
  Europe: [15, 52], Africa: [20, 4], Asia: [92, 40],
};
const norm = (value) => String(value ?? '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
const round = (value) => Math.round(value * 100) / 100;
const deepMerge = (a, b) => {
  if (Array.isArray(a) && Array.isArray(b)) return [...new Set([...a, ...b])];
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const out = {...a};
    for (const [k, v] of Object.entries(b)) out[k] = k in out ? deepMerge(out[k], v) : v;
    return out;
  }
  return b ?? a;
};
const base = JSON.parse(await fs.readFile(basePath, 'utf8'));
const extension = JSON.parse(await fs.readFile(extensionPath, 'utf8'));
const countries = [...base.countries, ...(extension.countries ?? [])];
if (countries.length !== 194) throw new Error(`Expected 194 countries, got ${countries.length}`);
const hints = deepMerge(base.mapHints ?? {}, extension.mapHints ?? {});
const topo50 = JSON.parse(await fs.readFile(path.join(atlasDir, 'countries-50m.json'), 'utf8'));
const topo10 = JSON.parse(await fs.readFile(path.join(atlasDir, 'countries-10m.json'), 'utf8'));
const getFeatures = (topo) => feature(topo, topo.objects.countries).features;
const features50 = getFeatures(topo50);
const features10 = getFeatures(topo10);
const indexFeatures = (features) => new Map(features.filter((f) => f.properties?.name).map((f) => [norm(f.properties.name), f]));
const byName50 = indexFeatures(features50);
const byName10 = indexFeatures(features10);
const allFeatures = [...features50];
const projection = geoEqualEarth().rotate(WORLD_ROTATION).scale(SCALE).translate([0, 0]);
const makeFeature = (coordinates) => ({type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates}});
const isInside = (point, box) => point[0] >= box.lonMin && point[0] <= box.lonMax && point[1] >= box.latMin && point[1] <= box.latMax;
const areaOf = (polygon) => {
  const area = geoArea(makeFeature(polygon));
  return area > 2 * Math.PI ? 4 * Math.PI - area : area;
};
const shapes = {};
const unmatched = [];
const fallbackUsed = [];
const used50Names = new Set();

for (const country of countries) {
  const lookupName = country.mapName ?? NAME_ALIASES[country.id] ?? country.n;
  const key = norm(lookupName);
  let raw = byName50.get(key);
  let sourceScale = '50m';
  if (!raw) {
    raw = byName10.get(key);
    sourceScale = '10m-fallback';
    if (raw) fallbackUsed.push(`${country.id} (${lookupName})`);
  }
  if (!raw && country.id === 'VCT') {
    // world-atlas omits this small island chain at both published scales.
    // Preserve a clearly marked low-detail fallback rather than silently dropping the country.
    const islandCenters = [
      [-61.20, 13.25, 0.075, 0.035], [-61.13, 13.00, 0.018, 0.012],
      [-61.18, 12.89, 0.014, 0.010], [-61.33, 12.70, 0.016, 0.011],
      [-61.38, 12.65, 0.012, 0.009], [-61.43, 12.60, 0.018, 0.012],
      [-61.40, 12.53, 0.012, 0.009],
    ];
    // d3-geo expects exterior polygon rings in clockwise order. Keep each
    // tiny island ring clockwise so it represents the island, not the
    // complementary surface of the globe (which would corrupt world bounds).
    const polygons = islandCenters.map(([lon, lat, dx, dy]) => [[
      [lon - dx, lat - dy], [lon - dx, lat + dy],
      [lon + dx, lat + dy], [lon + dx, lat - dy], [lon - dx, lat - dy],
    ]]);
    const geometry = {type: 'MultiPolygon', coordinates: polygons};
    const generator = geoPath(projection).digits(3);
    const [[x0, y0], [x1, y1]] = generator.bounds(geometry);
    const [cx, cy] = generator.centroid(geometry);
    shapes[country.id] = {
      d: generator(geometry),
      b: [round(x0), round(y0), round(x1), round(y1)],
      c: [round(cx), round(cy)],
      markers: polygons.map((polygon) => {
        const [mx, my] = geoCentroid(makeFeature(polygon));
        const point = projection([mx, my]);
        return point.map(round);
      }),
      dispersed: true,
      sourceScale: 'manual-low-detail-fallback',
    };
    fallbackUsed.push('VCT (manual island-chain fallback; absent from world-atlas 50m/10m)');
    continue;
  }
  if (!raw) {
    unmatched.push(`${country.id} (${lookupName})`);
    continue;
  }
  if (sourceScale === '50m') used50Names.add(norm(raw.properties.name));
  let polygons = raw.geometry.type === 'Polygon' ? [raw.geometry.coordinates] : raw.geometry.coordinates;
  const clip = hints.clip?.[country.id];
  if (clip) polygons = polygons.filter((polygon) => isInside(geoCentroid(makeFeature(polygon)), clip));
  if (!polygons.length) {
    unmatched.push(`${country.id} (no geometry after clipping)`);
    continue;
  }
  const areas = polygons.map(areaOf);
  const maxArea = Math.max(...areas);
  const keepAll = new Set(hints.keepAllPolygons ?? []).has(country.id);
  const minRelArea = Number(hints.minRelArea?.[country.id] ?? 0.05);
  if (!keepAll) polygons = polygons.filter((polygon, i) => areas[i] >= maxArea * minRelArea);
  if (!polygons.length) {
    unmatched.push(`${country.id} (no polygons survived area filter)`);
    continue;
  }

  const frame = hints.frames?.[country.id] ?? null;
  const countryProjection = frame === 'pacific'
    ? geoEqualEarth().rotate([-180, 0]).scale(SCALE).translate([0, 0])
    : projection;
  const geometry = {type: 'MultiPolygon', coordinates: polygons};
  const isTiny = new Set(hints.digits3 ?? []).has(country.id);
  const pathGenerator = geoPath(countryProjection).digits(isTiny ? 3 : 1);
  const d = pathGenerator(geometry);
  const [[x0, y0], [x1, y1]] = pathGenerator.bounds(geometry);
  const [cx, cy] = pathGenerator.centroid(geometry);
  const markers = [];
  const fullWidth = Math.max(1, x1 - x0);
  for (const polygon of polygons) {
    const polygonGeometry = makeFeature(polygon);
    const [[px0, py0], [px1, py1]] = pathGenerator.bounds(polygonGeometry);
    const [pcx, pcy] = pathGenerator.centroid(polygonGeometry);
    if ((px1 - px0) < fullWidth * 0.01) {
      markers.push([round(pcx), round(pcy)]);
    }
  }
  const record = {
    d,
    b: [round(x0), round(y0), round(x1), round(y1)],
    c: [round(cx), round(cy)],
    ...(markers.length ? {markers} : {}),
    ...(frame ? {frame} : {}),
    ...(new Set(hints.dispersed ?? []).has(country.id) ? {dispersed: true} : {}),
    sourceScale,
  };
  // FJI and KIR are represented by their dedicated Pacific-frame geometry/insets.
  if (country.id === 'FJI' || country.id === 'KIR') {
    record.inset = {label: country.n, frame: 'pacific', point: [round(cx), round(cy)]};
  }
  // Keep the Russia antimeridian variant for a centered single-country map.
  if (country.id === 'RUS') {
    const rotated = geoEqualEarth().rotate(hints.rotate?.RUS ?? [-100, 0]).scale(SCALE).translate([0, 0]);
    const rp = geoPath(rotated).digits(1);
    const [[rx0, ry0], [rx1, ry1]] = rp.bounds(geometry);
    record.single = {d: rp(geometry), b: [round(rx0), round(ry0), round(rx1), round(ry1)]};
  }
  shapes[country.id] = record;
}

const context = [];
const contextBounds = [];
for (const raw of allFeatures) {
  const name = raw.properties?.name;
  if (!name || name === 'Antarctica' || used50Names.has(norm(name))) continue;
  const generator = geoPath(projection).digits(1);
  const d = generator(raw.geometry);
  if (!d) continue;
  context.push(d);
  const [[x0, y0], [x1, y1]] = generator.bounds(raw.geometry);
  contextBounds.push([x0, y0, x1, y1]);
}
const labelCoords = Object.fromEntries(Object.entries(LABEL_LON_LAT).map(([name, lonLat]) => {
  const point = projection(lonLat);
  return [name, point ? point.map(round) : [0, 0]];
}));
const allBounds = [...Object.values(shapes).map((shape) => shape.b), ...contextBounds];
const bounds = allBounds.reduce((acc, box) => [
  Math.min(acc[0], box[0]), Math.min(acc[1], box[1]),
  Math.max(acc[2], box[2]), Math.max(acc[3], box[3]),
], [Infinity, Infinity, -Infinity, -Infinity]);
// Guard the hand-authored VCT fallback against a reversed-ring regression.
// A valid island-chain bbox is only a few dozen projected units wide/high;
// globe-sized bounds would make every fitted world/pool map unusable.
const vctShape = shapes.VCT;
if (!vctShape || (vctShape.b[2] - vctShape.b[0]) > 1000 || (vctShape.b[3] - vctShape.b[1]) > 1000) {
  throw new Error(`Invalid VCT fallback bounds: ${JSON.stringify(vctShape?.b ?? null)}`);
}

const output = {
  meta: {
    version: 2, projection: 'Equal Earth', rotation: WORLD_ROTATION, scale: SCALE,
    source: 'world-atlas countries-50m (Natural Earth), 10m fallback for unmatched countries',
    countryCount: Object.keys(shapes).length, contextCount: context.length,
    bounds: bounds.map(round), labelCoords, fallbackUsed,
    unmatched,
  },
  shapes, context,
};
await fs.mkdir(path.dirname(outFile), {recursive: true});
const json = JSON.stringify(output);
await fs.writeFile(outFile, json, 'utf8');
console.log(`Generated ${Object.keys(shapes).length}/194 country shapes; ${context.length} context shapes; ${fallbackUsed.length} 10m fallbacks; ${(json.length / 1024).toFixed(0)} KB.`);
if (fallbackUsed.length) console.log('10m fallback:', fallbackUsed.join(', '));
if (unmatched.length) {
  console.error('Still unmatched:', unmatched.join(', '));
  process.exitCode = 1;
}
