import type {Country} from '../types/game';

const flagCache = new Map<string, HTMLImageElement>();
const pendingFlags = new Map<string, Promise<HTMLImageElement | null>>();
const missingFlags = new Set<string>();

export function getFlagSrc(iso3: string): string {
  return `/flags/${iso3.toUpperCase()}.webp`;
}

export function getCachedFlag(iso3: string): HTMLImageElement | undefined {
  return flagCache.get(iso3.toUpperCase());
}

export function isFlagMissing(iso3: string): boolean {
  return missingFlags.has(iso3.toUpperCase());
}

export function preloadFlag(iso3: string): Promise<HTMLImageElement | null> {
  const code = iso3.toUpperCase();
  const cached = flagCache.get(code);
  if (cached) return Promise.resolve(cached);

  const pending = pendingFlags.get(code);
  if (pending) return pending;
  if (missingFlags.has(code)) return Promise.resolve(null);

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      flagCache.set(code, image);
      resolve(image);
    };
    image.onerror = () => {
      missingFlags.add(code);
      resolve(null);
    };
    image.src = getFlagSrc(code);

    if (typeof image.decode === 'function') {
      image.decode().then(() => {
        flagCache.set(code, image);
        resolve(image);
      }).catch(() => {
        // onerror handles missing files; some browsers reject decode while loading.
      });
    }
  }).finally(() => {
    pendingFlags.delete(code);
  });

  pendingFlags.set(code, promise);
  return promise;
}

export async function preloadCountryFlags(countries: readonly (Country | string)[]): Promise<void> {
  await Promise.all(
    countries.map((country) => preloadFlag(typeof country === 'string' ? country : country.id))
  );
}

export function scheduleCountryFlagPreload(countries: readonly (Country | string)[]): void {
  const preload = () => {
    void preloadCountryFlags(countries);
  };

  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(preload);
  } else {
    setTimeout(preload, 0);
  }
}

export function clearFlagCacheForTests(): void {
  flagCache.clear();
  pendingFlags.clear();
  missingFlags.clear();
}
