import {
  EngineFilter,
  PricingPlan,
  PromptCategory,
  TeamMember,
} from '../data/rankSignalModel';

export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const DOMAIN_REGEX = /^[a-z0-9][a-z0-9.-]{1,118}[a-z0-9]$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const ALLOWED_PLANS: readonly PricingPlan['id'][] = ['free', 'starter', 'growth', 'agency'];
export const ALLOWED_BILLING: readonly ('monthly' | 'annual')[] = ['monthly', 'annual'];
export const ALLOWED_STATUS: readonly ('Active' | 'Paused')[] = ['Active', 'Paused'];
export const ALLOWED_ENGINES: readonly Exclude<EngineFilter, 'all'>[] = [
  'chatgpt',
  'perplexity',
  'claude',
  'gemini',
  'nemotron',
  'minimax',
  'deepseek',
];
export const ALLOWED_CATEGORIES: readonly PromptCategory[] = [
  'Buyer Recommendations',
  'Competitor Comparisons',
  'How-To & Playbooks',
  'Enterprise Evaluation',
];
export const ALLOWED_MEMBER_ROLES: readonly TeamMember['role'][] = [
  'Owner',
  'Admin',
  'Analyst',
  'Viewer',
];
export const ALLOWED_MEMBER_STATUS: readonly TeamMember['status'][] = ['Active', 'Invited'];

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export function isValidFirestoreId(value: unknown): value is string {
  return typeof value === 'string' && ID_REGEX.test(value);
}

export function isValidEmailAddress(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 3 &&
    value.length <= 254 &&
    EMAIL_REGEX.test(value)
  );
}

export function isValidDomainName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 3 &&
    value.length <= 120 &&
    DOMAIN_REGEX.test(value)
  );
}

export function sanitizeString(value: string, maxLength: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function validateUserWorkspaceDoc(
  data: Record<string, unknown>,
  authUid: string,
  authEmail: string,
  options: { isCreate?: boolean; existingPlanId?: PricingPlan['id'] } = {}
): ValidationResult {
  const allowedKeys = [
    'uid',
    'name',
    'email',
    'role',
    'workspaceName',
    'planId',
    'billingCycle',
    'activeWebsiteId',
    'createdAt',
    'updatedAt',
  ];
  const keys = Object.keys(data);
  for (const k of allowedKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of keys) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.uid) || data.uid !== authUid) {
    return { valid: false, reason: 'UID mismatch or invalid UID format' };
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 100) {
    return { valid: false, reason: 'Invalid name length' };
  }
  if (!isValidEmailAddress(data.email) || data.email !== authEmail) {
    return { valid: false, reason: 'Email mismatch or invalid email format' };
  }
  if (typeof data.role !== 'string' || data.role.length < 1 || data.role.length > 80) {
    return { valid: false, reason: 'Invalid role length' };
  }
  if (
    typeof data.workspaceName !== 'string' ||
    data.workspaceName.length < 1 ||
    data.workspaceName.length > 100
  ) {
    return { valid: false, reason: 'Invalid workspaceName length' };
  }
  if (!ALLOWED_PLANS.includes(data.planId as PricingPlan['id'])) {
    return { valid: false, reason: 'Invalid planId enum value' };
  }
  if (options.isCreate && data.planId !== 'free') {
    return { valid: false, reason: 'New workspaces must initialize on free planId' };
  }
  if (options.existingPlanId && data.planId !== options.existingPlanId) {
    return { valid: false, reason: 'Client cannot escalate planId directly' };
  }
  if (!ALLOWED_BILLING.includes(data.billingCycle as 'monthly' | 'annual')) {
    return { valid: false, reason: 'Invalid billingCycle enum value' };
  }
  if (!isValidFirestoreId(data.activeWebsiteId)) {
    return { valid: false, reason: 'Invalid activeWebsiteId' };
  }
  return { valid: true };
}

export function validateWebsiteDoc(
  data: Record<string, unknown>,
  authUid: string
): ValidationResult {
  const allowedKeys = [
    'ownerId',
    'brandName',
    'domain',
    'industry',
    'status',
    'visibilityScore',
    'mentionRate',
    'shareOfVoice',
    'createdAt',
    'updatedAt',
  ];
  for (const k of allowedKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of Object.keys(data)) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.ownerId) || data.ownerId !== authUid) {
    return { valid: false, reason: 'ownerId mismatch' };
  }
  if (
    typeof data.brandName !== 'string' ||
    data.brandName.length < 2 ||
    data.brandName.length > 80
  ) {
    return { valid: false, reason: 'Invalid brandName length' };
  }
  if (!isValidDomainName(data.domain)) {
    return { valid: false, reason: 'Invalid domain format' };
  }
  if (
    typeof data.industry !== 'string' ||
    data.industry.length < 1 ||
    data.industry.length > 80
  ) {
    return { valid: false, reason: 'Invalid industry length' };
  }
  if (!ALLOWED_STATUS.includes(data.status as 'Active' | 'Paused')) {
    return { valid: false, reason: 'Invalid status' };
  }
  for (const metric of ['visibilityScore', 'mentionRate', 'shareOfVoice'] as const) {
    const val = data[metric];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
      return { valid: false, reason: `Out-of-bounds ${metric}` };
    }
  }
  return { valid: true };
}

