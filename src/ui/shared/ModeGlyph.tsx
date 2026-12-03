import React from 'react';
import type {ModeGlyphId} from '../../modes/types';

interface ModeGlyphProps {
  glyph: ModeGlyphId;
  className?: string;
}

export const ModeGlyph: React.FC<ModeGlyphProps> = ({glyph, className}) => {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {glyph === 'merge' && (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="17" height="7" rx="1.5" />
        </>
      )}
      {glyph === 'chain' && (
        <>
          <circle cx="5.5" cy="12" r="2.5" />
          <circle cx="12" cy="7" r="2.5" />
          <circle cx="18.5" cy="12" r="2.5" />
          <path d="M7.6 10.6L10 8.5M14 8.5L16.4 10.6" />
        </>
      )}
      {glyph === 'odd_one_out' && (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <circle cx="17" cy="17" r="3.5" />
        </>
      )}
      {glyph === 'neighbors' && (
        <>
          <circle cx="12" cy="12" r="2.5" />
          <circle cx="12" cy="4.5" r="2" />
          <circle cx="19" cy="15.5" r="2" />
          <circle cx="5" cy="15.5" r="2" />
          <path d="M12 6.5V9.5M14.2 13.2L17.2 14.6M9.8 13.2L6.8 14.6" />
        </>
      )}
      {glyph === 'grow' && (
        <>
          <polygon points="12,3.5 18.5,7.5 18.5,16.5 12,20.5 5.5,16.5 5.5,7.5" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
      {glyph === 'locate' && (
        <>
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 2.5V5.5M12 18.5V21.5M2.5 12H5.5M18.5 12H21.5" />
        </>
      )}
      {glyph === 'pairs' && (
        <>
          <rect x="4" y="5" width="7" height="10" rx="1.5" />
          <rect x="13" y="9" width="7" height="10" rx="1.5" />
        </>
      )}
      {glyph === 'quartets' && (
        <>
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="8" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
          <rect x="13" y="13" width="8" height="8" rx="1.5" />
        </>
      )}
    </svg>
  );
};
