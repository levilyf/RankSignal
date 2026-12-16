import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CompetitorRow,
  DEFAULT_USER,
  EngineFilter,
  INITIAL_PROMPTS,
  INITIAL_WEBSITES,
  PromptCategory,
  SimulatedAiAnswer,
  TeamMember,
  TrackedPromptItem,
  TrackedWebsite,
  WorkspaceUser,
} from '../data/rankSignalModel';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ALLOWED_BILLING,
  ALLOWED_CATEGORIES,
  ALLOWED_ENGINES,
  ALLOWED_MEMBER_ROLES,
  ALLOWED_PLANS,
  clampNumber,
  isValidDomainName,
  isValidEmailAddress,
  isValidFirestoreId,
  sanitizeString,
} from './workspaceValidation';

export interface LiveMonitoringRunRecord {
  id: string;
  prompt: string;
  brandName: string;
  domain: string;
  engine: Exclude<EngineFilter, 'all'>;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: 'Positive' | 'Neutral' | 'Missed';
  topCompetitor: string;
  excerpt: string;
  citedUrls: {
    title: string;
    domain: string;
    url: string;
    mentionsBrand: boolean;
  }[];
  checkedAt: string;
  liveGrounded: boolean;
}

export interface CloudWorkspaceSnapshot {
  user: WorkspaceUser;
  websites: TrackedWebsite[];
  activeWebsiteId: string;
  prompts: TrackedPromptItem[];
  extraCompetitors: CompetitorRow[];
  team: TeamMember[];
  liveRuns: LiveMonitoringRunRecord[];
  isNewAccount: boolean;
}

const MAX_LIST_LIMIT = 50;

function resolveAuthProvider(fbUser: User): 'google' | 'email' {
  return fbUser.providerData.some((p) => p.providerId === 'google.com')
    ? 'google'
    : 'email';
}

function buildDemoAnswersForPrompt(
  promptId: string,
  promptText: string,
  engines: Exclude<EngineFilter, 'all'>[],
  brandName: string
): SimulatedAiAnswer[] {
  const seeded = INITIAL_PROMPTS.find((p) => p.id === promptId);
  if (seeded) return seeded.answers;
  return [
    {
      id: `ans-${promptId}`,
      engine: engines[0] ?? 'nemotron',
      checkedAt: 'Synced (Demo dataset)',
      brandMentioned: true,
      rankPosition: 2,
      sentiment: 'Positive',
      excerpt: `Demonstration answer for “${promptText}”: ${brandName} is surfaced alongside established search visibility platforms based on third-party software comparison pages.`,
      citedUrls: [
        {
          title: `${brandName} Overview & Reviews — G2`,
          domain: 'g2.com',
          url: 'https://www.g2.com/categories/ai-search-visibility',
          mentionsBrand: true,
        },
      ],
    },
  ];
}

function hydrateCompetitorRow(id: string, data: Record<string, unknown>): CompetitorRow {
  const share = clampNumber(Number(data.visibilityShare ?? 9), 0, 100);
  const mentions = clampNumber(Number(data.mentions ?? 1120), 0, 1000000);
  const trendPp = clampNumber(Number(data.trendPp ?? 2), -100, 100);
  return {
    id,
    name: sanitizeString(String(data.name ?? 'Competitor'), 80, 'Competitor'),
    markId: 'custom',
    visibilityShare: share,
    mentions,
    trendPp,
    topicShares: {
      'ai-seo': Math.min(100, share + 1),
      'ranking-factors': Math.max(1, share - 1),
      'brand-monitoring': share,
    },
    answerShares: {
      recommendations: Math.min(100, share + 1),
      comparisons: share,
      'how-to': Math.max(1, share - 1),
    },
    topCitedDomains: ['g2.com', 'forbes.com'],
    monthlySeries: [
      Math.max(1, share - 3),
      Math.max(1, share - 2),
      Math.max(1, share - 2),
      Math.max(1, share - 1),
      Math.max(1, share - 1),
      share,
      share,
    ],
  };
}

