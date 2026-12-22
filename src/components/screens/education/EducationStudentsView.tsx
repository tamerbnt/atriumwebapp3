import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import {
  Users,
  Plus,
  Shield,
  Award,
  X,
  Edit2,
  Check,
  Eye,
  Trash2,
  Phone,
  Mail,
  QrCode,
  FileText,
  ArrowRightLeft,
  MessageSquare,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentEduStudentsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduEnrollmentsFromState,
  selectCurrentEduAttendanceFromState,
  selectCurrentEduGradesFromState,
  selectCurrentEduCertificatesFromState,
  selectCurrentEduParentCommsFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { EduStudent, StudentStatus } from '../../../types';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { CertificateModal } from './CertificateModal';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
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
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import {
  buildStudentCardQrPayload,
  buildStudentTermReportCard,
  checkCohortCapacity,
  computeCohortTransferProration,
} from '../../../utils/educationDepth';
import { generateAlgerianEan13, buildVerificationUrl } from '../../../utils/autoIdEngine';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { EducationFinanceView } from './EducationFinanceView';
import { Button } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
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
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import {
  useBusinessCurrency,
  useCanAccessScreen,
  useIsReadOnlyAuditor,
} from '../../../hooks/useIsReadOnlyAuditor';

type FilterKey = 'all' | 'active' | 'minors' | 'overdue' | 'graduated';
type StudentDrawerTab = 'academic' | 'financial' | 'guardian' | 'portal' | 'certificates' | 'crm360';

export interface EducationStudentsViewProps {
  initialTab?: 'students' | 'tuition';
}

export const EducationStudentsView: React.FC<EducationStudentsViewProps> = ({ initialTab }) => {
  const { t, isRtl, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessFinance = useCanAccessScreen('finance');
  const businessCurrency = useBusinessCurrency();

  const { eduStudents, eduCohorts, eduEnrollments, eduAttendance, eduGrades, eduCertificates, eduParentComms, currentBusiness, currentBusinessConfig, currentBranch, branches, crmCredentials, activeEducationRole, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduCohorts: selectCurrentEduCohortsFromState(s),
      eduEnrollments: selectCurrentEduEnrollmentsFromState(s),
      eduAttendance: selectCurrentEduAttendanceFromState(s),
      eduGrades: selectCurrentEduGradesFromState(s),
      eduCertificates: selectCurrentEduCertificatesFromState(s),
      eduParentComms: selectCurrentEduParentCommsFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      activeEducationRole: s.activeEducationRole || 'owner',
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const minAttendancePercent = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.minAttendancePercentForCertificate ?? 80)
  );
  const passingGradeOutOf20 = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.passingGradeOutOf20 ?? 10)
  );
  const registrationFeeDzd = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.registrationFeeDzd ?? 2500)
  );
  const {
    addEduStudent,
    updateEduStudent,
    deleteEduStudent,
    addEduEnrollment,
    transferStudentCohort,
    issueStudentCardQr,
    sendEduParentCommunication,
    markEduParentCommRead,
    setScreen,
    retryCloudSync,
    upsertCrmCredential,
    revokeCrmCredential,
    recordPromotionRedemptions,
    ensurePartyForEntity,
    reserveRewardRedemption,
    commitRewardRedemption,
  } = useAtriumActions();

  const isStaff = activeEducationRole === 'staff';
  const canViewTuitionTab = canAccessFinance && !isStaff;
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('education_cohort', activeEducationRole, currentBusinessConfig),
    [activeEducationRole, currentBusinessConfig]
  );
  const isCertificatesEnabled = categoryCaps.isModuleEnabled('certificates');
  const [activeMainTab, setActiveMainTab] = useState<'students' | 'tuition'>(() =>
    initialTab === 'tuition' && canViewTuitionTab ? 'tuition' : 'students'
  );
  useEffect(() => {
    if (initialTab === 'tuition' && canViewTuitionTab) {
      setActiveMainTab('tuition');
    } else if (initialTab === 'students') {
      setActiveMainTab('students');
    }
  }, [initialTab, canViewTuitionTab]);
  useEffect(() => {
    if (!canViewTuitionTab && activeMainTab === 'tuition') {
      setActiveMainTab('students');
    }
  }, [canViewTuitionTab, activeMainTab]);
  const mainTabTransition = useTabTransition(activeMainTab, { kind: 'bead' });
  const displayMainTab = mainTabTransition.settledTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterKey, setFilterKey] = useState<FilterKey>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [selectedStudent, setSelectedStudent] = useLiveEntityState<EduStudent>(eduStudents);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeDrawerTab, setActiveDrawerTab] = useState<StudentDrawerTab>('academic');
  useEffect(() => {
    if (!isCertificatesEnabled && activeDrawerTab === 'certificates') {
      setActiveDrawerTab('academic');
    }
  }, [isCertificatesEnabled, activeDrawerTab]);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [studentToEdit, setStudentToEdit] = useState<EduStudent | null>(null);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [selectedCertForPreview, setSelectedCertForPreview] = useState<any>(null);
  const [qrCardStudent, setQrCardStudent] = useState<EduStudent | null>(null);
  const [bulkQrCardStudents, setBulkQrCardStudents] = useState<EduStudent[] | null>(null);
  const [reportCardPages, setReportCardPages] = useState<PrintSheetPage[] | null>(null);
  const [transferSourceEnrollmentId, setTransferSourceEnrollmentId] = useState<string | null>(null);
  const [transferTargetCohortId, setTransferTargetCohortId] = useState<string>(eduCohorts[0]?.id || '');
  const [transferAllowWaitlist, setTransferAllowWaitlist] = useState(false);
  const [transferReason, setTransferReason] = useState('');
  const [allowInitialWaitlist, setAllowInitialWaitlist] = useState(false);
  const [applyRegistrationFee, setApplyRegistrationFee] = useState(true);
  const [enrollPromoCode, setEnrollPromoCode] = useState('');
  const [enrollRewardsDraft, setEnrollRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [parentMsgSubject, setParentMsgSubject] = useState('');
  const [parentMsgBody, setParentMsgBody] = useState('');
  const [parentMsgChannel, setParentMsgChannel] = useState<'portal' | 'email' | 'whatsapp'>('portal');

  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedStudentIds, setPinnedStudentIds] = useState<Set<string>>(() => new Set<string>());
  const [studentSortBy, setStudentSortBy] = useState<string>('student');
  const [studentSortDir, setStudentSortDir] = useState<'asc' | 'desc'>('asc');

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    isMinor: false,
    guardianName: '',
    guardianPhone: '',
    guardianRelation: 'Father',
    schoolGrade: '',
    status: 'Active',
    notes: '',
    initialCohortId: eduCohorts[0]?.id || '',
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const found = eduStudents.find((s) => s.id === targetId);
      if (found) {
        setSearchQuery('');
        setFilterKey('all');
        setBranchFilter('All');
        setSelectedStudent(found);
        setActiveDrawerTab('academic');
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocus);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
  }, [eduStudents]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    eduStudents.forEach((st) => {
      const b = resolveRecordBranch(st, branchesById, currentBranch, language).name;
      map.set(b, (map.get(b) || 0) + 1);
    });
    return map;
  }, [eduStudents, branchesById, currentBranch, language]);

  const filteredStudents = useMemo(() => {
    return eduStudents.filter((st) => {
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(st, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          st.fullName.toLowerCase().includes(q) ||
          (st.phone && st.phone.toLowerCase().includes(q)) ||
          (st.email && st.email.toLowerCase().includes(q)) ||
          (st.guardianName && st.guardianName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (filterKey === 'active' && st.status !== 'Active') return false;
      if (filterKey === 'minors' && !st.guardianName) return false;
      if (filterKey === 'graduated' && st.status !== 'Graduated') return false;
      if (filterKey === 'overdue') {
        const enroll = eduEnrollments.find((e) => e.studentId === st.id);
        if (!enroll || enroll.paymentStatus !== 'Overdue') return false;
      }
      return true;
    });
  }, [eduStudents, branchFilter, searchQuery, filterKey, eduEnrollments, branchesById, currentBranch, language]);

  const sortedStudents = useMemo(() => {
    return [...filteredStudents].sort((a, b) => {
      const aPinned = pinnedStudentIds.has(a.id);
      const bPinned = pinnedStudentIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (studentSortBy === 'attendance') {
        cmp = (a.attendanceRatePercent ?? 100) - (b.attendanceRatePercent ?? 100);
      } else if (studentSortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = a.fullName.localeCompare(b.fullName);
      }
      return studentSortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredStudents, pinnedStudentIds, studentSortBy, studentSortDir, branchesById, currentBranch, language]);

  const activeStudent = useMemo(() => {
    if (!selectedStudent) return null;
    return eduStudents.find((s) => s.id === selectedStudent.id) || selectedStudent;
  }, [selectedStudent, eduStudents]);

  const totalStudentsCount = eduStudents.length;
  const activeCount = eduStudents.filter((s) => s.status === 'Active').length;
  const activeMinorsCount = eduStudents.filter((s) => Boolean(s.guardianName)).length;
  const totalBilledEquiv = eduEnrollments
    .filter((e) => e.paymentStatus === 'Paid' || e.paidAmount > 0)
    .reduce((sum, e) => sum + (e.paidAmount || 0), 0);
  const averageAttendance =
    eduStudents.length > 0
      ? Math.round(
          eduStudents.reduce((acc, s) => acc + (s.attendanceRatePercent || 92), 0) / eduStudents.length
        )
      : 95;

  const selectedInitialCohort = useMemo(
    () => (!studentToEdit && formData.initialCohortId ? eduCohorts.find((c) => c.id === formData.initialCohortId) || null : null),
    [studentToEdit, formData.initialCohortId, eduCohorts]
  );
  const enrollGrossTuitionDzd = selectedInitialCohort
    ? selectedInitialCohort.tuitionFee + (applyRegistrationFee ? registrationFeeDzd : 0)
    : 0;
  const enrollCohortItemIds = useMemo(
    () => (selectedInitialCohort ? [selectedInitialCohort.id] : []),
    [selectedInitialCohort]
  );
  const enrollPromoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    customerName: formData.fullName,
    subtotalHtDzd: enrollGrossTuitionDzd,
    tvaRate: 0,
    itemIds: enrollCohortItemIds,
    manualCode: enrollPromoCode,
  });
  const enrollPromoDiscountDzd = Math.min(
    enrollGrossTuitionDzd,
    Math.max(0, Math.round(enrollPromoEval.totalDiscountHtDzd || 0))
  );
  const enrollNetBeforeRewardsDzd = Math.max(0, enrollGrossTuitionDzd - enrollPromoDiscountDzd);
  const enrollRewardsDiscountDzd = Math.min(
    enrollNetBeforeRewardsDzd,
    Math.max(0, Math.round(enrollRewardsDraft.totalDiscountDzd || 0))
  );
  const enrollNetTuitionDzd = Math.max(0, enrollNetBeforeRewardsDzd - enrollRewardsDiscountDzd);

  const handleOpenAdd = useCallback(() => {
    setStudentToEdit(null);
    setEnrollPromoCode('');
    setEnrollRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setFormData({
      fullName: '',
      email: '',
      phone: '',
      isMinor: false,
      guardianName: '',
      guardianPhone: '',
      guardianRelation: 'Father',
      schoolGrade: 'Adult Learner',
      status: 'Active',
      notes: '',
      initialCohortId: eduCohorts[0]?.id || '',
    });
    setIsAddModalOpen(true);
  }, [eduCohorts]);

  const handleOpenEdit = useCallback((student: EduStudent) => {
    setStudentToEdit(student);
    setFormData({
      fullName: student.fullName,
      email: student.email || '',
      phone: student.phone,
      isMinor: Boolean(student.guardianName),
      guardianName: student.guardianName || '',
      guardianPhone: student.guardianPhone || '',
      guardianRelation: student.guardianRelation || 'Father',
      schoolGrade: student.schoolGrade || '',
      status: student.status,
      notes: student.notes || '',
      initialCohortId: '',
    });
    setIsAddModalOpen(true);
  }, []);

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (studentToEdit) {
      updateEduStudent(studentToEdit.id, {
        fullName: formData.fullName,
        email: formData.email || undefined,
        phone: formData.phone,
        guardianName: formData.isMinor ? formData.guardianName : undefined,
        guardianPhone: formData.isMinor ? formData.guardianPhone : undefined,
        guardianRelation: formData.isMinor ? formData.guardianRelation : undefined,
        schoolGrade: formData.schoolGrade || undefined,
        status: formData.status as StudentStatus,
        notes: formData.notes || undefined,
      });
    } else {
      const newStudent = addEduStudent({
        fullName: formData.fullName,
        email: formData.email || undefined,
        phone: formData.phone,
        guardianName: formData.isMinor ? formData.guardianName : undefined,
        guardianPhone: formData.isMinor ? formData.guardianPhone : undefined,
        guardianRelation: formData.isMinor ? formData.guardianRelation : undefined,
        schoolGrade: formData.schoolGrade || undefined,
        status: formData.status as StudentStatus,
        attendanceRatePercent: 100,
        notes: formData.notes || undefined,
      });
      if (formData.initialCohortId) {
        const cohort = eduCohorts.find((c) => c.id === formData.initialCohortId);
        if (cohort) {
          const appliedRegFee = applyRegistrationFee ? registrationFeeDzd : 0;
          const grossAgreedTuition = cohort.tuitionFee + appliedRegFee;
          const appliedPromoDiscount = Math.min(grossAgreedTuition, enrollPromoDiscountDzd);
          const appliedRewardsDiscount = Math.min(
            Math.max(0, grossAgreedTuition - appliedPromoDiscount),
            enrollRewardsDiscountDzd
          );
          const combinedDiscount = appliedPromoDiscount + appliedRewardsDiscount;
          const totalAgreedTuition = Math.max(0, grossAgreedTuition - combinedDiscount);
          const netCohortPart = Math.max(0, totalAgreedTuition - appliedRegFee);
          const tranche1Amount = Math.min(totalAgreedTuition, Math.round(netCohortPart * 0.5) + appliedRegFee);
          const promoSummaryParts: string[] = [];
          if (appliedPromoDiscount > 0 && enrollPromoEval.appliedPromotions.length > 0) {
            promoSummaryParts.push(
              enrollPromoEval.appliedPromotions
                .map((a) => `${a.promotion.name} (-${formatMoney(a.discountDzd, cohort.currency || businessCurrency)})`)
                .join(', ')
            );
          }
          if (appliedRewardsDiscount > 0) {
            promoSummaryParts.push(
              `${isAr ? 'مكافآت الولاء' : isEn ? 'Loyalty / Wallet' : 'Fidélité / Avoir'} (-${formatMoney(appliedRewardsDiscount, cohort.currency || businessCurrency)})`
            );
          }
          const promoSummary = promoSummaryParts.length > 0 ? promoSummaryParts.join(' · ') : undefined;
          const enrResult = addEduEnrollment(
            {
              studentId: newStudent.id,
              studentName: newStudent.fullName,
              cohortId: cohort.id,
              cohortName: cohort.name,
              agreedTuition: totalAgreedTuition,
              discountAmount: combinedDiscount,
              discountReason: promoSummary,
              paidAmount: 0,
              balanceDue: totalAgreedTuition,
              currency: cohort.currency || businessCurrency,
              paymentStatus: totalAgreedTuition === 0 ? 'Paid' : 'Pending',
              status: 'Active',
              installments: [
                { dueDate: cohort.startDate, amount: tranche1Amount, isPaid: totalAgreedTuition === 0 },
                {
                  dueDate: cohort.endDate,
                  amount: Math.max(0, totalAgreedTuition - tranche1Amount),
                  isPaid: totalAgreedTuition === 0,
                },
              ],
            },
            { allowWaitlist: allowInitialWaitlist }
          );
          if (!enrResult) {
            setAllowInitialWaitlist(false);
            setIsAddModalOpen(false);
            return;
          }
          if (appliedPromoDiscount > 0 && enrollPromoEval.appliedPromotions.length > 0) {
            recordPromotionRedemptions({
              appliedPromotions: enrollPromoEval.appliedPromotions.map((a) => ({
                promotionId: a.promotion.id,
                discountDzd: a.discountDzd,
              })),
              sourceType: 'education_enrollment',
              sourceId: enrResult.id,
              customerName: newStudent.fullName,
              orderSubtotalHtDzd: grossAgreedTuition,
              tvaRate: 0,
            });
          }
          if (appliedRewardsDiscount > 0) {
            const targetPartyId =
              enrollRewardsDraft.resolvedPartyId ||
              ensurePartyForEntity({
                sourceVertical: 'education_cohort',
                entityType: 'student',
                entityId: newStudent.id,
                displayName: newStudent.fullName,
                phone: newStudent.phone,
                email: newStudent.email,
              }).party.id;
            const res = reserveRewardRedemption({
              partyId: targetPartyId,
              sourceDocType: 'education_enrollment',
              sourceDocId: enrResult.id,
              points: enrollRewardsDraft.pointsSpent,
              creditCentimes: dzdToCentimes(enrollRewardsDraft.creditDzd),
              avoirCentimes: dzdToCentimes(enrollRewardsDraft.avoirDzd),
              voucherId: enrollRewardsDraft.voucherId,
              idempotencyKey: `edu_enr_rwd_${enrResult.id}`,
            });
            if (res.ok) {
              commitRewardRedemption(res.redemption.id);
            }
          }
        }
      }
    }
    setAllowInitialWaitlist(false);
    setIsAddModalOpen(false);
  };

  const handleOpenReportCard = useCallback(
    (st: EduStudent) => {
      const enr = eduEnrollments.find((e) => e.studentId === st.id && e.status === 'Active') || eduEnrollments.find((e) => e.studentId === st.id);
      const cohort = (enr && eduCohorts.find((c) => c.id === enr.cohortId)) || eduCohorts[0];
      if (!cohort) return;
      const card = buildStudentTermReportCard({
        student: st,
        cohort,
        cohortGrades: eduGrades.filter((g) => g.cohortId === cohort.id),
        studentAttendance: eduAttendance.filter((a) => a.studentId === st.id),
        language,
        passingGradeOutOf20,
        minAttendancePercentForCertificate: minAttendancePercent,
      });
      setReportCardPages([
        {
          id: `report-${st.id}-${cohort.id}`,
          title: isAr
            ? `كشف النقاط الرسمي — ${st.fullName}`
            : isEn
            ? `Term Report Card — ${st.fullName}`
            : `Bulletin Scolaire — ${st.fullName}`,
          subtitle: `${currentBusiness?.displayName || ''} · ${cohort.name} (/${card.gradeScale})`,
          badgeText: `${card.weightedAverageOnScale} / ${card.gradeScale}`,
          qrValue: buildVerificationUrl(`ATRIUM:BUL:${st.id}:${cohort.id}`),
          verifyUrl: buildVerificationUrl(`ATRIUM:BUL:${st.id}:${cohort.id}`),
          barcodeValue: `BUL-${st.id.slice(0, 10).toUpperCase()}`,
          barcodeFormat: 'code128',
          sections: [
            {
              rows: [
                {
                  label: isAr ? 'المعدل العام' : isEn ? 'Weighted Average' : 'Moyenne Pondérée',
                  value: `${card.weightedAverageOnScale} / ${card.gradeScale}`,
                },
                {
                  label: isAr ? 'معدل الفوج' : isEn ? 'Class Average' : 'Moyenne Classe',
                  value: `${card.classAverageOnScale} / ${card.gradeScale}`,
                },
                {
                  label: isAr ? 'المواظبة' : isEn ? 'Attendance Rate' : 'Assiduité',
                  value: `${card.attendanceRatePercent}%`,
                },
                {
                  label: isAr ? 'القرار' : isEn ? 'Decision' : 'Décision',
                  value: card.decisionLabel,
                },
              ],
            },
          ],
          tableHeaders: [
            isAr ? 'التقييم' : isEn ? 'Assessment' : 'Évaluation',
            isAr ? 'العلامة' : isEn ? 'Score' : 'Note',
            `/${card.gradeScale}`,
            isAr ? 'المعامل' : isEn ? 'Weight' : 'Coeff.',
            isAr ? 'الملاحظة' : isEn ? 'Remarks' : 'Appréciation',
          ],
          tableRows:
            card.lines.length > 0
              ? card.lines.map((l) => [
                  l.assessmentTitle,
                  `${l.rawScore}/${l.rawMaxScore}`,
                  `${l.scaledScore}/${card.gradeScale}`,
                  `${l.weightPercent}%`,
                  l.teacherRemarks || '—',
                ])
              : [['—', '—', '—', '—', isAr ? 'لا توجد علامات مسجلة' : isEn ? 'No grades yet' : 'Aucune note']],
          signatureLeft: isAr ? 'الإدارة البيداغوجية' : isEn ? 'Academic Director' : 'Direction Pédagogique',
          signatureRight: st.guardianName || st.fullName,
        },
      ]);
    },
    [eduEnrollments, eduCohorts, eduGrades, eduAttendance, language, isAr, isEn, currentBusiness?.displayName]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      isAr ? 'الاسم الكامل' : isEn ? 'Full Name' : 'Nom complet',
      isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone',
      isAr ? 'البريد الإلكتروني' : 'Email',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      isAr ? 'الفوج' : isEn ? 'Cohort' : 'Promotion / Cohorte',
      isAr ? 'المستوى الدراسي' : isEn ? 'School Grade' : 'Niveau Scolaire',
      isAr ? 'نسبة الحضور' : isEn ? 'Attendance Rate' : 'Taux de Présence',
      isAr ? 'حالة الحساب' : isEn ? 'Status' : 'Statut Étudiant',
      isAr ? 'الولي / الوصي' : isEn ? 'Guardian' : 'Tuteur / Parent',
      'QR Token',
      'Barcode EAN-13',
      'NFC UID',
    ];
    const rows = sortedStudents.map((s) => {
      const enroll = eduEnrollments.find((e) => e.studentId === s.id && e.status === 'Active');
      const activeCreds = crmCredentials.filter((c) => c.entityId === s.id && c.status === 'active');
      const qr = s.studentCardQr || activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue || buildStudentCardQrPayload(s);
      const barcode = activeCreds.find((c) => c.credentialType === 'barcode_ean13' || c.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(s.id.replace(/\D/g, '').slice(-9) || s.id);
      const nfc = activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue || '';
      return [
        s.fullName,
        s.phone,
        s.email || '',
        resolveRecordBranch(s, branchesById, currentBranch, language).name,
        enroll ? enroll.cohortName : 'None',
        s.schoolGrade || '',
        `${s.attendanceRatePercent ?? 100}%`,
        s.status,
        s.guardianName || 'Adult / Self',
        qr,
        barcode,
        nfc,
      ];
    });
    downloadCsvSafe(`students-roster-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [sortedStudents, eduEnrollments, crmCredentials, branchesById, currentBranch, language, isAr, isEn]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: eduStudents.length },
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
        id: 'segment',
        label: isAr ? 'التصنيف' : isEn ? 'Student Segment' : 'Profil Étudiant',
        value: filterKey,
        onChange: (v) => setFilterKey(v as FilterKey),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: t('edu_filter_all') },
          { value: 'active', label: t('edu_status_active') },
          { value: 'minors', label: t('edu_filter_minors') },
          { value: 'graduated', label: t('edu_status_graduated') },
        ],
      },
    ];
  }, [branchFilter, filterKey, branchCounts, eduStudents.length, isAr, isEn, t]);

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
        key: 'segment',
        label: filterKey,
        onRemove: () => setFilterKey('all'),
      });
    }
    return chips;
  }, [branchFilter, filterKey, isAr, isEn]);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (filterKey !== 'all' ? 1 : 0);

  const getStudentRowMeta = useCallback(
    (student: EduStudent): KineticRowMeta => {
      const enrollment = eduEnrollments.find((e) => e.studentId === student.id && e.status === 'Active');
      const rate = student.attendanceRatePercent ?? 100;
      return {
        avatarText: student.fullName.slice(0, 2).toUpperCase(),
        subline: `${student.phone}${student.email ? ` · ${student.email}` : ''}`,
        categoryLabel: enrollment ? enrollment.cohortName : student.schoolGrade || (isAr ? 'طالب' : 'Étudiant'),
        statusVariant:
          student.status === 'Active'
            ? 'active'
            : student.status === 'Graduated'
            ? 'info'
            : student.status === 'Applicant'
            ? 'warning'
            : 'blocked',
        statusLabel: localizeStatus(student.status, language),
        metricPrimary: `${rate}%`,
        metricSecondary: enrollment ? formatMoney(enrollment.paidAmount, businessCurrency) : student.guardianName || undefined,
        detailCol1: {
          heading: isAr ? 'بيانات الاتصال والولي' : isEn ? 'Contact & Guardian' : 'Contact & Tuteur',
          primaryText: student.phone,
          secondaryText: student.email || '—',
          tertiaryText: student.guardianName ? `${isAr ? 'الولي:' : 'Tuteur:'} ${student.guardianName}` : undefined,
        },
        detailCol2: {
          heading: isAr ? 'التكوين والمواظبة' : isEn ? 'Cohort & Attendance' : 'Cohorte & Assiduité',
          primaryText: enrollment ? enrollment.cohortName : student.schoolGrade || 'Non inscrit',
          secondaryText: `${isAr ? 'الحضور:' : 'Présence:'} ${rate}%`,
        },
        detailCol3: {
          heading: isAr ? 'الوضعية المالية' : isEn ? 'Tuition & Status' : 'Scolarité & Statut',
          primaryText: enrollment ? formatMoney(enrollment.paidAmount, businessCurrency) : localizeStatus(student.status, language),
          secondaryText: enrollment && enrollment.balanceDue > 0 ? `${formatMoney(enrollment.balanceDue, businessCurrency)} dû` : localizeStatus(student.status, language),
        },
      };
    },
    [eduEnrollments, isAr, isEn, language, businessCurrency]
  );

  const getStudentFanActions = useCallback(
    (student: EduStudent): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedStudent(student);
          setActiveDrawerTab('academic');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: t('action_edit', 'Modifier'),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEdit(student),
            },
            {
              id: 'del',
              label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => {
                deleteEduStudent(student.id);
                if (selectedStudent?.id === student.id) setSelectedStudent(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isEn, t, handleOpenEdit, deleteEduStudent, selectedStudent?.id, isReadOnlyAuditor]
  );

  const getStudentDetailActions = useCallback(
    (student: EduStudent): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isEn ? 'Open' : 'Ouvrir',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedStudent(student);
          setActiveDrawerTab('academic');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            ...(isCertificatesEnabled
              ? [
                  {
                    id: 'cert',
                    label: t('edu_drawer_issue_certificate'),
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Award size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                    onClick: () => {
                      setSelectedStudent(student);
                      setActiveDrawerTab('certificates');
                      setIsCertModalOpen(true);
                    },
                  },
                ]
              : []),
            {
              id: 'edit',
              label: t('action_edit', 'Modifier'),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEdit(student),
            },
            {
              id: 'del',
              label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                deleteEduStudent(student.id);
                if (selectedStudent?.id === student.id) setSelectedStudent(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isEn, t, handleOpenEdit, deleteEduStudent, selectedStudent?.id, isReadOnlyAuditor, isCertificatesEnabled]
  );

  const studentColumns: ColumnDefinition<EduStudent>[] = useMemo(() => {
    const cols: ColumnDefinition<EduStudent>[] = [
      {
        key: 'student',
        header: t('edu_col_student'),
        minWidth: '215px',
        sortable: true,
        renderCell: (student) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="solid"
              className="w-9 h-9 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-small shrink-0"
            >
              {student.fullName.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate">{student.fullName}</div>
              <div className="t-cap text-[var(--muted)] truncate">
                {student.phone} {student.email ? `· ${student.email}` : ''}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '135px',
        sortable: true,
        renderCell: (student) => {
          const b = resolveRecordBranch(student, branchesById, currentBranch, language);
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
        minWidth: '170px',
        renderCell: (student) => {
          const enrollment = eduEnrollments.find((e) => e.studentId === student.id && e.status === 'Active');
          return enrollment ? (
            <div>
              <span className="font-medium text-[var(--ink)] block truncate max-w-[180px]">
                {enrollment.cohortName}
              </span>
              <span className="t-cap text-[var(--muted)]">
                Enrolled {enrollment.enrolledAt ? enrollment.enrolledAt.split('T')[0] : 'Active'}
              </span>
            </div>
          ) : (
            <span className="text-[var(--muted)] italic">No Active Cohort</span>
          );
        },
      },
      {
        key: 'attendance',
        header: t('edu_col_attendance'),
        width: '125px',
        sortable: true,
        renderCell: (student) => {
          const rate = student.attendanceRatePercent ?? 100;
          return (
            <div className="flex items-center gap-2">
              <div className="w-12 h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
                <div className={`h-full rounded-full ${rate >= minAttendancePercent ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${rate}%` }} />
              </div>
              <span className="font-semibold text-[var(--atr-ink-2)] tabular-nums">{rate}%</span>
            </div>
          );
        },
      },
    ];
    if (!isStaff) {
      cols.push({
        key: 'tuition',
        header: t('edu_col_tuition_status'),
        width: '140px',
        renderCell: (student) => {
          const enrollment = eduEnrollments.find((e) => e.studentId === student.id && e.status === 'Active');
          return enrollment ? (
            <span
              className={`px-2 py-1 rounded-full t-small font-semibold tracking-wide ${
                enrollment.paymentStatus === 'Paid'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : enrollment.paymentStatus === 'Overdue'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
              }`}
            >
              {enrollment.paymentStatus} · {formatMoney(enrollment.paidAmount, businessCurrency)}
            </span>
          ) : (
            <span className="text-[var(--muted)]">—</span>
          );
        },
      });
    }
    cols.push({
      key: 'guardian',
      header: t('edu_drawer_guardian'),
      width: '150px',
      renderCell: (student) =>
        student.guardianName ? (
          <div className="text-[var(--atr-ink-2)]">
            <span className="font-medium block truncate">{student.guardianName}</span>
            <span className="t-cap text-[var(--muted)] block truncate">
              {student.guardianRelation || 'Guardian'} · {student.guardianPhone}
            </span>
          </div>
        ) : (
          <span className="text-[var(--muted)]">Adult / Self</span>
        ),
    });
    return cols;
  }, [eduEnrollments, t, isStaff, isAr, isEn, branchesById, currentBranch, language, businessCurrency]);

  const studentEnrollments = activeStudent ? eduEnrollments.filter((e) => e.studentId === activeStudent.id) : [];
  const studentAttendance = activeStudent ? eduAttendance.filter((a) => a.studentId === activeStudent.id) : [];
  const studentGrades = activeStudent ? eduGrades.filter((g) => g.studentId === activeStudent.id) : [];
  const studentCerts = activeStudent ? eduCertificates.filter((c) => c.studentId === activeStudent.id) : [];

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (eduStudents || []).length > 0,
  });

  if (activeMainTab === 'students' && showSkeleton && ((eduStudents || []).length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '200px' },
          { width: '2*', minWidth: '150px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.8*', minWidth: '140px' },
          { width: '2*', minWidth: '160px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={130}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('edu_students_title')}
        primaryAction={
          !isReadOnlyAuditor && activeMainTab === 'students'
            ? {
                label: t('edu_modal_add_student'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleOpenAdd,
                dataAction: 'add-student',
              }
            : undefined
        }
      />

      {canViewTuitionTab && (
        <BeadTabs
          value={activeMainTab}
          onValueChange={(val) => setActiveMainTab(val as 'students' | 'tuition')}
          onTransitionSettle={mainTabTransition.notifySettled}
          aria-label={t('edu_students_title')}
          options={[
            { value: 'students', label: isAr ? 'الطلبة والتسجيلات' : isEn ? 'Students & Enrollment' : 'Étudiants & Inscriptions', count: eduStudents.length },
            { value: 'tuition', label: isAr ? 'الأقساط والرسوم' : isEn ? 'Tuition & Receivables' : 'Scolarité & Paiements' },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={mainTabTransition.isSwitching}
        revealKey={mainTabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset={activeMainTab === 'tuition' ? 'finance_ledger' : 'collection_table'} />}
      >
      {canViewTuitionTab && displayMainTab === 'tuition' ? (
        <EducationFinanceView embedded />
      ) : (
        <div className="space-y-6">
      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات الانضباط والتحصيل الدراسي' : isEn ? 'Student Body & Attendance Health' : 'Effectifs & Assiduité Scolaire'}
        language={language}
        primaryCard={{
          label: isAr ? 'الطلبة النشطون' : isEn ? 'Active Students' : 'Étudiants Actifs',
          count: activeCount,
          badgeText: `${totalStudentsCount} total`,
          tone: 'emerald',
          title: isAr ? 'طلبة مسجلون ونشطون' : 'Étudiants régulièrement inscrits',
          isActive: filterKey === 'active',
          onToggle: () => setFilterKey((p) => (p === 'active' ? 'all' : 'active')),
        }}
        secondaryCard={{
          label: isAr ? 'معدل الحضور العام' : isEn ? 'Attendance Rate' : "Taux d'assiduité",
          count: averageAttendance,
          formatValue: (v) => `${v}%`,
          badgeText: `${activeMinorsCount} ${isAr ? 'قاصر' : isEn ? 'minors' : 'mineurs'}`,
          tone: 'terracotta',
          title: isAr ? 'تصفية الطلبة القصر' : isEn ? 'Filter minor students' : 'Filtrer les étudiants mineurs',
          isActive: filterKey === 'minors',
          onToggle: () => setFilterKey((p) => (p === 'minors' ? 'all' : 'minors')),
        }}
        darkCard={
          isStaff
            ? {
                label: isAr ? 'الأفواج والبرامج' : isEn ? 'Cohorts & Programs' : 'Promotions & Cohortes',
                valueCount: eduCohorts.length,
                valuePrefix: '',
                valueSuffix: isAr ? ' فوج' : isEn ? ' cohorts' : ' cohortes',
                badgeCount: activeMinorsCount,
                badgePrefix: '',
                badgeSuffix: isAr ? 'قاصر' : isEn ? 'minors' : 'mineurs',
                caption: isAr ? 'أفواج دراسية تحت الإشراف' : isEn ? 'Active teaching programs' : "Programmes d'enseignement en cours",
              }
            : {
                label: isAr ? 'إجمالي التحصيل الدراسي' : isEn ? 'Collected Tuition' : 'Frais Scolaires Encaissés',
                valueCount: totalBilledEquiv,
                valuePrefix: '',
                formatValue: (v) => formatMoney(v, businessCurrency),
                badgeCount: eduCohorts.length,
                badgePrefix: '',
                badgeSuffix: isAr ? 'فوج' : 'cohortes',
                caption: isAr ? 'المستحقات الأكاديمية المسواة' : 'Recouvrement scolarité actif',
              }
        }
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'دليل الطلبة' : isEn ? 'Students Directory' : 'Répertoire des Étudiants'}
          liveRegionText={`${sortedStudents.length} ${isAr ? 'طالب' : 'étudiants'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('edu_search_students_ph')}
          statusOptions={[
            { value: 'all', label: t('edu_filter_all'), count: eduStudents.length },
            { value: 'active', label: t('edu_status_active'), count: activeCount },
            { value: 'minors', label: t('edu_filter_minors'), count: activeMinorsCount },
            ...(!isStaff ? [{ value: 'overdue', label: isAr ? 'متأخر' : isEn ? 'Overdue' : 'Retard' }] : []),
            { value: 'graduated', label: t('edu_status_graduated') },
          ]}
          statusValue={filterKey}
          onStatusChange={(val) => setFilterKey(val as FilterKey)}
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
        <UniversalDataCollection<EduStudent>
          hideToolbar
          items={sortedStudents}
          keyExtractor={(s) => s.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={studentColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          sortBy={studentSortBy}
          sortDirection={studentSortDir}
          onSortChange={(key, dir) => {
            setStudentSortBy(key);
            setStudentSortDir(dir);
          }}
          openItemId={activeStudent?.id ?? null}
          selectedIds={selectedStudentIds}
          onSelectionChange={setSelectedStudentIds}
          pinnedIds={pinnedStudentIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedStudentIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onItemClick={(st, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedStudent(st);
            setActiveDrawerTab('academic');
          }}
          onViewDetails={(st, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedStudent(st);
            setActiveDrawerTab('academic');
          }}
          getRowMeta={getStudentRowMeta}
          getFanActions={getStudentFanActions}
          getDetailActions={getStudentDetailActions}
          onEdit={isReadOnlyAuditor ? undefined : (st) => handleOpenEdit(st)}
          onDelete={
            isReadOnlyAuditor
              ? undefined
              : (st) => {
                  deleteEduStudent(st.id);
                  if (selectedStudent?.id === st.id) setSelectedStudent(null);
                }
          }
          customActions={
            !isReadOnlyAuditor && isCertificatesEnabled
              ? (st) => [
                  {
                    id: 'cert',
                    tooltip: t('edu_drawer_issue_certificate'),
                    icon: <Award size={16} strokeWidth={2} aria-hidden="true" />,
                    iconColor: 'var(--pri)',
                    onClick: () => {
                      setSelectedStudent(st);
                      setActiveDrawerTab('certificates');
                      setIsCertModalOpen(true);
                    },
                  },
                ]
              : undefined
          }
          bulkSecondaryAction={
            !isReadOnlyAuditor
              ? {
                  label: isAr ? 'تفعيل الطلبة' : isEn ? 'Activate Selected' : 'Activer sélection',
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids) => {
                    if (ids.size === 0) return;
                    runUndoBatch(
                      {
                        vertical: 'education_cohort',
                        operationType: 'bulk',
                        affectedCount: ids.size,
                        summary: isAr
                          ? `تفعيل طلبة (${ids.size})`
                          : isEn
                          ? `Activate students (${ids.size})`
                          : `Activation étudiants (${ids.size})`,
                      },
                      () => {
                        ids.forEach((id) => updateEduStudent(id, { status: 'Active' }));
                      }
                    );
                    setSelectedStudentIds(new Set<string>());
                  },
                  variant: 'primary',
                }
              : undefined
          }
          bulkCustomActions={[
            {
              id: 'cr80_badges',
              label: isAr ? 'بطاقات CR80' : isEn ? 'CR80 Badges' : 'Badges CR80',
              icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const chosen = eduStudents.filter((s) => ids.has(s.id));
                if (chosen.length > 0) setBulkQrCardStudents(chosen);
              },
            },
          ]}
          onBulkDelete={
            isReadOnlyAuditor
              ? undefined
              : (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'education_cohort',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف طلبة (${ids.size})`
                        : isEn
                        ? `Delete students (${ids.size})`
                        : `Suppression étudiants (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteEduStudent(id));
                    }
                  );
                  setSelectedStudentIds(new Set<string>());
                  if (selectedStudent && ids.has(selectedStudent.id)) setSelectedStudent(null);
                }
          }
          emptyTitle={t('edu_no_students_enrolled')}
          emptyDescription={t('edu_no_students_enrolled')}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('edu_modal_add_student')}
          onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenAdd}
        />
        </TabTransitionPanel>
      </ScreenPod>
        </div>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedStudents.length}
        entityPluralLabel={isAr ? 'طالب' : isEn ? 'students' : 'étudiants'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setFilterKey('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<EduStudent>
        isOpen={Boolean(activeStudent)}
        item={activeStudent}
        allItems={sortedStudents}
        keyExtractor={(s) => s.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeStudent?.fullName || ''}
        subtitle={`${activeStudent?.schoolGrade || 'Adult Learner'} · ${activeStudent?.phone || ''}`}
        categoryLabel={activeStudent?.schoolGrade || (isAr ? 'طالب' : isEn ? 'Student' : 'Étudiant')}
        avatarText={(activeStudent?.fullName || 'ST').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeStudent ? resolveRecordBranch(activeStudent, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={activeStudent ? localizeStatus(activeStudent.status, language) : undefined}
        statusClassName={
          activeStudent?.status === 'Active'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeStudent?.status === 'Graduated'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : activeStudent?.status === 'Applicant'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
        }
        tabs={[
          { id: 'academic', label: isAr ? 'الأكاديمي' : isEn ? 'Profile' : 'Profil' },
          ...(!isStaff ? [{ id: 'financial', label: isAr ? 'الرسوم' : isEn ? 'Tuition' : 'Scolarité' }] : []),
          { id: 'guardian', label: isAr ? 'الولي' : isEn ? 'Guardian' : 'Tuteur' },
          { id: 'portal', label: isAr ? 'البوابة' : isEn ? 'Portal' : 'Portail' },
          ...(isCertificatesEnabled ? [{ id: 'certificates', label: isAr ? 'الشهادات' : isEn ? 'Certs' : 'Diplômes' }] : []),
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={activeDrawerTab}
        onTabChange={(id) => setActiveDrawerTab(id as StudentDrawerTab)}
        onSelectItem={(s) => {
          setSelectedStudent(s);
          setActiveDrawerTab('academic');
        }}
        onClose={() => setSelectedStudent(null)}
        onDelete={
          isReadOnlyAuditor
            ? undefined
            : (s) => {
                deleteEduStudent(s.id);
                setSelectedStudent(null);
              }
        }
        renderBody={(st, tab) => {
          const attRate = st.attendanceRatePercent ?? 100;
          if (isPhase2_5Enabled() && tab === 'crm360') {
            return (
              <Customer360Panel
                sourceVertical="education_cohort"
                entityType="student"
                entityId={st.id}
                partyKind="person"
                displayName={st.fullName}
                phone={st.phone}
                email={st.email}
                notes={st.notes}
              />
            );
          }
          if (!isStaff && tab === 'financial') {
            const totalDue = studentEnrollments.reduce((acc, e) => acc + (e.balanceDue || 0), 0);
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(totalDue, businessCurrency)}
                    tone={totalDue > 0 ? 'danger' : 'ok'}
                    caption={`${studentEnrollments.length} ${t('edu_cohorts_title')}`}
                  />
                </InspectorSection>
                {studentEnrollments.map((enr, idx) => (
                  <InspectorSection key={enr.id} index={idx + 1} title={enr.cohortName}>
                    <InspectorCard>
                      <InspectorKeyValue
                        label={t('edu_field_tuition_fee')}
                        value={formatMoney(enr.agreedTuition, businessCurrency)}
                      />
                      <InspectorKeyValue
                        label={isAr ? 'المدفوع' : isEn ? 'Paid' : 'Payé'}
                        value={formatMoney(enr.paidAmount, businessCurrency)}
                        tone="ok"
                      />
                      <InspectorKeyValue
                        label={t('edu_fin_receivables')}
                        value={formatMoney(enr.balanceDue, businessCurrency)}
                        tone={enr.balanceDue > 0 ? 'danger' : 'ok'}
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>
                ))}
                {!isReadOnlyAuditor && canAccessFinance && (
                  <InspectorSection index={studentEnrollments.length + 1}>
                    <InspectorWideButton
                      label={t('edu_btn_log_payment')}
                      tone="accent"
                      onClick={() => {
                        setSelectedStudent(null);
                        setActiveMainTab('tuition');
                      }}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          if (tab === 'guardian') {
            return (
              <>
                <InspectorSection index={0} title={t('edu_drawer_guardian')}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('edu_field_fullname')}
                      value={st.fullName}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={t('edu_field_phone')}
                      value={st.phone}
                      icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                      copyText={st.phone}
                    />
                    {st.email && (
                      <InspectorKeyValue
                        label={t('edu_field_email')}
                        value={st.email}
                        icon={<Mail size={20} strokeWidth={1.8} aria-hidden="true" />}
                        mono={false}
                        copyText={st.email}
                        isLast={!st.guardianName}
                      />
                    )}
                    {st.guardianName && (
                      <>
                        <InspectorKeyValue
                          label={t('edu_field_guardian_name')}
                          value={st.guardianName}
                          icon={<Shield size={20} strokeWidth={1.8} aria-hidden="true" />}
                          mono={false}
                        />
                        <InspectorKeyValue
                          label={t('edu_field_guardian_relation')}
                          value={st.guardianRelation || 'Parent'}
                          mono={false}
                        />
                        <InspectorKeyValue
                          label={t('edu_field_guardian_phone')}
                          value={st.guardianPhone || '—'}
                          tone="accent"
                          copyText={st.guardianPhone}
                          isLast
                        />
                      </>
                    )}
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'ملاحظات' : 'Notes'}>
                  <InspectorNotesField
                    value={st.notes || ''}
                    onSave={
                      isReadOnlyAuditor
                        ? undefined
                        : (next) => {
                            updateEduStudent(st.id, { notes: next });
                          }
                    }
                  />
                </InspectorSection>
              </>
            );
          }

          if (tab === 'certificates' && isCertificatesEnabled) {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={t('edu_drawer_certificates')}
                  action={
                    !isReadOnlyAuditor ? (
                      <button
                        type="button"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        onClick={() => setIsCertModalOpen(true)}
                        className="px-2.5 py-1 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold flex items-center gap-1 cursor-pointer hover:opacity-90"
                      >
                        <Plus size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{t('edu_btn_issue_certificate')}</span>
                      </button>
                    ) : undefined
                  }
                >
                  {studentCerts.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`edu-cert-${st.id}`}>
                      <EmptyState
                        variant="compact"
                        icon={<Award size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد شهادات بعد' : isEn ? 'No certificates issued yet' : 'Aucun certificat délivré'}
                        secondaryAction={
                          !isReadOnlyAuditor
                            ? {
                                label: t('edu_btn_issue_certificate'),
                                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => setIsCertModalOpen(true),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {studentCerts.map((c, idx) => (
                        <InspectorListItem
                          key={c.id}
                          title={c.courseTitle}
                          subtitle={`${c.issueDate} · ${c.honors || 'Completion'}`}
                          badge={{ label: 'Verified', tone: 'ok' }}
                          isLast={idx === studentCerts.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
              </>
            );
          }

          if (tab === 'portal') {
            const stComms = eduParentComms.filter((c) => c.studentId === st.id);
            return (
              <>
                <InspectorSection index={0} title={t('edu_btn_parent_comms')}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'رمز بوابة الولي' : isEn ? 'Parent Portal Token' : 'Jeton Portail Parent'}
                      value={st.portalToken || (isAr ? 'يصدر مع البطاقة' : isEn ? 'Issued with Card' : 'Généré à l’envoi')}
                      copyText={st.portalToken}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المجموعة العائلية' : isEn ? 'Family Group' : 'Famille / Fratrie'}
                      value={st.familyGroupId || '—'}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={1} title={isAr ? 'إرسال إشعار جديد' : isEn ? 'Send Parent Message' : 'Nouveau Message Parent'}>
                    <div className="space-y-3">
                      <LabelSelect
                        field="ParentCommChannel"
                        label={isAr ? 'القناة' : isEn ? 'Channel' : 'Canal'}
                        value={parentMsgChannel}
                        onChange={(v) => setParentMsgChannel(v as 'portal' | 'email' | 'whatsapp')}
                        options={[
                          { value: 'portal', label: isAr ? 'بوابة الولي' : isEn ? 'Parent Portal' : 'Portail Parent' },
                          { value: 'email', label: 'Email' },
                          { value: 'whatsapp', label: 'WhatsApp' },
                        ]}
                        width="100%"
                        height={38}
                        corner={10}
                      />
                      <LabelInput
                        field="ParentMsgSubject"
                        label={isAr ? 'الموضوع' : isEn ? 'Subject' : 'Objet'}
                        value={parentMsgSubject}
                        onChange={setParentMsgSubject}
                        placeholder={isAr ? 'متابعة الحضور أو النتائج' : isEn ? 'Attendance or term update' : 'Suivi assiduité / résultats'}
                        width="100%"
                        height={38}
                        corner={10}
                      />
                      <LabelTextarea
                        field="ParentMsgBody"
                        label={isAr ? 'نص الرسالة' : isEn ? 'Message' : 'Message'}
                        rows={3}
                        value={parentMsgBody}
                        onChange={setParentMsgBody}
                        width="100%"
                        corner={10}
                      />
                      <InspectorWideButton
                        label={isAr ? 'إرسال للولي' : isEn ? 'Send Notice' : 'Envoyer au Parent'}
                        icon={<MessageSquare size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        onClick={() => {
                          if (!parentMsgSubject.trim() || !parentMsgBody.trim()) return;
                          sendEduParentCommunication({
                            studentId: st.id,
                            channel: parentMsgChannel,
                            category: 'general',
                            subject: parentMsgSubject,
                            body: parentMsgBody,
                          });
                          setParentMsgSubject('');
                          setParentMsgBody('');
                        }}
                      />
                    </div>
                  </InspectorSection>
                )}
                <InspectorSection index={isReadOnlyAuditor ? 1 : 2} title={isAr ? 'سجل المراسلات' : isEn ? 'Communication Log' : 'Historique Échanges'}>
                  {stComms.length === 0 ? (
                    <InspectorCard>
                      <InspectorListItem title={isAr ? 'لا توجد رسائل بعد' : isEn ? 'No messages sent yet' : 'Aucun message envoyé'} isLast />
                    </InspectorCard>
                  ) : (
                    <InspectorCard>
                      {stComms.map((cm, idx) => (
                        <InspectorListItem
                          key={cm.id}
                          title={cm.subject}
                          subtitle={`${cm.channel.toUpperCase()} · ${cm.body.slice(0, 60)}`}
                          badge={{
                            label: cm.readAt ? (isAr ? 'مقروء' : isEn ? 'Read' : 'Lu') : (isAr ? 'جديد' : isEn ? 'Unread' : 'Non lu'),
                            tone: cm.readAt ? 'ok' : 'warn',
                          }}
                          onClick={isReadOnlyAuditor ? undefined : () => markEduParentCommRead(cm.id)}
                          isLast={idx === stComms.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: t('action_edit', 'Modifier'),
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleOpenEdit(st),
                          },
                        ]
                      : []),
                    {
                      id: 'qr_card',
                      label: t('edu_btn_issue_card_qr'),
                      icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: isReadOnlyAuditor,
                      onClick: () => {
                        const updated = isReadOnlyAuditor ? st : issueStudentCardQr(st.id);
                        setQrCardStudent(updated || st);
                      },
                    },
                    {
                      id: 'bulletin',
                      label: t('edu_btn_report_card'),
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleOpenReportCard(st),
                    },
                    ...(!isReadOnlyAuditor && studentEnrollments.some((e) => e.status === 'Active')
                      ? [
                          {
                            id: 'transfer',
                            label: t('edu_btn_transfer_cohort'),
                            icon: <ArrowRightLeft size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              const activeEnr = studentEnrollments.find((e) => e.status === 'Active');
                              if (!activeEnr) return;
                              const otherCohort = eduCohorts.find((c) => c.id !== activeEnr.cohortId) || eduCohorts[0];
                              setTransferSourceEnrollmentId(activeEnr.id);
                              setTransferTargetCohortId(otherCohort?.id || '');
                            },
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && isCertificatesEnabled
                      ? [
                          {
                            id: 'cert',
                            label: t('edu_btn_issue_certificate'),
                            icon: <Award size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setIsCertModalOpen(true),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={t('edu_col_attendance')}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('edu_col_attendance')}
                    value={`${attRate}%`}
                    tone={attRate >= minAttendancePercent ? 'ok' : 'danger'}
                    isLast
                  />
                  <InspectorProgressBar
                    percent={attRate}
                    tone={attRate >= minAttendancePercent ? 'ok' : 'danger'}
                    animateKey={st.id}
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={t('edu_cohorts_title')}>
                {studentEnrollments.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`st-enr-empty-${st.id}`}>
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={isAr ? 'لا يوجد تسجيل نشط' : isEn ? 'No current enrollments' : 'Aucune inscription active'}
                      description={
                        isAr
                          ? 'لم يتم إلحاق هذا الطالب بأي فوج بعد.'
                          : isEn
                          ? 'This student is not enrolled in any cohort yet.'
                          : 'Cet étudiant n’est inscrit à aucune cohorte.'
                      }
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {studentEnrollments.map((enr, idx) => (
                      <InspectorListItem
                        key={enr.id}
                        title={enr.cohortName}
                        subtitle={!isStaff ? `${formatMoney(enr.paidAmount, businessCurrency)} / ${formatMoney(enr.agreedTuition, businessCurrency)}` : undefined}
                        badge={{ label: enr.status, tone: 'ok' }}
                        isLast={idx === studentEnrollments.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>

              <InspectorSection index={3} title={t('edu_tab_rollcall')}>
                {studentAttendance.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`st-att-empty-${st.id}`}>
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<Check size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={t('edu_no_sessions')}
                      description={
                        isAr
                          ? 'ستظهر سجلات الحضور هنا بعد أول حصة.'
                          : isEn
                          ? 'Attendance logs will appear after the first session.'
                          : 'Les relevés d’appel apparaîtront après la première séance.'
                      }
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {studentAttendance.slice(0, 5).map((att, idx) => (
                      <InspectorListItem
                        key={att.id}
                        title={att.recordedAt ? att.recordedAt.split('T')[0] : 'Recent Session'}
                        subtitle={att.minutesLate ? `+${att.minutesLate}m` : undefined}
                        badge={{
                          label: att.status,
                          tone: att.status === 'Present' ? 'ok' : att.status === 'Late' ? 'warn' : 'danger',
                        }}
                        isLast={idx === Math.min(4, studentAttendance.length - 1)}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>

              <InspectorSection index={4} title={t('edu_tab_gradebook')}>
                {studentGrades.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`st-grades-empty-${st.id}`}>
                    <EmptyState
                      variant="compact"
                      tone="neutral"
                      icon={<Award size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={isAr ? 'لا توجد درجات مسجلة' : isEn ? 'No grades recorded' : 'Aucune note enregistrée'}
                      description={
                        isAr
                          ? 'لم يتم تسجيل أي تقييم لهذا الطالب حتى الآن.'
                          : isEn
                          ? 'No evaluations have been logged for this student yet.'
                          : 'Aucune évaluation saisie pour le moment.'
                      }
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {studentGrades.map((g, idx) => (
                      <InspectorListItem
                        key={g.id}
                        title={g.assessmentTitle}
                        subtitle={g.teacherRemarks}
                        metaRight={`${g.score} / ${g.maxScore}`}
                        isLast={idx === studentGrades.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>

              <InspectorSection index={5} title={isAr ? 'وثائق الطالب' : isEn ? 'Student Documents' : 'Dossier & Pièces jointes'}>
                <EntityAttachmentsPod
                  entityType="edu_student"
                  entityId={st.id}
                  entityLabel={st.fullName}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[90dvh] flex flex-col overflow-hidden"
        >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {studentToEdit ? t('edu_modal_edit_student') : t('edu_modal_add_student')}
              </h2>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                aria-label="Close"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form
              id="edu-student-form"
              onSubmit={handleSaveStudent}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <LabelInput
                field="StudentFullName"
                id="student-fullname"
                label={t('edu_field_fullname')}
                required
                value={formData.fullName}
                onChange={(val) => setFormData({ ...formData, fullName: val })}
                placeholder="e.g. Amine Mansouri"
                width="100%"
                height={40}
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="StudentPhone"
                  id="student-phone"
                  label={t('edu_field_phone')}
                  type="tel"
                  required
                  value={formData.phone}
                  onChange={(val) => setFormData({ ...formData, phone: val })}
                  placeholder="0550 12 34 56"
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="StudentEmail"
                  id="student-email"
                  label={t('edu_field_email')}
                  type="email"
                  value={formData.email}
                  onChange={(val) => setFormData({ ...formData, email: val })}
                  placeholder="amine@example.com"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="SchoolGrade"
                  id="student-grade"
                  label={t('edu_field_school_grade')}
                  value={formData.schoolGrade}
                  onChange={(val) => setFormData({ ...formData, schoolGrade: val })}
                  placeholder="e.g. 3AS Math / Adult"
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelSelect
                  field="StudentStatus"
                  label={t('edu_filter_status')}
                  value={formData.status}
                  onChange={(val) => setFormData({ ...formData, status: val as StudentStatus })}
                  options={[
                    { value: 'Active', label: t('edu_status_active') },
                    { value: 'Applicant', label: t('edu_stage_inquiry') },
                    { value: 'Graduated', label: t('edu_status_graduated') },
                    { value: 'Suspended', label: t('edu_status_paused') },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              {!studentToEdit && eduCohorts.length > 0 && (
                <>
                  <LabelSelect
                    field="InitialCohort"
                    label={t('edu_field_initial_cohort')}
                    value={formData.initialCohortId}
                    onChange={(val) => setFormData({ ...formData, initialCohortId: val })}
                    options={[
                      { value: '', label: 'No immediate cohort assignment' },
                      ...eduCohorts.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.enrolledCount}/${c.maxStudents})`,
                      })),
                    ]}
                    placeholder="Select Cohort..."
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  {(() => {
                    const chosen = eduCohorts.find((c) => c.id === formData.initialCohortId);
                    if (!chosen || checkCohortCapacity(chosen, false).allowed) return null;
                    return (
                      <div
                        data-sq="card"
                        data-sq-border="solid"
                        className="p-3 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between gap-3"
                      >
                        <span className="t-cap text-amber-800 dark:text-amber-300 font-medium">
                          {isAr
                            ? `الفوج ممتلئ (${chosen.enrolledCount}/${chosen.maxStudents}). وضع في قائمة الانتظار؟`
                            : isEn
                            ? `Cohort full (${chosen.enrolledCount}/${chosen.maxStudents}). Place on waitlist?`
                            : `Cohorte complète (${chosen.enrolledCount}/${chosen.maxStudents}). Liste d’attente ?`}
                        </span>
                        <LiveSwitch
                          checked={allowInitialWaitlist}
                          onCheckedChange={setAllowInitialWaitlist}
                          aria-label="Waitlist"
                        />
                      </div>
                    );
                  })()}
                  {formData.initialCohortId && registrationFeeDzd > 0 && (
                    <div
                      data-sq="card"
                      data-sq-border="solid"
                      className="p-3 bg-[var(--pod)] flex items-center justify-between gap-3"
                    >
                      <span className="t-cap text-[var(--atr-ink-2)] font-medium">
                        {isAr
                          ? `إضافة حقوق التسجيل (${formatMoney(registrationFeeDzd, businessCurrency)})`
                          : isEn
                          ? `Include registration fee (${formatMoney(registrationFeeDzd, businessCurrency)})`
                          : `Inclure frais d'inscription (${formatMoney(registrationFeeDzd, businessCurrency)})`}
                      </span>
                      <LiveSwitch
                        checked={applyRegistrationFee}
                        onCheckedChange={setApplyRegistrationFee}
                        aria-label="Apply Registration Fee"
                      />
                    </div>
                  )}
                  {selectedInitialCohort && (
                    <div className="space-y-2">
                      <CheckoutPromotionsWidget
                        branchId={currentBranch?.id}
                        customerName={formData.fullName}
                        subtotalHtDzd={enrollGrossTuitionDzd}
                        tvaRate={0}
                        itemIds={enrollCohortItemIds}
                        manualCode={enrollPromoCode}
                        onManualCodeChange={setEnrollPromoCode}
                        evaluation={enrollPromoEval}
                        compact
                      />
                      <CheckoutRewardsWidget
                        phone={formData.phone}
                        grossPayableDzd={enrollNetBeforeRewardsDzd}
                        value={enrollRewardsDraft}
                        onChange={setEnrollRewardsDraft}
                        compact
                      />
                      <div
                        data-sq="card"
                        data-sq-border="none"
                        className="p-3 bg-[var(--panel)] space-y-1 t-cap"
                      >
                        <div className="flex justify-between text-[var(--atr-ink-2)]">
                          <span>{isAr ? 'رسوم التكوين الإجمالية' : isEn ? 'Gross Tuition' : 'Frais bruts'}</span>
                          <span className="tabular-nums font-medium">{formatMoney(enrollGrossTuitionDzd, businessCurrency)}</span>
                        </div>
                        {enrollPromoDiscountDzd > 0 && (
                          <div className="flex justify-between text-emerald-600">
                            <span>{isAr ? 'تخفيض العرض الترويجي' : isEn ? 'Promotional Discount' : 'Remise promotionnelle'}</span>
                            <span className="tabular-nums font-semibold">-{formatMoney(enrollPromoDiscountDzd, businessCurrency)}</span>
                          </div>
                        )}
                        {enrollRewardsDiscountDzd > 0 && (
                          <div className="flex justify-between text-[var(--brand-text)]">
                            <span>{isAr ? 'رصيد / مكافآت الولاء' : isEn ? 'Loyalty / Wallet Credit' : 'Fidélité / Avoir'}</span>
                            <span className="tabular-nums font-semibold">-{formatMoney(enrollRewardsDiscountDzd, businessCurrency)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-semibold text-[var(--ink)] pt-1 border-t border-[var(--atr-divider)]">
                          <span>{isAr ? 'المبلغ المستحق الصافي' : isEn ? 'Net Agreed Tuition' : 'Net convenu'}</span>
                          <span className="tabular-nums">{formatMoney(enrollNetTuitionDzd, businessCurrency)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--pod)] space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[var(--ink)]">
                    {t('edu_field_is_minor')}
                  </span>
                  <LiveSwitch
                    checked={formData.isMinor}
                    onCheckedChange={(checked) => setFormData({ ...formData, isMinor: checked })}
                    aria-label={t('edu_field_is_minor')}
                  />
                </div>
                {formData.isMinor && (
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <LabelInput
                        field="GuardianName"
                        id="guardian-name"
                        label={t('edu_field_guardian_name')}
                        value={formData.guardianName}
                        onChange={(val) => setFormData({ ...formData, guardianName: val })}
                        placeholder="e.g. Karim Mansouri"
                        width="100%"
                        height={40}
                        corner={12}
                      />
                      <LabelSelect
                        field="GuardianRelation"
                        label={t('edu_field_guardian_relation')}
                        value={formData.guardianRelation}
                        onChange={(val) => setFormData({ ...formData, guardianRelation: val })}
                        options={[
                          { value: 'Father', label: 'Father' },
                          { value: 'Mother', label: 'Mother' },
                          { value: 'Guardian', label: 'Guardian' },
                          { value: 'Sibling', label: 'Sibling' },
                        ]}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <LabelInput
                      field="GuardianPhone"
                      id="guardian-phone"
                      label={t('edu_field_guardian_phone')}
                      type="tel"
                      value={formData.guardianPhone}
                      onChange={(val) => setFormData({ ...formData, guardianPhone: val })}
                      placeholder="0661 98 76 54"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                )}
              </div>
            </form>
            <div className="shrink-0 flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => setIsAddModalOpen(false)}
              >
                {t('common_cancel')}
              </Button>
              <Button
                type="submit"
                form="edu-student-form"
                tone="accent"
                size={40}
              >
                {t('edu_btn_save_student')}
              </Button>
            </div>
            </div>
      </KineticModalShell>

      <CertificateModal
        isOpen={isCertModalOpen && isCertificatesEnabled}
        certificate={selectedCertForPreview}
        onClose={() => {
          setIsCertModalOpen(false);
          setSelectedCertForPreview(null);
        }}
      />

      {(qrCardStudent || (bulkQrCardStudents && bulkQrCardStudents.length > 0)) && (() => {
        const toSubject = (st: EduStudent): ClientSmartPassSubject => {
          const activeCreds = crmCredentials.filter((c) => c.entityId === st.id && c.status === 'active');
          const qrCode = st.studentCardQr || activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue || buildStudentCardQrPayload(st);
          return {
            id: st.id,
            vertical: 'education_cohort',
            businessId: st.businessId,
            branchName: resolveRecordBranch(st, branchesById, currentBranch, language).name,
            fullName: st.fullName,
            roleLabel: st.schoolGrade || 'STUDENT BADGE',
            subtitle: st.portalToken
              ? `Portal: ${st.portalToken}`
              : st.guardianName
                ? `Tuteur: ${st.guardianName}`
                : undefined,
            phone: st.phone,
            codeNumber: st.id.slice(0, 12).toUpperCase(),
            qrToken: qrCode,
            nfcUid: activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue,
            statusLabel: st.status,
          };
        };
        const primaryStudent = qrCardStudent || bulkQrCardStudents![0];
        const primarySubject = toSubject(primaryStudent);
        const batchSubjects = bulkQrCardStudents ? bulkQrCardStudents.map(toSubject) : undefined;
        return (
          <div>
            <span className="sr-only" data-testid="student-qr-payload">
              {primarySubject.qrToken}
            </span>
            <ClientSmartPassModal
              isOpen={Boolean(qrCardStudent || bulkQrCardStudents)}
              onClose={() => {
                setQrCardStudent(null);
                setBulkQrCardStudents(null);
              }}
              locale={language as 'en' | 'fr' | 'ar'}
              subject={primarySubject}
              subjects={batchSubjects}
              credentials={crmCredentials.filter((c) => c.entityId === primaryStudent.id && c.status === 'active')}
              onBindCredential={async ({ type, value, label }) => {
                upsertCrmCredential({
                  partyId: primaryStudent.crmPartyId,
                  sourceVertical: 'education_cohort',
                  entityId: primaryStudent.id,
                  credentialType: type,
                  credentialValue: value,
                  label,
                });
              }}
              onRevokeCredential={async (credIdOrType) => {
                revokeCrmCredential(credIdOrType, 'Revoked from Student Smart Pass');
              }}
              showToast={(msg) =>
                showToast({
                  type: 'info',
                  title: 'Student Smart Pass',
                  message: msg,
                })
              }
            />
          </div>
        );
      })()}

      <KineticModalShell
        isOpen={Boolean(transferSourceEnrollmentId)}
        onClose={() => setTransferSourceEnrollmentId(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        {transferSourceEnrollmentId && (() => {
          const srcEnr = eduEnrollments.find((e) => e.id === transferSourceEnrollmentId);
          const srcCohort = srcEnr ? eduCohorts.find((c) => c.id === srcEnr.cohortId) : undefined;
          const tgtCohort = eduCohorts.find((c) => c.id === transferTargetCohortId);
          if (!srcEnr || !srcCohort) return null;
          const proration = tgtCohort
            ? computeCohortTransferProration({
                sourceCohortStart: srcCohort.startDate,
                sourceCohortEnd: srcCohort.endDate,
                transferDate: new Date().toISOString().slice(0, 10),
                sourceAgreedTuitionDzd: srcEnr.agreedTuition,
                sourcePaidDzd: srcEnr.paidAmount,
                targetTuitionDzd: tgtCohort.tuitionFee,
              })
            : null;
          const targetFull = tgtCohort ? !checkCohortCapacity(tgtCohort, false).allowed : false;
          return (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              data-sq="panel"
              data-sq-border="solid"
              className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                <h2 className="t-card font-semibold text-[var(--ink)]">{t('edu_btn_transfer_cohort')}</h2>
                <button
                  type="button"
                  onClick={() => setTransferSourceEnrollmentId(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
                <div data-sq="card" data-sq-border="none" className="p-3.5 bg-[var(--pod)]">
                  <div className="font-semibold text-[var(--ink)]">{srcEnr.studentName}</div>
                  <div className="text-[var(--muted)]">{srcCohort.name}</div>
                </div>
                <LabelSelect
                  field="TransferTargetCohort"
                  label={isAr ? 'الفوج الجديد' : isEn ? 'Target Cohort' : 'Nouvelle Cohorte'}
                  value={transferTargetCohortId}
                  onChange={setTransferTargetCohortId}
                  options={eduCohorts
                    .filter((c) => c.id !== srcCohort.id)
                    .map((c) => ({
                      value: c.id,
                      label: `${c.name} (${c.enrolledCount}/${c.maxStudents}) · ${formatMoney(c.tuitionFee, c.currency || businessCurrency)}`,
                    }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                {targetFull && (
                  <div data-sq="card" data-sq-border="solid" className="p-3 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between gap-2">
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      {isAr ? 'الفوج مكتمل — تفعيل قائمة الانتظار؟' : isEn ? 'Target cohort full — allow waitlist?' : 'Cohorte pleine — liste d’attente ?'}
                    </span>
                    <LiveSwitch
                      checked={transferAllowWaitlist}
                      onCheckedChange={setTransferAllowWaitlist}
                      aria-label="Waitlist on transfer"
                    />
                  </div>
                )}
                {proration && (
                  <div data-sq="card" data-sq-border="none" className="p-3.5 bg-[var(--panel)] space-y-1 t-small">
                    <div className="flex justify-between">
                      <span>{isAr ? 'الرصيد المحول التناسبي:' : isEn ? 'Carried Prorated Credit:' : 'Crédit proratisé reporté :'}</span>
                      <b className="tabular-nums text-emerald-600">{formatMoney(proration.carriedCreditDzd, businessCurrency)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>{isAr ? 'المتبقي للدفع:' : isEn ? 'New Balance Due:' : 'Nouveau solde dû :'}</span>
                      <b className="tabular-nums">{formatMoney(proration.newBalanceDueDzd, businessCurrency)}</b>
                    </div>
                  </div>
                )}
                <LabelInput
                  field="TransferReason"
                  label={isAr ? 'سبب التحويل' : isEn ? 'Reason' : 'Motif du transfert'}
                  value={transferReason}
                  onChange={setTransferReason}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="shrink-0 px-6 py-4 flex justify-end gap-2.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <Button tone="soft" size={40} type="button" onClick={() => setTransferSourceEnrollmentId(null)}>
                  {t('common_cancel')}
                </Button>
                <Button
                  tone="accent"
                  size={40}
                  type="button"
                  data-testid="confirm-transfer-cohort-btn"
                  onClick={() => {
                    const moved = transferStudentCohort(srcEnr.id, transferTargetCohortId, {
                      allowWaitlist: transferAllowWaitlist,
                      reason: transferReason || undefined,
                    });
                    if (moved) {
                      setTransferSourceEnrollmentId(null);
                      setTransferAllowWaitlist(false);
                      setTransferReason('');
                    }
                  }}
                >
                  {t('edu_btn_transfer_cohort')}
                </Button>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(reportCardPages)}
        onClose={() => setReportCardPages(null)}
        language={language}
        format="a4"
        docTypeKey="edu_enroll"
        title={t('edu_btn_report_card')}
        pages={reportCardPages || []}
      />
    </div>
  );
};
