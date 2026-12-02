import React, {useEffect, useMemo, useRef} from 'react';
import {type AtlasData, renderGroupMapPaths} from '../maps/atlas';
import type {Tile} from '../types/game';
import {formatPopulationMillions} from '../utils/format';
import {CountryFlag} from './CountryFlag';
import {CloseIcon} from './Icons';
import {getCountryShadeFill, getTileBackgroundColor} from './MapTile';

interface TileDetailModalProps {
  tile: Tile | null;
  atlas: AtlasData | null;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const TileDetailModal: React.FC<TileDetailModalProps> = ({
  tile,
  atlas,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!tile) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !dialogRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [tile, onClose]);

  const mapData = useMemo(() => {
    if (!tile || !atlas || tile.isWildcard || tile.countries.length === 0) {
      return null;
    }
    return renderGroupMapPaths(tile.countries, atlas, 360, 190, 14);
  }, [tile, atlas]);

  if (!tile) return null;

  const countries = tile.countries;
  const count = countries.length;
  const bg = getTileBackgroundColor(tile);
  const totalPop = countries.reduce((sum, c) => sum + c.pop, 0);
  const continentsInvolved = Array.from(new Set(countries.map((c) => c.cont)));
  const titleText = tile.isWildcard
    ? 'Sea wildcard'
    : count === 1
      ? countries[0].n
      : `${count} countries`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{backgroundColor: 'rgba(29, 28, 26, 0.48)'}}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tile-detail-title"
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col border overflow-hidden rounded-t-[10px] sm:rounded-[10px]"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0"
          style={{borderColor: 'var(--border)'}}
        >
          <h2
            id="tile-detail-title"
            className="text-base font-semibold leading-snug truncate"
          >
            {titleText}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="min-w-[44px] min-h-[44px] -my-1.5 -me-2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              borderRadius: 'var(--radius)',
              color: 'var(--text-muted)',
              outlineColor: 'var(--accent)',
            }}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {tile.isWildcard ? (
            <div
              className="w-full py-10 px-4 border flex flex-col items-center justify-center text-center gap-3"
              style={{
                backgroundColor: bg,
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <svg
                width="44"
                height="44"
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
              <p className="text-sm leading-relaxed max-w-xs">
                Wildcard tile. Merges with any adjacent country tile, is absorbed
                without adding countries, and scores 5 points.
              </p>
            </div>
          ) : (
            <>
              <div
                className="w-full border overflow-hidden flex items-center justify-center p-2"
                style={{
                  backgroundColor: bg,
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                {mapData && mapData.paths.length > 0 && (
                  <svg
                    viewBox={mapData.viewBox}
                    className="w-full h-44 block"
                    preserveAspectRatio="xMidYMid meet"
                    aria-hidden="true"
                  >
                    {mapData.paths.map((item, idx) => (
                      <path
                        key={item.countryId}
                        d={item.d}
                        fill={getCountryShadeFill(bg, idx, count === 1)}
                        stroke="var(--map-stroke)"
                        strokeWidth={count === 1 ? 0.9 : 1.1}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                )}
              </div>

              {count > 1 && tile.lastMergeReason && (
                <div
                  className="px-3.5 py-2.5 border text-sm leading-snug"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {tile.lastMergeReason}
                </div>
              )}

              <div
                className="grid grid-cols-3 gap-3 py-3 border-y text-start"
                style={{borderColor: 'var(--border)'}}
              >
                <div>
                  <div
                    className="text-xs"
                    style={{color: 'var(--text-muted)'}}
                  >
                    Countries
                  </div>
                  <div className="text-sm font-semibold tabular-nums mt-0.5">
                    {count}
                  </div>
                </div>
                <div>
                  <div
                    className="text-xs"
                    style={{color: 'var(--text-muted)'}}
                  >
                    Population
                  </div>
                  <div className="text-sm font-semibold tabular-nums mt-0.5">
                    {formatPopulationMillions(totalPop)}
                  </div>
                </div>
                <div>
                  <div
                    className="text-xs"
                    style={{color: 'var(--text-muted)'}}
                  >
                    {continentsInvolved.length === 1 ? 'Continent' : 'Continents'}
                  </div>
                  <div className="text-sm font-semibold mt-0.5 leading-snug">
                    {continentsInvolved.join(', ')}
                  </div>
                </div>
              </div>

              <div className="flex flex-col">
                <h3
                  className="text-xs font-semibold mb-2"
                  style={{color: 'var(--text-muted)'}}
                >
                  Member countries
                </h3>
                <ul
                  className="divide-y border overflow-y-auto max-h-[32dvh]"
                  style={{
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {countries.map((country) => (
                    <li
                      key={country.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                      style={{borderColor: 'var(--border)'}}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CountryFlag a2={country.a2} name={country.n} />
                        <span className="text-sm font-semibold truncate">
                          {country.n}
                        </span>
                      </div>
                      <span
                        className="text-xs shrink-0 text-end"
                        style={{color: 'var(--text-muted)'}}
                      >
                        {country.cap}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
