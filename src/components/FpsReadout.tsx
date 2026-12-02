import React, {useEffect, useState} from 'react';

export const FpsReadout: React.FC = () => {
  const [enabled] = useState(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === '1';
  });
  const [fps, setFps] = useState<number>(60);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    let frames = 0;
    let lastSample = performance.now();

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 500) {
        setFps(Math.round((frames * 1000) / elapsed));
        frames = 0;
        lastSample = now;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed bottom-2 right-2 z-[60] px-2 py-1 border text-[11px] font-semibold tabular-nums pointer-events-none select-none"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
        color: 'var(--text-muted)',
      }}
    >
      {fps} fps
    </div>
  );
};
