import {useCallback, useEffect, useState} from 'react';
import {ConfirmDialog} from './components/ConfirmDialog';
import {GameBoard} from './components/GameBoard';
import {SettingsIcon, UndoIcon} from './components/Icons';
import {SettingsSheet} from './components/SettingsSheet';
import {type GameSetupConfig, StartScreen} from './components/StartScreen';
import {TileDetailModal} from './components/TileDetailModal';
import {CONTINENTS, RULES, getBestScoreStorageKey} from './data';
import {
  canAnyMove,
  canUndo,
  createInitialGameState,
  getBoardTiles,
  getRemainingUndos,
  moveGame,
  undoGame,
} from './game/engine';
import {type AtlasData, getCachedAtlas, loadWorldAtlas} from './maps/atlas';
import {DEFAULT_RULE_SETTINGS} from './rules';
import type {GameState, MoveDirection, Tile, UserSettings} from './types/game';

const SETUP_STORAGE_KEY = 'borderline:setup:v1';
const SETTINGS_STORAGE_KEY = 'borderline:settings:v1';

const DEFAULT_SETUP: GameSetupConfig = {
  selectedContinents: CONTINENTS.filter((c) => c !== 'Oceania'),
  ruleId: 'land_border',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  winGoal: 12,
  undoLimit: 3,
};

const DEFAULT_SETTINGS: UserSettings = {
  hints: 'on-hold',
  strictRule: true,
  wildcardEnabled: false,
  smartSpawn: true,
  haptics: true,
  reducedMotion: false,
  theme: 'system',
};

function readSavedSetup(): GameSetupConfig {
  try {
    const raw = localStorage.getItem(SETUP_STORAGE_KEY);
    if (!raw) return DEFAULT_SETUP;
    const parsed = JSON.parse(raw) as Partial<GameSetupConfig>;
    return {
      selectedContinents:
        Array.isArray(parsed.selectedContinents) &&
        parsed.selectedContinents.length > 0
          ? parsed.selectedContinents
          : DEFAULT_SETUP.selectedContinents,
      ruleId:
        parsed.ruleId && parsed.ruleId in RULES
          ? parsed.ruleId
          : DEFAULT_SETUP.ruleId,
      ruleSettings: {
        ...DEFAULT_RULE_SETTINGS,
        ...(parsed.ruleSettings ?? {}),
      },
      winGoal: parsed.winGoal ?? DEFAULT_SETUP.winGoal,
      undoLimit: parsed.undoLimit ?? DEFAULT_SETUP.undoLimit,
    };
  } catch {
    return DEFAULT_SETUP;
  }
}

