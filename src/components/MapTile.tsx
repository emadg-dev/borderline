import React, {useMemo} from 'react';
import {getCountryDisplayName} from '../data';
import {type AtlasData, renderGroupMapPaths} from '../maps/atlas';
import type {Continent, Tile} from '../types/game';

export type TileHintVisual = 'none' | 'source' | 'match' | 'dim' | 'always-match';

interface MapTileProps {
  tile: Tile;
  atlas: AtlasData;
  isMerged: boolean;
  isSpawned: boolean;
  hintVisual?: TileHintVisual;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  onActivate?: (tile: Tile) => void;
  onClick?: (tile: Tile) => void;
  onHoverStart?: (tileUid: string) => void;
  onHoverEnd?: (tileUid: string) => void;
}

const CONTINENT_VAR_MAP: Record<Continent, string> = {
  Europe: 'var(--tile-europe)',
  Asia: 'var(--tile-asia)',
  Africa: 'var(--tile-africa)',
  'North America': 'var(--tile-north-america)',
  'South America': 'var(--tile-south-america)',
  Oceania: 'var(--tile-oceania)',
};

const SHADE_WEIGHTS = [68, 56, 76, 62, 72] as const;

export function getTileBackgroundColor(tile: Tile): string {
  if (tile.isWildcard) {
    return 'var(--tile-mixed)';
  }
  const continents = new Set(tile.countries.map((c) => c.cont));
  if (continents.size === 1) {
    const onlyContinent = tile.countries[0].cont;
    return CONTINENT_VAR_MAP[onlyContinent];
  }
  return 'var(--tile-mixed)';
}

export function getCountryShadeFill(
  baseColor: string,
  index: number,
  isSingle: boolean
): string {
  const weight = isSingle ? 64 : SHADE_WEIGHTS[index % SHADE_WEIGHTS.length];
  return `color-mix(in srgb, ${baseColor} ${weight}%, var(--map-shade-target))`;
}

export const MapTile: React.FC<MapTileProps> = ({
  tile,
  atlas,
  isMerged,
  isSpawned,
  hintVisual = 'none',
  disabled = false,
  ariaLabel: customAriaLabel,
  className: extraClassName = '',
  onActivate,
  onClick,
  onHoverStart,
  onHoverEnd,
}) => {
  const count = tile.countries.length;
  const bg = getTileBackgroundColor(tile);
  const countryNames = tile.countries.map(getCountryDisplayName);

  const ariaLabel = tile.isWildcard
    ? 'Sea wildcard tile'
    : count === 1
      ? countryNames[0]
      : `${count} countries: ${countryNames.join(', ')}`;

  const mapData = useMemo(() => {
    if (tile.isWildcard || tile.countries.length === 0) return null;
    return renderGroupMapPaths(tile.countries, atlas, 100, 74, 5);
  }, [tile.isWildcard, tile.countries, atlas]);

  const animClass = isMerged
    ? 'animate-tile-pop'
    : isSpawned
      ? 'animate-tile-spawn'
      : '';

  const tileFilter =
    count > 1
      ? `saturate(${Math.min(1 + (count - 1) * 0.05, 1.35)})`
      : undefined;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onClick) {
        onClick(tile);
      } else {
        onActivate?.(tile);
      }
    }
  };

  let hintBorderColor = 'var(--border)';
  let hintOutline: string | undefined;
  let hintOutlineOffset: string | undefined;
  let hintOpacity = 1;

  if (hintVisual === 'match') {
    hintBorderColor = 'var(--accent)';
    hintOutline = '2px solid var(--accent)';
    hintOutlineOffset = '-2px';
  } else if (hintVisual === 'always-match') {
    hintBorderColor = 'var(--accent)';
    hintOutline = '1px solid var(--accent)';
    hintOutlineOffset = '-1px';
  } else if (hintVisual === 'source') {
    hintBorderColor = 'var(--text)';
    hintOutline = '1px solid var(--text)';
    hintOutlineOffset = '-1px';
  } else if (hintVisual === 'dim') {
    hintOpacity = 0.4;
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      data-tile-uid={tile.uid}
      aria-label={customAriaLabel ?? `${ariaLabel}. Press Enter for details`}
      onKeyDown={handleKeyDown}
      onClick={() => {
        if (!disabled && onClick) {
          onClick(tile);
        }
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onHoverStart?.(tile.uid);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHoverEnd?.(tile.uid);
      }}
      className={`w-full h-full flex flex-col items-center justify-between p-1.5 sm:p-2 text-center select-none border transition-[transform,opacity] duration-150 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 ${disabled ? 'cursor-default' : 'cursor-pointer'} ${animClass} ${extraClassName}`}
      style={{
        backgroundColor: bg,
        borderColor: hintBorderColor,
        borderRadius: 'var(--radius)',
        color: 'var(--text)',
        filter: tileFilter,
        outline: hintOutline,
        outlineOffset: hintOutlineOffset,
        opacity: hintOpacity,
        outlineColor: hintOutline ? undefined : 'var(--accent)',
      }}
    >
      {tile.isWildcard ? (
        <>
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
              <path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
            </svg>
          </div>
          <span className="text-[11px] sm:text-xs font-semibold leading-tight">
            Sea
          </span>
        </>
      ) : (
        <>
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            {mapData && mapData.paths.length > 0 && (
              <svg
                viewBox={mapData.viewBox}
                className="w-full h-full block"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                {mapData.paths.map((item, idx) => (
                  <path
                    key={item.countryId}
                    d={item.d}
                    fill={getCountryShadeFill(bg, idx, count === 1)}
                    stroke="var(--map-stroke)"
                    strokeWidth={count === 1 ? 0.75 : 0.9}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
            )}
          </div>

          {count === 1 ? (
            <span className="w-full text-[11px] sm:text-xs font-semibold leading-[1.15] line-clamp-2 break-words pt-0.5">
              {countryNames[0]}
            </span>
          ) : (
            <span className="w-full text-[11px] sm:text-xs font-semibold leading-tight tabular-nums pt-0.5">
              {count} countries
            </span>
          )}
        </>
      )}
    </div>
  );
};
