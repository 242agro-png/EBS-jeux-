import React, { useEffect, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { fireSafeConfetti } from '../lib/safeConfetti.ts';
import { EbsLogoMark } from './EbsBrandMarks.tsx';

interface FestiveOpeningOverlayProps {
  onContinue: () => void;
  onStartContest: () => void;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  color: string;
  size: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  targetY: number;
  vy: number;
  color: string;
}

const GALA_COLORS = ['#F59E0B', '#FDE68A', '#DC2626', '#38BDF8', '#FFFFFF', '#10B981'];

function GalaFireworksCanvas({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    const sparks: FireworkSpark[] = [];
    const rockets: FireworkRocket[] = [];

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

    const explodeAt = (cx: number, cy: number, count = 44) => {
      const baseColor = GALA_COLORS[Math.floor(Math.random() * GALA_COLORS.length)];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = 1.6 + Math.random() * 4.8;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.014,
          color: i % 3 === 0 ? '#FDE68A' : baseColor,
          size: 1.8 + Math.random() * 2.4,
        });
      }
    };

    const launchRocket = () => {
      rockets.push({
        x: width * (0.14 + Math.random() * 0.72),
        y: height + 10,
        targetY: height * (0.14 + Math.random() * 0.36),
        vy: -(6.5 + Math.random() * 3.5),
        color: GALA_COLORS[Math.floor(Math.random() * GALA_COLORS.length)],
      });
    };

    resize();
    window.addEventListener('resize', resize);

    // Immediate opening gala salvos
    explodeAt(width * 0.25, height * 0.3, 46);
    explodeAt(width * 0.75, height * 0.28, 46);
    const launchInterval = window.setInterval(launchRocket, 550);
    launchRocket();

    const loop = () => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.fill();

        if (r.y <= r.targetY) {
          explodeAt(r.x, r.y, 48);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.vx *= 0.982;
        s.vy = s.vy * 0.982 + 0.055;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(launchInterval);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[52]"
    />
  );
}

