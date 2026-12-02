import {
  canAnyMove,
  createInitialGameState,
  getBoardTiles,
  moveGame,
  undoGame,
} from '../../game/engine';
import type {GameState, MoveDirection} from '../../types/game';
import {buildCountryFact} from '../facts';
import type {SeededRng} from '../rng';
import type {BasePuzzle, CheckResult, ModeConfig, ModeDefinition} from '../types';

export interface MergePuzzle extends BasePuzzle {
  modeId: 'merge';
  game: GameState;
}

export type MergeAction =
  | {type: 'move'; direction: MoveDirection}
  | {type: 'undo'}
  | {type: 'keepPlaying'};

function computeAllowedIds(config: ModeConfig): string[] | undefined {
  if (!config.allowedCountryIds && !config.excludedCountryIds?.length) {
    return undefined;
  }
  const excluded = new Set(config.excludedCountryIds ?? []);
  if (config.allowedCountryIds) {
    return config.allowedCountryIds.filter((id) => !excluded.has(id));
  }
  return undefined;
}

function getMergeFact(game: GameState): string {
  const tiles = getBoardTiles(game.board).filter((t) => !t.isWildcard);
  const largest = tiles.reduce<typeof tiles[number] | null>(
    (best, tile) =>
      !best || tile.countries.length > best.countries.length ? tile : best,
    null
  );
  const sampleCountry = largest?.countries[0];
  if (sampleCountry) {
    return buildCountryFact(sampleCountry.id);
  }
  return 'Borderline includes countries from six continents.';
}

export const MERGE_MODE: ModeDefinition<MergePuzzle, MergeAction> = {
  id: 'merge',
  title: 'Merge',
  description: 'Slide and merge compatible countries into larger groups.',
  glyph: 'merge',
  capabilities: {
    ruleSelection: 'single',
    lives: false,
    undo: 'limited',
    usesMergeSettings: true,
    hintStyle: 'hold',
    daily: false,
  },

  create(config: ModeConfig, rng: SeededRng): MergePuzzle {
    const game = createInitialGameState({
      ruleId: config.ruleId,
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      allowedCountryIds: computeAllowedIds(config),
      winGoal: config.winGoal ?? 12,
      undoLimit: config.undoLimit ?? 3,
      seed: rng.seed,
      smartSpawn: config.smartSpawn ?? true,
      strictRule: config.strictRule ?? true,
      wildcardEnabled: config.wildcardEnabled ?? false,
    });

    const status: MergePuzzle['status'] =
      game.hasWon && !game.keepPlaying
        ? 'won'
        : game.isGameOver
          ? 'lost'
          : 'playing';

    return {
      modeId: 'merge',
      seed: rng.seed,
      ruleId: game.ruleId,
      ruleSettings: game.ruleSettings,
      selectedContinents: game.selectedContinents,
      poolCountryIds: game.poolCountryIds,
      status,
      score: game.score,
      mistakesUsed: 0,
      mistakesAllowed: config.mistakesAllowed,
      hintsUsed: 0,
      game,
    };
  },

  validate(puzzle: MergePuzzle): boolean {
    return puzzle.game.poolCountryIds.length >= 2 && canAnyMove(puzzle.game);
  },

  check(puzzle: MergePuzzle, action: MergeAction): CheckResult<MergePuzzle> {
    let nextGame = puzzle.game;

    if (action.type === 'move') {
      if (nextGame.hasWon && !nextGame.keepPlaying) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: puzzle.status,
          scoreDelta: 0,
        };
      }
      nextGame = moveGame(nextGame, action.direction);
    } else if (action.type === 'undo') {
      nextGame = undoGame(nextGame);
    } else if (action.type === 'keepPlaying') {
      nextGame = {...nextGame, keepPlaying: true};
    }

    const changed = nextGame !== puzzle.game;
    const scoreDelta = nextGame.score - puzzle.game.score;
    const status: MergePuzzle['status'] =
      nextGame.hasWon && !nextGame.keepPlaying
        ? 'won'
        : nextGame.isGameOver
          ? 'lost'
          : 'playing';

    const didYouKnow = status !== 'playing' ? getMergeFact(nextGame) : undefined;

    const nextPuzzle: MergePuzzle = {
      ...puzzle,
      game: nextGame,
      score: nextGame.score,
      status,
      didYouKnow,
    };

    return {
      puzzle: nextPuzzle,
      valid: changed,
      mistakeMade: false,
      status,
      scoreDelta,
      didYouKnow,
      summary:
        status === 'won' || status === 'lost'
          ? {
              modeId: 'merge',
              result: status,
              score: nextPuzzle.score,
              mistakesUsed: 0,
              mistakesAllowed: nextPuzzle.mistakesAllowed,
              didYouKnow: didYouKnow ?? '',
            }
          : undefined,
    };
  },
};
