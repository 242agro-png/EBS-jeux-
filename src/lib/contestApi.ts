import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase.ts';
import {
  createDefaultBoxes,
  createDefaultCampaign,
  createDefaultRewards,
} from './contestDefaults.ts';
import type {
  AdminAnalyticsPayload,
  AdminDashboardPayload,
  AdministratorRecord,
  AdminRole,
  AuditLogRecord,
  CampaignConfig,
  ClaimStatus,
  ClientSessionState,
  GameResultRecord,
  GameSessionRecord,
  InteractionEventRecord,
  InteractionEventType,
  MysteryBoxConfig,
  MysteryBoxPublic,
  ParticipantRecord,
  PrizeClaimRecord,
  QuestionnaireAnswerRecord,
  RewardConfig,
  ShareValidationStatus,
  WhatsappShareRecord,
} from '../types/contest.ts';

export interface PublicApiResponse {
  campaign: CampaignConfig;
  isOpenForPlay: boolean;
  closedReason: string | null;
  boxes: MysteryBoxPublic[];
  existingSession: ClientSessionState | null;
}

const CLOUD_SESSION_KEY = 'ebs_cloud_session_v2';
const CLOUD_USED_PHONES_KEY = 'ebs_cloud_used_phones_v2';
const DEVICE_ID_KEY = 'ebs_device_uid';

interface CloudStoredBundle {
  session: ClientSessionState;
  answers?: {
    knowsEbs: boolean;
    isCongolese: boolean;
    europeanCountry: string;
    hasSentParcelBefore: boolean;
    consentGiven: boolean;
  };
  eligibilityStatus: 'eligible' | 'ineligible';
  deviceId: string;
  createdAt: string;
}

let detectedBackendMode: 'unknown' | 'express' | 'cloud' = 'unknown';

export function getBackendMode(): 'unknown' | 'express' | 'cloud' {
  return detectedBackendMode;
}

export function getOrCreateClientDeviceId(): string {
  try {
    let val = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!val) {
      val = `dev_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      window.localStorage.setItem(DEVICE_ID_KEY, val);
    }
    return val;
  } catch {
    return 'dev_session';
  }
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
          b.toString(16).padStart(2, '0')
        ).join('')
      : `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  return `${prefix}_${rand}`;
}

function generateCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `${prefix}-2026-${code}`;
}

