import React, {useRef} from 'react';
import {RULES} from '../data';
import {getModeById} from '../modes';
import type {InfoRequest} from '../content/info';
import {CloseIcon} from './Icons';
import {ModalSheet} from './ModalSheet';

interface InfoPopupProps {
  request: InfoRequest | null;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

function getInfoContent(request: InfoRequest): {title: string; description: string; source?: string; example?: string} {
  switch (request.kind) {
    case 'mode': {
      const mode = getModeById(request.id);
      return {
        title: mode?.title ?? 'Game mode',
        description: mode?.description ?? 'Choose this mode to play a different geography challenge.',
        example: ({ chain: 'Start in one country and connect neighboring countries until you reach the target.', grow: 'Start with one country and expand your connected group one valid neighbor at a time.', locate: 'Given a country name, find its position on the world map.', pairs: 'Match each country card with its corresponding flag or other selected card face.', quartets: 'Find four groups of four countries connected by hidden themes. Select four countries and submit your guess.', merge: 'Merge neighboring country tiles that satisfy the selected rule.', neighbors: 'Find every country that shares a land border with the highlighted country.', odd_one_out: 'Choose the country that does not fit the shared rule.' } as Record<string, string>)[request.id],
      };
    }
    case 'rule': {
      const rule = RULES[request.id];
      return {
        title: rule.label,
        description: request.unavailableReason
          ? `${rule.description} ${request.unavailableReason}`
          : rule.description,
        source: rule.source,
        example: ({ land_border: 'Example: Portugal and Spain share a land border.', currency: 'Example: France and Germany both use the euro.', flag_colors: 'Example: flags with red and white share two colors.', continent: 'Example: France and Germany are both in Europe.', language: 'Example: both countries have Spanish as an official language.', organization: 'Example: both countries belong to the same international organization.', capital_initial: 'Example: compare countries whose capital cities begin with the same letter.', population_tier: 'Example: two countries fall within the same population tier.' } as Record<string, string>)[request.id],
      };
    }
    case 'setting':
      return {
        title: 'Mistakes allowed',
        description: 'Choose how many incorrect answers you can make before the round ends. Unlimited removes the mistake limit.',
      };
  }
}

export const InfoPopup: React.FC<InfoPopupProps> = ({
  request,
  returnFocusRef,
  onClose,
}) => {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const content = request ? getInfoContent(request) : null;

  return (
    <ModalSheet
      open={request !== null}
      onClose={onClose}
      labelledBy="info-popup-title"
      describedBy="info-popup-description"
      variant="dialog"
      maxWidthClass="sm:max-w-sm"
      initialFocusRef={closeButtonRef}
      returnFocusRef={returnFocusRef}
    >
      {content && (
        <>
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 border-b"
            style={{borderColor: 'var(--border)'}}
          >
            <h2 id="info-popup-title" className="text-base font-semibold">
              {content.title}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close information"
              className="ui-control min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--text-muted)', outlineColor: 'var(--accent)'}}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="p-4 flex flex-col gap-3">
            <p id="info-popup-description" className="text-sm leading-relaxed">{content.description}</p>
            {content.example && (
              <div className="rounded-lg p-3 text-xs leading-relaxed" style={{backgroundColor: 'var(--surface-muted)'}}>
                <span className="font-semibold">Example</span>
                <p className="mt-1">{content.example.replace(/^Example: /, '')}</p>
              </div>
            )}
            {content.source && (
              <p className="text-xs leading-relaxed" style={{color: 'var(--text-muted)'}}>
                Source: {content.source}
              </p>
            )}
          </div>
        </>
      )}
    </ModalSheet>
  );
};
