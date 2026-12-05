import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  generateCode,
  generateId,
  loadDatabase,
  withDatabaseLock,
  type ContestDatabase,
} from './src/server/store.ts';
import { EUROPEAN_COUNTRIES } from './src/data/europeanCountries.ts';
import type {
  AdminAnalyticsPayload,
  AdministratorRecord,
  AdminRole,
  CampaignConfig,
  ClaimStatus,
  ClientSessionState,
  InteractionEventRecord,
  InteractionEventType,
  MysteryBoxConfig,
  RewardConfig,
  ShareValidationStatus,
} from './src/types/contest.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SIGNING_SECRET =
  process.env.SESSION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionTokenPayload {
  sessionId: string;
  participantId: string;
  iat: number;
}

function signSessionToken(payload: SessionTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string | undefined): SessionTokenPayload | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof decoded.sessionId === 'string' && typeof decoded.participantId === 'string') {
      return decoded as SessionTokenPayload;
    }
    return null;
  } catch {
    return null;
  }
}

function extractSessionToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && typeof req.cookies.ebs_session === 'string') {
    return req.cookies.ebs_session;
  }
  return undefined;
}

// Simple sliding-window rate limiter to mitigate automated abuse
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();
    const bucket = rateLimitBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      rateLimitBuckets.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'Trop de tentatives détectées. Veuillez patienter quelques instants avant de réessayer.',
      });
    }
    bucket.count += 1;
    return next();
  };
}

function getFingerprintHash(req: Request, clientDeviceId?: string): string {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const ua = req.headers['user-agent'] || '';
  const device = typeof clientDeviceId === 'string' ? clientDeviceId.slice(0, 80) : '';
  return crypto
    .createHash('sha256')
    .update(`${ip}|${ua}|${device}`)
    .digest('hex');
}