export function normalizeWhatsappNumber(raw: string): string {
  let digits = raw.replace(/[\s().-]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  return digits.replace(/[^\d]/g, '');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Safe deterministic fallback if subtle crypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return `h_${(hash >>> 0).toString(16)}_${input.length}`;
}

function summarizeClientUserAgent(): string {
  if (typeof navigator === 'undefined') return 'Inconnu';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'Tablette';
  if (/mobi|android|iphone/.test(ua)) return 'Mobile';
  return 'Ordinateur';
}

const LANG_COUNTRY_MAP: Record<string, string> = {
  FR: 'France',
  BE: 'Belgique',
  CH: 'Suisse',
  DE: 'Allemagne',
  IT: 'Italie',
  ES: 'Espagne',
  PT: 'Portugal',
  GB: 'Royaume-Uni',
  UK: 'Royaume-Uni',
  NL: 'Pays-Bas',
  LU: 'Luxembourg',
  AT: 'Autriche',
  IE: 'Irlande',
  SE: 'Suède',
  NO: 'Norvège',
  DK: 'Danemark',
  FI: 'Finlande',
  PL: 'Pologne',
  CG: 'République du Congo',
  CD: 'RDC',
};

function inferClientCountry(fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim();
  if (typeof navigator !== 'undefined' && navigator.language) {
    const match = navigator.language.match(/[a-z]{2}-([A-Z]{2})/);
    if (match && LANG_COUNTRY_MAP[match[1]]) {
      return LANG_COUNTRY_MAP[match[1]];
    }
  }
  return 'Non détecté';
}

function readCloudBundle(): CloudStoredBundle | null {
  try {
    const raw = window.localStorage.getItem(CLOUD_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CloudStoredBundle;
  } catch {
    return null;
  }
}

function writeCloudBundle(bundle: CloudStoredBundle): void {
  try {
    window.localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }
}

function isLocalPhoneUsed(normalizedPhone: string): boolean {
  try {
    const raw = window.localStorage.getItem(CLOUD_USED_PHONES_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(normalizedPhone);
  } catch {
    return false;
  }
}

function markLocalPhoneUsed(normalizedPhone: string): void {
  try {
    const raw = window.localStorage.getItem(CLOUD_USED_PHONES_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(normalizedPhone)) {
      list.push(normalizedPhone);
      window.localStorage.setItem(CLOUD_USED_PHONES_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore
  }
}

function isCampaignWithinWindow(campaign: CampaignConfig): { open: boolean; reason?: string } {
  if (!campaign.isActive) {
    return {
      open: false,
      reason: 'Le jeu-concours est temporairement suspendu par l’administrateur.',
    };
  }
  if (!campaign.enforceDateWindow) {
    return { open: true };
  }
  const now = Date.now();
  const start = Date.parse(campaign.startDate);
  const end = Date.parse(campaign.endDate);
  if (!Number.isNaN(start) && now < start) {
    return { open: false, reason: 'Le jeu-concours n’a pas encore commencé.' };
  }
  if (!Number.isNaN(end) && now > end) {
    return { open: false, reason: 'Le jeu-concours est clôturé.' };
  }
  return { open: true };
}

async function tryExpressJson<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3000
): Promise<
  | { ok: true; status: number; data: T; unavailable?: false }
  | { ok: false; status: number; data?: any; unavailable?: boolean }
> {
  if (detectedBackendMode === 'cloud') {
    return { ok: false, status: 404, unavailable: true };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');
    if (!isJson) {
      // On Netlify static deploys, /* -> /index.html returns 200 text/html or 404 text/html
      detectedBackendMode = 'cloud';
      return { ok: false, status: res.status, unavailable: true };
    }
    const data = await res.json();
    detectedBackendMode = 'express';
    if (!res.ok) {
      return { ok: false, status: res.status, data };
    }
    return { ok: true, status: res.status, data: data as T };
  } catch {
    detectedBackendMode = 'cloud';
    return { ok: false, status: 0, unavailable: true };
  } finally {
    window.clearTimeout(timer);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms = 2500): Promise<T | null> {
  let timerId: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timerId = window.setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timerId !== undefined) window.clearTimeout(timerId);
  }
}

async function loadCloudConfig(): Promise<{
  campaign: CampaignConfig;
  boxes: MysteryBoxConfig[];
  rewards: RewardConfig[];
}> {
  const defaultCampaign = createDefaultCampaign();
  const defaultBoxes = createDefaultBoxes();
  const defaultRewards = createDefaultRewards();

  const [campSnap, boxesSnap, rewardsSnap] = await Promise.all([
    withTimeout(getDoc(doc(db, 'campaigns', 'ebs-2026-mysteres'))),
    withTimeout(getDocs(query(collection(db, 'mystery_boxes'), limit(8)))),
    withTimeout(getDocs(query(collection(db, 'rewards'), limit(20)))),
  ]);

  const campaign: CampaignConfig =
    campSnap && campSnap.exists()
      ? { ...defaultCampaign, ...(campSnap.data() as Partial<CampaignConfig>) }
      : defaultCampaign;

  let boxes: MysteryBoxConfig[] = defaultBoxes;
  if (boxesSnap && !boxesSnap.empty) {
    const loaded = boxesSnap.docs
      .map((d) => d.data() as MysteryBoxConfig)
      .sort((a, b) => a.boxNumber - b.boxNumber);
    if (loaded.length === 8) {
      boxes = loaded;
    }
  }

  let rewards: RewardConfig[] = defaultRewards;
  if (rewardsSnap && !rewardsSnap.empty) {
    rewards = rewardsSnap.docs.map((d) => d.data() as RewardConfig);
  }

  return { campaign, boxes, rewards };
}

export async function recordCloudInteraction(
  eventType: InteractionEventType,
  step: string,
  country?: string,
  participantId?: string
): Promise<void> {
  try {
    const id = generateId('evt');
    const visitorHash = await sha256Hex(getOrCreateClientDeviceId());
    const payload: Record<string, string> = {
      id,
      eventType,
      step: step.slice(0, 40) || 'home',
      country: inferClientCountry(country).slice(0, 80),
      visitorHash: visitorHash.slice(0, 128),
      userAgentSummary: summarizeClientUserAgent(),
      createdAt: new Date().toISOString(),
    };
    if (participantId) {
      payload.participantId = participantId.slice(0, 64);
    }
    await setDoc(doc(db, 'interactions', id), payload);
  } catch {
    // Non-blocking analytics
  }
}

export async function fetchPublicContestState(
  sessionToken?: string
): Promise<PublicApiResponse> {
  const headers: Record<string, string> = {};
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const expressRes = await tryExpressJson<PublicApiResponse>('/api/contest/public', { headers });
  if (expressRes.ok) {
    return expressRes.data;
  }

  // Cloud / Netlify static fallback — guaranteed to resolve cleanly and never leave UI blank
  const { campaign, boxes } = await loadCloudConfig();
  const windowCheck = isCampaignWithinWindow(campaign);
  const bundle = readCloudBundle();

  return {
    campaign,
    isOpenForPlay: windowCheck.open,
    closedReason: windowCheck.reason || null,
    boxes: boxes.map((b) => ({
      id: b.id,
      boxNumber: b.boxNumber,
      label: b.label,
      isEnabled: b.isEnabled,
    })),
    existingSession: bundle?.session || null,
  };
}

export async function submitQuestionnaire(payload: {
  knowsEbs: boolean;
  isCongolese: boolean;
  europeanCountry: string;
  hasSentParcelBefore: boolean;
  consentGiven: boolean;
}): Promise<{
  session: ClientSessionState;
  alreadyParticipated: boolean;
  message?: string;
}> {
  const deviceId = getOrCreateClientDeviceId();
  const expressRes = await tryExpressJson<{
    session: ClientSessionState;
    alreadyParticipated: boolean;
    message?: string;
  }>('/api/contest/questionnaire', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, clientDeviceId: deviceId }),
  });

  if (!expressRes.unavailable) {
    if (!expressRes.ok) {
      throw new Error(
        expressRes.data?.error || 'Une erreur est survenue lors de la validation.'
      );
    }
    return expressRes.data;
  }

  // Cloud / Netlify mode
  const { campaign } = await loadCloudConfig();
  const windowCheck = isCampaignWithinWindow(campaign);
  if (!windowCheck.open) {
    throw new Error(windowCheck.reason || 'Le jeu-concours est actuellement fermé.');
  }

  const existingBundle = readCloudBundle();
  if (campaign.singlePlayPerParticipant && existingBundle?.session) {
    const already = existingBundle.session.status !== 'quiz_completed';
    return {
      alreadyParticipated: already,
      message: already
        ? `Il n’est autorisé qu’une seule participation par personne. Votre participation (${existingBundle.session.participationCode}) est déjà enregistrée.`
        : undefined,
      session: existingBundle.session,
    };
  }

  const deviceLockId = await sha256Hex(`device:${deviceId}`);
  if (campaign.singlePlayPerParticipant) {
    const lockSnap = await withTimeout(getDoc(doc(db, 'device_locks', deviceLockId)));
    if (lockSnap && lockSnap.exists()) {
      throw new Error(
        "Il n'est autorisé qu'une seule participation par personne et par appareil."
      );
    }
  }

  let isEligible = true;
  if (campaign.requireCongoleseNationality && !payload.isCongolese) isEligible = false;
  if (campaign.requireKnownEbs && !payload.knowsEbs) isEligible = false;
  if (
    Array.isArray(campaign.allowedCountries) &&
    campaign.allowedCountries.length > 0 &&
    !campaign.allowedCountries.includes(payload.europeanCountry)
  ) {
    isEligible = false;
  }

  const now = new Date().toISOString();
  const participantId = generateId('part');
  const sessionId = generateId('sess');
  const participationCode = generateCode('EBS');

  const session: ClientSessionState = {
    sessionId,
    participantId,
    participationCode,
    sessionToken: `cloud_${sessionId}`,
    status: 'quiz_completed',
    country: payload.europeanCountry,
  };

  writeCloudBundle({
    session,
    answers: payload,
    eligibilityStatus: isEligible ? 'eligible' : 'ineligible',
    deviceId,
    createdAt: now,
  });

  void recordCloudInteraction(
    'quiz_completed',
    'questionnaire',
    payload.europeanCountry,
    participantId
  );

  return {
    alreadyParticipated: false,
    session,
  };
}

