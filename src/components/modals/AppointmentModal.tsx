import React, { useState, useEffect, useMemo } from 'react';
import {
  Phone,
  CheckCircle2,
  Play,
  CreditCard,
  Trash2,
  X,
  AlertTriangle,
  Copy,
  MessageCircle,
  FileCheck2,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from 'lucide-react';
import {
  selectCurrentAppointmentsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentSalonConsentFormsFromState,
  selectCurrentServicesFromState,
  selectCurrentStaffFromState,
  selectCurrentStylistSchedulesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import { Appointment, AppointmentStatus } from '../../types/index';
import { Modal } from '../ui/Modal';
import { SalonCheckoutModal } from './SalonCheckoutModal';
import { useRetainedModalValue } from '../ui/kinetic';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LabelTextarea } from '../ui/LabelTextarea';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { Button } from '@/atrium/core';
import { formatMoney, localizeStatus } from '../../utils/rules';
import { t, getLocalizedService, getLocalizedServiceCategory } from '../../utils/i18n';
import { centimesToDzd, dzdToCentimes } from '../../utils/money';
import {
  buildOnlineBookingLink,
  buildWhatsappBookingUrl,
  computeAppointmentEndTime,
  detectClientAllergyConflicts,
  evaluateDepositCancellationPolicy,
  evaluateStylistAvailability,
  timeStringToMinutes,
} from '../../utils/appointmentDepth';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../utils/modalDisclosure';
import { useIsReadOnlyAuditor } from '../../hooks/useIsReadOnlyAuditor';

interface AppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointment?: Appointment | null;
  initialDate?: string;
  initialTime?: string;
  initialStaffId?: string;
  initialClientId?: string;
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  appointment,
  initialDate,
  initialTime,
  initialStaffId,
  initialClientId,
}) => {
  const {
    createAppointment,
    updateAppointmentStatus,
    rescheduleAppointment,
    deleteAppointment,
    addMember,
    openSettingsTab,
    setScreen,
  } = useAtriumActions();
  const {
    account,
    members,
    staff,
    servicesCatalog,
    appointments,
    stylistSchedules,
    consentForms,
    currentBranch,
    currentBusinessConfig,
    language,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      members: selectCurrentMembersFromState(s),
      staff: selectCurrentStaffFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      appointments: selectCurrentAppointmentsFromState(s),
      stylistSchedules: selectCurrentStylistSchedulesFromState(s),
      consentForms: selectCurrentSalonConsentFormsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const slotIntervalMinutes =
    currentBusinessConfig?.categorySettings?.slotIntervalMinutes ?? 30;
  const defaultCancellationWindowHours =
    currentBusinessConfig?.categorySettings?.cancellationWindowHours ?? 24;
  const salonClosingTime =
    currentBusinessConfig?.categorySettings?.salonClosingTime || '20:00';
  const currency = currentBusinessConfig?.currency || 'DZD';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const retainedAppointment = useRetainedModalValue(isOpen ? appointment ?? null : null);
  const displayAppointment = isOpen ? appointment : retainedAppointment;
  const isEditing = !!displayAppointment;

  const [bookingMode, setBookingMode] = useState<'registered' | 'walkin'>('registered');
  const [selectedClientId, setSelectedClientId] = useState(() => appointment?.clientId || initialClientId || members[0]?.id || '');
  const [walkinName, setWalkinName] = useState(() => appointment?.clientName || '');
  const [walkinPhone, setWalkinPhone] = useState(() => appointment?.clientPhone || '');
  const [selectedServiceId, setSelectedServiceId] = useState(() => appointment?.serviceId || servicesCatalog[0]?.id || '');
  const [selectedStaffId, setSelectedStaffId] = useState(() => appointment?.staffId || initialStaffId || staff[0]?.id || '');
  const [date, setDate] = useState(() => appointment?.date || initialDate || new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState(() => appointment?.startTime || initialTime || '10:00');
  const [durationMinutes, setDurationMinutes] = useState(() => appointment?.durationMinutes ?? servicesCatalog[0]?.durationMinutes ?? 60);
  const [price, setPrice] = useState(() => (appointment?.price !== undefined ? String(appointment.price) : String(servicesCatalog[0]?.price ?? '')));
  const [status, setStatus] = useState<AppointmentStatus>(() => appointment?.status || 'Confirmed');
  const [notes, setNotes] = useState('');
  const [bookingChannel, setBookingChannel] = useState<'desk' | 'online' | 'whatsapp' | 'walkin'>('desk');
  const [depositDzd, setDepositDzd] = useState('0');
  const [cutoffHours, setCutoffHours] = useState(() => String(defaultCancellationWindowHours));
  const [allergyOverrideConfirmed, setAllergyOverrideConfirmed] = useState(false);

  // Unified SalonCheckoutModal open state + cancel confirmation state
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [confirmingCancelForfeit, setConfirmingCancelForfeit] = useState<'Cancelled' | 'NoShow' | null>(null);

  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showBookingPolicyDetails, setShowBookingPolicyDetails] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (appointment) {
      setSelectedClientId(appointment.clientId);
      setWalkinName(appointment.clientName);
      setWalkinPhone(appointment.clientPhone);
      setSelectedServiceId(appointment.serviceId);
      setSelectedStaffId(appointment.staffId);
      setDate(appointment.date);
      setStartTime(appointment.startTime);
      setDurationMinutes(appointment.durationMinutes);
      setPrice(appointment.price !== undefined ? String(appointment.price) : '');
      setStatus(appointment.status);
      setNotes(appointment.notes || '');
      setBookingChannel(appointment.bookingChannel || 'desk');
      setDepositDzd(String(appointment.depositCentimes ? centimesToDzd(appointment.depositCentimes) : 0));
      setCutoffHours(String(appointment.cancellationCutoffHours ?? defaultCancellationWindowHours));
      setAllergyOverrideConfirmed(Boolean(appointment.allergyOverrideConfirmed));
      setBookingMode('registered');
    } else {
      const today = initialDate || new Date().toISOString().split('T')[0];
      const start = initialTime || '10:00';
      const staffMember = initialStaffId
        ? staff.find((s) => s.id === initialStaffId)
        : staff[0];
      const service = servicesCatalog[0];
      const preselectedClient = initialClientId
        ? members.find((m) => m.id === initialClientId)
        : members[0];

      setDate(today);
      setStartTime(start);
      setSelectedStaffId(staffMember ? staffMember.id : staff[0]?.id || '');
      setSelectedServiceId(service ? service.id : '');
      setDurationMinutes(service ? service.durationMinutes : 60);
      setPrice(service ? String(service.price) : '0');
      setStatus('Confirmed');
      setNotes('');
      setWalkinName('');
      setWalkinPhone('');
      setBookingMode('registered');
      setBookingChannel('desk');
      setDepositDzd('0');
      setCutoffHours(String(defaultCancellationWindowHours));
      setAllergyOverrideConfirmed(false);
      setSelectedClientId(preselectedClient ? preselectedClient.id : initialClientId || '');
    }
    setShowCheckoutModal(false);
    setConfirmingCancelForfeit(null);
    setActionSuccessMessage(null);
    setConfirmingDelete(false);
    setShowBookingPolicyDetails(
      resolveInitialDisclosureState(Boolean(appointment), [
        appointment?.notes,
        appointment?.depositCentimes,
        appointment?.bookingChannel && appointment.bookingChannel !== 'desk' ? appointment.bookingChannel : '',
      ])
    );
  }, [appointment, isOpen, initialDate, initialTime, initialStaffId, initialClientId, staff, servicesCatalog, members, defaultCancellationWindowHours]);

  const startTimeOptions = useMemo(() => {
    const step = Math.max(15, Number(slotIntervalMinutes) || 30);
    const closingMins = Math.max(10 * 60, timeStringToMinutes(salonClosingTime));
    const list: string[] = [];
    for (let mins = 9 * 60; mins <= closingMins; mins += step) {
      const hh = String(Math.floor(mins / 60)).padStart(2, '0');
      const mm = String(mins % 60).padStart(2, '0');
      list.push(`${hh}:${mm}`);
    }
    if (startTime && !list.includes(startTime)) {
      list.push(startTime);
      list.sort();
    }
    return list;
  }, [slotIntervalMinutes, salonClosingTime, startTime]);

  const handleServiceChange = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    const service = servicesCatalog.find((s) => s.id === serviceId);
    if (service) {
      setDurationMinutes(service.durationMinutes);
      setPrice(String(service.price));
    }
  };

  const endTimeComputation = useMemo(
    () => computeAppointmentEndTime(startTime, durationMinutes),
    [startTime, durationMinutes]
  );
  const calculatedEndTime = endTimeComputation.endTime;

  const activeService = useMemo(
    () => servicesCatalog.find((s) => s.id === selectedServiceId) || null,
    [servicesCatalog, selectedServiceId]
  );
  const activeClient = useMemo(
    () => (bookingMode === 'registered' ? members.find((m) => m.id === selectedClientId) || null : null),
    [bookingMode, members, selectedClientId]
  );

  const stylistSchedule = useMemo(
    () => stylistSchedules.find((s) => s.staffId === selectedStaffId) || null,
    [stylistSchedules, selectedStaffId]
  );

  const availability = useMemo(
    () =>
      evaluateStylistAvailability({
        schedule: stylistSchedule,
        appointments,
        staffId: selectedStaffId,
        date,
        startTime,
        durationMinutes,
        excludeAppointmentId: appointment?.id,
        defaultClosingTime: salonClosingTime,
      }),
    [stylistSchedule, appointments, selectedStaffId, date, startTime, durationMinutes, appointment?.id, salonClosingTime]
  );

  const allergyConflict = useMemo(
    () => detectClientAllergyConflicts(activeClient, activeService),
    [activeClient, activeService]
  );

  const hasConsentSigned = useMemo(() => {
    if (!activeService?.requiresConsent || !activeClient) return true;
    return consentForms.some(
      (f) =>
        f.clientId === activeClient.id &&
        (f.serviceId === activeService.id || f.serviceName === activeService.name)
    );
  }, [activeService, activeClient, consentForms]);

  const cancellationPolicyPreview = useMemo(() => {
    if (!displayAppointment || displayAppointment.depositStatus !== 'held' || !displayAppointment.depositCentimes) {
      return null;
    }
    return evaluateDepositCancellationPolicy({
      appointment: {
        ...displayAppointment,
        cancellationCutoffHours:
          displayAppointment.cancellationCutoffHours ?? defaultCancellationWindowHours,
      },
      newStatus: status === 'NoShow' ? 'NoShow' : 'Cancelled',
    });
  }, [displayAppointment, status, defaultCancellationWindowHours]);

  const onlineBookingUrl = useMemo(
    () =>
      buildOnlineBookingLink({
        origin: typeof window !== 'undefined' ? window.location.origin : undefined,
        businessId: currentBranch?.businessId || '',
        branchId: currentBranch?.id || '',
        serviceId: selectedServiceId || undefined,
        staffId: selectedStaffId || undefined,
      }),
    [currentBranch?.businessId, currentBranch?.id, selectedServiceId, selectedStaffId]
  );

  const whatsappShareUrl = useMemo(() => {
    const cName = displayAppointment?.clientName || activeClient?.fullName || walkinName;
    const cPhone = displayAppointment?.clientPhone || activeClient?.phoneNumber || walkinPhone;
    return buildWhatsappBookingUrl({
      phone: cPhone || '',
      clientName: cName,
      businessName: currentBranch?.name || account?.fullName,
      serviceName: activeService?.name || displayAppointment?.serviceName,
      date,
      startTime,
      bookingLink: onlineBookingUrl,
    });
  }, [
    displayAppointment,
    activeClient,
    walkinName,
    walkinPhone,
    currentBranch?.name,
    account?.fullName,
    activeService?.name,
    date,
    startTime,
    onlineBookingUrl,
  ]);

  const handleCopyBookingLink = () => {
    navigator.clipboard?.writeText(onlineBookingUrl);
    showToast({
      type: 'success',
      title: isAr ? 'تم نسخ رابط الحجز' : isEn ? 'Booking Link Copied' : 'Lien de réservation copié',
      message: onlineBookingUrl,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;

    const parsedPrice = parseFloat(price);
    if (price.trim() === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'السعر مطلوب' : isEn ? 'Price Required' : 'Tarif requis',
        message: isAr
          ? 'يرجى إدخال سعر صالح للموعد'
          : isEn
          ? 'Please enter a valid appointment price.'
          : 'Veuillez saisir un tarif valide pour ce rendez-vous.',
      });
      return;
    }

    if (availability.issues.includes('APPOINTMENT_OVERLAP')) {
      showToast({
        type: 'error',
        title: isAr ? 'تعارض في الموعد' : isEn ? 'Stylist Double-Booked' : 'Chevauchement créneau',
        message: `${availability.overlappingAppointment?.clientName} (${availability.overlappingAppointment?.startTime}-${availability.overlappingAppointment?.endTime})`,
      });
      return;
    }

    if (allergyConflict.hasConflict && !allergyOverrideConfirmed) {
      showToast({
        type: 'warning',
        title: isAr ? 'تأكيد الحساسية مطلوب' : isEn ? 'Allergy Override Required' : 'Confirmation allergie requise',
        message: `${isEn ? 'Conflicts:' : 'Allergies détectées :'} ${allergyConflict.matchedKeywords.join(', ')}`,
      });
      return;
    }

    const service = activeService || {
      id: 'srv_custom',
      name: 'Custom Salon Service',
      price: parsedPrice,
    };
    const assignedStaff = staff.find((s) => s.id === selectedStaffId) || staff[0];
    if (!assignedStaff && !isEditing) {
      showToast({
        type: 'warning',
        title: isAr ? 'المختص مطلوب' : isEn ? 'Staff Required' : 'Praticien requis',
        message: isAr
          ? 'يرجى اختيار أو إضافة موظف قبل الحجز'
          : isEn
          ? 'Please select an available staff member.'
          : 'Veuillez sélectionner un praticien disponible.',
      });
      return;
    }

    let finalClientId = selectedClientId;
    let finalClientName = '';
    let finalClientPhone = '';

    if (bookingMode === 'walkin' && !isEditing) {
      if (!walkinName.trim() || !walkinPhone.trim()) {
        showToast({
          type: 'warning',
          title: isAr ? 'بيانات العميل مطلوبة' : isEn ? 'Client Details Required' : 'Coordonnées requises',
          message: isAr
            ? 'يرجى إدخال اسم العميل ورقم هاتفه'
            : isEn
            ? 'Please provide both client name and phone number.'
            : 'Veuillez saisir le nom et le téléphone du client.',
        });
        return;
      }
      finalClientName = walkinName.trim();
      finalClientPhone = walkinPhone.trim();

      const createdClient = addMember({
        fullName: finalClientName,
        email: `${finalClientName.toLowerCase().replace(/\s+/g, '.') || 'client'}@guest.dz`,
        phoneNumber: finalClientPhone,
        status: 'Active',
        startDate: date,
        expirationDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        remainingSessions: 99,
        gender: 'Female',
        source: 'Walk-in Salon',
        membershipPlanName: 'Walk-in Service',
        clientType: 'walkin',
        notes: `Salon client intake on ${date}`,
      });
      finalClientId = createdClient.id;
    } else {
      const client = members.find((m) => m.id === selectedClientId);
      finalClientName = client ? client.fullName : walkinName.trim();
      finalClientPhone = client ? client.phoneNumber : walkinPhone.trim();
    }

    const depositCentimesVal = dzdToCentimes(Math.max(0, parseFloat(depositDzd) || 0));
    const parsedCutoff = parseInt(cutoffHours, 10);
    const cutoffVal =
      cutoffHours.trim() === '' || !Number.isFinite(parsedCutoff)
        ? defaultCancellationWindowHours
        : Math.max(0, parsedCutoff);
    const effectiveChannel = bookingMode === 'walkin' ? 'walkin' : bookingChannel;

    try {
      if (isEditing && appointment) {
        rescheduleAppointment(
          appointment.id,
          date,
          startTime,
          calculatedEndTime,
          assignedStaff?.id,
          assignedStaff?.fullName,
          durationMinutes,
          {
            clientId: finalClientId || appointment.clientId,
            clientName: finalClientName || appointment.clientName,
            clientPhone: finalClientPhone || appointment.clientPhone,
            serviceId: service.id,
            serviceName: service.name,
            price: parsedPrice,
            notes,
            depositCentimes: depositCentimesVal > 0 ? depositCentimesVal : undefined,
            depositStatus:
              appointment.depositStatus && appointment.depositStatus !== 'none'
                ? appointment.depositStatus
                : depositCentimesVal > 0
                ? 'held'
                : 'none',
            cancellationCutoffHours: cutoffVal,
            bookingChannel: effectiveChannel,
            allergyOverrideConfirmed,
          }
        );
        if (status !== appointment.status) {
          if (status === 'Cancelled' || status === 'NoShow') {
            const decision = evaluateDepositCancellationPolicy({
              appointment: {
                ...appointment,
                cancellationCutoffHours:
                  appointment.cancellationCutoffHours ?? defaultCancellationWindowHours,
              },
              newStatus: status,
            });
            if (
              confirmingCancelForfeit !== status &&
              (!decision.outsideCutoffWindow || decision.depositStatus === 'forfeited')
            ) {
              setConfirmingCancelForfeit(status);
              return;
            }
          }
          updateAppointmentStatus(appointment.id, status);
          setConfirmingCancelForfeit(null);
        }
      } else if (assignedStaff) {
        createAppointment({
          clientId: finalClientId,
          clientName: finalClientName,
          clientPhone: finalClientPhone,
          staffId: assignedStaff.id,
          staffName: assignedStaff.fullName,
          serviceId: service.id,
          serviceName: service.name,
          date,
          startTime,
          endTime: calculatedEndTime,
          durationMinutes,
          price: parsedPrice,
          status,
          notes,
          depositCentimes: depositCentimesVal > 0 ? depositCentimesVal : undefined,
          depositStatus: depositCentimesVal > 0 ? 'held' : 'none',
          cancellationCutoffHours: cutoffVal,
          bookingChannel: effectiveChannel,
          allergyOverrideConfirmed,
        });
      }
      onClose();
    } catch {
      // Overlap toast already triggered by store
    }
  };

  const handleStartService = () => {
    if (!appointment || isReadOnlyAuditor) return;
    updateAppointmentStatus(appointment.id, 'InChair');
    setStatus('InChair');
    setActionSuccessMessage(t('toast_apt_seated_title', language));
    setTimeout(() => {
      onClose();
    }, 900);
  };

  const handleCancelBooking = () => {
    if (!appointment || isReadOnlyAuditor) return;
    const decision = evaluateDepositCancellationPolicy({
      appointment: {
        ...appointment,
        cancellationCutoffHours:
          appointment.cancellationCutoffHours ?? defaultCancellationWindowHours,
      },
      newStatus: 'Cancelled',
    });
    if (
      confirmingCancelForfeit !== 'Cancelled' &&
      (!decision.outsideCutoffWindow || decision.depositStatus === 'forfeited')
    ) {
      setConfirmingCancelForfeit('Cancelled');
      return;
    }
    updateAppointmentStatus(appointment.id, 'Cancelled');
    setStatus('Cancelled');
    setConfirmingCancelForfeit(null);
    onClose();
  };

  const handleDelete = () => {
    if (!appointment || isReadOnlyAuditor) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    deleteAppointment(appointment.id);
    setConfirmingDelete(false);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={isEditing ? t('apt_modal_title_edit', language) : t('apt_modal_title_new', language)}
      maxWidth="lg"
    >
      <div dir={isAr ? 'rtl' : 'ltr'} className="flex flex-col gap-[var(--s4,16px)]">
        {actionSuccessMessage && (
          <div
            data-sq="card"
            style={{ '--sq-stroke': '#A7F3D0' } as React.CSSProperties}
            className="p-[var(--s3,12px)] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 t-body flex items-center gap-[var(--icon-text-gap,8px)]"
          >
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{actionSuccessMessage}</span>
          </div>
        )}

        {/* Quick Action Bar & Share Actions for Existing Appointments */}
        {isEditing && (
          <div
            data-sq="card"
            className="p-[var(--s4,16px)] bg-[var(--hover)] flex flex-wrap items-center justify-between gap-[var(--s3,12px)]"
          >
            <div className="flex items-center gap-[var(--s2,8px)]">
              <span className="t-small text-[var(--muted)]">
                {t('members_status_col', language)}:
              </span>
              <span
                className={`h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] inline-flex items-center t-small rounded-full ${
                  status === 'InChair'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                    : status === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : status === 'Cancelled' || status === 'NoShow'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                    : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                }`}
              >
                {status === 'InChair' ? `• ${t('dash_salon_in_chair', language)}` : localizeStatus(status, language)}
              </span>
            </div>

            {!isReadOnlyAuditor && (
            <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
              {status !== 'InChair' && status !== 'Completed' && (
                <Button
                  type="button"
                  size={32}
                  tone="accent"
                  onClick={handleStartService}
                  leading={<Play size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {t('apt_seat_client', language)}
                </Button>
              )}

              {status !== 'Completed' && status !== 'Cancelled' && (
                <Button
                  type="button"
                  size={32}
                  tone="soft"
                  onClick={() => setShowCheckoutModal(true)}
                  leading={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {t('apt_checkout_pos', language)}
                </Button>
              )}

              {status !== 'Cancelled' && status !== 'Completed' && (
                <Button type="button" size={32} tone="ghost" onClick={handleCancelBooking}>
                  {t('action_cancel', language)}
                </Button>
              )}

              {confirmingDelete ? (
                <div
                  data-sq="ctl"
                  style={{ '--sq-stroke': '#FECDD3' } as React.CSSProperties}
                  className="flex items-center gap-[var(--s1,4px)] bg-rose-50 dark:bg-rose-950/60 px-[var(--s2,8px)] py-[var(--s1,4px)]"
                >
                  <button
                    type="button"
                    onClick={handleDelete}
                    data-sq="ctl-sm"
                    className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] t-small bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                  >
                    {isAr ? 'تأكيد الحذف' : isEn ? 'Confirm' : 'Confirmer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    aria-label={t('action_cancel', language)}
                    className="p-[var(--s1,4px)] text-[var(--muted)] hover:text-[var(--ink)] rounded-full cursor-pointer"
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label={t('apt_action_delete_title', language)}
                  className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] grid place-items-center text-[var(--muted)] hover:text-rose-600 dark:hover:text-rose-400 rounded-full hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                  title={t('apt_action_delete_title', language)}
                >
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
            )}
          </div>
        )}

        {/* Inline Deposit Forfeit / Late Cancellation Confirmation */}
        {isEditing && confirmingCancelForfeit && appointment && (
          <div
            data-sq="card"
            className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-700/50 space-y-3"
          >
            <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
              <AlertTriangle size={18} strokeWidth={2} className="shrink-0 mt-0.5" />
              <div className="space-y-1 t-small">
                <p className="font-semibold">
                  {isAr
                    ? 'تأكيد الإلغاء المتأخر'
                    : isEn
                    ? 'Confirm Cancellation & Deposit Policy'
                    : 'Confirmer l’annulation et la politique d’acompte'}
                </p>
                <p>
                  {appointment.depositStatus === 'held' && Number(appointment.depositCentimes || 0) > 0
                    ? isAr
                      ? `سيتم مصادرة العربون المحجوز (${formatMoney(centimesToDzd(appointment.depositCentimes || 0), currency)}).`
                      : isEn
                      ? `The held deposit (${formatMoney(centimesToDzd(appointment.depositCentimes || 0), currency)}) will be forfeited because this is within the cancellation cutoff.`
                      : `L’acompte détenu (${formatMoney(centimesToDzd(appointment.depositCentimes || 0), currency)}) sera conservé selon le délai d’annulation.`
                    : isAr
                    ? 'هذا الموعد ضمن مهلة الإلغاء المحددة.'
                    : isEn
                    ? 'This appointment is inside the salon cancellation cutoff window.'
                    : 'Ce rendez-vous se situe dans la fenêtre d’annulation du salon.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size={32}
                tone="soft"
                onClick={() => setConfirmingCancelForfeit(null)}
              >
                {isAr ? 'تراجع' : isEn ? 'Keep Booking' : 'Conserver'}
              </Button>
              <Button
                type="button"
                size={32}
                tone="accent"
                onClick={() => {
                  const target = confirmingCancelForfeit;
                  updateAppointmentStatus(appointment.id, target);
                  setStatus(target);
                  setConfirmingCancelForfeit(null);
                  onClose();
                }}
              >
                {confirmingCancelForfeit === 'NoShow'
                  ? isAr
                    ? 'تأكيد عدم الحضور'
                    : isEn
                    ? 'Confirm No-Show'
                    : 'Confirmer No-Show'
                  : isAr
                  ? 'تأكيد الإلغاء'
                  : isEn
                  ? 'Confirm Cancel'
                  : 'Confirmer l’annulation'}
              </Button>
            </div>
          </div>
        )}

        <SalonCheckoutModal
          isOpen={isEditing && showCheckoutModal}
          appointment={displayAppointment ?? null}
          onClose={() => setShowCheckoutModal(false)}
          allergyOverrideConfirmed={allergyOverrideConfirmed}
          zIndexClass="z-[10010]"
          onCompleted={() => {
            setStatus('Completed');
            setActionSuccessMessage(t('toast_apt_checkout_title', language));
            setTimeout(() => {
              onClose();
            }, 900);
          }}
        />

        <form onSubmit={handleSubmit} className="flex flex-col gap-[var(--s4,16px)]">
          {!isEditing && (
            <div className="flex flex-col gap-[var(--s2,8px)]">
              <div className="flex flex-wrap items-center justify-between gap-[var(--s3,12px)]">
                <label className="t-label text-[var(--ink)]">
                  {t('apt_field_intake_mode', language)}
                </label>
                <LiveSegmentedControl
                  size="sm"
                  value={bookingMode}
                  onValueChange={(val) => setBookingMode(val as 'registered' | 'walkin')}
                  aria-label={t('apt_field_intake_mode', language)}
                  options={[
                    { value: 'registered', label: t('apt_mode_registered', language) },
                    { value: 'walkin', label: t('apt_mode_walkin', language) },
                  ]}
                />
              </div>

              {bookingMode === 'registered' ? (
                <LabelSelect
                  field="SelectClient"
                  label={t('apt_field_registered_client', language)}
                  value={selectedClientId}
                  onChange={setSelectedClientId}
                  searchable
                  options={members.map((client) => ({
                    value: client.id,
                    label: client.fullName,
                    sublabel: `${client.phoneNumber} · ${client.membershipPlanName || 'Standard Client'}`,
                  }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
              ) : (
                <div
                  data-sq="card"
                  style={{ '--sq-stroke': 'rgba(251,191,36,0.35)' } as React.CSSProperties}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)] p-[var(--s3,12px)] bg-amber-50/50 dark:bg-amber-950/20"
                >
                  <LabelInput
                    field="Walk-in Client Name"
                    label={t('apt_field_walkin_name', language)}
                    value={walkinName}
                    onChange={setWalkinName}
                    width="100%"
                    height={40}
                    corner={12}
                    required={bookingMode === 'walkin'}
                  />
                  <LabelInput
                    field="Phone Number"
                    label={t('apt_field_phone', language)}
                    type="tel"
                    value={walkinPhone}
                    onChange={setWalkinPhone}
                    width="100%"
                    height={40}
                    corner={12}
                    required={bookingMode === 'walkin'}
                  />
                </div>
              )}
            </div>
          )}

          {isEditing && (
            <div
              data-sq="card"
              className="p-[var(--s3,12px)] bg-[var(--hover)] flex flex-col gap-[var(--s3,12px)]"
            >
              <div className="flex items-center justify-between gap-[var(--s3,12px)]">
                <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                  <p className="t-small text-[var(--muted)]">
                    {t('apt_booked_client', language)}
                  </p>
                  <p className="t-card font-semibold text-[var(--ink)]">
                    {activeClient?.fullName || displayAppointment?.clientName}
                  </p>
                </div>
                <span className="t-cap text-[var(--muted)] flex items-center gap-[var(--s1,4px)] tabular-nums">
                  <Phone size={20} strokeWidth={1.8} aria-hidden="true" /> {activeClient?.phoneNumber || displayAppointment?.clientPhone}
                </span>
              </div>
              {!isReadOnlyAuditor && members.length > 0 && (
                <LabelSelect
                  field="EditSelectClient"
                  label={t('apt_field_registered_client', language)}
                  value={selectedClientId}
                  onChange={setSelectedClientId}
                  searchable
                  options={[
                    ...(!members.some((m) => m.id === selectedClientId) && displayAppointment
                      ? [{ value: displayAppointment.clientId, label: displayAppointment.clientName, sublabel: displayAppointment.clientPhone }]
                      : []),
                    ...members.map((client) => ({
                      value: client.id,
                      label: client.fullName,
                      sublabel: `${client.phoneNumber} · ${client.membershipPlanName || 'Standard'}`,
                    })),
                  ]}
                  width="100%"
                  height={38}
                  corner={10}
                />
              )}
            </div>
          )}

          {/* Treatment / Service & Assigned Stylist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelSelect
              field="TreatmentService"
              label={t('apt_field_treatment', language)}
              value={selectedServiceId}
              onChange={handleServiceChange}
              options={servicesCatalog.map((service) => {
                const loc = getLocalizedService(service, language);
                return {
                  value: service.id,
                  label: loc.name,
                  sublabel: `[${getLocalizedServiceCategory(service.category, language)}] ${service.durationMinutes} mins · ${formatMoney(service.price, currency)}`,
                };
              })}
              searchable
              emptyActionLabel={
                isAr
                  ? '+ إضافة خدمة في الإعدادات'
                  : isEn
                  ? '+ Add Service in Settings'
                  : '+ Ajouter une prestation (Paramètres)'
              }
              onEmptyAction={() => {
                onClose();
                openSettingsTab('formules', 'formules_plans');
              }}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="AssignedStylist"
              label={t('apt_field_stylist', language)}
              value={selectedStaffId}
              onChange={setSelectedStaffId}
              options={staff.map((s) => ({
                value: s.id,
                label: s.fullName,
                sublabel: s.role,
              }))}
              emptyActionLabel={
                isAr
                  ? '+ إضافة عضو فريق'
                  : isEn
                  ? '+ Add Team Member'
                  : '+ Ajouter un membre (Équipe)'
              }
              onEmptyAction={() => {
                onClose();
                setScreen('staff');
              }}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          {/* Date, StartTime, Duration (editable), EndTime */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--s3,12px)] items-end">
            <LabelInput
              field="AppointmentDate"
              label={t('apt_field_date', language)}
              type="date"
              value={date}
              onChange={setDate}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="StartTime"
              label={t('apt_field_start_time', language)}
              value={startTime}
              onChange={setStartTime}
              options={startTimeOptions}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="DurationMinutes"
              label={isAr ? 'المدة (دقيقة)' : isEn ? 'Duration (min)' : 'Durée (min)'}
              type="number"
              min={5}
              step={5}
              value={String(durationMinutes)}
              onChange={(val) => setDurationMinutes(Math.max(5, parseInt(val, 10) || 30))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="EstimatedEnd"
              label={t('apt_field_estimated_end', language)}
              type="text"
              value={calculatedEndTime}
              onChange={() => {}}
              disabled
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          {/* Availability & Conflict Banner */}
          {!availability.available && (
            <div
              role="alert"
              data-testid="apt-availability-warning"
              data-atr-advisory={availability.issues.includes('APPOINTMENT_OVERLAP') ? undefined : 'true'}
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small space-y-1"
            >
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {availability.issues.includes('APPOINTMENT_OVERLAP')
                    ? isEn
                      ? `Double-booking blocked: conflicts with ${availability.overlappingAppointment?.clientName} (${availability.overlappingAppointment?.startTime}-${availability.overlappingAppointment?.endTime}).`
                      : `Chevauchement détecté : conflit avec ${availability.overlappingAppointment?.clientName} (${availability.overlappingAppointment?.startTime}-${availability.overlappingAppointment?.endTime}).`
                    : isEn
                    ? 'Stylist Schedule Warning'
                    : 'Alerte Disponibilité Praticienne'}
                </span>
              </div>
              {availability.issues.includes('EXCEEDS_CLOSING_TIME') && (
                <p className="t-cap">
                  {isEn
                    ? `Ends at ${availability.closingCheck.endTime}, past closing time (${availability.closingCheck.closingTime}).`
                    : `Fin prévue à ${availability.closingCheck.endTime}, après la fermeture (${availability.closingCheck.closingTime}).`}
                </p>
              )}
              {availability.issues.includes('TIME_OFF') && (
                <p className="t-cap">{isEn ? 'Stylist is marked on time-off on this date.' : 'La praticienne est en congé à cette date.'}</p>
              )}
              {availability.issues.includes('DAY_OFF') && (
                <p className="t-cap">{isEn ? 'Selected day is marked as Day Off for this stylist.' : 'Jour de repos hebdomadaire pour cette praticienne.'}</p>
              )}
              {availability.issues.includes('IN_BREAK_WINDOW') && (
                <p className="t-cap">{isEn ? 'Overlaps stylist break window.' : 'Chevauche la pause déjeuner de la praticienne.'}</p>
              )}
              {availability.issues.includes('OUTSIDE_WORKING_HOURS') && (
                <p className="t-cap">{isEn ? 'Outside stylist configured shift hours.' : 'Hors des horaires de travail configurés.'}</p>
              )}
            </div>
          )}

          {/* Allergy Conflict Guard */}
          {allergyConflict.hasConflict && (
            <div
              role="alert"
              data-testid="apt-allergy-alert"
              data-atr-advisory={allergyOverrideConfirmed ? 'true' : undefined}
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 space-y-2"
            >
              <div className="flex items-center gap-2 t-small font-semibold">
                <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {isEn ? 'Client Allergy Alert:' : 'Alerte Allergie Cliente :'}{' '}
                  {allergyConflict.matchedKeywords.join(', ')}
                </span>
              </div>
              <label className="flex items-center gap-2 t-cap font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allergyOverrideConfirmed}
                  onChange={(e) => setAllergyOverrideConfirmed(e.target.checked)}
                  className="rounded accent-[var(--pri)]"
                />
                <span>
                  {isEn
                    ? 'Confirm practitioner verified patch test / approved override'
                    : 'Confirmer vérification patch-test / dérogation praticienne'}
                </span>
              </label>
            </div>
          )}

          {/* Consent Warning when service requires consent */}
          {activeService?.requiresConsent && !hasConsentSigned && (
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 t-small flex items-center gap-2">
              <FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>
                {isEn
                  ? 'This treatment requires a signed consent form (Services → Tattoo & Laser Consent).'
                  : 'Ce soin requiert une décharge signée (Soins → Consentement Tatouage & Laser).'}
              </span>
            </div>
          )}

          {/* Price, Status, Channel, Deposit & Cutoff */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)] items-end">
            <LabelInput
              field="Price"
              label={t('apt_field_price', language)}
              type="number"
              min={0}
              step={500}
              placeholder="4500"
              value={price}
              onChange={setPrice}
              width="100%"
              height={40}
              corner={12}
              required
            />
            <LabelSelect
              field="BookingStatus"
              label={t('apt_field_booking_status', language)}
              value={status}
              onChange={(val) => setStatus(val as AppointmentStatus)}
              options={[
                { value: 'Booked', label: localizeStatus('Booked', language) },
                { value: 'Confirmed', label: t('apt_status_confirmed', language) },
                { value: 'InChair', label: t('apt_status_inchair', language) },
                { value: 'Completed', label: t('apt_status_completed', language) },
                { value: 'Cancelled', label: t('apt_status_cancelled', language) },
                { value: 'NoShow', label: t('apt_status_noshow', language) },
              ]}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          {/* Collapsible Channel, Deposit, Policy & Notes */}
          <div className="border-t border-[var(--atr-divider)] pt-[var(--s3,12px)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              data-sq="ctl"
              data-sq-border="none"
              data-testid="apt-modal-policy-toggle"
              aria-expanded={showBookingPolicyDetails}
              onClick={() => setShowBookingPolicyDetails((prev) => !prev)}
              className="w-full flex items-center justify-between gap-[var(--s3,12px)] p-[var(--s3,12px)] bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
                <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--brand-text)] shrink-0" />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)]">
                    {isAr ? 'القناة، العربون، سياسة الإلغاء والملاحظات' : isEn ? 'Deposit, Channel, Cutoff & Notes' : 'Acompte, Canal, Délai & Notes'}
                  </span>
                  {!showBookingPolicyDetails && (
                    <span className="t-cap text-[var(--text-2)] truncate tabular-nums">
                      {formatDisclosureSummary(
                        [
                          { label: bookingMode === 'walkin' ? 'Walk-in' : bookingChannel, active: true },
                          { label: isEn ? 'Deposit' : 'Acompte', value: Number(depositDzd) > 0 ? `${depositDzd} ${currency}` : undefined },
                          { label: isEn ? 'Notes' : 'Notes', value: notes || undefined },
                        ],
                        isEn ? 'Standard booking policy' : 'Paramètres standards'
                      )}
                    </span>
                  )}
                </div>
              </div>
              {showBookingPolicyDetails ? (
                <ChevronUp size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
              ) : (
                <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--muted)] shrink-0" />
              )}
            </button>

            {showBookingPolicyDetails && (
              <div className="flex flex-col gap-[var(--s3,12px)] animate-in fade-in duration-150">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)] items-end">
                  <LabelSelect
                    field="BookingChannel"
                    label={isEn ? 'Booking Channel' : 'Canal de réservation'}
                    value={bookingMode === 'walkin' ? 'walkin' : bookingChannel}
                    onChange={(v) => setBookingChannel(v as 'desk' | 'online' | 'whatsapp' | 'walkin')}
                    options={[
                      { value: 'desk', label: isEn ? 'Reception Desk' : 'Comptoir' },
                      { value: 'online', label: isEn ? 'Online Link' : 'Lien en ligne' },
                      { value: 'whatsapp', label: 'WhatsApp' },
                      { value: 'walkin', label: isEn ? 'Walk-in' : 'Sans RDV' },
                    ]}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelInput
                    field="DepositDzd"
                    label={isEn ? `Deposit Held (${currency})` : `Acompte versé (${currency})`}
                    type="number"
                    min={0}
                    step={500}
                    value={depositDzd}
                    onChange={setDepositDzd}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                  <LabelInput
                    field="CutoffHours"
                    label={isEn ? 'Cancel Cutoff (hrs)' : 'Délai annulation (h)'}
                    type="number"
                    min={0}
                    value={cutoffHours}
                    onChange={setCutoffHours}
                    width="100%"
                    height={38}
                    corner={10}
                  />
                </div>

                {cancellationPolicyPreview && (status === 'Cancelled' || status === 'NoShow') && (
                  <div className="p-2.5 rounded-xl bg-[var(--hover)] t-small text-[var(--ink)]">
                    {cancellationPolicyPreview.depositStatus === 'refunded'
                      ? isEn
                        ? `Held deposit of ${formatMoney(centimesToDzd(cancellationPolicyPreview.refundedDepositCentimes), currency)} will be refunded (outside cutoff window).`
                        : `L'acompte de ${formatMoney(centimesToDzd(cancellationPolicyPreview.refundedDepositCentimes), currency)} sera remboursé (hors délai).`
                      : isEn
                      ? `Held deposit of ${formatMoney(centimesToDzd(cancellationPolicyPreview.forfeitedDepositCentimes), currency)} will be forfeited.`
                      : `L'acompte de ${formatMoney(centimesToDzd(cancellationPolicyPreview.forfeitedDepositCentimes), currency)} sera retenu.`}
                  </div>
                )}

                <LabelTextarea
                  label={t('apt_field_notes', language)}
                  value={notes}
                  onChange={setNotes}
                  rows={2}
                  placeholder={t('apt_ph_notes', language)}
                />
              </div>
            )}
          </div>

          {/* Online Link & WhatsApp Quick Share + Pinned Submit */}
          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-[var(--s3,12px)] border-t border-[var(--atr-divider)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyBookingLink}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-[var(--chip)] t-cap font-semibold text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <Copy size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isEn ? 'Copy Online Link' : 'Copier lien RDV'}</span>
              </button>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 t-cap font-semibold hover:bg-emerald-500/25"
              >
                <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>

            <div className="flex items-center gap-[var(--s3,12px)]">
              <Button type="button" tone="soft" onClick={onClose}>
                {t('action_cancel', language)}
              </Button>
              {!isReadOnlyAuditor && (
                <Button type="submit" tone="accent">
                  {isEditing ? t('action_save', language) : t('apt_btn_confirm', language)}
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
};


