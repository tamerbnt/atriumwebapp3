import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Plus, Send, X } from 'lucide-react';
import {
  useAtriumActions,
  useAtriumSelector,
  selectCurrentTradingRepCommissionsFromState,
  selectCurrentCommercialDocsFromState,
  selectCurrentBusinessConfigFromState,
  shallowEqualObjects,
  showToast,
} from '../../../services/store';
import type { StaffMember, StaffPayrollRunRecord } from '../../../types/index';
import { calculateTradingRepCommissionDzd } from '../../../utils/tradingDepth';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { getRoleDefinition } from '../../../utils/roleCatalog';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ScreenPod } from '../../ui/kinetic/ScreenPod';
import { AtriumButton } from '../../ui/AtriumButton';

export interface TradingRepCommissionsPanelProps {
  staffList: StaffMember[];
  payrollRuns: StaffPayrollRunRecord[];
  language: string;
}

export const TradingRepCommissionsPanel: React.FC<TradingRepCommissionsPanelProps> = ({
  staffList,
  payrollRuns,
  language,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const { tradingRepCommissions, commercialDocs, currentUser, activeTradingRole, currentBusinessConfig } = useAtriumSelector(
    (s) => ({
      tradingRepCommissions: selectCurrentTradingRepCommissionsFromState(s),
      commercialDocs: selectCurrentCommercialDocsFromState(s),
      currentUser: s.currentUser,
      activeTradingRole: s.activeTradingRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('trading_commercial', activeTradingRole || currentUser?.role, currentBusinessConfig),
    [activeTradingRole, currentUser?.role, currentBusinessConfig]
  );
  const roleDef = useMemo(
    () => getRoleDefinition('trading_commercial', capabilities.normalizedRole),
    [capabilities.normalizedRole]
  );
  const canManageCommissions = !isReadOnlyAuditor && Boolean(roleDef?.isExecutive || roleDef?.canCreateStaff);
  const { recordTradingRepCommission, postTradingRepCommissionsToPayroll } = useAtriumActions();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [repStaffId, setRepStaffId] = useState(() => staffList[0]?.id || '');
  const [commercialDocId, setCommercialDocId] = useState('');
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [basisAmountDzd, setBasisAmountDzd] = useState('');
  const [ratePercent, setRatePercent] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const pendingCommissions = useMemo(
    () => tradingRepCommissions.filter((c) => c.status === 'pending' && !c.deletedAt),
    [tradingRepCommissions]
  );

  const postedCommissions = useMemo(
    () => tradingRepCommissions.filter((c) => c.status === 'posted_to_payroll' && !c.deletedAt),
    [tradingRepCommissions]
  );

  const pendingTotalDzd = useMemo(
    () => pendingCommissions.reduce((s, c) => s + Number(c.commissionAmountDzd || 0), 0),
    [pendingCommissions]
  );

  const postedTotalDzd = useMemo(
    () => postedCommissions.reduce((s, c) => s + Number(c.commissionAmountDzd || 0), 0),
    [postedCommissions]
  );

  const previewRateBps = useMemo(
    () => Math.max(0, Math.round((parseFloat(ratePercent) || 0) * 100)),
    [ratePercent]
  );

  const previewCommissionDzd = useMemo(
    () => calculateTradingRepCommissionDzd(parseFloat(basisAmountDzd) || 0, previewRateBps),
    [basisAmountDzd, previewRateBps]
  );

  const activeDraftRun = useMemo(
    () => payrollRuns.find((r) => r.status === 'draft'),
    [payrollRuns]
  );

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const rep = staffList.find((s) => s.id === repStaffId) || staffList[0];
    if (!rep) {
      const msg = L(
        'Please create a commercial rep in staff first.',
        'Veuillez d’abord ajouter un commercial dans l’équipe.',
        'يرجى إضافة مندوب مبيعات في الفريق أولاً.'
      );
      setFormError(msg);
      showToast({
        type: 'warning',
        title: L('No Rep Selected', 'Aucun commercial sélectionné', 'لم يتم اختيار مندوب'),
        message: msg,
      });
      return;
    }
    const linkedDoc = commercialDocs.find((d) => d.id === commercialDocId);
    const basis = Math.max(0, parseFloat(basisAmountDzd) || 0);
    if (!basisAmountDzd.trim() || !ratePercent.trim() || basis <= 0 || previewRateBps <= 0) {
      const msg = L(
        'Enter a positive sales basis and commission rate.',
        'Saisissez un chiffre d’affaires et un taux positifs.',
        'أدخل مبلغ مبيعات ونسبة عمولة موجبة.'
      );
      setFormError(msg);
      showToast({
        type: 'warning',
        title: L('Invalid Commission', 'Montant invalide', 'قيمة غير صالحة'),
        message: msg,
      });
      return;
    }

    recordTradingRepCommission({
      repStaffId: rep.id,
      repName: rep.fullName || 'Commercial',
      commercialDocId: linkedDoc?.id,
      docNumber: linkedDoc?.docNumber,
      docDate,
      basisAmountDzd: basis,
      rateBps: previewRateBps,
      notes: notes.trim() || undefined,
    });
    setBasisAmountDzd('');
    setRatePercent('');
    setNotes('');
    setFormError(null);
    setIsModalOpen(false);
  };

  const handlePostAllPending = () => {
    if (pendingCommissions.length === 0) {
      showToast({
        type: 'info',
        title: L('Nothing to Post', 'Aucune commission en attente', 'لا توجد عمولات معلقة'),
        message: L(
          'All commercial rep commissions are already posted to payroll.',
          'Toutes les commissions commerciales ont déjà été transférées en paie.',
          'جميع عمولات المناديب تم ترحيلها للرواتب.'
        ),
      });
      return;
    }
    postTradingRepCommissionsToPayroll(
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
                  'Field Sales Rep Commissions & Payroll Transfer',
                  'Commissions Commerciaux & Transfert Paie',
                  'عمولات مناديب المبيعات والترحيل للرواتب'
                )}
              </span>
            </h3>
            <p className="t-cap text-[var(--muted)] mt-0.5">
              {L(
                'Commissions calculated from paid invoices and delivery rounds inject directly into monthly payroll runs.',
                'Les commissions calculées sur ventes ou tournées s’injectent automatiquement dans les bulletins de paie mensuels.',
                'تُحتسب العمولات من المبيعات أو جولات التوصيل وتُدرج تلقائياً في كشوف الرواتب الشهرية.'
              )}
            </p>
          </div>
          {canManageCommissions && (
            <div className="flex flex-wrap items-center gap-2">
              <AtriumButton
                variant="secondary"
                size="sm"
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setIsModalOpen(true)}
              >
                {L('Record Commission', 'Nouvelle Commission', 'تسجيل عمولة')}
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">
              {L('Pending Commissions', 'Commissions en Attente', 'عمولات معلقة')}
            </span>
            <span className="t-card font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatMoney(pendingTotalDzd, businessCurrency)}
            </span>
            <span className="t-cap text-[var(--muted)] block mt-0.5 tabular-nums">
              {pendingCommissions.length} {L('entries', 'lignes', 'بنود')}
            </span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">
              {L('Posted to Payroll', 'Transférées en Paie', 'مرحّلة للرواتب')}
            </span>
            <span className="t-card font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatMoney(postedTotalDzd, businessCurrency)}
            </span>
            <span className="t-cap text-[var(--muted)] block mt-0.5 tabular-nums">
              {postedCommissions.length} {L('entries', 'lignes', 'بنود')}
            </span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">
              {L('Next Target Payroll Run', 'Prochaine Période Paie', 'دورة الرواتب المستهدفة')}
            </span>
            <span className="t-small font-semibold text-[var(--ink)] block mt-1 tabular-nums">
              {activeDraftRun
                ? `${activeDraftRun.periodYear}-${String(activeDraftRun.periodMonth).padStart(2, '0')}`
                : L('Auto-linked on next payroll generation', 'Lié lors de la prochaine paie', 'يرتبط عند توليد الرواتب')}
            </span>
          </div>
        </div>

        {tradingRepCommissions.length === 0 ? (
          <div data-sq="card" data-sq-border="solid" className="p-6 text-center text-[var(--muted)] t-cap bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            {L(
              'No commercial rep commissions recorded yet.',
              'Aucune commission commerciale enregistrée pour le moment.',
              'لا توجد عمولات مسجلة بعد.'
            )}
          </div>
        ) : (
          <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
            <table className="w-full text-left rtl:text-right t-cap">
              <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                <tr>
                  <th className="py-2 px-3">{L('Rep', 'Commercial', 'المندوب')}</th>
                  <th className="py-2 px-3">{L('Date', 'Date', 'التاريخ')}</th>
                  <th className="py-2 px-3">{L('Source Ref', 'Réf. Pièce / Tournée', 'المرجع')}</th>
                  <th className="py-2 px-3 text-right">{L('Basis', 'Assiette CA', 'الأساس')}</th>
                  <th className="py-2 px-3 text-right">{L('Rate', 'Taux', 'النسبة')}</th>
                  <th className="py-2 px-3 text-right">{L('Commission', 'Commission', 'العمولة')}</th>
                  <th className="py-2 px-3">{L('Status', 'Statut', 'الحالة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                {tradingRepCommissions.map((comm) => (
                  <tr key={comm.id} className="hover:bg-[var(--hover)]">
                    <td className="py-2 px-3 font-semibold text-[var(--ink)]">{comm.repName}</td>
                    <td className="py-2 px-3 text-[var(--atr-ink-2)]">{comm.docDate}</td>
                    <td className="py-2 px-3 text-[var(--atr-ink-2)]">{comm.docNumber || '—'}</td>
                    <td className="py-2 px-3 text-right">{formatMoney(comm.basisAmountDzd, businessCurrency)}</td>
                    <td className="py-2 px-3 text-right">{(comm.rateBps / 100).toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right font-semibold text-[var(--ink)]">
                      {formatMoney(comm.commissionAmountDzd, businessCurrency)}
                    </td>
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
                            ? comm.payrollRunId
                              ? L('In Payroll Run', 'Intégrée Paie', 'مربوطة بالرواتب')
                              : L('Ready for Payroll', 'Prête pour Paie', 'جاهزة للرواتب')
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
        isOpen={canManageCommissions && isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {L('Record Rep Commission', 'Enregistrer Commission Commerciale', 'تسجيل عمولة مندوب')}
            </h2>
            <button
              type="button"
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              onClick={() => setIsModalOpen(false)}
              className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="trading-rep-comm-form" onSubmit={handleRecord} noValidate className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-3 t-cap">
            {formError && (
              <div role="alert" data-testid="rep-commission-form-error" className="p-2.5 rounded-[var(--r-ctl-sm,10px)] bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
                {formError}
              </div>
            )}
            <LabelSelect
              label={L('Sales Rep *', 'Commercial B2B *', 'المندوب التجاري *')}
              value={repStaffId}
              onChange={setRepStaffId}
              options={staffList.map((s) => ({
                value: s.id,
                label: `${s.fullName} (${s.role})`,
              }))}
            />
            <LabelSelect
              label={L('Linked Document (optional)', 'Facture / Pièce liée (optionnel)', 'المستند المرتبط (اختياري)')}
              value={commercialDocId}
              onChange={(docId) => {
                setCommercialDocId(docId);
                const doc = commercialDocs.find((d) => d.id === docId);
                if (doc) setBasisAmountDzd(String(doc.totalHtFinal || doc.netToPay || 0));
              }}
              options={[
                { value: '', label: L('-- Manual Basis --', '-- Assiette libre --', '-- أساس يدوي --') },
                ...commercialDocs
                  .filter((d) => d.type === 'facture' || d.type === 'bl')
                  .slice(0, 30)
                  .map((d) => ({
                    value: d.id,
                    label: `${d.docNumber} · ${d.clientName} (${formatMoney(d.totalHtFinal || d.netToPay, businessCurrency)})`,
                  })),
              ]}
            />
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--atr-divider)]">
              <LabelInput
                type="number"
                label={L(`Basis (${businessCurrency}) *`, `Assiette HT (${businessCurrency}) *`, `المبلغ الأساسي (${businessCurrency}) *`)}
                value={basisAmountDzd}
                onChange={setBasisAmountDzd}
                required
              />
              <LabelInput
                type="number"
                step={0.1}
                label={L('Rate (%) *', 'Taux (%) *', 'النسبة (%) *')}
                value={ratePercent}
                onChange={setRatePercent}
                required
              />
            </div>
            <LabelInput
              type="date"
              label={L('Date *', 'Date *', 'التاريخ *')}
              value={docDate}
              onChange={setDocDate}
              required
            />
            <LabelInput
              label={L('Notes', 'Observation', 'ملاحظات')}
              value={notes}
              onChange={setNotes}
            />
          </form>
          <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-3">
            <div className="t-cap tabular-nums">
              <span className="text-[var(--muted)] block">{L('Calculated Commission', 'Commission Calculée', 'العمولة المحسوبة')}</span>
              <span className="t-label font-semibold text-[var(--brand-text)]">
                {formatMoney(previewCommissionDzd, businessCurrency)}
              </span>
            </div>
            <div className="flex items-center gap-2 ms-auto">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </AtriumButton>
              <AtriumButton type="submit" form="trading-rep-comm-form" variant="primary" size="sm">
                {L('Save Commission', 'Enregistrer Commission', 'حفظ العمولة')}
              </AtriumButton>
            </div>
          </div>
        </div>
      </KineticModalShell>
    </ScreenPod>
  );
};
