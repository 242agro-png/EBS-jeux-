import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AdministratorRecord,
  AuditLogRecord,
  CampaignConfig,
  GameResultRecord,
  GameSessionRecord,
  InteractionEventRecord,
  MysteryBoxConfig,
  ParticipantRecord,
  PrizeClaimRecord,
  QuestionnaireAnswerRecord,
  RewardConfig,
  WhatsappShareRecord,
} from '../types/contest.ts';

export interface ContestDatabase {
  campaign: CampaignConfig;
  boxes: MysteryBoxConfig[];
  rewards: RewardConfig[];
  participants: ParticipantRecord[];
  answers: QuestionnaireAnswerRecord[];
  sessions: GameSessionRecord[];
  results: GameResultRecord[];
  shares: WhatsappShareRecord[];
  claims: PrizeClaimRecord[];
  administrators: AdministratorRecord[];
  auditLogs: AuditLogRecord[];
  interactions: InteractionEventRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'ebs_contest_store.json');

function createDefaultDatabase(): ContestDatabase {
  const now = new Date().toISOString();
  const appUrl = process.env.APP_URL || 'https://ebs-fret-maritime.pages.dev';

  return {
    campaign: {
      id: 'ebs-2026-mysteres',
      title: 'GRAND JEU-CONCOURS EBS FRET MARITIME',
      subtitle: 'CÉLÉBRATION DES FÊTES DE FIN D’ANNÉE 2026 — TENTEZ VOTRE CHANCE !',
      startDate: '2026-12-10T00:00:00.000Z',
      endDate: '2026-12-31T23:59:59.000Z',
      isActive: true,
      isPublic: true,
      enforceDateWindow: false,
      singlePlayPerParticipant: true,
      requireWhatsappShare: true,
      requiredShareCount: 10,
      requireCongoleseNationality: false,
      requireKnownEbs: false,
      allowedCountries: [],
      prizeHeadline: '1 CARTON DE 60 × 40 × 40 CM GRATUIT POUR 1 ENVOI !',
      officialAppUrl: appUrl,
      officialWhatsappNumber: '+33 6 15 27 44 66',
      officialWhatsappUrl: 'https://wa.me/33615274466',
      legalOrganizer:
        'EBS FRET MARITIME — Édition Spéciale Fêtes de Fin d’Année 2026 · Transport maritime international Europe ↔ République du Congo. Contact officiel WhatsApp : +33 6 15 27 44 66.',
      eligibilityRules:
        "Jeu-concours organisé pour célébrer les fêtes de fin d'année 2026, ouvert aux personnes majeures résidant en Europe selon les critères configurés par l'organisateur. Une seule participation par personne et par appareil est autorisée lorsque cette règle est activée.",
      selectionModalities:
        "Chaque participant répond au questionnaire de participation, choisit une seule boîte parmi les 8 boîtes mystères, puis complète l'ensemble des informations requises. Le résultat (gagnant ou non gagnant) est déterminé côté serveur et révélé à l'issue de la validation complète des informations.",
      prizeUsageConditions:
        "Le lot principal correspond à l'expédition gratuite d'un (1) carton standard EBS de dimensions 60 × 40 × 40 cm depuis l'Europe vers la République du Congo (Brazzaville ou Pointe-Noire), hors marchandises prohibées ou droits spécifiques applicables selon la réglementation douanière.",
      claimModalities:
        "Toutes les informations demandées (partage WhatsApp et coordonnées complètes) doivent être renseignées pour révéler le résultat. En cas de gain, un numéro de référence officiel est immédiatement généré et soumis à vérification manuelle par l'équipe EBS FRET MARITIME.",
      dataProtectionPolicy:
        "Les données recueillies (pays de résidence, nom, numéro WhatsApp, ville) sont collectées uniquement avec le consentement explicite du participant pour gérer la participation, vérifier l'éligibilité et organiser la remise des lots. Aucune donnée n'est vendue à des tiers.",
      updatedAt: now,
    },
    rewards: [
      {
        id: 'reward_carton_60x40x40',
        name: '1 Carton EBS 60 × 40 × 40 cm gratuit pour 1 envoi',
        description:
          "Expédition maritime gratuite d'un carton EBS de 60 × 40 × 40 cm depuis l'Europe vers la République du Congo.",
        dimensions: '60 × 40 × 40 cm',
        totalQuantity: 50,
        remainingQuantity: 50,
        probabilityWeight: 25,
        isActive: true,
        isPublic: true,
        updatedAt: now,
      },
    ],
    boxes: Array.from({ length: 8 }, (_, idx) => ({
      id: `box_${idx + 1}`,
      boxNumber: idx + 1,
      label: `Boîte Mystère N° ${idx + 1}`,
      isEnabled: true,
      isPublic: true,
      winProbability: 25,
      rewardId: 'reward_carton_60x40x40',
      updatedAt: now,
    })),
    participants: [],
    answers: [],
    sessions: [],
    results: [],
    shares: [],
    claims: [],
    administrators: [
      {
        id: 'admin_owner',
        email: '242agro@gmail.com',
        displayName: 'Administrateur Principal EBS',
        role: 'super_admin',
        createdAt: now,
      },
    ],
    auditLogs: [],
    interactions: [],
  };
}

let cachedDb: ContestDatabase | null = null;
let lockPromise: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDatabase(): ContestDatabase {
  if (cachedDb) return cachedDb;
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createDefaultDatabase();
    saveDatabaseSync(initial);
    cachedDb = initial;
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ContestDatabase;
    // Ensure required collections exist even if upgrading schema
    const defaults = createDefaultDatabase();
    cachedDb = {
      campaign: { ...defaults.campaign, ...parsed.campaign },
      boxes: Array.isArray(parsed.boxes) && parsed.boxes.length === 8 ? parsed.boxes : defaults.boxes,
      rewards: Array.isArray(parsed.rewards) && parsed.rewards.length > 0 ? parsed.rewards : defaults.rewards,
      participants: Array.isArray(parsed.participants) ? parsed.participants : [],
      answers: Array.isArray(parsed.answers) ? parsed.answers : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      results: Array.isArray(parsed.results) ? parsed.results : [],
      shares: Array.isArray(parsed.shares) ? parsed.shares : [],
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      administrators:
        Array.isArray(parsed.administrators) && parsed.administrators.length > 0
          ? parsed.administrators
          : defaults.administrators,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      interactions: Array.isArray(parsed.interactions) ? parsed.interactions : [],
    };
    return cachedDb;
  } catch {
    const initial = createDefaultDatabase();
    saveDatabaseSync(initial);
    cachedDb = initial;
    return cachedDb;
  }
}

function saveDatabaseSync(db: ContestDatabase): void {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export async function withDatabaseLock<T>(fn: (db: ContestDatabase) => Promise<T> | T): Promise<T> {
  const prevLock = lockPromise;
  let releaseLock!: () => void;
  lockPromise = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });

  await prevLock;
  try {
    const db = loadDatabase();
    const result = await fn(db);
    saveDatabaseSync(db);
    return result;
  } finally {
    releaseLock();
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return `${prefix}-2026-${code}`;
}
