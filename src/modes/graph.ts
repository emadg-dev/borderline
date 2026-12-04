import {DEFAULT_RULE_SETTINGS, compatible} from '../rules';
import {getCountryConnectionNeighbors} from '../data/connections';
import type {ConnectionLevel, Country, RuleId, RuleSettings} from '../types/game';

export interface CompatibilityGraph {
  readonly cacheKey: string;
  readonly ruleId: RuleId;
  readonly poolIds: readonly string[];
  readonly adjacency: ReadonlyMap<string, readonly string[]>;
  readonly components: readonly (readonly string[])[];
  readonly componentIndexById: ReadonlyMap<string, number>;
}

const MAX_GRAPH_CACHE_SIZE = 32;
const graphCache = new Map<string, CompatibilityGraph>();

function serializeRuleSettings(ruleId: RuleId, settings: RuleSettings): string {
  switch (ruleId) {
    case 'land_border':
      return `connection=${settings.connectionLevel ?? 'land'}`;
    case 'flag_colors':
      return `min=${settings.minSharedColors}`;
    case 'currency':
      return `fam=${settings.useCurrencyFamilies ? 1 : 0}`;
    case 'organization': {
      const orgs = [...settings.activeOrganizations].sort().join(',');
      return `orgs=${orgs}`;
    }
    default:
      return '';
  }
}

export function buildGraphCacheKey(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  settings: RuleSettings
): string {
  const sortedIds = poolCountries
    .map((c) => c.id)
    .sort()
    .join(',');
  const settingsKey = serializeRuleSettings(ruleId, settings);
  return `${ruleId}|${settingsKey}|${sortedIds}`;
}

export function getCompatibilityGraph(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): CompatibilityGraph {
  const cacheKey = buildGraphCacheKey(poolCountries, ruleId, settings);
  const existing = graphCache.get(cacheKey);
  if (existing) {
    // Refresh insertion order for simple LRU behavior
    graphCache.delete(cacheKey);
    graphCache.set(cacheKey, existing);
    return existing;
  }

  const dedupedById = new Map<string, Country>();
  for (const country of poolCountries) {
    if (!dedupedById.has(country.id)) {
      dedupedById.set(country.id, country);
    }
  }
  const sortedCountries = Array.from(dedupedById.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  );
  const poolIds = sortedCountries.map((c) => c.id);

  const adjBuckets = new Map<string, string[]>();
  for (const id of poolIds) {
    adjBuckets.set(id, []);
  }

  for (let i = 0; i < sortedCountries.length; i++) {
    const a = sortedCountries[i];
    for (let j = i + 1; j < sortedCountries.length; j++) {
      const b = sortedCountries[j];
      if (compatible(a, b, ruleId, settings)) {
        adjBuckets.get(a.id)!.push(b.id);
        adjBuckets.get(b.id)!.push(a.id);
      }
    }
  }

  const adjacency = new Map<string, readonly string[]>();
  for (const [id, neighbors] of adjBuckets.entries()) {
    neighbors.sort();
    adjacency.set(id, neighbors);
  }

  const visited = new Set<string>();
  const rawComponents: string[][] = [];
  for (const id of poolIds) {
    if (visited.has(id)) continue;
    const component: string[] = [];
    const queue: string[] = [id];
    let head = 0;
    visited.add(id);

    while (head < queue.length) {
      const current = queue[head++];
      component.push(current);
      const neighbors = adjacency.get(current) ?? [];
      for (const nextId of neighbors) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    component.sort();
    rawComponents.push(component);
  }

  rawComponents.sort((a, b) => b.length - a.length);

  const componentIndexById = new Map<string, number>();
  rawComponents.forEach((comp, idx) => {
    for (const id of comp) {
      componentIndexById.set(id, idx);
    }
  });

  const graph: CompatibilityGraph = {
    cacheKey,
    ruleId,
    poolIds,
    adjacency,
    components: rawComponents,
    componentIndexById,
  };

  if (graphCache.size >= MAX_GRAPH_CACHE_SIZE) {
    const oldestKey = graphCache.keys().next().value;
    if (oldestKey !== undefined) {
      graphCache.delete(oldestKey);
    }
  }
  graphCache.set(cacheKey, graph);
  return graph;
}

export function clearCompatibilityGraphCache(): void {
  graphCache.clear();
}

export function getNeighbors(graph: CompatibilityGraph, countryId: string): readonly string[];
export function getNeighbors(countryId: string, level: ConnectionLevel): readonly string[];
export function getNeighbors(
  graphOrCountryId: CompatibilityGraph | string,
  countryIdOrLevel: string | ConnectionLevel
): readonly string[] {
  if (typeof graphOrCountryId === 'string') {
    return getCountryConnectionNeighbors(graphOrCountryId, countryIdOrLevel as ConnectionLevel);
  }
  return graphOrCountryId.adjacency.get(countryIdOrLevel as string) ?? [];
}

export function areConnected(
  graph: CompatibilityGraph,
  startId: string,
  targetId: string
): boolean {
  const compA = graph.componentIndexById.get(startId);
  const compB = graph.componentIndexById.get(targetId);
  return compA !== undefined && compA === compB;
}

export function shortestPathBfs(
  graph: CompatibilityGraph,
  startId: string,
  targetId: string
): string[] | null {
  if (
    !graph.adjacency.has(startId) ||
    !graph.adjacency.has(targetId) ||
    !areConnected(graph, startId, targetId)
  ) {
    return null;
  }
  if (startId === targetId) {
    return [startId];
  }

  const visited = new Set<string>([startId]);
  const parent = new Map<string, string>();
  const queue: string[] = [startId];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const neighbors = graph.adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (visited.has(nextId)) continue;
      visited.add(nextId);
      parent.set(nextId, current);
      if (nextId === targetId) {
        const path: string[] = [targetId];
        let cursor: string | undefined = targetId;
        while (cursor && cursor !== startId) {
          cursor = parent.get(cursor);
          if (cursor) path.push(cursor);
        }
        path.reverse();
        return path;
      }
      queue.push(nextId);
    }
  }

  return null;
}

export function getShortestDistance(
  graph: CompatibilityGraph,
  startId: string,
  targetId: string
): number | null {
  const path = shortestPathBfs(graph, startId, targetId);
  return path ? path.length - 1 : null;
}

export function getReachableDistances(
  graph: CompatibilityGraph,
  startId: string
): Map<string, number> {
  const distances = new Map<string, number>();
  if (!graph.adjacency.has(startId)) {
    return distances;
  }
  const queue: string[] = [startId];
  let head = 0;
  distances.set(startId, 0);

  while (head < queue.length) {
    const current = queue[head++];
    const dist = distances.get(current)!;
    const neighbors = graph.adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (!distances.has(nextId)) {
        distances.set(nextId, dist + 1);
        queue.push(nextId);
      }
    }
  }

  return distances;
}

export function getConnectedComponentsFromGraph(
  graph: CompatibilityGraph
): readonly (readonly string[])[] {
  return graph.components;
}
