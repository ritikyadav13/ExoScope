/**
 * Lightweight 60 FPS Responsive Cosmic Backdrop (`CosmicReactiveBackdrop.tsx`)
 * Optimized zero-state HTML5 Canvas behind the Landing Page:
 * - Capped DPR = 1 for ultra-fast full-viewport fills
 * - Passive scroll & pointer refs (ZERO React re-renders!)
 * - Cached scrollHeight updated only on resize (never reads layout geometry per frame!)
 * - Smooth parallax stardust, scroll-velocity warp streaks, cursor constellation threads, and dynamic section aura
 */

import React, { useEffect, useRef } from 'react';

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number;
  size: number;
  hue: string;
  alpha: number;
}

const SECTION_AURAS: [number, number, number][] = [
  [56, 189, 248],
  [16, 185, 129],
  [245, 158, 11],
];

export const CosmicReactiveBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let maxScroll = Math.max(1, document.documentElement.scrollHeight - height);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      maxScroll = Math.max(1, document.documentElement.scrollHeight - height);
      canvas.width = width;
      canvas.height = height;
    };
    resize();

    const palette = ['#F8FAFC', '#BAE6FD', '#A7F3D0', '#FDE68A', '#7DD3FC'];
    const count = width < 768 ? 55 : 95;
    const stars: StarParticle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.16,
      vy: (Math.random() - 0.5) * 0.16,
      depth: 0.28 + Math.random() * 0.82,
      size: 0.8 + Math.random() * 1.6,
      hue: palette[i % palette.length],
      alpha: 0.32 + Math.random() * 0.58,
    }));

    const pointer = {
      x: width * 0.5,
      y: height * 0.45,
      active: false,
      smoothX: width * 0.5,
      smoothY: height * 0.45,
    };
    let scrollY = window.scrollY;
    let lastScrollY = scrollY;
    let scrollVelocity = 0;

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };
    const onScroll = () => {
      scrollY = window.scrollY;
      const delta = scrollY - lastScrollY;
      lastScrollY = scrollY;
      scrollVelocity = Math.max(-36, Math.min(36, scrollVelocity * 0.55 + delta * 0.42));
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 16.67, 2.5); // Normalized to 60fps steps
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      const scrollPct = Math.max(0, Math.min(1, scrollY / maxScroll));
      const seg = scrollPct * (SECTION_AURAS.length - 1);
      const i0 = Math.min(SECTION_AURAS.length - 2, Math.floor(seg));
      const t = seg - i0;
      const c0 = SECTION_AURAS[i0];
      const c1 = SECTION_AURAS[i0 + 1];
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * t);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * t);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * t);

      pointer.smoothX += (pointer.x - pointer.smoothX) * 0.1;
      pointer.smoothY += (pointer.y - pointer.smoothY) * 0.1;

      // Ambient scroll-shifting nebula bloom
      const nebX = width * (0.2 + scrollPct * 0.6);
      const nebY = height * (0.28 + Math.sin(scrollPct * Math.PI) * 0.36);
      const nebGrad = ctx.createRadialGradient(nebX, nebY, 0, nebX, nebY, Math.max(width, height) * 0.48);
      nebGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.12)`);
      nebGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = nebGrad;
      ctx.fillRect(0, 0, width, height);

      if (pointer.active && !prefersReduced) {
        const cursorGrad = ctx.createRadialGradient(
          pointer.smoothX,
          pointer.smoothY,
          0,
          pointer.smoothX,
          pointer.smoothY,
          220
        );
        cursorGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.13)`);
        cursorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = cursorGrad;
        ctx.fillRect(0, 0, width, height);
      }

      scrollVelocity *= Math.pow(0.88, dt);

      // Batch constellation lines
      if (pointer.active && !prefersReduced) {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.18)`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const dx = pointer.smoothX - s.x;
          const dy = pointer.smoothY - s.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 22500 && distSq > 64) {
            const dist = Math.sqrt(distSq);
            const pull = (1 - dist / 150) * 0.3 * s.depth * dt;
            s.x += (dx / dist) * pull;
            s.y += (dy / dist) * pull;
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(pointer.smoothX, pointer.smoothY);
          }
        }
        ctx.stroke();
      }

      // Draw stars & warp streaks
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!prefersReduced) {
          s.x += s.vx * s.depth * dt;
          s.y += (s.vy * s.depth - scrollVelocity * s.depth * 0.42) * dt;
        }
        if (s.x < -8) s.x = width + 8;
        if (s.x > width + 8) s.x = -8;
        if (s.y < -8) s.y = height + 8;
        if (s.y > height + 8) s.y = -8;

        const streakLen = Math.min(24, Math.abs(scrollVelocity) * s.depth * 0.8);
        if (streakLen > 2.2) {
          ctx.strokeStyle = s.hue;
          ctx.globalAlpha = Math.min(0.82, s.alpha + 0.18);
          ctx.lineWidth = s.size * 0.8;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x, s.y + Math.sign(scrollVelocity) * streakLen);
          ctx.stroke();
        } else {
          ctx.fillStyle = s.hue;
          ctx.globalAlpha = s.alpha;
          ctx.fillRect(s.x, s.y, s.size, s.size);
        }
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 w-full h-full"
    />
  );
};
