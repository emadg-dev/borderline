import {beforeEach, describe, expect, it, vi} from 'vitest';
import {COUNTRIES, COUNTRIES_BY_ID} from '../../data';
import {
  type AtlasData,
  clearMapPathCacheForTests,
  getGroupCacheKey,
  loadWorldAtlas,
  renderGroupMapPaths,
  renderPoolCountryMap,
  renderWorldContinentMap,
  type CountryShape,
} from '../atlas';

const shape = (
  d: string,
  b: [number, number, number, number],
  c: [number, number],
  single?: CountryShape['single']
): CountryShape => ({d, b, c, single});

function makeAtlas(): AtlasData {
  const shapesById = new Map<string, CountryShape>([
    ['FRA', shape('M0 0L10 0L10 10Z', [0, 0, 10, 10], [5, 5])],
    ['ESP', shape('M12 0L22 0L22 10Z', [12, 0, 22, 10], [17, 5])],
    [
      'RUS',
      shape(
        'M100 0L200 0L200 30Z',
        [100, 0, 200, 30],
        [150, 15],
        {d: 'M0 0L30 0L30 20Z', b: [0, 0, 30, 20]}
      ),
    ],
    ['IDN', shape('M40 40L60 40L60 50Z', [40, 40, 60, 50], [50, 45])],
  ]);

  return {
    shapesById,
    matchedCountryIds: [...shapesById.keys()],
    unmatchedCountries: [],
    contextPaths: ['M-10 -10L-5 -10L-5 -5Z'],
    bounds: [-20, -20, 220, 80],
    labelCoords: {
      Africa: [20, 20],
      Asia: [140, 10],
      Europe: [10, 5],
      'North America': [-100, 0],
      'South America': [-60, 50],
    },
  };
}

