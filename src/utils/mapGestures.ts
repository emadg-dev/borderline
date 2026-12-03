import {useEffect, useRef} from 'react';

/**
 * Captures wheel and trackpad-pinch gestures on the map with a non-passive
 * native listener so Chromium never turns Ctrl+wheel trackpad pinches into
 * page-level zoom. The callback receives the wheel delta (negative = zoom in).
 */
export function useMapWheelZoom(onZoom: (deltaY: number) => void) {
  const elementRef = useRef<SVGSVGElement | null>(null);
  const callbackRef = useRef(onZoom);
  callbackRef.current = onZoom;

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 0.01) return;
      event.preventDefault();
      event.stopPropagation();
      callbackRef.current(event.deltaY);
    };

    element.addEventListener('wheel', handleWheel, {passive: false});
    return () => element.removeEventListener('wheel', handleWheel);
  }, []);

  return elementRef;
}
