import React from 'react';
import {
  SkeletonBox,
  SkeletonText,
  SkeletonCircle,
  SkeletonButton,
} from './SkeletonPrimitives';
import {
  SkeletonTable,
  SkeletonCardGrid,
  SkeletonKanbanPipeline,
  SkeletonSchedulerView,
  SkeletonCalendarTimeline,
  SkeletonPosRegister,
  SkeletonChart,
  SkeletonKpiGrid,
} from './StructuralSkeletons';

// ============================================================================
// Shared Light/Dark & Dark-Binder Helpers (CSS-mask only inside role="status")
// ============================================================================

const BinderBar: React.FC<{
  width?: string | number;
  height?: number;
  className?: string;
  rounded?: string;
}> = ({ width = '100%', height = 14, className = '', rounded = 'rounded-md' }) => (
  <div
    aria-hidden="true"
    style={{
      width: typeof width === 'number' ? `${width}px` : width,
      height: `${height}px`,
    }}
    className={`relative overflow-hidden bg-white/[0.08] ${rounded} ${className}`}
  >
    <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent animate-shimmer pointer-events-none" />
  </div>
);

const BinderCard: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-2xl bg-[color-mix(in_srgb,var(--hero-base,var(--hero))_88%,#fff)] border border-[var(--hero-line)] p-3.5 flex flex-col gap-2.5 ${className}`}
  >
    {children}
  </div>
);

// ============================================================================
// Tier A1: Binder Drawer Dark-Surface Skeletons (#0A0A0A surface)
// ============================================================================

export type BinderTabSkeletonKind =
  | 'overview'
  | 'access'
  | 'billing'
  | 'crm360'
  | 'payroll'
  | 'history'
  | 'details'
  | 'default';

export const BinderTabSkeleton: React.FC<{ kind?: string }> = ({ kind = 'overview' }) => {
  const k = kind.toLowerCase();

  if (k === 'access' || k === 'pass' || k === 'badges' || k === 'credentials') {
    return (
      <div role="status" aria-label="Loading access pass" className="flex flex-col gap-4">
        <span className="sr-only">Loading access tab...</span>
        <BinderCard>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl bg-white/[0.08] shrink-0 overflow-hidden relative">
                <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent animate-shimmer" />
              </div>
              <div className="flex flex-col gap-2">
                <BinderBar width={130} height={14} />
                <BinderBar width={95} height={11} />
                <BinderBar width={70} height={20} rounded="rounded-full" />
              </div>
            </div>
            <BinderBar width={74} height={32} rounded="rounded-lg" />
          </div>
        </BinderCard>
        <BinderCard>
          <BinderBar width={120} height={12} />
          <div className="grid grid-cols-2 gap-2.5">
            <BinderBar height={52} rounded="rounded-xl" />
            <BinderBar height={52} rounded="rounded-xl" />
          </div>
        </BinderCard>
        <BinderCard>
          <BinderBar width={140} height={12} />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-2 border-t border-white/[0.05]">
              <div className="flex items-center gap-2.5">
                <BinderBar width={28} height={28} rounded="rounded-full" />
                <div className="flex flex-col gap-1.5">
                  <BinderBar width={110} height={12} />
                  <BinderBar width={75} height={10} />
                </div>
              </div>
              <BinderBar width={52} height={12} />
            </div>
          ))}
        </BinderCard>
      </div>
    );
  }

  if (k === 'billing' || k === 'finance' || k === 'invoices' || k === 'payments' || k === 'payroll') {
    return (
      <div role="status" aria-label="Loading billing" className="flex flex-col gap-4">
        <span className="sr-only">Loading billing tab...</span>
        <div className="grid grid-cols-2 gap-2.5">
          <BinderCard>
            <BinderBar width="55%" height={11} />
            <BinderBar width="78%" height={22} />
            <BinderBar width="42%" height={10} />
          </BinderCard>
          <BinderCard>
            <BinderBar width="55%" height={11} />
            <BinderBar width="72%" height={22} />
            <BinderBar width="48%" height={10} />
          </BinderCard>
        </div>
        <BinderCard>
          <div className="flex items-center justify-between">
            <BinderBar width={130} height={13} />
            <BinderBar width={86} height={28} rounded="rounded-lg" />
          </div>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-2.5 border-t border-white/[0.05]">
              <div className="flex flex-col gap-1.5">
                <BinderBar width={125} height={13} />
                <BinderBar width={85} height={10} />
              </div>
              <div className="flex items-center gap-2">
                <BinderBar width={64} height={14} />
                <BinderBar width={48} height={20} rounded="rounded-full" />
              </div>
            </div>
          ))}
        </BinderCard>
      </div>
    );
  }

  if (k === 'crm360' || k === 'crm' || k === 'notes' || k === 'activity' || k === 'history') {
    return (
      <div role="status" aria-label="Loading CRM timeline" className="flex flex-col gap-4">
        <span className="sr-only">Loading timeline tab...</span>
        <BinderCard>
          <div className="flex items-center justify-between">
            <BinderBar width={120} height={13} />
            <BinderBar width={70} height={20} rounded="rounded-full" />
          </div>
          <BinderBar height={64} rounded="rounded-xl" />
          <div className="flex justify-end gap-2">
            <BinderBar width={82} height={32} rounded="rounded-lg" />
          </div>
        </BinderCard>
        <BinderCard>
          <BinderBar width={110} height={12} />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-3 py-2 border-t border-white/[0.05]">
              <BinderBar width={10} height={10} rounded="rounded-full" className="mt-1 shrink-0" />
              <div className="flex-1 flex flex-col gap-1.5">
                <BinderBar width="72%" height={12} />
                <BinderBar width="48%" height={10} />
              </div>
            </div>
          ))}
        </BinderCard>
      </div>
    );
  }

  // Default / Overview drawer skeleton
  return (
    <div role="status" aria-label="Loading drawer overview" className="flex flex-col gap-4">
      <span className="sr-only">Loading overview tab...</span>
      <div className="grid grid-cols-2 gap-2.5">
        <BinderCard>
          <BinderBar width="45%" height={11} />
          <BinderBar width="72%" height={18} />
        </BinderCard>
        <BinderCard>
          <BinderBar width="48%" height={11} />
          <BinderBar width="65%" height={18} />
        </BinderCard>
      </div>
      <BinderCard>
        <BinderBar width="38%" height={12} />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-t border-white/[0.05]">
            <BinderBar width="36%" height={12} />
            <BinderBar width="44%" height={13} />
          </div>
        ))}
      </BinderCard>
      <BinderCard>
        <BinderBar width="42%" height={12} />
        <BinderBar height={58} rounded="rounded-xl" />
      </BinderCard>
    </div>
  );
};

