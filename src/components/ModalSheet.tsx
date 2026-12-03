import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {useMotion} from '../motion';

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  variant?: 'sheet' | 'dialog';
  maxWidthClass?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getDialogFocusables(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
      getComputedStyle(element).visibility !== 'hidden'
  );
}

const DRAG_DISMISS_RATIO = 0.3;
const DRAG_DISMISS_VELOCITY = 0.5;

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(min-width: 640px)').matches;
}

export const ModalSheet: React.FC<ModalSheetProps> = ({
  open,
  onClose,
  labelledBy,
  describedBy,
  variant = 'sheet',
  maxWidthClass = 'sm:max-w-md',
  initialFocusRef,
  returnFocusRef,
  children,
}) => {
  const {mode, tokens, animate, finishAll} = useMotion();
  const [rendered, setRendered] = useState(open);

  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const closeAnimTokenRef = useRef(0);

  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    offsetY: number;
  } | null>(null);

  if (open && !rendered) {
    setRendered(true);
  }

  useLayoutEffect(() => {
    const scrim = scrimRef.current;
    const panel = panelRef.current;
    if (!rendered || !scrim || !panel) return;

    const desktop = variant === 'dialog' || isDesktopViewport();

    if (open) {
      closeAnimTokenRef.current += 1;
      const isFreshOpen = !wasOpenRef.current;
      wasOpenRef.current = true;

      if (isFreshOpen) {
        finishAll(scrim);
        finishAll(panel);
        panel.style.transform = '';
        panel.style.opacity = '';
        scrim.style.opacity = '';

        animate(
          scrim,
          [{opacity: 0}, {opacity: 1}],
          {
            duration: tokens.dBase,
            easing: tokens.easeOut,
            fill: 'forwards',
          }
        );

        if (desktop) {
          animate(
            panel,
            [
              {opacity: 0, transform: 'scale(0.98)'},
              {opacity: 1, transform: 'scale(1)'},
            ],
            {
              duration: tokens.dBase,
              easing: tokens.easeOut,
              fill: 'forwards',
              reducedKeyframes: [{opacity: 0}, {opacity: 1}],
              reducedDuration: tokens.dBase,
            }
          );
        } else {
          animate(
            panel,
            [
              {transform: 'translate3d(0, 100%, 0)'},
              {transform: 'translate3d(0, 0, 0)'},
            ],
            {
              duration: tokens.dSlow,
              easing: tokens.easeOut,
              fill: 'forwards',
              reducedKeyframes: [{opacity: 0}, {opacity: 1}],
              reducedDuration: tokens.dBase,
            }
          );
        }
      }
      return;
    }

    if (!wasOpenRef.current) {
      setRendered(false);
      return;
    }

    wasOpenRef.current = false;
    const closeToken = ++closeAnimTokenRef.current;

    if (mode === 'off') {
      setRendered(false);
      return;
    }

    finishAll(scrim);
    finishAll(panel);

    const currentOffset = dragStateRef.current?.offsetY ?? 0;
    dragStateRef.current = null;

    const scrimAnim = animate(
      scrim,
      [{opacity: 1}, {opacity: 0}],
      {
        duration: tokens.dBase,
        easing: tokens.easeIn,
        fill: 'forwards',
      }
    );

    const panelAnim = desktop
      ? animate(
          panel,
          [
            {opacity: 1, transform: 'scale(1)'},
            {opacity: 0, transform: 'scale(0.98)'},
          ],
          {
            duration: tokens.dBase,
            easing: tokens.easeIn,
            fill: 'forwards',
            reducedKeyframes: [{opacity: 1}, {opacity: 0}],
            reducedDuration: tokens.dBase,
          }
        )
      : animate(
          panel,
          [
            {transform: `translate3d(0, ${currentOffset}px, 0)`},
            {transform: 'translate3d(0, 100%, 0)'},
          ],
          {
            duration: tokens.dBase,
            easing: tokens.easeIn,
            fill: 'forwards',
            reducedKeyframes: [{opacity: 1}, {opacity: 0}],
            reducedDuration: tokens.dBase,
          }
        );

    const waitAnim = panelAnim ?? scrimAnim;
    if (!waitAnim) {
      setRendered(false);
      return;
    }

    waitAnim.finished
      .then(() => {
        if (closeAnimTokenRef.current === closeToken) {
          setRendered(false);
        }
      })
      .catch(() => {
        if (closeAnimTokenRef.current === closeToken) {
          setRendered(false);
        }
      });
  }, [open, rendered, variant, mode, tokens, animate, finishAll]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTarget = initialFocusRef?.current;
    if (focusTarget) {
      focusTarget.focus();
    } else if (panelRef.current) {
      const firstFocusable = getDialogFocusables(panelRef.current)[0];
      (firstFocusable ?? panelRef.current).focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = getDialogFocusables(panelRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const returnTarget = returnFocusRef?.current ?? previousFocusRef.current;
      returnTarget?.focus();
    };
  }, [open, onClose, initialFocusRef, returnFocusRef]);

  if (!rendered) return null;

  const isSheetMode = variant === 'sheet';

  const handleHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSheetMode || isDesktopViewport() || mode !== 'full') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const panel = panelRef.current;
    if (!panel) return;
    finishAll(panel);
    e.currentTarget.setPointerCapture(e.pointerId);
    panel.style.willChange = 'transform';
    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
      offsetY: 0,
    };
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const panel = panelRef.current;
    if (!drag || !panel || drag.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dt = now - drag.lastTime;
    if (dt > 0) {
      drag.velocity = (e.clientY - drag.lastY) / dt;
    }
    drag.lastY = e.clientY;
    drag.lastTime = now;
    const offsetY = Math.max(0, e.clientY - drag.startY);
    drag.offsetY = offsetY;
    panel.style.transform = `translate3d(0, ${offsetY}px, 0)`;
  };

  const handleHandlePointerUpOrCancel = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const drag = dragStateRef.current;
    const panel = panelRef.current;
    if (!drag || !panel || drag.pointerId !== e.pointerId) return;

    const panelHeight = panel.getBoundingClientRect().height || 1;
    const shouldDismiss =
      drag.offsetY > panelHeight * DRAG_DISMISS_RATIO ||
      drag.velocity > DRAG_DISMISS_VELOCITY;

    if (shouldDismiss) {
      onClose();
      return;
    }

    const fromY = drag.offsetY;
    dragStateRef.current = null;
    if (fromY <= 0) {
      panel.style.transform = '';
      panel.style.willChange = '';
      return;
    }

    const springAnim = animate(
      panel,
      [
        {transform: `translate3d(0, ${fromY}px, 0)`},
        {transform: 'translate3d(0, 0, 0)'},
      ],
      {
        duration: tokens.dBase,
        easing: tokens.easeOut,
      }
    );
    if (springAnim) {
      springAnim.finished
        .then(() => {
          panel.style.transform = '';
          panel.style.willChange = '';
        })
        .catch(() => {
          panel.style.transform = '';
          panel.style.willChange = '';
        });
    } else {
      panel.style.transform = '';
      panel.style.willChange = '';
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center ${
        isSheetMode ? 'items-end sm:items-center sm:p-4' : 'items-center p-4'
      }`}
    >
      <div
        ref={scrimRef}
        aria-hidden="true"
        className="fixed inset-0"
        style={{backgroundColor: 'rgba(29, 28, 26, 0.4)'}}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`ui-card relative z-10 w-full ${maxWidthClass} max-h-[88dvh] flex flex-col border overflow-hidden ${
          isSheetMode
            ? 'rounded-t-[10px] sm:rounded-[10px]'
            : 'rounded-[10px]'
        }`}
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {isSheetMode && (
          <div
            onPointerDown={handleHandlePointerDown}
            onPointerMove={handleHandlePointerMove}
            onPointerUp={handleHandlePointerUpOrCancel}
            onPointerCancel={handleHandlePointerUpOrCancel}
            className="sm:hidden flex items-center justify-center pt-2.5 pb-1 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
            aria-hidden="true"
          >
            <span
              className="w-9 h-1 rounded-full"
              style={{backgroundColor: 'var(--border)'}}
            />
          </div>
        )}
        {children}
      </div>
    </div>
  );
};
