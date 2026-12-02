import React, {useMemo, useRef, useState} from 'react';
import {COUNTRIES} from '../../../data';
import {type AtlasData, renderPoolCountryMap} from '../../../maps/atlas';

interface ChainMapPickerProps {
  atlas: AtlasData;
  chainIds: string[];
  targetId: string;
  hintCountryId: string | null;
  invalidCountryId: string | null;
  shakeKey: number;
}

export const ChainMapPicker: React.FC<ChainMapPickerProps> = ({
  atlas, chainIds, targetId, hintCountryId, invalidCountryId, shakeKey,
}) => {
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, {x: number; y: number}>());
  const pinchStart = useRef<{distance: number; zoom: number} | null>(null);
  const mapData = useMemo(() => renderPoolCountryMap(atlas, COUNTRIES, 480, 240, 10), [atlas]);
  const chainSet = useMemo(() => new Set(chainIds), [chainIds]);
  const viewWidth = 480 / zoom;
  const viewHeight = 240 / zoom;
  const viewBox = `${(480 - viewWidth) / 2} ${(240 - viewHeight) / 2} ${viewWidth} ${viewHeight}`;

  const updatePointer = (id: number, x: number, y: number) => {
    pointers.current.set(id, {x, y});
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart.current) setZoom(Math.max(1, Math.min(5, pinchStart.current.zoom * distance / pinchStart.current.distance)));
    }
  };

  return (
    <div className="border overflow-hidden" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
      <svg viewBox={viewBox} className="w-full h-auto block select-none" role="img" aria-label="World map showing chain progress"
        style={{touchAction: 'none'}}
        onWheel={(event) => {
          event.preventDefault();
          setZoom((value) => Math.max(1, Math.min(5, value * (event.deltaY < 0 ? 1.12 : 0.89))));
        }}
        onPointerDown={(event) => {
          const point = {x: event.clientX, y: event.clientY};
          pointers.current.set(event.pointerId, point);
          if (pointers.current.size === 2) {
            const [a, b] = Array.from(pointers.current.values());
            pinchStart.current = {distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom};
          }
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return;
          updatePointer(event.pointerId, event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          pinchStart.current = null;
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          pinchStart.current = null;
        }}
      >
        {mapData.contextPaths.map((d, index) => (
          <path key={`context-${index}`} d={d} transform={mapData.transform} fill="var(--surface-muted)" stroke="var(--border)" strokeWidth={0.55 / Math.sqrt(zoom)} pointerEvents="none" />
        ))}
        {mapData.paths.map((item) => {
          const inChain = chainSet.has(item.countryId);
          const isTarget = item.countryId === targetId;
          const isHint = item.countryId === hintCountryId;
          const isInvalid = item.countryId === invalidCountryId;
          const fill = isInvalid ? '#D95C59' : isTarget ? '#E7B85B' : isHint ? '#6A9FCB' : inChain ? '#75A98B' : 'var(--surface-muted)';
          const stroke = isInvalid || isTarget || isHint || inChain ? 'var(--text)' : 'var(--border)';
          return <path key={item.countryId} d={item.d} transform={mapData.transform} fill={fill} stroke={stroke}
            strokeWidth={(inChain || isTarget || isHint || isInvalid ? 1.15 : 0.65) / Math.sqrt(zoom)}
            strokeLinejoin="round" className={isInvalid && shakeKey > 0 ? 'animate-mistake-shake' : undefined}
            pointerEvents="none" />;
        })}
      </svg>
      <div className="px-3 py-2 border-t flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]" style={{borderColor:'var(--border)', color:'var(--text-muted)'}}>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#75A98B'}}/> Connected</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#E7B85B'}}/> Target</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#D95C59'}}/> Incorrect</span>
        <span className="ms-auto">Scroll or pinch to zoom</span>
      </div>
    </div>
  );
};