export async function selectMysteryBox(
  session: ClientSessionState,
  boxNumber: number
): Promise<ClientSessionState> {
  const expressRes = await tryExpressJson<{ session: ClientSessionState }>(
    '/api/contest/select-box',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
      },
      body: JSON.stringify({ boxNumber }),
    }
  );

  if (!expressRes.unavailable) {
    if (!expressRes.ok) {
      throw new Error(expressRes.data?.error || 'Erreur lors de la sélection de la boîte.');
    }
    return expressRes.data.session;
  }

  const { campaign, boxes } = await loadCloudConfig();
  const windowCheck = isCampaignWithinWindow(campaign);
  if (!windowCheck.open) {
    throw new Error(windowCheck.reason || 'Le jeu-concours est clôturé.');
  }

  const box = boxes.find((b) => b.boxNumber === boxNumber);
  if (!box || !box.isEnabled) {
    throw new Error('Cette boîte mystère est actuellement désactivée.');
  }

  const bundle = readCloudBundle();
  const updatedSession: ClientSessionState = {
    ...(bundle?.session || session),
    selectedBoxNumber: boxNumber,
    status: 'box_selected',
  };

  if (bundle) {
    writeCloudBundle({ ...bundle, session: updatedSession });
  }

  void recordCloudInteraction(
    'box_selected',
    'boxes',
    updatedSession.country,
    updatedSession.participantId
  );

  return updatedSession;
}

export async function recordWhatsappShare(
  session: ClientSessionState,
  declaredCount: number
): Promise<ClientSessionState> {
  const expressRes = await tryExpressJson<{ session: ClientSessionState }>(
    '/api/contest/share',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
      },
      body: JSON.stringify({ declaredCount }),
    }
  );

  if (!expressRes.unavailable) {
    if (!expressRes.ok) {
      throw new Error(expressRes.data?.error || 'Erreur lors de l’enregistrement.');
    }
    return expressRes.data.session;
  }

  const now = new Date().toISOString();
  const shareRecord: WhatsappShareRecord = {
    id: generateId('share'),
    participantId: session.participantId,
    sessionId: session.sessionId,
    declaredCount: Math.max(1, Math.min(100, Math.round(declaredCount))),
    proofNote: '',
    validationStatus: 'pending_review',
    createdAt: now,
  };

  const bundle = readCloudBundle();
  const updatedSession: ClientSessionState = {
    ...(bundle?.session || session),
    share: shareRecord,
    status:
      session.status === 'box_selected' || session.status === 'quiz_completed'
        ? 'shared'
        : session.status,
  };

  if (bundle) {
    writeCloudBundle({ ...bundle, session: updatedSession });
  }

  void recordCloudInteraction(
    'whatsapp_share_click',
    'share',
    updatedSession.country,
    updatedSession.participantId
  );

  return updatedSession;
}

