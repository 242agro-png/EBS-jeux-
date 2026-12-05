import React, { useEffect, useState } from 'react';
import { ArrowRight, Calendar, ExternalLink, Gift, Globe, Package, ShieldCheck, Ship } from 'lucide-react';
import { motion } from 'motion/react';
import { CongoFlagIcon, EbsLogoMark, EuFlagIcon } from './EbsBrandMarks.tsx';
import { FestiveBackgroundCanvas } from './FestiveBackgroundCanvas.tsx';
import type { CampaignConfig, MysteryBoxPublic } from '../types/contest.ts';

interface HomePageProps {
  campaign: CampaignConfig;
  boxes: MysteryBoxPublic[];
  isOpenForPlay: boolean;
  closedReason: string | null;
  hasActiveSession: boolean;
  onStartContest: () => void;
  onOpenRules: () => void;
  onWebsiteClick: () => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeCountdown(endIso: string): CountdownParts {
  const target = Date.parse(endIso);
  const now = Date.now();
  if (Number.isNaN(target) || target <= now) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const diff = target - now;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, expired: false };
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

export function HomePage({
  campaign,
  boxes,
  isOpenForPlay,
  closedReason,
  hasActiveSession,
  onStartContest,
  onOpenRules,
  onWebsiteClick,
}: HomePageProps) {
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    computeCountdown(campaign.endDate)
  );
  const [heroImgError, setHeroImgError] = useState(false);
  const [cartonImgError, setCartonImgError] = useState(false);
  const [portImgError, setPortImgError] = useState(false);

