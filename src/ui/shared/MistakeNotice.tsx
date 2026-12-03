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
      ? 'var(--success-bg)'
      : tone === 'error'
        ? 'var(--danger-bg)'
        : 'var(--surface-muted)';
  const borderColor =
    tone === 'success'
      ? 'var(--success-border)'
      : tone === 'error'
        ? 'var(--danger-border)'
        : 'var(--border)';
  const textColor =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'error'
        ? 'var(--danger)'
        : 'var(--text)';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className="ui-status flex items-center gap-2.5"
      style={{
        backgroundColor: bg,
        borderColor,
        color: textColor,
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
