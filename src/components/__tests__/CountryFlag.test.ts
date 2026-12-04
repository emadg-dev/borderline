import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {getCountryFlagUrl} from '../CountryFlag';

describe('getCountryFlagUrl', () => {
  it('uses the local ISO3 SVG asset for Iran', () => {
    expect(getCountryFlagUrl('IR', 'IRN')).toBe('/flags/IRN.svg');
    expect(getCountryFlagUrl('ir', 'irn')).toBe('/flags/IRN.svg');
  });

  it('uses local ISO3 SVG assets for other countries', () => {
    expect(getCountryFlagUrl('FR', 'FRA')).toBe('/flags/FRA.svg');
    expect(getCountryFlagUrl('DE', 'DEU')).toBe('/flags/DEU.svg');
  });

  it('does not construct remote flag URLs when only ISO2 is provided', () => {
    expect(getCountryFlagUrl('DE')).toBe('/flags/DEU.svg');
  });

  it('pre-caches the precomputed map shapes and all manifest SVG flags in the PWA shell', () => {
    const serviceWorker = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(serviceWorker).toContain("const CACHE_NAME = 'borderline-shell-v8'");
    expect(serviceWorker).toContain("const SHAPES_URL = '/data/country-shapes.json'");
    expect(serviceWorker).toContain('SHAPES_URL,');
    expect(serviceWorker).toContain('FLAG_MANIFEST_URL,');
    expect(serviceWorker).toContain('await cache.addAll(flagUrls)');
    expect(serviceWorker).toContain('svg|png|webp|json');
  });

  it('ships all 194 local vector flags and no raster flag assets', () => {
    const flagsDir = resolve(process.cwd(), 'public/flags');
    const manifest = JSON.parse(
      readFileSync(resolve(flagsDir, 'manifest.json'), 'utf8')
    ) as string[];
    const files = readdirSync(flagsDir);
    expect(manifest).toHaveLength(194);
    expect(new Set(manifest).size).toBe(194);
    expect(manifest.every((url) => url.endsWith('.svg'))).toBe(true);
    expect(manifest.every((url) => existsSync(resolve(flagsDir, url.replace('/flags/', ''))))).toBe(true);
    expect(files.filter((file) => file.endsWith('.webp'))).toHaveLength(0);
    expect(readFileSync(resolve(flagsDir, 'IRN.svg'), 'utf8')).toContain('lion_and_sun');
  });
});
