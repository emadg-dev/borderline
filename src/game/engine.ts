import {CONTINENTS, COUNTRIES, COUNTRIES_BY_ID} from '../data';
import {DEFAULT_RULE_SETTINGS, evaluateMerge} from '../rules';
import type {
  Board,
  Continent,
  Country,
  GameSnapshot,
  GameState,
  MoveDirection,
  RuleId,
  RuleSettings,
  Tile,
  UndoLimit,
  WinGoal,
} from '../types/game';
import {generateSeedString, hashSeed, nextRng, randomInt} from './rng';

export const BOARD_SIZE = 4;

export interface CreateGameOptions {
  ruleId?: RuleId;
  ruleSettings?: RuleSettings;
  selectedContinents?: Continent[];
  allowedCountryIds?: string[];
  winGoal?: WinGoal;
  undoLimit?: UndoLimit;
  seed?: string;
  smartSpawn?: boolean;
  strictRule?: boolean;
  wildcardEnabled?: boolean;
}

export function createEmptyBoard(): Board {
  return Array.from({length: BOARD_SIZE}, () =>
    Array.from({length: BOARD_SIZE}, () => null)
  );
}

export function cloneBoard(board: Board): Board {
  return board.map((row) =>
    row.map((tile) =>
      tile
        ? {
            ...tile,
            countries: [...tile.countries],
          }
        : null
    )
  );
}

export function buildCountryPool(
  selectedContinents: Continent[],
  allowedCountryIds?: string[]
): string[] {
  const continentSet = new Set(selectedContinents);
  const allowedSet = allowedCountryIds ? new Set(allowedCountryIds) : null;
  return COUNTRIES.filter((c) => {
    if (!continentSet.has(c.cont)) return false;
    if (allowedSet && !allowedSet.has(c.id)) return false;
    return true;
  }).map((c) => c.id);
}

export function getBoardTiles(board: Board): Tile[] {
  const tiles: Tile[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const tile = board[r][c];
      if (tile) tiles.push(tile);
    }
  }
  return tiles;
}

export function getEmptyCells(board: Board): Array<{row: number; col: number}> {
  const cells: Array<{row: number; col: number}> = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      if (board[row][col] === null) {
        cells.push({row, col});
      }
    }
  }
  return cells;
}

export function createInitialGameState(
  options: CreateGameOptions = {}
): GameState {
  const ruleId = options.ruleId ?? 'land_border';
  const ruleSettings = options.ruleSettings ?? DEFAULT_RULE_SETTINGS;
  const selectedContinents =
    options.selectedContinents && options.selectedContinents.length > 0
      ? options.selectedContinents
      : [...CONTINENTS];
  const poolCountryIds = buildCountryPool(
    selectedContinents,
    options.allowedCountryIds
  );
  const seed = options.seed ?? generateSeedString();

  let state: GameState = {
    board: createEmptyBoard(),
    score: 0,
    ruleId,
    ruleSettings,
    selectedContinents,
    poolCountryIds,
    usedCountryIds: [],
    winGoal: options.winGoal ?? 12,
    hasWon: false,
    keepPlaying: false,
    isGameOver: false,
    undoLimit: options.undoLimit ?? 3,
    undosUsed: 0,
    history: [],
    seed,
    rngState: hashSeed(seed),
    nextTileUid: 1,
    smartSpawn: options.smartSpawn ?? true,
    strictRule: options.strictRule ?? true,
    wildcardEnabled: options.wildcardEnabled ?? false,
    lastMovedTileUids: [],
    lastMergedTileUids: [],
    lastSpawnedTileUid: null,
  };

  state = spawnTileOnState(state);
  state = spawnTileOnState(state);
  state = {
    ...state,
    isGameOver: !canAnyMove(state),
  };

  return state;
}

function hasWildcardOnBoard(board: Board): boolean {
  return getBoardTiles(board).some((tile) => tile.isWildcard);
}

