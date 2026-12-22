import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit2,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Button, notifyModalValidationError } from '@/atrium/core';
import {
  useAtriumActions,
  useAtriumSelector,
  selectCurrentMembersFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalBookingsFromState,
  shallowEqualObjects,
  showToast,
} from '../../../services/store';
import { isGymCourtOrResourceUnit } from '../../../utils/membershipDepth';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { ScreenPod } from '../../ui/kinetic/ScreenPod';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import type { RentableUnit, RentalBooking, UnifiedPaymentMethod } from '../../../types/index';

export const MembershipCourtsPanel: React.FC<{ language: string }> = ({ language }) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const currency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const { rentableUnits, rentalBookings, members } = useAtriumSelector(
    (s) => ({
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      members: selectCurrentMembersFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    createRentableUnit,
    updateRentableUnit,
    deleteRentableUnit,
    createRentalBooking,
    updateRentalBooking,
    deleteRentalBooking,
    checkInBooking,
    checkOutBooking,
    completeCourtBookingWithPayment,
  } = useAtriumActions();

  const courtUnits = useMemo(
    () => rentableUnits.filter((u) => isGymCourtOrResourceUnit(u)),
    [rentableUnits]
  );

  const courtUnitIds = useMemo(() => new Set(courtUnits.map((u) => u.id)), [courtUnits]);
  const courtBookings = useMemo(
    () => rentalBookings.filter((b) => courtUnitIds.has(b.unitId)),
    [rentalBookings, courtUnitIds]
  );

  const [isAddUnitOpen, setIsAddUnitOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<RentableUnit | null>(null);
  const [unitName, setUnitName] = useState('Padel Court 1');
  const [unitType, setUnitType] = useState<'court' | 'lane' | 'studio'>('court');
  const [hourlyRate, setHourlyRate] = useState('');

  const [isAddBookingOpen, setIsAddBookingOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<RentalBooking | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [renterName, setRenterName] = useState('');
  const [renterPhone, setRenterPhone] = useState('');
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('19:00');
  const [bookingAmount, setBookingAmount] = useState('');

  const [payingBooking, setPayingBooking] = useState<RentalBooking | null>(null);
  const [payMode, setPayMode] = useState<'pay_now' | 'bill_member'>('pay_now');
  const [payMethod, setPayMethod] = useState<UnifiedPaymentMethod>('cash');
  const [payMemberId, setPayMemberId] = useState('');

  const openAddUnitModal = () => {
    setEditingUnit(null);
    setUnitName('Padel Court 1');
    setUnitType('court');
    setHourlyRate('');
    setIsAddUnitOpen(true);
  };

  const openEditUnitModal = (unit: RentableUnit) => {
    setEditingUnit(unit);
    setUnitName(unit.name);
    setUnitType((unit.type as 'court' | 'lane' | 'studio') || 'court');
    setHourlyRate(String(unit.hourlyRate ?? unit.dailyRate ?? 0));
    setIsAddUnitOpen(true);
  };

  const openBookModal = (unitId?: string) => {
    const target = courtUnits.find((u) => u.id === unitId) || courtUnits[0];
    setEditingBooking(null);
    setSelectedUnitId(target?.id || '');
    setBookingAmount(
      target?.hourlyRate || target?.dailyRate
        ? String(target.hourlyRate || target.dailyRate)
        : ''
    );
    setRenterName(members[0]?.fullName || '');
    setRenterPhone(members[0]?.phoneNumber || '');
    setBookingDate(new Date().toISOString().slice(0, 10));
    setStartTime('18:00');
    setEndTime('19:00');
    setIsAddBookingOpen(true);
  };

  const openEditBookingModal = (bk: RentalBooking) => {
    setEditingBooking(bk);
    setSelectedUnitId(bk.unitId);
    setRenterName(bk.renterName);
    setRenterPhone(bk.renterPhone || '');
    setBookingDate(bk.startDateTime.slice(0, 10));
    setStartTime(bk.startDateTime.slice(11, 16) || '18:00');
    setEndTime(bk.endDateTime.slice(11, 16) || '19:00');
    setBookingAmount(String(bk.totalAmount || bk.baseAmount || 0));
    setIsAddBookingOpen(true);
  };

  const openPayModal = (bk: RentalBooking) => {
    const matched = members.find(
      (m) =>
        (bk.renterId && m.id === bk.renterId) ||
        (bk.renterPhone && m.phoneNumber === bk.renterPhone) ||
        m.fullName.toLowerCase() === bk.renterName.toLowerCase()
    );
    setPayingBooking(bk);
    setPayMode('pay_now');
    setPayMethod('cash');
    setPayMemberId(matched?.id || members[0]?.id || '');
  };

  const handleSaveUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!unitName.trim()) {
      notifyModalValidationError();
      return;
    }
    const rate = Math.max(0, parseFloat(hourlyRate) || 0);
    if (editingUnit) {
      updateRentableUnit(editingUnit.id, {
        name: unitName.trim(),
        description: `${unitType} · ${unitName.trim()}`,
        type: unitType as any,
        hourlyRate: rate,
        dailyRate: rate * 6,
      });
      showToast({
        type: 'success',
        title: L('Resource updated', 'Terrain / espace mis à jour', 'تم تحديث المرفق'),
        message: unitName.trim(),
      });
    } else {
      createRentableUnit({
        code: unitName.trim().slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CRT1',
        name: unitName.trim(),
        description: `${unitType} · ${unitName.trim()}`,
        type: unitType as any,
        capacity: unitType === 'court' ? 4 : 6,
        hourlyRate: rate,
        dailyRate: rate * 6,
        currency,
        status: 'Available',
        amenities: ['Lighting', 'Locker access'],
      });
      showToast({
        type: 'success',
        title: L('Resource added', 'Terrain / espace ajouté', 'تمت إضافة المرفق'),
        message: unitName.trim(),
      });
    }
    setEditingUnit(null);
    setIsAddUnitOpen(false);
  };

  const handleSaveBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const unit = courtUnits.find((u) => u.id === selectedUnitId);
    if (!unit || !renterName.trim()) {
      notifyModalValidationError();
      return;
    }
    const amount = Math.max(0, parseFloat(bookingAmount) || unit.hourlyRate || unit.dailyRate || 0);
    const startDt = `${bookingDate}T${startTime}:00`;
    const endDt = `${bookingDate}T${endTime}:00`;
    const diffHours = Math.max(
      1,
      Math.round(((Date.parse(endDt) - Date.parse(startDt)) / 3600000) * 10) / 10 || 1
    );
    const matchedMember = members.find(
      (m) => m.fullName.toLowerCase() === renterName.trim().toLowerCase()
    );
    if (editingBooking) {
      updateRentalBooking(editingBooking.id, {
        unitId: unit.id,
        unitName: unit.name,
        unitType: unit.type,
        renterId: matchedMember?.id || editingBooking.renterId,
        renterName: renterName.trim(),
        renterPhone: renterPhone.trim() || '—',
        startDateTime: startDt,
        endDateTime: endDt,
        durationHours: diffHours,
        baseAmount: amount,
        totalAmount: amount,
        balanceDue: Math.max(0, amount - Number(editingBooking.paidAmount || 0)),
      });
    } else {
      createRentalBooking({
        unitId: unit.id,
        unitName: unit.name,
        unitType: unit.type,
        renterId: matchedMember?.id || `walkin_${Date.now()}`,
        renterName: renterName.trim(),
        renterPhone: renterPhone.trim() || '—',
        purpose: `${unit.name} court reservation`,
        startDateTime: startDt,
        endDateTime: endDt,
        durationHours: diffHours,
        attendeeCount: unit.capacity || 2,
        baseAmount: amount,
        addonsAmount: 0,
        totalAmount: amount,
        depositAmount: 0,
        depositStatus: 'Pending',
        currency,
        status: 'Confirmed',
        paidAmount: 0,
        balanceDue: amount,
        addons: [],
        contractSigned: true,
      });
    }
    setEditingBooking(null);
    setIsAddBookingOpen(false);
  };

  const handleConfirmCourtPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !payingBooking) return;
    completeCourtBookingWithPayment(payingBooking.id, {
      mode: payMode,
      paymentMethod: payMethod,
      memberId: payMode === 'bill_member' ? payMemberId || undefined : undefined,
    });
    showToast({
      type: 'success',
      title:
        payMode === 'pay_now'
          ? L('Court payment settled', 'Règlement terrain encaissé', 'تم تحصيل حجز الملعب')
          : L('Billed to member balance', 'Facturé au solde membre', 'تم الترحيل إلى رصيد العضو'),
      message: `${payingBooking.unitName} · ${payingBooking.renterName}`,
    });
    setPayingBooking(null);
  };

  return (
    <div data-testid="membership-courts-panel" className="space-y-6">
      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--atr-divider)]">
          <h2 className="t-card font-semibold text-[var(--ink)]">
            {L('Courts, Lanes & Sports Resources', 'Terrains, Couloirs & Ressources', 'الملاعب والممرات والمرافق')}
          </h2>
          {!isReadOnlyAuditor && (
            <div className="flex items-center gap-2">
              <Button type="button" tone="soft" size={36} onClick={openAddUnitModal}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                {L('Add Court / Resource', 'Ajouter Terrain / Zone', 'إضافة ملعب / مرفق')}
              </Button>
              {courtUnits.length > 0 && (
                <Button type="button" tone="accent" size={36} onClick={() => openBookModal()}>
                  <Calendar size={16} strokeWidth={2} aria-hidden="true" className="mr-1" />
                  {L('Book Slot', 'Réserver créneau', 'حجز فترة')}
                </Button>
              )}
            </div>
          )}
        </div>

        {courtUnits.length === 0 ? (
          <div className="py-8">
            <KineticEmptyStateMotion motionKey="courts-empty">
              <EmptyState
                variant="compact"
                tone="neutral"
                icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={L('No sports courts configured yet', 'Aucun terrain ou ressource configuré', 'لا توجد ملاعب أو مرافق مضافة بعد')}
                description={L(
                  'Add your first padel court, pool lane, or studio to accept hourly bookings.',
                  'Ajoutez votre premier terrain de padel, couloir de nage ou studio pour ouvrir les réservations.',
                  'أضف أول ملعب بادل أو ممر سباحة لبدء الحجوزات بالساعة.'
                )}
                secondaryAction={
                  isReadOnlyAuditor
                    ? undefined
                    : {
                        label: L('Add Court / Resource', 'Ajouter Terrain', 'إضافة ملعب'),
                        icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: openAddUnitModal,
                      }
                }
              />
            </KineticEmptyStateMotion>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
            {courtUnits.map((unit) => {
              const activeBookings = courtBookings.filter(
                (b) => b.unitId === unit.id && (b.status === 'Confirmed' || b.status === 'CheckedIn')
              ).length;
              return (
                <div
                  key={unit.id}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--panel)] space-y-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="t-small font-semibold px-2.5 py-0.5 rounded-full bg-[var(--card)] text-[var(--ink)] uppercase">
                        {unit.type}
                      </span>
                      <span className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
                        {formatMoney(unit.hourlyRate || unit.dailyRate || 0, currency)}/h
                      </span>
                    </div>
                    <h3 className="t-label font-semibold text-[var(--ink)]">{unit.name}</h3>
                    <p className="t-cap text-[var(--muted)]">
                      {activeBookings} {L('upcoming booking(s)', 'réservation(s) active(s)', 'حجز نشط')}
                    </p>
                  </div>
                  {!isReadOnlyAuditor && (
                    <div className="flex items-center gap-2 pt-1">
                      <Button type="button" tone="soft" size={32} className="flex-1" onClick={() => openBookModal(unit.id)}>
                        {L('Book Slot', 'Réserver', 'حجز')}
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditUnitModal(unit)}
                        aria-label={L('Edit court', 'Modifier terrain', 'تعديل المرفق')}
                        className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                      >
                        <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRentableUnit(unit.id)}
                        aria-label={L('Delete court', 'Supprimer terrain', 'حذف المرفق')}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ScreenPod>

      {courtBookings.length > 0 && (
        <ScreenPod>
          <h3 className="t-card font-semibold text-[var(--ink)] mb-3">
            {L('Court & Resource Reservations', 'Réservations Terrains & Zones', 'سجل حجوزات الملاعب')}
          </h3>
          <div className="divide-y divide-[var(--atr-divider)]">
            {courtBookings.map((bk) => {
              const hasBalanceDue = (bk.balanceDue ?? Math.max(0, bk.totalAmount - (bk.paidAmount || 0))) > 0;
              return (
                <div
                  key={bk.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="t-small font-semibold text-[var(--ink)]">
                      {bk.unitName} · {bk.renterName}
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums">
                      {bk.startDateTime.replace('T', ' ').slice(0, 16)} → {bk.endDateTime.slice(11, 16)} ·{' '}
                      {formatMoney(bk.totalAmount, currency)}
                      {bk.paidAmount > 0 ? ` · ${L('Paid', 'Payé', 'مدفوع')}: ${formatMoney(bk.paidAmount, currency)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full t-small font-semibold ${
                        bk.status === 'Cancelled'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                          : bk.status === 'Completed'
                          ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                          : bk.status === 'CheckedIn'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}
                    >
                      {bk.status}
                    </span>
                    {!isReadOnlyAuditor && (
                      <>
                        {(bk.status === 'Confirmed' || bk.status === 'Tentative') && (
                          <button
                            type="button"
                            onClick={() => checkInBooking(bk.id)}
                            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/30 cursor-pointer"
                            title={L('Check-in', 'Arrivée', 'دخول')}
                            aria-label={L('Check-in booking', 'Enregistrer arrivée', 'تسجيل دخول الحجز')}
                          >
                            <LogIn size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                        {bk.status === 'CheckedIn' && (
                          <button
                            type="button"
                            onClick={() => checkOutBooking(bk.id)}
                            className="p-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/30 cursor-pointer"
                            title={L('Check-out', 'Fin créneau', 'خروج')}
                            aria-label={L('Check-out booking', 'Clôturer créneau', 'إنهاء الفترة')}
                          >
                            <LogOut size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                        {(bk.status === 'Confirmed' || bk.status === 'CheckedIn' || (bk.status === 'Completed' && hasBalanceDue)) && (
                          <button
                            type="button"
                            data-testid={`complete-pay-court-${bk.id}`}
                            onClick={() => openPayModal(bk)}
                            className="px-2 py-1 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 t-cap font-semibold inline-flex items-center gap-1 cursor-pointer"
                            aria-label={L('Complete & Pay', 'Clôturer & Encaisser', 'إتمام والدفع')}
                          >
                            <CreditCard size={14} strokeWidth={2} aria-hidden="true" />
                            <span>{L('Pay / Settle', 'Encaisser', 'تحصيل')}</span>
                          </button>
                        )}
                        {bk.status !== 'Cancelled' && bk.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => openEditBookingModal(bk)}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                            aria-label={L('Edit booking', 'Modifier réservation', 'تعديل الحجز')}
                          >
                            <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                        {(bk.status === 'Confirmed' || bk.status === 'Tentative') && (
                          <button
                            type="button"
                            onClick={() => updateRentalBooking(bk.id, { status: 'Cancelled' })}
                            className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30 cursor-pointer"
                            aria-label={L('Cancel booking', 'Annuler réservation', 'إلغاء الحجز')}
                          >
                            <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteRentalBooking(bk.id)}
                          className="p-1.5 rounded-lg text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          aria-label={L('Delete booking', 'Supprimer réservation', 'حذف الحجز')}
                        >
                          <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </ScreenPod>
      )}

      {/* Add / Edit Court Modal */}
      <KineticModalShell
        isOpen={isAddUnitOpen}
        onClose={() => {
          setEditingUnit(null);
          setIsAddUnitOpen(false);
        }}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {editingUnit
                ? L('Edit Court / Resource', 'Modifier Terrain / Zone', 'تعديل الملعب / المرفق')
                : L('Add Court / Resource', 'Nouveau Terrain / Zone', 'إضافة ملعب / مرفق')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingUnit(null);
                setIsAddUnitOpen(false);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="gym-court-unit-form"
            onSubmit={handleSaveUnit}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            <LabelInput
              field="courtName"
              label={L('Resource Name', 'Nom du terrain / zone', 'اسم الملعب أو المرفق')}
              value={unitName}
              onChange={setUnitName}
              required
            />
            <LabelSelect
              field="courtType"
              label={L('Type', 'Type', 'النوع')}
              value={unitType}
              onChange={(v) => setUnitType(v as any)}
              options={[
                { value: 'court', label: L('Padel / Tennis Court', 'Terrain Padel / Tennis', 'ملعب بادل / تنس') },
                { value: 'lane', label: L('Swimming Pool Lane', 'Couloir Piscine', 'ممر سباحة') },
                { value: 'studio', label: L('Private Studio / Zone', 'Studio / Ring Privé', 'استوديو / منطقة خاصة') },
              ]}
            />
            <LabelInput
              field="courtRate"
              label={`${L('Hourly Rate', 'Tarif horaire', 'السعر بالساعة')} (${currency})`}
              type="number"
              value={hourlyRate}
              onChange={setHourlyRate}
              required
            />
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setEditingUnit(null);
                setIsAddUnitOpen(false);
              }}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button type="submit" form="gym-court-unit-form" tone="accent" size={40}>
              {L('Save', 'Enregistrer', 'حفظ')}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Add / Edit Booking Modal */}
      <KineticModalShell
        isOpen={isAddBookingOpen}
        onClose={() => {
          setEditingBooking(null);
          setIsAddBookingOpen(false);
        }}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {editingBooking
                ? L('Edit Court Reservation', 'Modifier Réservation Terrain', 'تعديل حجز الملعب')
                : L('Book Court / Resource', 'Réserver Terrain / Zone', 'حجز ملعب أو مرفق')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingBooking(null);
                setIsAddBookingOpen(false);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="gym-court-booking-form"
            onSubmit={handleSaveBooking}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            <LabelSelect
              field="courtUnit"
              label={L('Court / Resource', 'Terrain / Ressource', 'الملعب / المرفق')}
              value={selectedUnitId}
              onChange={setSelectedUnitId}
              options={courtUnits.map((u) => ({ value: u.id, label: u.name }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <LabelInput
                field="renterName"
                label={L('Member / Guest', 'Adhérent / Client', 'العضو / الزبون')}
                value={renterName}
                onChange={setRenterName}
                required
              />
              <LabelInput
                field="renterPhone"
                label={L('Phone', 'Téléphone', 'الهاتف')}
                value={renterPhone}
                onChange={setRenterPhone}
              />
            </div>
            <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-3 gap-2">
              <LabelInput
                field="bkDate"
                label={L('Date', 'Date', 'التاريخ')}
                type="date"
                value={bookingDate}
                onChange={setBookingDate}
                required
              />
              <LabelInput
                field="bkStart"
                label={L('Start', 'Début', 'من')}
                type="time"
                value={startTime}
                onChange={setStartTime}
                required
              />
              <LabelInput
                field="bkEnd"
                label={L('End', 'Fin', 'إلى')}
                type="time"
                value={endTime}
                onChange={setEndTime}
                required
              />
            </div>
            <LabelInput
              field="bkAmount"
              label={`${L('Total', 'Montant', 'المبلغ')} (${currency})`}
              type="number"
              value={bookingAmount}
              onChange={setBookingAmount}
              required
            />
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setEditingBooking(null);
                setIsAddBookingOpen(false);
              }}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button type="submit" form="gym-court-booking-form" tone="accent" size={40} disabled={!selectedUnitId}>
              {editingBooking
                ? L('Save Changes', 'Mettre à jour', 'حفظ التعديلات')
                : L('Confirm Booking', 'Confirmer réservation', 'تأكيد الحجز')}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Complete & Pay / Bill Member Modal */}
      <KineticModalShell
        isOpen={Boolean(payingBooking)}
        onClose={() => setPayingBooking(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {payingBooking && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {L('Complete & Settle Booking', 'Clôturer & Encaisser le Créneau', 'إتمام وتحصيل حجز الملعب')}
              </h3>
              <button
                type="button"
                onClick={() => setPayingBooking(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="gym-court-pay-form" onSubmit={handleConfirmCourtPayment} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] p-3.5 space-y-1">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {payingBooking.unitName} · {payingBooking.renterName}
                </div>
                <div className="t-cap text-[var(--muted)] tabular-nums">
                  {L('Balance Due', 'Reste à payer', 'المبلغ المستحق')}:{' '}
                  <b className="text-[var(--brand-text)]">
                    {formatMoney(
                      payingBooking.balanceDue > 0
                        ? payingBooking.balanceDue
                        : Math.max(0, payingBooking.totalAmount - (payingBooking.paidAmount || 0)),
                      currency
                    )}
                  </b>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block t-cap font-semibold text-[var(--muted)]">
                  {L('Settlement Mode', 'Mode de règlement', 'طريقة التسوية')}
                </label>
                <LiveSegmentedControl
                  size="md"
                  fullWidth
                  value={payMode}
                  onValueChange={(v) => setPayMode(v as 'pay_now' | 'bill_member')}
                  options={[
                    { value: 'pay_now', label: L('Pay Now', 'Payer maintenant', 'دفع الآن') },
                    { value: 'bill_member', label: L('Bill Member Balance', 'Ajouter au solde membre', 'ترحيل لحساب العضو') },
                  ]}
                />
              </div>

              {payMode === 'pay_now' ? (
                <div className="space-y-1.5">
                  <label className="block t-cap font-semibold text-[var(--muted)]">
                    {L('Payment Method', 'Moyen de paiement', 'وسيلة الدفع')}
                  </label>
                  <LiveSegmentedControl
                    size="sm"
                    fullWidth
                    value={payMethod}
                    onValueChange={(v) => setPayMethod(v as UnifiedPaymentMethod)}
                    options={[
                      { value: 'cash', label: L('Cash', 'Espèces', 'نقداً') },
                      { value: 'cib', label: 'CIB' },
                      { value: 'baridimob', label: 'BaridiMob' },
                      { value: 'bank_transfer', label: L('Transfer', 'Virement', 'تحويل') },
                    ]}
                  />
                </div>
              ) : (
                <LabelSelect
                  field="courtBillMember"
                  label={L('Member Account', 'Compte adhérent', 'حساب العضو')}
                  value={payMemberId}
                  onChange={setPayMemberId}
                  options={members.map((m) => ({ value: m.id, label: `${m.fullName} (${m.phoneNumber})` }))}
                />
              )}
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button type="button" tone="soft" size={40} onClick={() => setPayingBooking(null)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </Button>
              <Button type="submit" form="gym-court-pay-form" tone="accent" size={40}>
                <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="me-1" />
                {L('Confirm', 'Valider', 'تأكيد')}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
};

