import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Coins,
  FileText,
  Hash,
  Layers,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type {
  DocumentNumberingDomain,
  DocumentNumberingSeries,
  DocumentResetCadence,
} from '../../../types/index';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import {
  useEffectiveRoleKey,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../hooks/useIsReadOnlyAuditor';
import {
  buildDefaultNumberingSeriesForBusiness,
  formatDocumentNumberPattern,
  getCategoryGovernanceBlueprint,
  resolveNextSeriesPreview,
} from '../../../utils/organizationGovernanceEngine';
import { resolveOrganizationContextForCategory } from '../../../utils/settingsPolicyResolver';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Modal } from '../../ui/Modal';

const PATTERN_TOKENS = [
  { token: '{prefix}', hintEn: 'Prefix', hintFr: 'Préfixe', hintAr: 'البادئة' },
  { token: '{year}', hintEn: '4-digit year', hintFr: 'Année (2026)', hintAr: 'السنة (4 أرقام)' },
  { token: '{yy}', hintEn: '2-digit year', hintFr: 'Année (26)', hintAr: 'السنة (رقمان)' },
  { token: '{month}', hintEn: 'Month (01-12)', hintFr: 'Mois (01-12)', hintAr: 'الشهر' },
  { token: '{day}', hintEn: 'Day (01-31)', hintFr: 'Jour (01-31)', hintAr: 'اليوم' },
  { token: '{branch}', hintEn: 'Branch code', hintFr: 'Code agence', hintAr: 'رمز الفرع' },
  { token: '{number:5}', hintEn: 'Counter', hintFr: 'Compteur', hintAr: 'العداد' },
] as const;

const DOMAIN_ORDER: DocumentNumberingDomain[] = [
  'sales',
  'purchases',
  'treasury',
  'stock',
  'expenses',
  'vertical',
];

