import React, {useRef} from 'react';
import {CloseIcon} from './Icons';
import {ModalSheet} from './ModalSheet';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  primaryLabel: string;
  secondaryLabel?: string;
  onPrimary: () => void;
  onSecondary?: () => void;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  primaryLabel,
  secondaryLabel,
  onPrimary,
  onSecondary,
  onClose,
}) => {
  const primaryBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      labelledBy="dialog-title"
      describedBy="dialog-description"
      variant="dialog"
      maxWidthClass="max-w-sm"
      initialFocusRef={primaryBtnRef}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id="dialog-title" className="text-lg font-semibold leading-snug">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="ui-control min-w-[44px] min-h-[44px] -mt-2 -me-2 flex items-center justify-center border-transparent focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              borderRadius: 'var(--radius)',
              color: 'var(--text-muted)',
              outlineColor: 'var(--accent)',
            }}
          >
            <CloseIcon />
          </button>
        </div>

        <p
          id="dialog-description"
          className="mt-2 text-sm leading-relaxed"
          style={{color: 'var(--text-muted)'}}
        >
          {description}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="ui-control min-h-[44px] px-4 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              {secondaryLabel}
            </button>
          )}
          <button
            ref={primaryBtnRef}
            type="button"
            onClick={onPrimary}
            className="ui-control min-h-[44px] px-4 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--accent)',
              borderRadius: 'var(--radius)',
              color: 'var(--accent-text)',
              outlineColor: 'var(--accent)',
            }}
          >
            {primaryLabel}
          </button>
        </div>
      </div>
    </ModalSheet>
  );
};
