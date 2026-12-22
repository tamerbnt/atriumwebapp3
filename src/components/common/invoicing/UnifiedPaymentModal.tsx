import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Wallet, X, ChevronDown, ChevronUp, FileSpreadsheet } from 'lucide-react';
import type { UnifiedDocument, UnifiedPayment, UnifiedPaymentMethod } from '../../../types/index';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import {
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentCrmPartiesFromState,
  showToast,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell } from '../../ui/kinetic';
import { notifyModalValidationError } from '@/atrium/core';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { FiscalDateWarningBanner } from '../governance/FiscalDateWarningBanner';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../rewards/CheckoutRewardsWidget';

interface UnifiedPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceVertical?: string;
  partyId?: string;
  partyName: string;
  partyPhone?: string;
  defaultAmountDzd?: number;
  initialSelectedDocId?: string;
  onRecorded?: (payment: UnifiedPayment) => void;
}

export const UnifiedPaymentModal: React.FC<UnifiedPaymentModalProps> = ({
  isOpen,
  onClose,
  sourceVertical,
  partyId,
  partyName,
  partyPhone,
  defaultAmountDzd = 0,
  initialSelectedDocId,
  onRecorded,
}) => {
  const { language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    recordUnifiedPayment,
    reserveRewardRedemption,
    commitRewardRedemption,
  } = useAtriumActions();
  const { unifiedDocuments, crmParties } = useAtriumSelector(
    (s) => ({
      unifiedDocuments: s.unifiedDocuments || [],
      crmParties: selectCurrentCrmPartiesFromState(s),
    }),
    shallowEqualObjects
  );

  const resolvedPartyId = useMemo(() => {
    if (partyId) return partyId;
    const match = crmParties.find(
      (p) => !p.deletedAt && p.displayName.trim().toLowerCase() === (partyName || '').trim().toLowerCase()
    );
    return match?.id;
  }, [partyId, crmParties, partyName]);

  const openInvoices = useMemo(() => {
    return unifiedDocuments.filter((doc) => {
      if (doc.balanceDueCentimes <= 0) return false;
      if (doc.status === 'Voided' || doc.status === 'Canceled') return false;
      if (resolvedPartyId && doc.partyId) return doc.partyId === resolvedPartyId;
      return doc.partyName.toLowerCase() === (partyName || '').toLowerCase();
    });
  }, [unifiedDocuments, resolvedPartyId, partyName]);

  const [amountDzd, setAmountDzd] = useState(defaultAmountDzd);
  const [method, setMethod] = useState<UnifiedPaymentMethod>('cash');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(() => new Set());
  const [instrumentNumber, setInstrumentNumber] = useState('');
  const [instrumentBank, setInstrumentBank] = useState('');
  const [instrumentDueDate, setInstrumentDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [showAllocationAndNotes, setShowAllocationAndNotes] = useState(false);
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsSubmitting(false);
    setMethod('cash');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setInstrumentNumber('');
    setInstrumentBank('');
    setInstrumentDueDate('');
    setNotes('');
    setShowAllocationAndNotes(false);
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    const initSet = new Set<string>();
    if (initialSelectedDocId) {
      initSet.add(initialSelectedDocId);
    } else if (openInvoices.length > 0) {
      openInvoices.forEach((d) => initSet.add(d.id));
    }
    setSelectedDocIds(initSet);
    if (defaultAmountDzd > 0) {
      setAmountDzd(defaultAmountDzd);
    } else if (openInvoices.length > 0) {
      const totalOpen = openInvoices
        .filter((d) => initSet.has(d.id))
        .reduce((s, d) => s + centimesToDzd(d.balanceDueCentimes), 0);
      setAmountDzd(totalOpen);
    } else {
      setAmountDzd(0);
    }
  }, [isOpen, defaultAmountDzd, initialSelectedDocId, openInvoices.length]);

  const isInstrument = method === 'cheque' || method === 'traite';
  const netCashToCollectDzd = Math.max(0, amountDzd - rewardsDraft.totalDiscountDzd);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (amountDzd <= 0 && rewardsDraft.totalDiscountDzd <= 0) {
      notifyModalValidationError();
      return;
    }
    if (isInstrument && netCashToCollectDzd > 0 && !instrumentNumber.trim()) {
      notifyModalValidationError();
      return;
    }
    setIsSubmitting(true);
    try {
      const allocations = Array.from(selectedDocIds).map((docId) => ({ documentId: docId }));

      const targetPartyId = rewardsDraft.resolvedPartyId || resolvedPartyId;
      if (rewardsDraft.totalDiscountDzd > 0 && targetPartyId) {
        const docRef = allocations[0]?.documentId || `upay_${Date.now()}`;
        const res = reserveRewardRedemption({
          partyId: targetPartyId,
          sourceDocType: 'unified_payment',
          sourceDocId: docRef,
          avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
          creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
          points: rewardsDraft.pointsSpent,
          voucherId: rewardsDraft.voucherId,
        });
        if (!res.ok) {
          showToast({
            type: 'error',
            title: isAr ? 'تعذر خصم المكافأة' : isEn ? 'Redemption Failed' : 'Échec de déduction fidélité',
            message: res.errorMessage,
          });
          return;
        }
        commitRewardRedemption(res.redemption.id);
      }

      const rewardNote =
        rewardsDraft.totalDiscountDzd > 0
          ? `Rewards/Avoir: -${rewardsDraft.totalDiscountDzd} ${businessCurrency}${
              rewardsDraft.voucherCode ? ` (${rewardsDraft.voucherCode})` : ''
            }`
          : '';
      const mergedNotes = [notes.trim(), rewardNote].filter(Boolean).join(' · ') || undefined;

      if (netCashToCollectDzd > 0) {
        const payment = recordUnifiedPayment({
          sourceVertical,
          partyId: targetPartyId,
          partyName,
          method,
          amountDzd: netCashToCollectDzd,
          paymentDate,
          allocations,
          instrumentNumber: isInstrument ? instrumentNumber.trim() : undefined,
          instrumentBank: isInstrument ? instrumentBank.trim() || undefined : undefined,
          instrumentDueDate: isInstrument ? instrumentDueDate || undefined : undefined,
          notes: mergedNotes,
        });
        if (payment) {
          onRecorded?.(payment);
          onClose();
        }
      } else if (rewardsDraft.totalDiscountDzd > 0) {
        showToast({
          type: 'success',
          title: isAr ? 'تمت التسوية بالمكافآت / الرصيد' : isEn ? 'Settled via Rewards / Avoir' : 'Réglé par Fidélité / Avoir',
          message: `${partyName} · -${formatMoney(rewardsDraft.totalDiscountDzd, businessCurrency)}`,
        });
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      ariaLabel={isAr ? 'تسجيل تحصيل موحد' : isEn ? 'Record Unified Payment' : 'Encaisser un règlement'}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="w-full bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <div className="flex items-center gap-3 min-w-0">
            <div data-sq="tile" data-sq-border="none" className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
              <Wallet size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog text-[var(--ink)] truncate">
              {isAr ? 'تسجيل تحصيل مالي' : isEn ? 'Collect Payment' : 'Enregistrer un encaissement'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Sticky Focal Party & Net Due Strip */}
        <div data-sq="panel" className="shrink-0 px-6 py-3 bg-[var(--pod)] border-b border-[var(--atr-divider)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="t-cap text-[var(--muted)] block">{isAr ? 'العميل / العضو' : isEn ? 'Party' : 'Tiers'}</span>
            <span className="t-small font-semibold text-[var(--ink)] truncate block">{partyName}</span>
          </div>
          <div className="text-end shrink-0 tabular-nums">
            <span className="t-cap text-[var(--muted)] block">{isAr ? 'صافي التحصيل' : isEn ? 'Net to Collect' : 'Net à encaisser'}</span>
            <span className="t-card font-semibold text-[var(--brand-text)]">{formatMoney(netCashToCollectDzd, businessCurrency)}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={isAr ? `المبلغ المستحق (${businessCurrency}) *` : isEn ? `Amount Due (${businessCurrency}) *` : `Montant dû (${businessCurrency}) *`}
                type="number"
                value={String(amountDzd)}
                onChange={(v) => setAmountDzd(Math.max(0, Number(v) || 0))}
                required
              />
              <LabelInput
                label={isAr ? 'تاريخ الدفع *' : isEn ? 'Payment Date *' : 'Date d’encaissement *'}
                type="date"
                value={paymentDate}
                onChange={setPaymentDate}
                required
              />
            </div>
            <FiscalDateWarningBanner dateIso={paymentDate} compact />

            <CheckoutRewardsWidget
              partyId={resolvedPartyId}
              phone={partyPhone}
              grossPayableDzd={amountDzd}
              value={rewardsDraft}
              onChange={setRewardsDraft}
              compact
            />

            {netCashToCollectDzd > 0 && (
              <LabelSelect
                label={isAr ? 'طريقة الدفع *' : isEn ? 'Payment Method *' : 'Mode de règlement *'}
                value={method}
                onChange={(v) => setMethod(v as UnifiedPaymentMethod)}
                options={[
                  { value: 'cash', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces (Caisse)' },
                  { value: 'ccp', label: 'CCP / Mandat' },
                  { value: 'bank_transfer', label: isAr ? 'تحويل بنكي' : isEn ? 'Bank Transfer' : 'Virement bancaire' },
                  { value: 'cib', label: 'CIB / Edahabia' },
                  { value: 'baridimob', label: 'BaridiMob' },
                  { value: 'cheque', label: isAr ? 'شيك بنكي' : isEn ? 'Cheque' : 'Chèque bancaire' },
                  { value: 'traite', label: isAr ? 'كمبيالة' : isEn ? 'Traite / Bill' : 'Traite / Effet' },
                  { value: 'member_balance', label: isAr ? 'رصيد العضو' : isEn ? 'Member Credit' : 'Solde / Acompte' },
                ]}
              />
            )}

            {isInstrument && netCashToCollectDzd > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <LabelInput
                  label={isAr ? 'رقم الصك *' : isEn ? 'Instrument # *' : 'N° Chèque / Effet *'}
                  value={instrumentNumber}
                  onChange={setInstrumentNumber}
                  placeholder="CHQ-001245"
                  required
                />
                <LabelInput
                  label={isAr ? 'البنك' : isEn ? 'Bank' : 'Banque'}
                  value={instrumentBank}
                  onChange={setInstrumentBank}
                  placeholder="BNA / CPA / BDL"
                />
                <LabelInput
                  label={isAr ? 'تاريخ الاستحقاق' : isEn ? 'Due Date' : 'Échéance'}
                  type="date"
                  value={instrumentDueDate}
                  onChange={setInstrumentDueDate}
                />
              </div>
            )}

            {/* Collapsible Document Allocation & Reference Notes */}
            <div className="border-t border-[var(--atr-divider)] pt-3 space-y-3">
              <button
                type="button"
                data-sq="ctl"
                data-sq-border="none"
                aria-expanded={showAllocationAndNotes}
                onClick={() => setShowAllocationAndNotes((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 p-3 bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-text)] shrink-0" />
                  <span className="t-small font-semibold text-[var(--ink)] truncate">
                    {openInvoices.length > 0
                      ? isAr
                        ? `التوزيع على الفواتير (${selectedDocIds.size}/${openInvoices.length}) والملاحظات`
                        : isEn
                          ? `Document Allocation (${selectedDocIds.size}/${openInvoices.length}) & Notes`
                          : `Ventilation (${selectedDocIds.size}/${openInvoices.length}) & Notes`
                      : isAr
                        ? 'ملاحظات ومرجع التحصيل'
                        : isEn
                          ? 'Notes & Reference'
                          : 'Notes & Référence'}
                  </span>
                </span>
                {showAllocationAndNotes ? (
                  <ChevronUp size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
                ) : (
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
                )}
              </button>

              {showAllocationAndNotes && (
                <div className="space-y-3 animate-in fade-in duration-150">
                  {openInvoices.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="t-small font-semibold text-[var(--muted)]">
                        {isAr
                          ? 'توزيع على الفواتير المفتوحة'
                          : isEn
                            ? 'Allocate to Open Documents'
                            : 'Ventiler sur les pièces ouvertes'}
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {openInvoices.map((doc: UnifiedDocument) => {
                          const checked = selectedDocIds.has(doc.id);
                          return (
                            <label
                              key={doc.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--panel)] cursor-pointer t-cap"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedDocIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(doc.id)) next.delete(doc.id);
                                      else next.add(doc.id);
                                      return next;
                                    })
                                  }
                                />
                                <span className="font-semibold truncate">{doc.docNumber || doc.draftNumber}</span>
                                <span className="text-[var(--muted)]">{doc.docDate}</span>
                              </span>
                              <span className="tabular-nums font-semibold shrink-0">
                                {formatMoney(centimesToDzd(doc.balanceDueCentimes), doc.currency || businessCurrency)}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <LabelInput
                    label={isAr ? 'ملاحظات' : isEn ? 'Notes' : 'Notes / Référence'}
                    value={notes}
                    onChange={setNotes}
                    placeholder={isAr ? 'تفاصيل العملية...' : 'Référence transaction...'}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton type="button" variant="ghost" size="sm" onClick={onClose}>
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </AtriumButton>
            <AtriumButton
              type="submit"
              variant="primary"
              size="sm"
              icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
              disabled={
                isSubmitting ||
                (amountDzd <= 0 && rewardsDraft.totalDiscountDzd <= 0) ||
                (isInstrument && netCashToCollectDzd > 0 && !instrumentNumber.trim())
              }
            >
              {isAr ? 'تأكيد التحصيل' : isEn ? 'Record Payment' : 'Valider l’encaissement'}
            </AtriumButton>
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
};