export async function completeParticipation(
  session: ClientSessionState,
  input: {
    fullName: string;
    whatsappNumber: string;
    country: string;
    city: string;
    participationCode: string;
    consentAccepted: boolean;
  }
): Promise<ClientSessionState> {
  const expressRes = await tryExpressJson<{ session: ClientSessionState }>(
    '/api/contest/complete',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
      },
      body: JSON.stringify(input),
    }
  );

  if (!expressRes.unavailable) {
    if (!expressRes.ok) {
      throw new Error(expressRes.data?.error || 'Impossible de valider vos informations.');
    }
    return expressRes.data.session;
  }

  // Cloud / Netlify mode
  const fullName = input.fullName.trim();
  const whatsappNumber = input.whatsappNumber.trim();
  const country = input.country.trim();
  const city = input.city.trim();

  if (fullName.length < 2 || whatsappNumber.length < 6 || country.length < 2 || city.length < 2 || !input.consentAccepted) {
    throw new Error('Veuillez remplir toutes les informations requises et accepter le consentement.');
  }

  if (input.participationCode.trim().toUpperCase() !== session.participationCode.toUpperCase()) {
    throw new Error('Le numéro de participation ne correspond pas à votre session.');
  }

  const bundle = readCloudBundle();
  if (bundle?.session.result) {
    return bundle.session;
  }

  const selectedBox = session.selectedBoxNumber || bundle?.session.selectedBoxNumber;
  if (!selectedBox) {
    throw new Error('Veuillez d’abord choisir l’une des 8 boîtes mystères.');
  }

  const normalizedPhone = normalizeWhatsappNumber(whatsappNumber);
  if (normalizedPhone.length < 6) {
    throw new Error('Veuillez saisir un numéro WhatsApp valide.');
  }

  const phoneLockId = await sha256Hex(`phone:${normalizedPhone}`);
  const existingLock = await withTimeout(getDoc(doc(db, 'phone_locks', phoneLockId)));
  if (isLocalPhoneUsed(normalizedPhone) || (existingLock && existingLock.exists())) {
    throw new Error(
      "Il n'est autorisé qu'une seule participation par personne. Ce numéro WhatsApp a déjà été utilisé pour participer au jeu-concours."
    );
  }

  const { campaign, boxes, rewards } = await loadCloudConfig();
  const windowCheck = isCampaignWithinWindow(campaign);
  if (!windowCheck.open) {
    throw new Error(windowCheck.reason || 'Le jeu-concours est clôturé.');
  }

  const box = boxes.find((b) => b.boxNumber === selectedBox);
  if (!box || !box.isEnabled) {
    throw new Error('La boîte sélectionnée n’est plus disponible.');
  }

  let reward = rewards.find((r) => r.id === box.rewardId && r.isActive && r.remainingQuantity > 0);
  if (!reward) {
    reward = rewards.find((r) => r.isActive && r.remainingQuantity > 0);
  }

  const eligibilityStatus = bundle?.eligibilityStatus || 'eligible';
  let isWinner = false;
  if (eligibilityStatus === 'eligible' && reward && reward.remainingQuantity > 0 && box.winProbability > 0) {
    let roll = Math.random() * 100;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const arr = crypto.getRandomValues(new Uint32Array(1));
      roll = (arr[0] % 10000) / 100;
    }
    if (roll < box.winProbability) {
      isWinner = true;
    }
  }

  const now = new Date().toISOString();
  const resultId = generateId('res');
  const verificationHash = (
    await sha256Hex(`${resultId}|${session.sessionId}|${box.boxNumber}|${isWinner}|${now}`)
  ).slice(0, 24);

  const resultRecord: GameResultRecord = {
    id: resultId,
    sessionId: session.sessionId,
    participantId: session.participantId,
    participationCode: session.participationCode,
    boxNumber: box.boxNumber,
    isWinner,
    ...(isWinner && reward ? { rewardId: reward.id } : {}),
    rewardLabel: isWinner && reward ? reward.name : 'Participation non gagnante',
    verificationHash,
    createdAt: now,
  };

  let claimRecord: PrizeClaimRecord | undefined;
  if (isWinner) {
    claimRecord = {
      id: generateId('claim'),
      referenceNumber: generateCode('REC'),
      participantId: session.participantId,
      resultId,
      fullName,
      whatsappNumber,
      country,
      city,
      participationCode: session.participationCode,
      consentAccepted: true,
      status: 'pending_verification',
      createdAt: now,
      updatedAt: now,
    };
  }

  const deviceId = bundle?.deviceId || getOrCreateClientDeviceId();
  const deviceLockId = await sha256Hex(`device:${deviceId}`);

  // Persist immutable append-only docs to Firestore (non-blocking if offline, best-effort atomic write)
  const writes: Promise<unknown>[] = [
    setDoc(doc(db, 'phone_locks', phoneLockId), { id: phoneLockId, createdAt: now }),
    setDoc(doc(db, 'participants', session.participantId), {
      id: session.participantId,
      participationCode: session.participationCode,
      country,
      fullName,
      whatsappNumber,
      city,
      consentAccepted: true,
      eligibilityStatus,
      fingerprintHash: deviceLockId,
      createdAt: bundle?.createdAt || now,
    }),
    setDoc(doc(db, 'game_sessions', session.sessionId), {
      id: session.sessionId,
      participantId: session.participantId,
      campaignId: campaign.id,
      status: 'completed',
      selectedBoxNumber: box.boxNumber,
      createdAt: bundle?.createdAt || now,
      updatedAt: now,
    }),
    setDoc(doc(db, 'game_results', resultId), resultRecord),
  ];

  if (campaign.singlePlayPerParticipant) {
    writes.push(setDoc(doc(db, 'device_locks', deviceLockId), { id: deviceLockId, createdAt: now }));
  }

  if (bundle?.answers) {
    const answerId = generateId('ans');
    writes.push(
      setDoc(doc(db, 'questionnaire_answers', answerId), {
        id: answerId,
        participantId: session.participantId,
        knowsEbs: bundle.answers.knowsEbs,
        isCongolese: bundle.answers.isCongolese,
        europeanCountry: bundle.answers.europeanCountry,
        hasSentParcelBefore: bundle.answers.hasSentParcelBefore,
        consentGiven: true,
        createdAt: bundle.createdAt || now,
      })
    );
  }

  const activeShare = bundle?.session.share || session.share;
  if (activeShare) {
    writes.push(setDoc(doc(db, 'whatsapp_shares', activeShare.id), activeShare));
  }

  if (claimRecord) {
    writes.push(setDoc(doc(db, 'prize_claims', claimRecord.id), claimRecord));
  }

  await Promise.allSettled(writes);
  markLocalPhoneUsed(normalizedPhone);
  void recordCloudInteraction('participation_completed', 'claim', country, session.participantId);

  const completedSession: ClientSessionState = {
    ...(bundle?.session || session),
    fullName,
    whatsappNumber,
    country,
    city,
    selectedBoxNumber: box.boxNumber,
    status: 'completed',
    result: resultRecord,
    claim: claimRecord,
  };

  if (bundle) {
    writeCloudBundle({ ...bundle, session: completedSession });
  } else {
    writeCloudBundle({
      session: completedSession,
      eligibilityStatus,
      deviceId,
      createdAt: now,
    });
  }

  return completedSession;
}

