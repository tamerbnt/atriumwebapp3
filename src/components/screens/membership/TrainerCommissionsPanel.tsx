import React, { useMemo, useState } from 'react';
import { Award, Ban, CheckCircle2, Edit2, Plus, Send, Trash2, X } from 'lucide-react';
import { Button, notifyModalValidationError } from '@/atrium/core';
import {
  useAtriumActions,
  useAtriumSelector,
  selectCurrentTrainerCommissionsFromState,
  shallowEqualObjects,
  showToast,
} from '../../../services/store';
import type { GymTrainerCommission, StaffMember, StaffPayrollRunRecord } from '../../../types/index';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { calculateTrainerCommissionCentimes } from '../../../utils/membershipDepth';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { ScreenPod } from '../../ui/kinetic/ScreenPod';

export interface TrainerCommissionsPanelProps {
  staffList: StaffMember[];
  payrollRuns: StaffPayrollRunRecord[];
  language: string;
}

export const TrainerCommissionsPanel: React.FC<TrainerCommissionsPanelProps> = ({
  staffList,
  payrollRuns,
  language,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const currency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const { trainerCommissions } = useAtriumSelector(
    (s) => ({
      trainerCommissions: selectCurrentTrainerCommissionsFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    recordTrainerCommission,
    updateTrainerCommission,
    cancelTrainerCommission,
    deleteTrainerCommission,
    postTrainerCommissionsToPayroll,
  } = useAtriumActions();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCommission, setEditingCommission] = useState<GymTrainerCommission | null>(null);
  const [staffId, setStaffId] = useState(() => staffList[0]?.id || '');
  const [sourceLabel, setSourceLabel] = useState('');
  const [grossDzd, setGrossDzd] = useState('');
  const [ratePct, setRatePct] = useState('15');

  const pendingCommissions = useMemo(
    () => trainerCommissions.filter((c) => c.status === 'pending'),
    [trainerCommissions]
  );

  const previewCommissionDzd = useMemo(() => {
    const grossCentimes = dzdToCentimes(Math.max(0, parseFloat(grossDzd) || 0));
    const bps = Math.round(Math.max(0, parseFloat(ratePct) || 0) * 100);
    return centimesToDzd(calculateTrainerCommissionCentimes(grossCentimes, bps));
  }, [grossDzd, ratePct]);

  const activeDraftRun = useMemo(
    () => payrollRuns.find((r) => r.status === 'draft'),
    [payrollRuns]
  );

  const openCreateModal = () => {
    setEditingCommission(null);
    if (!staffId && staffList[0]) setStaffId(staffList[0].id);
    setSourceLabel('');
    setGrossDzd('');
    setRatePct('15');
    setIsModalOpen(true);
  };

  const openEditModal = (comm: GymTrainerCommission) => {
    setEditingCommission(comm);
    setStaffId(comm.staffId);
    setSourceLabel(comm.sourceLabel);
    setGrossDzd(String(centimesToDzd(comm.grossAmountCentimes)));
    setRatePct(String(Number((comm.commissionRateBps / 100).toFixed(2))));
    setIsModalOpen(true);
  };

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const coach = staffList.find((s) => s.id === staffId) || staffList[0];
    if (!coach || !sourceLabel.trim()) {
      notifyModalValidationError();
      return;
    }
    const grossCentimes = dzdToCentimes(Math.max(0, parseFloat(grossDzd) || 0));
    const bps = Math.round(Math.max(0, parseFloat(ratePct) || 0) * 100);
    if (editingCommission) {
      updateTrainerCommission(editingCommission.id, {
        staffId: coach.id,
        staffName: coach.fullName,
        sourceLabel: sourceLabel.trim(),
        grossAmountCentimes: grossCentimes,
        commissionRateBps: bps,
      });
      showToast({
        type: 'success',
        title: L('Commission updated', 'Commission mise à jour', 'تم تحديث العمولة'),
        message: `${coach.fullName} · ${formatMoney(previewCommissionDzd, currency)}`,
      });
    } else {
      recordTrainerCommission({
        staffId: coach.id,
        staffName: coach.fullName,
        sourceLabel: sourceLabel.trim(),
        grossAmountCentimes: grossCentimes,
        commissionRateBps: bps,
      });
      showToast({
        type: 'success',
        title: L('Commission recorded', 'Commission enregistrée', 'تم تسجيل العمولة'),
        message: `${coach.fullName} · ${formatMoney(previewCommissionDzd, currency)}`,
      });
    }
    setEditingCommission(null);
    setSourceLabel('');
    setIsModalOpen(false);
  };

  const handlePostAllPending = () => {
    if (isReadOnlyAuditor || pendingCommissions.length === 0) return;
    const posted = postTrainerCommissionsToPayroll(
      pendingCommissions.map((c) => c.id),
      activeDraftRun?.id
    );
    showToast({
      type: 'success',
      title: L('Posted to payroll', 'Transféré en paie', 'تم الترحيل إلى الرواتب'),
      message: L(
        `${posted.length} commission(s) ready for next payroll run.`,
        `${posted.length} commission(s) prête(s) pour le calcul de paie.`,
        `تم ترحيل ${posted.length} عمولات إلى مسير الرواتب.`
      ),
    });
  };

  return (
    <ScreenPod data-testid="trainer-commissions-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
        <div className="flex items-center gap-2.5">
          <div
            data-sq="tile"
            data-sq-border="none"
            className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] grid place-items-center shrink-0"
          >
            <Award size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <h4 className="t-pod text-[var(--ink)]">
            {L('Trainer Coaching & Class Commissions', 'Commissions Coachs & Séances', 'عمولات المدربين والحصص')}
          </h4>
        </div>
        {!isReadOnlyAuditor && (
          <div className="flex items-center gap-2">
            {pendingCommissions.length > 0 && (
              <Button
                type="button"
                tone="soft"
                size={32}
                onClick={handlePostAllPending}
                data-testid="post-trainer-commissions-btn"
              >
                <Send size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
                {L('Post to Payroll', 'Intégrer à la paie', 'ترحيل للرواتب')}
              </Button>
            )}
            <Button
              type="button"
              tone="accent"
              size={32}
              onClick={openCreateModal}
              data-testid="add-trainer-commission-btn"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
              {L('Record Commission', 'Nouvelle commission', 'تسجيل عمولة')}
            </Button>
          </div>
        )}
      </div>

      {trainerCommissions.length === 0 ? (
        <p className="t-small text-[var(--muted)] py-4">
          {L(
            'Record per-session or PT package commissions for coaches; posted items are automatically included in payroll slips.',
            'Enregistrez les commissions PT ou cours collectifs des coachs pour les inclure automatiquement dans les bulletins de paie.',
            'سجّل عمولات التدريب الشخصي أو الحصص لإدراجها تلقائياً في كشوف الرواتب.'
          )}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3">
          {trainerCommissions.slice(0, 12).map((comm) => {
            const coachName =
              comm.staffName ||
              staffList.find((s) => s.id === comm.staffId)?.fullName ||
              comm.staffId;
            const isPaid = comm.status === 'paid';
            const isPosted = comm.status === 'posted_to_payroll';
            const isCancelled = comm.status === 'cancelled';
            const isPending = comm.status === 'pending';
            return (
              <div
                key={comm.id}
                data-sq="card"
                className="p-4 bg-[var(--panel)] flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="t-label font-semibold text-[var(--ink)] truncate">
                      {coachName}
                    </div>
                    <div className="t-cap text-[var(--muted)] truncate">
                      {comm.sourceLabel} · {(comm.commissionRateBps / 100).toFixed(1)}%
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums">
                      {comm.earnedDate}
                    </div>
                  </div>
                  <div className="text-end shrink-0 space-y-1">
                    <div className={`t-label font-semibold tabular-nums ${isCancelled ? 'line-through text-[var(--muted)]' : 'text-[var(--brand-text)]'}`}>
                      +{formatMoney(centimesToDzd(comm.commissionCentimes), currency)}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full t-small font-semibold ${
                        isPaid
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : isPosted
                          ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                          : isCancelled
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}
                    >
                      {(isPaid || isPosted) && <CheckCircle2 size={15} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />}
                      {isPaid
                        ? L('Paid', 'Payée', 'مدفوعة')
                        : isPosted
                        ? L('Posted', 'En paie', 'مرحلة')
                        : isCancelled
                        ? L('Cancelled', 'Annulée', 'ملغاة')
                        : L('Pending', 'En attente', 'معلقة')}
                    </span>
                  </div>
                </div>

                {!isReadOnlyAuditor && !isPaid && (
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--atr-divider)]">
                    {isPending && (
                      <button
                        type="button"
                        data-testid={`edit-commission-${comm.id}`}
                        onClick={() => openEditModal(comm)}
                        className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                        aria-label={L('Edit commission', 'Modifier commission', 'تعديل العمولة')}
                      >
                        <Edit2 size={14} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                    {(isPending || isPosted) && (
                      <button
                        type="button"
                        data-testid={`cancel-commission-${comm.id}`}
                        onClick={() => cancelTrainerCommission(comm.id)}
                        className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/30 cursor-pointer"
                        aria-label={L('Cancel commission', 'Annuler commission', 'إلغاء العمولة')}
                      >
                        <Ban size={14} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                    {(isPending || isCancelled) && (
                      <button
                        type="button"
                        data-testid={`delete-commission-${comm.id}`}
                        onClick={() => deleteTrainerCommission(comm.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                        aria-label={L('Delete commission', 'Supprimer commission', 'حذف العمولة')}
                      >
                        <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <KineticModalShell
        isOpen={isModalOpen}
        onClose={() => {
          setEditingCommission(null);
          setIsModalOpen(false);
        }}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {editingCommission
                ? L('Edit Trainer Commission', 'Modifier Commission Coach', 'تعديل عمولة المدرب')
                : L('Record Trainer Commission', 'Commission Coach / PT', 'تسجيل عمولة مدرب')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingCommission(null);
                setIsModalOpen(false);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="gym-trainer-commission-form"
            onSubmit={handleRecord}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            <LabelSelect
              field="commissionStaff"
              label={L('Coach / Trainer', 'Coach / Instructeur', 'المدرب')}
              value={staffId}
              onChange={setStaffId}
              options={staffList.map((s) => ({ value: s.id, label: `${s.fullName} (${s.role})` }))}
            />
            <LabelInput
              field="commissionLabel"
              label={L('Session / Pack Label', 'Séance ou Pack PT', 'الحصة أو الباقة')}
              value={sourceLabel}
              onChange={setSourceLabel}
              placeholder={L('10 PT Sessions Pack', 'Pack 10 séances Coaching', 'باقة 10 حصص تدريب خاص')}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <LabelInput
                field="commissionGross"
                label={`${L('Gross Revenue', 'Montant encaissé', 'المبلغ الإجمالي')} (${currency})`}
                type="number"
                value={grossDzd}
                onChange={setGrossDzd}
                required
              />
              <LabelInput
                field="commissionRate"
                label={L('Rate (%)', 'Taux (%)', 'النسبة (%)')}
                type="number"
                value={ratePct}
                onChange={setRatePct}
                required
              />
            </div>
            <div
              data-sq="card"
              data-sq-border="none"
              className="bg-[var(--hover)] p-3.5 flex justify-between items-center t-small"
            >
              <span className="text-[var(--muted)]">
                {L('Calculated Commission', 'Commission calculée', 'العمولة المحسوبة')}
              </span>
              <b className="tabular-nums text-[var(--brand-text)]">
                {formatMoney(previewCommissionDzd, currency)}
              </b>
            </div>
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setEditingCommission(null);
                setIsModalOpen(false);
              }}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button type="submit" form="gym-trainer-commission-form" tone="accent" size={40} disabled={!staffId && staffList.length === 0}>
              {editingCommission
                ? L('Update Commission', 'Mettre à jour', 'تحديث العمولة')
                : L('Save Commission', 'Enregistrer', 'حفظ العمولة')}
            </Button>
          </div>
        </div>
      </KineticModalShell>
    </ScreenPod>
  );
};

