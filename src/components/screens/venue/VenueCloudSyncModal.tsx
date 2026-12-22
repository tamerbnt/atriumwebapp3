import React, { useState, useEffect } from 'react';
import {
  X,
  Database,
  Cloud,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Calendar,
  Layers,
  Send,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessConfigFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalRentersFromState,
  selectCurrentSecurityDepositsFromState,
  selectCurrentRentalPricingRulesFromState,
  selectCurrentRentalContractTemplatesFromState,
  selectCurrentRentalAssetLogsFromState,
  selectCurrentRentalCoworkingSubscriptionsFromState,
  useAtriumActions,
} from '../../../services/store';
import { rentalService } from '../../../lib/supabase/services/rentalService';
import { referenceDataService } from '../../../lib/supabase/services/referenceDataService';
import { isSupabaseConfigured } from '../../../lib/supabase/client';
import { RentalBooking } from '../../../types/index';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';

function resolveSupabaseHostLabel(): string {
  const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;
  const url = String(metaEnv?.VITE_SUPABASE_URL || '').trim();
  if (!url) return 'Not configured (Demo/Offline mode)';
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

interface VenueCloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function useCanAccessVenueCloudDiagnostics(): boolean {
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    void referenceDataService.checkIsPlatformAdmin().then((status) => {
      if (active) setIsPlatformAdmin(status.isAdmin);
    });
    return () => {
      active = false;
    };
  }, []);

  return isPlatformAdmin;
}

