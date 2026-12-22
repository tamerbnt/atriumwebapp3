import React, { useState, useEffect } from 'react';
import { X, Receipt, Printer, Stamp, Download, FileCode2, Share2, ChevronDown } from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { RealEstateLease, RentalQuittanceRecord } from '../../../types';
import { allocatePartialRentPayment, formatRealEstateSequentialCode } from '../../../utils/realEstateDepth';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { KineticModalShell } from '../../ui/kinetic';
import { printActivePrintModal } from '../../../utils/printEngine';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import {
  useBusinessNumberingSeries,
  useResolvedPrintTemplate,
  useTaxRegimeContext,
} from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { useAtriumActions } from '../../../services/store';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import { dzdToCentimes } from '../../../utils/money';

interface QuittanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (quittance: RentalQuittanceRecord) => void;
  leases: RealEstateLease[];
  selectedLease?: RealEstateLease | null;
  existingQuittances?: RentalQuittanceRecord[];
}

export const QuittanceModal: React.FC<QuittanceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  leases,
  selectedLease,
  existingQuittances = [],
}) => {
  const activeLeases = leases.filter((l) => l.status === 'Active');
  const [leaseId, setLeaseId] = useState(selectedLease?.id || activeLeases[0]?.id || '');
  const activeLease = leases.find((l) => l.id === leaseId) || selectedLease || activeLeases[0];

  const currentDate = new Date();
  const [periodMonth, setPeriodMonth] = useState(currentDate.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(currentDate.getFullYear());

  const [rentAmountDzd, setRentAmountDzd] = useState<number>(activeLease?.monthlyRentDzd || 100000);
  const [chargesDzd, setChargesDzd] = useState<number>(5000);
  const [paidOverrideDzd, setPaidOverrideDzd] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Cheque' | 'Virement' | 'BaridiMob'>('Cash');
  const [notes, setNotes] = useState('');
  const [signedToken, setSignedToken] = useState<string>('');
  const [shareOpen, setShareOpen] = useState(false);
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );

  const {
    account,
    currentBranch,
    currentBusiness,
    currentUser,
    language,
    businessConfig,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentUser: s.currentUser,
      language: s.language,
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const cashierStaffName = currentUser?.fullName || 'Agent Gestion';
  const {
    allocateDocumentNumber,
    reserveRewardRedemption,
    commitRewardRedemption,
    ensurePartyForEntity,
  } = useAtriumActions();
  const { previewFor } = useBusinessNumberingSeries();
  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const resolvedTemplate = useResolvedPrintTemplate('re_quittance', 'receipt');
  const quittanceBillingDay = businessConfig.categorySettings?.quittanceBillingDay ?? 5;
  const billingDateIso = `${periodYear}-${String(periodMonth).padStart(2, '0')}-${String(quittanceBillingDay).padStart(2, '0')}`;

  const previewQuittanceCode =
    previewFor('re_quittance', billingDateIso) ||
    formatRealEstateSequentialCode(
      'QTC',
      existingQuittances.map((q) => q.quittanceNumber),
      Number(periodYear) || new Date().getFullYear()
    );

  useEffect(() => {
    if (!isOpen) return;
    const nextLeaseId = selectedLease?.id || activeLeases[0]?.id || '';
    const nextLease = leases.find((l) => l.id === nextLeaseId) || selectedLease || activeLeases[0];
    const now = new Date();
    setLeaseId(nextLeaseId);
    setPeriodMonth(now.getMonth() + 1);
    setPeriodYear(now.getFullYear());
    setRentAmountDzd(nextLease?.monthlyRentDzd || 100000);
    setChargesDzd(5000);
    setPaidOverrideDzd('');
    setPaymentMethod('Cash');
    setNotes('');
    setSignedToken('');
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
  }, [isOpen, selectedLease]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const bizId = activeLease?.businessId || currentBusiness?.id || 'default';
    void signAutoIdWithServer({
      tokenType: 'inv',
      businessId: bizId,
      entityId: previewQuittanceCode,
      subjectId: activeLease?.id || 'lease',
      issuerName: currentBusiness?.name || 'ATRIUM IMMOBILIER',
    }).then((res) => {
      if (!cancelled && res.ok && res.token) {
        setSignedToken(res.token);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeLease?.id, activeLease?.businessId, currentBusiness?.id, currentBusiness?.name, previewQuittanceCode]);

  const handleLeaseChange = (newLeaseId: string) => {
    setLeaseId(newLeaseId);
    const chosen = leases.find((l) => l.id === newLeaseId);
    if (chosen) {
      setRentAmountDzd(chosen.monthlyRentDzd);
      setPaidOverrideDzd('');
    }
  };

  const configuredMgmtFee = businessConfig.categorySettings?.defaultAgencyManagementFeePercent ?? 7.0;
  const configuredTvaRate = taxContext.isZeroTva ? 0 : (businessConfig.defaultTvaRate ?? 19);
  const applyTimbre = businessConfig.applyTimbreFiscal !== false;

  const amountDueDzd = Math.max(0, Number(rentAmountDzd) + Number(chargesDzd));
  const rewardDiscountDzd = Math.min(amountDueDzd, Math.max(0, Math.round(rewardsDraft.totalDiscountDzd || 0)));
  const netAmountDueAfterRewardsDzd = Math.max(0, amountDueDzd - rewardDiscountDzd);
  const requestedPaymentDzd =
    paidOverrideDzd.trim() !== ''
      ? Math.max(0, Number(paidOverrideDzd) || 0)
      : netAmountDueAfterRewardsDzd;

  const partialCalc = allocatePartialRentPayment({
    amountDueDzd: netAmountDueAfterRewardsDzd,
    previouslyPaidDzd: 0,
    previousSeq: 0,
    paymentAmountDzd: requestedPaymentDzd,
    paymentMethod,
    applyTimbre,
  });

  const managementRate = activeLease?.agencyManagementRatePercent || configuredMgmtFee;
  const appliedBaseForFees = partialCalc.ok ? partialCalc.appliedPaymentDzd : amountDueDzd;
  const agencyCommissionFeeDzd = Math.round(appliedBaseForFees * (managementRate / 100));
  const agencyCommissionTvaDzd = Math.round(agencyCommissionFeeDzd * (configuredTvaRate / 100));
  const netDisbursedToOwnerDzd = Math.max(0, appliedBaseForFees - (agencyCommissionFeeDzd + agencyCommissionTvaDzd));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const activeAccountId = (activeLease?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (activeLease?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    if (!partialCalc.ok) {
      showToast({
        type: 'error',
        title: isAr ? 'مبلغ غير صالح' : isEn ? 'Invalid Payment Amount' : 'Montant Encaissé Invalide',
        message: isAr ? 'أدخل مبلغاً موجباً أقل أو يساوي المستحق.' : isEn ? 'Enter a positive payment amount.' : 'Veuillez saisir un montant encaissé positif.',
      });
      return;
    }

    const quittanceNumber = allocateDocumentNumber(
      're_quittance',
      billingDateIso,
      'QTC'
    )?.formattedNumber || formatRealEstateSequentialCode(
      'QTC',
      existingQuittances.map((q) => q.quittanceNumber),
      Number(periodYear) || new Date().getFullYear()
    );
    const nowIso = new Date().toISOString();

    const quittanceId = `qtc_${Date.now()}`;
    if (rewardDiscountDzd > 0 || rewardsDraft.voucherId) {
      let targetPartyId = rewardsDraft.resolvedPartyId || activeLease?.crmPartyId;
      if (!targetPartyId) {
        targetPartyId = ensurePartyForEntity({
          sourceVertical: 'real_estate',
          entityType: 're_client',
          entityId: activeLease?.id || quittanceId,
          displayName: activeLease?.tenantName || 'Locataire',
          phone: activeLease?.tenantPhone,
        }).party.id;
      }
      const res = reserveRewardRedemption({
        partyId: targetPartyId,
        sourceDocType: 're_quittance',
        sourceDocId: quittanceId,
        avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
        creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
        points: rewardsDraft.pointsSpent,
        voucherId: rewardsDraft.voucherId,
      });
      if (!res.ok) {
        showToast({
          type: 'warning',
          title: isAr ? 'تعذر تطبيق المكافأة' : isEn ? 'Reward deduction declined' : 'Déduction fidélité refusée',
          message: res.errorMessage,
        });
        return;
      }
      commitRewardRedemption(res.redemption.id);
    }

    const newQuittance: RentalQuittanceRecord = {
      id: quittanceId,
      accountId: activeAccountId,
      businessId: activeLease?.businessId || currentBusiness?.id || '',
      branchId: activeBranchId,
      staffId: activeLease?.staffId || currentUser?.id || '',
      quittanceNumber,
      leaseId: activeLease?.id || '',
      propertyId: activeLease?.propertyId,
      propertyTitle: activeLease?.propertyTitle || 'Appartement en Gestion',
      tenantName: activeLease?.tenantName || 'Locataire',
      ownerName: activeLease?.ownerName || 'Propriétaire Bailleur',
      periodMonth: Number(periodMonth),
      periodYear: Number(periodYear),
      rentAmountDzd: Number(rentAmountDzd),
      chargesDzd: Number(chargesDzd),
      amountDueDzd,
      paidAmountDzd: partialCalc.totalPaidDzd,
      remainingDueDzd: partialCalc.remainingDueDzd,
      isPartial: partialCalc.isPartial,
      paymentStatus: partialCalc.paymentStatus,
      partialPaymentSeq: partialCalc.partialPaymentSeq,
      paymentMethod,
      timbreFiscalDzd: partialCalc.timbreFiscalDzd,
      totalCollectedDzd: partialCalc.totalCollectedWithTimbreDzd,
      agencyCommissionFeeDzd,
      agencyCommissionTvaDzd,
      netDisbursedToOwnerDzd,
      isDisbursedToOwner: false,
      paymentDate: nowIso.split('T')[0],
      cashierStaffName,
      notes: [
        rewardDiscountDzd > 0 ? `[FIDÉLITÉ: -${formatMoney(rewardDiscountDzd, businessCurrency)}]` : '',
        notes.trim(),
      ].filter(Boolean).join(' '),
      createdAt: nowIso,
    };

    onSave(newQuittance);
    onClose();
  };

  const monthNames = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
  ];

  const quittanceToken =
    signedToken || `ATRIUM:INV:QTC:${activeLease?.id || 'lease'}:${previewQuittanceCode}`;
  const quittanceVerifyUrl = buildVerificationUrl(quittanceToken);

  const buildQuittanceCardParams = () => ({
    title: `Quittance ${previewQuittanceCode}`,
    subtitle: currentBusiness?.name || 'ATRIUM IMMOBILIER',
    badgeText: formatMoney(partialCalc.totalCollectedWithTimbreDzd, businessCurrency),
    metaLines: [
      `Bien: ${activeLease?.propertyTitle || 'Appartement en Gestion'}`,
      `Locataire: ${activeLease?.tenantName || 'Locataire'} · Période: ${monthNames[Math.max(0, periodMonth - 1)] || periodMonth} ${periodYear}`,
      `Mode: ${paymentMethod} · Timbre: ${formatMoney(partialCalc.timbreFiscalDzd, businessCurrency)}`,
      `Net Bailleur: ${formatMoney(netDisbursedToOwnerDzd, businessCurrency)}`,
    ],
    qrValue: quittanceVerifyUrl,
    barcodeValue: previewQuittanceCode,
    barcodeFormat: 'code128' as const,
    footerText: quittanceVerifyUrl,
  });

  return (
    <>
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-2xl"
      scrimClassName="bg-black/60"
      ariaLabel="Encaissement & Quittance de Loyer"
    >
      <div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full max-h-[92dvh] overflow-hidden print:max-h-none print:overflow-visible bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col text-[var(--ink)]">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--atr-divider)] shrink-0 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0">
              <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="t-dialog font-semibold truncate">{isAr ? 'تحصيل وإصدار وصل الإيجار' : isEn ? 'Rent Collection & Receipt' : 'Encaissement & Quittance de Loyer'}</h2>
              <p className="t-cap text-[var(--muted)] tabular-nums truncate">
                {previewQuittanceCode} · {isAr ? `الاستحقاق يوم ${quittanceBillingDay} من الشهر` : isEn ? `Rent due day ${quittanceBillingDay}` : `Appel de loyer le ${quittanceBillingDay} du mois`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            data-sq="ctl-sm"
            data-sq-border="none"
            className="p-2 rounded-full text-[var(--atr-ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form id="quittance-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 print:p-0 print:overflow-visible">
          <div className="print:hidden space-y-5">
          <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
          <LabelSelect
            label="Bail Locatif Concerné"
            value={leaseId}
            onChange={handleLeaseChange}
            options={activeLeases.map((l) => ({
              value: l.id,
              label: `${l.propertyTitle} — Locataire: ${l.tenantName} (${formatMoney(l.monthlyRentDzd, businessCurrency)})`,
            }))}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <LabelSelect
              label="Mois de Facturation"
              value={periodMonth.toString()}
              onChange={(val) => setPeriodMonth(Number(val))}
              options={monthNames.map((m, idx) => ({
                value: (idx + 1).toString(),
                label: m,
              }))}
            />

            <LabelInput
              type="number"
              label="Année"
              value={periodYear}
              onChange={(v) => setPeriodYear(Number(v))}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <LabelInput
              type="number"
              label={`Loyer Principal (${businessCurrency})`}
              value={rentAmountDzd}
              onChange={(v) => setRentAmountDzd(Number(v))}
              required
            />

            <LabelInput
              type="number"
              label={`Charges (${businessCurrency})`}
              value={chargesDzd}
              onChange={(v) => setChargesDzd(Number(v))}
            />

            <LabelInput
              type="number"
              label={isAr ? 'المدفوع حالياً (جزئي اختياري)' : isEn ? 'Paid Now (Optional Partial)' : 'Montant Payé (Partiel optionnel)'}
              value={paidOverrideDzd}
              onChange={setPaidOverrideDzd}
              placeholder={String(amountDueDzd)}
            />

            <LabelSelect
              label="Mode de Règlement"
              value={paymentMethod}
              onChange={(val) => setPaymentMethod(val as 'Cash' | 'Cheque' | 'Virement' | 'BaridiMob')}
              options={[
                { value: 'Cash', label: 'Espèces (Timbre Art. 317)' },
                { value: 'BaridiMob', label: 'BaridiMob (Exonéré)' },
                { value: 'Cheque', label: 'Chèque (Exonéré)' },
                { value: 'Virement', label: 'Virement (Exonéré)' },
              ]}
            />
          </div>
          </div>

          <div className="hidden print:block border-b-2 border-neutral-900 pb-3 mb-3 space-y-1 text-neutral-900">
            <div className="flex justify-between items-baseline gap-4">
              <h1 className="text-lg font-bold">{isAr ? 'وصل إيجار' : isEn ? 'Rent Receipt' : 'Quittance de Loyer'}</h1>
              <span className="text-xs font-mono font-semibold">{previewQuittanceCode}</span>
            </div>
            <p className="text-xs"><strong>{isAr ? 'العقار:' : 'Bien :'}</strong> {activeLease?.propertyTitle || '—'}</p>
            <p className="text-xs"><strong>{isAr ? 'المستأجر:' : 'Locataire :'}</strong> {activeLease?.tenantName || '—'}</p>
            <p className="text-xs"><strong>{isAr ? 'الفترة:' : 'Période :'}</strong> {monthNames[Math.max(0, periodMonth - 1)] || periodMonth} {periodYear} · <strong>{isAr ? 'طريقة الدفع:' : 'Règlement :'}</strong> {paymentMethod}</p>
            <p className="text-xs"><strong>{isAr ? 'الإيجار:' : 'Loyer :'}</strong> {formatMoney(rentAmountDzd, businessCurrency)} · <strong>{isAr ? 'المصاريف:' : 'Charges :'}</strong> {formatMoney(chargesDzd, businessCurrency)}</p>
          </div>

          <div className="print:hidden">
            <CheckoutRewardsWidget
              partyId={activeLease?.crmPartyId}
              phone={activeLease?.tenantPhone}
              grossPayableDzd={amountDueDzd}
              value={rewardsDraft}
              onChange={setRewardsDraft}
              compact
            />
          </div>

          <div
            data-sq="card"
            data-sq-border="none"
            className="printable-document p-4 bg-[var(--pod)] space-y-3 border-t-4"
            style={{ borderTopColor: resolvedTemplate.accentColor }}
          >
            <div className="flex items-center justify-between t-small font-semibold text-[var(--atr-ink-2)]">
              <span>Décompte Légal de la Quittance · {previewQuittanceCode}</span>
              <span className="flex items-center gap-1" style={{ color: resolvedTemplate.accentColor }}>
                <Stamp size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>Code du Timbre Art. 317</span>
              </span>
            </div>

            <div className="space-y-2 t-cap">
              <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                <span>Loyer Principal + Charges (Appelé)</span>
                <span className="tabular-nums font-semibold">{formatMoney(amountDueDzd, businessCurrency)}</span>
              </div>

              {rewardDiscountDzd > 0 && (
                <div className="flex justify-between py-1 border-b border-[var(--atr-divider)] text-emerald-700 dark:text-emerald-300 font-semibold">
                  <span>{isAr ? 'خصم رصيد / نقاط الولاء' : isEn ? 'Loyalty / Credit Deduction' : 'Déduction Fidélité / Avoir'}</span>
                  <span className="tabular-nums">-{formatMoney(rewardDiscountDzd, businessCurrency)}</span>
                </div>
              )}

              {partialCalc.isPartial && (
                <div className="flex justify-between py-1 border-b border-[var(--atr-divider)] text-amber-700 dark:text-amber-300 font-semibold">
                  <span>Reste à payer (Paiement Partiel #1)</span>
                  <span className="tabular-nums">{formatMoney(partialCalc.remainingDueDzd, businessCurrency)}</span>
                </div>
              )}

              <div className="flex justify-between py-1 border-b border-[var(--atr-divider)]">
                <span>Droit de Timbre Fiscal ({paymentMethod === 'Cash' ? 'sur portion espèces' : 'Exonéré'})</span>
                <span className="tabular-nums font-semibold text-[var(--brand-text)]">
                  {partialCalc.timbreFiscalDzd > 0 ? `+ ${formatMoney(partialCalc.timbreFiscalDzd, businessCurrency)}` : `${formatMoney(0, businessCurrency)} (Exonéré)`}
                </span>
              </div>

              <div className="flex justify-between py-2 t-label font-semibold text-[var(--ink)]">
                <span>Total Net Encaissé du Locataire</span>
                <span className="tabular-nums t-body text-[var(--brand-text)]">
                  {formatMoney(partialCalc.totalCollectedWithTimbreDzd, businessCurrency)}
                </span>
              </div>
            </div>

            <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--card)] t-cap text-[var(--atr-ink-2)] flex items-center justify-between flex-wrap gap-2">
              <span>Commission Agence ({managementRate}% + TVA {configuredTvaRate}%): <strong className="text-[var(--ink)]">{formatMoney(agencyCommissionFeeDzd + agencyCommissionTvaDzd, businessCurrency)}</strong></span>
              <span>Reversé au Propriétaire: <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">{formatMoney(netDisbursedToOwnerDzd, businessCurrency)}</strong></span>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--atr-divider)]">
              <div className="min-w-0 flex-1 bg-white p-2 rounded-lg border border-black/10">
                <StandardBarcodeSvg
                  value={previewQuittanceCode}
                  format="code128"
                  height={28}
                  className="w-full h-7"
                />
              </div>
              {resolvedTemplate.showQr !== false && (
                <div className="p-1 rounded-lg bg-white border border-black/10 shrink-0">
                  <IsoQrSvg
                    value={quittanceVerifyUrl}
                    sizePx={56}
                    className="w-14 h-14"
                  />
                </div>
              )}
            </div>
            {resolvedTemplate.footerNote && (
              <p className="text-[11px] text-[var(--muted)] pt-1 text-center">
                {resolvedTemplate.footerNote}
              </p>
            )}
          </div>

          <div className="print:hidden pt-3 border-t border-[var(--atr-divider)]">
            <button
              type="button"
              aria-expanded={showExtraDetails}
              onClick={() => setShowExtraDetails((p) => !p)}
              className="w-full flex items-center justify-between gap-2 text-start py-1 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors">
                  {isAr ? 'المرفقات والملاحظات' : isEn ? 'Attachments & Payment Notes' : 'Justificatifs & Notes de Paiement'}
                </div>
                {!showExtraDetails && (
                  <div className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary([notes.trim() ? 'Note' : '', activeLease?.id ? 'Bail lié' : ''])}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showExtraDetails ? 'rotate-180' : ''}`}
              />
            </button>

            {showExtraDetails && (
              <div className="pt-3 space-y-4">
                <EntityAttachmentsPod
                  entityType="re_lease"
                  entityId={activeLease?.id}
                  entityLabel={activeLease?.propertyTitle || previewQuittanceCode}
                  compact
                />
                <LabelInput
                  label="Notes de Paiement & Référence Reçu"
                  value={notes}
                  onChange={setNotes}
                  placeholder="Ex: Paiement reçu en agence le 02 du mois, aucun arriéré restant..."
                />
              </div>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--panel)] shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => void renderCardOrLabelPngBlob(buildQuittanceCardParams()).then((b) => downloadBlobFile(b, `${previewQuittanceCode.toLowerCase()}.png`))}
            >
              PNG
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => downloadBlobFile(new Blob([exportCompositeCardSvgMarkup(buildQuittanceCardParams())], { type: 'image/svg+xml;charset=utf-8' }), `${previewQuittanceCode.toLowerCase()}.svg`)}
            >
              SVG
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setShareOpen(true)}
            >
              {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() =>
                printActivePrintModal({
                  title: `Quittance ${previewQuittanceCode}`,
                  format: 'a4',
                  language: language as 'fr' | 'en' | 'ar',
                  direction: isAr ? 'rtl' : 'ltr',
                })
              }
            >
              {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
            </AtriumButton>
          </div>
          <div className="flex items-center gap-2">
            <AtriumButton variant="ghost" size="sm" onClick={onClose} type="button">
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </AtriumButton>
            <AtriumButton variant="primary" size="sm" icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />} type="submit" form="quittance-form">
              {partialCalc.isPartial ? 'Encaisser Paiement Partiel' : 'Encaisser & Émettre Quittance'}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
    <ShareArtifactModal
      isOpen={shareOpen}
      onClose={() => setShareOpen(false)}
      language={language}
      title={`Quittance ${previewQuittanceCode} · ${activeLease?.tenantName || 'Locataire'}`}
      subtitle={`${activeLease?.propertyTitle || ''} · ${monthNames[Math.max(0, periodMonth - 1)] || periodMonth} ${periodYear}`}
      shareText={`Atrium Immobilier — Quittance de Loyer ${previewQuittanceCode}\nBien: ${activeLease?.propertyTitle || ''}\nLocataire: ${activeLease?.tenantName || ''}\nMontant encaissé: ${formatMoney(partialCalc.totalCollectedWithTimbreDzd, businessCurrency)} (${paymentMethod})`}
      verifyUrl={quittanceVerifyUrl}
      qrValue={quittanceVerifyUrl}
      pngBlobFactory={() => renderCardOrLabelPngBlob(buildQuittanceCardParams())}
      svgMarkup={exportCompositeCardSvgMarkup(buildQuittanceCardParams())}
      filenameBase={previewQuittanceCode.toLowerCase()}
      recipientPhone={activeLease?.tenantPhone}
    />
    </>
  );
};
