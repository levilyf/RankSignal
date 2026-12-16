import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import { AdminView } from './components/AdminView';
import { AppShell } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { CompetitorsView } from './components/CompetitorsView';
import { HomeView } from './components/HomeView';
import { LegalView } from './components/LegalView';
import { MarketingHeader } from './components/MarketingHeader';
import { OverviewView } from './components/OverviewView';
import { PromptsView } from './components/PromptsView';
import { ReportsView } from './components/ReportsView';
import { SettingsTab, SettingsView } from './components/SettingsView';
import { SiteFooter } from './components/SiteFooter';
import { SourcesView } from './components/SourcesView';
import { VisibilityView } from './components/VisibilityView';
import {
  AppSection,
  AuthRoute,
  CompetitorRow,
  DEFAULT_USER,
  EngineFilter,
  INITIAL_PROMPTS,
  INITIAL_TEAM_MEMBERS,
  INITIAL_WEBSITES,
  LegalDocId,
  LIVE_ENGINE_OPTIONS,
  LiveAiEngineId,
  PRICING_PLANS,
  PricingPlan,
  PromptCategory,
  SimulatedAiAnswer,
  TeamMember,
  TrackedPromptItem,
  TrackedWebsite,
  WorkspaceUser,
} from './data/rankSignalModel';
import {
  type BillingProviderId,
  type BillingStatusResponse,
  createBillingCheckout,
  fetchBillingStatus,
  openBillingPortal,
  runLiveVisibilityCheck,
  sendLoginOtp,
  sendWelcomeEmail,
  syncWorkspaceSchedule,
  verifyLoginOtp,
} from './lib/apiClient';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOutSafely,
  updateProfile,
} from './lib/firebase';
import {
  checkCurrentUserFirestoreAdminGrant,
  createCompetitorInCloud,
  createMonitoringRunInCloud,
  createPromptInCloud,
  createTeamMemberInCloud,
  createWebsiteInCloud,
  deletePromptInCloud,
  deleteTeamMemberInCloud,
  deleteWebsiteInCloud,
  type LiveMonitoringRunRecord,
  loadOrBootstrapUserWorkspace,
  updatePromptStatusInCloud,
  updateUserWorkspaceInCloud,
} from './lib/workspaceRepository';
import { AppRootMode, ParsedAppRoute, parseRouteFromHash } from './utils/rankSignalLogic';

interface StoredWorkspaceState {
  user: WorkspaceUser;
  websites: TrackedWebsite[];
  activeWebsiteId: string;
  prompts: TrackedPromptItem[];
  extraCompetitors: CompetitorRow[];
  team: TeamMember[];
}

const STORAGE_KEY = 'ranksignal_workspace_v2';

function parseRouteFromLocation(): ParsedAppRoute {
  if (typeof window === 'undefined') {
    return { mode: 'marketing', authRoute: 'login', legalDoc: 'terms', section: 'overview' };
  }
  return parseRouteFromHash(window.location.hash);
}

function loadStoredWorkspace(): StoredWorkspaceState {
  if (typeof window === 'undefined') {
    return {
      user: DEFAULT_USER,
      websites: INITIAL_WEBSITES,
      activeWebsiteId: INITIAL_WEBSITES[0].id,
      prompts: INITIAL_PROMPTS,
      extraCompetitors: [],
      team: INITIAL_TEAM_MEMBERS,
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        user: DEFAULT_USER,
        websites: INITIAL_WEBSITES,
        activeWebsiteId: INITIAL_WEBSITES[0].id,
        prompts: INITIAL_PROMPTS,
        extraCompetitors: [],
        team: INITIAL_TEAM_MEMBERS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredWorkspaceState>;
    const websites =
      Array.isArray(parsed.websites) && parsed.websites.length > 0
        ? parsed.websites
        : INITIAL_WEBSITES;
    const activeWebsiteId =
      parsed.activeWebsiteId && websites.some((w) => w.id === parsed.activeWebsiteId)
        ? parsed.activeWebsiteId
        : websites[0].id;
    return {
      user: parsed.user ? { ...DEFAULT_USER, ...parsed.user } : DEFAULT_USER,
      websites,
      activeWebsiteId,
      prompts: Array.isArray(parsed.prompts) ? parsed.prompts : INITIAL_PROMPTS,
      extraCompetitors: Array.isArray(parsed.extraCompetitors) ? parsed.extraCompetitors : [],
      team: Array.isArray(parsed.team) ? parsed.team : INITIAL_TEAM_MEMBERS,
    };
  } catch {
    return {
      user: DEFAULT_USER,
      websites: INITIAL_WEBSITES,
      activeWebsiteId: INITIAL_WEBSITES[0].id,
      prompts: INITIAL_PROMPTS,
      extraCompetitors: [],
      team: INITIAL_TEAM_MEMBERS,
    };
  }
}

function mapFirebaseAuthError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Try again or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Log in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid work email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console → Authentication → Sign-in method. Enable it or use Continue with Google.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Auth settings.';
    default:
      return fallback;
  }
}

