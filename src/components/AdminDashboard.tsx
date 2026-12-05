import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import {
  Download,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import { EUROPEAN_COUNTRIES } from '../data/europeanCountries.ts';
import { AdminAnalyticsCharts } from './AdminAnalyticsCharts.tsx';
import type {
  AdminDashboardPayload,
  AdminRole,
  CampaignConfig,
  ClaimStatus,
  MysteryBoxConfig,
  ShareValidationStatus,
} from '../types/contest.ts';

type AdminTab = 'overview' | 'analytics' | 'participants' | 'claims' | 'game' | 'rules_roles';

interface AdminDashboardProps {
  onCampaignUpdated: () => void;
}

export function AdminDashboard({ onCampaignUpdated }: AdminDashboardProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');

  // Editable states
  const [campaignDraft, setCampaignDraft] = useState<CampaignConfig | null>(null);
  const [boxesDraft, setBoxesDraft] = useState<MysteryBoxConfig[]>([]);

  // New reward form
  const [newRewardName, setNewRewardName] = useState('');
  const [newRewardDims, setNewRewardDims] = useState('60 × 40 × 40 cm');
  const [newRewardQty, setNewRewardQty] = useState(10);
  const [newRewardDesc, setNewRewardDesc] = useState('');

  // New admin form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('manager');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const fetchDashboard = useCallback(async (firebaseUser: User) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Accès administrateur refusé.');
        setDashboard(null);
        return;
      }
      setDashboard(data);
      setCampaignDraft(data.campaign);
      setBoxesDraft(data.boxes);
    } catch {
      setErrorMsg('Impossible de charger le tableau de bord administrateur.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      fetchDashboard(user);
    }
  }, [authReady, user, fetchDashboard]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Connexion Google annulée.';
      setErrorMsg(message);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setDashboard(null);
  };

  const syncCampaignToFirestore = async (camp: CampaignConfig) => {
    try {
      const {
        enforceDateWindow: _edw,
        requireCongoleseNationality: _rcn,
        requireKnownEbs: _rke,
        allowedCountries: _ac,
        officialWhatsappNumber: _own,
        officialWhatsappUrl: _owu,
        ...firestoreCampaign
      } = camp;
      await setDoc(doc(db, 'campaigns', camp.id), firestoreCampaign);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `campaigns/${camp.id}`);
    }
  };

  const syncBoxesToFirestore = async (boxes: MysteryBoxConfig[]) => {
    for (const box of boxes) {
      try {
        await setDoc(doc(db, 'mystery_boxes', box.id), box);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `mystery_boxes/${box.id}`);
      }
    }
  };

  const notifySaved = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(null), 4000);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !campaignDraft) return;
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/campaign', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(campaignDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Échec de la mise à jour.');
        return;
      }
      await syncCampaignToFirestore(data.campaign).catch(() => {});
      await fetchDashboard(user);
      onCampaignUpdated();
      notifySaved('Paramètres de la campagne et règlement enregistrés.');
    } catch {
      setErrorMsg('Erreur lors de l’enregistrement de la campagne.');
    }
  };

  const handleSaveBoxes = async () => {
    if (!user) return;
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/boxes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ boxes: boxesDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Échec de la configuration des boîtes.');
        return;
      }
      await syncBoxesToFirestore(data.boxes).catch(() => {});
      await fetchDashboard(user);
      onCampaignUpdated();
      notifySaved('Configuration des 8 boîtes mystères enregistrée.');
    } catch {
      setErrorMsg('Erreur lors de la sauvegarde des boîtes.');
    }
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newRewardName.trim()) return;
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/rewards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newRewardName,
          dimensions: newRewardDims,
          totalQuantity: newRewardQty,
          description: newRewardDesc,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur lors de la création du lot.');
        return;
      }
      try {
        await setDoc(doc(db, 'rewards', data.reward.id), data.reward);
      } catch {
        // Non-blocking mirror
      }
      setNewRewardName('');
      setNewRewardDesc('');
      await fetchDashboard(user);
      onCampaignUpdated();
      notifySaved('Nouvelle récompense ajoutée.');
    } catch {
      setErrorMsg('Erreur lors de la création de la récompense.');
    }
  };

  const handleUpdateRewardStock = async (
    rewardId: string,
    remainingQuantity: number,
    isActive: boolean
  ) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/admin/rewards/${rewardId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ remainingQuantity, isActive }),
    });
    if (res.ok) {
      await fetchDashboard(user);
      onCampaignUpdated();
      notifySaved('Stock et statut du lot mis à jour.');
    }
  };

  const handleClaimStatusChange = async (claimId: string, status: ClaimStatus) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/admin/claims/${claimId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await fetchDashboard(user);
      notifySaved('Statut de réclamation mis à jour.');
    }
  };

  const handleShareStatusChange = async (
    shareId: string,
    validationStatus: ShareValidationStatus
  ) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/admin/shares/${shareId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ validationStatus }),
    });
    if (res.ok) {
      await fetchDashboard(user);
      notifySaved('Statut du partage WhatsApp mis à jour.');
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newAdminEmail.trim()) return;
    setErrorMsg(null);
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/administrators', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        email: newAdminEmail,
        displayName: newAdminName,
        role: newAdminRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Impossible d’ajouter cet administrateur.');
      return;
    }
    setNewAdminEmail('');
    setNewAdminName('');
    await fetchDashboard(user);
    notifySaved('Rôle administrateur enregistré.');
  };

  const handleExportCsv = async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/export/csv', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setErrorMsg('Impossible d’exporter le fichier CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ebs-fret-maritime-participants-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportInteractionsCsv = async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/export/interactions-csv', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setErrorMsg('Impossible d’exporter le journal des interactions.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ebs-fret-maritime-interactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const filteredParticipants = useMemo(() => {
    if (!dashboard) return [];
    const q = searchQuery.trim().toLowerCase();
    return dashboard.participants.filter((p) => {
      if (countryFilter !== 'ALL' && p.country !== countryFilter) return false;
      if (!q) return true;
      const claim = dashboard.claims.find((c) => c.participantId === p.id);
      return (
        p.participationCode.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        (p.fullName?.toLowerCase().includes(q) ?? false) ||
        (p.whatsappNumber?.toLowerCase().includes(q) ?? false) ||
        (p.city?.toLowerCase().includes(q) ?? false) ||
        (p.email?.toLowerCase().includes(q) ?? false) ||
        (claim?.fullName.toLowerCase().includes(q) ?? false) ||
        (claim?.whatsappNumber.toLowerCase().includes(q) ?? false)
      );
    });
  }, [dashboard, searchQuery, countryFilter]);

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-600">
        Vérification de la session administrateur...
      </div>
    );
  }

  if (!user) {
    return (
      <section className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#081833] text-amber-300 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold text-[#081833]">
              Espace Administrateur EBS
            </h1>
            <p className="text-sm text-slate-600">
              Connectez-vous avec votre compte Google administrateur autorisé pour gérer le jeu-concours, les probabilités et les réclamations.
            </p>
          </div>
          {errorMsg && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {errorMsg}
            </p>
          )}
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-3.5 px-6 rounded-full bg-[#081833] hover:bg-[#0F2C61] text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            Se connecter avec Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0284C7]">
            CONSOLE D’ADMINISTRATION SÉCURISÉE
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[#081833]">
            EBS FRET MARITIME — Gestion du Concours
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Connecté : {user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => fetchDashboard(user)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}
      {statusBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-medium text-emerald-900">
          {statusBanner}
        </div>
      )}

      {dashboard && (
        <>
          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-slate-200/70 rounded-xl overflow-x-auto">
            {(
              [
                { id: 'overview', label: "Vue d'ensemble" },
                { id: 'analytics', label: 'Statistiques & Graphiques' },
                { id: 'participants', label: 'Participants & Tirages' },
                { id: 'claims', label: 'Réclamations & Partages' },
                { id: 'game', label: 'Jeu, Boîtes & Lots' },
                { id: 'rules_roles', label: 'Règlement, Rôles & Audit' },
              ] as { id: AdminTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-white text-[#081833] shadow-xs'
                    : 'text-slate-600 hover:text-[#081833]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Vues plateforme', val: dashboard.analytics.summary.totalViews },
                  { label: 'Participants', val: dashboard.stats.totalParticipants },
                  { label: 'Partages WhatsApp', val: dashboard.analytics.summary.whatsappShareClicks },
                  { label: 'Clics site EBS', val: dashboard.analytics.summary.websiteClicks },
                  { label: 'Gagnants tirés', val: dashboard.stats.totalWinners },
                  { label: 'Lots remis', val: dashboard.stats.deliveredPrizes },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white border border-slate-200 rounded-xl p-5"
                  >
                    <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[#081833] mt-1">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="font-display text-lg font-bold text-[#081833]">
                    Répartition des participants par pays européen
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('analytics')}
                    className="text-xs font-semibold text-[#0284C7] hover:text-[#081833] cursor-pointer"
                  >
                    Ouvrir les graphiques complets & numéros WhatsApp →
                  </button>
                </div>
                {dashboard.stats.countryBreakdown.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Aucun participant enregistré pour le moment.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dashboard.stats.countryBreakdown.map((item) => {
                      const pct = Math.round(
                        (item.count / Math.max(1, dashboard.stats.totalParticipants)) * 100
                      );
                      return (
                        <div key={item.country} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-medium text-slate-800">{item.country}</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {item.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-[#0284C7]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ANALYTICS & CHARTS */}
          {activeTab === 'analytics' && (
            <AdminAnalyticsCharts
              analytics={dashboard.analytics}
              onExportInteractionsCsv={handleExportInteractionsCsv}
            />
          )}

          {/* TAB 2: PARTICIPANTS & DRAWS */}
          {activeTab === 'participants' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher code, pays, nom, WhatsApp..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                  <select
                    value={countryFilter}
                    onChange={(e) => setCountryFilter(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="ALL">Tous les pays</option>
                    {EUROPEAN_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#081833] text-white text-xs font-semibold hover:bg-[#0F2C61] cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Exporter CSV (Excel)</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-3 pr-4">Code</th>
                      <th className="py-3 pr-4">Participant</th>
                      <th className="py-3 pr-4">Pays / Ville</th>
                      <th className="py-3 pr-4">Réponses quiz</th>
                      <th className="py-3 pr-4">Boîte</th>
                      <th className="py-3 pr-4">Résultat</th>
                      <th className="py-3 pr-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredParticipants.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          Aucun participant correspondant aux filtres.
                        </td>
                      </tr>
                    ) : (
                      filteredParticipants.map((p) => {
                        const ans = dashboard.answers.find((a) => a.participantId === p.id);
                        const sess = dashboard.sessions.find((s) => s.participantId === p.id);
                        const res = dashboard.results.find((r) => r.participantId === p.id);
                        const claim = dashboard.claims.find((c) => c.participantId === p.id);
                        const displayName = p.fullName || claim?.fullName;
                        const displayWhatsapp = p.whatsappNumber || claim?.whatsappNumber;
                        const displayCity = p.city || claim?.city;
                        return (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-3 pr-4 font-mono font-semibold text-[#081833]">
                              {p.participationCode}
                            </td>
                            <td className="py-3 pr-4">
                              {displayName ? (
                                <div>
                                  <div className="font-semibold text-slate-900">{displayName}</div>
                                  {displayWhatsapp && (
                                    <div className="font-mono text-xs text-slate-500">
                                      {displayWhatsapp}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">Coordonnées non finalisées</span>
                              )}
                            </td>
                            <td className="py-3 pr-4">
                              <div>{p.country}</div>
                              {displayCity && (
                                <div className="text-xs text-slate-500">{displayCity}</div>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600">
                              {ans
                                ? `EBS: ${ans.knowsEbs ? 'Oui' : 'Non'} · Congolais: ${
                                    ans.isCongolese ? 'Oui' : 'Non'
                                  } · Déjà envoyé: ${ans.hasSentParcelBefore ? 'Oui' : 'Non'}`
                                : '—'}
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums">
                              {sess?.selectedBoxNumber ? `#${sess.selectedBoxNumber}` : '—'}
                            </td>
                            <td className="py-3 pr-4 font-semibold">
                              {res ? (
                                res.isWinner ? (
                                  <span className="text-emerald-700">Gagnant ({res.rewardLabel})</span>
                                ) : (
                                  <span className="text-slate-500">Non gagnant</span>
                                )
                              ) : (
                                <span className="text-amber-700">
                                  {sess?.status === 'box_selected' || sess?.status === 'shared'
                                    ? 'En attente coordonnées'
                                    : 'En attente'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                              {new Date(p.createdAt).toLocaleString('fr-FR')}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: CLAIMS & SHARES */}
          {activeTab === 'claims' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#081833]">
                  Demandes de réclamation des gagnants
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-3 pr-4">Référence</th>
                        <th className="py-3 pr-4">Gagnant</th>
                        <th className="py-3 pr-4">WhatsApp</th>
                        <th className="py-3 pr-4">Localisation</th>
                        <th className="py-3 pr-4">Code jeu</th>
                        <th className="py-3 pr-4">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.claims.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            Aucune réclamation soumise pour l’instant.
                          </td>
                        </tr>
                      ) : (
                        dashboard.claims.map((c) => (
                          <tr key={c.id}>
                            <td className="py-3 pr-4 font-mono font-bold text-[#081833]">
                              {c.referenceNumber}
                            </td>
                            <td className="py-3 pr-4 font-medium">{c.fullName}</td>
                            <td className="py-3 pr-4 font-mono text-xs">{c.whatsappNumber}</td>
                            <td className="py-3 pr-4">
                              {c.city}, {c.country}
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs">{c.participationCode}</td>
                            <td className="py-3 pr-4">
                              <select
                                value={c.status}
                                onChange={(e) =>
                                  handleClaimStatusChange(c.id, e.target.value as ClaimStatus)
                                }
                                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                              >
                                <option value="pending_verification">En attente de vérification</option>
                                <option value="verified">Vérifiée (Validée)</option>
                                <option value="delivered">Lot remis</option>
                                <option value="rejected">Rejetée</option>
                              </select>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#081833]">
                  Déclarations de partage WhatsApp à vérifier
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-3 pr-4">Participant</th>
                        <th className="py-3 pr-4">Contacts déclarés</th>
                        <th className="py-3 pr-4">Note / Preuve</th>
                        <th className="py-3 pr-4">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.shares.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500">
                            Aucun partage déclaré pour le moment.
                          </td>
                        </tr>
                      ) : (
                        dashboard.shares.map((s) => {
                          const p = dashboard.participants.find((pt) => pt.id === s.participantId);
                          return (
                            <tr key={s.id}>
                              <td className="py-3 pr-4 font-mono text-xs font-semibold">
                                {p?.participationCode || s.participantId}
                              </td>
                              <td className="py-3 pr-4 font-mono tabular-nums">
                                {s.declaredCount}
                              </td>
                              <td className="py-3 pr-4 text-xs text-slate-600">
                                {s.proofNote || '—'}
                              </td>
                              <td className="py-3 pr-4">
                                <select
                                  value={s.validationStatus}
                                  onChange={(e) =>
                                    handleShareStatusChange(
                                      s.id,
                                      e.target.value as ShareValidationStatus
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                                >
                                  <option value="pending_review">En attente</option>
                                  <option value="approved">Approuvé</option>
                                  <option value="rejected">Rejeté</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GAME, 8 BOXES & REWARDS */}
          {activeTab === 'game' && campaignDraft && (
            <div className="space-y-6">
              {/* Campaign toggles & dates */}
              <form
                onSubmit={handleSaveCampaign}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#081833]">
                    Paramètres généraux et conditions du jeu
                  </h2>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#081833] text-white text-xs font-bold hover:bg-[#0F2C61] cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Enregistrer</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Date d’ouverture (ISO)
                    </label>
                    <input
                      type="text"
                      value={campaignDraft.startDate}
                      onChange={(e) =>
                        setCampaignDraft({ ...campaignDraft, startDate: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Date de clôture (ISO)
                    </label>
                    <input
                      type="text"
                      value={campaignDraft.endDate}
                      onChange={(e) =>
                        setCampaignDraft({ ...campaignDraft, endDate: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campaignDraft.isActive}
                      onChange={(e) =>
                        setCampaignDraft({ ...campaignDraft, isActive: e.target.checked })
                      }
                    />
                    <span className="font-medium">Jeu activé</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campaignDraft.singlePlayPerParticipant}
                      onChange={(e) =>
                        setCampaignDraft({
                          ...campaignDraft,
                          singlePlayPerParticipant: e.target.checked,
                        })
                      }
                    />
                    <span className="font-medium">1 seule partie par participant</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campaignDraft.enforceDateWindow}
                      onChange={(e) =>
                        setCampaignDraft({
                          ...campaignDraft,
                          enforceDateWindow: e.target.checked,
                        })
                      }
                    />
                    <span className="font-medium">Verrouiller hors dates officielles</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campaignDraft.requireCongoleseNationality}
                      onChange={(e) =>
                        setCampaignDraft({
                          ...campaignDraft,
                          requireCongoleseNationality: e.target.checked,
                        })
                      }
                    />
                    <span className="font-medium">Exiger nationalité congolaise</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campaignDraft.requireWhatsappShare}
                      onChange={(e) =>
                        setCampaignDraft({
                          ...campaignDraft,
                          requireWhatsappShare: e.target.checked,
                        })
                      }
                    />
                    <span className="font-medium">Exiger étape partage WhatsApp</span>
                  </label>

                  <div className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200">
                    <span className="text-xs font-medium text-slate-600">Contacts requis :</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={campaignDraft.requiredShareCount}
                      onChange={(e) =>
                        setCampaignDraft({
                          ...campaignDraft,
                          requiredShareCount: Number(e.target.value),
                        })
                      }
                      className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-xs"
                    />
                  </div>
                </div>
              </form>

              {/* 8 Mystery Boxes Configuration */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#081833]">
                      Configuration des 8 Boîtes Mystères
                    </h2>
                    <p className="text-xs text-slate-500">
                      Définissez la probabilité de gain (0 à 100%) et le lot associé pour chaque boîte.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveBoxes}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#081833] text-white text-xs font-bold hover:bg-[#0F2C61] cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Enregistrer les boîtes</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {boxesDraft.map((box, idx) => (
                    <div
                      key={box.id}
                      className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-[#081833]">
                          Boîte N° {box.boxNumber}
                        </span>
                        <label className="text-xs flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={box.isEnabled}
                            onChange={(e) => {
                              const next = [...boxesDraft];
                              next[idx] = { ...box, isEnabled: e.target.checked };
                              setBoxesDraft(next);
                            }}
                          />
                          <span>Active</span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Probabilité de gain (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={box.winProbability}
                          onChange={(e) => {
                            const next = [...boxesDraft];
                            next[idx] = {
                              ...box,
                              winProbability: Number(e.target.value),
                            };
                            setBoxesDraft(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Récompense liée
                        </label>
                        <select
                          value={box.rewardId}
                          onChange={(e) => {
                            const next = [...boxesDraft];
                            next[idx] = { ...box, rewardId: e.target.value };
                            setBoxesDraft(next);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          {dashboard.rewards.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rewards & Real Stock */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#081833]">
                  Lots & Stocks réels disponibles
                </h2>
                <div className="space-y-3">
                  {dashboard.rewards.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-slate-200"
                    >
                      <div>
                        <p className="font-semibold text-[#081833]">{r.name}</p>
                        <p className="text-xs text-slate-500">
                          Dimensions : {r.dimensions} · Total dotation : {r.totalQuantity}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-xs text-slate-600 flex items-center gap-2">
                          <span>Stock restant :</span>
                          <input
                            type="number"
                            min={0}
                            max={r.totalQuantity}
                            defaultValue={r.remainingQuantity}
                            onBlur={(e) =>
                              handleUpdateRewardStock(r.id, Number(e.target.value), r.isActive)
                            }
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRewardStock(r.id, r.remainingQuantity, !r.isActive)
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            r.isActive
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {r.isActive ? 'Lot actif' : 'Lot désactivé'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleCreateReward}
                  className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nouvelle récompense
                    </label>
                    <input
                      type="text"
                      value={newRewardName}
                      onChange={(e) => setNewRewardName(e.target.value)}
                      placeholder="Ex : Bon de réduction -20% Fret Maritime"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Quantité en stock
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newRewardQty}
                      onChange={(e) => setNewRewardQty(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0284C7] text-white text-sm font-semibold hover:bg-[#0369A1] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajouter</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 5: RULES, ROLES & AUDIT */}
          {activeTab === 'rules_roles' && campaignDraft && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveCampaign}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#081833]">
                    Édition du règlement officiel du jeu
                  </h2>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#081833] text-white text-xs font-bold hover:bg-[#0F2C61] cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Enregistrer le règlement</span>
                  </button>
                </div>

                {(
                  [
                    { key: 'legalOrganizer', label: 'Organisateur légal' },
                    { key: 'eligibilityRules', label: "Conditions d'éligibilité" },
                    { key: 'selectionModalities', label: 'Modalités de sélection' },
                    { key: 'prizeUsageConditions', label: "Conditions d'utilisation du lot" },
                    { key: 'claimModalities', label: 'Modalités de réclamation' },
                    { key: 'dataProtectionPolicy', label: 'Protection des données' },
                  ] as { key: keyof CampaignConfig; label: string }[]
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {field.label}
                    </label>
                    <textarea
                      rows={3}
                      value={String(campaignDraft[field.key] ?? '')}
                      onChange={(e) =>
                        setCampaignDraft({ ...campaignDraft, [field.key]: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                ))}
              </form>

              {/* Administrators & Roles */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#081833]" />
                  <h2 className="font-display text-lg font-bold text-[#081833]">
                    Administrateurs & Rôles
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {dashboard.administrators.map((adm) => (
                    <div key={adm.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-semibold text-[#081833]">{adm.displayName}</span>
                        <span className="text-slate-500 ml-2 font-mono text-xs">{adm.email}</span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#0284C7]">
                        {adm.role}
                      </span>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddAdmin}
                  className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      E-mail Google
                    </label>
                    <input
                      type="email"
                      required
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="equipe@exemple.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nom affiché
                    </label>
                    <input
                      type="text"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Responsable EBS"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Rôle</label>
                    <select
                      value={newAdminRole}
                      onChange={(e) => setNewAdminRole(e.target.value as AdminRole)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      <option value="manager">Gestionnaire (Manager)</option>
                      <option value="verifier">Vérificateur lots</option>
                      <option value="super_admin">Super Administrateur</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#081833] text-white text-sm font-semibold hover:bg-[#0F2C61] cursor-pointer"
                  >
                    Attribuer rôle
                  </button>
                </form>
              </div>

              {/* Audit Logs */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-[#081833]" />
                  <h2 className="font-display text-lg font-bold text-[#081833]">
                    Historique des modifications (Audit)
                  </h2>
                </div>
                {dashboard.auditLogs.length === 0 ? (
                  <p className="text-sm text-slate-500">Aucune modification enregistrée.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {dashboard.auditLogs.map((log) => (
                      <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div>
                          <span className="font-semibold text-[#081833]">{log.action}</span>
                          <span className="text-slate-600 ml-2">{log.details}</span>
                        </div>
                        <div className="font-mono text-slate-500 shrink-0">
                          {log.actorEmail} · {new Date(log.createdAt).toLocaleString('fr-FR')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
