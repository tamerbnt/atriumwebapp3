import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Download,
  Plus,
  Scale,
  X,
} from 'lucide-react';
import type {
  ScfJournalCode,
  ScfJournalEntry,
} from '../../../types/index';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { isExecutiveRole } from '../../../utils/businessConfig';
import { buildScfCsvContent } from '../../../utils/scfAccountingEngine';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentJournalEntriesFromState,
  selectCurrentScfAccountsFromState,
  selectCurrentScfPeriodsFromState,
  selectCurrentScfPostingFailuresFromState,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { KineticModalShell } from '../../ui/kinetic';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { preloadTabModule, useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { ScfAccountingTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { ScfManualEntryModal } from './ScfManualEntryModal';
import { EntityAttachmentsPod } from '../governance/EntityAttachmentsPod';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

const loadScfSecondaryTabs = () => import('./ScfSecondaryTabs');
const ScfSecondaryTabs = React.lazy(() =>
  loadScfSecondaryTabs().then((m) => ({ default: m.ScfSecondaryTabs }))
);

type ScfSubTab =
  | 'journal'
  | 'queue'
  | 'trial_balance'
  | 'general_ledger'
  | 'reconciliation'
  | 'g50_aid'
  | 'periods_chart';

interface ScfAccountingWorkspaceProps {
  sourceVerticalFilter?: string;
  compactHeader?: boolean;
}

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const ScfAccountingWorkspace: React.FC<ScfAccountingWorkspaceProps> = ({
  sourceVerticalFilter,
  compactHeader = false,
}) => {
  const { language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    scfAccounts,
    scfPeriods,
    journalEntries,
    pendingFailuresCount,
    currentUser,
    businessConfig,
  } = useAtriumSelector(
    (s) => ({
      scfAccounts: selectCurrentScfAccountsFromState(s),
      scfPeriods: selectCurrentScfPeriodsFromState(s),
      journalEntries: selectCurrentJournalEntriesFromState(s),
      pendingFailuresCount: selectCurrentScfPostingFailuresFromState(s).filter(
        (f) => f.status === 'pending'
      ).length,
      currentUser: s.currentUser,
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const { reverseJournalEntry, openSettingsTab } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const fiscalCalendar = businessConfig?.fiscalCalendar;

  const [activeTab, setActiveTab] = useState<ScfSubTab>('journal');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const [verticalScope, setVerticalScope] = useState<'all' | 'vertical'>(
    sourceVerticalFilter ? 'vertical' : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = React.useDeferredValue(searchQuery);
  const [journalFilter, setJournalFilter] = useState<ScfJournalCode | 'ALL'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');

  // Modals & Inline Forms
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [reversalTarget, setReversalTarget] = useState<ScfJournalEntry | null>(null);
  const [reversalDate, setReversalDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [reversalReason, setReversalReason] = useState('');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);

  const canManagePeriods =
    isExecutiveRole(currentUser?.role, currentUser?.roleRank) ||
    currentUser?.role === 'expert_comptable';

  const scopedEntries = useMemo(() => {
    if (verticalScope === 'vertical' && sourceVerticalFilter) {
      return journalEntries.filter((e) => e.sourceVertical === sourceVerticalFilter);
    }
    return journalEntries;
  }, [journalEntries, verticalScope, sourceVerticalFilter]);

  const filteredEntries = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return scopedEntries.filter((e) => {
      if (journalFilter !== 'ALL' && e.journalCode !== journalFilter) return false;
      if (periodFilter !== 'ALL' && e.periodKey !== periodFilter) return false;
      if (q) {
        const lineMatch = e.lines.some(
          (l) =>
            l.accountCode.toLowerCase().includes(q) ||
            (l.partyName || '').toLowerCase().includes(q)
        );
        if (
          !e.entryNumber.toLowerCase().includes(q) &&
          !e.pieceRef.toLowerCase().includes(q) &&
          !e.libelle.toLowerCase().includes(q) &&
          !lineMatch
        ) {
          return false;
        }
      }
      return true;
    });
  }, [scopedEntries, journalFilter, periodFilter, deferredSearchQuery]);

  const ledgerTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const e of scopedEntries) {
      debit += e.totalDebitCentimes;
      credit += e.totalCreditCentimes;
    }
    return {
      debit,
      credit,
      balanced: debit === credit,
    };
  }, [scopedEntries]);

  const mergedPeriods = useMemo(() => {
    const map = new Map<
      string,
      {
        periodKey: string;
        status: 'open' | 'closed';
        reopenReason?: string;
        updatedAt?: string;
      }
    >();
    for (const m of businessConfig?.accountingPeriodClosedMonths || []) {
      map.set(m, { periodKey: m, status: 'closed' });
    }
    for (const p of scfPeriods) {
      map.set(p.periodKey, {
        periodKey: p.periodKey,
        status: p.status,
        reopenReason: p.reopenReason,
        updatedAt: p.updatedAt,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      b.periodKey.localeCompare(a.periodKey)
    );
  }, [scfPeriods, businessConfig?.accountingPeriodClosedMonths]);

  const closedPeriodsCount = useMemo(
    () => mergedPeriods.filter((p) => p.status === 'closed').length,
    [mergedPeriods]
  );

  const availablePeriodOptions = useMemo(() => {
    const set = new Set<string>([new Date().toISOString().slice(0, 7)]);
    for (const e of scopedEntries) set.add(e.periodKey);
    for (const p of mergedPeriods) set.add(p.periodKey);
    return [
      { value: 'ALL', label: isAr ? 'كل الفترات' : isEn ? 'All Periods' : 'Toutes périodes' },
      ...Array.from(set)
        .sort((a, b) => b.localeCompare(a))
        .map((pk) => ({ value: pk, label: pk })),
    ];
  }, [scopedEntries, mergedPeriods, isAr, isEn]);

  const handleConfirmReversal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTarget) return;
    const res = reverseJournalEntry(reversalTarget.id, reversalDate, reversalReason);
    if (res.ok || res.errorCode === 'SCF_PERIOD_CLOSED') {
      setReversalTarget(null);
      setReversalReason('');
    }
  };

  const handleExportJournalCsv = () => {
    const csv = buildScfCsvContent(
      ['N° Écriture', 'Journal', 'Date', 'Période', 'Pièce', 'Libellé', 'Débit DA', 'Crédit DA', 'Statut'],
      filteredEntries.map((e) => [
        e.entryNumber,
        e.journalCode,
        e.entryDate,
        e.periodKey,
        e.pieceRef,
        e.libelle,
        centimesToDzd(e.totalDebitCentimes).toFixed(2),
        centimesToDzd(e.totalCreditCentimes).toFixed(2),
        e.status,
      ])
    );
    triggerCsvDownload(`atrium-scf-journal-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    showToast({
      type: 'success',
      title: isAr ? 'تم التصدير' : isEn ? 'Journal Exported' : 'Journal SCF exporté',
      message: `${filteredEntries.length} écritures`,
    });
  };

  const beadTabOptions = useMemo(
    () => [
      {
        value: 'journal',
        label: isAr ? 'اليومية' : isEn ? 'Journal' : 'Journal',
        count: scopedEntries.length > 0 ? scopedEntries.length : undefined,
        'data-testid': 'scf-tab-journal',
      },
      {
        value: 'queue',
        label: isAr ? 'غير مرحّلة' : isEn ? 'Unposted Queue' : 'En attente',
        count: pendingFailuresCount > 0 ? pendingFailuresCount : undefined,
        'data-testid': 'scf-tab-queue',
      },
      {
        value: 'trial_balance',
        label: isAr ? 'ميزان المراجعة' : isEn ? 'Trial Balance' : 'Balance Générale',
        'data-testid': 'scf-tab-trial_balance',
      },
      {
        value: 'general_ledger',
        label: isAr ? 'دفتر الأستاذ' : isEn ? 'General Ledger' : 'Grand Livre',
        'data-testid': 'scf-tab-general_ledger',
      },
      {
        value: 'reconciliation',
        label: isAr ? 'المطابقة البنكية' : isEn ? 'Reconciliation' : 'Rapprochement',
        'data-testid': 'scf-tab-reconciliation',
      },
      {
        value: 'g50_aid',
        label: isAr ? 'تحضير G50 / TVA' : isEn ? 'TVA / G50 Aid' : 'Aide TVA / G50',
        'data-testid': 'scf-tab-g50_aid',
      },
      {
        value: 'periods_chart',
        label: isAr ? 'الفترات والحسابات' : isEn ? 'Periods & Chart' : 'Périodes & Plan',
        'data-testid': 'scf-tab-periods_chart',
      },
    ],
    [isAr, isEn, scopedEntries.length, pendingFailuresCount]
  );

  const handleTabChange = useCallback((v: string) => {
    setActiveTab(v as ScfSubTab);
  }, []);

  const handleTabHover = useCallback((v: string) => {
    if (v !== 'journal') preloadTabModule(loadScfSecondaryTabs);
  }, []);

  return (
    <div className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'} data-testid="scf-accounting-workspace">
      {/* Header & KPI Strip */}
      <div
        data-sq="card"
        data-sq-border="solid"
        className="bg-[var(--card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Scale size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h2 className={compactHeader ? 't-label font-semibold text-[var(--ink)]' : 't-card font-semibold text-[var(--ink)]'}>
              {isAr
                ? 'المحاسبة العامة المزدوجة (SCF 07-11)'
                : isEn
                  ? 'Shared SCF Accounting Engine (Loi 07-11)'
                  : 'Comptabilité Générale Partagée SCF (Loi 07-11)'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {fiscalCalendar && (
              <button
                type="button"
                onClick={() => openSettingsTab('business_fiscal', 'fiscal_closure', 'fiscal_closure')}
                className="px-2.5 py-1 rounded-lg border border-[var(--line)] t-cap text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer tabular-nums"
              >
                {isAr ? 'السنة المالية:' : isEn ? 'Fiscal Year:' : 'Exercice :'} {String(fiscalCalendar.fiscalStartDay || 1).padStart(2, '0')}/{String(fiscalCalendar.fiscalStartMonth || 1).padStart(2, '0')}
                {fiscalCalendar.hardClosedUntil ? ` · 🔒 ${fiscalCalendar.hardClosedUntil}` : fiscalCalendar.softClosedUntil ? ` · ⚠ ${fiscalCalendar.softClosedUntil}` : ''}
              </button>
            )}
            {sourceVerticalFilter && (
              <button
                type="button"
                onClick={() => setVerticalScope((v) => (v === 'vertical' ? 'all' : 'vertical'))}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] t-cap font-medium text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
              >
                {verticalScope === 'vertical'
                  ? isAr ? 'عرض كل النشاطات' : isEn ? 'Show All Verticals' : 'Tout le cabinet / société'
                  : isAr ? 'نشاطي فقط' : isEn ? 'Filter This Vertical' : 'Ce module uniquement'}
              </button>
            )}
            {!isReadOnlyAuditor && (
              <AtriumButton
                variant="primary"
                size="sm"
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setIsNewModalOpen(true)}
                data-testid="scf-new-entry-btn"
              >
                {isAr ? 'قيد محاسبي جديد' : isEn ? 'New SCF Entry' : 'Nouvelle Écriture SCF'}
              </AtriumButton>
            )}
          </div>
        </div>

        {/* Unified 4-metric strip (flat grid with hairline dividers) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--line)] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)] tabular-nums">
          <div className="p-3">
            <div className="t-cap text-[var(--muted)]">
              {isAr ? 'القيود المرحّلة' : isEn ? 'Posted Entries' : 'Écritures comptables'}
            </div>
            <div className="t-card font-semibold text-[var(--ink)] mt-0.5">
              {scopedEntries.length}
            </div>
          </div>
          <div className="p-3">
            <div className="t-cap text-[var(--muted)]">
              {isAr ? 'توازن القيد المزدوج' : isEn ? 'Double-Entry Balance' : 'Équilibre Partie Double'}
            </div>
            <div className="t-card font-semibold text-[var(--ok-fg)] mt-0.5 flex items-center gap-1.5">
              <span>{formatMoney(centimesToDzd(ledgerTotals.debit), language)}</span>
              <span className="t-cap font-mono text-[var(--ok-fg)]">
                {ledgerTotals.balanced ? 'Δ=0' : 'Δ≠0'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className="p-3 text-start hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <div className="t-cap text-[var(--muted)]">
              {isAr ? 'قيود قيد الانتظار' : isEn ? 'Unposted Queue' : 'File d’attente SCF'}
            </div>
            <div
              className={`t-card font-semibold mt-0.5 flex items-center gap-1.5 ${
                pendingFailuresCount > 0
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-[var(--ink)]'
              }`}
            >
              {pendingFailuresCount > 0 && <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />}
              <span data-testid="scf-pending-queue-count">{pendingFailuresCount}</span>
            </div>
          </button>
          <div className="p-3">
            <div className="t-cap text-[var(--muted)]">
              {isAr ? 'الفترات المغلقة' : isEn ? 'Closed Periods' : 'Périodes clôturées'}
            </div>
            <div className="t-card font-semibold text-[var(--ink)] mt-0.5">
              {closedPeriodsCount}
            </div>
          </div>
        </div>

        {/* Sub-tab Strip */}
        <div className="pt-2">
          <BeadTabs
            value={activeTab}
            onValueChange={handleTabChange}
            onTabHover={handleTabHover}
            onTransitionSettle={tabTransition.notifySettled}
            aria-label={isAr ? 'أقسام المحاسبة' : isEn ? 'Accounting sections' : 'Sections comptables'}
            options={beadTabOptions}
          />
        </div>
      </div>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={displayTab}
        skeleton={<ScfAccountingTabSkeleton subTab={tabTransition.activeTab} />}
      >
      {/* TAB 1: JOURNAL */}
      {displayTab === 'journal' && (
        <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <LabelInput
                label={isAr ? 'بحث' : isEn ? 'Search' : 'Rechercher'}
                placeholder={isAr ? 'رقم القيد، المرجع، الحساب...' : 'N° EC, pièce, compte, tiers...'}
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>
            <LabelSelect
              label={isAr ? 'دفتر اليومية' : 'Journal'}
              value={journalFilter}
              onChange={(v) => setJournalFilter(v as ScfJournalCode | 'ALL')}
              options={[
                { value: 'ALL', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                { value: 'VE', label: 'VE · Ventes' },
                { value: 'AC', label: 'AC · Achats' },
                { value: 'BQ', label: 'BQ · Banque' },
                { value: 'CA', label: 'CA · Caisse' },
                { value: 'PA', label: 'PA · Paie' },
                { value: 'ST', label: 'ST · Stocks' },
                { value: 'OD', label: 'OD · Divers' },
              ]}
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <LabelSelect
                  label={isAr ? 'الفترة' : isEn ? 'Period' : 'Période'}
                  value={periodFilter}
                  onChange={setPeriodFilter}
                  options={availablePeriodOptions}
                />
              </div>
              <AtriumButton
                variant="outline"
                size="sm"
                icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handleExportJournalCsv}
              >
                CSV
              </AtriumButton>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[var(--line)] rounded-xl">
              <span className="inline-flex items-center justify-center shrink-0 mx-auto text-[var(--muted)]"><BookOpen size={20} strokeWidth={1.8} aria-hidden="true" className="mx-auto" /></span>
              <p className="t-small font-medium text-[var(--ink)]">
                {isAr ? 'لا توجد قيود مسجلة بعد' : isEn ? 'No SCF entries recorded yet' : 'Aucune écriture SCF enregistrée'}
              </p>
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? 'تصدر الفواتير أو المدفوعات تلقائياً قيوداً هنا، أو أضف قيداً يدوياً.'
                  : isEn
                    ? 'Issued invoices, payments, payroll, stock, or POS sales auto-post here, or create a manual entry.'
                    : 'L’émission de factures, règlements, paie, achats ou stocks alimente automatiquement ce journal.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
              {filteredEntries.map((entry) => {
                const isExpanded = expandedEntryId === entry.id;
                return (
                  <div key={entry.id} className="atr-cv-auto bg-[var(--card)]">
                    <div
                      onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono t-small font-semibold text-[var(--brand-text)]">
                            {entry.entryNumber}
                          </span>
                          <span className="font-mono t-cap px-1.5 py-0.5 rounded bg-[var(--chip)] text-[var(--ink)]">
                            {entry.journalCode}
                          </span>
                          <span className="t-cap tabular-nums text-[var(--muted)]">
                            {entry.entryDate} · {entry.pieceRef}
                          </span>
                          {entry.currency !== 'DZD' && (
                            <span className="font-mono t-cap text-[var(--brand-text)]">
                              [{entry.currency} @ {entry.fxRate}]
                            </span>
                          )}
                          {entry.status === 'reversed' && (
                            <span className="t-cap font-semibold text-amber-700 dark:text-amber-300">
                              ({isAr ? 'معكوس' : isEn ? 'Reversed' : 'Contre-passée'})
                            </span>
                          )}
                        </div>
                        <div className="t-small font-medium text-[var(--ink)] truncate">
                          {entry.libelle}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="t-small font-semibold text-[var(--ink)]">
                          {formatMoney(centimesToDzd(entry.totalDebitCentimes), language)}
                        </span>
                        {!isReadOnlyAuditor && entry.status === 'posted' && entry.sourceEventType !== 'reversal' && (
                          <AtriumButton
                            variant="outline"
                            size="xs"
                            icon={<ArrowLeftRight size={16} strokeWidth={2} aria-hidden="true" />}
                            data-testid={`scf-reverse-btn-${entry.id}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setReversalTarget(entry);
                              setReversalDate(new Date().toISOString().slice(0, 10));
                              setReversalReason('');
                            }}
                          >
                            {isAr ? 'عكس القيد' : isEn ? 'Reverse' : 'Contre-passer'}
                          </AtriumButton>
                        )}
                      </div>
                    </div>

                    {(isExpanded || filteredEntries.length <= 8) && (
                      <div className="px-3.5 pb-3 pt-1 bg-[var(--panel)] border-t border-[var(--line)]">
                        <div className="grid grid-cols-12 gap-2 t-cap font-semibold text-[var(--muted)] pb-1">
                          <span className="col-span-2 font-mono">Compte</span>
                          <span className="col-span-6">Intitulé / Tiers</span>
                          <span className="col-span-2 text-end">Débit</span>
                          <span className="col-span-2 text-end">Crédit</span>
                        </div>
                        {entry.lines.map((l) => (
                          <div
                            key={l.id}
                            className="grid grid-cols-12 gap-2 t-cap py-1 border-t border-[var(--line)] tabular-nums"
                          >
                            <span className="col-span-2 font-mono font-semibold text-[var(--ink)]">
                              {l.accountCode}
                            </span>
                            <span className="col-span-6 text-[var(--ink)] truncate">
                              {l.accountLabel}
                              {l.partyName ? ` · ${l.partyName}` : ''}
                            </span>
                            <span className="col-span-2 text-end font-medium text-[var(--ink)]">
                              {l.debitCentimes > 0
                                ? formatMoney(centimesToDzd(l.debitCentimes), language)
                                : '—'}
                            </span>
                            <span className="col-span-2 text-end font-medium text-[var(--ink)]">
                              {l.creditCentimes > 0
                                ? formatMoney(centimesToDzd(l.creditCentimes), language)
                                : '—'}
                            </span>
                          </div>
                        ))}
                        {isExpanded && (
                          <div className="pt-2.5 mt-2 border-t border-[var(--line)]">
                            <EntityAttachmentsPod
                              entityType="scf_entry"
                              entityId={entry.id}
                              entityLabel={entry.entryNumber}
                              compact
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Secondary Sub-tabs (lazy-loaded on demand + prefetched on hover) */}
      {displayTab !== 'journal' && (
        <ScfSecondaryTabs
          subTab={displayTab}
          scopedEntries={scopedEntries}
          scfAccounts={scfAccounts}
          mergedPeriods={mergedPeriods}
          availablePeriodOptions={availablePeriodOptions}
          periodFilter={periodFilter}
          onPeriodFilterChange={setPeriodFilter}
          journalFilter={journalFilter}
          onJournalFilterChange={setJournalFilter}
          canManagePeriods={canManagePeriods}
        />
      )}
      </TabTransitionPanel>

      {/* Manual Entry Modal */}
      <ScfManualEntryModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        accounts={scfAccounts}
        sourceVertical={sourceVerticalFilter}
      />

      {/* Reversal Confirmation Modal (React modal, never window.prompt) */}
      <KineticModalShell
        isOpen={Boolean(reversalTarget)}
        onClose={() => setReversalTarget(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'عكس القيد المحاسبي' : 'Contre-passation SCF'}
      >
        {reversalTarget && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="w-full bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <span className="t-label font-semibold text-[var(--ink)]">
                {isAr ? 'تأكيد عكس القيد' : isEn ? 'Confirm Reversal' : 'Contre-passation d’écriture'}
              </span>
              <button
                type="button"
                onClick={() => setReversalTarget(null)}
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="scf-reversal-form" onSubmit={handleConfirmReversal} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <p className="t-cap text-[var(--muted)] pb-3 border-b border-[var(--atr-divider)]">
                <span className="font-mono font-semibold text-[var(--ink)]">{reversalTarget.entryNumber}</span> ·{' '}
                {reversalTarget.libelle}
              </p>
              <LabelInput
                type="date"
                label={isAr ? 'تاريخ العكس' : isEn ? 'Reversal Date' : 'Date de contre-passation'}
                value={reversalDate}
                onChange={setReversalDate}
                required
              />
              <LabelInput
                label={isAr ? 'سبب العكس' : isEn ? 'Reason' : 'Motif de contre-passation'}
                placeholder={isAr ? 'خطأ في الإدخال أو إلغاء' : 'Ex: Erreur d’imputation'}
                value={reversalReason}
                onChange={setReversalReason}
              />
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setReversalTarget(null)}>
                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
              </AtriumButton>
              <AtriumButton type="submit" form="scf-reversal-form" variant="primary" size="sm" data-testid="scf-confirm-reversal-btn">
                {isAr ? 'تأكيد العكس' : isEn ? 'Post Reversal' : 'Valider Contre-passation'}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

    </div>
  );
};