export default function App() {
  const initialRoute = parseRouteFromLocation();
  const initialStore = loadStoredWorkspace();

  const [mode, setMode] = useState<AppRootMode>(initialRoute.mode);
  const [authRoute, setAuthRoute] = useState<AuthRoute>(initialRoute.authRoute);
  const [legalDoc, setLegalDoc] = useState<LegalDocId>(initialRoute.legalDoc);
  const [appSection, setAppSection] = useState<AppSection>(initialRoute.section);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>(undefined);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null);
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);

  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [hasFirestoreAdminGrant, setHasFirestoreAdminGrant] = useState(false);
  const [billingBusyPlan, setBillingBusyPlan] = useState<PricingPlan['id'] | null>(null);
  const [billingPortalLoading, setBillingPortalLoading] = useState(false);
  const [billingError, setBillingError] = useState('');
  const [billingReturnBanner, setBillingReturnBanner] = useState('');

  const pendingSignupFlowRef = useRef(false);
  const requiresOtpOnLoginRef = useRef(false);
  const pendingOtpUserRef = useRef<User | null>(null);
  const currentModeRef = useRef<AppRootMode>(mode);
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

  if (fatalCloudError) {
    throw fatalCloudError;
  }

  const activeWebsite =
    websites.find((w) => w.id === activeWebsiteId) ?? websites[0] ?? INITIAL_WEBSITES[0];
  const effectivePlanId = firebaseUser
    ? billingStatus?.entitlement?.planId ?? user.planId
    : user.planId;
  const activePlan =
    PRICING_PLANS.find((p) => p.id === effectivePlanId) ?? PRICING_PLANS[0];
  const isAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      (billingStatus?.isAdmin ||
        hasFirestoreAdminGrant ||
        firebaseUser.email?.toLowerCase() === 'rudrathod.69@gmail.com')
  );

  const enterApp = (section: AppSection = 'overview', sourceId?: string, nextSettingsTab?: SettingsTab) => {
    const safeSection: AppSection = section === 'admin' && !isAdmin ? 'overview' : section;
    setMode('app');
    setAppSection(safeSection);
    if (sourceId) setSelectedSourceId(sourceId);
    if (nextSettingsTab) setSettingsTab(nextSettingsTab);
    window.history.pushState(null, '', `#/app/${safeSection}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuth = (route: AuthRoute) => {
    setAuthError('');
    setMode('auth');
    setAuthRoute(route);
    window.history.pushState(null, '', `#/${route}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLegal = (doc: LegalDocId) => {
    setMode('legal');
    setLegalDoc(doc);
    window.history.pushState(null, '', `#/${doc}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnToMarketing = () => {
    setMode('marketing');
    window.history.pushState(null, '', '#top');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const refreshBillingStatus = useCallback(async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    try {
      const status = await fetchBillingStatus();
      setBillingStatus(status);
      setUser((prev) => ({
        ...prev,
        planId: status.entitlement.planId,
      }));
    } catch {
      // Keep local workspace state if status check fails transiently
    }
  }, []);

  const hydrateVerifiedUserWorkspace = useCallback(async (fbUser: User) => {
    setPendingVerificationEmail(null);

    if (requiresOtpOnLoginRef.current) {
      setAuthLoading(true);
      try {
        const otpRes = await sendLoginOtp();
        if (otpRes.required && otpRes.sent) {
          pendingOtpUserRef.current = fbUser;
          setPendingOtpEmail(otpRes.maskedEmail || fbUser.email || 'your email');
          if (currentModeRef.current !== 'auth') {
            setMode('auth');
            setAuthRoute('login');
          }
          setAuthLoading(false);
          return;
        }
      } catch {
        // Non-fatal: do not permanently lock user out if OTP check endpoint transiently fails
      } finally {
        requiresOtpOnLoginRef.current = false;
        setAuthLoading(false);
      }
    }

    setPendingOtpEmail(null);
    pendingOtpUserRef.current = null;
    setFirebaseUser(fbUser);
    setCloudSyncing(true);
    try {
      const snapshot = await loadOrBootstrapUserWorkspace(fbUser);
      setUser(snapshot.user);
      setWebsites(snapshot.websites);
      setActiveWebsiteId(snapshot.activeWebsiteId);
      setPrompts(snapshot.prompts);
      setExtraCompetitors(snapshot.extraCompetitors);
      setTeam(snapshot.team);
      setLiveRuns(snapshot.liveRuns);

      if (snapshot.isNewAccount) {
        void sendWelcomeEmail({
          name: snapshot.user.name,
          workspaceName: snapshot.user.workspaceName,
        }).catch(() => undefined);
      }

      // Sync authoritative billing entitlement, usage & admin grant status
      const [statusResult, firestoreAdminResult] = await Promise.allSettled([
        fetchBillingStatus(),
        checkCurrentUserFirestoreAdminGrant(fbUser.uid),
      ]);
      if (statusResult.status === 'fulfilled') {
        const status = statusResult.value;
        setBillingStatus(status);
        setUser((prev) => ({
          ...prev,
          planId: status.entitlement.planId,
        }));
      }
      setHasFirestoreAdminGrant(
        firestoreAdminResult.status === 'fulfilled' ? firestoreAdminResult.value : false
      );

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
      setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  // Check URL parameters for return from Dodo Payments / Lemon Squeezy checkout
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const billingParam = params.get('billing');
    if (billingParam === 'success' || billingParam === 'portal') {
      const providerLabel =
        params.get('provider') === 'lemon_squeezy' ? 'Lemon Squeezy' : 'Dodo Payments';
      setBillingReturnBanner(
        billingParam === 'success'
          ? `Checkout completed via ${providerLabel}. Your subscription status is synced below once the webhook confirms payment.`
          : 'Returned from customer billing portal.'
      );
      setSettingsTab('billing');
      window.history.replaceState(null, '', `${window.location.pathname}#/app/settings`);
    }
  }, []);

  // Subscribe to Firebase Auth state and hydrate Firestore workspace when verified
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      if (!fbUser) {
        setFirebaseUser(null);
        setBillingStatus(null);
        setHasFirestoreAdminGrant(false);
        setPendingVerificationEmail(null);
        setCloudSyncing(false);
        return;
      }

      if (!fbUser.emailVerified) {
        // Never hit Firestore before email_verified == true (rules enforce email_verified == true)
        setFirebaseUser(null);
        setBillingStatus(null);
        setHasFirestoreAdminGrant(false);
        setPendingVerificationEmail(fbUser.email || 'your email');
        if (currentModeRef.current !== 'auth') {
          setMode('auth');
          setAuthRoute('login');
        }
        setCloudSyncing(false);
        return;
      }

      await hydrateVerifiedUserWorkspace(fbUser);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hydrateVerifiedUserWorkspace]);

  // Keep automated daily 12:00 AM schedule synchronized for cloud accounts
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const activeSite =
      websites.find((site) => site.id === activeWebsiteId) ?? websites[0];
    if (!activeSite || !activeSite.brandName || !activeSite.domain) return;

    const timer = window.setTimeout(() => {
      const activePrompts = prompts
        .filter((p) => p.status === 'Active')
        .map((p) => ({
          id: p.id,
          prompt: p.prompt,
          preferredEngine: p.engines[0],
        }));

      void syncWorkspaceSchedule({
        brandName: activeSite.brandName,
        domain: activeSite.domain,
        competitors: extraCompetitors.map((c) => c.name),
        activePrompts,
      }).catch(() => {
        // Non-blocking background sync
      });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [firebaseUser, websites, activeWebsiteId, prompts, extraCompetitors]);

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
      } else if (next.mode === 'legal') {
        setLegalDoc(next.legalDoc);
      } else if (next.mode === 'app') {
        setAppSection(next.section);
      } else if (next.mode === 'marketing' && next.anchorId) {
        const anchor = next.anchorId;
        window.requestAnimationFrame(() => {
          document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' });
        });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Resolve canonical URL and OpenGraph URL dynamically for the active deployment origin
  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;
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
    requiresOtpOnLoginRef.current = !isSignup;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      pendingSignupFlowRef.current = false;
      requiresOtpOnLoginRef.current = false;
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in popup was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup blocked by your browser. Allow popups to sign in with Google.');
      } else {
        setAuthError(
          mapFirebaseAuthError(
            error,
            'Unable to sign in with Google right now. Please try again.'
          )
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError('');
    setAuthLoading(true);
    pendingSignupFlowRef.current = false;
    requiresOtpOnLoginRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!cred.user.emailVerified) {
        requiresOtpOnLoginRef.current = false;
        setPendingVerificationEmail(cred.user.email || email);
      }
    } catch (error) {
      requiresOtpOnLoginRef.current = false;
      setAuthError(mapFirebaseAuthError(error, 'Unable to sign in. Please try again.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (name: string, email: string, password: string) => {
    setAuthError('');
    setAuthLoading(true);
    pendingSignupFlowRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
      setPendingVerificationEmail(cred.user.email || email);
    } catch (error) {
      pendingSignupFlowRef.current = false;
      setAuthError(
        mapFirebaseAuthError(error, 'Unable to create your account right now. Please try again.')
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      setAuthError(
        mapFirebaseAuthError(error, 'Unable to send password reset email right now.')
      );
      throw error;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError('');
    setAuthLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Unable to resend verification email right now.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError('');
    setAuthLoading(true);
    try {
      await auth.currentUser.reload();
      if (!auth.currentUser.emailVerified) {
        setAuthError('Email is not verified yet. Open the link in your inbox, then click Continue.');
        return;
      }
      await auth.currentUser.getIdToken(true);
      await hydrateVerifiedUserWorkspace(auth.currentUser);
    } catch (error) {
      setAuthError(
        mapFirebaseAuthError(error, 'Unable to verify email status right now. Try again.')
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelVerification = async () => {
    await signOutSafely();
    setPendingVerificationEmail(null);
    setPendingOtpEmail(null);
    pendingOtpUserRef.current = null;
    requiresOtpOnLoginRef.current = false;
    setAuthError('');
    openAuth('login');
  };

  const handleVerifyOtp = async (code: string) => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await verifyLoginOtp(code);
      requiresOtpOnLoginRef.current = false;
      setPendingOtpEmail(null);
      const nextUser = pendingOtpUserRef.current || auth.currentUser;
      pendingOtpUserRef.current = null;
      if (nextUser) {
        await hydrateVerifiedUserWorkspace(nextUser);
      }
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to verify the 6-digit login code.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await sendLoginOtp();
      if (res.maskedEmail) {
        setPendingOtpEmail(res.maskedEmail);
      }
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to resend your login code right now.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser || auth.currentUser) {
      await signOutSafely();
      setFirebaseUser(null);
      setBillingStatus(null);
      setHasFirestoreAdminGrant(false);
      setPendingOtpEmail(null);
      pendingOtpUserRef.current = null;
      requiresOtpOnLoginRef.current = false;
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

  const handleSelectWebsite = (nextId: string) => {
    setActiveWebsiteId(nextId);
    if (firebaseUser) {
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(firebaseUser.uid, { activeWebsiteId: nextId })
      );
    }
  };

  const handleUpdateUser = (patch: Partial<WorkspaceUser>) => {
    // Cloud planId changes happen exclusively through Dodo / Lemon Squeezy checkout + webhook
    const safePatch = firebaseUser
      ? {
          name: patch.name,
          role: patch.role,
          workspaceName: patch.workspaceName,
          billingCycle: patch.billingCycle,
        }
      : patch;

    setUser((prev) => ({ ...prev, ...safePatch }));
    if (firebaseUser) {
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(firebaseUser.uid, {
          name: safePatch.name,
          role: safePatch.role,
          workspaceName: safePatch.workspaceName,
          billingCycle: safePatch.billingCycle,
        })
      );
    }
  };

  const handleStartCheckout = async (
    provider: BillingProviderId,
    planId: Exclude<PricingPlan['id'], 'free'>
  ) => {
    setBillingError('');
    setBillingBusyPlan(planId);
    try {
      const res = await createBillingCheckout({
        provider,
        planId,
        billingCycle: user.billingCycle,
      });
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to start checkout session.'
      );
    } finally {
      setBillingBusyPlan(null);
    }
  };

  const handleOpenBillingPortal = async () => {
    setBillingError('');
    setBillingPortalLoading(true);
    try {
      const res = await openBillingPortal();
      window.location.assign(res.portalUrl);
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to open customer billing portal.'
      );
    } finally {
      setBillingPortalLoading(false);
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
    if (!firebaseUser) {
      throw new Error(
        'Sign in with a free RankSignal account to run live AI checks (15 free monthly checks included).'
      );
    }

    const selectedEngine: LiveAiEngineId =
      engine ?? (effectivePlanId === 'free' ? 'nemotron' : 'gemini');

    if (effectivePlanId === 'free' && selectedEngine === 'gemini') {
      throw new Error(
        'Web-grounded Gemini Search is included on Starter and above. On the Free plan, run manual checks on Nemotron, MiniMax, or DeepSeek R1.'
      );
    }

    const usedCount = Math.max(liveRuns.length, billingStatus?.usage?.used ?? 0);
    if (effectivePlanId === 'free' && usedCount >= activePlan.monthlyAnswers) {
      throw new Error(
        `You reached the ${activePlan.monthlyAnswers} monthly live check cap on the Free plan. Upgrade in Settings → Billing for automated daily monitoring.`
      );
    }

    const result = await runLiveVisibilityCheck({
      prompt: promptText,
      brandName: activeWebsite.brandName,
      domain: activeWebsite.domain,
      competitors: extraCompetitors.map((c) => c.name),
      engine: selectedEngine,
    });

    if (result.usage) {
      setBillingStatus((prev) =>
        prev
          ? {
              ...prev,
              usage: result.usage!,
            }
          : prev
      );
    }

    const engineLabel =
      LIVE_ENGINE_OPTIONS.find((opt) => opt.id === result.engine)?.label ?? result.engine;

    const liveAnswer: SimulatedAiAnswer = {
      id: result.id,
      engine: result.engine,
      checkedAt: `Live ${engineLabel} · Just now`,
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
                lastChecked: `Live ${engineLabel} · Just now`,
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
        engines: [result.engine],
        mentionRate: result.brandMentioned ? 100 : 0,
        avgPosition: result.rankPosition,
        topCompetitor: result.topCompetitor,
        lastChecked: `Live ${engineLabel} · Just now`,
        answers: [liveAnswer],
      };

      const uid = firebaseUser.uid;
      runCloudMutation(() => createPromptInCloud(uid, newPrompt));

      return [newPrompt, ...prev];
    });

    const uid = firebaseUser.uid;
    runCloudMutation(() => createMonitoringRunInCloud(uid, runRecord));

    return { promptText: result.prompt, answer: liveAnswer };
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
          engine: payload.engines[0] ?? 'nemotron',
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
      }));
      runCloudMutation(() =>
        updateUserWorkspaceInCloud(uid, {
          name: defaultName,
          role: DEFAULT_USER.role,
          workspaceName: defaultWorkspace,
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
        authLoading={authLoading}
        googleLoading={googleLoading}
        externalError={authError}
        pendingVerificationEmail={pendingVerificationEmail}
        onNavigateAuth={openAuth}
        onOpenLegal={openLegal}
        onBackToLanding={returnToMarketing}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onSendPasswordReset={handleSendPasswordReset}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onCancelVerification={handleCancelVerification}
        pendingOtpEmail={pendingOtpEmail}
        onVerifyOtp={handleVerifyOtp}
        onResendOtp={handleResendOtp}
        onCancelOtp={handleCancelVerification}
        onEnterDemoWorkspace={(demoUser) => {
          setUser(demoUser);
          enterApp('overview');
        }}
        onCompleteOnboarding={(payload) => {
          const replaceStarterSite =
            firebaseUser &&
            websites.length === 1 &&
            websites[0].id === INITIAL_WEBSITES[0].id &&
            activePlan.maxWebsites === 1;

          const nextId = `site-${Date.now()}`;
          const nextSite: TrackedWebsite = {
            id: nextId,
            brandName: payload.brandName,
            domain: payload.domain,
            industry: payload.industry,
            addedAt: firebaseUser ? 'Cloud synced' : 'Live audit',
            visibilityScore: 71,
            mentionRate: 34,
            shareOfVoice: 29.4,
            status: 'Active',
          };

          if (replaceStarterSite && firebaseUser) {
            const oldId = websites[0].id;
            setWebsites([nextSite]);
            setActiveWebsiteId(nextId);
            const uid = firebaseUser.uid;
            runCloudMutation(async () => {
              await createWebsiteInCloud(uid, nextSite);
              await updateUserWorkspaceInCloud(uid, { activeWebsiteId: nextId });
              await deleteWebsiteInCloud(uid, oldId);
            });
          } else {
            handleAddWebsite(payload.brandName, payload.domain, payload.industry);
          }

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
    const liveChecksUsedCount = firebaseUser
      ? Math.max(liveRuns.length, billingStatus?.usage?.used ?? 0)
      : liveRuns.length;
    const resolvedSection: AppSection =
      appSection === 'admin' && !isAdmin ? 'overview' : appSection;

    return (
      <>
        <AppShell
          activeSection={resolvedSection}
          user={{ ...user, planId: effectivePlanId }}
          isAdmin={isAdmin}
          websites={websites}
          activeWebsiteId={activeWebsiteId}
          isCloudSynced={Boolean(firebaseUser)}
          cloudSyncing={cloudSyncing}
          onSelectSection={(sec) => {
            const safeSec: AppSection = sec === 'admin' && !isAdmin ? 'overview' : sec;
            setAppSection(safeSec);
            window.history.pushState(null, '', `#/app/${safeSec}`);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectWebsite={handleSelectWebsite}
          onPromptSignIn={() => openAuth('login')}
          onBackToMarketing={returnToMarketing}
          onSignOut={handleSignOut}
          onQuickAddPrompt={() => {
            setOpenCreatePromptFlag(true);
            enterApp('prompts');
          }}
        >
          {resolvedSection === 'overview' && (
            <OverviewView
              website={activeWebsite}
              extraCompetitors={extraCompetitors}
              promptCount={prompts.length}
              liveRuns={liveRuns}
              onNavigate={(sec) => enterApp(sec)}
            />
          )}

          {resolvedSection === 'visibility' && (
            <VisibilityView
              website={activeWebsite}
              prompts={prompts}
              isFreePlan={effectivePlanId === 'free'}
              liveChecksUsed={liveChecksUsedCount}
              liveChecksLimit={activePlan.monthlyAnswers}
              onOpenBilling={() => enterApp('settings', undefined, 'billing')}
              onAddWebsite={handleAddWebsite}
              onAddCompetitor={handleAddCompetitor}
              onOpenPrompts={() => enterApp('prompts')}
              onRunLiveCheck={handleRunLiveCheck}
            />
          )}

          {resolvedSection === 'prompts' && (
            <PromptsView
              prompts={prompts}
              maxPrompts={activePlan.maxPrompts}
              cadenceLabel={activePlan.cadenceLabel}
              initialOpenCreate={openCreatePromptFlag}
              onConsumeInitialCreate={() => setOpenCreatePromptFlag(false)}
              onCreatePrompt={handleCreatePrompt}
              onToggleStatus={handleTogglePromptStatus}
              onDeletePrompt={handleDeletePrompt}
              onInspectVisibility={() => enterApp('visibility')}
              onRunLivePrompt={async (promptText, promptId) => {
                await handleRunLiveCheck(
                  promptText,
                  promptId,
                  effectivePlanId === 'free' ? 'nemotron' : 'gemini'
                );
              }}
            />
          )}

          {resolvedSection === 'competitors' && (
            <CompetitorsView
              brandName={activeWebsite.brandName}
              extraCompetitors={extraCompetitors}
              onAddCompetitor={handleAddCompetitor}
              onNavigate={(sec, srcId) => enterApp(sec, srcId)}
            />
          )}

          {resolvedSection === 'citations' && (
            <SourcesView
              brandName={activeWebsite.brandName}
              selectedSourceId={selectedSourceId}
              onSelectSource={setSelectedSourceId}
              onOpenReports={() => enterApp('reports')}
            />
          )}

          {resolvedSection === 'reports' && (
            <ReportsView
              website={activeWebsite}
              extraCompetitors={extraCompetitors}
              isAgencyPlan={effectivePlanId === 'agency'}
              isFreePlan={effectivePlanId === 'free'}
              onOpenBilling={() => enterApp('settings', undefined, 'billing')}
            />
          )}

          {resolvedSection === 'settings' && (
            <SettingsView
              user={{ ...user, planId: effectivePlanId }}
              websites={websites}
              team={team}
              isCloudAccount={Boolean(firebaseUser)}
              billingStatus={billingStatus}
              billingBusyPlan={billingBusyPlan}
              billingPortalLoading={billingPortalLoading}
              billingError={billingError}
              billingReturnBanner={billingReturnBanner}
              initialTab={settingsTab}
              onStartCheckout={handleStartCheckout}
              onOpenBillingPortal={handleOpenBillingPortal}
              onRefreshBillingStatus={refreshBillingStatus}
              onUpdateUser={handleUpdateUser}
              onAddWebsite={handleAddWebsite}
              onRemoveWebsite={handleRemoveWebsite}
              onInviteMember={handleInviteMember}
              onRemoveMember={handleRemoveMember}
              onResetDemoWorkspace={handleResetDemo}
            />
          )}

          {resolvedSection === 'admin' && isAdmin && firebaseUser && (
            <AdminView
              currentUserEmail={firebaseUser.email || user.email}
              currentUserUid={firebaseUser.uid}
              onRefreshCurrentBilling={refreshBillingStatus}
            />
          )}
        </AppShell>
      </>
    );
  }

  const isSignedIn = Boolean(firebaseUser && firebaseUser.emailVerified);

  if (mode === 'legal') {
    return (
      <div id="top" className="min-h-screen flex flex-col bg-[#FBF7F2] text-[#0D1520]">
        <MarketingHeader
          isSignedIn={isSignedIn}
          onEnterApp={() => enterApp('overview')}
          onOpenAuth={openAuth}
        />

        <main className="flex-1">
          <LegalView
            activeDoc={legalDoc}
            onSelectDoc={openLegal}
            onBackHome={returnToMarketing}
          />
        </main>

        <SiteFooter
          isSignedIn={isSignedIn}
          onNavigateApp={(sec) => enterApp(sec)}
          onOpenAuth={openAuth}
          onOpenLegal={openLegal}
        />
      </div>
    );
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FBF7F2] text-[#0D1520]">
      <MarketingHeader
        isSignedIn={isSignedIn}
        onEnterApp={() => enterApp('overview')}
        onOpenAuth={openAuth}
      />

      <main className="flex-1">
        <HomeView
          brandName={activeWebsite.brandName}
          onStartAudit={() => {
            if (isSignedIn) {
              enterApp('overview');
              return;
            }
            openAuth('login');
          }}
          onOpenAuth={openAuth}
          onNavigate={(sec, srcId) => enterApp(sec, srcId)}
          onSelectPlan={(planId) => {
            if (isSignedIn) {
              if (planId === 'free') {
                enterApp('overview');
              } else {
                enterApp('settings', undefined, 'billing');
              }
              return;
            }
            openAuth('signup');
          }}
        />
      </main>

      <SiteFooter
        isSignedIn={isSignedIn}
        onNavigateApp={(sec) => enterApp(sec)}
        onOpenAuth={openAuth}
        onOpenLegal={openLegal}
      />
    </div>
  );
}
