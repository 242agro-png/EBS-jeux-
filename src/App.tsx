import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Globe, MessageCircle } from 'lucide-react';
import { testFirestoreConnection } from './lib/firebase.ts';
import { trackInteraction } from './lib/analytics.ts';
import { fetchPublicContestState, type PublicApiResponse } from './lib/contestApi.ts';
import { createDefaultBoxes, createDefaultCampaign } from './lib/contestDefaults.ts';
import { AppErrorBoundary, EbsLogoMark } from './components/EbsBrandMarks.tsx';
import { EBSHeader } from './components/EBSHeader.tsx';
import { HomePage } from './components/HomePage.tsx';
import { QuestionnaireStep } from './components/QuestionnaireStep.tsx';
import { MysteryBoxesStep } from './components/MysteryBoxesStep.tsx';
import { ResultStep } from './components/ResultStep.tsx';
import { WhatsappShareStep } from './components/WhatsappShareStep.tsx';
import { PrizeClaimStep } from './components/PrizeClaimStep.tsx';
import { RulesPage } from './components/RulesPage.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { FestiveOpeningOverlay } from './components/FestiveOpeningOverlay.tsx';
import type {
  AppStep,
  ClientSessionState,
} from './types/contest.ts';

function createInitialPublicState(): PublicApiResponse {
  return {
    campaign: createDefaultCampaign(),
    isOpenForPlay: true,
    closedReason: null,
    boxes: createDefaultBoxes().map((b) => ({
      id: b.id,
      boxNumber: b.boxNumber,
      label: b.label,
      isEnabled: b.isEnabled,
    })),
    existingSession: null,
  };
}

