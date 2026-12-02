import React from 'react';
import {BrandMark} from './BrandMark';

export const BrandLoading: React.FC<{label?: string}> = ({
  label = 'Loading world map',
}) => (
  <div
    role="status"
    aria-label={label}
    className="w-full flex items-center justify-center"
  >
    <BrandMark size={48} className="brand-mark-enter" />
    <span className="sr-only">{label}</span>
  </div>
);
