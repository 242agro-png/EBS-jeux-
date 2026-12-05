/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Evaluates all 12 adversarial scenarios documented in security_spec.md.
 */

export interface DirtyDozenScenario {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_SCENARIOS: DirtyDozenScenario[] = [
  { id: 1, name: 'Unauth PII Read', collection: 'participants', operation: 'get', expected: 'PERMISSION_DENIED', description: 'Unauthenticated read of participant document' },
  { id: 2, name: 'Unauth Claims List', collection: 'prize_claims', operation: 'list', expected: 'PERMISSION_DENIED', description: 'Unauthenticated list of prize_claims' },
  { id: 3, name: 'Unverified Email Admin Spoof', collection: 'campaigns', operation: 'update', expected: 'PERMISSION_DENIED', description: 'Email matching admin with email_verified=false' },
  { id: 4, name: 'Self-Assigned Admin Escalation', collection: 'admins', operation: 'create', expected: 'PERMISSION_DENIED', description: 'Non-admin attempting to insert role=super_admin' },
  { id: 5, name: 'Forged Win Result', collection: 'game_results', operation: 'create', expected: 'PERMISSION_DENIED', description: 'Non-admin attempting to write winning game_results' },
  { id: 6, name: 'Shadow Field Injection', collection: 'campaigns', operation: 'update', expected: 'PERMISSION_DENIED', description: 'Unknown ghost key rejected by keys().hasOnly()' },
  { id: 7, name: 'Audit Log Tampering', collection: 'audit_logs', operation: 'update', expected: 'PERMISSION_DENIED', description: 'Even admin cannot update/delete immutable audit_logs' },
  { id: 8, name: 'ID Poisoning (>128 chars)', collection: 'campaigns', operation: 'create', expected: 'PERMISSION_DENIED', description: 'Invalid or oversized document ID rejected by isValidId()' },
  { id: 9, name: 'Invalid Probability (>100)', collection: 'mystery_boxes', operation: 'update', expected: 'PERMISSION_DENIED', description: 'Out-of-bounds winProbability rejected by isValidMysteryBox()' },
  { id: 10, name: 'Negative Reward Stock', collection: 'rewards', operation: 'update', expected: 'PERMISSION_DENIED', description: 'remainingQuantity < 0 rejected by isValidReward()' },
  { id: 11, name: 'Unauth Claim Status Change', collection: 'prize_claims', operation: 'update', expected: 'PERMISSION_DENIED', description: 'Non-admin changing claim status to delivered' },
  { id: 12, name: 'Non-Admin Audit Read', collection: 'audit_logs', operation: 'list', expected: 'PERMISSION_DENIED', description: 'Non-admin listing audit_logs' },
];
