import React, { useState } from 'react';
import { ArrowRight, ExternalLink, MessageCircle, ShieldCheck } from 'lucide-react';
import { trackInteraction } from '../lib/analytics.ts';
import type { CampaignConfig, ClientSessionState } from '../types/contest.ts';

interface WhatsappShareStepProps {
  campaign: CampaignConfig;
  session: ClientSessionState;
  onShareRecorded: (updatedSession: ClientSessionState) => void;
  onContinueToClaim: () => void;
  onBackHome: () => void;
}

export function WhatsappShareStep({
  campaign,
  session,
  onShareRecorded,
  onContinueToClaim,
  onBackHome,
}: WhatsappShareStepProps) {
  const shareUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : campaign.officialAppUrl;

  const shareText = `Grand Jeu-Concours Fêtes de Fin d'Année 2026 EBS FRET MARITIME ! Choisis l'une des 8 boîtes mystères et tente de gagner 1 carton de 60 × 40 × 40 cm gratuit pour un envoi Europe ↔ République du Congo. Participe ici : ${shareUrl}`;
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const [declaredCount, setDeclaredCount] = useState<number>(
    session.share?.declaredCount || campaign.requiredShareCount || 10
  );
  const [clickedWhatsapp, setClickedWhatsapp] = useState<boolean>(Boolean(session.share));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirmShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/contest/share', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify({
          declaredCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur lors de l’enregistrement.');
        return;
      }
      if (data.session) {
        onShareRecorded(data.session);
      }
      onContinueToClaim();
    } catch {
      setErrorMsg('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <MessageCircle className="w-7 h-7 text-[#16A34A]" />
          </div>
          <p className="text-xs font-bold tracking-wider text-[#0284C7]">
            BOÎTE N° {session.selectedBoxNumber || '—'} RÉSERVÉE · ÉTAPE PARTAGE WHATSAPP
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#081833]">
            UNE DERNIÈRE ÉTAPE !
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Partagez le Grand Jeu-Concours EBS FRET MARITIME avec votre entourage puis renseignez vos coordonnées pour découvrir si votre boîte est gagnante.
          </p>
        </div>

        {/* Rule transparency box */}
        {campaign.requireWhatsappShare && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950 space-y-1.5">
            <div className="font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D97706] shrink-0" />
              <span>Condition prévue au règlement</span>
            </div>
            <p className="text-amber-900 leading-relaxed">
              Le règlement du concours prévoit le partage de l’invitation à{' '}
              <span className="font-bold font-mono">{campaign.requiredShareCount}</span> personnes congolaises de votre entourage. Pour des raisons de confidentialité WhatsApp, aucun outil externe ne vérifie automatiquement vos messages : votre déclaration sera vérifiée par l’équipe EBS lors du contrôle final.
            </p>
          </div>
        )}

        {/* Direct WhatsApp CTA */}
        <div>
          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setClickedWhatsapp(true);
              trackInteraction('whatsapp_share_click', 'share', session.sessionToken);
            }}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-display font-bold text-base shadow-md transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            <span>PARTAGER SUR WHATSAPP</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* Declaration form for administrative verification */}
        <form onSubmit={handleConfirmShare} className="space-y-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="share-count" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Nombre de contacts partagés
            </label>
            <input
              id="share-count"
              type="number"
              min={1}
              max={100}
              value={declaredCount}
              onChange={(e) => setDeclaredCount(Number(e.target.value))}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono tabular-nums focus:outline-none focus:border-[#0284C7]"
              required
            />
          </div>

          {errorMsg && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onBackHome}
              className="w-full sm:w-auto px-5 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
            >
              Retour à l’accueil
            </button>

            <button
              type="submit"
              disabled={submitting || !clickedWhatsapp}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#081833] hover:bg-[#0F2C61] disabled:bg-slate-400 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <span>
                {submitting ? 'Enregistrement...' : 'Continuer vers mes coordonnées'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {!clickedWhatsapp && (
            <p className="text-xs text-slate-500 text-right">
              Cliquez d’abord sur « PARTAGER SUR WHATSAPP » ci-dessus pour activer la confirmation.
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
