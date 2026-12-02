import React, {useMemo, useRef, useState} from 'react';
import {COUNTRIES} from '../../../data';
import {type AtlasData, renderPoolCountryMap} from '../../../maps/atlas';

interface GrowMapPickerProps {
  atlas: AtlasData;
  groupIds: string[];
  hintCountryId: string | null;
  lastAddedCountryId: string | null;
  invalidCountryId: string | null;
  shakeKey: number;
}

export const GrowMapPicker: React.FC<GrowMapPickerProps> = ({
  atlas, groupIds, hintCountryId, lastAddedCountryId, invalidCountryId, shakeKey,
}) => {
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, {x: number; y: number}>());
  const pinchStart = useRef<{distance: number; zoom: number} | null>(null);
  const mapData = useMemo(() => renderPoolCountryMap(atlas, COUNTRIES, 480, 240, 10), [atlas]);
  const groupSet = useMemo(() => new Set(groupIds), [groupIds]);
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
    <div className="border overflow-hidden" style={{backgroundColor:'var(--surface)', borderColor:'var(--border)', borderRadius:'var(--radius)'}}>
      <svg viewBox={viewBox} className="w-full h-auto block select-none" role="img" aria-label="World map showing growth progress"
        style={{touchAction:'none'}}
        onWheel={(event) => {
          event.preventDefault();
          setZoom((value) => Math.max(1, Math.min(5, value * (event.deltaY < 0 ? 1.12 : 0.89))));
        }}
        onPointerDown={(event) => {
          pointers.current.set(event.pointerId, {x:event.clientX, y:event.clientY});
          if (pointers.current.size === 2) {
            const [a,b] = Array.from(pointers.current.values());
            pinchStart.current = {distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)), zoom};
          }
        }}
        onPointerMove={(event) => {
          if (pointers.current.has(event.pointerId)) updatePointer(event.pointerId,event.clientX,event.clientY);
        }}
        onPointerUp={(event) => {pointers.current.delete(event.pointerId); pinchStart.current = null;}}
        onPointerCancel={(event) => {pointers.current.delete(event.pointerId); pinchStart.current = null;}}
      >
        {mapData.contextPaths.map((d, index) => (
          <path key={`context-${index}`} d={d} transform={mapData.transform} fill="var(--surface-muted)" stroke="var(--border)" strokeWidth={0.55 / Math.sqrt(zoom)} pointerEvents="none" />
        ))}
        {mapData.paths.map((item) => {
          const inGroup = groupSet.has(item.countryId);
          const isHint = item.countryId === hintCountryId;
          const isLast = item.countryId === lastAddedCountryId;
          const isInvalid = item.countryId === invalidCountryId;
          const fill = isInvalid ? '#D95C59' : isHint ? '#6A9FCB' : inGroup ? '#75A98B' : 'var(--surface-muted)';
          return <path key={item.countryId} d={item.d} transform={mapData.transform} fill={fill}
            stroke={isInvalid || isHint || isLast || inGroup ? 'var(--text)' : 'var(--border)'}
            strokeWidth={(isInvalid || isHint || isLast || inGroup ? 1.1 : 0.65) / Math.sqrt(zoom)}
            strokeLinejoin="round" className={isInvalid && shakeKey > 0 ? 'animate-mistake-shake' : undefined}
            pointerEvents="none"/>;
        })}
      </svg>
      <div className="px-3 py-2 border-t flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]" style={{borderColor:'var(--border)', color:'var(--text-muted)'}}>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#75A98B'}}/> In group</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#6A9FCB'}}/> Hint</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{background:'#D95C59'}}/> Incorrect</span>
        <span className="ms-auto">Scroll or pinch to zoom</span>
      </div>
    </div>
  );
};
