import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import {
  AppSection,
  AuthRoute,
  CompetitorRow,
  DEFAULT_USER,
  EngineFilter,
  INITIAL_PROMPTS,
  INITIAL_TEAM_MEMBERS,
  INITIAL_WEBSITES,
  LiveAiEngineId,
  PRICING_PLANS,
  PromptCategory,
  SimulatedAiAnswer,
  TeamMember,
  TrackedPromptItem,
  TrackedWebsite,
  WorkspaceUser,
} from './data/rankSignalModel';
import { LiveAuditResponse, runLiveVisibilityCheck } from './lib/apiClient';
import { auth, googleProvider, signOutSafely } from './lib/firebase';
import {
  createCompetitorInCloud,
  createMonitoringRunInCloud,
  createPromptInCloud,
  createTeamMemberInCloud,
  createWebsiteInCloud,
  deletePromptInCloud,
  deleteTeamMemberInCloud,
  deleteWebsiteInCloud,
  LiveMonitoringRunRecord,
  loadOrBootstrapUserWorkspace,
  updatePromptStatusInCloud,
  updateUserWorkspaceInCloud,
} from './lib/workspaceRepository';
import { MarketingHeader } from './components/MarketingHeader';
import { HomeView } from './components/HomeView';
import { SiteFooter } from './components/SiteFooter';
import { FreeAuditModal } from './components/FreeAuditModal';
import { AuthView } from './components/AuthView';
import { AppShell } from './components/AppShell';
import { OverviewView } from './components/OverviewView';
import { VisibilityView } from './components/VisibilityView';
import { PromptsView } from './components/PromptsView';
import { CompetitorsView } from './components/CompetitorsView';
import { SourcesView } from './components/SourcesView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

type RootMode = 'marketing' | 'auth' | 'app';

interface ParsedRoute {
  mode: RootMode;
  authRoute: AuthRoute;
  section: AppSection;
}

const STORAGE_KEY = 'ranksignal_demo_workspace_v2';

function parseRouteFromLocation(): ParsedRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();

  if (hash === 'login') {
    return { mode: 'auth', authRoute: 'login', section: 'overview' };
  }
  if (hash === 'signup') {
    return { mode: 'auth', authRoute: 'signup', section: 'overview' };
  }
  if (hash === 'forgot-password') {
    return { mode: 'auth', authRoute: 'forgot-password', section: 'overview' };
  }
  if (hash === 'onboarding') {
    return { mode: 'auth', authRoute: 'onboarding', section: 'overview' };
  }

  if (hash === 'app/visibility' || hash === 'visibility') {
    return { mode: 'app', authRoute: 'login', section: 'visibility' };
  }
  if (hash === 'app/prompts' || hash === 'prompts') {
    return { mode: 'app', authRoute: 'login', section: 'prompts' };
  }
  if (hash === 'app/competitors' || hash === 'competitors') {
    return { mode: 'app', authRoute: 'login', section: 'competitors' };
  }
  if (hash === 'app/citations' || hash === 'app/sources' || hash === 'sources') {
    return { mode: 'app', authRoute: 'login', section: 'citations' };
  }
  if (hash === 'app/reports' || hash === 'reports') {
    return { mode: 'app', authRoute: 'login', section: 'reports' };
  }
  if (hash === 'app/settings' || hash === 'settings') {
    return { mode: 'app', authRoute: 'login', section: 'settings' };
  }
  if (
    hash === 'app' ||
    hash === 'app/overview' ||
    hash === 'app/dashboard' ||
    hash === 'dashboard'
  ) {
    return { mode: 'app', authRoute: 'login', section: 'overview' };
  }

  return { mode: 'marketing', authRoute: 'login', section: 'overview' };
}

interface StoredWorkspaceState {
  user: WorkspaceUser;
  websites: TrackedWebsite[];
  activeWebsiteId: string;
  prompts: TrackedPromptItem[];
  extraCompetitors: CompetitorRow[];
  team: TeamMember[];
}

