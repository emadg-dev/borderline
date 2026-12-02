import React, {useState} from 'react';

interface CountryFlagProps {
  a2: string;
  name: string;
  size?: 'sm' | 'lg';
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  a2,
  name,
  size = 'sm',
}) => {
  const [failed, setFailed] = useState(false);
  const code = a2.toUpperCase();
  const isLarge = size === 'lg';
  const sizeClass = isLarge ? 'w-14 h-[42px]' : 'w-6 h-[18px]';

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
      src={`https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/4x3/${a2.toLowerCase()}.svg`}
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
