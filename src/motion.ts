import {useCallback, useEffect, useState} from 'react';
import type {AnimationMode} from './types/game';

export type ResolvedMotionMode = 'full' | 'reduced' | 'off';

export interface MotionTokens {
  dInstant: number;
  dFast: number;
  dBase: number;
  dSlow: number;
  easeStandard: string;
  easeOut: string;
  easeIn: string;
  easePop: string;
}

const DEFAULT_TOKENS: MotionTokens = {
  dInstant: 80,
  dFast: 140,
  dBase: 220,
  dSlow: 320,
  easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
  easeOut: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
  easeIn: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
  easePop: 'cubic-bezier(0.34, 1.3, 0.64, 1)',
};

const MOTION_EVENT = 'borderline:motionchange';

function parseDurationMs(raw: string, fallback: number): number {
  const value = raw.trim();
  if (!value) return fallback;
  if (value.endsWith('ms')) {
    const parsed = Number.parseFloat(value.slice(0, -2));
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  if (value.endsWith('s')) {
    const parsed = Number.parseFloat(value.slice(0, -1));
    return Number.isFinite(parsed) ? parsed * 1000 : fallback;
  }
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function readMotionTokens(): MotionTokens {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return DEFAULT_TOKENS;
  }
  const styles = getComputedStyle(document.documentElement);
  return {
    dInstant: parseDurationMs(
      styles.getPropertyValue('--d-instant'),
      DEFAULT_TOKENS.dInstant
    ),
    dFast: parseDurationMs(
      styles.getPropertyValue('--d-fast'),
      DEFAULT_TOKENS.dFast
    ),
    dBase: parseDurationMs(
      styles.getPropertyValue('--d-base'),
      DEFAULT_TOKENS.dBase
    ),
    dSlow: parseDurationMs(
      styles.getPropertyValue('--d-slow'),
      DEFAULT_TOKENS.dSlow
    ),
    easeStandard:
      styles.getPropertyValue('--ease-standard').trim() ||
      DEFAULT_TOKENS.easeStandard,
    easeOut:
      styles.getPropertyValue('--ease-out').trim() || DEFAULT_TOKENS.easeOut,
    easeIn:
      styles.getPropertyValue('--ease-in').trim() || DEFAULT_TOKENS.easeIn,
    easePop:
      styles.getPropertyValue('--ease-pop').trim() || DEFAULT_TOKENS.easePop,
  };
}

export function resolveMotionMode(setting: AnimationMode): ResolvedMotionMode {
  if (setting === 'full' || setting === 'reduced' || setting === 'off') {
    return setting;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'reduced';
  }
  return 'full';
}

export function getRootMotionMode(): ResolvedMotionMode {
  if (typeof document === 'undefined') return 'full';
  const attr = document.documentElement.getAttribute('data-motion');
  if (attr === 'full' || attr === 'reduced' || attr === 'off') {
    return attr;
  }
  return resolveMotionMode('system');
}

export function applyMotionToRoot(setting: AnimationMode): ResolvedMotionMode {
  const resolved = resolveMotionMode(setting);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-motion', resolved);
    window.dispatchEvent(new CustomEvent(MOTION_EVENT, {detail: resolved}));
  }
  return resolved;
}

export function finishAnimations(container?: HTMLElement | null): void {
  if (typeof document === 'undefined') return;
  const target: HTMLElement | Document = container ?? document;
  if (typeof target.getAnimations !== 'function') return;
  for (const anim of target.getAnimations({subtree: true})) {
    try {
      anim.finish();
    } catch {
      anim.cancel();
    }
  }
}

export interface RunMotionOptions extends KeyframeAnimationOptions {
  reducedKeyframes?: Keyframe[];
  reducedDuration?: number;
}

function toOpacityOnlyKeyframes(
  keyframes: Keyframe[] | PropertyIndexedKeyframes
): Keyframe[] | null {
  if (!Array.isArray(keyframes)) {
    if ('opacity' in keyframes && keyframes.opacity !== undefined) {
      return [{opacity: 0}, {opacity: 1}];
    }
    return null;
  }
  const opacityFrames = keyframes
    .filter((frame) => frame.opacity !== undefined)
    .map((frame) => ({
      opacity: frame.opacity,
      ...(frame.offset !== undefined ? {offset: frame.offset} : {}),
    }));
  return opacityFrames.length >= 2 ? opacityFrames : null;
}

export function runMotion(
  el: HTMLElement | null,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: RunMotionOptions,
  mode: ResolvedMotionMode = getRootMotionMode()
): Animation | null {
  if (!el || typeof el.animate !== 'function') return null;
  if (mode === 'off') return null;

  const {reducedKeyframes, reducedDuration, ...waapiOptions} = options;

  let finalKeyframes: Keyframe[] | PropertyIndexedKeyframes = keyframes;
  const finalOptions: KeyframeAnimationOptions = {...waapiOptions};

  if (mode === 'reduced') {
    const nextFrames = reducedKeyframes ?? toOpacityOnlyKeyframes(keyframes);
    if (!nextFrames) return null;
    finalKeyframes = nextFrames;
    const rawDuration =
      typeof reducedDuration === 'number'
        ? reducedDuration
        : typeof finalOptions.duration === 'number'
          ? finalOptions.duration
          : 120;
    finalOptions.duration = Math.min(rawDuration, 120);
    finalOptions.easing = readMotionTokens().easeOut;
  }

  const animatesTransform = Array.isArray(finalKeyframes)
    ? finalKeyframes.some((frame) => frame.transform !== undefined)
    : 'transform' in finalKeyframes;

  if (animatesTransform) {
    el.style.willChange = 'transform';
  }

  const anim = el.animate(finalKeyframes, finalOptions);
  const cleanupWillChange = () => {
    if (animatesTransform) {
      el.style.willChange = '';
    }
  };
  anim.addEventListener('finish', cleanupWillChange, {once: true});
  anim.addEventListener('cancel', cleanupWillChange, {once: true});
  return anim;
}

export function useMotion() {
  const [mode, setMode] = useState<ResolvedMotionMode>(() => getRootMotionMode());
  const [tokens, setTokens] = useState<MotionTokens>(() => readMotionTokens());

  useEffect(() => {
    const sync = () => {
      setMode(getRootMotionMode());
      setTokens(readMotionTokens());
    };

    sync();
    window.addEventListener(MOTION_EVENT, sync);
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    media?.addEventListener('change', sync);
    return () => {
      window.removeEventListener(MOTION_EVENT, sync);
      media?.removeEventListener('change', sync);
    };
  }, []);

  const animate = useCallback(
    (
      el: HTMLElement | null,
      keyframes: Keyframe[] | PropertyIndexedKeyframes,
      options: RunMotionOptions
    ) => runMotion(el, keyframes, options, mode),
    [mode]
  );

  const finishAll = useCallback((container?: HTMLElement | null) => {
    finishAnimations(container);
  }, []);

  return {
    mode,
    tokens,
    isReduced: mode === 'reduced',
    isOff: mode === 'off',
    animate,
    finishAll,
  };
}