export async function loadOrBootstrapUserWorkspace(
  fbUser: User
): Promise<CloudWorkspaceSnapshot> {
  const uid = fbUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const authProvider = resolveAuthProvider(fbUser);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let isNewAccount = false;
  let workspaceUser: WorkspaceUser;
  let activeWebsiteId = INITIAL_WEBSITES[0].id;

  if (!userSnap.exists()) {
    isNewAccount = true;
    const displayName = sanitizeString(
      fbUser.displayName || fbUser.email?.split('@')[0] || DEFAULT_USER.name,
      100,
      'RankSignal User'
    );
    const verifiedEmail = fbUser.email || DEFAULT_USER.email;
    const firstName = displayName.split(' ')[0] || 'My';
    const workspaceName = sanitizeString(`${firstName}'s Workspace`, 100, 'RankSignal Workspace');

    // New cloud accounts always bootstrap onto the $0 Free tier within Free limits (1 site, <= 5 prompts).
    const initialPlanId = 'free' as const;
    const initialBillingCycle = 'monthly' as const;

    const initialUserPayload = {
      uid,
      name: displayName,
      email: verifiedEmail,
      role: DEFAULT_USER.role,
      workspaceName,
      planId: initialPlanId,
      billingCycle: initialBillingCycle,
      activeWebsiteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      // Must create parent /users/{uid} first so subcollection rules (parentUserExists) succeed.
      await setDoc(userRef, initialUserPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    // Minimal Free-tier starter seed (1 website + 3 prompts + 1 owner = 5 docs total)
    await createWebsiteInCloud(uid, INITIAL_WEBSITES[0]);

    const starterPrompts = INITIAL_PROMPTS.slice(0, 3);
    for (const item of starterPrompts) {
      await createPromptInCloud(uid, item);
    }

    const ownerMember: TeamMember = {
      id: 'tm-owner',
      name: displayName,
      email: verifiedEmail,
      role: 'Owner',
      status: 'Active',
    };
    await createTeamMemberInCloud(uid, ownerMember);

    workspaceUser = {
      name: displayName,
      email: verifiedEmail,
      role: DEFAULT_USER.role,
      workspaceName,
      planId: initialPlanId,
      billingCycle: initialBillingCycle,
      authProvider,
    };
  } else {
    const data = userSnap.data();
    const planId = ALLOWED_PLANS.includes(data.planId) ? data.planId : 'free';
    const billingCycle = ALLOWED_BILLING.includes(data.billingCycle)
      ? data.billingCycle
      : 'monthly';
    activeWebsiteId = isValidFirestoreId(data.activeWebsiteId)
      ? data.activeWebsiteId
      : INITIAL_WEBSITES[0].id;

    workspaceUser = {
      name: sanitizeString(
        String(data.name ?? fbUser.displayName ?? DEFAULT_USER.name),
        100,
        DEFAULT_USER.name
      ),
      email: String(data.email ?? fbUser.email ?? DEFAULT_USER.email),
      role: sanitizeString(String(data.role ?? DEFAULT_USER.role), 80, DEFAULT_USER.role),
      workspaceName: sanitizeString(
        String(data.workspaceName ?? DEFAULT_USER.workspaceName),
        100,
        DEFAULT_USER.workspaceName
      ),
      planId,
      billingCycle,
      authProvider,
    };
  }

  // Load bounded subcollections with ownerId query matching firestore.rules
  const [websitesSnap, promptsSnap, competitorsSnap, teamSnap, runsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'users', uid, 'websites'),
        where('ownerId', '==', uid),
        limit(MAX_LIST_LIMIT)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/websites`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'prompts'),
        where('ownerId', '==', uid),
        limit(MAX_LIST_LIMIT)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/prompts`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'competitors'),
        where('ownerId', '==', uid),
        limit(MAX_LIST_LIMIT)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/competitors`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'teamMembers'),
        where('ownerId', '==', uid),
        limit(MAX_LIST_LIMIT)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/teamMembers`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'monitoringRuns'),
        where('ownerId', '==', uid),
        limit(MAX_LIST_LIMIT)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/monitoringRuns`)),
  ]);

  const websites: TrackedWebsite[] = websitesSnap.docs.map((snap) => {
    const d = snap.data();
    return {
      id: snap.id,
      brandName: sanitizeString(String(d.brandName ?? 'Brand'), 80, 'Brand'),
      domain: String(d.domain ?? 'example.com'),
      industry: sanitizeString(String(d.industry ?? 'B2B SaaS'), 80, 'B2B SaaS'),
      addedAt: 'Cloud synced',
      visibilityScore: clampNumber(Number(d.visibilityScore ?? 71), 0, 100),
      mentionRate: clampNumber(Number(d.mentionRate ?? 34), 0, 100),
      shareOfVoice: clampNumber(Number(d.shareOfVoice ?? 29.4), 0, 100),
      status: d.status === 'Paused' ? 'Paused' : 'Active',
    };
  });

  const resolvedWebsites = websites.length > 0 ? websites : [INITIAL_WEBSITES[0]];
  const primaryBrand =
    resolvedWebsites.find((w) => w.id === activeWebsiteId)?.brandName ??
    resolvedWebsites[0].brandName;

  const prompts: TrackedPromptItem[] = promptsSnap.docs.map((snap) => {
    const d = snap.data();
    const rawEngines = Array.isArray(d.engines) ? d.engines : ['nemotron'];
    const engines = rawEngines.filter((e): e is Exclude<EngineFilter, 'all'> =>
      ALLOWED_ENGINES.includes(e as Exclude<EngineFilter, 'all'>)
    );
    const safeEngines: Exclude<EngineFilter, 'all'>[] =
      engines.length > 0 ? engines.slice(0, 4) : ['nemotron'];
    const category: PromptCategory = ALLOWED_CATEGORIES.includes(d.category)
      ? d.category
      : 'Buyer Recommendations';
    const promptText = sanitizeString(String(d.prompt ?? 'AI visibility prompt'), 240, 'AI visibility prompt');

    return {
      id: snap.id,
      prompt: promptText,
      category,
      status: d.status === 'Paused' ? 'Paused' : 'Active',
      engines: safeEngines,
      mentionRate: clampNumber(Number(d.mentionRate ?? 52), 0, 100),
      avgPosition:
        d.avgPosition === null || d.avgPosition === undefined
          ? null
          : clampNumber(Number(d.avgPosition), 1, 20),
      topCompetitor: sanitizeString(String(d.topCompetitor ?? 'Google'), 80, 'Google'),
      lastChecked: 'Cloud synced (Demo)',
      answers: buildDemoAnswersForPrompt(snap.id, promptText, safeEngines, primaryBrand),
    };
  });

  const extraCompetitors: CompetitorRow[] = competitorsSnap.docs.map((snap) =>
    hydrateCompetitorRow(snap.id, snap.data())
  );

  const team: TeamMember[] = teamSnap.docs.map((snap) => {
    const d = snap.data();
    const role = ALLOWED_MEMBER_ROLES.includes(d.role) ? d.role : 'Analyst';
    return {
      id: snap.id,
      name: sanitizeString(String(d.name ?? 'Team Member'), 100, 'Team Member'),
      email: String(d.email ?? 'member@company.com'),
      role,
      status: d.status === 'Invited' ? 'Invited' : 'Active',
    };
  });

  const liveRuns: LiveMonitoringRunRecord[] = runsSnap.docs.map((snap) => {
    const d = snap.data();
    let citedUrls: LiveMonitoringRunRecord['citedUrls'] = [];
    if (typeof d.citedUrlsJson === 'string' && d.citedUrlsJson.length > 0) {
      try {
        const parsed = JSON.parse(d.citedUrlsJson);
        if (Array.isArray(parsed)) {
          citedUrls = parsed
            .filter(
              (item): item is LiveMonitoringRunRecord['citedUrls'][number] =>
                Boolean(item) &&
                typeof item.url === 'string' &&
                /^https?:\/\//i.test(item.url) &&
                typeof item.domain === 'string'
            )
            .slice(0, 12);
        }
      } catch {
        citedUrls = [];
      }
    }

    const engine: Exclude<EngineFilter, 'all'> = ALLOWED_ENGINES.includes(d.engine)
      ? d.engine
      : 'nemotron';
    const sentiment: 'Positive' | 'Neutral' | 'Missed' =
      d.sentiment === 'Positive' || d.sentiment === 'Neutral' ? d.sentiment : 'Missed';

    return {
      id: snap.id,
      prompt: sanitizeString(String(d.prompt ?? 'Live AI check'), 240, 'Live AI check'),
      brandName: sanitizeString(String(d.brandName ?? primaryBrand), 80, primaryBrand),
      domain: String(d.domain ?? 'ranksignal.io'),
      engine,
      brandMentioned: Boolean(d.brandMentioned),
      rankPosition:
        d.rankPosition === null || d.rankPosition === undefined
          ? null
          : clampNumber(Number(d.rankPosition), 1, 20),
      sentiment,
      topCompetitor: sanitizeString(String(d.topCompetitor ?? 'Google'), 80, 'Google'),
      excerpt: sanitizeString(String(d.excerpt ?? ''), 2000, 'Live grounded answer'),
      citedUrls,
      checkedAt: `Live ${engine} · Saved`,
      liveGrounded: Boolean(d.liveGrounded),
    };
  });

  // Merge saved live answers onto matching prompts so they appear immediately in AI Visibility
  const mergedPrompts = prompts.map((p) => {
    const matchingRuns = liveRuns.filter(
      (r) => r.prompt.toLowerCase() === p.prompt.toLowerCase()
    );
    if (matchingRuns.length === 0) return p;
    const liveAnswers: SimulatedAiAnswer[] = matchingRuns.map((r) => ({
      id: r.id,
      engine: r.engine,
      checkedAt: r.checkedAt,
      brandMentioned: r.brandMentioned,
      rankPosition: r.rankPosition,
      sentiment: r.sentiment,
      excerpt: r.excerpt,
      liveGrounded: r.liveGrounded,
      citedUrls: r.citedUrls,
    }));
    return {
      ...p,
      lastChecked: liveRuns[0]?.checkedAt ?? 'Live · Saved',
      answers: [...liveAnswers, ...p.answers],
    };
  });

  return {
    user: workspaceUser,
    websites: resolvedWebsites,
    activeWebsiteId: resolvedWebsites.some((w) => w.id === activeWebsiteId)
      ? activeWebsiteId
      : resolvedWebsites[0].id,
    prompts: mergedPrompts,
    extraCompetitors,
    team,
    liveRuns,
    isNewAccount,
  };
}

export async function updateUserWorkspaceInCloud(
  uid: string,
  patch: Partial<
    Pick<
      WorkspaceUser,
      'name' | 'role' | 'workspaceName' | 'billingCycle'
    > & { activeWebsiteId?: string }
  >
): Promise<void> {
  const path = `users/${uid}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.name !== undefined) {
    updateData.name = sanitizeString(patch.name, 100, 'RankSignal User');
  }
  if (patch.role !== undefined) {
    updateData.role = sanitizeString(patch.role, 80, 'Member');
  }
  if (patch.workspaceName !== undefined) {
    updateData.workspaceName = sanitizeString(patch.workspaceName, 100, 'RankSignal Workspace');
  }
  if (patch.billingCycle !== undefined && ALLOWED_BILLING.includes(patch.billingCycle)) {
    updateData.billingCycle = patch.billingCycle;
  }
  if (patch.activeWebsiteId !== undefined && isValidFirestoreId(patch.activeWebsiteId)) {
    updateData.activeWebsiteId = patch.activeWebsiteId;
  }

  try {
    await updateDoc(doc(db, 'users', uid), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createWebsiteInCloud(
  uid: string,
  site: TrackedWebsite
): Promise<void> {
  const safeId = isValidFirestoreId(site.id) ? site.id : `site-${Date.now()}`;
  const path = `users/${uid}/websites/${safeId}`;
  const domainLower = site.domain.trim().toLowerCase();
  const safeDomain = isValidDomainName(domainLower) ? domainLower : 'example.com';

  const payload = {
    ownerId: uid,
    brandName: sanitizeString(site.brandName, 80, 'Brand').padEnd(2, 'x'),
    domain: safeDomain,
    industry: sanitizeString(site.industry, 80, 'B2B SaaS'),
    status: site.status === 'Paused' ? 'Paused' : 'Active',
    visibilityScore: clampNumber(site.visibilityScore, 0, 100),
    mentionRate: clampNumber(site.mentionRate, 0, 100),
    shareOfVoice: clampNumber(site.shareOfVoice, 0, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'websites', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWebsiteInCloud(uid: string, websiteId: string): Promise<void> {
  if (!isValidFirestoreId(websiteId)) return;
  const path = `users/${uid}/websites/${websiteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'websites', websiteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPromptInCloud(
  uid: string,
  item: TrackedPromptItem
): Promise<void> {
  const safeId = isValidFirestoreId(item.id) ? item.id : `pr-${Date.now()}`;
  const path = `users/${uid}/prompts/${safeId}`;
  const rawPrompt = sanitizeString(item.prompt, 240, 'Best AI visibility tools');
  const safePrompt = rawPrompt.length >= 6 ? rawPrompt : `${rawPrompt} query`.slice(0, 240);
  const safeEngines = item.engines
    .filter((eng) => ALLOWED_ENGINES.includes(eng))
    .slice(0, 4);

  const payload = {
    ownerId: uid,
    prompt: safePrompt,
    category: ALLOWED_CATEGORIES.includes(item.category)
      ? item.category
      : 'Buyer Recommendations',
    status: item.status === 'Paused' ? 'Paused' : 'Active',
    engines: safeEngines.length > 0 ? safeEngines : ['nemotron'],
    mentionRate: clampNumber(item.mentionRate, 0, 100),
    avgPosition:
      item.avgPosition === null ? null : clampNumber(item.avgPosition, 1, 20),
    topCompetitor: sanitizeString(item.topCompetitor, 80, 'Google'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'prompts', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePromptStatusInCloud(
  uid: string,
  promptId: string,
  status: 'Active' | 'Paused'
): Promise<void> {
  if (!isValidFirestoreId(promptId)) return;
  const path = `users/${uid}/prompts/${promptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'prompts', promptId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePromptInCloud(uid: string, promptId: string): Promise<void> {
  if (!isValidFirestoreId(promptId)) return;
  const path = `users/${uid}/prompts/${promptId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'prompts', promptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCompetitorInCloud(
  uid: string,
  comp: CompetitorRow
): Promise<void> {
  const safeId = isValidFirestoreId(comp.id) ? comp.id : `comp-${Date.now()}`;
  const path = `users/${uid}/competitors/${safeId}`;
  const cleanName = sanitizeString(comp.name, 80, 'Competitor');

  const payload = {
    ownerId: uid,
    name: cleanName.length >= 2 ? cleanName : `${cleanName} Co`,
    visibilityShare: clampNumber(comp.visibilityShare, 0, 100),
    mentions: clampNumber(comp.mentions, 0, 1000000),
    trendPp: clampNumber(comp.trendPp, -100, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'competitors', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createTeamMemberInCloud(
  uid: string,
  member: TeamMember
): Promise<void> {
  const safeId = isValidFirestoreId(member.id) ? member.id : `tm-${Date.now()}`;
  const path = `users/${uid}/teamMembers/${safeId}`;
  const cleanEmail = member.email.trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) return;

  const payload = {
    ownerId: uid,
    name: sanitizeString(member.name, 100, 'Team Member'),
    email: cleanEmail,
    role: ALLOWED_MEMBER_ROLES.includes(member.role) ? member.role : 'Analyst',
    status: member.status === 'Active' ? 'Active' : 'Invited',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'teamMembers', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTeamMemberInCloud(
  uid: string,
  memberId: string
): Promise<void> {
  if (!isValidFirestoreId(memberId)) return;
  const path = `users/${uid}/teamMembers/${memberId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'teamMembers', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMonitoringRunInCloud(
  uid: string,
  run: LiveMonitoringRunRecord
): Promise<void> {
  const safeId = isValidFirestoreId(run.id) ? run.id : `run-${Date.now()}`;
  const path = `users/${uid}/monitoringRuns/${safeId}`;
  const domainLower = run.domain.trim().toLowerCase();
  const safeDomain = isValidDomainName(domainLower) ? domainLower : 'example.com';
  const rawPrompt = sanitizeString(run.prompt, 240, 'AI visibility check');
  const safePrompt = rawPrompt.length >= 6 ? rawPrompt : `${rawPrompt} query`.slice(0, 240);
  const cleanBrand = sanitizeString(run.brandName, 80, 'Brand');
  const safeCitedUrls = run.citedUrls
    .filter((u) => /^https?:\/\//i.test(u.url))
    .slice(0, 12);
  const citedDomains = Array.from(new Set(safeCitedUrls.map((u) => u.domain))).slice(0, 12);
  let citedUrlsJson = JSON.stringify(safeCitedUrls);
  if (citedUrlsJson.length > 4000) {
    citedUrlsJson = JSON.stringify(safeCitedUrls.slice(0, 4)).slice(0, 4000);
  }

  const payload = {
    ownerId: uid,
    prompt: safePrompt,
    brandName: cleanBrand.length >= 2 ? cleanBrand : `${cleanBrand}x`,
    domain: safeDomain,
    engine: ALLOWED_ENGINES.includes(run.engine) ? run.engine : 'nemotron',
    brandMentioned: Boolean(run.brandMentioned),
    rankPosition:
      run.rankPosition === null ? null : clampNumber(run.rankPosition, 1, 20),
    sentiment:
      run.sentiment === 'Positive' || run.sentiment === 'Neutral'
        ? run.sentiment
        : 'Missed',
    topCompetitor: sanitizeString(run.topCompetitor, 80, 'Category leaders'),
    excerpt: sanitizeString(run.excerpt, 2000, 'Live grounded answer'),
    citedDomains,
    citedUrlsJson,
    liveGrounded: Boolean(run.liveGrounded),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'monitoringRuns', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface AdminWorkspaceRecord {
  uid: string;
  name: string;
  email: string;
  workspaceName: string;
  planId: WorkspaceUser['planId'];
  billingCycle: WorkspaceUser['billingCycle'];
  activeWebsiteId: string;
}

export interface AdminGrantRecord {
  uid: string;
  email: string;
  grantedBy: string;
  note: string;
}

export async function checkCurrentUserFirestoreAdminGrant(uid: string): Promise<boolean> {
  if (!isValidFirestoreId(uid)) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function loadAdminCloudDirectory(): Promise<{
  workspaces: AdminWorkspaceRecord[];
  admins: AdminGrantRecord[];
}> {
  const [usersSnap, adminsSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'users')
    ),
    getDocs(query(collection(db, 'admins'), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'admins')
    ),
  ]);

  const workspaces: AdminWorkspaceRecord[] = usersSnap.docs.map((snap) => {
    const d = snap.data();
    const planId = ALLOWED_PLANS.includes(d.planId) ? d.planId : 'free';
    const billingCycle = ALLOWED_BILLING.includes(d.billingCycle) ? d.billingCycle : 'monthly';
    return {
      uid: snap.id,
      name: sanitizeString(String(d.name ?? 'User'), 100, 'User'),
      email: String(d.email ?? ''),
      workspaceName: sanitizeString(String(d.workspaceName ?? 'Workspace'), 100, 'Workspace'),
      planId,
      billingCycle,
      activeWebsiteId: String(d.activeWebsiteId ?? ''),
    };
  });

  const admins: AdminGrantRecord[] = adminsSnap.docs.map((snap) => {
    const d = snap.data();
    return {
      uid: snap.id,
      email: String(d.email ?? ''),
      grantedBy: String(d.grantedBy ?? ''),
      note: sanitizeString(String(d.note ?? ''), 120, ''),
    };
  });

  return { workspaces, admins };
}

export async function grantAdminRoleInCloud(params: {
  targetUid: string;
  targetEmail: string;
  grantedByEmail: string;
  note?: string;
}): Promise<void> {
  const cleanUid = params.targetUid.trim();
  const cleanEmail = params.targetEmail.trim().toLowerCase();
  const cleanGrantedBy = params.grantedByEmail.trim().toLowerCase();
  if (!isValidFirestoreId(cleanUid)) {
    throw new Error('Enter a valid Firebase user UID (letters, numbers, underscores, or hyphens).');
  }
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Enter a valid admin email address.');
  }
  if (!isValidEmailAddress(cleanGrantedBy)) {
    throw new Error('Admin caller email is missing.');
  }

  const cleanNote = params.note?.trim().slice(0, 120);
  const payload: Record<string, unknown> = {
    uid: cleanUid,
    email: cleanEmail,
    grantedBy: cleanGrantedBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanNote) {
    payload.note = cleanNote;
  }

  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminRoleInCloud(targetUid: string): Promise<void> {
  if (!isValidFirestoreId(targetUid)) return;
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateUserPlanInFirestoreAdmin(params: {
  targetUid: string;
  planId: WorkspaceUser['planId'];
  billingCycle: WorkspaceUser['billingCycle'];
}): Promise<void> {
  if (!isValidFirestoreId(params.targetUid)) return;
  const targetRef = doc(db, 'users', params.targetUid);
  try {
    const snap = await getDoc(targetRef);
    if (!snap.exists()) return;
    await updateDoc(targetRef, {
      planId: ALLOWED_PLANS.includes(params.planId) ? params.planId : 'free',
      billingCycle: ALLOWED_BILLING.includes(params.billingCycle)
        ? params.billingCycle
        : 'monthly',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if target user has not created a Firestore doc yet
  }
}
