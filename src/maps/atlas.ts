import {geoArea, geoCentroid, geoNaturalEarth1, geoPath} from 'd3-geo';
import type {Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position} from 'geojson';
import {feature} from 'topojson-client';
import type {GeometryCollection, Topology} from 'topojson-specification';
import {COUNTRIES, MAP_HINTS} from '../data';
import type {Continent, Country, MapClipBox} from '../types/game';

export interface AtlasData {
  featuresById: ReadonlyMap<string, Feature<Polygon | MultiPolygon>>;
  matchedCountryIds: string[];
  unmatchedCountries: Array<{id: string; expectedName: string}>;
  contextFeatures?: Feature<Geometry>[];
  oceaniaContextFeatures?: Feature<Geometry>[];
}

export interface TileMapPath {
  countryId: string;
  d: string;
  centroid?: [number, number];
  size?: number;
}

export interface RenderedMapData {
  paths: TileMapPath[];
  viewBox: string;
}

let cachedAtlas: AtlasData | null = null;
let inFlightPromise: Promise<AtlasData> | null = null;
const tilePathCache = new Map<string, RenderedMapData>();

function getPolygonCoordinatesList(geometry: Geometry): Position[][][] {
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates];
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates;
  }
  return [];
}

function getRingBounds(ring: Position[]): {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  lonCenter: number;
  latCenter: number;
} {
  let lonMin = Infinity;
  let lonMax = -Infinity;
  let latMin = Infinity;
  let latMax = -Infinity;
  for (const pt of ring) {
    const lon = pt[0];
    const lat = pt[1];
    if (lon < lonMin) lonMin = lon;
    if (lon > lonMax) lonMax = lon;
    if (lat < latMin) latMin = lat;
    if (lat > latMax) latMax = lat;
  }
  return {
    lonMin,
    lonMax,
    latMin,
    latMax,
    lonCenter: (lonMin + lonMax) / 2,
    latCenter: (latMin + latMax) / 2,
  };
}

function isInClipBox(
  polyCoords: Position[][],
  box: MapClipBox
): boolean {
  const outerRing = polyCoords[0];
  if (!outerRing || outerRing.length === 0) return false;
  const bounds = getRingBounds(outerRing);
  return (
    bounds.lonCenter >= box.lonMin &&
    bounds.lonCenter <= box.lonMax &&
    bounds.latCenter >= box.latMin &&
    bounds.latCenter <= box.latMax
  );
}

export function processCountryGeometry(
  rawFeature: Feature<Geometry>,
  countryId: string
): Feature<Polygon | MultiPolygon> | null {
  let polygons = getPolygonCoordinatesList(rawFeature.geometry);
  if (polygons.length === 0) return null;

  const clipBox = MAP_HINTS.clip[countryId];
  if (clipBox) {
    const clipped = polygons.filter((poly) => isInClipBox(poly, clipBox));
    if (clipped.length > 0) {
      polygons = clipped;
    }
  }

  if (polygons.length > 1) {
    const withAreas = polygons.map((coords) => {
      const polyFeature: Feature<Polygon> = {
        type: 'Feature',
        properties: {},
        geometry: {type: 'Polygon', coordinates: coords},
      };
      const rawArea = geoArea(polyFeature);
      const area = rawArea > 2 * Math.PI ? 4 * Math.PI - rawArea : rawArea;
      return {coords, area};
    });
    const maxArea = Math.max(...withAreas.map((item) => item.area));
    const threshold = maxArea * 0.05;
    const filtered = withAreas
      .filter((item) => item.area >= threshold)
      .map((item) => item.coords);
    if (filtered.length > 0) {
      polygons = filtered;
    }
  }

  if (polygons.length === 1) {
    return {
      type: 'Feature',
      id: countryId,
      properties: {id: countryId},
      geometry: {type: 'Polygon', coordinates: polygons[0]},
    };
  }

  return {
    type: 'Feature',
    id: countryId,
    properties: {id: countryId},
    geometry: {type: 'MultiPolygon', coordinates: polygons},
  };
}

