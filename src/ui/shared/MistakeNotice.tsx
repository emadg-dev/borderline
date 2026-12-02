import React from 'react';
import {AlertIcon, CheckIcon} from '../../components/Icons';

interface MistakeNoticeProps {
  message: string | null;
  tone?: 'neutral' | 'success' | 'error';
}

export const MistakeNotice: React.FC<MistakeNoticeProps> = ({
  message,
  tone = 'neutral',
}) => {
  if (!message) return null;

  const bg =
    tone === 'success'
      ? 'var(--state-correct)'
      : tone === 'error'
        ? 'var(--state-wrong)'
        : 'var(--surface-muted)';
  const borderColor =
    tone === 'success'
      ? 'var(--state-correct)'
      : tone === 'error'
        ? 'var(--state-wrong)'
        : 'var(--border)';

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-3.5 py-2.5 border flex items-center gap-2.5 text-xs leading-snug"
      style={{
        backgroundColor: bg,
        borderColor,
        borderRadius: 'var(--radius)',
        color: 'var(--text)',
      }}
    >
      {tone === 'success' ? (
        <CheckIcon className="w-4 h-4 shrink-0" />
      ) : (
        <AlertIcon className="w-4 h-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
};
