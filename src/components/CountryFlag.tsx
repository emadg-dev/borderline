import React, {useState} from 'react';

interface CountryFlagProps {
  a2: string;
  name: string;
}

export const CountryFlag: React.FC<CountryFlagProps> = ({a2, name}) => {
  const [failed, setFailed] = useState(false);
  const code = a2.toUpperCase();

  if (failed) {
    return (
      <span
        aria-label={`${name} (${code})`}
        className="inline-flex items-center justify-center w-6 h-[18px] shrink-0 border text-[10px] font-semibold tracking-tight tabular-nums"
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
      width={24}
      height={18}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-6 h-[18px] shrink-0 object-cover border"
      style={{
        borderColor: 'var(--border)',
        borderRadius: '3px',
      }}
    />
  );
};