export function validatePromptDoc(
  data: Record<string, unknown>,
  authUid: string
): ValidationResult {
  const requiredKeys = [
    'ownerId',
    'prompt',
    'category',
    'status',
    'engines',
    'mentionRate',
    'topCompetitor',
    'createdAt',
    'updatedAt',
  ];
  const allowedKeys = [...requiredKeys, 'avgPosition'];
  for (const k of requiredKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of Object.keys(data)) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.ownerId) || data.ownerId !== authUid) {
    return { valid: false, reason: 'ownerId mismatch' };
  }
  if (typeof data.prompt !== 'string' || data.prompt.length < 6 || data.prompt.length > 240) {
    return { valid: false, reason: 'Invalid prompt length' };
  }
  if (!ALLOWED_CATEGORIES.includes(data.category as PromptCategory)) {
    return { valid: false, reason: 'Invalid category' };
  }
  if (!ALLOWED_STATUS.includes(data.status as 'Active' | 'Paused')) {
    return { valid: false, reason: 'Invalid status' };
  }
  if (
    !Array.isArray(data.engines) ||
    data.engines.length < 1 ||
    data.engines.length > 7 ||
    !data.engines.every(
      (eng) =>
        typeof eng === 'string' &&
        ALLOWED_ENGINES.includes(eng as Exclude<EngineFilter, 'all'>)
    )
  ) {
    return { valid: false, reason: 'Invalid engines list' };
  }
  if (
    typeof data.mentionRate !== 'number' ||
    !Number.isFinite(data.mentionRate) ||
    data.mentionRate < 0 ||
    data.mentionRate > 100
  ) {
    return { valid: false, reason: 'Invalid mentionRate' };
  }
  if (
    'avgPosition' in data &&
    data.avgPosition !== null &&
    (typeof data.avgPosition !== 'number' ||
      !Number.isFinite(data.avgPosition) ||
      data.avgPosition < 1 ||
      data.avgPosition > 20)
  ) {
    return { valid: false, reason: 'Invalid avgPosition' };
  }
  if (
    typeof data.topCompetitor !== 'string' ||
    data.topCompetitor.length < 1 ||
    data.topCompetitor.length > 80
  ) {
    return { valid: false, reason: 'Invalid topCompetitor' };
  }
  return { valid: true };
}

export function validateCompetitorDoc(
  data: Record<string, unknown>,
  authUid: string
): ValidationResult {
  const allowedKeys = [
    'ownerId',
    'name',
    'visibilityShare',
    'mentions',
    'trendPp',
    'createdAt',
    'updatedAt',
  ];
  for (const k of allowedKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of Object.keys(data)) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.ownerId) || data.ownerId !== authUid) {
    return { valid: false, reason: 'ownerId mismatch' };
  }
  if (typeof data.name !== 'string' || data.name.length < 2 || data.name.length > 80) {
    return { valid: false, reason: 'Invalid competitor name' };
  }
  if (
    typeof data.visibilityShare !== 'number' ||
    data.visibilityShare < 0 ||
    data.visibilityShare > 100
  ) {
    return { valid: false, reason: 'Invalid visibilityShare' };
  }
  if (
    typeof data.mentions !== 'number' ||
    data.mentions < 0 ||
    data.mentions > 1000000
  ) {
    return { valid: false, reason: 'Invalid mentions' };
  }
  if (
    typeof data.trendPp !== 'number' ||
    data.trendPp < -100 ||
    data.trendPp > 100
  ) {
    return { valid: false, reason: 'Invalid trendPp' };
  }
  return { valid: true };
}

export function validateTeamMemberDoc(
  data: Record<string, unknown>,
  authUid: string
): ValidationResult {
  const allowedKeys = [
    'ownerId',
    'name',
    'email',
    'role',
    'status',
    'createdAt',
    'updatedAt',
  ];
  for (const k of allowedKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of Object.keys(data)) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.ownerId) || data.ownerId !== authUid) {
    return { valid: false, reason: 'ownerId mismatch' };
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 100) {
    return { valid: false, reason: 'Invalid member name' };
  }
  if (!isValidEmailAddress(data.email)) {
    return { valid: false, reason: 'Invalid member email' };
  }
  if (!ALLOWED_MEMBER_ROLES.includes(data.role as TeamMember['role'])) {
    return { valid: false, reason: 'Invalid member role' };
  }
  if (!ALLOWED_MEMBER_STATUS.includes(data.status as TeamMember['status'])) {
    return { valid: false, reason: 'Invalid member status' };
  }
  return { valid: true };
}

export function validateAdminGrantDoc(
  data: Record<string, unknown>,
  adminUid: string,
  callerEmail: string
): ValidationResult {
  const requiredKeys = ['uid', 'email', 'grantedBy', 'createdAt', 'updatedAt'];
  const allowedKeys = [...requiredKeys, 'note'];
  for (const k of requiredKeys) {
    if (!(k in data)) return { valid: false, reason: `Missing required field: ${k}` };
  }
  for (const k of Object.keys(data)) {
    if (!allowedKeys.includes(k)) return { valid: false, reason: `Unexpected field: ${k}` };
  }
  if (!isValidFirestoreId(data.uid) || data.uid !== adminUid) {
    return { valid: false, reason: 'adminUid mismatch' };
  }
  if (!isValidEmailAddress(data.email)) {
    return { valid: false, reason: 'Invalid admin email' };
  }
  if (!isValidEmailAddress(data.grantedBy) || data.grantedBy !== callerEmail) {
    return { valid: false, reason: 'grantedBy mismatch' };
  }
  if ('note' in data && (typeof data.note !== 'string' || data.note.length < 1 || data.note.length > 120)) {
    return { valid: false, reason: 'Invalid note length' };
  }
  return { valid: true };
}