export function buildAtlasFromTopology(
  topology: Topology<{countries: GeometryCollection<{name?: string}>}>,
  countries: Country[] = COUNTRIES
): AtlasData {
  const geojson = feature(topology, topology.objects.countries) as FeatureCollection<
    Geometry,
    {name?: string}
  >;

  const featuresByName = new Map<string, Feature<Geometry>>();
  for (const feat of geojson.features) {
    const name = feat.properties?.name;
    if (name) {
      featuresByName.set(name, feat);
    }
  }

  const featuresById = new Map<string, Feature<Polygon | MultiPolygon>>();
  const matchedCountryIds: string[] = [];
  const unmatchedCountries: Array<{id: string; expectedName: string}> = [];
  const usedLookupNames = new Set<string>();

  for (const country of countries) {
    const lookupName = country.mapName ?? country.n;
    const rawFeature = featuresByName.get(lookupName);
    if (!rawFeature) {
      unmatchedCountries.push({id: country.id, expectedName: lookupName});
      continue;
    }
    const processed = processCountryGeometry(rawFeature, country.id);
    if (!processed) {
      unmatchedCountries.push({id: country.id, expectedName: lookupName});
      continue;
    }
    usedLookupNames.add(lookupName);
    featuresById.set(country.id, processed);
    matchedCountryIds.push(country.id);
  }

  const contextFeatures: Feature<Geometry>[] = [];
  for (const feat of geojson.features) {
    const name = feat.properties?.name;
    if (!name || name === 'Antarctica' || usedLookupNames.has(name)) {
      continue;
    }
    contextFeatures.push(feat);
  }

  return {featuresById, matchedCountryIds, unmatchedCountries, contextFeatures};
}

export function getCachedAtlas(): AtlasData | null {
  return cachedAtlas;
}

