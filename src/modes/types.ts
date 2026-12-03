import type {
  Continent,
  Difficulty,
  MistakesLimit,
  ModeHintLimit,
  ModeId,
  PairsCardFeature,
  RuleId,
  RuleSettings,
  UndoLimit,
  WinGoal,
} from '../types/game';
import type {SeededRng} from './rng';

export type ModeGlyphId =
  | 'merge'
  | 'chain'
  | 'odd_one_out'
  | 'neighbors'
  | 'grow'
  | 'locate'
  | 'pairs'
  | 'quartets';

export interface ModeCapabilities {
  ruleSelection: 'none' | 'single' | 'multi';
  fixedRule?: 'land_border';
  excludedRules?: RuleId[];
  lives: boolean;
  undo: 'limited' | 'free' | 'none';
  usesMergeSettings: boolean;
  hintStyle: 'hold' | 'limited' | 'none';
  daily: boolean;
}

export interface ModeConfig {
  selectedContinents: Continent[];
  ruleId: RuleId;
  selectedRules?: RuleId[];
  ruleSettings: RuleSettings;
  allowedCountryIds?: string[];
  excludedCountryIds?: string[];
  mistakesAllowed: MistakesLimit;
  difficulty: Difficulty;
  hintLimit?: ModeHintLimit;
  seed?: string;
  isDaily?: boolean;
  // Mode-specific options
  winGoal?: WinGoal;
  undoLimit?: UndoLimit;
  smartSpawn?: boolean;
  strictRule?: boolean;
  wildcardEnabled?: boolean;
  chainFreeUndo?: boolean;
  neighborsShowCount?: boolean;
  growGoal?: number;
  pairsCardFeatures?: PairsCardFeature[];
}

export interface BasePuzzle {
  modeId: ModeId;
  seed: string;
  ruleId: RuleId;
  ruleSettings: RuleSettings;
  selectedContinents: Continent[];
  poolCountryIds: string[];
  status: 'playing' | 'won' | 'lost';
  score: number;
  mistakesUsed: number;
  mistakesAllowed: MistakesLimit;
  hintsUsed: number;
  didYouKnow?: string;
}

export interface ModeSummary {
  modeId: ModeId;
  result: 'won' | 'lost';
  score: number;
  mistakesUsed: number;
  mistakesAllowed: MistakesLimit;
  didYouKnow: string;
}

export interface CheckResult<TPuzzle extends BasePuzzle = BasePuzzle> {
  puzzle: TPuzzle;
  valid: boolean;
  mistakeMade: boolean;
  feedback?: string;
  status: 'playing' | 'won' | 'lost';
  scoreDelta: number;
  didYouKnow?: string;
  summary?: ModeSummary;
}

export interface ModePoolValidationResult {
  ok: boolean;
  reason?: string;
  suggestion?: string;
}

export interface ModeDefinition<
  TPuzzle extends BasePuzzle = BasePuzzle,
  TAction = unknown,
> {
  readonly id: ModeId;
  readonly title: string;
  readonly description: string;
  readonly glyph: ModeGlyphId;
  readonly capabilities: ModeCapabilities;
  create(config: ModeConfig, rng: SeededRng): TPuzzle;
  check(puzzle: TPuzzle, action: TAction): CheckResult<TPuzzle>;
  validate?(puzzle: TPuzzle): boolean;
  validatePool?(config: ModeConfig): ModePoolValidationResult;
}
