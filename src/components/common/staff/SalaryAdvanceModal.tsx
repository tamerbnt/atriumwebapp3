import React, { useEffect, useRef, useState } from 'react';
import { X, DollarSign, ChevronDown } from 'lucide-react';
import { StaffMember } from '../../../types/index';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { notifyModalValidationError } from '@/atrium/core';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';

interface SalaryAdvanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffList: StaffMember[];
  onCreateAdvance: (data: {
    staffId: string;
    staffName: string;
    amountDzd: number;
    paymentMethod: 'cash' | 'ccp' | 'bank_transfer';
    reason?: string;
  }) => void;
  language: string;
}

export const SalaryAdvanceModal: React.FC<SalaryAdvanceModalProps> = ({
  isOpen,
  onClose,
  staffList,
  onCreateAdvance,
  language,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const [selectedStaffId, setSelectedStaffId] = useState<string>(staffList[0]?.id || '');
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'ccp' | 'bank_transfer'>('cash');
  const [reason, setReason] = useState<string>('');
  const [showNote, setShowNote] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const staffListRef = useRef(staffList);
  staffListRef.current = staffList;

  useEffect(() => {
    if (!isOpen) return;
    setSelectedStaffId(staffListRef.current[0]?.id || '');
    setAmount('');
    setPaymentMethod('cash');
    setReason('');
    setShowNote(false);
    setIsSubmitting(false);
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const staff = staffList.find((s) => s.id === selectedStaffId);
    if (!staff) {
      notifyModalValidationError();
      return;
    }

    const parsedAmount = parseInt(amount, 10);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 500) {
      notifyModalValidationError();
      return;
    }

    setIsSubmitting(true);
    try {
      onCreateAdvance({
        staffId: staff.id,
        staffName: staff.fullName,
        amountDzd: parsedAmount,
        paymentMethod,
        reason: reason.trim() || undefined,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedStaff = staffList.find((s) => s.id === selectedStaffId);
  const noteSummary = formatDisclosureSummary(
    [{ label: isAr ? 'الملاحظة' : isEn ? 'Note' : 'Motif', value: reason }],
    isAr ? 'سبب السلفة أو مرجع السند (اختياري)' : isEn ? 'Advance reason or reference (optional)' : 'Motif ou justificatif (optionnel)'
  );

  return (
    <KineticModalShell isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-lg" zIndexClass="z-[9990]">
      <div
        data-sq="panel"
        data-sq-border="solid"
        dir={isAr ? 'rtl' : 'ltr'}
        className="bg-[var(--atr-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden relative [--sq-stroke:var(--sq-css-pop)]"
      >
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-[var(--s3,12px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-[var(--card-head-gap,12px)] min-w-0">
            <div
              data-sq="tile"
              className="w-[var(--tile-md,40px)] h-[var(--tile-md,40px)] bg-[var(--atr-hl)] flex items-center justify-center text-[var(--brand-text)] shrink-0"
            >
              <DollarSign size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="t-dialog text-[var(--ink)] truncate m-0">
              {isAr ? 'سلفة راتب' : isEn ? 'Salary Advance' : 'Acompte Salaire'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 flex flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto px-[var(--modal-pad,24px)] py-[var(--s5,20px)] flex flex-col gap-[var(--s4,16px)]">
            <LabelSelect
              label={isAr ? 'الموظف' : isEn ? 'Staff' : 'Collaborateur'}
              value={selectedStaffId}
              onChange={setSelectedStaffId}
              height={40}
              options={staffList.map((s) => ({
                value: s.id,
                label: `${s.fullName} (${s.role})`,
              }))}
            />

            <div className="flex flex-col gap-[var(--s1,4px)]">
              <LabelInput
                label={isAr ? 'المبلغ' : isEn ? 'Amount' : 'Montant'}
                type="number"
                min={500}
                max={selectedStaff?.salary ? selectedStaff.salary * 0.8 : 200000}
                step={500}
                required
                placeholder="10000"
                value={amount}
                onChange={setAmount}
                height={40}
                suffix={<span className="t-small text-[var(--muted)]">DZD</span>}
              />
              {selectedStaff?.salary && (
                <p className="t-cap text-[var(--muted)] tabular-nums">
                  {isAr ? `الحد الأقصى (80%): ${Math.round(selectedStaff.salary * 0.8).toLocaleString()} دج` : isEn ? `Max cap (80%): ${Math.round(selectedStaff.salary * 0.8).toLocaleString()} DZD` : `Plafond (80%) : ${Math.round(selectedStaff.salary * 0.8).toLocaleString()} DZD`}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-[var(--s1,4px)]">
              <label className="block t-small font-medium text-[var(--muted)]">
                {isAr ? 'الدفع' : isEn ? 'Method' : 'Paiement'}
              </label>
              <LiveSegmentedControl
                fullWidth
                size="md"
                value={paymentMethod}
                onValueChange={(v) => setPaymentMethod(v as 'cash' | 'ccp' | 'bank_transfer')}
                aria-label={isAr ? 'الدفع' : isEn ? 'Method' : 'Paiement'}
                options={[
                  { value: 'cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
                  { value: 'ccp', label: isAr ? 'بريدي' : isEn ? 'Postal' : 'Poste' },
                  { value: 'bank_transfer', label: isAr ? 'تحويل' : isEn ? 'Transfer' : 'Virement' },
                ]}
              />
            </div>

            <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
              <button
                type="button"
                onClick={() => setShowNote((v) => !v)}
                aria-expanded={showNote}
                className="w-full flex items-center justify-between gap-[var(--s3,12px)] text-start py-[var(--s1,4px)] cursor-pointer group"
              >
                <div className="min-w-0 flex flex-col gap-[2px]">
                  <span className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'الملاحظة والتبرير' : isEn ? 'Reason & Reference' : 'Motif & Référence'}
                  </span>
                  {!showNote && (
                    <span className="t-cap text-[var(--muted)] truncate">{noteSummary}</span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform duration-200 ${showNote ? 'rotate-180' : ''}`}
                />
              </button>

              {showNote && (
                <LabelInput
                  label={isAr ? 'ملاحظة' : isEn ? 'Note' : 'Motif'}
                  type="text"
                  value={reason}
                  onChange={setReason}
                  placeholder={isAr ? 'ملاحظة...' : isEn ? 'Reason...' : 'Motif...'}
                  height={40}
                />
              )}
            </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-[var(--s3,12px)]">
            <Button
              type="button"
              tone="soft"
              onClick={onClose}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </Button>
            <AtriumButton type="submit" disabled={isSubmitting}>
              {isAr ? 'تأكيد' : isEn ? 'Confirm' : 'Confirmer'}
            </AtriumButton>
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};

