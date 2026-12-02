import {useCallback, useEffect, useState} from 'react';
import {ConfirmDialog} from './components/ConfirmDialog';
import {GameBoard} from './components/GameBoard';
import {SettingsIcon, UndoIcon} from './components/Icons';
import {SettingsSheet} from './components/SettingsSheet';
import {type GameSetupConfig, StartScreen} from './components/StartScreen';
import {TileDetailModal} from './components/TileDetailModal';
import {
  CONTINENTS,
  RULES,
  getModeBestScoreStorageKey,
} from './data';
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
import {
  MODES,
  createValidatedPuzzle,
  isOutOfLives,
} from './modes';
import {CHAIN_MODE, type ChainPuzzle} from './modes/chain';
import {
  DEFAULT_GROW_GOAL,
  GROW_MODE,
  type GrowPuzzle,
} from './modes/grow';
import {LOCATE_MODE, type LocatePuzzle} from './modes/locate';
import {
  NEIGHBORS_MODE,
  type NeighborsPuzzle,
} from './modes/neighbors';
import {
  ODD_ONE_OUT_MODE,
  type OddOneOutPuzzle,
} from './modes/odd_one_out';
import {PAIRS_MODE, type PairsPuzzle} from './modes/pairs';
import {DEFAULT_RULE_SETTINGS} from './rules';
import type {GameState, MoveDirection, Tile, UserSettings} from './types/game';
import {ChainView} from './ui/modes/chain/ChainView';
import {GrowView} from './ui/modes/grow/GrowView';
import {LocateView} from './ui/modes/locate/LocateView';
import {NeighborsView} from './ui/modes/neighbors/NeighborsView';
import {OddOneOutView} from './ui/modes/odd_one_out/OddOneOutView';
import {PairsView} from './ui/modes/pairs/PairsView';

const SETUP_STORAGE_KEY = 'borderline:setup:v1';
const SETTINGS_STORAGE_KEY = 'borderline:settings:v1';

const DEFAULT_SETUP: GameSetupConfig = {
  modeId: 'merge',
  selectedContinents: CONTINENTS.filter((c) => c !== 'Oceania'),
  ruleId: 'land_border',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  winGoal: 12,
  undoLimit: 3,
  growGoal: DEFAULT_GROW_GOAL,
};

const DEFAULT_SETTINGS: UserSettings = {
  hints: 'on-hold',
  strictRule: true,
  wildcardEnabled: false,
  smartSpawn: true,
  haptics: true,
  reducedMotion: false,
  theme: 'system',
  mistakesAllowed: 3,
  modeHints: 'limited',
  chainFreeUndo: true,
  neighborsShowCount: false,
  pairsCardFace: 'name',
  difficulty: 'medium',
};