export function spawnTileOnState(state: GameState): GameState {
  const emptyCells = getEmptyCells(state.board);
  if (emptyCells.length === 0) {
    return {...state, lastSpawnedTileUid: null};
  }

  let rngState = state.rngState;
  const usedSet = new Set(state.usedCountryIds);
  const availableIds = state.poolCountryIds.filter((id) => !usedSet.has(id));

  let spawnWildcard = false;
  if (state.wildcardEnabled && !hasWildcardOnBoard(state.board)) {
    const roll = nextRng(rngState);
    rngState = roll.nextState;
    if (roll.value < 0.04) {
      spawnWildcard = true;
    }
  }

  if (!spawnWildcard && availableIds.length === 0) {
    return {...state, rngState, lastSpawnedTileUid: null};
  }

  const cellPick = randomInt(rngState, emptyCells.length);
  rngState = cellPick.nextState;
  const targetCell = emptyCells[cellPick.value];

  const board = cloneBoard(state.board);
  const uid = `tile-${state.nextTileUid}`;
  const nextTileUid = state.nextTileUid + 1;

  if (spawnWildcard) {
    board[targetCell.row][targetCell.col] = {
      uid,
      countries: [],
      isWildcard: true,
    };
    return {
      ...state,
      board,
      rngState,
      nextTileUid,
      lastSpawnedTileUid: uid,
    };
  }

  let candidateIds = availableIds;
  const existingTiles = getBoardTiles(state.board).filter((t) => !t.isWildcard);

  if (state.smartSpawn && existingTiles.length > 0) {
    const smartRoll = nextRng(rngState);
    rngState = smartRoll.nextState;
    if (smartRoll.value < 0.6) {
      const compatibleIds = availableIds.filter((id) => {
        const country = COUNTRIES_BY_ID.get(id);
        if (!country) return false;
        return existingTiles.some(
          (tile) =>
            evaluateMerge(
              [country],
              tile.countries,
              state.ruleId,
              state.ruleSettings
            ).valid
        );
      });
      if (compatibleIds.length > 0) {
        candidateIds = compatibleIds;
      }
    }
  }

  const countryPick = randomInt(rngState, candidateIds.length);
  rngState = countryPick.nextState;
  const chosenId = candidateIds[countryPick.value];
  const chosenCountry = COUNTRIES_BY_ID.get(chosenId);

  if (!chosenCountry) {
    return {...state, rngState, lastSpawnedTileUid: null};
  }

  board[targetCell.row][targetCell.col] = {
    uid,
    countries: [chosenCountry],
  };

  return {
    ...state,
    board,
    usedCountryIds: [...state.usedCountryIds, chosenCountry.id],
    rngState,
    nextTileUid,
    lastSpawnedTileUid: uid,
  };
}

interface PairMergeOutcome {
  canMerge: boolean;
  points: number;
  mergedCountries: Country[];
  reason?: string;
}

export function evaluateTilePairMerge(
  tileA: Tile,
  tileB: Tile,
  ruleId: RuleId,
  ruleSettings: RuleSettings,
  strictRule: boolean
): PairMergeOutcome {
  if (tileA.isWildcard && tileB.isWildcard) {
    return {canMerge: false, points: 0, mergedCountries: []};
  }
  if (tileA.isWildcard) {
    return {
      canMerge: true,
      points: 5,
      mergedCountries: [...tileB.countries],
      reason: 'Sea wildcard absorbed',
    };
  }
  if (tileB.isWildcard) {
    return {
      canMerge: true,
      points: 5,
      mergedCountries: [...tileA.countries],
      reason: 'Sea wildcard absorbed',
    };
  }

  const ruleEval = evaluateMerge(
    tileA.countries,
    tileB.countries,
    ruleId,
    ruleSettings
  );

  const seen = new Set<string>();
  const mergedCountries: Country[] = [];
  for (const country of [...tileA.countries, ...tileB.countries]) {
    if (!seen.has(country.id)) {
      seen.add(country.id);
      mergedCountries.push(country);
    }
  }

  const basePoints = mergedCountries.length * mergedCountries.length;

  if (ruleEval.valid) {
    return {
      canMerge: true,
      points: basePoints,
      mergedCountries,
      reason: ruleEval.reason,
    };
  }

  if (!strictRule) {
    return {
      canMerge: true,
      points: Math.max(1, Math.round(basePoints * 0.25)),
      mergedCountries,
      reason: 'Merged in relaxed mode',
    };
  }

  return {canMerge: false, points: 0, mergedCountries: []};
}

