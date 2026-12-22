import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Trash2, X, CheckCircle2, ChevronDown, ChevronUp, SlidersHorizontal, Building2 } from 'lucide-react';
import type {
  PromotionSourceType,
  TimbreCalculationBasis,
  UnifiedCurrency,
  UnifiedDocType,
  UnifiedDocument,
  UnifiedPaymentMethod,
} from '../../../types/index';
import {
  calculateUnifiedDocumentTotals,
  type UnifiedLineInput,
} from '../../../utils/invoicingEngine';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import {
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentFormulesFromState,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { KineticModalShell } from '../../ui/kinetic';
import { notifyModalValidationError } from '@/atrium/core';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import {
  useBusinessNumberingSeries,
  useTaxRegimeContext,
} from '../../../hooks/useOrganizationGovernance';
import { FiscalDateWarningBanner } from '../governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../governance/EntityAttachmentsPod';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../promotions/CheckoutPromotionsWidget';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../rewards/CheckoutRewardsWidget';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';

export interface UnifiedInvoiceComposerPrefill {
  docType?: UnifiedDocType;
  sourceVertical?: string;
  partyId?: string;
  partyName?: string;
  partyNif?: string;
  partyNis?: string;
  partyRc?: string;
  partyAi?: string;
  partyAddress?: string;
  partyPhone?: string;
  sourceEntityType?: string;
  sourceEntityId?: string;
  currency?: UnifiedCurrency;
  fxRate?: number;
  notesTop?: string;
  items?: UnifiedLineInput[];
}

interface UnifiedInvoiceComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingDraft?: UnifiedDocument | null;
  prefill?: UnifiedInvoiceComposerPrefill | null;
  onSaved?: (doc: UnifiedDocument) => void;
}

