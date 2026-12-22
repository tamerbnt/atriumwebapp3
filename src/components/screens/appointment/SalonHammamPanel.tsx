import React, { useState, useMemo, useEffect } from 'react';
import { Sparkles, Users, AlertTriangle, Plus, CheckCircle2, Play, XCircle, Edit2, Trash2, CreditCard, Printer } from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentProductsFromState,
  selectCurrentSalonHammamSessionsFromState,
  selectCurrentStaffFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { HammamGenderBlock, HammamSessionStatus, Sale, SalonHammamSession } from '../../../types/index';
import { evaluateHammamSessionSlot } from '../../../utils/appointmentDepth';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { calculateArt317Timbre, formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticModalShell } from '../../ui/kinetic';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';

const DEFAULT_HAMMAM_CABINS = [
  { id: 'Hammam Émeraude', label: 'Hammam Émeraude', defaultCap: 6 },
  { id: 'Hammam Ambre', label: 'Hammam Ambre', defaultCap: 6 },
  { id: 'Cabine Royale Privée', label: 'Cabine Royale Privée', defaultCap: 2 },
];

const DEFAULT_HAMMAM_ADDONS = [
  { id: 'savon_noir', label: 'Savon Noir Beldi', priceDzd: 600 },
  { id: 'gommage_kessa', label: 'Gommage Gant Kessa', priceDzd: 1200 },
  { id: 'argile_ghassoul', label: 'Enveloppement Ghassoul', priceDzd: 1500 },
];

