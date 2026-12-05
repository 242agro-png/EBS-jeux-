export type AppStep =
  | 'home'
  | 'questionnaire'
  | 'boxes'
  | 'result'
  | 'share'
  | 'claim'
  | 'rules'
  | 'admin';

export type EligibilityStatus = 'pending' | 'eligible' | 'ineligible';
export type SessionStatus =
  | 'quiz_completed'
  | 'box_selected'
  | 'shared'
  | 'completed'
  | 'played'
  | 'claimed'
  | 'expired';
export type ShareValidationStatus = 'pending_review' | 'approved' | 'rejected';
export type ClaimStatus = 'pending_verification' | 'verified' | 'rejected' | 'delivered';
export type AdminRole = 'super_admin' | 'manager' | 'verifier';
export type InteractionEventType =
  | 'page_view'
  | 'whatsapp_share_click'
  | 'website_click'
  | 'quiz_started'
  | 'quiz_completed'
  | 'box_selected'
  | 'participation_completed';

export interface CampaignConfig {
  id: string;
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  isPublic: boolean;
  enforceDateWindow: boolean;
  singlePlayPerParticipant: boolean;
  requireWhatsappShare: boolean;
  requiredShareCount: number;
  requireCongoleseNationality: boolean;
  requireKnownEbs: boolean;
  allowedCountries: string[];
  prizeHeadline: string;
  officialAppUrl: string;
  officialWhatsappNumber: string;
  officialWhatsappUrl: string;
  legalOrganizer: string;
  eligibilityRules: string;
  selectionModalities: string;
  prizeUsageConditions: string;
  claimModalities: string;
  dataProtectionPolicy: string;
  updatedAt: string;
}

export interface MysteryBoxPublic {
  id: string;
  boxNumber: number;
  label: string;
  isEnabled: boolean;
}

export interface MysteryBoxConfig extends MysteryBoxPublic {
  isPublic: boolean;
  winProbability: number;
  rewardId: string;
  updatedAt: string;
}

export interface RewardConfig {
  id: string;
  name: string;
  description: string;
  dimensions: string;
  totalQuantity: number;
  remainingQuantity: number;
  probabilityWeight: number;
  isActive: boolean;
  isPublic: boolean;
  updatedAt: string;
}

export interface ParticipantRecord {
  id: string;
  participationCode: string;
  country: string;
  fullName?: string;
  whatsappNumber?: string;
  city?: string;
  email?: string;
  consentAccepted: boolean;
  eligibilityStatus: EligibilityStatus;
  fingerprintHash: string;
  createdAt: string;
}

export interface QuestionnaireAnswerRecord {
  id: string;
  participantId: string;
  knowsEbs: boolean;
  isCongolese: boolean;
  europeanCountry: string;
  hasSentParcelBefore: boolean;
  consentGiven: boolean;
  createdAt: string;
}

export interface GameSessionRecord {
  id: string;
  participantId: string;
  campaignId: string;
  status: SessionStatus;
  selectedBoxNumber?: number;
  createdAt: string;
  updatedAt: string;
}

export interface GameResultRecord {
  id: string;
  sessionId: string;
  participantId: string;
  participationCode: string;
  boxNumber: number;
  isWinner: boolean;
  rewardId?: string;
  rewardLabel: string;
  verificationHash: string;
  createdAt: string;
}

export interface WhatsappShareRecord {
  id: string;
  participantId: string;
  sessionId: string;
  declaredCount: number;
  proofNote: string;
  validationStatus: ShareValidationStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface PrizeClaimRecord {
  id: string;
  referenceNumber: string;
  participantId: string;
  resultId: string;
  fullName: string;
  whatsappNumber: string;
  country: string;
  city: string;
  email?: string;
  participationCode: string;
  consentAccepted: boolean;
  status: ClaimStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdministratorRecord {
  id: string;
  uid?: string;
  email: string;
  displayName: string;
  role: AdminRole;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface InteractionEventRecord {
  id: string;
  eventType: InteractionEventType;
  step: string;
  country?: string;
  whatsappNumber?: string;
  fullName?: string;
  participantId?: string;
  visitorHash: string;
  userAgentSummary?: string;
  createdAt: string;
}

export interface PublicContestState {
  campaign: CampaignConfig;
  boxes: MysteryBoxPublic[];
  activeRewardSummary: {
    name: string;
    dimensions: string;
    hasAvailableStock: boolean;
  };
  serverTime: string;
}

export interface ClientSessionState {
  sessionId: string;
  participantId: string;
  participationCode: string;
  sessionToken: string;
  status: SessionStatus;
  selectedBoxNumber?: number;
  country: string;
  fullName?: string;
  whatsappNumber?: string;
  city?: string;
  email?: string;
  result?: GameResultRecord;
  share?: WhatsappShareRecord;
  claim?: PrizeClaimRecord;
}

export interface AdminAnalyticsPayload {
  summary: {
    totalViews: number;
    uniqueVisitors: number;
    whatsappShareClicks: number;
    websiteClicks: number;
    collectedWhatsappNumbers: number;
    conversionRatePercent: number;
  };
  dailySeries: {
    date: string;
    label: string;
    views: number;
    shares: number;
    websiteClicks: number;
    participations: number;
  }[];
  countryInteractions: {
    country: string;
    views: number;
    participants: number;
    winners: number;
    whatsappShares: number;
  }[];
  boxPopularity: {
    boxNumber: number;
    selections: number;
    winners: number;
  }[];
  funnelSteps: {
    key: string;
    label: string;
    count: number;
  }[];
  whatsappDirectory: {
    participantId: string;
    participationCode: string;
    fullName: string;
    whatsappNumber: string;
    country: string;
    city: string;
    email?: string;
    boxNumber?: number;
    isWinner?: boolean;
    claimStatus?: ClaimStatus;
    createdAt: string;
  }[];
  recentEvents: InteractionEventRecord[];
}

export interface AdminDashboardPayload {
  stats: {
    totalParticipants: number;
    validatedParticipations: number;
    totalWinners: number;
    totalClaims: number;
    deliveredPrizes: number;
    pendingShares: number;
    countryBreakdown: { country: string; count: number }[];
  };
  analytics: AdminAnalyticsPayload;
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
}
