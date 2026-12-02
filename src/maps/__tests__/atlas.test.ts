import type {Feature, MultiPolygon} from 'geojson';
import {beforeEach, describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {
  type AtlasData,
  buildAtlasFromTopology,
  clearMapPathCacheForTests,
  getGroupCacheKey,
  processCountryGeometry,
  renderGroupMapPaths,
  renderWorldContinentMap,
} from '../atlas';

function rectRing(lonMin: number, latMin: number, lonMax: number, latMax: number) {
  return [
    [lonMin, latMin],
    [lonMax, latMin],
    [lonMax, latMax],
    [lonMin, latMax],
    [lonMin, latMin],
  ];
}

describe('map geometry pipeline and hints', () => {
  beforeEach(() => {
    clearMapPathCacheForTests();
  });

  it('applies clip box for FRA and drops overseas polygons', () => {
    const fraFeature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {name: 'France'},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [rectRing(0, 43, 6, 49)], // Mainland France
          [rectRing(-54, 2, -52, 5)], // French Guiana
        ],
      },
    };

    const processed = processCountryGeometry(fraFeature, 'FRA');
    expect(processed?.geometry.type).toBe('Polygon');
  });

  it('drops polygons smaller than 5 percent of the largest polygon', () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {name: 'Spain'},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [rectRing(-8, 36, 3, 43)], // Large mainland (11 x 7 deg)
          [rectRing(-18, 28, -17.5, 28.5)], // Tiny island (< 5%)
        ],
      },
    };

    const processed = processCountryGeometry(feature, 'ESP');
    expect(processed?.geometry.type).toBe('Polygon');
  });

  it('matches countries by mapName when present and reports unmatched countries', () => {
    const usa = COUNTRIES_BY_ID.get('USA')!;
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const vat = COUNTRIES_BY_ID.get('VAT')!;

    // Minimal valid Topology with USA ("United States of America") and France, missing Vatican City
    const fakeTopology = {
      type: 'Topology' as const,
      objects: {
        countries: {
          type: 'GeometryCollection' as const,
          geometries: [
            {
              type: 'Polygon' as const,
              properties: {name: 'United States of America'},
              arcs: [[0]],
            },
            {
              type: 'Polygon' as const,
              properties: {name: 'France'},
              arcs: [[1]],
            },
          ],
        },
      },
      arcs: [
        [
          [-100, 35],
          [-90, 35],
          [-90, 42],
          [-100, 42],
          [-100, 35],
        ],
        [
          [0, 43],
          [5, 43],
          [5, 48],
          [0, 48],
          [0, 43],
        ],
      ],
    };

    const atlas = buildAtlasFromTopology(fakeTopology, [usa, fra, vat]);
    expect(atlas.matchedCountryIds).toEqual(['USA', 'FRA']);
    expect(atlas.unmatchedCountries).toEqual([
      {id: 'VAT', expectedName: 'Vatican City'},
    ]);
  });

  it('memoizes rendered SVG paths per sorted group key and handles RUS rotation', () => {
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const esp = COUNTRIES_BY_ID.get('ESP')!;
    const rus = COUNTRIES_BY_ID.get('RUS')!;

    const featuresById = new Map<string, Feature<MultiPolygon>>([
      [
        'FRA',
        {
          type: 'Feature',
          id: 'FRA',
          properties: {},
          geometry: {type: 'MultiPolygon', coordinates: [[rectRing(0, 43, 6, 49)]]},
        },
      ],
      [
        'ESP',
        {
          type: 'Feature',
          id: 'ESP',
          properties: {},
          geometry: {type: 'MultiPolygon', coordinates: [[rectRing(-8, 37, 2, 43)]]},
        },
      ],
      [
        'RUS',
        {
          type: 'Feature',
          id: 'RUS',
          properties: {},
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [rectRing(30, 50, 178, 70)],
              [rectRing(-179, 64, -170, 68)],
            ],
          },
        },
      ],
    ]);

    const atlas: AtlasData = {
      featuresById,
      matchedCountryIds: ['FRA', 'ESP', 'RUS'],
      unmatchedCountries: [],
    };

    expect(getGroupCacheKey([esp, fra])).toBe('ESP+FRA');
    const first = renderGroupMapPaths([fra, esp], atlas);
    const second = renderGroupMapPaths([esp, fra], atlas);

    expect(first).toBe(second);
    expect(first.paths).toHaveLength(2);

    const rusPaths = renderGroupMapPaths([rus], atlas);
    expect(rusPaths.paths).toHaveLength(1);
    expect(rusPaths.paths[0].d.length).toBeGreaterThan(10);
  });

  it('builds and memoizes world continent map paths grouped by continent', () => {
    const fra = COUNTRIES_BY_ID.get('FRA')!;
    const png = COUNTRIES_BY_ID.get('PNG')!;

    const featuresById = new Map<string, Feature<MultiPolygon>>([
      [
        'FRA',
        {
          type: 'Feature',
          id: 'FRA',
          properties: {},
          geometry: {type: 'MultiPolygon', coordinates: [[rectRing(0, 43, 6, 49)]]},
        },
      ],
      [
        'PNG',
        {
          type: 'Feature',
          id: 'PNG',
          properties: {},
          geometry: {type: 'MultiPolygon', coordinates: [[rectRing(141, -9, 150, -3)]]},
        },
      ],
    ]);

    const atlas: AtlasData = {
      featuresById,
      matchedCountryIds: ['FRA', 'PNG'],
      unmatchedCountries: [],
      contextFeatures: [],
      oceaniaContextFeatures: [],
    };

    const world1 = renderWorldContinentMap(atlas, [fra, png]);
    const world2 = renderWorldContinentMap(atlas, [fra, png]);
    expect(world1).toBe(world2);
    expect(world1.continentPaths.Europe).toHaveLength(1);
    expect(world1.continentPaths.Oceania).toHaveLength(1);
    expect(world1.continentPaths.Africa).toHaveLength(0);
  });
});
