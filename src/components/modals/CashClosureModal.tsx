import React, { useState, useMemo, useEffect } from 'react';
import {
  Coins,
  ChevronDown,
  ChevronUp,
  FileText,
} from 'lucide-react';
import { shallowEqualObjects, useAtriumSelector, showToast } from '../../services/store';
import { Modal } from '../ui/Modal';
import { Button } from '@/atrium/core';
import { LabelInput } from '../ui/LabelInput';
import { LabelTextarea } from '../ui/LabelTextarea';
import { formatMoney } from '../../utils/rules';
import { useBusinessCurrency } from '../../hooks/useIsReadOnlyAuditor';
import { DailyCashClosure, CashReceipt } from '../../types';

interface CashClosureModalProps {
  isOpen: boolean;
  onClose: () => void;
  closure: DailyCashClosure;
  cashReceipts: CashReceipt[];
  onSaveClosure: (closure: DailyCashClosure) => void;
}

export const CashClosureModal: React.FC<CashClosureModalProps> = ({
  isOpen,
  onClose,
  closure,
  onSaveClosure,
}) => {
  const { language, networkMode } = useAtriumSelector(
    (s) => ({ language: s.language, networkMode: s.networkMode || 'online' }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const theoretical = closure.theoreticalCashDzd || 0;
  // Banknotes denomination count
  const [b2000, setB2000] = useState<number>(() => Math.floor(theoretical / 2000));
  const [b1000, setB1000] = useState<number>(() => Math.floor((theoretical % 2000) / 1000));
  const [b500, setB500] = useState<number>(0);
  const [b200, setB200] = useState<number>(0);
  const [b100, setB100] = useState<number>(0);
  const [notes, setNotes] = useState(closure.notes || '');
  const [showNotes, setShowNotes] = useState(Boolean(closure.notes?.trim()));
  const [notesError, setNotesError] = useState<string | null>(null);

  // Computed physical cash total
  const countedTotal = useMemo(() => {
    return (
      b2000 * 2000 +
      b1000 * 1000 +
      b500 * 500 +
      b200 * 200 +
      b100 * 100
    );
  }, [b2000, b1000, b500, b200, b100]);

  const discrepancy = countedTotal - theoretical;
  const isBalanced = Math.abs(discrepancy) === 0;
  const requiresNote = !isBalanced && Math.abs(discrepancy) > 500;

  useEffect(() => {
    if (requiresNote && !showNotes) {
      setShowNotes(true);
    }
    if (!requiresNote && notesError) {
      setNotesError(null);
    }
  }, [requiresNote, showNotes, notesError]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (requiresNote && !notes.trim()) {
      const msg = isAr
        ? 'يرجى توضيح الفارق (> 500 دج)'
        : isEn
        ? 'Please explain discrepancy over 500 DA'
        : "Justifiez l'écart (> 500 DA)";
      setShowNotes(true);
      setNotesError(msg);
      showToast(msg, 'error');
      return;
    }

    const updated: DailyCashClosure = {
      ...closure,
      actualPhysicalCashCountedDzd: countedTotal,
      discrepancyDzd: discrepancy,
      status: isBalanced ? 'balanced' : 'variance_flagged',
      notes,
    };

    onSaveClosure(updated);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={isAr ? 'إغلاق الصندوق' : isEn ? 'Cash Close' : 'Clôture Caisse'}
      maxWidth="lg"
    >
      <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSave} className="flex flex-col gap-[var(--s5,20px)]">
        {/* Top Focal Summary Band */}
        <div
          data-sq="panel"
          className="p-[var(--pod-pad,12px)] bg-[var(--pod)] flex flex-col gap-[var(--card-gap,12px)]"
        >
          <div className="flex items-center justify-between px-[var(--s1,4px)] pt-[var(--s1,4px)]">
            <span className="t-small text-[var(--muted)]">
              {isAr ? 'تاريخ العملية' : isEn ? 'Close Date' : 'Date Clôture'}
            </span>
            <span className="t-small font-semibold text-[var(--ink)] tabular-nums">
              {closure.closureDate}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--s2,8px)]">
            <div
              data-sq="card"
              className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
            >
              <span className="t-cap text-[var(--muted)]">{isAr ? 'الافتتاح' : isEn ? 'Opening' : 'Fond Initial'}</span>
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{formatMoney(closure.openingFloatDzd || 0, businessCurrency)}</span>
            </div>
            <div
              data-sq="card"
              className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
            >
              <span className="t-cap text-[var(--muted)]">{isAr ? 'المقبوضات' : isEn ? 'Cash In' : 'Encaissements'}</span>
              <span className="t-label font-semibold text-[var(--ok-fg)] tabular-nums">+{formatMoney(closure.totalCashReceivedDzd || 0, businessCurrency)}</span>
            </div>
            <div
              data-sq="card"
              className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
            >
              <span className="t-cap text-[var(--muted)]">{isAr ? 'رسوم الطابع' : isEn ? 'Stamp Tax' : 'Timbre Fiscal'}</span>
              <span className="t-label font-semibold text-amber-600 dark:text-amber-400 tabular-nums">{formatMoney(closure.totalTimbreAccruedDzd || 0, businessCurrency)}</span>
            </div>
            <div
              data-sq="card"
              className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
            >
              <span className="t-cap text-[var(--muted)]">{isAr ? 'المتوقع' : isEn ? 'Expected' : 'Théorique'}</span>
              <span className="t-label font-semibold text-[var(--brand-text)] tabular-nums">{formatMoney(closure.theoreticalCashDzd || 0, businessCurrency)}</span>
            </div>
          </div>
        </div>

        {/* Banknote Denominations Workbench */}
        <div
          data-sq="card"
          className="p-[var(--card-pad,20px)] bg-[var(--card)] flex flex-col gap-[var(--s4,16px)]"
        >
          <div className="flex items-center justify-between pb-[var(--s3,12px)] border-b border-[var(--atr-divider)]">
            <span className="t-small font-semibold text-[var(--ink)] flex items-center gap-[var(--icon-text-gap,8px)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Coins size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              {isAr ? 'عد الأوراق' : isEn ? 'Cash Count' : 'Comptage Billets'}
            </span>
            <span className={`t-small font-semibold tabular-nums ${isBalanced ? 'text-[var(--ok-fg)]' : 'text-[var(--atr-danger)]'}`}>
              {isBalanced
                ? (isAr ? 'متطابق' : isEn ? 'Balanced' : 'Conforme')
                : `${isAr ? 'الفارق' : isEn ? 'Diff' : 'Écart'}: ${discrepancy > 0 ? '+' : ''}${formatMoney(discrepancy, businessCurrency)}`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-[var(--s3,12px)]">
            {[
              { label: '2 000 DA', denom: 2000, value: b2000, setter: setB2000 },
              { label: '1 000 DA', denom: 1000, value: b1000, setter: setB1000 },
              { label: '500 DA', denom: 500, value: b500, setter: setB500 },
              { label: '200 DA', denom: 200, value: b200, setter: setB200 },
              { label: '100 DA', denom: 100, value: b100, setter: setB100 },
            ].map((item) => (
              <div key={item.denom} className="flex flex-col gap-[var(--s1,4px)]">
                <LabelInput
                  type="number"
                  label={item.label}
                  value={String(item.value)}
                  onChange={(val) => item.setter(Math.max(0, parseInt(val, 10) || 0))}
                  height={40}
                />
                <span className="t-cap text-[var(--muted)] text-center tabular-nums">
                  = {formatMoney(item.value * item.denom, businessCurrency)}
                </span>
              </div>
            ))}
          </div>

          <div
            data-sq="ctl"
            data-sq-border="none"
            className="flex items-center justify-between p-[var(--s3,12px)] bg-[var(--hover)]"
          >
            <span className="t-label text-[var(--muted)]">
              {isAr ? 'العد الفعلي' : isEn ? 'Counted Total' : 'Total Compté'}
            </span>
            <span className="t-unit font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(countedTotal, businessCurrency)}
            </span>
          </div>
        </div>

        {/* Progressive Closing Notes (Auto-opens on variance > 500 DA) */}
        <div className="border-t border-[var(--atr-divider)] pt-[var(--s3,12px)] flex flex-col gap-[var(--s3,12px)]">
          <button
            type="button"
            data-sq="ctl"
            data-sq-border="none"
            data-testid="cash-closure-notes-toggle"
            aria-expanded={showNotes}
            onClick={() => setShowNotes((prev) => !prev)}
            className="w-full flex items-center justify-between gap-[var(--s3,12px)] p-[var(--s3,12px)] bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                <FileText size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="t-small font-semibold text-[var(--ink)] truncate">
                {isAr ? 'ملاحظات الإغلاق' : isEn ? 'Closing Notes' : 'Observations'}
                {requiresNote ? ' *' : ''}
              </span>
              {!showNotes && (
                <span className="t-cap text-[var(--muted)] truncate">
                  {notes.trim()
                    ? `· ${notes.trim()}`
                    : isAr
                    ? '· اختياري عند التطابق'
                    : isEn
                    ? '· Optional when balanced'
                    : '· Optionnel si conforme'}
                </span>
              )}
            </div>
            {showNotes ? (
              <ChevronUp size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
            ) : (
              <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
            )}
          </button>

          {showNotes && (
            <div className="flex flex-col gap-[var(--s1,4px)] animate-in fade-in duration-150">
              <LabelTextarea
                label={
                  requiresNote
                    ? isAr
                      ? 'تبرير الفارق (> 500 دج) *'
                      : isEn
                      ? 'Variance Justification (> 500 DA) *'
                      : "Justification d'écart (> 500 DA) *"
                    : isAr
                    ? 'ملاحظات الإغلاق'
                    : isEn
                    ? 'Closing Notes'
                    : 'Observations'
                }
                value={notes}
                onChange={(val) => {
                  setNotes(val);
                  if (notesError && val.trim()) setNotesError(null);
                }}
                rows={2}
                placeholder={isAr ? 'أضف ملاحظة...' : isEn ? 'Add note...' : 'Notes...'}
              />
              {notesError && <p role="alert" className="t-cap text-[var(--atr-danger)]">{notesError}</p>}
            </div>
          )}
        </div>

        {/* Pinned Sticky Footer */}
        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-[var(--s2,8px)]">
          <Button tone="soft" onClick={onClose} type="button">
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </Button>
          <Button tone="accent" type="submit">
            {isAr ? 'إغلاق الصندوق' : isEn ? 'Close Cash' : 'Clôturer'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