export const DocumentNumberingPod: React.FC<{ isViewOnly?: boolean }> = ({
  isViewOnly = false,
}) => {
  const { currentBusiness, currentBusinessConfig, currentBranch, language } =
    useAtriumSelector(
      (s) => ({
        currentBusiness: selectCurrentBusinessFromState(s),
        currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
        currentBranch: (s.branches || []).find((b) => b.id === s.currentBranchId),
        language: s.language,
      }),
      shallowEqualObjects
    );
  const { updateDocumentNumberingSeries } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const effectiveRoleKey = useEffectiveRoleKey();
  const settingsMode = useScreenAccessMode('settings');

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';
  const branchCode = (currentBranch?.code || currentBranch?.name || 'HQ').slice(0, 6);
  const blueprint = getCategoryGovernanceBlueprint(currentBusiness.category);

  const capabilities = useMemo(
    () => resolveCategoryCapabilities(currentBusiness.category, effectiveRoleKey, currentBusinessConfig),
    [currentBusiness.category, effectiveRoleKey, currentBusinessConfig]
  );
  const orgContext = useMemo(
    () =>
      resolveOrganizationContextForCategory({
        category: currentBusiness.category,
        config: currentBusinessConfig,
        capabilities,
      }),
    [currentBusiness.category, currentBusinessConfig, capabilities]
  );
  const allowedDomainsSet = useMemo(
    () => new Set<DocumentNumberingDomain>(orgContext.allowedNumberingDomains),
    [orgContext.allowedNumberingDomains]
  );
  const allowedCoreKeysSet = useMemo(
    () => new Set<string>(orgContext.allowedCoreSeriesKeys),
    [orgContext.allowedCoreSeriesKeys]
  );

  const isSeriesInPolicy = (s: DocumentNumberingSeries) =>
    allowedDomainsSet.has(s.domain) &&
    (s.domain === 'vertical' || s.categoryScope !== 'all' || allowedCoreKeysSet.has(s.docTypeKey));

  const allBuiltSeries = useMemo(
    () =>
      buildDefaultNumberingSeriesForBusiness({
        businessId: currentBusiness.id,
        category: currentBusiness.category,
        existing: currentBusinessConfig.numberingSeries,
      }),
    [currentBusiness.id, currentBusiness.category, currentBusinessConfig.numberingSeries]
  );

  const seriesList = useMemo(
    () => allBuiltSeries.filter((s) => isSeriesInPolicy(s)),
    [allBuiltSeries, allowedDomainsSet, allowedCoreKeysSet]
  );

  const legacySeriesList = useMemo(
    () => allBuiltSeries.filter((s) => !isSeriesInPolicy(s) && (s.usedCount || 0) > 0),
    [allBuiltSeries, allowedDomainsSet, allowedCoreKeysSet]
  );

  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'all' | 'legacy' | DocumentNumberingDomain>('all');
  const [editingSeries, setEditingSeries] = useState<DocumentNumberingSeries | null>(null);
  const [draftPrefix, setDraftPrefix] = useState('');
  const [draftPattern, setDraftPattern] = useState('');
  const [draftDigits, setDraftDigits] = useState(5);
  const [draftNextNumber, setDraftNextNumber] = useState(1);
  const [draftCadence, setDraftCadence] = useState<DocumentResetCadence>('annual');

  useEffect(() => {
    setDomainFilter('all');
    setQuery('');
    setEditingSeries(null);
  }, [currentBusiness.id, currentBusiness.category]);

  useEffect(() => {
    if (domainFilter === 'legacy' && legacySeriesList.length === 0) {
      setDomainFilter('all');
      return;
    }
    if (domainFilter !== 'all' && domainFilter !== 'legacy' && !allowedDomainsSet.has(domainFilter)) {
      setDomainFilter('all');
    }
  }, [domainFilter, allowedDomainsSet, legacySeriesList.length]);

  const usedCount = useMemo(
    () => seriesList.filter((s) => (s.usedCount || 0) > 0).length,
    [seriesList]
  );
  const resettableCount = useMemo(
    () => seriesList.filter((s) => s.resetCadence !== 'never').length,
    [seriesList]
  );

  const filteredSeries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = domainFilter === 'legacy' ? legacySeriesList : seriesList;
    return source.filter((s) => {
      if (domainFilter !== 'all' && domainFilter !== 'legacy' && s.domain !== domainFilter) return false;
      if (!q) return true;
      const preview = resolveNextSeriesPreview(
        s,
        undefined,
        branchCode,
        currentBusinessConfig.fiscalCalendar
      ).toLowerCase();
      return (
        s.labelEn.toLowerCase().includes(q) ||
        s.labelFr.toLowerCase().includes(q) ||
        s.labelAr.toLowerCase().includes(q) ||
        s.pattern.toLowerCase().includes(q) ||
        s.prefix.toLowerCase().includes(q) ||
        preview.includes(q)
      );
    });
  }, [seriesList, legacySeriesList, domainFilter, query, branchCode, currentBusinessConfig.fiscalCalendar]);

  const groupedByDomain = useMemo(() => {
    const allowedOrder = domainFilter === 'legacy'
      ? DOMAIN_ORDER
      : DOMAIN_ORDER.filter((d) => allowedDomainsSet.has(d));
    const map = new Map<DocumentNumberingDomain, DocumentNumberingSeries[]>();
    for (const d of allowedOrder) {
      map.set(d, []);
    }
    for (const item of filteredSeries) {
      const arr = map.get(item.domain) || [];
      arr.push(item);
      map.set(item.domain, arr);
    }
    return allowedOrder
      .map((d) => ({ domain: d, items: map.get(d) || [] }))
      .filter((g) => g.items.length > 0);
  }, [filteredSeries, allowedDomainsSet, domainFilter]);

  const domainMeta = (domain: DocumentNumberingDomain) => {
    switch (domain) {
      case 'sales':
        return {
          label: L('SALES', 'VENTES', 'المبيعات'),
          icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
      case 'purchases':
        return {
          label: L('PURCHASES', 'ACHATS', 'المشتريات'),
          icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
      case 'treasury':
        return {
          label: L('TREASURY', 'TRÉSORERIE', 'الخزينة'),
          icon: <Coins size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
      case 'stock':
        return {
          label: L('STOCK', 'STOCK', 'المخزون'),
          icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
      case 'expenses':
        return {
          label: L('EXPENSES', 'DÉPENSES', 'المصاريف'),
          icon: <Hash size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
      case 'vertical':
        return {
          label: `${L('SECTOR', 'MÉTIER', 'النشاط')} · ${
            isAr ? blueprint.labelAr : isFr ? blueprint.labelFr : blueprint.labelEn
          }`,
          icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
        };
    }
  };

  const cadenceLabel = (cadence: DocumentResetCadence) => {
    switch (cadence) {
      case 'annual':
        return L('Resets every year', 'Repart chaque année', 'تُعاد سنوياً');
      case 'fiscal_year':
        return L('Resets per fiscal year', 'Repart par exercice', 'تُعاد حسب السنة المالية');
      case 'monthly':
        return L('Resets every month', 'Repart chaque mois', 'تُعاد شهرياً');
      case 'never':
        return L('Continuous sequence', 'Séquence continue', 'تسلسل مستمر');
    }
  };

  const openEditor = (s: DocumentNumberingSeries) => {
    setEditingSeries(s);
    setDraftPrefix(s.prefix);
    setDraftPattern(s.pattern);
    setDraftDigits(s.digits || 5);
    setDraftNextNumber(s.nextNumber || 1);
    setDraftCadence(s.resetCadence);
  };

  const modalPreview = useMemo(
    () =>
      formatDocumentNumberPattern({
        pattern: draftPattern,
        prefix: draftPrefix,
        digits: draftDigits,
        seqNumber: draftNextNumber,
        branchCode,
        fiscalCalendar: currentBusinessConfig.fiscalCalendar,
      }),
    [draftPattern, draftPrefix, draftDigits, draftNextNumber, branchCode, currentBusinessConfig.fiscalCalendar]
  );

  const handleSaveSeries = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeries || !canEdit) return;
    const cleanPrefix = (draftPrefix || editingSeries.prefix).trim().toUpperCase().slice(0, 12);
    const cleanPattern = (draftPattern || '{prefix}-{year}-{number:5}').trim();
    updateDocumentNumberingSeries({
      ...editingSeries,
      prefix: cleanPrefix,
      pattern: cleanPattern,
      digits: Math.min(8, Math.max(2, Number(draftDigits) || 5)),
      nextNumber: Math.max(1, Math.round(Number(draftNextNumber) || 1)),
      resetCadence: draftCadence,
      updatedAt: new Date().toISOString(),
    });
    showToast({
      type: 'success',
      title: L('Series Updated', 'Série mise à jour', 'تم تحديث الترقيم'),
      message: `${isAr ? editingSeries.labelAr : isFr ? editingSeries.labelFr : editingSeries.labelEn} → ${modalPreview}`,
    });
    setEditingSeries(null);
  };

  return (
    <div className="sq-elev-card">
      <div
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]"
      >
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-[var(--s1,4px)] px-[var(--s3,12px)] pb-[var(--s2,8px)]">
          <div className="flex items-center gap-[var(--card-head-gap,12px)]">
            <div
              data-sq="tile"
              data-sq-border="none"
              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
            >
              <Hash size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="t-pod text-[var(--ink)]">
              {L('Document Numbering', 'Numérotation des documents', 'ترقيم المستندات')}
            </h3>
          </div>

          <div className="flex items-center gap-3 t-cap text-[var(--muted)] tabular-nums shrink-0">
            <span>
              <strong className="text-[var(--ink)]">{seriesList.length}</strong>{' '}
              {L('series', 'séries', 'سلاسل')}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[var(--ink)]">{usedCount}</strong>{' '}
              {L('used', 'utilisées', 'مستخدمة')}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[var(--ink)]">{resettableCount}</strong>{' '}
              {L('auto-reset', 'réinitialisées', 'تُعاد تلقائياً')}
            </span>
          </div>
        </div>

        {/* Search & Domain Filter */}
        <div className="px-[var(--s3,12px)] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="relative w-full md:max-w-xs">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" /></span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L(
                'Search a document or pattern…',
                'Rechercher un document ou un format…',
                'ابحث عن مستند أو صيغة…'
              )}
              className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[var(--card)] border border-[var(--line)] t-small text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: L('All', 'Toutes', 'الكل') },
                { id: 'vertical', label: L('Sector', 'Métier', 'النشاط') },
                { id: 'sales', label: L('Sales', 'Ventes', 'المبيعات') },
                { id: 'purchases', label: L('Purchases', 'Achats', 'المشتريات') },
                { id: 'treasury', label: L('Treasury', 'Trésorerie', 'الخزينة') },
                { id: 'stock', label: L('Stock', 'Stock', 'المخزون') },
                { id: 'expenses', label: L('Expenses', 'Dépenses', 'المصاريف') },
                ...(legacySeriesList.length > 0
                  ? [{ id: 'legacy' as const, label: L(`Archived / Legacy (${legacySeriesList.length})`, `Archivées / Héritées (${legacySeriesList.length})`, `مؤرشفة / سابقة (${legacySeriesList.length})`) }]
                  : []),
              ] as const
            )
              .filter((tab) => tab.id === 'all' || tab.id === 'legacy' || allowedDomainsSet.has(tab.id))
              .map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDomainFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-[8px] t-cap font-medium transition-colors cursor-pointer ${
                    domainFilter === tab.id
                      ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                      : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--line)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </div>
        </div>

        {/* Domain Groups */}
        <div className="flex flex-col gap-[var(--card-gap,12px)] px-[var(--s3,12px)]">
          {groupedByDomain.map((group) => {
            const meta = domainMeta(group.domain);
            return (
              <div key={group.domain} className="flex flex-col gap-[var(--card-gap,12px)]">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="t-cap font-semibold tracking-wide text-[var(--muted)] uppercase">
                    {meta.label}
                  </span>
                  <span className="t-cap text-[var(--muted)] tabular-nums">{group.items.length}</span>
                </div>

                <div className="flex flex-col gap-[var(--card-gap,12px)]">
                  {group.items.map((series) => {
                    const preview = resolveNextSeriesPreview(
                      series,
                      undefined,
                      branchCode,
                      currentBusinessConfig.fiscalCalendar
                    );
                    const label = isAr
                      ? series.labelAr
                      : isFr
                      ? series.labelFr
                      : series.labelEn;
                    const usedText =
                      series.usedCount > 0
                        ? L(
                            `${series.usedCount} issued`,
                            `${series.usedCount} émis`,
                            `${series.usedCount} صادر`
                          )
                        : L('Never used', 'Jamais utilisé', 'لم يُستخدم بعد');

                    return (
                      <div
                        key={series.id}
                        data-sq="card"
                        data-sq-border="none"
                        className="overflow-hidden transition-[box-shadow,background-color] duration-200 bg-[var(--card)]"
                      >
                        <button
                          type="button"
                          onClick={() => openEditor(series)}
                          className="w-full min-h-[60px] px-[var(--s4,16px)] py-[var(--s3,10px)] flex items-center justify-between gap-[var(--s3,12px)] text-start cursor-pointer select-none transition-colors duration-150 hover:bg-[var(--hover)]"
                        >
                          <div className="flex items-center gap-[var(--s3,12px)] min-w-0 flex-1">
                            <div
                              data-sq="tile"
                              data-sq-border="none"
                              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
                              className="w-9 h-9 flex items-center justify-center shrink-0"
                            >
                              {meta.icon}
                            </div>
                            <div className="flex flex-col gap-[2px] min-w-0 flex-1">
                              <div className="t-label font-bold text-[var(--ink)] truncate">
                                {label}
                              </div>
                              <div className="t-cap text-[var(--muted)] truncate">
                                <span className="font-mono">{series.pattern}</span>
                                <span> · {cadenceLabel(series.resetCadence)}</span>
                                <span className="tabular-nums"> · {usedText}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-[var(--s3,10px)] shrink-0">
                            <div className="t-cap font-mono font-semibold text-[var(--ink)] tabular-nums">
                              {preview}
                            </div>
                            <span
                              aria-hidden="true"
                              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 bg-[var(--chip)] text-[var(--ink)] transition-colors duration-150"
                            >
                              <ChevronRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:rotate-180" />
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Series Configurator Modal */}
      <Modal
        isOpen={Boolean(editingSeries)}
        onClose={() => setEditingSeries(null)}
        title={
          editingSeries
            ? isAr
              ? editingSeries.labelAr
              : isFr
              ? editingSeries.labelFr
              : editingSeries.labelEn
            : ''
        }
      >
        {editingSeries && (
          <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSaveSeries} className="flex flex-col gap-4">
            <div className="p-3.5 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Layers size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="t-cap text-[var(--muted)]">
                  {L('Next reference preview', 'Aperçu prochaine référence', 'معاينة المرجع القادم')}
                </span>
              </div>
              <span className="font-mono text-sm font-bold text-[var(--ink)] tabular-nums">
                {modalPreview}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={L('Prefix', 'Préfixe', 'البادئة')}
                value={draftPrefix}
                disabled={!canEdit}
                onChange={(val) => setDraftPrefix(val.toUpperCase())}
              />
              <LabelInput
                type="number"
                min={2}
                max={8}
                label={L('Counter Digits', 'Nombre de chiffres', 'عدد الأرقام')}
                value={draftDigits}
                disabled={!canEdit}
                onChange={(val) => {
                  const n = Math.min(8, Math.max(2, Number(val) || 5));
                  setDraftDigits(n);
                  setDraftPattern((p) => p.replace(/\{number(?::\d+)?\}/gi, `{number:${n}}`));
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <LabelInput
                label={L('Numbering Pattern', 'Modèle de format', 'صيغة الترقيم')}
                value={draftPattern}
                disabled={!canEdit}
                onChange={(val) => setDraftPattern(val)}
              />
              <div className="flex flex-wrap gap-1.5">
                {PATTERN_TOKENS.map((tok) => (
                  <button
                    key={tok.token}
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      setDraftPattern((prev) =>
                        prev ? `${prev}${prev.endsWith('-') || prev.endsWith('/') ? '' : '-'}${tok.token}` : tok.token
                      )
                    }
                    className="px-2 py-0.5 rounded-[6px] bg-[var(--chip)] border border-[var(--line)] t-cap font-mono text-[var(--ink)] hover:border-[var(--pri)] cursor-pointer"
                  >
                    {tok.token}{' '}
                    <span className="font-sans text-[var(--muted)]">
                      · {isAr ? tok.hintAr : isFr ? tok.hintFr : tok.hintEn}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                type="number"
                min={1}
                label={L('Next Sequence Number', 'Prochain numéro', 'الرقم المتسلسل التالي')}
                value={draftNextNumber}
                disabled={!canEdit}
                onChange={(val) => setDraftNextNumber(Math.max(1, Number(val) || 1))}
              />
              <LabelSelect
                label={L('Sequence Reset', 'Réinitialisation séquence', 'إعادة ضبط التسلسل')}
                value={draftCadence}
                disabled={!canEdit}
                onChange={(val) => setDraftCadence(val as DocumentResetCadence)}
                options={[
                  { value: 'annual', label: L('Every calendar year', 'Chaque année civile', 'كل سنة ميلادية') },
                  { value: 'fiscal_year', label: L('Every fiscal year', 'Chaque exercice comptable', 'كل سنة مالية') },
                  { value: 'monthly', label: L('Every month', 'Chaque mois', 'كل شهر') },
                  { value: 'never', label: L('Never reset (continuous)', 'Jamais (continu)', 'مستمر بدون إعادة') },
                ]}
              />
            </div>

            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
              <AtriumButton type="button" variant="secondary" size="sm" onClick={() => setEditingSeries(null)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </AtriumButton>
              {canEdit && (
                <AtriumButton type="submit" size="sm">
                  {L('Apply Pattern', 'Appliquer le format', 'حفظ الصيغة')}
                </AtriumButton>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