describe('precomputed local SVG map pipeline', () => {
  beforeEach(() => {
    clearMapPathCacheForTests();
  });

  it('fetches the local precomputed shape store once and shares the in-flight load', async () => {
    const shapes = Object.fromEntries(
      COUNTRIES.map((country) => [
        country.id,
        shape('M0 0L1 0L1 1Z', [0, 0, 1, 1], [0.5, 0.5]),
      ])
    );
    const responseBody = {
      meta: {
        bounds: [-10, -10, 10, 10] as [number, number, number, number],
        labelCoords: {},
      },
      shapes,
      context: [],
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseBody), {status: 200})
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const [first, second] = await Promise.all([
        loadWorldAtlas(),
        loadWorldAtlas(),
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith('/data/country-shapes.json');
      expect(first).toBe(second);
      expect(first.matchedCountryIds).toHaveLength(194);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uses stable sorted country keys for merged tiles', () => {
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const esp = COUNTRIES_BY_ID.get('ESP')!;
    expect(getGroupCacheKey([esp, fra])).toBe('ESP+FRA');
  });

  it('renders merged countries in a shared coordinate space and memoizes the result', () => {
    const atlas = makeAtlas();
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const esp = COUNTRIES_BY_ID.get('ESP')!;

    const first = renderGroupMapPaths([fra, esp], atlas);
    const second = renderGroupMapPaths([esp, fra], atlas);

    expect(first).toBe(second);
    expect(first.paths).toHaveLength(2);
    expect(first.viewBox).toBe('0 0 100 76');
    expect(first.transform).toContain('translate(');
    expect(first.paths.map((item) => item.countryId).sort()).toEqual(['ESP', 'FRA']);
  });

  it('uses the precomputed centered Russia variant for a single-country tile', () => {
    const atlas = makeAtlas();
    const russia = COUNTRIES_BY_ID.get('RUS')!;
    const result = renderGroupMapPaths([russia], atlas);

    expect(result.paths).toHaveLength(1);
    expect(result.paths[0].d).toContain('30 0');
    expect(result.transform).toContain('scale(');
  });

  it('packs countries from different map frames into a responsive small-multiples grid', () => {
    const atlas = makeAtlas();
    const mutableShapes = atlas.shapesById as Map<string, CountryShape>;
    const indonesia = mutableShapes.get('IDN')!;
    mutableShapes.set('IDN', {...indonesia, frame: 'pacific'});
    const result = renderGroupMapPaths([
      COUNTRIES_BY_ID.get('FRA')!,
      COUNTRIES_BY_ID.get('IDN')!,
    ], atlas, 100, 76, 5);

    expect(result.paths).toHaveLength(2);
    expect(result.paths.every((item) => item.transform?.includes('translate('))).toBe(true);
    expect(result.transform).toBe('');
  });

  it('transforms dispersed polygon markers into a single-country tile', () => {
    const atlas = makeAtlas();
    const mutableShapes = atlas.shapesById as Map<string, CountryShape>;
    const indonesia = mutableShapes.get('IDN')!;
    mutableShapes.set('IDN', {...indonesia, dispersed: true, markers: [[45, 45], [55, 46]]});
    const result = renderGroupMapPaths([COUNTRIES_BY_ID.get('IDN')!], atlas, 100, 76, 5);

    expect(result.paths[0].markers).toHaveLength(2);
    expect(result.paths[0].markers?.every((point) => point.every(Number.isFinite))).toBe(true);
  });

  it('moves Fiji and Kiribati out of the main Locate map into Pacific inset targets', () => {
    const atlas = makeAtlas();
    const mutableShapes = atlas.shapesById as Map<string, CountryShape>;
    mutableShapes.set('FJI', shape('M1 1L2 1L2 2Z', [1, 1, 2, 2], [1.5, 1.5]));
    mutableShapes.set('KIR', shape('M3 1L4 1L4 2Z', [3, 1, 4, 2], [3.5, 1.5]));
    mutableShapes.set('FJI', {...mutableShapes.get('FJI')!, inset: {label: 'Fiji', frame: 'pacific', point: [1.5, 1.5]}});
    mutableShapes.set('KIR', {...mutableShapes.get('KIR')!, inset: {label: 'Kiribati', frame: 'pacific', point: [3.5, 1.5]}});
    const result = renderPoolCountryMap(atlas, [
      COUNTRIES_BY_ID.get('FRA')!,
      COUNTRIES_BY_ID.get('FJI')!,
      COUNTRIES_BY_ID.get('KIR')!,
    ]);

    expect(result.paths.map((item) => item.countryId)).toEqual(['FRA']);
    expect(result.insets.map((item) => item.countryId).sort()).toEqual(['FJI', 'KIR']);
  });

  it('fits a selectable pool into a fixed viewBox and returns transformed tiny-country hit targets', () => {
    const atlas = makeAtlas();
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const esp = COUNTRIES_BY_ID.get('ESP')!;
    const result = renderPoolCountryMap(atlas, [fra, esp], 480, 260, 10);

    expect(result.viewBox).toBe('0 0 480 260');
    expect(result.paths).toHaveLength(2);
    expect(result.paths.every((item) => item.centroid?.every(Number.isFinite))).toBe(true);
    expect(result.paths.every((item) => (item.size ?? 0) > 0)).toBe(true);
    expect(result.contextPaths.length).toBeGreaterThan(0);
  });

  it('renders Japan, Australia, New Zealand, and Pacific island insets under merged Asia', () => {
    const atlas = makeAtlas();
    const mutableShapes = atlas.shapesById as Map<string, CountryShape>;
    for (const id of ['JPN', 'AUS', 'NZL']) {
      mutableShapes.set(id, shape(`M${id.length} 1L${id.length + 1} 1L${id.length + 1} 2Z`, [id.length, 1, id.length + 1, 2], [id.length + 0.5, 1.5]));
    }
    for (const [id, label] of [['FJI', 'Fiji'], ['KIR', 'Kiribati']] as const) {
      mutableShapes.set(id, {...shape('M1 1L2 1L2 2Z', [1, 1, 2, 2], [1.5, 1.5]), inset: {label, frame: 'pacific', point: [1.5, 1.5]}});
    }
    const result = renderWorldContinentMap(atlas, ['JPN', 'AUS', 'NZL', 'FJI', 'KIR'].map((id) => COUNTRIES_BY_ID.get(id)!));
    expect(result.continentPaths.Asia.map((item) => item.id).sort()).toEqual(['AUS', 'JPN', 'NZL']);
    expect(result.insets.map((item) => item.id).sort()).toEqual(['FJI', 'KIR']);
  });

  it('groups world shapes by continent and memoizes the generated world map', () => {
    const atlas = makeAtlas();
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const indonesia = COUNTRIES_BY_ID.get('IDN')!;

    const first = renderWorldContinentMap(atlas, [fra, indonesia]);
    const second = renderWorldContinentMap(atlas, [fra, indonesia]);

    expect(first).toBe(second);
    expect(first.continentPaths.Europe).toHaveLength(1);
    expect(first.continentPaths.Asia).toHaveLength(1);
    expect(first.continentPaths.Africa).toHaveLength(0);
    expect(first.transform).toContain('translate(');
    expect(first.labelCoords.Europe.every(Number.isFinite)).toBe(true);
  });
});
