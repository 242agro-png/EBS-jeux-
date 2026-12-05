import type { CampaignConfig, MysteryBoxConfig, RewardConfig } from '../types/contest.ts';

export function createDefaultCampaign(originUrl?: string): CampaignConfig {
  const now = new Date().toISOString();
  const resolvedUrl =
    originUrl ||
    (typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://ebsfret.netlify.app');

  return {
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
    officialAppUrl: resolvedUrl,
    officialWhatsappNumber: '+33 6 15 27 44 66',
    officialWhatsappUrl: 'https://wa.me/33615274466',
    legalOrganizer:
      'EBS FRET MARITIME — Édition Spéciale Fêtes de Fin d’Année 2026 · Transport maritime international Europe ↔ République du Congo. Contact officiel WhatsApp : +33 6 15 27 44 66.',
    eligibilityRules:
      "Jeu-concours organisé pour célébrer les fêtes de fin d'année 2026, ouvert aux personnes majeures résidant en Europe selon les critères configurés par l'organisateur. Une seule participation par personne et par appareil est autorisée lorsque cette règle est activée.",
    selectionModalities:
      "Chaque participant répond au questionnaire de participation, choisit une seule boîte parmi les 8 boîtes mystères, puis complète l'ensemble des informations requises. Le résultat (gagnant ou non gagnant) est déterminé et révélé à l'issue de la validation complète des informations.",
    prizeUsageConditions:
      "Le lot principal correspond à l'expédition gratuite d'un (1) carton standard EBS de dimensions 60 × 40 × 40 cm depuis l'Europe vers la République du Congo (Brazzaville ou Pointe-Noire), hors marchandises prohibées ou droits spécifiques applicables selon la réglementation douanière.",
    claimModalities:
      "Toutes les informations demandées (partage WhatsApp et coordonnées complètes) doivent être renseignées pour révéler le résultat. En cas de gain, un numéro de référence officiel est immédiatement généré et soumis à vérification manuelle par l'équipe EBS FRET MARITIME.",
    dataProtectionPolicy:
      "Les données recueillies (pays de résidence, nom, numéro WhatsApp, ville) sont collectées uniquement avec le consentement explicite du participant pour gérer la participation, vérifier l'éligibilité et organiser la remise des lots. Aucune donnée n'est vendue à des tiers.",
    updatedAt: now,
  };
}

export function createDefaultRewards(): RewardConfig[] {
  const now = new Date().toISOString();
  return [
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
  ];
}

export function createDefaultBoxes(): MysteryBoxConfig[] {
  const now = new Date().toISOString();
  return Array.from({ length: 8 }, (_, idx) => ({
    id: `box_${idx + 1}`,
    boxNumber: idx + 1,
    label: `Boîte Mystère N° ${idx + 1}`,
    isEnabled: true,
    isPublic: true,
    winProbability: 25,
    rewardId: 'reward_carton_60x40x40',
    updatedAt: now,
  }));
}
