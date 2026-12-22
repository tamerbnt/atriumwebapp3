import React, { useState } from 'react';
import { Award, ShieldCheck, FlaskConical, BarChart3, Lock } from 'lucide-react';
import {
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
  selectCurrentBusinessFromState,
  selectCurrentFormulesFromState,
  selectCurrentPlansFromState,
  selectCurrentServicesFromState,
  selectCurrentProductsFromState,
  selectCurrentEduCoursesFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentRewardProgramsFromState,
  selectCurrentRewardRulesFromState,
  selectCurrentRewardTiersFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentRewardLedgerEntriesFromState,
  selectCurrentRewardVouchersFromState,
  selectCurrentRewardEventsFromState,
  selectCurrentCrmPartiesFromState,
} from '../../../../services/store';
import {
  isRegulatedRewardCategory,
  isRewardsActiveForBusiness,
} from '../../../../utils/rewardsEngine';
import {
  useBusinessCurrency,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../../hooks/useIsReadOnlyAuditor';
import { BeadTabs } from '../../../ui/live/BeadTabs';
import { useTabTransition } from '../../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../../ui/skeleton/TabSkeletons';
import { formatMoney } from '../../../../utils/rules';
import { useMedicalData } from '../../medical/medicalData';
import { useGarageData } from '../../garage/garageData';
import { RewardsProgramsRulesPanel } from './RewardsProgramsRulesPanel';
import { RewardsPolicyPanel } from './RewardsPolicyPanel';
import { RewardsSimulatorPanel } from './RewardsSimulatorPanel';
import { RewardsAnalyticsPanel } from './RewardsAnalyticsPanel';

const MedicalSellableBridge: React.FC<{
  currency: string;
  children: (items: Array<{ id: string; label: string }>) => React.ReactNode;
}> = ({ currency, children }) => {
  const { ngapActs } = useMedicalData();
  const items = ngapActs.map((act) => ({
    id: act.code,
    label: `${act.code} · ${act.label} (${formatMoney(act.conventionFeeDzd, currency)})`,
  }));
  return <>{children(items)}</>;
};

const GarageSellableBridge: React.FC<{
  currency: string;
  children: (items: Array<{ id: string; label: string }>) => React.ReactNode;
}> = ({ currency, children }) => {
  const { flatRateCatalog, detailingPackages } = useGarageData();
  const items = [
    ...flatRateCatalog.map((item) => ({
      id: item.id,
      label: `${item.code} · ${item.label} (${formatMoney(item.standardHours * item.hourlyRateDzd, currency)})`,
    })),
    ...detailingPackages.map((pkg) => ({
      id: pkg.id,
      label: `${pkg.name} (${formatMoney(pkg.priceDzd, currency)})`,
    })),
  ];
  return <>{children(items)}</>;
};

type RewardsStudioSubTab = 'programs' | 'policy' | 'simulator' | 'analytics';

export const RewardsStudioView: React.FC<{ isViewOnly?: boolean }> = ({
  isViewOnly = false,
}) => {
  const {
    currentBusiness,
    currentBranchId,
    branches,
    language,
    isSupabaseConfigured,
    rewardsPolicy,
    rewardPrograms,
    rewardRules,
    rewardTiers,
    rewardWallets,
    rewardLedgerEntries,
    rewardVouchers,
    rewardEvents,
    crmParties,
    formules,
    plans,
    services,
    products,
    eduCourses,
    rentableUnits,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      branches: (s.branches || []).filter((b) => b.businessId === s.currentBusinessId && !b.archivedAt),
      language: s.language,
      isSupabaseConfigured: Boolean(s.supabaseStatus && s.supabaseStatus !== 'unconfigured'),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      rewardPrograms: selectCurrentRewardProgramsFromState(s),
      rewardRules: selectCurrentRewardRulesFromState(s),
      rewardTiers: selectCurrentRewardTiersFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardLedgerEntries: selectCurrentRewardLedgerEntriesFromState(s),
      rewardVouchers: selectCurrentRewardVouchersFromState(s),
      rewardEvents: selectCurrentRewardEventsFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
      formules: selectCurrentFormulesFromState(s),
      plans: selectCurrentPlansFromState(s),
      services: selectCurrentServicesFromState(s),
      products: selectCurrentProductsFromState(s),
      eduCourses: selectCurrentEduCoursesFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    upsertRewardPolicy,
    upsertRewardProgram,
    toggleRewardProgramKillSwitch,
    deleteRewardProgram,
    upsertRewardRule,
    deleteRewardRule,
    installRewardRecipe,
    upsertRewardTier,
    issueRewardVoucher,
    processRewardExpiryNotifications,
    processRewardExpiryBatch,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const settingsMode = useScreenAccessMode('settings');
  const businessCurrency = useBusinessCurrency();

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';
  const category = currentBusiness.category;
  const isRegulated = isRegulatedRewardCategory(category);
  const isActive = isRewardsActiveForBusiness(category, rewardsPolicy);

  const [subTab, setSubTab] = useState<RewardsStudioSubTab>(
    isRegulated && !rewardsPolicy.regulatedVerticalUnlocked ? 'policy' : 'programs'
  );
  const subTabTransition = useTabTransition(subTab, { kind: 'bead' });
  const displaySubTab = subTabTransition.settledTab;

  return (
    <div className="sq-elev-card">
      <div
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s4,16px)]"
      >
        {/* Studio Header */}
        <div className="flex items-center gap-[var(--s3,12px)] pb-[var(--s3,12px)] border-b border-[var(--atr-divider)]">
          <div
            data-sq="tile"
            data-sq-border="none"
            style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
            className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
          >
            {isRegulated && !rewardsPolicy.regulatedVerticalUnlocked ? (
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Award size={20} strokeWidth={1.8} aria-hidden="true" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="t-pod text-[var(--ink)]">
              {L('Rewards & Loyalty Studio', 'Studio Fidélité & Récompenses', 'استوديو الولاء والمكافآت')}
            </h3>
            <span
              className={`t-cap font-semibold ${
                isActive ? 'text-[var(--ok-fg)]' : 'text-[var(--warn-fg)]'
              }`}
            >
              · {isActive
                ? L('Active', 'Actif', 'مفعّل')
                : isRegulated && !rewardsPolicy.regulatedVerticalUnlocked
                ? L('Compliance Locked', 'Verrouillé Déontologie', 'مقفل مهنياً')
                : L('Paused', 'En pause', 'متوقف')}
            </span>
          </div>
        </div>

        <BeadTabs
          value={subTab}
          onValueChange={(v) => setSubTab(v as RewardsStudioSubTab)}
          onTransitionSettle={subTabTransition.notifySettled}
          aria-label={L('Rewards Studio views', 'Sections Studio Fidélité', 'أقسام استوديو المكافآت')}
          options={[
            {
              value: 'programs',
              icon: <Award size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Programs & Rules', 'Programmes & Règles', 'البرامج والقواعد'),
            },
            {
              value: 'policy',
              icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Owner Policy', 'Politique & Contrôles', 'سياسة المالك'),
            },
            {
              value: 'simulator',
              icon: <FlaskConical size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Simulator & Replay', 'Simulateur 90j', 'المحاكاة 90 يوم'),
            },
            {
              value: 'analytics',
              icon: <BarChart3 size={16} strokeWidth={2} aria-hidden="true" />,
              label: L('Liability & SCF', 'Engagement & SCF', 'الالتزامات والمحاسبة'),
            },
          ]}
        />

        {/* Sub-view Body */}
        <TabTransitionPanel
          isSwitching={subTabTransition.isSwitching}
          revealKey={subTabTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={subTab === 'analytics' ? 'analytics_charts' : 'form_cards'}
            />
          }
        >
        {displaySubTab === 'programs' && (() => {
          const baseItems: Array<{ id: string; label: string }> = [
            ...(category === 'pos_inventory' || category === 'trading_commercial' || category === 'manufacturing_production'
              ? products.map((p) => ({
                  id: p.id,
                  label: `${p.name} (${formatMoney(p.price?.amount ?? 0, p.price?.currency || businessCurrency)})`,
                }))
              : []),
            ...(category === 'education_cohort'
              ? eduCourses.map((c) => ({
                  id: c.id,
                  label: `${c.title} (${formatMoney(c.defaultPrice ?? 0, businessCurrency)})`,
                }))
              : []),
            ...(category === 'rental_booking'
              ? rentableUnits.map((u) => ({
                  id: u.id,
                  label: `${u.name} (${formatMoney(u.dailyRate || u.hourlyRate || 0, businessCurrency)})`,
                }))
              : []),
          ];

          const renderPanel = (extraItems: Array<{ id: string; label: string }>) => (
            <RewardsProgramsRulesPanel
              category={category}
              language={language}
              currency={businessCurrency}
              canEdit={canEdit}
              policy={rewardsPolicy}
              programs={rewardPrograms}
              rules={rewardRules}
              tiers={rewardTiers}
              vouchers={rewardVouchers}
              branches={branches}
              formules={formules}
              plans={plans}
              services={services}
              extraSellableItems={[...baseItems, ...extraItems]}
              onUpsertProgram={upsertRewardProgram}
              onToggleKillSwitch={toggleRewardProgramKillSwitch}
              onDeleteProgram={deleteRewardProgram}
              onUpsertRule={upsertRewardRule}
              onDeleteRule={deleteRewardRule}
              onInstallRecipe={installRewardRecipe}
              onUpsertTier={upsertRewardTier}
              onIssueVoucher={issueRewardVoucher}
            />
          );

          if (category === 'medical_clinic') {
            return (
              <MedicalSellableBridge currency={businessCurrency}>
                {(items) => renderPanel(items)}
              </MedicalSellableBridge>
            );
          }
          if (category === 'auto_garage') {
            return (
              <GarageSellableBridge currency={businessCurrency}>
                {(items) => renderPanel(items)}
              </GarageSellableBridge>
            );
          }
          return renderPanel([]);
        })()}

        {displaySubTab === 'policy' && (
          <RewardsPolicyPanel
            policy={rewardsPolicy}
            category={category}
            language={language}
            currency={businessCurrency}
            canEdit={canEdit}
            onSavePolicy={(patch) => upsertRewardPolicy(patch)}
          />
        )}

        {displaySubTab === 'simulator' && (
          <RewardsSimulatorPanel
            businessId={currentBusiness.id}
            branchId={currentBranchId}
            category={category}
            language={language}
            currency={businessCurrency}
            policy={rewardsPolicy}
            programs={rewardPrograms}
            rules={rewardRules}
            tiers={rewardTiers}
            events={rewardEvents}
            parties={crmParties}
            isSupabaseConfigured={isSupabaseConfigured}
          />
        )}

        {displaySubTab === 'analytics' && (
          <RewardsAnalyticsPanel
            language={language}
            currency={businessCurrency}
            canEdit={canEdit}
            policy={rewardsPolicy}
            wallets={rewardWallets}
            ledgerEntries={rewardLedgerEntries}
            vouchers={rewardVouchers}
            onMarkExpiryNotified={() => processRewardExpiryNotifications().notifiedLots}
            onProcessExpiryBatch={processRewardExpiryBatch}
          />
        )}
        </TabTransitionPanel>
      </div>
    </div>
  );
};
