import React, {useId} from 'react';
import {BRAND_MARK_GEOMETRY} from './tokens';

interface BrandMarkProps {
  size?: number;
  className?: string;
  title?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 28,
  className,
  title,
}) => {
  const clipId = useId().replace(/:/g, '');
  const tile = BRAND_MARK_GEOMETRY.tile;

  return (
    <svg
      width={size}
      height={size}
      viewBox={BRAND_MARK_GEOMETRY.tileViewBox}
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={className}
      style={{display: 'block', flexShrink: 0}}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx={tile.rx} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d={BRAND_MARK_GEOMETRY.pieceAPath} fill="var(--brand-mark-a)" />
        <path d={BRAND_MARK_GEOMETRY.pieceBPath} fill="var(--brand-mark-b)" />
      </g>
    </svg>
  );
};

export const Wordmark: React.FC<{className?: string}> = ({className}) => (
  <span
    className={className}
    style={{
      fontFamily: 'var(--brand-font-family)',
      fontWeight: 600,
      letterSpacing: '-0.01em',
    }}
  >
    Borderline
  </span>
);