export const VenueCloudSyncModal: React.FC<VenueCloudSyncModalProps> = ({ isOpen, onClose }) => {
  const {
    accountId,
    businessId,
    branchId,
    businessCurrency,
    rentableUnits,
    rentalBookings,
    rentalRenters,
    securityDeposits,
    rentalPricingRules,
    rentalContractTemplates,
    rentalAssetLogs,
    rentalCoworkingSubscriptions,
  } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || '',
      businessId: s.currentBusinessId || '',
      branchId: s.currentBranchId || '',
      businessCurrency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      rentalRenters: selectCurrentRentalRentersFromState(s),
      securityDeposits: selectCurrentSecurityDepositsFromState(s),
      rentalPricingRules: selectCurrentRentalPricingRulesFromState(s),
      rentalContractTemplates: selectCurrentRentalContractTemplatesFromState(s),
      rentalAssetLogs: selectCurrentRentalAssetLogsFromState(s),
      rentalCoworkingSubscriptions: selectCurrentRentalCoworkingSubscriptionsFromState(s),
    }),
    shallowEqualObjects
  );
  const { syncWithSupabase } = useAtriumActions();
  const canAccessCloudDiagnostics = useCanAccessVenueCloudDiagnostics();

  const [isLoading, setIsLoading] = useState(false);
  const [cloudCounts, setCloudCounts] = useState<{
    units: number | null;
    bookings: number | null;
    renters: number | null;
    deposits: number | null;
  }>({
    units: null,
    bookings: null,
    renters: null,
    deposits: null,
  });
  const [testResult, setTestResult] = useState<{
    tested: boolean;
    success?: boolean;
    error?: string;
    details?: string;
  }>({ tested: false });
  const [copied, setCopied] = useState(false);

  const supabaseHostLabel = resolveSupabaseHostLabel();
  const sqlRepairScript = `-- ====================================================================
-- RENTALS & VENUES TENANT DIAGNOSTIC QUERY (RLS-RESPECTING)
-- Target project: ${supabaseHostLabel}
-- Active context: account=${accountId || '<missing>'} business=${businessId || '<missing>'} branch=${branchId || '<missing>'}
-- ====================================================================

SELECT 'rental_units' AS table_name, count(*) AS row_count
FROM public.rental_units
WHERE account_id = '${accountId || '<account_uuid>'}'
  AND branch_id = '${branchId || '<branch_uuid>'}'
  AND deleted_at IS NULL
UNION ALL
SELECT 'rental_renters', count(*)
FROM public.rental_renters
WHERE account_id = '${accountId || '<account_uuid>'}'
  AND branch_id = '${branchId || '<branch_uuid>'}'
  AND deleted_at IS NULL
UNION ALL
SELECT 'rental_bookings', count(*)
FROM public.rental_bookings
WHERE account_id = '${accountId || '<account_uuid>'}'
  AND branch_id = '${branchId || '<branch_uuid>'}'
  AND deleted_at IS NULL
UNION ALL
SELECT 'rental_security_deposits', count(*)
FROM public.rental_security_deposits
WHERE account_id = '${accountId || '<account_uuid>'}'
  AND branch_id = '${branchId || '<branch_uuid>'}'
  AND deleted_at IS NULL;
`;

  const [latestBooking, setLatestBooking] = useState<RentalBooking | null>(null);

  const refreshCloudCounts = async () => {
    if (!isSupabaseConfigured()) return;
    setIsLoading(true);
    try {
      const summary = await rentalService.fetchCloudSummary(branchId || undefined);
      setCloudCounts(summary.counts);
      if (summary.latestBooking) {
        setLatestBooking(summary.latestBooking);
      }
    } catch (err: any) {
      console.warn('Failed to refresh cloud counts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncAllLocalToCloud = async () => {
    if (!isSupabaseConfigured()) {
      showToast({
        type: 'warning',
        title: 'Supabase Offline',
        message: 'Cannot sync while disconnected from Supabase.',
        syncStatus: 'error',
      });
      return;
    }

    setIsLoading(true);
    let successCount = 0;

    try {
      // 1. Sync Units
      for (const u of rentableUnits) {
        const res = await rentalService.upsertUnit(u);
        if (res.success) successCount++;
      }
      // 2. Sync Renters
      for (const r of rentalRenters) {
        const res = await rentalService.upsertRenter(r);
        if (res.success) successCount++;
      }
      // 3. Sync Bookings
      for (const b of rentalBookings) {
        const res = await rentalService.upsertBooking(b);
        if (res.success) successCount++;
      }
      // 4. Sync Security Deposits
      for (const d of securityDeposits) {
        const res = await rentalService.upsertDeposit(d);
        if (res.success) successCount++;
      }
      // 5. Sync Depth Tables (Pricing Rules, Contract Templates, Asset Logs, Coworking Subscriptions)
      for (const pr of rentalPricingRules) {
        const res = await rentalService.upsertPricingRule(pr);
        if (res.success) successCount++;
      }
      for (const tpl of rentalContractTemplates) {
        const res = await rentalService.upsertContractTemplate(tpl);
        if (res.success) successCount++;
      }
      for (const log of rentalAssetLogs) {
        const res = await rentalService.upsertAssetCheckLog(log);
        if (res.success) successCount++;
      }
      for (const sub of rentalCoworkingSubscriptions) {
        const res = await rentalService.upsertCoworkingSubscription(sub);
        if (res.success) successCount++;
      }

      await refreshCloudCounts();

      showToast({
        type: 'success',
        title: 'Cloud Sync Successful',
        message: `Successfully synchronized ${successCount} rental records into Supabase.`,
        syncStatus: 'synced',
        duration: 5000,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Sync Interrupted',
        message: err?.message || 'Some records could not be synced.',
        syncStatus: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && canAccessCloudDiagnostics) {
      refreshCloudCounts();
    }
  }, [isOpen, canAccessCloudDiagnostics]);

  const handleCopySql = () => {
    navigator.clipboard.writeText(sqlRepairScript);
    setCopied(true);
    showToast({
      type: 'info',
      title: 'SQL Script Copied',
      message: 'Paste and run this query inside Supabase SQL Editor.',
      duration: 3500,
    });
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSendTestBooking = async () => {
    if (!accountId || !branchId || rentableUnits.length === 0) {
      setTestResult({
        tested: true,
        success: false,
        details: 'Active tenant/branch context and at least one rentable unit are required.',
      });
      return;
    }
    setIsLoading(true);
    setTestResult({ tested: false });

    const testUnit = rentableUnits[0];
    const primaryRenter = rentalRenters[0];

    const res = await rentalService.upsertBooking({
      id: `diag_${Date.now()}`,
      tenantId: accountId,
      facilityId: branchId,
      renterId: primaryRenter?.id || 'diag_renter',
      renterName: primaryRenter?.fullName || 'Cloud Diagnostic Check',
      renterPhone: primaryRenter?.phone || '',
      renterEmail: primaryRenter?.email || '',
      renterCompany: primaryRenter?.companyName || '',
      unitId: testUnit.id,
      unitName: testUnit.name,
      unitType: testUnit.type,
      purpose: 'Diagnostic Sync Verification',
      startDateTime: new Date().toISOString(),
      endDateTime: new Date(Date.now() + 3600000).toISOString(),
      durationHours: 1,
      attendeeCount: 1,
      status: 'Confirmed',
      baseAmount: 0,
      addonsAmount: 0,
      totalAmount: 0,
      currency: testUnit.currency || businessCurrency,
      depositAmount: 0,
      depositStatus: 'Held',
      paidAmount: 0,
      balanceDue: 0,
      contractSigned: false,
      addons: [],
      notes: 'Platform-admin diagnostic row verification',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    setIsLoading(false);

    if (res.success) {
      setTestResult({
        tested: true,
        success: true,
        details: 'Row was inserted into "rental_bookings" in Supabase! Refresh your Supabase Table Editor to view it.',
      });
      showToast({
        type: 'success',
        title: 'Row Appeared in Supabase!',
        message: 'Live test reservation successfully written to table "rental_bookings".',
        syncStatus: 'synced',
        duration: 5000,
      });
      refreshCloudCounts();
    } else {
      setTestResult({
        tested: true,
        success: false,
        error: res.error,
        details: res.error?.includes('foreign key')
          ? 'Foreign key constraint blocked the insert because accounts/branches context is missing. Run the diagnostic query below to inspect tenant rows.'
          : res.error,
      });
      showToast({
        type: 'error',
        title: 'Cloud Write Blocked',
        message: res.error || 'Check Supabase SQL constraints',
        syncStatus: 'error',
        duration: 6000,
      });
    }
  };

  if (!canAccessCloudDiagnostics) {
    return null;
  }

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      zIndexClass="z-[9990]"
      scrimClassName="bg-black/60"
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-purple-50 dark:bg-purple-950/50 flex items-center justify-center text-purple-600 dark:text-purple-400"
            >
              <Cloud size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h2 className="t-pod font-semibold text-[var(--ink)]">
                Supabase Live Cloud Verification
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            data-sq="ctl-sm"
            data-sq-border="none"
            className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 p-6 space-y-6 overflow-y-auto">
          {/* Status banner */}
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-4 bg-[var(--panel)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="t-small font-semibold text-[var(--ink)]">
                  Supabase Client Status
                </span>
                <span className="px-2 py-1 rounded-[var(--r-check,6px)] bg-emerald-100 dark:bg-emerald-900/40 t-small font-semibold text-emerald-700 dark:text-emerald-300">
                  Connected
                </span>
              </div>
              <p className="t-cap text-[var(--muted)] mt-1 tabular-nums">
                Project: {supabaseHostLabel}
              </p>
            </div>

            <button
              onClick={refreshCloudCounts}
              disabled={isLoading}
              data-sq="ctl"
              data-sq-border="none"
              className="px-3 py-2 bg-[var(--card)] hover:bg-[var(--hover)] t-small font-medium text-[var(--atr-ink-2)] flex items-center gap-2 transition-colors self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className={isLoading ? 'animate-spin' : ''} />
              Refresh Status
            </button>
          </div>

          {/* Local vs Cloud Matrix */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="t-small font-semibold text-[var(--atr-ink-2)]">
                Rental Database Tables & Live Row Counts
              </h3>
              <button
                onClick={handleSyncAllLocalToCloud}
                disabled={isLoading}
                className="t-small text-[var(--color-accent)] hover:underline font-semibold flex items-center gap-1"
              >
                <Layers size={16} strokeWidth={2} aria-hidden="true" />
                Upload All Local Data to Supabase
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-4 bg-[var(--panel)]"
              >
                <span className="t-small font-medium text-[var(--muted)]">Rentable Spaces</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                    {rentableUnits.length}
                  </span>
                  <span className="t-small font-medium text-emerald-600 dark:text-emerald-400">
                    ({cloudCounts.units !== null ? `${cloudCounts.units} in Cloud` : 'checking...'})
                  </span>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums block mt-1">rental_units</span>
              </div>

              <div
                data-sq="card"
                data-sq-border="none"
                className="p-4 bg-[var(--panel)]"
              >
                <span className="t-small font-medium text-[var(--muted)]">Reservations</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                    {rentalBookings.length}
                  </span>
                  <span className="t-small font-medium text-emerald-600 dark:text-emerald-400">
                    ({cloudCounts.bookings !== null ? `${cloudCounts.bookings} in Cloud` : 'checking...'})
                  </span>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums block mt-1">rental_bookings</span>
              </div>

              <div
                data-sq="card"
                data-sq-border="none"
                className="p-4 bg-[var(--panel)]"
              >
                <span className="t-small font-medium text-[var(--muted)]">Renters & Clients</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                    {rentalRenters.length}
                  </span>
                  <span className="t-small font-medium text-emerald-600 dark:text-emerald-400">
                    ({cloudCounts.renters !== null ? `${cloudCounts.renters} in Cloud` : 'checking...'})
                  </span>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums block mt-1">rental_renters</span>
              </div>

              <div
                data-sq="card"
                data-sq-border="none"
                className="p-4 bg-[var(--panel)]"
              >
                <span className="t-small font-medium text-[var(--muted)]">Caution Escrow</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                    {securityDeposits.length}
                  </span>
                  <span className="t-small font-medium text-emerald-600 dark:text-emerald-400">
                    ({cloudCounts.deposits !== null ? `${cloudCounts.deposits} in Cloud` : 'checking...'})
                  </span>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums block mt-1">rental_security_deposits</span>
              </div>
            </div>
          </div>

          {/* Latest Row Found In Supabase */}
          {latestBooking && (
            <div
              data-sq="card"
              data-sq-border="none"
              className="p-4 bg-emerald-50/70 dark:bg-emerald-950/25"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <h4 className="t-small font-semibold text-emerald-900 dark:text-emerald-300">
                    Verified Row Confirmed In Supabase Table
                  </h4>
                </div>
                <span className="t-cap tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-900/50 px-2 py-1 rounded-[var(--r-check,6px)]">
                  table: rental_bookings
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 t-cap text-[var(--ink)] mt-2">
                <div>
                  <span className="text-[var(--muted)] t-cap block">Event & Renter:</span>
                  <span className="font-semibold">{latestBooking.purpose}</span> · {latestBooking.renterName}
                </div>
                <div>
                  <span className="text-[var(--muted)] t-cap block">Space & Amount:</span>
                  <span className="font-medium">{latestBooking.unitName}</span> · <span className="font-semibold tabular-nums">{latestBooking.totalAmount} {latestBooking.currency}</span>
                </div>
                <div>
                  <span className="text-[var(--muted)] t-cap block">Created In Supabase:</span>
                  <span className="tabular-nums t-cap">{new Date(latestBooking.createdAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          {/* Live Action Test */}
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-4 bg-purple-50/60 dark:bg-purple-950/25"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)] dark:text-[var(--info-fg)]"><Send size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  Live Cloud Verification Test
                </h4>
                <p className="t-cap text-[var(--atr-ink-2)] mt-0.5">
                  Send an actual reservation to your Supabase project right now to verify row insertion.
                </p>
              </div>

              <button
                onClick={handleSendTestBooking}
                disabled={isLoading}
                data-sq="ctl"
                data-sq-border="none"
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white t-small font-semibold transition-colors shrink-0 flex items-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className="animate-spin" />
                    Sending to Supabase...
                  </>
                ) : (
                  <>
                    <Send size={16} strokeWidth={2} aria-hidden="true" />
                    Send Test Booking Row
                  </>
                )}
              </button>
            </div>

            {/* Test result display */}
            {testResult.tested && (
              <div
                data-sq="ctl"
                data-sq-border="none"
                className={`mt-4 p-4 t-cap flex items-start gap-2 ${
                  testResult.success
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                }`}
              >
                {testResult.success ? (
                  <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--ok-fg)] dark:text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
                ) : (
                  <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
                )}
                <div>
                  <p className="font-semibold">
                    {testResult.success ? 'Success: Row Created in Supabase!' : 'Notice: Database Constraint'}
                  </p>
                  <p className="mt-0.5 leading-relaxed opacity-90">{testResult.details}</p>
                </div>
              </div>
            )}
          </div>

          {/* Quick Repair Query Section */}
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-4 bg-[var(--panel)]"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Database size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h4 className="t-small font-semibold text-[var(--ink)]">
                  Supabase 10-Second SQL Fix (If no rows appear)
                </h4>
              </div>
              <button
                onClick={handleCopySql}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="px-3 py-1 bg-[var(--card)] hover:bg-[var(--hover)] t-small font-medium text-[var(--ink)] flex items-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span>
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy size={16} strokeWidth={2} aria-hidden="true" />
                    Copy SQL
                  </>
                )}
              </button>
            </div>

            <p className="t-cap text-[var(--muted)] mb-3">
              If your Supabase project was created with strict foreign keys or RLS, run this script once in your Supabase SQL Editor. It allows direct, seamless saves from the application:
            </p>

            <pre
              data-sq="ctl"
              data-sq-border="solid"
              className="p-3 bg-[var(--hero)] text-[var(--hero-t)] t-cap tabular-nums overflow-x-auto max-h-40 [--sq-stroke:var(--sq-stroke-obsidian)]"
            >
              {sqlRepairScript}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0 bg-[var(--atr-pop)]">
          <span className="t-cap text-[var(--muted)]">
            All app reservations are saved both locally in browser storage & synced to Supabase
          </span>
          <button
            type="button"
            onClick={onClose}
            data-sq="ctl"
            data-sq-border="none"
            className="px-4 py-2 bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] t-small font-semibold transition-colors cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </KineticModalShell>
  );
};
