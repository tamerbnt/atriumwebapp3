import React, { useMemo, useState } from 'react';
import { FilePlus2 } from 'lucide-react';
import {
  BubbleScatterChart,
  BulletChart,
  KpiMetricInverseCard,
  KpiSparkCard,
  SquarifiedTreemap,
  StackedBarChart,
  WaterfallChart,
} from '@/atrium';
import {
  useAtriumSelector,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentCommercialDocsFromState,
  selectCurrentPurchaseDocsFromState,
  selectCurrentB2bClientsFromState,
  selectCurrentProductsFromState,
  selectCurrentWarehousesFromState,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useCardFilters } from '../../../hooks/useCardFilters';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { SkeletonDashboardTrading } from '../../ui/skeleton/StructuralSkeletons';
import { AtriumButton } from '../../ui/AtriumButton';
import { CommercialDocComposerModal } from './CommercialDocComposerModal';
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
import { selectTradingDashboard } from '../../../utils/dashboardSelectors/coreVerticals';
import { getDashboardHelpText } from '../../../utils/dashboardSelectors/dashboardHelpText';
import { getDashboardPodTitle } from '../../../utils/dashboardSelectors/dashboardPodTitles';

export const TradingDashboardView: React.FC = () => {
  const { language, isRtl } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const {
    theme,
    isSyncing,
    networkMode,
    retryCloudSync,
    lastSyncedAt,
  } = useDashboardShellState();
  const { commercialDocs, purchaseDocs, b2bClients, products, warehouses } = useAtriumSelector(
    (s) => ({
      commercialDocs: selectCurrentCommercialDocsFromState(s),
      purchaseDocs: selectCurrentPurchaseDocsFromState(s),
      b2bClients: selectCurrentB2bClientsFromState(s),
      products: selectCurrentProductsFromState(s),
      warehouses: selectCurrentWarehousesFromState(s),
    }),
    shallowEqualObjects
  );

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (commercialDocs || []).length > 0 || (products || []).length > 0,
  });

  const { filters, makeFilter } = useCardFilters({
    turnover: '30d',
    flow: '30d',
    receivables: 'all',
    bullets: 'all',
    waterfall: '30d',
    treemap: 'warehouse',
    bubble: 'all',
  });
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  const locale = toChartLocale(language);
  const featuredSurface = getSurfaceProps(theme, true);
  const standardSurface = getSurfaceProps(theme, false);

  const fullTf = useMemo(() => getFullTimeframeOptions(language), [language]);
  const compactTf = useMemo(() => getCompactTimeframeOptions(language), [language]);
  const receivablesOptions = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Tous', 'All', 'الكل') },
      { id: 'over75', label: '>75%' },
    ],
    [language]
  );
  const bulletsOptions = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Tous', 'All', 'الكل') },
      { id: 'watch', label: localizeText(language, 'Alerte', 'Watch', 'مراقبة') },
    ],
    [language]
  );
  const treemapOptions = useMemo(
    () => [
      { id: 'warehouse', label: localizeText(language, 'Dépôts', 'Depots', 'المستودعات') },
      { id: 'product', label: localizeText(language, 'Produits', 'Products', 'المنتجات') },
    ],
    [language]
  );
  const bubbleOptions = useMemo(
    () => [
      { id: 'all', label: localizeText(language, 'Tous', 'All', 'الكل') },
      { id: 'watch', label: localizeText(language, 'Risque', 'High Cap', 'سقف مرتفع') },
      { id: 'normal', label: localizeText(language, 'Sain', 'Healthy', 'سليم') },
    ],
    [language]
  );
  const flowSeries = useMemo(
    () => [
      { id: 'sales', label: localizeText(language, 'Ventes B2B', 'B2B Sales', 'المبيعات'), color: 'var(--pri)' },
      { id: 'purchases', label: localizeText(language, 'Achats', 'Purchases', 'المشتريات'), color: '#3b82f6' },
    ],
    [language]
  );

  const data = useMemo(
    () =>
      selectTradingDashboard({
        commercialDocs,
        purchaseDocs,
        b2bClients,
        warehouses,
        products,
        period: '30d',
        cardFilters: filters,
        language,
      }),
    [commercialDocs, purchaseDocs, b2bClients, warehouses, products, filters, language]
  );

  if (showSkeleton && commercialDocs.length === 0 && products.length === 0) {
    return (
      <SkeletonDashboardTrading
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />
    );
  }

  return (
    <DashboardBentoFrame
      theme={theme}
      isRtl={isRtl}
      isOffline={isOffline}
      isTimedOut={isTimedOut}
      isSyncing={isSyncing}
      lastSyncedAt={lastSyncedAt}
      onRetry={retryCloudSync}
      data-testid="trading-dashboard"
    >
      <DashboardHeader />

      {!isReadOnlyAuditor && (
        <div className="flex justify-end">
          <AtriumButton
            variant="primary"
            size="sm"
            icon={<FilePlus2 size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => setIsComposerOpen(true)}
          >
            <span>{localizeText(language, 'Nouveau document B2B', 'New B2B Document', 'وثيقة تجارية جديدة')}</span>
          </AtriumButton>
        </div>
      )}

      <DashboardPod title={getDashboardPodTitle('trading', 'commercial', language)}>
        <DashboardPodGrid layout="split75">
          <KpiSparkCard
            className={POD_SPAN.half12}
            title={localizeText(language, 'Chiffre d’affaires B2B', 'B2B Sales Turnover', 'رقم أعمال الجملة')}
            helpText={getDashboardHelpText('trading', 'turnover', language)}
            subtitle={localizeText(
              language,
              `${commercialDocs.length} pièces commerciales · ${warehouses.length} dépôts`,
              `${commercialDocs.length} commercial docs · ${warehouses.length} depots`,
              `${commercialDocs.length} وثائق تجارية · ${warehouses.length} مستودعات`
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(commercialDocs.length > 0)}
            value={data.b2bTurnover}
            deltaPercent={data.turnoverDelta}
            format="currency"
            currency={businessCurrency}
            series={data.turnoverSpark}
            filter={makeFilter('turnover', fullTf)}
            emptyMessage={localizeText(
              language,
              'Aucune facture ou BL émis sur la période.',
              'No B2B invoices or dispatches recorded.',
              'لا توجد فواتير أو سندات شحن مسجلة.'
            )}
          />

          <KpiMetricInverseCard
            className={POD_SPAN.half12}
            title={localizeText(language, 'Encours créances B2B', 'B2B Credit Exposure', 'مستحقات العملاء الآجلة')}
            helpText={getDashboardHelpText('trading', 'receivables', language)}
            subtitle={localizeText(
              language,
              `${b2bClients.length} comptes grossistes suivis`,
              `${b2bClients.length} wholesale accounts tracked`,
              `${b2bClients.length} حسابات تجارية متابعة`
            )}
            locale={locale}
            {...featuredSurface}
            state={resolveChartState(b2bClients.length > 0)}
            value={data.outstandingReceivables}
            format="currency"
            currency={businessCurrency}
            series={[]}
            filter={makeFilter('receivables', receivablesOptions)}
            emptyMessage={localizeText(
              language,
              'Aucun compte client B2B enregistré.',
              'No wholesale accounts registered.',
              'لا توجد حسابات عملاء مسجلة.'
            )}
          />

          <StackedBarChart
            className={POD_SPAN.wide7}
            title={localizeText(language, 'Ventes B2B vs Achats', 'Sales vs Purchases Flow', 'المبيعات مقابل المشتريات')}
            helpText={getDashboardHelpText('trading', 'flow', language)}
            subtitle={localizeText(
              language,
              'Équilibre des flux sortants et réapprovisionnements',
              'Outbound B2B billing vs supplier purchase receipts',
              'توازن الفوترة والتموين خلال الفترة'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(commercialDocs.length > 0 || purchaseDocs.length > 0)}
            series={flowSeries}
            buckets={data.stackedBuckets}
            format="currency"
            currency={businessCurrency}
            filter={makeFilter('flow', compactTf)}
            emptyMessage={localizeText(
              language,
              'Aucune transaction B2B enregistrée.',
              'No B2B transactions recorded.',
              'لا توجد معاملات تجارية مسجلة.'
            )}
          />

          <WaterfallChart
            className={POD_SPAN.side5}
            title={localizeText(language, 'Pont de marge négoce', 'Trading Margin Bridge', 'جسر هامش التجارة')}
            helpText={getDashboardHelpText('trading', 'waterfall', language)}
            subtitle={localizeText(
              language,
              'Ventes HT → Remises → Achats fournisseurs → Marge nette',
              'B2B Sales → Discounts → Purchases → Net Margin',
              'المبيعات ← التخفيضات ← المشتريات ← صافي الربح'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.waterfallSteps.length > 0)}
            steps={data.waterfallSteps}
            format="currency"
            currency={businessCurrency}
            filter={makeFilter('waterfall', compactTf)}
            emptyMessage={localizeText(
              language,
              'Aucun flux ventes/achats enregistré.',
              'No B2B sales or purchase flow recorded.',
              'لا توجد حركة مبيعات أو مشتريات مسجلة.'
            )}
          />
        </DashboardPodGrid>
      </DashboardPod>

      <DashboardPod title={getDashboardPodTitle('trading', 'risk', language)}>
        <DashboardPodGrid layout="equal">
          <BubbleScatterChart
            className={POD_SPAN.full}
            title={localizeText(language, 'Matrice clients : Fréquence vs Volume', 'Client Volume & Credit Risk', 'مصفوفة الزبائن: التكرار والحجم')}
            helpText={getDashboardHelpText('trading', 'bubble', language)}
            subtitle={localizeText(
              language,
              'Nombre de commandes (X), chiffre d’affaires (Y) et encours (taille)',
              'Order count (X), volume (Y), and credit exposure (bubble size)',
              'عدد الطلبات، حجم المعاملات ومبلغ الائتمان'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.bubblePoints.length > 0)}
            groups={data.bubbleGroups}
            points={data.bubblePoints}
            xAxisLabel={localizeText(language, 'Commandes', 'Orders', 'الطلبات')}
            sizeLabel={localizeText(language, 'Encours', 'Exposure', 'المستحقات')}
            yFormat="currency"
            sizeFormat="currency"
            currency="DZD"
            filter={makeFilter('bubble', bubbleOptions)}
            emptyMessage={localizeText(
              language,
              'Aucun compte distributeur actif.',
              'No active B2B distributors.',
              'لا يوجد موزعون نشطون.'
            )}
          />

          <SquarifiedTreemap
            className={POD_SPAN.half}
            title={localizeText(language, 'Valorisation par dépôt', 'Warehouse Stock Valuation', 'تقييم المخزون حسب المستودع')}
            helpText={getDashboardHelpText('trading', 'treemap', language)}
            subtitle={localizeText(
              language,
              'Répartition de la valeur stockée sur les sites',
              'Inventory capital distribution across depots',
              'توزيع رأس مال المخزون عبر المستودعات'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.treemapItems.length > 0)}
            items={data.treemapItems}
            format="currency"
            currency="DZD"
            filter={makeFilter('treemap', treemapOptions)}
            emptyMessage={localizeText(
              language,
              'Aucun dépôt ou stock valorisé.',
              'No valued warehouse stock available.',
              'لا يوجد مخزون مقيم بالمستودعات.'
            )}
          />

          <BulletChart
            className={POD_SPAN.half}
            title={localizeText(language, 'Encours vs Plafond crédit', 'Balance vs Credit Limit', 'المستحقات مقابل سقف الائتمان')}
            helpText={getDashboardHelpText('trading', 'bullets', language)}
            subtitle={localizeText(
              language,
              'Utilisation des lignes de crédit par distributeur',
              'Outstanding balance compared to approved credit cap',
              'الرصيد المستحق مقارنة بالحد الائتماني'
            )}
            locale={locale}
            {...standardSurface}
            state={resolveChartState(data.creditBullets.length > 0)}
            items={data.creditBullets}
            format="currency"
            currency="DZD"
            filter={makeFilter('bullets', bulletsOptions)}
            emptyMessage={localizeText(
              language,
              'Aucun plafond crédit configuré.',
              'No client credit limits configured.',
              'لا توجد حدود ائتمان مهيأة.'
            )}
          />
        </DashboardPodGrid>
      </DashboardPod>

      {!isReadOnlyAuditor && (
        <CommercialDocComposerModal
          isOpen={isComposerOpen}
          onClose={() => setIsComposerOpen(false)}
        />
      )}
    </DashboardBentoFrame>
  );
};
