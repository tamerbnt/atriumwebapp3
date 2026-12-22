import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText, Pause, Play, ShieldCheck } from 'lucide-react';
import {
  AreaTrendChart,
  ConversionFunnel,
  DonutChart,
  DumbbellChart,
  KpiMetricInverseCard,
  KpiSparkCard,
  RadialGauge,
} from '@/atrium';
import {
  useAtriumSelector,
  useDashboardShellState,
  shallowEqualObjects,
  setScreenAction as setScreen,
  startTimerAction as startTimer,
  pauseTimerAction as pauseTimer,
  resumeTimerAction as resumeTimer,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentTimeLogsFromState,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentFreelanceProposalsFromState,
  selectCurrentFreelanceExpensesFromState,
  selectCurrentFreelanceAeConfigsFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useCardFilters } from '../../../hooks/useCardFilters';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { SkeletonDashboardFreelance } from '../../ui/skeleton/StructuralSkeletons';
import { AtriumButton } from '../../ui/AtriumButton';
import { InvoicePreviewModal } from './InvoicePreviewModal';
import {
  DashboardBentoFrame,
  DashboardHeader,
  DashboardPod,
  DashboardPodGrid,
  POD_SPAN,
  getSurfaceProps,
  localizeText,
  toChartLocale,
} from '../../common/dashboard';
import {
  getCompactTimeframeOptions,
  getFullTimeframeOptions,
  resolveChartState,
} from '../../../utils/dashboardSelectors/common';
import { selectFreelanceDashboard } from '../../../utils/dashboardSelectors/coreVerticals';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { getDashboardHelpText } from '../../../utils/dashboardSelectors/dashboardHelpText';
import { getDashboardPodTitle } from '../../../utils/dashboardSelectors/dashboardPodTitles';

