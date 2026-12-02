export type Continent =
  | 'Africa'
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Oceania';

export type RuleId =
  | 'land_border'
  | 'language'
  | 'flag_colors'
  | 'continent'
  | 'capital_initial'
  | 'population_tier'
  | 'currency'
  | 'organization';

export interface Country {
  id: string;
  n: string;
  short?: string;
  mapName?: string;
  a2: string;
  cont: Continent;
  cap: string;
  pop: number;
  flag: string;
  b: string[];
}

export interface GroupEntry {
  label: string;
  members: string[];
}

export interface RuleDefinition {
  label: string;
  type: 'pairwise' | 'group-total';
  description: string;
  source: string;
  params?: Record<string, unknown>;
  tierLabels?: string[];
}

export interface MapClipBox {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

export interface MapHints {
  datasetUrl: string;
  matchBy: string;
  dropSmallPolygons: string;
  clip: Record<string, MapClipBox>;
  rotate: Record<string, [number, number]>;
  note?: string;
}

export interface ModeHints {
  tinyCountries: string[];
  chainDifficulty: Record<Difficulty, [number, number]>;
  growGoals: number[];
}

export interface BorderlineData {
  meta: Record<string, unknown>;
  continents: Continent[];
  transcontinental: Record<string, Continent[]>;
  mapHints: MapHints;
  modeHints: ModeHints;
  rules: Record<RuleId, RuleDefinition>;
  groups: {
    language: Record<string, GroupEntry>;
    currency_exact: Record<string, GroupEntry>;
    currency_family: Record<string, GroupEntry>;
    organization: Record<string, GroupEntry>;
  };
  countries: Country[];
}

export interface RuleSettings {
  minSharedColors: number;
  useCurrencyFamilies: boolean;
  activeOrganizations: string[];
}

export type WinGoal = 8 | 12 | 20 | 'endless';
export type UndoLimit = 0 | 3 | 'unlimited';
export type MoveDirection = 'up' | 'down' | 'left' | 'right';

export interface Tile {
  uid: string;
  countries: Country[];
  isWildcard?: boolean;
  lastMergeReason?: string;
}

export type Board = (Tile | null)[][];

export interface GameSnapshot {
  board: Board;
  score: number;
  usedCountryIds: string[];
  hasWon: boolean;
  nextTileUid: number;
  rngState: number;
}

export interface GameState {
  board: Board;
  score: number;
  ruleId: RuleId;
  ruleSettings: RuleSettings;
  selectedContinents: Continent[];
  poolCountryIds: string[];
  usedCountryIds: string[];
  winGoal: WinGoal;
  hasWon: boolean;
  keepPlaying: boolean;
  isGameOver: boolean;
  undoLimit: UndoLimit;
  undosUsed: number;
  history: GameSnapshot[];
  seed: string;
  rngState: number;
  nextTileUid: number;
  smartSpawn: boolean;
  strictRule: boolean;
  wildcardEnabled: boolean;
  lastMovedTileUids: string[];
  lastMergedTileUids: string[];
  lastSpawnedTileUid: string | null;
}

export type HintMode = 'off' | 'on-hold' | 'always';
export type ThemeMode = 'system' | 'light' | 'dark';
export type AnimationMode = 'system' | 'full' | 'reduced' | 'off';

export type ModeId =
  | 'merge'
  | 'chain'
  | 'odd_one_out'
  | 'neighbors'
  | 'grow'
  | 'locate'
  | 'pairs';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type MistakesLimit = 1 | 3 | 5 | 'unlimited';
export type ModeHintLimit = 'off' | 'limited' | 'unlimited';
export type PairsCardFace = 'flag' | 'name' | 'capital';

export interface UserSettings {
  hints: HintMode;
  strictRule: boolean;
  wildcardEnabled: boolean;
  smartSpawn: boolean;
  haptics: boolean;
  animations: AnimationMode;
  theme: ThemeMode;
  mistakesAllowed: MistakesLimit;
  modeHints: ModeHintLimit;
  chainFreeUndo: boolean;
  neighborsShowCount: boolean;
  pairsCardFace: PairsCardFace;
  difficulty: Difficulty;
}