export const UnifiedInvoiceComposerModal: React.FC<UnifiedInvoiceComposerModalProps> = ({
  isOpen,
  onClose,
  editingDraft,
  prefill,
  onSaved,
}) => {
  const { language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { createUnifiedDocument, updateUnifiedDraft, recordPromotionRedemptions, ensurePartyForEntity, reserveRewardRedemption, commitRewardRedemption } = useAtriumActions();
  const { statutoryRate, currentBusinessConfig, currentBranch, categoryFormules } = useAtriumSelector(
    (s) => ({
      statutoryRate: s.effectiveStatutoryRate,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      categoryFormules: selectCurrentFormulesFromState(s),
    }),
    shallowEqualObjects
  );
  const activeFormules = useMemo(
    () => categoryFormules.filter((f) => f.isActive),
    [categoryFormules]
  );
  const [selectedFormuleId, setSelectedFormuleId] = useState('');
  const businessCurrency = (currentBusinessConfig?.currency || 'DZD') as UnifiedCurrency;

  const taxContext = useTaxRegimeContext();
  const { previewFor } = useBusinessNumberingSeries();
  const defaultLineTva = taxContext.isZeroTva ? 0 : taxContext.defaultTvaRate;

  const [docType, setDocType] = useState<UnifiedDocType>('facture');
  const [partyName, setPartyName] = useState('');
  const [partyNif, setPartyNif] = useState('');
  const [partyRc, setPartyRc] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [currency, setCurrency] = useState<UnifiedCurrency>(businessCurrency);
  const [fxRate, setFxRate] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<UnifiedPaymentMethod>('bank_transfer');
  const [timbreBasis, setTimbreBasis] = useState<TimbreCalculationBasis>('commercial_cash');
  const [generalDiscountPercent, setGeneralDiscountPercent] = useState(0);
  const [guaranteeRetentionPercent, setGuaranteeRetentionPercent] = useState(0);
  const [includeStampSignature, setIncludeStampSignature] = useState(true);
  const [notesTop, setNotesTop] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(EMPTY_CHECKOUT_REWARDS_DRAFT);
  const [items, setItems] = useState<UnifiedLineInput[]>([
    { description: '', quantity: 1, unit: 'u', unitPriceHt: 0, tvaPercent: defaultLineTva, discountPercent: 0 },
  ]);
  const [showPartyFiscalDetails, setShowPartyFiscalDetails] = useState(false);
  const [showCommercialTerms, setShowCommercialTerms] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingDraft) {
      setDocType(editingDraft.docType);
      setPartyName(editingDraft.partyName);
      setPartyNif(editingDraft.partyNif || '');
      setPartyRc(editingDraft.partyRc || '');
      setPartyAddress(editingDraft.partyAddress || '');
      setDocDate(editingDraft.docDate);
      setDueDate(editingDraft.dueDate || '');
      setCurrency(editingDraft.currency);
      setFxRate(editingDraft.fxRate);
      setPaymentMethod((editingDraft.paymentMethod as UnifiedPaymentMethod) || 'bank_transfer');
      setTimbreBasis(editingDraft.timbreBasis);
      setGeneralDiscountPercent(editingDraft.generalDiscountPercent);
      setGuaranteeRetentionPercent(editingDraft.guaranteeRetentionPercent);
      setIncludeStampSignature(editingDraft.includeStampSignature);
      setNotesTop(editingDraft.notesTop || '');
      setItems(
        editingDraft.items.map((l) => ({
          id: l.id,
          productId: l.productId,
          description: l.description,
          isService: l.isService,
          quantity: l.quantity,
          unit: l.unit,
          unitPriceHt: l.unitPriceHt,
          tvaPercent: l.tvaPercent,
          discountPercent: l.discountPercent || 0,
        }))
      );
      setShowPartyFiscalDetails(
        resolveInitialDisclosureState(true, [editingDraft.partyNif, editingDraft.partyRc, editingDraft.partyAddress])
      );
      setShowCommercialTerms(
        resolveInitialDisclosureState(true, [
          editingDraft.generalDiscountPercent,
          editingDraft.guaranteeRetentionPercent,
          editingDraft.notesTop,
          editingDraft.paymentMethod !== 'bank_transfer' ? editingDraft.paymentMethod : '',
        ])
      );
      return;
    }

    setDocType(prefill?.docType || 'facture');
    setPartyName(prefill?.partyName || '');
    setPartyNif(prefill?.partyNif || '');
    setPartyRc(prefill?.partyRc || '');
    setPartyAddress(prefill?.partyAddress || '');
    setDocDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setCurrency(prefill?.currency || businessCurrency);
    setFxRate(prefill?.fxRate && prefill.fxRate > 0 ? prefill.fxRate : 1);
    setPaymentMethod('bank_transfer');
    setTimbreBasis('commercial_cash');
    setGeneralDiscountPercent(0);
    setGuaranteeRetentionPercent(0);
    setIncludeStampSignature(true);
    setNotesTop(prefill?.notesTop || '');
    setPromoCode('');
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setItems(
      prefill?.items && prefill.items.length > 0
        ? prefill.items.map((it) => ({
            ...it,
            tvaPercent: taxContext.isZeroTva ? 0 : it.tvaPercent ?? defaultLineTva,
          }))
        : [{ description: '', quantity: 1, unit: 'u', unitPriceHt: 0, tvaPercent: defaultLineTva, discountPercent: 0 }]
    );
    setShowPartyFiscalDetails(
      resolveInitialDisclosureState(
        Boolean(prefill?.partyNif || prefill?.partyRc || prefill?.partyAddress),
        [prefill?.partyNif, prefill?.partyRc, prefill?.partyAddress]
      )
    );
    setShowCommercialTerms(
      resolveInitialDisclosureState(Boolean(prefill?.notesTop), [prefill?.notesTop])
    );
  }, [isOpen, editingDraft, prefill, businessCurrency, taxContext.isZeroTva, defaultLineTva]);

  const effectiveItems = useMemo(
    () =>
      taxContext.isZeroTva
        ? items.map((it) => ({ ...it, tvaPercent: 0 }))
        : items,
    [items, taxContext.isZeroTva]
  );

  const previewDocNumber = useMemo(() => {
    if (editingDraft?.docNumber) return editingDraft.docNumber;
    const keyMap: Record<UnifiedDocType, string> = {
      facture: 'facture',
      devis: 'devis',
      proforma: 'trading_proforma',
      commande: 'bon_commande',
      bl: 'bl',
      avoir: 'avoir',
      retour: 'retour',
      receipt: 'receipt',
    };
    return previewFor(keyMap[docType] || docType, docDate);
  }, [editingDraft?.docNumber, docType, docDate, previewFor]);

  const rawTotals = useMemo(
    () =>
      calculateUnifiedDocumentTotals({
        items: effectiveItems,
        generalDiscountPercent,
        guaranteeRetentionPercent,
        paymentMethod,
        timbreBasis,
        isCashFiscalStampEnabled: paymentMethod === 'cash' && timbreBasis !== 'exempt',
        currency,
        fxRate,
        statutoryRate,
      }),
    [
      effectiveItems,
      generalDiscountPercent,
      guaranteeRetentionPercent,
      paymentMethod,
      timbreBasis,
      currency,
      fxRate,
      statutoryRate,
    ]
  );

  const rawTotalHtBeforeGenDzd = centimesToDzd(rawTotals.totalHtRawCentimes);
  const rawHtAfterManualDzd = centimesToDzd(rawTotals.totalHtFinalCentimes);
  const promoItemIds = useMemo(
    () => effectiveItems.map((i) => i.productId || '').filter(Boolean),
    [effectiveItems]
  );
  const promoTvaRate =
    rawHtAfterManualDzd > 0
      ? Math.round((centimesToDzd(rawTotals.totalTvaCentimes) / rawHtAfterManualDzd) * 100)
      : defaultLineTva;
  const promoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: prefill?.partyId,
    customerName: partyName,
    subtotalHtDzd: !editingDraft && docType !== 'avoir' ? rawHtAfterManualDzd : 0,
    tvaRate: promoTvaRate,
    itemIds: promoItemIds,
    manualCode: promoCode,
  });
  const promoDiscountHtDzd =
    !editingDraft && docType !== 'avoir'
      ? Math.min(rawHtAfterManualDzd, Math.max(0, Math.round(promoEval.totalDiscountHtDzd || 0)))
      : 0;
  const effectiveGeneralDiscountPercent = useMemo(() => {
    if (promoDiscountHtDzd <= 0 || rawTotalHtBeforeGenDzd <= 0) return generalDiscountPercent;
    const manualDiscAmt = rawTotalHtBeforeGenDzd * (generalDiscountPercent / 100);
    const totalDiscAmt = Math.min(rawTotalHtBeforeGenDzd, manualDiscAmt + promoDiscountHtDzd);
    return Math.min(100, Math.round((totalDiscAmt / rawTotalHtBeforeGenDzd) * 10000) / 100);
  }, [promoDiscountHtDzd, rawTotalHtBeforeGenDzd, generalDiscountPercent]);

  const totals = useMemo(
    () =>
      calculateUnifiedDocumentTotals({
        items: effectiveItems,
        generalDiscountPercent: effectiveGeneralDiscountPercent,
        guaranteeRetentionPercent,
        paymentMethod,
        timbreBasis,
        isCashFiscalStampEnabled: paymentMethod === 'cash' && timbreBasis !== 'exempt',
        currency,
        fxRate,
        statutoryRate,
      }),
    [
      effectiveItems,
      effectiveGeneralDiscountPercent,
      guaranteeRetentionPercent,
      paymentMethod,
      timbreBasis,
      currency,
      fxRate,
      statutoryRate,
    ]
  );

  const handleSave = (issueImmediately: boolean) => {
    if (!partyName.trim() || items.every((i) => !i.description.trim())) {
      notifyModalValidationError();
      return;
    }
    const cleanItems = effectiveItems.filter((i) => i.description.trim().length > 0);
    if (editingDraft) {
      const updated = updateUnifiedDraft(editingDraft.id, {
        partyName: partyName.trim(),
        partyNif: partyNif.trim() || undefined,
        partyRc: partyRc.trim() || undefined,
        partyAddress: partyAddress.trim() || undefined,
        docDate,
        dueDate: dueDate || undefined,
        currency,
        fxRate,
        paymentMethod,
        timbreBasis,
        isCashFiscalStampEnabled: paymentMethod === 'cash' && timbreBasis !== 'exempt',
        generalDiscountPercent,
        guaranteeRetentionPercent,
        includeStampSignature,
        notesTop: notesTop.trim() || undefined,
        items: cleanItems,
      });
      if (updated) {
        onSaved?.(updated);
        onClose();
      }
      return;
    }

    try {
      const created = createUnifiedDocument({
        docType,
        sourceVertical: prefill?.sourceVertical,
        partyId: prefill?.partyId,
        partyName: partyName.trim(),
        partyNif: partyNif.trim() || prefill?.partyNif,
        partyNis: prefill?.partyNis,
        partyRc: partyRc.trim() || prefill?.partyRc,
        partyAi: prefill?.partyAi,
        partyAddress: partyAddress.trim() || prefill?.partyAddress,
        partyPhone: prefill?.partyPhone,
        docDate,
        dueDate: dueDate || undefined,
        currency,
        fxRate,
        paymentMethod,
        timbreBasis,
        isCashFiscalStampEnabled: paymentMethod === 'cash' && timbreBasis !== 'exempt',
        generalDiscountPercent: effectiveGeneralDiscountPercent,
        guaranteeRetentionPercent,
        includeStampSignature,
        notesTop: notesTop.trim() || undefined,
        sourceEntityType: prefill?.sourceEntityType,
        sourceEntityId: prefill?.sourceEntityId,
        items: cleanItems,
        issueImmediately,
      });
      const promoSourceByCategory: Record<string, PromotionSourceType> = {
        pos_inventory: 'pos_sale',
        membership_session: 'membership',
        appointment_service: 'appointment',
        rental_booking: 'rental_booking',
        education_cohort: 'education_enrollment',
        auto_garage: 'garage_order',
        trading_commercial: 'trading_doc',
      };
      const resolvedSourceType = promoSourceByCategory[currentBusinessConfig?.category || ''];
      if (promoDiscountHtDzd > 0 && promoEval.appliedPromotions.length > 0 && resolvedSourceType) {
        recordPromotionRedemptions({
          appliedPromotions: promoEval.appliedPromotions.map((a) => ({
            promotionId: a.promotion.id,
            discountDzd: a.discountDzd,
          })),
          sourceType: resolvedSourceType,
          sourceId: created.id,
          partyId: prefill?.partyId,
          customerName: partyName.trim(),
          orderSubtotalHtDzd: rawHtAfterManualDzd,
          tvaRate: promoTvaRate,
        });
      }
      const appliedRewardsDiscountDzd =
        issueImmediately && docType !== 'avoir'
          ? Math.min(
              Math.max(0, centimesToDzd(totals.netToPayCentimes)),
              Math.max(0, Math.round(rewardsDraft.totalDiscountDzd || 0))
            )
          : 0;
      if (appliedRewardsDiscountDzd > 0) {
        const entityTypeByCategory: Record<string, import('../../../types/index').CrmLinkEntityType> = {
          membership_session: 'member',
          appointment_service: 'appointment_client',
          pos_inventory: 'pos_customer',
          project_milestone: 'pm_client',
          rental_booking: 'renter',
          education_cohort: 'student',
          freelance_solo: 'freelance_client',
          trading_commercial: 'b2b_client',
          medical_clinic: 'patient',
          auto_garage: 'garage_client',
          real_estate: 're_client',
          manufacturing_production: 'mfg_client',
          legal_accounting: 'legal_client',
          logistics_delivery: 'logistics_client',
          construction_contractor: 'contractor_client',
          agriculture_farming: 'agri_client',
        };
        const verticalKey = prefill?.sourceVertical || currentBusinessConfig?.category || 'pos_inventory';
        const targetPartyId =
          rewardsDraft.resolvedPartyId ||
          prefill?.partyId ||
          (partyName.trim()
            ? ensurePartyForEntity({
                sourceVertical: verticalKey as any,
                entityType: entityTypeByCategory[verticalKey] || 'pos_customer',
                entityId: prefill?.sourceEntityId || created.id,
                displayName: partyName.trim(),
                phone: prefill?.partyPhone,
              }).party.id
            : '');
        if (targetPartyId) {
          const res = reserveRewardRedemption({
            partyId: targetPartyId,
            sourceDocType: 'unified_document',
            sourceDocId: created.id,
            points: rewardsDraft.pointsSpent,
            creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
            avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
            voucherId: rewardsDraft.voucherId,
            idempotencyKey: `uni_doc_rwd_${created.id}`,
          });
          if (res.ok) {
            commitRewardRedemption(res.redemption.id);
          }
        }
      }
      onSaved?.(created);
      onClose();
    } catch {
      // Strict fiscal closure or validation toast already shown by store
    }
  };

  const tvaOptions = (statutoryRate?.tvaRates?.length ? statutoryRate.tvaRates : [0, 9, 19]).map((r) => ({
    value: String(r),
    label: `${r}%`,
  }));

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      ariaLabel={isAr ? 'مستند تجاري موحد' : isEn ? 'Unified Invoice Composer' : 'Éditeur Facturation Unifiée'}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="w-full bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] shrink-0 bg-[var(--atr-pop)]">
          <div className="flex items-center gap-3 min-w-0">
            <div data-sq="tile" data-sq-border="none" className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
              <FileText size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-dialog text-[var(--ink)] truncate">
              {editingDraft
                ? `${isAr ? 'تعديل المسودة' : isEn ? 'Edit Draft' : 'Modifier Brouillon'} · ${editingDraft.draftNumber}`
                : isAr
                  ? 'إصدار مستند مالي موحد'
                  : isEn
                    ? 'New Unified Commercial Document'
                    : 'Nouvelle Pièce Commerciale Unifiée'}
            </h2>
            {!editingDraft && previewDocNumber && (
              <span className="px-2 py-0.5 rounded bg-[var(--chip)] font-mono text-xs tabular-nums text-[var(--ink)] shrink-0">
                {previewDocNumber}
              </span>
            )}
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

        <div className="p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
          <FiscalDateWarningBanner dateIso={docDate} />
          {taxContext.isZeroTva && taxContext.regimeBannerText && (
            <div className="rounded-[12px] border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 t-cap text-sky-900 dark:text-sky-200">
              {taxContext.regimeBannerText}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <LabelSelect
              label={isAr ? 'نوع المستند' : isEn ? 'Document Type' : 'Type de pièce'}
              value={docType}
              onChange={(v) => setDocType(v as UnifiedDocType)}
              options={[
                { value: 'facture', label: isAr ? 'فاتورة (Facture)' : 'Facture' },
                { value: 'devis', label: isAr ? 'عرض سعر (Devis)' : 'Devis' },
                { value: 'proforma', label: isAr ? 'فاتورة شكلية (Proforma)' : 'Proforma' },
                { value: 'commande', label: isAr ? 'طلبية (Commande)' : 'Bon de Commande' },
                { value: 'bl', label: isAr ? 'وصل تسليم (BL)' : 'Bon de Livraison' },
                { value: 'receipt', label: isAr ? 'وصل استلام (Reçu)' : 'Reçu / Quittance' },
                { value: 'avoir', label: isAr ? 'إشعار دائن (Avoir)' : 'Facture d’Avoir' },
              ]}
            />
            <LabelInput
              label={isAr ? 'تاريخ الإصدار' : isEn ? 'Issue Date' : 'Date d’émission'}
              type="date"
              value={docDate}
              onChange={setDocDate}
            />
            <LabelInput
              label={isAr ? 'تاريخ الاستحقاق' : isEn ? 'Due Date' : 'Échéance'}
              type="date"
              value={dueDate}
              onChange={setDueDate}
            />
            <LabelSelect
              label={isAr ? 'العملة' : isEn ? 'Currency' : 'Devise'}
              value={currency}
              onChange={(v) => {
                const next = v as UnifiedCurrency;
                setCurrency(next);
                if (next === 'DZD') setFxRate(1);
              }}
              options={[
                { value: 'DZD', label: 'DZD' },
                { value: 'EUR', label: 'EUR' },
                { value: 'USD', label: 'USD' },
              ]}
            />
          </div>

          {/* Client Essential + Progressive Fiscal Details */}
          <div className="space-y-3 pt-1 border-t border-[var(--atr-divider)] pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <LabelInput
                label={isAr ? 'العميل / المستفيد *' : isEn ? 'Party / Client *' : 'Client / Tiers *'}
                value={partyName}
                onChange={setPartyName}
                placeholder={isAr ? 'الاسم الكامل أو المؤسسة' : 'Nom ou Raison sociale'}
                required
              />
              <button
                type="button"
                data-sq="ctl"
                data-sq-border="none"
                data-testid="unified-invoice-fiscal-toggle"
                aria-expanded={showPartyFiscalDetails}
                onClick={() => setShowPartyFiscalDetails((prev) => !prev)}
                className="w-full h-[40px] px-3 flex items-center justify-between gap-2 bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Building2 size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-text)] shrink-0" />
                  <span className="t-small font-medium text-[var(--ink)] truncate">
                    {isAr ? 'المعرفات الجبائية والعنوان' : isEn ? 'Fiscal IDs & Address' : 'NIF, RC & Adresse'}
                  </span>
                  {!showPartyFiscalDetails && (
                    <span className="t-cap text-[var(--text-2)] truncate">
                      · {formatDisclosureSummary(
                        [
                          { label: 'NIF', value: partyNif },
                          { label: 'RC', value: partyRc },
                          { label: isEn ? 'Address' : 'Adr', value: partyAddress },
                        ],
                        isAr ? 'اختياري' : isEn ? 'Optional' : 'Optionnel',
                        2
                      )}
                    </span>
                  )}
                </span>
                {showPartyFiscalDetails ? (
                  <ChevronUp size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
                ) : (
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
                )}
              </button>
            </div>

            {showPartyFiscalDetails && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 animate-in fade-in duration-150">
                <LabelInput
                  label="N.I.F."
                  value={partyNif}
                  onChange={setPartyNif}
                  placeholder="000000000000000"
                />
                <LabelInput
                  label="R.C."
                  value={partyRc}
                  onChange={setPartyRc}
                  placeholder="RC"
                />
                <LabelInput
                  label={isAr ? 'العنوان' : isEn ? 'Address' : 'Adresse'}
                  value={partyAddress}
                  onChange={setPartyAddress}
                  placeholder={isAr ? 'المدينة / الولاية' : 'Adresse'}
                />
              </div>
            )}
          </div>

          {currency !== 'DZD' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <LabelInput
                label={isAr ? `سعر الصرف (${currency} → DZD)` : `Taux de change (${currency} → DZD)`}
                type="number"
                value={String(fxRate)}
                onChange={(v) => setFxRate(Math.max(0.0001, Number(v) || 1))}
              />
              <div className="flex flex-col justify-center t-cap tabular-nums">
                <span className="text-[var(--muted)]">
                  {isAr ? 'المعادل بالدينار' : isEn ? 'DZD Equivalent' : 'Contre-valeur DZD'}
                </span>
                <span className="t-label font-semibold">
                  {formatMoney(centimesToDzd(totals.netToPayDzdEquivalentCentimes))}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="t-small font-semibold uppercase tracking-wide text-[var(--muted)]">
                {isAr ? 'البنود والخدمات' : isEn ? 'Line Items' : 'Lignes de facturation'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {activeFormules.length > 0 && (
                  <div className="min-w-[210px]">
                    <LabelSelect
                      label={isAr ? 'إضافة صيغة / تعريفة' : isEn ? 'Insert Formule / Tariff' : 'Insérer Formule / Tarif'}
                      value={selectedFormuleId}
                      onChange={(fid) => {
                        const frm = activeFormules.find((f) => f.id === fid);
                        if (!frm) return;
                        const label = frm.code ? `[${frm.code}] ${frm.name}` : frm.name;
                        const unitLabel = frm.durationUnit || 'u';
                        const newLine: UnifiedLineInput = {
                          productId: frm.id,
                          description: label,
                          isService: true,
                          quantity: 1,
                          unit: unitLabel,
                          unitPriceHt: Math.max(0, Number(frm.priceAmount) || 0),
                          tvaPercent: taxContext.isZeroTva ? 0 : (frm.taxRate ?? defaultLineTva),
                          discountPercent: frm.priceAmount === 0 && frm.ratePercent > 0 ? frm.ratePercent : 0,
                        };
                        setItems((prev) => {
                          const hasOnlyBlank =
                            prev.length === 1 && !prev[0].description.trim() && Number(prev[0].unitPriceHt) === 0;
                          return hasOnlyBlank ? [newLine] : [...prev, newLine];
                        });
                        setSelectedFormuleId('');
                      }}
                      options={[
                        {
                          value: '',
                          label: isAr ? '— اختر من الصيغ —' : isEn ? '— Pick a formule —' : '— Choisir une formule —',
                        },
                        ...activeFormules.map((f) => ({
                          value: f.id,
                          label: `${f.code ? `[${f.code}] ` : ''}${f.name} (${
                            f.priceAmount > 0 ? formatMoney(f.priceAmount, f.currency || businessCurrency) : `${f.ratePercent}%`
                          })`,
                        })),
                      ]}
                      height={34}
                      corner={10}
                    />
                  </div>
                )}
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      { description: '', quantity: 1, unit: 'u', unitPriceHt: 0, tvaPercent: defaultLineTva, discountPercent: 0 },
                    ])
                  }
                >
                  {isAr ? 'إضافة بند' : isEn ? 'Add Line' : 'Ajouter ligne'}
                </AtriumButton>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-end p-3 rounded-xl bg-[var(--panel)] border border-[var(--line)]"
                >
                  <div className="col-span-12 md:col-span-4">
                    <LabelInput
                      label={isAr ? 'الوصف' : isEn ? 'Description' : 'Désignation'}
                      value={line.description}
                      onChange={(v) =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, description: v } : x)))
                      }
                    />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <LabelInput
                      label={isAr ? 'الكمية' : isEn ? 'Qty' : 'Qté'}
                      type="number"
                      value={String(line.quantity)}
                      onChange={(v) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, quantity: Math.max(0, Number(v) || 0) } : x))
                        )
                      }
                    />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <LabelInput
                      label={isAr ? 'سعر الوحدة HT' : isEn ? 'Unit HT' : 'P.U. HT'}
                      type="number"
                      value={String(line.unitPriceHt)}
                      onChange={(v) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, unitPriceHt: Math.max(0, Number(v) || 0) } : x))
                        )
                      }
                    />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <LabelSelect
                      label="TVA"
                      value={String(line.tvaPercent ?? 19)}
                      onChange={(v) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, tvaPercent: Number(v) } : x))
                        )
                      }
                      options={tvaOptions}
                    />
                  </div>
                  <div className="col-span-10 md:col-span-1">
                    <LabelInput
                      label="%"
                      type="number"
                      value={String(line.discountPercent ?? 0)}
                      onChange={(v) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, discountPercent: Math.max(0, Math.min(100, Number(v) || 0)) } : x
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-2 md:col-span-1 flex justify-end pb-1">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-600 disabled:opacity-40 cursor-pointer"
                      aria-label="Remove line"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible Settlement Terms, Discounts, Promotions & Attachments */}
          <div className="border-t border-[var(--atr-divider)] pt-4 space-y-3">
            <button
              type="button"
              data-sq="ctl"
              data-sq-border="none"
              data-testid="unified-invoice-terms-toggle"
              aria-expanded={showCommercialTerms}
              onClick={() => setShowCommercialTerms((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 p-3 bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-text)] shrink-0" />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)]">
                    {isAr
                      ? 'شروط التسوية، التخفيضات والمرفقات'
                      : isEn
                        ? 'Settlement Terms, Discounts, Promos & Files'
                        : 'Règlement, Remises, Promos & Pièces jointes'}
                  </span>
                  {!showCommercialTerms && (
                    <span className="t-cap text-[var(--text-2)] truncate tabular-nums">
                      {formatDisclosureSummary(
                        [
                          { label: paymentMethod.replace('_', ' '), active: true },
                          { label: isEn ? 'Disc' : 'Remise', value: generalDiscountPercent > 0 ? `${generalDiscountPercent}%` : undefined },
                          { label: isEn ? 'Ret' : 'Retenue', value: guaranteeRetentionPercent > 0 ? `${guaranteeRetentionPercent}%` : undefined },
                          { label: isEn ? 'Notes' : 'Objet', value: notesTop || undefined },
                        ],
                        isAr ? 'الإعدادات القياسية' : isEn ? 'Standard billing terms' : 'Conditions standard'
                      )}
                    </span>
                  )}
                </div>
              </div>
              {showCommercialTerms ? (
                <ChevronUp size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
              ) : (
                <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
              )}
            </button>

            {showCommercialTerms && (
              <div className="space-y-4 pt-1 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <LabelSelect
                    label={isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement'}
                    value={paymentMethod}
                    onChange={(v) => setPaymentMethod(v as UnifiedPaymentMethod)}
                    options={[
                      { value: 'bank_transfer', label: isAr ? 'تحويل بنكي' : 'Virement bancaire' },
                      { value: 'cash', label: isAr ? 'نقداً (طابع 1%)' : 'Espèces (Timbre)' },
                      { value: 'ccp', label: 'CCP / Mandat' },
                      { value: 'cheque', label: isAr ? 'شيك بنكي' : 'Chèque bancaire' },
                      { value: 'traite', label: isAr ? 'كمبيالة (Traite)' : 'Traite / Effet' },
                      { value: 'cib', label: 'CIB / Edahabia' },
                      { value: 'baridimob', label: 'BaridiMob' },
                    ]}
                  />
                  <LabelSelect
                    label={isAr ? 'أساس الطابع الجبائي' : isEn ? 'Fiscal Stamp Basis' : 'Régime Timbre Fiscal'}
                    value={timbreBasis}
                    onChange={(v) => setTimbreBasis(v as TimbreCalculationBasis)}
                    options={[
                      { value: 'commercial_cash', label: '1% Espèces (Commercial)' },
                      { value: 'art_317', label: 'Barème Art. 317 (Quittances)' },
                      { value: 'exempt', label: isAr ? 'معفى' : isEn ? 'Exempt' : 'Exonéré' },
                    ]}
                  />
                  <LabelInput
                    label={isAr ? 'تخفيض عام %' : isEn ? 'Global Disc. %' : 'Remise Globale %'}
                    type="number"
                    value={String(generalDiscountPercent)}
                    onChange={(v) => setGeneralDiscountPercent(Math.max(0, Math.min(100, Number(v) || 0)))}
                  />
                  <LabelInput
                    label={isAr ? 'اقتطاع الضمان %' : isEn ? 'Retention %' : 'Retenue Garantie %'}
                    type="number"
                    value={String(guaranteeRetentionPercent)}
                    onChange={(v) => setGuaranteeRetentionPercent(Math.max(0, Math.min(100, Number(v) || 0)))}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <LabelInput
                    label={isAr ? 'ملاحظات / الموضوع' : isEn ? 'Subject / Notes' : 'Objet / Notes'}
                    value={notesTop}
                    onChange={setNotesTop}
                  />
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--panel)]">
                    <span className="t-small font-medium">
                      {isAr ? 'إدراج الختم والتوقيع عند الطباعة' : isEn ? 'Include stamp & signature' : 'Inclure cachet & signature'}
                    </span>
                    <LiveSwitch checked={includeStampSignature} onCheckedChange={setIncludeStampSignature} />
                  </div>
                </div>

                {!editingDraft && docType !== 'avoir' && (
                  <div className="space-y-2">
                    <CheckoutPromotionsWidget
                      branchId={currentBranch?.id}
                      partyId={prefill?.partyId}
                      customerName={partyName}
                      subtotalHtDzd={rawHtAfterManualDzd}
                      tvaRate={promoTvaRate}
                      itemIds={promoItemIds}
                      manualCode={promoCode}
                      onManualCodeChange={setPromoCode}
                      evaluation={promoEval}
                      compact
                    />
                    <CheckoutRewardsWidget
                      partyId={prefill?.partyId}
                      phone={prefill?.partyPhone}
                      grossPayableDzd={Math.max(0, centimesToDzd(totals.netToPayCentimes))}
                      value={rewardsDraft}
                      onChange={setRewardsDraft}
                      compact
                    />
                  </div>
                )}

                <EntityAttachmentsPod
                  entityType="unified_document"
                  entityId={editingDraft?.id || prefill?.sourceEntityId}
                  entityLabel={editingDraft?.docNumber || editingDraft?.draftNumber || previewDocNumber}
                  compact
                />
              </div>
            )}
          </div>
        </div>

        {/* Pinned Totals Focal Strip */}
        <div className="shrink-0 px-6 py-3 bg-[var(--pod)] border-t border-[var(--atr-divider)] grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums t-cap">
          <div>
            <div className="text-[var(--muted)]">Total HT</div>
            <div className="t-label font-semibold">{formatMoney(centimesToDzd(totals.totalHtFinalCentimes))}</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">TVA</div>
            <div className="t-label font-semibold">{formatMoney(centimesToDzd(totals.totalTvaCentimes))}</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">Timbre</div>
            <div className="t-label font-semibold">{formatMoney(centimesToDzd(totals.timbreFiscalCentimes))}</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">Total TTC</div>
            <div className="t-label font-semibold">{formatMoney(centimesToDzd(totals.totalTtcCentimes))}</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">{isAr ? 'الصافي للدفع' : isEn ? 'Net Payable' : 'Net à Payer'}</div>
            <div className="t-label font-semibold text-[var(--brand-text)]">
              {formatMoney(
                Math.max(
                  0,
                  centimesToDzd(totals.netToPayCentimes) -
                    (!editingDraft && docType !== 'avoir' ? rewardsDraft.totalDiscountDzd : 0)
                )
              )}
            </div>
            {!editingDraft && docType !== 'avoir' && rewardsDraft.totalDiscountDzd > 0 && (
              <div className="text-[11px] font-medium text-[var(--brand-text)]">
                -{formatMoney(Math.min(centimesToDzd(totals.netToPayCentimes), rewardsDraft.totalDiscountDzd))}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer CTA Bar */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] shrink-0">
          <AtriumButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </AtriumButton>
          <AtriumButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={!partyName.trim()}
            onClick={() => handleSave(false)}
          >
            {isAr ? 'حفظ كمسودة' : isEn ? 'Save Draft' : 'Enregistrer Brouillon'}
          </AtriumButton>
          {!editingDraft && (
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
              disabled={!partyName.trim()}
              onClick={() => handleSave(true)}
            >
              {isAr ? 'إصدار وترقيم رسمي' : isEn ? 'Issue & Number' : 'Émettre & Numéroter'}
            </AtriumButton>
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