// ============================================================================
// ADMIN API + FIRESTORE FALLBACK FOR NETLIFY
// ============================================================================

function buildAnalyticsFromCollections(
  participants: ParticipantRecord[],
  sessions: GameSessionRecord[],
  results: GameResultRecord[],
  shares: WhatsappShareRecord[],
  claims: PrizeClaimRecord[],
  interactions: InteractionEventRecord[]
): AdminAnalyticsPayload {
  const viewEvents = interactions.filter((e) => e.eventType === 'page_view');
  const shareClickEvents = interactions.filter((e) => e.eventType === 'whatsapp_share_click');
  const websiteClickEvents = interactions.filter((e) => e.eventType === 'website_click');

  const uniqueVisitorsSet = new Set<string>(
    interactions.map((e) => e.visitorHash).filter(Boolean)
  );
  for (const p of participants) {
    if (p.fingerprintHash) uniqueVisitorsSet.add(p.fingerprintHash);
  }

  const whatsappMap = new Map<string, AdminAnalyticsPayload['whatsappDirectory'][number]>();
  for (const p of participants) {
    const claim = claims.find((c) => c.participantId === p.id);
    const sess = sessions.find((s) => s.participantId === p.id);
    const res = results.find((r) => r.participantId === p.id);
    const num = (claim?.whatsappNumber || p.whatsappNumber || '').trim();
    if (!num) continue;
    whatsappMap.set(p.id, {
      participantId: p.id,
      participationCode: p.participationCode,
      fullName: claim?.fullName || p.fullName || 'Participant',
      whatsappNumber: num,
      country: claim?.country || p.country,
      city: claim?.city || p.city || '—',
      email: claim?.email || p.email,
      boxNumber: res?.boxNumber ?? sess?.selectedBoxNumber,
      isWinner: res?.isWinner,
      claimStatus: claim?.status,
      createdAt: claim?.createdAt || p.createdAt,
    });
  }
  const whatsappDirectory = Array.from(whatsappMap.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );

  const dailyMap = new Map<
    string,
    { date: string; label: string; views: number; shares: number; websiteClicks: number; participations: number }
  >();
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - i);
    const isoDay = d.toISOString().slice(0, 10);
    const label = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    dailyMap.set(isoDay, {
      date: isoDay,
      label,
      views: 0,
      shares: 0,
      websiteClicks: 0,
      participations: 0,
    });
  }
  for (const evt of interactions) {
    const isoDay = (evt.createdAt || '').slice(0, 10);
    const bucket = dailyMap.get(isoDay);
    if (!bucket) continue;
    if (evt.eventType === 'page_view') bucket.views += 1;
    if (evt.eventType === 'whatsapp_share_click') bucket.shares += 1;
    if (evt.eventType === 'website_click') bucket.websiteClicks += 1;
  }
  for (const p of participants) {
    const isoDay = (p.createdAt || '').slice(0, 10);
    const bucket = dailyMap.get(isoDay);
    if (bucket) bucket.participations += 1;
  }

  const countryStats = new Map<
    string,
    { country: string; views: number; participants: number; winners: number; whatsappShares: number }
  >();
  const getCountryBucket = (countryName: string) => {
    const key = countryName || 'Non détecté';
    let b = countryStats.get(key);
    if (!b) {
      b = { country: key, views: 0, participants: 0, winners: 0, whatsappShares: 0 };
      countryStats.set(key, b);
    }
    return b;
  };
  for (const evt of viewEvents) {
    getCountryBucket(evt.country || 'Non détecté').views += 1;
  }
  for (const evt of shareClickEvents) {
    getCountryBucket(evt.country || 'Non détecté').whatsappShares += 1;
  }
  for (const p of participants) {
    const bucket = getCountryBucket(p.country);
    bucket.participants += 1;
    const win = results.find((r) => r.participantId === p.id && r.isWinner);
    if (win) bucket.winners += 1;
  }
  const countryInteractions = Array.from(countryStats.values()).sort(
    (a, b) => b.participants + b.views - (a.participants + a.views)
  );

  const boxPopularity = Array.from({ length: 8 }, (_, idx) => {
    const boxNumber = idx + 1;
    const selections = sessions.filter((s) => s.selectedBoxNumber === boxNumber).length;
    const winners = results.filter((r) => r.boxNumber === boxNumber && r.isWinner).length;
    return { boxNumber, selections, winners };
  });

  const totalViews = viewEvents.length;
  const completedCount = results.length;
  const conversionRatePercent =
    totalViews > 0 ? Math.min(100, Math.round((completedCount / totalViews) * 1000) / 10) : 0;

  return {
    summary: {
      totalViews,
      uniqueVisitors: uniqueVisitorsSet.size,
      whatsappShareClicks: Math.max(shareClickEvents.length, shares.length),
      websiteClicks: websiteClickEvents.length,
      collectedWhatsappNumbers: whatsappDirectory.length,
      conversionRatePercent,
    },
    dailySeries: Array.from(dailyMap.values()),
    countryInteractions,
    boxPopularity,
    funnelSteps: [
      { key: 'views', label: 'Vues de la plateforme', count: totalViews },
      { key: 'quiz', label: 'Questionnaires validés', count: participants.length },
      {
        key: 'box',
        label: 'Boîtes mystères choisies',
        count: sessions.filter((s) => Boolean(s.selectedBoxNumber)).length,
      },
      {
        key: 'share',
        label: 'Clics partage WhatsApp',
        count: Math.max(shareClickEvents.length, shares.length),
      },
      { key: 'completed', label: 'Coordonnées & Résultats', count: completedCount },
      { key: 'website', label: 'Visites site EBS', count: websiteClickEvents.length },
    ],
    whatsappDirectory,
    recentEvents: [...interactions]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 80),
  };
}

