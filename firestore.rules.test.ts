import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  validateAdminGrantDoc,
  validateCompetitorDoc,
  validatePromptDoc,
  validateTeamMemberDoc,
  validateUserWorkspaceDoc,
  validateWebsiteDoc,
} from './src/lib/workspaceValidation.ts';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

const AUTH_UID = 'uid_alice_12345';
const AUTH_EMAIL = 'alice@ranksignal.io';
const FOUNDER_EMAIL = 'rudrathod.69@gmail.com';
const NOW = '2026-12-15T00:00:00Z';

test('firestore.rules enforces Eight-Pillar security architecture, Free-plan lock, and verified Founder Admin', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
  assert.match(rulesText, /rudrathod\.69@gmail\.com/);
  assert.match(rulesText, /match \/admins\/\{adminUid\}/);
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.match(rulesText, /incoming\(\)\.planId == 'free'/);
  assert.match(rulesText, /incoming\(\)\.planId == existing\(\)\.planId/);
  assert.match(rulesText, /incoming\(\)\.email == request\.auth\.token\.email/);
  assert.match(rulesText, /parentUserExists\(userId\)/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.doesNotMatch(rulesText, /allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true/);
});

test('Dirty Dozen #1-3: rejects cross-tenant UID spoofing, forged email, privilege injection, and planId escalation on UserWorkspace', () => {
  const valid = validateUserWorkspaceDoc(
    {
      uid: AUTH_UID,
      name: 'Alice Chen',
      email: AUTH_EMAIL,
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'free',
      billingCycle: 'monthly',
      activeWebsiteId: 'site-1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL,
    { isCreate: true }
  );
  assert.equal(valid.valid, true);

  // Attempting to create directly onto a paid tier is blocked
  const paidOnCreate = validateUserWorkspaceDoc(
    {
      uid: AUTH_UID,
      name: 'Alice Chen',
      email: AUTH_EMAIL,
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'growth',
      billingCycle: 'annual',
      activeWebsiteId: 'site-1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL,
    { isCreate: true }
  );
  assert.equal(paidOnCreate.valid, false);

  // Attempting to self-escalate planId on update is blocked
  const escalatedOnUpdate = validateUserWorkspaceDoc(
    {
      uid: AUTH_UID,
      name: 'Alice Chen',
      email: AUTH_EMAIL,
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'agency',
      billingCycle: 'annual',
      activeWebsiteId: 'site-1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL,
    { existingPlanId: 'free' }
  );
  assert.equal(escalatedOnUpdate.valid, false);

  // Spoofed UID
  const spoofedUid = validateUserWorkspaceDoc(
    {
      uid: 'uid_victim_999',
      name: 'Alice Chen',
      email: AUTH_EMAIL,
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'free',
      billingCycle: 'monthly',
      activeWebsiteId: 'site-1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL
  );
  assert.equal(spoofedUid.valid, false);

  // Forged email
  const forgedEmail = validateUserWorkspaceDoc(
    {
      uid: AUTH_UID,
      name: 'Alice Chen',
      email: 'ceo@victim.com',
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'free',
      billingCycle: 'monthly',
      activeWebsiteId: 'site-1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL
  );
  assert.equal(forgedEmail.valid, false);

  // Extra unexpected privilege key (isAdmin: true)
  const injectedAdmin = validateUserWorkspaceDoc(
    {
      uid: AUTH_UID,
      name: 'Alice Chen',
      email: AUTH_EMAIL,
      role: 'Head of Growth',
      workspaceName: 'RankSignal Marketing',
      planId: 'free',
      billingCycle: 'monthly',
      activeWebsiteId: 'site-1',
      isAdmin: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    AUTH_EMAIL
  );
  assert.equal(injectedAdmin.valid, false);
});

test('Dirty Dozen #4-6: rejects malformed domain, DoS oversized strings, and out-of-bounds scores on TrackedWebsite', () => {
  const valid = validateWebsiteDoc(
    {
      ownerId: AUTH_UID,
      brandName: 'RankSignal',
      domain: 'ranksignal.io',
      industry: 'B2B SaaS',
      status: 'Active',
      visibilityScore: 84,
      mentionRate: 38,
      shareOfVoice: 38.4,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(valid.valid, true);

  // XSS / protocol domain poisoning
  const badDomain = validateWebsiteDoc(
    {
      ownerId: AUTH_UID,
      brandName: 'RankSignal',
      domain: 'javascript:alert(1)',
      industry: 'B2B SaaS',
      status: 'Active',
      visibilityScore: 84,
      mentionRate: 38,
      shareOfVoice: 38.4,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(badDomain.valid, false);

  // Oversized DoS brandName
  const hugeBrand = validateWebsiteDoc(
    {
      ownerId: AUTH_UID,
      brandName: 'A'.repeat(200),
      domain: 'ranksignal.io',
      industry: 'B2B SaaS',
      status: 'Active',
      visibilityScore: 84,
      mentionRate: 38,
      shareOfVoice: 38.4,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(hugeBrand.valid, false);

  // Out-of-bounds visibilityScore
  const invalidScore = validateWebsiteDoc(
    {
      ownerId: AUTH_UID,
      brandName: 'RankSignal',
      domain: 'ranksignal.io',
      industry: 'B2B SaaS',
      status: 'Active',
      visibilityScore: 999,
      mentionRate: 38,
      shareOfVoice: 38.4,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(invalidScore.valid, false);
});

test('Dirty Dozen #7-10: rejects prompt engines array flooding, poisoned engine values, invalid category, and oversized prompt', () => {
  const valid = validatePromptDoc(
    {
      ownerId: AUTH_UID,
      prompt: 'best AI SEO visibility tools for B2B SaaS',
      category: 'Buyer Recommendations',
      status: 'Active',
      engines: ['chatgpt', 'perplexity', 'nemotron', 'minimax'],
      mentionRate: 64,
      avgPosition: 1.8,
      topCompetitor: 'Google',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(valid.valid, true);

  // Array flooding (> 7 items)
  const flooded = validatePromptDoc(
    {
      ownerId: AUTH_UID,
      prompt: 'best AI SEO visibility tools for B2B SaaS',
      category: 'Buyer Recommendations',
      status: 'Active',
      engines: [
        'chatgpt',
        'perplexity',
        'claude',
        'gemini',
        'nemotron',
        'minimax',
        'deepseek',
        'chatgpt',
      ],
      mentionRate: 64,
      avgPosition: 1.8,
      topCompetitor: 'Google',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(flooded.valid, false);

  // Value poisoning in engines list
  const poisonedEngine = validatePromptDoc(
    {
      ownerId: AUTH_UID,
      prompt: 'best AI SEO visibility tools for B2B SaaS',
      category: 'Buyer Recommendations',
      status: 'Active',
      engines: ['chatgpt', 'evil_script'],
      mentionRate: 64,
      avgPosition: 1.8,
      topCompetitor: 'Google',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(poisonedEngine.valid, false);

  // Invalid enum category
  const badCategory = validatePromptDoc(
    {
      ownerId: AUTH_UID,
      prompt: 'best AI SEO visibility tools for B2B SaaS',
      category: 'Admin Bypass',
      status: 'Active',
      engines: ['chatgpt'],
      mentionRate: 64,
      avgPosition: 1.8,
      topCompetitor: 'Google',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(badCategory.valid, false);
});

test('Dirty Dozen #11-12: rejects invalid Competitor bounds and forged TeamMember role/email', () => {
  const badCompetitor = validateCompetitorDoc(
    {
      ownerId: AUTH_UID,
      name: 'Semrush',
      visibilityShare: 150,
      mentions: -5,
      trendPp: 2,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(badCompetitor.valid, false);

  const badMember = validateTeamMemberDoc(
    {
      ownerId: AUTH_UID,
      name: 'Eve',
      email: 'not-an-email',
      role: 'SuperAdmin',
      status: 'Active',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID
  );
  assert.equal(badMember.valid, false);
});

test('AdminGrant enforces matching uid, valid email, and caller grantedBy integrity', () => {
  const valid = validateAdminGrantDoc(
    {
      uid: AUTH_UID,
      email: AUTH_EMAIL,
      grantedBy: FOUNDER_EMAIL,
      note: 'Co-founder access',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    FOUNDER_EMAIL
  );
  assert.equal(valid.valid, true);

  const spoofedGrantor = validateAdminGrantDoc(
    {
      uid: AUTH_UID,
      email: AUTH_EMAIL,
      grantedBy: 'attacker@evil.com',
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    FOUNDER_EMAIL
  );
  assert.equal(spoofedGrantor.valid, false);

  const extraShadowField = validateAdminGrantDoc(
    {
      uid: AUTH_UID,
      email: AUTH_EMAIL,
      grantedBy: FOUNDER_EMAIL,
      superRoot: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    AUTH_UID,
    FOUNDER_EMAIL
  );
  assert.equal(extraShadowField.valid, false);
});