// ============================================================================
// Tier A2: Settings Screen Tab-Specific Skeletons (All 12 Tabs)
// ============================================================================

export const SettingsTabSkeleton: React.FC<{ tab: string }> = ({ tab }) => {
  switch (tab) {
    case 'preferences':
      return (
        <div role="status" aria-label="Loading workspace preferences" className="flex flex-col gap-[var(--pod-gap,16px)]">
          <span className="sr-only">Loading preferences...</span>
          {/* Panel 1: Language & Localization */}
          <div data-sq="panel" className="bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]">
            <div className="flex items-center justify-between px-3 py-2">
              <div className="flex items-center gap-3">
                <SkeletonBox width={40} height={40} sq="tile" />
                <div className="flex flex-col gap-1.5">
                  <SkeletonText size="base" width={180} />
                  <SkeletonText size="xs" width={260} />
                </div>
              </div>
              <SkeletonBox width={120} height={24} rounded="rounded-full" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--card-gap,12px)]">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-5 bg-[var(--card)] flex flex-col gap-2">
                  <SkeletonText size="base" width="50%" />
                  <SkeletonText size="xs" width="75%" />
                </div>
              ))}
            </div>
          </div>

          {/* Panel 2: Theme */}
          <div data-sq="panel" className="bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]">
            <div className="flex items-center justify-between px-3 py-2">
              <div className="flex items-center gap-3">
                <SkeletonBox width={40} height={40} sq="tile" />
                <div className="flex flex-col gap-1.5">
                  <SkeletonText size="base" width={160} />
                  <SkeletonText size="xs" width={220} />
                </div>
              </div>
              <SkeletonBox width={48} height={28} rounded="rounded-full" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--card-gap,12px)]">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-5 bg-[var(--card)] flex flex-col gap-2">
                  <SkeletonBox width={40} height={40} sq="tile" />
                  <SkeletonText size="base" width="42%" />
                  <SkeletonText size="xs" width="70%" />
                </div>
              ))}
            </div>
          </div>

          {/* Panel 3: Density & Layout */}
          <div data-sq="panel" className="bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]">
            <div data-sq="card" className="p-5 bg-[var(--card)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <SkeletonBox width={32} height={32} sq="ctl-sm" />
                <div className="flex flex-col gap-1.5">
                  <SkeletonText size="sm" width={140} />
                  <SkeletonText size="xs" width={200} />
                </div>
              </div>
              <SkeletonBox width={240} height={40} sq="ctl" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--card-gap,12px)]">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-5 bg-[var(--card)]/70 flex flex-col gap-2">
                  <SkeletonText size="sm" width="55%" />
                  <SkeletonText size="xs" width="85%" />
                </div>
              ))}
            </div>
          </div>
        </div>
      );

    case 'business_fiscal':
      return (
        <div role="status" aria-label="Loading business and fiscal settings" className="flex flex-col gap-[var(--pod-gap,16px)]">
          <span className="sr-only">Loading business & fiscal settings...</span>
          <div data-sq="panel" className="bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]">
            <div className="flex items-center gap-3 px-3 py-2">
              <SkeletonBox width={48} height={48} sq="tile" />
              <div className="flex flex-col gap-1.5">
                <SkeletonText size="lg" width={220} />
                <SkeletonText size="xs" width={280} />
              </div>
            </div>
            <div data-sq="card" className="p-5 bg-[var(--card)] grid grid-cols-1 md:grid-cols-2 gap-4">
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
            </div>
            <div data-sq="card" className="p-5 bg-[var(--card)] grid grid-cols-2 md:grid-cols-4 gap-3">
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
              <SkeletonBox height={44} sq="ctl" />
            </div>
          </div>
          <div data-sq="panel" className="bg-[var(--pod)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SkeletonBox height={56} sq="card" />
              <SkeletonBox height={56} sq="card" />
            </div>
          </div>
        </div>
      );

    case 'formules':
      return (
        <div role="status" aria-label="Loading plans and formulas" className="flex flex-col gap-4">
          <span className="sr-only">Loading formulas...</span>
          <div data-sq="card" className="p-4 bg-[var(--card)] flex items-center justify-between gap-3">
            <SkeletonBox width={240} height={40} sq="ctl" />
            <div className="flex gap-2">
              <SkeletonBox width={180} height={40} sq="ctl" />
              <SkeletonButton width={120} height={40} />
            </div>
          </div>
          <SkeletonCardGrid count={6} />
        </div>
      );

    case 'reminders':
      return (
        <div role="status" aria-label="Loading reminders" className="flex flex-col gap-4">
          <span className="sr-only">Loading reminders...</span>
          <div data-sq="panel" className="bg-[var(--pod)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <SkeletonText size="lg" width={200} />
              <SkeletonButton width={130} height={36} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-4 bg-[var(--card)] flex items-center justify-between">
                  <div className="flex flex-col gap-1.5 w-2/3">
                    <SkeletonText size="sm" width="70%" />
                    <SkeletonText size="xs" width="90%" />
                  </div>
                  <SkeletonBox width={46} height={26} rounded="rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      );

    case 'roles_access':
    case 'security_rbac':
      return <SecurityRbacTabSkeleton subTab="roles" />;

    case 'platform_governance':
      return <PlatformGovernanceTabSkeleton subTab="approvals" />;

    case 'license':
      return (
        <div role="status" aria-label="Loading license and entitlements" className="flex flex-col gap-4">
          <span className="sr-only">Loading license...</span>
          <div data-sq="panel" className="bg-[var(--pod)] p-5 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row justify-between gap-4">
              <div className="flex flex-col gap-2">
                <SkeletonBox width={130} height={22} rounded="rounded-full" />
                <SkeletonText size="2xl" width={200} />
                <SkeletonText size="xs" width={180} />
              </div>
              <div className="flex gap-2">
                <SkeletonButton width={130} height={40} />
                <SkeletonButton width={140} height={40} />
              </div>
            </div>
            <SkeletonBox height={68} sq="card" />
            <SkeletonKpiGrid count={4} />
          </div>
        </div>
      );

    case 'cloud_backup':
      return (
        <div role="status" aria-label="Loading cloud sync and backup" className="flex flex-col gap-4">
          <span className="sr-only">Loading cloud & backup...</span>
          <div data-sq="panel" className="bg-[var(--pod)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <SkeletonBox width={40} height={40} sq="tile" />
                <div className="flex flex-col gap-1.5">
                  <SkeletonText size="base" width={170} />
                  <SkeletonText size="xs" width={240} />
                </div>
              </div>
              <div className="flex gap-2">
                <SkeletonButton width={100} height={32} />
                <SkeletonButton width={110} height={32} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-5 bg-[var(--card)] flex flex-col gap-2">
                  <SkeletonText size="xs" width="45%" />
                  <SkeletonText size="base" width="65%" />
                  <SkeletonText size="xs" width="50%" />
                </div>
              ))}
            </div>
          </div>
          <div data-sq="panel" className="bg-[var(--pod)] p-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} data-sq="card" className="p-4 bg-[var(--card)] flex flex-col gap-2">
                  <SkeletonText size="xs" width="55%" />
                  <SkeletonText size="base" width="70%" />
                </div>
              ))}
            </div>
          </div>
        </div>
      );

    case 'branches_devices':
    default:
      return (
        <div role="status" aria-label="Loading branches and devices" className="flex flex-col gap-4">
          <span className="sr-only">Loading branches & devices...</span>
          <div data-sq="panel" className="bg-[var(--pod)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex flex-col gap-1.5">
                <SkeletonText size="lg" width={180} />
                <SkeletonText size="xs" width={260} />
              </div>
              <SkeletonButton width={130} height={36} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SkeletonBox height={110} sq="card" />
              <SkeletonBox height={110} sq="card" />
            </div>
          </div>
          <SkeletonTable rowCount={4} />
        </div>
      );
  }
};

