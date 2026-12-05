import React, { useEffect, useRef } from 'react';

interface ConfettiPiece {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  wobble: number;
  wobbleSpeed: number;
  color: string;
  opacity: number;
}

const FESTIVE_COLORS = [
  '#DC2626', // Rouge festif
  '#F59E0B', // Jaune doré
  '#0284C7', // Bleu océan
  '#16A34A', // Vert émeraude
  '#0B224B', // Bleu marine
  '#FBBF24', // Or lumineux
];

export function FestiveBackgroundCanvas({
  className = '',
  density = 'normal',
}: {
  className?: string;
  density?: 'normal' | 'high';
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const isMobile = width < 768;
    const count =
      density === 'high'
        ? isMobile
          ? 70
          : 115
        : isMobile
        ? 48
        : 85;

    const pieces: ConfettiPiece[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      w: 7 + Math.random() * 7,
      h: 13 + Math.random() * 11,
      vx: -0.6 + Math.random() * 1.2,
      vy: 1.15 + Math.random() * 1.9,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.06,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.025 + Math.random() * 0.035,
      color: FESTIVE_COLORS[i % FESTIVE_COLORS.length],
      opacity: 0.55 + Math.random() * 0.35,
    }));

    const drawPiece = (p: ConfettiPiece) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      // 3D ribbon flip illusion
      const flip = Math.cos(p.wobble);
      ctx.scale(1, Math.max(0.28, Math.abs(flip)));
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    };

    if (prefersReduced) {
      ctx.clearRect(0, 0, width, height);
      pieces.forEach(drawPiece);
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of pieces) {
        p.wobble += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobble) * 0.55;
        p.y += p.vy;
        p.angle += p.spin;

        if (p.y > height + 24) {
          p.y = -24;
          p.x = Math.random() * width;
        }
        if (p.x > width + 24) p.x = -24;
        if (p.x < -24) p.x = width + 24;

        drawPiece(p);
      }
      animationId = window.requestAnimationFrame(tick);
    };

    animationId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none ${className}`}
    />
  );
}
