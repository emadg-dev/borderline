import React from 'react';
import {getRemainingLives} from '../../modes/lives';
import type {MistakesLimit} from '../../types/game';

interface LivesIndicatorProps {
  mistakesUsed: number;
  mistakesAllowed: MistakesLimit;
}

export const LivesIndicator: React.FC<LivesIndicatorProps> = ({
  mistakesUsed,
  mistakesAllowed,
}) => {
  const remaining = getRemainingLives(mistakesUsed, mistakesAllowed);

  const ariaLabel =
    remaining === 'unlimited'
      ? 'Unlimited lives'
      : `${remaining} of ${mistakesAllowed} ${mistakesAllowed === 1 ? 'life' : 'lives'} remaining`;

  return (
    <div
      role="status"
      aria-label={ariaLabel}
      title={ariaLabel}
      className="px-3 py-1.5 border text-end"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
      }}
    >
      <div
        className="text-[11px] leading-none"
        style={{color: 'var(--text-muted)'}}
      >
        Lives
      </div>
      {mistakesAllowed === 'unlimited' || remaining === 'unlimited' ? (
        <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
          ∞
        </div>
      ) : (
        <div
          className="flex items-center justify-end gap-1 mt-1.5"
          aria-hidden="true"
        >
          {Array.from({length: mistakesAllowed}, (_, idx) => {
            const active = idx < remaining;
            return (
              <span
                key={idx}
                className="w-2.5 h-2.5 rounded-full border"
                style={{
                  backgroundColor: active ? 'var(--text)' : 'transparent',
                  borderColor: active ? 'var(--text)' : 'var(--border)',
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
