import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  PenTool,
  CalendarRange,
  ChevronDown,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalRentersFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalPricingRulesFromState,
  selectCurrentRentalContractTemplatesFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentCrmPartyLinksFromState,
  useAtriumActions,
} from '../../../services/store';
import {
  useBusinessCurrency,
  useCanAccessScreen,
  useIsReadOnlyAuditor,
} from '../../../hooks/useIsReadOnlyAuditor';
import { runUndoBatch } from '../../../services/undoEngine';
import {
  RentalBooking,
  BookingAddon,
  BookingStatus,
  DepositStatus,
} from '../../../types/index';
import { formatCurrencyAmount } from '../../../utils/rules';
import {
  buildWeddingPaymentSchedule,
  computeRentalDurationHours,
  computeRentalPricingWithRules,
  detectRentalBookingOverlap,
  formatIsoToLocalDate,
  formatIsoToLocalHm,
  localDateTimeToIso,
  resolveUnitRentalMode,
} from '../../../utils/rentalDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import { dzdToCentimes } from '../../../utils/money';
import {
  resolveInitialDisclosureState,
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingToEdit?: RentalBooking | null;
  initialUnitId?: string;
  initialDate?: string;
  initialStartTime?: string;
  initialRenterId?: string;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  bookingToEdit,
  initialUnitId,
  initialDate,
  initialStartTime,
  initialRenterId,
}) => {
  const { t, language } = useTranslation();
  const {
    rentableUnits,
    rentalRenters,
    rentalBookings,
    rentalPricingRules,
    rentalContractTemplates,
    currentBusinessConfig,
    currentBranch,
    crmPartyLinks,
  } = useAtriumSelector(
    (s) => ({
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalRenters: selectCurrentRentalRentersFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      rentalPricingRules: selectCurrentRentalPricingRulesFromState(s),
      rentalContractTemplates: selectCurrentRentalContractTemplatesFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
    }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canMutateBooking = useCanAccessScreen('registrations') && !isReadOnlyAuditor;
  const defaultDepositPercent = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.defaultSecurityDepositPercent ?? 30)
  );
  const turnoverBufferHours = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.turnoverBufferHours ?? 2)
  );
  const {
    createRentalBooking,
    updateRentalBooking,
    createRentalRenter,
    allocateDocumentNumber,
    recordPromotionRedemptions,
    reserveRewardRedemption,
    commitRewardRedemption,
    ensurePartyForEntity,
    openSettingsTab,
  } = useAtriumActions();

  const todayStr = initialDate || formatIsoToLocalDate();
  const startHourStr = initialStartTime || '14:00';

  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    initialUnitId || rentableUnits[0]?.id || ''
  );
  const [selectedRenterId, setSelectedRenterId] = useState<string>('');
  const [renterName, setRenterName] = useState('');
  const [renterPhone, setRenterPhone] = useState('');
  const [renterEmail, setRenterEmail] = useState('');
  const [renterCompany, setRenterCompany] = useState('');
  const [purpose, setPurpose] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [startTime, setStartTime] = useState(startHourStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [endTime, setEndTime] = useState('18:00');
  const [attendeeCount, setAttendeeCount] = useState(25);
  const [status, setStatus] = useState<BookingStatus>('Confirmed');
  const [contractSigned, setContractSigned] = useState(true);
  const [contractTemplateId, setContractTemplateId] = useState<string>('');
  const [contractSignerName, setContractSignerName] = useState<string>('');
  const [contractSignatureData, setContractSignatureData] = useState<string>('');
  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [depositManuallyEdited, setDepositManuallyEdited] = useState<boolean>(false);
  const [depositStatus, setDepositStatus] = useState<DepositStatus>('Held');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [selectedPricingRuleId, setSelectedPricingRuleId] = useState<string>('');
  const [useWeddingSchedule, setUseWeddingSchedule] = useState<boolean>(false);
  const [bookingPromoCode, setBookingPromoCode] = useState<string>('');
  const [bookingRewardsDraft, setBookingRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );

  // Vehicle / Fleet / Gear inspection fields
  const [driverLicenseNumber, setDriverLicenseNumber] = useState('');
  const [driverLicenseExpiry, setDriverLicenseExpiry] = useState('');
  const [mileageOut, setMileageOut] = useState<string>('');
  const [fuelOutPct, setFuelOutPct] = useState<string>('');

  // Addons State
  const [addons, setAddons] = useState<BookingAddon[]>([]);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState<number>(5000);

  // Signature pad SVG stroke state
  const [isDrawingSig, setIsDrawingSig] = useState(false);
  const sigSvgRef = useRef<SVGSVGElement | null>(null);
  const [showAddonsDisclosure, setShowAddonsDisclosure] = useState(false);
  const [showContractDisclosure, setShowContractDisclosure] = useState(false);

  useEffect(() => {
    if (initialUnitId) {
      setSelectedUnitId(initialUnitId);
    }
  }, [initialUnitId]);

  useEffect(() => {
    if (initialRenterId) {
      setSelectedRenterId(initialRenterId);
      const r = rentalRenters.find((item) => item.id === initialRenterId);
      if (r) {
        setRenterName(r.fullName);
        setRenterPhone(r.phone);
        setRenterEmail(r.email || '');
        setRenterCompany(r.companyName || '');
        setDriverLicenseNumber(r.driverLicenseNumber || '');
        setDriverLicenseExpiry(r.driverLicenseExpiry || '');
        setContractSignerName(r.fullName);
      }
    }
  }, [initialRenterId, rentalRenters]);

  useEffect(() => {
    if (bookingToEdit) {
      setSelectedUnitId(bookingToEdit.unitId);
      setSelectedRenterId(bookingToEdit.renterId);
      setRenterName(bookingToEdit.renterName);
      setRenterPhone(bookingToEdit.renterPhone);
      setRenterEmail(bookingToEdit.renterEmail || '');
      setRenterCompany(bookingToEdit.renterCompany || '');
      setPurpose(bookingToEdit.purpose);

      const sDate = formatIsoToLocalDate(bookingToEdit.startDateTime);
      const sTime = formatIsoToLocalHm(bookingToEdit.startDateTime, '14:00');
      const eDate = formatIsoToLocalDate(bookingToEdit.endDateTime || bookingToEdit.startDateTime) || sDate;
      const eTime = formatIsoToLocalHm(bookingToEdit.endDateTime, '18:00');

      setStartDate(sDate);
      setStartTime(sTime);
      setEndDate(eDate);
      setEndTime(eTime);
      setAttendeeCount(bookingToEdit.attendeeCount);
      setStatus(bookingToEdit.status);
      setContractSigned(bookingToEdit.contractSigned);
      setContractTemplateId(bookingToEdit.contractTemplateId || '');
      setContractSignerName(bookingToEdit.contractSignerName || bookingToEdit.renterName);
      setContractSignatureData(bookingToEdit.contractSignatureData || '');
      setDepositAmount(bookingToEdit.depositAmount);
      setDepositManuallyEdited(true);
      setDepositStatus(bookingToEdit.depositStatus);
      setPaidAmount(bookingToEdit.paidAmount);
      setNotes(bookingToEdit.notes || '');
      setAddons(bookingToEdit.addons || []);
      setSelectedPricingRuleId(bookingToEdit.seasonalRuleId || '');
      setUseWeddingSchedule(Boolean(bookingToEdit.stagedPaymentSchedule?.length));
      setDriverLicenseNumber(bookingToEdit.driverLicenseNumber || '');
      setDriverLicenseExpiry(bookingToEdit.driverLicenseExpiry || '');
      setMileageOut(
        bookingToEdit.mileageOut !== undefined ? String(bookingToEdit.mileageOut) : ''
      );
      setFuelOutPct(
        bookingToEdit.fuelOutPct !== undefined ? String(bookingToEdit.fuelOutPct) : ''
      );
      setShowAddonsDisclosure((bookingToEdit.addons?.length || 0) > 0);
      setShowContractDisclosure(
        resolveInitialDisclosureState(true, [
          bookingToEdit.contractTemplateId,
          bookingToEdit.contractSignatureData,
          bookingToEdit.stagedPaymentSchedule?.length,
          bookingToEdit.notes,
        ])
      );
    } else {
      const defUnit =
        rentableUnits.find((u) => u.id === (initialUnitId || selectedUnitId)) ||
        rentableUnits[0];
      if (rentableUnits.length > 0 && !initialUnitId) {
        setSelectedUnitId(rentableUnits[0].id);
      }
      const d = initialDate || formatIsoToLocalDate();
      setRenterName('');
      setRenterPhone('');
      setRenterEmail('');
      setRenterCompany('');
      setPurpose('');
      setStartDate(d);
      setEndDate(d);
      setStartTime(initialStartTime || '14:00');
      setEndTime('18:00');
      setAttendeeCount(20);
      setStatus('Confirmed');
      setContractSigned(true);
      setContractTemplateId('');
      setContractSignerName('');
      setContractSignatureData('');
      setDepositAmount(0);
      setDepositManuallyEdited(false);
      setDepositStatus('Held');
      setPaidAmount(0);
      setNotes('');
      setAddons([]);
      setSelectedPricingRuleId('');
      setUseWeddingSchedule(false);
      setDriverLicenseNumber('');
      setDriverLicenseExpiry('');
      setMileageOut(defUnit?.odometerKm !== undefined ? String(defUnit.odometerKm) : '');
      setFuelOutPct(defUnit?.fuelLevelPct !== undefined ? String(defUnit.fuelLevelPct) : '');
      setShowAddonsDisclosure(false);
      setShowContractDisclosure(false);
    }
    setBookingPromoCode('');
    setBookingRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
  }, [bookingToEdit, isOpen]);

  const handleSelectRenter = (renterId: string) => {
    setSelectedRenterId(renterId);
    const renter = rentalRenters.find((r) => r.id === renterId);
    if (renter) {
      setRenterName(renter.fullName);
      setRenterPhone(renter.phone);
      setRenterEmail(renter.email);
      setRenterCompany(renter.companyName || '');
      setDriverLicenseNumber(renter.driverLicenseNumber || '');
      setDriverLicenseExpiry(renter.driverLicenseExpiry || '');
      if (!contractSignerName) setContractSignerName(renter.fullName);
    }
  };

  const selectedUnit =
    rentableUnits.find((u) => u.id === selectedUnitId) || rentableUnits[0];
  const unitMode = resolveUnitRentalMode(selectedUnit);

  const startDateTime = localDateTimeToIso(startDate, startTime);
  const endDateTime = localDateTimeToIso(endDate, endTime);

  const durationMeta = useMemo(
    () => computeRentalDurationHours(startDateTime, endDateTime),
    [startDateTime, endDateTime]
  );

  const overlapResult = useMemo(
    () =>
      detectRentalBookingOverlap(
        {
          id: bookingToEdit?.id,
          unitId: selectedUnit?.id || '',
          startDateTime,
          endDateTime,
          status,
        },
        rentalBookings,
        { turnoverBufferHours }
      ),
    [bookingToEdit?.id, selectedUnit?.id, startDateTime, endDateTime, status, rentalBookings, turnoverBufferHours]
  );

  const pricingBreakdown = useMemo(
    () =>
      computeRentalPricingWithRules({
        unit: selectedUnit,
        startDateTime,
        endDateTime,
        pricingRules: rentalPricingRules,
        addons,
        overrideRuleId: selectedPricingRuleId || undefined,
      }),
    [selectedUnit, startDateTime, endDateTime, rentalPricingRules, addons, selectedPricingRuleId]
  );

  const durationHours = durationMeta.valid ? durationMeta.durationHours : 0;
  const baseAmount = pricingBreakdown.adjustedBaseDzd;
  const addonsTotal = pricingBreakdown.addonsTotalDzd;
  const rawTotalAmount = pricingBreakdown.totalDzd;
  const linkedRenterPartyId = useMemo(() => {
    if (!selectedRenterId) return undefined;
    return crmPartyLinks.find((l) => !l.deletedAt && l.entityId === selectedRenterId)?.partyId;
  }, [selectedRenterId, crmPartyLinks]);
  const bookingPromoItemIds = useMemo(
    () => (selectedUnit?.id ? [selectedUnit.id] : []),
    [selectedUnit?.id]
  );
  const bookingPromoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: linkedRenterPartyId,
    customerName: renterName,
    subtotalHtDzd: !bookingToEdit ? rawTotalAmount : 0,
    tvaRate: 0,
    itemIds: bookingPromoItemIds,
    manualCode: bookingPromoCode,
  });
  const bookingPromoDiscountDzd = !bookingToEdit
    ? Math.min(rawTotalAmount, Math.max(0, Math.round(bookingPromoEval.totalDiscountHtDzd || 0)))
    : 0;
  const bookingNetAfterPromoDzd = Math.max(0, rawTotalAmount - bookingPromoDiscountDzd);
  const bookingRewardDiscountDzd = !bookingToEdit
    ? Math.min(bookingNetAfterPromoDzd, Math.max(0, Math.round(bookingRewardsDraft.totalDiscountDzd || 0)))
    : 0;
  const totalAmount = Math.max(0, bookingNetAfterPromoDzd - bookingRewardDiscountDzd);
  const balanceDue = Math.max(0, totalAmount - paidAmount);

  useEffect(() => {
    if (!isOpen || bookingToEdit || depositManuallyEdited) return;
    setDepositAmount(Math.round(totalAmount * (defaultDepositPercent / 100)));
  }, [isOpen, bookingToEdit, depositManuallyEdited, totalAmount, defaultDepositPercent]);

  const stagedSchedulePreview = useMemo(() => {
    if (!useWeddingSchedule) return undefined;
    return buildWeddingPaymentSchedule({
      totalAmountDzd: totalAmount,
      eventDate: startDate,
    });
  }, [useWeddingSchedule, totalAmount, startDate]);

  const handleAddAddon = () => {
    if (!newAddonName.trim() || newAddonPrice <= 0) return;
    const item: BookingAddon = {
      id: `add_${Date.now()}`,
      name: newAddonName.trim(),
      unitPrice: newAddonPrice,
      quantity: 1,
      totalPrice: newAddonPrice,
    };
    setAddons([...addons, item]);
    setNewAddonName('');
    setNewAddonPrice(5000);
  };

  const handleRemoveAddon = (id: string) => {
    setAddons(addons.filter((a) => a.id !== id));
  };

  const getRelativePoint = (e: React.PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = sigSvgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 320);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 80);
    return [Math.max(0, Math.min(320, x)), Math.max(0, Math.min(80, y))];
  };

  const handleSigPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getRelativePoint(e);
    if (!pt) return;
    setIsDrawingSig(true);
    setContractSignatureData((prev) => `${prev ? `${prev} ` : ''}M${pt[0]},${pt[1]}`);
  };

  const handleSigPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingSig) return;
    const pt = getRelativePoint(e);
    if (!pt) return;
    setContractSignatureData((prev) => `${prev} L${pt[0]},${pt[1]}`);
  };

  const handleSigPointerUp = () => {
    if (isDrawingSig) setIsDrawingSig(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateBooking) return;
    if (overlapResult.hasOverlap) {
      showToast({
        type: 'error',
        title: overlapResult.bufferConflict
          ? language === 'ar'
            ? 'فترة تجهيز غير كافية'
            : language === 'fr'
            ? 'Délai de battement insuffisant'
            : 'Turnover Buffer Conflict'
          : t('venue_depth_overlap_title'),
        message:
          overlapResult.reasonCode === 'INVALID_WINDOW'
            ? t('venue_depth_invalid_window_msg')
            : overlapResult.bufferConflict
            ? language === 'ar'
              ? `يجب ترك ${turnoverBufferHours} ساعة للتنظيف/التجهيز بين الحجوزات.`
              : language === 'fr'
              ? `Un délai de battement de ${turnoverBufferHours}h est requis entre deux réservations.`
              : `A ${turnoverBufferHours}h turnover buffer is required between bookings.`
            : t('venue_depth_overlap_msg'),
      });
      return;
    }
    if (!renterName.trim()) {
      showToast({
        type: 'warning',
        title:
          language === 'ar'
            ? 'اسم المستأجر مفقود'
            : language === 'fr'
            ? 'Nom du locataire manquant'
            : 'Missing Renter Name',
        message:
          language === 'ar'
            ? 'يرجى تقديم اسم الزبون أو الهيئة المستأجرة.'
            : language === 'fr'
            ? "Veuillez renseigner le nom du client ou de l'organisation."
            : 'Please provide the client name or organization for this reservation.',
      });
      return;
    }
    if (!selectedUnit) {
      showToast({
        type: 'warning',
        title:
          language === 'ar'
            ? 'لم يتم اختيار فضاء'
            : language === 'fr'
            ? 'Aucun espace sélectionné'
            : 'No Space Selected',
        message:
          language === 'ar'
            ? 'يرجى اختيار قاعة أو فضاء متاح.'
            : language === 'fr'
            ? 'Veuillez choisir une salle ou un espace disponible.'
            : 'Please pick an available room, hall, or unit.',
      });
      return;
    }

    let saveSucceeded = false;
    const signerClean = (contractSignerName || renterName).trim();
    const signatureTimestamp =
      contractSigned && (signerClean || contractSignatureData)
        ? bookingToEdit?.contractSignedAt || new Date().toISOString()
        : undefined;

    const commitBooking = () => {
      let targetRenterId = selectedRenterId;
      if (!targetRenterId) {
        const newRenter = createRentalRenter({
          fullName: renterName.trim(),
          companyName: renterCompany.trim() || undefined,
          email: renterEmail.trim(),
          phone: renterPhone.trim(),
          driverLicenseNumber: driverLicenseNumber.trim() || undefined,
          driverLicenseExpiry: driverLicenseExpiry.trim() || undefined,
          currency: selectedUnit.currency || businessCurrency,
        });
        targetRenterId = newRenter.id;
      }

      const allocatedContractRef = bookingToEdit
        ? undefined
        : allocateDocumentNumber('rental_contract', startDate, 'LOC').formattedNumber;
      const promoNote =
        !bookingToEdit && bookingPromoDiscountDzd > 0 && bookingPromoEval.appliedPromotions.length > 0
          ? `[PROMO: ${bookingPromoEval.appliedPromotions.map((a) => `${a.promotion.name} -${a.discountDzd} ${selectedUnit.currency || businessCurrency}`).join(', ')}]`
          : '';
      const rewardNote =
        !bookingToEdit && bookingRewardDiscountDzd > 0
          ? `[FIDÉLITÉ: -${bookingRewardDiscountDzd} ${selectedUnit.currency || businessCurrency}]`
          : '';
      const mergedNotes = [
        allocatedContractRef ? `[${allocatedContractRef}]` : '',
        promoNote,
        rewardNote,
        notes.trim(),
      ]
        .filter(Boolean)
        .join(' ');
      const commonFields = {
        unitId: selectedUnit.id,
        unitName: selectedUnit.name,
        unitType: selectedUnit.type,
        rentalMode: unitMode,
        renterId: targetRenterId,
        renterName: renterName.trim(),
        renterPhone: renterPhone.trim(),
        renterEmail: renterEmail.trim() || undefined,
        renterCompany: renterCompany.trim() || undefined,
        purpose: purpose.trim(),
        startDateTime,
        endDateTime,
        durationHours,
        attendeeCount,
        status,
        baseAmount,
        addonsAmount: addonsTotal,
        totalAmount,
        currency: selectedUnit.currency,
        depositAmount,
        depositStatus,
        paidAmount,
        balanceDue,
        addons,
        contractSigned,
        contractTemplateId: contractTemplateId || undefined,
        contractSignerName: signerClean || undefined,
        contractSignatureData: contractSignatureData || undefined,
        contractSignedAt: signatureTimestamp,
        pricingBreakdown,
        seasonalRuleId: selectedPricingRuleId || pricingBreakdown.appliedRuleId,
        stagedPaymentSchedule: stagedSchedulePreview,
        driverLicenseNumber: driverLicenseNumber.trim() || undefined,
        driverLicenseExpiry: driverLicenseExpiry.trim() || undefined,
        mileageOut: mileageOut.trim() !== '' ? Number(mileageOut) : undefined,
        fuelOutPct: fuelOutPct.trim() !== '' ? Number(fuelOutPct) : undefined,
        notes: mergedNotes || undefined,
      };

      if (bookingToEdit) {
        saveSucceeded = updateRentalBooking(bookingToEdit.id, commonFields);
      } else {
        let reservedRedemptionId: string | undefined;
        let rewardPartyId = bookingRewardsDraft.resolvedPartyId || linkedRenterPartyId;
        if (bookingRewardDiscountDzd > 0 || bookingRewardsDraft.voucherId) {
          if (!rewardPartyId) {
            rewardPartyId = ensurePartyForEntity({
              sourceVertical: 'rental_booking',
              entityType: 'renter',
              entityId: targetRenterId,
              displayName: renterName.trim(),
              phone: renterPhone.trim() || undefined,
              email: renterEmail.trim() || undefined,
            }).party.id;
          }
          const res = reserveRewardRedemption({
            partyId: rewardPartyId,
            sourceDocType: 'rental_booking',
            sourceDocId: `booking_${Date.now()}`,
            avoirCentimes: dzdToCentimes(bookingRewardsDraft.avoirDzd),
            creditCentimes: dzdToCentimes(bookingRewardsDraft.creditDzd),
            points: bookingRewardsDraft.pointsSpent,
            voucherId: bookingRewardsDraft.voucherId,
          });
          if (!res.ok) {
            showToast({
              type: 'warning',
              title: language === 'ar' ? 'تعذر تطبيق المكافأة' : language === 'fr' ? 'Déduction fidélité refusée' : 'Reward deduction declined',
              message: res.errorMessage,
            });
            saveSucceeded = false;
            return;
          }
          reservedRedemptionId = res.redemption.id;
        }
        const created = createRentalBooking(commonFields);
        saveSucceeded = Boolean(created);
        if (created && reservedRedemptionId) {
          commitRewardRedemption(reservedRedemptionId);
        }
        if (created && bookingPromoEval.appliedPromotions.length > 0 && bookingPromoDiscountDzd > 0) {
          recordPromotionRedemptions({
            appliedPromotions: bookingPromoEval.appliedPromotions.map((a) => ({
              promotionId: a.promotion.id,
              discountDzd: a.discountDzd,
            })),
            sourceType: 'rental_booking',
            sourceId: created.id,
            partyId: rewardPartyId,
            customerName: renterName.trim(),
            orderSubtotalHtDzd: rawTotalAmount,
            tvaRate: 0,
          });
        }
      }
    };

    if (!selectedRenterId) {
      const summaryLabel = purpose.trim() || renterName.trim() || selectedUnit.name;
      runUndoBatch(
        {
          vertical: 'rental_booking',
          operationType: bookingToEdit ? 'edit' : 'create',
          summary: bookingToEdit
            ? language === 'ar'
              ? `تعديل حجز: ${summaryLabel}`
              : language === 'fr'
              ? `Modification réservation : ${summaryLabel}`
              : `Update booking: ${summaryLabel}`
            : language === 'ar'
            ? `حجز جديد: ${summaryLabel}`
            : language === 'fr'
            ? `Nouvelle réservation : ${summaryLabel}`
            : `New booking: ${summaryLabel}`,
          entityLabel: summaryLabel,
        },
        commitBooking
      );
    } else {
      commitBooking();
    }

    if (saveSucceeded) {
      onClose();
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[9990]"
      scrimClassName="bg-black/60"
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        dir={language === 'ar' ? 'rtl' : 'ltr'}
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="t-dialog font-semibold text-[var(--ink)] text-start">
              {bookingToEdit ? t('venue_modal_edit_title') : t('venue_modal_new_title')}
            </h2>
            {durationMeta.spansMultipleDays && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full t-cap font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                <CalendarRange size={20} strokeWidth={1.8} aria-hidden="true" />
                {t('venue_depth_overnight_badge')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            data-sq="ctl"
            data-sq-border="none"
            className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form id="venue-booking-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-6">
          {overlapResult.hasOverlap && (
            <div
              role="alert"
              data-sq="card"
              data-sq-border="solid"
              className="p-3.5 bg-red-50 dark:bg-red-950/50 [--sq-stroke:#ef4444] text-red-700 dark:text-red-200 flex items-start gap-3"
            >
              <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
              <div className="space-y-0.5 t-cap">
                <div className="font-semibold">
                  {overlapResult.bufferConflict
                    ? language === 'ar'
                      ? 'فترة تجهيز/تنظيف غير كافية'
                      : language === 'fr'
                      ? 'Conflit de délai de préparation'
                      : 'Turnover Buffer Conflict'
                    : t('venue_depth_overlap_title')}
                </div>
                <div>
                  {overlapResult.reasonCode === 'INVALID_WINDOW'
                    ? t('venue_depth_invalid_window_msg')
                    : `${
                        overlapResult.bufferConflict
                          ? language === 'ar'
                            ? `يلزم هامش ${turnoverBufferHours} ساعات بين الحجوزات.`
                            : language === 'fr'
                            ? `Un battement de ${turnoverBufferHours}h est requis autour de la réservation existante.`
                            : `Requires a ${turnoverBufferHours}h turnover buffer around existing booking.`
                          : t('venue_depth_overlap_msg')
                      }${
                        overlapResult.conflictingBooking
                          ? ` (${overlapResult.conflictingBooking.renterName}: ${overlapResult.conflictingBooking.startDateTime.slice(0, 16)} → ${overlapResult.conflictingBooking.endDateTime.slice(0, 16)})`
                          : ''
                      }`}
                </div>
              </div>
            </div>
          )}

          {/* Section 1: Space & Multi-Day Time Window */}
          <FiscalDateWarningBanner dateIso={startDate} compact />
          <div className="space-y-4">
            <h3 className="t-small font-semibold text-[var(--muted)]">
              {t('venue_modal_sec_space')}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <LabelSelect
                  field="BookableSpace"
                  label={t('venue_modal_field_space')}
                  value={selectedUnitId}
                  onChange={setSelectedUnitId}
                  options={rentableUnits.map((u) => ({
                    value: u.id,
                    label: u.name,
                    sublabel: `${u.type}${u.plateNumber ? ` · ${u.plateNumber}` : ''} · ${formatCurrencyAmount(u.hourlyRate, u.currency)}/h`,
                  }))}
                  searchable
                  emptyActionLabel={
                    language === 'ar'
                      ? '+ إضافة قاعة / وحدة في الإعدادات'
                      : language === 'fr'
                      ? '+ Créer un espace / unité (Paramètres)'
                      : '+ Add Space / Unit in Settings'
                  }
                  onEmptyAction={() => {
                    onClose();
                    openSettingsTab('formules', 'rental_units_catalog');
                  }}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
              </div>

              <div>
                <LabelSelect
                  field="PricingRule"
                  label={t('venue_depth_pricing_rule_label')}
                  value={selectedPricingRuleId}
                  onChange={setSelectedPricingRuleId}
                  options={[
                    { value: '', label: t('venue_depth_auto_rule_opt') },
                    ...rentalPricingRules
                      .filter((r) => r.isActive)
                      .map((r) => ({
                        value: r.id,
                        label: r.name,
                        sublabel: `WKND ×${r.weekendMultiplier} · SEAS ×${r.seasonalMultiplier}`,
                      })),
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <LabelInput
                id="booking-start-date"
                label={t('venue_modal_field_date')}
                type="date"
                value={startDate}
                onChange={(v) => {
                  setStartDate(v);
                  if (v > endDate) setEndDate(v);
                }}
                required
              />

              <LabelInput
                id="booking-end-date"
                label={t('venue_depth_field_end_date')}
                type="date"
                value={endDate}
                onChange={setEndDate}
              />

              <LabelInput
                id="booking-start-time"
                label={t('venue_modal_field_start_time')}
                type="time"
                value={startTime}
                onChange={setStartTime}
              />

              <LabelInput
                id="booking-end-time"
                label={`${t('venue_modal_field_end_time')} (${t('venue_modal_duration_label', { hours: durationHours })})`}
                type="time"
                value={endTime}
                onChange={setEndTime}
              />
            </div>
          </div>

          {/* Section 2: Renter & Event Details */}
          <div className="space-y-4 pt-4 border-t border-[var(--atr-divider)]">
            <h3 className="t-small font-semibold text-[var(--muted)]">
              {t('venue_modal_sec_renter')}
            </h3>

            {rentalRenters.length > 0 && !bookingToEdit && (
              <div>
                <LabelSelect
                  field="ExistingRenter"
                  label={t('venue_modal_select_existing')}
                  value={selectedRenterId}
                  onChange={handleSelectRenter}
                  options={[
                    { value: '', label: t('venue_modal_renter_walkin_opt') },
                    ...rentalRenters.map((r) => ({
                      value: r.id,
                      label: `${r.fullName} ${r.companyName ? `(${r.companyName})` : ''}`,
                      sublabel: r.phone,
                    })),
                  ]}
                  searchable
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <LabelInput
                field="Renter Full Name"
                label={t('venue_modal_field_renter_name')}
                value={renterName}
                onChange={setRenterName}
                width="100%"
                height={40}
                corner={12}
                required
              />

              <LabelInput
                field="Company"
                label={t('venue_modal_field_renter_company')}
                value={renterCompany}
                onChange={setRenterCompany}
                width="100%"
                height={40}
                corner={12}
              />

              <LabelInput
                field="Phone Number"
                label={t('venue_modal_field_renter_phone')}
                type="tel"
                value={renterPhone}
                onChange={setRenterPhone}
                width="100%"
                height={40}
                corner={12}
              />

              <LabelInput
                field="Email Address"
                label={t('venue_modal_field_renter_email')}
                type="email"
                value={renterEmail}
                onChange={setRenterEmail}
                width="100%"
                height={40}
                corner={12}
              />

              <div className="md:col-span-2">
                <LabelInput
                  field="Event Title"
                  label={t('venue_modal_field_purpose')}
                  placeholder={t('venue_modal_field_purpose_ph')}
                  value={purpose}
                  onChange={setPurpose}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div>
                <LabelInput
                  id="booking-attendees"
                  label={t('venue_modal_field_attendees')}
                  type="number"
                  min="1"
                  max={selectedUnit?.capacity ? selectedUnit.capacity + 50 : 500}
                  value={attendeeCount}
                  onChange={(val) => setAttendeeCount(Number(val) || 1)}
                />
                {selectedUnit?.capacity && attendeeCount > selectedUnit.capacity && (
                  <p className="t-cap text-amber-500 mt-1">
                    Exceeds nominal space capacity ({selectedUnit.capacity} max).
                  </p>
                )}
              </div>

              <div>
                <LabelSelect
                  field="ReservationStatus"
                  label={t('venue_modal_field_status')}
                  value={status}
                  onChange={(val) => setStatus(val as BookingStatus)}
                  options={[
                    { value: 'Confirmed', label: t('venue_filter_confirmed') },
                    { value: 'CheckedIn', label: t('venue_filter_in_use') },
                    { value: 'Tentative', label: t('venue_filter_inquiries') },
                    { value: 'Completed', label: t('venue_filter_completed') },
                    { value: 'Cancelled', label: t('status_cancelled') },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>

            {(unitMode === 'vehicle' || unitMode === 'gear') && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {unitMode === 'vehicle' && (
                  <>
                    <LabelInput
                      id="booking-driver-license"
                      label={t('venue_depth_driver_license')}
                      value={driverLicenseNumber}
                      onChange={setDriverLicenseNumber}
                      placeholder="16/123456-B"
                    />
                    <LabelInput
                      id="booking-driver-license-exp"
                      label={t('venue_depth_driver_license_exp')}
                      type="date"
                      value={driverLicenseExpiry}
                      onChange={setDriverLicenseExpiry}
                    />
                    <LabelInput
                      id="booking-odometer-out"
                      label={t('venue_depth_odometer_out')}
                      type="number"
                      value={mileageOut}
                      onChange={setMileageOut}
                    />
                    <LabelInput
                      id="booking-fuel-out"
                      label={t('venue_depth_fuel_out')}
                      type="number"
                      min="0"
                      max="100"
                      value={fuelOutPct}
                      onChange={setFuelOutPct}
                    />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Section 3: Add-on Equipment & Services (Progressive Disclosure) */}
          <div className="pt-4 border-t border-[var(--atr-divider)]">
            <button
              type="button"
              onClick={() => setShowAddonsDisclosure((prev) => !prev)}
              aria-expanded={showAddonsDisclosure}
              className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
            >
              <div className="min-w-0">
                <span className="t-small font-semibold text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors block">
                  {t('venue_modal_sec_addons')}
                </span>
                {!showAddonsDisclosure && (
                  <span className="t-cap text-[var(--muted)] block truncate">
                    {formatDisclosureSummary(
                      [
                        addons.length > 0
                          ? `${addons.length} · ${formatCurrencyAmount(addonsTotal, selectedUnit?.currency)}`
                          : null,
                      ],
                      language === 'ar' ? 'إضافة معدات أو خدمات إضافية' : language === 'fr' ? 'Ajouter équipements ou services' : 'Optional equipment & services'
                    )}
                  </span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showAddonsDisclosure ? 'rotate-180' : ''}`}
              />
            </button>

            {showAddonsDisclosure && (
              <div className="space-y-4 pt-3">
                {addons.length > 0 && (
                  <div className="space-y-2">
                    {addons.map((a) => (
                      <div
                        key={a.id}
                        data-sq="ctl"
                        data-sq-border="none"
                        className="flex items-center justify-between p-3 bg-[var(--panel)] t-cap"
                      >
                        <div>
                          <span className="font-medium text-[var(--ink)]">{a.name}</span>
                          <span className="text-[var(--muted)] ms-2 tabular-nums">
                            {formatCurrencyAmount(a.unitPrice, selectedUnit?.currency)} × {a.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-[var(--ink)] tabular-nums">
                            {formatCurrencyAmount(a.totalPrice, selectedUnit?.currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAddon(a.id)}
                            className="text-[var(--muted)] hover:text-red-500 transition-colors cursor-pointer"
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="flex-1 w-full">
                    <LabelInput
                      field="AddonName"
                      label={t('venue_modal_addon_ph_name')}
                      placeholder="e.g. 4K Projector / Catering"
                      value={newAddonName}
                      onChange={setNewAddonName}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div className="w-full sm:w-32">
                    <LabelInput
                      field="AddonPrice"
                      label={t('venue_modal_addon_ph_price')}
                      type="number"
                      placeholder="0"
                      value={newAddonPrice || ''}
                      onChange={(val) => setNewAddonPrice(Number(val) || 0)}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAddon}
                    data-sq="ctl"
                    data-sq-border="none"
                    className="w-full sm:w-auto h-[40px] px-4 bg-[var(--panel)] hover:bg-[var(--hover)] t-small font-medium text-[var(--ink)] transition-colors flex items-center justify-center gap-2 shrink-0 mt-3 sm:mt-0 cursor-pointer"
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden="true" /> {t('venue_modal_btn_add_addon').replace(/^\+\s*/, '')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Caution, Pricing Rules, Wedding Schedule & Signature */}
          <div className="space-y-4 pt-4 border-t border-[var(--atr-divider)]">
            <h3 className="t-small font-semibold text-[var(--muted)]">
              {t('venue_modal_sec_financials')}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <LabelInput
                  id="booking-deposit"
                  label={`${t('venue_modal_field_deposit')} (${defaultDepositPercent}%)`}
                  type="number"
                  value={depositAmount}
                  onChange={(val) => {
                    setDepositManuallyEdited(true);
                    setDepositAmount(Number(val) || 0);
                  }}
                />
              </div>

              <div>
                <LabelSelect
                  field="EscrowStatus"
                  label={t('venue_modal_field_deposit_status')}
                  value={depositStatus}
                  onChange={(val) => setDepositStatus(val as DepositStatus)}
                  options={[
                    { value: 'Held', label: t('venue_held_status') },
                    { value: 'Pending', label: t('status_pending') },
                    { value: 'Refunded', label: t('venue_refunded_status') },
                    { value: 'Retained', label: t('venue_deducted_status') },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div>
                <LabelInput
                  id="booking-paid-amount"
                  label={t('venue_modal_field_paid_amount')}
                  type="number"
                  value={paidAmount}
                  onChange={(val) => setPaidAmount(Number(val) || 0)}
                />
              </div>
            </div>

            {!bookingToEdit && (
              <div className="space-y-3">
                <CheckoutPromotionsWidget
                  branchId={currentBranch?.id}
                  partyId={linkedRenterPartyId}
                  customerName={renterName}
                  subtotalHtDzd={rawTotalAmount}
                  tvaRate={0}
                  itemIds={bookingPromoItemIds}
                  manualCode={bookingPromoCode}
                  onManualCodeChange={setBookingPromoCode}
                  evaluation={bookingPromoEval}
                  compact
                />
                <CheckoutRewardsWidget
                  partyId={linkedRenterPartyId}
                  phone={renterPhone}
                  grossPayableDzd={bookingNetAfterPromoDzd}
                  value={bookingRewardsDraft}
                  onChange={setBookingRewardsDraft}
                  compact
                />
              </div>
            )}

            <div
              data-sq="card"
              data-sq-border="none"
              className="p-4 bg-[var(--panel)] space-y-2 t-cap"
            >
              <div className="flex justify-between text-[var(--atr-ink-2)]">
                <span>{t('venue_modal_calc_space_base', { hours: durationHours })}</span>
                <span className="font-medium text-[var(--ink)] tabular-nums">
                  {formatCurrencyAmount(baseAmount, selectedUnit?.currency)}
                </span>
              </div>
              {(pricingBreakdown.weekendMultiplier !== 1 ||
                pricingBreakdown.seasonalMultiplier !== 1 ||
                pricingBreakdown.appliedRuleName) && (
                <div className="flex justify-between text-[var(--muted)]">
                  <span>
                    {pricingBreakdown.appliedRuleName || t('venue_depth_pricing_rule_label')} (
                    {t('venue_depth_weekend_mult')} ×{pricingBreakdown.weekendMultiplier} ·{' '}
                    {t('venue_depth_seasonal_mult')} ×{pricingBreakdown.seasonalMultiplier})
                  </span>
                  <span className="tabular-nums">
                    {pricingBreakdown.weekendHours}h wknd
                  </span>
                </div>
              )}
              {addonsTotal > 0 && (
                <div className="flex justify-between text-[var(--atr-ink-2)]">
                  <span>{t('venue_modal_calc_addons')}</span>
                  <span className="font-medium text-[var(--ink)] tabular-nums">
                    +{formatCurrencyAmount(addonsTotal, selectedUnit?.currency)}
                  </span>
                </div>
              )}
              {bookingPromoDiscountDzd > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>
                    {language === 'ar'
                      ? 'تخفيض العرض الترويجي'
                      : language === 'fr'
                      ? 'Remise promotionnelle'
                      : 'Promotional Discount'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrencyAmount(bookingPromoDiscountDzd, selectedUnit?.currency)}
                  </span>
                </div>
              )}
              {bookingRewardDiscountDzd > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>
                    {language === 'ar'
                      ? 'خصم نقاط / رصيد الولاء'
                      : language === 'fr'
                      ? 'Déduction Fidélité / Avoir'
                      : 'Loyalty / Credit Deduction'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrencyAmount(bookingRewardDiscountDzd, selectedUnit?.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[var(--ink)] pt-2 border-t border-[var(--atr-divider)]">
                <span>{t('venue_modal_calc_total')}</span>
                <span className="t-body tabular-nums">
                  {formatCurrencyAmount(totalAmount, selectedUnit?.currency)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--muted)] t-cap">
                <span>{t('venue_voucher_balance_due')}</span>
                <span
                  className={`font-semibold tabular-nums ${
                    balanceDue > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {formatCurrencyAmount(balanceDue, selectedUnit?.currency)}
                </span>
              </div>
            </div>

            {/* Contract, Staged Schedule & Signature (Progressive Disclosure) */}
            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                onClick={() => setShowContractDisclosure((prev) => !prev)}
                aria-expanded={showContractDisclosure}
                className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors block">
                    {language === 'ar' ? 'العقد، التوقيع وجدول الدفع' : language === 'fr' ? 'Contrat, signature & échéancier' : 'Contract, signature & schedule'}
                  </span>
                  {!showContractDisclosure && (
                    <span className="t-cap text-[var(--muted)] block truncate">
                      {formatDisclosureSummary(
                        [
                          contractSigned ? t('venue_modal_field_contract_signed') : null,
                          useWeddingSchedule ? t('venue_depth_wedding_schedule_title') : null,
                          contractSignerName || null,
                        ],
                        language === 'ar' ? 'إعدادات العقد والتوقيع' : language === 'fr' ? 'Modèle de contrat et signature' : 'Optional contract & signature options'
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showContractDisclosure ? 'rotate-180' : ''}`}
                />
              </button>

              {showContractDisclosure && (
                <div className="space-y-4 pt-3">
                  <div
                    className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[var(--lbi-bg,var(--panel))]"
                    data-sq="ctl"
                    data-sq-border="none"
                  >
                    <span className="t-cap font-medium text-[var(--atr-ink-2)]">
                      {t('venue_depth_wedding_schedule_toggle')}
                    </span>
                    <LiveSwitch
                      checked={useWeddingSchedule}
                      onCheckedChange={setUseWeddingSchedule}
                      aria-label={t('venue_depth_wedding_schedule_toggle')}
                    />
                  </div>

                  {stagedSchedulePreview && stagedSchedulePreview.length > 0 && (
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-3 bg-[var(--panel)] space-y-1.5 t-cap"
                    >
                      <div className="font-semibold text-[var(--ink)]">
                        {t('venue_depth_wedding_schedule_title')}
                      </div>
                      {stagedSchedulePreview.map((stg) => (
                        <div
                          key={stg.id}
                          className="flex justify-between text-[var(--atr-ink-2)] tabular-nums"
                        >
                          <span>
                            {stg.label} ({stg.dueDate})
                          </span>
                          <span className="font-semibold">
                            {formatCurrencyAmount(stg.amountDzd, selectedUnit?.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <LabelSelect
                        field="ContractTemplate"
                        label={t('venue_depth_contract_template')}
                        value={contractTemplateId}
                        onChange={setContractTemplateId}
                        options={[
                          { value: '', label: t('venue_depth_default_template') },
                          ...rentalContractTemplates.map((tpl) => ({
                            value: tpl.id,
                            label: tpl.name,
                            sublabel: tpl.rentalMode,
                          })),
                        ]}
                        width="100%"
                        height={40}
                        corner={12}
                      />

                      <LabelInput
                        id="booking-signer-name"
                        label={t('venue_depth_signer_name')}
                        value={contractSignerName}
                        onChange={setContractSignerName}
                        placeholder={renterName || 'Signer full name'}
                      />
                    </div>

                    <div
                      className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[var(--lbi-bg,var(--panel))]"
                      data-sq="ctl"
                      data-sq-border="none"
                    >
                      <span className="t-cap font-medium text-[var(--atr-ink-2)]">
                        {t('venue_modal_field_contract_signed')}
                      </span>
                      <LiveSwitch
                        checked={contractSigned}
                        onCheckedChange={setContractSigned}
                        aria-label={t('venue_modal_field_contract_signed')}
                      />
                    </div>

                    {contractSigned && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between t-cap text-[var(--muted)]">
                          <span className="flex items-center gap-1.5 font-medium">
                            <PenTool size={20} strokeWidth={1.8} aria-hidden="true" /> {t('venue_depth_signature_pad')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setContractSignatureData('')}
                            className="text-[var(--muted)] hover:text-[var(--brand-text)] cursor-pointer"
                          >
                            {t('venue_depth_clear_sig')}
                          </button>
                        </div>
                        <svg
                          ref={sigSvgRef}
                          viewBox="0 0 320 80"
                          onPointerDown={handleSigPointerDown}
                          onPointerMove={handleSigPointerMove}
                          onPointerUp={handleSigPointerUp}
                          onPointerLeave={handleSigPointerUp}
                          className="w-full h-20 bg-[var(--pod)] border border-[var(--atr-divider)] rounded-lg touch-none cursor-crosshair"
                        >
                          {contractSignatureData && (
                            <path
                              d={contractSignatureData}
                              fill="none"
                              stroke="var(--pri)"
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <EntityAttachmentsPod
            entityType="rental_booking"
            entityId={bookingToEdit?.id || 'draft_booking'}
            entityLabel={renterName || purpose || 'Réservation'}
            compact
            readOnly={!canMutateBooking}
          />
        </form>

        <div className="px-6 py-4 border-t border-[var(--atr-divider)] flex items-center justify-end gap-3 shrink-0 bg-[var(--atr-pop)]">
          <AtriumButton type="button" variant="secondary" onClick={onClose}>
            {t('action_cancel')}
          </AtriumButton>
          {canMutateBooking && (
            <AtriumButton
              type="submit"
              form="venue-booking-form"
              variant="primary"
              glow
              disabled={overlapResult.hasOverlap}
              icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {bookingToEdit ? t('action_save') : t('venue_reserve_space')}
            </AtriumButton>
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