function normalizeWhatsappNumber(raw: string): string {
  let digits = raw.replace(/[\s().-]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  return digits.replace(/[^\d]/g, '');
}

const COUNTRY_CODE_MAP: Record<string, string> = {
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
  RO: 'Roumanie',
  GR: 'Grèce',
  CG: 'République du Congo',
  CD: 'RDC',
  US: 'États-Unis',
  CA: 'Canada',
};

function resolveVisitorCountry(req: Request, fallbackCountry?: string): string {
  if (fallbackCountry && fallbackCountry.trim()) return fallbackCountry.trim();
  const headerCode = (
    (req.headers['cf-ipcountry'] as string) ||
    (req.headers['x-vercel-ip-country'] as string) ||
    (req.headers['x-appengine-country'] as string) ||
    ''
  )
    .trim()
    .toUpperCase();
  if (headerCode && headerCode !== 'XX' && headerCode !== 'ZZ') {
    return COUNTRY_CODE_MAP[headerCode] || headerCode;
  }
  const acceptLang = (req.headers['accept-language'] as string) || '';
  const regionMatch = acceptLang.match(/[a-z]{2}-([A-Z]{2})/);
  if (regionMatch && COUNTRY_CODE_MAP[regionMatch[1]]) {
    return COUNTRY_CODE_MAP[regionMatch[1]];
  }
  return 'Non détecté';
}

function summarizeUserAgent(req: Request): string {
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  if (!ua) return 'Inconnu';
  if (/ipad|tablet/.test(ua)) return 'Tablette';
  if (/mobi|android|iphone/.test(ua)) return 'Mobile';
  return 'Ordinateur';
}

function recordInteraction(
  db: ContestDatabase,
  entry: Omit<InteractionEventRecord, 'id' | 'createdAt'>
): void {
  db.interactions.push({
    ...entry,
    id: generateId('evt'),
    createdAt: new Date().toISOString(),
  });
  if (db.interactions.length > 5000) {
    db.interactions = db.interactions.slice(-5000);
  }
}

function buildAnalyticsPayload(db: ContestDatabase): AdminAnalyticsPayload {
  const viewEvents = db.interactions.filter((e) => e.eventType === 'page_view');
  const shareClickEvents = db.interactions.filter((e) => e.eventType === 'whatsapp_share_click');
  const websiteClickEvents = db.interactions.filter((e) => e.eventType === 'website_click');

  const uniqueVisitorsSet = new Set<string>(
    db.interactions.map((e) => e.visitorHash).filter(Boolean)
  );
  for (const p of db.participants) {
    if (p.fingerprintHash) uniqueVisitorsSet.add(p.fingerprintHash);
  }

  // WhatsApp directory merging participants & claims (deduplicated by participantId)
  const whatsappMap = new Map<string, AdminAnalyticsPayload['whatsappDirectory'][number]>();
  for (const p of db.participants) {
    const claim = db.claims.find((c) => c.participantId === p.id);
    const sess = db.sessions.find((s) => s.participantId === p.id);
    const res = db.results.find((r) => r.participantId === p.id);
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

  // Daily time series (last 14 days including today)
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
  for (const evt of db.interactions) {
    const isoDay = evt.createdAt.slice(0, 10);
    const bucket = dailyMap.get(isoDay);
    if (!bucket) continue;
    if (evt.eventType === 'page_view') bucket.views += 1;
    if (evt.eventType === 'whatsapp_share_click') bucket.shares += 1;
    if (evt.eventType === 'website_click') bucket.websiteClicks += 1;
  }
  for (const p of db.participants) {
    const isoDay = p.createdAt.slice(0, 10);
    const bucket = dailyMap.get(isoDay);
    if (bucket) bucket.participations += 1;
  }

  // Country-level aggregation (views + participants + winners + whatsappShares)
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
  for (const p of db.participants) {
    const bucket = getCountryBucket(p.country);
    bucket.participants += 1;
    const win = db.results.find((r) => r.participantId === p.id && r.isWinner);
    if (win) bucket.winners += 1;
  }
  const countryInteractions = Array.from(countryStats.values()).sort(
    (a, b) => b.participants + b.views - (a.participants + a.views)
  );

  // Box popularity (1..8)
  const boxPopularity = Array.from({ length: 8 }, (_, idx) => {
    const boxNumber = idx + 1;
    const selections = db.sessions.filter((s) => s.selectedBoxNumber === boxNumber).length;
    const winners = db.results.filter((r) => r.boxNumber === boxNumber && r.isWinner).length;
    return { boxNumber, selections, winners };
  });

  const totalViews = viewEvents.length;
  const completedCount = db.results.length;
  const conversionRatePercent =
    totalViews > 0 ? Math.min(100, Math.round((completedCount / totalViews) * 1000) / 10) : 0;

  return {
    summary: {
      totalViews,
      uniqueVisitors: uniqueVisitorsSet.size,
      whatsappShareClicks: Math.max(shareClickEvents.length, db.shares.length),
      websiteClicks: websiteClickEvents.length,
      collectedWhatsappNumbers: whatsappDirectory.length,
      conversionRatePercent,
    },
    dailySeries: Array.from(dailyMap.values()),
    countryInteractions,
    boxPopularity,
    funnelSteps: [
      { key: 'views', label: 'Vues de la plateforme', count: totalViews },
      { key: 'quiz', label: 'Questionnaires validés', count: db.participants.length },
      {
        key: 'box',
        label: 'Boîtes mystères choisies',
        count: db.sessions.filter((s) => Boolean(s.selectedBoxNumber)).length,
      },
      {
        key: 'share',
        label: 'Clics partage WhatsApp',
        count: Math.max(shareClickEvents.length, db.shares.length),
      },
      { key: 'completed', label: 'Coordonnées & Résultats', count: completedCount },
      { key: 'website', label: 'Visites site EBS', count: websiteClickEvents.length },
    ],
    whatsappDirectory,
    recentEvents: [...db.interactions].reverse().slice(0, 80),
  };
}

function isCampaignWithinWindow(campaign: CampaignConfig): { open: boolean; reason?: string } {
  if (!campaign.isActive) {
    return { open: false, reason: 'Le jeu-concours est temporairement suspendu par l’administrateur.' };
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

function buildClientSessionState(
  db: ContestDatabase,
  sessionId: string,
  token: string
): ClientSessionState | null {
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  const participant = db.participants.find((p) => p.id === session.participantId);
  if (!participant) return null;
  const result = db.results.find((r) => r.sessionId === session.id);
  const share = db.shares.find((sh) => sh.sessionId === session.id);
  const claim = result ? db.claims.find((c) => c.resultId === result.id) : undefined;
  return {
    sessionId: session.id,
    participantId: participant.id,
    participationCode: participant.participationCode,
    sessionToken: token,
    status: session.status,
    selectedBoxNumber: session.selectedBoxNumber,
    country: participant.country,
    fullName: participant.fullName,
    whatsappNumber: participant.whatsappNumber,
    city: participant.city,
    email: participant.email,
    result,
    share,
    claim,
  };
}

interface AdminRequest extends Request {
  admin?: {
    uid: string;
    email: string;
    role: AdminRole;
  };
}

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification administrateur requise.' });
  }
  const idToken = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      return res.status(403).json({ error: 'Adresse e-mail non vérifiée.' });
    }
    const db = loadDatabase();
    const emailLower = decoded.email.toLowerCase();
    const adminEntry = db.administrators.find((a) => a.email.toLowerCase() === emailLower);
    const isBootstrapOwner = emailLower === '242agro@gmail.com';
    if (!adminEntry && !isBootstrapOwner) {
      return res.status(403).json({
        error: 'Accès refusé. Ce compte Google n’est pas autorisé à administrer EBS FRET MARITIME.',
      });
    }
    req.admin = {
      uid: decoded.uid,
      email: decoded.email,
      role: adminEntry?.role || 'super_admin',
    };
    return next();
  } catch (err) {
    console.error('Admin token verification failed:', err);
    return res.status(401).json({ error: 'Session administrateur invalide ou expirée.' });
  }
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  // ---------------------------------------------------------------------------
  // PUBLIC CONTEST ROUTES
  // ---------------------------------------------------------------------------

  app.get('/api/contest/public', (req: Request, res: Response) => {
    const db = loadDatabase();
    const activeRewards = db.rewards.filter((r) => r.isActive && r.remainingQuantity > 0);
    const primaryReward = activeRewards[0] || db.rewards[0];

    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    const existingSession =
      payload && token ? buildClientSessionState(db, payload.sessionId, token) : null;

    const windowCheck = isCampaignWithinWindow(db.campaign);

    res.json({
      campaign: db.campaign,
      isOpenForPlay: windowCheck.open,
      closedReason: windowCheck.reason || null,
      boxes: db.boxes.map((b) => ({
        id: b.id,
        boxNumber: b.boxNumber,
        label: b.label,
        isEnabled: b.isEnabled,
      })),
      activeRewardSummary: {
        name: primaryReward?.name || db.campaign.prizeHeadline,
        dimensions: primaryReward?.dimensions || '60 × 40 × 40 cm',
        hasAvailableStock: activeRewards.length > 0,
      },
      serverTime: new Date().toISOString(),
      existingSession,
    });
  });

  app.get('/api/contest/session', (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.json({ session: null });
    }
    const db = loadDatabase();
    const state = buildClientSessionState(db, payload.sessionId, token);
    return res.json({ session: state });
  });

  app.post('/api/analytics/track', rateLimit(120, 5 * 60 * 1000), async (req: Request, res: Response) => {
    const { eventType, step, clientDeviceId } = req.body ?? {};
    const allowedClientEvents: InteractionEventType[] = [
      'page_view',
      'whatsapp_share_click',
      'website_click',
      'quiz_started',
    ];
    if (!allowedClientEvents.includes(eventType)) {
      return res.status(400).json({ error: 'Type d’événement invalide.' });
    }

    const cleanStep =
      typeof step === 'string' && step.trim() ? step.trim().slice(0, 40) : 'home';
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    const visitorHash = getFingerprintHash(req, clientDeviceId);
    const uaSummary = summarizeUserAgent(req);

    try {
      await withDatabaseLock((db) => {
        const participant = payload
          ? db.participants.find((p) => p.id === payload.participantId)
          : undefined;
        recordInteraction(db, {
          eventType,
          step: cleanStep,
          country: resolveVisitorCountry(req, participant?.country),
          whatsappNumber: participant?.whatsappNumber,
          fullName: participant?.fullName,
          participantId: participant?.id,
          visitorHash,
          userAgentSummary: uaSummary,
        });
      });
      return res.status(204).end();
    } catch (error) {
      console.error('Analytics track error:', error);
      return res.status(500).json({ error: 'Tracking error' });
    }
  });

  app.post('/api/contest/questionnaire', rateLimit(20, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const {
      knowsEbs,
      isCongolese,
      europeanCountry,
      hasSentParcelBefore,
      consentGiven,
      clientDeviceId,
    } = req.body ?? {};

    if (
      typeof knowsEbs !== 'boolean' ||
      typeof isCongolese !== 'boolean' ||
      typeof hasSentParcelBefore !== 'boolean' ||
      typeof europeanCountry !== 'string' ||
      !EUROPEAN_COUNTRIES.includes(europeanCountry) ||
      consentGiven !== true
    ) {
      return res.status(400).json({
        error: 'Veuillez répondre à toutes les questions obligatoires et accepter l’enregistrement de vos réponses.',
      });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const windowCheck = isCampaignWithinWindow(db.campaign);
        if (!windowCheck.open) {
          return { status: 403 as const, body: { error: windowCheck.reason } };
        }

        const existingToken = extractSessionToken(req);
        const existingPayload = verifySessionToken(existingToken);
        const fpHash = getFingerprintHash(req, clientDeviceId);

        if (db.campaign.singlePlayPerParticipant) {
          if (existingPayload && existingToken) {
            const existingSession = buildClientSessionState(db, existingPayload.sessionId, existingToken);
            if (existingSession) {
              return {
                status: 200 as const,
                body: {
                  alreadyParticipated: existingSession.status !== 'quiz_completed',
                  message:
                    existingSession.status !== 'quiz_completed'
                      ? `Il n’est autorisé qu’une seule participation par personne. Votre participation (${existingSession.participationCode}) est déjà enregistrée.`
                      : undefined,
                  session: existingSession,
                },
              };
            }
          }

          const priorParticipant = db.participants.find((p) => p.fingerprintHash === fpHash);
          if (priorParticipant) {
            const priorSession = db.sessions.find((s) => s.participantId === priorParticipant.id);
            if (priorSession) {
              const restoredToken = signSessionToken({
                sessionId: priorSession.id,
                participantId: priorParticipant.id,
                iat: Date.now(),
              });
              const restoredState = buildClientSessionState(db, priorSession.id, restoredToken);
              return {
                status: 200 as const,
                tokenToCookie: restoredToken,
                body: {
                  alreadyParticipated: priorSession.status !== 'quiz_completed',
                  message: `Il n’est autorisé qu’une seule participation par personne. Une participation est déjà enregistrée sur cet appareil (${priorParticipant.participationCode}).`,
                  session: restoredState,
                },
              };
            }
          }
        }

        // Evaluate configurable administrative eligibility criteria
        let isEligible = true;
        if (db.campaign.requireCongoleseNationality && !isCongolese) {
          isEligible = false;
        }
        if (db.campaign.requireKnownEbs && !knowsEbs) {
          isEligible = false;
        }
        if (
          Array.isArray(db.campaign.allowedCountries) &&
          db.campaign.allowedCountries.length > 0 &&
          !db.campaign.allowedCountries.includes(europeanCountry)
        ) {
          isEligible = false;
        }

        const now = new Date().toISOString();
        const participantId = generateId('part');
        const answerId = generateId('ans');
        const sessionId = generateId('sess');
        const participationCode = generateCode('EBS');

        db.participants.push({
          id: participantId,
          participationCode,
          country: europeanCountry,
          consentAccepted: true,
          eligibilityStatus: isEligible ? 'eligible' : 'ineligible',
          fingerprintHash: fpHash,
          createdAt: now,
        });

        db.answers.push({
          id: answerId,
          participantId,
          knowsEbs,
          isCongolese,
          europeanCountry,
          hasSentParcelBefore,
          consentGiven: true,
          createdAt: now,
        });

        db.sessions.push({
          id: sessionId,
          participantId,
          campaignId: db.campaign.id,
          status: 'quiz_completed',
          createdAt: now,
          updatedAt: now,
        });

        const sessionToken = signSessionToken({
          sessionId,
          participantId,
          iat: Date.now(),
        });

        recordInteraction(db, {
          eventType: 'quiz_completed',
          step: 'questionnaire',
          country: europeanCountry,
          participantId,
          visitorHash: fpHash,
          userAgentSummary: summarizeUserAgent(req),
        });

        return {
          status: 201 as const,
          tokenToCookie: sessionToken,
          body: {
            alreadyParticipated: false,
            session: buildClientSessionState(db, sessionId, sessionToken),
          },
        };
      });

      if (outcome.tokenToCookie) {
        res.cookie('ebs_session', outcome.tokenToCookie, {
          httpOnly: true,
          secure: true,
          sameSite: 'none',
          partitioned: true,
          maxAge: 30 * 24 * 60 * 60 * 1000,
        });
      }

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('Questionnaire submission error:', error);
      return res.status(500).json({ error: 'Erreur lors de l’enregistrement du questionnaire.' });
    }
  });

  app.post('/api/contest/select-box', rateLimit(20, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.status(401).json({
        error: 'Session de participation introuvable. Veuillez d’abord compléter le questionnaire.',
      });
    }

    const boxNumber = Number(req.body?.boxNumber);
    if (!Number.isInteger(boxNumber) || boxNumber < 1 || boxNumber > 8) {
      return res.status(400).json({ error: 'Numéro de boîte invalide (1 à 8).' });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const session = db.sessions.find((s) => s.id === payload.sessionId);
        const participant = db.participants.find((p) => p.id === payload.participantId);
        if (!session || !participant) {
          return { status: 404 as const, body: { error: 'Session de jeu invalide.' } };
        }

        if (session.status !== 'quiz_completed') {
          return {
            status: 200 as const,
            body: {
              alreadySelected: true,
              session: buildClientSessionState(db, session.id, token),
            },
          };
        }

        const windowCheck = isCampaignWithinWindow(db.campaign);
        if (!windowCheck.open) {
          return { status: 403 as const, body: { error: windowCheck.reason } };
        }

        const box = db.boxes.find((b) => b.boxNumber === boxNumber);
        if (!box || !box.isEnabled) {
          return { status: 400 as const, body: { error: 'Cette boîte mystère est actuellement désactivée.' } };
        }

        const now = new Date().toISOString();
        session.selectedBoxNumber = boxNumber;
        session.status = 'box_selected';
        session.updatedAt = now;

        recordInteraction(db, {
          eventType: 'box_selected',
          step: 'boxes',
          country: participant.country,
          participantId: participant.id,
          visitorHash: participant.fingerprintHash,
          userAgentSummary: summarizeUserAgent(req),
        });

        return {
          status: 200 as const,
          body: {
            alreadySelected: false,
            session: buildClientSessionState(db, session.id, token),
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('Box selection error:', error);
      return res.status(500).json({ error: 'Erreur lors de la sélection de la boîte.' });
    }
  });

  app.post('/api/contest/play', rateLimit(15, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.status(401).json({
        error: 'Session de participation introuvable. Veuillez d’abord compléter le questionnaire.',
      });
    }

    const boxNumber = Number(req.body?.boxNumber);
    if (!Number.isInteger(boxNumber) || boxNumber < 1 || boxNumber > 8) {
      return res.status(400).json({ error: 'Numéro de boîte invalide (1 à 8).' });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const session = db.sessions.find((s) => s.id === payload.sessionId);
        const participant = db.participants.find((p) => p.id === payload.participantId);
        if (!session || !participant) {
          return { status: 404 as const, body: { error: 'Session de jeu invalide.' } };
        }

        // Idempotent guard: if already played, return the authoritative result without re-rolling
        const existingResult = db.results.find((r) => r.sessionId === session.id);
        if (existingResult || session.status !== 'quiz_completed') {
          return {
            status: 200 as const,
            body: {
              alreadyPlayed: true,
              session: buildClientSessionState(db, session.id, token),
            },
          };
        }

        const windowCheck = isCampaignWithinWindow(db.campaign);
        if (!windowCheck.open) {
          return { status: 403 as const, body: { error: windowCheck.reason } };
        }

        const box = db.boxes.find((b) => b.boxNumber === boxNumber);
        if (!box || !box.isEnabled) {
          return { status: 400 as const, body: { error: 'Cette boîte mystère est actuellement désactivée.' } };
        }

        // Server-authoritative draw respecting eligibility, configured probabilities, and real stock
        let reward: RewardConfig | undefined = db.rewards.find(
          (r) => r.id === box.rewardId && r.isActive && r.remainingQuantity > 0
        );
        if (!reward) {
          reward = db.rewards.find((r) => r.isActive && r.remainingQuantity > 0);
        }

        let isWinner = false;
        if (
          participant.eligibilityStatus === 'eligible' &&
          reward &&
          reward.remainingQuantity > 0 &&
          box.winProbability > 0
        ) {
          const roll = crypto.randomInt(0, 10000) / 100; // [0.00, 99.99]
          if (roll < box.winProbability) {
            isWinner = true;
            reward.remainingQuantity -= 1;
            reward.updatedAt = new Date().toISOString();
          }
        }

        const now = new Date().toISOString();
        const resultId = generateId('res');
        const verificationHash = crypto
          .createHmac('sha256', SIGNING_SECRET)
          .update(`${resultId}|${session.id}|${boxNumber}|${isWinner}|${now}`)
          .digest('hex')
          .slice(0, 24);

        db.results.push({
          id: resultId,
          sessionId: session.id,
          participantId: participant.id,
          participationCode: participant.participationCode,
          boxNumber,
          isWinner,
          rewardId: isWinner && reward ? reward.id : undefined,
          rewardLabel:
            isWinner && reward
              ? reward.name
              : 'Participation non gagnante',
          verificationHash,
          createdAt: now,
        });

        session.status = 'played';
        session.selectedBoxNumber = boxNumber;
        session.updatedAt = now;

        return {
          status: 200 as const,
          body: {
            alreadyPlayed: false,
            session: buildClientSessionState(db, session.id, token),
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('Box draw error:', error);
      return res.status(500).json({ error: 'Erreur lors du tirage côté serveur.' });
    }
  });

  app.post('/api/contest/share', rateLimit(20, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.status(401).json({ error: 'Session de participation requise.' });
    }

    const declaredCount = Number(req.body?.declaredCount ?? 0);
    const proofNote = typeof req.body?.proofNote === 'string' ? req.body.proofNote.trim().slice(0, 400) : '';

    if (!Number.isFinite(declaredCount) || declaredCount < 1 || declaredCount > 100) {
      return res.status(400).json({ error: 'Veuillez indiquer un nombre valide de contacts partagés.' });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const session = db.sessions.find((s) => s.id === payload.sessionId);
        if (!session) {
          return { status: 404 as const, body: { error: 'Session introuvable.' } };
        }

        const now = new Date().toISOString();
        const existingShare = db.shares.find((s) => s.sessionId === session.id);
        if (existingShare) {
          existingShare.declaredCount = declaredCount;
          existingShare.proofNote = proofNote;
          existingShare.validationStatus = 'pending_review';
        } else {
          db.shares.push({
            id: generateId('share'),
            participantId: session.participantId,
            sessionId: session.id,
            declaredCount,
            proofNote,
            validationStatus: 'pending_review',
            createdAt: now,
          });
        }

        if (session.status === 'box_selected') {
          session.status = 'shared';
          session.updatedAt = now;
        }

        const participant = db.participants.find((p) => p.id === session.participantId);
        recordInteraction(db, {
          eventType: 'whatsapp_share_click',
          step: 'share',
          country: participant?.country || resolveVisitorCountry(req),
          participantId: session.participantId,
          visitorHash: participant?.fingerprintHash || getFingerprintHash(req),
          userAgentSummary: summarizeUserAgent(req),
        });

        return {
          status: 200 as const,
          body: {
            session: buildClientSessionState(db, session.id, token),
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('WhatsApp share log error:', error);
      return res.status(500).json({ error: 'Impossible d’enregistrer le partage.' });
    }
  });

  app.post('/api/contest/complete', rateLimit(15, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.status(401).json({ error: 'Session de participation requise.' });
    }

    const {
      fullName,
      whatsappNumber,
      country,
      city,
      email,
      participationCode,
      consentAccepted,
    } = req.body ?? {};

    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      fullName.trim().length > 120 ||
      typeof whatsappNumber !== 'string' ||
      whatsappNumber.trim().length < 6 ||
      whatsappNumber.trim().length > 40 ||
      typeof country !== 'string' ||
      country.trim().length < 2 ||
      country.trim().length > 80 ||
      typeof city !== 'string' ||
      city.trim().length < 2 ||
      city.trim().length > 80 ||
      typeof participationCode !== 'string' ||
      consentAccepted !== true
    ) {
      return res.status(400).json({
        error: 'Veuillez remplir toutes les informations requises et accepter le consentement.',
      });
    }

    const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const session = db.sessions.find((s) => s.id === payload.sessionId);
        const participant = db.participants.find((p) => p.id === payload.participantId);

        if (!session || !participant) {
          return { status: 404 as const, body: { error: 'Session introuvable.' } };
        }
        if (participationCode.trim().toUpperCase() !== participant.participationCode.toUpperCase()) {
          return {
            status: 400 as const,
            body: { error: 'Le numéro de participation ne correspond pas à votre session.' },
          };
        }

        // If already drawn & completed, return existing state idempotently
        const existingResult = db.results.find((r) => r.sessionId === session.id);
        if (existingResult) {
          return {
            status: 200 as const,
            body: {
              session: buildClientSessionState(db, session.id, token),
            },
          };
        }

        if (!session.selectedBoxNumber) {
          return {
            status: 400 as const,
            body: { error: 'Veuillez d’abord choisir l’une des 8 boîtes mystères.' },
          };
        }

        if (db.campaign.requireWhatsappShare) {
          const share = db.shares.find((s) => s.sessionId === session.id);
          if (!share) {
            return {
              status: 400 as const,
              body: { error: 'Veuillez d’abord confirmer l’étape de partage WhatsApp.' },
            };
          }
        }

        const box = db.boxes.find((b) => b.boxNumber === session.selectedBoxNumber);
        if (!box || !box.isEnabled) {
          return { status: 400 as const, body: { error: 'La boîte sélectionnée n’est plus disponible.' } };
        }

        const windowCheck = isCampaignWithinWindow(db.campaign);
        if (!windowCheck.open) {
          return { status: 403 as const, body: { error: windowCheck.reason } };
        }

        // Enforce strictly one participation per WhatsApp number across all participants & claims
        const normalizedPhone = normalizeWhatsappNumber(whatsappNumber);
        if (normalizedPhone.length < 6) {
          return {
            status: 400 as const,
            body: { error: 'Veuillez saisir un numéro WhatsApp valide.' },
          };
        }
        const duplicateParticipant = db.participants.find(
          (p) =>
            p.id !== participant.id &&
            Boolean(p.whatsappNumber) &&
            normalizeWhatsappNumber(p.whatsappNumber!) === normalizedPhone
        );
        const duplicateClaim = db.claims.find(
          (c) =>
            c.participantId !== participant.id &&
            Boolean(c.whatsappNumber) &&
            normalizeWhatsappNumber(c.whatsappNumber) === normalizedPhone
        );
        if (duplicateParticipant || duplicateClaim) {
          return {
            status: 409 as const,
            body: {
              code: 'DUPLICATE_WHATSAPP_NUMBER',
              error:
                "Il n'est autorisé qu'une seule participation par personne. Ce numéro WhatsApp a déjà été utilisé pour participer au jeu-concours.",
            },
          };
        }

        // Persist complete participant contact info
        participant.fullName = fullName.trim();
        participant.whatsappNumber = whatsappNumber.trim();
        participant.country = country.trim();
        participant.city = city.trim();
        participant.email = cleanEmail || undefined;

        // Execute authoritative server draw now that ALL required info is filled
        let reward: RewardConfig | undefined = db.rewards.find(
          (r) => r.id === box.rewardId && r.isActive && r.remainingQuantity > 0
        );
        if (!reward) {
          reward = db.rewards.find((r) => r.isActive && r.remainingQuantity > 0);
        }

        let isWinner = false;
        if (
          participant.eligibilityStatus === 'eligible' &&
          reward &&
          reward.remainingQuantity > 0 &&
          box.winProbability > 0
        ) {
          const roll = crypto.randomInt(0, 10000) / 100;
          if (roll < box.winProbability) {
            isWinner = true;
            reward.remainingQuantity -= 1;
            reward.updatedAt = new Date().toISOString();
          }
        }

        const now = new Date().toISOString();
        const resultId = generateId('res');
        const verificationHash = crypto
          .createHmac('sha256', SIGNING_SECRET)
          .update(`${resultId}|${session.id}|${box.boxNumber}|${isWinner}|${now}`)
          .digest('hex')
          .slice(0, 24);

        db.results.push({
          id: resultId,
          sessionId: session.id,
          participantId: participant.id,
          participationCode: participant.participationCode,
          boxNumber: box.boxNumber,
          isWinner,
          rewardId: isWinner && reward ? reward.id : undefined,
          rewardLabel:
            isWinner && reward
              ? reward.name
              : 'Participation non gagnante',
          verificationHash,
          createdAt: now,
        });

        if (isWinner) {
          db.claims.push({
            id: generateId('claim'),
            referenceNumber: generateCode('REC'),
            participantId: participant.id,
            resultId,
            fullName: participant.fullName,
            whatsappNumber: participant.whatsappNumber,
            country: participant.country,
            city: participant.city,
            email: participant.email,
            participationCode: participant.participationCode,
            consentAccepted: true,
            status: 'pending_verification',
            createdAt: now,
            updatedAt: now,
          });
        }

        session.status = 'completed';
        session.updatedAt = now;

        recordInteraction(db, {
          eventType: 'participation_completed',
          step: 'claim',
          country: participant.country,
          whatsappNumber: participant.whatsappNumber,
          fullName: participant.fullName,
          participantId: participant.id,
          visitorHash: participant.fingerprintHash,
          userAgentSummary: summarizeUserAgent(req),
        });

        return {
          status: 201 as const,
          body: {
            session: buildClientSessionState(db, session.id, token),
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('Complete participation error:', error);
      return res.status(500).json({ error: 'Erreur lors de la validation finale.' });
    }
  });

  app.post('/api/contest/claim', rateLimit(15, 10 * 60 * 1000), async (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const payload = verifySessionToken(token);
    if (!payload || !token) {
      return res.status(401).json({ error: 'Session de participation requise.' });
    }

    const {
      fullName,
      whatsappNumber,
      country,
      city,
      email,
      participationCode,
      consentAccepted,
    } = req.body ?? {};

    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      fullName.trim().length > 120 ||
      typeof whatsappNumber !== 'string' ||
      whatsappNumber.trim().length < 6 ||
      whatsappNumber.trim().length > 40 ||
      typeof country !== 'string' ||
      country.trim().length < 2 ||
      country.trim().length > 80 ||
      typeof city !== 'string' ||
      city.trim().length < 2 ||
      city.trim().length > 80 ||
      typeof participationCode !== 'string' ||
      consentAccepted !== true
    ) {
      return res.status(400).json({
        error: 'Veuillez remplir tous les champs obligatoires et accepter le traitement de vos données.',
      });
    }

    const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    try {
      const outcome = await withDatabaseLock((db) => {
        const session = db.sessions.find((s) => s.id === payload.sessionId);
        const participant = db.participants.find((p) => p.id === payload.participantId);
        const result = db.results.find((r) => r.sessionId === payload.sessionId);

        if (!session || !participant || !result) {
          return { status: 404 as const, body: { error: 'Résultat de participation introuvable.' } };
        }
        if (!result.isWinner) {
          return {
            status: 403 as const,
            body: { error: 'Seules les participations gagnantes peuvent soumettre une réclamation.' },
          };
        }
        if (participationCode.trim().toUpperCase() !== participant.participationCode.toUpperCase()) {
          return {
            status: 400 as const,
            body: { error: 'Le numéro de participation ne correspond pas à votre session.' },
          };
        }

        const existingClaim = db.claims.find((c) => c.resultId === result.id);
        if (existingClaim) {
          return {
            status: 200 as const,
            body: {
              session: buildClientSessionState(db, session.id, token),
              claim: existingClaim,
            },
          };
        }

        const normalizedPhone = normalizeWhatsappNumber(whatsappNumber);
        if (normalizedPhone.length < 6) {
          return {
            status: 400 as const,
            body: { error: 'Veuillez saisir un numéro WhatsApp valide.' },
          };
        }
        const duplicateClaimPhone = db.claims.find(
          (c) =>
            c.participantId !== participant.id &&
            Boolean(c.whatsappNumber) &&
            normalizeWhatsappNumber(c.whatsappNumber) === normalizedPhone
        );
        const duplicatePartPhone = db.participants.find(
          (p) =>
            p.id !== participant.id &&
            Boolean(p.whatsappNumber) &&
            normalizeWhatsappNumber(p.whatsappNumber!) === normalizedPhone
        );
        if (duplicateClaimPhone || duplicatePartPhone) {
          return {
            status: 409 as const,
            body: {
              code: 'DUPLICATE_WHATSAPP_NUMBER',
              error:
                "Il n'est autorisé qu'une seule participation par personne. Ce numéro WhatsApp a déjà été utilisé pour participer au jeu-concours.",
            },
          };
        }

        const now = new Date().toISOString();
        const claim = {
          id: generateId('claim'),
          referenceNumber: generateCode('REC'),
          participantId: participant.id,
          resultId: result.id,
          fullName: fullName.trim(),
          whatsappNumber: whatsappNumber.trim(),
          country: country.trim(),
          city: city.trim(),
          email: cleanEmail || undefined,
          participationCode: participant.participationCode,
          consentAccepted: true,
          status: 'pending_verification' as ClaimStatus,
          createdAt: now,
          updatedAt: now,
        };

        db.claims.push(claim);
        session.status = 'claimed';
        session.updatedAt = now;

        return {
          status: 201 as const,
          body: {
            session: buildClientSessionState(db, session.id, token),
            claim,
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (error) {
      console.error('Prize claim submission error:', error);
      return res.status(500).json({ error: 'Erreur lors de l’envoi de la demande de réclamation.' });
    }
  });

  // ---------------------------------------------------------------------------
  // PROTECTED ADMIN ROUTES
  // ---------------------------------------------------------------------------

  app.get('/api/admin/dashboard', requireAdmin, (req: AdminRequest, res: Response) => {
    const db = loadDatabase();
    const countryMap = new Map<string, number>();
    for (const p of db.participants) {
      countryMap.set(p.country, (countryMap.get(p.country) || 0) + 1);
    }
    const countryBreakdown = Array.from(countryMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count);

    res.json({
      currentAdmin: req.admin,
      stats: {
        totalParticipants: db.participants.length,
        validatedParticipations: db.sessions.filter((s) => s.status !== 'quiz_completed').length,
        totalWinners: db.results.filter((r) => r.isWinner).length,
        totalClaims: db.claims.length,
        deliveredPrizes: db.claims.filter((c) => c.status === 'delivered').length,
        pendingShares: db.shares.filter((s) => s.validationStatus === 'pending_review').length,
        countryBreakdown,
      },
      analytics: buildAnalyticsPayload(db),
      campaign: db.campaign,
      boxes: db.boxes,
      rewards: db.rewards,
      participants: db.participants,
      answers: db.answers,
      sessions: db.sessions,
      results: db.results,
      shares: db.shares,
      claims: db.claims,
      administrators: db.administrators,
      auditLogs: [...db.auditLogs].reverse().slice(0, 100),
    });
  });

  app.put('/api/admin/campaign', requireAdmin, async (req: AdminRequest, res: Response) => {
    if (req.admin?.role === 'verifier') {
      return res.status(403).json({ error: 'Droits insuffisants pour modifier la campagne.' });
    }
    const patch = req.body ?? {};
    const result = await withDatabaseLock((db) => {
      const now = new Date().toISOString();
      const updated: CampaignConfig = {
        ...db.campaign,
        title: typeof patch.title === 'string' ? patch.title.trim().slice(0, 140) : db.campaign.title,
        subtitle: typeof patch.subtitle === 'string' ? patch.subtitle.trim().slice(0, 200) : db.campaign.subtitle,
        startDate: typeof patch.startDate === 'string' ? patch.startDate : db.campaign.startDate,
        endDate: typeof patch.endDate === 'string' ? patch.endDate : db.campaign.endDate,
        isActive: typeof patch.isActive === 'boolean' ? patch.isActive : db.campaign.isActive,
        enforceDateWindow:
          typeof patch.enforceDateWindow === 'boolean'
            ? patch.enforceDateWindow
            : db.campaign.enforceDateWindow,
        singlePlayPerParticipant:
          typeof patch.singlePlayPerParticipant === 'boolean'
            ? patch.singlePlayPerParticipant
            : db.campaign.singlePlayPerParticipant,
        requireWhatsappShare:
          typeof patch.requireWhatsappShare === 'boolean'
            ? patch.requireWhatsappShare
            : db.campaign.requireWhatsappShare,
        requiredShareCount:
          typeof patch.requiredShareCount === 'number'
            ? Math.max(0, Math.min(50, Math.round(patch.requiredShareCount)))
            : db.campaign.requiredShareCount,
        requireCongoleseNationality:
          typeof patch.requireCongoleseNationality === 'boolean'
            ? patch.requireCongoleseNationality
            : db.campaign.requireCongoleseNationality,
        requireKnownEbs:
          typeof patch.requireKnownEbs === 'boolean'
            ? patch.requireKnownEbs
            : db.campaign.requireKnownEbs,
        allowedCountries: Array.isArray(patch.allowedCountries)
          ? patch.allowedCountries.filter((c: unknown) => typeof c === 'string')
          : db.campaign.allowedCountries,
        prizeHeadline:
          typeof patch.prizeHeadline === 'string'
            ? patch.prizeHeadline.trim().slice(0, 160)
            : db.campaign.prizeHeadline,
        officialAppUrl:
          typeof patch.officialAppUrl === 'string'
            ? patch.officialAppUrl.trim().slice(0, 300)
            : db.campaign.officialAppUrl,
        legalOrganizer:
          typeof patch.legalOrganizer === 'string'
            ? patch.legalOrganizer.slice(0, 600)
            : db.campaign.legalOrganizer,
        eligibilityRules:
          typeof patch.eligibilityRules === 'string'
            ? patch.eligibilityRules.slice(0, 2000)
            : db.campaign.eligibilityRules,
        selectionModalities:
          typeof patch.selectionModalities === 'string'
            ? patch.selectionModalities.slice(0, 2000)
            : db.campaign.selectionModalities,
        prizeUsageConditions:
          typeof patch.prizeUsageConditions === 'string'
            ? patch.prizeUsageConditions.slice(0, 2000)
            : db.campaign.prizeUsageConditions,
        claimModalities:
          typeof patch.claimModalities === 'string'
            ? patch.claimModalities.slice(0, 2000)
            : db.campaign.claimModalities,
        dataProtectionPolicy:
          typeof patch.dataProtectionPolicy === 'string'
            ? patch.dataProtectionPolicy.slice(0, 2000)
            : db.campaign.dataProtectionPolicy,
        updatedAt: now,
      };
      db.campaign = updated;
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Mise à jour de la campagne et du règlement',
        targetType: 'campaign',
        targetId: updated.id,
        details: `Jeu actif: ${updated.isActive}, fenêtre stricte: ${updated.enforceDateWindow}`,
        createdAt: now,
      });
      return updated;
    });
    res.json({ campaign: result });
  });

  app.put('/api/admin/boxes', requireAdmin, async (req: AdminRequest, res: Response) => {
    if (req.admin?.role === 'verifier') {
      return res.status(403).json({ error: 'Droits insuffisants pour configurer les boîtes.' });
    }
    const incomingBoxes = req.body?.boxes;
    if (!Array.isArray(incomingBoxes) || incomingBoxes.length !== 8) {
      return res.status(400).json({ error: 'Les 8 boîtes doivent être fournies.' });
    }
    const updatedBoxes = await withDatabaseLock((db) => {
      const now = new Date().toISOString();
      const next: MysteryBoxConfig[] = db.boxes.map((existing) => {
        const patch = incomingBoxes.find((b: any) => Number(b.boxNumber) === existing.boxNumber);
        if (!patch) return existing;
        const prob = Number(patch.winProbability);
        return {
          ...existing,
          label: typeof patch.label === 'string' && patch.label.trim() ? patch.label.trim().slice(0, 60) : existing.label,
          isEnabled: typeof patch.isEnabled === 'boolean' ? patch.isEnabled : existing.isEnabled,
          winProbability: Number.isFinite(prob) ? Math.max(0, Math.min(100, prob)) : existing.winProbability,
          rewardId: typeof patch.rewardId === 'string' ? patch.rewardId : existing.rewardId,
          updatedAt: now,
        };
      });
      db.boxes = next;
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Configuration des 8 boîtes mystères',
        targetType: 'mystery_boxes',
        targetId: 'all_8',
        details: `Probabilités mises à jour (${next.map((b) => `#${b.boxNumber}:${b.winProbability}%`).join(', ')})`,
        createdAt: now,
      });
      return next;
    });
    res.json({ boxes: updatedBoxes });
  });

  app.post('/api/admin/rewards', requireAdmin, async (req: AdminRequest, res: Response) => {
    if (req.admin?.role === 'verifier') {
      return res.status(403).json({ error: 'Droits insuffisants pour créer une récompense.' });
    }
    const { name, description, dimensions, totalQuantity, isActive } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Nom de récompense invalide.' });
    }
    const qty = Math.max(0, Math.min(100000, Math.round(Number(totalQuantity) || 0)));
    const reward = await withDatabaseLock((db) => {
      const now = new Date().toISOString();
      const created: RewardConfig = {
        id: generateId('rew'),
        name: name.trim().slice(0, 140),
        description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
        dimensions: typeof dimensions === 'string' ? dimensions.trim().slice(0, 60) : '60 × 40 × 40 cm',
        totalQuantity: qty,
        remainingQuantity: qty,
        probabilityWeight: 25,
        isActive: typeof isActive === 'boolean' ? isActive : true,
        isPublic: true,
        updatedAt: now,
      };
      db.rewards.push(created);
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Ajout d’une récompense',
        targetType: 'reward',
        targetId: created.id,
        details: `${created.name} (quantité: ${created.totalQuantity})`,
        createdAt: now,
      });
      return created;
    });
    res.status(201).json({ reward });
  });

  app.put('/api/admin/rewards/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
    if (req.admin?.role === 'verifier') {
      return res.status(403).json({ error: 'Droits insuffisants pour modifier une récompense.' });
    }
    const rewardId = req.params.id;
    const { name, description, dimensions, totalQuantity, remainingQuantity, isActive } = req.body ?? {};
    const outcome = await withDatabaseLock((db) => {
      const target = db.rewards.find((r) => r.id === rewardId);
      if (!target) return null;
      const now = new Date().toISOString();
      if (typeof name === 'string' && name.trim().length >= 2) target.name = name.trim().slice(0, 140);
      if (typeof description === 'string') target.description = description.trim().slice(0, 500);
      if (typeof dimensions === 'string') target.dimensions = dimensions.trim().slice(0, 60);
      if (typeof totalQuantity === 'number' && totalQuantity >= 0) {
        target.totalQuantity = Math.min(100000, Math.round(totalQuantity));
      }
      if (typeof remainingQuantity === 'number' && remainingQuantity >= 0) {
        target.remainingQuantity = Math.min(target.totalQuantity, Math.round(remainingQuantity));
      }
      if (typeof isActive === 'boolean') target.isActive = isActive;
      target.updatedAt = now;
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Modification de récompense',
        targetType: 'reward',
        targetId: target.id,
        details: `${target.name} — stock restant: ${target.remainingQuantity}/${target.totalQuantity}`,
        createdAt: now,
      });
      return target;
    });
    if (!outcome) return res.status(404).json({ error: 'Récompense introuvable.' });
    res.json({ reward: outcome });
  });

  app.patch('/api/admin/claims/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
    const claimId = req.params.id;
    const { status, adminNotes } = req.body ?? {};
    const allowed: ClaimStatus[] = ['pending_verification', 'verified', 'rejected', 'delivered'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Statut de réclamation invalide.' });
    }
    const updated = await withDatabaseLock((db) => {
      const claim = db.claims.find((c) => c.id === claimId);
      if (!claim) return null;
      const now = new Date().toISOString();
      claim.status = status;
      if (typeof adminNotes === 'string') {
        claim.adminNotes = adminNotes.trim().slice(0, 400);
      }
      claim.updatedAt = now;
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Mise à jour statut réclamation',
        targetType: 'prize_claim',
        targetId: claim.id,
        details: `Réf ${claim.referenceNumber} -> ${status}`,
        createdAt: now,
      });
      return claim;
    });
    if (!updated) return res.status(404).json({ error: 'Réclamation introuvable.' });
    res.json({ claim: updated });
  });

  app.patch('/api/admin/shares/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
    const shareId = req.params.id;
    const { validationStatus } = req.body ?? {};
    const allowed: ShareValidationStatus[] = ['pending_review', 'approved', 'rejected'];
    if (!allowed.includes(validationStatus)) {
      return res.status(400).json({ error: 'Statut de partage invalide.' });
    }
    const updated = await withDatabaseLock((db) => {
      const share = db.shares.find((s) => s.id === shareId);
      if (!share) return null;
      const now = new Date().toISOString();
      share.validationStatus = validationStatus;
      share.reviewedAt = now;
      share.reviewedBy = req.admin!.email;
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Validation partage WhatsApp',
        targetType: 'whatsapp_share',
        targetId: share.id,
        details: `Statut -> ${validationStatus}`,
        createdAt: now,
      });
      return share;
    });
    if (!updated) return res.status(404).json({ error: 'Déclaration de partage introuvable.' });
    res.json({ share: updated });
  });

  app.post('/api/admin/administrators', requireAdmin, async (req: AdminRequest, res: Response) => {
    if (req.admin?.role !== 'super_admin') {
      return res.status(403).json({ error: 'Seul le super administrateur peut gérer les rôles.' });
    }
    const { email, displayName, role } = req.body ?? {};
    const allowedRoles: AdminRole[] = ['super_admin', 'manager', 'verifier'];
    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !allowedRoles.includes(role)
    ) {
      return res.status(400).json({ error: 'E-mail ou rôle administrateur invalide.' });
    }
    const adminRecord = await withDatabaseLock((db) => {
      const now = new Date().toISOString();
      const emailLower = email.trim().toLowerCase();
      const existing = db.administrators.find((a) => a.email.toLowerCase() === emailLower);
      if (existing) {
        existing.role = role;
        if (typeof displayName === 'string' && displayName.trim()) {
          existing.displayName = displayName.trim().slice(0, 100);
        }
        db.auditLogs.push({
          id: generateId('log'),
          actorEmail: req.admin!.email,
          action: 'Mise à jour rôle administrateur',
          targetType: 'administrator',
          targetId: existing.id,
          details: `${existing.email} -> ${role}`,
          createdAt: now,
        });
        return existing;
      }
      const created: AdministratorRecord = {
        id: generateId('adm'),
        email: email.trim(),
        displayName:
          typeof displayName === 'string' && displayName.trim()
            ? displayName.trim().slice(0, 100)
            : email.trim(),
        role,
        createdAt: now,
      };
      db.administrators.push(created);
      db.auditLogs.push({
        id: generateId('log'),
        actorEmail: req.admin!.email,
        action: 'Ajout administrateur',
        targetType: 'administrator',
        targetId: created.id,
        details: `${created.email} (${created.role})`,
        createdAt: now,
      });
      return created;
    });
    res.status(201).json({ administrator: adminRecord });
  });

  app.get('/api/admin/export/csv', requireAdmin, (_req: AdminRequest, res: Response) => {
    const db = loadDatabase();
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
      'Email',
      'Statut réclamation',
    ];

    const rows = db.participants.map((p) => {
      const ans = db.answers.find((a) => a.participantId === p.id);
      const sess = db.sessions.find((s) => s.participantId === p.id);
      const resRow = db.results.find((r) => r.participantId === p.id);
      const share = db.shares.find((sh) => sh.participantId === p.id);
      const claim = db.claims.find((c) => c.participantId === p.id);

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
        claim?.email ?? p.email ?? '',
        claim?.status ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ebs-fret-maritime-participants-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(csvContent);
  });

  app.get('/api/admin/export/interactions-csv', requireAdmin, (_req: AdminRequest, res: Response) => {
    const db = loadDatabase();
    const headers = [
      'Date',
      'Type interaction',
      'Étape',
      'Pays',
      'Nom complet',
      'Numéro WhatsApp',
      'Appareil',
    ];
    const rows = [...db.interactions].reverse().map((evt) =>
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
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ebs-fret-maritime-interactions-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(csvContent);
  });

  // ---------------------------------------------------------------------------
  // VITE / STATIC SERVING
  // ---------------------------------------------------------------------------

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EBS FRET MARITIME server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
