import {COUNTRIES} from '../data';
import type {Continent, Country} from '../types/game';

type Bounds = [number, number, number, number];

export interface CountryShape {
  d: string;
  b: Bounds;
  c: [number, number];
  markers?: [number, number][];
  frame?: string;
  dispersed?: boolean;
  inset?: {label: string; frame: string; point: [number, number]};
  single?: {d: string; b: Bounds};
}

interface ShapeStoreFile {
  meta: {
    bounds: Bounds;
    labelCoords: Partial<Record<Continent, [number, number]>>;
  };
  shapes: Record<string, CountryShape>;
  context: string[];
}

export interface AtlasData {
  shapesById: ReadonlyMap<string, CountryShape>;
  matchedCountryIds: string[];
  unmatchedCountries: Array<{id: string; expectedName: string}>;
  contextPaths: string[];
  bounds: Bounds;
  labelCoords: Partial<Record<Continent, [number, number]>>;
}

export interface TileMapPath {
  countryId: string;
  d: string;
  transform?: string;
  centroid?: [number, number];
  markers?: [number, number][];
  size?: number;
}

export interface RenderedMapData {
  paths: TileMapPath[];
  viewBox: string;
  transform: string;
}

export interface WorldContinentMapData {
  viewBox: string;
  transform: string;
  contextPaths: string[];
  continentPaths: Record<Continent, Array<{id: string; d: string}>>;
  labelCoords: Record<Continent, [number, number]>;
  insets: Array<{id: string; label: string; x: number; y: number}>;
}

export interface PoolCountryMapData {
  viewBox: string;
  transform: string;
  paths: TileMapPath[];
  contextPaths: string[];
  insets: Array<{countryId: string; x: number; y: number; label: string; d: string; transform: string}>;
}

let cachedAtlas: AtlasData | null = null;
let inFlightPromise: Promise<AtlasData> | null = null;
const tilePathCache = new Map<string, RenderedMapData>();
const poolMapCache = new Map<string, PoolCountryMapData>();
let worldMapCache = new WeakMap<AtlasData, Map<string, WorldContinentMapData>>();

const EMPTY_BOUNDS: Bounds = [0, 0, 1, 1];

function unionBounds(bounds: Bounds[]): Bounds {
  if (!bounds.length) return [...EMPTY_BOUNDS];
  return bounds.reduce<Bounds>(
    (result, box) => [
      Math.min(result[0], box[0]),
      Math.min(result[1], box[1]),
      Math.max(result[2], box[2]),
      Math.max(result[3], box[3]),
    ],
    [Infinity, Infinity, -Infinity, -Infinity]
  );
}

function fitTransform(bounds: Bounds, width: number, height: number, padding: number): string {
  const [x0, y0, x1, y1] = bounds;
  const sourceWidth = Math.max(1, x1 - x0);
  const sourceHeight = Math.max(1, y1 - y0);
  const scale = Math.min(
    (width - padding * 2) / sourceWidth,
    (height - padding * 2) / sourceHeight
  );
  const tx = (width - sourceWidth * scale) / 2 - x0 * scale;
  const ty = (height - sourceHeight * scale) / 2 - y0 * scale;
  return `translate(${tx} ${ty}) scale(${scale})`;
}

function transformPoint(point: [number, number], bounds: Bounds, width: number, height: number, padding: number): [number, number] {
  const [x0, y0, x1, y1] = bounds;
  const sourceWidth = Math.max(1, x1 - x0);
  const sourceHeight = Math.max(1, y1 - y0);
  const scale = Math.min(
    (width - padding * 2) / sourceWidth,
    (height - padding * 2) / sourceHeight
  );
  const tx = (width - sourceWidth * scale) / 2 - x0 * scale;
  const ty = (height - sourceHeight * scale) / 2 - y0 * scale;
  return [point[0] * scale + tx, point[1] * scale + ty];
}

function getShape(atlas: AtlasData, countryId: string, useSingleVariant = false): CountryShape | null {
  const shape = atlas.shapesById.get(countryId);
  if (!shape) return null;
  if (useSingleVariant && shape.single) {
    return {...shape, d: shape.single.d, b: shape.single.b};
  }
  return shape;
}

