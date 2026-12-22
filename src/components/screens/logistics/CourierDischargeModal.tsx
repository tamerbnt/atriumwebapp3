import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Printer, X, ShieldCheck } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
} from '../../../services/store';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { CourierCashDischarge, LogisticsManifest } from '../../../types';
import { computeCourierDischargeWithVariance } from '../../../utils/logisticsDepth';
import { dzdToCentimes } from '../../../utils/money';
import { logisticsService } from '../../../lib/supabase';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import { printActivePrintModal } from '../../../utils/printEngine';

interface CourierDischargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  manifest: LogisticsManifest | null;
  onSaveDischarge: (discharge: CourierCashDischarge) => void;
}

export const CourierDischargeModal: React.FC<CourierDischargeModalProps> = ({
  isOpen,
  onClose,
  manifest: rawManifest,
  onSaveDischarge,
}) => {
  const { language, currentUser } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const { allocateDocumentNumber } = useAtriumActions();
  const manifest = useRetainedModalValue(isOpen ? rawManifest : null);

  const [n2000, setN2000] = useState(0);
  const [n1000, setN1000] = useState(0);
  const [n500, setN500] = useState(0);
  const [n200, setN200] = useState(0);
  const [coins, setCoins] = useState(0);
  const [deliveredCount, setDeliveredCount] = useState(0);
  const [returnedCount, setReturnedCount] = useState(0);
  const [counterfeitDzd, setCounterfeitDzd] = useState(0);
  const [damagedDzd, setDamagedDzd] = useState(0);
  const [courierSigned, setCourierSigned] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setN2000(0);
    setN1000(0);
    setN500(0);
    setN200(0);
    setCoins(0);
    setDeliveredCount(rawManifest?.totalShipmentsCount || 0);
    setReturnedCount(0);
    setCounterfeitDzd(0);
    setDamagedDzd(0);
    setCourierSigned(false);
  }, [isOpen, rawManifest?.id, rawManifest?.totalShipmentsCount]);

  const expectedAmount = manifest?.totalCodExpectedDzd || 0;
  const expectedParcelCount = manifest?.totalShipmentsCount || 0;

  const balance = computeCourierDischargeWithVariance({
    expectedAmountDzd: expectedAmount,
    expectedParcelCount,
    deliveredCount,
    returnedCount,
    note2000Count: n2000,
    note1000Count: n1000,
    note500Count: n500,
    note200Count: n200,
    coinsDzd: coins,
    counterfeitAmountDzd: counterfeitDzd,
    damagedAmountDzd: damagedDzd,
  });

  const handleQuickFillClean = () => {
    let rem = expectedAmount;
    const count2000 = Math.floor(rem / 2000);
    rem %= 2000;
    const count1000 = Math.floor(rem / 1000);
    rem %= 1000;
    const count500 = Math.floor(rem / 500);
    rem %= 500;
    const count200 = Math.floor(rem / 200);
    rem %= 200;

    setN2000(count2000);
    setN1000(count1000);
    setN500(count500);
    setN200(count200);
    setCoins(rem);
    setCounterfeitDzd(0);
    setDamagedDzd(0);
    setDeliveredCount(Math.max(0, expectedParcelCount - returnedCount));
    setCourierSigned(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;

    if (!courierSigned) {
      showToast(
        isAr ? 'يرجى تأكيد إمضاء السائق على كشف التصفية' : 'Signature du chauffeur obligatoire',
        'error'
      );
      return;
    }

    if (!manifest) return;
    const dischargeNumber = allocateDocumentNumber('log_discharge', new Date().toISOString().slice(0, 10), 'DCH').formattedNumber;
    const discharge: CourierCashDischarge = {
      id: `dech_${Date.now()}`,
      accountId: manifest.accountId,
      businessId: manifest.businessId,
      branchId: manifest.branchId,
      cashierStaffId: currentUser?.id || 'staff_cashier',
      courierStaffId: manifest.driverName,
      manifestId: manifest.id,
      dischargeNumber,
      deliveredCount,
      returnedCount,
      expectedCodDzd: expectedAmount,
      actualCashTurnedInDzd: balance.usableCashDzd,
      discrepancyDzd: balance.cashDiscrepancyDzd,
      counterfeitAmountDzd: balance.counterfeitDeductionDzd,
      damagedAmountDzd: balance.damagedDeductionDzd,
      requiresSupervisorReview: balance.requiresSupervisorReview,
      banknotesCount: {
        note2000: n2000,
        note1000: n1000,
        note500: n500,
        note200: n200,
        coins,
      },
      courierSignatureConfirmed: courierSigned,
      status: balance.status,
      timestamp: new Date().toISOString(),
    };

    void logisticsService.recordDischargeWithVariance({
      businessId: manifest.businessId,
      branchId: manifest.branchId,
      driverId: manifest.staffId || manifest.driverName,
      driverName: manifest.driverName,
      collectedCashDzd: balance.usableCashDzd,
      deliveredCount,
      returnedCount,
      expectedParcelCount,
      counterfeitCentimes: dzdToCentimes(balance.counterfeitDeductionDzd),
      damagedCentimes: dzdToCentimes(balance.damagedDeductionDzd),
      expectedCashDzd: expectedAmount,
    }).catch(() => {});

    onSaveDischarge(discharge);
    onClose();
  };

  return (
    <KineticModalShell
      isOpen={isOpen && Boolean(rawManifest)}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-2xl print:max-w-none"
      scrimClassName="bg-black/50 print:bg-white print:p-0 print:static print:z-auto"
      ariaLabel={isAr ? 'تبرئة ذمة السائق ومطابقة الصندوق' : 'Clôture Tournée & Billet de Décharge'}
    >
      {manifest && (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="printable-document print-format-a4 bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] print:max-h-none overflow-hidden print:overflow-visible flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-semibold"
            >
              <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'تبرئة ذمة السائق ومطابقة الصندوق (Double-Lock)' : 'Clôture Tournée & Billet de Décharge'}
              </h3>
              <p className="t-cap text-[var(--muted)]">
                {manifest.manifestNumber} • Chauffeur: {manifest.driverName} ({manifest.vehiclePlate})
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="print:hidden w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <form id="courier-discharge-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto print:overflow-visible px-6 py-5 space-y-4">
          <div className="print:hidden">
            <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
          </div>
          <div className="hidden print:block border-b-2 border-neutral-900 pb-2 text-neutral-900">
            <h1 className="text-lg font-bold">{isAr ? 'محضر تبرئة ذمة السائق' : 'Billet de Décharge Chauffeur'}</h1>
            <p className="text-xs">{manifest.manifestNumber} · {manifest.driverName} ({manifest.vehiclePlate})</p>
          </div>
          {/* Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--panel)]">
              <span className="t-small font-medium text-[var(--muted)] block">
                {isAr ? 'المبلغ النظري المتوقع' : 'Montant Théorique Attendu'}
              </span>
              <span className="t-pod font-semibold tabular-nums text-[var(--ink)]">
                {formatMoney(expectedAmount, businessCurrency)}
              </span>
            </div>

            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--panel)]">
              <span className="t-small font-medium text-[var(--muted)] block">
                {isAr ? 'الصافي الصالح للصندوق' : 'Net Utilisable Compté'}
              </span>
              <span className="t-pod font-semibold tabular-nums text-[var(--brand-text)]">
                {formatMoney(balance.usableCashDzd, businessCurrency)}
              </span>
            </div>

            <div
              data-sq="card"
              data-sq-border="none"
              className={`p-4 ${
                balance.status === 'Clean'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : balance.status === 'Shortage'
                  ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                  : 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
              }`}
            >
              <span className="t-small font-medium block">
                {isAr ? 'الفارق / الفائض' : 'Écart de Caisse'}
              </span>
              <span className="t-pod font-semibold tabular-nums">
                {balance.cashDiscrepancyDzd > 0 ? `+${formatMoney(balance.cashDiscrepancyDzd, businessCurrency)}` : formatMoney(balance.cashDiscrepancyDzd, businessCurrency)}
              </span>
            </div>
          </div>

          {balance.requiresSupervisorReview && (
            <div className="p-3 rounded-[var(--rad-ctl)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-amber-800 dark:text-amber-200 t-cap">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
              <span>
                {isAr
                  ? 'تنبيه: يوجد فارق نقدي، أوراق مزورة/تالفة، أو عدم تطابق في عدد الطرود. يتطلب مراجعة المشرف.'
                  : 'Revue superviseur requise : écart de caisse, coupures invalides/déchirées, ou écart de comptage colis.'}
              </span>
            </div>
          )}

          {/* Banknote & Parcel Variance Inputs */}
          <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--panel)] space-y-3 print:hidden">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold t-small text-[var(--ink)]">
                {isAr ? 'تعداد الأوراق النقدية، الأوراق التالفة، والطرود' : 'Comptage Billets, Anomalies & Colis'}
              </h4>
              <button
                type="button"
                onClick={handleQuickFillClean}
                className="t-small font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
              >
                {isAr ? 'مطابقة آلية فورية' : 'Ajuster automatiquement au centime'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 t-cap">
              <LabelInput label={`Billets 2 000 ${businessCurrency}`} type="number" min="0" value={n2000} onChange={(v) => setN2000(parseInt(v, 10) || 0)} suffix={<span className="t-cap text-[var(--muted)] tabular-nums whitespace-nowrap">= {formatMoney(n2000 * 2000, businessCurrency)}</span>} />
              <LabelInput label={`Billets 1 000 ${businessCurrency}`} type="number" min="0" value={n1000} onChange={(v) => setN1000(parseInt(v, 10) || 0)} suffix={<span className="t-cap text-[var(--muted)] tabular-nums whitespace-nowrap">= {formatMoney(n1000 * 1000, businessCurrency)}</span>} />
              <LabelInput label={`Billets 500 ${businessCurrency}`} type="number" min="0" value={n500} onChange={(v) => setN500(parseInt(v, 10) || 0)} suffix={<span className="t-cap text-[var(--muted)] tabular-nums whitespace-nowrap">= {formatMoney(n500 * 500, businessCurrency)}</span>} />
              <LabelInput label={`Billets 200 ${businessCurrency}`} type="number" min="0" value={n200} onChange={(v) => setN200(parseInt(v, 10) || 0)} suffix={<span className="t-cap text-[var(--muted)] tabular-nums whitespace-nowrap">= {formatMoney(n200 * 200, businessCurrency)}</span>} />
              <LabelInput label={`Pièces de monnaie (${businessCurrency})`} type="number" min="0" value={coins} onChange={(v) => setCoins(parseFloat(v) || 0)} />
              <LabelInput label={isAr ? `أوراق مزورة مرفوضة (${businessCurrency})` : `Faux Billets (${businessCurrency})`} type="number" min="0" value={counterfeitDzd} onChange={(v) => setCounterfeitDzd(parseFloat(v) || 0)} />
              <LabelInput label={isAr ? `أوراق تالفة (${businessCurrency})` : `Billets Déchirés (${businessCurrency})`} type="number" min="0" value={damagedDzd} onChange={(v) => setDamagedDzd(parseFloat(v) || 0)} />
              <LabelInput label={isAr ? 'الطرود المُسلّمة' : 'Colis Livrés'} type="number" min="0" value={deliveredCount} onChange={(v) => setDeliveredCount(parseInt(v, 10) || 0)} />
              <LabelInput label={isAr ? 'الطرود المرتجعة' : 'Colis Retournés'} type="number" min="0" value={returnedCount} onChange={(v) => setReturnedCount(parseInt(v, 10) || 0)} />
            </div>
          </div>

          <div className="hidden print:block border border-neutral-300 rounded p-3 text-xs space-y-1 text-neutral-900">
            <p><strong>Billets :</strong> 2000×{n2000} · 1000×{n1000} · 500×{n500} · 200×{n200} · Pièces {formatMoney(coins, businessCurrency)}</p>
            <p><strong>Anomalies :</strong> Faux {formatMoney(counterfeitDzd, businessCurrency)} · Déchirés {formatMoney(damagedDzd, businessCurrency)}</p>
            <p><strong>Colis :</strong> {deliveredCount} livrés · {returnedCount} retournés</p>
            <p><strong>Signature conjointe :</strong> {courierSigned ? (isAr ? 'موقّع' : 'Confirmée') : (isAr ? 'قيد الانتظار' : 'En attente')}</p>
          </div>

          {/* Signature & Confirmation Interlock */}
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-4 bg-[var(--panel)] space-y-2 print:hidden"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="t-small font-semibold text-[var(--ink)]">
                {isAr
                  ? 'أؤكد إمضاء وموافقة السائق على المبالغ المحصلة والمسلمة للصندوق'
                  : 'Je confirme la signature conjointe du chauffeur attestant de la remise effective des fonds'}
              </span>
              <LiveSwitch
                checked={courierSigned}
                onCheckedChange={setCourierSigned}
                aria-label={isAr ? 'موافقة السائق' : 'Signature conjointe du chauffeur'}
              />
            </div>
            <p className="t-cap text-[var(--muted)]">
              {isAr
                ? 'إصدار محضر تبرئة الذمة يلغي مسؤولية السائق ويحول المبالغ إلى رصيد خزينة المركز'
                : 'L\'approbation génère le bon de décharge légal et transfère la responsabilité au coffre du Hub.'}
            </p>
          </div>

        </form>

        {/* Pinned Footer Actions */}
        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <AtriumButton
            variant="outline"
            size="sm"
            type="button"
            onClick={() =>
              printActivePrintModal({
                title: `Décharge ${manifest.manifestNumber}`,
                format: 'a4',
                direction: isAr ? 'rtl' : 'ltr',
              })
            }
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'طباعة المحضر' : 'Imprimer Décharge'}
          </AtriumButton>

          <div className="flex items-center gap-2 ms-auto">
            <AtriumButton variant="ghost" size="sm" type="button" onClick={onClose}>
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            {!isReadOnlyAuditor && (
              <AtriumButton variant="primary" size="sm" type="submit" form="courier-discharge-form" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
                {isAr ? 'تأكيد وإغلاق العهدة' : 'Valider la Décharge'}
              </AtriumButton>
            )}
          </div>
        </div>
      </div>
      )}
    </KineticModalShell>
  );
};
