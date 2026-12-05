import {useCallback, useEffect, useRef, useState} from 'react';
import {ConfirmDialog} from './components/ConfirmDialog';
import {queueCompletedRun} from './account/sync';
import {BrandHomeButton} from './brand/BrandMark';
import {CountryFlag} from './components/CountryFlag';
import {GameBoard} from './components/GameBoard';
import {HomeIcon, SettingsIcon, UndoIcon} from './components/Icons';
import {SettingsSheet} from './components/SettingsSheet';
import {type GameSetupConfig, StartScreen} from './components/StartScreen';
import {TileDetailModal} from './components/TileDetailModal';
import {applyMotionToRoot} from './motion';
import {
  CONTINENTS,
  RULES,
  getCountryDisplayName,
  getDailyBestScoreStorageKey,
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
  buildCountryFact,
  buildDailyModeConfig,
  createValidatedPuzzle,
  getModeById,
  getUtcDateKey,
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
import {normalizePairsFeatures, PAIRS_MODE, type PairsPuzzle} from './modes/pairs';
import {QUARTETS_MODE, createQuartetsDailyShare, type QuartetsPuzzle} from './modes/quartets';
import {
  type BorderlineStats,
  type DailyResult,
  buildDailyShareText,
  eraseAllUserData,
  readStats,
  saveStatsRun,
  writeDailyResult,
} from './modes/storage';
import {DEFAULT_RULE_SETTINGS} from './rules';
import type {
  Continent,
  GameState,
  MistakesLimit,
  ModeId,
  MoveDirection,
  RuleId,
  Tile,
  UserSettings,
} from './types/game';
import {StatsView} from './ui/StatsView';
import {ChainView} from './ui/modes/chain/ChainView';
import {GrowView} from './ui/modes/grow/GrowView';
import {LocateView} from './ui/modes/locate/LocateView';
import {NeighborsView} from './ui/modes/neighbors/NeighborsView';
import {OddOneOutView} from './ui/modes/odd_one_out/OddOneOutView';
import {PairsView} from './ui/modes/pairs/PairsView';
import {QuartetsView} from './ui/modes/quartets/QuartetsView';
import {ResultsScreen} from './ui/shared/ResultsScreen';

const SETUP_STORAGE_KEY = 'borderline:setup:v1';
const SETTINGS_STORAGE_KEY = 'borderline:settings:v1';
const SAVED_RUN_STORAGE_KEY = 'borderline:run:v1';

interface SavedRunSnapshot {
  version: 1;
  savedAt: number;
  modeId: ModeId;
  setupConfig: GameSetupConfig;
  excludedIds: string[];
  isDailyRun: boolean;
  activeRunId: number;
  game: GameState | null;
  chainPuzzle: ChainPuzzle | null;
  oddOneOutPuzzle: OddOneOutPuzzle | null;
  neighborsPuzzle: NeighborsPuzzle | null;
  growPuzzle: GrowPuzzle | null;
  locatePuzzle: LocatePuzzle | null;
  pairsPuzzle: PairsPuzzle | null;
  quartetsPuzzle: QuartetsPuzzle | null;
}

const DEFAULT_SETUP: GameSetupConfig = {
  modeId: 'merge',
  selectedContinents: [...CONTINENTS],
  ruleId: 'land_border',
  selectedRules: [
    'land_border',
    'language',
    'flag_colors',
    'capital_initial',
    'currency',
    'organization',
  ],
  ruleSettings: DEFAULT_RULE_SETTINGS,
  winGoal: 12,
  undoLimit: 3,
  growGoal: DEFAULT_GROW_GOAL,
  connectionLevel: 'land',
};

const DEFAULT_SETTINGS: UserSettings = {
  hints: 'on-hold',
  strictRule: true,
  wildcardEnabled: false,
  smartSpawn: true,
  haptics: true,
  animations: 'system',
  theme: 'system',
  mistakesAllowed: 3,
  modeHints: 'limited',
  chainFreeUndo: true,
  neighborsShowCount: false,
  pairsCardFeatures: ['map', 'name'],
  difficulty: 'medium',
};

function readSavedSetup(): GameSetupConfig {
  try {
    const raw = localStorage.getItem(SETUP_STORAGE_KEY);
    if (!raw) return DEFAULT_SETUP;
    const parsed = JSON.parse(raw) as Partial<GameSetupConfig> & {version?: number};
    return {
      modeId:
        parsed.modeId && MODES.some((m) => m.id === parsed.modeId)
          ? parsed.modeId
          : DEFAULT_SETUP.modeId,
      selectedContinents: (() => {
        if (!Array.isArray(parsed.selectedContinents)) {
          return DEFAULT_SETUP.selectedContinents;
        }
        const filtered = parsed.selectedContinents.filter(
          (c): c is Continent => CONTINENTS.includes(c)
        );
        if (filtered.length === 0) return DEFAULT_SETUP.selectedContinents;

        // v1 setups predate Australia as a separate continent. Preserve the
        // user's previous selections while adding the newly introduced region.
        if (parsed.version !== 2) {
          return [...new Set([...filtered, 'Australia' as Continent])];
        }
        return filtered;
      })(),
      ruleId:
        parsed.ruleId && parsed.ruleId in RULES
          ? parsed.ruleId
          : DEFAULT_SETUP.ruleId,
      selectedRules:
        Array.isArray(parsed.selectedRules) && parsed.selectedRules.length > 0
          ? parsed.selectedRules.filter((r): r is RuleId => r in RULES)
          : DEFAULT_SETUP.selectedRules,
      ruleSettings: {
        ...DEFAULT_RULE_SETTINGS,
        ...(parsed.ruleSettings ?? {}),
      },
      winGoal: parsed.winGoal ?? DEFAULT_SETUP.winGoal,
      undoLimit: parsed.undoLimit ?? DEFAULT_SETUP.undoLimit,
      growGoal:
        typeof parsed.growGoal === 'number' && parsed.growGoal >= 2
          ? parsed.growGoal
          : DEFAULT_SETUP.growGoal,
      connectionLevel: ['land', 'fixed', 'sea50', 'sea200'].includes(parsed.connectionLevel ?? '')
        ? parsed.connectionLevel as NonNullable<GameSetupConfig['connectionLevel']>
        : DEFAULT_SETUP.connectionLevel,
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
    const parsed = JSON.parse(raw) as Partial<UserSettings> & {
      reducedMotion?: boolean;
    };
    const animations =
      parsed.animations === 'system' ||
      parsed.animations === 'full' ||
      parsed.animations === 'reduced' ||
      parsed.animations === 'off'
        ? parsed.animations
        : parsed.reducedMotion === true
          ? 'reduced'
          : DEFAULT_SETTINGS.animations;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      animations,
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

function readSavedRun(): SavedRunSnapshot | null {
  try {
    const raw = localStorage.getItem(SAVED_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRunSnapshot>;
    if (
      parsed.version !== 1 ||
      !parsed.modeId ||
      !MODES.some((mode) => mode.id === parsed.modeId) ||
      !parsed.setupConfig ||
      !Array.isArray(parsed.excludedIds)
    ) {
      return null;
    }

    const active = parsed.modeId === 'merge'
      ? parsed.game && !parsed.game.isGameOver && !(parsed.game.hasWon && !parsed.game.keepPlaying)
      : parsed.modeId === 'chain'
        ? parsed.chainPuzzle?.status === 'playing'
        : parsed.modeId === 'odd_one_out'
          ? parsed.oddOneOutPuzzle?.status === 'playing'
          : parsed.modeId === 'neighbors'
            ? parsed.neighborsPuzzle?.status === 'playing'
            : parsed.modeId === 'grow'
              ? parsed.growPuzzle?.status === 'playing'
              : parsed.modeId === 'locate'
                ? parsed.locatePuzzle?.status === 'playing'
                : parsed.modeId === 'pairs'
                  ? parsed.pairsPuzzle?.status === 'playing'
                  : parsed.quartetsPuzzle?.status === 'playing';
    if (!active) {
      localStorage.removeItem(SAVED_RUN_STORAGE_KEY);
      return null;
    }
    return parsed as SavedRunSnapshot;
  } catch {
    return null;
  }
}

function writeSavedRun(run: SavedRunSnapshot): void {
  try {
    localStorage.setItem(SAVED_RUN_STORAGE_KEY, JSON.stringify(run));
  } catch {
    // Storage can be full or unavailable; the current game remains playable.
  }
}

function clearSavedRun(): void {
  try {
    localStorage.removeItem(SAVED_RUN_STORAGE_KEY);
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

  const [savedRun, setSavedRun] = useState<SavedRunSnapshot | null>(() =>
    readSavedRun()
  );
  const [setupConfig, setSetupConfig] = useState<GameSetupConfig>(() =>
    savedRun?.setupConfig ?? readSavedSetup()
  );
  const [activeModeId, setActiveModeId] = useState<ModeId>(
    () => savedRun?.modeId ?? setupConfig.modeId
  );
  const [previewModeId, setPreviewModeId] = useState<ModeId>(
    () => savedRun?.modeId ?? setupConfig.modeId
  );
  const [userSettings, setUserSettings] = useState<UserSettings>(() =>
    readSavedSettings()
  );
  const [excludedIds, setExcludedIds] = useState<string[]>(() => savedRun?.excludedIds ?? []);
  const [screen, setScreen] = useState<
    'start' | 'playing' | 'stats' | 'dailyResult'
  >('start');
  const [stats, setStats] = useState<BorderlineStats>(() => readStats());
  const [isDailyRun, setIsDailyRun] = useState(() => Boolean(savedRun?.isDailyRun));
  const [dailyShareText, setDailyShareText] = useState<string | undefined>(
    undefined
  );
  const [viewingDailyResult, setViewingDailyResult] =
    useState<DailyResult | null>(null);
  const [activeRunId, setActiveRunId] = useState(() => savedRun?.activeRunId ?? 0);
  const recordedRunIdsRef = useRef<Set<number>>(new Set());

  const [game, setGame] = useState<GameState | null>(() => savedRun?.game ?? null);
  const [chainPuzzle, setChainPuzzle] = useState<ChainPuzzle | null>(() => savedRun?.chainPuzzle ?? null);
  const [oddOneOutPuzzle, setOddOneOutPuzzle] = useState<OddOneOutPuzzle | null>(() => savedRun?.oddOneOutPuzzle ?? null);
  const [neighborsPuzzle, setNeighborsPuzzle] = useState<NeighborsPuzzle | null>(() => savedRun?.neighborsPuzzle ?? null);
  const [growPuzzle, setGrowPuzzle] = useState<GrowPuzzle | null>(() => savedRun?.growPuzzle ?? null);
  const [locatePuzzle, setLocatePuzzle] = useState<LocatePuzzle | null>(() => savedRun?.locatePuzzle ?? null);
  const [pairsPuzzle, setPairsPuzzle] = useState<PairsPuzzle | null>(() => savedRun?.pairsPuzzle ?? null);
  const [quartetsPuzzle, setQuartetsPuzzle] = useState<QuartetsPuzzle | null>(() => savedRun?.quartetsPuzzle ?? null);
  const [modeIsNewBest, setModeIsNewBest] = useState(false);

  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [confirmSetupOpen, setConfirmSetupOpen] = useState(false);

  // Keep the active puzzle resumable across refreshes and browser restarts.
  useEffect(() => {
    if (screen !== 'playing') return;

    const hasActiveRun = activeModeId === 'merge'
      ? Boolean(game && !game.isGameOver && !(game.hasWon && !game.keepPlaying))
      : activeModeId === 'chain'
        ? chainPuzzle?.status === 'playing'
        : activeModeId === 'odd_one_out'
          ? oddOneOutPuzzle?.status === 'playing'
          : activeModeId === 'neighbors'
            ? neighborsPuzzle?.status === 'playing'
            : activeModeId === 'grow'
              ? growPuzzle?.status === 'playing'
              : activeModeId === 'locate'
                ? locatePuzzle?.status === 'playing'
                : activeModeId === 'pairs'
                  ? pairsPuzzle?.status === 'playing'
                  : quartetsPuzzle?.status === 'playing';

    if (!hasActiveRun) {
      clearSavedRun();
      setSavedRun(null);
      return;
    }

    const snapshot: SavedRunSnapshot = {
      version: 1,
      savedAt: Date.now(),
      modeId: activeModeId,
      setupConfig,
      excludedIds,
      isDailyRun,
      activeRunId,
      game,
      chainPuzzle,
      oddOneOutPuzzle,
      neighborsPuzzle,
      growPuzzle,
      locatePuzzle,
      pairsPuzzle,
      quartetsPuzzle,
    };
    writeSavedRun(snapshot);
    setSavedRun(snapshot);
  }, [screen, activeModeId, setupConfig, excludedIds, isDailyRun, activeRunId, game, chainPuzzle, oddOneOutPuzzle, neighborsPuzzle, growPuzzle, locatePuzzle, pairsPuzzle, quartetsPuzzle]);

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
    const modeTitle = MODES.find((mode) => mode.id === activeModeId)?.title;
    const title = screen === 'start'
      ? 'Borderline'
      : screen === 'stats'
        ? 'Borderline — Statistics'
        : screen === 'dailyResult'
          ? 'Borderline — Daily summary'
          : `Borderline — ${modeTitle ?? 'Game'}`;
    document.title = title;
  }, [screen, activeModeId]);

  useEffect(() => {
    const applyMotion = () => {
      applyMotionToRoot(userSettings.animations);
    };
    applyMotion();
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    media?.addEventListener('change', applyMotion);
    return () => media?.removeEventListener('change', applyMotion);
  }, [userSettings.animations]);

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

  const activeRuleOrRules: RuleId | readonly RuleId[] | 'none' =
    activeModeId === 'chain'
      ? chainPuzzle
        ? chainPuzzle.ruleId
        : 'land_border'
      : activeModeId === 'odd_one_out'
        ? oddOneOutPuzzle
          ? oddOneOutPuzzle.selectedRules
          : (setupConfig.selectedRules ?? [])
        : activeModeId === 'neighbors'
          ? neighborsPuzzle
            ? neighborsPuzzle.ruleId
            : 'land_border'
          : activeModeId === 'grow'
            ? growPuzzle
              ? growPuzzle.ruleId
              : setupConfig.ruleId
            : activeModeId === 'locate' || activeModeId === 'pairs' || activeModeId === 'quartets'
              ? 'none'
              : game
                ? game.ruleId
                : setupConfig.ruleId;

  const activeContinents =
    activeModeId === 'quartets'
      ? CONTINENTS
      : activeModeId === 'chain' && chainPuzzle
      ? chainPuzzle.selectedContinents
      : activeModeId === 'odd_one_out' && oddOneOutPuzzle
        ? oddOneOutPuzzle.selectedContinents
        : activeModeId === 'neighbors' && neighborsPuzzle
          ? neighborsPuzzle.selectedContinents
          : activeModeId === 'grow' && growPuzzle
            ? growPuzzle.selectedContinents
            : activeModeId === 'locate' && locatePuzzle
              ? locatePuzzle.selectedContinents
              : activeModeId === 'pairs' && pairsPuzzle
                ? pairsPuzzle.selectedContinents
                : game
                  ? game.selectedContinents
                  : setupConfig.selectedContinents;

  const bestKey = isDailyRun
    ? getDailyBestScoreStorageKey(activeModeId)
    : getModeBestScoreStorageKey(
        activeModeId,
        activeRuleOrRules,
        activeContinents,
        activeModeId === 'chain' || activeModeId === 'neighbors' ||
        ((activeModeId === 'merge' || activeModeId === 'grow') && activeRuleOrRules === 'land_border')
          ? (game?.ruleSettings.connectionLevel ?? chainPuzzle?.ruleSettings.connectionLevel ?? neighborsPuzzle?.ruleSettings.connectionLevel ?? growPuzzle?.ruleSettings.connectionLevel ?? setupConfig.connectionLevel ?? 'land')
          : undefined
      );

  const [bestScore, setBestScore] = useState<number>(() =>
    readBestScore(bestKey)
  );

  useEffect(() => {
    setBestScore(readBestScore(bestKey));
  }, [bestKey]);

  const recordCompletedRun = useCallback(
    (params: {
      runId: number;
      modeId: ModeId;
      ruleId: RuleId | null;
      won: boolean;
      score: number;
      mistakesUsed: number;
      mistakesAllowed: MistakesLimit;
      correctActions: number;
      totalActions: number;
      didYouKnow: string;
      detailLine?: string;
      shareText?: string;
    }) => {
      if (recordedRunIdsRef.current.has(params.runId)) return;
      recordedRunIdsRef.current.add(params.runId);

      const nextStats = saveStatsRun({
        modeId: params.modeId,
        ruleId: params.ruleId,
        won: params.won,
        score: params.score,
        mistakesUsed: params.mistakesUsed,
        correctActions: params.correctActions,
        totalActions: params.totalActions,
      });
      setStats(nextStats);
      queueCompletedRun({
        modeId: params.modeId,
        ruleId: params.ruleId,
        won: params.won,
        score: params.score,
        mistakesUsed: params.mistakesUsed,
        correctActions: params.correctActions,
        totalActions: params.totalActions,
      });

      if (isDailyRun && getModeById(params.modeId)?.capabilities.daily) {
        const modeDef = getModeById(params.modeId);
        const entry: DailyResult = {
          dateKey: getUtcDateKey(),
          modeId: params.modeId,
          modeTitle: modeDef?.title ?? params.modeId,
          ruleLabel: params.ruleId ? RULES[params.ruleId].label : undefined,
          result: params.won ? 'won' : 'lost',
          score: params.score,
          mistakesUsed: params.mistakesUsed,
          mistakesAllowed: params.mistakesAllowed,
          didYouKnow: params.didYouKnow,
          detailLine: params.detailLine,
          shareText: params.shareText,
          completedAt: Date.now(),
        };
        writeDailyResult(entry);
        setDailyShareText(buildDailyShareText(entry));
      }
    },
    [isDailyRun]
  );

  useEffect(() => {
    if (game && game.score > bestScore) {
      setBestScore(game.score);
      writeBestScore(bestKey, game.score);
    }
  }, [game, bestScore, bestKey]);

  useEffect(() => {
    if (!game) return;
    const finished = (game.hasWon && !game.keepPlaying) || game.isGameOver;
    if (!finished) return;
    const tiles = getBoardTiles(game.board).filter((t) => !t.isWildcard);
    const largest = tiles.reduce<(typeof tiles)[number] | null>(
      (best, tile) =>
        !best || tile.countries.length > best.countries.length ? tile : best,
      null
    );
    const sampleId = largest?.countries[0]?.id;
    const didYouKnow = sampleId
      ? buildCountryFact(sampleId)
      : 'Borderline includes countries from six continents.';
    const largestCount = largest?.countries.length ?? 0;

    recordCompletedRun({
      runId: activeRunId,
      modeId: 'merge',
      ruleId: game.ruleId,
      won: game.hasWon,
      score: game.score,
      mistakesUsed: 0,
      mistakesAllowed: userSettings.mistakesAllowed,
      correctActions: game.hasWon ? 1 : 0,
      totalActions: 1,
      didYouKnow,
      detailLine: `Largest ${largestCount}`,
    });
  }, [game, activeRunId, userSettings.mistakesAllowed, recordCompletedRun]);

  useEffect(() => {
    if (!chainPuzzle) return;
    if (chainPuzzle.status === 'won' && chainPuzzle.score > bestScore) {
      setBestScore(chainPuzzle.score);
      writeBestScore(bestKey, chainPuzzle.score);
      setModeIsNewBest(true);
    }
    if (chainPuzzle.status !== 'playing') {
      const stepsTaken = Math.max(0, chainPuzzle.chain.length - 1);
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'chain',
        ruleId: chainPuzzle.ruleId,
        won: chainPuzzle.status === 'won',
        score: chainPuzzle.score,
        mistakesUsed: chainPuzzle.mistakesUsed,
        mistakesAllowed: chainPuzzle.mistakesAllowed,
        correctActions: stepsTaken,
        totalActions: stepsTaken + chainPuzzle.mistakesUsed,
        didYouKnow: chainPuzzle.didYouKnow ?? '',
        detailLine:
          chainPuzzle.status === 'won'
            ? `${stepsTaken} steps (shortest ${chainPuzzle.shortestSteps})`
            : undefined,
      });
    }
  }, [chainPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!oddOneOutPuzzle) return;
    if (
      oddOneOutPuzzle.status !== 'playing' &&
      oddOneOutPuzzle.score > bestScore
    ) {
      setBestScore(oddOneOutPuzzle.score);
      writeBestScore(bestKey, oddOneOutPuzzle.score);
      setModeIsNewBest(true);
    }
    if (oddOneOutPuzzle.status !== 'playing') {
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'odd_one_out',
        ruleId:
          oddOneOutPuzzle.selectedRules.length === 1
            ? oddOneOutPuzzle.selectedRules[0]
            : null,
        won: oddOneOutPuzzle.status === 'won',
        score: oddOneOutPuzzle.score,
        mistakesUsed: oddOneOutPuzzle.mistakesUsed,
        mistakesAllowed: oddOneOutPuzzle.mistakesAllowed,
        correctActions: oddOneOutPuzzle.roundsCompleted,
        totalActions:
          oddOneOutPuzzle.roundsCompleted + oddOneOutPuzzle.mistakesUsed,
        didYouKnow: oddOneOutPuzzle.didYouKnow ?? '',
        detailLine: `${oddOneOutPuzzle.roundsCompleted} rounds`,
      });
    }
  }, [oddOneOutPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!neighborsPuzzle) return;
    if (neighborsPuzzle.status !== 'playing' && neighborsPuzzle.score > bestScore) {
      setBestScore(neighborsPuzzle.score);
      writeBestScore(bestKey, neighborsPuzzle.score);
      setModeIsNewBest(true);
    }
    if (neighborsPuzzle.status !== 'playing') {
      const correctChips = Math.max(
        0,
        Math.round(
          (neighborsPuzzle.score - neighborsPuzzle.perfectRounds * 25) / 10
        )
      );
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'neighbors',
        ruleId: neighborsPuzzle.ruleId,
        won: neighborsPuzzle.status === 'won',
        score: neighborsPuzzle.score,
        mistakesUsed: neighborsPuzzle.mistakesUsed,
        mistakesAllowed: neighborsPuzzle.mistakesAllowed,
        correctActions: correctChips,
        totalActions: correctChips + neighborsPuzzle.mistakesUsed,
        didYouKnow: neighborsPuzzle.didYouKnow ?? '',
        detailLine: `${neighborsPuzzle.roundsCompleted}/${neighborsPuzzle.totalRounds} rounds`,
      });
    }
  }, [neighborsPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!growPuzzle) return;
    if (growPuzzle.status !== 'playing' && growPuzzle.score > bestScore) {
      setBestScore(growPuzzle.score);
      writeBestScore(bestKey, growPuzzle.score);
      setModeIsNewBest(true);
    }
    if (growPuzzle.status !== 'playing') {
      const addedCount = Math.max(0, growPuzzle.group.length - 1);
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'grow',
        ruleId: growPuzzle.ruleId,
        won: growPuzzle.status === 'won',
        score: growPuzzle.score,
        mistakesUsed: growPuzzle.mistakesUsed,
        mistakesAllowed: growPuzzle.mistakesAllowed,
        correctActions: addedCount,
        totalActions: addedCount + growPuzzle.mistakesUsed,
        didYouKnow: growPuzzle.didYouKnow ?? '',
        detailLine: `${growPuzzle.group.length}/${growPuzzle.goalSize} countries`,
      });
    }
  }, [growPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!locatePuzzle) return;
    if (locatePuzzle.status !== 'playing' && locatePuzzle.score > bestScore) {
      setBestScore(locatePuzzle.score);
      writeBestScore(bestKey, locatePuzzle.score);
      setModeIsNewBest(true);
    }
    if (locatePuzzle.status !== 'playing') {
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'locate',
        ruleId: null,
        won: locatePuzzle.status === 'won',
        score: locatePuzzle.score,
        mistakesUsed: locatePuzzle.mistakesUsed,
        mistakesAllowed: locatePuzzle.mistakesAllowed,
        correctActions: locatePuzzle.roundsCompleted,
        totalActions:
          locatePuzzle.roundsCompleted + locatePuzzle.mistakesUsed,
        didYouKnow: locatePuzzle.didYouKnow ?? '',
        detailLine: `${locatePuzzle.roundsCompleted}/${locatePuzzle.totalRounds} rounds`,
      });
    }
  }, [locatePuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!quartetsPuzzle) return;
    if (quartetsPuzzle.status !== 'playing' && quartetsPuzzle.score > bestScore) {
      setBestScore(quartetsPuzzle.score);
      writeBestScore(bestKey, quartetsPuzzle.score);
      setModeIsNewBest(true);
    }
    if (quartetsPuzzle.status !== 'playing') {
      const solved = quartetsPuzzle.solvedGroupIds.length;
      recordCompletedRun({
        runId: activeRunId, modeId: 'quartets', ruleId: null,
        won: quartetsPuzzle.status === 'won', score: quartetsPuzzle.score,
        mistakesUsed: quartetsPuzzle.mistakesUsed, mistakesAllowed: quartetsPuzzle.mistakesAllowed,
        correctActions: solved, totalActions: quartetsPuzzle.attempts,
        didYouKnow: 'You found connections between countries from around the world.',
        detailLine: `${solved}/4 groups`,
        shareText: isDailyRun ? createQuartetsDailyShare(quartetsPuzzle) : undefined,
      });
    }
  }, [quartetsPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  useEffect(() => {
    if (!pairsPuzzle) return;
    if (pairsPuzzle.status !== 'playing' && pairsPuzzle.score > bestScore) {
      setBestScore(pairsPuzzle.score);
      writeBestScore(bestKey, pairsPuzzle.score);
      setModeIsNewBest(true);
    }
    if (pairsPuzzle.status !== 'playing') {
      const matched = pairsPuzzle.matchedCountryIds.length;
      recordCompletedRun({
        runId: activeRunId,
        modeId: 'pairs',
        ruleId: null,
        won: pairsPuzzle.status === 'won',
        score: pairsPuzzle.score,
        mistakesUsed: pairsPuzzle.mistakesUsed,
        mistakesAllowed: pairsPuzzle.mistakesAllowed,
        correctActions: matched,
        totalActions: Math.max(matched, pairsPuzzle.attempts),
        didYouKnow: pairsPuzzle.didYouKnow ?? '',
        detailLine: `${matched}/6 pairs`,
      });
    }
  }, [pairsPuzzle, bestScore, bestKey, activeRunId, recordCompletedRun]);

  const handleSettingsChange = useCallback(
    (next: UserSettings) => {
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
      if (isDailyRun) return;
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
          hintLimit: next.modeHints,
          mistakesAllowed: next.mistakesAllowed,
          status: out ? 'lost' : prev.status,
        };
      });
      setLocatePuzzle((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
        return {
          ...prev,
          hintLimit: next.modeHints,
          mistakesAllowed: next.mistakesAllowed,
          status: out ? 'lost' : prev.status,
        };
      });
      setPairsPuzzle((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        if (next.pairsCardFeatures.length !== 2) return prev;
        const cardFeatures = normalizePairsFeatures(next.pairsCardFeatures);
        return {...prev, cardFeatures, cards: prev.cards.map((card) => ({...card, feature: card.kind === 'first' ? cardFeatures[0] : cardFeatures[1]})), flippedCardIds: [], pendingMismatch: false, lastMismatchCardIds: []};
      });
      setQuartetsPuzzle((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const out = isOutOfLives(prev.mistakesUsed, next.mistakesAllowed);
        return {...prev, mistakesAllowed: next.mistakesAllowed, status: out ? 'lost' : prev.status};
      });
    },
    [isDailyRun]
  );

  const startGameWithConfig = useCallback(
    (
      config: GameSetupConfig,
      excludedCountryIds: string[],
      customSeed?: string,
      isDaily = false
    ) => {
      if (!atlas) return;
      const modeDef = getModeById(config.modeId);
      const effectiveIsDaily = Boolean(isDaily && modeDef?.capabilities.daily);

      if (!effectiveIsDaily) {
        writeSavedSetup(config);
        setSetupConfig(config);
        setExcludedIds(excludedCountryIds);
      }
      setActiveModeId(config.modeId);
      setPreviewModeId(config.modeId);

      const effectiveExcluded = effectiveIsDaily || config.modeId === 'quartets' ? [] : excludedCountryIds;
      const excludedSet = new Set(effectiveExcluded);
      const allowedCountryIds = config.modeId === 'quartets'
        ? atlas.matchedCountryIds
        : atlas.matchedCountryIds.filter((id) => !excludedSet.has(id));

      setSelectedTile(null);
      setSettingsOpen(false);
      setConfirmRestartOpen(false);
      setConfirmSetupOpen(false);
      setModeIsNewBest(false);
      setIsDailyRun(effectiveIsDaily);
      setDailyShareText(undefined);
      setViewingDailyResult(null);
      setActiveRunId((id) => id + 1);

      const dailyModeConfig = effectiveIsDaily
        ? buildDailyModeConfig(config.modeId, allowedCountryIds)
        : null;
      const seedForRun = dailyModeConfig?.seed ?? customSeed;

      const effectiveRuleId: RuleId =
        modeDef?.capabilities.fixedRule ??
        (modeDef?.capabilities.excludedRules?.includes(config.ruleId)
          ? 'land_border'
          : config.ruleId);

      setQuartetsPuzzle(null);
      if (config.modeId === 'chain') {
        const validated = createValidatedPuzzle(
          CHAIN_MODE,
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: effectiveRuleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            hintLimit: userSettings.modeHints,
            chainFreeUndo: userSettings.chainFreeUndo,
            seed: seedForRun,
          },
          seedForRun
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
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: config.selectedRules?.[0] ?? effectiveRuleId,
            selectedRules: config.selectedRules,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            seed: seedForRun,
          },
          seedForRun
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
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: effectiveRuleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            neighborsShowCount: userSettings.neighborsShowCount,
            seed: seedForRun,
          },
          seedForRun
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
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: effectiveRuleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            hintLimit: userSettings.modeHints,
            growGoal: config.growGoal ?? DEFAULT_GROW_GOAL,
            seed: seedForRun,
          },
          seedForRun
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
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            hintLimit: userSettings.modeHints,
            seed: seedForRun,
          },
          seedForRun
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

      if (config.modeId === 'quartets') {
        const validated = createValidatedPuzzle(QUARTETS_MODE, dailyModeConfig ?? {
          selectedContinents: [...CONTINENTS],
          ruleId: 'land_border', ruleSettings: config.ruleSettings,
          allowedCountryIds: atlas.matchedCountryIds, excludedCountryIds: [],
          mistakesAllowed: userSettings.mistakesAllowed, difficulty: 'medium', seed: seedForRun,
        }, seedForRun, 1);
        setGame(null); setChainPuzzle(null); setOddOneOutPuzzle(null);
        setNeighborsPuzzle(null); setGrowPuzzle(null); setLocatePuzzle(null); setPairsPuzzle(null);
        setQuartetsPuzzle(validated.puzzle);
        setScreen('playing');
        return;
      }

      if (config.modeId === 'pairs') {
        const validated = createValidatedPuzzle(
          PAIRS_MODE,
          dailyModeConfig ?? {
            selectedContinents: config.selectedContinents,
            ruleId: config.ruleId,
            ruleSettings: config.ruleSettings,
            allowedCountryIds,
            excludedCountryIds: effectiveExcluded,
            mistakesAllowed: userSettings.mistakesAllowed,
            difficulty: userSettings.difficulty,
            pairsCardFeatures: userSettings.pairsCardFeatures,
            seed: seedForRun,
          },
          seedForRun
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
      setQuartetsPuzzle(null);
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

  const handleQuickStart = useCallback(() => {
    startGameWithConfig(DEFAULT_SETUP, []);
  }, [startGameWithConfig]);

  const handleContinueSavedRun = useCallback(() => {
    if (!savedRun) return;
    setSetupConfig(savedRun.setupConfig);
    setExcludedIds(savedRun.excludedIds);
    setActiveModeId(savedRun.modeId);
    setPreviewModeId(savedRun.modeId);
    setIsDailyRun(savedRun.isDailyRun);
    setActiveRunId(savedRun.activeRunId);
    setScreen('playing');
  }, [savedRun]);

  const handleReturnToSetup = useCallback(() => {
    setSettingsOpen(false);
    setConfirmRestartOpen(false);
    setConfirmSetupOpen(false);
    setSelectedTile(null);
    setViewingDailyResult(null);
    setPreviewModeId(setupConfig.modeId);
    setScreen('start');
  }, [setupConfig.modeId]);

  const handleEraseData = useCallback(() => {
    eraseAllUserData();
    clearSavedRun();
    setSavedRun(null);
    setStats(readStats());
    setBestScore(0);
    setViewingDailyResult(null);
    setGame(null);
    setChainPuzzle(null);
    setOddOneOutPuzzle(null);
    setNeighborsPuzzle(null);
    setGrowPuzzle(null);
    setLocatePuzzle(null);
    setPairsPuzzle(null);
    setQuartetsPuzzle(null);
    setIsDailyRun(false);
    setDailyShareText(undefined);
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

  const savedRunSummary = savedRun
    ? {
        modeTitle: getModeById(savedRun.modeId)?.title ?? savedRun.modeId,
        score: savedRun.game?.score ?? savedRun.chainPuzzle?.score ?? savedRun.oddOneOutPuzzle?.score ?? savedRun.neighborsPuzzle?.score ?? savedRun.growPuzzle?.score ?? savedRun.locatePuzzle?.score ?? savedRun.pairsPuzzle?.score ?? savedRun.quartetsPuzzle?.score ?? 0,
        savedAt: savedRun.savedAt,
        isDaily: savedRun.isDailyRun,
      }
    : null;

  if (screen === 'stats') {
    return (
      <>
        <StatsView
          stats={stats}
          onBack={() => setScreen('start')}
          onOpenSettings={() => setSettingsOpen(true)}
          onEraseData={handleEraseData}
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

  if (screen === 'dailyResult' && viewingDailyResult) {
    const modeDailyBest = readBestScore(
      getDailyBestScoreStorageKey(viewingDailyResult.modeId)
    );
    return (
      <div
        className="min-h-dvh flex flex-col items-center px-4 py-6 sm:py-8"
        style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
      >
        <main className="w-full max-w-[520px] flex flex-col gap-5">
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleReturnToSetup}
                className="min-h-[44px] px-3 border text-xs font-semibold shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                Back
              </button>
              <h1 className="text-xl font-semibold tracking-tight truncate">
                Daily summary
              </h1>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              title="Settings"
              className="min-w-[44px] min-h-[44px] border flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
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
          </header>

          <ResultsScreen
            modeTitle={viewingDailyResult.modeTitle}
            ruleLabel={viewingDailyResult.ruleLabel ?? 'No merge rule'}
            result={viewingDailyResult.result}
            score={viewingDailyResult.score}
            bestScore={Math.max(modeDailyBest, viewingDailyResult.score)}
            isDaily
            dailyShareText={buildDailyShareText(viewingDailyResult)}
            mistakesUsed={viewingDailyResult.mistakesUsed}
            mistakesAllowed={viewingDailyResult.mistakesAllowed}
            didYouKnow={viewingDailyResult.didYouKnow}
            onPlayAgain={() => {}}
            onChangeMode={handleReturnToSetup}
          />
        </main>
        <SettingsSheet
          open={settingsOpen}
          settings={userSettings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      </div>
    );
  }

  if (
    screen === 'start' ||
    (!game &&
      !chainPuzzle &&
      !oddOneOutPuzzle &&
      !neighborsPuzzle &&
      !growPuzzle &&
      !locatePuzzle &&
      !pairsPuzzle &&
      !quartetsPuzzle)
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
          onOpenStats={() => setScreen('stats')}
          savedGame={savedRunSummary}
          onContinueGame={handleContinueSavedRun}
          onQuickStart={handleQuickStart}
          onViewDailyResult={(result) => {
            setViewingDailyResult(result);
            setScreen('dailyResult');
          }}
          onChangeSettings={handleSettingsChange}
          onModeChange={setPreviewModeId}
          onStart={startGameWithConfig}
        />
        <SettingsSheet
          open={settingsOpen}
          modeId={previewModeId}
          settings={userSettings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      </>
    );
  }

  if (activeModeId === 'chain' && chainPuzzle && atlas) {
    return (
      <>
        <ChainView
          puzzle={chainPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="chain"
          settings={userSettings}
          seed={chainPuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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

  if (activeModeId === 'odd_one_out' && oddOneOutPuzzle && atlas) {
    return (
      <>
        <OddOneOutView
          puzzle={oddOneOutPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="odd_one_out"
          settings={userSettings}
          seed={oddOneOutPuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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

  if (activeModeId === 'neighbors' && neighborsPuzzle && atlas) {
    return (
      <>
        <NeighborsView
          puzzle={neighborsPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="neighbors"
          settings={userSettings}
          seed={neighborsPuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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

  if (activeModeId === 'grow' && growPuzzle && atlas) {
    return (
      <>
        <GrowView
          puzzle={growPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="grow"
          settings={userSettings}
          seed={growPuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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

  if (activeModeId === 'locate' && locatePuzzle && atlas) {
    return (
      <>
        <LocateView
          puzzle={locatePuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="locate"
          settings={userSettings}
          seed={locatePuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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

  if (activeModeId === 'quartets' && quartetsPuzzle) {
    return <>
      <QuartetsView puzzle={quartetsPuzzle} bestScore={bestScore} isNewBest={modeIsNewBest} isDaily={isDailyRun} dailyShareText={dailyShareText} onUpdatePuzzle={setQuartetsPuzzle} onOpenSettings={() => setSettingsOpen(true)} onRestart={() => quartetsPuzzle.status === 'playing' ? setConfirmRestartOpen(true) : isDailyRun ? startGameWithConfig(setupConfig, [], undefined, true) : handleNewGame()} onChangeMode={() => quartetsPuzzle.status === 'playing' ? setConfirmSetupOpen(true) : handleReturnToSetup()} />
      <SettingsSheet open={settingsOpen} modeId="quartets" settings={userSettings} seed={quartetsPuzzle.seed} onChange={handleSettingsChange} onRestart={isDailyRun ? undefined : () => {setSettingsOpen(false);setConfirmRestartOpen(true);}} onChangeSetup={() => {setSettingsOpen(false);setConfirmSetupOpen(true);}} onClose={() => setSettingsOpen(false)} />
      <ConfirmDialog open={confirmRestartOpen} title="Start a new puzzle?" description="Your current guesses and progress will be reset." primaryLabel="New puzzle" secondaryLabel="Cancel" onPrimary={() => isDailyRun ? startGameWithConfig(setupConfig, [], undefined, true) : handleNewGame()} onSecondary={() => setConfirmRestartOpen(false)} onClose={() => setConfirmRestartOpen(false)} />
      <ConfirmDialog open={confirmSetupOpen} title="Return to setup?" description="Leave this puzzle to change game mode." primaryLabel="Change setup" secondaryLabel="Cancel" onPrimary={handleReturnToSetup} onSecondary={() => setConfirmSetupOpen(false)} onClose={() => setConfirmSetupOpen(false)} />
    </>;
  }

  if (activeModeId === 'pairs' && pairsPuzzle && atlas) {
    return (
      <>
        <PairsView
          puzzle={pairsPuzzle}
          atlas={atlas}
          bestScore={bestScore}
          isNewBest={modeIsNewBest}
          isDaily={isDailyRun}
          dailyShareText={dailyShareText}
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
          modeId="pairs"
          settings={userSettings}
          seed={pairsPuzzle.seed}
          onChange={handleSettingsChange}
          onRestart={
            isDailyRun
              ? undefined
              : () => {
                  setSettingsOpen(false);
                  setConfirmRestartOpen(true);
                }
          }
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
  const mergeBoardTiles = getBoardTiles(game.board).filter((t) => !t.isWildcard);
  const largestMergeTile = mergeBoardTiles.reduce<
    (typeof mergeBoardTiles)[number] | null
  >(
    (best, tile) =>
      !best || tile.countries.length > best.countries.length ? tile : best,
    null
  );
  const mergeDidYouKnow = largestMergeTile?.countries[0]?.id
    ? buildCountryFact(largestMergeTile.countries[0].id)
    : 'Borderline includes countries from six continents.';

  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center px-4 py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[480px] flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2.5">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandHomeButton onClick={() => setConfirmSetupOpen(true)} />
            {isDailyRun && <span className="text-xs font-semibold" style={{color: 'var(--text-muted)'}}>Daily</span>}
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
            {!isDailyRun && (
              <button
                type="button"
                onClick={() => setConfirmRestartOpen(true)}
                className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{color: 'var(--text)', outlineColor: 'var(--accent)'}}
              >
                Restart
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmSetupOpen(true)}
              className="inline-flex items-center gap-1.5 font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}
            >
              <HomeIcon size={16} />Home
            </button>
          </div>
        </div>

        {showWinDialog || showGameOverDialog ? (
          <ResultsScreen
            modeTitle="Merge"
            ruleLabel={RULES[game.ruleId].label}
            result={game.hasWon ? 'won' : 'lost'}
            heading={
              showWinDialog
                ? `Goal reached: ${game.winGoal} countries`
                : 'No moves left'
            }
            score={game.score}
            bestScore={bestScore}
            isNewBest={game.score >= bestScore && game.score > 0}
            mistakesUsed={0}
            mistakesAllowed={userSettings.mistakesAllowed}
            showMistakes={false}
            didYouKnow={mergeDidYouKnow}
            playAgainLabel="New game"
            extraAction={
              showWinDialog
                ? {label: 'Keep playing', onClick: handleKeepPlaying}
                : undoAvailable
                  ? {label: 'Undo last move', onClick: handleUndo}
                  : undefined
            }
            onPlayAgain={handleNewGame}
            onChangeMode={handleReturnToSetup}
            extraSummary={
              <div className="flex flex-col gap-2.5 text-xs">
                <div
                  className="p-3 border flex items-center justify-between"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <span style={{color: 'var(--text-muted)'}}>
                    Largest group
                  </span>
                  <span className="font-semibold tabular-nums">
                    {largestGroup}{' '}
                    {largestGroup === 1 ? 'country' : 'countries'}
                  </span>
                </div>

                {(() => {
                  const mergedGroups = [...mergeBoardTiles]
                    .filter((t) => t.countries.length > 1)
                    .sort((a, b) => b.countries.length - a.countries.length);
                  if (mergedGroups.length === 0) return null;
                  return (
                    <div
                      className="p-3.5 border flex flex-col gap-2"
                      style={{
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius)',
                      }}
                    >
                      <span
                        className="font-semibold"
                        style={{color: 'var(--text-muted)'}}
                      >
                        Merged groups and reasons
                      </span>
                      <div className="flex flex-col gap-1.5">
                        {mergedGroups.map((tile) => (
                          <div
                            key={tile.uid}
                            className="p-2.5 border flex flex-col gap-1.5"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                              borderRadius: 'var(--radius)',
                            }}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {tile.countries.map((c) => {
                                const name = getCountryDisplayName(c);
                                return (
                                  <span
                                    key={c.id}
                                    className="inline-flex items-center gap-1 font-semibold"
                                  >
                                    <CountryFlag a2={c.a2} name={name} />
                                    <span>{name}</span>
                                  </span>
                                );
                              })}
                            </div>
                            <div style={{color: 'var(--text-muted)'}}>
                              {tile.lastMergeReason ??
                                `Merged under ${RULES[game.ruleId].label}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            }
          />
        ) : (
          <div className="w-full flex flex-col gap-4 touch-none">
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
              Swipe anywhere in this area or use arrow keys / WASD to merge. Tap any tile to inspect it.
            </p>
          </div>
        )}
      </main>

      <TileDetailModal
        tile={selectedTile}
        atlas={atlas}
        onClose={() => setSelectedTile(null)}
      />

      <SettingsSheet
        open={settingsOpen}
        modeId="merge"
        settings={userSettings}
        seed={game.seed}
        onChange={handleSettingsChange}
        onRestart={
          isDailyRun
            ? undefined
            : () => {
                setSettingsOpen(false);
                setConfirmRestartOpen(true);
              }
        }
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
    </div>
  );
}
