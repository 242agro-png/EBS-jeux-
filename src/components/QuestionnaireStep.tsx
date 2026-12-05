import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Globe2, Shield } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { EUROPEAN_COUNTRIES } from '../data/europeanCountries.ts';
import type { ClientSessionState } from '../types/contest.ts';

interface QuestionnaireStepProps {
  onBackHome: () => void;
  onCompleted: (session: ClientSessionState, alreadyParticipated: boolean, message?: string) => void;
}

function getOrCreateClientDeviceId(): string {
  try {
    const key = 'ebs_device_uid';
    let val = window.localStorage.getItem(key);
    if (!val) {
      val = `dev_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      window.localStorage.setItem(key, val);
    }
    return val;
  } catch {
    return 'dev_session';
  }
}

export function QuestionnaireStep({ onBackHome, onCompleted }: QuestionnaireStepProps) {
  const [stepIndex, setStepIndex] = useState(0); // 0..3
  const [knowsEbs, setKnowsEbs] = useState<boolean | null>(null);
  const [isCongolese, setIsCongolese] = useState<boolean | null>(null);
  const [europeanCountry, setEuropeanCountry] = useState<string>('');
  const [hasSentParcelBefore, setHasSentParcelBefore] = useState<boolean | null>(null);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalQuestions = 4;
  const progressPercent = ((stepIndex + 1) / totalQuestions) * 100;

  const canAdvanceCurrent = (): boolean => {
    if (stepIndex === 0) return knowsEbs !== null;
    if (stepIndex === 1) return isCongolese !== null;
    if (stepIndex === 2) return europeanCountry.length > 0;
    if (stepIndex === 3) return hasSentParcelBefore !== null && consentGiven;
    return false;
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (!canAdvanceCurrent()) {
      setErrorMsg('Veuillez sélectionner une réponse obligatoire avant de continuer.');
      return;
    }
    if (stepIndex < 3) {
      setStepIndex((s) => s + 1);
    }
  };

  const handlePrev = () => {
    setErrorMsg(null);
    if (stepIndex > 0) {
      setStepIndex((s) => s - 1);
    } else {
      onBackHome();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (
      knowsEbs === null ||
      isCongolese === null ||
      !europeanCountry ||
      hasSentParcelBefore === null ||
      !consentGiven
    ) {
      setErrorMsg('Veuillez répondre à toutes les questions et accepter l’enregistrement de vos réponses.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/contest/questionnaire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          knowsEbs,
          isCongolese,
          europeanCountry,
          hasSentParcelBefore,
          consentGiven,
          clientDeviceId: getOrCreateClientDeviceId(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'Une erreur est survenue lors de la validation.');
        return;
      }
      if (data.session) {
        onCompleted(data.session, Boolean(data.alreadyParticipated), data.message);
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur. Vérifiez votre connexion Internet.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm">
        {/* Progress Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
            <span>Étape 1 · Questionnaire de participation</span>
            <span className="font-mono tabular-nums text-[#081833]">
              Question {stepIndex + 1} / {totalQuestions}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0284C7] to-[#081833] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <AnimatePresence mode="wait">
            {stepIndex === 0 && (
              <motion.div
                key="q1"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081833]">
                    Connaissez-vous EBS FRET MARITIME ?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5">
                    Votre réponse nous aide à mieux vous accompagner sur vos envois Europe ↔ Congo.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: 'Oui', val: true },
                    { label: 'Non', val: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setKnowsEbs(opt.val)}
                      className={`p-5 rounded-xl border-2 text-left font-display font-bold text-lg transition-all flex items-center justify-between cursor-pointer ${
                        knowsEbs === opt.val
                          ? 'border-[#081833] bg-[#081833] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-[#0284C7]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {knowsEbs === opt.val && <CheckCircle2 className="w-5 h-5 text-amber-300" />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {stepIndex === 1 && (
              <motion.div
                key="q2"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081833]">
                    Êtes-vous de nationalité congolaise ?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5">
                    Information statistique enregistrée selon les critères du règlement officiel.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: 'Oui', val: true },
                    { label: 'Non', val: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setIsCongolese(opt.val)}
                      className={`p-5 rounded-xl border-2 text-left font-display font-bold text-lg transition-all flex items-center justify-between cursor-pointer ${
                        isCongolese === opt.val
                          ? 'border-[#081833] bg-[#081833] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-[#0284C7]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isCongolese === opt.val && <CheckCircle2 className="w-5 h-5 text-amber-300" />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {stepIndex === 2 && (
              <motion.div
                key="q3"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081833]">
                    Dans quel pays européen résidez-vous ?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5">
                    Sélectionnez votre pays de résidence actuel en Europe.
                  </p>
                </div>

                <div className="space-y-3">
                  <label htmlFor="european-country" className="block text-sm font-semibold text-slate-700">
                    Pays de résidence
                  </label>
                  <div className="relative">
                    <Globe2 className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="european-country"
                      value={europeanCountry}
                      onChange={(e) => setEuropeanCountry(e.target.value)}
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-200 bg-white text-slate-900 text-base font-medium focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="">-- Sélectionnez un pays européen --</option>
                      {EUROPEAN_COUNTRIES.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick tap shortcuts for top diaspora countries */}
                  <div className="pt-2">
                    <p className="text-xs font-medium text-slate-500 mb-2">Sélection rapide :</p>
                    <div className="flex flex-wrap gap-2">
                      {['France', 'Belgique', 'Allemagne', 'Suisse', 'Italie', 'Espagne', 'Royaume-Uni'].map(
                        (c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEuropeanCountry(c)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              europeanCountry === c
                                ? 'bg-[#081833] text-white border-[#081833]'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#0284C7]'
                            }`}
                          >
                            {c}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {stepIndex === 3 && (
              <motion.div
                key="q4"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081833]">
                    Avez-vous déjà envoyé un colis vers la République du Congo ?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5">
                    Dernière question avant d’accéder aux 8 boîtes mystères.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: 'Oui', val: true },
                    { label: 'Non', val: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setHasSentParcelBefore(opt.val)}
                      className={`p-5 rounded-xl border-2 text-left font-display font-bold text-lg transition-all flex items-center justify-between cursor-pointer ${
                        hasSentParcelBefore === opt.val
                          ? 'border-[#081833] bg-[#081833] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-[#0284C7]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {hasSentParcelBefore === opt.val && <CheckCircle2 className="w-5 h-5 text-amber-300" />}
                    </button>
                  ))}
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded border-slate-300 text-[#081833] focus:ring-[#0284C7]"
                  />
                  <span className="text-sm text-slate-700 leading-relaxed">
                    <span className="font-semibold text-[#081833] inline-flex items-center gap-1.5 mr-1">
                      <Shield className="w-4 h-4 text-[#0284C7]" />
                      Consentement obligatoire :
                    </span>
                    J’accepte que mes réponses soient enregistrées par EBS FRET MARITIME afin de valider ma participation au jeu-concours conformément au règlement.
                  </span>
                </label>
              </motion.div>
            )}
          </AnimatePresence>

          {errorMsg && (
            <div className="mt-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Action Controls */}
          <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Précédent</span>
            </button>

            {stepIndex < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#081833] hover:bg-[#0E2B5C] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Suivant</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-slate-400 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                <span>{submitting ? 'Validation en cours...' : 'Accéder aux 8 boîtes'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