export function App() {
  const [step, setStep] = useState<AppStep>('home');
  const [publicState, setPublicState] = useState<PublicApiResponse>(() =>
    createInitialPublicState()
  );
  const [session, setSession] = useState<ClientSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [showOpeningOverlay, setShowOpeningOverlay] = useState(true);

  const loadPublicData = useCallback(async () => {
    try {
      const data = await fetchPublicContestState(session?.sessionToken);
      setPublicState(data);
      if (data.existingSession && !session) {
        setSession(data.existingSession);
      }
    } catch (err) {
      console.error('Failed to load contest state:', err);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    testFirestoreConnection();
    loadPublicData();
  }, []);

  useEffect(() => {
    if (!loading && step !== 'admin') {
      trackInteraction('page_view', step, session?.sessionToken);
    }
  }, [step, loading]);

  const resolveStepForSession = (sess: ClientSessionState | null): AppStep => {
    if (!sess) return 'questionnaire';
    if (sess.status === 'quiz_completed') return 'boxes';
    if (sess.status === 'box_selected') {
      return publicState.campaign.requireWhatsappShare ? 'share' : 'claim';
    }
    if (sess.status === 'shared') return 'claim';
    if (sess.status === 'completed' || sess.status === 'played' || sess.status === 'claimed') {
      return 'result';
    }
    return 'boxes';
  };

  const handleStartContest = () => {
    setNoticeMessage(null);
    if (session) {
      setStep(resolveStepForSession(session));
    } else {
      trackInteraction('quiz_started', 'home');
      setStep('questionnaire');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (target: AppStep) => {
    setNoticeMessage(null);
    if (target === 'boxes') {
      setStep(resolveStepForSession(session));
    } else {
      setStep(target);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const { campaign, boxes, isOpenForPlay, closedReason } = publicState;

  return (
    <AppErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <EBSHeader
          currentStep={step}
          hasActiveSession={Boolean(session)}
          onNavigate={handleNavigate}
          onPrimaryAction={handleStartContest}
        />

        {noticeMessage && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-center text-sm font-medium text-amber-950">
            {noticeMessage}
          </div>
        )}

        <main className="flex-1">
          {step === 'home' && showOpeningOverlay && (
            <FestiveOpeningOverlay
              onContinue={() => setShowOpeningOverlay(false)}
              onStartContest={() => {
                setShowOpeningOverlay(false);
                handleStartContest();
              }}
            />
          )}

          {step === 'home' && (
            <HomePage
              campaign={campaign}
              boxes={boxes}
              isOpenForPlay={isOpenForPlay}
              closedReason={closedReason}
              hasActiveSession={Boolean(session)}
              onStartContest={handleStartContest}
              onOpenRules={() => handleNavigate('rules')}
              onWebsiteClick={() => trackInteraction('website_click', step, session?.sessionToken)}
            />
          )}

          {step === 'questionnaire' && (
            <QuestionnaireStep
              onBackHome={() => handleNavigate('home')}
              onCompleted={(newSession, alreadyParticipated, message) => {
                setSession(newSession);
                if (alreadyParticipated && message) {
                  setNoticeMessage(message);
                }
                setStep(resolveStepForSession(newSession));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {step === 'boxes' && session && (
            <MysteryBoxesStep
              boxes={boxes}
              session={session}
              onBoxSelected={(updated) => {
                setSession(updated);
                setStep(campaign.requireWhatsappShare ? 'share' : 'claim');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {step === 'share' && session && (
            <WhatsappShareStep
              campaign={campaign}
              session={session}
              onShareRecorded={(updated) => setSession(updated)}
              onContinueToClaim={() => handleNavigate('claim')}
              onBackHome={() => handleNavigate('home')}
            />
          )}

          {step === 'claim' && session && (
            <PrizeClaimStep
              session={session}
              onCompletedAndRevealed={(updated) => {
                setSession(updated);
                setStep('result');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {step === 'result' && session && (
            <ResultStep
              campaign={campaign}
              session={session}
              onOpenRules={() => handleNavigate('rules')}
              onBackHome={() => handleNavigate('home')}
            />
          )}

          {step === 'rules' && (
            <RulesPage campaign={campaign} onBack={() => handleNavigate('home')} />
          )}

          {step === 'admin' && (
            <AdminDashboard onCampaignUpdated={loadPublicData} />
          )}
        </main>

        {/* Quiet Maritime Footer */}
        <footer className="bg-[#061229] text-slate-300 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm">
            <div className="flex items-center gap-3">
              <EbsLogoMark className="h-9 w-auto" framed />
              <div>
                <span className="font-display font-bold text-white">EBS FRET MARITIME</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>Fret maritime Europe ↔ République du Congo</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5">
              <a
                href="https://ebsfret.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackInteraction('website_click', 'footer', session?.sessionToken)}
                className="inline-flex items-center gap-1.5 text-sky-300 hover:text-white font-medium"
              >
                <Globe className="w-4 h-4" />
                <span>Pour en savoir plus sur notre société EBS</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => handleNavigate('rules')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Règlement du jeu
              </button>
              <a
                href={campaign.officialWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp {campaign.officialWhatsappNumber}</span>
              </a>
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Administration
              </button>
            </div>
          </div>

          {/* Dedicated Bottom WhatsApp Share Bar (never overlaps page text or Netlify badge) */}
          {step !== 'admin' && (
            <div className="border-t border-white/10 bg-[#040D1F]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-16 sm:pb-6 flex items-center justify-center sm:justify-start">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Grand Jeu-Concours Fêtes de Fin d'Année 2026 EBS FRET MARITIME ! Choisis l'une des 8 boîtes mystères et tente de gagner 1 carton de 60 × 40 × 40 cm gratuit pour un envoi Europe - République du Congo. Participe ici : https://ebsjeux.netlify.app/`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackInteraction('whatsapp_share_click', step, session?.sessionToken)}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-display font-bold text-xs sm:text-sm shadow-xl border-2 border-white/25 transition-transform hover:scale-[1.02]"
                  aria-label="Partager le jeu-concours EBS FRET MARITIME sur WhatsApp"
                >
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span>PARTAGER SUR WHATSAPP</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </div>
          )}
        </footer>
      </div>
    </AppErrorBoundary>
  );
}

export default App;
