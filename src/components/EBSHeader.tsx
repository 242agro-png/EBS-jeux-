import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { EbsLogoMark } from './EbsBrandMarks.tsx';
import type { AppStep } from '../types/contest.ts';

interface EBSHeaderProps {
  currentStep: AppStep;
  hasActiveSession: boolean;
  onNavigate: (step: AppStep) => void;
  onPrimaryAction: () => void;
}

export function EBSHeader({
  currentStep,
  hasActiveSession,
  onNavigate,
  onPrimaryAction,
}: EBSHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { label: string; step: AppStep }[] = [
    { label: 'Accueil', step: 'home' },
    { label: 'Les 8 Boîtes', step: 'boxes' },
    { label: 'Règlement', step: 'rules' },
    { label: 'Espace Admin', step: 'admin' },
  ];

  const handleNav = (step: AppStep) => {
    setMobileMenuOpen(false);
    onNavigate(step);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Official Company Logo */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] rounded-lg cursor-pointer"
          aria-label="Accueil EBS FRET MARITIME"
        >
          <EbsLogoMark className="h-11 sm:h-12 w-auto" />
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => {
            const active = currentStep === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => handleNav(item.step)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-[#081833] font-semibold border-[#D97706]'
                    : 'border-transparent hover:text-[#081833] hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onPrimaryAction();
            }}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
          >
            {hasActiveSession ? 'Ma Participation' : 'Participer'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => handleNav(item.step)}
              className={`w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                currentStep === item.step
                  ? 'bg-[#081833] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onPrimaryAction();
            }}
            className="w-full py-3 px-4 rounded-full bg-[#DC2626] text-white text-sm font-semibold text-center"
          >
            {hasActiveSession ? 'Ma Participation' : 'Participer maintenant'}
          </button>
        </div>
      )}
    </header>
  );
}