  useEffect(() => {
    setCountdown(computeCountdown(campaign.endDate));
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(campaign.endDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [campaign.endDate]);

  return (
    <div className="relative bg-slate-50/80 text-slate-900 overflow-hidden">
      {/* Continuous festive falling paper confetti rain clearly visible behind & across homepage */}
      <FestiveBackgroundCanvas density="high" className="z-10 opacity-90" />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061229]/95 via-[#0B224B]/90 to-[#0E3A78]/90 text-white">
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Column: Official Campaign Proposition */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-4">
                  <EbsLogoMark className="h-14 sm:h-16 w-auto" framed />
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-amber-300">
                      ÉDITION SPÉCIALE · FÊTES DE FIN D&apos;ANNÉE 2026
                    </p>
                    <p className="text-sm text-slate-200 mt-0.5">
                      Grand Jeu-Concours Officiel · Europe ↔ République du Congo
                    </p>
                  </div>
                </div>

                {/* Route Flags Strip */}
                <div className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-slate-100">
                  <EuFlagIcon className="w-7 h-5 shrink-0" />
                  <span className="font-medium">Europe</span>
                  <span aria-hidden="true" className="text-amber-300 font-bold">
                    ↔
                  </span>
                  <CongoFlagIcon className="w-7 h-5 shrink-0" />
                  <span className="font-medium">République du Congo</span>
                </div>

                <div>
                  <p className="text-sm sm:text-base font-bold tracking-wide text-[#F59E0B] mb-2">
                    {campaign.subtitle || 'CÉLÉBRATION DES FÊTES DE FIN D’ANNÉE 2026 — TENTEZ VOTRE CHANCE !'}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.4rem] font-extrabold leading-[1.08] tracking-tight text-white">
                    GRAND JEU-CONCOURS : LES 8 BOÎTES MYSTÈRES
                  </h1>
                </div>

                <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                  Pour célébrer les fêtes de fin d&apos;année 2026, choisissez une boîte, complétez vos informations et découvrez si vous remportez{' '}
                  <span className="font-bold text-amber-300">
                    {campaign.prizeHeadline}
                  </span>
                </p>

                {/* Primary CTA */}
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onStartContest}
                    disabled={!isOpenForPlay}
                    className="inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-full bg-[#F59E0B] hover:bg-[#D97706] disabled:bg-slate-500 text-slate-950 font-display text-base sm:text-lg font-extrabold tracking-wide shadow-lg transition-transform active:scale-[0.99] cursor-pointer whitespace-nowrap"
                  >
                    <span>{hasActiveSession ? 'VOIR MA PARTICIPATION' : 'PARTICIPER MAINTENANT'}</span>
                    <ArrowRight className="w-5 h-5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRules}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-white/25 hover:bg-white/10 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0 text-amber-300" />
                    <span>Consulter le règlement</span>
                  </button>
                  <a
                    href="https://ebsfret.netlify.app/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onWebsiteClick}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Globe className="w-4 h-4 shrink-0 text-sky-300" />
                    <span>Pour en savoir plus sur notre société EBS</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-300" />
                  </a>
                </div>

                {!isOpenForPlay && closedReason && (
                  <p className="text-sm font-medium text-amber-200 bg-rose-950/60 border border-rose-400/30 rounded-xl px-4 py-3">
                    {closedReason}
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Cargo Ship & Prize Carton Showcase */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="relative flex-1 min-h-[220px] rounded-2xl overflow-hidden border border-white/15 bg-[#061229]">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_cargo_ship_1796487544640.jpg"
                    alt="Navire porte-conteneurs EBS Fret Maritime entre l'Europe et la République du Congo"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#0B224B] to-[#0284C7] text-center">
                    <Ship className="w-16 h-16 text-amber-300 mb-3" />
                    <p className="font-display font-bold text-lg">Fret Maritime International</p>
                    <p className="text-sm text-slate-200">Liaison Europe ↔ République du Congo</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#061229]/85 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 text-xs text-slate-100">
                  <span className="font-semibold">Fret maritime conteneurisé</span>
                  <span aria-hidden="true">·</span>
                  <span>Brazzaville & Pointe-Noire</span>
                </div>
              </div>

              <div className="rounded-2xl bg-white text-slate-900 p-3.5 border border-slate-200 flex items-center gap-4">
                <div className="w-20 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                  {!cartonImgError ? (
                    <img
                      src="/src/assets/images/ebs_carton_box_1796487545759.jpg"
                      alt="Carton d'expédition EBS 60 x 40 x 40 cm"
                      referrerPolicy="no-referrer"
                      onError={() => setCartonImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-amber-50">
                      <Package className="w-8 h-8 text-[#081833]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#DC2626]">LOT OFFICIEL À GAGNER</p>
                  <p className="font-display text-sm sm:text-base font-bold text-[#081833] leading-snug mt-0.5">
                    {campaign.prizeHeadline}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TOP SECTION: 8 MYSTERY BOXES PREVIEW (COMPACT, BEFORE CONTEST PERIOD) */}
      <section className="relative z-20 max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-8">
        <div className="text-center max-w-2xl mx-auto mb-6">
          <p className="text-xs font-bold tracking-widest text-[#0284C7] mb-1.5">
            FÊTES DE FIN D&apos;ANNÉE 2026 · TIRAGE SÉCURISÉ
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#081833]">
            8 BOÎTES MYSTÈRES
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Choisissez une boîte et découvrez votre cadeau !
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-xl mx-auto">
          {boxes.map((box, index) => (
            <motion.button
              key={box.id}
              type="button"
              onClick={onStartContest}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: index * 0.025 }}
              whileHover={{ y: -2 }}
              className="group relative rounded-lg bg-gradient-to-b from-[#0C2654] to-[#071633] border border-[#F59E0B]/40 hover:border-[#F59E0B] p-2 sm:p-2.5 text-center text-white shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <div className="mx-auto w-7 h-7 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center mb-1 group-hover:bg-[#F59E0B]/25 transition-colors">
                <Gift className="w-3.5 h-3.5 text-[#F59E0B]" />
              </div>
              <div className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#F59E0B] leading-tight">
                {box.boxNumber}
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold text-slate-200 mt-0.5">
                Boîte {box.boxNumber}
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* CONTEST PERIOD, COUNTDOWN & CTA BANNER */}
      <section className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 pb-12">
        <div className="rounded-2xl bg-[#081833] text-white p-6 sm:p-8 space-y-6 shadow-md">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white/10 border border-white/15 p-4 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 mb-1">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Période du concours</span>
              </div>
              <p className="text-sm sm:text-base font-semibold text-white">
                Du {formatDateFr(campaign.startDate)} au {formatDateFr(campaign.endDate)}
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4">
              <p className="text-xs font-semibold text-amber-300 mb-1.5">
                Clôture du concours dans
              </p>
              {countdown.expired ? (
                <p className="text-sm font-bold text-rose-300">Concours clôturé</p>
              ) : (
                <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                  <div className="bg-[#061229]/70 rounded-lg py-1.5">
                    <div className="text-lg font-bold text-white">{String(countdown.days).padStart(2, '0')}</div>
                    <div className="text-[11px] text-slate-300">Jours</div>
                  </div>
                  <div className="bg-[#061229]/70 rounded-lg py-1.5">
                    <div className="text-lg font-bold text-white">{String(countdown.hours).padStart(2, '0')}</div>
                    <div className="text-[11px] text-slate-300">Heures</div>
                  </div>
                  <div className="bg-[#061229]/70 rounded-lg py-1.5">
                    <div className="text-lg font-bold text-white">{String(countdown.minutes).padStart(2, '0')}</div>
                    <div className="text-[11px] text-slate-300">Min</div>
                  </div>
                  <div className="bg-[#061229]/70 rounded-lg py-1.5">
                    <div className="text-lg font-bold text-amber-300">{String(countdown.seconds).padStart(2, '0')}</div>
                    <div className="text-[11px] text-slate-300">Sec</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-white/15 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1 text-center md:text-left">
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-amber-300">
                {campaign.prizeHeadline}
              </h3>
              <p className="text-sm text-slate-300">
                Participation rapide en 4 questions · Résultat révélé dès validation de vos coordonnées
              </p>
            </div>
            <button
              type="button"
              onClick={onStartContest}
              disabled={!isOpenForPlay}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-slate-600 text-white font-display font-bold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>PARTICIPER MAINTENANT</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS & MARITIME TRUST SECTION */}
      <section className="relative bg-white/85 border-t border-slate-200 py-14 sm:py-16">
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video">
            {!portImgError ? (
              <img
                src="/src/assets/images/maritime_port_logistics_1796487546997.jpg"
                alt="Terminal portuaire maritime international"
                referrerPolicy="no-referrer"
                onError={() => setPortImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#081833] text-white p-6">
                <Ship className="w-12 h-12 text-amber-300" />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#081833]">
                Comment fonctionne le jeu-concours ?
              </h2>
              <p className="text-slate-600 mt-1.5">
                Un parcours festif, simple et sécurisé vers la République du Congo.
              </p>
            </div>

            <div className="space-y-4 divide-y divide-slate-100">
              <div className="pt-2">
                <h3 className="font-display font-bold text-base text-[#081833]">
                  01. Répondez aux 4 questions de participation
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Confirmez votre pays de résidence en Europe et votre consentement pour enregistrer votre participation.
                </p>
              </div>
              <div className="pt-4">
                <h3 className="font-display font-bold text-base text-[#081833]">
                  02. Choisissez l’une des 8 boîtes mystères
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Sélectionnez votre boîte puis complétez l&apos;étape de partage pour préparer l&apos;ouverture finale.
                </p>
              </div>
              <div className="pt-4">
                <h3 className="font-display font-bold text-base text-[#081833]">
                  03. Renseignez vos coordonnées et découvrez votre résultat
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Une fois toutes les informations requises validées, votre résultat officiel s&apos;affiche immédiatement. En cas de gain, contactez EBS sur WhatsApp ({campaign.officialWhatsappNumber}).
                </p>
              </div>
            </div>

            <div className="pt-2">
              <a
                href="https://ebsfret.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={onWebsiteClick}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#081833] hover:bg-[#0F2C61] text-white text-sm font-semibold transition-colors shadow-sm"
              >
                <Globe className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Pour en savoir plus sur notre société EBS</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
