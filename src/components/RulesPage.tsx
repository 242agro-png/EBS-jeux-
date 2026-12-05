import React from 'react';
import { ArrowLeft, ExternalLink, MessageCircle, ShieldCheck } from 'lucide-react';
import type { CampaignConfig } from '../types/contest.ts';

interface RulesPageProps {
  campaign: CampaignConfig;
  onBack: () => void;
}

function formatDateFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function RulesPage({ campaign, onBack }: RulesPageProps) {
  const sections = [
    { title: '1. Organisateur légal', body: campaign.legalOrganizer },
    {
      title: '2. Dates officielles du concours',
      body: `Du ${formatDateFr(campaign.startDate)} au ${formatDateFr(campaign.endDate)}.`,
    },
    { title: '3. Conditions d’éligibilité', body: campaign.eligibilityRules },
    { title: '4. Modalités de sélection et tirage', body: campaign.selectionModalities },
    { title: '5. Récompense mise en jeu', body: campaign.prizeHeadline },
    { title: '6. Conditions d’utilisation du lot', body: campaign.prizeUsageConditions },
    { title: '7. Modalités de réclamation', body: campaign.claimModalities },
    { title: '8. Protection des données personnelles', body: campaign.dataProtectionPolicy },
  ];

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#0284C7] mb-1">
              TRANSPARENCE & ENGAGEMENT
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#081833]">
              Règlement du jeu — EBS FRET MARITIME
            </h1>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {sections.map((sec) => (
            <article key={sec.title} className="py-5 first:pt-0 last:pb-0 space-y-2">
              <h2 className="font-display text-lg font-bold text-[#081833]">{sec.title}</h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {sec.body}
              </p>
            </article>
          ))}
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0284C7] mt-0.5 shrink-0" />
            <p className="text-xs sm:text-sm text-slate-600">
              Service commercial indépendant EBS FRET MARITIME. Les drapeaux affichés illustrent exclusivement la liaison maritime commerciale Europe ↔ République du Congo sans aucune affiliation institutionnelle.
            </p>
          </div>
          <a
            href={campaign.officialWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{campaign.officialWhatsappNumber}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </section>
  );
}
