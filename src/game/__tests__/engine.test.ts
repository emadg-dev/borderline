import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import type {Board, Country, GameState, Tile} from '../../types/game';
import {
  canAnyMove,
  canUndo,
  createEmptyBoard,
  createInitialGameState,
  getBoardTiles,
  getConnectedComponents,
  moveGame,
  slideBoard,
  spawnTileOnState,
  undoGame,
} from '../engine';

function c(id: string): Country {
  const country = COUNTRIES_BY_ID.get(id);
  if (!country) throw new Error(`Country not found: ${id}`);
  return country;
}

function t(uid: string, ids: string[]): Tile {
  return {uid, countries: ids.map(c)};
}

function makeTestState(board: Board, overrides: Partial<GameState> = {}): GameState {
  const usedCountryIds = getBoardTiles(board).flatMap((tile) =>
    tile.countries.map((country) => country.id)
  );
  return {
    board,
    score: 0,
    ruleId: 'land_border',
    ruleSettings: DEFAULT_RULE_SETTINGS,
    selectedContinents: ['Europe'],
    poolCountryIds: ['FRA', 'ESP', 'PRT', 'DEU', 'BEL', 'NLD', 'ITA', 'CHE', 'AUT', 'POL', 'GBR', 'IRL'],
    usedCountryIds,
    winGoal: 12,
    hasWon: false,
    keepPlaying: false,
    isGameOver: false,
    undoLimit: 3,
    undosUsed: 0,
    history: [],
    seed: 'TESTSEED',
    rngState: 123456,
    nextTileUid: 100,
    smartSpawn: true,
    strictRule: true,
    wildcardEnabled: false,
    lastMovedTileUids: [],
    lastMergedTileUids: [],
    lastSpawnedTileUid: null,
    ...overrides,
  };
}

