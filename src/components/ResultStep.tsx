import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Gift, MessageCircle, Package, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { fireSafeConfetti } from '../lib/safeConfetti.ts';
import type { CampaignConfig, ClientSessionState } from '../types/contest.ts';

interface ResultStepProps {
  campaign: CampaignConfig;
  session: ClientSessionState;
  onOpenRules: () => void;
  onBackHome: () => void;
}

export function ResultStep({
  campaign,
  session,
  onOpenRules,
  onBackHome,
}: ResultStepProps) {
  const result = session.result;
  const claim = session.claim;
  const [cartonImgError, setCartonImgError] = useState(false);

  useEffect(() => {
    if (!result?.isWinner) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const colors = ['#081833', '#0284C7', '#F59E0B', '#DC2626', '#FFFFFF'];
    fireSafeConfetti({
      particleCount: 95,
      spread: 85,
      origin: { y: 0.58 },
      colors,
    });
    const t = window.setTimeout(() => {
      fireSafeConfetti({
        particleCount: 60,
        angle: 60,
        spread: 65,
        origin: { x: 0.1, y: 0.65 },
        colors,
      });
      fireSafeConfetti({
        particleCount: 60,
        angle: 120,
        spread: 65,
        origin: { x: 0.9, y: 0.65 },
        colors,
      });
    }, 300);

    return () => window.clearTimeout(t);
  }, [result?.isWinner]);

  if (!result) {
    return null;
  }

  // CAS B: PARTICIPATION GAGNANTE (après complétion de toutes les informations requises)
  if (result.isWinner) {
    const whatsappContactMessage = `Bonjour EBS FRET MARITIME, je viens de gagner au Grand Jeu-Concours des Fêtes de Fin d'Année 2026 !\nRéférence : ${
      claim?.referenceNumber || result.participationCode
    }\nCode participation : ${result.participationCode}\nNom : ${session.fullName || claim?.fullName || ''}`;
    const whatsappDirectHref = `${campaign.officialWhatsappUrl}?text=${encodeURIComponent(
      whatsappContactMessage
    )}`;

    return (
      <section className="bg-gradient-to-b from-[#061229] to-[#0B224B] text-white py-12 sm:py-16 min-h-[calc(100vh-4rem)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="bg-white text-slate-900 rounded-2xl border-2 border-[#F59E0B] p-6 sm:p-10 shadow-2xl space-y-6"
          >
            <div className="text-center space-y-3">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center">
                <Gift className="w-9 h-9 text-[#D97706]" />
              </div>
              <p className="text-xs font-bold tracking-widest text-[#0284C7]">
                BOÎTE N° {result.boxNumber} OUVERTE · FÊTES DE FIN D&apos;ANNÉE 2026
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#081833]">
                FÉLICITATIONS ! VOUS AVEZ GAGNÉ !
              </h1>
              <p className="text-base sm:text-lg font-bold text-[#081833] bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 max-w-xl mx-auto leading-relaxed">
                Vous avez gagné 1 carton gratuit de 60 × 40 × 40 cm pour 1 carton expédié !
              </p>
            </div>

            {/* Prize & Carton Card */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 aspect-4/3 rounded-xl overflow-hidden bg-white border border-slate-200">
                {!cartonImgError ? (
                  <img
                    src="/src/assets/images/ebs_carton_box_1796487545759.jpg"
                    alt="Carton EBS 60 x 40 x 40 cm remporté"
                    referrerPolicy="no-referrer"
                    onError={() => setCartonImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-amber-50">
                    <Package className="w-12 h-12 text-[#081833]" />
                  </div>
                )}
              </div>

              <div className="sm:col-span-7 space-y-2">
                <div className="text-xs font-bold text-[#DC2626]">RÉCOMPENSE OFFICIELLE</div>
                <h2 className="font-display text-xl font-bold text-[#081833]">
                  {result.rewardLabel}
                </h2>
                <div className="text-sm text-slate-600 space-y-1 pt-1">
                  {claim && (
                    <div>
                      Numéro de référence :{' '}
                      <span className="font-mono font-bold text-[#081833]">
                        {claim.referenceNumber}
                      </span>
                    </div>
                  )}
                  <div>
                    Code de participation :{' '}
                    <span className="font-mono font-bold text-[#081833]">
                      {result.participationCode}
                    </span>
                  </div>
                  <div>
                    Empreinte de vérification :{' '}
                    <span className="font-mono text-xs text-slate-500">
                      {result.verificationHash}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {claim && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm text-emerald-950">
                  <p className="font-bold">
                    Demande enregistrée ({claim.referenceNumber}) — En attente de vérification
                  </p>
                  <p className="text-emerald-800 mt-0.5">
                    Notre équipe vérifie votre dossier et votre partage avant l&apos;envoi de votre bon gratuit.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <a
                href={whatsappDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-display font-bold text-base shadow-md transition-colors"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Contacter EBS ({campaign.officialWhatsappNumber})</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onOpenRules}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Règlement</span>
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="w-full sm:w-auto px-5 py-3.5 rounded-full text-slate-600 hover:text-[#081833] text-sm font-semibold cursor-pointer"
              >
                Accueil
              </button>
            </div>
          </motion.div>
        </div>
      </section>
    );
  }

  // CAS A: PARTICIPATION NON GAGNANTE (révélée après complétion des informations requises)
  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center shadow-sm space-y-6"
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
          <Package className="w-7 h-7 text-[#081833]" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500">
            Boîte N° {result.boxNumber} ouverte · Code{' '}
            <span className="font-mono text-[#081833]">{result.participationCode}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#081833]">
            Merci pour votre participation
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-lg mx-auto">
            Merci d&apos;avoir participé au Grand Jeu-Concours EBS FRET MARITIME des Fêtes de Fin d&apos;Année 2026. Nous vous remercions pour votre confiance.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenRules}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
          >
            <span>Conditions de participation</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#081833] text-white hover:bg-[#0F2C61] text-sm font-semibold cursor-pointer"
          >
            Retour à l’accueil
          </button>
        </div>
      </motion.div>
    </section>
  );
}