export async function loadWorldAtlas(): Promise<AtlasData> {
  if (cachedAtlas) {
    return cachedAtlas;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch(MAP_HINTS.datasetUrl)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch map dataset (${res.status})`);
      }
      return res.json() as Promise<
        Topology<{countries: GeometryCollection<{name?: string}>}>
      >;
    })
    .then((topology) => {
      const atlas = buildAtlasFromTopology(topology);
      if (atlas.unmatchedCountries.length > 0) {
        console.warn(
          '[Borderline] Unmatched countries excluded from pool:',
          atlas.unmatchedCountries
            .map((u) => `${u.id} (${u.expectedName})`)
            .join(', ')
        );
      }
      cachedAtlas = atlas;
      return atlas;
    })
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function getGroupCacheKey(countries: Country[]): string {
  return countries
    .map((c) => c.id)
    .sort()
    .join('+');
}

export function renderGroupMapPaths(
  countries: Country[],
  atlas: AtlasData,
  width = 100,
  height = 76,
  padding = 5
): RenderedMapData {
  const key = `${width}x${height}p${padding}:${getGroupCacheKey(countries)}`;
  const cached = tilePathCache.get(key);
  if (cached) {
    return cached;
  }

  const features = countries
    .map((country) => atlas.featuresById.get(country.id))
    .filter((f): f is Feature<Polygon | MultiPolygon> => Boolean(f));

  if (features.length === 0) {
    const empty: RenderedMapData = {
      paths: [],
      viewBox: `0 0 ${width} ${height}`,
    };
    tilePathCache.set(key, empty);
    return empty;
  }

  const collection: FeatureCollection<Polygon | MultiPolygon> = {
    type: 'FeatureCollection',
    features,
  };

  const hasRussia = countries.some((c) => c.id === 'RUS');
  const projection = geoNaturalEarth1();

  if (hasRussia) {
    projection.rotate(MAP_HINTS.rotate.RUS);
  } else {
    const [lon] = geoCentroid(collection);
    if (Number.isFinite(lon)) {
      projection.rotate([-lon, 0]);
    }
  }

  projection.fitExtent(
    [
      [padding, padding],
      [width - padding, height - padding],
    ],
    collection
  );

  const pathGenerator = geoPath(projection);
  const paths: TileMapPath[] = [];

  for (const feat of features) {
    const d = pathGenerator(feat);
    if (d) {
      paths.push({
        countryId: String(feat.id),
        d,
      });
    }
  }

  const result: RenderedMapData = {
    paths,
    viewBox: `0 0 ${width} ${height}`,
  };
  tilePathCache.set(key, result);
  return result;
}

export function clearMapPathCacheForTests(): void {
  tilePathCache.clear();
  poolMapCache.clear();
  worldMapCache = new WeakMap<AtlasData, WorldContinentMapData>();
}

export interface WorldContinentMapData {
  viewBox: string;
  contextPaths: string[];
  oceaniaContextPaths: string[];
  continentPaths: Record<Continent, Array<{id: string; d: string}>>;
  labelCoords: Record<Continent, [number, number]>;
}

let worldMapCache = new WeakMap<AtlasData, WorldContinentMapData>();

const CONTINENT_LABEL_LONLAT: Record<Continent, [number, number]> = {
  'North America': [-102, 42],
  'South America': [-60, -16],
  Europe: [15, 52],
  Africa: [20, 4],
  Asia: [92, 40],
  Oceania: [135, -24],
};

export function renderWorldContinentMap(
  atlas: AtlasData,
  countries: Country[] = COUNTRIES,
  width = 480,
  height = 260
): WorldContinentMapData {
  const cached = worldMapCache.get(atlas);
  if (cached) return cached;

  const allFeatures: Feature<Geometry>[] = [
    ...Array.from(atlas.featuresById.values()),
    ...(atlas.contextFeatures ?? []),
    ...(atlas.oceaniaContextFeatures ?? []),
  ];

  const projection = geoNaturalEarth1().rotate([-10, 0]);
  if (allFeatures.length > 0) {
    projection.fitExtent(
      [
        [8, 8],
        [width - 8, height - 8],
      ],
      {
        type: 'FeatureCollection',
        features: allFeatures,
      }
    );
  }

  const pathGen = geoPath(projection);

  const continentPaths: Record<Continent, Array<{id: string; d: string}>> = {
    Africa: [],
    Asia: [],
    Europe: [],
    'North America': [],
    'South America': [],
    Oceania: [],
  };

  for (const country of countries) {
    const feat = atlas.featuresById.get(country.id);
    if (!feat) continue;
    const d = pathGen(feat);
    if (d) {
      continentPaths[country.cont].push({id: country.id, d});
    }
  }

  const contextPaths: string[] = [];
  for (const feat of atlas.contextFeatures ?? []) {
    const d = pathGen(feat);
    if (d) contextPaths.push(d);
  }

  const oceaniaContextPaths: string[] = [];
  for (const feat of atlas.oceaniaContextFeatures ?? []) {
    const d = pathGen(feat);
    if (d) oceaniaContextPaths.push(d);
  }

  const labelCoords = {} as Record<Continent, [number, number]>;
  for (const [continent, lonLat] of Object.entries(CONTINENT_LABEL_LONLAT)) {
    const projected = projection(lonLat);
    labelCoords[continent as Continent] = projected
      ? [projected[0], projected[1]]
      : [width / 2, height / 2];
  }

  const result: WorldContinentMapData = {
    viewBox: `0 0 ${width} ${height}`,
    contextPaths,
    oceaniaContextPaths,
    continentPaths,
    labelCoords,
  };

  worldMapCache.set(atlas, result);
  return result;
}

export interface PoolCountryMapData {
  viewBox: string;
  paths: TileMapPath[];
  contextPaths: string[];
}

const poolMapCache = new Map<string, PoolCountryMapData>();

export function renderPoolCountryMap(
  atlas: AtlasData,
  countries: Country[],
  width = 480,
  height = 260,
  padding = 10
): PoolCountryMapData {
  const key = `${width}x${height}p${padding}:${getGroupCacheKey(countries)}`;
  const cached = poolMapCache.get(key);
  if (cached) return cached;

  const features = countries
    .map((c) => atlas.featuresById.get(c.id))
    .filter((f): f is Feature<Polygon | MultiPolygon> => Boolean(f));

  if (features.length === 0) {
    const empty: PoolCountryMapData = {
      viewBox: `0 0 ${width} ${height}`,
      paths: [],
      contextPaths: [],
    };
    poolMapCache.set(key, empty);
    return empty;
  }

  const collection: FeatureCollection<Polygon | MultiPolygon> = {
    type: 'FeatureCollection',
    features,
  };

  const projection = geoNaturalEarth1().rotate([-10, 0]);
  projection.fitExtent(
    [
      [padding, padding],
      [width - padding, height - padding],
    ],
    collection
  );

  const pathGen = geoPath(projection);
  const paths: TileMapPath[] = [];
  for (const feat of features) {
    const d = pathGen(feat);
    if (d) {
      const centroid = pathGen.centroid(feat);
      const [[x0, y0], [x1, y1]] = pathGen.bounds(feat);
      const size = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      paths.push({
        countryId: String(feat.id),
        d,
        centroid:
          Number.isFinite(centroid[0]) && Number.isFinite(centroid[1])
            ? [centroid[0], centroid[1]]
            : undefined,
        size: Number.isFinite(size) ? size : undefined,
      });
    }
  }

  const poolIdSet = new Set(countries.map((c) => c.id));
  const contextPaths: string[] = [];
  for (const [countryId, feat] of atlas.featuresById.entries()) {
    if (poolIdSet.has(countryId)) continue;
    const d = pathGen(feat);
    if (d) contextPaths.push(d);
  }
  for (const feat of atlas.contextFeatures ?? []) {
    const d = pathGen(feat);
    if (d) contextPaths.push(d);
  }
  for (const feat of atlas.oceaniaContextFeatures ?? []) {
    const d = pathGen(feat);
    if (d) contextPaths.push(d);
  }

  const result: PoolCountryMapData = {
    viewBox: `0 0 ${width} ${height}`,
    paths,
    contextPaths,
  };
  if (poolMapCache.size >= 32) {
    const oldest = poolMapCache.keys().next().value;
    if (oldest !== undefined) poolMapCache.delete(oldest);
  }
  poolMapCache.set(key, result);
  return result;
}