export function getCachedAtlas(): AtlasData | null {
  return cachedAtlas;
}

export async function loadWorldAtlas(): Promise<AtlasData> {
  if (cachedAtlas) return cachedAtlas;
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = fetch('/data/country-shapes.json')
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Failed to load local country shapes (${response.status})`);
      }
      return response.json() as Promise<ShapeStoreFile>;
    })
    .then((file) => {
      if (!file?.shapes || !Array.isArray(file.context) || !file.meta?.bounds) {
        throw new Error('The local country shape store is invalid');
      }
      const shapesById = new Map(Object.entries(file.shapes));
      const matchedCountryIds = COUNTRIES
        .filter((country) => shapesById.has(country.id))
        .map((country) => country.id);
      const unmatchedCountries = COUNTRIES
        .filter((country) => !shapesById.has(country.id))
        .map((country) => ({id: country.id, expectedName: country.mapName ?? country.n}));

      if (unmatchedCountries.length) {
        console.warn(
          '[Borderline] Countries without local map shapes:',
          unmatchedCountries.map((country) => `${country.id} (${country.expectedName})`).join(', ')
        );
      }

      const atlas: AtlasData = {
        shapesById,
        matchedCountryIds,
        unmatchedCountries,
        contextPaths: file.context,
        bounds: file.meta.bounds,
        labelCoords: file.meta.labelCoords ?? {},
      };
      cachedAtlas = atlas;
      return atlas;
    })
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function getGroupCacheKey(countries: Country[]): string {
  return countries.map((country) => country.id).sort().join('+');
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
  if (cached) return cached;

  const selected = countries
    .map((country) => ({
      countryId: country.id,
      shape: getShape(atlas, country.id, countries.length === 1),
    }))
    .filter((entry): entry is {countryId: string; shape: CountryShape} => Boolean(entry.shape));
  const bounds = unionBounds(selected.map((entry) => entry.shape.b));
  const frameSet = new Set(selected.map(({shape}) => shape.frame ?? 'world'));
  const worldWidth = Math.max(1, atlas.bounds[2] - atlas.bounds[0]);
  const needsGrid = selected.length > 1 && (
    frameSet.size > 1 ||
    (bounds[2] - bounds[0]) >= worldWidth * 0.35
  );

  let paths: TileMapPath[];
  let transform = fitTransform(bounds, width, height, padding);
  if (needsGrid) {
    const count = selected.length;
    const columns = count <= 4 ? 2 : count <= 9 ? 3 : 4;
    const rows = Math.ceil(count / columns);
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    paths = selected.map(({countryId, shape}, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const cellX = col * cellWidth;
      const cellY = row * cellHeight;
      const local = fitTransform(shape.b, cellWidth, cellHeight, Math.min(5, padding));
      return {
        countryId,
        d: shape.d,
        transform: `translate(${cellX} ${cellY}) ${local}`,
        markers: shape.markers?.map((point) => {
          const [x, y] = transformPoint(point, shape.b, cellWidth, cellHeight, Math.min(5, padding));
          return [x + cellX, y + cellY] as [number, number];
        }),
      };
    });
    transform = '';
  } else {
    paths = selected.map(({countryId, shape}) => ({
      countryId,
      d: shape.d,
      markers: shape.markers?.map((point) =>
        transformPoint(point, bounds, width, height, padding)
      ),
    }));
  }

  const result: RenderedMapData = {
    paths,
    viewBox: `0 0 ${width} ${height}`,
    transform,
  };
  if (tilePathCache.size >= 256) tilePathCache.clear();
  tilePathCache.set(key, result);
  return result;
}

export function renderWorldContinentMap(
  atlas: AtlasData,
  countries: Country[] = COUNTRIES,
  width = 480,
  height = 260
): WorldContinentMapData {
  const cacheKey = `${width}x${height}:${getGroupCacheKey(countries)}`;
  let atlasCache = worldMapCache.get(atlas);
  if (!atlasCache) {
    atlasCache = new Map();
    worldMapCache.set(atlas, atlasCache);
  }
  const cached = atlasCache.get(cacheKey);
  if (cached) return cached;

  const transform = fitTransform(atlas.bounds, width, height, 8);
  const continentPaths: Record<Continent, Array<{id: string; d: string}>> = {
    Africa: [],
    Asia: [],
    Europe: [],
    'North America': [],
    'South America': [],
    Oceania: [],
  };

  const insets: Array<{id: string; label: string; x: number; y: number}> = [];
  for (const country of countries) {
    const shape = atlas.shapesById.get(country.id);
    if (!shape) continue;
    if (shape.inset) {
      insets.push({id: country.id, label: shape.inset.label, x: width - 70 + insets.length * 34, y: height - 18});
      continue;
    }
    continentPaths[country.cont].push({id: country.id, d: shape.d});
  }

  const fallback: [number, number] = [width / 2, height / 2];
  const labelCoords = {} as Record<Continent, [number, number]>;
  const continents: Continent[] = [
    'Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania',
  ];
  for (const continent of continents) {
    const point = atlas.labelCoords[continent];
    labelCoords[continent] = point
      ? transformPoint(point, atlas.bounds, width, height, 8)
      : fallback;
  }

  const result: WorldContinentMapData = {
    viewBox: `0 0 ${width} ${height}`,
    transform,
    contextPaths: atlas.contextPaths,
    continentPaths,
    labelCoords,
    insets,
  };
  atlasCache.set(cacheKey, result);
  return result;
}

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

  const allSelected = countries
    .map((country) => ({country, shape: atlas.shapesById.get(country.id)}))
    .filter((entry): entry is {country: Country; shape: CountryShape} => Boolean(entry.shape));
  const insetCountries = allSelected.filter(({shape}) => Boolean(shape.inset));
  const selected = allSelected.filter(({shape}) => !shape.inset);
  const bounds = unionBounds(selected.map((entry) => entry.shape.b));
  const transform = fitTransform(bounds, width, height, padding);
  const paths: TileMapPath[] = selected.map(({country, shape}) => {
    const [[x0, y0, x1, y1], [cx, cy]] = [shape.b, shape.c];
    const centroid = transformPoint([cx, cy], bounds, width, height, padding);
    const [[tx0, ty0], [tx1, ty1]] = [
      transformPoint([x0, y0], bounds, width, height, padding),
      transformPoint([x1, y1], bounds, width, height, padding),
    ];
    return {
      countryId: country.id,
      d: shape.d,
      centroid,
      markers: shape.markers?.map((point) => transformPoint(point, bounds, width, height, padding)),
      size: Math.max(Math.abs(tx1 - tx0), Math.abs(ty1 - ty0)),
    };
  });
  const insets = insetCountries.map(({country, shape}, index) => {
    const x = width - 94 + (index % 2) * 42;
    const y = height - 24;
    // Draw the real country geometry inside the Pacific inset instead of using
    // generic dots, so Fiji and Kiribati remain map targets rather than buttons.
    const insetTransform = fitTransform(shape.b, 34, 20, 1);
    return {
      countryId: country.id,
      x,
      y,
      label: shape.inset?.label ?? country.n,
      d: shape.d,
      transform: `translate(${x - 17} ${y - 10}) ${insetTransform}`,
    };
  });

  const poolIds = new Set(countries.map((country) => country.id));
  const contextPaths = [
    ...Array.from(atlas.shapesById.entries())
      .filter(([countryId, shape]) => !poolIds.has(countryId) && !shape.inset)
      .map(([, shape]) => shape.d),
    ...atlas.contextPaths,
  ];

  const result: PoolCountryMapData = {
    viewBox: `0 0 ${width} ${height}`,
    transform,
    paths,
    contextPaths,
    insets,
  };
  if (poolMapCache.size >= 32) {
    const oldest = poolMapCache.keys().next().value;
    if (oldest !== undefined) poolMapCache.delete(oldest);
  }
  poolMapCache.set(key, result);
  return result;
}

export function clearMapPathCacheForTests(): void {
  tilePathCache.clear();
  poolMapCache.clear();
  worldMapCache = new WeakMap();
  cachedAtlas = null;
  inFlightPromise = null;
}
