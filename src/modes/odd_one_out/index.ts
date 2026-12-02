import {
  CONTINENTS,
  COUNTRIES_BY_ID,
  GROUPS,
  RULES,
  getCountryContinents,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {getPopulationTierIndex} from '../../rules/populationTier';
import {compatible} from '../../rules';
import type {
  Country,
  Difficulty,
  RuleId,
  RuleSettings,
} from '../../types/game';
import {getCompatibilityGraph} from '../graph';
import {recordMistake} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export interface PropertyBucket {
  key: string;
  label: string;
  explanation: string;
  memberIds: string[];
}

export interface OddOneOutRound {
  roundNumber: number;
  bucketKey: string;
  tileIds: string[];
  memberIds: string[];
  oddId: string;
  propertyLabel: string;
  explanation: string;
  eliminatedIds: string[];
  mistakesThisRound: number;
  answeredCorrectly: boolean;
}

export interface OddOneOutPuzzle extends BasePuzzle {
  modeId: 'odd_one_out';
  difficulty: Difficulty;
  roundsCompleted: number;
  correctFirstTry: number;
  currentRound: OddOneOutRound;
  usedBucketKeys: string[];
  lastInvalidCountryId: string | null;
}

export type OddOneOutAction =
  | {type: 'pick'; countryId: string}
  | {type: 'nextRound'}
  | {type: 'finish'};

const FLAG_COLOR_NAMES: Record<string, string> = {
  R: 'red',
  W: 'white',
  G: 'green',
  B: 'blue',
  Y: 'yellow',
  K: 'black',
  O: 'orange',
};

function getColorCombinations(colors: string[], k: number): string[][] {
  if (k <= 0) return [[]];
  if (k === 1) return colors.map((c) => [c]);
  const results: string[][] = [];
  for (let i = 0; i < colors.length; i++) {
    const rest = getColorCombinations(colors.slice(i + 1), k - 1);
    for (const sub of rest) {
      results.push([colors[i], ...sub]);
    }
  }
  return results;
}

export function buildPropertyBuckets(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  ruleSettings: RuleSettings
): PropertyBucket[] {
  const poolIdSet = new Set(poolCountries.map((c) => c.id));
  const buckets: PropertyBucket[] = [];

  switch (ruleId) {
    case 'language': {
      for (const [key, entry] of Object.entries(GROUPS.language)) {
        const memberIds = entry.members.filter((id) => poolIdSet.has(id));
        if (memberIds.length >= 3) {
          buckets.push({
            key: `lang:${key}`,
            label: entry.label,
            explanation: `All three share ${entry.label}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'organization': {
      const activeSet = new Set(ruleSettings.activeOrganizations);
      for (const [key, entry] of Object.entries(GROUPS.organization)) {
        if (!activeSet.has(key)) continue;
        const memberIds = entry.members.filter((id) => poolIdSet.has(id));
        if (memberIds.length >= 3) {
          buckets.push({
            key: `org:${key}`,
            label: entry.label,
            explanation: `All three are members of ${entry.label}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'currency': {
      for (const [key, entry] of Object.entries(GROUPS.currency_exact)) {
        const memberIds = entry.members.filter((id) => poolIdSet.has(id));
        if (memberIds.length >= 3) {
          buckets.push({
            key: `cur-exact:${key}`,
            label: entry.label,
            explanation: `All three use the ${entry.label}.`,
            memberIds,
          });
        }
      }
      if (ruleSettings.useCurrencyFamilies) {
        for (const [key, entry] of Object.entries(GROUPS.currency_family)) {
          const memberIds = entry.members.filter((id) => poolIdSet.has(id));
          if (memberIds.length >= 3) {
            buckets.push({
              key: `cur-fam:${key}`,
              label: `${entry.label} currency`,
              explanation: `All three use a ${entry.label.toLowerCase()} currency.`,
              memberIds,
            });
          }
        }
      }
      break;
    }

    case 'continent': {
      for (const cont of CONTINENTS) {
        const memberIds = poolCountries
          .filter((c) => getCountryContinents(c).includes(cont))
          .map((c) => c.id);
        if (memberIds.length >= 3) {
          buckets.push({
            key: `cont:${cont}`,
            label: cont,
            explanation: `All three are located in ${cont}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'capital_initial': {
      const byLetter = new Map<string, string[]>();
      for (const country of poolCountries) {
        const letter = country.cap.trim().charAt(0).toUpperCase();
        if (!letter) continue;
        const list = byLetter.get(letter) ?? [];
        list.push(country.id);
        byLetter.set(letter, list);
      }
      for (const [letter, memberIds] of byLetter.entries()) {
        if (memberIds.length >= 3) {
          buckets.push({
            key: `cap:${letter}`,
            label: `Capitals starting with ${letter}`,
            explanation: `All three capitals start with ${letter}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'population_tier': {
      const labels = RULES.population_tier.tierLabels ?? [
        'Under 1M',
        '1-5M',
        '5-10M',
        '10-25M',
        '25-60M',
        '60-150M',
        '150M+',
      ];
      const byTier = new Map<number, string[]>();
      for (const country of poolCountries) {
        const tier = getPopulationTierIndex(country.pop);
        const list = byTier.get(tier) ?? [];
        list.push(country.id);
        byTier.set(tier, list);
      }
      for (const [tier, memberIds] of byTier.entries()) {
        if (memberIds.length >= 3) {
          const tierLabel = labels[tier] ?? `Tier ${tier + 1}`;
          buckets.push({
            key: `pop:${tier}`,
            label: `${tierLabel} population`,
            explanation: `All three are in the ${tierLabel} population tier.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'flag_colors': {
      const minShared = Math.max(
        1,
        Math.min(3, ruleSettings.minSharedColors || 2)
      );
      const colorCodes = Object.keys(FLAG_COLOR_NAMES);
      const combos = getColorCombinations(colorCodes, minShared);
      for (const combo of combos) {
        const memberIds = poolCountries
          .filter((c) => combo.every((code) => c.flag.includes(code)))
          .map((c) => c.id);
        if (memberIds.length >= 3) {
          const names = combo.map((c) => FLAG_COLOR_NAMES[c]);
          const joined =
            names.length === 1
              ? names[0]
              : names.length === 2
                ? `${names[0]} and ${names[1]}`
                : `${names[0]}, ${names[1]}, and ${names[2]}`;
          buckets.push({
            key: `flag:${combo.join('')}`,
            label: `Flag colors: ${joined}`,
            explanation: `All three flags include ${joined}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'land_border': {
      const graph = getCompatibilityGraph(
        poolCountries,
        'land_border',
        ruleSettings
      );
      const seenTriples = new Set<string>();

      for (const aId of graph.poolIds) {
        const neighborsA = graph.adjacency.get(aId) ?? [];
        const neighborsASet = new Set(neighborsA);
        for (let i = 0; i < neighborsA.length; i++) {
          const bId = neighborsA[i];
          if (bId <= aId) continue;
          for (let j = i + 1; j < neighborsA.length; j++) {
            const cId = neighborsA[j];
            if (cId <= bId) continue;
            const neighborsB = graph.adjacency.get(bId) ?? [];
            if (neighborsB.includes(cId) && neighborsASet.has(cId)) {
              const triple = [aId, bId, cId].sort();
              const key = `tri:${triple.join('-')}`;
              if (!seenTriples.has(key)) {
                seenTriples.add(key);
                buckets.push({
                  key,
                  label: 'Mutually bordering trio',
                  explanation: 'All three mutually share land borders.',
                  memberIds: triple,
                });
              }
            }
          }
        }
      }

      // Fallback if pool has no land-border triangles: countries sharing a common border hub
      if (buckets.length === 0) {
        for (const hubId of graph.poolIds) {
          const neighbors = [...(graph.adjacency.get(hubId) ?? [])];
          if (neighbors.length >= 3) {
            const hubCountry = COUNTRIES_BY_ID.get(hubId);
            const hubName = hubCountry ? getCountryDisplayName(hubCountry) : hubId;
            buckets.push({
              key: `hub:${hubId}`,
              label: `Borders ${hubName}`,
              explanation: `All three share a land border with ${hubName}.`,
              memberIds: neighbors,
            });
          }
        }
      }
      break;
    }
  }

  return buckets;
}

function isAmbiguousDecoy(
  odd: Country,
  members: Country[],
  bucket: PropertyBucket,
  ruleId: RuleId,
  ruleSettings: RuleSettings
): boolean {
  if (bucket.memberIds.includes(odd.id)) {
    return true;
  }

  // Ensure the odd country is not simultaneously compatible with >= 2 of the 3 members
  // in a way that could form an alternative valid 3-country property group.
  let compatCount = 0;
  for (const member of members) {
    if (compatible(odd, member, ruleId, ruleSettings)) {
      compatCount++;
    }
  }

  if (ruleId === 'land_border') {
    // For land_border trios, reject decoys that border 2+ members (could form a second trio)
    // or border the hub in hub mode.
    if (bucket.key.startsWith('hub:')) {
      const hubId = bucket.key.slice(4);
      if (odd.id === hubId || odd.b.includes(hubId)) return true;
    }
    return compatCount >= 2;
  }

  // For bucketed property rules (language, organization, currency, continent, flag_colors,
  // capital_initial, population_tier), reject decoys compatible with >= 2 members
  // to avoid alternate ambiguous 3-of-4 interpretations.
  return compatCount >= 2;
}

function getTargetTier(
  difficulty: Difficulty,
  roundNumber: number
): 'easy' | 'medium' | 'hard' {
  if (difficulty === 'easy') {
    return roundNumber <= 4 ? 'easy' : roundNumber <= 9 ? 'medium' : 'hard';
  }
  if (difficulty === 'medium') {
    return roundNumber <= 2 ? 'easy' : roundNumber <= 6 ? 'medium' : 'hard';
  }
  return roundNumber <= 1 ? 'medium' : 'hard';
}

function scoreMemberFame(country: Country, targetTier: 'easy' | 'medium' | 'hard'): number {
  // Higher score = better match for targetTier.
  // Easy prefers larger population (more famous); hard prefers smaller population (less famous).
  const logPop = Math.log10(Math.max(0.05, country.pop));
  if (targetTier === 'easy') return logPop;
  if (targetTier === 'hard') return -logPop;
  return -Math.abs(logPop - 1.1);
}

function generateRound(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  ruleSettings: RuleSettings,
  difficulty: Difficulty,
  roundNumber: number,
  usedBucketKeys: readonly string[],
  rng: SeededRng
): OddOneOutRound | null {
  if (poolCountries.length < 4) return null;

  const allBuckets = buildPropertyBuckets(poolCountries, ruleId, ruleSettings);
  if (allBuckets.length === 0) return null;

  const usedSet = new Set(usedBucketKeys);
  const freshBuckets = allBuckets.filter((b) => !usedSet.has(b.key));
  const candidateBuckets = rng.shuffle(
    freshBuckets.length > 0 ? freshBuckets : allBuckets
  );
  const targetTier = getTargetTier(difficulty, roundNumber);

  for (const bucket of candidateBuckets) {
    const bucketMemberSet = new Set(bucket.memberIds);
    const poolMembers = bucket.memberIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((c): c is Country => Boolean(c));

    if (poolMembers.length < 3) continue;

    // Sort members according to fame/difficulty curve with slight randomness
    const rankedMembers = [...poolMembers].sort((a, b) => {
      const diff =
        scoreMemberFame(b, targetTier) - scoreMemberFame(a, targetTier);
      return diff;
    });
    const topSliceSize = Math.min(rankedMembers.length, 6);
    const chosenMembers = rng.shuffle(rankedMembers.slice(0, topSliceSize)).slice(0, 3);
    const memberContinents = new Set(chosenMembers.map((m) => m.cont));

    const nonMembers = poolCountries.filter((c) => !bucketMemberSet.has(c.id));
    if (nonMembers.length === 0) continue;

    const strictDecoys = nonMembers.filter(
      (c) => !isAmbiguousDecoy(c, chosenMembers, bucket, ruleId, ruleSettings)
    );
    const decoyPool = strictDecoys.length > 0 ? strictDecoys : nonMembers;

    // Ramp decoy closeness: easy prefers different continent, medium/hard prefer same continent
    const sameContinentDecoys = decoyPool.filter((c) =>
      memberContinents.has(c.cont)
    );
    const diffContinentDecoys = decoyPool.filter(
      (c) => !memberContinents.has(c.cont)
    );

    let orderedDecoys: Country[];
    if (targetTier === 'easy' && diffContinentDecoys.length > 0) {
      orderedDecoys = diffContinentDecoys;
    } else if (targetTier !== 'easy' && sameContinentDecoys.length > 0) {
      orderedDecoys = sameContinentDecoys;
    } else {
      orderedDecoys = decoyPool;
    }

    const sortedDecoys = [...orderedDecoys].sort(
      (a, b) => scoreMemberFame(b, targetTier) - scoreMemberFame(a, targetTier)
    );
    const decoySlice = sortedDecoys.slice(0, Math.min(sortedDecoys.length, 6));
    const oddCountry = rng.pick(decoySlice);

    const tileIds = rng.shuffle([
      ...chosenMembers.map((m) => m.id),
      oddCountry.id,
    ]);

    return {
      roundNumber,
      bucketKey: bucket.key,
      tileIds,
      memberIds: chosenMembers.map((m) => m.id),
      oddId: oddCountry.id,
      propertyLabel: bucket.label,
      explanation: bucket.explanation,
      eliminatedIds: [],
      mistakesThisRound: 0,
      answeredCorrectly: false,
    };
  }

  return null;
}

export function canCreateOddOneOutPuzzle(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  ruleSettings: RuleSettings
): boolean {
  if (poolCountries.length < 4) return false;
  const buckets = buildPropertyBuckets(poolCountries, ruleId, ruleSettings);
  return buckets.some((b) => b.memberIds.length < poolCountries.length);
}

function buildOddOneOutFact(round: OddOneOutRound): string {
  const names = round.memberIds
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is Country => Boolean(c))
    .map(getCountryDisplayName);
  const oddCountry = COUNTRIES_BY_ID.get(round.oddId);
  const oddName = oddCountry ? getCountryDisplayName(oddCountry) : round.oddId;
  return `${round.explanation} (${names.join(', ')}; odd one out: ${oddName}).`;
}

export const ODD_ONE_OUT_MODE: ModeDefinition<
  OddOneOutPuzzle,
  OddOneOutAction
> = {
  id: 'odd_one_out',
  title: 'Odd One Out',
  description: 'Spot the country that does not share the hidden property.',
  glyph: 'odd_one_out',
  capabilities: {
    ruleSelection: 'multi',
    lives: true,
    undo: 'none',
    usesMergeSettings: false,
    hintStyle: 'none',
    daily: true,
  },

  create(config: ModeConfig, rng: SeededRng): OddOneOutPuzzle {
    const poolCountries = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );

    const round = generateRound(
      poolCountries,
      config.ruleId,
      config.ruleSettings,
      config.difficulty,
      1,
      [],
      rng
    );

    const fallbackRound: OddOneOutRound = round ?? {
      roundNumber: 1,
      bucketKey: '',
      tileIds: [],
      memberIds: [],
      oddId: '',
      propertyLabel: '',
      explanation: '',
      eliminatedIds: [],
      mistakesThisRound: 0,
      answeredCorrectly: false,
    };

    return {
      modeId: 'odd_one_out',
      seed: rng.seed,
      ruleId: config.ruleId,
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      poolCountryIds: poolCountries.map((c) => c.id),
      status: 'playing',
      score: 0,
      mistakesUsed: 0,
      mistakesAllowed: config.mistakesAllowed,
      hintsUsed: 0,
      difficulty: config.difficulty,
      roundsCompleted: 0,
      correctFirstTry: 0,
      currentRound: fallbackRound,
      usedBucketKeys: fallbackRound.bucketKey ? [fallbackRound.bucketKey] : [],
      lastInvalidCountryId: null,
    };
  },

  validate(puzzle: OddOneOutPuzzle): boolean {
    const {currentRound} = puzzle;
    return (
      puzzle.poolCountryIds.length >= 4 &&
      currentRound.tileIds.length === 4 &&
      currentRound.memberIds.length === 3 &&
      Boolean(currentRound.oddId) &&
      currentRound.tileIds.includes(currentRound.oddId) &&
      !currentRound.memberIds.includes(currentRound.oddId)
    );
  },

  check(
    puzzle: OddOneOutPuzzle,
    action: OddOneOutAction
  ): CheckResult<OddOneOutPuzzle> {
    if (puzzle.status !== 'playing') {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: puzzle.status,
        scoreDelta: 0,
      };
    }

    if (action.type === 'finish') {
      const didYouKnow = buildOddOneOutFact(puzzle.currentRound);
      const nextStatus: OddOneOutPuzzle['status'] =
        puzzle.roundsCompleted > 0 ? 'won' : 'lost';
      const nextPuzzle: OddOneOutPuzzle = {
        ...puzzle,
        status: nextStatus,
        didYouKnow,
      };
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        status: nextStatus,
        scoreDelta: 0,
        didYouKnow,
        summary: {
          modeId: 'odd_one_out',
          result: nextStatus,
          score: nextPuzzle.score,
          mistakesUsed: nextPuzzle.mistakesUsed,
          mistakesAllowed: nextPuzzle.mistakesAllowed,
          didYouKnow,
        },
      };
    }

    if (action.type === 'nextRound') {
      if (!puzzle.currentRound.answeredCorrectly) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }
      const nextRoundNumber = puzzle.currentRound.roundNumber + 1;
      const poolCountries = puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c));
      const roundRng = createSeededRng(`${puzzle.seed}:r${nextRoundNumber}`);
      const nextRound = generateRound(
        poolCountries,
        puzzle.ruleId,
        puzzle.ruleSettings,
        puzzle.difficulty,
        nextRoundNumber,
        puzzle.usedBucketKeys,
        roundRng
      );

      if (!nextRound) {
        const didYouKnow = buildOddOneOutFact(puzzle.currentRound);
        const nextPuzzle: OddOneOutPuzzle = {
          ...puzzle,
          status: 'won',
          didYouKnow,
        };
        return {
          puzzle: nextPuzzle,
          valid: true,
          mistakeMade: false,
          status: 'won',
          scoreDelta: 0,
          didYouKnow,
        };
      }

      const nextPuzzle: OddOneOutPuzzle = {
        ...puzzle,
        currentRound: nextRound,
        usedBucketKeys: nextRound.bucketKey
          ? [...puzzle.usedBucketKeys, nextRound.bucketKey]
          : puzzle.usedBucketKeys,
        lastInvalidCountryId: null,
      };
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    // action.type === 'pick'
    const {countryId} = action;
    const round = puzzle.currentRound;

    if (
      round.answeredCorrectly ||
      !round.tileIds.includes(countryId) ||
      round.eliminatedIds.includes(countryId)
    ) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    if (countryId === round.oddId) {
      const points = round.mistakesThisRound === 0 ? 100 : 50;
      const nextScore = puzzle.score + points;
      const nextRound: OddOneOutRound = {
        ...round,
        answeredCorrectly: true,
      };
      const nextPuzzle: OddOneOutPuzzle = {
        ...puzzle,
        score: nextScore,
        roundsCompleted: puzzle.roundsCompleted + 1,
        correctFirstTry:
          puzzle.correctFirstTry + (round.mistakesThisRound === 0 ? 1 : 0),
        currentRound: nextRound,
        lastInvalidCountryId: null,
      };
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: round.explanation,
        status: 'playing',
        scoreDelta: points,
      };
    }

    // Wrong pick: belongs to the group
    const outcome = recordMistake(puzzle.mistakesUsed, puzzle.mistakesAllowed);
    const picked = COUNTRIES_BY_ID.get(countryId);
    const pickedName = picked ? getCountryDisplayName(picked) : countryId;
    const nextRound: OddOneOutRound = {
      ...round,
      eliminatedIds: [...round.eliminatedIds, countryId],
      mistakesThisRound: round.mistakesThisRound + 1,
    };

    if (outcome.outOfLives) {
      const didYouKnow = buildOddOneOutFact(round);
      const nextPuzzle: OddOneOutPuzzle = {
        ...puzzle,
        mistakesUsed: outcome.mistakesUsed,
        status: 'lost',
        currentRound: nextRound,
        lastInvalidCountryId: countryId,
        didYouKnow,
      };
      return {
        puzzle: nextPuzzle,
        valid: false,
        mistakeMade: true,
        feedback: `${pickedName} belongs to the group. ${round.explanation}`,
        status: 'lost',
        scoreDelta: 0,
        didYouKnow,
        summary: {
          modeId: 'odd_one_out',
          result: 'lost',
          score: nextPuzzle.score,
          mistakesUsed: outcome.mistakesUsed,
          mistakesAllowed: nextPuzzle.mistakesAllowed,
          didYouKnow,
        },
      };
    }

    const nextPuzzle: OddOneOutPuzzle = {
      ...puzzle,
      mistakesUsed: outcome.mistakesUsed,
      currentRound: nextRound,
      lastInvalidCountryId: countryId,
    };
    return {
      puzzle: nextPuzzle,
      valid: false,
      mistakeMade: true,
      feedback: `${pickedName} shares the hidden property — try again.`,
      status: 'playing',
      scoreDelta: 0,
    };
  },
};
