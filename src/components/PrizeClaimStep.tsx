import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck, Sparkles } from 'lucide-react';
import { EUROPEAN_COUNTRIES } from '../data/europeanCountries.ts';
import type { ClientSessionState } from '../types/contest.ts';

interface PrizeClaimStepProps {
  session: ClientSessionState;
  onCompletedAndRevealed: (updatedSession: ClientSessionState) => void;
}

export function PrizeClaimStep({
  session,
  onCompletedAndRevealed,
}: PrizeClaimStepProps) {
  const [fullName, setFullName] = useState(session.fullName || '');
  const [whatsappNumber, setWhatsappNumber] = useState(session.whatsappNumber || '');
  const [country, setCountry] = useState(session.country || 'France');
  const [city, setCity] = useState(session.city || '');
  const [participationCode, setParticipationCode] = useState(session.participationCode);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!consentAccepted) {
      setErrorMsg('Veuillez accepter le consentement pour valider votre participation et révéler votre résultat.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contest/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify({
          fullName,
          whatsappNumber,
          country,
          city,
          participationCode,
          consentAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Impossible de valider vos informations.');
        return;
      }
      if (data.session) {
        onCompletedAndRevealed(data.session);
      }
    } catch {
      setErrorMsg('Erreur réseau lors de la validation de votre participation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm">
        <div className="mb-8">
          <p className="text-xs font-bold tracking-wider text-[#DC2626] mb-1">
            BOÎTE N° {session.selectedBoxNumber || '—'} · INFORMATIONS REQUISES
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#081833]">
            Finalisez vos coordonnées pour découvrir votre résultat
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Renseignez toutes les informations requises ci-dessous afin d&apos;ouvrir définitivement votre boîte et savoir si vous avez gagné votre carton EBS 60 × 40 × 40 cm gratuit.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="claim-name" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Nom et prénom *
            </label>
            <input
              id="claim-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex : Jean-Paul Mouanda"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <div>
            <label htmlFor="claim-whatsapp" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Numéro WhatsApp *
            </label>
            <input
              id="claim-whatsapp"
              type="tel"
              required
              minLength={6}
              maxLength={40}
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+33 6 00 00 00 00"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-[#0284C7]"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Une seule participation par personne et par numéro WhatsApp est autorisée.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="claim-country" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Pays de résidence *
              </label>
              <select
                id="claim-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0284C7]"
              >
                {EUROPEAN_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="claim-city" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Ville de résidence *
              </label>
              <input
                id="claim-city"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex : Paris, Bruxelles, Lyon..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="claim-code" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Numéro de participation *
            </label>
            <input
              id="claim-code"
              type="text"
              required
              value={participationCode}
              onChange={(e) => setParticipationCode(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-slate-50 font-mono font-bold text-[#081833] focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-1 w-5 h-5 rounded border-slate-300 text-[#081833] focus:ring-[#0284C7]"
            />
            <span className="text-sm text-slate-700 leading-relaxed">
              <span className="font-semibold text-[#081833] inline-flex items-center gap-1.5 mr-1">
                <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                Consentement :
              </span>
              J’accepte l’utilisation de mes données personnelles par EBS FRET MARITIME pour gérer ma participation et la remise éventuelle de mon lot des fêtes de fin d&apos;année 2026.
            </span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-sm font-medium text-rose-900 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-slate-400 text-white font-display font-bold text-base shadow-md transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            <span>
              {submitting ? 'Tirage et validation en cours...' : 'VALIDER ET DÉCOUVRIR MON RÉSULTAT'}
            </span>
          </button>
        </form>
      </div>
    </section>
  );
}