function writeSavedSetup(config: GameSetupConfig): void {
  try {
    localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

function readSavedSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function writeSavedSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function readBestScore(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(key: string, score: number): void {
  try {
    localStorage.setItem(key, String(score));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [atlas, setAtlas] = useState<AtlasData | null>(() => getCachedAtlas());
  const [atlasLoading, setAtlasLoading] = useState<boolean>(
    () => !getCachedAtlas()
  );
  const [atlasError, setAtlasError] = useState<string | null>(null);

  const [setupConfig, setSetupConfig] = useState<GameSetupConfig>(() =>
    readSavedSetup()
  );
  const [userSettings, setUserSettings] = useState<UserSettings>(() =>
    readSavedSettings()
  );
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [screen, setScreen] = useState<'start' | 'playing'>('start');
  const [game, setGame] = useState<GameState | null>(null);

  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [confirmSetupOpen, setConfirmSetupOpen] = useState(false);

  // Sync theme and reduced motion onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const resolved =
        userSettings.theme === 'system'
          ? media.matches
            ? 'dark'
            : 'light'
          : userSettings.theme;
      root.setAttribute('data-theme', resolved);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [userSettings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (userSettings.reducedMotion) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }
  }, [userSettings.reducedMotion]);

  const fetchAtlas = useCallback(() => {
    setAtlasLoading(true);
    setAtlasError(null);
    loadWorldAtlas()
      .then((loaded) => {
        setAtlas(loaded);
        setAtlasLoading(false);
      })
      .catch((err: unknown) => {
        setAtlasError(
          err instanceof Error ? err.message : 'Failed to load world map'
        );
        setAtlasLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!atlas) {
      fetchAtlas();
    }
  }, [atlas, fetchAtlas]);

  const bestKey = game
    ? getBestScoreStorageKey(game.ruleId, game.selectedContinents)
    : getBestScoreStorageKey(
        setupConfig.ruleId,
        setupConfig.selectedContinents
      );

  const [bestScore, setBestScore] = useState<number>(() =>
    readBestScore(bestKey)
  );

  useEffect(() => {
    setBestScore(readBestScore(bestKey));
  }, [bestKey]);

  useEffect(() => {
    if (game && game.score > bestScore) {
      setBestScore(game.score);
      writeBestScore(bestKey, game.score);
    }
  }, [game, bestScore, bestKey]);

  const handleSettingsChange = useCallback((next: UserSettings) => {
    setUserSettings(next);
    writeSavedSettings(next);
    setGame((prev) => {
      if (!prev) return prev;
      const updated: GameState = {
        ...prev,
        smartSpawn: next.smartSpawn,
        strictRule: next.strictRule,
        wildcardEnabled: next.wildcardEnabled,
      };
      return {
        ...updated,
        isGameOver: !canAnyMove(updated),
      };
    });
  }, []);

  const startGameWithConfig = useCallback(
    (
      config: GameSetupConfig,
      excludedCountryIds: string[],
      customSeed?: string
    ) => {
      if (!atlas) return;
      writeSavedSetup(config);
      setSetupConfig(config);
      setExcludedIds(excludedCountryIds);

      const excludedSet = new Set(excludedCountryIds);
      const allowedCountryIds = atlas.matchedCountryIds.filter(
        (id) => !excludedSet.has(id)
      );

      setSelectedTile(null);
      setSettingsOpen(false);
      setConfirmRestartOpen(false);
      setConfirmSetupOpen(false);
      setGame(
        createInitialGameState({
          ruleId: config.ruleId,
          ruleSettings: config.ruleSettings,
          selectedContinents: config.selectedContinents,
          allowedCountryIds,
          winGoal: config.winGoal,
          undoLimit: config.undoLimit,
          seed: customSeed,
          smartSpawn: userSettings.smartSpawn,
          strictRule: userSettings.strictRule,
          wildcardEnabled: userSettings.wildcardEnabled,
        })
      );
      setScreen('playing');
    },
    [atlas, userSettings]
  );

  const handleMove = useCallback(
    (direction: MoveDirection) => {
      setGame((prev) => {
        if (!prev) return prev;
        if (prev.hasWon && !prev.keepPlaying) return prev;
        const next = moveGame(prev, direction);
        if (
          next !== prev &&
          next.lastMergedTileUids.length > 0 &&
          userSettings.haptics &&
          typeof navigator !== 'undefined' &&
          typeof navigator.vibrate === 'function'
        ) {
          navigator.vibrate(10);
        }
        return next;
      });
    },
    [userSettings.haptics]
  );

  const handleUndo = useCallback(() => {
    setSelectedTile(null);
    setGame((prev) => (prev ? undoGame(prev) : prev));
  }, []);

  const handleNewGame = useCallback(() => {
    startGameWithConfig(setupConfig, excludedIds);
  }, [startGameWithConfig, setupConfig, excludedIds]);

  const handleReturnToSetup = useCallback(() => {
    setSettingsOpen(false);
    setConfirmRestartOpen(false);
    setConfirmSetupOpen(false);
    setSelectedTile(null);
    setScreen('start');
  }, []);

  const handleKeepPlaying = useCallback(() => {
    setGame((prev) =>
      prev
        ? {
            ...prev,
            keepPlaying: true,
          }
        : prev
    );
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        screen !== 'playing' ||
        !atlas ||
        !game ||
        confirmRestartOpen ||
        confirmSetupOpen ||
        settingsOpen ||
        selectedTile
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      let dir: MoveDirection | null = null;
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          dir = 'up';
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          dir = 'down';
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          dir = 'left';
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          dir = 'right';
          break;
      }

      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    atlas,
    game,
    handleMove,
    confirmRestartOpen,
    confirmSetupOpen,
    settingsOpen,
    selectedTile,
  ]);

  if (screen === 'start' || !game) {
    return (
      <>
        <StartScreen
          initialConfig={setupConfig}
          atlas={atlas}
          matchedCountryIds={atlas?.matchedCountryIds ?? null}
          atlasLoading={atlasLoading}
          atlasError={atlasError}
          onRetryAtlas={fetchAtlas}
          onOpenSettings={() => setSettingsOpen(true)}
          onStart={startGameWithConfig}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      </>
    );
  }

  const undoAvailable = canUndo(game);
  const remainingUndos = getRemainingUndos(game);
  const largestGroup = getBoardTiles(game.board).reduce(
    (max, tile) => Math.max(max, tile.countries.length),
    0
  );
  const showWinDialog = game.hasWon && !game.keepPlaying;
  const showGameOverDialog = game.isGameOver && !showWinDialog;

  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center px-4 py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[480px] flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            Borderline
          </h1>

          <div className="flex items-center gap-2">
            <div
              className="px-3 py-1.5 border text-end"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div
                className="text-[11px] leading-none flex items-center justify-end gap-1.5"
                style={{color: 'var(--text-muted)'}}
              >
                {!userSettings.strictRule && <span>Relaxed ·</span>}
                <span>Score</span>
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {game.score}
              </div>
            </div>

            <div
              className="px-3 py-1.5 border text-end"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div
                className="text-[11px] leading-none"
                style={{color: 'var(--text-muted)'}}
              >
                Best
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {bestScore}
              </div>
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={!undoAvailable}
              aria-label={`Undo move (${remainingUndos} remaining)`}
              title={`Undo (${remainingUndos} left)`}
              className="min-w-[44px] min-h-[44px] px-2.5 border flex items-center justify-center gap-1.5 text-sm font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              <UndoIcon />
              <span className="tabular-nums text-xs">
                {remainingUndos === 'unlimited' ? '∞' : remainingUndos}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              className="min-w-[44px] min-h-[44px] border flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              <SettingsIcon />
            </button>
          </div>
        </header>

        <div
          className="flex items-center justify-between gap-2 text-xs px-0.5"
          style={{color: 'var(--text-muted)'}}
        >
          <span className="truncate">
            {RULES[game.ruleId].label} ·{' '}
            {game.winGoal === 'endless'
              ? 'Endless'
              : `Goal: ${game.winGoal}`}{' '}
            · <span className="tabular-nums">Largest: {largestGroup}</span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmRestartOpen(true)}
              className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--text)', outlineColor: 'var(--accent)'}}
            >
              Restart
            </button>
            <button
              type="button"
              onClick={() => setConfirmSetupOpen(true)}
              className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}
            >
              Setup
            </button>
          </div>
        </div>

        <GameBoard
          board={game.board}
          atlas={atlas}
          atlasLoading={atlasLoading}
          atlasError={atlasError}
          onRetryAtlas={fetchAtlas}
          lastMergedTileUids={game.lastMergedTileUids}
          lastSpawnedTileUid={game.lastSpawnedTileUid}
          hintMode={userSettings.hints}
          ruleId={game.ruleId}
          ruleSettings={game.ruleSettings}
          onMove={handleMove}
          onTileTap={setSelectedTile}
        />

        <p
          className="text-xs text-center"
          style={{color: 'var(--text-muted)'}}
        >
          Swipe or use arrow keys / WASD to merge. Tap any tile to inspect it.
        </p>
      </main>

      <TileDetailModal
        tile={selectedTile}
        atlas={atlas}
        onClose={() => setSelectedTile(null)}
      />

      <SettingsSheet
        open={settingsOpen}
        settings={userSettings}
        seed={game.seed}
        onChange={handleSettingsChange}
        onRestart={() => {
          setSettingsOpen(false);
          setConfirmRestartOpen(true);
        }}
        onChangeSetup={() => {
          setSettingsOpen(false);
          setConfirmSetupOpen(true);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <ConfirmDialog
        open={confirmRestartOpen}
        title="Start a new game?"
        description="Your current board and score will be reset using the current rule and continents."
        primaryLabel="New game"
        secondaryLabel="Cancel"
        onPrimary={handleNewGame}
        onSecondary={() => setConfirmRestartOpen(false)}
        onClose={() => setConfirmRestartOpen(false)}
      />

      <ConfirmDialog
        open={confirmSetupOpen}
        title="Return to setup?"
        description="Leave this board to change merge rules, continents, or goal."
        primaryLabel="Change setup"
        secondaryLabel="Cancel"
        onPrimary={handleReturnToSetup}
        onSecondary={() => setConfirmSetupOpen(false)}
        onClose={() => setConfirmSetupOpen(false)}
      />

      <ConfirmDialog
        open={showWinDialog}
        title={`Goal reached: ${game.winGoal} countries`}
        description={`You built a group of ${game.winGoal} countries. Keep playing for a higher score or start a new game.`}
        primaryLabel="Keep playing"
        secondaryLabel="New game"
        onPrimary={handleKeepPlaying}
        onSecondary={handleNewGame}
        onClose={handleKeepPlaying}
      />

      <ConfirmDialog
        open={showGameOverDialog}
        title="No moves left"
        description={`Final score: ${game.score}. No adjacent tiles can merge under ${RULES[game.ruleId].label}.`}
        primaryLabel="New game"
        secondaryLabel={undoAvailable ? 'Undo' : 'Change setup'}
        onPrimary={handleNewGame}
        onSecondary={undoAvailable ? handleUndo : handleReturnToSetup}
        onClose={handleNewGame}
      />
    </div>
  );
}
