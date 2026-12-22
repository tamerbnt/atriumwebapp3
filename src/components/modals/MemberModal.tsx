import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { X, AlertCircle, ChevronDown, ChevronUp, Shield } from 'lucide-react';
import {
  useAtriumActions,
  useAtriumSelector,
  selectCurrentPlansFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentStaffFromState,
  selectTerminologyFromState,
  addMemberAction,
  updateMemberAction,
} from '../../services/store';
import { normalizeBusinessCategory } from '../../utils/staffRules';
import { WhatsAppReadyBadge } from '../common/messaging/ClientContactMenu';
import { Member, Gender } from '../../types/index';
import {
  MODAL_FOCUS_DELAY_MS,
  registerKineticMemberModalOpener,
} from './memberModalMotion';
import { KineticModalShell, useRetainedModalValue } from '../ui/kinetic/KineticModalShell';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LabelTextarea } from '../ui/LabelTextarea';
import { t } from '../../utils/i18n';
import { formatMoney } from '../../utils/rules';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../utils/modalDisclosure';
import { useIsReadOnlyAuditor } from '../../hooks/useIsReadOnlyAuditor';

export interface MemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberToEdit?: Member | null;
  prefillName?: string;
  onCreatedSuccess?: (member: Member) => void;
  useKineticSpring?: boolean;
  originElement?: HTMLElement | null;
}

