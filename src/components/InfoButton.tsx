import React from 'react';
import {InfoIcon} from '../ui/icons';

interface InfoButtonProps {
  title: string;
  className?: string;
  onOpen: (triggerEl: HTMLElement) => void;
}

export const InfoButton: React.FC<InfoButtonProps> = ({
  title,
  className = '',
  onOpen,
}) => (
  <button
    type="button"
    aria-label={`About ${title}`}
    title={`About ${title}`}
    onClick={(event) => onOpen(event.currentTarget)}
    className={`z-10 inline-flex min-w-[36px] min-h-[36px] items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
    style={{
      color: 'var(--text-muted)',
      outlineColor: 'var(--accent)',
    }}
  >
    <InfoIcon size={18} />
  </button>
);
