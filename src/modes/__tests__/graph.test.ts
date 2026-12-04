import {beforeEach, describe, expect, it} from 'vitest';
import {BORDERLINE_DATA, COUNTRIES_BY_ID} from '../../data';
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

  it('builds selectable geographic connection levels and includes fixed links symmetrically', () => {
    expect(getNeighbors('GBR', 'land')).not.toContain('FRA');
    expect(getNeighbors('GBR', 'fixed')).toContain('FRA');
    expect(getNeighbors('FRA', 'fixed')).toContain('GBR');
    expect(getNeighbors('DNK', 'fixed')).toContain('SWE');
    expect(getNeighbors('BHR', 'fixed')).toContain('SAU');
    expect(getNeighbors('SGP', 'fixed')).toContain('MYS');
    expect(getNeighbors('GBR', 'sea50')).toContain('FRA');
    expect(getNeighbors('GBR', 'sea200')).toContain('FRA');
  });

  it('applies generated sea-distance thresholds symmetrically across the 194-country graph', () => {
    const seaLinks = BORDERLINE_DATA.links?.sea ?? [];
    expect(seaLinks.length).toBeGreaterThan(100);

    for (const [a, b, distanceKm] of seaLinks) {
      expect(distanceKm).toBeGreaterThanOrEqual(0);
      expect(distanceKm).toBeLessThanOrEqual(200);
      expect(getNeighbors(a, 'sea200')).toContain(b);
      expect(getNeighbors(b, 'sea200')).toContain(a);
      if (distanceKm > 50) {
        expect(getNeighbors(a, 'sea50')).not.toContain(b);
      } else {
        expect(getNeighbors(a, 'sea50')).toContain(b);
      }
    }

    expect(getNeighbors('AGO', 'sea50')).toContain('BWA');
    expect(getNeighbors('IND', 'sea50')).not.toContain('LKA');
    expect(getNeighbors('IND', 'sea200')).toContain('LKA');
    expect(getNeighbors('JPN', 'sea200')).toContain('KOR');
    expect(getNeighbors('FRA', 'sea200')).toContain('GBR');
    expect(getNeighbors('FRA', 'land')).not.toContain('GBR');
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
