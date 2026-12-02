import React, {useMemo, useRef, useState} from 'react';
import {getCountryDisplayName} from '../../../data';
import {type AtlasData, renderPoolCountryMap} from '../../../maps/atlas';
import type {Continent, Country} from '../../../types/game';
import {isTapGesture} from '../../../utils/format';

interface ChainMapPickerProps {
  atlas: AtlasData;
  poolCountries: Country[];
  chainIds: string[];
  targetId: string;
  hintCountryId: string | null;
  invalidCountryId: string | null;
  shakeKey: number;
  onPickCountry: (countryId: string) => void;
}

const CONTINENT_FILL: Record<Continent, string> = {
  Europe: 'var(--tile-europe)',
  Asia: 'var(--tile-asia)',
  Africa: 'var(--tile-africa)',
  'North America': 'var(--tile-north-america)',
  'South America': 'var(--tile-south-america)',
  Oceania: 'var(--tile-oceania)',
};

export const ChainMapPicker: React.FC<ChainMapPickerProps> = ({
  atlas,
  poolCountries,
  chainIds,
  targetId,
  hintCountryId,
  invalidCountryId,
  shakeKey,
  onPickCountry,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x: 0, y: 0});
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startTime: number;
  } | null>(null);

  const mapData = useMemo(
    () => renderPoolCountryMap(atlas, poolCountries, 480, 240, 10),
    [atlas, poolCountries]
  );

  const countryById = useMemo(
    () => new Map(poolCountries.map((c) => [c.id, c])),
    [poolCountries]
  );

  const chainSet = useMemo(() => new Set(chainIds), [chainIds]);
  const lastId = chainIds[chainIds.length - 1];
  const hoveredCountry = hoveredId ? countryById.get(hoveredId) : null;

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.min(4, Math.max(1, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({x: 0, y: 0});
      return next;
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({x: 0, y: 0});
  };

  const viewWidth = 480 / zoom;
  const viewHeight = 240 / zoom;
  const minX = Math.max(0, Math.min(480 - viewWidth, (480 - viewWidth) / 2 - pan.x));
  const minY = Math.max(0, Math.min(240 - viewHeight, (240 - viewHeight) / 2 - pan.y));
  const activeViewBox = `${minX} ${minY} ${viewWidth} ${viewHeight}`;

  return (
    <div
      className="border overflow-hidden"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
      }}
    >
      <div
        className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-xs"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--surface-muted)',
        }}
      >
        <span className="truncate" style={{color: 'var(--text-muted)'}}>
          {hoveredCountry
            ? getCountryDisplayName(hoveredCountry)
            : 'Tap a country on the map to pick'}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => adjustZoom(-0.5)}
            disabled={zoom <= 1}
            aria-label="Zoom out map"
            className="min-w-[36px] min-h-[36px] border text-xs font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              outlineColor: 'var(--accent)',
            }}
          >
            -
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.5)}
            disabled={zoom >= 4}
            aria-label="Zoom in map"
            className="min-w-[36px] min-h-[36px] border text-xs font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              outlineColor: 'var(--accent)',
            }}
          >
            +
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset map zoom"
              className="min-h-[36px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                outlineColor: 'var(--accent)',
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <svg
        viewBox={activeViewBox}
        className="w-full h-auto block select-none touch-none"
        role="group"
        aria-label="Chain country map picker"
        onPointerDown={(e) => {
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startPanX: pan.x,
            startPanY: pan.y,
            startTime: performance.now(),
          };
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== e.pointerId || zoom <= 1) return;
          const dx = (e.clientX - drag.startX) / zoom;
          const dy = (e.clientY - drag.startY) / zoom;
          const maxPanX = (480 - viewWidth) / 2;
          const maxPanY = (240 - viewHeight) / 2;
          setPan({
            x: Math.max(-maxPanX, Math.min(maxPanX, drag.startPanX + dx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, drag.startPanY + dy)),
          });
        }}
        onPointerUp={(e) => {
          dragRef.current = null;
          void e;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        {mapData.paths.map((item) => {
          const country = countryById.get(item.countryId);
          if (!country) return null;

          const inChain = chainSet.has(item.countryId);
          const isLast = item.countryId === lastId;
          const isTarget = item.countryId === targetId;
          const isHint = item.countryId === hintCountryId;
          const isHovered = item.countryId === hoveredId;
          const isShaking =
            shakeKey > 0 && item.countryId === invalidCountryId;

          let fill = 'var(--surface-muted)';
          if (inChain) {
            fill = CONTINENT_FILL[country.cont];
          } else if (isTarget || isHint) {
            fill = 'var(--accent)';
          } else if (isHovered) {
            fill = `color-mix(in srgb, ${CONTINENT_FILL[country.cont]} 65%, var(--surface))`;
          }

          let stroke = 'var(--border)';
          let strokeWidth = 0.7 / Math.sqrt(zoom);
          if (isLast) {
            stroke = 'var(--text)';
            strokeWidth = 1.6 / Math.sqrt(zoom);
          } else if (isTarget || isHint || isHovered) {
            stroke = 'var(--accent)';
            strokeWidth = 1.4 / Math.sqrt(zoom);
          }

          const name = getCountryDisplayName(country);

          return (
            <path
              key={isShaking ? `${item.countryId}-${shakeKey}` : item.countryId}
              d={item.d}
              fill={fill}
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
              className={isShaking ? 'animate-mistake-shake' : undefined}
              style={{
                cursor: inChain ? 'default' : 'pointer',
                opacity: isTarget && !inChain ? 0.85 : 1,
              }}
              aria-label={name}
              onPointerEnter={() => setHoveredId(item.countryId)}
              onPointerLeave={() =>
                setHoveredId((prev) => (prev === item.countryId ? null : prev))
              }
              onClick={(e) => {
                const drag = dragRef.current;
                if (drag) {
                  const elapsed = performance.now() - drag.startTime;
                  const dx = e.clientX - drag.startX;
                  const dy = e.clientY - drag.startY;
                  if (!isTapGesture(dx, dy, elapsed)) return;
                }
                if (!inChain) {
                  onPickCountry(item.countryId);
                }
              }}
            />
          );
        })}
      </svg>
    </div>
  );
};
