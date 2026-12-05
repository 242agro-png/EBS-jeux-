import React, { useEffect, useState } from 'react';
import { Check, Gift, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { fireSafeConfetti } from '../lib/safeConfetti.ts';
import { EbsLogoMark } from './EbsBrandMarks.tsx';

interface FestiveOpeningOverlayProps {
  onContinue: () => void;
  onStartContest: () => void;
}

export function FestiveOpeningOverlay({
  onContinue,
  onStartContest,
}: FestiveOpeningOverlayProps) {
  const [stage, setStage] = useState<'unboxing' | 'welcome'>('unboxing');

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timers: number[] = [];

    const fireFireworks = () => {
      if (prefersReduced) return;
      const colors = ['#F59E0B', '#DC2626', '#0284C7', '#FFFFFF', '#16A34A'];

      // Center gift explosion
      fireSafeConfetti({
        particleCount: 90,
        spread: 100,
        startVelocity: 45,
        origin: { x: 0.5, y: 0.52 },
        colors,
        zIndex: 70,
      });

      // Left & right fireworks bursts
      timers.push(
        window.setTimeout(() => {
          fireSafeConfetti({
            particleCount: 55,
            angle: 60,
            spread: 75,
            origin: { x: 0.12, y: 0.65 },
            colors,
            zIndex: 70,
          });
          fireSafeConfetti({
            particleCount: 55,
            angle: 120,
            spread: 75,
            origin: { x: 0.88, y: 0.65 },
            colors,
            zIndex: 70,
          });
        }, 280)
      );

      // High gala firework burst
      timers.push(
        window.setTimeout(() => {
          fireSafeConfetti({
            particleCount: 70,
            spread: 120,
            startVelocity: 38,
            origin: { x: 0.5, y: 0.25 },
            colors,
            zIndex: 70,
          });
        }, 650)
      );
    };

    timers.push(window.setTimeout(fireFireworks, 320));
    timers.push(
      window.setTimeout(() => {
        setStage('welcome');
      }, prefersReduced ? 150 : 1250)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#061229]/55 backdrop-blur-[1.5px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ouverture des festivités de fin d'année 2026 EBS FRET MARITIME"
    >
      <AnimatePresence mode="wait">
        {stage === 'unboxing' ? (
          <motion.div
            key="unboxing-gift"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: [0.85, 1.08, 1], opacity: 1 }}
            exit={{ scale: 1.25, opacity: 0 }}
            transition={{ duration: 0.55 }}
            className="text-center space-y-5"
          >
            <motion.div
              animate={{
                rotate: [-4, 4, -5, 5, 0],
                y: [0, -10, 0, -6, 0],
              }}
              transition={{ duration: 0.85, repeat: Infinity }}
              className="mx-auto w-32 h-32 rounded-3xl bg-gradient-to-br from-[#0F2C61] to-[#081833] border-4 border-[#F59E0B] shadow-[0_0_55px_rgba(245,158,11,0.65)] flex items-center justify-center"
            >
              <Gift className="w-16 h-16 text-[#F59E0B]" />
            </motion.div>
            <p className="font-display text-xl sm:text-2xl font-extrabold text-amber-300 tracking-wide">
              Fêtes de Fin d’Année 2026...
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="welcome-card"
            initial={{ scale: 0.86, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border-2 border-[#F59E0B]/70 p-6 sm:p-8 text-center space-y-5"
          >
            {/* Official Company Logo */}
            <div className="flex justify-center">
              <EbsLogoMark className="h-16 sm:h-20 w-auto" />
            </div>

            {/* Golden Holiday Crest inspired by reference card */}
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
                {/* Golden Ribbon Banner */}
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
                  ÉDITION SPÉCIALE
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
                Pour célébrer les <span className="font-bold text-[#081833]">fêtes de fin d&apos;année 2026</span> avec <span className="font-bold text-[#081833]">EBS FRET MARITIME</span>, ouvrez l&apos;une des 8 boîtes mystères et tentez de recevoir un carton d&apos;envoi gratuit !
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
  );
}