export async function fetchAdminDashboardData(user: User): Promise<AdminDashboardPayload> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson<AdminDashboardPayload>('/api/admin/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) {
      throw new Error(expressRes.data?.error || 'Accès administrateur refusé.');
    }
    return expressRes.data;
  }

  // Cloud / Netlify Firestore admin dashboard fetch
  const emailLower = (user.email || '').toLowerCase();
  const isBootstrapOwner = emailLower === '242agro@gmail.com' && user.emailVerified;
  if (!isBootstrapOwner) {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (!adminSnap.exists()) {
      throw new Error(
        'Accès refusé. Ce compte Google n’est pas autorisé à administrer EBS FRET MARITIME.'
      );
    }
  }

  const [
    config,
    partSnap,
    ansSnap,
    sessSnap,
    resSnap,
    shareSnap,
    claimSnap,
    intSnap,
    admSnap,
    auditSnap,
  ] = await Promise.all([
    loadCloudConfig(),
    getDocs(query(collection(db, 'participants'), limit(1000))),
    getDocs(query(collection(db, 'questionnaire_answers'), limit(1000))),
    getDocs(query(collection(db, 'game_sessions'), limit(1000))),
    getDocs(query(collection(db, 'game_results'), limit(1000))),
    getDocs(query(collection(db, 'whatsapp_shares'), limit(1000))),
    getDocs(query(collection(db, 'prize_claims'), limit(1000))),
    getDocs(query(collection(db, 'interactions'), orderBy('createdAt', 'desc'), limit(1000))).catch(
      () => getDocs(query(collection(db, 'interactions'), limit(1000)))
    ),
    getDocs(query(collection(db, 'admins'), limit(50))),
    getDocs(query(collection(db, 'audit_logs'), limit(100))),
  ]);

  const participants = partSnap.docs.map((d) => d.data() as ParticipantRecord);
  const answers = ansSnap.docs.map((d) => d.data() as QuestionnaireAnswerRecord);
  const sessions = sessSnap.docs.map((d) => d.data() as GameSessionRecord);
  const results = resSnap.docs.map((d) => d.data() as GameResultRecord);
  const shares = shareSnap.docs.map((d) => d.data() as WhatsappShareRecord);
  const claims = claimSnap.docs.map((d) => d.data() as PrizeClaimRecord);
  const interactions = intSnap.docs.map((d) => d.data() as InteractionEventRecord);
  const administrators = admSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<AdministratorRecord, 'id'>),
  }));
  if (!administrators.some((a) => a.email.toLowerCase() === '242agro@gmail.com')) {
    administrators.unshift({
      id: 'admin_owner',
      email: '242agro@gmail.com',
      displayName: 'Administrateur Principal EBS',
      role: 'super_admin',
      createdAt: config.campaign.updatedAt,
    });
  }
  const auditLogs = auditSnap.docs
    .map((d) => d.data() as AuditLogRecord)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const countryMap = new Map<string, number>();
  for (const p of participants) {
    countryMap.set(p.country, (countryMap.get(p.country) || 0) + 1);
  }
  const countryBreakdown = Array.from(countryMap.entries())
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count);

  return {
    stats: {
      totalParticipants: participants.length,
      validatedParticipations: sessions.filter((s) => s.status !== 'quiz_completed').length,
      totalWinners: results.filter((r) => r.isWinner).length,
      totalClaims: claims.length,
      deliveredPrizes: claims.filter((c) => c.status === 'delivered').length,
      pendingShares: shares.filter((s) => s.validationStatus === 'pending_review').length,
      countryBreakdown,
    },
    analytics: buildAnalyticsFromCollections(
      participants,
      sessions,
      results,
      shares,
      claims,
      interactions
    ),
    campaign: config.campaign,
    boxes: config.boxes,
    rewards: config.rewards,
    participants,
    answers,
    sessions,
    results,
    shares,
    claims,
    administrators,
    auditLogs,
  };
}

