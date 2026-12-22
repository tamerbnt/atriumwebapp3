import React, { useEffect, useState } from 'react';
import { X, Printer, AlertTriangle, Download, FileCode2, Share2 } from 'lucide-react';
import { FiscalProfile, StaffPayrollSlipRecord } from '../../../types/index';
import { AtriumButton } from '../../ui/AtriumButton';
import { numberToAlgerianWords } from '../../../utils/algerianPayroll';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic/KineticModalShell';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { IsoQrSvg, StandardBarcodeSvg } from '../autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import { useResolvedPrintTemplate } from '../../../hooks/useOrganizationGovernance';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import { printActivePrintModal } from '../../../utils/printEngine';

interface PayslipPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  slip: StaffPayrollSlipRecord | null;
  businessName?: string;
  fiscalProfile?: FiscalProfile;
  businessAddress?: string;
  language: string;
}

export const PayslipPrintModal: React.FC<PayslipPrintModalProps> = ({
  isOpen,
  onClose,
  slip: rawSlip,
  businessName,
  fiscalProfile,
  businessAddress,
  language,
}) => {
  const slip = useRetainedModalValue(isOpen ? rawSlip : null);
  const { storeBusinessId, storeBusinessCategory, storeBusinessName, storeAddress, storeFiscalProfile } = useAtriumSelector(
    (s) => {
      const biz = selectCurrentBusinessFromState(s);
      const branch = selectCurrentBranchFromState(s);
      const cfg = selectCurrentBusinessConfigFromState(s);
      return {
        storeBusinessId: biz?.id || 'default',
        storeBusinessCategory: biz?.category || 'membership_session',
        storeBusinessName: biz?.name || '',
        storeAddress: branch?.address || biz?.address || '',
        storeFiscalProfile: cfg?.fiscalProfile,
      };
    },
    shallowEqualObjects
  );

  const resolvedBusinessName = businessName || storeBusinessName || '—';
  const resolvedProfile = fiscalProfile || storeFiscalProfile;
  const resolvedAddress = businessAddress || storeAddress || '—';
  const nifValue = resolvedProfile?.nif || '—';
  const rcValue = resolvedProfile?.rc || '—';
  const resolvedTemplate = useResolvedPrintTemplate('payslip', 'payslip');
  const accentColor = resolvedTemplate.accentColor || '#1B1917';
  const legalIdLine = formatLegalIdsSummaryLines(
    resolvedProfile,
    resolvedTemplate.visibleLegalIds,
    storeBusinessCategory,
    (language === 'ar' || language === 'en' || language === 'fr' ? language : 'fr')
  )
    .map((l) => `${l.label} : ${l.value}`)
    .join(' · ');

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [signedSlipToken, setSignedSlipToken] = useState<string>('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || !slip) return;
    let active = true;
    void signAutoIdWithServer({
      tokenType: 'staff',
      businessId: storeBusinessId,
      entityId: slip.receiptNumber || slip.id,
      subjectId: slip.staffId,
      issuerName: resolvedBusinessName,
    }).then((res) => {
      if (active && res.ok && res.token) {
        setSignedSlipToken(res.token);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, slip, resolvedBusinessName]);

  const handlePrint = () => {
    printActivePrintModal({
      title: `${slip?.receiptNumber || 'Payslip'} - ${slip?.staffFullName || ''}`.trim(),
      format: 'a4',
      language: (language === 'ar' || language === 'en' ? language : 'fr'),
      direction: isAr ? 'rtl' : 'ltr',
      accentColor,
      targetSelector: '#payslip-document',
    });
  };

  const slipVerifyUrl = slip
    ? buildVerificationUrl(
        signedSlipToken || `ATRIUM:STF:${slip.receiptNumber || slip.id}:${slip.staffId}`
      )
    : '';

  const buildSlipCardParams = () => ({
    title: slip?.staffFullName || 'Payslip',
    subtitle: `${resolvedBusinessName} · ${slip?.periodLabel || ''}`,
    badgeText: slip?.receiptNumber || 'PAYSLIP',
    metaLines: [
      `Matricule: ${slip?.matricule || '—'}`,
      `Net à Payer: ${(slip?.netAPayer || 0).toLocaleString()} DZD`,
      `Mode: ${paymentMethodLabel}`,
      `Date: ${slip?.paidDate || new Date().toISOString().slice(0, 10)}`,
    ],
    qrValue: slipVerifyUrl,
    barcodeValue: slip?.receiptNumber || slip?.id || 'PAYSLIP',
    footerText: slipVerifyUrl,
  });

  const handleExportPng = async () => {
    if (!slip) return;
    const blob = await renderCardOrLabelPngBlob(buildSlipCardParams());
    downloadBlobFile(blob, `payslip-${slip.receiptNumber || slip.id}.png`);
  };

  const handleExportSvg = () => {
    if (!slip) return;
    const svg = exportCompositeCardSvgMarkup(buildSlipCardParams());
    downloadBlobFile(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `payslip-${slip.receiptNumber || slip.id}.svg`
    );
  };

  const amountInWords = slip ? numberToAlgerianWords(slip.netAPayer, language) : '';
  const isBlockedSlip = slip ? Boolean(slip.isBlocked || slip.manualCalculationRequired) : false;
  const isUnverifiedRate = slip ? slip.rateSnapshot?.verificationStatus !== 'verified' : false;
  const isLegacyBasis = slip ? slip.rateBasis !== 'versioned' : false;
  const roundingMode = slip?.roundingMode || slip?.rateSnapshot?.roundingMode || 'half_away_from_zero';
  const isRoundingUnverified = slip ? !slip.rateSnapshot?.roundingModeVerified : false;

  const cnasEmpPct =
    slip?.rateSnapshot?.cnasSalarialRate != null
      ? Number((slip.rateSnapshot.cnasSalarialRate * 100).toFixed(1))
      : 9.0;
  const cnasPatPct =
    slip?.rateSnapshot?.cnasPatronalRate != null
      ? Number((slip.rateSnapshot.cnasPatronalRate * 100).toFixed(1))
      : 26;

  const paymentMethodLabel =
    slip?.paymentMethod === 'ccp'
      ? L('CCP Postal Transfer', 'Virement CCP Poste', 'تحويل بريدي CCP')
      : slip?.paymentMethod === 'bank_transfer'
      ? L('Bank Transfer', 'Virement Bancaire', 'تحويل بنكي')
      : L('Cash (Register)', 'Espèces (Caisse)', 'نقداً (الصندوق)');

  const unverifiedLabel = L('Rates not verified', 'Barèmes non vérifiés', 'المعدلات غير موثقة');
  const legacyBasisLabel = L('Legacy basis', 'Base héritée', 'مرجع موروث');
  const roundingUnverifiedLabel = L(
    `Rounding (${roundingMode}) unverified`,
    `Arrondi (${roundingMode}) non vérifié`,
    `التقريب (${roundingMode}) غير موثق`
  );

  return (
    <KineticModalShell
      isOpen={isOpen && Boolean(rawSlip)}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[9990]"
      scrimClassName="bg-black/60"
    >
      {slip && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-print-modal="true"
          data-sq="panel"
          data-sq-border="solid"
          style={{ '--sq-stroke': 'var(--sq-stroke-pop)' } as React.CSSProperties}
          className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden print:max-h-none print:overflow-visible flex flex-col relative print:p-0 print:bg-white print:shadow-none"
        >
          {/* Sticky Header Bar (hidden on print) */}
          <div className="flex items-center justify-between px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)] print:hidden gap-2 shrink-0">
            <div className="flex items-center gap-[var(--s2,8px)] flex-wrap min-w-0">
              <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold text-[var(--brand-text)] bg-[var(--atr-hl)] tabular-nums">
                {slip.receiptNumber}
              </span>
              <span className="t-label text-[var(--muted)] truncate">
                {slip.periodLabel}
              </span>
              {isBlockedSlip && (
                <span
                  data-testid="payslip-print-blocked-badge"
                  className="inline-flex items-center gap-1 h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300"
                >
                  {L('Manual calculation required · Blocked', 'Calcul manuel requis · Bloqué', 'حساب يدوي مطلوب — موقوف')}
                </span>
              )}
              {isUnverifiedRate && (
                <span className="inline-flex items-center gap-1 h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  {unverifiedLabel}
                </span>
              )}
              {isLegacyBasis && (
                <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--muted)]">
                  {legacyBasisLabel}
                </span>
              )}
              {isRoundingUnverified && (
                <span className="inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300">
                  {roundingUnverifiedLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-[var(--modal-pad,24px)] print:p-0 print:overflow-visible">
          {/* Printable Official Algerian Payslip */}
          <div
            id="payslip-document"
            className="relative printable-document bg-white text-[#1B1917] p-[var(--s6,24px)] rounded-[var(--r-card,16px)] border border-black/[0.12] flex flex-col gap-[var(--s4,16px)] t-body print:bg-white print:text-black"
          >
            {resolvedTemplate.watermarkText && (
              <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.08]">
                <span className="text-5xl font-black uppercase tracking-[0.2em] -rotate-12 border-4 px-6 py-2 rounded-xl" style={{ color: accentColor, borderColor: accentColor }}>
                  {resolvedTemplate.watermarkText}
                </span>
              </div>
            )}
            {/* Header Block */}
            <div className="text-center pb-[var(--s4,16px)] border-b-2 flex flex-col items-center gap-[var(--s1,4px)]" style={{ borderColor: accentColor }}>
              <p className="t-small text-[#5E5852]">
                {L(
                  "People's Democratic Republic of Algeria",
                  'République Algérienne Démocratique et Populaire',
                  'الجمهورية الجزائرية الديمقراطية الشعبية'
                )}
              </p>
              <h2 className="t-dialog text-[#1B1917]">
                {resolvedBusinessName}
              </h2>
              <p className="t-cap text-[#5E5852]">
                {resolvedTemplate.showCompanyAddress !== false && <><bdi>{resolvedAddress}</bdi> · </>}
                {legalIdLine ? (
                  <bdi>{legalIdLine}</bdi>
                ) : (
                  <>
                    {L('NIF', 'NIF', 'الرقم الجبائي')} : <bdi>{nifValue}</bdi> · {L('RC', 'RC', 'السجل التجاري')} : <bdi>{rcValue}</bdi>
                  </>
                )}
              </p>
              <div className="inline-block px-[var(--s4,16px)] py-[var(--s1,4px)] text-white t-btn rounded-[var(--r-check,6px)]" style={{ backgroundColor: accentColor }}>
                {L('Payslip', 'Bulletin de Paie', 'كشف الراتب')} · {slip.periodLabel}
              </div>
              {(isUnverifiedRate || isLegacyBasis || isRoundingUnverified) && (
                <p className="t-cap text-amber-800 font-medium">
                  {[
                    isUnverifiedRate ? unverifiedLabel : '',
                    isLegacyBasis ? legacyBasisLabel : '',
                    isRoundingUnverified ? roundingUnverifiedLabel : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {isBlockedSlip && (
                <p
                  data-testid="payslip-print-blocked-banner"
                  className="t-cap text-rose-800 font-semibold bg-rose-50 border border-rose-200 px-3 py-1.5 rounded"
                >
                  {L(
                    'Manual calculation required · Automated payroll calculation blocked for this employee.',
                    'Calcul manuel requis · Calcul automatisé bloqué pour ce collaborateur.',
                    'تنبيه: هذا الموظف موقوف — حساب يدوي مطلوب قبل الاعتماد.'
                  )}
                  {slip.holdReasons && slip.holdReasons.length > 0 ? ` (${slip.holdReasons.join(', ')})` : ''}
                </p>
              )}
            </div>

            {/* Employee & Administrative Information */}
            <div data-sq="card" data-sq-border="none" className="grid grid-cols-2 gap-[var(--s4,16px)] p-[var(--s3,12px)] bg-neutral-50 border-0">
              <div className="flex flex-col gap-[var(--s1,4px)] text-start">
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Employee:', 'Collaborateur :', 'الموظف:')}</span>{' '}
                  <strong className="font-semibold text-[#1B1917] t-card">{slip.staffFullName}</strong>
                </p>
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Staff ID:', 'Matricule :', 'الرقم الوظيفي:')}</span>{' '}
                  <span className="font-semibold tabular-nums">{slip.matricule}</span>
                </p>
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Role / Position:', 'Poste / Fonction :', 'المنصب / الوظيفة:')}</span>{' '}
                  {slip.role}
                </p>
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Social Security No. (NSS):', 'N° Sécurité Sociale (NSS) :', 'رقم الضمان الاجتماعي (NSS):')}</span>{' '}
                  <span className="tabular-nums">{slip.nss || '—'}</span>
                </p>
              </div>
              <div className="flex flex-col gap-[var(--s1,4px)] text-end">
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Payment Method:', 'Mode de Règlement :', 'طريقة الدفع:')}</span>{' '}
                  <strong className="font-semibold">{paymentMethodLabel}</strong>
                </p>
                {slip.ccpNumber && (
                  <p>
                    <span className="font-semibold text-[#5E5852]">{L('CCP Account:', 'Compte CCP :', 'حساب CCP:')}</span>{' '}
                    <span className="font-semibold tabular-nums">{slip.ccpNumber} / {slip.ccpKey}</span>
                  </p>
                )}
                {slip.bankRib && (
                  <p>
                    <span className="font-semibold text-[#5E5852]">{L('Bank RIB:', 'RIB Bancaire :', 'رقم الحساب البنكي RIB:')}</span>{' '}
                    <span className="t-cap tabular-nums">{slip.bankRib}</span>
                  </p>
                )}
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Days Worked:', 'Jours travaillés :', 'أيام العمل:')}</span>{' '}
                  <span className="font-semibold tabular-nums">{slip.workedDays} / {slip.standardDays} {L('d', 'j', 'ي')}</span>
                </p>
                <p>
                  <span className="font-semibold text-[#5E5852]">{L('Issue Date:', "Date d'édition :", 'تاريخ الإصدار:')}</span>{' '}
                  <span className="tabular-nums">{slip.paidDate || new Date().toISOString().slice(0, 10)}</span>
                </p>
              </div>
            </div>

            {/* Breakdown Table */}
            <table className="w-full border-collapse border border-black/[0.15] t-cap tabular-nums">
              <thead>
                <tr className="bg-neutral-100 text-[#1B1917] text-start">
                  <th className="border border-black/[0.15] p-[var(--s2,8px)] font-semibold text-start">{L('Pay Items', 'Rubriques de Paie', 'بنود الراتب')}</th>
                  <th className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold w-24">{L('Base (DZD)', 'Base (DZD)', 'الأساس (دج)')}</th>
                  <th className="border border-black/[0.15] p-[var(--s2,8px)] text-center font-semibold w-16">{L('Rate', 'Taux', 'النسبة')}</th>
                  <th className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold w-28">{L('Earnings (DZD)', 'Gains (DZD)', 'المستحقات (دج)')}</th>
                  <th className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold w-28">{L('Deductions (DZD)', 'Retenues (DZD)', 'الاقتطاعات (دج)')}</th>
                </tr>
              </thead>
              <tbody>
                {/* Base wage */}
                <tr>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] font-medium text-start">{L('Base Salary', 'Salaire de Base', 'الراتب الأساسي')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{slip.baseSalary.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center">100 %</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold">{slip.actualBaseSalary.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                </tr>

                {/* Primes cotisables */}
                {slip.primesCotisables?.map((prime, idx) => (
                  <tr key={`prime_${idx}`}>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-start">{prime.label}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{prime.amount.toLocaleString()}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center">-</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold">{prime.amount.toLocaleString()}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                  </tr>
                ))}

                {/* Total Brut Cotisable Row */}
                <tr className="bg-neutral-50 font-semibold">
                  <td colSpan={3} className="border border-black/[0.15] p-[var(--s2,8px)] text-[#1B1917] text-start">{L('Total Contributory Gross', 'Total Salaire Brut Cotisable', 'إجمالي الأجر الخاضع للضمان')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#1B1917]">{slip.salaireBrutCotisable.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                </tr>

                {/* CNAS Salarial */}
                <tr>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-start">{L('Social Security Contribution (CNAS Employee)', 'Cotisation Sécurité Sociale (CNAS Salariale)', 'اشتراك الضمان الاجتماعي (حصة الأجير CNAS)')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{slip.salaireBrutCotisable.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center font-semibold text-red-600">{cnasEmpPct.toFixed(1)} %</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold text-red-600">{slip.cnasSalarial.toLocaleString()}</td>
                </tr>

                {/* Total Brut Imposable Row */}
                <tr className="bg-neutral-50 font-semibold">
                  <td colSpan={3} className="border border-black/[0.15] p-[var(--s2,8px)] text-[#1B1917] text-start">{L('Taxable Gross Salary', 'Salaire Brut Imposable', 'الأجر الإجمالي الخاضع للضريبة')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#1B1917]">{slip.salaireBrutImposable.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                </tr>

                {/* IRG */}
                <tr>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-start">{L('Global Income Tax (IRG - 2022 Scale)', 'Impôt sur le Revenu Global (IRG - Barème 2022)', 'الضريبة على الدخل الإجمالي (IRG - جدول 2022)')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{slip.salaireBrutImposable.toLocaleString()}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center">{L('Scale', 'Barème', 'الجدول')}</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                  <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold text-red-600">{slip.irgTax.toLocaleString()}</td>
                </tr>

                {/* Primes Non Imposables (Panier, Transport) */}
                {slip.primesNonImposables?.map((allowance, idx) => (
                  <tr key={`allowance_${idx}`}>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-start">
                      {allowance.label} ({L('Non-Contributory / Non-Taxable', 'Non Cotisable / Non Imposable', 'غير خاضعة للضمان والضريبة')})
                    </td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{allowance.amount.toLocaleString()}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center">-</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold text-emerald-700">{allowance.amount.toLocaleString()}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                  </tr>
                ))}

                {/* Acomptes déduits */}
                {slip.acomptesDeduits > 0 && (
                  <tr className="bg-amber-50">
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] font-semibold text-amber-900 text-start">{L('Salary Advances Deducted', 'Acomptes sur Salaire Déduits', 'السلفيات المخصومة من الراتب')}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end">{slip.acomptesDeduits.toLocaleString()}</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-center">-</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end text-[#6F6861]">-</td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold text-amber-900">{slip.acomptesDeduits.toLocaleString()}</td>
                  </tr>
                )}
                {(slip.advanceCarryover ?? 0) > 0 && (
                  <tr className="bg-amber-50/60">
                    <td colSpan={4} className="border border-black/[0.15] p-[var(--s2,8px)] text-amber-900 text-start">
                      {L('Advance balance carried over to next payroll', "Solde d'acompte reporté sur paie suivante", 'رصيد السلفة المرحّل للشهر القادم')}
                    </td>
                    <td className="border border-black/[0.15] p-[var(--s2,8px)] text-end font-semibold text-amber-900">
                      {(slip.advanceCarryover ?? 0).toLocaleString()} {L('DZD', 'DZD', 'دج')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Employer Contributions (Quote-part patronale) */}
            <div data-sq="card" data-sq-border="none" className="p-[var(--s3,12px)] bg-neutral-50 border-0 t-cap text-[#5E5852] flex justify-between items-center tabular-nums gap-3 flex-wrap">
              <span>
                <strong className="font-semibold text-[#1B1917]">
                  {L(
                    `Employer Social Security Share (${cnasPatPct}%):`,
                    `Quote-part patronale Sécurité Sociale (${cnasPatPct} %) :`,
                    `حصة رب العمل في الضمان الاجتماعي (${cnasPatPct}%):`
                  )}
                </strong>{' '}
                {slip.cnasPatronal.toLocaleString()} {L('DZD', 'DZD', 'دج')}
              </span>
              <span>
                <strong className="font-semibold text-[#1B1917]">
                  {L('Total Employer Cost:', "Coût global du poste pour l'employeur :", 'التكلفة الإجمالية للمنصب على رب العمل:')}
                </strong>{' '}
                <span className="font-semibold text-[#1B1917]">
                  {(slip.salaireBrutCotisable + slip.cnasPatronal + (slip.primesNonImposables?.reduce((s, p) => s + p.amount, 0) || 0)).toLocaleString()} {L('DZD', 'DZD', 'دج')}
                </span>
              </span>
            </div>

            {/* Net to Pay Box */}
            <div data-sq="card" data-sq-border="none" data-surface="dark" className="flex items-center justify-between p-[var(--s4,16px)] bg-black text-white tabular-nums gap-4 flex-wrap">
              <div className="flex flex-col gap-[var(--title-cap-gap,2px)] text-start">
                <p className="t-small text-[var(--text-dark-2,#A99E92)]">{L('Net to Pay (DZD)', 'Net à Payer (DZD)', 'الصافي للدفع (دج)')}</p>
                <p className="t-dialog text-white flex items-baseline gap-[var(--num-unit-gap,6px)]">
                  <span>{slip.netAPayer.toLocaleString()}</span>
                  <span className="t-small font-normal text-white/75">{L('Algerian Dinars', 'Dinars Algériens', 'دينار جزائري')}</span>
                </p>
              </div>
              <div className="text-end max-w-sm flex flex-col gap-[var(--title-cap-gap,2px)]">
                <p className="t-small text-[var(--text-dark-2,#A99E92)]">{L('Amount in Words:', 'Arrêté en toutes lettres :', 'مبلغ بالأحرف:')}</p>
                <p className="t-body italic text-white/90">
                  « {amountInWords} »
                </p>
              </div>
            </div>

            {/* Signatures + Cryptographic Auto-ID Verification Stamp */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-4 pt-[var(--s4,16px)] border-t border-black/[0.12] t-cap items-end">
              <div className="h-20 flex flex-col justify-between text-start">
                <span className="font-semibold text-[#1B1917]">{L('Employer Stamp & Signature:', "Cachet & Signature de l'Employeur :", 'ختم وتوقيع رب العمل:')}</span>
                <span className="italic text-[#5E5852]">{L('[Electronically validated by Management]', '[Document validé électroniquement par la Direction]', '[وثيقة مصادق عليها إلكترونياً من الإدارة]')}</span>
              </div>
              <div className="h-20 flex flex-col justify-between text-end">
                <span className="font-semibold text-[#1B1917]">{L('Employee Signature:', 'Signature du Salarié :', 'توقيع الأجير:')}</span>
                <span className="italic text-[#5E5852]">{L('For receipt and acceptance', 'Pour acquit et acceptation', 'للاستلام والموافقة')}</span>
              </div>
              {resolvedTemplate.showQr !== false && (
                <div className="flex flex-col items-center gap-1 p-1.5 border border-black/15 rounded-lg bg-white shrink-0">
                  <IsoQrSvg value={slipVerifyUrl} className="w-16 h-16" />
                  <span className="text-[9px] font-mono text-[#5E5852]">{slip.receiptNumber}</span>
                </div>
              )}
            </div>
            <div className="pt-2 border-t border-black/[0.08]">
              <StandardBarcodeSvg value={slip.receiptNumber || slip.id} format="code128" height={28} />
            </div>
            {resolvedTemplate.footerNote && (
              <p className="text-center text-xs text-[#5E5852] pt-1">{resolvedTemplate.footerNote}</p>
            )}
          </div>
          </div>

          {/* Pinned Footer Bar (hidden on print) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-t border-[var(--atr-divider)] bg-[var(--panel)] shrink-0 print:hidden">
            <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
              <AtriumButton variant="secondary" size="sm" onClick={() => void handleExportPng()} icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}>
                PNG
              </AtriumButton>
              <AtriumButton variant="secondary" size="sm" onClick={handleExportSvg} icon={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}>
                SVG
              </AtriumButton>
              <AtriumButton variant="secondary" size="sm" onClick={() => setShareOpen(true)} icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}>
                {L('Share', 'Partager', 'مشاركة')}
              </AtriumButton>
            </div>
            <div className="flex items-center gap-2">
              <AtriumButton variant="ghost" size="sm" onClick={onClose}>
                {L('Close', 'Fermer', 'إغلاق')}
              </AtriumButton>
              <AtriumButton onClick={handlePrint} icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}>
                <span>{L('Print Payslip', 'Imprimer le Bulletin', 'طباعة القسيمة')}</span>
              </AtriumButton>
            </div>
          </div>
        </div>
      )}

      {slip && (
        <ShareArtifactModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          language={(isAr ? 'ar' : isEn ? 'en' : 'fr')}
          title={`${L('Payslip', 'Bulletin de Paie', 'كشف الراتب')} · ${slip.staffFullName}`}
          subtitle={`${resolvedBusinessName} · ${slip.periodLabel}`}
          shareText={`${resolvedBusinessName}\n${L('Payslip', 'Bulletin de Paie', 'كشف الراتب')}: ${slip.receiptNumber}\n${slip.staffFullName} (${slip.matricule})\n${L('Net to Pay', 'Net à Payer', 'الصافي للدفع')}: ${slip.netAPayer.toLocaleString()} DZD`}
          verifyUrl={slipVerifyUrl}
          qrValue={slipVerifyUrl}
          pngBlobFactory={() => renderCardOrLabelPngBlob(buildSlipCardParams())}
          svgMarkup={exportCompositeCardSvgMarkup(buildSlipCardParams())}
          filenameBase={`payslip-${slip.receiptNumber || slip.id}`}
        />
      )}
    </KineticModalShell>
  );
};

