import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Landmark,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import type {
  ScfAccount,
  ScfAccountClass,
  ScfAccountType,
  ScfJournalCode,
  ScfJournalEntry,
} from '../../../types/index';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import {
  buildScfCsvContent,
  computeBankCashReconciliation,
  computeGeneralLedger,
  computeTrialBalance,
  computeTvaG50AidReport,
  getG50PreparationDisclaimer,
} from '../../../utils/scfAccountingEngine';
import {
  selectCurrentScfPostingFailuresFromState,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { useDeferredTabHydration } from '../../../hooks/useTabTransition';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ScfPrintReportModal, type ScfPrintReportKind } from './ScfPrintReportModal';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

export type ScfSecondarySubTab =
  | 'queue'
  | 'trial_balance'
  | 'general_ledger'
  | 'reconciliation'
  | 'g50_aid'
  | 'periods_chart';

interface MergedPeriodRow {
  periodKey: string;
  status: 'open' | 'closed';
  reopenReason?: string;
  updatedAt?: string;
}

interface ScfSecondaryTabsProps {
  subTab: ScfSecondarySubTab;
  scopedEntries: ScfJournalEntry[];
  scfAccounts: ScfAccount[];
  mergedPeriods: MergedPeriodRow[];
  availablePeriodOptions: Array<{ value: string; label: string }>;
  periodFilter: string;
  onPeriodFilterChange: (val: string) => void;
  journalFilter: ScfJournalCode | 'ALL';
  onJournalFilterChange: (val: ScfJournalCode | 'ALL') => void;
  canManagePeriods: boolean;
}

function triggerCsvDownload(filename: string, csvContent: string) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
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

