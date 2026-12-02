import React, {useMemo, useState} from 'react';
import {CONTINENTS} from '../data';
import {type AtlasData, renderWorldContinentMap} from '../maps/atlas';
import type {Continent, RuleId} from '../types/game';

interface ContinentMapSelectorProps {
  atlas: AtlasData | null;
  atlasLoading: boolean;
  atlasError: string | null;
  onRetryAtlas: () => void;
  selectedContinents: Continent[];
  countsByContinent: Record<Continent, number>;
  ruleId: RuleId;
  onToggle: (continent: Continent) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}

const CONTINENT_COLOR_VAR: Record<Continent, string> = {
  Europe: 'var(--tile-europe)',
  Asia: 'var(--tile-asia)',
  Africa: 'var(--tile-africa)',
  'North America': 'var(--tile-north-america)',
  'South America': 'var(--tile-south-america)',
  Oceania: 'var(--tile-oceania)',
};

const CONTINENT_SHORT_LABEL: Record<Continent, string> = {
  'North America': 'N. America',
  'South America': 'S. America',
  Europe: 'Europe',
  Africa: 'Africa',
  Asia: 'Asia',
  Oceania: 'Oceania',
};

export const ContinentMapSelector: React.FC<ContinentMapSelectorProps> = ({
  atlas,
  atlasLoading,
  atlasError,
  onRetryAtlas,
  selectedContinents,
  countsByContinent,
  ruleId,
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
          Check your connection and retry to select continents on the map.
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
        role="status"
        aria-label="Loading interactive world map"
        className="w-full aspect-[480/260] border animate-pulse flex items-center justify-center"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
        }}
      >
        <span className="text-xs" style={{color: 'var(--text-muted)'}}>
          Loading world map...
        </span>
      </div>
    );
  }

  const selectedList = CONTINENTS.filter(
    (c) => !(ruleId === 'land_border' && c === 'Oceania') && selectedContinents.includes(c)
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
        {/* Non-playable landmass context (Greenland, Japan, Madagascar, etc.) */}
        <g aria-hidden="true">
          {worldMap.contextPaths.map((d, idx) => (
            <path
              key={`ctx-${idx}`}
              d={d}
              fill="var(--surface-muted)"
              opacity={0.55}
              stroke="var(--border)"
              strokeWidth={0.5}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Interactive continent groups */}
        {CONTINENTS.map((continent) => {
          const isOceaniaDisabled =
            ruleId === 'land_border' && continent === 'Oceania';
          const selected =
            !isOceaniaDisabled && selectedContinents.includes(continent);
          const isHover = !isOceaniaDisabled && hovered === continent;
          const colorVar = CONTINENT_COLOR_VAR[continent];
          const [lx, ly] = worldMap.labelCoords[continent];
          const count = countsByContinent[continent];
          const paths = worldMap.continentPaths[continent];

          const fill = selected ? colorVar : 'var(--surface-muted)';
          const stroke = isHover
            ? 'var(--accent)'
            : selected
              ? `color-mix(in srgb, ${colorVar} 55%, var(--map-shade-target))`
              : 'var(--border)';

          return (
            <g
              key={continent}
              role="checkbox"
              aria-checked={selected}
              aria-disabled={isOceaniaDisabled || undefined}
              tabIndex={isOceaniaDisabled ? -1 : 0}
              aria-label={`${continent}, ${count} ${count === 1 ? 'country' : 'countries'}${
                isOceaniaDisabled ? ', disabled in land border mode' : ''
              }`}
              onClick={() => {
                if (!isOceaniaDisabled) onToggle(continent);
              }}
              onKeyDown={(e) => {
                if (
                  !isOceaniaDisabled &&
                  (e.key === 'Enter' || e.key === ' ')
                ) {
                  e.preventDefault();
                  onToggle(continent);
                }
              }}
              onMouseEnter={() => {
                if (!isOceaniaDisabled) setHovered(continent);
              }}
              onMouseLeave={() => {
                setHovered((prev) => (prev === continent ? null : prev));
              }}
              className="focus:outline-none focus-visible:outline-2"
              style={{
                cursor: isOceaniaDisabled ? 'not-allowed' : 'pointer',
                opacity: isOceaniaDisabled ? 0.38 : 1,
                outlineColor: 'var(--accent)',
              }}
            >
              {/* Generous invisible hit area for small continents on mobile */}
              <circle
                cx={lx}
                cy={ly}
                r={continent === 'Europe' || continent === 'Oceania' ? 38 : 46}
                fill="transparent"
              />

              {/* Visual context for Oceania (Australia/NZ) so the region is clear on the world map */}
              {continent === 'Oceania' &&
                worldMap.oceaniaContextPaths.map((d, idx) => (
                  <path
                    key={`oc-ctx-${idx}`}
                    d={d}
                    fill={
                      selected
                        ? `color-mix(in srgb, ${colorVar} 45%, var(--surface))`
                        : 'var(--surface-muted)'
                    }
                    stroke={isHover ? 'var(--accent)' : 'var(--border)'}
                    strokeWidth={0.6}
                    strokeDasharray="2 1.5"
                    strokeLinejoin="round"
                  />
                ))}

              {paths.map((item) => (
                <path
                  key={item.id}
                  d={item.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isHover ? 1.1 : 0.65}
                  strokeLinejoin="round"
                />
              ))}

              {/* Readable cartographic label directly on the continent */}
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
                style={{
                  pointerEvents: 'none',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {count}
              </text>
            </g>
          );
        })}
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
