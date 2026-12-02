import {beforeEach, describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {
  areConnected,
  clearCompatibilityGraphCache,
  getCompatibilityGraph,
  getConnectedComponentsFromGraph,
  getNeighbors,
  getReachableDistances,
  getShortestDistance,
  shortestPathBfs,
} from '../graph';

function c(id: string) {
  const country = COUNTRIES_BY_ID.get(id);
  if (!country) throw new Error(`Missing country: ${id}`);
  return country;
}

describe('compatibility graph helper', () => {
  beforeEach(() => {
    clearCompatibilityGraphCache();
  });

  it('computes adjacency, BFS shortest paths, and connected components', () => {
    const pool = ['PRT', 'ESP', 'FRA', 'DEU', 'POL', 'GBR'].map(c);
    const graph = getCompatibilityGraph(pool, 'land_border', DEFAULT_RULE_SETTINGS);

    expect(getNeighbors(graph, 'PRT')).toEqual(['ESP']);
    expect(getNeighbors(graph, 'GBR')).toEqual([]);

    expect(areConnected(graph, 'PRT', 'POL')).toBe(true);
    expect(areConnected(graph, 'PRT', 'GBR')).toBe(false);

    expect(shortestPathBfs(graph, 'PRT', 'PRT')).toEqual(['PRT']);
    expect(shortestPathBfs(graph, 'PRT', 'POL')).toEqual([
      'PRT',
      'ESP',
      'FRA',
      'DEU',
      'POL',
    ]);
    expect(getShortestDistance(graph, 'PRT', 'POL')).toBe(4);
    expect(shortestPathBfs(graph, 'PRT', 'GBR')).toBeNull();
    expect(getShortestDistance(graph, 'PRT', 'GBR')).toBeNull();

    const distances = getReachableDistances(graph, 'PRT');
    expect(distances.get('PRT')).toBe(0);
    expect(distances.get('ESP')).toBe(1);
    expect(distances.get('POL')).toBe(4);
    expect(distances.has('GBR')).toBe(false);

    const components = getConnectedComponentsFromGraph(graph);
    expect(components).toHaveLength(2);
    expect(components[0]).toEqual(['DEU', 'ESP', 'FRA', 'POL', 'PRT']);
    expect(components[1]).toEqual(['GBR']);
  });

  it('caches graphs per rule, settings, and pool regardless of pool input order', () => {
    const europe = getPoolCountriesForSelection(['Europe']);
    const reversed = [...europe].reverse();

    const g1 = getCompatibilityGraph(europe, 'flag_colors', {
      ...DEFAULT_RULE_SETTINGS,
      minSharedColors: 2,
    });
    const g2 = getCompatibilityGraph(reversed, 'flag_colors', {
      ...DEFAULT_RULE_SETTINGS,
      minSharedColors: 2,
    });
    const g3 = getCompatibilityGraph(europe, 'flag_colors', {
      ...DEFAULT_RULE_SETTINGS,
      minSharedColors: 3,
    });

    expect(g1).toBe(g2);
    expect(g3).not.toBe(g1);
  });
});
