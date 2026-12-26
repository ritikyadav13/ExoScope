/**
 * SpotlightCard — Obsidian Observatory Instrument Panel
 * Features:
 * - #0D1320 surface, 1px hairline border rgba(148,163,184,0.14) brightening to rgba(56,189,248,0.45) on hover
 * - Zero-rerender radial cursor-tracking spotlight illumination (--spot-x, --spot-y)
 * - Optional minimal corner calibration reticles (+) for diagnostic plot frames
 */

import React from 'react';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  reticles?: boolean;
  interactive?: boolean;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  reticles = false,
  interactive = true,
}) => {
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`relative rounded-xl obs-panel ${
        interactive ? 'obs-panel-interactive spotlight-surface' : ''
      } ${className}`}
    >
      {reticles && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-1.5 left-2 text-[9px] font-mono text-[#64748B]/55 leading-none"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-1.5 right-2 text-[9px] font-mono text-[#64748B]/55 leading-none"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute bottom-1.5 left-2 text-[9px] font-mono text-[#64748B]/55 leading-none"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute bottom-1.5 right-2 text-[9px] font-mono text-[#64748B]/55 leading-none"
          >
            +
          </span>
        </>
      )}
      {children}
    </div>
  );
};
