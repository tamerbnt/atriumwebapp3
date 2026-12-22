import React, { useEffect, useMemo, useState } from 'react';
import { X, Package, Gift, Sparkles, Scissors } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentCrmPartyLinksFromState,
  selectCurrentMembersFromState,
  selectCurrentProductsFromState,
  selectCurrentRewardProgramsFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentSalonGiftCardsFromState,
  selectCurrentSalonPrepaidPackagesFromState,
  selectCurrentServicesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import type { Appointment, Sale } from '../../types/index';
import { Button } from '@/atrium/core';
import { KineticModalShell, useRetainedModalValue } from '../ui/kinetic';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { calculateArt317Timbre, formatMoney } from '../../utils/rules';
import { centimesToDzd, dzdToCentimes } from '../../utils/money';
import { normalizeAlgerianPhoneForCrm } from '../../utils/crmPartyEngine';
import { computeWalletAvailableBalances } from '../../utils/rewardsEngine';
import {
  computeSalonCheckoutSettlement,
  evaluateConsumableDepletionPlan,
} from '../../utils/appointmentDepth';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../common/rewards/CheckoutRewardsWidget';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../common/promotions/CheckoutPromotionsWidget';
import { useIsReadOnlyAuditor } from '../../hooks/useIsReadOnlyAuditor';

export interface SalonCheckoutModalProps {
  isOpen: boolean;
  appointment: Appointment | null;
  onClose: () => void;
  onCompleted?: (sale: Sale) => void;
  allergyOverrideConfirmed?: boolean;
  zIndexClass?: string;
}

