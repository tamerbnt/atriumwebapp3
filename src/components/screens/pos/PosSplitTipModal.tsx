import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  Coins,
  CreditCard,
  LockOpen,
  Split,
  Truck,
  User,
} from 'lucide-react';
import {
  PaymentDetail,
  PosOrderChannel,
  StaffMember,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { computeSplitBillShares, SplitBillShareInput } from '../../../utils/posDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { Button } from '@/atrium/core';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';

interface PosSplitTipModalProps {
  isOpen: boolean;
  onClose: () => void;
  subtotalDzd: number;
  discountDzd: number;
  taxDzd: number;
  taxIncluded?: boolean;
  orderChannel: PosOrderChannel;
  onOrderChannelChange?: (ch: PosOrderChannel) => void;
  tableLabel?: string;
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  customerPartyId?: string | null;
  initialDeliveryAddress?: string;
  initialDeliveryCourier?: string;
  initialDeliveryFeeDzd?: number;
  hasCustomerSelected: boolean;
  walletBalanceDzd?: number;
  hasOpenCashSession: boolean;
  onQuickOpenCashDrawer: (openingFloatDzd?: number) => void;
  staff: StaffMember[];
  branchId?: string | null;
  customerName?: string;
  tvaRate?: number;
  itemIds?: string[];
  alreadyAppliedPromoSummary?: string[];
  itemTotalsForByItems?: Array<{ id: string; label: string; itemTotalDzd: number }>;
  onConfirm: (payload: {
    paymentMethod: 'Cash' | 'Card' | 'MemberBalance' | 'BankTransfer' | 'Split' | 'Credit';
    payments?: PaymentDetail[];
    tipAmount: number;
    orderChannel: PosOrderChannel;
    deliveryAddress?: string;
    deliveryCourier?: string;
    deliveryFee: number;
    amountTendered: number;
    changeGiven: number;
    cashierName: string;
    customerPhone?: string;
    notes?: string;
    rewardsRedemption?: CheckoutRewardRedemptionDraft;
    promoRedemptions?: {
      appliedPromotions: Array<{ promotionId: string; discountDzd: number }>;
      orderSubtotalHtDzd: number;
      tvaRate: number;
      totalDiscountTtcDzd: number;
    };
  }) => void;
}

export const PosSplitTipModal: React.FC<PosSplitTipModalProps> = ({
  isOpen,
  onClose,
  subtotalDzd,
  discountDzd,
  taxDzd,
  taxIncluded = false,
  orderChannel,
  onOrderChannelChange,
  tableLabel,
  initialCustomerPhone = '',
  customerPartyId = null,
  initialDeliveryAddress = '',
  initialDeliveryCourier = '',
  initialDeliveryFeeDzd = 0,
  hasCustomerSelected,
  walletBalanceDzd = 0,
  hasOpenCashSession,
  onQuickOpenCashDrawer,
  staff,
  branchId,
  customerName,
  tvaRate = 0,
  itemIds = [],
  alreadyAppliedPromoSummary = [],
  itemTotalsForByItems,
  onConfirm,
}) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [settlementMode, setSettlementMode] = useState<'single' | 'split'>('single');
  const [singleMethod, setSingleMethod] = useState<
    'Cash' | 'Card' | 'BankTransfer' | 'MemberBalance' | 'Credit'
  >('Cash');
  const [tipInput, setTipInput] = useState<number>(0);
  const [deliveryAddress, setDeliveryAddress] = useState<string>(initialDeliveryAddress);
  const [deliveryCourier, setDeliveryCourier] = useState<string>(initialDeliveryCourier);
  const [deliveryFee, setDeliveryFee] = useState<number>(initialDeliveryFeeDzd);

  const [splitMode, setSplitMode] = useState<'equal' | 'by_items' | 'custom'>('equal');
  const [splitCount, setSplitCount] = useState<number>(2);
  const [customShares, setCustomShares] = useState<SplitBillShareInput[]>([
    { id: 'g1', label: 'Guest 1', paymentMethod: 'Cash', customAmountDzd: 0 },
    { id: 'g2', label: 'Guest 2', paymentMethod: 'Card', customAmountDzd: 0 },
  ]);

  const [tenderedInput, setTenderedInput] = useState<string>('');
  const [quickFloatInput, setQuickFloatInput] = useState<string>('');
  const [cashierName, setCashierName] = useState<string>(staff[0]?.fullName || 'Cashier Desk');
  const [customerPhone, setCustomerPhone] = useState<string>(initialCustomerPhone);
  const [notes, setNotes] = useState<string>('');
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [promoManualCode, setPromoManualCode] = useState<string>('');
  const [showTipAndPromos, setShowTipAndPromos] = useState<boolean>(false);
  const [showStaffAndNotes, setShowStaffAndNotes] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setCustomerPhone(initialCustomerPhone);
    setPromoManualCode('');
    setShowTipAndPromos(alreadyAppliedPromoSummary.length > 0);
    setShowStaffAndNotes(Boolean(initialCustomerPhone));
  }, [isOpen, initialCustomerPhone, alreadyAppliedPromoSummary.length]);

  const effectiveDeliveryFee = orderChannel === 'delivery' ? Math.max(0, deliveryFee || 0) : 0;
  const hasAlreadyAppliedPromos = alreadyAppliedPromoSummary.length > 0;
  const baseBeforeModalPromo = Math.max(0, subtotalDzd - discountDzd);
  const modalPromoHtBase = useMemo(() => {
    if (hasAlreadyAppliedPromos || baseBeforeModalPromo <= 0) return 0;
    const netHt = Math.max(0, Math.round(baseBeforeModalPromo - Math.max(0, taxDzd || 0)));
    return netHt > 0 ? netHt : baseBeforeModalPromo;
  }, [hasAlreadyAppliedPromos, baseBeforeModalPromo, taxDzd]);

  const modalPromoEval = useCheckoutPromotionEvaluation({
    branchId,
    partyId: customerPartyId,
    customerName,
    subtotalHtDzd: modalPromoHtBase,
    tvaRate,
    itemIds,
    manualCode: promoManualCode,
  });

  const modalPromoTtcDzd = hasAlreadyAppliedPromos
    ? 0
    : Math.min(
        baseBeforeModalPromo,
        Math.round((modalPromoEval.totalDiscountHtDzd || 0) + (modalPromoEval.tvaSavedDzd || 0))
      );

  const grossPayableBeforeRewards = Math.max(0, baseBeforeModalPromo - modalPromoTtcDzd);

  const splitComputation = useMemo(() => {
    const shareTemplates: SplitBillShareInput[] =
      splitMode === 'by_items' && itemTotalsForByItems && itemTotalsForByItems.length > 0
        ? itemTotalsForByItems.map((it, idx) => ({
            id: it.id,
            label: it.label,
            paymentMethod: customShares[idx]?.paymentMethod || 'Cash',
            itemTotalDzd: it.itemTotalDzd,
          }))
        : customShares;

    return computeSplitBillShares({
      billSubtotalDzd: subtotalDzd,
      discountDzd: discountDzd + modalPromoTtcDzd + rewardsDraft.totalDiscountDzd,
      taxDzd: Math.max(0, taxDzd - (hasAlreadyAppliedPromos ? 0 : modalPromoEval.tvaSavedDzd || 0)),
      taxIncluded,
      deliveryFeeDzd: effectiveDeliveryFee,
      tipDzd: tipInput,
      mode: splitMode,
      splitCount,
      shares: shareTemplates,
    });
  }, [
    subtotalDzd,
    discountDzd,
    modalPromoTtcDzd,
    rewardsDraft.totalDiscountDzd,
    taxDzd,
    taxIncluded,
    hasAlreadyAppliedPromos,
    modalPromoEval.tvaSavedDzd,
    effectiveDeliveryFee,
    tipInput,
    splitMode,
    splitCount,
    customShares,
    itemTotalsForByItems,
  ]);

  const payableDzd = splitComputation.totalPayableDzd;
  const numericTendered = useMemo(() => {
    const n = parseFloat(tenderedInput);
    return Number.isFinite(n) && n > 0 ? n : payableDzd;
  }, [tenderedInput, payableDzd]);

  const changeDue =
    settlementMode === 'single' && singleMethod === 'Cash'
      ? Math.max(0, numericTendered - payableDzd)
      : 0;

  const usesCash =
    payableDzd > 0 &&
    (settlementMode === 'single'
      ? singleMethod === 'Cash'
      : splitComputation.shares.some((s) => s.paymentMethod === 'Cash' && s.amountDzd > 0));

  const handleConfirmClick = () => {
    if (settlementMode === 'split' && !splitComputation.isBalanced) return;
    if (usesCash && !hasOpenCashSession) return;

    const payments: PaymentDetail[] | undefined =
      settlementMode === 'split'
        ? splitComputation.shares
            .filter((s) => s.amountDzd > 0)
            .map((s) => ({
              method: s.paymentMethod as PaymentDetail['method'],
              amount: s.amountDzd,
              reference: s.label,
            }))
        : undefined;

    onConfirm({
      paymentMethod: settlementMode === 'split' ? 'Split' : singleMethod,
      payments,
      tipAmount: Math.max(0, tipInput || 0),
      orderChannel,
      deliveryAddress: orderChannel === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      deliveryCourier: orderChannel === 'delivery' ? deliveryCourier.trim() || undefined : undefined,
      deliveryFee: effectiveDeliveryFee,
      amountTendered: settlementMode === 'single' && singleMethod === 'Cash' ? numericTendered : payableDzd,
      changeGiven: changeDue,
      cashierName,
      customerPhone: customerPhone.trim() || undefined,
      notes: notes.trim() || undefined,
      rewardsRedemption: rewardsDraft.totalDiscountDzd > 0 ? rewardsDraft : undefined,
      promoRedemptions:
        !hasAlreadyAppliedPromos && modalPromoEval.appliedPromotions.length > 0
          ? {
              appliedPromotions: modalPromoEval.appliedPromotions.map((a) => ({
                promotionId: a.promotion.id,
                discountDzd: a.discountDzd,
              })),
              orderSubtotalHtDzd: modalPromoHtBase,
              tvaRate,
              totalDiscountTtcDzd: modalPromoTtcDzd,
            }
          : undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('shop_modal_checkout_title')}
    >
      <div className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'}>
        {/* Channel selector + Table tag */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="t-small font-semibold text-[var(--muted)]">
              {L('Order Channel', 'Canal de commande', 'قناة الطلب')}
            </span>
            {tableLabel && (
              <span className="t-cap font-semibold text-[var(--brand-text)]">
                {tableLabel}
              </span>
            )}
          </div>
          <LiveSegmentedControl
            value={orderChannel}
            onValueChange={(v) => onOrderChannelChange?.(v as PosOrderChannel)}
            options={[
              { value: 'counter', label: L('Counter', 'Comptoir', 'الكونتوار') },
              { value: 'dine_in', label: L('Dine-in', 'Sur place', 'في الصالة') },
              { value: 'takeaway', label: L('Takeaway', 'À emporter', 'سفري') },
              { value: 'delivery', label: L('Delivery', 'Livraison', 'توصيل') },
            ]}
            fullWidth
          />
        </div>

        {orderChannel === 'delivery' && (
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-3 bg-[var(--chip)] space-y-2.5"
          >
            <div className="flex items-center gap-1.5 t-small font-semibold text-[var(--ink)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Truck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>{L('Delivery Dispatch Details', 'Détails de livraison', 'بيانات التوصيل')}</span>
            </div>
            <LabelInput
              field="DelivAddress"
              label={L('Delivery Address', 'Adresse de livraison', 'عنوان التوصيل')}
              value={deliveryAddress}
              onChange={setDeliveryAddress}
              placeholder="Résidence El-Biar, Alger"
              width="100%"
              height={38}
              corner={10}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <LabelInput
                field="DelivCourier"
                label={L('Courier / Driver', 'Livreur', 'الموصل')}
                value={deliveryCourier}
                onChange={setDeliveryCourier}
                placeholder="Karim Express"
                width="100%"
                height={38}
                corner={10}
              />
              <LabelInput
                field="DelivFee"
                label={L(`Delivery Fee (${businessCurrency})`, `Frais de livraison (${businessCurrency})`, `رسوم التوصيل (${businessCurrency})`)}
                type="number"
                min="0"
                value={String(deliveryFee)}
                onChange={(v) => setDeliveryFee(parseFloat(v) || 0)}
                width="100%"
                height={38}
                corner={10}
              />
            </div>
          </div>
        )}

        {/* Focal Payable Summary */}
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="p-4 bg-[var(--pod)] flex items-center justify-between gap-3 tabular-nums"
        >
          <div className="min-w-0">
            <div className="t-cap font-medium text-[var(--muted)]">
              {L('Total Payable (incl. Tip/Fee)', 'Total à encaisser (TTC + Pourboire)', 'المبلغ المستحق للدفع')}
            </div>
            {(tipInput > 0 || effectiveDeliveryFee > 0 || modalPromoTtcDzd > 0 || rewardsDraft.totalDiscountDzd > 0) && (
              <div className="t-cap text-[var(--muted)] truncate mt-0.5">
                {[
                  tipInput > 0 ? `+${formatMoney(tipInput, businessCurrency)} ${L('tip', 'pourboire', 'إكرامية')}` : '',
                  effectiveDeliveryFee > 0 ? `+${formatMoney(effectiveDeliveryFee, businessCurrency)} ${L('delivery', 'livr.', 'توصيل')}` : '',
                  modalPromoTtcDzd + rewardsDraft.totalDiscountDzd > 0
                    ? `-${formatMoney(modalPromoTtcDzd + rewardsDraft.totalDiscountDzd, businessCurrency)} ${L('discounts', 'remises', 'خصم')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
          </div>
          <span className="t-kpi-m font-semibold text-[var(--brand-text)] shrink-0">
            {formatMoney(payableDzd, businessCurrency)}
          </span>
        </div>

        {/* Tip, Promotions & Loyalty Disclosure */}
        <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
          <button
            type="button"
            aria-expanded={showTipAndPromos}
            onClick={() => setShowTipAndPromos((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)]">
                {L('Tip, Promotions & Loyalty', 'Pourboire, promotions & fidélité', 'الإكرامية والعروض والولاء')}
              </div>
              {!showTipAndPromos && (
                <div className="t-cap text-[var(--muted)] truncate tabular-nums">
                  {formatDisclosureSummary(
                    [
                      { label: L('Tip', 'Pourboire', 'إكرامية'), value: tipInput > 0 ? `+${formatMoney(tipInput, businessCurrency)}` : undefined },
                      {
                        label: L('Promos', 'Promos', 'عروض'),
                        value:
                          hasAlreadyAppliedPromos
                            ? `${alreadyAppliedPromoSummary.length}`
                            : modalPromoTtcDzd > 0
                            ? `-${formatMoney(modalPromoTtcDzd, businessCurrency)}`
                            : undefined,
                      },
                      {
                        label: L('Loyalty', 'Fidélité', 'ولاء'),
                        value: rewardsDraft.totalDiscountDzd > 0 ? `-${formatMoney(rewardsDraft.totalDiscountDzd, businessCurrency)}` : undefined,
                      },
                    ],
                    L('Optional · Add tip or apply promo/points', 'Optionnel · Pourboire, code promo ou points', 'اختياري · إكرامية أو خصم ولاء')
                  )}
                </div>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${showTipAndPromos ? 'rotate-180' : ''}`}
            />
          </button>

          {showTipAndPromos && (
            <div className="space-y-3 pt-1">
              {/* Tip selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between t-small font-semibold text-[var(--muted)]">
                  <span>{L('Tip / Gratuity (Optional)', 'Pourboire (Optionnel)', 'الإكرامية (اختياري)')}</span>
                  <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                    {tipInput > 0 ? `+${formatMoney(tipInput, businessCurrency)}` : formatMoney(0, businessCurrency)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[0, 100, 200, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTipInput(amt)}
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      className={`px-3 py-1.5 t-small font-semibold tabular-nums cursor-pointer ${
                        tipInput === amt
                          ? 'bg-[var(--pri)] text-[var(--on-pri)] [--sq-stroke:transparent]'
                          : 'bg-[var(--card)] text-[var(--ink)]'
                      }`}
                    >
                      {amt === 0 ? L('No Tip', 'Sans', 'بدون') : `+${formatMoney(amt, businessCurrency)}`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="0"
                    aria-label={L('Custom tip amount', 'Montant pourboire personnalisé', 'مبلغ الإكرامية')}
                    value={tipInput || ''}
                    onChange={(e) => setTipInput(Math.max(0, parseFloat(e.target.value) || 0))}
                    placeholder={L(`Custom (${businessCurrency})`, `Autre (${businessCurrency})`, 'مبلغ آخر')}
                    className="w-24 h-8 px-2.5 t-cap rounded-[var(--r-ctl-sm,10px)] bg-[var(--chip)] tabular-nums text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30"
                  />
                </div>
              </div>

              {hasAlreadyAppliedPromos ? (
                <div className="p-2.5 rounded-xl bg-[var(--panel)] border border-[var(--line)] space-y-1">
                  <div className="t-cap font-semibold text-[var(--ink)]">
                    {L('Applied Ticket Promotions', 'Promotions appliquées au ticket', 'العروض المطبقة على التذكرة')}
                  </div>
                  {alreadyAppliedPromoSummary.map((line, i) => (
                    <div key={i} className="t-cap text-[var(--ok-fg)] tabular-nums">
                      {line}
                    </div>
                  ))}
                </div>
              ) : (
                <CheckoutPromotionsWidget
                  branchId={branchId}
                  partyId={customerPartyId}
                  customerName={customerName}
                  subtotalHtDzd={modalPromoHtBase}
                  tvaRate={tvaRate}
                  itemIds={itemIds}
                  manualCode={promoManualCode}
                  onManualCodeChange={setPromoManualCode}
                  evaluation={modalPromoEval}
                  compact
                />
              )}

              <CheckoutRewardsWidget
                partyId={customerPartyId}
                phone={customerPhone || initialCustomerPhone}
                grossPayableDzd={grossPayableBeforeRewards}
                value={rewardsDraft}
                onChange={setRewardsDraft}
                compact
              />
            </div>
          )}
        </div>

        {/* Single vs Split Bill */}
        <LiveSegmentedControl
          value={settlementMode}
          onValueChange={(v) => setSettlementMode(v as 'single' | 'split')}
          options={[
            { value: 'single', label: t('shop_mode_single'), icon: <Banknote size={16} strokeWidth={2} aria-hidden="true" /> },
            { value: 'split', label: t('shop_mode_split'), icon: <Split size={16} strokeWidth={2} aria-hidden="true" /> },
          ]}
          fullWidth
        />

        {settlementMode === 'single' ? (
          <div className="space-y-3">
            <LiveSegmentedControl
              value={singleMethod}
              onValueChange={(v) => setSingleMethod(v as any)}
              options={[
                { value: 'Cash', label: t('pos_tender_cash'), icon: <Banknote size={16} strokeWidth={2} aria-hidden="true" /> },
                { value: 'Card', label: t('pos_tender_card'), icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" /> },
                { value: 'BankTransfer', label: 'BaridiMob', icon: <Coins size={16} strokeWidth={2} aria-hidden="true" /> },
                ...(walletBalanceDzd > 0
                  ? [{ value: 'MemberBalance', label: `Avoir (${formatMoney(walletBalanceDzd, businessCurrency)})`, icon: <User size={16} strokeWidth={2} aria-hidden="true" /> }]
                  : []),
                { value: 'Credit', label: L('Carnet / Credit', 'Carnet crédit', 'كريدت الديون'), icon: <User size={16} strokeWidth={2} aria-hidden="true" /> },
              ]}
              fullWidth
            />

            {singleMethod === 'Credit' && !hasCustomerSelected && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 t-cap text-amber-800 dark:text-amber-200">
                {L(
                  'Tip: select a customer on the register or enter phone below to track this Carnet entry cleanly.',
                  'Conseil : sélectionnez un client ou saisissez son téléphone pour le suivi Carnet de dettes.',
                  'تنبيه: يفضّل تحديد الزبون أو هاتفه لتسجيل الدين في الدفتر بدقة.'
                )}
              </div>
            )}

            {singleMethod === 'Cash' && (
              <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--chip)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="t-small font-semibold text-[var(--muted)]">
                    {t('shop_cash_settlement')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTenderedInput(payableDzd.toString())}
                    className="t-small font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                  >
                    {t('shop_exact_cash_btn', { amount: formatMoney(payableDzd, businessCurrency) })}
                  </button>
                </div>
                <LabelInput
                  field="TenderedSplitModal"
                  label={t('shop_amount_tendered_input')}
                  type="number"
                  value={tenderedInput}
                  onChange={setTenderedInput}
                  placeholder={String(payableDzd)}
                  width="100%"
                  height={38}
                  corner={12}
                />
                <div className="flex items-center justify-between pt-1">
                  <span className="t-small font-semibold text-[var(--muted)]">
                    {t('pos_change_due_label')} :
                  </span>
                  <span className="t-pod font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatMoney(changeDue, businessCurrency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <LiveSegmentedControl
              value={splitMode}
              onValueChange={(v) => setSplitMode(v as 'equal' | 'by_items' | 'custom')}
              options={[
                { value: 'equal', label: L('Equal Split', 'Parts égales', 'بالتساوي') },
                { value: 'by_items', label: L('By Items', 'Par articles', 'حسب الأصناف') },
                { value: 'custom', label: L('Custom', 'Montants libres', 'مخصص') },
              ]}
              fullWidth
            />

            {splitMode === 'equal' && (
              <div className="flex items-center justify-between gap-3">
                <span className="t-small font-semibold text-[var(--muted)]">
                  {L('Number of Guests / Parts', 'Nombre de convives / parts', 'عدد الحصص')}
                </span>
                <div className="flex items-center gap-2">
                  {[2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSplitCount(n)}
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      className={`w-8 h-8 t-small font-semibold tabular-nums cursor-pointer ${
                        splitCount === n
                          ? 'bg-[var(--pri)] text-[var(--on-pri)] [--sq-stroke:transparent]'
                          : 'bg-[var(--card)] text-[var(--ink)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {(splitMode === 'custom'
                ? customShares
                : splitComputation.shares.map((s) => ({
                    id: s.id,
                    label: s.label,
                    paymentMethod: s.paymentMethod,
                    customAmountDzd: s.amountDzd,
                  }))
              ).map((sh, idx) => (
                <div key={sh.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-4 t-cap font-semibold text-[var(--ink)] truncate">
                    {sh.label}
                  </div>
                  <div className="col-span-4">
                    <select
                      aria-label={`${sh.label} payment method`}
                      value={sh.paymentMethod}
                      onChange={(e) => {
                        const val = e.target.value as SplitBillShareInput['paymentMethod'];
                        setCustomShares((prev) => {
                          const next = [...prev];
                          if (next[idx]) {
                            next[idx] = { ...next[idx], paymentMethod: val };
                          } else {
                            next.push({ id: sh.id, label: sh.label, paymentMethod: val, customAmountDzd: 0 });
                          }
                          return next;
                        });
                      }}
                      className="w-full h-9 px-2 t-cap rounded-[var(--r-ctl-sm,10px)] bg-[var(--chip)] text-[var(--ink)]"
                    >
                      <option value="Cash">{t('pos_tender_cash')}</option>
                      <option value="Card">{t('pos_tender_card')}</option>
                      <option value="BankTransfer">BaridiMob</option>
                      {walletBalanceDzd > 0 && (
                        <option value="MemberBalance">Avoir ({formatMoney(walletBalanceDzd, businessCurrency)})</option>
                      )}
                      <option value="Credit">{L('Carnet', 'Carnet', 'كريدت')}</option>
                    </select>
                  </div>
                  <div className="col-span-4">
                    {splitMode === 'custom' ? (
                      <input
                        type="number"
                        min="0"
                        aria-label={`${sh.label} amount`}
                        value={sh.customAmountDzd || ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          setCustomShares((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, customAmountDzd: v } : item))
                          );
                        }}
                        className="w-full h-9 px-2 t-small tabular-nums text-end rounded-[var(--r-ctl-sm,10px)] bg-[var(--chip)] text-[var(--ink)]"
                      />
                    ) : (
                      <div className="t-small font-semibold tabular-nums text-end text-[var(--ink)]">
                        {formatMoney(sh.customAmountDzd || 0, businessCurrency)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between t-small font-semibold tabular-nums">
              <span className="text-[var(--muted)]">
                {L('Split Balance Check:', 'Équilibre répartition :', 'حالة التوزيع:')}
              </span>
              <span className={splitComputation.isBalanced ? 'text-emerald-600' : 'text-red-500'}>
                {splitComputation.isBalanced
                  ? L('Balanced (100%)', 'Équilibré (100%)', 'متوازن 100%')
                  : `${L('Remaining', 'Écart', 'متبقي')}: ${formatMoney(splitComputation.differenceCentimes / 100, businessCurrency)}`}
              </span>
            </div>
          </div>
        )}

        {usesCash && !hasOpenCashSession && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)] dark:text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
              <div className="t-small text-amber-900 dark:text-amber-200 leading-snug">
                {L(
                  'Open a cash drawer session before completing a cash checkout.',
                  'Ouvrez une session de caisse avant de valider un paiement en espèces.',
                  'افتح جلسة الصندوق قبل إتمام المبيعات النقدية.'
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min="0"
                placeholder={businessCurrency}
                aria-label={L('Opening Float', 'Fond initial', 'الرصيد الافتتاحي')}
                value={quickFloatInput}
                onChange={(e) => setQuickFloatInput(e.target.value)}
                className="w-24 h-8 px-2.5 t-small tabular-nums font-semibold rounded-[var(--r-ctl-sm,10px)] border border-amber-300 dark:border-amber-700 bg-[var(--card)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30"
              />
              <Button
                type="button"
                tone="soft"
                size={32}
                leading={<LockOpen size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  const val = quickFloatInput.trim() === '' ? NaN : parseFloat(quickFloatInput);
                  onQuickOpenCashDrawer(val);
                }}
              >
                {L('Open Drawer', 'Ouvrir Caisse', 'فتح الصندوق')}
              </Button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
          <button
            type="button"
            aria-expanded={showStaffAndNotes}
            onClick={() => setShowStaffAndNotes((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)]">
                {L('Cashier, Phone & Receipt Notes', 'Caissier, téléphone & note', 'أمين الصندوق والهاتف والملاحظات')}
              </div>
              {!showStaffAndNotes && (
                <div className="t-cap text-[var(--muted)] truncate">
                  {formatDisclosureSummary(
                    [
                      { label: L('Cashier', 'Caissier', 'أمين الصندوق'), value: cashierName },
                      { label: L('Phone', 'Tél.', 'الهاتف'), value: customerPhone.trim() || undefined },
                      { label: L('Note', 'Note', 'ملاحظة'), value: notes.trim() || undefined },
                    ],
                    L('Optional', 'Optionnel', 'اختياري')
                  )}
                </div>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${showStaffAndNotes ? 'rotate-180' : ''}`}
            />
          </button>

          {showStaffAndNotes && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="CashierSplit"
                  label={t('shop_field_cashier')}
                  value={cashierName}
                  onChange={setCashierName}
                  options={staff.map((s) => ({ value: s.fullName, label: `${s.fullName} (${s.role})` }))}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="CustPhoneSplit"
                  label={t('shop_field_phone_optional')}
                  type="tel"
                  value={customerPhone}
                  onChange={setCustomerPhone}
                  placeholder="+213 550..."
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                field="NotesSplit"
                label={t('shop_field_notes_optional')}
                value={notes}
                onChange={setNotes}
                placeholder="Ref BaridiMob / Note"
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {t('action_cancel')}
          </Button>
          <Button
            type="button"
            tone="accent"
            size={40}
            disabled={(settlementMode === 'split' && !splitComputation.isBalanced) || (usesCash && !hasOpenCashSession)}
            leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={handleConfirmClick}
          >
            {t('shop_btn_complete_sale')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
