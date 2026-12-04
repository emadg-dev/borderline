import React, {useMemo, useState} from 'react';
import {CONTINENTS} from '../data';
import {type AtlasData, renderWorldContinentMap} from '../maps/atlas';
import type {Continent} from '../types/game';
import {BrandLoading} from '../brand/BrandLoading';

interface ContinentMapSelectorProps {
  atlas: AtlasData | null;
  atlasLoading: boolean;
  atlasError: string | null;
  onRetryAtlas: () => void;
  selectedContinents: Continent[];
  countsByContinent: Record<Continent, number>;
  onToggle: (continent: Continent) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}

const CONTINENT_SHORT_LABEL: Record<Continent, string> = {
  'North America': 'N. America',
  'South America': 'S. America',
  Europe: 'Europe',
  Africa: 'Africa',
  Asia: 'Asia',
  Oceania: 'Oceania',
};

const CONTINENT_COLORS: Record<Continent, string> = {
  'North America': '#6E9FC5',
  'South America': '#72A98D',
  Europe: '#9B88C8',
  Africa: '#D69A59',
  Asia: '#C97878',
  Oceania: '#65AFA8',
};

export const ContinentMapSelector: React.FC<ContinentMapSelectorProps> = ({
  atlas,
  atlasLoading,
  atlasError,
  onRetryAtlas,
  selectedContinents,
  countsByContinent,
  onToggle,
  onSelectAll,
  onClearAll,
}) => {
  const [hovered, setHovered] = useState<Continent | null>(null);

  const worldMap = useMemo(() => {
    if (!atlas) return null;
    return renderWorldContinentMap(atlas);
  }, [atlas]);

  if (atlasError) {
    return (
      <div
        className="w-full aspect-[480/260] border p-5 flex flex-col items-center justify-center text-center gap-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
        }}
      >
        <p className="text-sm font-semibold">Unable to load world map</p>
        <p className="text-xs max-w-xs" style={{color: 'var(--text-muted)'}}>
          The local map data could not be loaded. Retry to select continents.
        </p>
        <button
          type="button"
          onClick={onRetryAtlas}
          className="min-h-[44px] px-4 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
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

  if (atlasLoading || !worldMap) {
    return (
      <div
        className="w-full aspect-[480/260] border flex items-center justify-center"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
        }}
      >
        <BrandLoading label="Loading interactive world map" />
      </div>
    );
  }

  const selectedList = CONTINENTS.filter((continent) =>
    selectedContinents.includes(continent)
  );

  return (
    <div
      className="border overflow-hidden"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
      }}
    >
      <svg
        viewBox={worldMap.viewBox}
        className="w-full h-auto block select-none touch-manipulation"
        role="group"
        aria-label="World map continent selector"
      >
        <g aria-hidden="true">
          {worldMap.contextPaths.map((d, idx) => (
            <path
              key={`ctx-${idx}`}
              d={d}
              transform={worldMap.transform}
              fill="var(--surface-muted)"
              opacity={0.55}
              stroke="var(--border)"
              strokeWidth={0.5}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {CONTINENTS.map((continent) => {
          const selected = selectedContinents.includes(continent);
          const isHover = hovered === continent;
          const [lx, ly] = worldMap.labelCoords[continent];
          const count = countsByContinent[continent];
          const paths = worldMap.continentPaths[continent];
          const fill = CONTINENT_COLORS[continent];

          return (
            <g
              key={continent}
              role="checkbox"
              aria-checked={selected}
              tabIndex={0}
              aria-label={`${continent}, ${count} ${count === 1 ? 'country' : 'countries'}`}
              onClick={() => onToggle(continent)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onToggle(continent);
                }
              }}
              onMouseEnter={() => setHovered(continent)}
              onMouseLeave={() =>
                setHovered((previous) => (previous === continent ? null : previous))
              }
              className="focus:outline-none focus-visible:outline-2"
              style={{cursor: 'pointer', outlineColor: 'var(--accent)'}}
            >
              <circle
                cx={lx}
                cy={ly}
                r={continent === 'Europe' ? 38 : 46}
                fill="transparent"
              />

              <g transform={worldMap.transform}>
                {paths.map((item) => (
                  <path
                    key={item.id}
                    d={item.d}
                    fill={fill}
                    stroke={isHover || selected ? fill : 'var(--border)'}
                    opacity={selected ? 0.95 : 0.58}
                    strokeWidth={isHover ? 1.1 : 0.65}
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12.5}
                fontWeight={selected ? 600 : 400}
                fill={selected ? 'var(--text)' : 'var(--text-muted)'}
                stroke="var(--surface)"
                strokeWidth={3.5}
                paintOrder="stroke"
                style={{pointerEvents: 'none'}}
              >
                {selected ? `✓ ${CONTINENT_SHORT_LABEL[continent]}` : CONTINENT_SHORT_LABEL[continent]}
              </text>
              <text
                x={lx}
                y={ly + 13}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={10.5}
                fontWeight={600}
                fill={selected ? 'var(--text)' : 'var(--text-muted)'}
                stroke="var(--surface)"
                strokeWidth={3}
                paintOrder="stroke"
                style={{pointerEvents: 'none', fontVariantNumeric: 'tabular-nums'}}
              >
                {count}
              </text>
            </g>
          );
        })}
        {worldMap.insets.length > 0 && (
          <g aria-label="Pacific island insets">
            <rect x="382" y="218" width="92" height="38" rx="6"
              fill="var(--surface)" fillOpacity="0.94" stroke="var(--border)" />
            <text x="428" y="228" textAnchor="middle" fontSize="7.5" fill="var(--text-muted)">
              Pacific islands
            </text>
            {worldMap.insets.map((inset) => (
              <g key={inset.id} role="button" tabIndex={0}
                aria-label={inset.label}
                onClick={() => onToggle('Asia')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onToggle('Asia');
                  }
                }}
                style={{cursor: 'pointer'}}>
                <circle cx={inset.x} cy={inset.y} r="6"
                  fill={selectedContinents.includes('Asia') ? CONTINENT_COLORS.Asia : 'var(--surface-muted)'}
                  stroke="var(--map-stroke)" strokeWidth="1.1"/>
                <title>{inset.label}</title>
              </g>
            ))}
          </g>
        )}
      </svg>

      <div
        className="px-3 py-2 border-t flex items-center justify-between gap-3 text-xs"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--surface-muted)',
        }}
      >
        <span className="truncate" style={{color: 'var(--text-muted)'}}>
          {selectedList.length === 0
            ? 'Tap continents on the map to select'
            : selectedList.join(' · ')}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onSelectAll}
            className="min-h-[36px] px-1 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}
          >
            All
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[36px] px-1 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{color: 'var(--text-muted)', outlineColor: 'var(--accent)'}}
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
};