export const SalonHammamPanel: React.FC = React.memo(() => {
  const { hammamSessions, members, staff, products, currentBusinessConfig, language } = useAtriumSelector(
    (s) => ({
      hammamSessions: selectCurrentSalonHammamSessionsFromState(s),
      members: selectCurrentMembersFromState(s),
      staff: selectCurrentStaffFromState(s),
      products: selectCurrentProductsFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );
  const {
    createHammamSession,
    updateHammamSession,
    updateHammamSessionStatus,
    deleteHammamSession,
    checkoutHammamSession,
    reserveRewardRedemption,
    ensurePartyForEntity,
  } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const isAr = language === 'ar';
  const isEn = language === 'en';

  const configuredCabins = useMemo(() => {
    const custom = currentBusinessConfig?.categorySettings?.hammamCabins;
    if (Array.isArray(custom) && custom.length > 0) {
      return custom
        .map((c) => c.trim())
        .filter(Boolean)
        .map((name) => ({
          id: name,
          label: name,
          defaultCap: name.toLowerCase().includes('priv') || name.toLowerCase().includes('royal') ? 2 : 6,
        }));
    }
    return DEFAULT_HAMMAM_CABINS;
  }, [currentBusinessConfig?.categorySettings?.hammamCabins]);

  const configuredAddons = useMemo(() => {
    const custom = currentBusinessConfig?.categorySettings?.hammamAddons;
    if (Array.isArray(custom) && custom.length > 0) {
      return custom
        .filter((a) => a && a.name.trim())
        .map((a) => ({
          id: a.name.trim(),
          label: a.name.trim(),
          priceDzd: Math.max(0, Number(a.priceDzd || 0)),
        }));
    }
    return DEFAULT_HAMMAM_ADDONS;
  }, [currentBusinessConfig?.categorySettings?.hammamAddons]);

  const [cabinFilter, setCabinFilter] = useState('All');
  const cabinTransition = useTabTransition(cabinFilter, { kind: 'segmented' });
  const displayCabinFilter = cabinTransition.settledTab;
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [cabinName, setCabinName] = useState(configuredCabins[0]?.id || DEFAULT_HAMMAM_CABINS[0].id);
  const [genderBlock, setGenderBlock] = useState<HammamGenderBlock>('women');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [attendantId, setAttendantId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [bookedCount, setBookedCount] = useState('1');
  const [basePriceDzd, setBasePriceDzd] = useState('');
  const [selectedAddons, setSelectedAddons] = useState<string[]>(() =>
    configuredAddons[0] ? [configuredAddons[0].id] : []
  );

  const [checkoutSession, setCheckoutSession] = useState<SalonHammamSession | null>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<'Cash' | 'Card' | 'MemberBalance'>('Cash');
  const [checkoutDiscountDzd, setCheckoutDiscountDzd] = useState('0');
  const [checkoutTipDzd, setCheckoutTipDzd] = useState('0');
  const [checkoutRetailItems, setCheckoutRetailItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [lastHammamReceipt, setLastHammamReceipt] = useState<{
    session: SalonHammamSession;
    amountDzd: number;
    timbreDzd: number;
    paymentMethod: string;
  } | null>(null);

  useEffect(() => {
    if (configuredCabins.length > 0 && !configuredCabins.some((c) => c.id === cabinName)) {
      setCabinName(configuredCabins[0].id);
    }
  }, [configuredCabins, cabinName]);

  const cabinCapacity = useMemo(() => {
    if (genderBlock === 'private') return 2;
    return configuredCabins.find((c) => c.id === cabinName)?.defaultCap || 6;
  }, [cabinName, genderBlock, configuredCabins]);

  const addonsTotalDzd = useMemo(
    () =>
      selectedAddons.reduce((sum, id) => {
        const found = configuredAddons.find((a) => a.id === id || a.label === id);
        return sum + (found ? found.priceDzd : 0);
      }, 0),
    [selectedAddons, configuredAddons]
  );

  const sellableRetailProducts = useMemo(
    () => products.filter((p) => p.isActive !== false && Number(p.stockQuantity || 0) > 0),
    [products]
  );

  const checkoutRetailTotalDzd = useMemo(
    () =>
      checkoutRetailItems.reduce((sum, item) => {
        const prod = products.find((p) => p.id === item.productId);
        const unit = Number(prod?.price?.amount ?? 0);
        return sum + unit * item.quantity;
      }, 0),
    [checkoutRetailItems, products]
  );

  const slotCheck = useMemo(
    () =>
      evaluateHammamSessionSlot({
        existingSessions: editingSessionId
          ? hammamSessions.filter((s) => s.id !== editingSessionId)
          : hammamSessions,
        cabinName,
        genderBlock,
        date,
        startTime,
        endTime,
        requestedSeats: Math.max(1, parseInt(bookedCount, 10) || 1),
        cabinCapacity,
      }),
    [hammamSessions, editingSessionId, cabinName, genderBlock, date, startTime, endTime, bookedCount, cabinCapacity]
  );

  const filteredSessions = useMemo(
    () => hammamSessions.filter((s) => displayCabinFilter === 'All' || s.cabinName === displayCabinFilter),
    [hammamSessions, displayCabinFilter]
  );

  const handleToggleAddon = (addonId: string) => {
    setSelectedAddons((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleClientPick = (id: string) => {
    setSelectedClientId(id);
    const m = members.find((mem) => mem.id === id);
    if (m) {
      setClientName(m.fullName);
      setClientPhone(m.phoneNumber || '');
    }
  };

  const resetFormState = () => {
    setEditingSessionId(null);
    setClientName('');
    setClientPhone('');
    setSelectedClientId('');
    setAttendantId('');
    setBookedCount('1');
    setBasePriceDzd('');
  };

  const handleStartEdit = (sess: SalonHammamSession) => {
    if (isReadOnlyAuditor) return;
    setEditingSessionId(sess.id);
    setCabinName(sess.cabinName);
    setGenderBlock(sess.genderBlock);
    setSelectedClientId(sess.clientId || '');
    setClientName(sess.clientName);
    setClientPhone(sess.clientPhone || '');
    setAttendantId(sess.attendantId || '');
    setDate(sess.date);
    setStartTime(sess.startTime);
    setEndTime(sess.endTime);
    setBookedCount(String(sess.bookedCount || 1));
    const matchedIds = configuredAddons
      .filter((a) => sess.addons.includes(a.label) || sess.addons.includes(a.id))
      .map((a) => a.id);
    setSelectedAddons(matchedIds);
    const matchedAddonsSum = configuredAddons
      .filter((a) => matchedIds.includes(a.id))
      .reduce((sum, a) => sum + a.priceDzd, 0);
    setBasePriceDzd(String(Math.max(0, centimesToDzd(sess.priceCentimes || 0) - matchedAddonsSum)));
  };

  const handleCreateOrUpdateSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!clientName.trim()) {
      showToast({
        type: 'warning',
        title: isAr ? 'اسم الزبون مطلوب' : isEn ? 'Client Name Required' : 'Nom client requis',
        message: isAr ? 'أدخل اسم الزبون للحجز في الحمام' : isEn ? 'Enter client name to book a Hammam slot.' : 'Saisissez le nom du client pour réserver.',
      });
      return;
    }
    const attendant = staff.find((s) => s.id === attendantId);
    const addonsPayload = selectedAddons
      .map((id) => configuredAddons.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((a) => a.label);
    const totalPriceDzd = Math.max(0, Number(basePriceDzd || 0)) + addonsTotalDzd;

    if (editingSessionId) {
      updateHammamSession(editingSessionId, {
        cabinName,
        genderBlock,
        clientId: selectedClientId || undefined,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        attendantId: attendant?.id,
        attendantName: attendant?.fullName,
        date,
        startTime,
        endTime,
        capacity: cabinCapacity,
        bookedCount: Math.max(1, parseInt(bookedCount, 10) || 1),
        addons: addonsPayload,
        priceCentimes: dzdToCentimes(totalPriceDzd),
      });
      showToast({
        type: 'success',
        title: isAr ? 'تم تحديث الحجز' : isEn ? 'Hammam Session Updated' : 'Séance Hammam mise à jour',
        message: `${cabinName} · ${clientName.trim()}`,
      });
      resetFormState();
      return;
    }

    const res = createHammamSession({
      cabinName,
      genderBlock,
      clientId: selectedClientId || undefined,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim() || undefined,
      attendantId: attendant?.id,
      attendantName: attendant?.fullName,
      date,
      startTime,
      endTime,
      capacity: cabinCapacity,
      bookedCount: Math.max(1, parseInt(bookedCount, 10) || 1),
      addons: addonsPayload,
      priceDzd: totalPriceDzd,
    });

    if (!res.success) {
      showToast({
        type: 'error',
        title:
          res.error === 'GENDER_BLOCK_CONFLICT'
            ? isAr
              ? 'تعارض فترة النساء/الرجال'
              : isEn
              ? 'Gender Block Conflict'
              : 'Conflit bloc Femmes / Hommes'
            : isAr
            ? 'السعة ممتلئة'
            : isEn
            ? 'Cabin Capacity Full'
            : 'Capacité cabine atteinte',
        message: `${cabinName} (${startTime}-${endTime})`,
      });
      return;
    }

    showToast({
      type: 'success',
      title: isAr ? 'تم حجز الحمام' : isEn ? 'Hammam Session Booked' : 'Séance Hammam réservée',
      message: `${res.session.cabinName} · ${res.session.clientName}`,
    });
    resetFormState();
  };

  const handleConfirmHammamCheckout = () => {
    if (isReadOnlyAuditor || !checkoutSession) return;
    const applyTimbreFiscal = currentBusinessConfig?.applyTimbreFiscal !== false;
    const manualDiscountDzd = Math.max(0, Number(checkoutDiscountDzd || 0));
    const rewardDiscountDzd = Math.max(0, Number(rewardsDraft.totalDiscountDzd || 0));
    const tipAmountDzd = Math.max(0, Number(checkoutTipDzd || 0));

    const matchedMember = checkoutSession.clientId
      ? members.find((m) => m.id === checkoutSession.clientId)
      : undefined;
    let targetPartyId = rewardsDraft.resolvedPartyId || matchedMember?.crmPartyId;
    let reservedRedemptionId: string | undefined;

    if (rewardDiscountDzd > 0 || rewardsDraft.voucherId) {
      if (!targetPartyId) {
        targetPartyId = ensurePartyForEntity({
          sourceVertical: 'appointment_service',
          entityType: 'member',
          entityId: checkoutSession.clientId || `salon_ham_${checkoutSession.id}`,
          displayName: checkoutSession.clientName,
          phone: checkoutSession.clientPhone || matchedMember?.phoneNumber,
          email: matchedMember?.email,
        }).party.id;
      }
      const res = reserveRewardRedemption({
        partyId: targetPartyId,
        sourceDocType: 'salon_hammam_session',
        sourceDocId: checkoutSession.id,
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
      reservedRedemptionId = res.redemption.id;
    }

    let sale: Sale;
    try {
      sale = checkoutHammamSession(checkoutSession.id, checkoutMethod, {
        retailItems: checkoutRetailItems,
        tipAmountDzd,
        discountDzd: manualDiscountDzd + rewardDiscountDzd,
        partyId: targetPartyId,
        rewardRedemptionId: reservedRedemptionId,
        applyTimbreFiscal,
      });
    } catch {
      return;
    }
    setLastHammamReceipt({
      session: checkoutSession,
      amountDzd: sale.totalAmount,
      timbreDzd: sale.taxAmount || 0,
      paymentMethod: checkoutMethod,
    });
    setCheckoutSession(null);
    setCheckoutRetailItems([]);
    setCheckoutDiscountDzd('0');
    setCheckoutTipDzd('0');
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
  };

  const renderStatusLabel = (status: HammamSessionStatus) => {
    if (status === 'InSession') return isAr ? 'قيد الجلسة' : isEn ? 'In Session' : 'En séance';
    if (status === 'Completed') return isAr ? 'مكتملة' : isEn ? 'Completed' : 'Terminée';
    if (status === 'Cancelled') return isAr ? 'ملغاة' : isEn ? 'Cancelled' : 'Annulée';
    return isAr ? 'محجوزة' : isEn ? 'Booked' : 'Réservée';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-5">
      <form
        id="salon-hammam-session-form"
        onSubmit={handleCreateOrUpdateSession}
        data-sq="card"
        className="p-4 bg-[var(--card)] space-y-3 h-fit"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Sparkles size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h3 className="t-label font-semibold text-[var(--ink)]">
              {editingSessionId
                ? isAr ? 'تعديل حجز الحمام' : isEn ? 'Edit Hammam Booking' : 'Modifier Séance Hammam'
                : isAr ? 'حجز مقصورة الحمام والسبا' : isEn ? 'Book Hammam / Spa Cabin' : 'Réserver Cabine Hammam'}
            </h3>
          </div>
          <span className="t-cap tabular-nums px-2 py-0.5 rounded-full bg-[var(--chip)] text-[var(--ink)]">
            {isAr ? `السعة: ${cabinCapacity}` : isEn ? `Cap: ${cabinCapacity}` : `Cap: ${cabinCapacity} pl.`}
          </span>
        </div>

        <LabelSelect
          field="HammamCabin"
          label={isAr ? 'المقصورة' : isEn ? 'Cabin' : 'Cabine Hammam'}
          value={cabinName}
          onChange={setCabinName}
          options={configuredCabins.map((c) => ({ value: c.id, label: c.label }))}
          width="100%"
          height={40}
          corner={12}
        />

        <div className="space-y-1">
          <label className="t-small font-medium text-[var(--atr-ink-2)]">
            {isAr ? 'فترة الاستقبال' : isEn ? 'Gender Session Block' : 'Créneau Femmes / Hommes / Privé'}
          </label>
          <LiveSegmentedControl
            size="sm"
            value={genderBlock}
            onValueChange={(v) => setGenderBlock(v as HammamGenderBlock)}
            aria-label={isEn ? 'Gender Session Block' : 'Créneau genre'}
            options={[
              { value: 'women', label: isAr ? 'نساء' : isEn ? 'Women' : 'Femmes' },
              { value: 'men', label: isAr ? 'رجال' : isEn ? 'Men' : 'Hommes' },
              { value: 'private', label: isAr ? 'خاصة VIP' : isEn ? 'Private' : 'Privé' },
            ]}
          />
        </div>

        {members.length > 0 && (
          <LabelSelect
            field="HammamClientPick"
            label={isAr ? 'زبون مسجل (اختياري)' : isEn ? 'Registered Client (Optional)' : 'Cliente enregistrée (optionnel)'}
            value={selectedClientId}
            onChange={handleClientPick}
            searchable
            options={[
              { value: '', label: isAr ? 'إدخال يدوي / ضيف' : isEn ? 'Walk-in / Manual' : 'Saisie manuelle' },
              ...members.map((m) => ({ value: m.id, label: m.fullName, sublabel: m.phoneNumber })),
            ]}
            width="100%"
            height={40}
            corner={12}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <LabelInput
            field="HammamClientName"
            label={isAr ? 'اسم الزبون *' : isEn ? 'Client Name *' : 'Nom client *'}
            value={clientName}
            onChange={setClientName}
            required
            width="100%"
            height={40}
            corner={12}
          />
          <LabelInput
            field="HammamClientPhone"
            label={isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone'}
            value={clientPhone}
            onChange={setClientPhone}
            width="100%"
            height={40}
            corner={12}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <LabelInput
            field="HammamDate"
            label={isAr ? 'التاريخ' : isEn ? 'Date' : 'Date'}
            type="date"
            value={date}
            onChange={setDate}
            width="100%"
            height={40}
            corner={12}
          />
          <LabelInput
            field="HammamStart"
            label={isAr ? 'من' : isEn ? 'Start' : 'Début'}
            type="time"
            value={startTime}
            onChange={setStartTime}
            width="100%"
            height={40}
            corner={12}
          />
          <LabelInput
            field="HammamEnd"
            label={isAr ? 'إلى' : isEn ? 'End' : 'Fin'}
            type="time"
            value={endTime}
            onChange={setEndTime}
            width="100%"
            height={40}
            corner={12}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <LabelInput
            field="HammamSeats"
            label={isAr ? 'عدد الأماكن' : isEn ? 'Seats' : 'Places'}
            type="number"
            min={1}
            max={cabinCapacity}
            value={bookedCount}
            onChange={setBookedCount}
            width="100%"
            height={40}
            corner={12}
          />
          <LabelInput
            field="HammamBasePrice"
            label={isAr ? 'السعر الأساسي (دج)' : isEn ? 'Base Tariff (DZD)' : 'Tarif base (DZD)'}
            type="number"
            min={0}
            value={basePriceDzd}
            onChange={setBasePriceDzd}
            width="100%"
            height={40}
            corner={12}
          />
        </div>

        {staff.length > 0 && (
          <LabelSelect
            field="HammamAttendant"
            label={isAr ? 'المشرفة / الكياسة' : isEn ? 'Attendant / Kessala' : 'Praticienne / Kessala'}
            value={attendantId}
            onChange={setAttendantId}
            options={[
              { value: '', label: isAr ? 'غير محدد' : isEn ? 'Unassigned' : 'Non assignée' },
              ...staff.map((s) => ({ value: s.id, label: s.fullName })),
            ]}
            width="100%"
            height={40}
            corner={12}
          />
        )}

        <div className="space-y-1.5">
          <span className="t-small font-medium text-[var(--atr-ink-2)] block">
            {isAr ? 'الإضافات والعلاجات' : isEn ? 'Ritual Add-ons' : 'Options Rituel Hammam'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {configuredAddons.map((addon) => {
              const active = selectedAddons.includes(addon.id);
              return (
                <button
                  key={addon.id}
                  type="button"
                  onClick={() => handleToggleAddon(addon.id)}
                  className={`px-2.5 py-1.5 rounded-lg t-cap font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                      : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                  }`}
                >
                  {addon.label} (+{formatMoney(addon.priceDzd, businessCurrency)})
                </button>
              );
            })}
          </div>
        </div>

        {!slotCheck.allowed && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small flex items-start gap-2"
          >
            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
            <span>
              {slotCheck.reason === 'GENDER_BLOCK_CONFLICT'
                ? isAr
                  ? 'تعارض مع فترة مختلطة محجوزة في نفس التوقيت لهذه المقصورة.'
                  : isEn
                  ? 'Gender block conflict: this cabin already hosts another gender block in that window.'
                  : 'Conflit créneau : cette cabine est déjà réservée pour un autre bloc genre sur cet horaire.'
                : slotCheck.reason === 'INVALID_TIME_RANGE'
                ? isEn
                  ? 'End time must be after start time.'
                  : 'L’heure de fin doit être postérieure au début.'
                : isEn
                ? `Capacity exceeded (${slotCheck.remainingCapacity} remaining).`
                : `Capacité dépassée (${slotCheck.remainingCapacity} places restantes).`}
            </span>
          </div>
        )}

        <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--atr-divider)]">
          <div className="t-small tabular-nums">
            <span className="text-[var(--muted)]">{isEn ? 'Total:' : 'Total :'} </span>
            <span className="font-semibold text-[var(--brand-text)]">
              {formatMoney(Math.max(0, Number(basePriceDzd || 0)) + addonsTotalDzd, businessCurrency)}
            </span>
          </div>
          {!isReadOnlyAuditor && (
            <div className="flex items-center gap-2">
              {editingSessionId && (
                <Button type="button" tone="soft" size={36} onClick={resetFormState}>
                  {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
                </Button>
              )}
              <Button type="submit" tone="accent" disabled={!slotCheck.allowed} leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                {editingSessionId
                  ? isAr ? 'حفظ' : isEn ? 'Save' : 'Enregistrer'
                  : isAr ? 'تأكيد الحجز' : isEn ? 'Book Cabin' : 'Réserver'}
              </Button>
            </div>
          )}
        </div>
      </form>

      <div data-sq="card" className="p-4 bg-[var(--card)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h3 className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'جلسات الحمام والسبا' : isEn ? 'Hammam & Spa Cabin Sessions' : 'Planning Cabines Hammam & Spa'}
            </h3>
          </div>
          <LiveSegmentedControl
            size="sm"
            value={cabinFilter}
            onValueChange={setCabinFilter}
            onTransitionSettle={cabinTransition.notifySettled}
            aria-label={isEn ? 'Filter cabin' : 'Filtrer cabine'}
            options={[
              { value: 'All', label: isEn ? 'All' : 'Toutes' },
              ...configuredCabins.map((c) => ({ value: c.id, label: c.label.replace('Hammam ', '') })),
            ]}
          />
        </div>

        <TabTransitionPanel
          isSwitching={cabinTransition.isSwitching}
          revealKey={cabinTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset="collection_grid" />}
        >
        {filteredSessions.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={isAr ? 'لا توجد جلسات حمام مجدولة' : isEn ? 'No Hammam sessions yet' : 'Aucune séance Hammam planifiée'}
            description={
              isAr
                ? 'استخدم النموذج لحجز جلسة النساء أو الرجال أو المقصورة الخاصة.'
                : isEn
                ? 'Book a women, men, or private cabin ritual using the panel.'
                : 'Utilisez le panneau ci-contre pour réserver un créneau Femmes, Hommes ou Privé.'
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filteredSessions.map((sess) => (
              <div
                key={sess.id}
                className="p-3 rounded-xl bg-[var(--panel)] border border-black/5 dark:border-white/5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-label font-semibold text-[var(--ink)]">{sess.clientName}</span>
                    <span className="px-2 py-0.5 rounded-full t-cap font-semibold bg-[var(--pri)]/10 text-[var(--brand-text)]">
                      {sess.cabinName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full t-cap font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                      {sess.genderBlock === 'women'
                        ? isAr ? 'نساء' : isEn ? 'Women' : 'Femmes'
                        : sess.genderBlock === 'men'
                        ? isAr ? 'رجال' : isEn ? 'Men' : 'Hommes'
                        : isAr ? 'خاصة' : isEn ? 'Private' : 'Privé'}
                    </span>
                    <span className="t-cap tabular-nums text-[var(--muted)]">
                      {sess.bookedCount}/{sess.capacity} {isEn ? 'seats' : 'places'}
                    </span>
                  </div>
                  <p className="t-cap tabular-nums text-[var(--muted)]">
                    {sess.date} · {sess.startTime}–{sess.endTime}
                    {sess.attendantName ? ` · ${sess.attendantName}` : ''}
                    {sess.addons.length > 0 ? ` · ${sess.addons.join(', ')}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="t-label font-semibold tabular-nums text-[var(--brand-text)]">
                    {formatMoney(centimesToDzd(sess.priceCentimes), businessCurrency)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full t-cap font-semibold bg-black/5 dark:bg-white/10 text-[var(--ink)]">
                    {renderStatusLabel(sess.status)}
                  </span>
                  {sess.isPaid && (
                    <span className="px-2 py-0.5 rounded-full t-cap font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      {isAr ? 'مدفوعة' : isEn ? 'Paid' : 'Payé'}
                    </span>
                  )}
                  {!isReadOnlyAuditor && sess.status === 'Booked' && (
                    <Button
                      type="button"
                      size={32}
                      tone="soft"
                      onClick={() => updateHammamSessionStatus(sess.id, 'InSession')}
                      leading={<Play size={16} strokeWidth={2} aria-hidden="true" />}
                    >
                      {isEn ? 'Start' : 'Démarrer'}
                    </Button>
                  )}
                  {!isReadOnlyAuditor && sess.status === 'InSession' && (
                    <Button
                      type="button"
                      size={32}
                      tone="accent"
                      onClick={() => updateHammamSessionStatus(sess.id, 'Completed')}
                      leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                    >
                      {isEn ? 'Complete' : 'Terminer'}
                    </Button>
                  )}
                  {!isReadOnlyAuditor && !sess.isPaid && sess.status !== 'Cancelled' && (
                    <Button
                      type="button"
                      size={32}
                      tone="accent"
                      onClick={() => {
                        setCheckoutSession(sess);
                        setCheckoutMethod('Cash');
                        setCheckoutDiscountDzd('0');
                        setCheckoutTipDzd('0');
                        setCheckoutRetailItems([]);
                        setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
                      }}
                      leading={<CreditCard size={15} strokeWidth={2} aria-hidden="true" />}
                    >
                      {isAr ? 'تحصيل' : isEn ? 'Pay' : 'Encaisser'}
                    </Button>
                  )}
                  {sess.isPaid && (
                    <button
                      type="button"
                      onClick={() =>
                        setLastHammamReceipt({
                          session: sess,
                          amountDzd: centimesToDzd(sess.priceCentimes),
                          timbreDzd: 0,
                          paymentMethod: sess.paymentMethod || 'Cash',
                        })
                      }
                      aria-label={isEn ? 'Print receipt' : 'Imprimer reçu'}
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <Printer size={15} />
                    </button>
                  )}
                  {!isReadOnlyAuditor && sess.status !== 'Cancelled' && !sess.isPaid && (
                    <button
                      type="button"
                      onClick={() => handleStartEdit(sess)}
                      aria-label={isEn ? 'Edit session' : 'Modifier séance'}
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <Edit2 size={15} />
                    </button>
                  )}
                  {!isReadOnlyAuditor && (sess.status === 'Booked' || sess.status === 'InSession') && (
                    <button
                      type="button"
                      onClick={() => updateHammamSessionStatus(sess.id, 'Cancelled')}
                      aria-label={isEn ? 'Cancel Hammam session' : 'Annuler séance Hammam'}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                  {!isReadOnlyAuditor && !sess.isPaid && (
                    <button
                      type="button"
                      onClick={() => deleteHammamSession(sess.id)}
                      aria-label={isEn ? 'Delete Hammam session' : 'Supprimer séance Hammam'}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        </TabTransitionPanel>
      </div>

      <KineticModalShell
        isOpen={Boolean(checkoutSession)}
        onClose={() => setCheckoutSession(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {checkoutSession &&
          (() => {
            const baseDzd = centimesToDzd(checkoutSession.priceCentimes || 0);
            const manualDiscountDzd = Math.min(baseDzd + checkoutRetailTotalDzd, Math.max(0, Number(checkoutDiscountDzd || 0)));
            const tipDzd = Math.max(0, Number(checkoutTipDzd || 0));
            const netAfterManualDzd = Math.max(0, baseDzd + checkoutRetailTotalDzd - manualDiscountDzd + tipDzd);
            const rewardDiscountDzd = Math.min(netAfterManualDzd, Math.max(0, Number(rewardsDraft.totalDiscountDzd || 0)));
            const discountDzd = manualDiscountDzd + rewardDiscountDzd;
            const netBeforeTimbre = Math.max(0, netAfterManualDzd - rewardDiscountDzd);
            const applyTimbre = currentBusinessConfig?.applyTimbreFiscal !== false;
            const timbreDzd = applyTimbre && checkoutMethod === 'Cash' && netBeforeTimbre > 0 ? calculateArt317Timbre(netBeforeTimbre) : 0;
            const checkoutMember = checkoutSession.clientId
              ? members.find((m) => m.id === checkoutSession.clientId)
              : undefined;
            return (
              <div
                data-sq="panel"
                data-sq-border="solid"
                className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[88dvh] flex flex-col overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-[var(--atr-divider)] shrink-0">
                  <h3 className="t-card font-semibold text-[var(--ink)]">
                    {isAr ? 'تحصيل جلسة الحمام' : isEn ? 'Hammam Session Checkout' : 'Encaissement Séance Hammam'}
                  </h3>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
                  <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-4 t-cap space-y-2">
                    <div className="flex justify-between font-medium pb-2 border-b border-[var(--atr-divider)]">
                      <span>{checkoutSession.clientName}</span>
                      <span className="text-[var(--muted)]">{checkoutSession.cabinName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{isEn ? 'Hammam Tariff' : 'Prestation Hammam'}</span>
                      <span className="tabular-nums font-semibold">{formatMoney(baseDzd, businessCurrency)}</span>
                    </div>
                    {checkoutRetailTotalDzd > 0 && (
                      <div className="flex justify-between">
                        <span>{isEn ? 'Retail Products' : 'Produits Boutique'}</span>
                        <span className="tabular-nums font-semibold">+{formatMoney(checkoutRetailTotalDzd, businessCurrency)}</span>
                      </div>
                    )}
                    {discountDzd > 0 && (
                      <div className="flex justify-between text-[var(--ok-fg)]">
                        <span>{isEn ? 'Discount' : 'Remise'}</span>
                        <span className="tabular-nums">-{formatMoney(discountDzd, businessCurrency)}</span>
                      </div>
                    )}
                    {tipDzd > 0 && (
                      <div className="flex justify-between">
                        <span>{isEn ? 'Tip' : 'Pourboire'}</span>
                        <span className="tabular-nums">+{formatMoney(tipDzd, businessCurrency)}</span>
                      </div>
                    )}
                    {timbreDzd > 0 && (
                      <div className="flex justify-between text-amber-600">
                        <span>Timbre Art. 317</span>
                        <span className="tabular-nums">+{formatMoney(timbreDzd, businessCurrency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)] font-semibold t-label">
                      <span>Total Net</span>
                      <span className="text-[var(--brand-text)] tabular-nums">{formatMoney(netBeforeTimbre + timbreDzd, businessCurrency)}</span>
                    </div>
                  </div>

                  {sellableRetailProducts.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="t-small font-medium text-[var(--atr-ink-2)] block">
                        {isEn ? 'Retail Add-ons' : 'Produits additionnels'}
                      </span>
                      <div className="max-h-28 overflow-y-auto space-y-1">
                        {sellableRetailProducts.slice(0, 6).map((prod) => {
                          const existing = checkoutRetailItems.find((i) => i.productId === prod.id);
                          const qty = existing?.quantity || 0;
                          const unitPrice = Number(prod.price?.amount ?? 0);
                          return (
                            <div key={prod.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--panel)] t-cap">
                              <span className="truncate flex-1">{prod.name} · {formatMoney(unitPrice, businessCurrency)}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCheckoutRetailItems((prev) =>
                                      qty <= 1
                                        ? prev.filter((i) => i.productId !== prod.id)
                                        : prev.map((i) => (i.productId === prod.id ? { ...i, quantity: qty - 1 } : i))
                                    )
                                  }
                                  className="w-6 h-6 rounded bg-[var(--chip)] font-semibold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-5 text-center tabular-nums font-semibold">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCheckoutRetailItems((prev) =>
                                      existing
                                        ? prev.map((i) =>
                                            i.productId === prod.id
                                              ? { ...i, quantity: Math.min(Number(prod.stockQuantity || 0), qty + 1) }
                                              : i
                                          )
                                        : [...prev, { productId: prod.id, quantity: 1 }]
                                    )
                                  }
                                  className="w-6 h-6 rounded bg-[var(--pri)] text-[var(--on-pri)] font-semibold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <LabelInput
                      field="HammamDiscount"
                      label={isEn ? 'Discount' : 'Remise'}
                      type="number"
                      min={0}
                      value={checkoutDiscountDzd}
                      onChange={setCheckoutDiscountDzd}
                      width="100%"
                      height={38}
                      corner={12}
                    />
                    <LabelInput
                      field="HammamTip"
                      label={isEn ? 'Tip' : 'Pourboire'}
                      type="number"
                      min={0}
                      value={checkoutTipDzd}
                      onChange={setCheckoutTipDzd}
                      width="100%"
                      height={38}
                      corner={12}
                    />
                  </div>

                  <CheckoutRewardsWidget
                    partyId={checkoutMember?.crmPartyId}
                    phone={checkoutSession.clientPhone || checkoutMember?.phoneNumber}
                    grossPayableDzd={netAfterManualDzd}
                    value={rewardsDraft}
                    onChange={setRewardsDraft}
                    compact
                  />

                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={checkoutMethod}
                    onValueChange={(v) => setCheckoutMethod(v as 'Cash' | 'Card' | 'MemberBalance')}
                    options={[
                      { value: 'Cash', label: 'Espèces' },
                      { value: 'Card', label: 'CIB / BaridiMob' },
                      { value: 'MemberBalance', label: 'Avoir' },
                    ]}
                  />
                </div>
                <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex justify-end gap-2 shrink-0">
                  <Button type="button" tone="soft" size={40} onClick={() => setCheckoutSession(null)}>
                    {isEn ? 'Cancel' : 'Annuler'}
                  </Button>
                  <Button type="button" tone="accent" size={40} onClick={handleConfirmHammamCheckout}>
                    {isEn ? 'Confirm Payment' : 'Valider Encaissement'}
                  </Button>
                </div>
              </div>
            );
          })()}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(lastHammamReceipt)}
        onClose={() => setLastHammamReceipt(null)}
        language={language}
        format="80mm"
        docTypeKey="receipt"
        title={isEn ? 'Hammam Receipt' : 'Ticket Hammam & Spa'}
        subtitle={lastHammamReceipt?.session.cabinName}
        pages={
          lastHammamReceipt
            ? ([
                {
                  id: lastHammamReceipt.session.id,
                  title: isEn ? 'Hammam & Spa Receipt' : 'Reçu Hammam & Spa',
                  subtitle: `${lastHammamReceipt.session.date} ${lastHammamReceipt.session.startTime}`,
                  sections: [
                    {
                      rows: [
                        { label: 'Client', value: lastHammamReceipt.session.clientName },
                        { label: 'Cabine', value: lastHammamReceipt.session.cabinName },
                        { label: 'Mode', value: lastHammamReceipt.paymentMethod },
                        ...(lastHammamReceipt.timbreDzd > 0
                          ? [{ label: 'Timbre Art. 317', value: formatMoney(lastHammamReceipt.timbreDzd, businessCurrency) }]
                          : []),
                        { label: 'Total', value: formatMoney(lastHammamReceipt.amountDzd, businessCurrency) },
                      ],
                    },
                  ],
                  qrValue: `ATRIUM:HAMMAM:${lastHammamReceipt.session.id}`,
                },
              ] satisfies PrintSheetPage[])
            : []
        }
      />
    </div>
  );
});

SalonHammamPanel.displayName = 'SalonHammamPanel';