describe('Borderline game engine', () => {
  it('initializes a deterministic 4x4 board with 2 distinct country tiles', () => {
    const s1 = createInitialGameState({seed: 'FIXED42'});
    const s2 = createInitialGameState({seed: 'FIXED42'});

    expect(getBoardTiles(s1.board)).toHaveLength(2);
    expect(s1.usedCountryIds).toHaveLength(2);
    expect(new Set(s1.usedCountryIds).size).toBe(2);
    expect(s1.board).toEqual(s2.board);
  });

  it('merges adjacent compatible tiles and scores (new group size)^2', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][2] = t('t2', ['ESP']);

    const res = slideBoard(board, 'left', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(res.moved).toBe(true);
    expect(res.scoreDelta).toBe(4);
    expect(res.board[0][0]?.countries.map((x) => x.id)).toEqual(['FRA', 'ESP']);
    expect(res.board[0][1]).toBeNull();
  });

  it('allows each tile to merge at most once per move', () => {
    // USA borders CAN, CAN-USA would border MEX if not blocked, wait:
    // Actually USA borders both CAN and MEX; test FRA + ESP + PRT sliding left:
    // FRA borders ESP, ESP borders PRT. Sliding left: FRA+ESP merge into [FRA,ESP],
    // and PRT MUST NOT merge with [FRA,ESP] in the same move.
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][1] = t('t2', ['ESP']);
    board[0][2] = t('t3', ['PRT']);

    const res = slideBoard(board, 'left', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(res.moved).toBe(true);
    expect(res.scoreDelta).toBe(4);
    expect(res.board[0][0]?.countries.map((x) => x.id)).toEqual(['FRA', 'ESP']);
    expect(res.board[0][1]?.countries.map((x) => x.id)).toEqual(['PRT']);
    expect(res.board[0][2]).toBeNull();
  });

  it('merges two independent pairs in the same row', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][1] = t('t2', ['ESP']);
    board[0][2] = t('t3', ['DEU']);
    board[0][3] = t('t4', ['POL']);

    const res = slideBoard(board, 'left', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(res.moved).toBe(true);
    expect(res.scoreDelta).toBe(8);
    expect(res.board[0][0]?.countries.map((x) => x.id)).toEqual(['FRA', 'ESP']);
    expect(res.board[0][1]?.countries.map((x) => x.id)).toEqual(['DEU', 'POL']);
    expect(res.board[0][2]).toBeNull();
  });

  it('blocks incompatible tiles next to each other and reports no move when flush', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][1] = t('t2', ['GBR']);

    const res = slideBoard(board, 'left', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(res.moved).toBe(false);
    expect(res.scoreDelta).toBe(0);

    const rightRes = slideBoard(board, 'right', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(rightRes.moved).toBe(true);
    expect(rightRes.board[0][2]?.countries.map((x) => x.id)).toEqual(['FRA']);
    expect(rightRes.board[0][3]?.countries.map((x) => x.id)).toEqual(['GBR']);
  });

  it('supports vertical up and down slides accurately', () => {
    const board = createEmptyBoard();
    board[0][1] = t('t1', ['GBR']);
    board[3][1] = t('t2', ['IRL']);

    const downRes = slideBoard(board, 'down', 'land_border', DEFAULT_RULE_SETTINGS, true, 10);
    expect(downRes.moved).toBe(true);
    expect(downRes.board[3][1]?.countries.map((x) => x.id)).toEqual(['IRL', 'GBR']);
    expect(downRes.board[0][1]).toBeNull();
  });

  it('never spawns duplicate countries already used in the game', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA', 'ESP']);
    const state = makeTestState(board, {
      poolCountryIds: ['FRA', 'ESP', 'PRT'],
      usedCountryIds: ['FRA', 'ESP'],
    });

    const spawned = spawnTileOnState(state);
    expect(spawned.usedCountryIds).toEqual(['FRA', 'ESP', 'PRT']);
    const spawnedTile = getBoardTiles(spawned.board).find(
      (tile) => tile.uid === spawned.lastSpawnedTileUid
    );
    expect(spawnedTile?.countries[0].id).toBe('PRT');

    // Pool is now exhausted; further spawns do not duplicate countries
    const exhausted = spawnTileOnState(spawned);
    expect(exhausted.lastSpawnedTileUid).toBeNull();
  });

  it('detects game over when board is full and no adjacent tiles can merge', () => {
    const board = createEmptyBoard();
    // Alternating non-bordering islands/countries across 4x4 grid
    const a = ['GBR', 'JPN']; // Use countries from dataset that don't border each other
    void a;
    // Let's use actual dataset countries with zero mutual borders:
    // GBR (borders IRL only), PRT (borders ESP only), DNK (borders DEU only), NOR (borders FIN/SWE/RUS)
    const ids = [
      'GBR', 'PRT', 'DNK', 'VAT',
      'PRT', 'GBR', 'VAT', 'DNK',
      'DNK', 'VAT', 'GBR', 'PRT',
      'VAT', 'DNK', 'PRT', 'GBR',
    ];
    let idx = 0;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        board[r][col] = t(`cell-${r}-${col}`, [ids[idx++]]);
      }
    }

    expect(
      canAnyMove({
        board,
        ruleId: 'land_border',
        ruleSettings: DEFAULT_RULE_SETTINGS,
        strictRule: true,
      })
    ).toBe(false);

    // Making one adjacent pair compatible allows a move
    board[0][1] = t('cell-0-1', ['IRL']);
    expect(
      canAnyMove({
        board,
        ruleId: 'land_border',
        ruleSettings: DEFAULT_RULE_SETTINGS,
        strictRule: true,
      })
    ).toBe(true);
  });

  it('supports undo up to the configured undo limit', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][3] = t('t2', ['ESP']);

    let state = makeTestState(board, {undoLimit: 3, undosUsed: 2});
    expect(canUndo(state)).toBe(false);

    state = moveGame(state, 'left');
    expect(state.score).toBe(4);
    expect(canUndo(state)).toBe(true);

    state = undoGame(state);
    expect(state.score).toBe(0);
    expect(state.undosUsed).toBe(3);
    expect(canUndo(state)).toBe(false);
  });

  it('triggers win state when a tile reaches the win goal', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA', 'ESP', 'PRT', 'AND']);
    board[0][1] = t('t2', ['DEU', 'BEL', 'NLD', 'LUX']);

    const state = makeTestState(board, {winGoal: 8});
    const next = moveGame(state, 'left');
    expect(next.hasWon).toBe(true);
    expect(next.score).toBe(64);
  });

  it('computes connected components for land_border correctly', () => {
    const sample = ['GBR', 'IRL', 'FRA', 'ESP', 'PRT'].map(c);
    const comps = getConnectedComponents(sample, 'land_border', DEFAULT_RULE_SETTINGS);
    expect(comps).toHaveLength(2);
    expect(comps[0]).toHaveLength(3); // FRA, ESP, PRT
    expect(comps[1]).toHaveLength(2); // GBR, IRL
  });

  it('allows incompatible merges in relaxed mode at 25% score and full score for valid merges', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA']);
    board[0][1] = t('t2', ['GBR']); // Does not border FRA -> relaxed: 25% of 4 = 1

    const relaxedInvalid = slideBoard(
      board,
      'left',
      'land_border',
      DEFAULT_RULE_SETTINGS,
      false,
      10
    );
    expect(relaxedInvalid.moved).toBe(true);
    expect(relaxedInvalid.scoreDelta).toBe(1);
    expect(relaxedInvalid.board[0][0]?.countries.map((x) => x.id)).toEqual([
      'FRA',
      'GBR',
    ]);

    const boardValid = createEmptyBoard();
    boardValid[0][0] = t('t3', ['FRA']);
    boardValid[0][1] = t('t4', ['ESP']); // Valid border -> 100% of 4 = 4
    const relaxedValid = slideBoard(
      boardValid,
      'left',
      'land_border',
      DEFAULT_RULE_SETTINGS,
      false,
      10
    );
    expect(relaxedValid.scoreDelta).toBe(4);
  });

  it('absorbs Sea wildcard tile with +5 points without adding countries and caps at 1 wildcard', () => {
    const board = createEmptyBoard();
    board[0][0] = t('t1', ['FRA', 'ESP']);
    board[0][1] = {uid: 'wild-1', countries: [], isWildcard: true};

    const res = slideBoard(
      board,
      'left',
      'land_border',
      DEFAULT_RULE_SETTINGS,
      true,
      10
    );
    expect(res.moved).toBe(true);
    expect(res.scoreDelta).toBe(5);
    expect(res.board[0][0]?.isWildcard).toBeFalsy();
    expect(res.board[0][0]?.countries.map((x) => x.id)).toEqual(['FRA', 'ESP']);

    // Ensure at most one wildcard can exist on board when spawning
    const fullWildcardCheck = createEmptyBoard();
    fullWildcardCheck[0][0] = {uid: 'wild-existing', countries: [], isWildcard: true};
    let state = makeTestState(fullWildcardCheck, {wildcardEnabled: true});
    for (let i = 0; i < 10; i++) {
      state = spawnTileOnState(state);
      const wildcards = getBoardTiles(state.board).filter((x) => x.isWildcard);
      expect(wildcards).toHaveLength(1);
    }
  });
});
