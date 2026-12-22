import React, { useState, useRef, useEffect } from 'react';
import { Gift, Package, FileCheck2, Eraser, Upload, Ban, Plus, CheckCircle2, Edit2, Trash2, X, Lock } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentSalonConsentFormsFromState,
  selectCurrentSalonGiftCardsFromState,
  selectCurrentSalonPrepaidPackagesFromState,
  selectCurrentServicesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import {
  SalonConsentProtocolType,
  SalonGiftCard,
  SalonPrepaidPackage,
} from '../../../types/index';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { storageService } from '../../../lib/supabase/services/storageService';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { KineticModalShell } from '../../ui/kinetic';
import { Button } from '@/atrium/core';
import { EmptyState } from '../../../atrium/components/EmptyState';

interface SalonPackagesConsentPanelProps {
  mode: 'packages' | 'consent';
}

const CONSENT_CHECKLIST_QUESTIONS: Array<{ key: string; fr: string; en: string; ar: string }> = [
  {
    key: 'noContraindication',
    fr: 'Absence de grossesse, diabète décompensé ou infection cutanée active',
    en: 'No pregnancy, uncontrolled diabetes, or active skin infection',
    ar: 'عدم وجود حمل أو التهاب جلدي نشط',
  },
  {
    key: 'patchTestDone',
    fr: 'Test cutané / sensibilité vérifié avant le protocole',
    en: 'Patch test / skin sensitivity checked prior to treatment',
    ar: 'تم إجراء اختبار التحسس قبل الجلسة',
  },
  {
    key: 'aftercareUnderstood',
    fr: 'Consignes post-soin (protection UV, hydratation) expliquées et acceptées',
    en: 'Post-care instructions (UV protection, hydration) explained & accepted',
    ar: 'تم شرح والموافقة على تعليمات ما بعد الجلسة',
  },
];