export function FestiveOpeningOverlay({
  onContinue,
  onStartContest,
}: FestiveOpeningOverlayProps) {
  const [stage, setStage] = useState<'unboxing' | 'explosion' | 'welcome'>('unboxing');

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timers: number[] = [];

    if (prefersReduced) {
      setStage('welcome');
      return;
    }

    const triggerGiftExplosion = () => {
      const colors = ['#F59E0B', '#DC2626', '#0284C7', '#FFFFFF', '#16A34A', '#FDE68A'];

      // Central explosive gift eruption
      fireSafeConfetti({
        particleCount: 120,
        spread: 125,
        startVelocity: 55,
        origin: { x: 0.5, y: 0.52 },
        colors,
        zIndex: 75,
      });

      // Side gala firework cannons
      timers.push(
        window.setTimeout(() => {
          fireSafeConfetti({
            particleCount: 70,
            angle: 55,
            spread: 80,
            startVelocity: 48,
            origin: { x: 0.08, y: 0.72 },
            colors,
            zIndex: 75,
          });
          fireSafeConfetti({
            particleCount: 70,
            angle: 125,
            spread: 80,
            startVelocity: 48,
            origin: { x: 0.92, y: 0.72 },
            colors,
            zIndex: 75,
          });
        }, 200)
      );

      // High gala dome fireworks
      timers.push(
        window.setTimeout(() => {
          fireSafeConfetti({
            particleCount: 95,
            spread: 140,
            startVelocity: 42,
            origin: { x: 0.5, y: 0.22 },
            colors,
            zIndex: 75,
          });
        }, 550)
      );

      // Second celebratory wave
      timers.push(
        window.setTimeout(() => {
          fireSafeConfetti({
            particleCount: 75,
            spread: 110,
            startVelocity: 40,
            origin: { x: 0.28, y: 0.35 },
            colors,
            zIndex: 75,
          });
          fireSafeConfetti({
            particleCount: 75,
            spread: 110,
            startVelocity: 40,
            origin: { x: 0.72, y: 0.35 },
            colors,
            zIndex: 75,
          });
        }, 900)
      );
    };

    timers.push(
      window.setTimeout(() => {
        setStage('explosion');
        triggerGiftExplosion();
      }, 900)
    );

    timers.push(
      window.setTimeout(() => {
        setStage('welcome');
      }, 2200)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-gradient-to-b from-[#040B1B]/90 via-[#081833]/85 to-[#061229]/90 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Ouverture des festivités de fin d'année 2026 EBS FRET MARITIME"
    >
      {/* Gala spotlight beams */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[51] overflow-hidden opacity-45"
      >
        <div
          className="absolute -top-24 left-1/4 w-72 h-[140vh] -rotate-[18deg] bg-gradient-to-b from-amber-300/35 via-amber-200/10 to-transparent blur-2xl"
        />
        <div
          className="absolute -top-24 right-1/4 w-72 h-[140vh] rotate-[18deg] bg-gradient-to-b from-sky-300/30 via-amber-300/10 to-transparent blur-2xl"
        />
      </div>

      {/* Live Fireworks Canvas */}
      <GalaFireworksCanvas active />

      {/* Skip control */}
      <button
        type="button"
        onClick={onContinue}
        className="fixed top-4 right-4 z-[60] px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white transition-colors cursor-pointer"
      >
        Accéder à la page →
      </button>

      <div className="relative z-[55] w-full flex items-center justify-center">
        <AnimatePresence mode="wait">
          {(stage === 'unboxing' || stage === 'explosion') && (
            <motion.div
              key="gift-stage"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.15, opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="text-center space-y-6 select-none"
            >
              {/* Animated 3D-style Gift Box with popping lid & golden light eruption */}
              <div className="relative mx-auto w-48 h-48 flex items-center justify-center">
                {/* Explosion light burst behind/inside box */}
                <motion.div
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={
                    stage === 'explosion'
                      ? { scale: [0.6, 2.2, 1.8], opacity: [0.4, 1, 0.85] }
                      : { scale: 0.65, opacity: 0.35 }
                  }
                  transition={{ duration: 0.7 }}
                  className="absolute inset-2 rounded-full bg-radial from-amber-200 via-amber-400/50 to-transparent blur-xl"
                />

                {/* Gift Box Lid (pops up & tilts open during explosion) */}
                <motion.div
                  animate={
                    stage === 'explosion'
                      ? { y: -74, x: 18, rotate: 22, opacity: 0.95 }
                      : {
                          y: [0, -5, 0, -4, 0],
                          rotate: [-3, 3, -4, 4, 0],
                        }
                  }
                  transition={
                    stage === 'explosion'
                      ? { type: 'spring', stiffness: 180, damping: 14 }
                      : { duration: 0.55, repeat: Infinity }
                  }
                  className="absolute top-6 w-40 h-11 rounded-xl bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#B91C1C] border-2 border-[#FDE68A] shadow-2xl z-20 flex items-center justify-center"
                >
                  {/* Golden Ribbon Bow on top */}
                  <div className="absolute -top-5 flex items-center justify-center">
                    <div className="w-7 h-5 rounded-full border-4 border-[#F59E0B] bg-amber-300/20 -rotate-12 -mr-1" />
                    <div className="w-4 h-4 rounded-full bg-[#FDE68A] border-2 border-[#B45309] z-10" />
                    <div className="w-7 h-5 rounded-full border-4 border-[#F59E0B] bg-amber-300/20 rotate-12 -ml-1" />
                  </div>
                  <div className="w-7 h-full bg-gradient-to-b from-[#FDE68A] to-[#D97706]" />
                </motion.div>

                {/* Radiant light beam shooting out of open box */}
                {stage === 'explosion' && (
                  <motion.div
                    initial={{ scaleY: 0.1, opacity: 0 }}
                    animate={{ scaleY: 1, opacity: 1 }}
                    transition={{ duration: 0.35 }}
                    className="absolute bottom-24 w-32 h-36 bg-gradient-to-t from-amber-300/90 via-amber-200/45 to-transparent blur-md origin-bottom z-10"
                  />
                )}

                {/* Gift Box Base */}
                <motion.div
                  animate={
                    stage === 'unboxing'
                      ? { rotate: [-2.5, 2.5, -3, 3, 0], scale: [1, 1.03, 1] }
                      : { scale: [1.06, 0.98, 1.02] }
                  }
                  transition={
                    stage === 'unboxing'
                      ? { duration: 0.55, repeat: Infinity }
                      : { duration: 0.45 }
                  }
                  className="absolute bottom-6 w-36 h-28 rounded-b-2xl rounded-t-sm bg-gradient-to-b from-[#0E2A5C] to-[#061229] border-2 border-[#F59E0B] shadow-[0_0_55px_rgba(245,158,11,0.6)] flex items-center justify-center overflow-hidden"
                >
                  {/* Vertical & Horizontal Golden Ribbons */}
                  <div className="absolute inset-y-0 w-7 bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706]" />
                  <div className="absolute inset-x-0 h-5 bg-gradient-to-r from-[#F59E0B] via-[#FDE68A] to-[#F59E0B] opacity-90" />
                  <span className="relative z-10 font-mono text-xs font-extrabold text-[#081833] bg-[#FDE68A] px-2 py-0.5 rounded-full shadow">
                    2026
                  </span>
                </motion.div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold tracking-[0.25em] text-amber-200 uppercase">
                  EBS FRET MARITIME · GALA DES FÊTES
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 tracking-wide drop-shadow">
                  {stage === 'explosion'
                    ? 'BONNES FÊTES DE FIN D’ANNÉE 2026 !'
                    : 'Ouverture du cadeau de fin d’année...'}
                </p>
              </div>
            </motion.div>
          )}

          {stage === 'welcome' && (
            <motion.div
              key="welcome-card"
              initial={{ scale: 0.82, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.45)] border-2 border-[#F59E0B]/80 p-6 sm:p-8 text-center space-y-5"
            >
              {/* Official Company Logo */}
              <div className="flex justify-center">
                <EbsLogoMark className="h-16 sm:h-20 w-auto" />
              </div>

              {/* Golden Holiday Crest */}
              <div className="relative mx-auto w-44 h-44 flex items-center justify-center">
                <svg viewBox="0 0 180 180" className="w-full h-full" aria-hidden="true">
                  <defs>
                    <linearGradient id="ebsGoldRing" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FDE68A" />
                      <stop offset="50%" stopColor="#D97706" />
                      <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                  </defs>
                  <circle cx="90" cy="84" r="64" fill="none" stroke="url(#ebsGoldRing)" strokeWidth="4" />
                  <circle cx="90" cy="84" r="56" fill="none" stroke="url(#ebsGoldRing)" strokeWidth="1.5" />
                  <path
                    d="M22 114 Q90 132 158 114 L152 138 Q90 156 28 138 Z"
                    fill="url(#ebsGoldRing)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pb-5">
                  <span className="font-display text-4xl font-extrabold text-[#B45309] tabular-nums leading-none">
                    2026
                  </span>
                  <span className="text-[11px] font-bold tracking-widest text-[#081833] mt-1">
                    BAL DES FESTIVITÉS
                  </span>
                </div>
                <div className="absolute bottom-5 left-0 right-0 text-center">
                  <span className="font-display text-xs font-extrabold tracking-wider text-slate-950">
                    FÊTES DE FIN D’ANNÉE
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-3xl font-extrabold text-slate-950 flex items-center justify-center gap-2">
                  <span>Félicitations !</span>
                  <Sparkles className="w-7 h-7 text-[#F59E0B]" />
                </h2>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  Pour célébrer les <span className="font-bold text-[#081833]">fêtes de fin d&apos;année 2026</span> avec <span className="font-bold text-[#081833]">EBS FRET MARITIME</span>, ouvrez l&apos;une des 8 boîtes mystères et tentez de gagner{' '}
                  <span className="font-bold text-[#B45309]">1 carton gratuit de 60 × 40 × 40 cm</span> !
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={onContinue}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#1D3E8A] hover:bg-[#081833] text-white font-display font-bold text-lg shadow-md transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <span>Continuer</span>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-500 text-white">
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onStartContest}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-[#0284C7] hover:text-[#081833] transition-colors cursor-pointer"
                >
                  Démarrer directement le questionnaire →
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