// ============================================================================
// Tier A3: Enterprise & Common Workspace Tab Skeletons
// ============================================================================

export const BiAnalyticsTabSkeleton: React.FC<{ subTab: string }> = ({ subTab }) => {
  if (subTab === 'overview') {
    return (
      <div role="status" aria-label="Loading BI overview" className="flex flex-col gap-5">
        <span className="sr-only">Loading BI overview...</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              data-sq="card"
              className="p-4 bg-[var(--card)] border border-[var(--line)] flex flex-col gap-3 min-h-[146px]"
            >
              <div className="flex items-start justify-between">
                <div className="flex flex-col gap-1.5 w-2/3">
                  <SkeletonText size="xs" width="45%" />
                  <SkeletonText size="sm" width="75%" />
                </div>
                <SkeletonBox width={54} height={22} rounded="rounded-lg" />
              </div>
              <SkeletonText size="2xl" width="55%" />
              <div className="pt-2 border-t border-[var(--line)] flex justify-between">
                <SkeletonText size="xs" width="38%" />
                <SkeletonText size="xs" width="26%" />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChart height={240} />
          <SkeletonChart height={240} />
        </div>
      </div>
    );
  }
  if (subTab === 'branches') {
    return (
      <div role="status" aria-label="Loading branch comparison" className="flex flex-col gap-4">
        <span className="sr-only">Loading branch analytics...</span>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChart height={260} />
          <SkeletonChart height={260} />
        </div>
        <SkeletonTable rowCount={5} />
      </div>
    );
  }
  if (subTab === 'finance') {
    return (
      <div role="status" aria-label="Loading workspace finance" className="flex flex-col gap-4">
        <span className="sr-only">Loading finance...</span>
        <div className="flex items-center justify-between gap-2">
          <SkeletonBox width={260} height={34} rounded="rounded-full" />
        </div>
        <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
        <SkeletonTable rowCount={6} />
      </div>
    );
  }
  if (subTab === 'operations') {
    return (
      <div role="status" aria-label="Loading workspace operations" className="flex flex-col gap-4">
        <span className="sr-only">Loading operations...</span>
        <SkeletonBox width={340} height={34} rounded="rounded-full" />
        <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
        <SkeletonTable rowCount={6} />
      </div>
    );
  }
  if (subTab === 'strategy') {
    return (
      <div role="status" aria-label="Loading workspace strategy" className="flex flex-col gap-4">
        <span className="sr-only">Loading strategy...</span>
        <SkeletonBox width={240} height={34} rounded="rounded-full" />
        <SkeletonCardGrid count={3} />
        <SkeletonTable rowCount={4} showHeaderControls={false} />
      </div>
    );
  }
  if (subTab === 'registry') {
    return (
      <div role="status" aria-label="Loading metric registry" className="flex flex-col gap-4">
        <span className="sr-only">Loading registry...</span>
        <SkeletonTable rowCount={7} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading scheduled digests" className="flex flex-col gap-4">
      <span className="sr-only">Loading scheduled reports...</span>
      <SkeletonCardGrid count={3} />
      <SkeletonTable rowCount={4} showHeaderControls={false} />
    </div>
  );
};

export const ScfAccountingTabSkeleton: React.FC<{ subTab: string }> = ({ subTab }) => {
  if (subTab === 'g50_aid' || subTab === 'periods_chart') {
    return (
      <div role="status" aria-label="Loading fiscal and period panels" className="flex flex-col gap-4">
        <span className="sr-only">Loading accounting section...</span>
        <SkeletonKpiGrid count={4} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonBox height={180} sq="card" />
          <SkeletonBox height={180} sq="card" />
        </div>
        <SkeletonTable rowCount={5} showHeaderControls={false} />
      </div>
    );
  }
  if (subTab === 'reconciliation') {
    return (
      <div role="status" aria-label="Loading bank reconciliation" className="flex flex-col gap-4">
        <span className="sr-only">Loading reconciliation...</span>
        <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonTable rowCount={5} />
          <SkeletonTable rowCount={5} />
        </div>
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading accounting ledger" className="flex flex-col gap-4">
      <span className="sr-only">Loading accounting ledger...</span>
      <SkeletonKpiGrid count={4} />
      <SkeletonTable rowCount={7} />
    </div>
  );
};

export const WmsTabSkeleton: React.FC<{ subTab: string }> = ({ subTab }) => {
  if (subTab === 'rules_landed' || subTab === 'consignment') {
    return (
      <div role="status" aria-label="Loading warehouse rules" className="flex flex-col gap-4">
        <span className="sr-only">Loading warehouse rules...</span>
        <SkeletonCardGrid count={3} />
        <SkeletonTable rowCount={5} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading warehouse stock lots" className="flex flex-col gap-4">
      <span className="sr-only">Loading warehouse inventory...</span>
      <SkeletonKpiGrid count={4} />
      <SkeletonTable rowCount={6} />
    </div>
  );
};

export const SecurityRbacTabSkeleton: React.FC<{ subTab: string }> = ({ subTab }) => {
  if (subTab === 'audit' || subTab === 'sessions') {
    return (
      <div role="status" aria-label="Loading security audit" className="flex flex-col gap-4">
        <span className="sr-only">Loading security audit...</span>
        <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
        <SkeletonTable rowCount={7} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading security settings" className="flex flex-col gap-4">
      <span className="sr-only">Loading security settings...</span>
      <div data-sq="panel" className="bg-[var(--pod)] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SkeletonText size="lg" width={200} />
          <div className="flex gap-2">
            <SkeletonBox width={150} height={36} sq="ctl" />
            <SkeletonButton width={110} height={36} />
          </div>
        </div>
        <SkeletonTable rowCount={6} showHeaderControls={false} />
      </div>
    </div>
  );
};

export const PlatformGovernanceTabSkeleton: React.FC<{ subTab: string }> = ({ subTab }) => {
  if (subTab === 'attachments') {
    return (
      <div role="status" aria-label="Loading attachments" className="flex flex-col gap-4">
        <span className="sr-only">Loading attachments...</span>
        <SkeletonCardGrid count={6} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading governance registry" className="flex flex-col gap-4">
      <span className="sr-only">Loading governance...</span>
      <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
      <SkeletonTable rowCount={6} />
    </div>
  );
};

export const TasksTabSkeleton: React.FC<{ tab: string; viewMode?: string }> = ({
  tab,
  viewMode = 'list',
}) => {
  if (tab === 'automations') {
    return (
      <div role="status" aria-label="Loading task automations" className="flex flex-col gap-4">
        <span className="sr-only">Loading automations...</span>
        <SkeletonCardGrid count={4} />
      </div>
    );
  }
  if (viewMode === 'calendar') {
    return <SkeletonCalendarTimeline />;
  }
  if (viewMode === 'grid') {
    return (
      <div role="status" aria-label="Loading task cards" className="flex flex-col gap-4">
        <span className="sr-only">Loading task grid...</span>
        <SkeletonCardGrid count={6} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading tasks list" className="flex flex-col gap-4">
      <span className="sr-only">Loading tasks...</span>
      <SkeletonTable rowCount={6} />
    </div>
  );
};

export const WebsiteStudioTabSkeleton: React.FC<{ tab: string }> = ({ tab }) => {
  if (tab === 'design') {
    return (
      <div role="status" aria-label="Loading website design studio" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <span className="sr-only">Loading design studio...</span>
        <div className="lg:col-span-5 flex flex-col gap-3">
          <SkeletonBox height={180} sq="card" />
          <SkeletonBox height={160} sq="card" />
        </div>
        <div className="lg:col-span-7">
          <SkeletonBox height={420} sq="panel" />
        </div>
      </div>
    );
  }
  if (tab === 'catalog') {
    return (
      <div role="status" aria-label="Loading website catalog" className="flex flex-col gap-4">
        <span className="sr-only">Loading catalog...</span>
        <SkeletonCardGrid count={6} />
      </div>
    );
  }
  if (tab === 'inbox') {
    return (
      <div role="status" aria-label="Loading website requests inbox" className="flex flex-col gap-4">
        <span className="sr-only">Loading inbox...</span>
        <SkeletonTable rowCount={6} />
      </div>
    );
  }
  if (tab === 'analytics') {
    return (
      <div role="status" aria-label="Loading website analytics" className="flex flex-col gap-4">
        <span className="sr-only">Loading analytics...</span>
        <SkeletonKpiGrid count={3} columns="grid-cols-1 sm:grid-cols-3" />
        <SkeletonChart height={280} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading website overview" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <span className="sr-only">Loading website overview...</span>
      <div className="lg:col-span-2">
        <SkeletonBox height={280} sq="card" />
      </div>
      <div>
        <SkeletonBox height={280} sq="card" />
      </div>
    </div>
  );
};

// ============================================================================
// Tier B: Mapped Vertical Structural Templates
// ============================================================================

export type VerticalTabSkeletonPreset =
  | 'collection_table'
  | 'collection_grid'
  | 'kanban'
  | 'scheduler'
  | 'timeline'
  | 'kiosk'
  | 'split_workspace'
  | 'checklist_audit'
  | 'form_cards'
  | 'analytics_charts'
  | 'finance_ledger'
  | 'scanner_intake';

export const VerticalTabSkeleton: React.FC<{
  preset: VerticalTabSkeletonPreset;
  rowCount?: number;
  cardCount?: number;
}> = ({ preset, rowCount = 6, cardCount = 6 }) => {
  switch (preset) {
    case 'collection_grid':
      return (
        <div role="status" aria-label="Loading card collection" className="flex flex-col gap-4">
          <span className="sr-only">Loading grid view...</span>
          <div data-sq="card" className="p-3 bg-[var(--card)] flex items-center justify-between gap-3">
            <SkeletonBox width={220} height={40} sq="ctl" />
            <div className="flex gap-2">
              <SkeletonBox width={110} height={40} sq="ctl" />
              <SkeletonBox width={88} height={40} sq="ctl" />
            </div>
          </div>
          <SkeletonCardGrid count={cardCount} />
        </div>
      );

    case 'kanban':
      return <SkeletonKanbanPipeline />;

    case 'scheduler':
      return <SkeletonSchedulerView />;

    case 'timeline':
      return <SkeletonCalendarTimeline />;

    case 'kiosk':
      return <SkeletonPosRegister />;

    case 'split_workspace':
      return (
        <div role="status" aria-label="Loading split workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <span className="sr-only">Loading split workspace...</span>
          <div className="lg:col-span-4 flex flex-col gap-2.5">
            <SkeletonBox height={40} sq="ctl" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} data-sq="card" className="p-3.5 bg-[var(--card)] flex items-center gap-3">
                <SkeletonCircle size={36} />
                <div className="flex-1 flex flex-col gap-1.5">
                  <SkeletonText size="sm" width="75%" />
                  <SkeletonText size="xs" width="50%" />
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div data-sq="card" className="p-5 bg-[var(--card)] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <SkeletonText size="lg" width="40%" />
                <SkeletonButton width={110} height={36} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <SkeletonBox height={72} sq="ctl" />
                <SkeletonBox height={72} sq="ctl" />
                <SkeletonBox height={72} sq="ctl" />
              </div>
            </div>
            <SkeletonTable rowCount={4} showHeaderControls={false} />
          </div>
        </div>
      );

    case 'checklist_audit':
      return (
        <div role="status" aria-label="Loading inspection checklist" className="flex flex-col gap-4">
          <span className="sr-only">Loading checklist...</span>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} data-sq="panel" className="p-4 bg-[var(--pod)] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <SkeletonText size="base" width={190} />
                <SkeletonBox width={72} height={24} rounded="rounded-full" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <SkeletonBox height={52} sq="card" />
                <SkeletonBox height={52} sq="card" />
              </div>
            </div>
          ))}
        </div>
      );

    case 'form_cards':
      return (
        <div role="status" aria-label="Loading form section" className="flex flex-col gap-3.5">
          <span className="sr-only">Loading form section...</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <SkeletonText size="xs" width="38%" />
                <SkeletonBox height={42} sq="ctl" />
              </div>
            ))}
          </div>
          <SkeletonBox height={96} sq="ctl" />
        </div>
      );

    case 'analytics_charts':
      return (
        <div role="status" aria-label="Loading analytics tab" className="flex flex-col gap-4">
          <span className="sr-only">Loading analytics...</span>
          <SkeletonKpiGrid count={4} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SkeletonChart height={250} />
            <SkeletonChart height={250} />
          </div>
        </div>
      );

    case 'finance_ledger':
      return (
        <div role="status" aria-label="Loading financial register" className="flex flex-col gap-4">
          <span className="sr-only">Loading financial register...</span>
          <SkeletonKpiGrid count={4} />
          <SkeletonTable rowCount={rowCount} />
        </div>
      );

    case 'scanner_intake':
      return (
        <div role="status" aria-label="Loading scanner workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <span className="sr-only">Loading scanner...</span>
          <div className="lg:col-span-5 flex flex-col gap-3">
            <SkeletonBox height={220} sq="card" />
            <SkeletonBox height={56} sq="ctl" />
          </div>
          <div className="lg:col-span-7">
            <SkeletonTable rowCount={5} />
          </div>
        </div>
      );

    case 'collection_table':
    default:
      return <SkeletonTable rowCount={rowCount} />;
  }
};
