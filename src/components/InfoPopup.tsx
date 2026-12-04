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

export function getInfoContent(request: InfoRequest): {title: string; description: string; source?: string; example?: string} {
  switch (request.kind) {
    case 'mode': {
      const mode = getModeById(request.id);
      return {
        title: mode?.title ?? 'Game mode',
        description: (mode?.description ?? 'Choose this mode to play a different geography challenge.') + (request.id === 'locate' ? ' Fiji and Kiribati are shown in a small Pacific inset; tap either marker to identify the country.' : ''),
        example: ({ chain: 'Start in one country and connect neighboring countries until you reach the target.', grow: 'Start with one country and expand your connected group one valid neighbor at a time.', locate: 'Given a country name, find its position on the world map.', pairs: 'Match each country card with its corresponding flag or other selected card face.', quartets: 'Find four groups of four countries connected by hidden themes. Select four countries and submit your guess.', merge: 'Merge neighboring country tiles that satisfy the selected rule.', neighbors: 'Find every country connected to the highlighted country at the selected connection level.', odd_one_out: 'Choose the country that does not fit the shared rule.' } as Record<string, string>)[request.id],
      };
    }
    case 'rule': {
      const rule = RULES[request.id];
      return {
        title: rule.label,
        description: `${rule.description}${request.id === 'continent' ? ' Oceania is merged into Asia in this version, so Australia, New Zealand, and Pacific island countries are included in Asia.' : ''}${request.unavailableReason ? ` ${request.unavailableReason}` : ''}`,
        source: rule.source,
        example: ({ land_border: 'Example: Portugal and Spain share a land border.', currency: 'Example: France and Germany both use the euro.', flag_colors: 'Example: flags with red and white share two colors.', continent: 'Example: France and Germany are both in Europe. Australia and Fiji are included in Asia under the current continent policy.', language: 'Example: both countries have Spanish as an official language.', organization: 'Example: both countries belong to the same international organization.', capital_initial: 'Example: compare countries whose capital cities begin with the same letter.', population_tier: 'Example: two countries fall within the same population tier.' } as Record<string, string>)[request.id],
      };
    }
    case 'connection':
      return {
        title: 'Connections',
        description: `Choose which geographic links count in this mode. ${request.zeroCount} countries have no connections at this level in the selected pool and will be excluded.`,
        example: 'Land borders only is the default. Fixed links add permanent bridges and causeways. Sea-gap options add countries within 50 km or 200 km by geometric proximity, not by navigable route distance.',
      };
    case 'setting':
      return request.id === 'currency_families'
        ? {
            title: 'Currency families',
            description: 'Also match shared currency names such as franc, dinar, peso, dollar, and rupee.',
          }
        : {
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
