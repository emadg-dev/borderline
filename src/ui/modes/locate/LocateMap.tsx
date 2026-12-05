import React, {useMemo, useRef, useState} from 'react';
import {type AtlasData, renderPoolCountryMap} from '../../../maps/atlas';
import {isSmallHardCountry} from '../../../modes/locate';
import type {Country} from '../../../types/game';
import {isTapGesture} from '../../../utils/format';
import {getFlagSrc} from '../../../utils/flagCache';
import {useMapWheelZoom} from '../../../utils/mapGestures';

interface LocateMapProps {
  atlas: AtlasData;
  poolCountries: Country[];
  targetId: string;
  solved: boolean;
  hintCountryId: string | null;
  wrongTappedIds: string[];
  lastWrongId: string | null;
  shakeKey: number;
  onTapCountry: (countryId: string) => void;
}

const MAP_WIDTH = 480;
const MAP_HEIGHT = 260;

export const LocateMap: React.FC<LocateMapProps> = ({
  atlas,
  poolCountries,
  targetId,
  solved,
  hintCountryId,
  wrongTappedIds,
  lastWrongId,
  shakeKey,
  onTapCountry,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x: 0, y: 0});

  const pointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  const pinchStartRef = useRef<{dist: number; zoom: number} | null>(null);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startTime: number;
    wasPinch: boolean;
  } | null>(null);

  const mapData = useMemo(
    () => renderPoolCountryMap(atlas, poolCountries, MAP_WIDTH, MAP_HEIGHT, 10),
    [atlas, poolCountries]
  );

  const countryById = useMemo(
    () => new Map(poolCountries.map((c) => [c.id, c])),
    [poolCountries]
  );

  const wrongSet = useMemo(() => new Set(wrongTappedIds), [wrongTappedIds]);

  const clampZoom = (val: number) =>
    Math.min(12, Math.max(1, Number(val.toFixed(2))));

  const clampPan = (nextPanX: number, nextPanY: number, nextZoom: number) => {
    if (nextZoom <= 1) return {x: 0, y: 0};
    const vw = MAP_WIDTH / nextZoom;
    const vh = MAP_HEIGHT / nextZoom;
    const maxPanX = (MAP_WIDTH - vw) / 2;
    const maxPanY = (MAP_HEIGHT - vh) / 2;
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, nextPanX)),
      y: Math.max(-maxPanY, Math.min(maxPanY, nextPanY)),
    };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };
  const wheelZoomRef = useMapWheelZoom((deltaY) => {
    adjustZoom(deltaY < 0 ? 0.5 : -0.5);
  });

  const resetView = () => {
    setZoom(1);
    setPan({x: 0, y: 0});
  };

  const viewWidth = MAP_WIDTH / zoom;
  const viewHeight = MAP_HEIGHT / zoom;
  const minX = Math.max(
    0,
    Math.min(MAP_WIDTH - viewWidth, (MAP_WIDTH - viewWidth) / 2 - pan.x)
  );
  const minY = Math.max(
    0,
    Math.min(MAP_HEIGHT - viewHeight, (MAP_HEIGHT - viewHeight) / 2 - pan.y)
  );
  const activeViewBox = `${minX} ${minY} ${viewWidth} ${viewHeight}`;

  const handleCountryClick = (
    e: React.MouseEvent,
    countryId: string
  ) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const drag = dragRef.current;
    if (drag) {
      if (drag.wasPinch) return;
      const elapsed = performance.now() - drag.startTime;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!isTapGesture(dx, dy, elapsed)) return;
    }
    if (!solved) {
      onTapCountry(countryId);
    }
  };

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
          Drag or pinch to zoom · Zoom{' '}
          <span className="tabular-nums font-semibold">
            {zoom.toFixed(1)}×
          </span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => adjustZoom(-0.75)}
            disabled={zoom <= 1}
            aria-label="Zoom out map"
            className="min-w-[44px] min-h-[44px] border text-sm font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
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
            onClick={() => adjustZoom(0.75)}
            disabled={zoom >= 12}
            aria-label="Zoom in map"
            className="min-w-[44px] min-h-[44px] border text-sm font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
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
              className="min-h-[44px] px-3 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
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
        ref={wheelZoomRef}
        viewBox={activeViewBox}
        className="w-full h-auto block select-none touch-none cursor-grab active:cursor-grabbing"
        style={{touchAction: 'none', overscrollBehavior: 'contain'}}
        role="group"
        aria-label="Unlabeled continent map"
        onPointerDown={(e) => {
          const captureTarget = e.target instanceof SVGElement ? e.target : e.currentTarget;
          captureTarget.setPointerCapture(e.pointerId);
          pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
          if (pointersRef.current.size === 1) suppressClickRef.current = false;
          if (pointersRef.current.size === 2) {
            suppressClickRef.current = true;
            const pts = Array.from(pointersRef.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            pinchStartRef.current = {dist: Math.max(1, dist), zoom};
            if (dragRef.current) {
              dragRef.current.wasPinch = true;
            }
          } else if (pointersRef.current.size === 1) {
            pinchStartRef.current = null;
            dragRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              startPanX: pan.x,
              startPanY: pan.y,
              startTime: performance.now(),
              wasPinch: false,
            };
          }
        }}
        onPointerMove={(e) => {
          if (pointersRef.current.has(e.pointerId)) {
            pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
          }

          if (pointersRef.current.size === 2 && pinchStartRef.current) {
            const pts = Array.from(pointersRef.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const ratio = dist / pinchStartRef.current.dist;
            const nextZoom = clampZoom(pinchStartRef.current.zoom * ratio);
            setZoom(nextZoom);
            setPan((p) => clampPan(p.x, p.y, nextZoom));
            return;
          }

          const drag = dragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          const movedX = e.clientX - drag.startX;
          const movedY = e.clientY - drag.startY;
          if (Math.hypot(movedX, movedY) >= 8) suppressClickRef.current = true;
          if (zoom <= 1) return;
          const dx = movedX / zoom;
          const dy = movedY / zoom;
          setPan(clampPan(drag.startPanX + dx, drag.startPanY + dy, zoom));
        }}
        onPointerUp={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) {
            pinchStartRef.current = null;
          }
          if (dragRef.current?.pointerId === e.pointerId) {
            dragRef.current = null;
          }
        }}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          pinchStartRef.current = null;
          dragRef.current = null;
        }}
      >
        <defs>
          {mapData.paths.map((item) => (
            <pattern key={item.countryId} id={`locate-flag-${item.countryId}`} patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1">
              <image href={getFlagSrc(item.countryId)} width="1" height="1" preserveAspectRatio="none" />
            </pattern>
          ))}
        </defs>
        {/* Faint non-interactive context for non-pool and non-dataset landmasses */}
        <g aria-hidden="true" style={{pointerEvents: 'none'}}>
          {mapData.contextPaths.map((d, idx) => (
            <path
              key={`ctx-${idx}`}
              d={d}
              transform={mapData.transform}
              fill="var(--surface-muted)"
              fillOpacity={0.45}
              stroke="var(--border)"
              strokeWidth={0.5 / Math.sqrt(zoom)}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {mapData.paths.map((item) => {
          const country = countryById.get(item.countryId);
          if (!country) return null;

          const isTarget = item.countryId === targetId;
          const isSolvedTarget = solved && isTarget;
          const isHint = item.countryId === hintCountryId;
          const isWrong = wrongSet.has(item.countryId);
          const isHovered = item.countryId === hoveredId;
          const isShaking = shakeKey > 0 && item.countryId === lastWrongId;

          let fill = 'var(--map-shape)';
          if (isSolvedTarget) {
            fill = `url(#locate-flag-${item.countryId})`;
          } else if (isHint) {
            fill = 'color-mix(in srgb, var(--accent) 45%, var(--map-shape))';
          } else if (isWrong) {
            fill = `url(#locate-flag-${item.countryId})`;
          } else if (isHovered && !solved) {
            fill = 'var(--map-shape-alt)';
          }

          let stroke = 'var(--map-stroke)';
          let strokeWidth = 0.7 / Math.sqrt(zoom);
          if (isSolvedTarget || isHint) {
            stroke = 'var(--accent)';
            strokeWidth = 1.5 / Math.sqrt(zoom);
          } else if (isWrong) {
            stroke = 'var(--text)';
            strokeWidth = 1.0 / Math.sqrt(zoom);
          } else if (isHovered && !solved) {
            stroke = 'var(--text)';
            strokeWidth = 1.1 / Math.sqrt(zoom);
          }

          return (
            <g key={isShaking ? `${item.countryId}-${shakeKey}` : item.countryId}>
              <path
                d={item.d}
                transform={item.transform ?? mapData.transform}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
                className={isShaking ? 'animate-mistake-shake' : undefined}
                style={{cursor: solved ? 'default' : 'pointer'}}
                aria-label="Country on map"
                onPointerEnter={() => setHoveredId(item.countryId)}
                onPointerLeave={() => setHoveredId((prev) => (prev === item.countryId ? null : prev))}
                onClick={(e) => handleCountryClick(e, item.countryId)}
              />
              {isWrong && (
                <path d={item.d} transform={item.transform ?? mapData.transform} fill="#D92D32" fillOpacity={0.38}
                  stroke="#B4232A" strokeWidth={2 / Math.sqrt(zoom)} strokeDasharray="3 1.5"
                  strokeLinejoin="round" pointerEvents="none"/>
              )}
            </g>
          );
        })}

        {/* Thin helper rings for microstates and very small countries */}
        {mapData.paths.map((item) => {
          if (!item.centroid) return null;
          const isTiny =
            isSmallHardCountry(item.countryId) ||
            (item.size !== undefined && item.size < 9);
          if (!isTiny) return null;

          const isSolvedTarget = solved && item.countryId === targetId;
          const isHint = item.countryId === hintCountryId;
          const showVisibleRing = zoom >= 1.4 || isSolvedTarget || isHint;
          const [cx, cy] = item.centroid;
          const radius = 14 / zoom;

          return (
            <circle
              key={`ring-${item.countryId}`}
              cx={cx}
              cy={cy}
              r={radius}
              fill="transparent"
              stroke={
                isSolvedTarget || isHint
                  ? 'var(--accent)'
                  : showVisibleRing
                    ? 'var(--text-muted)'
                    : 'transparent'
              }
              strokeWidth={1 / Math.sqrt(zoom)}
              strokeDasharray={isSolvedTarget || isHint ? undefined : '2 1.5'}
              style={{
                cursor: solved ? 'default' : 'pointer',
                pointerEvents: 'all',
              }}
              aria-hidden="true"
              onPointerEnter={() => setHoveredId(item.countryId)}
              onPointerLeave={() =>
                setHoveredId((prev) => (prev === item.countryId ? null : prev))
              }
              onClick={(e) => handleCountryClick(e, item.countryId)}
            />
          );
        })}
        {mapData.paths.flatMap((item) =>
          (item.markers ?? []).map(([cx, cy], index) => {
            const isSolvedTarget = solved && item.countryId === targetId;
            const isHint = item.countryId === hintCountryId;
            return (
              <circle
                key={`poly-marker-${item.countryId}-${index}`}
                cx={cx}
                cy={cy}
                r={14 / zoom}
                fill={isSolvedTarget || isHint ? 'var(--accent)' : 'var(--map-shape-alt)'}
                fillOpacity={0.78}
                stroke="var(--map-stroke)"
                strokeWidth={1.2 / zoom}
                style={{cursor: solved ? 'default' : 'pointer', pointerEvents: 'all'}}
                onPointerEnter={() => setHoveredId(item.countryId)}
                onPointerLeave={() => setHoveredId((prev) => prev === item.countryId ? null : prev)}
                onClick={(event) => handleCountryClick(event, item.countryId)}
                aria-label={`Island group for ${countryById.get(item.countryId)?.n ?? item.countryId}`}
              />
            );
          })
        )}
        {mapData.insets.length > 0 && (
          <g aria-label="Pacific island insets">
            <rect x={MAP_WIDTH - 112} y={MAP_HEIGHT - 54} width="106" height="48" rx="6"
              fill="var(--surface)" fillOpacity="0.92" stroke="var(--border)" />
            <text x={MAP_WIDTH - 59} y={MAP_HEIGHT - 42} textAnchor="middle"
              fontSize="7" fill="var(--text-muted)">Pacific</text>
            {mapData.insets.map((inset) => {
              const isSolvedTarget = solved && inset.countryId === targetId;
              const isHint = inset.countryId === hintCountryId;
              const isWrong = wrongSet.has(inset.countryId);
              return (
                <path
                  key={inset.countryId}
                  d={inset.d}
                  transform={inset.transform}
                  fill={isSolvedTarget || isHint ? 'var(--accent)' : isWrong ? '#D92D32' : 'var(--map-shape-alt)'}
                  fillOpacity={isWrong ? 0.72 : 0.9}
                  stroke={isSolvedTarget || isHint ? 'var(--accent)' : 'var(--map-stroke)'}
                  strokeWidth={1.1 / Math.sqrt(zoom)}
                  strokeLinejoin="round"
                  style={{cursor: solved ? 'default' : 'pointer'}}
                  onPointerEnter={() => setHoveredId(inset.countryId)}
                  onPointerLeave={() => setHoveredId((prev) => prev === inset.countryId ? null : prev)}
                  onClick={(event) => handleCountryClick(event, inset.countryId)}
                  aria-label={`Select ${inset.label}`}
                  role="button"
                >
                  <title>{inset.label}</title>
                </path>
              );
            })}
            {mapData.insets.map((inset) => (
              <circle
                key={`hit-${inset.countryId}`}
                cx={inset.x}
                cy={inset.y}
                r={9}
                fill="transparent"
                pointerEvents="all"
                style={{cursor: solved ? 'default' : 'pointer'}}
                onClick={(event) => handleCountryClick(event, inset.countryId)}
                aria-label={`Select ${inset.label}`}
                role="button"
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};
