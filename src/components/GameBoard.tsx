import React, {useEffect, useMemo, useRef, useState} from 'react';
import {getBoardTiles} from '../game/engine';
import type {AtlasData} from '../maps/atlas';
import {evaluateMerge} from '../rules';
import type {
  Board,
  HintMode,
  MoveDirection,
  RuleId,
  RuleSettings,
  Tile,
} from '../types/game';
import {isTapGesture} from '../utils/format';
import {MapTile, type TileHintVisual} from './MapTile';
import {BrandLoading} from '../brand/BrandLoading';

interface GameBoardProps {
  board: Board;
  atlas: AtlasData | null;
  atlasLoading: boolean;
  atlasError: string | null;
  onRetryAtlas: () => void;
  lastMergedTileUids: string[];
  lastSpawnedTileUid: string | null;
  hintMode: HintMode;
  ruleId: RuleId;
  ruleSettings: RuleSettings;
  onMove: (direction: MoveDirection) => void;
  onTileTap: (tile: Tile) => void;
}

const SWIPE_THRESHOLD_PX = 24;
const HOLD_HINT_MS = 300;

interface PointerTrack {
  x: number;
  y: number;
  time: number;
  tileUid: string | null;
  pointerType: string;
}

function areHintCompatible(
  a: Tile,
  b: Tile,
  ruleId: RuleId,
  ruleSettings: RuleSettings
): boolean {
  if (a.uid === b.uid) return false;
  if (a.isWildcard && b.isWildcard) return false;
  if (a.isWildcard || b.isWildcard) return true;
  return evaluateMerge(a.countries, b.countries, ruleId, ruleSettings).valid;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  atlas,
  atlasLoading,
  atlasError,
  onRetryAtlas,
  lastMergedTileUids,
  lastSpawnedTileUid,
  hintMode,
  ruleId,
  ruleSettings,
  onMove,
  onTileTap,
}) => {
  const pointerStartRef = useRef<PointerTrack | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const [activeHintTileUid, setActiveHintTileUid] = useState<string | null>(
    null
  );
  const mergedSet = new Set(lastMergedTileUids);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    setActiveHintTileUid(null);
    clearHoldTimer();
  }, [board, hintMode]);

  useEffect(() => () => clearHoldTimer(), []);

  // Track swipes across the whole Merge play area, not only over the tile grid.
  useEffect(() => {
    const isInsidePlayArea = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('main'));
    const isInteractiveTarget = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('button, a, input, textarea, select, [role="dialog"]'));
    const onDown = (event: PointerEvent) => {
      if (!isInsidePlayArea(event.target) || isInteractiveTarget(event.target)) return;
      handlePointerDown(event);
    };
    const onMove = (event: PointerEvent) => handlePointerMove(event);
    const onUp = (event: PointerEvent) => handlePointerUp(event);
    const onCancel = () => handlePointerCancel();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  });

  const findTileByUid = (uid: string): Tile | null => {
    for (const row of board) {
      for (const cell of row) {
        if (cell && cell.uid === uid) return cell;
      }
    }
    return null;
  };

  const hintVisuals = useMemo(() => {
    const map = new Map<string, TileHintVisual>();
    if (hintMode === 'off') return map;

    const tiles = getBoardTiles(board);

    if (hintMode === 'on-hold') {
      if (!activeHintTileUid) return map;
      const sourceTile = tiles.find((t) => t.uid === activeHintTileUid);
      if (!sourceTile) return map;

      for (const tile of tiles) {
        if (tile.uid === sourceTile.uid) {
          map.set(tile.uid, 'source');
        } else if (areHintCompatible(sourceTile, tile, ruleId, ruleSettings)) {
          map.set(tile.uid, 'match');
        } else {
          map.set(tile.uid, 'dim');
        }
      }
      return map;
    }

    if (hintMode === 'always') {
      for (const tile of tiles) {
        const hasMatch = tiles.some((other) =>
          areHintCompatible(tile, other, ruleId, ruleSettings)
        );
        if (hasMatch) {
          map.set(tile.uid, 'always-match');
        }
      }
    }

    return map;
  }, [board, hintMode, activeHintTileUid, ruleId, ruleSettings]);

  const handlePointerDown = (e: PointerEvent) => {
    if (!atlas) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    clearHoldTimer();
    const target = e.target as HTMLElement | null;
    const tileEl = target?.closest('[data-tile-uid]');
    const tileUid = tileEl?.getAttribute('data-tile-uid') ?? null;

    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      tileUid,
      pointerType: e.pointerType,
    };

    if (hintMode === 'on-hold' && e.pointerType !== 'mouse' && tileUid) {
      holdTimerRef.current = window.setTimeout(() => {
        setActiveHintTileUid(tileUid);
      }, HOLD_HINT_MS);
    }
  };

  const handlePointerMove = (e: PointerEvent) => {
    const start = pointerStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) >= 10) {
      clearHoldTimer();
      if (start.pointerType !== 'mouse') {
        setActiveHintTileUid(null);
      }
    }
  };

  const handlePointerUp = (e: PointerEvent) => {
    clearHoldTimer();
    if (!atlas) return;
    const start = pointerStartRef.current;
    pointerStartRef.current = null;

    if (start?.pointerType !== 'mouse') {
      setActiveHintTileUid(null);
    }

    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const elapsed = performance.now() - start.time;

    if (Math.max(absX, absY) >= SWIPE_THRESHOLD_PX) {
      if (absX > absY) {
        onMove(dx > 0 ? 'right' : 'left');
      } else {
        onMove(dy > 0 ? 'down' : 'up');
      }
      return;
    }

    if (start.tileUid && isTapGesture(dx, dy, elapsed)) {
      const tile = findTileByUid(start.tileUid);
      if (tile) {
        onTileTap(tile);
      }
    }
  };

  const handlePointerCancel = () => {
    clearHoldTimer();
    pointerStartRef.current = null;
    setActiveHintTileUid(null);
  };

  if (atlasError) {
    return (
      <div
        role="region"
        aria-label="Map loading error"
        className="w-full max-w-[480px] aspect-square p-6 border flex flex-col items-center justify-center text-center gap-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
        }}
      >
        <p className="text-sm font-semibold">Unable to load world map</p>
        <p
          className="text-xs max-w-xs leading-relaxed"
          style={{color: 'var(--text-muted)'}}
        >
          The local country map could not be loaded. Retry to load the
          precomputed map data.
        </p>
        <button
          type="button"
          onClick={onRetryAtlas}
          className="mt-1 min-h-[44px] px-5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{
            backgroundColor: 'var(--accent)',
            borderRadius: 'var(--radius)',
            color: 'var(--accent-text)',
            outlineColor: 'var(--accent)',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (atlasLoading || !atlas) {
    return (
      <div
        className="w-full max-w-[480px] aspect-square p-2.5 sm:p-3 border"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
        }}
      >
        <div className="w-full h-full flex items-center justify-center">
          <BrandLoading />
        </div>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Merge game board"
      className="w-full max-w-[480px] aspect-square p-2.5 sm:p-3 border touch-none select-none"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
      }}
    >
      <div role="grid" aria-label="4 by 4 country puzzle board" className="grid grid-cols-4 grid-rows-4 gap-2 sm:gap-2.5 w-full h-full">
        {board.map((row, rowIndex) =>
          row.map((tile, colIndex) => (
            <div
              key={`${rowIndex}-${colIndex}`}
              role="gridcell"
              className="w-full h-full min-w-0 min-h-0 border"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              {tile && (
                <MapTile
                  key={tile.uid}
                  tile={tile}
                  atlas={atlas}
                  isMerged={mergedSet.has(tile.uid)}
                  isSpawned={tile.uid === lastSpawnedTileUid}
                  hintVisual={hintVisuals.get(tile.uid) ?? 'none'}
                  onActivate={onTileTap}
                  onHoverStart={(uid) => {
                    if (hintMode === 'on-hold') setActiveHintTileUid(uid);
                  }}
                  onHoverEnd={(uid) => {
                    if (hintMode === 'on-hold') {
                      setActiveHintTileUid((cur) => (cur === uid ? null : cur));
                    }
                  }}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