function slideLine(
  line: (Tile | null)[],
  ruleId: RuleId,
  ruleSettings: RuleSettings,
  strictRule: boolean,
  allocateUid: () => string
): {
  newLine: (Tile | null)[];
  moved: boolean;
  scoreDelta: number;
  movedUids: string[];
  mergedUids: string[];
} {
  const compact = line.filter((t): t is Tile => t !== null);
  const result: (Tile | null)[] = [];
  let scoreDelta = 0;
  const movedUids: string[] = [];
  const mergedUids: string[] = [];

  let i = 0;
  while (i < compact.length) {
    if (i + 1 < compact.length) {
      const outcome = evaluateTilePairMerge(
        compact[i],
        compact[i + 1],
        ruleId,
        ruleSettings,
        strictRule
      );
      if (outcome.canMerge) {
        const mergedUid = allocateUid();
        result.push({
          uid: mergedUid,
          countries: outcome.mergedCountries,
          lastMergeReason: outcome.reason,
        });
        scoreDelta += outcome.points;
        mergedUids.push(mergedUid);
        i += 2;
        continue;
      }
    }
    result.push({
      ...compact[i],
      countries: [...compact[i].countries],
    });
    i += 1;
  }

  while (result.length < BOARD_SIZE) {
    result.push(null);
  }

  let moved = false;
  for (let idx = 0; idx < BOARD_SIZE; idx++) {
    const oldTile = line[idx];
    const newTile = result[idx];
    if ((oldTile?.uid ?? null) !== (newTile?.uid ?? null)) {
      moved = true;
      if (newTile && !mergedUids.includes(newTile.uid)) {
        movedUids.push(newTile.uid);
      }
    }
  }

  return {newLine: result, moved, scoreDelta, movedUids, mergedUids};
}

function readLine(
  board: Board,
  direction: MoveDirection,
  index: number
): (Tile | null)[] {
  const line: (Tile | null)[] = [];
  for (let offset = 0; offset < BOARD_SIZE; offset++) {
    switch (direction) {
      case 'left':
        line.push(board[index][offset]);
        break;
      case 'right':
        line.push(board[index][BOARD_SIZE - 1 - offset]);
        break;
      case 'up':
        line.push(board[offset][index]);
        break;
      case 'down':
        line.push(board[BOARD_SIZE - 1 - offset][index]);
        break;
    }
  }
  return line;
}

function writeLine(
  board: Board,
  direction: MoveDirection,
  index: number,
  line: (Tile | null)[]
): void {
  for (let offset = 0; offset < BOARD_SIZE; offset++) {
    switch (direction) {
      case 'left':
        board[index][offset] = line[offset];
        break;
      case 'right':
        board[index][BOARD_SIZE - 1 - offset] = line[offset];
        break;
      case 'up':
        board[offset][index] = line[offset];
        break;
      case 'down':
        board[BOARD_SIZE - 1 - offset][index] = line[offset];
        break;
    }
  }
}

export function slideBoard(
  board: Board,
  direction: MoveDirection,
  ruleId: RuleId,
  ruleSettings: RuleSettings,
  strictRule: boolean,
  startingUid: number
): {
  board: Board;
  moved: boolean;
  scoreDelta: number;
  nextTileUid: number;
  movedUids: string[];
  mergedUids: string[];
} {
  let nextTileUid = startingUid;
  const allocateUid = () => `tile-${nextTileUid++}`;
  const newBoard = createEmptyBoard();
  let moved = false;
  let scoreDelta = 0;
  const movedUids: string[] = [];
  const mergedUids: string[] = [];

  for (let index = 0; index < BOARD_SIZE; index++) {
    const line = readLine(board, direction, index);
    const outcome = slideLine(
      line,
      ruleId,
      ruleSettings,
      strictRule,
      allocateUid
    );
    writeLine(newBoard, direction, index, outcome.newLine);
    if (outcome.moved) moved = true;
    scoreDelta += outcome.scoreDelta;
    movedUids.push(...outcome.movedUids);
    mergedUids.push(...outcome.mergedUids);
  }

  return {
    board: newBoard,
    moved,
    scoreDelta,
    nextTileUid,
    movedUids,
    mergedUids,
  };
}

export function isWinGoalReached(board: Board, winGoal: WinGoal): boolean {
  if (winGoal === 'endless') return false;
  return getBoardTiles(board).some(
    (tile) => !tile.isWildcard && tile.countries.length >= winGoal
  );
}