function readSavedSetup(): GameSetupConfig {
  try {
    const raw = localStorage.getItem(SETUP_STORAGE_KEY);
    if (!raw) return DEFAULT_SETUP;
    const parsed = JSON.parse(raw) as Partial<GameSetupConfig>;
    return {
      modeId:
        parsed.modeId && MODES.some((m) => m.id === parsed.modeId)
          ? parsed.modeId
          : DEFAULT_SETUP.modeId,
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
      growGoal:
        parsed.growGoal === 6 || parsed.growGoal === 8 || parsed.growGoal === 12
          ? parsed.growGoal
          : DEFAULT_SETUP.growGoal,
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
  const [chainPuzzle, setChainPuzzle] = useState<ChainPuzzle | null>(null);
  const [oddOneOutPuzzle, setOddOneOutPuzzle] =
    useState<OddOneOutPuzzle | null>(null);
  const [neighborsPuzzle, setNeighborsPuzzle] =
    useState<NeighborsPuzzle | null>(null);
  const [growPuzzle, setGrowPuzzle] = useState<GrowPuzzle | null>(null);
  const [locatePuzzle, setLocatePuzzle] = useState<LocatePuzzle | null>(null);
  const [pairsPuzzle, setPairsPuzzle] = useState<PairsPuzzle | null>(null);
  const [modeIsNewBest, setModeIsNewBest] = useState(false);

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

  const activeRuleId =
    setupConfig.modeId === 'chain' && chainPuzzle
      ? chainPuzzle.ruleId
      : setupConfig.modeId === 'odd_one_out' && oddOneOutPuzzle
        ? oddOneOutPuzzle.ruleId
        : setupConfig.modeId === 'neighbors' && neighborsPuzzle
          ? neighborsPuzzle.ruleId
          : setupConfig.modeId === 'grow' && growPuzzle
            ? growPuzzle.ruleId
            : setupConfig.modeId === 'locate' && locatePuzzle
              ? locatePuzzle.ruleId
              : setupConfig.modeId === 'pairs' && pairsPuzzle
                ? pairsPuzzle.ruleId
                : game
                  ? game.ruleId
                  : setupConfig.ruleId;

  const activeContinents =
    setupConfig.modeId === 'chain' && chainPuzzle
      ? chainPuzzle.selectedContinents
      : setupConfig.modeId === 'odd_one_out' && oddOneOutPuzzle
        ? oddOneOutPuzzle.selectedContinents
        : setupConfig.modeId === 'neighbors' && neighborsPuzzle
          ? neighborsPuzzle.selectedContinents
          : setupConfig.modeId === 'grow' && growPuzzle
            ? growPuzzle.selectedContinents
            : setupConfig.modeId === 'locate' && locatePuzzle
              ? locatePuzzle.selectedContinents
              : setupConfig.modeId === 'pairs' && pairsPuzzle
                ? pairsPuzzle.selectedContinents
                : game
                  ? game.selectedContinents
                  : setupConfig.selectedContinents;

  const bestKey = getModeBestScoreStorageKey(
    setupConfig.modeId,
    activeRuleId,
    activeContinents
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

  useEffect(() => {
    if (
      chainPuzzle &&
      chainPuzzle.status === 'won' &&
      chainPuzzle.score > bestScore
    ) {
      setBestScore(chainPuzzle.score);
      writeBestScore(bestKey, chainPuzzle.score);
      setModeIsNewBest(true);
    }
  }, [chainPuzzle, bestScore, bestKey]);

  useEffect(() => {
    if (
      oddOneOutPuzzle &&
      oddOneOutPuzzle.status !== 'playing' &&
      oddOneOutPuzzle.score > bestScore
    ) {
      setBestScore(oddOneOutPuzzle.score);
      writeBestScore(bestKey, oddOneOutPuzzle.score);
      setModeIsNewBest(true);
    }
  }, [oddOneOutPuzzle, bestScore, bestKey]);

  useEffect(() => {
    if (
      neighborsPuzzle &&
      neighborsPuzzle.status !== 'playing' &&
      neighborsPuzzle.score > bestScore
    ) {
      setBestScore(neighborsPuzzle.score);
      writeBestScore(bestKey, neighborsPuzzle.score);
      setModeIsNewBest(true);
    }
  }, [neighborsPuzzle, bestScore, bestKey]);

  useEffect(() => {
    if (
      growPuzzle &&
      growPuzzle.status !== 'playing' &&
      growPuzzle.score > bestScore
    ) {
      setBestScore(growPuzzle.score);
      writeBestScore(bestKey, growPuzzle.score);
      setModeIsNewBest(true);
    }
  }, [growPuzzle, bestScore, bestKey]);

  useEffect(() => {
    if (
      locatePuzzle &&
      locatePuzzle.status !== 'playing' &&
      locatePuzzle.score > bestScore
    ) {
      setBestScore(locatePuzzle.score);
      writeBestScore(bestKey, locatePuzzle.score);
      setModeIsNewBest(true);
    }
  }, [locatePuzzle, bestScore, bestKey]);

  useEffect(() => {
    if (
      pairsPuzzle &&
      pairsPuzzle.status !== 'playing' &&
      pairsPuzzle.score > bestScore
    ) {
      setBestScore(pairsPuzzle.score);
      writeBestScore(bestKey, pairsPuzzle.score);
      setModeIsNewBest(true);
    }
  }, [pairsPuzzle, bestScore, bestKey]);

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
    setChainPuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        freeUndoEnabled: next.chainFreeUndo,
        hintLimit: next.modeHints,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
      };
    });
    setOddOneOutPuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
      };
    });
    setNeighborsPuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        showCount: next.neighborsShowCount,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
      };
    });
    setGrowPuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
      };
    });
    setLocatePuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
      };
    });
    setPairsPuzzle((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
      return {
        ...prev,
        cardFace: next.pairsCardFace,
        mistakesAllowed: next.mistakesAllowed,
        status: out ? 'lost' : prev.status,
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
      setModeIsNewBest(false);

      if (config.modeId === 'chain') {
        const validated = createValidatedPuzzle(
          CHAIN_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            hintLimit: userSettings.modeHints,
            chainFreeUndo: userSettings.chainFreeUndo,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setOddOneOutPuzzle(null);
        setNeighborsPuzzle(null);
        setGrowPuzzle(null);
        setLocatePuzzle(null);
        setPairsPuzzle(null);
        setChainPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'odd_one_out') {
        const validated = createValidatedPuzzle(
          ODD_ONE_OUT_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setChainPuzzle(null);
        setNeighborsPuzzle(null);
        setGrowPuzzle(null);
        setLocatePuzzle(null);
        setPairsPuzzle(null);
        setOddOneOutPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'neighbors') {
        const validated = createValidatedPuzzle(
          NEIGHBORS_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            neighborsShowCount: userSettings.neighborsShowCount,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setChainPuzzle(null);
        setOddOneOutPuzzle(null);
        setGrowPuzzle(null);
        setLocatePuzzle(null);
        setPairsPuzzle(null);
        setNeighborsPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'grow') {
        const validated = createValidatedPuzzle(
          GROW_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            growGoal: config.growGoal ?? DEFAULT_GROW_GOAL,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setChainPuzzle(null);
        setOddOneOutPuzzle(null);
        setNeighborsPuzzle(null);
        setLocatePuzzle(null);
        setPairsPuzzle(null);
        setGrowPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'locate') {
        const validated = createValidatedPuzzle(
          LOCATE_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setChainPuzzle(null);
        setOddOneOutPuzzle(null);
        setNeighborsPuzzle(null);
        setGrowPuzzle(null);
        setPairsPuzzle(null);
        setLocatePuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'pairs') {
        const validated = createValidatedPuzzle(
          PAIRS_MODE,
          {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            pairsCardFace: userSettings.pairsCardFace,
            seed: customSeed,
          },
          customSeed
        );
        setGame(null);
        setChainPuzzle(null);
        setOddOneOutPuzzle(null);
        setNeighborsPuzzle(null);
        setGrowPuzzle(null);
        setLocatePuzzle(null);
        setPairsPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      setChainPuzzle(null);
      setOddOneOutPuzzle(null);
      setNeighborsPuzzle(null);
      setGrowPuzzle(null);
      setLocatePuzzle(null);
      setPairsPuzzle(null);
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

  if (
    screen === 'start' ||
    (!game &&
      !chainPuzzle &&
      !oddOneOutPuzzle &&
      !neighborsPuzzle &&
      !growPuzzle &&
      !locatePuzzle &&
      !pairsPuzzle)
  ) {
    return (
      <>
        <StartScreen
          initialConfig={setupConfig}
          settings={userSettings}
          atlas={atlas}
          matchedCountryIds={atlas?.matchedCountryIds ?? null}
          atlasLoading={atlasLoading}
          atlasError={atlasError}
          onRetryAtlas={fetchAtlas}
          onOpenSettings={() => setSettingsOpen(true)}
          onChangeSettings={handleSettingsChange}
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

  if (setupConfig.modeId === 'chain' && chainPuzzle && atlas) {
    return (
      <>
        <ChainView
          puzzle={chainPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setChainPuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onInspectCountry={setSelectedTile}
          onRestart={() => {
            if (chainPuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (chainPuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <TileDetailModal
          tile={selectedTile}
          atlas={atlas}
          onClose={() => setSelectedTile(null)}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={chainPuzzle.seed}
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
          title="Start a new puzzle?"
          description="Your current chain and progress will be reset using the current rule and continents."
          primaryLabel="New puzzle"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this puzzle to change game mode, rules, or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (setupConfig.modeId === 'odd_one_out' && oddOneOutPuzzle && atlas) {
    return (
      <>
        <OddOneOutView
          puzzle={oddOneOutPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setOddOneOutPuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onRestart={() => {
            if (oddOneOutPuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (oddOneOutPuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={oddOneOutPuzzle.seed}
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
          description="Your current score and round streak will be reset using the current rule and continents."
          primaryLabel="New game"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this game to change mode, rules, or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (setupConfig.modeId === 'neighbors' && neighborsPuzzle && atlas) {
    return (
      <>
        <NeighborsView
          puzzle={neighborsPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setNeighborsPuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onInspectCountry={setSelectedTile}
          onRestart={() => {
            if (neighborsPuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (neighborsPuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <TileDetailModal
          tile={selectedTile}
          atlas={atlas}
          onClose={() => setSelectedTile(null)}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={neighborsPuzzle.seed}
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
          title="Start a new session?"
          description="Your current score and round progress will be reset."
          primaryLabel="New session"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this session to change mode, rules, or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (setupConfig.modeId === 'grow' && growPuzzle && atlas) {
    return (
      <>
        <GrowView
          puzzle={growPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setGrowPuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onInspectCountry={setSelectedTile}
          onRestart={() => {
            if (growPuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (growPuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <TileDetailModal
          tile={selectedTile}
          atlas={atlas}
          onClose={() => setSelectedTile(null)}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={growPuzzle.seed}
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
          title="Start a new puzzle?"
          description="Your current group and progress will be reset."
          primaryLabel="New puzzle"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this puzzle to change mode, rules, or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (setupConfig.modeId === 'locate' && locatePuzzle && atlas) {
    return (
      <>
        <LocateView
          puzzle={locatePuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setLocatePuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onRestart={() => {
            if (locatePuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (locatePuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={locatePuzzle.seed}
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
          title="Start a new session?"
          description="Your current score and round progress will be reset."
          primaryLabel="New session"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this session to change mode or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (setupConfig.modeId === 'pairs' && pairsPuzzle && atlas) {
    return (
      <>
        <PairsView
          puzzle={pairsPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          haptics={userSettings.haptics}
          onUpdatePuzzle={setPairsPuzzle}
          onOpenSettings={() => setSettingsOpen(true)}
          onRestart={() => {
            if (pairsPuzzle.status === 'playing') {
              setConfirmRestartOpen(true);
            } else {
              handleNewGame();
            }
          }}
          onChangeMode={() => {
            if (pairsPuzzle.status === 'playing') {
              setConfirmSetupOpen(true);
            } else {
              handleReturnToSetup();
            }
          }}
        />
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          seed={pairsPuzzle.seed}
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
          title="Start a new puzzle?"
          description="Your current card progress and score will be reset."
          primaryLabel="New puzzle"
          secondaryLabel="Cancel"
          onPrimary={handleNewGame}
          onSecondary={() => setConfirmRestartOpen(false)}
          onClose={() => setConfirmRestartOpen(false)}
        />
        <ConfirmDialog
          open={confirmSetupOpen}
          title="Return to setup?"
          description="Leave this puzzle to change mode or continents."
          primaryLabel="Change setup"
          secondaryLabel="Cancel"
          onPrimary={handleReturnToSetup}
          onSecondary={() => setConfirmSetupOpen(false)}
          onClose={() => setConfirmSetupOpen(false)}
        />
      </>
    );
  }

  if (!game) return null;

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
