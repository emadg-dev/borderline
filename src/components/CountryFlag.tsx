import React, {useEffect, useState} from 'react';
import {COUNTRIES} from '../data';
import {
  getCachedFlag,
  getFlagSrc,
  isFlagMissing,
  preloadFlag,
} from '../utils/flagCache';

interface CountryFlagProps {
  a2: string;
  id?: string;
  name: string;
  size?: 'sm' | 'lg';
}

export function getCountryFlagUrl(a2: string, id?: string): string {
  const countryId = id ?? COUNTRIES.find(
    (country) => country.a2.toUpperCase() === a2.toUpperCase()
  )?.id ?? a2;
  return getFlagSrc(countryId);
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  a2,
  id,
  name,
  size = 'sm',
}) => {
  const iso3 = (id ?? COUNTRIES.find(
    (country) => country.a2.toUpperCase() === a2.toUpperCase()
  )?.id ?? a2).toUpperCase();
  const iso2 = a2.toUpperCase();
  const isLarge = size === 'lg';
  const width = isLarge ? 56 : 24;
  const height = iso3 === 'IRN'
    ? width * 4 / 7
    : (isLarge ? 42 : 18);
  const [ready, setReady] = useState(() => Boolean(getCachedFlag(iso3)));
  const [failed, setFailed] = useState(() => isFlagMissing(iso3));

  useEffect(() => {
    let active = true;
    const cached = getCachedFlag(iso3);
    if (cached) {
      setReady(true);
      setFailed(false);
    } else {
      setReady(false);
      setFailed(isFlagMissing(iso3));
      void preloadFlag(iso3).then((image) => {
        if (!active) return;
        setReady(Boolean(image));
        setFailed(!image);
      });
    }
    return () => {
      active = false;
    };
  }, [iso3]);

  return (
    <span
      className="country-flag-frame inline-flex shrink-0 items-center justify-center overflow-hidden"
      style={{
        width,
        height,
        aspectRatio: iso3 === 'IRN' ? '7 / 4' : '4 / 3',
        border: '1px solid var(--border)',
        borderRadius: isLarge ? '4px' : '3px',
        backgroundColor: 'var(--surface-muted)',
      }}
      role="img"
      aria-label={failed ? `${name} (${iso2})` : `${name} flag`}
    >
      {failed ? (
        <span
          className={`inline-flex h-full w-full items-center justify-center font-semibold tracking-tight tabular-nums ${isLarge ? 'text-xs' : 'text-[10px]'}`}
          style={{color: 'var(--text-muted)'}}
          aria-hidden="true"
        >
          {iso2}
        </span>
      ) : (
        <img
          src={getFlagSrc(iso3)}
          alt=""
          width={width}
          height={height}
          decoding="async"
          draggable={false}
          onLoad={() => setReady(true)}
          onError={() => setFailed(true)}
          className="block h-full w-full object-fill"
          style={{visibility: ready ? 'visible' : 'hidden'}}
        />
      )}
    </span>
  );
};