export const SalonPackagesConsentPanel: React.FC<SalonPackagesConsentPanelProps> = React.memo(({ mode }) => {
  const {
    account,
    currentBranch,
    currentBusinessConfig,
    members,
    servicesCatalog,
    packages,
    giftCards,
    consentForms,
    language,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      members: selectCurrentMembersFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      packages: selectCurrentSalonPrepaidPackagesFromState(s),
      giftCards: selectCurrentSalonGiftCardsFromState(s),
      consentForms: selectCurrentSalonConsentFormsFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  const {
    createSalonPrepaidPackage,
    updateSalonPrepaidPackage,
    deleteSalonPrepaidPackage,
    createSalonGiftCard,
    updateSalonGiftCard,
    deleteSalonGiftCard,
    voidSalonGiftCard,
    saveSalonConsentForm,
  } = useAtriumActions();

  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const applyTimbreFiscal = Boolean(currentBusinessConfig?.applyTimbreFiscal);
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  // Package creation state
  const [pkgClientId, setPkgClientId] = useState('');
  const [pkgName, setPkgName] = useState('');
  const [pkgSessions, setPkgSessions] = useState('5');
  const [pkgPriceDzd, setPkgPriceDzd] = useState('');
  const [pkgCategory, setPkgCategory] = useState('');
  const [pkgExpiresAt, setPkgExpiresAt] = useState('');
  const [pkgPaymentMethod, setPkgPaymentMethod] = useState<'Cash' | 'Card' | 'BankTransfer' | 'BaridiMob'>('Cash');

  // Package edit modal state
  const [editingPkg, setEditingPkg] = useState<SalonPrepaidPackage | null>(null);
  const [editPkgName, setEditPkgName] = useState('');
  const [editPkgRemaining, setEditPkgRemaining] = useState('1');
  const [editPkgExpiresAt, setEditPkgExpiresAt] = useState('');
  const [editPkgStatus, setEditPkgStatus] = useState<SalonPrepaidPackage['status']>('active');

  // Gift card creation state
  const [gcClientId, setGcClientId] = useState('');
  const [gcRecipient, setGcRecipient] = useState('');
  const [gcPhone, setGcPhone] = useState('');
  const [gcAmountDzd, setGcAmountDzd] = useState('');
  const [gcCode, setGcCode] = useState('');
  const [gcPaymentMethod, setGcPaymentMethod] = useState<'Cash' | 'Card' | 'BankTransfer' | 'BaridiMob'>('Cash');

  // Gift card edit modal state
  const [editingGc, setEditingGc] = useState<SalonGiftCard | null>(null);
  const [editGcRecipient, setEditGcRecipient] = useState('');
  const [editGcPhone, setEditGcPhone] = useState('');
  const [editGcRemainingDzd, setEditGcRemainingDzd] = useState('');
  const [editGcExpiresAt, setEditGcExpiresAt] = useState('');
  const [editGcStatus, setEditGcStatus] = useState<SalonGiftCard['status']>('active');

  // Consent state
  const [consClientMode, setConsClientMode] = useState<'registered' | 'walkin'>(() =>
    members.length > 0 ? 'registered' : 'walkin'
  );
  const [consClientId, setConsClientId] = useState('');
  const [consClientName, setConsClientName] = useState('');
  const [consServiceId, setConsServiceId] = useState('');
  const [consProtocol, setConsProtocol] = useState<SalonConsentProtocolType>('laser');
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    noContraindication: true,
    patchTestDone: true,
    aftercareUnderstood: true,
  });
  const [allergiesAck, setAllergiesAck] = useState(true);
  const [typedSignature, setTypedSignature] = useState('');
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [beforePhotoPath, setBeforePhotoPath] = useState<string | undefined>(undefined);
  const [afterPhotoPath, setAfterPhotoPath] = useState<string | undefined>(undefined);
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!pkgClientId && members.length > 0) setPkgClientId(members[0].id);
    if (consClientMode === 'registered' && !consClientId && members.length > 0) {
      setConsClientId(members[0].id);
      setConsClientName(members[0].fullName);
    }
    if (!consServiceId && servicesCatalog.length > 0) {
      setConsServiceId(servicesCatalog[0].id);
    }
  }, [members, servicesCatalog, pkgClientId, consClientId, consClientMode, consServiceId]);

  const paymentMethodOptions = [
    { value: 'Cash', label: L('Cash', 'Espèces', 'نقداً') },
    { value: 'Card', label: L('CIB / Card', 'CIB / Carte', 'بطاقة بنكية') },
    { value: 'BaridiMob', label: 'BaridiMob' },
    { value: 'BankTransfer', label: L('Bank Transfer', 'Virement', 'تحويل بنكي') },
  ];

  const handleCreatePackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const client = members.find((m) => m.id === pkgClientId);
    if (!client || !pkgName.trim()) {
      showToast({
        type: 'warning',
        title: L('Client & Package Name Required', 'Client et nom du forfait requis', 'العميلة واسم الباقة مطلوبان'),
        message: L('Select a client and name the prepaid bundle.', 'Sélectionnez une cliente et nommez le forfait.', 'اختر عميلة وأدخل اسم الباقة.'),
      });
      return;
    }
    const created = createSalonPrepaidPackage({
      clientId: client.id,
      clientName: client.fullName,
      packageName: pkgName.trim(),
      categoryFilter: pkgCategory.trim() || undefined,
      totalSessions: Math.max(1, parseInt(pkgSessions, 10) || 1),
      priceDzd: Math.max(0, parseFloat(pkgPriceDzd) || 0),
      expiresAt: pkgExpiresAt || undefined,
      paymentMethod: pkgPaymentMethod,
      applyTimbreFiscal,
    });
    showToast({
      type: 'success',
      title: L('Prepaid Package Issued', 'Forfait prépayé créé', 'تم إصدار الباقة'),
      message: `${created.packageName} (${created.totalSessions} ${L('sessions', 'séances', 'حصص')})`,
    });
    setPkgName('');
    setPkgPriceDzd('');
  };

  const openEditPackage = (pkg: SalonPrepaidPackage) => {
    if (isReadOnlyAuditor) return;
    setEditingPkg(pkg);
    setEditPkgName(pkg.packageName);
    setEditPkgRemaining(String(pkg.remainingSessions));
    setEditPkgExpiresAt(pkg.expiresAt ? pkg.expiresAt.slice(0, 10) : '');
    setEditPkgStatus(pkg.status);
  };

  const handleSavePackageEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !editingPkg) return;
    updateSalonPrepaidPackage(editingPkg.id, {
      packageName: editPkgName.trim() || editingPkg.packageName,
      remainingSessions: Math.max(0, parseInt(editPkgRemaining, 10) || 0),
      expiresAt: editPkgExpiresAt || undefined,
      status: editPkgStatus,
    });
    setEditingPkg(null);
  };

  const handleCreateGiftCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const selectedClient = gcClientId ? members.find((m) => m.id === gcClientId) : undefined;
    const recipient = gcRecipient.trim() || selectedClient?.fullName || '';
    if (!recipient) {
      showToast({
        type: 'warning',
        title: L('Recipient Required', 'Bénéficiaire requis', 'المستفيد مطلوب'),
        message: L('Enter the gift card recipient name.', 'Saisissez le nom du bénéficiaire.', 'أدخل اسم المستفيد.'),
      });
      return;
    }
    const parsedAmount = Math.max(0, parseFloat(gcAmountDzd) || 0);
    if (parsedAmount <= 0) {
      showToast({
        type: 'warning',
        title: L('Amount Required', 'Montant requis', 'المبلغ مطلوب'),
        message: L('Enter a positive gift card balance.', 'Saisissez un montant positif.', 'أدخل رصيداً موجباً للبطاقة.'),
      });
      return;
    }
    const gc = createSalonGiftCard({
      code: gcCode.trim() || undefined,
      recipientName: recipient,
      recipientPhone: gcPhone.trim() || selectedClient?.phoneNumber || undefined,
      purchaserName: selectedClient?.fullName,
      clientId: selectedClient?.id,
      amountDzd: parsedAmount,
      paymentMethod: gcPaymentMethod,
      applyTimbreFiscal,
    });
    showToast({
      type: 'success',
      title: L('Gift Card Issued', 'Carte Cadeau émise', 'تم إصدار بطاقة الهدية'),
      message: `${gc.code} · ${formatMoney(centimesToDzd(gc.initialCentimes), businessCurrency)}`,
    });
    setGcRecipient('');
    setGcPhone('');
    setGcAmountDzd('');
    setGcCode('');
    setGcClientId('');
  };

  const openEditGiftCard = (gc: SalonGiftCard) => {
    if (isReadOnlyAuditor) return;
    setEditingGc(gc);
    setEditGcRecipient(gc.recipientName);
    setEditGcPhone(gc.recipientPhone || '');
    setEditGcRemainingDzd(String(centimesToDzd(gc.remainingCentimes)));
    setEditGcExpiresAt(gc.expiresAt ? gc.expiresAt.slice(0, 10) : '');
    setEditGcStatus(gc.status);
  };

  const handleSaveGiftCardEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !editingGc) return;
    updateSalonGiftCard(editingGc.id, {
      recipientName: editGcRecipient.trim() || editingGc.recipientName,
      recipientPhone: editGcPhone.trim() || undefined,
      remainingCentimes: Math.max(0, dzdToCentimes(parseFloat(editGcRemainingDzd) || 0)),
      expiresAt: editGcExpiresAt || undefined,
      status: editGcStatus,
    });
    setEditingGc(null);
  };

  const handleStartDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isReadOnlyAuditor) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#17130F';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
    setHasDrawnSignature(true);
  };

  const handleMoveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isReadOnlyAuditor || !isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const handleClearCanvas = () => {
    if (isReadOnlyAuditor) return;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnSignature(false);
    setTypedSignature('');
  };

  const handlePhotoUpload = async (which: 'before' | 'after', file: File | null) => {
    if (isReadOnlyAuditor || !file) return;
    const res = await storageService.uploadScopedFile({
      bucket: 'expense-receipts',
      file,
      accountId: currentBranch?.accountId || account?.id,
      businessId: currentBranch?.businessId,
      branchId: currentBranch?.id,
      prefix: `salon_${which}`,
    });
    if (!res.success) {
      showToast({
        type: 'error',
        title: L('Upload Rejected', 'Téléversement refusé', 'تم رفض الرفع'),
        message: res.error || 'Invalid file',
      });
      return;
    }
    if (which === 'before') setBeforePhotoPath(res.storagePath);
    else setAfterPhotoPath(res.storagePath);
    showToast({
      type: 'success',
      title: L('Photo Attached', 'Photo attachée', 'تم إرفاق الصورة'),
      message: file.name,
    });
  };

  const handleSaveConsent = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const client = consClientMode === 'registered' ? members.find((m) => m.id === consClientId) : undefined;
    const resolvedClientName = client?.fullName || consClientName.trim();
    const service = servicesCatalog.find((s) => s.id === consServiceId);
    if (!resolvedClientName) {
      showToast({
        type: 'warning',
        title: L('Client Required', 'Cliente requise', 'العميلة مطلوبة'),
        message: L('Select or enter the client name.', 'Sélectionnez ou saisissez le nom de la cliente.', 'اختر أو أدخل اسم العميلة.'),
      });
      return;
    }

    let sigUrl = '';
    if (hasDrawnSignature && canvasRef.current) {
      sigUrl = canvasRef.current.toDataURL('image/png');
    } else if (typedSignature.trim()) {
      sigUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(`SIGNED:${typedSignature.trim()}`)}`;
    }

    if (!sigUrl || !allergiesAck) {
      showToast({
        type: 'warning',
        title: L('Signature & Allergy Ack Required', 'Signature & consentement requis', 'التوقيع وإقرار الحساسية مطلوبان'),
        message: L(
          'Please draw or type the client signature and confirm allergy acknowledgement.',
          'Signez sur le pad (ou tapez le nom) et cochez la confirmation allergies.',
          'يرجى التوقيع وتأكيد الإفصاح عن الحساسية.'
        ),
      });
      return;
    }

    const saved = saveSalonConsentForm({
      clientId: client?.id || consClientId || 'walkin',
      clientName: resolvedClientName,
      serviceId: service?.id,
      serviceName: service?.name || consProtocol.toUpperCase(),
      protocolType: consProtocol,
      medicalChecklist: checklist,
      allergiesAcknowledged: allergiesAck,
      signatureDataUrl: sigUrl,
      beforePhotoPath,
      afterPhotoPath,
    });
    showToast({
      type: 'success',
      title: L('Consent Form Signed', 'Consentement enregistré', 'تم حفظ نموذج الموافقة'),
      message: `${saved.clientName} · ${saved.serviceName}`,
    });
    handleClearCanvas();
    setBeforePhotoPath(undefined);
    setAfterPhotoPath(undefined);
  };

  if (mode === 'packages') {
    return (
      <div className="space-y-4">
        {isReadOnlyAuditor && (
          <div className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)] flex items-center gap-2 t-small text-[var(--muted)]">
            <Lock size={16} strokeWidth={2} aria-hidden="true" />
            <span>{L('Read-only audit mode: package and gift card mutations are locked.', 'Mode audit lecture seule : création et modifications verrouillées.', 'وضع التدقيق للقراءة فقط: التعديلات مقفلة.')}</span>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div data-sq="card" className="p-4 bg-[var(--card)] space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--atr-divider)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Package size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-label font-semibold text-[var(--ink)]">
                {L('Prepaid Treatment Packages', 'Forfaits & Cures Prépayées', 'الباقات المدفوعة مسبقاً')}
              </h3>
            </div>

            <form onSubmit={handleCreatePackage} className="space-y-3">
              <LabelSelect
                field="PackageClient"
                label={L('Client', 'Cliente', 'الزبونة')}
                value={pkgClientId}
                onChange={setPkgClientId}
                disabled={isReadOnlyAuditor}
                searchable
                options={members.map((m) => ({
                  value: m.id,
                  label: m.fullName,
                  sublabel: m.phoneNumber,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PackageName"
                label={L('Package Name', 'Intitulé du forfait', 'اسم الباقة')}
                value={pkgName}
                onChange={setPkgName}
                disabled={isReadOnlyAuditor}
                placeholder={L('e.g. 5 Keratin Blowouts', 'Ex: Cure 5 Brushings Kératine', 'مثال: باقة 5 جلسات كيراتين')}
                required
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-3 gap-2">
                <LabelInput
                  field="PackageSessions"
                  label={L('Sessions', 'Séances', 'الحصص')}
                  type="number"
                  min={1}
                  value={pkgSessions}
                  onChange={setPkgSessions}
                  disabled={isReadOnlyAuditor}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="PackagePrice"
                  label={L(`Price (${businessCurrency})`, `Tarif (${businessCurrency})`, `السعر (${businessCurrency})`)}
                  type="number"
                  min={0}
                  placeholder="18000"
                  value={pkgPriceDzd}
                  onChange={setPkgPriceDzd}
                  disabled={isReadOnlyAuditor}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="PackageCategory"
                  label={L('Category', 'Catégorie', 'الفئة')}
                  value={pkgCategory}
                  onChange={setPkgCategory}
                  disabled={isReadOnlyAuditor}
                  placeholder="Hair / Laser"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <LabelInput
                  field="PackageExpiry"
                  label={L('Expires On', 'Expiration', 'تاريخ الانتهاء')}
                  type="date"
                  value={pkgExpiresAt}
                  onChange={setPkgExpiresAt}
                  disabled={isReadOnlyAuditor}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <LabelSelect
                  field="PackagePaymentMethod"
                  label={L('Payment Method', 'Règlement', 'طريقة الدفع')}
                  value={pkgPaymentMethod}
                  onChange={(v) => setPkgPaymentMethod(v as 'Cash' | 'Card' | 'BankTransfer' | 'BaridiMob')}
                  disabled={isReadOnlyAuditor}
                  options={paymentMethodOptions}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <Button
                  type="submit"
                  tone="accent"
                  disabled={isReadOnlyAuditor}
                  leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {L('Issue Package', 'Créer Forfait', 'إصدار الباقة')}
                </Button>
              </div>
            </form>

            <div className="space-y-2 pt-2 border-t border-[var(--atr-divider)]">
              {packages.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No prepaid packages issued', 'Aucun forfait actif', 'لا توجد باقات نشطة')}
                  description={L('Create a multi-session bundle above.', 'Créez un forfait multi-séances ci-dessus.', 'أنشئ باقة متعددة الجلسات أعلاه.')}
                />
              ) : (
                packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="p-3 rounded-xl bg-[var(--panel)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="t-small font-semibold text-[var(--ink)] truncate">{pkg.packageName}</p>
                      <p className="t-cap text-[var(--muted)] truncate">
                        {pkg.clientName} · {pkg.remainingSessions}/{pkg.totalSessions}{' '}
                        {L('sessions left', 'séances restantes', 'حصة متبقية')}
                        {pkg.paymentMethod ? ` · ${pkg.paymentMethod}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <span className="t-small font-semibold text-[var(--brand-text)] block">
                          {formatMoney(centimesToDzd(pkg.priceCentimes), businessCurrency)}
                        </span>
                        <span className="t-cap uppercase font-semibold text-emerald-700 dark:text-emerald-400">
                          {pkg.status}
                        </span>
                      </div>
                      {!isReadOnlyAuditor && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPackage(pkg)}
                            aria-label={`Edit ${pkg.packageName}`}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                          >
                            <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSalonPrepaidPackage(pkg.id)}
                            aria-label={`Delete ${pkg.packageName}`}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div data-sq="card" className="p-4 bg-[var(--card)] space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--atr-divider)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Gift size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-label font-semibold text-[var(--ink)]">
                {L('Gift Cards & Vouchers', 'Cartes Cadeaux Salon', 'بطاقات الهدايا والقسائم')}
              </h3>
            </div>

            <form onSubmit={handleCreateGiftCard} className="space-y-3">
              <LabelSelect
                field="GiftCardClient"
                label={L('Linked Client (Optional)', 'Cliente associée (optionnel)', 'الزبونة المرتبطة (اختياري)')}
                value={gcClientId}
                onChange={(val) => {
                  setGcClientId(val);
                  const found = members.find((m) => m.id === val);
                  if (found) {
                    if (!gcRecipient.trim()) setGcRecipient(found.fullName);
                    if (!gcPhone.trim() && found.phoneNumber) setGcPhone(found.phoneNumber);
                  }
                }}
                disabled={isReadOnlyAuditor}
                searchable
                options={[
                  { value: '', label: L('Walk-in / External Recipient', 'Bénéficiaire externe / Passage', 'مستفيد خارجي / عابر') },
                  ...members.map((m) => ({
                    value: m.id,
                    label: m.fullName,
                    sublabel: m.phoneNumber,
                  })),
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <LabelInput
                  field="GiftCardRecipient"
                  label={L('Recipient Name *', 'Bénéficiaire *', 'اسم المستفيد *')}
                  value={gcRecipient}
                  onChange={setGcRecipient}
                  disabled={isReadOnlyAuditor}
                  required
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="GiftCardPhone"
                  label={L('Phone', 'Téléphone', 'الهاتف')}
                  value={gcPhone}
                  onChange={setGcPhone}
                  disabled={isReadOnlyAuditor}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <LabelInput
                  field="GiftCardAmount"
                  label={L(`Amount (${businessCurrency})`, `Montant (${businessCurrency})`, `الرصيد (${businessCurrency})`)}
                  type="number"
                  min={0}
                  placeholder="10000"
                  value={gcAmountDzd}
                  onChange={setGcAmountDzd}
                  disabled={isReadOnlyAuditor}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="GiftCardCode"
                  label={L('Code (Auto if blank)', 'Code (auto si vide)', 'الرمز (تلقائي إذا فارغ)')}
                  value={gcCode}
                  onChange={setGcCode}
                  disabled={isReadOnlyAuditor}
                  placeholder="GC-VIP-2026"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="flex items-end justify-between gap-2">
                <LabelSelect
                  field="GiftCardPaymentMethod"
                  label={L('Payment Method', 'Règlement', 'طريقة الدفع')}
                  value={gcPaymentMethod}
                  onChange={(v) => setGcPaymentMethod(v as 'Cash' | 'Card' | 'BankTransfer' | 'BaridiMob')}
                  disabled={isReadOnlyAuditor}
                  options={paymentMethodOptions}
                  width="100%"
                  height={38}
                  corner={10}
                />
                <Button
                  type="submit"
                  tone="accent"
                  disabled={isReadOnlyAuditor}
                  leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {L('Issue Card', 'Émettre', 'إصدار')}
                </Button>
              </div>
            </form>

            <div className="space-y-2 pt-2 border-t border-[var(--atr-divider)]">
              {giftCards.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Gift size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No gift cards issued', 'Aucune carte cadeau émise', 'لا توجد بطاقات هدايا')}
                  description={L('Issue a gift card balance above.', 'Émettez une carte cadeau ci-dessus.', 'أصدر بطاقة هدية أعلاه.')}
                />
              ) : (
                giftCards.map((gc) => (
                  <div
                    key={gc.id}
                    className="p-3 rounded-xl bg-[var(--panel)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="t-small font-semibold tabular-nums text-[var(--ink)] truncate">
                        {gc.code} · {gc.recipientName}
                      </p>
                      <p className="t-cap tabular-nums text-[var(--muted)] truncate">
                        {L('Balance:', 'Solde :', 'الرصيد:')} {formatMoney(centimesToDzd(gc.remainingCentimes), businessCurrency)} /{' '}
                        {formatMoney(centimesToDzd(gc.initialCentimes), businessCurrency)}
                        {gc.paymentMethod ? ` · ${gc.paymentMethod}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="t-cap uppercase font-semibold text-emerald-700 dark:text-emerald-400 mr-1">
                        {gc.status}
                      </span>
                      {!isReadOnlyAuditor && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditGiftCard(gc)}
                            aria-label={`Edit ${gc.code}`}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                          >
                            <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                          {gc.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => voidSalonGiftCard(gc.id)}
                              aria-label={`Void ${gc.code}`}
                              className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                            >
                              <Ban size={15} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteSalonGiftCard(gc.id)}
                            aria-label={`Delete ${gc.code}`}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Edit Package Modal */}
        <KineticModalShell
          isOpen={Boolean(editingPkg)}
          onClose={() => setEditingPkg(null)}
          maxWidthClass="max-w-md"
          zIndexClass="z-50"
          scrimClassName="bg-black/45"
        >
          {editingPkg && (
            <form
              onSubmit={handleSavePackageEdit}
              data-sq="panel"
              data-sq-border="solid"
              dir={isAr ? 'rtl' : 'ltr'}
              className="bg-[var(--atr-pop)] w-full border-0 [--sq-stroke:var(--sq-stroke-pop)] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between">
                <h3 className="t-card font-semibold text-[var(--ink)]">
                  {L('Edit Prepaid Package', 'Modifier le forfait', 'تعديل الباقة')}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="p-6 space-y-3">
                <LabelInput
                  field="EditPkgName"
                  label={L('Package Name', 'Intitulé', 'اسم الباقة')}
                  value={editPkgName}
                  onChange={setEditPkgName}
                  required
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    field="EditPkgRemaining"
                    label={L('Remaining Sessions', 'Séances restantes', 'الحصص المتبقية')}
                    type="number"
                    min={0}
                    max={editingPkg.totalSessions}
                    value={editPkgRemaining}
                    onChange={setEditPkgRemaining}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="EditPkgExpiry"
                    label={L('Expires On', 'Expiration', 'تاريخ الانتهاء')}
                    type="date"
                    value={editPkgExpiresAt}
                    onChange={setEditPkgExpiresAt}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <LabelSelect
                  field="EditPkgStatus"
                  label={L('Status', 'Statut', 'الحالة')}
                  value={editPkgStatus}
                  onChange={(v) => setEditPkgStatus(v as SalonPrepaidPackage['status'])}
                  options={[
                    { value: 'active', label: L('Active', 'Actif', 'نشط') },
                    { value: 'exhausted', label: L('Exhausted', 'Épuisé', 'منتهي الحصص') },
                    { value: 'expired', label: L('Expired', 'Expiré', 'منتهي الصلاحية') },
                    { value: 'refunded', label: L('Refunded', 'Remboursé', 'مسترجع') },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex justify-end gap-2">
                <Button type="button" tone="soft" onClick={() => setEditingPkg(null)}>
                  {L('Cancel', 'Annuler', 'إلغاء')}
                </Button>
                <Button type="submit" tone="accent">
                  {L('Save Changes', 'Enregistrer', 'حفظ التغييرات')}
                </Button>
              </div>
            </form>
          )}
        </KineticModalShell>

        {/* Edit Gift Card Modal */}
        <KineticModalShell
          isOpen={Boolean(editingGc)}
          onClose={() => setEditingGc(null)}
          maxWidthClass="max-w-md"
          zIndexClass="z-50"
          scrimClassName="bg-black/45"
        >
          {editingGc && (
            <form
              onSubmit={handleSaveGiftCardEdit}
              data-sq="panel"
              data-sq-border="solid"
              dir={isAr ? 'rtl' : 'ltr'}
              className="bg-[var(--atr-pop)] w-full border-0 [--sq-stroke:var(--sq-stroke-pop)] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between">
                <h3 className="t-card font-semibold text-[var(--ink)]">
                  {L('Edit Gift Card', 'Modifier la carte cadeau', 'تعديل بطاقة الهدية')} · {editingGc.code}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingGc(null)}
                  className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="p-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    field="EditGcRecipient"
                    label={L('Recipient', 'Bénéficiaire', 'المستفيد')}
                    value={editGcRecipient}
                    onChange={setEditGcRecipient}
                    required
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="EditGcPhone"
                    label={L('Phone', 'Téléphone', 'الهاتف')}
                    value={editGcPhone}
                    onChange={setEditGcPhone}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    field="EditGcBalance"
                    label={L(`Remaining (${businessCurrency})`, `Solde (${businessCurrency})`, `الرصيد (${businessCurrency})`)}
                    type="number"
                    min={0}
                    value={editGcRemainingDzd}
                    onChange={setEditGcRemainingDzd}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="EditGcExpiry"
                    label={L('Expires On', 'Expiration', 'تاريخ الانتهاء')}
                    type="date"
                    value={editGcExpiresAt}
                    onChange={setEditGcExpiresAt}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <LabelSelect
                  field="EditGcStatus"
                  label={L('Status', 'Statut', 'الحالة')}
                  value={editGcStatus}
                  onChange={(v) => setEditGcStatus(v as SalonGiftCard['status'])}
                  options={[
                    { value: 'active', label: L('Active', 'Active', 'نشطة') },
                    { value: 'redeemed', label: L('Redeemed', 'Utilisée', 'مستخدمة') },
                    { value: 'void', label: L('Voided', 'Annulée', 'ملغاة') },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex justify-end gap-2">
                <Button type="button" tone="soft" onClick={() => setEditingGc(null)}>
                  {L('Cancel', 'Annuler', 'إلغاء')}
                </Button>
                <Button type="submit" tone="accent">
                  {L('Save Changes', 'Enregistrer', 'حفظ التغييرات')}
                </Button>
              </div>
            </form>
          )}
        </KineticModalShell>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isReadOnlyAuditor && (
        <div className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)] flex items-center gap-2 t-small text-[var(--muted)]">
          <Lock size={16} strokeWidth={2} aria-hidden="true" />
          <span>{L('Read-only audit mode: signing and uploading consent documents is locked.', 'Mode audit lecture seule : signature et téléversement verrouillés.', 'وضع التدقيق للقراءة فقط: التوقيع والرفع مقفلان.')}</span>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-5">
        <form
          onSubmit={handleSaveConsent}
          data-sq="card"
          className="p-4 bg-[var(--card)] space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-[var(--atr-divider)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h3 className="t-label font-semibold text-[var(--ink)]">
              {L('Tattoo, Laser & Chemical Consent', 'Consentement Tatouage, Laser & Protocole', 'موافقة التجميل بالليزر والوشم')}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {members.length > 0 && consClientMode === 'registered' ? (
              <LabelSelect
                field="ConsentClient"
                label={L('Client', 'Cliente', 'الزبونة')}
                value={consClientId}
                onChange={(val) => {
                  setConsClientId(val);
                  const m = members.find((item) => item.id === val);
                  if (m) setConsClientName(m.fullName);
                }}
                disabled={isReadOnlyAuditor}
                searchable
                createLabel={L('Walk-in / Manual name', 'Cliente de passage (saisie libre)', 'زبونة عابرة (إدخال يدوي)')}
                onCreateNew={(typed) => {
                  setConsClientMode('walkin');
                  setConsClientId('');
                  setConsClientName(typed);
                }}
                options={members.map((m) => ({ value: m.id, label: m.fullName, sublabel: m.phoneNumber }))}
                width="100%"
                height={40}
                corner={12}
              />
            ) : (
              <div className="space-y-1">
                <LabelInput
                  field="ConsentClientManual"
                  label={L('Client Name *', 'Nom cliente *', 'اسم الزبونة *')}
                  value={consClientName}
                  onChange={setConsClientName}
                  disabled={isReadOnlyAuditor}
                  required
                  width="100%"
                  height={40}
                  corner={12}
                />
                {members.length > 0 && !isReadOnlyAuditor && (
                  <button
                    type="button"
                    onClick={() => {
                      setConsClientMode('registered');
                      setConsClientId(members[0]?.id || '');
                      setConsClientName(members[0]?.fullName || '');
                    }}
                    className="t-small font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                  >
                    {L('← Pick registered client', '← Choisir une cliente enregistrée', '← اختيار زبونة مسجلة')}
                  </button>
                )}
              </div>
            )}
            <LabelSelect
              field="ConsentProtocol"
              label={L('Protocol Type', 'Protocole', 'نوع البروتوكول')}
              value={consProtocol}
              onChange={(val) => setConsProtocol(val as SalonConsentProtocolType)}
              disabled={isReadOnlyAuditor}
              options={[
                { value: 'laser', label: 'Laser / Épilation' },
                { value: 'tattoo', label: 'Tatouage / Dermopigmentation' },
                { value: 'microblading', label: 'Microblading' },
                { value: 'chemical_peel', label: 'Peeling Chimique' },
                { value: 'keratin', label: 'Lissage Kératine / Tanin' },
                { value: 'general', label: 'Soin Spécifique' },
              ]}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          {servicesCatalog.length > 0 && (
            <LabelSelect
              field="ConsentService"
              label={L('Service', 'Prestation associée', 'الخدمة المرتبطة')}
              value={consServiceId}
              onChange={setConsServiceId}
              disabled={isReadOnlyAuditor}
              options={servicesCatalog.map((s) => ({ value: s.id, label: s.name }))}
              width="100%"
              height={40}
              corner={12}
            />
          )}

          <div className="p-3 rounded-xl bg-[var(--panel)] space-y-2">
            <p className="t-cap font-semibold uppercase tracking-wide text-[var(--muted)]">
              {L('Medical Screening Checklist', 'Questionnaire médical', 'الفحص الطبي والاحتياطات')}
            </p>
            {CONSENT_CHECKLIST_QUESTIONS.map((q) => (
              <label key={q.key} className="flex items-start gap-2 t-small text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isReadOnlyAuditor}
                  checked={Boolean(checklist[q.key])}
                  onChange={(e) => setChecklist((prev) => ({ ...prev, [q.key]: e.target.checked }))}
                  className="mt-1 rounded accent-[var(--pri)]"
                />
                <span>{isAr ? q.ar : isEn ? q.en : q.fr}</span>
              </label>
            ))}
            <label className="flex items-start gap-2 t-small font-semibold text-amber-800 dark:text-amber-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                disabled={isReadOnlyAuditor}
                checked={allergiesAck}
                onChange={(e) => setAllergiesAck(e.target.checked)}
                className="mt-1 rounded accent-[var(--pri)]"
              />
              <span>
                {L(
                  'Client confirmed all allergies & contraindications disclosed',
                  'La cliente certifie avoir déclaré ses allergies et contre-indications',
                  'أؤكد الإفصاح عن جميع الحساسيات وموانع الاستعمال'
                )}
              </span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="t-small font-medium text-[var(--ink)]">
                {L('Client Signature Pad', 'Signature électronique', 'التوقيع الإلكتروني')}
              </label>
              <button
                type="button"
                disabled={isReadOnlyAuditor}
                onClick={handleClearCanvas}
                className="inline-flex items-center gap-1 t-cap text-[var(--muted)] hover:text-black cursor-pointer disabled:opacity-40"
              >
                <Eraser size={16} strokeWidth={2} aria-hidden="true" /> {L('Clear', 'Effacer', 'مسح')}
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={380}
              height={110}
              data-testid="consent-signature-canvas"
              onPointerDown={handleStartDraw}
              onPointerMove={handleMoveDraw}
              onPointerUp={() => setIsDrawing(false)}
              onPointerLeave={() => setIsDrawing(false)}
              className={`w-full h-[110px] rounded-xl border border-dashed border-black/20 dark:border-white/20 bg-white touch-none ${
                isReadOnlyAuditor ? 'pointer-events-none opacity-60' : 'cursor-crosshair'
              }`}
            />
            <LabelInput
              field="TypedSignature"
              label={L('Or Typed Legal Name', 'Ou signature dactylographiée', 'أو كتابة الاسم للتوقيع')}
              value={typedSignature}
              onChange={setTypedSignature}
              disabled={isReadOnlyAuditor}
              placeholder={consClientName || 'Full Name'}
              width="100%"
              height={36}
              corner={10}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--chip)] t-cap font-medium ${isReadOnlyAuditor ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[#EAE3DB]'}`}>
              <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{beforePhotoPath ? 'Avant ✓' : L('Before Photo', 'Photo Avant', 'صورة قبل')}</span>
              <input
                type="file"
                accept="image/*"
                disabled={isReadOnlyAuditor}
                className="hidden"
                onChange={(e) => void handlePhotoUpload('before', e.target.files?.[0] || null)}
              />
            </label>
            <label className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--chip)] t-cap font-medium ${isReadOnlyAuditor ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[#EAE3DB]'}`}>
              <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{afterPhotoPath ? 'Après ✓' : L('After Photo', 'Photo Après', 'صورة بعد')}</span>
              <input
                type="file"
                accept="image/*"
                disabled={isReadOnlyAuditor}
                className="hidden"
                onChange={(e) => void handlePhotoUpload('after', e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <Button
            type="submit"
            tone="accent"
            disabled={isReadOnlyAuditor}
            leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {L('Sign & Archive Consent', 'Valider le consentement', 'حفظ التوقيع والموافقة')}
          </Button>
        </form>

        <div data-sq="card" className="p-4 bg-[var(--card)] space-y-3">
          <h3 className="t-label font-semibold text-[var(--ink)] pb-2 border-b border-[var(--atr-divider)]">
            {L(`Signed Consent Archive (${consentForms.length})`, `Archives Consentements (${consentForms.length})`, `سجل الموافقات الموقعة (${consentForms.length})`)}
          </h3>
          {consentForms.length === 0 ? (
            <EmptyState
              variant="compact"
              icon={<FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No signed consent forms yet', 'Aucun consentement archivé', 'لا توجد موافقات بعد')}
              description={L('Signed laser, tattoo, or chemical peel forms appear here.', 'Les décharges signées apparaîtront ici.', 'ستظهر نماذج الموافقة الموقعة هنا.')}
            />
          ) : (
            <div className="space-y-2.5">
              {consentForms.map((form) => (
                <div
                  key={form.id}
                  className="p-3 rounded-xl bg-[var(--panel)] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="t-small font-semibold text-[var(--ink)]">
                      {form.clientName} · {form.serviceName}
                    </p>
                    <p className="t-cap text-[var(--muted)]">
                      {form.protocolType.toUpperCase()} · {form.signedAt.slice(0, 10)}
                      {form.beforePhotoPath ? ' · Avant' : ''}
                      {form.afterPhotoPath ? ' · Après' : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full t-cap font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {L('Signed & Verified', 'Signé', 'موقّع وموثق')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

SalonPackagesConsentPanel.displayName = 'SalonPackagesConsentPanel';