function loadStoredWorkspace(): StoredWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredWorkspaceState>;
      if (parsed.websites && parsed.websites.length > 0 && parsed.user) {
        return {
          user: parsed.user,
          websites: parsed.websites,
          activeWebsiteId: parsed.activeWebsiteId ?? parsed.websites[0].id,
          prompts: parsed.prompts ?? INITIAL_PROMPTS,
          extraCompetitors: parsed.extraCompetitors ?? [],
          team: parsed.team ?? INITIAL_TEAM_MEMBERS,
        };
      }
    }
  } catch {
    // Ignore storage read issues in restricted iframes
  }
  return {
    user: DEFAULT_USER,
    websites: INITIAL_WEBSITES,
    activeWebsiteId: INITIAL_WEBSITES[0].id,
    prompts: INITIAL_PROMPTS,
    extraCompetitors: [],
    team: INITIAL_TEAM_MEMBERS,
  };
}

export default function App() {
  const initialRoute = parseRouteFromLocation();
  const initialStore = loadStoredWorkspace();

  const [mode, setMode] = useState<RootMode>(initialRoute.mode);
  const [authRoute, setAuthRoute] = useState<AuthRoute>(initialRoute.authRoute);
  const [appSection, setAppSection] = useState<AppSection>(initialRoute.section);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);

  const pendingSignupFlowRef = useRef(false);
  const currentModeRef = useRef<RootMode>(mode);
  currentModeRef.current = mode;

  const [user, setUser] = useState<WorkspaceUser>(initialStore.user);
  const [websites, setWebsites] = useState<TrackedWebsite[]>(initialStore.websites);
  const [activeWebsiteId, setActiveWebsiteId] = useState<string>(
    initialStore.activeWebsiteId
  );
  const [prompts, setPrompts] = useState<TrackedPromptItem[]>(initialStore.prompts);
  const [extraCompetitors, setExtraCompetitors] = useState<CompetitorRow[]>(
    initialStore.extraCompetitors
  );
  const [team, setTeam] = useState<TeamMember[]>(initialStore.team);
  const [liveRuns, setLiveRuns] = useState<LiveMonitoringRunRecord[]>([]);

  const [selectedSourceId, setSelectedSourceId] = useState<string>('g2');
  const [openCreatePromptFlag, setOpenCreatePromptFlag] = useState(false);

  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditContextNote, setAuditContextNote] = useState<string | undefined>(undefined);

  if (fatalCloudError) {
    throw fatalCloudError;
  }

  const activeWebsite =
    websites.find((w) => w.id === activeWebsiteId) ?? websites[0] ?? INITIAL_WEBSITES[0];
  const activePlan =
    PRICING_PLANS.find((p) => p.id === user.planId) ?? PRICING_PLANS[0];

  const enterApp = (section: AppSection = 'overview', sourceId?: string) => {
    setMode('app');
    setAppSection(section);
    if (sourceId) setSelectedSourceId(sourceId);
    window.history.pushState(null, '', `#/app/${section}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuth = (route: AuthRoute) => {
    setAuthError('');
    setMode('auth');
    setAuthRoute(route);
    window.history.pushState(null, '', `#/${route}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnToMarketing = () => {
    setMode('marketing');
    window.history.pushState(null, '', '#top');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Subscribe to Firebase Auth state and hydrate Firestore workspace when signed in
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      if (!fbUser) {
        setFirebaseUser(null);
        setCloudSyncing(false);
        return;
      }

      setFirebaseUser(fbUser);
      setCloudSyncing(true);
      try {
        const snapshot = await loadOrBootstrapUserWorkspace(fbUser);
        if (!active) return;
        setUser(snapshot.user);
        setWebsites(snapshot.websites);
        setActiveWebsiteId(snapshot.activeWebsiteId);
        setPrompts(snapshot.prompts);
        setExtraCompetitors(snapshot.extraCompetitors);
        setTeam(snapshot.team);
        setLiveRuns(snapshot.liveRuns);

        if (currentModeRef.current === 'auth') {
          if (snapshot.isNewAccount || pendingSignupFlowRef.current) {
            pendingSignupFlowRef.current = false;
            setAuthRoute('onboarding');
            window.history.pushState(null, '', '#/onboarding');
          } else {
            setMode('app');
            setAppSection('overview');
            window.history.pushState(null, '', '#/app/overview');
          }
        }
      } catch (err) {
        if (!active) return;
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (active) {
          setCloudSyncing(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Persist local demo workspace customizations when not signed in to Firebase
  useEffect(() => {
    if (firebaseUser) return;
    try {
      const payload: StoredWorkspaceState = {
        user,
        websites,
        activeWebsiteId,
        prompts,
        extraCompetitors,
        team,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [firebaseUser, user, websites, activeWebsiteId, prompts, extraCompetitors, team]);

  // Sync browser back/forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const next = parseRouteFromLocation();
      setMode(next.mode);
      if (next.mode === 'auth') {
        setAuthRoute(next.authRoute);
      } else if (next.mode === 'app') {
        setAppSection(next.section);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const runCloudMutation = (task: () => Promise<void>) => {
    if (!firebaseUser) return;
    setCloudSyncing(true);
    task()
      .catch((err) => {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        setCloudSyncing(false);
      });
  };

  const handleGoogleSignIn = async (isSignup: boolean) => {
    setAuthError('');
    setGoogleLoading(true);
    pendingSignupFlowRef.current = isSignup;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      pendingSignupFlowRef.current = false;
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in popup was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup blocked by your browser. Allow popups to sign in with Google.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This preview domain is not yet authorized in Firebase Auth. Use Demo Workspace or add this domain in Firebase Console.'
        );
      } else {
        setAuthError('Unable to sign in with Google right now. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser || auth.currentUser) {
      await signOutSafely();
      setFirebaseUser(null);
      setLiveRuns([]);
      const localStore = loadStoredWorkspace();
      setUser(localStore.user);
      setWebsites(localStore.websites);
      setActiveWebsiteId(localStore.activeWebsiteId);
      setPrompts(localStore.prompts);
      setExtraCompetitors(localStore.extraCompetitors);
      setTeam(localStore.team);
    }
    openAuth('login');
  };

  const handleOpenAudit = (contextNote?: string) => {
    setAuditContextNote(contextNote);
    setAuditModalOpen(true);
  };

  const handleSelectWebsite = (nextId: string) => {
    setActiveWebsiteId(nextId);
    if (firebaseUser) {
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(firebaseUser.uid, { activeWebsiteId: nextId })
      );
    }
  };

  const handleUpdateUser = (patch: Partial<WorkspaceUser>) => {
    setUser((prev) => ({ ...prev, ...patch }));
    if (firebaseUser) {
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(firebaseUser.uid, {
          name: patch.name,
          role: patch.role,
          workspaceName: patch.workspaceName,
          planId: patch.planId,
          billingCycle: patch.billingCycle,
        })
      );
    }
  };

  const handleAddWebsite = (
    brandName: string,
    domain: string,
    industry: string,
    metricsOverride?: { visibilityScore: number; mentionRate: number; shareOfVoice: number }
  ) => {
    const id = `site-${Date.now()}`;
    const nextSite: TrackedWebsite = {
      id,
      brandName,
      domain,
      industry,
      addedAt: firebaseUser ? 'Cloud synced' : 'Live audit',
      visibilityScore: metricsOverride?.visibilityScore ?? 71,
      mentionRate: metricsOverride?.mentionRate ?? 34,
      shareOfVoice: metricsOverride?.shareOfVoice ?? 29.4,
      status: 'Active',
    };
    setWebsites((prev) => [nextSite, ...prev]);
    setActiveWebsiteId(id);

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(async () => {
        await createWebsiteInCloud(uid, nextSite);
        await updateUserWorkspaceInCloud(uid, { activeWebsiteId: id });
      });
    }
  };

  const handleRunLiveCheck = async (
    promptText: string,
    promptId?: string,
    engine?: LiveAiEngineId
  ): Promise<{ promptText: string; answer: SimulatedAiAnswer }> => {
    if (user.planId === 'free' && liveRuns.length >= activePlan.monthlyAnswers) {
      throw new Error(
        `You reached the ${activePlan.monthlyAnswers} monthly live check cap on the Free plan. Upgrade in Settings → Billing for automated weekly monitoring.`
      );
    }

    const result = await runLiveVisibilityCheck({
      prompt: promptText,
      brandName: activeWebsite.brandName,
      domain: activeWebsite.domain,
      competitors: extraCompetitors.map((c) => c.name),
      engine,
    });

    const liveAnswer: SimulatedAiAnswer = {
      id: result.id,
      engine: result.engine,
      checkedAt: 'Live · Just now',
      brandMentioned: result.brandMentioned,
      rankPosition: result.rankPosition,
      sentiment: result.sentiment,
      excerpt: result.fullAnswer || result.excerpt,
      liveGrounded: true,
      citedUrls: result.citedUrls,
    };

    const runRecord: LiveMonitoringRunRecord = {
      id: result.id,
      prompt: result.prompt,
      brandName: result.brandName,
      domain: result.domain,
      engine: result.engine,
      brandMentioned: result.brandMentioned,
      rankPosition: result.rankPosition,
      sentiment: result.sentiment,
      topCompetitor: result.topCompetitor,
      excerpt: result.excerpt,
      citedUrls: result.citedUrls,
      checkedAt: 'Just now',
      liveGrounded: true,
    };

    setLiveRuns((prev) => [runRecord, ...prev]);

    setPrompts((prev) => {
      const existing = prev.find(
        (p) =>
          (promptId && p.id === promptId) ||
          p.prompt.toLowerCase() === promptText.trim().toLowerCase()
      );
      if (existing) {
        return prev.map((p) =>
          p.id === existing.id
            ? {
                ...p,
                lastChecked: 'Live Gemini · Just now',
                avgPosition: result.rankPosition ?? p.avgPosition,
                topCompetitor: result.topCompetitor || p.topCompetitor,
                answers: [liveAnswer, ...p.answers],
              }
            : p
        );
      }

      const newPrompt: TrackedPromptItem = {
        id: `pr-${Date.now()}`,
        prompt: promptText.trim(),
        category: 'Buyer Recommendations',
        status: 'Active',
        engines: ['gemini'],
        mentionRate: result.brandMentioned ? 100 : 0,
        avgPosition: result.rankPosition,
        topCompetitor: result.topCompetitor,
        lastChecked: 'Live Gemini · Just now',
        answers: [liveAnswer],
      };

      if (firebaseUser) {
        const uid = firebaseUser.uid;
        runCloudMutation(() => createPromptInCloud(uid, newPrompt));
      }

      return [newPrompt, ...prev];
    });

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => createMonitoringRunInCloud(uid, runRecord));
    }

    return { promptText: result.prompt, answer: liveAnswer };
  };

  const handleAuditCompleted = (
    nextBrand: string,
    nextDomain: string,
    liveResult?: LiveAuditResponse
  ) => {
    handleAddWebsite(
      nextBrand,
      nextDomain,
      'B2B SaaS',
      liveResult
        ? {
            visibilityScore: liveResult.visibilityScore,
            mentionRate: liveResult.mentionRate,
            shareOfVoice: liveResult.shareOfVoice,
          }
        : undefined
    );

    if (liveResult) {
      const runRecord: LiveMonitoringRunRecord = {
        id: `audit-${Date.now()}`,
        prompt: liveResult.auditPrompt,
        brandName: liveResult.brandName,
        domain: liveResult.domain,
        engine: 'gemini',
        brandMentioned: liveResult.brandMentioned,
        rankPosition: liveResult.rankPosition,
        sentiment: liveResult.sentiment,
        topCompetitor: liveResult.topCompetitor,
        excerpt: liveResult.excerpt,
        citedUrls: liveResult.citedUrls,
        checkedAt: 'Live audit · Just now',
        liveGrounded: true,
      };
      setLiveRuns((prev) => [runRecord, ...prev]);
      if (firebaseUser) {
        const uid = firebaseUser.uid;
        runCloudMutation(() => createMonitoringRunInCloud(uid, runRecord));
      }
    }
  };

  const handleRemoveWebsite = (id: string) => {
    let nextActiveId = activeWebsiteId;
    let removed = false;
    setWebsites((prev) => {
      const remaining = prev.filter((w) => w.id !== id);
      if (remaining.length === 0) return prev;
      removed = true;
      if (activeWebsiteId === id) {
        nextActiveId = remaining[0].id;
        setActiveWebsiteId(nextActiveId);
      }
      return remaining;
    });

    if (firebaseUser && removed) {
      const uid = firebaseUser.uid;
      runCloudMutation(async () => {
        await deleteWebsiteInCloud(uid, id);
        if (nextActiveId !== activeWebsiteId) {
          await updateUserWorkspaceInCloud(uid, { activeWebsiteId: nextActiveId });
        }
      });
    }
  };

  const handleAddCompetitor = (name: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    if (extraCompetitors.some((c) => c.name.toLowerCase() === cleaned.toLowerCase())) return;
    const share = 9;
    const row: CompetitorRow = {
      id: `comp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleaned,
      markId: 'custom',
      visibilityShare: share,
      mentions: 1120,
      trendPp: 2,
      topicShares: { 'ai-seo': 10, 'ranking-factors': 8, 'brand-monitoring': 9 },
      answerShares: { recommendations: 10, comparisons: 9, 'how-to': 8 },
      topCitedDomains: ['g2.com', 'forbes.com'],
      monthlySeries: [6, 7, 7, 8, 8, 9, 9],
    };
    setExtraCompetitors((prev) => [...prev, row]);
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => createCompetitorInCloud(uid, row));
    }
  };

  const handleCreatePrompt = (payload: {
    prompt: string;
    category: PromptCategory;
    engines: Exclude<EngineFilter, 'all'>[];
  }) => {
    const id = `pr-${Date.now()}`;
    const newItem: TrackedPromptItem = {
      id,
      prompt: payload.prompt,
      category: payload.category,
      status: 'Active',
      engines: payload.engines,
      mentionRate: 52,
      avgPosition: 2.3,
      topCompetitor: 'Google',
      lastChecked: firebaseUser ? 'Cloud synced (Demo)' : 'Just created (Demo)',
      answers: [
        {
          id: `ans-${Date.now()}`,
          engine: payload.engines[0] ?? 'chatgpt',
          checkedAt: 'Just now (Demo)',
          brandMentioned: true,
          rankPosition: 2,
          sentiment: 'Positive',
          excerpt: `Demonstration answer for “${payload.prompt}”: ${activeWebsite.brandName} is surfaced alongside established search analytics platforms based on third-party software comparison pages.`,
          citedUrls: [
            {
              title: `${activeWebsite.brandName} Overview & Reviews — G2`,
              domain: 'g2.com',
              url: 'https://www.g2.com/categories/ai-search-visibility',
              mentionsBrand: true,
            },
          ],
        },
      ],
    };
    setPrompts((prev) => [newItem, ...prev]);
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => createPromptInCloud(uid, newItem));
    }
  };

  const handleTogglePromptStatus = (id: string) => {
    const target = prompts.find((item) => item.id === id);
    if (!target) return;
    const nextStatus: 'Active' | 'Paused' = target.status === 'Active' ? 'Paused' : 'Active';
    setPrompts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
    );
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => updatePromptStatusInCloud(uid, id, nextStatus));
    }
  };

  const handleDeletePrompt = (id: string) => {
    setPrompts((prev) => prev.filter((item) => item.id !== id));
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => deletePromptInCloud(uid, id));
    }
  };

  const handleInviteMember = (
    name: string,
    email: string,
    role: TeamMember['role']
  ) => {
    const member: TeamMember = {
      id: `tm-${Date.now()}`,
      name,
      email,
      role,
      status: 'Invited',
    };
    setTeam((prev) => [...prev, member]);
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => createTeamMemberInCloud(uid, member));
    }
  };

  const handleRemoveMember = (id: string) => {
    setTeam((prev) => prev.filter((m) => m.id !== id));
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      runCloudMutation(() => deleteTeamMemberInCloud(uid, id));
    }
  };

  const handleResetDemo = () => {
    if (firebaseUser) {
      const uid = firebaseUser.uid;
      const defaultName = firebaseUser.displayName || DEFAULT_USER.name;
      const defaultWorkspace = `${defaultName.split(' ')[0]}'s Workspace`;
      setUser((prev) => ({
        ...prev,
        name: defaultName,
        role: DEFAULT_USER.role,
        workspaceName: defaultWorkspace,
        planId: DEFAULT_USER.planId,
        billingCycle: DEFAULT_USER.billingCycle,
      }));
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(uid, {
          name: defaultName,
          role: DEFAULT_USER.role,
          workspaceName: defaultWorkspace,
          planId: DEFAULT_USER.planId,
          billingCycle: DEFAULT_USER.billingCycle,
        })
      );
      return;
    }

    setUser(DEFAULT_USER);
    setWebsites(INITIAL_WEBSITES);
    setActiveWebsiteId(INITIAL_WEBSITES[0].id);
    setPrompts(INITIAL_PROMPTS);
    setExtraCompetitors([]);
    setTeam(INITIAL_TEAM_MEMBERS);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  if (mode === 'auth') {
    return (
      <AuthView
        route={authRoute}
        currentUser={user}
        googleLoading={googleLoading}
        externalError={authError}
        onNavigateAuth={openAuth}
        onBackToLanding={returnToMarketing}
        onGoogleSignIn={handleGoogleSignIn}
        onAuthenticate={(nextUser, goToOnboarding) => {
          setUser(nextUser);
          if (goToOnboarding) {
            openAuth('onboarding');
          } else {
            enterApp('overview');
          }
        }}
        onCompleteOnboarding={(payload) => {
          handleAddWebsite(payload.brandName, payload.domain, payload.industry);
          payload.competitors.forEach((comp) => {
            if (!['google', 'microsoft', 'adobe', 'hubspot'].includes(comp.toLowerCase())) {
              handleAddCompetitor(comp);
            }
          });
          enterApp('overview');
        }}
      />
    );
  }

  if (mode === 'app') {
    return (
      <>
        <AppShell
          activeSection={appSection}
          onSelectSection={(sec) => enterApp(sec)}
          websites={websites}
          activeWebsiteId={activeWebsite.id}
          onSelectWebsite={handleSelectWebsite}
          user={user}
          isCloudSynced={Boolean(firebaseUser)}
          cloudSyncing={cloudSyncing}
          onPromptSignIn={() => openAuth('login')}
          onBackToMarketing={returnToMarketing}
          onSignOut={() => void handleSignOut()}
          onQuickAddPrompt={() => {
            setOpenCreatePromptFlag(true);
            enterApp('prompts');
          }}
        >
          {appSection === 'overview' && (
            <OverviewView
              website={activeWebsite}
              extraCompetitors={extraCompetitors}
              promptCount={prompts.length}
              liveRuns={liveRuns}
              onNavigate={(sec) => enterApp(sec)}
            />
          )}

          {appSection === 'visibility' && (
            <VisibilityView
              website={activeWebsite}
              prompts={prompts}
              isFreePlan={user.planId === 'free'}
              liveChecksUsed={liveRuns.length}
              liveChecksLimit={activePlan.monthlyAnswers}
              onOpenBilling={() => enterApp('settings')}
              onAddWebsite={handleAddWebsite}
              onAddCompetitor={handleAddCompetitor}
              onRunLiveCheck={handleRunLiveCheck}
              onOpenPrompts={() => {
                setOpenCreatePromptFlag(true);
                enterApp('prompts');
              }}
            />
          )}

          {appSection === 'prompts' && (
            <PromptsView
              prompts={prompts}
              maxPrompts={activePlan.maxPrompts}
              initialOpenCreate={openCreatePromptFlag}
              onConsumeInitialCreate={() => setOpenCreatePromptFlag(false)}
              onCreatePrompt={handleCreatePrompt}
              onToggleStatus={handleTogglePromptStatus}
              onDeletePrompt={handleDeletePrompt}
              onRunLivePrompt={async (promptText, promptId) => {
                await handleRunLiveCheck(promptText, promptId);
              }}
              onInspectVisibility={() => enterApp('visibility')}
            />
          )}

          {appSection === 'competitors' && (
            <CompetitorsView
              brandName={activeWebsite.brandName}
              extraCompetitors={extraCompetitors}
              onAddCompetitor={handleAddCompetitor}
              onNavigate={(sec, srcId) => enterApp(sec, srcId)}
            />
          )}

          {appSection === 'citations' && (
            <SourcesView
              brandName={activeWebsite.brandName}
              selectedSourceId={selectedSourceId}
              onSelectSource={setSelectedSourceId}
              onOpenAudit={(note) => handleOpenAudit(note)}
            />
          )}

          {appSection === 'reports' && (
            <ReportsView
              website={activeWebsite}
              extraCompetitors={extraCompetitors}
              isAgencyPlan={user.planId === 'agency'}
              isFreePlan={user.planId === 'free'}
              onOpenBilling={() => enterApp('settings')}
            />
          )}

          {appSection === 'settings' && (
            <SettingsView
              user={user}
              websites={websites}
              team={team}
              onUpdateUser={handleUpdateUser}
              onAddWebsite={handleAddWebsite}
              onRemoveWebsite={handleRemoveWebsite}
              onInviteMember={handleInviteMember}
              onRemoveMember={handleRemoveMember}
              onResetDemoWorkspace={handleResetDemo}
            />
          )}
        </AppShell>

        <FreeAuditModal
          isOpen={auditModalOpen}
          contextNote={auditContextNote}
          onClose={() => setAuditModalOpen(false)}
          onCompleteAudit={(nextBrand, nextDomain, _email, liveResult) => {
            handleAuditCompleted(nextBrand, nextDomain, liveResult);
          }}
        />
      </>
    );
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FBF7F2] text-[#0D1520]">
      <MarketingHeader
        onEnterApp={() => enterApp('overview')}
        onOpenAuth={openAuth}
      />

      <main className="flex-1">
        <div className="rs-view-enter">
          <HomeView
            brandName={activeWebsite.brandName}
            onNavigate={(sec, srcId) => enterApp(sec, srcId)}
            onOpenAuth={openAuth}
            onOpenAudit={(note) => handleOpenAudit(note)}
          />
        </div>
      </main>

      <SiteFooter
        onNavigateApp={(sec) => enterApp(sec)}
        onOpenAuth={openAuth}
      />

      <FreeAuditModal
        isOpen={auditModalOpen}
        contextNote={auditContextNote}
        onClose={() => setAuditModalOpen(false)}
        onOpenWorkspace={() => {
          setAuditModalOpen(false);
          enterApp('overview');
        }}
        onCompleteAudit={(nextBrand, nextDomain, _email, liveResult) => {
          handleAuditCompleted(nextBrand, nextDomain, liveResult);
        }}
      />
    </div>
  );
}