export const FreelanceDashboardView: React.FC = () => {
  const { t, language, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessFinance = useCanAccessScreen('finance');
  const businessCurrency = useBusinessCurrency();
  const {
    theme,
    isSyncing,
    networkMode,
    retryCloudSync,
    lastSyncedAt,
  } = useDashboardShellState();
  const {
    freelanceClients,
    freelanceProjects,
    timeLogs,
    freelanceInvoices,
    freelanceProposals,
    freelanceExpenses,
    freelanceAeConfigs,
    currentBusinessConfig,
    currentUser,
    activeFreelanceRole,
    isTimerRunning,
    isTimerPaused,
  } = useAtriumSelector(
    (s) => ({
      freelanceClients: selectCurrentFreelanceClientsFromState(s),
      freelanceProjects: selectCurrentFreelanceProjectsFromState(s),
      timeLogs: selectCurrentTimeLogsFromState(s),
      freelanceInvoices: selectCurrentFreelanceInvoicesFromState(s),
      freelanceProposals: selectCurrentFreelanceProposalsFromState(s),
      freelanceExpenses: selectCurrentFreelanceExpensesFromState(s),
      freelanceAeConfigs: selectCurrentFreelanceAeConfigsFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      activeFreelanceRole: s.activeFreelanceRole,
      isTimerRunning: Boolean(s.activeTimer?.isRunning),
      isTimerPaused: Boolean(s.activeTimer?.isPaused),
    }),
    shallowEqualObjects
  );

  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'freelance_solo',
        activeFreelanceRole || currentUser?.role,
        currentBusinessConfig
      ),
    [activeFreelanceRole, currentUser?.role, currentBusinessConfig]
  );
  const isAeCeilingEnabled = capabilities.isModuleEnabled('auto_entrepreneur_ceiling');

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (freelanceClients || []).length > 0 || (timeLogs || []).length > 0,
  });

  const { filters, makeFilter } = useCardFilters({
    revenue: '30d',
    trend: '30d',
    unpaid: 'all',
    funnel: '30d',
    donut: '30d',
    dumbbell: 'all',
  });
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);

  const locale = toChartLocale(language);
  const featuredSurface = getSurfaceProps(theme, true);
  const standardSurface = getSurfaceProps(theme, false);

  const fullTf = useMemo(() => getFullTimeframeOptions(language), [language]);
  const compactTf = useMemo(() => getCompactTimeframeOptions(language), [language]);
  const unpaidOptions = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Toutes', 'All', 'الكل') },
      { id: 'overdue', label: localizeText(language, 'Échues', 'Overdue', 'متأخرة') },
    ],
    [language]
  );
  const funnelOptions = useMemo(
    () => [
      { id: '7d', label: localizeText(language, '7J', '7D', '7أ') },
      { id: '30d', label: localizeText(language, '30J', '30D', '30ي') },
      { id: 'all', label: localizeText(language, 'Tout', 'All', 'الكل') },
    ],
    [language]
  );
  const dumbbellOptions = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Toutes', 'All', 'الكل') },
      { id: 'over', label: localizeText(language, 'Dépassements', 'Over Budget', 'تجاوز') },
    ],
    [language]
  );

  const data = useMemo(
    () =>
      selectFreelanceDashboard({
        clients: freelanceClients,
        projects: freelanceProjects,
        timeLogs,
        invoices: freelanceInvoices,
        proposals: freelanceProposals,
        expenses: freelanceExpenses,
        aeConfigs: freelanceAeConfigs,
        annualTurnoverCeilingDzd:
          currentBusinessConfig?.categorySettings?.annualTurnoverCeilingDzd,
        currency: businessCurrency,
        fxRates: currentBusinessConfig?.categorySettings,
        period: '30d',
        cardFilters: filters,
        language,
      }),
    [freelanceClients, freelanceProjects, timeLogs, freelanceInvoices, freelanceProposals, freelanceExpenses, freelanceAeConfigs, currentBusinessConfig?.categorySettings, businessCurrency, filters, language]
  );

  if (showSkeleton && freelanceClients.length === 0 && freelanceInvoices.length === 0) {
    return (
      <SkeletonDashboardFreelance
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />
    );
  }

  const handleTimerToggle = () => {
    if (isReadOnlyAuditor) return;
    if (isTimerRunning && !isTimerPaused) {
      pauseTimer();
    } else if (isTimerRunning && isTimerPaused) {
      resumeTimer();
    } else if (freelanceProjects[0]) {
      const firstProject = freelanceProjects[0];
      startTimer(
        firstProject.clientId || freelanceClients[0]?.id || 'client_general',
        firstProject.clientName || freelanceClients[0]?.name || 'Client',
        firstProject.id,
        firstProject.title,
        'Session focus'
      );
    } else {
      setScreen('scheduler');
    }
  };

  const timerActive = isTimerRunning && !isTimerPaused;

  return (
    <DashboardBentoFrame
      theme={theme}
      isRtl={isRtl}
      isOffline={isOffline}
      isTimedOut={isTimedOut}
      isSyncing={isSyncing}
      lastSyncedAt={lastSyncedAt}
      onRetry={retryCloudSync}
      data-testid="freelance-dashboard"
    >
      <DashboardHeader />

      <DashboardPod title={getDashboardPodTitle('freelance', 'kpis', language)}>
        <DashboardPodGrid layout="equal">
          <KpiSparkCard
            className={POD_SPAN.half}
            title={localizeText(language, 'Honoraires encaissés', 'Collected Revenue', 'الأتعاب المحصلة')}
            helpText={getDashboardHelpText('freelance', 'revenue', language)}
            subtitle={localizeText(
              language,
              `${data.totalClients} clients · frais ${data.expenseTotal.toLocaleString()} ${businessCurrency}`,
              `${data.totalClients} clients · expenses ${data.expenseTotal.toLocaleString()} ${businessCurrency}`,
              `${data.totalClients} عملاء · مصاريف ${data.expenseTotal.toLocaleString()} ${businessCurrency}`
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(freelanceInvoices.length > 0)}
            value={data.collectedRevenue}
            deltaPercent={data.revenueDelta}
            format="currency"
            currency={businessCurrency}
            series={data.revenueSpark}
            filter={makeFilter('revenue', fullTf)}
            emptyMessage={localizeText(
              language,
              'Aucune facture encaissée sur la période.',
              'No paid invoices in this period.',
              'لا توجد فواتير مدفوعة في هذه الفترة.'
            )}
          />

          <KpiMetricInverseCard
            className={POD_SPAN.half}
            title={localizeText(language, 'Créances en attente', 'Unpaid Invoices', 'فواتير غير محصلة')}
            helpText={getDashboardHelpText('freelance', 'unpaid', language)}
            subtitle={localizeText(
              language,
              'Factures envoyées ou échues en attente de règlement',
              'Sent and overdue invoices awaiting settlement',
              'فواتير مرسلة أو متأخرة بانتظار السداد'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(freelanceInvoices.length > 0)}
            value={data.unpaidAmount}
            format="currency"
            currency={businessCurrency}
            series={[]}
            filter={makeFilter('unpaid', unpaidOptions)}
            emptyMessage={localizeText(
              language,
              'Aucune facture émise.',
              'No invoices issued yet.',
              'لم تصدر أي فواتير بعد.'
            )}
          />
        </DashboardPodGrid>
      </DashboardPod>

      {isAeCeilingEnabled && (
      <DashboardPod title={t('free_depth_ae_pod_title', language)}>
        <div
          data-testid="freelance-ae-threshold-pod"
          data-sq="card"
          data-sq-border="solid"
          className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">
                {data.autoEntrepreneur.year}
              </span>
              <span className="text-black/30 dark:text-white/30" aria-hidden="true">·</span>
              <span className="t-small text-[var(--muted)] tabular-nums">
                {t('free_depth_ae_effective_from', language)}: {data.autoEntrepreneur.activeConfig.effectiveFrom}
              </span>
              {data.autoEntrepreneur.isUnverified ? (
                <span
                  data-testid="freelance-ae-unverified-badge"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-700/60 text-amber-800 dark:text-amber-200 t-small font-semibold"
                >
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t('free_depth_ae_unverified_warn', language)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 t-small font-semibold">
                  <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t('free_depth_ae_verified_badge', language)}</span>
                </span>
              )}
              {data.autoEntrepreneur.isOverCeiling ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small font-semibold">
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t('free_depth_ae_over_ceiling', language)}</span>
                </span>
              ) : data.autoEntrepreneur.isApproachingCeiling ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 t-small font-semibold">
                  {t('free_depth_ae_approaching', language)}
                </span>
              ) : null}
            </div>
            {canAccessFinance && (
              <AtriumButton
                variant="outline"
                size="sm"
                onClick={() => setScreen('finance')}
              >
                {t('free_depth_ae_config_btn', language)}
              </AtriumButton>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between t-small">
              <span className="text-[var(--muted)]">
                {t('free_depth_ae_collected', language)} / {t('free_depth_ae_ceiling', language)}
              </span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {data.autoEntrepreneur.collectedTurnoverDzd.toLocaleString()} / {data.autoEntrepreneur.annualCeilingDzd.toLocaleString()} DZD ({data.autoEntrepreneur.utilizationPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[var(--chip)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  data.autoEntrepreneur.isOverCeiling
                    ? 'bg-rose-600'
                    : data.autoEntrepreneur.isApproachingCeiling
                    ? 'bg-amber-500'
                    : 'bg-[var(--pri)]'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, data.autoEntrepreneur.utilizationPct))}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-[var(--atr-divider)] t-cap">
            <div>
              <span className="text-[var(--muted)] block">
                {t('free_depth_ae_remaining', language)}
              </span>
              <span className="t-label font-semibold tabular-nums text-[var(--ink)]">
                {data.autoEntrepreneur.remainingHeadroomDzd.toLocaleString()} DZD
              </span>
            </div>
            <div>
              <span className="text-[var(--muted)] block">
                {t('free_depth_ae_contrib_est', language)} ({data.autoEntrepreneur.activeConfig.contributionRatePct}%)
              </span>
              <span className="t-label font-semibold tabular-nums text-[var(--ink)]">
                {data.autoEntrepreneur.estimatedContributionDzd.toLocaleString()} DZD
              </span>
            </div>
            <div>
              <span className="text-[var(--muted)] block">
                {t('free_depth_ae_tax_est', language)} ({data.autoEntrepreneur.activeConfig.taxRatePct}%)
              </span>
              <span className="t-label font-semibold tabular-nums text-[var(--ink)]">
                {data.autoEntrepreneur.estimatedTaxDzd.toLocaleString()} DZD
              </span>
            </div>
            <div>
              <span className="text-[var(--muted)] block">
                {t('free_depth_ae_total_due', language)}
              </span>
              <span className="t-label font-semibold tabular-nums text-[var(--brand-text)]">
                {data.autoEntrepreneur.estimatedTotalDueDzd.toLocaleString()} DZD
              </span>
            </div>
          </div>
        </div>
      </DashboardPod>
      )}

      <DashboardPod title={getDashboardPodTitle('freelance', 'utilization', language)}>
        <DashboardPodGrid layout="split84">
          <AreaTrendChart
            className={POD_SPAN.wide8}
            title={localizeText(language, 'Tendance des encaissements', 'Cash Collection Trend', 'اتجاه التحصيل النقدي')}
            helpText={getDashboardHelpText('freelance', 'trend', language)}
            subtitle={localizeText(
              language,
              'Flux d’honoraires encaissés sur la période',
              'Paid freelance invoices vs prior window',
              'الفواتير المحصلة مقارنة بالفترة السابقة'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(freelanceInvoices.length > 0)}
            points={data.areaPoints}
            format="currency"
            currency={businessCurrency}
            filter={makeFilter('trend', compactTf)}
            emptyMessage={localizeText(
              language,
              'Aucune donnée d’encaissement disponible.',
              'No cashflow trend available.',
              'لا توجد بيانات تحصيل متاحة.'
            )}
          />

          <RadialGauge
            className={POD_SPAN.side4}
            title={localizeText(language, 'Ratio facturable & recouvrement', 'Utilization & Collection', 'نسبة الفوترة والتحصيل')}
            helpText={getDashboardHelpText('freelance', 'gauges', language)}
            subtitle={localizeText(
              language,
              'Temps facturable sur heures pointées et factures réglées',
              'Billable share of logged hours and paid invoice ratio',
              'نسبة الساعات المفوترة والفواتير المسددة'
            )}
            locale={locale}
            {...featuredSurface}
            state={resolveChartState(timeLogs.length > 0 || freelanceInvoices.length > 0)}
            metrics={data.gauges}
            emptyMessage={localizeText(
              language,
              'Enregistrez des pointages ou factures pour calculer le ratio.',
              'Log time or issue invoices to track utilization.',
              'سجل ساعات عمل أو فواتير لحساب النسبة.'
            )}
          />
        </DashboardPodGrid>
      </DashboardPod>

      <DashboardPod title={getDashboardPodTitle('freelance', 'clients', language)}>
        <DashboardPodGrid layout="equal">
          <DumbbellChart
            className={POD_SPAN.full}
            title={localizeText(language, 'Heures estimées vs réalisées', 'Estimated vs Logged Hours', 'الساعات المقدرة مقابل الفعلية')}
            helpText={getDashboardHelpText('freelance', 'dumbbell', language)}
            subtitle={localizeText(
              language,
              'Écart de charge par mission active',
              'Actual tracked hours against initial project estimates',
              'مقارنة الساعات المسجلة بالتقديرات الأولية'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.hoursDumbbell.length > 0)}
            items={data.hoursDumbbell}
            prevLabel={localizeText(language, 'Estimé', 'Estimated', 'مقدر')}
            currentLabel={localizeText(language, 'Réalisé', 'Logged', 'فعلي')}
            higherIsBetter={false}
            unit="h"
            deltaUnit="h"
            filter={makeFilter('dumbbell', dumbbellOptions)}
            emptyMessage={localizeText(
              language,
              'Créez un projet freelance pour suivre les heures.',
              'Create a project to compare estimated vs logged hours.',
              'أضف مشروعاً لمقارنة الساعات المقدرة والفعلية.'
            )}
          />

          <DonutChart
            className={POD_SPAN.half}
            title={localizeText(language, 'Répartition par client', 'Revenue by Client', 'توزيع الإيرادات حسب العميل')}
            helpText={getDashboardHelpText('freelance', 'donut', language)}
            subtitle={localizeText(
              language,
              'Part de facturation par compte client',
              'Billed invoice share across clients',
              'حصة كل عميل من إجمالي الفواتير'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.donutSegments.length > 0)}
            segments={data.donutSegments}
            format="currency"
            currency={businessCurrency}
            filter={makeFilter('donut', compactTf)}
            emptyMessage={localizeText(
              language,
              'Aucune facture client émise.',
              'No client invoices billed.',
              'لا توجد فواتير عملاء صادرة.'
            )}
          />

          <ConversionFunnel
            className={POD_SPAN.half}
            title={localizeText(language, 'Tunnel devis → paiement', 'Proposal to Cash Funnel', 'مسار العروض إلى الدفع')}
            helpText={getDashboardHelpText('freelance', 'funnel', language)}
            subtitle={localizeText(
              language,
              'Devis émis → Acceptés → Facturés → Encaissés',
              'Proposals → Accepted → Invoiced → Paid',
              'العروض ← المقبولة ← المفوترة ← المدفوعة'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.funnelStages.length > 0)}
            stages={data.funnelStages}
            filter={makeFilter('funnel', funnelOptions)}
            emptyMessage={localizeText(
              language,
              'Aucun devis ni facture enregistré.',
              'No proposals or invoices recorded.',
              'لا توجد عروض أسعار أو فواتير مسجلة.'
            )}
          />
        </DashboardPodGrid>
      </DashboardPod>

      <InvoicePreviewModal
        isOpen={!!selectedInvoice}
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />
    </DashboardBentoFrame>
  );
};
