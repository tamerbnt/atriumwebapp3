import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Wallet,
  CheckCircle2,
  Plus,
  Printer,
  X,
  Bell,
  Receipt,
  Eye,
  CreditCard,
  Percent,
  FileSignature,
  Share2,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentEduEnrollmentsFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  selectCurrentPromotionRedemptionsFromState,
  selectCurrentCrmPartyLinksFromState,
  useAtriumActions,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import {
  buildStructuredPrintTableHtml,
  emitPrintFallbackEvent,
  executePrintHtml,
  printActivePrintModal,
} from '../../../utils/printEngine';
import { EduDiscountType, EduEnrollment } from '../../../types';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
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
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import {
  computeTuitionWithDiscountsAndRefund,
  evaluateEnrollmentDunning,
  renderEduEnrollmentContract,
} from '../../../utils/educationDepth';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticModalShell,
  useRetainedModalValue,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

type PaymentFilterKey = 'all' | 'pending' | 'partial' | 'overdue' | 'paid';

export interface EducationFinanceViewProps {
  embedded?: boolean;
}

export const EducationFinanceView: React.FC<EducationFinanceViewProps> = ({ embedded = false }) => {
  const { t, isRtl, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();

  const {
    eduEnrollments,
    eduStudents,
    eduCohorts,
    currentBusiness,
    currentBranch,
    branches,
    promotionRedemptions,
    crmPartyLinks,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      eduEnrollments: selectCurrentEduEnrollmentsFromState(s),
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduCohorts: selectCurrentEduCohortsFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      promotionRedemptions: selectCurrentPromotionRedemptionsFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    recordTuitionPayment,
    dispatchEducationDunningReminders,
    applyEnrollmentDiscountOrRefund,
    signEduEnrollmentContract,
    createEnrollmentUnifiedInvoice,
    recordPromotionRedemptions,
    reserveRewardRedemption,
    commitRewardRedemption,
    ensurePartyForEntity,
    retryCloudSync,
  } = useAtriumActions();

  const [filterKey, setFilterKey] = useState<PaymentFilterKey>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedEnrollmentIds, setPinnedEnrollmentIds] = useState<Set<string>>(() => new Set<string>());
  const [financeSortBy, setFinanceSortBy] = useState<string>('student');
  const [financeSortDir, setFinanceSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedEnrollmentForPayment, setSelectedEnrollmentForPayment] = useState<EduEnrollment | null>(null);
  const [detailEnrollment, setDetailEnrollment] = useState<EduEnrollment | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'summary' | 'installments' | 'actions'>('summary');
  const [selectedInstallmentIndex, setSelectedInstallmentIndex] = useState<number>(0);
  const [paymentAmount, setPaymentAmount] = useState<number>(15000);
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [paymentPromoCode, setPaymentPromoCode] = useState<string>('');
  const [paymentRewardsDraft, setPaymentRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [receiptToPrint, setReceiptToPrint] = useState<{
    studentName: string;
    cohortName: string;
    amount: number;
    method: string;
    date: string;
    receiptNumber: string;
  } | null>(null);
  const [discountModalEnrollment, setDiscountModalEnrollment] = useState<EduEnrollment | null>(null);
  const [discountForm, setDiscountForm] = useState({
    discountType: 'sibling' as EduDiscountType,
    siblingDiscountDzd: 0,
    scholarshipDzd: 0,
    customDiscountDzd: 0,
    discountReason: '',
    refundDzd: 0,
    refundReason: '',
  });
  const [contractModalEnrollment, setContractModalEnrollment] = useState<EduEnrollment | null>(null);
  const [contractSignerName, setContractSignerName] = useState('');
  const [contractPrintPages, setContractPrintPages] = useState<PrintSheetPage[] | null>(null);
  const [shareReceiptOpen, setShareReceiptOpen] = useState(false);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    eduEnrollments.forEach((enr) => {
      const b = resolveRecordBranch(enr, branchesById, currentBranch, language).name;
      map.set(b, (map.get(b) || 0) + 1);
    });
    return map;
  }, [eduEnrollments, branchesById, currentBranch, language]);

  const totalBilled = eduEnrollments.reduce((sum, e) => sum + (e.agreedTuition || 0), 0);
  const totalCollected = eduEnrollments.reduce((sum, e) => sum + (e.paidAmount || 0), 0);
  const totalOutstanding = totalBilled - totalCollected;
  const collectionVelocity = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
  const overdueBalance = eduEnrollments
    .filter((e) => e.paymentStatus === 'Overdue')
    .reduce((sum, e) => sum + e.balanceDue, 0);

  const filteredEnrollments = useMemo(() => {
    return eduEnrollments.filter((e) => {
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(e, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (!(filterKey === 'all' || e.paymentStatus.toLowerCase() === filterKey.toLowerCase())) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          e.studentName.toLowerCase().includes(q) ||
          e.cohortName.toLowerCase().includes(q) ||
          e.studentId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [eduEnrollments, branchFilter, filterKey, searchQuery, branchesById, currentBranch, language]);

  const sortedEnrollments = useMemo(() => {
    return [...filteredEnrollments].sort((a, b) => {
      const aPinned = pinnedEnrollmentIds.has(a.id);
      const bPinned = pinnedEnrollmentIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (financeSortBy === 'agreedTuition') {
        cmp = (a.agreedTuition || 0) - (b.agreedTuition || 0);
      } else if (financeSortBy === 'paidAndBalance') {
        cmp = (a.balanceDue || 0) - (b.balanceDue || 0);
      } else if (financeSortBy === 'status') {
        cmp = a.paymentStatus.localeCompare(b.paymentStatus);
      } else if (financeSortBy === 'cohort') {
        cmp = a.cohortName.localeCompare(b.cohortName);
      } else if (financeSortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = a.studentName.localeCompare(b.studentName);
      }
      return financeSortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredEnrollments, pinnedEnrollmentIds, financeSortBy, financeSortDir, branchesById, currentBranch, language]);

  const activeEnrollment = useMemo(() => {
    if (!detailEnrollment) return null;
    return eduEnrollments.find((e) => e.id === detailEnrollment.id) || detailEnrollment;
  }, [detailEnrollment, eduEnrollments]);

  const paymentEnrollmentHasPromo = useMemo(() => {
    if (!selectedEnrollmentForPayment) return false;
    return promotionRedemptions.some(
      (r) => r.sourceType === 'education_enrollment' && r.sourceId === selectedEnrollmentForPayment.id
    );
  }, [selectedEnrollmentForPayment, promotionRedemptions]);
  const paymentStudentPartyId = useMemo(() => {
    if (!selectedEnrollmentForPayment) return undefined;
    return crmPartyLinks.find(
      (l) => !l.deletedAt && l.entityId === selectedEnrollmentForPayment.studentId
    )?.partyId;
  }, [selectedEnrollmentForPayment, crmPartyLinks]);
  const paymentCohortItemIds = useMemo(
    () => (selectedEnrollmentForPayment ? [selectedEnrollmentForPayment.cohortId] : []),
    [selectedEnrollmentForPayment]
  );
  const paymentPromoBaseDzd =
    selectedEnrollmentForPayment && !paymentEnrollmentHasPromo
      ? Math.max(0, selectedEnrollmentForPayment.balanceDue || 0)
      : 0;
  const paymentPromoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: paymentStudentPartyId,
    customerName: selectedEnrollmentForPayment?.studentName,
    subtotalHtDzd: paymentPromoBaseDzd,
    tvaRate: 0,
    itemIds: paymentCohortItemIds,
    manualCode: paymentPromoCode,
  });
  const paymentPromoDiscountDzd = Math.min(
    paymentPromoBaseDzd,
    Math.max(0, Math.round(paymentPromoEval.totalDiscountHtDzd || 0))
  );

  const handleOpenPayment = useCallback((enrollment: EduEnrollment, instIndex = 0) => {
    setSelectedEnrollmentForPayment(enrollment);
    setSelectedInstallmentIndex(instIndex);
    setPaymentPromoCode('');
    setPaymentRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    const inst = enrollment.installments?.[instIndex];
    setPaymentAmount(inst && !inst.isPaid ? inst.amount : enrollment.balanceDue);
  }, []);

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !selectedEnrollmentForPayment) return;
    const rewardDiscountDzd = Math.max(0, Math.round(paymentRewardsDraft.totalDiscountDzd || 0));
    const totalCombinedDiscountDzd = paymentPromoDiscountDzd + rewardDiscountDzd;
    const netMaxPayable = Math.max(
      0,
      (selectedEnrollmentForPayment.balanceDue || 0) - totalCombinedDiscountDzd
    );
    const effectivePaidAmount = Math.min(netMaxPayable, Math.max(0, paymentAmount));
    const promoCurrency = selectedEnrollmentForPayment.currency || businessCurrency;
    const matchedStudent = eduStudents.find((s) => s.id === selectedEnrollmentForPayment.studentId);
    let targetPartyId = paymentRewardsDraft.resolvedPartyId || paymentStudentPartyId;

    if (rewardDiscountDzd > 0 || paymentRewardsDraft.voucherId) {
      if (!targetPartyId) {
        targetPartyId = ensurePartyForEntity({
          sourceVertical: 'education_cohort',
          entityType: 'student',
          entityId: selectedEnrollmentForPayment.studentId,
          displayName: selectedEnrollmentForPayment.studentName,
          phone: matchedStudent?.phone,
          email: matchedStudent?.email,
        }).party.id;
      }
      const res = reserveRewardRedemption({
        partyId: targetPartyId,
        sourceDocType: 'edu_tuition',
        sourceDocId: selectedEnrollmentForPayment.id,
        avoirCentimes: dzdToCentimes(paymentRewardsDraft.avoirDzd),
        creditCentimes: dzdToCentimes(paymentRewardsDraft.creditDzd),
        points: paymentRewardsDraft.pointsSpent,
        voucherId: paymentRewardsDraft.voucherId,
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

    const promoParts: string[] = [];
    if (paymentPromoDiscountDzd > 0 && paymentPromoEval.appliedPromotions.length > 0) {
      promoParts.push(
        paymentPromoEval.appliedPromotions
          .map((a) => `${a.promotion.name} (-${formatMoney(a.discountDzd, promoCurrency)})`)
          .join(', ')
      );
    }
    if (rewardDiscountDzd > 0) {
      promoParts.push(`Fidélité (-${formatMoney(rewardDiscountDzd, promoCurrency)})`);
    }
    const promoNote = promoParts.length > 0 ? promoParts.join(' · ') : undefined;

    recordTuitionPayment(
      selectedEnrollmentForPayment.id,
      selectedInstallmentIndex,
      effectivePaidAmount,
      paymentMethod,
      totalCombinedDiscountDzd > 0
        ? { promoDiscountDzd: totalCombinedDiscountDzd, promoNote }
        : undefined
    );
    if (paymentPromoDiscountDzd > 0 && paymentPromoEval.appliedPromotions.length > 0) {
      recordPromotionRedemptions({
        appliedPromotions: paymentPromoEval.appliedPromotions.map((a) => ({
          promotionId: a.promotion.id,
          discountDzd: a.discountDzd,
        })),
        sourceType: 'education_enrollment',
        sourceId: selectedEnrollmentForPayment.id,
        partyId: targetPartyId,
        customerName: selectedEnrollmentForPayment.studentName,
        orderSubtotalHtDzd: paymentPromoBaseDzd,
        tvaRate: 0,
      });
    }
    setReceiptToPrint({
      studentName: selectedEnrollmentForPayment.studentName,
      cohortName: selectedEnrollmentForPayment.cohortName,
      amount: effectivePaidAmount,
      method: paymentMethod,
      date: new Date().toISOString().split('T')[0],
      receiptNumber: `REC-${Date.now().toString().slice(-6)}`,
    });
    setPaymentPromoCode('');
    setPaymentRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setSelectedEnrollmentForPayment(null);
  };

  const handleBatchMarkInstallmentPaid = () => {
    if (selectedEnrollmentIds.size === 0) return;
    const targets = eduEnrollments.filter((enr) => selectedEnrollmentIds.has(enr.id) && enr.balanceDue > 0);
    if (targets.length === 0) {
      setSelectedEnrollmentIds(new Set<string>());
      return;
    }
    runUndoBatch(
      {
        vertical: 'education_cohort',
        operationType: 'bulk',
        affectedCount: targets.length,
        summary: isAr
          ? `تسجيل دفعات (${targets.length})`
          : isEn
          ? `Log payments (${targets.length})`
          : `Encaissement échéances (${targets.length})`,
      },
      () => {
        targets.forEach((enr) => {
          const nextIndex = enr.installments?.findIndex((i) => !i.isPaid) ?? 0;
          const inst = enr.installments?.[nextIndex];
          const amt = inst ? inst.amount : enr.balanceDue;
          recordTuitionPayment(enr.id, Math.max(0, nextIndex), amt, 'Cash');
        });
      }
    );
    setSelectedEnrollmentIds(new Set<string>());
  };

  const handleOpenDiscountModal = useCallback((enr: EduEnrollment) => {
    setDiscountForm({
      discountType: enr.discountType || 'sibling',
      siblingDiscountDzd: enr.siblingDiscountAmount || 0,
      scholarshipDzd: enr.scholarshipAmount || 0,
      customDiscountDzd: 0,
      discountReason: enr.discountReason || '',
      refundDzd: 0,
      refundReason: '',
    });
    setDiscountModalEnrollment(enr);
  }, []);

  const handleSaveDiscountOrRefund = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !discountModalEnrollment) return;
    applyEnrollmentDiscountOrRefund(discountModalEnrollment.id, {
      discountType: discountForm.discountType,
      siblingDiscountDzd: discountForm.siblingDiscountDzd,
      scholarshipDzd: discountForm.scholarshipDzd,
      customDiscountDzd: discountForm.customDiscountDzd,
      discountReason: discountForm.discountReason || undefined,
      refundDzd: discountForm.refundDzd,
      refundReason: discountForm.refundReason || undefined,
    });
    setDiscountModalEnrollment(null);
  };

  const handleOpenContractModal = useCallback(
    (enr: EduEnrollment) => {
      const stu = eduStudents.find((s) => s.id === enr.studentId);
      setContractSignerName(enr.contractSignerName || stu?.guardianName || enr.studentName);
      setContractModalEnrollment(enr);
    },
    [eduStudents]
  );

  const handleBatchSendReminder = () => {
    const res = dispatchEducationDunningReminders(Array.from(selectedEnrollmentIds));
    showToast({
      type: res.dispatchedCount > 0 ? 'success' : 'info',
      title: isAr ? 'تم إرسال التنبيهات' : isEn ? 'Dunning Notices Dispatched' : 'Relances Émises',
      message: `${res.dispatchedCount} ${isAr ? 'تذكير مستحق' : isEn ? 'overdue reminder(s) logged & dispatched' : 'relance(s) transmise(s)'}.`,
    });
    setSelectedEnrollmentIds(new Set<string>());
  };

  const handleExportCSV = useCallback(() => {
    const headers = [
      'ID Inscription',
      'Apprenant',
      'ID Étudiant',
      'Branche',
      'Formation / Cohorte',
      'Date Inscription',
      `Frais de Scolarité (${businessCurrency})`,
      `Remise (${businessCurrency})`,
      `Montant Payé (${businessCurrency})`,
      `Reste à Payer (${businessCurrency})`,
      'Statut Paiement',
      'Nombre Échéances',
      'Échéances Payées',
      'Statut Dossier',
    ];
    const rows = sortedEnrollments.map((enr) => {
      const paidInstCount = enr.installments?.filter((i) => i.isPaid).length || 0;
      const totalInstCount = enr.installments?.length || 0;
      return [
        enr.id,
        enr.studentName,
        enr.studentId,
        resolveRecordBranch(enr, branchesById, currentBranch, language).name,
        enr.cohortName,
        enr.enrolledAt ? enr.enrolledAt.split('T')[0] : '',
        String(enr.agreedTuition),
        String(enr.discountAmount || 0),
        String(enr.paidAmount),
        String(enr.balanceDue),
        enr.paymentStatus,
        String(totalInstCount),
        String(paidInstCount),
        enr.status,
      ];
    });
    downloadCsvSafe(`scolarite_reglements_${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    showToast({
      type: 'success',
      title: 'Grand Livre Exporté',
      message: `${sortedEnrollments.length} contrats de scolarité exportés au format CSV.`,
    });
  }, [sortedEnrollments, branchesById, currentBranch, language, businessCurrency]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: eduEnrollments.length },
      ...Array.from(branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
    ];
    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / المؤسسة' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOpts,
      },
      {
        id: 'paymentStatus',
        label: isAr ? 'وضعية السداد' : isEn ? 'Payment Status' : 'Statut Paiement',
        value: filterKey,
        onChange: (v) => setFilterKey(v as PaymentFilterKey),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: t('edu_filter_all') },
          { value: 'pending', label: isAr ? 'معلق' : isEn ? 'Unpaid' : 'Impayé' },
          { value: 'partial', label: isAr ? 'جزئي' : isEn ? 'Partial' : 'Partiel' },
          { value: 'overdue', label: isAr ? 'متأخر' : isEn ? 'Overdue' : 'Retard' },
          { value: 'paid', label: isAr ? 'مدفوع' : isEn ? 'Paid' : 'Payé' },
        ],
      },
    ];
  }, [branchFilter, filterKey, branchCounts, eduEnrollments.length, isAr, isEn, t]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (filterKey !== 'all') {
      chips.push({
        key: 'status',
        label: filterKey,
        onRemove: () => setFilterKey('all'),
      });
    }
    return chips;
  }, [branchFilter, filterKey, isAr, isEn]);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (filterKey !== 'all' ? 1 : 0);

  const getEnrollmentRowMeta = useCallback(
    (enr: EduEnrollment): KineticRowMeta => ({
      avatarText: enr.studentName.slice(0, 2).toUpperCase(),
      subline: `${enr.cohortName} · ID ${enr.studentId}`,
      categoryLabel: `${enr.installments?.length || 1} ${isAr ? 'أقساط' : 'échéances'}`,
      statusVariant:
        enr.paymentStatus === 'Paid'
          ? 'active'
          : enr.paymentStatus === 'Overdue'
          ? 'blocked'
          : 'warning',
      statusLabel:
        enr.paymentStatus === 'Paid'
          ? t('edu_tuition_paid')
          : enr.paymentStatus === 'Overdue'
          ? t('edu_tuition_overdue')
          : t('edu_tuition_partial'),
      metricPrimary: formatMoney(enr.paidAmount, businessCurrency),
      metricSecondary: enr.balanceDue > 0 ? `${formatMoney(enr.balanceDue, businessCurrency)} dû` : formatMoney(enr.agreedTuition, businessCurrency),
      detailCol1: {
        heading: isAr ? 'الطالب والفوج' : isEn ? 'Student & Cohort' : 'Apprenant & Cohorte',
        primaryText: enr.studentName,
        secondaryText: enr.cohortName,
        tertiaryText: `ID: ${enr.studentId}`,
      },
      detailCol2: {
        heading: isAr ? 'الرسوم والمدفوع' : isEn ? 'Tuition & Paid' : 'Scolarité & Encaissé',
        primaryText: `${formatMoney(enr.paidAmount, businessCurrency)} / ${formatMoney(enr.agreedTuition, businessCurrency)}`,
        secondaryText: `${enr.installments?.length || 1} ${isAr ? 'أقساط' : 'tranches'}`,
      },
      detailCol3: {
        heading: isAr ? 'المتبقي والحالة' : isEn ? 'Balance Due' : 'Reste & Statut',
        primaryText: enr.balanceDue > 0 ? formatMoney(enr.balanceDue, businessCurrency) : (isAr ? 'مسدد بالكامل' : 'Soldé'),
        secondaryText:
          enr.paymentStatus === 'Paid'
            ? t('edu_tuition_paid')
            : enr.paymentStatus === 'Overdue'
            ? t('edu_tuition_overdue')
            : t('edu_tuition_partial'),
      },
    }),
    [isAr, isEn, t, businessCurrency]
  );

  const getEnrollmentFanActions = useCallback(
    (enr: EduEnrollment): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setDetailEnrollment(enr);
          setInspectorTab('summary');
        },
      },
      ...(!isReadOnlyAuditor && enr.balanceDue > 0
        ? [
            {
              id: 'pay',
              label: isAr ? 'تحصيل' : isEn ? 'Collect' : 'Encaisser',
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenPayment(enr, 0),
            },
          ]
        : [
            {
              id: 'receipt',
              label: isAr ? 'وصل' : isEn ? 'Receipt' : 'Reçu',
              icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () =>
                setReceiptToPrint({
                  studentName: enr.studentName,
                  cohortName: enr.cohortName,
                  amount: enr.paidAmount,
                  method: 'Comptant / Virement',
                  date: enr.enrolledAt ? enr.enrolledAt.split('T')[0] : new Date().toISOString().split('T')[0],
                  receiptNumber: `REC-${enr.id.slice(-6)}`,
                }),
            },
          ]),
    ],
    [isAr, isEn, handleOpenPayment, isReadOnlyAuditor]
  );

  const getEnrollmentDetailActions = useCallback(
    (enr: EduEnrollment): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isEn ? 'Open' : 'Ouvrir',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setDetailEnrollment(enr);
          setInspectorTab('summary');
        },
      },
      ...(!isReadOnlyAuditor && enr.balanceDue > 0
        ? [
            {
              id: 'pay',
              label: t('edu_btn_log_payment'),
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleOpenPayment(enr, 0),
            },
          ]
        : []),
      {
        id: 'receipt',
        label: 'Reçu',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () =>
          setReceiptToPrint({
            studentName: enr.studentName,
            cohortName: enr.cohortName,
            amount: enr.paidAmount,
            method: 'Comptant / Virement',
            date: enr.enrolledAt ? enr.enrolledAt.split('T')[0] : new Date().toISOString().split('T')[0],
            receiptNumber: `REC-${enr.id.slice(-6)}`,
          }),
      },
    ],
    [isAr, isEn, t, handleOpenPayment, isReadOnlyAuditor]
  );

  const columns: ColumnDefinition<EduEnrollment>[] = useMemo(
    () => [
      {
        key: 'student',
        header: t('edu_col_student'),
        width: '2.2*',
        minWidth: '185px',
        sortable: true,
        renderCell: (enr) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="ctl-sm"
              data-sq-border="solid"
              className="w-8 h-8 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-small shrink-0"
            >
              {enr.studentName.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate">{enr.studentName}</div>
              <div className="t-cap text-[var(--muted)]">ID: {enr.studentId}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '135px',
        sortable: true,
        renderCell: (enr) => {
          const b = resolveRecordBranch(enr, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'cohort',
        header: t('edu_col_cohort'),
        width: '1.8*',
        minWidth: '160px',
        sortable: true,
        renderCell: (enr) => (
          <div className="min-w-0">
            <span className="font-medium text-[var(--ink)] block truncate">{enr.cohortName}</span>
            <span className="t-cap text-[var(--muted)]">
              {enr.enrolledAt ? `Depuis ${enr.enrolledAt.split('T')[0]}` : 'Actif'}
            </span>
          </div>
        ),
      },
      {
        key: 'agreedTuition',
        header: t('edu_field_tuition_fee'),
        width: '1.3*',
        minWidth: '115px',
        sortable: true,
        renderCell: (enr) => (
          <span className="font-semibold text-[var(--ink)] tabular-nums">{formatMoney(enr.agreedTuition, businessCurrency)}</span>
        ),
      },
      {
        key: 'paidAndBalance',
        header: isAr ? 'المسدد / الرصيد' : isEn ? 'Paid / Balance' : 'Payé / Solde',
        width: '2*',
        minWidth: '160px',
        sortable: true,
        renderCell: (enr) => {
          const percent = enr.agreedTuition > 0 ? Math.round((enr.paidAmount / enr.agreedTuition) * 100) : 0;
          return (
            <div className="space-y-1">
              <div className="flex items-center justify-between t-cap tabular-nums">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {formatMoney(enr.paidAmount, businessCurrency)}
                </span>
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  {formatMoney(enr.balanceDue, businessCurrency)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    percent >= 100 ? 'bg-emerald-500' : percent > 0 ? 'bg-amber-500' : 'bg-neutral-300'
                  }`}
                  style={{ width: `${Math.min(100, percent)}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        key: 'status',
        header: t('common_status'),
        width: '1.2*',
        minWidth: '105px',
        sortable: true,
        renderCell: (enr) => (
          <span
            className={`px-2 py-1 rounded-full t-small font-semibold ${
              enr.paymentStatus === 'Paid'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : enr.paymentStatus === 'Overdue'
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            {enr.paymentStatus === 'Paid'
              ? t('edu_tuition_paid')
              : enr.paymentStatus === 'Overdue'
              ? t('edu_tuition_overdue')
              : t('edu_tuition_partial')}
          </span>
        ),
      },
      {
        key: 'actions',
        header: t('edu_col_actions'),
        width: '1.3*',
        minWidth: '115px',
        renderCell: (enr) => (
          <div className="flex items-center gap-2 justify-end rtl:justify-start">
            {!isReadOnlyAuditor && enr.balanceDue > 0 ? (
              <button
                type="button"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenPayment(enr, 0);
                }}
                className="px-2.5 py-2 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              >
                {t('edu_btn_log_payment')}
              </button>
            ) : (
              <button
                type="button"
                data-sq="ctl-sm"
                data-sq-border="solid"
                onClick={(e) => {
                  e.stopPropagation();
                  setReceiptToPrint({
                    studentName: enr.studentName,
                    cohortName: enr.cohortName,
                    amount: enr.paidAmount,
                    method: 'Comptant / Virement',
                    date: enr.enrolledAt ? enr.enrolledAt.split('T')[0] : new Date().toISOString().split('T')[0],
                    receiptNumber: `REC-${enr.id.slice(-6)}`,
                  });
                }}
                className="px-2.5 py-2 text-[var(--atr-ink-2)] t-small font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Receipt size={16} strokeWidth={2} aria-hidden="true" />
                <span>Reçu</span>
              </button>
            )}
          </div>
        ),
      },
    ],
    [isAr, isEn, t, branchesById, currentBranch, language, handleOpenPayment, isReadOnlyAuditor, businessCurrency]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: eduEnrollments.length > 0,
  });

  const retainedPaymentEnrollment = useRetainedModalValue(selectedEnrollmentForPayment);
  const retainedReceipt = useRetainedModalValue(receiptToPrint);

  if (showSkeleton && (eduEnrollments.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={4}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
        ]}
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Wallet size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('edu_finance_title')}
          secondaryActions={
            <div className="flex items-center gap-2">
              {!isReadOnlyAuditor && (
                <AtriumButton
                  variant="outline"
                  size="sm"
                  icon={<Bell size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => dispatchEducationDunningReminders()}
                  data-testid="edu-dunning-scan-btn"
                >
                  <span>{t('edu_btn_dunning_dispatch')}</span>
                </AtriumButton>
              )}
              <AtriumButton
                variant="outline"
                size="sm"
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  const title = isAr ? 'كشف حساب الرسوم الدراسية' : isEn ? 'Tuition Ledger' : 'Grand Livre Scolarité';
                  const headers = isAr
                    ? ['الطالب', 'الفوج', 'الرسوم المتفق عليها', 'المدفوع', 'المتبقي', 'الحالة']
                    : isEn
                    ? ['Student', 'Cohort', 'Agreed Tuition', 'Paid', 'Balance Due', 'Status']
                    : ['Élève', 'Cohorte', 'Frais Convenus', 'Payé', 'Solde Dû', 'Statut'];
                  const rows = sortedEnrollments.map((e) => [
                    e.studentName,
                    e.cohortName,
                    formatMoney(e.agreedTuition || 0, businessCurrency),
                    formatMoney(e.paidAmount || 0, businessCurrency),
                    formatMoney(e.balanceDue || 0, businessCurrency),
                    e.paymentStatus,
                  ]);
                  const html = buildStructuredPrintTableHtml({
                    title,
                    businessName: currentBusiness?.displayName || currentBusiness?.name,
                    subtitle: `${rows.length} ${isAr ? 'تسجيل' : isEn ? 'enrollments' : 'inscriptions'}`,
                    headers,
                    rows,
                    footerNote: `${isAr ? 'إجمالي المحصل' : isEn ? 'Total Collected' : 'Total Encaissé'}: ${formatMoney(totalCollected, businessCurrency)} · ${isAr ? 'المتبقي' : isEn ? 'Outstanding' : 'Restant Dû'}: ${formatMoney(totalOutstanding, businessCurrency)}`,
                    language,
                  });
                  const res = executePrintHtml(html);
                  if (res.isEmbedded || res.error) {
                    emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
                  }
                }}
              >
                <span>{isAr ? 'طباعة كشف الحساب' : isEn ? 'Print Ledger' : 'Grand Livre'}</span>
              </AtriumButton>
            </div>
          }
          primaryAction={
            !isReadOnlyAuditor && eduEnrollments.length > 0
              ? {
                  label: t('edu_btn_log_payment'),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleOpenPayment(eduEnrollments[0], 0),
                }
              : undefined
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!isReadOnlyAuditor && (
            <AtriumButton
              variant="outline"
              size="sm"
              icon={<Bell size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => dispatchEducationDunningReminders()}
              data-testid="edu-dunning-scan-btn"
            >
              <span>{t('edu_btn_dunning_dispatch')}</span>
            </AtriumButton>
          )}
          <AtriumButton
            variant="outline"
            size="sm"
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => {
              const title = isAr ? 'كشف حساب الرسوم الدراسية' : isEn ? 'Tuition Ledger' : 'Grand Livre Scolarité';
              const headers = isAr
                ? ['الطالب', 'الفوج', 'الرسوم المتفق عليها', 'المدفوع', 'المتبقي', 'الحالة']
                : isEn
                ? ['Student', 'Cohort', 'Agreed Tuition', 'Paid', 'Balance Due', 'Status']
                : ['Élève', 'Cohorte', 'Frais Convenus', 'Payé', 'Solde Dû', 'Statut'];
              const rows = sortedEnrollments.map((e) => [
                e.studentName,
                e.cohortName,
                formatMoney(e.agreedTuition || 0, businessCurrency),
                formatMoney(e.paidAmount || 0, businessCurrency),
                formatMoney(e.balanceDue || 0, businessCurrency),
                e.paymentStatus,
              ]);
              const html = buildStructuredPrintTableHtml({
                title,
                businessName: currentBusiness?.displayName || currentBusiness?.name,
                subtitle: `${rows.length} ${isAr ? 'تسجيل' : isEn ? 'enrollments' : 'inscriptions'}`,
                headers,
                rows,
                footerNote: `${isAr ? 'إجمالي المحصل' : isEn ? 'Total Collected' : 'Total Encaissé'}: ${formatMoney(totalCollected, businessCurrency)} · ${isAr ? 'المتبقي' : isEn ? 'Outstanding' : 'Restant Dû'}: ${formatMoney(totalOutstanding, businessCurrency)}`,
                language,
              });
              const res = executePrintHtml(html);
              if (res.isEmbedded || res.error) {
                emitPrintFallbackEvent({ title, htmlDocument: res.htmlDocument, format: 'a4', language });
              }
            }}
          >
            <span>{isAr ? 'طباعة كشف الحساب' : isEn ? 'Print Ledger' : 'Grand Livre'}</span>
          </AtriumButton>
          {!isReadOnlyAuditor && eduEnrollments.length > 0 && (
            <AtriumButton
              variant="primary"
              size="sm"
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => handleOpenPayment(eduEnrollments[0], 0)}
            >
              <span>{t('edu_btn_log_payment')}</span>
            </AtriumButton>
          )}
        </div>
      )}

      {!isReadOnlyAuditor && selectedEnrollmentIds.size > 0 && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3 bg-[var(--atr-hl)] [--sq-stroke:var(--pri)] flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small font-semibold">
              {selectedEnrollmentIds.size}
            </span>
            <span className="t-small font-semibold text-[var(--ink)]">
              {selectedEnrollmentIds.size} {isAr ? 'عقود محددة' : 'dossiers sélectionnés'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedEnrollmentIds(new Set<string>())}
              className="px-3 py-2 t-small text-[var(--atr-ink-2)] hover:text-[var(--ink)] font-medium cursor-pointer"
            >
              {isAr ? 'إلغاء التحديد' : 'Désélectionner'}
            </button>
            <button
              type="button"
              data-sq="ctl-sm"
              data-sq-border="none"
              onClick={handleBatchMarkInstallmentPaid}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'تسجيل سداد القسط' : 'Encaisser Versement'}</span>
            </button>
            <button
              type="button"
              data-sq="ctl-sm"
              data-sq-border="none"
              onClick={handleBatchSendReminder}
              className="px-4 py-2 bg-[var(--pri)] hover:opacity-90 text-[var(--on-pri)] t-small font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Bell size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'إرسال تذكير بالسداد' : isEn ? 'Send Payment Reminder' : 'Envoyer Relance Paiement'}</span>
            </button>
          </div>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات التحصيل والذمم المالية'
            : isEn
            ? 'Tuition & Receivables Performance'
            : 'Performance Financière & Recouvrement'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'سرعة التحصيل' : isEn ? 'Collection Rate' : 'Taux de Recouvrement',
          count: totalCollected,
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeText: `↗ ${collectionVelocity}%`,
          tone: 'emerald',
          isActive: filterKey === 'paid',
          onToggle: () => setFilterKey((p) => (p === 'paid' ? 'all' : 'paid')),
        }}
        secondaryCard={{
          label: t('edu_fin_receivables'),
          count: totalOutstanding,
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeText: `${eduEnrollments.filter((e) => e.balanceDue > 0).length} ${isAr ? 'معلق' : isEn ? 'pending' : 'en attente'}`,
          tone: 'terracotta',
          isActive: filterKey === 'pending',
          onToggle: () => setFilterKey((p) => (p === 'pending' ? 'all' : 'pending')),
        }}
        darkCard={{
          label: t('edu_fin_overdue'),
          valueCount: overdueBalance,
          formatValue: (v) => formatMoney(v, businessCurrency),
          badgeCount: eduEnrollments.filter((e) => e.paymentStatus === 'Overdue').length,
          badgeSuffix: isAr ? ' متأخر' : isEn ? ' overdue' : ' retards',
          caption: isAr ? 'متأخرات تستوجب المتابعة' : isEn ? 'Overdue receivables with reminders' : 'Créances échues avec relance',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('edu_finance_title')}
          liveRegionText={`${sortedEnrollments.length} ${isAr ? 'حساب' : 'contrats'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search accounts by learner name or cohort..."
          statusOptions={[
            { value: 'all', label: t('edu_filter_all'), count: eduEnrollments.length },
            { value: 'pending', label: isAr ? 'معلق' : isEn ? 'Unpaid' : 'Impayé' },
            { value: 'partial', label: isAr ? 'جزئي' : isEn ? 'Partial' : 'Partiel' },
            { value: 'overdue', label: isAr ? 'متأخر' : isEn ? 'Overdue' : 'Retard' },
            { value: 'paid', label: isAr ? 'مدفوع' : isEn ? 'Paid' : 'Payé' },
          ]}
          statusValue={filterKey}
          onStatusChange={(val) => setFilterKey(val as PaymentFilterKey)}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setFilterKey('all');
            setSearchQuery('');
          }}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<EduEnrollment>
          hideToolbar
          items={sortedEnrollments}
          keyExtractor={(enr) => enr.id}
          selectedIds={selectedEnrollmentIds}
          onSelectionChange={setSelectedEnrollmentIds}
          pinnedIds={pinnedEnrollmentIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedEnrollmentIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={columns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          sortBy={financeSortBy}
          sortDirection={financeSortDir}
          onSortChange={(key, dir) => {
            setFinanceSortBy(key);
            setFinanceSortDir(dir);
          }}
          openItemId={activeEnrollment?.id ?? null}
          onItemClick={(enr, el) => {
            setDrawerOpenerEl(el || null);
            setDetailEnrollment(enr);
            setInspectorTab('summary');
          }}
          onViewDetails={(enr, el) => {
            setDrawerOpenerEl(el || null);
            setDetailEnrollment(enr);
            setInspectorTab('summary');
          }}
          getRowMeta={getEnrollmentRowMeta}
          getFanActions={getEnrollmentFanActions}
          getDetailActions={getEnrollmentDetailActions}
          onEdit={isReadOnlyAuditor ? undefined : (enr) => handleOpenPayment(enr, 0)}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedEnrollments.length}
        entityPluralLabel={isAr ? 'عقد' : isEn ? 'accounts' : 'contrats'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setFilterKey('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<EduEnrollment>
        isOpen={Boolean(activeEnrollment)}
        item={activeEnrollment}
        allItems={sortedEnrollments}
        keyExtractor={(e) => e.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeEnrollment?.studentName || ''}
        subtitle={activeEnrollment?.cohortName || ''}
        categoryLabel={activeEnrollment?.cohortName || (isAr ? 'رسوم' : 'Scolarité')}
        avatarText={(activeEnrollment?.studentName || 'FN').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeEnrollment
            ? resolveRecordBranch(activeEnrollment, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeEnrollment
            ? activeEnrollment.paymentStatus === 'Paid'
              ? t('edu_tuition_paid')
              : activeEnrollment.paymentStatus === 'Overdue'
              ? t('edu_tuition_overdue')
              : t('edu_tuition_partial')
            : undefined
        }
        statusClassName={
          activeEnrollment?.paymentStatus === 'Paid'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeEnrollment?.paymentStatus === 'Overdue'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'summary', label: isAr ? 'الملخص' : isEn ? 'Summary' : 'Synthèse' },
          { id: 'installments', label: isAr ? 'الأقساط' : isEn ? 'Installments' : 'Échéancier' },
          { id: 'actions', label: isAr ? 'التسوية' : isEn ? 'Settlement' : 'Règlement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={(id) => setInspectorTab(id as 'summary' | 'installments' | 'actions')}
        onSelectItem={(e) => {
          setDetailEnrollment(e);
          setInspectorTab('summary');
        }}
        onClose={() => setDetailEnrollment(null)}
        renderBody={(enr, tab) => {
          const pct = enr.agreedTuition > 0 ? Math.round((enr.paidAmount / enr.agreedTuition) * 100) : 0;
          if (tab === 'installments') {
            return (
              <InspectorSection
                index={0}
                title={isAr ? 'جدول الأقساط' : isEn ? 'Installments Schedule' : 'Échéancier des versements'}
              >
                <InspectorCard>
                  {!enr.installments || enr.installments.length === 0 ? (
                    <InspectorListItem title={isAr ? 'دفعة واحدة' : 'Single installment'} isLast />
                  ) : (
                    enr.installments.map((inst, idx) => (
                      <InspectorListItem
                        key={idx}
                        title={`${isAr ? 'القسط' : 'Versement'} #${idx + 1}`}
                        subtitle={`${inst.dueDate}${inst.paidAt ? ` · ${inst.paidAt.split('T')[0]}` : ''}`}
                        metaRight={formatMoney(inst.amount, businessCurrency)}
                        badge={{ label: inst.isPaid ? 'Soldé' : 'En attente', tone: inst.isPaid ? 'ok' : 'warn' }}
                        isLast={idx === enr.installments!.length - 1}
                      />
                    ))
                  )}
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (tab === 'actions') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorQuickActions
                    actions={[
                      ...(!isReadOnlyAuditor && enr.balanceDue > 0
                        ? [
                            {
                              id: 'pay',
                              label: t('edu_btn_log_payment'),
                              icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => {
                                handleOpenPayment(enr, 0);
                                setDetailEnrollment(null);
                              },
                            },
                          ]
                        : []),
                      ...(!isReadOnlyAuditor
                        ? [
                            {
                              id: 'discount',
                              label: t('edu_btn_discount_refund'),
                              icon: <Percent size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                handleOpenDiscountModal(enr);
                                setDetailEnrollment(null);
                              },
                            },
                            {
                              id: 'contract',
                              label: t('edu_btn_enrollment_contract'),
                              icon: <FileSignature size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                handleOpenContractModal(enr);
                                setDetailEnrollment(null);
                              },
                            },
                          ]
                        : []),
                      {
                        id: 'print',
                        label: isAr ? 'طباعة الوصل' : isEn ? 'Print Receipt' : 'Imprimer Reçu',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: isReadOnlyAuditor || enr.balanceDue <= 0,
                        onClick: () =>
                          setReceiptToPrint({
                            studentName: enr.studentName,
                            cohortName: enr.cohortName,
                            amount: enr.paidAmount,
                            method: 'Comptant / Virement',
                            date: new Date().toISOString().split('T')[0],
                            receiptNumber: `REC-${enr.id.slice(-6)}`,
                          }),
                      },
                    ]}
                  />
                </InspectorSection>
                {!isReadOnlyAuditor && enr.balanceDue > 0 && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={t('edu_btn_log_payment')}
                      icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => {
                        handleOpenPayment(enr, 0);
                        setDetailEnrollment(null);
                      }}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(enr.balanceDue, businessCurrency)}
                  tone={enr.balanceDue > 0 ? 'danger' : 'ok'}
                  caption={isAr ? 'الرصيد المتبقي' : isEn ? 'Remaining Balance' : 'Solde Restant'}
                />
              </InspectorSection>
              <InspectorSection index={1} title={isAr ? 'نسبة التحصيل' : isEn ? 'Collection Progress' : 'Recouvrement'}>
                <InspectorCard>
                  <InspectorKeyValue label={t('edu_field_tuition_fee')} value={formatMoney(enr.agreedTuition, businessCurrency)} />
                  <InspectorKeyValue
                    label={isAr ? 'المبلغ المدفوع' : isEn ? 'Paid Amount' : 'Montant Payé'}
                    value={formatMoney(enr.paidAmount, businessCurrency)}
                    tone="ok"
                  />
                  <InspectorKeyValue label={isAr ? 'النسبة' : 'Taux'} value={`${pct}%`} isLast />
                  <InspectorProgressBar percent={pct} tone={pct >= 100 ? 'ok' : 'accent'} animateKey={enr.id} />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={2} title={isAr ? 'معلومات العقد والتخفيضات' : isEn ? 'Contract & Dunning Info' : 'Contrat & Relances'}>
                <InspectorCard>
                  <InspectorKeyValue label={t('edu_col_student')} value={enr.studentName} mono={false} />
                  <InspectorKeyValue label={t('edu_col_cohort')} value={enr.cohortName} mono={false} />
                  <InspectorKeyValue
                    label={isAr ? 'التخفيض / المنحة' : isEn ? 'Discounts / Scholarship' : 'Remise / Bourse'}
                    value={formatMoney(enr.discountAmount || 0, businessCurrency)}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'المبلغ المسترد' : isEn ? 'Refunded' : 'Remboursé'}
                    value={formatMoney(enr.refundedAmount || 0, businessCurrency)}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'مستوى التذكير' : isEn ? 'Dunning Level' : 'Niveau Relance'}
                    value={`L${enr.dunningLevel || evaluateEnrollmentDunning(enr).escalationLevel}`}
                  />
                  <InspectorKeyValue
                    label={t('edu_btn_enrollment_contract')}
                    value={enr.contractSignedAt ? `${enr.contractNumber || 'CTR'} · ✓` : (isAr ? 'غير موقع' : isEn ? 'Unsigned' : 'Non signé')}
                    mono={false}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={Boolean(selectedEnrollmentForPayment)}
        onClose={() => setSelectedEnrollmentForPayment(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        {retainedPaymentEnrollment && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {t('edu_payment_modal_title')}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEnrollmentForPayment(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form
              id="edu-payment-form"
              onSubmit={handleConfirmPayment}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--pod)] space-y-1"
              >
                <div className="font-semibold text-[var(--ink)]">{retainedPaymentEnrollment.studentName}</div>
                <div className="text-[var(--muted)]">
                  {t('edu_label_cohort')}: {retainedPaymentEnrollment.cohortName}
                </div>
                <div className="text-[var(--brand-text)] font-semibold tabular-nums">
                  {t('edu_fin_receivables')}: {formatMoney(retainedPaymentEnrollment.balanceDue, businessCurrency)}
                </div>
              </div>
              {retainedPaymentEnrollment.installments && retainedPaymentEnrollment.installments.length > 0 && (
                <div className="space-y-2">
                  <label className="t-small font-semibold text-[var(--atr-ink-2)]">
                    Sélectionner l'échéance à solder
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {retainedPaymentEnrollment.installments.map((inst, idx) => (
                      <button
                        key={idx}
                        type="button"
                        data-sq="ctl"
                        data-sq-border="solid"
                        onClick={() => {
                          setSelectedInstallmentIndex(idx);
                          setPaymentAmount(inst.isPaid ? 0 : inst.amount);
                        }}
                        className={`p-2 text-start transition-colors cursor-pointer ${
                          selectedInstallmentIndex === idx
                            ? 'bg-[var(--atr-hl)] [--sq-stroke:var(--pri)] text-[var(--brand-text)] font-semibold'
                            : 'bg-[var(--card)] text-[var(--atr-ink-2)]'
                        }`}
                      >
                        <div className="t-cap text-[var(--muted)]">Échéance #{idx + 1}</div>
                        <div className="font-semibold tabular-nums">{formatMoney(inst.amount, businessCurrency)}</div>
                        <div className="t-cap text-[var(--muted)]">
                          {inst.isPaid ? '✓ Soldée' : `Due le ${inst.dueDate}`}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!paymentEnrollmentHasPromo && retainedPaymentEnrollment.balanceDue > 0 && (
                <CheckoutPromotionsWidget
                  branchId={currentBranch?.id}
                  partyId={paymentStudentPartyId}
                  customerName={retainedPaymentEnrollment.studentName}
                  subtotalHtDzd={paymentPromoBaseDzd}
                  tvaRate={0}
                  itemIds={paymentCohortItemIds}
                  manualCode={paymentPromoCode}
                  onManualCodeChange={setPaymentPromoCode}
                  evaluation={paymentPromoEval}
                  compact
                />
              )}
              {retainedPaymentEnrollment.balanceDue > 0 && (
                <CheckoutRewardsWidget
                  partyId={paymentStudentPartyId}
                  phone={eduStudents.find((s) => s.id === retainedPaymentEnrollment.studentId)?.phone}
                  grossPayableDzd={Math.max(0, retainedPaymentEnrollment.balanceDue - paymentPromoDiscountDzd)}
                  value={paymentRewardsDraft}
                  onChange={setPaymentRewardsDraft}
                  compact
                />
              )}
              {paymentPromoDiscountDzd > 0 && (
                <div
                  data-sq="card"
                  data-sq-border="none"
                  className="p-3 bg-[var(--panel)] space-y-1 t-cap"
                >
                  <div className="flex justify-between text-emerald-600">
                    <span>{isAr ? 'تخفيض العرض الترويجي' : isEn ? 'Promotional Discount' : 'Remise promotionnelle'}</span>
                    <span className="tabular-nums font-semibold">-{formatMoney(paymentPromoDiscountDzd, businessCurrency)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[var(--ink)]">
                    <span>{isAr ? 'الصافي للدفع بعد الخصم' : isEn ? 'Net Remaining Balance' : 'Solde net à encaisser'}</span>
                    <span className="tabular-nums">
                      {formatMoney(Math.max(0, retainedPaymentEnrollment.balanceDue - paymentPromoDiscountDzd), businessCurrency)}
                    </span>
                  </div>
                </div>
              )}
              <div className="pt-4 border-t border-[var(--atr-divider)] space-y-4">
                <LabelInput
                  field="PaymentAmount"
                  id="payment-amount"
                  label={t('edu_field_pay_amount')}
                  type="number"
                  min={paymentPromoDiscountDzd + paymentRewardsDraft.totalDiscountDzd >= retainedPaymentEnrollment.balanceDue ? '0' : '1'}
                  max={Math.max(0, retainedPaymentEnrollment.balanceDue - paymentPromoDiscountDzd - paymentRewardsDraft.totalDiscountDzd)}
                  value={Math.min(
                    Math.max(0, retainedPaymentEnrollment.balanceDue - paymentPromoDiscountDzd - paymentRewardsDraft.totalDiscountDzd),
                    paymentAmount
                  )}
                  onChange={(v) => setPaymentAmount(parseInt(v, 10) || 0)}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelSelect
                  field="Method"
                  label={t('edu_field_pay_method')}
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  options={[
                    { value: 'Cash', label: 'Cash (Campus Bureau)' },
                    { value: 'Card / POS', label: 'Card (CIB / Dahabia POS)' },
                    { value: 'Bank Transfer', label: 'Bank / CCP Transfer' },
                    { value: 'Scholarship Voucher', label: 'Scholarship Voucher' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </form>
            <div className="shrink-0 px-6 py-4 flex justify-end gap-2.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button
                tone="soft"
                size={40}
                type="button"
                onClick={() => setSelectedEnrollmentForPayment(null)}
              >
                {t('common_cancel')}
              </Button>
              <Button tone="accent" size={40} type="submit" form="edu-payment-form">
                {t('edu_btn_save_payment')}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(receiptToPrint)}
        onClose={() => setReceiptToPrint(null)}
        isPrintModal={true}
        maxWidthClass="max-w-sm print:max-w-none"
        zIndexClass="z-50"
        scrimClassName="bg-black/50 print:bg-white print:p-0 print:static print:z-auto"
      >
        {retainedReceipt && (() => {
          const receiptVerifyUrl = buildVerificationUrl(`ATRIUM:RCPT:${retainedReceipt.receiptNumber}`);
          return (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              data-sq="panel"
              data-sq-border="solid"
              className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden print:max-h-none print:overflow-visible print:shadow-none print:bg-white"
            >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] print:hidden">
                <div className="t-small font-semibold text-[var(--brand-text)]">
                  Official Tuition Receipt
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptToPrint(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
                <div className="printable-document print-format-80mm space-y-3 bg-white text-black p-3 rounded-xl border border-black/10 print:border-0">
                  <div className="text-center py-1 space-y-1">
                    <div className="font-semibold text-black t-label">
                      {currentBusiness?.displayName || 'Atlas Academy'}
                    </div>
                    <div className="t-cap text-black/60 tabular-nums">
                      Receipt #{retainedReceipt.receiptNumber} · {retainedReceipt.date}
                    </div>
                  </div>
                  <div
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-3 bg-[#F3EDE7] space-y-2 t-cap"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="text-black/60">
                        {isAr ? 'المترشح / المتدرب:' : isEn ? 'Learner:' : 'Apprenant :'}
                      </span>
                      <span className="font-semibold text-black text-end">{retainedReceipt.studentName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-black/60">
                        {isAr ? 'الفوج / الدورة التدريبية:' : isEn ? 'Cohort / Course:' : 'Promotion / Formation :'}
                      </span>
                      <span className="font-semibold text-black text-end">{retainedReceipt.cohortName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-black/60">{t('edu_field_pay_method')}:</span>
                      <span className="font-semibold text-end">{retainedReceipt.method}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-black/10 font-semibold t-label">
                      <span>{isAr ? 'المبلغ المسدد:' : isEn ? 'Amount Paid:' : 'Montant payé :'}</span>
                      <span className="text-emerald-700 tabular-nums">
                        {formatMoney(retainedReceipt.amount, businessCurrency)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/10">
                    <div className="p-1 bg-white border border-black/10 rounded shrink-0">
                      <IsoQrSvg value={receiptVerifyUrl} sizePx={54} className="w-[54px] h-[54px]" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <StandardBarcodeSvg
                        value={retainedReceipt.receiptNumber}
                        format="code128"
                        height={22}
                        className="w-full h-5"
                      />
                      <div className="t-cap text-black/55 truncate tabular-nums">#{retainedReceipt.receiptNumber}</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] print:hidden">
                <div className="flex items-center gap-1.5">
                  <Button
                    tone="soft"
                    size={32}
                    onClick={async () => {
                      const blob = await renderCardOrLabelPngBlob({
                        title: `Reçu #${retainedReceipt.receiptNumber}`,
                        subtitle: `${retainedReceipt.studentName} · ${retainedReceipt.cohortName}`,
                        badgeText: formatMoney(retainedReceipt.amount, businessCurrency),
                        metaLines: [`${retainedReceipt.date} · ${retainedReceipt.method}`],
                        qrValue: receiptVerifyUrl,
                        barcodeValue: retainedReceipt.receiptNumber,
                        barcodeFormat: 'code128',
                        footerText: currentBusiness?.displayName || 'Atlas Academy',
                      });
                      downloadBlobFile(blob, `recu-edu-${retainedReceipt.receiptNumber}.png`);
                    }}
                  >
                    PNG
                  </Button>
                  <Button
                    tone="soft"
                    size={32}
                    onClick={() => {
                      const svg = exportCompositeCardSvgMarkup({
                        title: `Reçu #${retainedReceipt.receiptNumber}`,
                        subtitle: `${retainedReceipt.studentName} · ${retainedReceipt.cohortName}`,
                        badgeText: formatMoney(retainedReceipt.amount, businessCurrency),
                        metaLines: [`${retainedReceipt.date} · ${retainedReceipt.method}`],
                        qrValue: receiptVerifyUrl,
                        barcodeValue: retainedReceipt.receiptNumber,
                        barcodeFormat: 'code128',
                        footerText: currentBusiness?.displayName || 'Atlas Academy',
                      });
                      downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `recu-edu-${retainedReceipt.receiptNumber}.svg`);
                    }}
                  >
                    SVG
                  </Button>
                  <Button
                    tone="soft"
                    size={32}
                    leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setShareReceiptOpen(true)}
                  >
                    {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                  </Button>
                </div>
                <Button
                  tone="accent"
                  size={36}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    printActivePrintModal({
                      title: `Reçu #${retainedReceipt.receiptNumber}`,
                      format: '80mm',
                      language,
                      direction: isAr ? 'rtl' : 'ltr',
                    })
                  }
                >
                  {isAr ? 'طباعة 80mm' : isEn ? 'Print 80mm' : 'Imprimer 80mm'}
                </Button>
              </div>
              {shareReceiptOpen && (
                <ShareArtifactModal
                  isOpen={shareReceiptOpen}
                  onClose={() => setShareReceiptOpen(false)}
                  language={language}
                  title={`Reçu #${retainedReceipt.receiptNumber}`}
                  subtitle={`${retainedReceipt.studentName} · ${retainedReceipt.cohortName}`}
                  shareText={`Reçu #${retainedReceipt.receiptNumber} — ${retainedReceipt.studentName} (${formatMoney(retainedReceipt.amount, businessCurrency)})`}
                  verifyUrl={receiptVerifyUrl}
                  qrValue={receiptVerifyUrl}
                  filenameBase={`recu-edu-${retainedReceipt.receiptNumber}`}
                  onOpenPrintPdf={() => {
                    setShareReceiptOpen(false);
                    setTimeout(() => {
                      printActivePrintModal({
                        title: `Reçu #${retainedReceipt.receiptNumber}`,
                        format: '80mm',
                        language,
                        direction: isAr ? 'rtl' : 'ltr',
                      });
                    }, 40);
                  }}
                />
              )}
            </div>
          );
        })()}
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(discountModalEnrollment)}
        onClose={() => setDiscountModalEnrollment(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        {discountModalEnrollment && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {t('edu_btn_discount_refund')}
              </h2>
              <button
                type="button"
                onClick={() => setDiscountModalEnrollment(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form
              id="edu-discount-refund-form"
              onSubmit={handleSaveDiscountOrRefund}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--pod)] font-semibold text-[var(--ink)]">
                {discountModalEnrollment.studentName} · {discountModalEnrollment.cohortName}
              </div>
              <LabelSelect
                field="DiscountType"
                label={isAr ? 'نوع التخفيض' : isEn ? 'Discount Type' : 'Type de remise'}
                value={discountForm.discountType}
                onChange={(v) => setDiscountForm({ ...discountForm, discountType: v as EduDiscountType })}
                options={[
                  { value: 'sibling', label: isAr ? 'تخفيض الإخوة' : isEn ? 'Sibling Discount' : 'Remise Fratrie' },
                  { value: 'scholarship', label: isAr ? 'منحة دراسية' : isEn ? 'Scholarship' : 'Bourse d’études' },
                  { value: 'merit', label: isAr ? 'منحة تفوق' : isEn ? 'Merit Grant' : 'Bourse Mérite' },
                  { value: 'custom', label: isAr ? 'تخفيض استثنائي' : isEn ? 'Custom Discount' : 'Remise exceptionnelle' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  field="SiblingDiscount"
                  label={isAr ? `تخفيض الإخوة (${businessCurrency})` : isEn ? `Sibling Discount (${businessCurrency})` : `Remise fratrie (${businessCurrency})`}
                  type="number"
                  min="0"
                  value={discountForm.siblingDiscountDzd}
                  onChange={(v) => setDiscountForm({ ...discountForm, siblingDiscountDzd: Math.max(0, Number(v) || 0) })}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="Scholarship"
                  label={isAr ? `مبلغ المنحة (${businessCurrency})` : isEn ? `Scholarship (${businessCurrency})` : `Bourse (${businessCurrency})`}
                  type="number"
                  min="0"
                  value={discountForm.scholarshipDzd}
                  onChange={(v) => setDiscountForm({ ...discountForm, scholarshipDzd: Math.max(0, Number(v) || 0) })}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  field="CustomDiscount"
                  label={isAr ? `تخفيض إضافي (${businessCurrency})` : isEn ? `Additional Discount (${businessCurrency})` : `Remise additionnelle (${businessCurrency})`}
                  type="number"
                  min="0"
                  value={discountForm.customDiscountDzd}
                  onChange={(v) => setDiscountForm({ ...discountForm, customDiscountDzd: Math.max(0, Number(v) || 0) })}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="RefundAmount"
                  label={isAr ? `مبلغ الاسترداد (${businessCurrency})` : isEn ? `Tuition Refund (${businessCurrency})` : `Remboursement (${businessCurrency})`}
                  type="number"
                  min="0"
                  max={discountModalEnrollment.paidAmount}
                  value={discountForm.refundDzd}
                  onChange={(v) => setDiscountForm({ ...discountForm, refundDzd: Math.max(0, Number(v) || 0) })}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                field="DiscountRefundReason"
                label={isAr ? 'السبب / الملاحظة' : isEn ? 'Reason / Note' : 'Motif'}
                value={discountForm.refundDzd > 0 ? discountForm.refundReason : discountForm.discountReason}
                onChange={(v) =>
                  setDiscountForm(
                    discountForm.refundDzd > 0
                      ? { ...discountForm, refundReason: v }
                      : { ...discountForm, discountReason: v }
                  )
                }
                width="100%"
                height={40}
                corner={12}
              />
              {(() => {
                const cohort = eduCohorts.find((c) => c.id === discountModalEnrollment.cohortId);
                const preview = computeTuitionWithDiscountsAndRefund({
                  baseTuitionDzd: cohort ? cohort.tuitionFee : discountModalEnrollment.agreedTuition + (discountModalEnrollment.discountAmount || 0),
                  discountType: discountForm.discountType,
                  siblingDiscountDzd: discountForm.siblingDiscountDzd,
                  scholarshipDzd: discountForm.scholarshipDzd,
                  customDiscountDzd: discountForm.customDiscountDzd,
                  paidDzd: discountModalEnrollment.paidAmount,
                  refundedDzd: (discountModalEnrollment.refundedAmount || 0) + discountForm.refundDzd,
                });
                return (
                  <div data-sq="card" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-1 t-small">
                    <div className="flex justify-between">
                      <span>{isAr ? 'المبلغ الصافي الجديد:' : isEn ? 'New Net Tuition:' : 'Net convenu :'}</span>
                      <b className="tabular-nums">{formatMoney(preview.agreedTuitionDzd, businessCurrency)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>{isAr ? 'الرصيد المتبقي:' : isEn ? 'New Balance Due:' : 'Nouveau solde :'}</span>
                      <b className="tabular-nums text-[var(--brand-text)]">{formatMoney(preview.balanceDueDzd, businessCurrency)}</b>
                    </div>
                  </div>
                );
              })()}
            </form>
            <div className="shrink-0 px-6 py-4 flex justify-end gap-2 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button tone="soft" size={40} type="button" onClick={() => setDiscountModalEnrollment(null)}>
                {t('common_cancel')}
              </Button>
              <Button tone="accent" size={40} type="submit" form="edu-discount-refund-form" data-testid="save-discount-refund-btn">
                {t('common_save')}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(contractModalEnrollment)}
        onClose={() => setContractModalEnrollment(null)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        {contractModalEnrollment && (() => {
          const stu = eduStudents.find((s) => s.id === contractModalEnrollment.studentId);
          const coh = eduCohorts.find((c) => c.id === contractModalEnrollment.cohortId);
          const contractText = stu
            ? renderEduEnrollmentContract({
                institutionName: currentBusiness?.displayName || (isAr ? 'المؤسسة' : 'Établissement'),
                student: stu,
                enrollment: contractModalEnrollment,
                cohort: coh,
                language,
              })
            : '';
          return (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              data-sq="panel"
              data-sq-border="solid"
              className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden"
            >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                <h2 className="t-card font-semibold text-[var(--ink)]">
                  {t('edu_btn_enrollment_contract')}
                </h2>
                <button
                  type="button"
                  onClick={() => setContractModalEnrollment(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
                <pre className="p-4 rounded-xl bg-[var(--panel)] text-xs whitespace-pre-wrap font-sans leading-relaxed text-[var(--ink)]">
                  {contractText}
                </pre>
                <LabelInput
                  field="ContractSigner"
                  label={isAr ? 'اسم الموقع (الولي / الطالب)' : isEn ? 'Signer Name' : 'Nom du signataire'}
                  value={contractSignerName}
                  onChange={setContractSignerName}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="shrink-0 flex flex-wrap justify-between gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <div className="flex gap-2">
                  {!isReadOnlyAuditor && (
                    <Button
                      tone="soft"
                      size={36}
                      type="button"
                      onClick={() => {
                        createEnrollmentUnifiedInvoice(contractModalEnrollment.id, { issueImmediately: true });
                      }}
                    >
                      {isAr ? 'إصدار فاتورة 6.1' : isEn ? 'Issue 6.1 Invoice' : 'Facture 6.1'}
                    </Button>
                  )}
                  <Button
                    tone="soft"
                    size={36}
                    type="button"
                    leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      setContractPrintPages([
                        {
                          id: `ctr-${contractModalEnrollment.id}`,
                          title: t('edu_btn_enrollment_contract'),
                          subtitle: `${contractModalEnrollment.studentName} · ${contractModalEnrollment.cohortName}`,
                          badgeText: contractModalEnrollment.contractNumber || 'CTR-EDU',
                          qrValue: buildVerificationUrl(`ATRIUM:CTR:${contractModalEnrollment.contractNumber || contractModalEnrollment.id}`),
                          verifyUrl: buildVerificationUrl(`ATRIUM:CTR:${contractModalEnrollment.contractNumber || contractModalEnrollment.id}`),
                          barcodeValue: contractModalEnrollment.contractNumber || contractModalEnrollment.id.slice(0, 12).toUpperCase(),
                          barcodeFormat: 'code128',
                          sections: [
                            {
                              rows: contractText.split('\n').map((line) => {
                                const parts = line.split(/[:：]/);
                                return {
                                  label: parts[0]?.trim() || '',
                                  value: parts.slice(1).join(':').trim() || line,
                                };
                              }),
                            },
                          ],
                          signatureLeft: isAr ? 'المؤسسة' : isEn ? 'Institution' : 'Établissement',
                          signatureRight: contractSignerName || contractModalEnrollment.studentName,
                        },
                      ]);
                    }}
                  >
                    {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
                  </Button>
                </div>
                <Button
                  tone="accent"
                  size={36}
                  type="button"
                  onClick={() => {
                    const updated = signEduEnrollmentContract(contractModalEnrollment.id, contractSignerName);
                    if (updated) setContractModalEnrollment(updated);
                  }}
                  data-testid="sign-edu-contract-btn"
                >
                  {isAr ? 'توقيع العقد' : isEn ? 'Sign Contract' : 'Signer le Contrat'}
                </Button>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(contractPrintPages)}
        onClose={() => setContractPrintPages(null)}
        language={language}
        format="a4"
        docTypeKey="edu_tuition"
        title={t('edu_btn_enrollment_contract')}
        pages={contractPrintPages || []}
      />
    </div>
  );
};
