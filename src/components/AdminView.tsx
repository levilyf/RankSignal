import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { PRICING_PLANS, PricingPlan } from '../data/rankSignalModel';
import {
  type AdminAccountRow,
  type AdminOverviewResponse,
  type EmailTemplatePreview,
  fetchAdminEmailPreviews,
  fetchAdminOverview,
  resetAdminUsageQuota,
  sendAdminUpdateEmail,
  sendAllSampleEmails,
  updateAdminEntitlement,
} from '../lib/apiClient';
import {
  type AdminGrantRecord,
  type AdminWorkspaceRecord,
  grantAdminRoleInCloud,
  loadAdminCloudDirectory,
  revokeAdminRoleInCloud,
  updateUserPlanInFirestoreAdmin,
} from '../lib/workspaceRepository';

interface AdminViewProps {
  currentUserEmail: string;
  currentUserUid: string;
  onRefreshCurrentBilling: () => Promise<void>;
}

const PLAN_LABELS: Record<PricingPlan['id'], string> = {
  free: 'Free ($0)',
  starter: 'Starter ($59)',
  growth: 'Growth ($349)',
  agency: 'Agency ($899)',
};

export function AdminView({
  currentUserEmail,
  currentUserUid,
  onRefreshCurrentBilling,
}: AdminViewProps) {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [cloudWorkspaces, setCloudWorkspaces] = useState<AdminWorkspaceRecord[]>([]);
  const [cloudAdmins, setCloudAdmins] = useState<AdminGrantRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');

  // Customer Plan Override Form
  const [targetUid, setTargetUid] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [targetPlan, setTargetPlan] = useState<PricingPlan['id']>('growth');
  const [targetCycle, setTargetCycle] = useState<'monthly' | 'annual'>('monthly');
  const [targetStatus, setTargetStatus] = useState<AdminAccountRow['status']>('active');
  const [savingEntitlement, setSavingEntitlement] = useState(false);
  const [resettingUid, setResettingUid] = useState<string | null>(null);

  // Co-Admin Grant Form
  const [coAdminUid, setCoAdminUid] = useState('');
  const [coAdminEmail, setCoAdminEmail] = useState('');
  const [coAdminNote, setCoAdminNote] = useState('');
  const [savingAdminGrant, setSavingAdminGrant] = useState(false);

  // Customer / Product Update Email Form
  const [updateToEmail, setUpdateToEmail] = useState('');
  const [updateSubject, setUpdateSubject] = useState('');
  const [updateMessage, setUpdateMessage] = useState('');
  const [sendingUpdateEmail, setSendingUpdateEmail] = useState(false);

  // Email Templates Preview & Batch Sample Test
  const [emailPreviews, setEmailPreviews] = useState<EmailTemplatePreview[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<EmailTemplatePreview['id']>('otp');
  const [sendingAllSamples, setSendingAllSamples] = useState(false);

  const flashNotice = (msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => setNoticeMsg(''), 3600);
  };

  const loadAllAdminData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');

    try {
      const [apiData, cloudData, previewData] = await Promise.all([
        fetchAdminOverview(),
        loadAdminCloudDirectory().catch(() => ({ workspaces: [], admins: [] })),
        fetchAdminEmailPreviews().catch(() => null),
      ]);
      setOverview(apiData);
      setCloudWorkspaces(cloudData.workspaces);
      setCloudAdmins(cloudData.admins);
      if (previewData?.templates) {
        setEmailPreviews(previewData.templates);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Founder Admin console.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAllAdminData(false);
  }, [loadAllAdminData]);

  // Merge API billing directory + Firestore user workspaces by UID
  const mergedAccounts = useMemo(() => {
    const byUid = new Map<
      string,
      AdminAccountRow & { workspaceName?: string; ownerName?: string }
    >();

    for (const acc of overview?.accounts ?? []) {
      byUid.set(acc.uid, { ...acc });
    }

    for (const ws of cloudWorkspaces) {
      const existing = byUid.get(ws.uid);
      if (existing) {
        existing.email = existing.email || ws.email;
        existing.workspaceName = ws.workspaceName;
        existing.ownerName = ws.name;
      } else {
        const planMeta = PRICING_PLANS.find((p) => p.id === ws.planId) ?? PRICING_PLANS[0];
        byUid.set(ws.uid, {
          uid: ws.uid,
          email: ws.email,
          planId: ws.planId,
          billingCycle: ws.billingCycle,
          status: ws.planId === 'free' ? 'free' : 'active',
          usageUsed: 0,
          usageLimit: planMeta.monthlyAnswers,
          updatedAt: new Date(0).toISOString(),
          workspaceName: ws.workspaceName,
          ownerName: ws.name,
        });
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(byUid.values())
      .filter((row) => {
        if (!q) return true;
        return (
          row.uid.toLowerCase().includes(q) ||
          (row.email || '').toLowerCase().includes(q) ||
          (row.workspaceName || '').toLowerCase().includes(q) ||
          row.planId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [overview, cloudWorkspaces, searchQuery]);

  const handleSelectCustomerForEdit = (row: AdminAccountRow) => {
    setTargetUid(row.uid);
    setTargetEmail(row.email || '');
    setTargetPlan(row.planId);
    setTargetCycle(row.billingCycle);
    setTargetStatus(row.planId === 'free' ? 'free' : row.status === 'free' ? 'active' : row.status);
  };

  const handleApplyEntitlement = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!targetUid.trim()) {
      setErrorMsg('Select a customer row or enter a Firebase User UID.');
      return;
    }

    setSavingEntitlement(true);
    try {
      const resolvedStatus =
        targetPlan === 'free'
          ? targetStatus === 'cancelled' || targetStatus === 'expired'
            ? targetStatus
            : 'free'
          : targetStatus === 'free'
          ? 'active'
          : targetStatus;

      await updateAdminEntitlement({
        uid: targetUid.trim(),
        email: targetEmail.trim() || undefined,
        planId: targetPlan,
        billingCycle: targetCycle,
        status: resolvedStatus,
      });

      await updateUserPlanInFirestoreAdmin({
        targetUid: targetUid.trim(),
        planId: targetPlan,
        billingCycle: targetCycle,
      });

      if (targetUid.trim() === currentUserUid) {
        await onRefreshCurrentBilling();
      }
      await loadAllAdminData(true);
      flashNotice(`Updated ${targetEmail.trim() || targetUid.trim()} to ${targetPlan.toUpperCase()} (${targetCycle}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update plan entitlement.');
    } finally {
      setSavingEntitlement(false);
    }
  };

  const handleResetQuota = async (uid: string, email?: string) => {
    setErrorMsg('');
    setResettingUid(uid);
    try {
      await resetAdminUsageQuota(uid);
      if (uid === currentUserUid) {
        await onRefreshCurrentBilling();
      }
      await loadAllAdminData(true);
      flashNotice(`Reset monthly check quota for ${email || uid}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset monthly quota.');
    } finally {
      setResettingUid(null);
    }
  };

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavingAdminGrant(true);
    try {
      await grantAdminRoleInCloud({
        targetUid: coAdminUid,
        targetEmail: coAdminEmail,
        grantedByEmail: currentUserEmail,
        note: coAdminNote,
      });
      setCoAdminUid('');
      setCoAdminEmail('');
      setCoAdminNote('');
      await loadAllAdminData(true);
      flashNotice('Granted co-admin access.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grant co-admin access.');
    } finally {
      setSavingAdminGrant(false);
    }
  };

  const handleRevokeAdmin = async (uid: string, email: string) => {
    setErrorMsg('');
    try {
      await revokeAdminRoleInCloud(uid);
      await loadAllAdminData(true);
      flashNotice(`Revoked co-admin access for ${email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke co-admin access.');
    }
  };

  const handleSendCustomerUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSendingUpdateEmail(true);
    try {
      const res = await sendAdminUpdateEmail({
        toEmail: updateToEmail.trim(),
        subject: updateSubject.trim(),
        message: updateMessage.trim(),
      });
      setUpdateSubject('');
      setUpdateMessage('');
      flashNotice(`Update email delivered to ${res.toEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send update email.');
    } finally {
      setSendingUpdateEmail(false);
    }
  };

  const handleSendAllSampleEmails = async () => {
    setErrorMsg('');
    setSendingAllSamples(true);
    try {
      const res = await sendAllSampleEmails(currentUserEmail);
      flashNotice(`Sent all ${res.sentCount} sample emails to ${res.toEmail} from ${res.fromEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send sample emails.');
    } finally {
      setSendingAllSamples(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94A08] uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Founder Admin Console</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0D1520]">
            Accounts, Plans &amp; Quota Controls
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Signed in as <strong>{currentUserEmail}</strong> · Manage customer tiers, reset monthly
            AI check limits, and oversee runtime integrations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAllAdminData(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0D1520] bg-[#FFFDFB] hover:bg-[#FAF3EA] border border-[#E5DBD0] rounded-xl cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          {refreshing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Refresh directory</span>
        </button>
      </div>

      {noticeMsg && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-10 flex items-center justify-center gap-2.5 text-sm text-[#5A6270]">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF5A0A]" />
          <span>Loading customer directory and workspace metrics…</span>
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#5A6270]">Tracked accounts</div>
              <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                {mergedAccounts.length}
              </div>
              <div className="mt-1 text-[11px] text-[#6B7280]">
                {cloudWorkspaces.length} cloud workspaces synced
              </div>
            </div>

            <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#5A6270]">Active paid plans</div>
              <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                {overview?.summary.paidAccounts ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#6B7280]">
                Starter {overview?.summary.starterAccounts ?? 0} · Growth{' '}
                {overview?.summary.growthAccounts ?? 0} · Agency{' '}
                {overview?.summary.agencyAccounts ?? 0}
              </div>
            </div>

            <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#5A6270]">Estimated MRR</div>
              <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                ${(overview?.summary.estimatedMrrUsd ?? 0).toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-[#6B7280]">
                Based on active paid entitlements
              </div>
            </div>

            <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#5A6270]">Monthly live checks</div>
              <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0D1520] tabular-nums">
                {overview?.summary.totalMonthlyChecksUsed ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#6B7280]">
                Runtime: {overview?.runtime ?? 'node-express'}
              </div>
            </div>
          </div>

          {/* Main Grid: Directory Table + Plan Override Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Customer Directory */}
            <div className="lg:col-span-8 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Customer directory
                  </h2>
                  <p className="text-xs text-[#5A6270]">
                    Select a customer to pre-fill plan overrides or reset their monthly quota.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Filter customer accounts"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter email, UID, or plan…"
                    className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  />
                </div>
              </div>

              {mergedAccounts.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-[#E5DBD0] rounded-xl text-xs text-[#5A6270]">
                  No matching customer accounts found yet. Signed-in accounts appear here
                  automatically.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#EDE4DA] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF5EF] border-b border-[#EDE4DA] text-[#5A6270] font-semibold">
                        <th className="py-2.5 px-3.5">Account</th>
                        <th className="py-2.5 px-3">Plan</th>
                        <th className="py-2.5 px-3">Monthly Quota</th>
                        <th className="py-2.5 px-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E8DE] bg-white">
                      {mergedAccounts.map((acc) => {
                        const isSelf = acc.uid === currentUserUid;
                        return (
                          <tr key={acc.uid} className="hover:bg-[#FFFBF6]">
                            <td className="py-3 px-3.5 align-top">
                              <div className="font-semibold text-[#0D1520] flex items-center gap-1.5">
                                <span>{acc.email || 'Unlabeled account'}</span>
                                {isSelf && (
                                  <span className="text-[10px] font-semibold text-[#D94A08]">
                                    (You)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6B7280] font-mono truncate max-w-[230px]">
                                {acc.uid}
                              </div>
                              {acc.workspaceName && (
                                <div className="text-[11px] text-[#5A6270] mt-0.5">
                                  {acc.workspaceName}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 align-top">
                              <div className="font-semibold text-[#0D1520] capitalize">
                                {acc.planId}
                              </div>
                              <div className="text-[11px] text-[#6B7280] capitalize">
                                {acc.billingCycle} · {acc.status}
                              </div>
                            </td>
                            <td className="py-3 px-3 align-top tabular-nums">
                              <span className="font-semibold text-[#0D1520]">
                                {acc.usageUsed}
                              </span>
                              <span className="text-[#6B7280]"> / {acc.usageLimit}</span>
                            </td>
                            <td className="py-3 px-3.5 align-top text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => handleSelectCustomerForEdit(acc)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-[#0D1520] bg-[#FAF5EF] hover:bg-[#F2E7DA] border border-[#E5DBD0] rounded-lg cursor-pointer"
                              >
                                Edit plan
                              </button>
                              <button
                                type="button"
                                disabled={resettingUid === acc.uid}
                                onClick={() => void handleResetQuota(acc.uid, acc.email)}
                                title="Reset monthly AI check counter to 0"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:text-[#0D1520] bg-white hover:bg-[#FAF5EF] border border-[#E5DBD0] rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                {resettingUid === acc.uid ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3 h-3" />
                                )}
                                <span>Reset quota</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Grant / Override Plan Form */}
            <form
              onSubmit={handleApplyEntitlement}
              className="lg:col-span-4 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Grant or override plan
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  Comp beta customers, switch tiers manually, or sync both API entitlements and
                  Firestore.
                </p>
              </div>

              <div>
                <label
                  htmlFor="admin-target-uid"
                  className="block text-xs font-semibold text-[#374151] mb-1"
                >
                  Firebase User UID
                </label>
                <input
                  id="admin-target-uid"
                  type="text"
                  required
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  placeholder="Paste Firebase UID or click Edit plan"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-target-email"
                  className="block text-xs font-semibold text-[#374151] mb-1"
                >
                  Customer email (optional)
                </label>
                <input
                  id="admin-target-email"
                  type="email"
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="customer@company.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="admin-target-plan"
                    className="block text-xs font-semibold text-[#374151] mb-1"
                  >
                    Plan tier
                  </label>
                  <select
                    id="admin-target-plan"
                    value={targetPlan}
                    onChange={(e) => {
                      const nextPlan = e.target.value as PricingPlan['id'];
                      setTargetPlan(nextPlan);
                      setTargetStatus(nextPlan === 'free' ? 'free' : 'active');
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  >
                    {(['free', 'starter', 'growth', 'agency'] as const).map((tier) => (
                      <option key={tier} value={tier}>
                        {PLAN_LABELS[tier]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-target-cycle"
                    className="block text-xs font-semibold text-[#374151] mb-1"
                  >
                    Billing cycle
                  </label>
                  <select
                    id="admin-target-cycle"
                    value={targetCycle}
                    onChange={(e) =>
                      setTargetCycle(e.target.value === 'annual' ? 'annual' : 'monthly')
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual (-15%)</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-target-status"
                  className="block text-xs font-semibold text-[#374151] mb-1"
                >
                  Entitlement status
                </label>
                <select
                  id="admin-target-status"
                  value={targetStatus}
                  onChange={(e) =>
                    setTargetStatus(e.target.value as AdminAccountRow['status'])
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                >
                  <option value="active">Active</option>
                  <option value="free">Free</option>
                  <option value="on_hold">On hold</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={savingEntitlement}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {savingEntitlement && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save plan override</span>
              </button>
            </form>
          </div>

          {/* Second Row: Co-Admin Access Control + Integrations Health */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Co-Admin Access Control */}
            <div className="lg:col-span-7 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Co-admin access grants
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  The founder email is always authorized. Grant verified teammates access to this
                  admin console via Firestore permissions.
                </p>
              </div>

              <form onSubmit={handleGrantAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  aria-label="Co-admin Firebase UID"
                  required
                  value={coAdminUid}
                  onChange={(e) => setCoAdminUid(e.target.value)}
                  placeholder="Firebase UID"
                  className="sm:col-span-4 px-3 py-2 text-xs font-mono bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <input
                  type="email"
                  aria-label="Co-admin email"
                  required
                  value={coAdminEmail}
                  onChange={(e) => setCoAdminEmail(e.target.value)}
                  placeholder="teammate@ranksignal.io"
                  className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <input
                  type="text"
                  aria-label="Admin note"
                  value={coAdminNote}
                  onChange={(e) => setCoAdminNote(e.target.value)}
                  placeholder="Note (optional)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
                <button
                  type="submit"
                  disabled={savingAdminGrant}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0D1520] hover:bg-[#1E293B] disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  {savingAdminGrant ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>Grant</span>
                </button>
              </form>

              <div className="divide-y divide-[#F0E8DE] border border-[#EDE4DA] rounded-xl overflow-hidden">
                {cloudAdmins.length === 0 ? (
                  <div className="p-4 bg-white text-xs text-[#5A6270]">
                    Only the bootstrapped founder account currently holds admin privileges.
                  </div>
                ) : (
                  cloudAdmins.map((grant) => (
                    <div
                      key={grant.uid}
                      className="p-3.5 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0D1520] truncate">
                          {grant.email}
                        </div>
                        <div className="text-[11px] text-[#6B7280] font-mono truncate">
                          {grant.uid}
                          {grant.note ? ` · ${grant.note}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRevokeAdmin(grant.uid, grant.email)}
                        aria-label={`Revoke admin for ${grant.email}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Platform Integrations & Engines Health */}
            <div className="lg:col-span-5 bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0D1520]">
                  Engines &amp; billing status
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6270]">
                  Server secret configuration detected on this runtime.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0D1520]">Lemon Squeezy billing</span>
                  <span
                    className={`font-semibold ${
                      overview?.billingProviders.lemon_squeezy.configured
                        ? 'text-emerald-700'
                        : 'text-[#6B7280]'
                    }`}
                  >
                    {overview?.billingProviders.lemon_squeezy.configured
                      ? 'Configured'
                      : 'Keys not set'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0D1520]">Resend emails &amp; OTP</span>
                  <span
                    className={`font-semibold ${
                      overview?.emailProvider?.configured ? 'text-emerald-700' : 'text-[#6B7280]'
                    }`}
                  >
                    {overview?.emailProvider?.configured ? 'Configured' : 'API key missing'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F0E8DE] space-y-2">
                <div className="text-xs font-semibold text-[#374151]">AI check engines</div>
                <div className="divide-y divide-[#F0E8DE] border border-[#EDE4DA] rounded-xl overflow-hidden">
                  {(overview?.engines ?? []).map((eng) => (
                    <div
                      key={eng.id}
                      className="px-3 py-2 bg-white flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[#0D1520]">{eng.label}</span>
                      <span
                        className={`font-semibold ${
                          eng.configured ? 'text-emerald-700' : 'text-[#6B7280]'
                        }`}
                      >
                        {eng.configured ? 'Ready' : 'Key missing'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Third Row: Send Product / Account Update Email */}
          <form
            onSubmit={handleSendCustomerUpdate}
            className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#0D1520]">
                Send customer update email (Resend)
              </h2>
              <p className="mt-0.5 text-xs text-[#5A6270]">
                Send account upgrades, release notes, or visibility updates directly from RankSignal.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-update-email"
                  className="block text-xs font-semibold text-[#374151] mb-1"
                >
                  Recipient email
                </label>
                <input
                  id="admin-update-email"
                  type="email"
                  required
                  value={updateToEmail}
                  onChange={(e) => setUpdateToEmail(e.target.value)}
                  placeholder={currentUserEmail}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-update-subject"
                  className="block text-xs font-semibold text-[#374151] mb-1"
                >
                  Email subject
                </label>
                <input
                  id="admin-update-subject"
                  type="text"
                  required
                  value={updateSubject}
                  onChange={(e) => setUpdateSubject(e.target.value)}
                  placeholder="New AI search engine coverage in RankSignal"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-update-message"
                className="block text-xs font-semibold text-[#374151] mb-1"
              >
                Message body
              </label>
              <textarea
                id="admin-update-message"
                rows={3}
                required
                value={updateMessage}
                onChange={(e) => setUpdateMessage(e.target.value)}
                placeholder="Share release notes, quota updates, or personalized visibility recommendations..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5DBD0] rounded-xl focus:outline-none focus:border-[#FF5A0A]"
              />
            </div>

            <button
              type="submit"
              disabled={sendingUpdateEmail}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] disabled:opacity-60 rounded-xl cursor-pointer"
            >
              {sendingUpdateEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send update email</span>
            </button>
          </form>

          {/* Fourth Row: Live Preview & Batch Test All 5 Email Templates */}
          {emailPreviews.length > 0 && (
            <div className="bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D1520]">
                    Email templates gallery &amp; inbox test
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6270]">
                    Preview every RankSignal email below. Using{' '}
                    <code className="text-[11px] bg-[#FAF5EF] px-1.5 py-0.5 rounded">
                      {overview?.emailProvider?.fromEmail || 'onboarding@resend.dev'}
                    </code>{' '}
                    lets you test delivery to your Resend account email without a custom domain yet.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={sendingAllSamples}
                  onClick={() => void handleSendAllSampleEmails()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D1520] hover:bg-[#1E293B] disabled:opacity-60 rounded-xl cursor-pointer shrink-0"
                >
                  {sendingAllSamples ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>Send all 5 sample emails to {currentUserEmail}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {emailPreviews.map((tpl) => {
                  const active = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FCEEE2] border-[#FF5A0A]/40 text-[#0D1520]'
                          : 'bg-white border-[#EDE4DA] text-[#4B5563] hover:text-[#0D1520]'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const selectedTemplate =
                  emailPreviews.find((t) => t.id === selectedTemplateId) ?? emailPreviews[0];
                return (
                  <div className="space-y-2.5">
                    <div className="px-3.5 py-2 rounded-xl bg-[#FAF5EF] border border-[#EDE4DA] text-xs text-[#374151]">
                      <span className="font-semibold text-[#0D1520]">Subject:</span>{' '}
                      {selectedTemplate.subject}
                    </div>
                    <iframe
                      title={`Preview of ${selectedTemplate.label}`}
                      srcDoc={selectedTemplate.html}
                      sandbox=""
                      className="w-full h-[460px] rounded-xl border border-[#EDE4DA] bg-[#FBF7F2]"
                    />
                  </div>
                );
              })()}
            </div>
          )}
        </>
      )}
    </div>
  );
}
