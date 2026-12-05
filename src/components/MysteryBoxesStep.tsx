import React, { useState } from 'react';
import { Gift, Lock, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import type { ClientSessionState, MysteryBoxPublic } from '../types/contest.ts';

interface MysteryBoxesStepProps {
  boxes: MysteryBoxPublic[];
  session: ClientSessionState;
  onBoxSelected: (updatedSession: ClientSessionState) => void;
}

export function MysteryBoxesStep({
  boxes,
  session,
  onBoxSelected,
}: MysteryBoxesStepProps) {
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [openingPhase, setOpeningPhase] = useState<'idle' | 'zooming' | 'opening'>('idle');
  const [boxImgError, setBoxImgError] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectBox = async (box: MysteryBoxPublic) => {
    if (!box.isEnabled || openingPhase !== 'idle') return;
    setErrorMsg(null);
    setSelectedNumber(box.boxNumber);
    setOpeningPhase('zooming');

    try {
      const [res] = await Promise.all([
        fetch('/api/contest/select-box', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.sessionToken}`,
          },
          body: JSON.stringify({ boxNumber: box.boxNumber }),
        }),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);

      const data = await res.json();
      if (!res.ok) {
        setOpeningPhase('idle');
        setSelectedNumber(null);
        setErrorMsg(data.error || 'Erreur lors de la sélection de la boîte.');
        return;
      }

      setOpeningPhase('opening');
      await new Promise((resolve) => setTimeout(resolve, 750));

      if (data.session) {
        onBoxSelected(data.session);
      }
    } catch {
      setOpeningPhase('idle');
      setSelectedNumber(null);
      setErrorMsg('Erreur réseau lors de la réservation de votre boîte. Veuillez réessayer.');
    }
  };

  return (
    <section className="bg-gradient-to-b from-[#061229] via-[#0A1E44] to-[#081833] text-white py-12 sm:py-16 min-h-[calc(100vh-4rem)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-8 space-y-2.5">
          <p className="text-xs font-semibold tracking-wider text-amber-300">
            Code de participation : <span className="font-mono">{session.participationCode}</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            À VOUS DE JOUER !
          </h1>
          <p className="text-sm sm:text-base text-slate-200">
            Choisissez une seule boîte parmi les huit. Complétez ensuite les dernières informations requises pour découvrir si vous avez gagné !
          </p>
        </div>

        {errorMsg && (
          <div className="max-w-xl mx-auto mb-6 p-4 rounded-xl bg-rose-950/70 border border-rose-400/40 text-sm text-rose-100 text-center">
            {errorMsg}
          </div>
        )}

        {/* 4 columns compact grid on mobile & desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 max-w-xl mx-auto">
          {boxes.map((box, index) => {
            const isSelected = selectedNumber === box.boxNumber;
            const isOtherDimmed = selectedNumber !== null && !isSelected;

            return (
              <motion.button
                key={box.id}
                type="button"
                disabled={!box.isEnabled || openingPhase !== 'idle'}
                onClick={() => handleSelectBox(box)}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{
                  opacity: isOtherDimmed ? 0.35 : 1,
                  scale: isSelected ? (openingPhase === 'opening' ? 1.07 : 1.04) : 1,
                }}
                whileHover={
                  box.isEnabled && openingPhase === 'idle'
                    ? { y: -3, scale: 1.02 }
                    : undefined
                }
                transition={{ duration: 0.25, delay: openingPhase === 'idle' ? index * 0.03 : 0 }}
                className={`group relative rounded-xl p-2.5 sm:p-3 text-center transition-shadow overflow-hidden border-2 ${
                  !box.isEnabled
                    ? 'bg-slate-900/60 border-slate-700 opacity-50 cursor-not-allowed'
                    : isSelected
                    ? 'bg-gradient-to-b from-[#11316E] to-[#081833] border-[#F59E0B] shadow-[0_0_24px_rgba(245,158,11,0.45)] cursor-wait'
                    : 'bg-gradient-to-b from-[#0F2C61] to-[#081833] border-[#F59E0B]/45 hover:border-[#F59E0B] hover:shadow-[0_0_16px_rgba(245,158,11,0.3)] cursor-pointer'
                }`}
              >
                <motion.div
                  animate={
                    isSelected && openingPhase === 'opening'
                      ? { y: -12, rotate: -5, scale: 1.04 }
                      : { y: 0, rotate: 0, scale: 1 }
                  }
                  transition={{ duration: 0.45 }}
                  className="relative mx-auto w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden border border-[#F59E0B]/50 mb-2 bg-[#061229]"
                >
                  {!boxImgError ? (
                    <img
                      src="/src/assets/images/mystery_box_gold_1796487545762.jpg"
                      alt={`Boîte Mystère N° ${box.boxNumber}`}
                      referrerPolicy="no-referrer"
                      onError={() => setBoxImgError(true)}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#0B224B]">
                      <Gift className="w-6 h-6 text-[#F59E0B]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#061229]/70 via-transparent to-transparent" />
                  <span className="absolute bottom-0.5 right-1 font-mono tabular-nums text-xs font-extrabold text-[#F59E0B]">
                    #{box.boxNumber}
                  </span>
                </motion.div>

                {isSelected && openingPhase === 'opening' && (
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1.15, opacity: 1 }}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  >
                    <div className="w-12 h-12 rounded-full bg-amber-400/25 blur-xl" />
                  </motion.div>
                )}

                <div className="font-display text-xs sm:text-sm font-bold text-white">
                  Boîte N° {box.boxNumber}
                </div>

                <div className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-amber-300 flex items-center justify-center gap-1">
                  {!box.isEnabled ? (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>Indisponible</span>
                    </>
                  ) : isSelected ? (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>
                        {openingPhase === 'zooming'
                          ? 'Sélection...'
                          : 'Réservée !'}
                      </span>
                    </>
                  ) : (
                    <span>Choisir</span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
