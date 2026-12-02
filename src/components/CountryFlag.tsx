import React, {useEffect, useState} from 'react';

const FLAG_OVERRIDES_BY_ID: Record<string, string> = {
  IRN: 'https://commons.wikimedia.org/wiki/Special:FilePath/State_flag_of_Iran_(1964–1980).svg',
};

const FLAG_OVERRIDES_BY_A2: Record<string, string> = {
  IR: FLAG_OVERRIDES_BY_ID.IRN,
};

export function getCountryFlagUrl(a2: string, id?: string): string {
  const idOverride = id ? FLAG_OVERRIDES_BY_ID[id.toUpperCase()] : undefined;
  if (idOverride) return idOverride;
  const a2Override = FLAG_OVERRIDES_BY_A2[a2.toUpperCase()];
  if (a2Override) return a2Override;
  return `https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/4x3/${a2.toLowerCase()}.svg`;
}

interface CountryFlagProps {
  a2: string;
  id?: string;
  name: string;
  size?: 'sm' | 'lg';
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  a2,
  id,
  name,
  size = 'sm',
}) => {
  const [failed, setFailed] = useState(false);
  const code = a2.toUpperCase();
  const isLarge = size === 'lg';
  const sizeClass = isLarge ? 'w-14 h-[42px]' : 'w-6 h-[18px]';
  const flagUrl = getCountryFlagUrl(a2, id);

  useEffect(() => {
    setFailed(false);
  }, [flagUrl]);

  if (failed) {
    return (
      <span
        aria-label={`${name} (${code})`}
        className={`inline-flex items-center justify-center ${sizeClass} shrink-0 border font-semibold tracking-tight tabular-nums ${
          isLarge ? 'text-xs' : 'text-[10px]'
        }`}
        style={{
          backgroundColor: 'var(--surface-muted)',
          borderColor: 'var(--border)',
          borderRadius: '4px',
          color: 'var(--text-muted)',
        }}
      >
        {code}
      </span>
    );
  }

  return (
    <img
      src={flagUrl}
      alt={`${name} flag`}
      width={isLarge ? 56 : 24}
      height={isLarge ? 42 : 18}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 object-cover border`}
      style={{
        borderColor: 'var(--border)',
        borderRadius: isLarge ? '4px' : '3px',
      }}
    />
  );
};
