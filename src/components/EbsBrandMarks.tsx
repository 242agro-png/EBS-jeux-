import React, { useState } from 'react';

export const OFFICIAL_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-04_at_21.43.23_927456c8.jpeg';

export function EbsLogoMark({
  className = 'h-12 w-auto',
  framed = false,
}: {
  className?: string;
  framed?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-10 h-10 shrink-0"
        aria-label="EBS FRET MARITIME"
      >
        <rect width="64" height="64" rx="14" fill="#081833" />
        <path d="M10 35H54L47 45H17L10 35Z" fill="#FFFFFF" />
        <path
          d="M11 50C15 47.5 19 47.5 23 50C27 52.5 31 52.5 35 50C39 47.5 43 47.5 47 50C49.5 51.5 51.5 51.5 54 50"
          stroke="#38BDF8"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${
        framed ? 'bg-white rounded-xl px-2.5 py-1.5 shadow-sm' : ''
      }`}
    >
      <img
        src={OFFICIAL_LOGO_SRC}
        alt="Logo officiel EBS FRET MARITIME"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${className} object-contain select-none`}
      />
    </span>
  );
}

export function EuFlagIcon({ className = 'w-7 h-5' }: { className?: string }) {
  const stars = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * 30 * Math.PI) / 180;
    const cx = 18 + Math.cos(angle) * 7.2;
    const cy = 12 + Math.sin(angle) * 7.2;
    return { cx, cy };
  });

  return (
    <svg viewBox="0 0 36 24" className={`${className} rounded-[3px] shadow-xs`} aria-label="Drapeau de l'Union européenne">
      <rect width="36" height="24" fill="#003399" />
      {stars.map((s, idx) => (
        <circle key={idx} cx={s.cx} cy={s.cy} r="1.05" fill="#FFCC00" />
      ))}
    </svg>
  );
}

export function CongoFlagIcon({ className = 'w-7 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 24" className={`${className} rounded-[3px] shadow-xs`} aria-label="Drapeau de la République du Congo">
      <rect width="36" height="24" fill="#FBDE4A" />
      <polygon points="0,0 24,0 0,24" fill="#009543" />
      <polygon points="36,24 12,24 36,0" fill="#DC241F" />
    </svg>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Une erreur inattendue est survenue.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              Interruption momentanée
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#081833] text-white text-sm font-semibold hover:bg-[#0F2B5B] transition-colors"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