async function writeCloudAuditLog(
  user: User,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): Promise<void> {
  const id = generateId('log');
  await setDoc(doc(db, 'audit_logs', id), {
    id,
    actorEmail: (user.email || 'admin').slice(0, 120),
    action: action.slice(0, 120),
    targetType: targetType.slice(0, 60),
    targetId: targetId.slice(0, 64),
    details: details.slice(0, 500),
    createdAt: new Date().toISOString(),
  });
}

export async function saveAdminCampaign(user: User, campaignDraft: CampaignConfig): Promise<CampaignConfig> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson<{ campaign: CampaignConfig }>('/api/admin/campaign', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(campaignDraft),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Échec de la mise à jour.');
    return expressRes.data.campaign;
  }

  const now = new Date().toISOString();
  const updated: CampaignConfig = { ...campaignDraft, isPublic: true, updatedAt: now };
  await setDoc(doc(db, 'campaigns', updated.id), updated);
  await writeCloudAuditLog(
    user,
    'Mise à jour de la campagne et du règlement',
    'campaign',
    updated.id,
    `Jeu actif: ${updated.isActive}, fenêtre stricte: ${updated.enforceDateWindow}`
  );
  return updated;
}

export async function saveAdminBoxes(user: User, boxesDraft: MysteryBoxConfig[]): Promise<MysteryBoxConfig[]> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson<{ boxes: MysteryBoxConfig[] }>('/api/admin/boxes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ boxes: boxesDraft }),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Échec de la configuration des boîtes.');
    return expressRes.data.boxes;
  }

  const now = new Date().toISOString();
  const next = boxesDraft.map((b) => ({
    ...b,
    isPublic: true,
    updatedAt: now,
  }));
  await Promise.all(next.map((b) => setDoc(doc(db, 'mystery_boxes', b.id), b)));
  await writeCloudAuditLog(
    user,
    'Configuration des 8 boîtes mystères',
    'mystery_boxes',
    'all_8',
    `Probabilités mises à jour (${next.map((b) => `#${b.boxNumber}:${b.winProbability}%`).join(', ')})`
  );
  return next;
}

export async function createAdminReward(
  user: User,
  payload: { name: string; dimensions: string; totalQuantity: number; description: string; isActive: boolean }
): Promise<RewardConfig> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson<{ reward: RewardConfig }>('/api/admin/rewards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Erreur lors de la création du lot.');
    return expressRes.data.reward;
  }

  const now = new Date().toISOString();
  const qty = Math.max(0, Math.min(100000, Math.round(Number(payload.totalQuantity) || 0)));
  const created: RewardConfig = {
    id: generateId('rew'),
    name: payload.name.trim().slice(0, 140),
    description: payload.description.trim().slice(0, 500),
    dimensions: payload.dimensions.trim().slice(0, 60) || '60 × 40 × 40 cm',
    totalQuantity: qty,
    remainingQuantity: qty,
    probabilityWeight: 25,
    isActive: payload.isActive,
    isPublic: true,
    updatedAt: now,
  };
  await setDoc(doc(db, 'rewards', created.id), created);
  await writeCloudAuditLog(user, 'Ajout d’une récompense', 'reward', created.id, `${created.name} (${qty})`);
  return created;
}