export const MemberModal: React.FC<MemberModalProps> = React.memo(({
  isOpen,
  onClose,
  memberToEdit,
  prefillName,
  onCreatedSuccess,
  useKineticSpring = false,
  originElement,
}) => {
  const plans = useAtriumSelector(selectCurrentPlansFromState);
  const currentBusiness = useAtriumSelector(selectCurrentBusinessFromState);
  const currentBranch = useAtriumSelector(selectCurrentBranchFromState);
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const currency = currentBusinessConfig?.currency || 'DZD';
  const crmParties = useAtriumSelector(selectCurrentCrmPartiesFromState);
  const staff = useAtriumSelector(selectCurrentStaffFromState);
  const terminology = useAtriumSelector(selectTerminologyFromState);
  const { ensurePartyForEntity, upsertCrmParty, openSettingsTab } = useAtriumActions();
  const addMember = addMemberAction;
  const updateMember = updateMemberAction;
  const language = useAtriumSelector((s) => s.language);
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAppointmentCategory = normalizeBusinessCategory(currentBusiness?.category) === 'appointment_service';
  const hiddenFieldSet = useMemo(
    () => new Set(currentBusinessConfig?.activeFieldSets?.hiddenFields || []),
    [currentBusinessConfig?.activeFieldSets?.hiddenFields]
  );
  const isFieldHidden = useCallback(
    (fieldKey: string) => hiddenFieldSet.has(fieldKey),
    [hiddenFieldSet]
  );
  const allSecondaryFieldsHidden =
    isFieldHidden('dateOfBirth') &&
    isFieldHidden('gender') &&
    isFieldHidden('cardId') &&
    isFieldHidden('source') &&
    isFieldHidden('emergencyContact') &&
    isFieldHidden('notes');

  const getDefaultCardId = () => `NFC-${Math.floor(100000 + Math.random() * 900000)}`;
  const getTodayIso = () => new Date().toISOString().split('T')[0];

  const [imperativePayload, setImperativePayload] = useState<{
    open: boolean;
    member: Member | null;
    prefillName?: string;
    originElement?: HTMLElement | null;
  } | null>(null);

  const effectiveOpen = isOpen || Boolean(imperativePayload?.open);
  const effectiveMember = imperativePayload?.open ? imperativePayload.member : (memberToEdit ?? null);
  const effectivePrefill = imperativePayload?.open ? imperativePayload.prefillName : prefillName;
  const effectiveOrigin = imperativePayload?.open
    ? (imperativePayload.originElement ?? originElement)
    : originElement;

  const displayedEdit = useRetainedModalValue(effectiveOpen ? effectiveMember : undefined);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form values
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [planId, setPlanId] = useState(() => plans[0]?.id || '');
  const [cardId, setCardId] = useState(() => getDefaultCardId());
  const [gender, setGender] = useState<Gender>('Male');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [startDate, setStartDate] = useState(() => getTodayIso());
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [source, setSource] = useState('Walk-in');
  const [notes, setNotes] = useState('');
  const [consentContact, setConsentContact] = useState(true);
  const [showSecondaryDetails, setShowSecondaryDetails] = useState(false);
  const [billingMode, setBillingMode] = useState<'paid' | 'unpaid'>('paid');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'cib' | 'baridimob' | 'bank_transfer'>('cash');
  const [editExpirationDate, setEditExpirationDate] = useState('');
  const [editRemainingSessions, setEditRemainingSessions] = useState('');
  const [manualScheduleOverride, setManualScheduleOverride] = useState(false);

  // Salon-native client fields (used exclusively when isAppointmentCategory === true)
  const [salonClientType, setSalonClientType] = useState<'regular' | 'vip' | 'walkin'>('regular');
  const [hairType, setHairType] = useState('');
  const [hairLength, setHairLength] = useState('');
  const [scalpCondition, setScalpCondition] = useState('');
  const [allergiesText, setAllergiesText] = useState('');
  const [patchTestDate, setPatchTestDate] = useState('');
  const [preferredStylistName, setPreferredStylistName] = useState('');
  const [preferredDrink, setPreferredDrink] = useState('');

  // Validation errors
  const [errors, setErrors] = useState<{ fullName?: string; email?: string }>({});

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const formDirtyRef = useRef<boolean>(false);
  const lastPreparedKeyRef = useRef<string | null>(null);

  const applyFormForMember = useCallback(
    (target: Member | null, initialFullName?: string) => {
      if (target) {
        setFullName(target.fullName || '');
        setEmail(target.email || '');
        setPhoneNumber(target.phoneNumber || '');
        setPlanId(target.membershipPlanId || plans[0]?.id || '');
        setCardId(target.cardId || '');
        setGender(target.gender || 'Male');
        setDateOfBirth(target.dateOfBirth || '');
        setStartDate(target.startDate || '');
        setEmergencyName(target.emergencyContactName || '');
        setEmergencyPhone(target.emergencyContactPhone || '');
        setSource(target.source || 'Walk-in');
        setNotes(target.notes || '');
        const existingParty = crmParties.find(
          (p) =>
            !p.deletedAt &&
            (p.email?.toLowerCase() === (target.email || '').toLowerCase() ||
              p.displayName === target.fullName)
        );
        setConsentContact(
          existingParty
            ? Boolean(existingParty.consentWhatsapp && existingParty.consentEmail && !existingParty.optOutAll)
            : true
        );
        setShowSecondaryDetails(
          resolveInitialDisclosureState(true, [
            target.emergencyContactName,
            target.emergencyContactPhone,
            target.notes,
          ])
        );
        setEditExpirationDate((target.expirationDate || '').slice(0, 10));
        setEditRemainingSessions(
          target.remainingSessions != null ? String(target.remainingSessions) : ''
        );
        setManualScheduleOverride(false);
        setBillingMode('paid');
        setPaymentMethod('cash');
        const seg = target.segmentData || {};
        const derivedType: 'regular' | 'vip' | 'walkin' =
          target.clientType === 'vip' || seg.isVip || target.membershipPlanName === 'VIP'
            ? 'vip'
            : target.clientType === 'walkin' || seg.isWalkIn
            ? 'walkin'
            : 'regular';
        setSalonClientType(derivedType);
        setHairType(seg.hairType || '');
        setHairLength(seg.hairLength || '');
        setScalpCondition(seg.scalpCondition || '');
        setAllergiesText(Array.isArray(seg.allergies) ? seg.allergies.join(', ') : '');
        setPatchTestDate(seg.patchTestDate || '');
        setPreferredStylistName(seg.preferredStylistName || '');
        setPreferredDrink(seg.preferredDrink || '');
      } else {
        setFullName(initialFullName || '');
        setEmail('');
        setPhoneNumber('');
        setPlanId(plans[0]?.id || '');
        setCardId(getDefaultCardId());
        setGender(isAppointmentCategory ? 'Female' : 'Male');
        setDateOfBirth('1995-01-01');
        setStartDate(getTodayIso());
        setEmergencyName('');
        setEmergencyPhone('');
        setSource('Walk-in');
        setNotes('');
        setConsentContact(true);
        setShowSecondaryDetails(false);
        setEditExpirationDate('');
        setEditRemainingSessions('');
        setManualScheduleOverride(false);
        setBillingMode('paid');
        setPaymentMethod('cash');
        setSalonClientType('regular');
        setHairType('');
        setHairLength('');
        setScalpCondition('');
        setAllergiesText('');
        setPatchTestDate('');
        setPreferredStylistName('');
        setPreferredDrink('');
      }
      formDirtyRef.current = false;
      setErrors({});
      setIsSubmitting(false);
    },
    [plans, crmParties, isAppointmentCategory]
  );

  // Sync form only when opening or switching member target
  useEffect(() => {
    if (!effectiveOpen) {
      lastPreparedKeyRef.current = null;
      return;
    }
    const nextKey = effectiveMember
      ? `edit:${effectiveMember.id}`
      : effectivePrefill
      ? `create:${effectivePrefill}`
      : 'create';
    if (lastPreparedKeyRef.current !== nextKey) {
      lastPreparedKeyRef.current = nextKey;
      applyFormForMember(effectiveMember, effectivePrefill);
    }
  }, [effectiveOpen, effectiveMember, effectivePrefill, applyFormForMember]);

  // Focus first field gently after open on non-touch devices
  useEffect(() => {
    if (!effectiveOpen) return;
    const isTouch =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    if (isTouch) return;
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    }, MODAL_FOCUS_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [effectiveOpen]);

  // Optional imperative opener compatibility
  useEffect(() => {
    return registerKineticMemberModalOpener(({ member, originElement: reqOrigin, prefillName: reqPrefill }) => {
      setImperativePayload({
        open: true,
        member: (member as Member | null) ?? null,
        prefillName: reqPrefill,
        originElement: reqOrigin,
      });
    });
  }, []);

  const requestClose = useCallback(() => {
    setImperativePayload(null);
    onClose();
  }, [onClose]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === planId) || plans[0],
    [plans, planId]
  );
  const selectedPlanPriceDzd = useMemo(() => {
    if (!selectedPlan) return 0;
    const raw = (selectedPlan as any).price;
    return Math.max(0, Number(typeof raw === 'number' ? raw : raw?.amount ?? 0));
  }, [selectedPlan]);
  const selectedPlanSessionsQuota = useMemo(
    () =>
      selectedPlan?.totalSessions != null && selectedPlan.totalSessions > 0
        ? selectedPlan.totalSessions
        : 999,
    [selectedPlan]
  );
  const computedExpirationDate = useMemo(() => {
    const durationDays = selectedPlan?.durationDays ?? 30;
    const startMs = Date.parse(`${(startDate || getTodayIso()).slice(0, 10)}T00:00:00.000Z`);
    const effectiveMs = Number.isFinite(startMs) ? startMs : Date.now();
    const expMs =
      durationDays != null && durationDays > 0
        ? effectiveMs + durationDays * 24 * 60 * 60 * 1000
        : effectiveMs;
    return new Date(expMs).toISOString().split('T')[0];
  }, [selectedPlan, startDate]);

  const targetEditForChange = effectiveMember || displayedEdit;
  const editPlanOrStartChanged = Boolean(
    targetEditForChange &&
      ((selectedPlan?.id && selectedPlan.id !== targetEditForChange.membershipPlanId) ||
        (startDate && startDate !== (targetEditForChange.startDate || '').slice(0, 10)))
  );

  // Form submit handler with validation
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isReadOnlyAuditor) return;

    const newErrors: { fullName?: string; email?: string } = {};

    if (!fullName.trim()) {
      newErrors.fullName =
        language === 'ar'
          ? 'الاسم الكامل مطلوب.'
          : language === 'en'
          ? 'Full name is required.'
          : 'Le nom est obligatoire.';
    }

    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!isFieldHidden('email') && email.trim() && !emailRegex.test(email.trim())) {
      newErrors.email =
        language === 'ar'
          ? 'يرجى إدخال بريد إلكتروني صحيح.'
          : language === 'en'
          ? 'Please enter a valid email address.'
          : 'Veuillez saisir une adresse email valide.';
    }

    if (Object.keys(newErrors).length > 0) {
      formDirtyRef.current = true;
      setErrors(newErrors);
      notifyModalValidationError();
      if (newErrors.fullName) {
        nameInputRef.current?.focus();
      } else if (newErrors.email) {
        emailInputRef.current?.focus();
      }
      return;
    }

    formDirtyRef.current = true;
    setIsSubmitting(true);

    const targetEdit = effectiveMember || displayedEdit;
    const parsedAllergies = allergiesText
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (isAppointmentCategory) {
      const salonPlanLabel =
        salonClientType === 'vip' ? 'VIP' : salonClientType === 'walkin' ? 'Walk-in' : 'Standard';
      const nextSegmentData = {
        ...(targetEdit?.segmentData || {}),
        clientType: salonClientType,
        isVip: salonClientType === 'vip',
        isWalkIn: salonClientType === 'walkin',
        hairType: hairType.trim() || undefined,
        hairLength: hairLength.trim() || undefined,
        scalpCondition: scalpCondition.trim() || undefined,
        allergies: parsedAllergies,
        patchTestDate: patchTestDate || undefined,
        preferredStylistName: preferredStylistName.trim() || undefined,
        preferredDrink: preferredDrink.trim() || undefined,
      };
      if (targetEdit) {
        updateMember(targetEdit.id, {
          fullName: fullName.trim(),
          email: email.trim(),
          phoneNumber: phoneNumber.trim(),
          gender,
          dateOfBirth,
          emergencyContactName: emergencyName.trim(),
          emergencyContactPhone: emergencyPhone.trim(),
          source,
          notes: notes.trim(),
          clientType: salonClientType,
          membershipPlanName: salonPlanLabel,
          segmentData: nextSegmentData,
        });
        const { party } = ensurePartyForEntity({
          businessId: currentBranch?.businessId,
          branchId: currentBranch?.id,
          sourceVertical: 'appointment_service',
          entityType: 'appointment_client',
          entityId: targetEdit.id,
          partyKind: 'person',
          displayName: fullName.trim(),
          phone: phoneNumber.trim() || undefined,
          email: email.trim(),
          preferredLanguage: language,
        });
        upsertCrmParty({
          id: party.id,
          displayName: party.displayName,
          consentWhatsapp: consentContact,
          consentEmail: consentContact,
        });
        requestClose();
      } else {
        const todayIso = getTodayIso();
        const newClient = addMember({
          fullName: fullName.trim(),
          email: email.trim(),
          phoneNumber: phoneNumber.trim(),
          status: 'Active',
          startDate: todayIso,
          expirationDate: todayIso,
          remainingSessions: 0,
          membershipPlanName: salonPlanLabel,
          clientType: salonClientType,
          gender,
          dateOfBirth,
          source,
          emergencyContactName: emergencyName.trim(),
          emergencyContactPhone: emergencyPhone.trim(),
          notes: notes.trim(),
          segmentData: {
            ...nextSegmentData,
            loyaltyPoints: 0,
            totalVisits: 0,
            lifetimeSpent: 0,
          },
        });
        const { party } = ensurePartyForEntity({
          businessId: currentBranch?.businessId,
          branchId: currentBranch?.id,
          sourceVertical: 'appointment_service',
          entityType: 'appointment_client',
          entityId: newClient.id,
          partyKind: 'person',
          displayName: newClient.fullName,
          phone: newClient.phoneNumber,
          email: newClient.email,
          preferredLanguage: language,
        });
        upsertCrmParty({
          id: party.id,
          displayName: party.displayName,
          consentWhatsapp: consentContact,
          consentEmail: consentContact,
        });
        window.dispatchEvent(new CustomEvent('atrium-member-created', { detail: newClient }));
        onCreatedSuccess?.(newClient);
        requestClose();
      }
      return;
    }

    const expirationDate = computedExpirationDate;
    if (targetEdit) {
      const planChanged = Boolean(selectedPlan?.id && selectedPlan.id !== targetEdit.membershipPlanId);
      const startChanged = Boolean(startDate && startDate !== (targetEdit.startDate || '').slice(0, 10));
      const resolvedExp = manualScheduleOverride
        ? editExpirationDate || targetEdit.expirationDate
        : planChanged || startChanged
        ? expirationDate
        : targetEdit.expirationDate;
      const parsedSessions = parseInt(editRemainingSessions, 10);
      const resolvedSessions = manualScheduleOverride && Number.isFinite(parsedSessions)
        ? Math.max(0, parsedSessions)
        : planChanged
        ? selectedPlanSessionsQuota
        : targetEdit.remainingSessions;

      const updatedFields: Partial<Member> = {
        fullName: fullName.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim(),
        cardId: cardId.trim(),
        gender,
        dateOfBirth,
        startDate,
        expirationDate: resolvedExp,
        remainingSessions: resolvedSessions,
        membershipPlanId: selectedPlan?.id,
        membershipPlanName: selectedPlan?.name,
        emergencyContactName: emergencyName.trim(),
        emergencyContactPhone: emergencyPhone.trim(),
        source,
        notes: notes.trim(),
      };

      updateMember(targetEdit.id, updatedFields);
      const { party } = ensurePartyForEntity({
        businessId: currentBranch?.businessId,
        branchId: currentBranch?.id,
        sourceVertical: 'membership_session',
        entityType: 'member',
        entityId: targetEdit.id,
        partyKind: 'person',
        displayName: fullName.trim(),
        phone: phoneNumber.trim() || undefined,
        email: email.trim(),
        preferredLanguage: language,
      });
      upsertCrmParty({
        id: party.id,
        displayName: party.displayName,
        consentWhatsapp: consentContact,
        consentEmail: consentContact,
      });
      requestClose();
    } else {
      const newMember = addMember(
        {
          fullName: fullName.trim(),
          email: email.trim(),
          phoneNumber: phoneNumber.trim(),
          cardId: cardId.trim(),
          status: 'Active',
          startDate,
          expirationDate,
          membershipPlanId: selectedPlan?.id,
          membershipPlanName: selectedPlan?.name,
          remainingSessions: selectedPlanSessionsQuota,
          gender,
          dateOfBirth,
          source,
          emergencyContactName: emergencyName.trim(),
          emergencyContactPhone: emergencyPhone.trim(),
          notes: notes.trim(),
        },
        {
          billingMode,
          paymentMethod,
          amountDzd: selectedPlanPriceDzd,
        }
      );

      const { party } = ensurePartyForEntity({
        businessId: currentBranch?.businessId,
        branchId: currentBranch?.id,
        sourceVertical: 'membership_session',
        entityType: 'member',
        entityId: newMember.id,
        partyKind: 'person',
        displayName: newMember.fullName,
        phone: newMember.phoneNumber,
        email: newMember.email,
        preferredLanguage: language,
      });
      upsertCrmParty({
        id: party.id,
        displayName: party.displayName,
        consentWhatsapp: consentContact,
        consentEmail: consentContact,
      });

      window.dispatchEvent(new CustomEvent('atrium-member-created', { detail: newMember }));
      onCreatedSuccess?.(newMember);
      requestClose();
    }
  };

  const genderOptions = useMemo(
    () => [
      { value: 'Male', label: t('member_gender_male', language) },
      { value: 'Female', label: t('member_gender_female', language) },
      { value: 'Other', label: t('member_gender_other', language) },
    ],
    [language]
  );

  const planOptions = useMemo(
    () =>
      plans.map((p) => {
        const priceVal = typeof p.price === 'number' ? p.price : p.price?.amount ?? 0;
        return {
          value: p.id,
          label: p.name,
          sublabel: `${p.durationDays != null ? `${p.durationDays} j` : '—'} · ${formatMoney(priceVal, currency)}`,
        };
      }),
    [plans, currency]
  );

  const sourceOptions = useMemo(
    () => [
      { value: 'Walk-in', label: language === 'ar' ? 'زيارة مباشرة' : language === 'en' ? 'Walk-in' : 'Passage direct' },
      { value: 'Instagram', label: 'Instagram' },
      { value: 'Facebook', label: 'Facebook' },
      { value: 'Referral', label: language === 'ar' ? 'توصية' : language === 'en' ? 'Referral' : 'Parrainage' },
      { value: 'Website', label: language === 'ar' ? 'الموقع الإلكتروني' : language === 'en' ? 'Website' : 'Site web' },
      { value: 'VIP Partner', label: language === 'ar' ? 'شريك' : language === 'en' ? 'Partner' : 'Partenaire' },
    ],
    [language]
  );

  return (
    <KineticModalShell
      isOpen={effectiveOpen}
      onClose={requestClose}
      originElement={effectiveOrigin}
      maxWidthClass="max-w-xl"
      zIndexClass="z-[9990]"
      ariaLabelledBy="member-modal-title"
      dialogClassName="text-start"
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        dir={language === 'ar' ? 'rtl' : 'ltr'}
        className="relative w-full max-h-[90dvh] overflow-hidden flex flex-col bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)]"
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-[var(--s4)] p-[var(--modal-pad,24px)] pb-[var(--s4)] border-b border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <h3
            id="member-modal-title"
            className="t-dialog text-[var(--text-1)] truncate"
          >
            {displayedEdit
              ? language === 'ar'
                ? `تعديل ملف ${terminology.memberSingle}`
                : language === 'en'
                ? `Edit ${terminology.memberSingle}`
                : `Modifier la fiche ${terminology.memberSingle.toLowerCase()}`
              : language === 'ar'
              ? `تسجيل ${terminology.memberSingle} جديد`
              : language === 'en'
              ? `New ${terminology.memberSingle}`
              : `Nouveau ${terminology.memberSingle.toLowerCase()}`}
          </h3>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t('action_close', language)}
            className="w-[var(--seg-m-h,32px)] h-[var(--seg-m-h,32px)] rounded-full grid place-items-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Form Body + Pinned Footer */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto p-[var(--modal-pad,24px)] flex flex-col gap-[var(--s5)]">
            {/* Section 1: Core Identification & Contact */}
            <div className="flex flex-col gap-[var(--s3)]">
              <h4 className="t-small font-semibold text-[var(--brand-text)]">
                {t('member_section_personal', language)}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)] items-start">
                <LabelInput
                  inputRef={nameInputRef}
                  id="member-fullName"
                  name="fullName"
                  field="FullName"
                  label={`${t('modal_name', language)} *`}
                  required
                  value={fullName}
                  error={errors.fullName}
                  errorId="fullName-error"
                  onChange={(val) => {
                    formDirtyRef.current = true;
                    setFullName(val);
                    if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                  }}
                  width="100%"
                  height={40}
                  corner={12}
                />

                <div className="flex flex-col gap-[var(--s1)]">
                  <LabelInput
                    field="Phone"
                    label={t('modal_phone', language)}
                    value={phoneNumber}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setPhoneNumber(val);
                    }}
                    type="tel"
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  {phoneNumber.trim().length > 0 && <WhatsAppReadyBadge phone={phoneNumber} language={language} />}
                </div>

                {!isFieldHidden('email') && (
                  <LabelInput
                    inputRef={emailInputRef}
                    id="member-email"
                    name="email"
                    type="email"
                    field="Email"
                    label={t('modal_email', language)}
                    value={email}
                    error={errors.email}
                    errorId="email-error"
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setEmail(val);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                )}

                <label className="flex items-center gap-2.5 min-h-[40px] self-end px-3 py-2 rounded-xl bg-[var(--panel)] border border-[var(--line)] cursor-pointer text-xs font-medium text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={consentContact}
                    onChange={(e) => {
                      formDirtyRef.current = true;
                      setConsentContact(e.target.checked);
                    }}
                    className="w-4 h-4 accent-[var(--pri)] shrink-0"
                  />
                  <span>
                    {language === 'ar'
                      ? 'موافق على التواصل عبر واتساب / البريد'
                      : language === 'en'
                      ? 'OK to contact by WhatsApp/email'
                      : 'Accord pour contact par WhatsApp/e-mail'}
                  </span>
                </label>
              </div>
            </div>

            {/* Section 2: Salon Morpho-Diagnostic OR Gym Membership Plan */}
            {isAppointmentCategory ? (
              <div className="flex flex-col gap-[var(--s3)] pt-[var(--s4)] border-t border-[var(--atr-divider)]">
                <h4 className="t-small font-semibold text-[var(--brand-text)]">
                  {language === 'ar'
                    ? 'الملف الجمالي والتفضيلات'
                    : language === 'en'
                    ? 'Salon Profile, Hair & Preferences'
                    : 'Profil Salon, Diagnostic & Préférences'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)] items-end">
                  <div className="flex flex-col gap-[var(--s1)]">
                    <label className="t-small font-medium text-[var(--text-2)]">
                      {language === 'ar' ? 'تصنيف الزبون' : language === 'en' ? 'Client Segment' : 'Statut cliente'}
                    </label>
                    <LiveSegmentedControl
                      fullWidth
                      size="md"
                      value={salonClientType}
                      onValueChange={(val) => {
                        formDirtyRef.current = true;
                        setSalonClientType(val as 'regular' | 'vip' | 'walkin');
                      }}
                      options={[
                        { value: 'regular', label: language === 'en' ? 'Regular' : 'Régulière' },
                        { value: 'vip', label: 'VIP' },
                        { value: 'walkin', label: language === 'en' ? 'Walk-in' : 'Sans RDV' },
                      ]}
                      aria-label={language === 'en' ? 'Client Segment' : 'Statut cliente'}
                    />
                  </div>
                  <LabelSelect
                    field="PreferredStylist"
                    label={language === 'ar' ? 'المصففة المفضلة' : language === 'en' ? 'Preferred Stylist' : 'Styliste attitrée'}
                    value={preferredStylistName}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setPreferredStylistName(val);
                    }}
                    options={[
                      { value: '', label: language === 'en' ? 'No preference' : 'Aucune préférence' },
                      ...staff.map((st) => ({ value: st.fullName, label: st.fullName, sublabel: st.role })),
                    ]}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3)]">
                  <LabelSelect
                    field="HairType"
                    label={language === 'ar' ? 'نوع الشعر' : language === 'en' ? 'Hair Type' : 'Nature cheveux'}
                    value={hairType}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setHairType(val);
                    }}
                    options={[
                      { value: '', label: '—' },
                      { value: 'Lisse', label: language === 'en' ? 'Straight' : 'Lisse' },
                      { value: 'Ondulé', label: language === 'en' ? 'Wavy' : 'Ondulé' },
                      { value: 'Bouclé', label: language === 'en' ? 'Curly' : 'Bouclé' },
                      { value: 'Frisé', label: language === 'en' ? 'Coily' : 'Frisé' },
                    ]}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelSelect
                    field="HairLength"
                    label={language === 'ar' ? 'الطول' : language === 'en' ? 'Hair Length' : 'Longueur'}
                    value={hairLength}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setHairLength(val);
                    }}
                    options={[
                      { value: '', label: '—' },
                      { value: 'Court', label: language === 'en' ? 'Short' : 'Court' },
                      { value: 'Mi-long', label: language === 'en' ? 'Medium' : 'Mi-long' },
                      { value: 'Long', label: language === 'en' ? 'Long' : 'Long' },
                      { value: 'Très long', label: language === 'en' ? 'Extra Long' : 'Très long' },
                    ]}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelSelect
                    field="ScalpCondition"
                    label={language === 'ar' ? 'فروة الرأس' : language === 'en' ? 'Scalp' : 'Cuir chevelu'}
                    value={scalpCondition}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setScalpCondition(val);
                    }}
                    options={[
                      { value: '', label: '—' },
                      { value: 'Normal', label: 'Normal' },
                      { value: 'Sec', label: language === 'en' ? 'Dry' : 'Sec' },
                      { value: 'Gras', label: language === 'en' ? 'Oily' : 'Gras' },
                      { value: 'Sensible', label: language === 'en' ? 'Sensitive' : 'Sensible' },
                    ]}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3)]">
                  <LabelInput
                    field="Allergies"
                    label={language === 'ar' ? 'الحساسية (مفصولة بفاصلة)' : language === 'en' ? 'Allergies (comma separated)' : 'Allergies (séparées par virgule)'}
                    value={allergiesText}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setAllergiesText(val);
                    }}
                    placeholder={language === 'en' ? 'Ammonia, Henna...' : 'Ammoniaque, Henné...'}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="PatchTestDate"
                    label={language === 'ar' ? 'تاريخ اختبار الحساسية' : language === 'en' ? 'Patch Test Date' : 'Date Patch Test'}
                    type="date"
                    value={patchTestDate}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setPatchTestDate(val);
                    }}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="PreferredDrink"
                    label={language === 'ar' ? 'المشروب المفضل' : language === 'en' ? 'Preferred Drink' : 'Boisson d’accueil'}
                    value={preferredDrink}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setPreferredDrink(val);
                    }}
                    placeholder={language === 'en' ? 'Mint tea, Espresso...' : 'Thé menthe, Café...'}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              </div>
            ) : (
            <div className="flex flex-col gap-[var(--s3)] pt-[var(--s4)] border-t border-[var(--atr-divider)]">
              <h4 className="t-small font-semibold text-[var(--brand-text)]">
                {t('member_section_membership', language)}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
                <LabelSelect
                  field="PlanPackage"
                  label={`${t('member_field_plan_package', language)} *`}
                  value={planId}
                  onChange={(val) => {
                    formDirtyRef.current = true;
                    setPlanId(val);
                    const nextPlan = plans.find((p) => p.id === val);
                    if (targetEditForChange && nextPlan && !manualScheduleOverride) {
                      const nextQuota =
                        nextPlan.totalSessions != null && nextPlan.totalSessions > 0
                          ? nextPlan.totalSessions
                          : 999;
                      setEditRemainingSessions(String(nextQuota));
                      const dDays = nextPlan.durationDays ?? 30;
                      const sMs = Date.parse(`${(startDate || getTodayIso()).slice(0, 10)}T00:00:00.000Z`);
                      const eDate = new Date((Number.isFinite(sMs) ? sMs : Date.now()) + Math.max(1, dDays) * 86_400_000)
                        .toISOString()
                        .split('T')[0];
                      setEditExpirationDate(eDate);
                    }
                  }}
                  options={planOptions}
                  emptyActionLabel={
                    language === 'ar'
                      ? '+ إضافة باقة في الإعدادات'
                      : language === 'en'
                      ? '+ Add Plan in Settings'
                      : '+ Créer une formule (Paramètres)'
                  }
                  onEmptyAction={() => {
                    requestClose();
                    openSettingsTab('formules', 'formules_plans');
                  }}
                  width="100%"
                  height={40}
                  corner={12}
                />

                <LabelInput
                  field="StartDate"
                  label={t('member_field_start_date', language)}
                  type="date"
                  value={startDate}
                  onChange={(val) => {
                    formDirtyRef.current = true;
                    setStartDate(val);
                    if (targetEditForChange && !manualScheduleOverride) {
                      const dDays = selectedPlan?.durationDays ?? 30;
                      const sMs = Date.parse(`${(val || getTodayIso()).slice(0, 10)}T00:00:00.000Z`);
                      const eDate = new Date((Number.isFinite(sMs) ? sMs : Date.now()) + Math.max(1, dDays) * 86_400_000)
                        .toISOString()
                        .split('T')[0];
                      setEditExpirationDate(eDate);
                    }
                  }}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              {selectedPlan && (
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="bg-[var(--panel)] p-3.5 flex flex-wrap items-center justify-between gap-2 t-cap"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[var(--muted)] tabular-nums">
                    <span className="font-semibold text-[var(--ink)]">{selectedPlan.name}</span>
                    <span>·</span>
                    <span>
                      {selectedPlan.durationDays != null
                        ? `${selectedPlan.durationDays} ${language === 'ar' ? 'يوم' : language === 'en' ? 'd' : 'j'}`
                        : '30 j'}
                    </span>
                    <span>·</span>
                    <span>
                      {selectedPlan.totalSessions != null && selectedPlan.totalSessions > 0
                        ? `${selectedPlan.totalSessions} ${language === 'ar' ? 'حصص' : language === 'en' ? 'sessions' : 'séances'}`
                        : language === 'ar'
                        ? 'غير محدود'
                        : language === 'en'
                        ? 'Unlimited'
                        : 'Illimité'}
                    </span>
                    <span>·</span>
                    <span>
                      {language === 'ar' ? 'ينتهي' : language === 'en' ? 'Expires' : 'Échéance'}{' '}
                      {displayedEdit && manualScheduleOverride
                        ? editExpirationDate || computedExpirationDate
                        : displayedEdit && !editPlanOrStartChanged
                        ? displayedEdit.expirationDate
                        : computedExpirationDate}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums text-[var(--brand-text)]">
                    {formatMoney(selectedPlanPriceDzd, currency)}
                  </span>
                </div>
              )}

              {displayedEdit ? (
                <div className="flex flex-col gap-[var(--s2)]">
                  <label className="flex items-center gap-2 t-cap text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manualScheduleOverride}
                      onChange={(e) => setManualScheduleOverride(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[var(--pri)]"
                    />
                    <span>
                      {language === 'ar'
                        ? 'تعديل تاريخ الانتهاء والحصص يدوياً'
                        : language === 'en'
                        ? 'Manually override expiration date & session credits'
                        : 'Forcer manuellement l’échéance et les séances restantes'}
                    </span>
                  </label>
                  {manualScheduleOverride && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
                      <LabelInput
                        field="ExpirationDate"
                        label={language === 'ar' ? 'تاريخ الانتهاء' : language === 'en' ? 'Expiration Date' : 'Date d’échéance'}
                        type="date"
                        value={editExpirationDate}
                        onChange={(val) => {
                          formDirtyRef.current = true;
                          setEditExpirationDate(val);
                        }}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                      <LabelInput
                        field="RemainingSessions"
                        label={language === 'ar' ? 'الحصص المتبقية' : language === 'en' ? 'Remaining Sessions' : 'Séances restantes'}
                        type="number"
                        value={editRemainingSessions}
                        onChange={(val) => {
                          formDirtyRef.current = true;
                          setEditRemainingSessions(val);
                        }}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                  )}
                </div>
              ) : (
                selectedPlanPriceDzd > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)] items-end">
                    <div className="flex flex-col gap-[var(--s1)]">
                      <label className="t-small font-medium text-[var(--text-2)]">
                        {language === 'ar' ? 'حالة الدفع' : language === 'en' ? 'Registration Billing' : 'Règlement inscription'}
                      </label>
                      <LiveSegmentedControl
                        fullWidth
                        size="md"
                        value={billingMode}
                        onValueChange={(val) => setBillingMode(val as 'paid' | 'unpaid')}
                        options={[
                          {
                            value: 'paid',
                            label: language === 'ar' ? 'مدفوع الآن' : language === 'en' ? 'Paid Now' : 'Payé maintenant',
                          },
                          {
                            value: 'unpaid',
                            label: language === 'ar' ? 'غير مدفوع (رصيد)' : language === 'en' ? 'Unpaid / Balance' : 'À encaisser',
                          },
                        ]}
                        aria-label={language === 'en' ? 'Registration Billing' : 'Règlement inscription'}
                      />
                    </div>
                    {billingMode === 'paid' ? (
                      <LabelSelect
                        field="RegistrationPaymentMethod"
                        label={language === 'ar' ? 'طريقة الدفع' : language === 'en' ? 'Payment Method' : 'Mode de paiement'}
                        value={paymentMethod}
                        onChange={(val) => setPaymentMethod(val as any)}
                        options={[
                          { value: 'cash', label: language === 'ar' ? 'نقداً' : language === 'en' ? 'Cash' : 'Espèces' },
                          { value: 'cib', label: 'CIB / Edahabia' },
                          { value: 'baridimob', label: 'BaridiMob' },
                          { value: 'bank_transfer', label: language === 'ar' ? 'تحويل بنكي' : language === 'en' ? 'Bank Transfer' : 'Virement' },
                        ]}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    ) : (
                      <div
                        data-sq="card"
                        data-sq-border="none"
                        className="h-[40px] px-3 bg-[var(--warn-bg)] text-[var(--warn-fg)] t-cap font-medium flex items-center justify-between tabular-nums"
                      >
                        <span>{language === 'ar' ? 'رصيد مستحق' : language === 'en' ? 'Member balance' : 'Solde dû'}</span>
                        <span>+{formatMoney(selectedPlanPriceDzd, currency)}</span>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
            )}

            {/* Section 3: Collapsible Demographics, NFC Badge, Emergency & Notes */}
            {!allSecondaryFieldsHidden && (
            <div className="flex flex-col gap-[var(--s4)] pt-[var(--s4)] border-t border-[var(--atr-divider)]">
              <button
                type="button"
                data-sq="ctl"
                data-sq-border="none"
                data-testid="member-modal-advanced-toggle"
                aria-expanded={showSecondaryDetails}
                onClick={() => setShowSecondaryDetails((prev) => !prev)}
                className="w-full flex items-center justify-between gap-[var(--s3)] p-[var(--s3)] bg-[var(--chip)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-[var(--s3)] min-w-0">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                    <Shield size={16} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="t-small font-semibold text-[var(--ink)]">
                      {language === 'ar'
                        ? 'البيانات الإضافية، الشارة والطوارئ'
                        : language === 'en'
                        ? isAppointmentCategory
                          ? 'Demographics, Emergency Contact & Notes'
                          : 'Profile, Access Card, Emergency & Notes'
                        : isAppointmentCategory
                        ? 'Démographie, Urgences & Notes'
                        : 'Profil, Badge NFC, Urgences & Notes'}
                    </span>
                    {!showSecondaryDetails && (
                      <span className="t-cap text-[var(--text-2)] truncate tabular-nums">
                        {formatDisclosureSummary(
                          [
                            { label: 'NFC', value: !isAppointmentCategory && !isFieldHidden('cardId') ? (cardId || undefined) : undefined },
                            { label: t('member_field_acquisition', language), value: !isFieldHidden('source') && source !== 'Walk-in' ? source : undefined },
                            { label: t('member_section_emergency', language), value: !isFieldHidden('emergencyContact') ? (emergencyName || undefined) : undefined },
                          ],
                          language === 'ar'
                            ? 'الميلاد، الشارة وملاحظات الطوارئ'
                            : language === 'en'
                            ? 'Birth date, badge & emergency contact'
                            : 'Date naissance, badge & urgence'
                        )}
                      </span>
                    )}
                  </div>
                </div>
                {showSecondaryDetails ? (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><ChevronUp size={16} strokeWidth={2} aria-hidden="true" /></span>
                ) : (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></span>
                )}
              </button>

              {showSecondaryDetails && (
                <div className="flex flex-col gap-[var(--s4)] animate-in fade-in duration-150">
                  {(!isFieldHidden('dateOfBirth') || !isFieldHidden('gender')) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3)] items-end">
                    {!isFieldHidden('dateOfBirth') && (
                    <LabelInput
                      field="BirthDate"
                      label={t('member_field_birth_date', language)}
                      type="date"
                      value={dateOfBirth}
                      onChange={(val) => {
                        formDirtyRef.current = true;
                        setDateOfBirth(val);
                      }}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    )}
                    {!isFieldHidden('gender') && (
                    <div className={`${isFieldHidden('dateOfBirth') ? 'sm:col-span-3' : 'sm:col-span-2'} flex flex-col gap-[var(--s1)]`}>
                      <label className="t-small font-medium text-[var(--text-2)]">
                        {t('member_field_gender', language)}
                      </label>
                      <LiveSegmentedControl
                        fullWidth
                        size="md"
                        value={gender}
                        onValueChange={(val) => {
                          formDirtyRef.current = true;
                          setGender(val as Gender);
                        }}
                        options={genderOptions}
                        aria-label={t('member_field_gender', language)}
                      />
                    </div>
                    )}
                  </div>
                  )}

                  {((!isAppointmentCategory && !isFieldHidden('cardId')) || !isFieldHidden('source')) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
                    {!isAppointmentCategory && !isFieldHidden('cardId') && (
                    <LabelInput
                      field="CardId"
                      label={t('member_field_rfid_card', language)}
                      value={cardId}
                      onChange={(val) => {
                        formDirtyRef.current = true;
                        setCardId(val);
                      }}
                      placeholder="NFC-XXXXXX"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    )}
                    {!isFieldHidden('source') && (
                    <LabelSelect
                      field="AcquisitionChannel"
                      label={t('member_field_acquisition', language)}
                      value={source}
                      onChange={(val) => {
                        formDirtyRef.current = true;
                        setSource(val);
                      }}
                      options={sourceOptions}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    )}
                  </div>
                  )}

                  {!isFieldHidden('emergencyContact') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)] pt-[var(--s3)] border-t border-[var(--atr-divider)]">
                    <LabelInput
                      field="EmergencyContact"
                      label={t('member_field_emergency_contact', language)}
                      value={emergencyName}
                      onChange={(val) => {
                        formDirtyRef.current = true;
                        setEmergencyName(val);
                      }}
                      placeholder={language === 'ar' ? 'اسم القريب' : language === 'en' ? 'Contact name' : 'Nom du proche'}
                      width="100%"
                      height={40}
                      corner={12}
                    />

                    <LabelInput
                      field="EmergencyPhone"
                      label={t('member_field_emergency_phone', language)}
                      type="tel"
                      value={emergencyPhone}
                      onChange={(val) => {
                        formDirtyRef.current = true;
                        setEmergencyPhone(val);
                      }}
                      placeholder="+213 555 00 00 00"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  )}

                  {!isFieldHidden('notes') && (
                  <LabelTextarea
                    field="Notes"
                    label={t('member_field_private_notes', language)}
                    value={notes}
                    onChange={(val) => {
                      formDirtyRef.current = true;
                      setNotes(val);
                    }}
                    rows={2}
                    placeholder={
                      language === 'ar'
                        ? 'ملاحظات طبية، أهداف أو قيود...'
                        : language === 'en'
                        ? 'Medical notes, goals or restrictions...'
                        : 'Notes médicales, objectifs ou restrictions...'
                    }
                  />
                  )}
                </div>
              )}
            </div>
            )}
          </div>

          {/* Pinned Footer Actions */}
          <div className="shrink-0 flex items-center justify-end gap-[var(--s3)] px-[var(--modal-pad,24px)] py-[var(--s4)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={requestClose}
            >
              {t('action_cancel', language)}
            </Button>

            {!isReadOnlyAuditor && (
              <Button
                type="submit"
                tone="accent"
                size={40}
                disabled={isSubmitting}
                morphLoading={isSubmitting}
              >
                {displayedEdit
                  ? t('action_save', language)
                  : language === 'ar'
                  ? `تسجيل ${terminology.memberSingle}`
                  : language === 'en'
                  ? `Enroll ${terminology.memberSingle}`
                  : `Inscrire ${terminology.memberSingle.toLowerCase()}`}
              </Button>
            )}
          </div>
        </form>
      </div>
    </KineticModalShell>
  );
});

MemberModal.displayName = 'MemberModal';