const ScfQueueTab: React.FC<{ canManagePeriods: boolean }> = ({ canManagePeriods }) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const scfPostingFailures = useAtriumSelector(selectCurrentScfPostingFailuresFromState);
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const { retryScfPostingFailure, dismissScfPostingFailure, setAccountingPeriodStatus } =
    useAtriumActions();

  return (
    <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="t-label font-semibold text-[var(--ink)]">
          {isAr
            ? 'قائمة القيود المعلقة وإعادة المحاولة'
            : isEn
              ? 'Unposted Queue & Failure Recovery'
              : 'Écritures en Attente & File de Reprise SCF'}
        </h3>
      </div>

      {scfPostingFailures.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-dashed border-[var(--line)] rounded-xl">
          <span className="inline-flex items-center justify-center shrink-0 mx-auto text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="mx-auto" /></span>
          <p className="t-small font-medium text-[var(--ink)]">
            {isAr ? 'لا توجد قيود معلقة' : isEn ? 'Zero unposted items' : 'Aucune écriture en attente'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
          {scfPostingFailures.map((f) => {
            const fPeriodKey = f.entryDate.slice(0, 7);
            return (
              <div
                key={f.id}
                data-testid={`scf-failure-row-${f.id}`}
                className="atr-cv-auto p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono t-small font-semibold text-[var(--ink)]">
                      {f.sourceRef}
                    </span>
                    <span className="font-mono t-cap px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-200">
                      {f.errorCode}
                    </span>
                    <span className="t-cap tabular-nums text-[var(--muted)]">
                      {f.entryDate} · {f.attempts} {isAr ? 'محاولة' : 'tentative(s)'}
                    </span>
                    <span
                      className={`t-cap font-semibold ${
                        f.status === 'resolved'
                          ? 'text-[var(--ok-fg)]'
                          : f.status === 'dismissed'
                            ? 'text-[var(--muted)]'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      [{f.status}]
                    </span>
                  </div>
                  <p className="t-cap text-[var(--atr-danger)]">{f.errorMessage}</p>
                </div>
                {!isReadOnlyAuditor && f.status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {f.errorCode === 'SCF_PERIOD_CLOSED' && canManagePeriods && (
                      <AtriumButton
                        variant="outline"
                        size="xs"
                        icon={<Unlock size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() =>
                          setAccountingPeriodStatus(
                            fPeriodKey,
                            'open',
                            'Reprise file SCF'
                          )
                        }
                      >
                        {isAr ? `فتح ${fPeriodKey}` : `Réouvrir ${fPeriodKey}`}
                      </AtriumButton>
                    )}
                    <AtriumButton
                      variant="primary"
                      size="xs"
                      icon={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
                      data-testid="scf-retry-failure-btn"
                      onClick={() => retryScfPostingFailure(f.id)}
                    >
                      {isAr ? 'إعادة المحاولة' : isEn ? 'Retry' : 'Relancer'}
                    </AtriumButton>
                    <AtriumButton
                      variant="ghost"
                      size="xs"
                      onClick={() => dismissScfPostingFailure(f.id)}
                    >
                      {isAr ? 'تجاهل' : isEn ? 'Dismiss' : 'Ignorer'}
                    </AtriumButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ScfPeriodsChartTab: React.FC<{
  scfAccounts: ScfAccount[];
  mergedPeriods: MergedPeriodRow[];
  canManagePeriods: boolean;
}> = ({ scfAccounts, mergedPeriods, canManagePeriods }) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const { setAccountingPeriodStatus, upsertScfAccount } = useAtriumActions();
  const tableHydrated = useDeferredTabHydration('periods_chart', true);

  const [periodInput, setPeriodInput] = useState(() => new Date().toISOString().slice(0, 7));
  const [periodReason, setPeriodReason] = useState('');
  const [newAcctCode, setNewAcctCode] = useState('');
  const [newAcctLabelFr, setNewAcctLabelFr] = useState('');
  const [newAcctClass, setNewAcctClass] = useState<string>('6');
  const [newAcctReconcilable, setNewAcctReconcilable] = useState(false);

  const handleCreateCustomAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAcctCode.trim() || !newAcctLabelFr.trim()) return;
    const clsNum = Number(newAcctClass);
    const scfClass = (clsNum >= 1 && clsNum <= 7 ? clsNum : 4) as ScfAccountClass;
    const accountType: ScfAccountType =
      scfClass === 1
        ? 'equity'
        : scfClass === 2 || scfClass === 3 || scfClass === 5
          ? 'asset'
          : scfClass === 6
            ? 'expense'
            : scfClass === 7
              ? 'revenue'
              : 'liability';
    const normalBalance = scfClass === 1 || scfClass === 7 ? 'credit' : 'debit';
    const saved = upsertScfAccount({
      code: newAcctCode,
      labelFr: newAcctLabelFr,
      scfClass,
      normalBalance,
      accountType,
      isReconcilable: newAcctReconcilable,
    });
    if (saved) {
      setNewAcctCode('');
      setNewAcctLabelFr('');
      setNewAcctReconcilable(false);
    }
  };

  return (
    <div className="space-y-4">
      <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h3 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'إغلاق وفتح الفترات المحاسبية' : isEn ? 'Accounting Period Locks' : 'Clôture & Réouverture des Périodes'}
            </h3>
          </div>
          {!canManagePeriods && (
            <span className="t-cap text-amber-700 dark:text-amber-300 font-medium">
              {isAr ? 'يتطلب صلاحية المدير أو الخبير المحاسب' : 'Réservé Dirigeant / Expert-Comptable'}
            </span>
          )}
        </div>

        {!isReadOnlyAuditor && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <LabelInput
              type="month"
              label={isAr ? 'الشهر' : isEn ? 'Month' : 'Période (YYYY-MM)'}
              value={periodInput}
              onChange={setPeriodInput}
            />
            <div className="sm:col-span-2">
              <LabelInput
                label={isAr ? 'السبب / الملاحظة' : isEn ? 'Reason (Audit)' : 'Motif (Journal d’audit)'}
                placeholder={isAr ? 'تبرير الغلق أو إعادة الفتح' : 'Ex: Clôture mensuelle DGI'}
                value={periodReason}
                onChange={setPeriodReason}
              />
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton
                variant="primary"
                size="sm"
                icon={<Lock size={16} strokeWidth={2} aria-hidden="true" />}
                data-testid="scf-close-period-btn"
                onClick={() => setAccountingPeriodStatus(periodInput, 'closed', periodReason)}
              >
                {isAr ? 'غلق' : isEn ? 'Close' : 'Clôturer'}
              </AtriumButton>
              <AtriumButton
                variant="outline"
                size="sm"
                icon={<Unlock size={16} strokeWidth={2} aria-hidden="true" />}
                data-testid="scf-reopen-period-btn"
                onClick={() => setAccountingPeriodStatus(periodInput, 'open', periodReason)}
              >
                {isAr ? 'فتح' : isEn ? 'Reopen' : 'Réouvrir'}
              </AtriumButton>
            </div>
          </div>
        )}

        {mergedPeriods.length > 0 && (
          <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
            {mergedPeriods.map((p) => (
              <div key={p.periodKey} className="atr-cv-auto p-2.5 px-3.5 flex items-center justify-between gap-2 t-cap">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-[var(--ink)]">{p.periodKey}</span>
                  <span
                    className={`font-semibold ${
                      p.status === 'closed'
                        ? 'text-[var(--atr-danger)]'
                        : 'text-[var(--ok-fg)]'
                    }`}
                  >
                    {p.status === 'closed' ? 'Clôturée' : 'Ouverte'}
                  </span>
                  {p.reopenReason && <span className="text-[var(--muted)]">· {p.reopenReason}</span>}
                </div>
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setAccountingPeriodStatus(
                        p.periodKey,
                        p.status === 'closed' ? 'open' : 'closed',
                        periodReason
                      )
                    }
                  >
                    {p.status === 'closed' ? 'Réouvrir' : 'Clôturer'}
                  </AtriumButton>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
        <h3 className="t-label font-semibold text-[var(--ink)]">
          {isAr ? 'دليل الحسابات (SCF Classes 1–7)' : isEn ? 'Chart of Accounts (SCF Classes 1–7)' : 'Plan Comptable SCF (Classes 1 à 7)'}
        </h3>

        {!isReadOnlyAuditor && (
          <form onSubmit={handleCreateCustomAccount} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-2">
              <LabelInput
                label="Code"
                placeholder="411100"
                value={newAcctCode}
                onChange={setNewAcctCode}
              />
            </div>
            <div className="sm:col-span-5">
              <LabelInput
                label="Intitulé"
                placeholder="Clients sous-traitants"
                value={newAcctLabelFr}
                onChange={setNewAcctLabelFr}
              />
            </div>
            <div className="sm:col-span-2">
              <LabelSelect
                label="Classe"
                value={newAcctClass}
                onChange={setNewAcctClass}
                options={[
                  { value: '1', label: '1 · Capitaux' },
                  { value: '2', label: '2 · Immo' },
                  { value: '3', label: '3 · Stocks' },
                  { value: '4', label: '4 · Tiers' },
                  { value: '5', label: '5 · Trésorerie' },
                  { value: '6', label: '6 · Charges' },
                  { value: '7', label: '7 · Produits' },
                ]}
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 t-cap text-[var(--muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAcctReconcilable}
                  onChange={(e) => setNewAcctReconcilable(e.target.checked)}
                  className="accent-[var(--pri)]"
                />
                <span>Rapproch.</span>
              </label>
              <AtriumButton type="submit" variant="outline" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                Ajouter
              </AtriumButton>
            </div>
          </form>
        )}

        {tableHydrated && (
          <div className="overflow-x-auto border border-[var(--line)] rounded-xl max-h-80 overflow-y-auto">
            <table className="w-full text-start border-collapse t-cap">
              <thead>
                <tr className="bg-[var(--panel)] border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="p-2 text-start font-mono">Code</th>
                  <th className="p-2 text-start">Intitulé</th>
                  <th className="p-2 text-start">Classe</th>
                  <th className="p-2 text-start">Nature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {scfAccounts.map((a) => (
                  <tr key={a.id} className="atr-cv-auto">
                    <td className="p-2 font-mono font-semibold text-[var(--ink)]">{a.code}</td>
                    <td className="p-2 text-[var(--ink)]">
                      {isAr ? a.labelAr : isEn ? a.labelEn : a.labelFr}
                    </td>
                    <td className="p-2 tabular-nums">{a.scfClass}</td>
                    <td className="p-2">{a.accountType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const ScfSecondaryTabs: React.FC<ScfSecondaryTabsProps> = ({
  subTab,
  scopedEntries,
  scfAccounts,
  mergedPeriods,
  availablePeriodOptions,
  periodFilter,
  onPeriodFilterChange,
  journalFilter,
  onJournalFilterChange,
  canManagePeriods,
}) => {
  const { language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const { toggleReconcileJournalLine } = useAtriumActions();
  const tableHydrated = useDeferredTabHydration(subTab, subTab === 'trial_balance' || subTab === 'general_ledger');

  const [selectedGlAccount, setSelectedGlAccount] = useState<string>('411000');
  const [selectedReconAccount, setSelectedReconAccount] = useState<string>('512000');
  const [reconStatementRef, setReconStatementRef] = useState('REL-BQ-01');
  const [reconStatementDate, setReconStatementDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [g50Period, setG50Period] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [printKind, setPrintKind] = useState<ScfPrintReportKind | null>(null);

  const accountSelectOptions = useMemo(
    () =>
      scfAccounts.map((a) => ({
        value: a.code,
        label: `${a.code} · ${isAr ? a.labelAr : isEn ? a.labelEn : a.labelFr}`,
      })),
    [scfAccounts, isAr, isEn]
  );

  const reconcilableOptions = useMemo(() => {
    const recs = scfAccounts.filter((a) => a.isReconcilable);
    const list = recs.length > 0 ? recs : scfAccounts.filter((a) => a.code.startsWith('5'));
    return list.map((a) => ({
      value: a.code,
      label: `${a.code} · ${isAr ? a.labelAr : isEn ? a.labelEn : a.labelFr}`,
    }));
  }, [scfAccounts, isAr, isEn]);

  const needTrialBalance = subTab === 'trial_balance' || printKind === 'trial_balance';
  const needGeneralLedger = subTab === 'general_ledger' || printKind === 'general_ledger';
  const needRecon = subTab === 'reconciliation';
  const needG50 = subTab === 'g50_aid' || printKind === 'g50_aid';

  const trialBalance = useMemo(
    () =>
      needTrialBalance
        ? computeTrialBalance(scopedEntries, scfAccounts, {
            periodKey: periodFilter,
            journalCode: journalFilter,
          })
        : null,
    [needTrialBalance, scopedEntries, scfAccounts, periodFilter, journalFilter]
  );

  const generalLedger = useMemo(() => {
    if (!needGeneralLedger) return null;
    const res = computeGeneralLedger(scopedEntries, selectedGlAccount, {
      periodKey: periodFilter,
    });
    const acct = scfAccounts.find((a) => a.code === selectedGlAccount);
    return {
      ...res,
      accountLabel: acct ? (isAr ? acct.labelAr : isEn ? acct.labelEn : acct.labelFr) : selectedGlAccount,
    };
  }, [needGeneralLedger, scopedEntries, selectedGlAccount, periodFilter, scfAccounts, isAr, isEn]);

  const bankRecon = useMemo(
    () =>
      needRecon
        ? computeBankCashReconciliation(scopedEntries, selectedReconAccount, {
            periodKey: periodFilter,
          })
        : null,
    [needRecon, scopedEntries, selectedReconAccount, periodFilter]
  );

  const g50Report = useMemo(
    () => (needG50 ? computeTvaG50AidReport(scopedEntries, g50Period, language) : null),
    [needG50, scopedEntries, g50Period, language]
  );

  const handleExportTrialBalanceCsv = () => {
    if (!trialBalance) return;
    const csv = buildScfCsvContent(
      ['Compte', 'Intitulé', 'Classe', 'Mvt Débit DA', 'Mvt Crédit DA', 'Solde Débiteur DA', 'Solde Créditeur DA'],
      trialBalance.rows.map((r) => [
        r.accountCode,
        r.accountLabel,
        r.scfClass,
        centimesToDzd(r.totalDebitCentimes).toFixed(2),
        centimesToDzd(r.totalCreditCentimes).toFixed(2),
        centimesToDzd(r.closingDebitBalanceCentimes).toFixed(2),
        centimesToDzd(r.closingCreditBalanceCentimes).toFixed(2),
      ]),
      getG50PreparationDisclaimer(language)
    );
    triggerCsvDownload(`atrium-balance-generale-${periodFilter}.csv`, csv);
    showToast({
      type: 'success',
      title: isAr ? 'تم تصدير الميزان' : isEn ? 'Trial Balance Exported' : 'Balance Générale exportée',
      message: `${trialBalance.rows.length} comptes`,
    });
  };

  const handleExportGlCsv = () => {
    if (!generalLedger) return;
    const csv = buildScfCsvContent(
      ['Date', 'N° Écriture', 'Journal', 'Pièce', 'Libellé', 'Débit DA', 'Crédit DA', 'Solde Progressif DA'],
      generalLedger.rows.map((r) => [
        r.entryDate,
        r.entryNumber,
        r.journalCode,
        r.pieceRef,
        r.libelle,
        centimesToDzd(r.debitCentimes).toFixed(2),
        centimesToDzd(r.creditCentimes).toFixed(2),
        centimesToDzd(r.runningBalanceCentimes).toFixed(2),
      ])
    );
    triggerCsvDownload(`atrium-grand-livre-${selectedGlAccount}-${periodFilter}.csv`, csv);
    showToast({
      type: 'success',
      title: isAr ? 'تم تصدير دفتر الأستاذ' : isEn ? 'General Ledger Exported' : 'Grand Livre exporté',
      message: `${selectedGlAccount} · ${generalLedger.rows.length} lignes`,
    });
  };

  const handleExportG50Csv = () => {
    if (!g50Report) return;
    const csv = buildScfCsvContent(
      ['Rubrique', 'Compte SCF', 'Montant DA'],
      [
        ['CA Imposable HT', '700/706', centimesToDzd(g50Report.taxableTurnoverHtCentimes).toFixed(2)],
        ['TVA Collectée', '445700', centimesToDzd(g50Report.tvaCollectedCentimes).toFixed(2)],
        ['TVA Déductible', '445600', centimesToDzd(g50Report.tvaDeductibleCentimes).toFixed(2)],
        ['TVA Nette à Payer', '4457-4456', centimesToDzd(g50Report.netTvaPayableCentimes).toFixed(2)],
        ['Précompte TVA à Reporter', '4456', centimesToDzd(g50Report.tvaCreditCarryForwardCentimes).toFixed(2)],
        ['Droits de Timbre Fiscal', '447000', centimesToDzd(g50Report.timbreFiscalCentimes).toFixed(2)],
        ['IRG Salaires', '442000', centimesToDzd(g50Report.irgSalariesCentimes).toFixed(2)],
        ['Cotisations CNAS', '431000', centimesToDzd(g50Report.cnasPayableCentimes).toFixed(2)],
      ],
      g50Report.disclaimer
    );
    triggerCsvDownload(`atrium-aide-g50-${g50Period}.csv`, csv);
    showToast({
      type: 'success',
      title: isAr ? 'تم تصدير تقرير G50' : isEn ? 'G50 Aid Exported' : 'Aide G50 exportée',
      message: g50Period,
    });
  };

  return (
    <>
      {subTab === 'queue' && <ScfQueueTab canManagePeriods={canManagePeriods} />}

      {subTab === 'trial_balance' && trialBalance && (
        <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-44">
                <LabelSelect
                  label={isAr ? 'الفترة' : isEn ? 'Period' : 'Période'}
                  value={periodFilter}
                  onChange={onPeriodFilterChange}
                  options={availablePeriodOptions}
                />
              </div>
              <div className="w-44">
                <LabelSelect
                  label="Journal"
                  value={journalFilter}
                  onChange={(v) => onJournalFilterChange(v as ScfJournalCode | 'ALL')}
                  options={[
                    { value: 'ALL', label: isAr ? 'الكل' : 'Tous' },
                    { value: 'VE', label: 'VE' },
                    { value: 'AC', label: 'AC' },
                    { value: 'BQ', label: 'BQ' },
                    { value: 'CA', label: 'CA' },
                    { value: 'PA', label: 'PA' },
                    { value: 'ST', label: 'ST' },
                    { value: 'OD', label: 'OD' },
                  ]}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton variant="outline" size="sm" icon={<Download size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleExportTrialBalanceCsv}>
                CSV
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setPrintKind('trial_balance')}>
                {isAr ? 'طباعة A4' : isEn ? 'Print A4' : 'Imprimer A4'}
              </AtriumButton>
            </div>
          </div>

          {tableHydrated && (
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-start border-collapse tabular-nums t-cap">
                <thead>
                  <tr className="bg-[var(--panel)] border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="p-2.5 text-start font-mono">Compte</th>
                    <th className="p-2.5 text-start">Intitulé SCF</th>
                    <th className="p-2.5 text-end">Mvt Débit</th>
                    <th className="p-2.5 text-end">Mvt Crédit</th>
                    <th className="p-2.5 text-end">Solde Débiteur</th>
                    <th className="p-2.5 text-end">Solde Créditeur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {trialBalance.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[var(--muted)]">
                        {isAr ? 'لا توجد حركات لهذه الفترة' : 'Aucun mouvement sur cette période'}
                      </td>
                    </tr>
                  ) : (
                    trialBalance.rows.map((r) => (
                      <tr key={r.accountCode} className="atr-cv-auto hover:bg-[var(--hover)]">
                        <td className="p-2.5 font-mono font-semibold text-[var(--ink)]">{r.accountCode}</td>
                        <td className="p-2.5 text-[var(--ink)]">{r.accountLabel}</td>
                        <td className="p-2.5 text-end">{formatMoney(centimesToDzd(r.totalDebitCentimes), language)}</td>
                        <td className="p-2.5 text-end">{formatMoney(centimesToDzd(r.totalCreditCentimes), language)}</td>
                        <td className="p-2.5 text-end font-semibold text-[var(--ink)]">
                          {r.closingDebitBalanceCentimes > 0
                            ? formatMoney(centimesToDzd(r.closingDebitBalanceCentimes), language)
                            : '—'}
                        </td>
                        <td className="p-2.5 text-end font-semibold text-[var(--ink)]">
                          {r.closingCreditBalanceCentimes > 0
                            ? formatMoney(centimesToDzd(r.closingCreditBalanceCentimes), language)
                            : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-[var(--panel)] border-t-2 border-[var(--line)] font-semibold">
                  <tr>
                    <td colSpan={2} className="p-2.5">
                      TOTAUX ({trialBalance.isBalanced ? 'Équilibré Δ=0' : 'Déséquilibré'})
                    </td>
                    <td className="p-2.5 text-end">{formatMoney(centimesToDzd(trialBalance.totalMovementsDebitCentimes), language)}</td>
                    <td className="p-2.5 text-end">{formatMoney(centimesToDzd(trialBalance.totalMovementsCreditCentimes), language)}</td>
                    <td className="p-2.5 text-end">{formatMoney(centimesToDzd(trialBalance.totalClosingDebitCentimes), language)}</td>
                    <td className="p-2.5 text-end">{formatMoney(centimesToDzd(trialBalance.totalClosingCreditCentimes), language)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'general_ledger' && generalLedger && (
        <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
              <div className="flex-1 min-w-[240px]">
                <LabelSelect
                  label={isAr ? 'الحساب المحاسبي' : isEn ? 'SCF Account' : 'Compte SCF'}
                  value={selectedGlAccount}
                  onChange={setSelectedGlAccount}
                  options={accountSelectOptions}
                />
              </div>
              <div className="w-40">
                <LabelSelect
                  label={isAr ? 'الفترة' : isEn ? 'Period' : 'Période'}
                  value={periodFilter}
                  onChange={onPeriodFilterChange}
                  options={availablePeriodOptions}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton variant="outline" size="sm" icon={<Download size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleExportGlCsv}>
                CSV
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setPrintKind('general_ledger')}>
                {isAr ? 'طباعة A4' : isEn ? 'Print A4' : 'Imprimer A4'}
              </AtriumButton>
            </div>
          </div>

          {tableHydrated && (
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-start border-collapse tabular-nums t-cap">
                <thead>
                  <tr className="bg-[var(--panel)] border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="p-2.5 text-start">Date</th>
                    <th className="p-2.5 text-start font-mono">N° Écriture</th>
                    <th className="p-2.5 text-start">Pièce</th>
                    <th className="p-2.5 text-start">Libellé</th>
                    <th className="p-2.5 text-end">Débit</th>
                    <th className="p-2.5 text-end">Crédit</th>
                    <th className="p-2.5 text-end">Solde progressif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {generalLedger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-[var(--muted)]">
                        {isAr ? 'لا توجد حركات لهذا الحساب' : 'Aucune écriture pour ce compte'}
                      </td>
                    </tr>
                  ) : (
                    generalLedger.rows.map((r) => (
                      <tr key={r.lineId} className="atr-cv-auto">
                        <td className="p-2.5">{r.entryDate}</td>
                        <td className="p-2.5 font-mono font-semibold">{r.entryNumber}</td>
                        <td className="p-2.5 font-mono">{r.pieceRef}</td>
                        <td className="p-2.5">{r.libelle}</td>
                        <td className="p-2.5 text-end">
                          {r.debitCentimes > 0 ? formatMoney(centimesToDzd(r.debitCentimes), language) : '—'}
                        </td>
                        <td className="p-2.5 text-end">
                          {r.creditCentimes > 0 ? formatMoney(centimesToDzd(r.creditCentimes), language) : '—'}
                        </td>
                        <td className="p-2.5 text-end font-semibold text-[var(--ink)]">
                          {formatMoney(centimesToDzd(r.runningBalanceCentimes), language)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'reconciliation' && bankRecon && (
        <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <LabelSelect
                label={isAr ? 'حساب الخزينة / البنك' : isEn ? 'Bank / Cash Account' : 'Compte Trésorerie (512/517/530/5113)'}
                value={selectedReconAccount}
                onChange={setSelectedReconAccount}
                options={reconcilableOptions}
              />
            </div>
            <LabelInput
              label={isAr ? 'مرجع الكشف البنكي' : isEn ? 'Statement Ref' : 'Réf. Relevé'}
              value={reconStatementRef}
              onChange={setReconStatementRef}
            />
            <LabelInput
              type="date"
              label={isAr ? 'تاريخ الكشف' : isEn ? 'Statement Date' : 'Date Relevé'}
              value={reconStatementDate}
              onChange={setReconStatementDate}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--line)] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] tabular-nums">
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">
                {isAr ? 'الرصيد الدفتري' : isEn ? 'Book Balance' : 'Solde Comptable'}
              </div>
              <div className="t-label font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(bankRecon.bookBalanceCentimes), language)}
              </div>
            </div>
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">
                {isAr ? 'الرصيد المطابق' : isEn ? 'Reconciled Balance' : 'Solde Rapproché'} ({bankRecon.reconciledCount})
              </div>
              <div className="t-label font-semibold text-[var(--ok-fg)] mt-0.5">
                {formatMoney(centimesToDzd(bankRecon.reconciledBalanceCentimes), language)}
              </div>
            </div>
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">
                {isAr ? 'الفارق غير المطابق' : isEn ? 'Unreconciled Delta' : 'Écart Non Rapproché'} ({bankRecon.unreconciledCount})
              </div>
              <div className="t-label font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
                {formatMoney(centimesToDzd(bankRecon.unreconciledDeltaCentimes), language)}
              </div>
            </div>
          </div>

          <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
            {bankRecon.lines.length === 0 ? (
              <div className="p-6 text-center t-cap text-[var(--muted)]">
                <Landmark size={20} strokeWidth={1.8} aria-hidden="true" className="mx-auto mb-1 opacity-50" />
                {isAr ? 'لا توجد حركات بنكية أو نقدية في هذا الحساب' : 'Aucun mouvement à rapprocher sur ce compte'}
              </div>
            ) : (
              bankRecon.lines.map((row) => (
                <div key={row.lineId} className="atr-cv-auto p-3 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={row.reconciled}
                      disabled={isReadOnlyAuditor}
                      aria-label={`Reconcile ${row.entryNumber}`}
                      onChange={(ev) => {
                        if (isReadOnlyAuditor) return;
                        toggleReconcileJournalLine(
                          row.entryId,
                          row.lineId,
                          ev.target.checked,
                          reconStatementRef,
                          reconStatementDate
                        );
                      }}
                      className={`w-4 h-4 accent-[var(--pri)] ${isReadOnlyAuditor ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 t-small">
                        <span className="font-mono font-semibold text-[var(--ink)]">{row.entryNumber}</span>
                        <span className="t-cap text-[var(--muted)]">{row.entryDate} · {row.pieceRef}</span>
                        {row.reconciled && row.reconciliationRef && (
                          <span className="font-mono t-cap text-[var(--ok-fg)]">
                            [{row.reconciliationRef}]
                          </span>
                        )}
                      </div>
                      <div className="t-cap text-[var(--muted)] truncate">{row.libelle}</div>
                    </div>
                  </div>
                  <div className="t-small font-semibold">
                    {row.debitCentimes > 0 ? (
                      <span className="text-[var(--ok-fg)]">
                        +{formatMoney(centimesToDzd(row.debitCentimes), language)}
                      </span>
                    ) : (
                      <span className="text-[var(--atr-danger)]">
                        -{formatMoney(centimesToDzd(row.creditCentimes), language)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'g50_aid' && g50Report && (
        <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4 sm:p-5 space-y-4">
          <div
            data-testid="scf-g50-disclaimer"
            className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/40 bg-amber-500/12 text-[var(--ink)] t-small"
          >
            <span className="font-medium">{g50Report.disclaimer}</span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-52">
              <LabelSelect
                label={isAr ? 'الشهر الضريبي' : isEn ? 'Tax Period' : 'Période Fiscale'}
                value={g50Period}
                onChange={setG50Period}
                options={availablePeriodOptions}
              />
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton variant="outline" size="sm" icon={<FileSpreadsheet size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleExportG50Csv}>
                CSV
              </AtriumButton>
              <AtriumButton variant="primary" size="sm" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setPrintKind('g50_aid')}>
                {isAr ? 'طباعة A4' : isEn ? 'Print A4' : 'Imprimer A4'}
              </AtriumButton>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--line)] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] tabular-nums">
            <div className="p-3.5">
              <div className="t-cap text-[var(--muted)]">CA Imposable HT (70*)</div>
              <div className="t-card font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.taxableTurnoverHtCentimes), language)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="t-cap text-[var(--muted)]">TVA Collectée (4457)</div>
              <div className="t-card font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.tvaCollectedCentimes), language)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="t-cap text-[var(--muted)]">TVA Déductible (4456)</div>
              <div className="t-card font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.tvaDeductibleCentimes), language)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="t-cap text-[var(--muted)]">
                {g50Report.netTvaPayableCentimes > 0 ? 'TVA Nette à Payer' : 'Précompte TVA'}
              </div>
              <div className="t-card font-semibold text-[var(--brand-text)] mt-0.5">
                {g50Report.netTvaPayableCentimes > 0
                  ? formatMoney(centimesToDzd(g50Report.netTvaPayableCentimes), language)
                  : formatMoney(centimesToDzd(g50Report.tvaCreditCarryForwardCentimes), language)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--line)] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] tabular-nums">
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">Timbre Fiscal (447000)</div>
              <div className="t-label font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.timbreFiscalCentimes), language)}
              </div>
            </div>
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">IRG Salaires (442000)</div>
              <div className="t-label font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.irgSalariesCentimes), language)}
              </div>
            </div>
            <div className="p-3">
              <div className="t-cap text-[var(--muted)]">CNAS à Payer (431000)</div>
              <div className="t-label font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(centimesToDzd(g50Report.cnasPayableCentimes), language)}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'periods_chart' && (
        <ScfPeriodsChartTab
          scfAccounts={scfAccounts}
          mergedPeriods={mergedPeriods}
          canManagePeriods={canManagePeriods}
        />
      )}

      {printKind && (
        <ScfPrintReportModal
          isOpen={Boolean(printKind)}
          onClose={() => setPrintKind(null)}
          kind={printKind}
          periodLabel={printKind === 'g50_aid' ? g50Period : periodFilter}
          trialBalance={trialBalance || undefined}
          generalLedger={generalLedger || undefined}
          g50Report={g50Report || undefined}
        />
      )}
    </>
  );
};