export const SalonCheckoutModal: React.FC<SalonCheckoutModalProps> = ({
  isOpen,
  appointment,
  onClose,
  onCompleted,
  allergyOverrideConfirmed = false,
  zIndexClass = 'z-50',
}) => {
  const {
    checkoutAppointment,
    reserveRewardRedemption,
    ensurePartyForEntity,
    recordPromotionRedemptions,
  } = useAtriumActions();

  const {
    currentBusiness,
    currentBranch,
    currentBusinessConfig,
    members,
    products,
    servicesCatalog,
    prepaidPackages,
    giftCards,
    crmParties,
    crmPartyLinks,
    rewardWallets,
    rewardPrograms,
    language,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      members: selectCurrentMembersFromState(s),
      products: selectCurrentProductsFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      prepaidPackages: selectCurrentSalonPrepaidPackagesFromState(s),
      giftCards: selectCurrentSalonGiftCardsFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardPrograms: selectCurrentRewardProgramsFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);
  const currency = currentBusinessConfig?.currency || 'DZD';

  const retainedApt = useRetainedModalValue(isOpen ? appointment : null);
  const activeApt = isOpen ? appointment : retainedApt;

  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Card' | 'MemberBalance'>('Cash');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [giftCardCode, setGiftCardCode] = useState('');
  const [loyaltyRedeem, setLoyaltyRedeem] = useState('0');
  const [retailItems, setRetailItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [retailPickId, setRetailPickId] = useState('');
  const [manualRetailDzd, setManualRetailDzd] = useState('0');
  const [tipAmountDzd, setTipAmountDzd] = useState('0');
  const [promoCode, setPromoCode] = useState('');
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );

  useEffect(() => {
    if (!isOpen || !appointment) return;
    setPaymentMethod('Cash');
    setSelectedPackageId('');
    setGiftCardCode('');
    setLoyaltyRedeem('0');
    setRetailItems([]);
    setRetailPickId('');
    setManualRetailDzd(
      appointment.retailProductsTotal ? String(Math.max(0, appointment.retailProductsTotal)) : '0'
    );
    setTipAmountDzd(appointment.tipAmount ? String(Math.max(0, appointment.tipAmount)) : '0');
    setPromoCode('');
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
  }, [isOpen, appointment?.id]);

  const partyAndClient = useMemo(() => {
    if (!activeApt) return { party: null, member: undefined, walletDzd: 0 };
    const link = activeApt.clientId
      ? crmPartyLinks.find((l) => l.entityId === activeApt.clientId && !l.deletedAt)
      : undefined;
    const member = activeApt.clientId
      ? members.find((m) => m.id === activeApt.clientId)
      : undefined;
    let party =
      (link ? crmParties.find((p) => p.id === link.partyId && !p.deletedAt) : null) ||
      (activeApt.clientId
        ? crmParties.find((p) => p.id === activeApt.clientId && !p.deletedAt)
        : null) ||
      null;
    const phone = activeApt.clientPhone || member?.phoneNumber;
    if (!party && phone) {
      const norm = normalizeAlgerianPhoneForCrm(phone);
      if (norm.e164) {
        party = crmParties.find((p) => p.phoneE164 === norm.e164 && !p.deletedAt) || null;
      }
    }
    const wallet = party
      ? rewardWallets.find((w) => w.partyId === party!.id && !w.deletedAt)
      : null;
    const avail = computeWalletAvailableBalances(wallet);
    const walletDzd = wallet
      ? centimesToDzd(avail.availableAvoirCentimes)
      : Math.round((party?.walletBalanceCentimes || 0) / 100);
    return { party, member, walletDzd };
  }, [activeApt, crmPartyLinks, crmParties, members, rewardWallets]);

  const activeService = useMemo(
    () => (activeApt ? servicesCatalog.find((s) => s.id === activeApt.serviceId) || null : null),
    [servicesCatalog, activeApt]
  );

  const clientActivePackages = useMemo(() => {
    if (!activeApt?.clientId) return [];
    return prepaidPackages.filter(
      (p) =>
        p.clientId === activeApt.clientId &&
        p.status === 'active' &&
        p.remainingSessions > 0
    );
  }, [prepaidPackages, activeApt?.clientId]);

  const matchedGiftCard = useMemo(() => {
    const norm = giftCardCode.trim().toUpperCase();
    if (!norm) return null;
    return (
      giftCards.find((g) => g.code.trim().toUpperCase() === norm && g.status === 'active') || null
    );
  }, [giftCards, giftCardCode]);

  const effectiveRetailTotalDzd = useMemo(() => {
    if (retailItems.length > 0) {
      return retailItems.reduce((sum, ri) => {
        const prod = products.find((p) => p.id === ri.productId);
        const unit = Number(prod?.price?.amount ?? 0);
        return sum + Math.round(unit * ri.quantity);
      }, 0);
    }
    return Math.max(0, Math.round(Number(manualRetailDzd || 0)));
  }, [retailItems, products, manualRetailDzd]);

  const hasActiveUnifiedRewards = useMemo(
    () =>
      rewardPrograms.some(
        (p) => p.businessId === currentBusiness?.id && !p.deletedAt && p.status === 'active'
      ),
    [rewardPrograms, currentBusiness?.id]
  );

  const maxLegacyPoints = Number(partyAndClient.member?.segmentData?.loyaltyPoints || 0);
  const requestedLegacyPoints = Math.min(
    maxLegacyPoints,
    Math.max(0, Math.round(Number(loyaltyRedeem || 0)))
  );

  const selectedPackage = useMemo(
    () => clientActivePackages.find((p) => p.id === selectedPackageId) || null,
    [clientActivePackages, selectedPackageId]
  );

  const parsedTipDzd = Math.max(0, Math.round(Number(tipAmountDzd || 0)));

  const settlement = useMemo(() => {
    if (!activeApt) {
      return computeSalonCheckoutSettlement({ servicePriceDzd: 0 });
    }
    return computeSalonCheckoutSettlement({
      servicePriceDzd: activeApt.price,
      retailTotalDzd: effectiveRetailTotalDzd,
      tipAmountDzd: parsedTipDzd,
      depositCentimes: activeApt.depositCentimes || 0,
      depositStatus: activeApt.depositStatus,
      prepaidPackage: selectedPackage,
      giftCard: matchedGiftCard,
      loyaltyPointsToRedeem: requestedLegacyPoints,
    });
  }, [
    activeApt,
    effectiveRetailTotalDzd,
    parsedTipDzd,
    selectedPackage,
    matchedGiftCard,
    requestedLegacyPoints,
  ]);

  const promoItemIds = useMemo(() => {
    const ids: string[] = [];
    if (activeApt?.serviceId) ids.push(activeApt.serviceId);
    for (const ri of retailItems) ids.push(ri.productId);
    return ids;
  }, [activeApt?.serviceId, retailItems]);

  const promoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: partyAndClient.party?.id,
    customerName: activeApt?.clientName,
    subtotalHtDzd: settlement.netPayableDzd,
    tvaRate: currentBusinessConfig?.defaultTvaRate ?? 0,
    itemIds: promoItemIds,
    manualCode: promoCode,
  });

  const promoDiscountDzd = Math.min(
    settlement.netPayableDzd,
    Math.max(0, Math.round(promoEval.totalDiscountHtDzd || 0))
  );
  const netAfterPromoDzd = Math.max(0, settlement.netPayableDzd - promoDiscountDzd);
  const rewardDiscountDzd = Math.min(netAfterPromoDzd, Math.max(0, rewardsDraft.totalDiscountDzd));
  const netBeforeTimbreDzd = Math.max(0, netAfterPromoDzd - rewardDiscountDzd);

  const applyTimbre = currentBusinessConfig?.applyTimbreFiscal ?? true;
  const timbreAmt =
    applyTimbre && paymentMethod === 'Cash' && netBeforeTimbreDzd > 0
      ? calculateArt317Timbre(netBeforeTimbreDzd)
      : 0;
  const totalWithTimbreDzd = netBeforeTimbreDzd + timbreAmt;

  const consumablePlan = useMemo(
    () =>
      evaluateConsumableDepletionPlan({
        service: activeService,
        products,
        alreadyDeducted: Boolean(activeApt?.consumablesDeducted),
      }),
    [activeService, products, activeApt?.consumablesDeducted]
  );

  const availableProducts = useMemo(
    () => products.filter((p) => Number(p.stockQuantity || 0) > 0 && p.isActive !== false),
    [products]
  );

  const clientMemberBalanceDzd = Math.max(
    partyAndClient.walletDzd,
    Number(partyAndClient.member?.balance || 0)
  );
  const canUseMemberBalance =
    (Boolean(partyAndClient.party) && partyAndClient.walletDzd > 0) ||
    Number(partyAndClient.member?.balance || 0) > 0;

  const handleConfirm = () => {
    if (!appointment || isReadOnlyAuditor) return;
    let targetPartyId = rewardsDraft.resolvedPartyId || partyAndClient.party?.id;
    let reservedRedemptionId: string | undefined;

    if (rewardsDraft.totalDiscountDzd > 0 || rewardsDraft.voucherId) {
      if (!targetPartyId) {
        targetPartyId = ensurePartyForEntity({
          sourceVertical: 'appointment_service',
          entityType: 'member',
          entityId: appointment.clientId || `salon_cli_${appointment.id}`,
          displayName: appointment.clientName,
          phone: appointment.clientPhone || partyAndClient.member?.phoneNumber,
          email: partyAndClient.member?.email,
        }).party.id;
      }
      const res = reserveRewardRedemption({
        partyId: targetPartyId,
        sourceDocType: 'salon_appointment',
        sourceDocId: appointment.id,
        avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
        creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
        points: rewardsDraft.pointsSpent,
        voucherId: rewardsDraft.voucherId,
      });
      if (!res.ok) {
        showToast({
          type: 'warning',
          title: L('Reward deduction declined', 'Déduction fidélité refusée', 'تعذر تطبيق المكافأة'),
          message: res.errorMessage,
        });
        return;
      }
      reservedRedemptionId = res.redemption.id;
    }

    const promoLabel = promoEval.appliedPromotions
      .map((p) => p.promotion.code || p.promotion.name)
      .join(', ');

    try {
      const sale = checkoutAppointment(appointment.id, paymentMethod, {
        prepaidPackageId: selectedPackageId || undefined,
        giftCardCode: matchedGiftCard?.code,
        loyaltyPointsToRedeem: requestedLegacyPoints > 0 ? requestedLegacyPoints : undefined,
        retailTotalDzd: retailItems.length === 0 ? Math.max(0, Number(manualRetailDzd || 0)) : undefined,
        retailItems: retailItems.length > 0 ? retailItems : undefined,
        tipAmountDzd: parsedTipDzd,
        allergyOverrideConfirmed,
        partyId: targetPartyId,
        rewardRedemptionId: reservedRedemptionId,
        promoDiscountDzd: promoDiscountDzd > 0 ? promoDiscountDzd : undefined,
        promoNote: promoLabel || undefined,
        applyTimbreFiscal: applyTimbre,
      });

      if (promoEval.appliedPromotions.length > 0) {
        recordPromotionRedemptions({
          appliedPromotions: promoEval.appliedPromotions.map((a) => ({
            promotionId: a.promotion.id,
            discountDzd: a.discountDzd,
          })),
          sourceType: 'appointment',
          sourceId: appointment.id,
          partyId: targetPartyId,
          customerName: appointment.clientName,
          orderSubtotalHtDzd: settlement.netPayableDzd,
          tvaRate: currentBusinessConfig?.defaultTvaRate ?? 0,
        });
      }

      onCompleted?.(sale);
      onClose();
    } catch {
      // Store already surfaced the validation toast (e.g., insufficient member balance)
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      zIndexClass={zIndexClass}
      scrimClassName="bg-black/45"
    >
      {activeApt && (
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Scissors size={18} strokeWidth={1.8} className="text-[var(--brand)] shrink-0" />
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {L('Appointment Checkout', 'Encaissement Rendez-vous', 'تحصيل الموعد')}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!hasActiveUnifiedRewards && settlement.loyaltyPointsEarned > 0 && (
                <span className="t-small font-semibold tabular-nums text-[var(--ok-fg)]">
                  +{settlement.loyaltyPointsEarned} pts
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={L('Close', 'Fermer', 'إغلاق')}
                className="w-8 h-8 rounded-full grid place-items-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            {/* Summary Breakdown Card */}
            <div
              data-sq="card"
              data-sq-border="none"
              className="bg-[var(--panel)] border-0 p-4 t-cap space-y-2"
            >
              <div className="flex justify-between gap-2 font-medium text-[var(--ink)] pb-2 border-b border-[var(--atr-divider)]">
                <span className="truncate">{activeApt.clientName}</span>
                <span className="text-[var(--muted)] truncate">{activeApt.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span>{L('Service', 'Prestation', 'الخدمة')}</span>
                <span className="tabular-nums font-semibold">
                  {formatMoney(activeApt.price, currency)}
                </span>
              </div>
              {effectiveRetailTotalDzd > 0 && (
                <div className="flex justify-between">
                  <span>{L('Retail Add-ons', 'Produits boutique', 'المنتجات')}</span>
                  <span className="tabular-nums font-semibold">
                    +{formatMoney(effectiveRetailTotalDzd, currency)}
                  </span>
                </div>
              )}
              {parsedTipDzd > 0 && (
                <div className="flex justify-between">
                  <span>{L('Stylist Tip', 'Pourboire', 'إكرامية')}</span>
                  <span className="tabular-nums font-semibold">
                    +{formatMoney(parsedTipDzd, currency)}
                  </span>
                </div>
              )}
              {settlement.depositAppliedCentimes > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)]">
                  <span>{L('Held Deposit Applied', 'Acompte déduit', 'عربون مدفوع')}</span>
                  <span className="tabular-nums">
                    -{formatMoney(centimesToDzd(settlement.depositAppliedCentimes), currency)}
                  </span>
                </div>
              )}
              {settlement.packageCoveredCentimes > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)]">
                  <span>{L('Prepaid Package', 'Forfait prépayé', 'باقة مسبقة')}</span>
                  <span className="tabular-nums">
                    -{formatMoney(centimesToDzd(settlement.packageCoveredCentimes), currency)}
                  </span>
                </div>
              )}
              {settlement.giftCardAppliedCentimes > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)]">
                  <span>
                    {L('Gift Card', 'Carte Cadeau', 'بطاقة هدية')} ({matchedGiftCard?.code})
                  </span>
                  <span className="tabular-nums">
                    -{formatMoney(centimesToDzd(settlement.giftCardAppliedCentimes), currency)}
                  </span>
                </div>
              )}
              {settlement.loyaltyDiscountCentimes > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)]">
                  <span>{L('Legacy Points Redeemed', 'Points fidélité', 'نقاط الولاء')}</span>
                  <span className="tabular-nums">
                    -{formatMoney(centimesToDzd(settlement.loyaltyDiscountCentimes), currency)}
                  </span>
                </div>
              )}
              {promoDiscountDzd > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)] font-medium">
                  <span>{L('Promotion', 'Remise Promotion', 'تخفيض العرض')}</span>
                  <span className="tabular-nums">-{formatMoney(promoDiscountDzd, currency)}</span>
                </div>
              )}
              {rewardDiscountDzd > 0 && (
                <div className="flex justify-between text-[var(--ok-fg)] font-medium">
                  <span>{L('Rewards / Wallet', 'Déduction Fidélité / Avoir', 'خصم المكافآت')}</span>
                  <span className="tabular-nums">-{formatMoney(rewardDiscountDzd, currency)}</span>
                </div>
              )}
              {timbreAmt > 0 && (
                <div className="flex justify-between text-amber-600 font-medium tabular-nums">
                  <span>{L('Timbre Art. 317', 'Timbre Art. 317', 'طابع المادة 317')}</span>
                  <span>+{formatMoney(timbreAmt, currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)] font-semibold t-label">
                <span>{L('Net Payable', 'Net à encaisser', 'الصافي للدفع')}</span>
                <span className="text-[var(--brand-text)] tabular-nums">
                  {formatMoney(totalWithTimbreDzd, currency)}
                </span>
              </div>
            </div>

            {/* Retail Product Picker */}
            {availableProducts.length > 0 && (
              <div className="space-y-2">
                <LabelSelect
                  field="SalonCheckoutRetail"
                  label={L('Add Retail Product (Deducts Stock)', 'Ajouter un produit boutique (déstocke)', 'إضافة منتج (يخصم المخزون)')}
                  value={retailPickId}
                  onChange={(pid) => {
                    setRetailPickId('');
                    if (!pid) return;
                    setRetailItems((prev) => {
                      const existing = prev.find((i) => i.productId === pid);
                      const prod = products.find((p) => p.id === pid);
                      const maxQty = Math.max(1, Number(prod?.stockQuantity || 1));
                      if (existing) {
                        return prev.map((i) =>
                          i.productId === pid
                            ? { ...i, quantity: Math.min(maxQty, i.quantity + 1) }
                            : i
                        );
                      }
                      return [...prev, { productId: pid, quantity: 1 }];
                    });
                  }}
                  searchable
                  options={[
                    { value: '', label: L('Optional product upsell...', 'Produit optionnel...', 'منتج اختياري...') },
                    ...availableProducts.map((p) => ({
                      value: p.id,
                      label: p.name,
                      sublabel: `${formatMoney(Number(p.price?.amount ?? 0), currency)} · ${p.stockQuantity} disp.`,
                    })),
                  ]}
                  width="100%"
                  height={38}
                  corner={10}
                />
                {retailItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {retailItems.map((ri) => {
                      const prod = products.find((p) => p.id === ri.productId);
                      if (!prod) return null;
                      return (
                        <span
                          key={ri.productId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--chip)] t-cap tabular-nums"
                        >
                          <Package size={12} strokeWidth={1.8} className="text-[var(--muted)]" />
                          <span className="font-medium text-[var(--ink)]">{prod.name}</span>
                          <span className="text-[var(--muted)]">×{ri.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setRetailItems((prev) =>
                                prev.filter((x) => x.productId !== ri.productId)
                              )
                            }
                            className="text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                            aria-label={L('Remove product', 'Retirer', 'حذف')}
                          >
                            <X size={12} strokeWidth={2} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Retail Manual Fallback & Tip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <LabelInput
                field="SalonCheckoutManualRetail"
                label={L(`Retail Total (${currency})`, `Boutique (${currency})`, `إضافات المتجر (${currency})`)}
                type="number"
                min={0}
                disabled={retailItems.length > 0}
                value={retailItems.length > 0 ? String(effectiveRetailTotalDzd) : manualRetailDzd}
                onChange={setManualRetailDzd}
                width="100%"
                height={38}
                corner={10}
              />
              <LabelInput
                field="SalonCheckoutTip"
                label={L(`Tip (${currency})`, `Pourboire (${currency})`, `إكرامية (${currency})`)}
                type="number"
                min={0}
                value={tipAmountDzd}
                onChange={setTipAmountDzd}
                width="100%"
                height={38}
                corner={10}
              />
            </div>

            {/* Prepaid Package, Gift Card & Legacy Points */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <LabelSelect
                field="SalonCheckoutPackage"
                label={L('Prepaid Package', 'Forfait Prépayé', 'باقة مسبقة')}
                value={selectedPackageId}
                onChange={setSelectedPackageId}
                options={[
                  { value: '', label: L('None', 'Aucun forfait', 'بدون باقة') },
                  ...clientActivePackages.map((p) => ({
                    value: p.id,
                    label: p.packageName,
                    sublabel: `${p.remainingSessions}/${p.totalSessions}`,
                  })),
                ]}
                width="100%"
                height={38}
                corner={10}
              />
              <div className="space-y-1">
                <LabelInput
                  field="SalonCheckoutGiftCard"
                  label={L('Gift Card Code', 'Code Carte Cadeau', 'رمز بطاقة الهدية')}
                  value={giftCardCode}
                  onChange={setGiftCardCode}
                  placeholder="GC-..."
                  width="100%"
                  height={38}
                  corner={10}
                />
                {matchedGiftCard && (
                  <p className="t-cap text-[var(--ok-fg)] flex items-center gap-1 tabular-nums px-1">
                    <Gift size={12} strokeWidth={1.8} />
                    <span>
                      {L('Available:', 'Solde :', 'الرصيد:')}{' '}
                      {formatMoney(centimesToDzd(matchedGiftCard.remainingCentimes), currency)}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {maxLegacyPoints > 0 && (!hasActiveUnifiedRewards || Number(loyaltyRedeem) > 0) && (
              <LabelInput
                field="SalonCheckoutLegacyPoints"
                label={L(
                  `Loyalty Points (Avail: ${maxLegacyPoints})`,
                  `Points Fidélité (Dispo: ${maxLegacyPoints})`,
                  `نقاط الولاء (المتاح: ${maxLegacyPoints})`
                )}
                type="number"
                min={0}
                max={maxLegacyPoints}
                value={loyaltyRedeem}
                onChange={setLoyaltyRedeem}
                width="100%"
                height={38}
                corner={10}
              />
            )}

            {/* Promotions & Unified Rewards */}
            <CheckoutPromotionsWidget
              branchId={currentBranch?.id}
              partyId={partyAndClient.party?.id}
              customerName={activeApt.clientName}
              subtotalHtDzd={settlement.netPayableDzd}
              tvaRate={currentBusinessConfig?.defaultTvaRate ?? 0}
              itemIds={promoItemIds}
              manualCode={promoCode}
              onManualCodeChange={setPromoCode}
              evaluation={promoEval}
              compact
            />

            <CheckoutRewardsWidget
              partyId={partyAndClient.party?.id}
              phone={activeApt.clientPhone || partyAndClient.member?.phoneNumber}
              grossPayableDzd={netAfterPromoDzd}
              value={rewardsDraft}
              onChange={setRewardsDraft}
              compact
            />

            {/* Consumables Stock Depletion Preview */}
            {consumablePlan.lines.length > 0 && (
              <div className="p-2.5 rounded-xl bg-[var(--panel)] t-cap text-[var(--muted)] flex items-start gap-2">
                <Sparkles size={14} strokeWidth={1.8} className="shrink-0 mt-0.5 text-[var(--brand)]" />
                <span>
                  {L('Consumables stock deduction:', 'Déstockage consommables :', 'خصم مستلزمات الخدمة:')}{' '}
                  {consumablePlan.lines.map((l) => `${l.productName} (-${l.deductQty})`).join(', ')}
                </span>
              </div>
            )}

            {/* Payment Method */}
            <LiveSegmentedControl
              size="md"
              fullWidth
              value={paymentMethod}
              onChange={(v) => setPaymentMethod(v as 'Cash' | 'Card' | 'MemberBalance')}
              options={[
                { value: 'Cash', label: L('Cash', 'Espèces', 'نقداً') },
                { value: 'Card', label: L('Card / CIB', 'Carte / CIB', 'بطاقة') },
                ...(canUseMemberBalance
                  ? [
                      {
                        value: 'MemberBalance',
                        label: `${L('Credit', 'Avoir', 'رصيد')} (${formatMoney(clientMemberBalanceDzd, currency)})`,
                      },
                    ]
                  : []),
              ]}
            />
          </div>

          <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={onClose}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            {!isReadOnlyAuditor && (
              <Button type="button" tone="accent" size={40} onClick={handleConfirm}>
                {L('Confirm Checkout', 'Valider', 'تأكيد التحصيل')}
              </Button>
            )}
          </div>
        </div>
      )}
    </KineticModalShell>
  );
};
