import React, {useMemo, useRef} from 'react';
import {type AtlasData, renderGroupMapPaths} from '../maps/atlas';
import type {Tile} from '../types/game';
import {formatPopulationMillions} from '../utils/format';
import {CountryFlag} from './CountryFlag';
import {CloseIcon} from './Icons';
import {getCountryShadeFill, getTileBackgroundColor} from './MapTile';
import {ModalSheet} from './ModalSheet';

interface TileDetailModalProps {
  tile: Tile | null;
  atlas: AtlasData | null;
  onClose: () => void;
}

export const TileDetailModal: React.FC<TileDetailModalProps> = ({
  tile,
  atlas,
  onClose,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastTileRef = useRef<Tile | null>(tile);
  if (tile) {
    lastTileRef.current = tile;
  }
  const activeTile = tile ?? lastTileRef.current;

  const mapData = useMemo(() => {
    if (
      !activeTile ||
      !atlas ||
      activeTile.isWildcard ||
      activeTile.countries.length === 0
    ) {
      return null;
    }
    return renderGroupMapPaths(activeTile.countries, atlas, 360, 190, 14);
  }, [activeTile, atlas]);

  if (!activeTile) {
    return (
      <ModalSheet
        open={false}
        onClose={onClose}
        labelledBy="tile-detail-title"
        variant="sheet"
        maxWidthClass="sm:max-w-md"
        initialFocusRef={closeBtnRef}
      >
        <span />
      </ModalSheet>
    );
  }

  const countries = activeTile.countries;
  const count = countries.length;
  const bg = getTileBackgroundColor(activeTile);
  const totalPop = countries.reduce((sum, c) => sum + c.pop, 0);
  const continentsInvolved = Array.from(new Set(countries.map((c) => c.cont)));
  const titleText = activeTile.isWildcard
    ? 'Sea wildcard'
    : count === 1
      ? countries[0].n
      : `${count} countries`;

  return (
    <ModalSheet
      open={Boolean(tile)}
      onClose={onClose}
      labelledBy="tile-detail-title"
      variant="sheet"
      maxWidthClass="sm:max-w-md"
      initialFocusRef={closeBtnRef}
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
            className="ui-control min-w-[44px] min-h-[44px] -my-1.5 -me-2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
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
          {activeTile.isWildcard ? (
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
                        transform={item.transform ?? mapData.transform}
                        fill={getCountryShadeFill(bg, idx, count === 1)}
                        stroke="var(--map-stroke)"
                        strokeWidth={0.75}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                    {mapData.paths.flatMap((item) => (item.markers ?? []).map(([cx, cy], index) => (
                      <circle key={`island-${item.countryId}-${index}`} cx={cx} cy={cy} r={3}
                        fill="var(--map-shape-alt)" stroke="var(--map-stroke)" strokeWidth={0.8}/>
                    )))}
                  </svg>
                )}
              </div>

              {count > 1 && activeTile.lastMergeReason && (
                <div
                  className="px-3.5 py-2.5 border text-sm leading-snug"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {activeTile.lastMergeReason}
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
    </ModalSheet>
  );
};
