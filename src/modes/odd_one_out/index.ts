import {
  CONTINENTS,
  COUNTRIES,
  COUNTRIES_BY_ID,
  GROUPS,
  RULES,
  getCountryContinents,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {compatible} from '../../rules';
import {getPopulationTierIndex} from '../../rules/populationTier';
import type {
  Continent,
  Country,
  Difficulty,
  RuleId,
  RuleSettings,
} from '../../types/game';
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
  ruleId: RuleId;
  label: string;
  explanation: string;
  memberIds: string[];
  hubId?: string;
}

export interface OddOneOutRound {
  roundNumber: number;
  ruleId: RuleId;
  bucketKey: string;
  hubId?: string;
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
  selectedRules: RuleId[];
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

export interface RuleAvailability {
  enabled: boolean;
  reason?: string;
}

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
            ruleId: 'language',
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
            ruleId: 'organization',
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
            ruleId: 'currency',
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
              ruleId: 'currency',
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
            ruleId: 'continent',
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
            ruleId: 'capital_initial',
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
            ruleId: 'population_tier',
            label: `${tierLabel} population`,
            explanation: `All three are in the ${tierLabel} population tier.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'flag_colors': {
      // Flag colors bucket uses a specific pair of colors shared by all three
      const colorCodes = Object.keys(FLAG_COLOR_NAMES);
      const combos = getColorCombinations(colorCodes, 2);
      for (const combo of combos) {
        const memberIds = poolCountries
          .filter((c) => combo.every((code) => c.flag.includes(code)))
          .map((c) => c.id);
        if (memberIds.length >= 3) {
          const names = combo.map((c) => FLAG_COLOR_NAMES[c]);
          const joined = `${names[0]} and ${names[1]}`;
          buckets.push({
            key: `flag:${combo.join('')}`,
            ruleId: 'flag_colors',
            label: `Flag colors: ${joined}`,
            explanation: `All three flags include ${joined}.`,
            memberIds,
          });
        }
      }
      break;
    }

    case 'land_border': {
      // Bucket = all countries in the pool that border one hub country
      for (const hub of COUNTRIES) {
        const memberIds = poolCountries
          .filter(
            (c) =>
              c.id !== hub.id &&
              compatible(c, hub, 'land_border', ruleSettings)
          )
          .map((c) => c.id);
        if (memberIds.length >= 3) {
          const hubName = getCountryDisplayName(hub);
          buckets.push({
            key: `hub:${hub.id}`,
            ruleId: 'land_border',
            label: `Borders ${hubName}`,
            explanation: `All three share a land border with ${hubName}.`,
            memberIds,
            hubId: hub.id,
          });
        }
      }
      break;
    }
  }

  return buckets;
}

export function getOddOneOutRuleAvailability(
  poolCountries: readonly Country[],
  selectedContinents: readonly Continent[],
  ruleId: RuleId,
  ruleSettings: RuleSettings
): RuleAvailability {
  if (ruleId === 'continent' && selectedContinents.length <= 1) {
    return {
      enabled: false,
      reason: 'Select at least 2 continents.',
    };
  }
  if (poolCountries.length < 4) {
    return {
      enabled: false,
      reason: 'Needs at least 4 countries in pool.',
    };
  }
  if (
    ruleId === 'organization' &&
    ruleSettings.activeOrganizations.length === 0
  ) {
    return {
      enabled: false,
      reason: 'No active organizations selected.',
    };
  }

  const buckets = buildPropertyBuckets(poolCountries, ruleId, ruleSettings);
  const hasPlayableBucket = buckets.some((bucket) => {
    if (bucket.memberIds.length < 3) return false;
    const memberSet = new Set(bucket.memberIds);
    return poolCountries.some(
      (c) => !memberSet.has(c.id) && c.id !== bucket.hubId
    );
  });

  if (!hasPlayableBucket) {
    return {
      enabled: false,
      reason: 'Needs 3+ matching and 1 non-matching country in pool.',
    };
  }

  return {enabled: true};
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

function scoreCountryFamiliarity(
  country: Country,
  targetTier: 'easy' | 'medium' | 'hard'
): number {
  const familiarity =
    Math.log10(Math.max(0.05, country.pop)) + country.b.length * 0.2;
  if (targetTier === 'easy') return familiarity;
  if (targetTier === 'hard') return -familiarity;
  return -Math.abs(familiarity - 1.5);
}

function hasUniqueBucketForTiles(
  tileIds: readonly string[],
  expectedBucketKey: string,
  allBucketSets: ReadonlyArray<{key: string; memberSet: ReadonlySet<string>}>
): boolean {
  let matchCount = 0;
  let matchedExpected = false;

  for (const entry of allBucketSets) {
    let inBucket = 0;
    for (const id of tileIds) {
      if (entry.memberSet.has(id)) {
        inBucket++;
      }
    }
    if (inBucket === 3) {
      matchCount++;
      if (entry.key === expectedBucketKey) {
        matchedExpected = true;
      }
      if (matchCount > 1) {
        return false;
      }
    }
  }

  return matchCount === 1 && matchedExpected;
}

function generateRoundForRule(
  poolCountries: readonly Country[],
  ruleId: RuleId,
  bucketsForRule: readonly PropertyBucket[],
  allBucketSets: ReadonlyArray<{key: string; memberSet: ReadonlySet<string>}>,
  difficulty: Difficulty,
  roundNumber: number,
  usedBucketKeys: readonly string[],
  rng: SeededRng
): OddOneOutRound | null {
  if (poolCountries.length < 4 || bucketsForRule.length === 0) return null;

  const usedSet = new Set(usedBucketKeys);
  const freshBuckets = bucketsForRule.filter((b) => !usedSet.has(b.key));
  const candidateBuckets = rng.shuffle(
    freshBuckets.length > 0 ? freshBuckets : bucketsForRule
  );
  const targetTier = getTargetTier(difficulty, roundNumber);

  for (const bucket of candidateBuckets) {
    const bucketMemberSet = new Set(bucket.memberIds);
    const poolMembers = bucket.memberIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((c): c is Country => Boolean(c));

    if (poolMembers.length < 3) continue;

    const nonMembers = poolCountries.filter(
      (c) => !bucketMemberSet.has(c.id) && c.id !== bucket.hubId
    );
    if (nonMembers.length === 0) continue;

    const rankedMembers = [...poolMembers].sort(
      (a, b) =>
        scoreCountryFamiliarity(b, targetTier) -
        scoreCountryFamiliarity(a, targetTier)
    );
    const memberTopPool = rankedMembers.slice(
      0,
      Math.min(rankedMembers.length, 8)
    );

    const rankedDecoys = [...nonMembers].sort(
      (a, b) =>
        scoreCountryFamiliarity(b, targetTier) -
        scoreCountryFamiliarity(a, targetTier)
    );

    const memberAttempts = Math.min(10, Math.max(3, poolMembers.length * 2));
    for (let mAttempt = 0; mAttempt < memberAttempts; mAttempt++) {
      const sourceMembers =
        mAttempt < 5 ? memberTopPool : rankedMembers;
      const chosenMembers = rng.shuffle(sourceMembers).slice(0, 3);
      const memberContinents = new Set(chosenMembers.map((m) => m.cont));

      const sameContDecoys = rankedDecoys.filter((c) =>
        memberContinents.has(c.cont)
      );
      const diffContDecoys = rankedDecoys.filter(
        (c) => !memberContinents.has(c.cont)
      );

      let orderedDecoys: Country[];
      if (targetTier === 'easy' && diffContDecoys.length > 0) {
        orderedDecoys = [...diffContDecoys, ...sameContDecoys];
      } else if (targetTier !== 'easy' && sameContDecoys.length > 0) {
        orderedDecoys = [...sameContDecoys, ...diffContDecoys];
      } else {
        orderedDecoys = rankedDecoys;
      }

      const decoyPool = orderedDecoys.slice(
        0,
        Math.min(orderedDecoys.length, 16)
      );

      for (const oddCountry of rng.shuffle(decoyPool)) {
        const candidateTiles = [
          ...chosenMembers.map((m) => m.id),
          oddCountry.id,
        ];
        if (
          hasUniqueBucketForTiles(candidateTiles, bucket.key, allBucketSets)
        ) {
          const tileIds = rng.shuffle(candidateTiles);
          return {
            roundNumber,
            ruleId,
            bucketKey: bucket.key,
            hubId: bucket.hubId,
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
      }
    }
  }

  return null;
}

function generateRoundAcrossRules(
  poolCountries: readonly Country[],
  selectedRules: readonly RuleId[],
  ruleSettings: RuleSettings,
  difficulty: Difficulty,
  roundNumber: number,
  usedBucketKeys: readonly string[],
  rng: SeededRng
): OddOneOutRound | null {
  if (poolCountries.length < 4 || selectedRules.length === 0) return null;

  const bucketsByRule = new Map<RuleId, PropertyBucket[]>();
  const allBucketSets: Array<{key: string; memberSet: ReadonlySet<string>}> =
    [];

  for (const r of selectedRules) {
    const buckets = buildPropertyBuckets(poolCountries, r, ruleSettings);
    bucketsByRule.set(r, buckets);
    for (const bucket of buckets) {
      allBucketSets.push({
        key: bucket.key,
        memberSet: new Set(bucket.memberIds),
      });
    }
  }

  // Pick a rule uniformly at random; if it fails to find a unique bucket, try remaining rules
  const orderedRules = rng.shuffle(selectedRules);
  for (const chosenRule of orderedRules) {
    const buckets = bucketsByRule.get(chosenRule) ?? [];
    const round = generateRoundForRule(
      poolCountries,
      chosenRule,
      buckets,
      allBucketSets,
      difficulty,
      roundNumber,
      usedBucketKeys,
      rng.fork(chosenRule)
    );
    if (round) {
      return round;
    }
  }

  return null;
}

export function canCreateOddOneOutPuzzle(
  poolCountries: readonly Country[],
  ruleOrRules: RuleId | readonly RuleId[],
  ruleSettings: RuleSettings,
  selectedContinents?: readonly Continent[]
): boolean {
  if (poolCountries.length < 4) return false;
  const rules = Array.isArray(ruleOrRules) ? ruleOrRules : [ruleOrRules];
  if (rules.length === 0) return false;

  const continents =
    selectedContinents ??
    Array.from(new Set(poolCountries.map((c) => c.cont)));

  return rules.some(
    (r) =>
      getOddOneOutRuleAvailability(
        poolCountries,
        continents,
        r,
        ruleSettings
      ).enabled
  );
}

function buildOddOneOutFact(round: OddOneOutRound): string {
  const names = round.memberIds
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is Country => Boolean(c))
    .map(getCountryDisplayName);
  const oddCountry = COUNTRIES_BY_ID.get(round.oddId);
  const oddName = oddCountry ? getCountryDisplayName(oddCountry) : round.oddId;
  const ruleLabel = RULES[round.ruleId].label;
  return `${ruleLabel} (${round.propertyLabel}): ${round.explanation} (${names.join(', ')}; odd one out: ${oddName}).`;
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

    const rawRules =
      config.selectedRules && config.selectedRules.length > 0
        ? config.selectedRules
        : [config.ruleId];

    const selectedRules = rawRules.filter(
      (r) =>
        getOddOneOutRuleAvailability(
          poolCountries,
          config.selectedContinents,
          r,
          config.ruleSettings
        ).enabled
    );

    const round = generateRoundAcrossRules(
      poolCountries,
      selectedRules,
      config.ruleSettings,
      config.difficulty,
      1,
      [],
      rng
    );

    const effectiveRoundRule = round?.ruleId ?? selectedRules[0] ?? config.ruleId;

    const fallbackRound: OddOneOutRound = round ?? {
      roundNumber: 1,
      ruleId: effectiveRoundRule,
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
      ruleId: effectiveRoundRule,
      selectedRules,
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
      puzzle.selectedRules.length >= 1 &&
      puzzle.poolCountryIds.length >= 4 &&
      currentRound.tileIds.length === 4 &&
      currentRound.memberIds.length === 3 &&
      Boolean(currentRound.oddId) &&
      currentRound.tileIds.includes(currentRound.oddId) &&
      !currentRound.memberIds.includes(currentRound.oddId)
    );
  },

  validatePool(config: ModeConfig) {
    const selectedContinents = config.selectedContinents;
    const pool = getPoolCountriesForSelection(
      selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const rawRules =
      config.selectedRules && config.selectedRules.length > 0
        ? config.selectedRules
        : [];
    const enabledRules = rawRules.filter(
      (r) =>
        getOddOneOutRuleAvailability(
          pool,
          selectedContinents,
          r,
          config.ruleSettings
        ).enabled
    );
    if (enabledRules.length === 0) {
      return {
        ok: false,
        reason: 'Select at least one available rule to play Odd One Out.',
        suggestion: 'Enable an available rule or add another continent.',
      };
    }
    if (
      !canCreateOddOneOutPuzzle(
        pool,
        enabledRules,
        config.ruleSettings,
        selectedContinents
      )
    ) {
      return {
        ok: false,
        reason:
          'Not enough countries form a unique group of 3 with an odd decoy for the selected rules.',
        suggestion: 'Add another continent or select another rule.',
      };
    }
    return {ok: true};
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
      const nextRound = generateRoundAcrossRules(
        poolCountries,
        puzzle.selectedRules,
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
        ruleId: nextRound.ruleId,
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
        feedback: `${RULES[round.ruleId].label}: ${round.explanation}`,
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
        feedback: `${pickedName} belongs to the group. ${RULES[round.ruleId].label}: ${round.explanation}`,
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
