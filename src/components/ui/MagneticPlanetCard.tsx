/**
 * MagneticPlanetCard & PlanetOrbBadge
 * Reusable Cosmic Obsidian interactive card with:
 * - Dynamic atmospheric hover glow tinted to the active planet's color
 * - Cursor-tracking radial spotlight (--spot-x, --spot-y)
 * - Subtle 3D magnetic tilt on hover (compositor-only transform, respects reduced motion)
 */

import React, { useRef } from 'react';
import { CosmicWorld } from '../../data/cosmosData.ts';

interface PlanetOrbProps {
  world: Pick<CosmicWorld, 'colors' | 'hasRings' | 'ringColor' | 'textureStyle'>;
  size?: number;
  className?: string;
}

export const PlanetOrbVisual: React.FC<PlanetOrbProps> = ({ world, size = 36, className = '' }) => {
  const isStar = world.textureStyle === 'star';
  const isEyeball = world.textureStyle === 'eyeball-tidally-locked';
  const isBanded = world.textureStyle === 'gas-banded' || world.textureStyle === 'ringed';

  const bg = isStar
    ? `radial-gradient(circle at 38% 36%, #FFFBEB, ${world.colors.primary} 48%, ${world.colors.secondary} 100%)`
    : isEyeball
      ? `radial-gradient(circle at 32% 45%, ${world.colors.primary} 0%, ${world.colors.secondary} 46%, #0F172A 88%)`
      : isBanded
        ? `linear-gradient(155deg, ${world.colors.primary} 0%, ${world.colors.secondary} 26%, ${world.colors.primary} 48%, ${world.colors.secondary} 70%, #0F172A 100%)`
        : `radial-gradient(circle at 32% 30%, ${world.colors.primary} 0%, ${world.colors.secondary} 62%, #070B14 100%)`;

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <div
        className="w-full h-full rounded-full relative overflow-hidden"
        style={{
          background: bg,
          boxShadow: isStar
            ? `0 0 ${Math.round(size * 0.55)}px ${world.colors.primary}88`
            : `inset -${Math.round(size * 0.16)}px -${Math.round(size * 0.12)}px ${Math.round(size * 0.25)}px rgba(2,6,16,0.72), 0 0 ${Math.round(size * 0.36)}px ${world.colors.atmosphere}55`,
        }}
      >
        {/* Subtle Fresnel rim highlight */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            boxShadow: `inset 2px 2px 6px ${world.colors.atmosphere}66`,
          }}
        />
      </div>

      {/* Ringed planet translucent ring */}
      {world.hasRings && (
        <div
          className="pointer-events-none absolute rounded-full border-2"
          style={{
            width: size * 1.68,
            height: size * 0.44,
            borderColor: `${world.ringColor ?? world.colors.atmosphere}B8`,
            transform: 'rotate(-20deg)',
            boxShadow: `0 0 8px ${world.ringColor ?? world.colors.atmosphere}44`,
          }}
        />
      )}
    </div>
  );
};

interface MagneticPlanetCardProps {
  children: React.ReactNode;
  glowColor?: string;
  className?: string;
  onClick?: () => void;
  asButton?: boolean;
  ariaLabel?: string;
}

export const MagneticPlanetCard: React.FC<MagneticPlanetCardProps> = ({
  children,
  glowColor = '#38BDF8',
  className = '',
  onClick,
  asButton = false,
  ariaLabel,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      el.style.setProperty('--spot-x', `${x}px`);
      el.style.setProperty('--spot-y', `${y}px`);
      const rx = ((y / rect.height) - 0.5) * -4.5;
      const ry = ((x / rect.width) - 0.5) * 4.5;
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -2px, 0)`;
    });
  };

  const handleMouseLeave = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const el = ref.current;
    if (!el) return;
    el.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
  };

  const sharedStyle = {
    '--planet-glow': glowColor,
  } as React.CSSProperties;

  if (asButton || onClick) {
    return (
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick?.();
          }
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={sharedStyle}
        className={`planet-card-surface rounded-2xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${className}`}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={sharedStyle}
      className={`planet-card-surface rounded-2xl ${className}`}
    >
      {children}
    </div>
  );
};