export async function updateAdminRewardStock(
  user: User,
  reward: RewardConfig,
  remainingQuantity: number,
  isActive: boolean
): Promise<void> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson(`/api/admin/rewards/${reward.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ remainingQuantity, isActive }),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Mise à jour impossible.');
    return;
  }

  const clamped = Math.max(0, Math.min(reward.totalQuantity, Math.round(remainingQuantity)));
  await updateDoc(doc(db, 'rewards', reward.id), {
    remainingQuantity: clamped,
    isActive,
    updatedAt: new Date().toISOString(),
  });
  await writeCloudAuditLog(
    user,
    'Modification de récompense',
    'reward',
    reward.id,
    `${reward.name} — stock: ${clamped}/${reward.totalQuantity}`
  );
}

export async function updateAdminClaimStatus(
  user: User,
  claim: PrizeClaimRecord,
  status: ClaimStatus
): Promise<void> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson(`/api/admin/claims/${claim.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Mise à jour impossible.');
    return;
  }

  await updateDoc(doc(db, 'prize_claims', claim.id), {
    status,
    updatedAt: new Date().toISOString(),
  });
  await writeCloudAuditLog(
    user,
    'Mise à jour statut réclamation',
    'prize_claim',
    claim.id,
    `Réf ${claim.referenceNumber} -> ${status}`
  );
}

export async function updateAdminShareStatus(
  user: User,
  shareId: string,
  validationStatus: ShareValidationStatus
): Promise<void> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson(`/api/admin/shares/${shareId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ validationStatus }),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Mise à jour impossible.');
    return;
  }

  await updateDoc(doc(db, 'whatsapp_shares', shareId), {
    validationStatus,
    reviewedAt: new Date().toISOString(),
    reviewedBy: (user.email || 'admin').slice(0, 120),
  });
  await writeCloudAuditLog(
    user,
    'Validation partage WhatsApp',
    'whatsapp_share',
    shareId,
    `Statut -> ${validationStatus}`
  );
}

export async function addAdminUser(
  user: User,
  payload: { email: string; displayName: string; role: AdminRole }
): Promise<void> {
  const token = await user.getIdToken();
  const expressRes = await tryExpressJson('/api/admin/administrators', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!expressRes.unavailable) {
    if (!expressRes.ok) throw new Error(expressRes.data?.error || 'Impossible d’ajouter cet administrateur.');
    return;
  }

  const uid = await sha256Hex(`admin:${payload.email.trim().toLowerCase()}`);
  await setDoc(doc(db, 'admins', uid), {
    uid,
    email: payload.email.trim().slice(0, 120),
    displayName: (payload.displayName.trim() || payload.email.trim()).slice(0, 100),
    role: payload.role,
    createdAt: new Date().toISOString(),
  });
  await writeCloudAuditLog(
    user,
    'Ajout administrateur',
    'administrator',
    uid,
    `${payload.email.trim()} (${payload.role})`
  );
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildParticipantsCsvBlob(dashboard: AdminDashboardPayload): Blob {
  const headers = [
    'Code Participation',
    'Date',
    'Pays',
    'Connaît EBS',
    'Nationalité Congolaise',
    'Déjà envoyé colis',
    'Éligibilité',
    'Boîte choisie',
    'Gagnant',
    'Récompense',
    'Partage WhatsApp déclaré',
    'Statut partage',
    'Référence réclamation',
    'Nom complet',
    'WhatsApp',
    'Ville',
    'Statut réclamation',
  ];

  const rows = dashboard.participants.map((p) => {
    const ans = dashboard.answers.find((a) => a.participantId === p.id);
    const sess = dashboard.sessions.find((s) => s.participantId === p.id);
    const resRow = dashboard.results.find((r) => r.participantId === p.id);
    const share = dashboard.shares.find((sh) => sh.participantId === p.id);
    const claim = dashboard.claims.find((c) => c.participantId === p.id);

    return [
      p.participationCode,
      p.createdAt,
      p.country,
      ans ? (ans.knowsEbs ? 'Oui' : 'Non') : '',
      ans ? (ans.isCongolese ? 'Oui' : 'Non') : '',
      ans ? (ans.hasSentParcelBefore ? 'Oui' : 'Non') : '',
      p.eligibilityStatus,
      sess?.selectedBoxNumber ?? '',
      resRow ? (resRow.isWinner ? 'Oui' : 'Non') : 'En attente',
      resRow?.rewardLabel ?? '',
      share?.declaredCount ?? '',
      share?.validationStatus ?? '',
      claim?.referenceNumber ?? '',
      claim?.fullName ?? p.fullName ?? '',
      claim?.whatsappNumber ?? p.whatsappNumber ?? '',
      claim?.city ?? p.city ?? '',
      claim?.status ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

export function buildInteractionsCsvBlob(dashboard: AdminDashboardPayload): Blob {
  const headers = [
    'Date',
    'Type interaction',
    'Étape',
    'Pays',
    'Nom complet',
    'Numéro WhatsApp',
    'Appareil',
  ];
  const rows = [...dashboard.analytics.recentEvents].map((evt) =>
    [
      evt.createdAt,
      evt.eventType,
      evt.step,
      evt.country || '',
      evt.fullName || '',
      evt.whatsappNumber || '',
      evt.userAgentSummary || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}