export function canAnyMove(state: Pick<GameState, 'board' | 'ruleId' | 'ruleSettings' | 'strictRule'>): boolean {
  const {board, ruleId, ruleSettings, strictRule} = state;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const tile = board[r][c];
      if (!tile) return true;
      if (c + 1 < BOARD_SIZE) {
        const right = board[r][c + 1];
        if (
          !right ||
          evaluateTilePairMerge(tile, right, ruleId, ruleSettings, strictRule)
            .canMerge
        ) {
          return true;
        }
      }
      if (r + 1 < BOARD_SIZE) {
        const down = board[r + 1][c];
        if (
          !down ||
          evaluateTilePairMerge(tile, down, ruleId, ruleSettings, strictRule)
            .canMerge
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export function moveGame(state: GameState, direction: MoveDirection): GameState {
  if (state.isGameOver) return state;

  const snapshot: GameSnapshot = {
    board: cloneBoard(state.board),
    score: state.score,
    usedCountryIds: [...state.usedCountryIds],
    hasWon: state.hasWon,
    nextTileUid: state.nextTileUid,
    rngState: state.rngState,
  };

  const slideResult = slideBoard(
    state.board,
    direction,
    state.ruleId,
    state.ruleSettings,
    state.strictRule,
    state.nextTileUid
  );

  if (!slideResult.moved) {
    return state;
  }

  const maxHistory =
    state.undoLimit === 'unlimited' ? 25 : state.undoLimit;
  const nextHistory =
    maxHistory === 0
      ? []
      : [...state.history, snapshot].slice(-maxHistory);

  let nextState: GameState = {
    ...state,
    board: slideResult.board,
    score: state.score + slideResult.scoreDelta,
    nextTileUid: slideResult.nextTileUid,
    history: nextHistory,
    lastMovedTileUids: slideResult.movedUids,
    lastMergedTileUids: slideResult.mergedUids,
    lastSpawnedTileUid: null,
  };

  nextState = spawnTileOnState(nextState);

  const reachedWin =
    !nextState.hasWon && isWinGoalReached(nextState.board, nextState.winGoal);
  const hasWon = nextState.hasWon || reachedWin;
  const isGameOver = !canAnyMove(nextState);

  return {
    ...nextState,
    hasWon,
    isGameOver,
  };
}

export function canUndo(state: GameState): boolean {
  if (state.history.length === 0) return false;
  if (state.undoLimit === 0) return false;
  if (state.undoLimit === 'unlimited') return true;
  return state.undosUsed < state.undoLimit;
}

export function undoGame(state: GameState): GameState {
  if (!canUndo(state)) return state;
  const previous = state.history[state.history.length - 1];
  const nextHistory = state.history.slice(0, -1);

  return {
    ...state,
    board: cloneBoard(previous.board),
    score: previous.score,
    usedCountryIds: [...previous.usedCountryIds],
    hasWon: previous.hasWon,
    nextTileUid: previous.nextTileUid,
    rngState: previous.rngState,
    history: nextHistory,
    undosUsed: state.undosUsed + 1,
    isGameOver: false,
    lastMovedTileUids: [],
    lastMergedTileUids: [],
    lastSpawnedTileUid: null,
  };
}

export function getRemainingUndos(state: GameState): number | 'unlimited' {
  if (state.undoLimit === 'unlimited') return 'unlimited';
  return Math.max(0, state.undoLimit - state.undosUsed);
}

export function getConnectedComponents(
  countries: Country[],
  ruleId: RuleId,
  ruleSettings: RuleSettings
): Country[][] {
  const visited = new Set<string>();
  const components: Country[][] = [];

  for (const start of countries) {
    if (visited.has(start.id)) continue;
    const component: Country[] = [];
    const queue: Country[] = [start];
    visited.add(start.id);

    while (queue.length > 0) {
      const current = queue.shift()!;
      component.push(current);
      for (const candidate of countries) {
        if (visited.has(candidate.id)) continue;
        if (
          evaluateMerge([current], [candidate], ruleId, ruleSettings).valid
        ) {
          visited.add(candidate.id);
          queue.push(candidate);
        }
      }
    }
    components.push(component);
  }

  components.sort((a, b) => b.length - a.length);
  return components;
}
