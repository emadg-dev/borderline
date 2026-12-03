import React, {useMemo, useRef, useState} from 'react';
import {COUNTRIES} from '../../../data';
import {type AtlasData, renderPoolCountryMap} from '../../../maps/atlas';
import {getFlagSrc} from '../../../utils/flagCache';
import {useMapWheelZoom} from '../../../utils/mapGestures';

interface ChainMapPickerProps {
  atlas: AtlasData;
  chainIds: string[];
  targetId: string;
  hintCountryId: string | null;
  invalidCountryId: string | null;
  shakeKey: number;
}

const MAP_WIDTH = 480;
const MAP_HEIGHT = 240;

export const ChainMapPicker: React.FC<ChainMapPickerProps> = ({
  atlas, chainIds, targetId, hintCountryId, invalidCountryId, shakeKey,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x: 0, y: 0});
  const pointers = useRef(new Map<number, {x: number; y: number}>());
  const pinchStart = useRef<{distance: number; zoom: number} | null>(null);
  const dragStart = useRef<{id: number; x: number; y: number; panX: number; panY: number} | null>(null);
  const mapData = useMemo(() => renderPoolCountryMap(atlas, COUNTRIES, MAP_WIDTH, MAP_HEIGHT, 10), [atlas]);
  const chainSet = useMemo(() => new Set(chainIds), [chainIds]);
  const wheelZoomRef = useMapWheelZoom((deltaY) => {
    const next = Math.max(1, Math.min(12, zoom * (deltaY < 0 ? 1.12 : 0.89)));
    setZoom(next);
    setPan((current) => clampPan(current.x, current.y, next));
  });
  const clampPan = (x: number, y: number, scale: number) => ({
    x: Math.max(-(MAP_WIDTH * (scale - 1)) / 2, Math.min((MAP_WIDTH * (scale - 1)) / 2, x)),
    y: Math.max(-(MAP_HEIGHT * (scale - 1)) / 2, Math.min((MAP_HEIGHT * (scale - 1)) / 2, y)),
  });
  const adjustZoom = (delta: number) => {
    setZoom((current) => {
      const next = Math.max(1, Math.min(12, current + delta));
      setPan((position) => clampPan(position.x, position.y, next));
      return next;
    });
  };
  const resetView = () => { setZoom(1); setPan({x: 0, y: 0}); };
  const viewWidth = MAP_WIDTH / zoom;
  const viewHeight = MAP_HEIGHT / zoom;
  const viewBox = `${(MAP_WIDTH - viewWidth) / 2 - pan.x / zoom} ${(MAP_HEIGHT - viewHeight) / 2 - pan.y / zoom} ${viewWidth} ${viewHeight}`;

  return (
    <div className="border overflow-hidden" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
      <div className="px-3 py-2 border-b flex items-center justify-between gap-2" style={{backgroundColor:"var(--surface-muted)",borderColor:"var(--border)"}}>
        <span className="text-xs" style={{color:"var(--text-muted)"}}>Chain map controls</span>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => adjustZoom(-0.75)} disabled={zoom <= 1} aria-label="Zoom out map" className="min-w-[44px] min-h-[44px] border text-lg font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor:"var(--surface)",borderColor:"var(--border)",borderRadius:"var(--radius)",outlineColor:"var(--accent)"}}>−</button>
          <span className="min-w-[3.5rem] text-center text-xs font-semibold tabular-nums" aria-live="polite">{zoom.toFixed(1)}×</span>
          <button type="button" onClick={() => adjustZoom(0.75)} disabled={zoom >= 12} aria-label="Zoom in map" className="min-w-[44px] min-h-[44px] border text-lg font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor:"var(--surface)",borderColor:"var(--border)",borderRadius:"var(--radius)",outlineColor:"var(--accent)"}}>+</button>
          <button type="button" onClick={resetView} disabled={zoom <= 1} aria-label="Reset map view" className="min-h-[44px] px-3 border text-xs font-semibold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor:"var(--surface)",borderColor:"var(--border)",borderRadius:"var(--radius)",outlineColor:"var(--accent)"}}>Reset</button>
        </div>
      </div>
      <svg ref={wheelZoomRef} viewBox={viewBox} className="w-full h-auto block select-none touch-none" role="img" aria-label="World map showing chain progress"
        style={{touchAction: 'none', overscrollBehavior: 'contain', cursor: zoom > 1 ? 'grab' : 'zoom-in'}}
        onPointerDown={(event) => {
          if (event.button !== 0 && event.pointerType === 'mouse') return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, {x: event.clientX, y: event.clientY});
          if (pointers.current.size === 2) {
            const [a, b] = Array.from(pointers.current.values());
            pinchStart.current = {distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom};
            dragStart.current = null;
          } else {
            dragStart.current = {id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y};
          }
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return;
          pointers.current.set(event.pointerId, {x: event.clientX, y: event.clientY});
          if (pointers.current.size === 2 && pinchStart.current) {
            const [a, b] = Array.from(pointers.current.values());
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            const next = Math.max(1, Math.min(12, pinchStart.current.zoom * distance / pinchStart.current.distance));
            setZoom(next);
            setPan((current) => clampPan(current.x, current.y, next));
            return;
          }
          const drag = dragStart.current;
          if (!drag || drag.id !== event.pointerId || zoom <= 1) return;
          setPan(clampPan(drag.panX + event.clientX - drag.x, drag.panY + event.clientY - drag.y, zoom));
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinchStart.current = null;
          if (dragStart.current?.id === event.pointerId) dragStart.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          pinchStart.current = null;
          dragStart.current = null;
        }}
      >
        <defs>{mapData.paths.map((item) => <pattern key={item.countryId} id={`chain-flag-${item.countryId}`} patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1"><image href={getFlagSrc(item.countryId)} width="1" height="1" preserveAspectRatio="xMidYMid slice" /></pattern>)}</defs>
        {mapData.contextPaths.map((d, index) => (
          <path key={`context-${index}`} d={d} transform={mapData.transform} fill="var(--surface-muted)" stroke="var(--border)" strokeWidth={0.55 / Math.sqrt(zoom)} pointerEvents="none" />
        ))}
        {mapData.paths.map((item) => {
          const inChain = chainSet.has(item.countryId);
          const isTarget = item.countryId === targetId;
          const isHint = item.countryId === hintCountryId;
          const isInvalid = item.countryId === invalidCountryId;
          const fill = isInvalid || isTarget || inChain ? `url(#chain-flag-${item.countryId})` : isHint ? '#6A9FCB' : 'var(--surface-muted)';
          const stroke = isInvalid || isTarget || isHint || inChain ? 'var(--text)' : 'var(--border)';
          return (
            <g key={item.countryId}>
              <path d={item.d} transform={mapData.transform} fill={fill} stroke={stroke}
                strokeWidth={(inChain || isTarget || isHint || isInvalid ? 1.15 : 0.65) / Math.sqrt(zoom)}
                strokeLinejoin="round" className={isInvalid && shakeKey > 0 ? 'animate-mistake-shake' : undefined}
                pointerEvents="none" />
              {isInvalid && (
                <path d={item.d} transform={mapData.transform} fill="#D92D32" fillOpacity={0.38}
                  stroke="#B4232A" strokeWidth={2 / Math.sqrt(zoom)} strokeDasharray={`3 1.5`}
                  strokeLinejoin="round" pointerEvents="none" />
              )}
            </g>
          );
        })}
      </svg>
      <div className="px-3 py-2 border-t flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]" style={{borderColor:'var(--border)', color:'var(--text-muted)'}}>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#75A98B'}}/> Connected</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#E7B85B'}}/> Target</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#D95C59'}}/> Incorrect</span>
        <span className="ms-auto">Drag to move · Scroll or pinch to zoom</span>
      </div>
    </div>
  );
};
