import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  Globe,
  MessageCircle,
  Phone,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AdminAnalyticsPayload, InteractionEventType } from '../types/contest.ts';

interface AdminAnalyticsChartsProps {
  analytics: AdminAnalyticsPayload;
  onExportInteractionsCsv: () => void;
}

const EVENT_LABELS: Record<InteractionEventType, string> = {
  page_view: 'Vue de page',
  whatsapp_share_click: 'Clic partage WhatsApp',
  website_click: 'Clic site web EBS',
  quiz_started: 'Début questionnaire',
  quiz_completed: 'Questionnaire validé',
  box_selected: 'Boîte choisie',
  participation_completed: 'Participation finalisée',
};

function sanitizeWhatsappHref(rawNumber: string): string {
  const digits = rawNumber.replace(/[^\d]/g, '');
  return digits ? `https://wa.me/${digits}` : '#';
}

export function AdminAnalyticsCharts({
  analytics,
  onExportInteractionsCsv,
}: AdminAnalyticsChartsProps) {
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [whatsappSearch, setWhatsappSearch] = useState('');

  const { summary, dailySeries, countryInteractions, boxPopularity, funnelSteps, whatsappDirectory, recentEvents } =
    analytics;

  // SVG dimensions for Daily Time Series
  const chartWidth = 680;
  const chartHeight = 230;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 32;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const maxDailyVal = useMemo(() => {
    let max = 4;
    for (const d of dailySeries) {
      max = Math.max(max, d.views, d.shares, d.websiteClicks, d.participations);
    }
    return max;
  }, [dailySeries]);

  const buildPolylinePoints = (accessor: (d: (typeof dailySeries)[number]) => number) => {
    if (dailySeries.length === 0) return '';
    return dailySeries
      .map((d, idx) => {
        const x =
          padLeft +
          (dailySeries.length === 1 ? plotW / 2 : (idx / (dailySeries.length - 1)) * plotW);
        const y = padTop + plotH - (accessor(d) / maxDailyVal) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildAreaPath = (accessor: (d: (typeof dailySeries)[number]) => number) => {
    if (dailySeries.length === 0) return '';
    const pts = dailySeries.map((d, idx) => {
      const x =
        padLeft +
        (dailySeries.length === 1 ? plotW / 2 : (idx / (dailySeries.length - 1)) * plotW);
      const y = padTop + plotH - (accessor(d) / maxDailyVal) * plotH;
      return { x, y };
    });
    const lineSeg = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
    const baseY = (padTop + plotH).toFixed(1);
    return `M ${pts[0].x.toFixed(1)},${baseY} L ${lineSeg} L ${pts[pts.length - 1].x.toFixed(1)},${baseY} Z`;
  };

  const maxBoxSelections = useMemo(
    () => Math.max(1, ...boxPopularity.map((b) => b.selections)),
    [boxPopularity]
  );

  const maxCountryTotal = useMemo(
    () => Math.max(1, ...countryInteractions.map((c) => Math.max(c.views, c.participants))),
    [countryInteractions]
  );

  const maxFunnel = useMemo(
    () => Math.max(1, ...funnelSteps.map((f) => f.count)),
    [funnelSteps]
  );

  const filteredWhatsapp = useMemo(() => {
    const q = whatsappSearch.trim().toLowerCase();
    if (!q) return whatsappDirectory;
    return whatsappDirectory.filter(
      (item) =>
        item.fullName.toLowerCase().includes(q) ||
        item.whatsappNumber.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.participationCode.toLowerCase().includes(q)
    );
  }, [whatsappDirectory, whatsappSearch]);

  const hoveredDay = hoveredDayIdx !== null ? dailySeries[hoveredDayIdx] : null;

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {[
          {
            label: 'Vues totales',
            value: summary.totalViews,
            icon: Eye,
            accent: 'text-[#0284C7]',
          },
          {
            label: 'Visiteurs uniques',
            value: summary.uniqueVisitors,
            icon: Users,
            accent: 'text-[#081833]',
          },
          {
            label: 'Partages WhatsApp',
            value: summary.whatsappShareClicks,
            icon: MessageCircle,
            accent: 'text-[#16A34A]',
          },
          {
            label: 'Clics site EBS',
            value: summary.websiteClicks,
            icon: Globe,
            accent: 'text-[#D97706]',
          },
          {
            label: 'Numéros WhatsApp',
            value: summary.collectedWhatsappNumbers,
            icon: Phone,
            accent: 'text-[#DC2626]',
          },
          {
            label: 'Taux finalisation',
            value: `${summary.conversionRatePercent}%`,
            icon: TrendingUp,
            accent: 'text-[#081833]',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <Icon className={`w-4 h-4 shrink-0 ${kpi.accent}`} />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#081833] mt-1.5">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Activity SVG Multi-Series Chart */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#081833]">
                Évolution des vues et interactions (14 derniers jours)
              </h2>
              <p className="text-xs text-slate-500">
                Survolez une journée pour afficher le détail exact des interactions enregistrées.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-1 bg-[#0284C7] rounded-full" />
                Vues
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-1 bg-[#16A34A] rounded-full" />
                Partages WhatsApp
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-1 bg-[#F59E0B] rounded-full" />
                Clics site EBS
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-1 bg-[#DC2626] rounded-full" />
                Participations
              </span>
            </div>
          </div>

          {hoveredDay && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
              <span className="font-bold text-[#081833] font-mono">{hoveredDay.date}</span>
              <span className="text-[#0284C7] font-semibold font-mono tabular-nums">
                Vues : {hoveredDay.views}
              </span>
              <span className="text-[#16A34A] font-semibold font-mono tabular-nums">
                WhatsApp : {hoveredDay.shares}
              </span>
              <span className="text-[#D97706] font-semibold font-mono tabular-nums">
                Site EBS : {hoveredDay.websiteClicks}
              </span>
              <span className="text-[#DC2626] font-semibold font-mono tabular-nums">
                Participations : {hoveredDay.participations}
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full min-w-[460px] h-auto select-none"
              role="img"
              aria-label="Graphique d'évolution des vues et interactions sur 14 jours"
            >
              <defs>
                <linearGradient id="viewsAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH - ratio * plotH;
                const val = Math.round(ratio * maxDailyVal);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748B"
                      fontFamily="monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Area under views */}
              <path d={buildAreaPath((d) => d.views)} fill="url(#viewsAreaFill)" />

              {/* Polylines */}
              <polyline
                fill="none"
                stroke="#0284C7"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolylinePoints((d) => d.views)}
              />
              <polyline
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolylinePoints((d) => d.shares)}
              />
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolylinePoints((d) => d.websiteClicks)}
              />
              <polyline
                fill="none"
                stroke="#DC2626"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolylinePoints((d) => d.participations)}
              />

              {/* Interactive columns & X labels */}
              {dailySeries.map((d, idx) => {
                const x =
                  padLeft +
                  (dailySeries.length === 1 ? plotW / 2 : (idx / (dailySeries.length - 1)) * plotW);
                const colWidth = plotW / Math.max(1, dailySeries.length);
                const yViews = padTop + plotH - (d.views / maxDailyVal) * plotH;
                const isHovered = hoveredDayIdx === idx;
                return (
                  <g
                    key={d.date}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHovered && (
                      <line
                        x1={x}
                        y1={padTop}
                        x2={x}
                        y2={padTop + plotH}
                        stroke="#94A3B8"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={yViews}
                      r={isHovered ? 4.5 : 2.5}
                      fill="#0284C7"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    {idx % 2 === 0 && (
                      <text
                        x={x}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#64748B"
                        fontFamily="monospace"
                      >
                        {d.label}
                      </text>
                    )}
                    <rect
                      x={x - colWidth / 2}
                      y={padTop}
                      width={colWidth}
                      height={plotH}
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Conversion Funnel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#081833]" />
            <h2 className="font-display text-lg font-bold text-[#081833]">
              Parcours & Conversions
            </h2>
          </div>
          <div className="space-y-3.5">
            {funnelSteps.map((step, i) => {
              const widthPct = Math.max(4, Math.round((step.count / maxFunnel) * 100));
              const colors = [
                'bg-[#0284C7]',
                'bg-[#081833]',
                'bg-[#1D3E8A]',
                'bg-[#16A34A]',
                'bg-[#DC2626]',
                'bg-[#D97706]',
              ];
              return (
                <div key={step.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-medium text-slate-700">{step.label}</span>
                    <span className="font-mono tabular-nums font-bold text-[#081833]">
                      {step.count}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${colors[i % colors.length]} transition-all duration-300`}
                      style={{ width: `${step.count === 0 ? 0 : widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Second Row: Countries Chart + 8 Mystery Boxes Popularity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactions by Country */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#081833]">
              Vues, partages & participants par pays
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {countryInteractions.length} pays
            </span>
          </div>

          {countryInteractions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Aucune donnée géographique enregistrée pour le moment.
            </p>
          ) : (
            <div className="space-y-3.5 max-h-80 overflow-y-auto pr-1">
              {countryInteractions.slice(0, 12).map((row) => {
                const viewW = Math.round((row.views / maxCountryTotal) * 100);
                const partW = Math.round((row.participants / maxCountryTotal) * 100);
                return (
                  <div key={row.country} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-[#081833]">{row.country}</span>
                      <span className="font-mono tabular-nums text-xs text-slate-600">
                        {row.views} vues · {row.participants} part. · {row.whatsappShares} WhatsApp ·{' '}
                        <span className="text-emerald-700 font-bold">{row.winners} gagn.</span>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#0284C7] rounded-full"
                          style={{ width: `${row.views > 0 ? Math.max(4, viewW) : 0}%` }}
                          title={`Vues: ${row.views}`}
                        />
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#F59E0B] rounded-full"
                          style={{ width: `${row.participants > 0 ? Math.max(4, partW) : 0}%` }}
                          title={`Participants: ${row.participants}`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 8 Boxes Popularity SVG Bar Chart */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#081833]">
              Choix & gains par Boîte Mystère (1 à 8)
            </h2>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#081833]" />
                Sélections
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#16A34A]" />
                Gagnants
              </span>
            </div>
          </div>

          <div className="grid grid-cols-8 gap-2 sm:gap-3 items-end h-52 pt-6 border-b border-slate-200 pb-2">
            {boxPopularity.map((b) => {
              const selH = Math.round((b.selections / maxBoxSelections) * 100);
              const winH = Math.round((b.winners / maxBoxSelections) * 100);
              return (
                <div key={b.boxNumber} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[#081833]">
                    {b.selections}
                  </span>
                  <div className="w-full max-w-[36px] flex items-end justify-center gap-1 flex-1">
                    <div
                      className="w-1/2 bg-[#081833] rounded-t-sm transition-all duration-300"
                      style={{ height: `${b.selections > 0 ? Math.max(8, selH) : 3}%` }}
                      title={`Boîte #${b.boxNumber} : ${b.selections} sélections`}
                    />
                    <div
                      className="w-1/2 bg-[#16A34A] rounded-t-sm transition-all duration-300"
                      style={{ height: `${b.winners > 0 ? Math.max(8, winH) : 0}%` }}
                      title={`Boîte #${b.boxNumber} : ${b.winners} gagnants`}
                    />
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-600">
                    #{b.boxNumber}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* WhatsApp Numbers Directory */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#081833]">
              Répertoire des numéros WhatsApp collectés ({whatsappDirectory.length})
            </h2>
            <p className="text-xs text-slate-500">
              Tous les contacts enregistrés lors de la finalisation des participations (gagnants et non gagnants).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={whatsappSearch}
                onChange={(e) => setWhatsappSearch(e.target.value)}
                placeholder="Rechercher numéro, nom, pays..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#0284C7]"
              />
            </div>
            <button
              type="button"
              onClick={onExportInteractionsCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#081833] hover:bg-[#0F2C61] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter CSV interactions</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4">Participant</th>
                <th className="py-2.5 pr-4">Numéro WhatsApp</th>
                <th className="py-2.5 pr-4">Pays & Ville</th>
                <th className="py-2.5 pr-4">Boîte / Résultat</th>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWhatsapp.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 text-xs">
                    Aucun numéro WhatsApp enregistré pour le moment.
                  </td>
                </tr>
              ) : (
                filteredWhatsapp.map((w) => (
                  <tr key={w.participantId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4">
                      <div className="font-semibold text-[#081833]">{w.fullName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{w.participationCode}</div>
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">
                      {w.whatsappNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      <span className="font-medium text-slate-800">{w.country}</span>
                      <span className="text-slate-500"> · {w.city}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      {w.boxNumber ? <span className="font-mono mr-2">#{w.boxNumber}</span> : null}
                      {w.isWinner === true ? (
                        <span className="font-semibold text-emerald-700">Gagnant</span>
                      ) : w.isWinner === false ? (
                        <span className="text-slate-500">Non gagnant</span>
                      ) : (
                        <span className="text-amber-700">En cours</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                      {new Date(w.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 pr-2">
                      <a
                        href={sanitizeWhatsappHref(w.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Écrire</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Recent Interaction Feed */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#081833]">
          Journal des interactions en temps réel
        </h2>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4">Date & heure</th>
                <th className="py-2 pr-4">Interaction</th>
                <th className="py-2 pr-4">Page / Étape</th>
                <th className="py-2 pr-4">Pays</th>
                <th className="py-2 pr-4">Appareil</th>
                <th className="py-2 pr-4">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    Aucune interaction enregistrée pour le moment.
                  </td>
                </tr>
              ) : (
                recentEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(evt.createdAt).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2 pr-4 font-semibold text-[#081833]">
                      {EVENT_LABELS[evt.eventType] || evt.eventType}
                    </td>
                    <td className="py-2 pr-4 font-mono text-slate-600">{evt.step}</td>
                    <td className="py-2 pr-4 text-slate-700">{evt.country || 'Non détecté'}</td>
                    <td className="py-2 pr-4 text-slate-500">{evt.userAgentSummary || '—'}</td>
                    <td className="py-2 pr-4 font-mono text-slate-700">
                      {evt.whatsappNumber ? `${evt.fullName || ''} (${evt.whatsappNumber})` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
