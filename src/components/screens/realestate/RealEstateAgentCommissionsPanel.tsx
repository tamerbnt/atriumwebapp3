import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Plus, Send, X } from 'lucide-react';
import {
  selectCurrentRealEstateAgentCommissionsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { RealEstateAgentCommission, StaffMember, StaffPayrollRunRecord } from '../../../types/index';
import { computeAgentCommissionSplit } from '../../../utils/realEstateDepth';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useRealEstateData } from './realEstateData';
import { ScreenPod } from '../../ui/kinetic/ScreenPod';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';

export interface RealEstateAgentCommissionsPanelProps {
  staffList: StaffMember[];
  payrollRuns: StaffPayrollRunRecord[];
  language: string;
}

export const RealEstateAgentCommissionsPanel: React.FC<RealEstateAgentCommissionsPanelProps> = ({
  staffList = [],
  payrollRuns = [],
  language,
}) => {
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const { realEstateAgentCommissions, account, currentBusinessId, currentBranchId } = useAtriumSelector(
    (s) => ({
      realEstateAgentCommissions: selectCurrentRealEstateAgentCommissionsFromState(s),
      account: s.account,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
    }),
    shallowEqualObjects
  );
  const { recordRealEstateAgentCommission, postRealEstateCommissionsToPayroll } = useAtriumActions();
  const { saleDeals, leases } = useRealEstateData();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [agentStaffId, setAgentStaffId] = useState(() => staffList[0]?.id || '');
  const [sourceType, setSourceType] = useState<'SaleDeal' | 'Lease' | 'Manual'>('SaleDeal');
  const [sourceId, setSourceId] = useState('');
  const [grossCommissionDzd, setGrossCommissionDzd] = useState('250000');
  const [splitPercent, setSplitPercent] = useState('50');
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const pendingCommissions = useMemo(
    () => (realEstateAgentCommissions || []).filter((c) => c.status === 'pending'),
    [realEstateAgentCommissions]
  );

  const postedCommissions = useMemo(
    () => (realEstateAgentCommissions || []).filter((c) => c.status === 'posted_to_payroll'),
    [realEstateAgentCommissions]
  );

  const pendingTotalDzd = useMemo(
    () => pendingCommissions.reduce((sum, c) => sum + Number(c.agentShareDzd || 0), 0),
    [pendingCommissions]
  );

  const postedTotalDzd = useMemo(
    () => postedCommissions.reduce((sum, c) => sum + Number(c.agentShareDzd || 0), 0),
    [postedCommissions]
  );

  const activeDraftRun = useMemo(() => payrollRuns.find((r) => r.status === 'draft'), [payrollRuns]);

  const previewSplitBps = useMemo(
    () => Math.max(0, Math.min(10000, Math.round((parseFloat(splitPercent) || 0) * 100))),
    [splitPercent]
  );

  const previewCalc = useMemo(() => {
    const grossDzd = Math.max(0, parseFloat(grossCommissionDzd) || 0);
    return computeAgentCommissionSplit({
      grossCommissionDzd: grossDzd,
      primarySplitBps: previewSplitBps,
      secondarySplitBps: 10000 - previewSplitBps,
      hasSecondaryAgent: previewSplitBps < 10000,
    });
  }, [grossCommissionDzd, previewSplitBps]);

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const agent = staffList.find((s) => s.id === agentStaffId) || staffList[0];
    if (!agent) {
      showToast({
        type: 'warning',
        title: L('No Agent Selected', 'Aucun négociateur sélectionné', 'لم يتم اختيار وكيل'),
        message: L('Add a real estate agent to staff first.', 'Ajoutez d’abord un négociateur dans l’équipe.', 'أضف وكيلاً عقارياً أولاً.'),
      });
      return;
    }

    const grossAmount = Math.max(0, parseFloat(grossCommissionDzd) || 0);
    if (grossAmount <= 0 || previewSplitBps <= 0) {
      showToast({
        type: 'warning',
        title: L('Invalid Values', 'Valeurs invalides', 'قيم غير صالحة'),
        message: L('Enter positive agency fee and split percentage.', 'Saisissez un honoraire et un pourcentage positifs.', 'أدخل مبلغ أتعاب ونسبة موجبة.'),
      });
      return;
    }

    const linkedDeal = sourceType === 'SaleDeal' ? saleDeals.find((d) => d.id === sourceId) : undefined;
    const linkedLease = sourceType === 'Lease' ? leases.find((l) => l.id === sourceId) : undefined;
    const nowIso = new Date().toISOString();

    const record: RealEstateAgentCommission = {
      id: `recomm_${Date.now()}`,
      accountId: account.id,
      businessId: currentBusinessId,
      branchId: currentBranchId,
      agentStaffId: agent.id,
      agentName: agent.fullName,
      roleType: 'primary',
      sourceType,
      sourceId: linkedDeal?.id || linkedLease?.id,
      referenceNumber: linkedDeal?.dealNumber || linkedLease?.leaseNumber || `MAN-${nowIso.slice(0, 10)}`,
      periodMonth: periodMonth || nowIso.slice(0, 7),
      grossCommissionCentimes: previewCalc.grossCommissionCentimes,
      splitBps: previewSplitBps,
      agentShareCentimes: previewCalc.primaryShareCentimes,
      agentShareDzd: previewCalc.primaryShareDzd,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    recordRealEstateAgentCommission(record);
    setIsModalOpen(false);
  };

  const handlePostAllPending = () => {
    if (pendingCommissions.length === 0) return;
    postRealEstateCommissionsToPayroll(
      pendingCommissions.map((c) => c.id),
      activeDraftRun?.id
    );
  };

  return (
    <ScreenPod>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="t-pod font-semibold text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Award size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>
                {L(
                  'Negotiator Commission Splits & Payroll Bridge',
                  'Partage Honoraires Négociateurs & Pont Paie',
                  'تقسيم عمولات الوكلاء وترحيلها للرواتب'
                )}
              </span>
            </h3>
            <p className="t-cap text-[var(--muted)] mt-0.5">
              {L(
                'Sale and lease splits flow directly into monthly workforce payroll slips.',
                'Les parts de vente et location s’intègrent directement dans les bulletins de paie mensuels.',
                'تُرحَّل حصص البيع والكراء مباشرة إلى كشوف الرواتب الشهرية.'
              )}
            </p>
          </div>
          {!isReadOnlyAuditor && (
            <div className="flex flex-wrap items-center gap-2">
              <AtriumButton variant="secondary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setIsModalOpen(true)}>
                {L('Record Commission Share', 'Enregistrer Part Négociateur', 'تسجيل عمولة وكيل')}
              </AtriumButton>
              <AtriumButton
                variant="primary"
                size="sm"
                icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handlePostAllPending}
                disabled={pendingCommissions.length === 0}
              >
                {L(
                  `Post to Payroll (${pendingCommissions.length})`,
                  `Envoyer en Paie (${pendingCommissions.length})`,
                  `ترحيل للرواتب (${pendingCommissions.length})`
                )}
              </AtriumButton>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Pending Agent Shares', 'Parts en Attente', 'عمولات معلقة')}</span>
            <span className="t-card font-semibold text-amber-600 dark:text-amber-400">{formatMoney(pendingTotalDzd, businessCurrency)}</span>
            <span className="t-cap text-[var(--muted)] block mt-0.5">{pendingCommissions.length} {L('entries', 'lignes', 'بنود')}</span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Posted to Payroll', 'Transférées en Paie', 'مرحّلة للرواتب')}</span>
            <span className="t-card font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(postedTotalDzd, businessCurrency)}</span>
            <span className="t-cap text-[var(--muted)] block mt-0.5">{postedCommissions.length} {L('entries', 'lignes', 'بنود')}</span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Payroll Integration', 'Synchronisation Paie', 'ربط الرواتب')}</span>
            <span className="t-card font-semibold text-[var(--ink)]">
              {activeDraftRun
                ? `${activeDraftRun.periodYear}-${String(activeDraftRun.periodMonth).padStart(2, '0')}`
                : L('Ready', 'Prêt', 'جاهز')}
            </span>
            <span className="t-cap text-[var(--muted)] block mt-0.5">
              {activeDraftRun ? L('Draft run attached', 'Brouillon de paie actif', 'مرتبط بمسودة الرواتب') : L('Attaches on next payroll run', 'Inclus à la prochaine paie', 'يرتبط بالدورة القادمة')}
            </span>
          </div>
        </div>

        {(realEstateAgentCommissions || []).length === 0 ? (
          <div data-sq="card" data-sq-border="solid" className="p-6 text-center text-[var(--muted)] t-cap bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            {L(
              'No negotiator commissions recorded yet. Finalize a sale deal or record a manual share above.',
              'Aucune commission négociateur enregistrée. Finalisez une vente ou saisissez une part ci-dessus.',
              'لا توجد عمولات مسجلة بعد.'
            )}
          </div>
        ) : (
          <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
            <table className="w-full text-left rtl:text-right t-cap">
              <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                <tr>
                  <th className="py-2 px-3">{L('Negotiator', 'Négociateur', 'الوكيل')}</th>
                  <th className="py-2 px-3">{L('Reference', 'Référence', 'المرجع')}</th>
                  <th className="py-2 px-3">{L('Period', 'Période', 'الفترة')}</th>
                  <th className="py-2 px-3 text-right">{L('Gross Fee', 'Honoraire Brut', 'إجمالي الأتعاب')}</th>
                  <th className="py-2 px-3 text-right">{L('Split', 'Part', 'النسبة')}</th>
                  <th className="py-2 px-3 text-right">{L('Agent Share', 'Part Agent', 'حصة الوكيل')}</th>
                  <th className="py-2 px-3">{L('Status', 'Statut', 'الحالة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                {(realEstateAgentCommissions || []).map((comm) => (
                  <tr key={comm.id} className="hover:bg-[var(--hover)]">
                    <td className="py-2 px-3 font-semibold text-[var(--ink)]">{comm.agentName}</td>
                    <td className="py-2 px-3 text-[var(--atr-ink-2)]">{comm.referenceNumber}</td>
                    <td className="py-2 px-3 text-[var(--atr-ink-2)]">{comm.periodMonth}</td>
                    <td className="py-2 px-3 text-right">{formatMoney(centimesToDzd(comm.grossCommissionCentimes), businessCurrency)}</td>
                    <td className="py-2 px-3 text-right">{(comm.splitBps / 100).toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right font-semibold text-[var(--ink)]">{formatMoney(comm.agentShareDzd, businessCurrency)}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-check,6px)] t-small font-semibold ${
                          comm.status === 'posted_to_payroll'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {comm.status === 'posted_to_payroll' && <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />}
                        <span>
                          {comm.status === 'posted_to_payroll'
                            ? L('Posted to Payroll', 'Transférée Paie', 'مرحّلة للرواتب')
                            : L('Pending', 'En Attente', 'معلقة')}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <KineticModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={L('Record Negotiator Commission', 'Enregistrer Part Négociateur', 'تسجيل عمولة وكيل')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">{L('Record Negotiator Commission', 'Enregistrer Part Négociateur', 'تسجيل عمولة وكيل')}</h2>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="agent-commission-form" onSubmit={handleRecord} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
            <LabelSelect
              label={L('Negotiator *', 'Négociateur *', 'الوكيل *')}
              value={agentStaffId}
              onChange={setAgentStaffId}
              options={staffList.map((s) => ({ value: s.id, label: `${s.fullName} (${s.role})` }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <LabelSelect
                label={L('Source Type', 'Origine', 'المصدر')}
                value={sourceType}
                onChange={(v) => {
                  setSourceType(v as 'SaleDeal' | 'Lease' | 'Manual');
                  setSourceId('');
                }}
                options={[
                  { value: 'SaleDeal', label: L('Sale Deal', 'Dossier Vente', 'ملف بيع') },
                  { value: 'Lease', label: L('Lease Contract', 'Bail Locatif', 'عقد إيجار') },
                  { value: 'Manual', label: L('Manual', 'Saisie manuelle', 'يدوي') },
                ]}
              />
              <LabelSelect
                label={L('Linked Record', 'Dossier lié', 'السجل المرتبط')}
                value={sourceId}
                onChange={(sid) => {
                  setSourceId(sid);
                  if (sourceType === 'SaleDeal') {
                    const d = saleDeals.find((x) => x.id === sid);
                    if (d) setGrossCommissionDzd(String(d.commissionHtDzd || 0));
                  } else if (sourceType === 'Lease') {
                    const l = leases.find((x) => x.id === sid);
                    if (l) setGrossCommissionDzd(String(l.agencyCommissionDzd || l.agencyFeeDzd || l.monthlyRentDzd));
                  }
                }}
                options={[
                  { value: '', label: L('-- Optional --', '-- Optionnel --', '-- اختياري --') },
                  ...(sourceType === 'SaleDeal'
                    ? saleDeals.map((d) => ({ value: d.id, label: `${d.dealNumber} · ${d.propertyTitle}` }))
                    : sourceType === 'Lease'
                    ? leases.map((l) => ({ value: l.id, label: `${l.leaseNumber || l.id} · ${l.tenantName}` }))
                    : []),
                ]}
              />
            </div>
            <div className="border-t border-[var(--atr-divider)] pt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <LabelInput type="number" label={L(`Agency Fee Base (${businessCurrency}) *`, `Honoraires Base (${businessCurrency}) *`, `أساس الأتعاب (${businessCurrency}) *`)} value={grossCommissionDzd} onChange={setGrossCommissionDzd} required />
                <LabelInput type="number" step={0.5} label={L('Agent Split (%) *', 'Part Agent (%) *', 'نسبة الوكيل (%) *')} value={splitPercent} onChange={setSplitPercent} required />
              </div>
              <LabelInput type="month" label={L('Period Month *', 'Mois Paie *', 'شهر الراتب *')} value={periodMonth} onChange={setPeriodMonth} required />
            </div>
          </form>
          <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
            <div className="flex justify-between items-center tabular-nums">
              <span className="t-cap text-[var(--muted)]">{L('Calculated Agent Share', 'Part Calculée', 'حصة الوكيل المحسوبة')}</span>
              <span className="t-card font-semibold text-[var(--brand-text)]">{formatMoney(previewCalc.primaryShareDzd, businessCurrency)}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </AtriumButton>
              <AtriumButton type="submit" form="agent-commission-form" variant="primary" size="sm">
                {L('Save Commission', 'Enregistrer', 'حفظ')}
              </AtriumButton>
            </div>
          </div>
        </div>
      </KineticModalShell>
    </ScreenPod>
  );
};
