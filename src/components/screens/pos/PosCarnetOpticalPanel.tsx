import React, { useMemo, useState } from 'react';
import { BookOpenCheck, CheckCircle2, ChevronDown, Eye, Plus, Wallet } from 'lucide-react';
import {
  Member,
  PosCustomerCreditEntry,
  PosOpticalPrescription,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import {
  summarizeCustomerCarnetBalance,
  validateOpticalPrescription,
} from '../../../utils/posDepth';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { ScreenPod } from '../../ui/kinetic';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { showToast } from '../../../services/store';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';

interface PosCarnetOpticalPanelProps {
  mode: 'carnet' | 'optical';
  entries: PosCustomerCreditEntry[];
  prescriptions: PosOpticalPrescription[];
  members: Member[];
  onRecordCarnetEntry: (input: {
    customerId?: string;
    customerName: string;
    customerPhone?: string;
    entryType: PosCustomerCreditEntry['entryType'];
    amountDzd: number;
    creditLimitDzd?: number;
    paymentMethod?: 'Cash' | 'Card' | 'BankTransfer' | 'CCP' | 'BaridiMob';
    notes?: string;
  }) => void;
  onUpsertOpticalRx: (
    input: Omit<PosOpticalPrescription, 'id' | 'branchId' | 'accountId' | 'businessId'> & {
      id?: string;
    }
  ) => { success: boolean; errors?: string[] };
  isViewOnly?: boolean;
  defaultCreditLimitDzd?: number;
}

export const PosCarnetOpticalPanel: React.FC<PosCarnetOpticalPanelProps> = ({
  mode,
  entries,
  prescriptions,
  members,
  onRecordCarnetEntry,
  onUpsertOpticalRx,
  isViewOnly = false,
  defaultCreditLimitDzd = 50_000,
}) => {
  const { language, isRtl, t } = useTranslation();
  const auditorLock = useIsReadOnlyAuditor();
  const effectiveViewOnly = isViewOnly || auditorLock;
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  // Carnet modal state
  const [isCarnetModalOpen, setIsCarnetModalOpen] = useState(false);
  const [carnetCustomerId, setCarnetCustomerId] = useState('');
  const [carnetCustomerName, setCarnetCustomerName] = useState('');
  const [carnetPhone, setCarnetPhone] = useState('');
  const [carnetType, setCarnetType] = useState<'charge' | 'repayment'>('repayment');
  const [carnetAmount, setCarnetAmount] = useState('');
  const [carnetMethod, setCarnetMethod] = useState<'Cash' | 'Card' | 'BaridiMob'>('Cash');
  const [carnetNotes, setCarnetNotes] = useState('');
  const [showCarnetOptional, setShowCarnetOptional] = useState(false);

  // Optical modal state
  const [isOpticalModalOpen, setIsOpticalModalOpen] = useState(false);
  const [rxCustomerName, setRxCustomerName] = useState('');
  const [rxCustomerPhone, setRxCustomerPhone] = useState('');
  const [rxOptometrist, setRxOptometrist] = useState('');
  const [rxOdSphere, setRxOdSphere] = useState('-1.25');
  const [rxOdCylinder, setRxOdCylinder] = useState('-0.50');
  const [rxOdAxis, setRxOdAxis] = useState('90');
  const [rxOsSphere, setRxOsSphere] = useState('-1.50');
  const [rxOsCylinder, setRxOsCylinder] = useState('-0.25');
  const [rxOsAxis, setRxOsAxis] = useState('85');
  const [rxPdMm, setRxPdMm] = useState('63');
  const [rxFrameModel, setRxFrameModel] = useState('');
  const [rxLensType, setRxLensType] = useState('Anti-reflet + Aminci 1.6');
  const [showRxFrameAndDoctor, setShowRxFrameAndDoctor] = useState(false);

  const carnetSummaries = useMemo(
    () => summarizeCustomerCarnetBalance(entries),
    [entries]
  );

  const openCarnetModal = (opts?: {
    customerId?: string;
    customerName?: string;
    phone?: string;
    type?: 'charge' | 'repayment';
    amount?: string;
  }) => {
    const nextPhone = opts?.phone ?? '';
    const nextId = opts?.customerId ?? '';
    setCarnetCustomerId(nextId);
    setCarnetCustomerName(opts?.customerName ?? '');
    setCarnetPhone(nextPhone);
    setCarnetType(opts?.type ?? 'repayment');
    setCarnetAmount(opts?.amount ?? '');
    setCarnetNotes('');
    setShowCarnetOptional(resolveInitialDisclosureState(Boolean(nextPhone || nextId)));
    setIsCarnetModalOpen(true);
  };

  const openOpticalModal = () => {
    setShowRxFrameAndDoctor(
      resolveInitialDisclosureState(Boolean(rxFrameModel || rxOptometrist))
    );
    setIsOpticalModalOpen(true);
  };

  const handleCarnetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly) return;
    const amt = parseFloat(carnetAmount);
    const chosenMember = members.find((m) => m.id === carnetCustomerId);
    const finalName = chosenMember?.fullName || carnetCustomerName.trim();
    if (!finalName || !Number.isFinite(amt) || amt <= 0) return;

    if (carnetType === 'charge') {
      const nameLower = finalName.toLowerCase();
      const existing = carnetSummaries.find(
        (c) =>
          (chosenMember?.id && c.customerId === chosenMember.id) ||
          c.customerName.trim().toLowerCase() === nameLower
      );
      const limitDzd = existing?.creditLimitDzd || defaultCreditLimitDzd;
      const projected = (existing?.currentBalanceDzd || 0) + amt;
      if (limitDzd > 0 && projected > limitDzd) {
        showToast({
          type: 'warning',
          title: L('Credit limit exceeded', 'Plafond crédit dépassé', 'تم تجاوز سقف الائتمان'),
          message: L(
            `Projected balance (${formatMoney(projected, businessCurrency)}) exceeds limit (${formatMoney(limitDzd, businessCurrency)}).`,
            `Le solde projeté (${formatMoney(projected, businessCurrency)}) dépasse le plafond (${formatMoney(limitDzd, businessCurrency)}).`,
            `الرصيد المتوقع (${formatMoney(projected, businessCurrency)}) يتجاوز السقف المسموح (${formatMoney(limitDzd, businessCurrency)}).`
          ),
        });
        return;
      }
    }

    onRecordCarnetEntry({
      customerId: chosenMember?.id,
      customerName: finalName,
      customerPhone: carnetPhone.trim() || chosenMember?.phoneNumber,
      entryType: carnetType,
      amountDzd: amt,
      creditLimitDzd: defaultCreditLimitDzd,
      paymentMethod: carnetMethod,
      notes: carnetNotes.trim() || undefined,
    });
    setCarnetAmount('');
    setCarnetNotes('');
    setIsCarnetModalOpen(false);
  };

  const handleOpticalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveViewOnly) return;
    const payload = {
      customerName: rxCustomerName.trim(),
      customerPhone: rxCustomerPhone.trim() || undefined,
      optometristName: rxOptometrist.trim() || undefined,
      odSphere: parseFloat(rxOdSphere),
      odCylinder: parseFloat(rxOdCylinder),
      odAxis: parseInt(rxOdAxis, 10),
      osSphere: parseFloat(rxOsSphere),
      osCylinder: parseFloat(rxOsCylinder),
      osAxis: parseInt(rxOsAxis, 10),
      pdMm: parseFloat(rxPdMm),
      frameModel: rxFrameModel.trim() || undefined,
      lensType: rxLensType.trim() || undefined,
      labStatus: 'measured' as const,
      prescribedAt: new Date().toISOString().slice(0, 10),
    };
    const check = validateOpticalPrescription(payload);
    if (!check.valid) {
      showToast({
        type: 'warning',
        title: L('Invalid optical values', 'Valeurs optiques invalides', 'بيانات الوصفة غير صالحة'),
        message: check.errors.join(', '),
      });
      return;
    }
    const res = onUpsertOpticalRx(payload);
    if (res.success) {
      setRxCustomerName('');
      setRxFrameModel('');
      setIsOpticalModalOpen(false);
    }
  };

  const nextLabStatus: Record<PosOpticalPrescription['labStatus'], PosOpticalPrescription['labStatus']> = {
    measured: 'ordered_lab',
    ordered_lab: 'edging',
    edging: 'ready',
    ready: 'delivered',
    delivered: 'delivered',
  };

  const carnetOptionalSummary = formatDisclosureSummary(
    [
      carnetPhone.trim() || null,
      carnetNotes.trim() || null,
    ],
    L('Phone, notes', 'Téléphone, notes', 'الهاتف، ملاحظات')
  );

  const rxFrameSummary = formatDisclosureSummary(
    [
      rxFrameModel.trim() || null,
      rxLensType.trim() || null,
      rxOptometrist.trim() || null,
    ],
    L('Frame, lenses, prescriber', 'Monture, verres, praticien', 'الإطار، العدسات، الطبيب')
  );

  if (mode === 'carnet') {
    return (
      <div className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
        <ScreenPod>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><BookOpenCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {L('Customer Credit Ledger (Carnet de dettes)', 'Carnet de Dettes Clients (Crédit Comptoir)', 'دفتر ديون الزبائن (الكريدت)')}
              </h2>
            </div>
            {!effectiveViewOnly && (
              <Button
                type="button"
                tone="accent"
                size={36}
                leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => openCarnetModal({ type: 'repayment' })}
              >
                {L('Record Charge / Repayment', 'Enregistrer Crédit / Encaissement', 'تسجيل دين أو تسديد')}
              </Button>
            )}
          </div>

          {carnetSummaries.length === 0 ? (
            <div className="min-h-[350px] flex flex-col pt-2">
              <CollectionEmptyState
                icon={<BookOpenCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={L(
                  'No credit ledger entries yet',
                  'Aucune écriture de carnet',
                  'لا توجد قيود في دفتر الديون'
                )}
                description={L(
                  'Complete a "Carnet / Credit" checkout or record an entry to track customer balances.',
                  'Validez une vente à crédit ou ajoutez un mouvement pour suivre les soldes clients.',
                  'أتمم عملية بيع بالدين أو سجل قيداً لمتابعة أرصدة الزبائن.'
                )}
                totalCount={0}
                primaryActionLabel={!isViewOnly ? L(
                  'Record Charge / Repayment',
                  'Enregistrer Crédit / Encaissement',
                  'تسجيل دين أو تسديد'
                ) : undefined}
                onPrimaryAction={!isViewOnly ? () => openCarnetModal({ type: 'repayment' }) : undefined}
                locale={isAr ? 'ar' : isEn ? 'en' : 'fr'}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {carnetSummaries.map((c) => {
                const limitRatio = c.creditLimitDzd > 0 ? Math.min(100, Math.round((c.currentBalanceDzd / c.creditLimitDzd) * 100)) : 0;
                return (
                  <div
                    key={c.customerKey}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-4 bg-[var(--card)] sq-elev-card space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="t-small font-semibold text-[var(--ink)] truncate">{c.customerName}</div>
                        <div className="t-cap text-[var(--muted)]">
                          {c.customerPhone || '—'} · {c.entryCount} {L('entries', 'mvt.', 'حركة')}
                        </div>
                      </div>
                      <span
                        className={`t-cap font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                          c.overLimit
                            ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                            : c.currentBalanceDzd > 0
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}
                      >
                        {formatMoney(c.currentBalanceDzd, businessCurrency)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between t-cap text-[var(--muted)] tabular-nums">
                        <span>{L('Credit Limit', 'Plafond', 'سقف الائتمان')}</span>
                        <span>{formatMoney(c.creditLimitDzd, businessCurrency)} ({limitRatio}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${c.overLimit ? 'bg-red-500' : 'bg-[var(--pri)]'}`}
                          style={{ width: `${limitRatio}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[var(--atr-divider)]">
                      <span className="t-cap text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {L('Repaid:', 'Réglé :', 'المدفوع:')} {formatMoney(c.totalRepaidCentimes / 100, businessCurrency)}
                      </span>
                      {!isViewOnly && (
                        <Button
                          type="button"
                          tone="soft"
                          size={32}
                          leading={<Wallet size={16} strokeWidth={2} aria-hidden="true" />}
                          onClick={() =>
                            openCarnetModal({
                              customerId: c.customerId || '',
                              customerName: c.customerName,
                              phone: c.customerPhone || '',
                              type: 'repayment',
                              amount: String(c.currentBalanceDzd || ''),
                            })
                          }
                        >
                          {L('Collect Payment', 'Encaisser', 'تحصيل دفعة')}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScreenPod>

        <Modal
          isOpen={isCarnetModalOpen}
          onClose={() => setIsCarnetModalOpen(false)}
          title={L('Carnet de dettes Entry', 'Écriture Carnet de Dettes', 'حركة في دفتر الديون')}
        >
          <form onSubmit={handleCarnetSubmit} className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
            <div className="space-y-3">
              <LabelSelect
                field="CarnetType"
                label={L('Entry Type', 'Type d’écriture', 'نوع العملية')}
                value={carnetType}
                onChange={(v) => setCarnetType(v as 'charge' | 'repayment')}
                options={[
                  { value: 'repayment', label: L('Customer Repayment (Cash In)', 'Remboursement Client (Encaissement)', 'تسديد دين (قبض)') },
                  { value: 'charge', label: L('Add Credit Charge', 'Nouvelle dette / Achat à crédit', 'إضافة دين جديد') },
                ]}
                height={40}
                corner={12}
              />
              {members.length > 0 && (
                <LabelSelect
                  field="CarnetMember"
                  label={L('Select Existing Customer (Optional)', 'Client enregistré (Optionnel)', 'زبون مسجل (اختياري)')}
                  value={carnetCustomerId}
                  onChange={(id) => {
                    setCarnetCustomerId(id);
                    const found = members.find((m) => m.id === id);
                    if (found) {
                      setCarnetCustomerName(found.fullName);
                      setCarnetPhone(found.phoneNumber || '');
                    }
                  }}
                  options={[
                    { value: '', label: L('-- Walk-in / Manual Name --', '-- Saisie manuelle --', '-- إدخال يدوي --') },
                    ...members.map((m) => ({ value: m.id, label: `${m.fullName} (${m.phoneNumber})` })),
                  ]}
                  height={40}
                  corner={12}
                />
              )}
              <LabelInput
                field="CarnetName"
                label={L('Customer Name', 'Nom du client', 'اسم الزبون')}
                value={carnetCustomerName}
                onChange={setCarnetCustomerName}
                required
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="CarnetAmount"
                label={L(`Amount (${businessCurrency})`, `Montant (${businessCurrency})`, `المبلغ (${businessCurrency})`)}
                type="number"
                min="1"
                value={carnetAmount}
                onChange={setCarnetAmount}
                required
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="CarnetMethod"
                label={L('Payment Method', 'Mode de paiement', 'طريقة الدفع')}
                value={carnetMethod}
                onChange={(v) => setCarnetMethod(v as any)}
                options={[
                  { value: 'Cash', label: t('pos_tender_cash') },
                  { value: 'Card', label: t('pos_tender_card') },
                  { value: 'BaridiMob', label: 'BaridiMob / CCP' },
                ]}
                height={40}
                corner={12}
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
              <button
                type="button"
                aria-expanded={showCarnetOptional}
                onClick={() => setShowCarnetOptional((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {L('Contact & Ledger Notes', 'Contact & Référence', 'الهاتف والملاحظات')}
                  </div>
                  {!showCarnetOptional && (
                    <div className="t-cap text-[var(--muted)] truncate">{carnetOptionalSummary}</div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showCarnetOptional ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {showCarnetOptional && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="CarnetPhone"
                    label={L('Phone', 'Téléphone', 'الهاتف')}
                    value={carnetPhone}
                    onChange={setCarnetPhone}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="CarnetNotes"
                    label={L('Reference / Notes', 'Référence / Notes', 'ملاحظات')}
                    value={carnetNotes}
                    onChange={setCarnetNotes}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              )}
            </div>

            <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
              <Button type="button" tone="soft" size={40} onClick={() => setIsCarnetModalOpen(false)}>
                {t('action_cancel')}
              </Button>
              <Button type="submit" tone="accent" size={40}>
                {L('Save Entry', 'Enregistrer', 'حفظ القيد')}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // Optical Prescriptions Mode
  return (
    <div className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Eye size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {L('Optical Prescriptions & Lab Order Tracking', 'Ordonnances Optiques & Suivi Montage Atelier', 'وصفات البصريات ومتابعة ورشة العدسات')}
            </h2>
          </div>
          {!effectiveViewOnly && (
            <Button
              type="button"
              tone="accent"
              size={36}
              leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={openOpticalModal}
            >
              {L('New Optical Rx', 'Nouvelle Ordonnance', 'وصفة بصرية جديدة')}
            </Button>
          )}
        </div>

        {prescriptions.length === 0 ? (
          <div className="min-h-[350px] flex flex-col pt-2">
            <CollectionEmptyState
              icon={<Eye size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L(
                'No optical prescriptions yet',
                'Aucune ordonnance optique',
                'لا توجد وصفات بصرية مسجلة'
              )}
              description={L(
                'Record OD/OS diopters, PD measurement, frame model, and optical lab mounting status.',
                'Enregistrez les dioptries OD/OG, l’écart pupillaire, la monture et le suivi atelier.',
                'سجل قياسات النظر OD/OS ونوع الإطار والعدسات لمتابعة الورشة.'
              )}
              totalCount={0}
              primaryActionLabel={!effectiveViewOnly ? L('New Optical Rx', 'Nouvelle Ordonnance', 'وصفة بصرية جديدة') : undefined}
              onPrimaryAction={!effectiveViewOnly ? openOpticalModal : undefined}
              locale={isAr ? 'ar' : isEn ? 'en' : 'fr'}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] sq-elev-card space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="t-small font-semibold text-[var(--ink)]">{rx.customerName}</div>
                    <div className="t-cap text-[var(--muted)]">
                      {rx.prescribedAt} · {rx.customerPhone || '—'} · PD {rx.pdMm ?? '—'}mm
                    </div>
                  </div>
                  <span className="t-cap font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                    {rx.labStatus.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums bg-[var(--chip)] p-2.5 rounded-lg">
                  <div>
                    <div className="font-semibold text-[var(--muted)]">OD (Right)</div>
                    <div className="font-semibold text-[var(--ink)]">
                      SPH {rx.odSphere ?? 0} · CYL {rx.odCylinder ?? 0} · AX {rx.odAxis ?? 0}°
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-[var(--muted)]">OS (Left)</div>
                    <div className="font-semibold text-[var(--ink)]">
                      SPH {rx.osSphere ?? 0} · CYL {rx.osCylinder ?? 0} · AX {rx.osAxis ?? 0}°
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 t-cap">
                  <span className="text-[var(--muted)] truncate">
                    {rx.frameModel ? `${rx.frameModel} · ` : ''}{rx.lensType || ''}
                  </span>
                  {!effectiveViewOnly && rx.labStatus !== 'delivered' && (
                    <Button
                      type="button"
                      tone="soft"
                      size={32}
                      leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() =>
                        onUpsertOpticalRx({
                          ...rx,
                          labStatus: nextLabStatus[rx.labStatus],
                        })
                      }
                    >
                      {L(`Advance -> ${nextLabStatus[rx.labStatus]}`, `Passer -> ${nextLabStatus[rx.labStatus]}`, `ترقية -> ${nextLabStatus[rx.labStatus]}`)}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenPod>

      <Modal
        isOpen={isOpticalModalOpen}
        onClose={() => setIsOpticalModalOpen(false)}
        title={L('Optical Prescription (OD / OS)', 'Ordonnance Optique (OD / OG)', 'وصفة العدسات والنظارات')}
      >
        <form onSubmit={handleOpticalSubmit} className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="RxCustName"
              label={L('Patient Name', 'Client / Patient', 'اسم المريض')}
              value={rxCustomerName}
              onChange={setRxCustomerName}
              required
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="RxPhone"
              label={L('Phone', 'Téléphone', 'الهاتف')}
              value={rxCustomerPhone}
              onChange={setRxCustomerPhone}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
            <div className="t-small font-semibold text-[var(--brand-text)]">
              {L('Diopter & PD Measurements', 'Mesures Dioptries & Écart Pupillaire', 'قياسات النظر والبعد البؤري')}
            </div>
            <div className="grid grid-cols-3 gap-2.5 tabular-nums">
              <LabelInput field="OdSph" label="OD Sphere" type="number" step="0.25" value={rxOdSphere} onChange={setRxOdSphere} width="100%" height={40} corner={12} />
              <LabelInput field="OdCyl" label="OD Cyl" type="number" step="0.25" value={rxOdCylinder} onChange={setRxOdCylinder} width="100%" height={40} corner={12} />
              <LabelInput field="OdAxis" label="OD Axis (°)" type="number" min="0" max="180" value={rxOdAxis} onChange={setRxOdAxis} width="100%" height={40} corner={12} />
            </div>
            <div className="grid grid-cols-3 gap-2.5 tabular-nums">
              <LabelInput field="OsSph" label="OS Sphere" type="number" step="0.25" value={rxOsSphere} onChange={setRxOsSphere} width="100%" height={40} corner={12} />
              <LabelInput field="OsCyl" label="OS Cyl" type="number" step="0.25" value={rxOsCylinder} onChange={setRxOsCylinder} width="100%" height={40} corner={12} />
              <LabelInput field="OsAxis" label="OS Axis (°)" type="number" min="0" max="180" value={rxOsAxis} onChange={setRxOsAxis} width="100%" height={40} corner={12} />
            </div>
            <LabelInput field="RxPd" label="PD (mm)" type="number" min="40" max="85" value={rxPdMm} onChange={setRxPdMm} width="100%" height={40} corner={12} />
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
            <button
              type="button"
              aria-expanded={showRxFrameAndDoctor}
              onClick={() => setShowRxFrameAndDoctor((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {L('Frame, Lenses & Prescriber', 'Monture, Verres & Ophtalmologue', 'الإطار، العدسات والطبيب')}
                </div>
                {!showRxFrameAndDoctor && (
                  <div className="t-cap text-[var(--muted)] truncate">{rxFrameSummary}</div>
                )}
              </div>
              <ChevronDown
                size={16}
                className={`shrink-0 text-[var(--muted)] transition-transform ${showRxFrameAndDoctor ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {showRxFrameAndDoctor && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput field="RxFrame" label={L('Frame', 'Monture', 'الإطار')} value={rxFrameModel} onChange={setRxFrameModel} placeholder="Ray-Ban RX5154" width="100%" height={40} corner={12} />
                  <LabelInput field="RxLens" label={L('Lens Type', 'Verres', 'نوع العدسات')} value={rxLensType} onChange={setRxLensType} width="100%" height={40} corner={12} />
                </div>
                <LabelInput
                  field="RxOpto"
                  label={L('Prescribing Optometrist / Dr', 'Ophtalmologue / Optométriste', 'الطبيب / الأخصائي')}
                  value={rxOptometrist}
                  onChange={setRxOptometrist}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            )}
          </div>

          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button type="button" tone="soft" size={40} onClick={() => setIsOpticalModalOpen(false)}>
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {L('Save Prescription', 'Enregistrer ordonnance', 'حفظ الوصفة')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
