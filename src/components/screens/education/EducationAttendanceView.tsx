import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  XCircle,
  Plus,
  X,
  Eye,
  Pin,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduSessionsFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentEduEnrollmentsFromState,
  selectCurrentEduAttendanceFromState,
  selectCurrentEduGradesFromState,
  useAtriumActions,
} from '../../../services/store';
import { RollCallModal } from './RollCallModal';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import {
  buildStudentTermReportCard,
  computeWeightedAverageOnScale,
} from '../../../utils/educationDepth';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useTranslation } from '../../../utils/useTranslation';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { EduStudent, AttendanceStatus } from '../../../types';
import { localizeStatus } from '../../../utils/rules';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  KineticEmptyStateMotion,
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
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

type ModeKey = 'attendance' | 'gradebook';

export interface EducationAttendanceViewProps {
  embedded?: boolean;
}

export const EducationAttendanceView: React.FC<EducationAttendanceViewProps> = ({ embedded = false }) => {
  const { t, isRtl, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const { currentBranch, currentBusinessConfig, branches, eduCohorts, eduSessions, eduStudents, eduEnrollments, eduAttendance, eduGrades, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      eduCohorts: selectCurrentEduCohortsFromState(s),
      eduSessions: selectCurrentEduSessionsFromState(s),
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduEnrollments: selectCurrentEduEnrollmentsFromState(s),
      eduAttendance: selectCurrentEduAttendanceFromState(s),
      eduGrades: selectCurrentEduGradesFromState(s),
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
  const warnAttendancePercent = Math.max(0, minAttendancePercent - 15);
  const passingGradeOutOf20 = Math.max(
    0,
    Number(currentBusinessConfig?.categorySettings?.passingGradeOutOf20 ?? 10)
  );
  const { addEduSession, recordEduGrade, batchRecordAttendance, retryCloudSync } = useAtriumActions();

  const [activeTab, setActiveTab] = useState<ModeKey>('attendance');
  useGuideEnsureTab(['analytics'], ['attendance', 'gradebook'], setActiveTab);
  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const displayTab = tabTransition.settledTab;
  const [selectedCohortId, setSelectedCohortId] = useState<string>(eduCohorts[0]?.id || 'all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [gradeLevelFilter, setGradeLevelFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'watch' | 'risk'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isRollCallOpen, setIsRollCallOpen] = useState(false);
  const [isGradeModalOpen, setIsGradeModalOpen] = useState(false);
  const [reportCardPages, setReportCardPages] = useState<PrintSheetPage[] | null>(null);

  const [selectedStudent, setSelectedStudent] = useState<EduStudent | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'attendance' | 'grades'>('overview');

  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedStudentIds, setPinnedStudentIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('student');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [gradeForm, setGradeForm] = useState({
    studentId: '',
    assessmentTitle: 'Midterm Evaluation',
    score: 85,
    maxScore: 100,
    weightPercent: 30,
    teacherRemarks: 'Excellent analytical reasoning and code quality.',
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeCohort = useMemo(
    () => eduCohorts.find((c) => c.id === selectedCohortId) || eduCohorts[0],
    [eduCohorts, selectedCohortId]
  );

  const cohortEnrollments = useMemo(() => {
    const targetId = selectedCohortId === 'all' ? undefined : activeCohort?.id || selectedCohortId;
    return eduEnrollments.filter((e) => (!targetId || e.cohortId === targetId) && e.status === 'Active');
  }, [eduEnrollments, activeCohort, selectedCohortId]);

  const cohortStudentIds = useMemo(() => cohortEnrollments.map((e) => e.studentId), [cohortEnrollments]);

  const cohortStudents = useMemo(() => {
    if (selectedCohortId === 'all') return eduStudents;
    const list = eduStudents.filter((s) => cohortStudentIds.includes(s.id));
    return list.length > 0 ? list : eduStudents.slice(0, 10);
  }, [eduStudents, cohortStudentIds, selectedCohortId]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    cohortStudents.forEach((st) => {
      const b = resolveRecordBranch(st, branchesById, currentBranch, language).name;
      map.set(b, (map.get(b) || 0) + 1);
    });
    return map;
  }, [cohortStudents, branchesById, currentBranch, language]);

  const activeScale = activeCohort?.gradeScale === 100 ? 100 : 20;

  const cohortAttendance = useMemo(() => {
    if (selectedCohortId === 'all') return eduAttendance;
    return eduAttendance.filter((a) => a.cohortId === (activeCohort?.id || selectedCohortId));
  }, [eduAttendance, activeCohort, selectedCohortId]);

  const cohortSessions = useMemo(() => {
    if (selectedCohortId === 'all') return eduSessions;
    return eduSessions.filter((s) => s.cohortId === (activeCohort?.id || selectedCohortId));
  }, [eduSessions, activeCohort, selectedCohortId]);

  const cohortGrades = useMemo(() => {
    if (selectedCohortId === 'all') return eduGrades;
    return eduGrades.filter((g) => g.cohortId === (activeCohort?.id || selectedCohortId));
  }, [eduGrades, activeCohort, selectedCohortId]);

  const filteredCohortStudents = useMemo(() => {
    return cohortStudents.filter((s) => {
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (gradeLevelFilter !== 'All' && (s.schoolGrade || 'Standard') !== gradeLevelFilter) return false;
      if (statusFilter !== 'all') {
        if (displayTab === 'gradebook') {
          const stGrades = cohortGrades.filter((g) => g.studentId === s.id);
          const avgOnScale = computeWeightedAverageOnScale(stGrades, activeScale);
          const passThreshold = (passingGradeOutOf20 / 20) * activeScale;
          if (statusFilter === 'ok' && (stGrades.length === 0 || avgOnScale < passThreshold)) return false;
          if (statusFilter === 'watch' && (stGrades.length === 0 || avgOnScale >= passThreshold)) return false;
          if (statusFilter === 'risk' && stGrades.length > 0) return false;
        } else {
          const studentRecords = cohortAttendance.filter((a) => a.studentId === s.id);
          const presents = studentRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length;
          const total = studentRecords.length;
          const rate = total > 0 ? Math.round((presents / total) * 100) : s.attendanceRatePercent ?? 95;
          if (statusFilter === 'ok' && rate < minAttendancePercent) return false;
          if (statusFilter === 'watch' && (rate >= minAttendancePercent || rate < warnAttendancePercent)) return false;
          if (statusFilter === 'risk' && rate >= warnAttendancePercent) return false;
        }
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        Boolean(s.phone && s.phone.includes(q)) ||
        Boolean(s.email && s.email.toLowerCase().includes(q)) ||
        Boolean(s.nfcBadgeCode && s.nfcBadgeCode.toLowerCase().includes(q))
      );
    });
  }, [
    cohortStudents,
    branchFilter,
    gradeLevelFilter,
    statusFilter,
    displayTab,
    cohortGrades,
    cohortAttendance,
    activeScale,
    passingGradeOutOf20,
    minAttendancePercent,
    warnAttendancePercent,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedStudents = useMemo(() => {
    return [...filteredCohortStudents].sort((a, b) => {
      const aPinned = pinnedStudentIds.has(a.id);
      const bPinned = pinnedStudentIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'attendanceRate') {
        cmp = (a.attendanceRatePercent ?? 95) - (b.attendanceRatePercent ?? 95);
      } else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else if (sortBy === 'schoolGrade') {
        cmp = (a.schoolGrade || '').localeCompare(b.schoolGrade || '');
      } else {
        cmp = a.fullName.localeCompare(b.fullName);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredCohortStudents, pinnedStudentIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const activeStudent = useMemo(() => {
    if (!selectedStudent) return null;
    return eduStudents.find((s) => s.id === selectedStudent.id) || selectedStudent;
  }, [selectedStudent, eduStudents]);

  const assessmentTitles = useMemo(
    () => Array.from(new Set(cohortGrades.map((g) => g.assessmentTitle))),
    [cohortGrades]
  );

  const handleRecordGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const targetCohortId = activeCohort?.id || eduCohorts[0]?.id || '';
    const student = eduStudents.find((s) => s.id === gradeForm.studentId);
    if (!student || !targetCohortId) return;

    recordEduGrade({
      cohortId: targetCohortId,
      studentId: student.id,
      studentName: student.fullName,
      assessmentTitle: gradeForm.assessmentTitle,
      score: gradeForm.score,
      maxScore: gradeForm.maxScore,
      weightPercent: gradeForm.weightPercent,
      teacherRemarks: gradeForm.teacherRemarks || undefined,
    });

    setIsGradeModalOpen(false);
  };

  const handleBatchMarkStatus = (status: AttendanceStatus) => {
    if (isReadOnlyAuditor || selectedStudentIds.size === 0) return;
    const targetCohort = activeCohort || eduCohorts[0];
    if (!targetCohort) {
      showToast({
        type: 'warning',
        title: isAr ? 'لا يوجد فوج محدد' : isEn ? 'No cohort selected' : 'Aucune cohorte sélectionnée',
        message: isAr
          ? 'يرجى اختيار أو إنشاء فوج قبل تسجيل الحضور.'
          : isEn
          ? 'Please select or create a cohort before recording attendance.'
          : 'Veuillez sélectionner ou créer une cohorte avant d’enregistrer les présences.',
      });
      return;
    }
    const targetCohortId = targetCohort.id;
    const targetSession =
      cohortSessions.find((s) => s.cohortId === targetCohortId) ||
      eduSessions.find((s) => s.cohortId === targetCohortId);
    let sessionId = targetSession?.id;
    if (!sessionId) {
      const createdSession = addEduSession(
        {
          cohortId: targetCohort.id,
          cohortName: targetCohort.name,
          classroomId: targetCohort.classroomId,
          classroomName: targetCohort.classroomName,
          instructorId: targetCohort.instructorId || '',
          instructorName: targetCohort.instructorName || '',
          date: new Date().toISOString().split('T')[0],
          startTime: '09:00',
          endTime: '11:00',
          status: 'Completed',
        },
        { forceOverride: true }
      );
      if (!createdSession) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر إنشاء الحصة' : isEn ? 'Unable to create session' : 'Impossible de créer la séance',
          message: isAr
            ? 'لم يتم حفظ سجل الحضور لعدم إمكانية إنشاء حصة مرجعية.'
            : isEn
            ? 'Attendance was not saved because a backing session could not be created.'
            : 'La présence n’a pas été enregistrée car aucune séance de référence n’a pu être créée.',
        });
        return;
      }
      sessionId = createdSession.id;
    }

    const studentsToMark = cohortStudents.filter((s) => selectedStudentIds.has(s.id));
    const records = studentsToMark.map((st) => ({
      studentId: st.id,
      studentName: st.fullName,
      status,
      minutesLate: status === 'Late' ? 15 : undefined,
      excuseNote: status === 'Excused' ? 'Medical note or administrative approval' : undefined,
    }));

    batchRecordAttendance(sessionId, targetCohortId, records);
    setSelectedStudentIds(new Set<string>());
  };

  const handleExportCSV = useCallback(() => {
    if (activeTab === 'attendance') {
      const headers = ['Student ID', 'Full Name', 'Branch', 'Phone', 'Grade/Level', 'Attendance Rate %', 'NFC', 'Total Records'];
      const rows = sortedStudents.map((st) => {
        const studentRecords = cohortAttendance.filter((a) => a.studentId === st.id);
        const presents = studentRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length;
        const total = studentRecords.length;
        const rate = total > 0 ? Math.round((presents / total) * 100) : st.attendanceRatePercent ?? 95;
        return [
          st.id,
          st.fullName,
          resolveRecordBranch(st, branchesById, currentBranch, language).name,
          st.phone || '',
          st.schoolGrade || '',
          `${rate}%`,
          st.nfcBadgeCode || '',
          String(total),
        ];
      });
      downloadCsvSafe(
        `atrium_cohort_attendance_${activeCohort?.name || 'cohort'}_${new Date().toISOString().split('T')[0]}.csv`,
        headers,
        rows
      );
    } else {
      const headers = ['Student ID', 'Full Name', 'Assessment', 'Score', 'Max Score', 'Percentage %', 'Remarks'];
      const rows = cohortGrades.map((g) => [
        g.studentId,
        g.studentName || '',
        g.assessmentTitle || '',
        String(g.score),
        String(g.maxScore),
        `${Math.round((g.score / g.maxScore) * 100)}%`,
        g.teacherRemarks || '',
      ]);
      downloadCsvSafe(
        `atrium_cohort_gradebook_${activeCohort?.name || 'cohort'}_${new Date().toISOString().split('T')[0]}.csv`,
        headers,
        rows
      );
    }
    showToast({
      type: 'success',
      title: 'Export Complete',
      message: `${activeTab === 'attendance' ? 'Attendance roll' : 'Gradebook records'} exported successfully.`,
    });
  }, [activeTab, sortedStudents, cohortAttendance, cohortGrades, activeCohort, branchesById, currentBranch, language]);

  const totalAttRecords = cohortAttendance.length;
  const presentAttRecords = cohortAttendance.filter(
    (a) => a.status === 'Present' || a.status === 'Late'
  ).length;
  const cohortAttRate = totalAttRecords > 0 ? Math.round((presentAttRecords / totalAttRecords) * 100) : 95;
  const avgGrade =
    cohortGrades.length > 0
      ? computeWeightedAverageOnScale(cohortGrades, activeScale)
      : activeScale === 100
      ? 88
      : 16.5;

  const openReportCardPrint = useCallback(
    (student: EduStudent) => {
      const targetCohort =
        activeCohort ||
        eduCohorts.find((c) =>
          eduEnrollments.some((e) => e.studentId === student.id && e.cohortId === c.id)
        ) ||
        eduCohorts[0];
      if (!targetCohort) return;
      const card = buildStudentTermReportCard({
        student,
        cohort: targetCohort,
        cohortGrades: eduGrades.filter((g) => g.cohortId === targetCohort.id),
        studentAttendance: eduAttendance.filter((a) => a.studentId === student.id),
        language,
        passingGradeOutOf20,
        minAttendancePercentForCertificate: minAttendancePercent,
      });
      setReportCardPages([
        {
          id: `bulletin-${student.id}-${targetCohort.id}`,
          title: isAr
            ? `كشف النقاط والنتائج — ${student.fullName}`
            : isEn
            ? `Term Report Card — ${student.fullName}`
            : `Bulletin Scolaire — ${student.fullName}`,
          subtitle: `${targetCohort.name} · ${isAr ? 'سلم' : 'Barème'} /${card.gradeScale}`,
          badgeText: `${card.weightedAverageOnScale} / ${card.gradeScale}`,
          qrValue: buildVerificationUrl(`ATRIUM:BUL:${student.id}:${targetCohort.id}`),
          verifyUrl: buildVerificationUrl(`ATRIUM:BUL:${student.id}:${targetCohort.id}`),
          barcodeValue: `BUL-${student.id.slice(0, 10).toUpperCase()}`,
          barcodeFormat: 'code128',
          sections: [
            {
              rows: [
                {
                  label: isAr ? 'المعدل الفصلي المرجح' : isEn ? 'Weighted Average' : 'Moyenne Pondérée',
                  value: `${card.weightedAverageOnScale} / ${card.gradeScale} (${card.normalizedPercent}%)`,
                },
                {
                  label: isAr ? 'معدل الفوج' : isEn ? 'Class Average' : 'Moyenne Classe',
                  value: `${card.classAverageOnScale} / ${card.gradeScale}`,
                },
                {
                  label: isAr ? 'نسبة الحضور' : isEn ? 'Attendance Rate' : 'Assiduité',
                  value: `${card.attendanceRatePercent}%`,
                },
                {
                  label: isAr ? 'قرار المجلس' : isEn ? 'Academic Decision' : 'Décision Pédagogique',
                  value: card.decisionLabel,
                },
              ],
            },
          ],
          tableHeaders: [
            isAr ? 'التقييم / المادة' : isEn ? 'Assessment' : 'Évaluation',
            isAr ? 'العلامة الخام' : isEn ? 'Raw Score' : 'Note Brute',
            `${isAr ? 'المعدل' : isEn ? 'Normalized' : 'Note'} /${card.gradeScale}`,
            isAr ? 'المعامل' : isEn ? 'Weight' : 'Coeff.',
            isAr ? 'ملاحظة الأستاذ' : isEn ? 'Remarks' : 'Appréciation',
          ],
          tableRows:
            card.lines.length > 0
              ? card.lines.map((l) => [
                  l.assessmentTitle,
                  `${l.rawScore} / ${l.rawMaxScore}`,
                  `${l.scaledScore} / ${card.gradeScale}`,
                  `${l.weightPercent}%`,
                  l.teacherRemarks || '—',
                ])
              : [['—', '—', '—', '—', isAr ? 'لا توجد علامات مسجلة' : isEn ? 'No assessments recorded' : 'Aucune note']],
          signatureLeft: isAr ? 'توقيع الإدارة' : isEn ? 'Academic Dean' : 'Direction Pédagogique',
          signatureRight: isAr ? 'اطلاع ولي الأمر' : isEn ? 'Parent / Student' : 'Visa Parent / Apprenant',
        },
      ]);
    },
    [activeCohort, eduCohorts, eduEnrollments, eduGrades, eduAttendance, language, isAr, isEn]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: cohortStudents.length },
      ...Array.from(branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
    ];
    const gradeCounts = new Map<string, number>();
    cohortStudents.forEach((st) => {
      const g = st.schoolGrade || 'Standard';
      gradeCounts.set(g, (gradeCounts.get(g) || 0) + 1);
    });
    const sections: KineticFilterSection[] = [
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
        id: 'cohort',
        label: isAr ? 'الفوج الدراسي' : isEn ? 'Cohort' : 'Cohorte / Promotion',
        value: selectedCohortId,
        onChange: setSelectedCohortId,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: t('edu_filter_all') },
          ...eduCohorts.map((c) => ({ value: c.id, label: c.cohortCode || c.name })),
        ],
      },
    ];
    if (gradeCounts.size > 0) {
      sections.push({
        id: 'level',
        label: isAr ? 'المستوى الدراسي' : isEn ? 'Academic Level' : 'Niveau / Classe',
        value: gradeLevelFilter,
        onChange: setGradeLevelFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع المستويات' : isEn ? 'All Levels' : 'Tous les niveaux', count: cohortStudents.length },
          ...Array.from(gradeCounts.entries()).map(([g, c]) => ({ value: g, label: g, count: c })),
        ],
      });
    }
    return sections;
  }, [branchFilter, selectedCohortId, gradeLevelFilter, branchCounts, cohortStudents, eduCohorts, isAr, isEn, t]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (selectedCohortId !== 'all') {
      const c = eduCohorts.find((co) => co.id === selectedCohortId);
      if (c) {
        chips.push({
          key: 'cohort',
          label: c.cohortCode || c.name,
          onRemove: () => setSelectedCohortId('all'),
        });
      }
    }
    if (gradeLevelFilter !== 'All') {
      chips.push({
        key: 'level',
        label: `${isAr ? 'المستوى' : isEn ? 'Level' : 'Niveau'}: ${gradeLevelFilter}`,
        onRemove: () => setGradeLevelFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, selectedCohortId, gradeLevelFilter, eduCohorts, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (selectedCohortId !== 'all' ? 1 : 0) + (gradeLevelFilter !== 'All' ? 1 : 0);

  const getStudentRowMeta = useCallback(
    (st: EduStudent): KineticRowMeta => {
      const studentRecords = cohortAttendance.filter((a) => a.studentId === st.id);
      const presents = studentRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length;
      const total = studentRecords.length;
      const rate = total > 0 ? Math.round((presents / total) * 100) : st.attendanceRatePercent ?? 95;
      return {
        avatarText: st.fullName.slice(0, 2).toUpperCase(),
        subline: st.phone || st.email || st.schoolGrade || 'Enrolled',
        categoryLabel: st.schoolGrade || 'Standard',
        statusVariant: rate >= minAttendancePercent ? 'active' : rate >= warnAttendancePercent ? 'warning' : 'blocked',
        statusLabel: localizeStatus(st.status, language),
        metricPrimary: `${rate}%`,
        metricSecondary: `${total} ${isAr ? 'جلسات' : 'séances'}`,
        detailCol1: {
          heading: isAr ? 'الطالب والمستوى' : isEn ? 'Student & Grade' : 'Apprenant & Niveau',
          primaryText: st.fullName,
          secondaryText: st.phone || st.email || '—',
          tertiaryText: st.schoolGrade || 'Standard',
        },
        detailCol2: {
          heading: isAr ? 'الحضور والمواظبة' : isEn ? 'Attendance Rate' : 'Assiduité & Séances',
          primaryText: `${rate}% (${presents}/${total})`,
          secondaryText: `${total} ${isAr ? 'حصة مسجلة' : 'séances suivies'}`,
        },
        detailCol3: {
          heading: isAr ? 'الحالة الأكاديمية' : isEn ? 'Status & Guardian' : 'Statut & Tuteur',
          primaryText: localizeStatus(st.status, language),
          secondaryText: st.guardianName || undefined,
        },
        isPinned: pinnedStudentIds.has(st.id),
      };
    },
    [cohortAttendance, pinnedStudentIds, isAr, isEn, language, minAttendancePercent, warnAttendancePercent]
  );

  const toggleStudentPin = useCallback((id: string) => {
    setPinnedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const getStudentFanActions = useCallback(
    (st: EduStudent): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedStudent(st);
          setInspectorTab('overview');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'rollcall',
              label: t('edu_btn_roll_call'),
              icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setIsRollCallOpen(true),
            },
            {
              id: 'grade',
              label: t('edu_btn_record_grade'),
              icon: <Award size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setGradeForm((prev) => ({ ...prev, studentId: st.id }));
                setIsGradeModalOpen(true);
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedStudentIds.has(st.id) ? (isAr ? 'إلغاء التثبيت' : 'Détacher') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => toggleStudentPin(st.id),
      },
    ],
    [isAr, isEn, t, pinnedStudentIds, toggleStudentPin, isReadOnlyAuditor]
  );

  const getStudentDetailActions = useCallback(
    (st: EduStudent): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isEn ? 'Open' : 'Ouvrir',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedStudent(st);
          setInspectorTab('overview');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'rollcall',
              label: t('edu_btn_roll_call'),
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => setIsRollCallOpen(true),
            },
            {
              id: 'grade',
              label: t('edu_btn_record_grade'),
              icon: <Award size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setGradeForm((prev) => ({ ...prev, studentId: st.id }));
                setIsGradeModalOpen(true);
              },
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedStudentIds.has(st.id) ? (isAr ? 'إلغاء التثبيت' : 'Détacher') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => toggleStudentPin(st.id),
      },
    ],
    [isAr, isEn, t, pinnedStudentIds, toggleStudentPin, isReadOnlyAuditor]
  );

  const studentColumns: ColumnDefinition<EduStudent>[] = useMemo(
    () => [
      {
        key: 'student',
        header: t('edu_col_student'),
        width: '2.3*',
        minWidth: '185px',
        sortable: true,
        renderCell: (st) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="ctl-sm"
              data-sq-border="solid"
              className="w-8 h-8 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0 [--sq-stroke:rgba(212,82,47,0.22)] dark:[--sq-stroke:rgba(255,143,99,0.22)]"
            >
              {st.fullName.charAt(0)}
            </div>
            <div>
              <div className="font-semibold text-[var(--ink)]">{st.fullName}</div>
              <div className="t-cap text-[var(--muted)]">
                {st.phone || st.email || 'No contact'}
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
        renderCell: (st) => {
          const b = resolveRecordBranch(st, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'schoolGrade',
        header: 'Grade & NFC',
        width: '1.3*',
        minWidth: '120px',
        sortable: true,
        renderCell: (st) => (
          <div className="space-y-0.5">
            <span className="font-medium text-[var(--ink)]">{st.schoolGrade || 'Standard'}</span>
            {st.nfcBadgeCode && (
              <span className="block t-cap text-[var(--muted)] tabular-nums">
                {st.nfcBadgeCode}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'attendanceRate',
        header: t('edu_col_attendance'),
        width: '1.6*',
        minWidth: '140px',
        sortable: true,
        renderCell: (st) => {
          const studentRecords = cohortAttendance.filter((a) => a.studentId === st.id);
          const presents = studentRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length;
          const total = studentRecords.length;
          const rate = total > 0 ? Math.round((presents / total) * 100) : st.attendanceRatePercent ?? 95;
          return (
            <div className="flex items-center gap-2">
              <div className="w-20 h-2 rounded-full bg-[var(--chip)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    rate >= minAttendancePercent ? 'bg-emerald-500' : rate >= warnAttendancePercent ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${rate}%` }}
                />
              </div>
              <span className="font-semibold text-[var(--ink)] tabular-nums t-small">{rate}%</span>
            </div>
          );
        },
      },
      {
        key: 'recentHistory',
        header: 'Recent Sessions',
        width: '1.8*',
        minWidth: '150px',
        renderCell: (st) => {
          const studentRecords = cohortAttendance.filter((a) => a.studentId === st.id);
          return (
            <div className="flex items-center gap-2 flex-wrap">
              {studentRecords.slice(0, 4).map((rec) => (
                <span
                  key={rec.id}
                  className={`px-2 py-1 rounded-full t-small font-semibold ${
                    rec.status === 'Present'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : rec.status === 'Late'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {rec.status === 'Present'
                    ? t('edu_roll_call_present')
                    : rec.status === 'Late'
                    ? t('edu_roll_call_late')
                    : rec.status === 'Absent'
                    ? t('edu_roll_call_absent')
                    : t('edu_roll_call_excused')}
                </span>
              ))}
              {studentRecords.length === 0 && (
                <span className="text-[var(--muted)] italic t-cap">{t('edu_no_sessions')}</span>
              )}
            </div>
          );
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              key: 'actions',
              header: t('edu_col_actions'),
              width: '1.1*',
              minWidth: '100px',
              renderCell: () => (
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsRollCallOpen(true);
                  }}
                  className="px-2.5 py-2 bg-[var(--chip)] hover:bg-[var(--pri)] hover:text-[var(--on-pri)] text-[var(--ink)] t-small font-semibold transition-colors cursor-pointer"
                >
                  {t('edu_btn_roll_call')}
                </button>
              ),
            },
          ]
        : []),
    ],
    [t, cohortAttendance, isAr, isEn, branchesById, currentBranch, language, isReadOnlyAuditor, minAttendancePercent, warnAttendancePercent]
  );

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (cohortStudents || []).length > 0 || (eduCohorts || []).length > 0,
  });

  if (showSkeleton && ((cohortStudents || []).length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '200px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '2*', minWidth: '160px' },
          { width: '1.2*', minWidth: '100px' },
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
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Award size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={t('edu_attendance_title')}
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : activeTab === 'attendance'
              ? {
                  label: t('edu_btn_roll_call'),
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setIsRollCallOpen(true),
                  dataAction: 'edu-rollcall',
                }
              : {
                  label: t('edu_btn_record_grade'),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    setGradeForm((prev) => ({
                      ...prev,
                      studentId: cohortStudents[0]?.id || '',
                    }));
                    setIsGradeModalOpen(true);
                  },
                  dataAction: 'edu-grade',
                }
          }
        />
      ) : !isReadOnlyAuditor ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            tone="accent"
            size={36}
            onClick={() => {
              if (activeTab === 'attendance') {
                setIsRollCallOpen(true);
              } else {
                setGradeForm((prev) => ({
                  ...prev,
                  studentId: cohortStudents[0]?.id || '',
                }));
                setIsGradeModalOpen(true);
              }
            }}
            data-guide-action={activeTab === 'attendance' ? 'edu-rollcall' : 'edu-grade'}
          >
            {activeTab === 'attendance' ? (
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
            ) : (
              <Plus size={16} strokeWidth={2} aria-hidden="true" className="mr-1.5" />
            )}
            {activeTab === 'attendance' ? t('edu_btn_roll_call') : t('edu_btn_record_grade')}
          </Button>
        </div>
      ) : null}

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as ModeKey)}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label="Attendance or Gradebook Mode"
        options={[
          { value: 'attendance', label: t('edu_tab_rollcall') },
          { value: 'gradebook', label: t('edu_tab_gradebook'), count: cohortGrades.length },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
          />
        }
      >
        <div className="space-y-6">
          {displayTab === 'attendance' ? (
            <ScreenKpiBanner
              heading={isAr ? 'مؤشرات الحضور والانضباط الأكاديمي' : isEn ? 'Attendance Overview' : 'Assiduité & Santé Pédagogique'}
              language={language}
              primaryCard={{
                label: t('edu_kpi_cohort_att_rate'),
                count: cohortAttRate,
                formatValue: (v) => `${v}%`,
                badgeText: t('edu_verified_rate'),
                tone: 'emerald',
              }}
              secondaryCard={{
                label: t('edu_kpi_active_roster'),
                count: cohortStudents.length,
                badgeText: activeCohort?.scheduleSummary || 'Regular session',
                tone: 'terracotta',
              }}
              darkCard={{
                label: t('edu_kpi_sessions_logged', language, isAr ? 'سجلات الحضور' : isEn ? 'Attendance Records' : 'Relevés de Présence'),
                valueCount: cohortAttendance.length,
                badgeCount: cohortSessions.length,
                badgeSuffix: isAr ? ' حصص' : isEn ? ' sessions' : ' séances',
                caption: activeCohort?.scheduleSummary || (isAr ? 'متابعة الانضباط اليومي' : isEn ? 'Daily attendance tracking' : 'Suivi assiduité'),
              }}
            />
          ) : (
            <ScreenKpiBanner
              heading={isAr ? 'مؤشرات التقييم والنتائج' : isEn ? 'Gradebook & Academic Results' : 'Évaluations & Résultats Académiques'}
              language={language}
              primaryCard={{
                label: t('edu_kpi_academic_perf'),
                count: avgGrade,
                formatValue: (v) => `${v}/${activeScale}`,
                badgeText: `/${activeScale}`,
                tone: 'emerald',
              }}
              secondaryCard={{
                label: isAr ? 'التقييمات المسجلة' : isEn ? 'Recorded Assessments' : 'Notes Saisies',
                count: cohortGrades.length,
                badgeText: `${assessmentTitles.length} ${isAr ? 'اختبارات' : isEn ? 'exams' : 'épreuves'}`,
                tone: 'terracotta',
              }}
              darkCard={{
                label: t('edu_kpi_active_roster'),
                valueCount: cohortStudents.length,
                badgeCount: cohortGrades.length,
                badgeSuffix: isAr ? ' تقييم' : ' notes',
                caption: isAr ? `المعدل العام (سلم /${activeScale})` : `Moyenne pondérée (/${activeScale})`,
              }}
            />
          )}

          {!isReadOnlyAuditor && selectedStudentIds.size > 0 && displayTab === 'attendance' && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="p-3 px-4 bg-[var(--atr-hl)] [--sq-stroke:var(--pri)] flex items-center justify-between gap-3 flex-wrap animate-in slide-in-from-top-2 duration-150"
            >
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold flex items-center justify-center">
                  {selectedStudentIds.size}
                </span>
                <span className="t-small font-semibold text-[var(--ink)]">
                  {selectedStudentIds.size} {selectedStudentIds.size === 1 ? 'student' : 'students'} selected
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={() => handleBatchMarkStatus('Present')}
                  className="px-3 py-2 bg-emerald-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
                  <span>Mark Present</span>
                </button>
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={() => handleBatchMarkStatus('Late')}
                  className="px-3 py-2 bg-amber-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-amber-700 transition-colors cursor-pointer"
                >
                  <Clock size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Mark Late</span>
                </button>
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={() => handleBatchMarkStatus('Absent')}
                  className="px-3 py-2 bg-rose-600 text-white t-small font-semibold flex items-center gap-2 hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Mark Absent</span>
                </button>
                <button
                  type="button"
                  data-sq="ctl-sm"
                  data-sq-border="solid"
                  onClick={() => setSelectedStudentIds(new Set<string>())}
                  className="px-3 py-2 bg-[var(--chip)] text-[var(--ink)] t-small font-semibold hover:bg-[var(--hover)] transition-colors cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
            </div>
          )}

          <ScreenPod>
            <ScreenCollectionToolbar
              title={displayTab === 'attendance' ? t('edu_tab_rollcall') : t('edu_tab_gradebook')}
              liveRegionText={`${sortedStudents.length} ${isAr ? 'طالب' : 'apprenants'}`}
              language={language}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder={t('edu_search_in_cohort')}
              statusOptions={
                displayTab === 'gradebook'
                  ? [
                      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                      { value: 'ok', label: isAr ? 'ناجح' : isEn ? 'Passing' : 'Admis' },
                      { value: 'watch', label: isAr ? 'استدراك' : isEn ? 'Below Pass' : 'Rattrapage' },
                      { value: 'risk', label: isAr ? 'بدون علامة' : isEn ? 'Ungraded' : 'Non notés' },
                    ]
                  : [
                      { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                      { value: 'ok', label: isAr ? 'منضبط' : isEn ? 'On Track' : 'Assidus' },
                      { value: 'watch', label: isAr ? 'للمتابعة' : isEn ? 'Watch' : 'À suivre' },
                      { value: 'risk', label: isAr ? 'تحت العتبة' : isEn ? 'At Risk' : 'À risque' },
                    ]
              }
              statusValue={statusFilter}
              onStatusChange={(v) => setStatusFilter(v as 'all' | 'ok' | 'watch' | 'risk')}
              hasActiveAdvancedFilters={activeFiltersCount > 0}
              activeFiltersCount={activeFiltersCount}
              isFilterModalOpen={isFilterModalOpen}
              filterButtonRef={filterButtonRef}
              onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
              viewMode={viewMode}
              showViewToggle
              onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
              onViewTransitionSettle={viewTransition.notifySettled}
              onExport={handleExportCSV}
              activeChips={activeChips}
              onResetAllFilters={() => {
                setBranchFilter('All');
                setSelectedCohortId('all');
                setGradeLevelFilter('All');
                setStatusFilter('all');
                setSearchQuery('');
              }}
            />

            <TabTransitionPanel
              isSwitching={viewTransition.isSwitching}
              revealKey={viewTransition.revealKey}
              skeleton={
                <VerticalTabSkeleton
                  preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                />
              }
            >
        {displayTab === 'attendance' ? (
          <UniversalDataCollection<EduStudent>
            hideToolbar
            items={sortedStudents}
            columns={studentColumns}
            keyExtractor={(st) => st.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            openItemId={activeStudent?.id ?? null}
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
            selectedIds={isReadOnlyAuditor ? undefined : selectedStudentIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedStudentIds}
            onItemClick={(st, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedStudent(st);
              setInspectorTab('overview');
            }}
            onViewDetails={(st, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedStudent(st);
              setInspectorTab('overview');
            }}
            getRowMeta={getStudentRowMeta}
            getFanActions={getStudentFanActions}
            getDetailActions={getStudentDetailActions}
            emptyTitle="No learners in cohort"
            emptyDescription="No student records match the search criteria for this cohort"
            primaryActionLabel={isReadOnlyAuditor ? undefined : t('edu_btn_roll_call')}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsRollCallOpen(true)}
          />
        ) : (
          <UniversalDataCollection<EduStudent>
            hideToolbar
            items={sortedStudents}
            keyExtractor={(st) => st.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            openItemId={activeStudent?.id ?? null}
            pinnedIds={pinnedStudentIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              toggleStudentPin(id);
            }}
            selectedIds={isReadOnlyAuditor ? undefined : selectedStudentIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedStudentIds}
            onItemClick={(st, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedStudent(st);
              setInspectorTab('grades');
            }}
            onViewDetails={(st, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedStudent(st);
              setInspectorTab('grades');
            }}
            columns={[
              {
                key: 'student',
                header: t('edu_col_student'),
                width: '2.2*',
                minWidth: '175px',
                sortable: true,
                renderCell: (st) => (
                  <div>
                    <div className="font-semibold t-small text-[var(--ink)]">{st.fullName}</div>
                    <div className="t-cap text-[var(--muted)]">
                      {st.schoolGrade || 'Standard'}
                    </div>
                  </div>
                ),
              },
              ...assessmentTitles.map((title) => ({
                key: `grade_${title}`,
                header: title,
                width: '1.2*',
                renderCell: (st: EduStudent) => {
                  const grade = cohortGrades.find(
                    (g) => g.studentId === st.id && g.assessmentTitle === title
                  );
                  return grade ? (
                    <span className="font-semibold t-small tabular-nums text-[var(--ink)]">
                      {grade.score} / {grade.maxScore}
                    </span>
                  ) : (
                    <span className="t-cap text-[var(--muted)]">—</span>
                  );
                },
              })),
              {
                key: 'avgScore',
                header: `${t('edu_avg_weighted')} (/${activeScale})`,
                width: '1.2*',
                renderCell: (st) => {
                  const stGrades = cohortGrades.filter((g) => g.studentId === st.id);
                  const avgOnScale = computeWeightedAverageOnScale(stGrades, activeScale);
                  const avgPct = activeScale > 0 ? Math.round((avgOnScale / activeScale) * 100) : 0;
                  return stGrades.length > 0 ? (
                    <span
                      className={`font-semibold tabular-nums t-small ${
                        avgPct >= 80
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : avgPct >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {avgOnScale} / {activeScale}
                    </span>
                  ) : (
                    <span className="text-[var(--muted)] italic t-cap">—</span>
                  );
                },
              },
              {
                key: 'actions',
                header: t('edu_col_actions'),
                width: '1.5*',
                renderCell: (st) => (
                  <div className="flex items-center gap-1.5">
                    {!isReadOnlyAuditor && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setGradeForm((prev) => ({
                            ...prev,
                            studentId: st.id,
                          }));
                          setIsGradeModalOpen(true);
                        }}
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        className="px-2.5 py-2 bg-[var(--chip)] hover:bg-[var(--pri)] hover:text-[var(--on-pri)] text-[var(--ink)] t-small font-semibold transition-colors cursor-pointer"
                      >
                        {t('edu_btn_record_grade')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openReportCardPrint(st);
                      }}
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      className="px-2.5 py-2 bg-[var(--card)] text-[var(--ink)] t-small font-semibold transition-colors cursor-pointer"
                    >
                      {t('edu_btn_report_card')}
                    </button>
                  </div>
                ),
              },
            ]}
            getRowMeta={(st): KineticRowMeta => {
              const stGrades = cohortGrades.filter((g) => g.studentId === st.id);
              const avgOnScale = computeWeightedAverageOnScale(stGrades, activeScale);
              const avgScore = activeScale > 0 ? Math.round((avgOnScale / activeScale) * 100) : 0;
              const summaryScores = stGrades
                .slice(0, 3)
                .map((g) => `${g.assessmentTitle}: ${g.score}/${g.maxScore}`)
                .join(' · ');
              return {
                avatarText: st.fullName.slice(0, 2).toUpperCase(),
                subline: st.schoolGrade || 'Standard',
                categoryLabel: `${stGrades.length} ${isAr ? 'تقييمات' : 'notes'}`,
                statusVariant: stGrades.length === 0 ? 'warning' : avgScore >= 80 ? 'active' : avgScore >= passingGradeOutOf20 * 5 ? 'warning' : 'blocked',
                statusLabel: stGrades.length > 0 ? `${avgOnScale}/${activeScale}` : '—',
                metricPrimary: stGrades.length > 0 ? `${avgOnScale}/${activeScale}` : '—',
                metricSecondary: `${stGrades.length} évaluations`,
                isPinned: pinnedStudentIds.has(st.id),
                detailCol1: {
                  heading: t('edu_col_student'),
                  primaryText: st.fullName,
                  secondaryText: st.schoolGrade || 'Standard',
                },
                detailCol2: {
                  heading: t('edu_tab_gradebook'),
                  primaryText: summaryScores || 'Aucune note enregistrée',
                },
                detailCol3: {
                  heading: t('edu_avg_weighted'),
                  primaryText: stGrades.length > 0 ? `${avgOnScale}/${activeScale}` : '—',
                  secondaryText: localizeStatus(st.status, language),
                },
              };
            }}
            getFanActions={getStudentFanActions}
            getDetailActions={getStudentDetailActions}
            emptyTitle="No learners in cohort"
            emptyDescription="No student records match the search criteria for this cohort"
            primaryActionLabel={isReadOnlyAuditor ? undefined : t('edu_btn_record_grade')}
            onAddFirstItem={
              isReadOnlyAuditor
                ? undefined
                : () => {
                    setGradeForm((prev) => ({
                      ...prev,
                      studentId: cohortStudents[0]?.id || '',
                    }));
                    setIsGradeModalOpen(true);
                  }
            }
          />
        )}
        </TabTransitionPanel>
          </ScreenPod>
        </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedStudents.length}
        entityPluralLabel={isAr ? 'طالب' : isEn ? 'learners' : 'apprenants'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setSelectedCohortId('all');
          setGradeLevelFilter('All');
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
        subtitle={activeStudent?.phone || activeStudent?.email || ''}
        categoryLabel={activeStudent?.schoolGrade || 'Standard'}
        avatarText={(activeStudent?.fullName || 'ST').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeStudent ? resolveRecordBranch(activeStudent, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={activeStudent ? localizeStatus(activeStudent.status, language) : undefined}
        statusClassName={
          activeStudent?.status === 'Active'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Summary' : 'Synthèse' },
          { id: 'attendance', label: t('edu_tab_rollcall') },
          { id: 'grades', label: t('edu_tab_gradebook') },
        ]}
        activeTab={inspectorTab}
        onTabChange={(id) => setInspectorTab(id as 'overview' | 'attendance' | 'grades')}
        onSelectItem={(s) => {
          setSelectedStudent(s);
          setInspectorTab('overview');
        }}
        onClose={() => setSelectedStudent(null)}
        renderBody={(st, tab) => {
          const stAtt = cohortAttendance.filter((a) => a.studentId === st.id);
          const stGrades = cohortGrades.filter((g) => g.studentId === st.id);
          const presents = stAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
          const rate = stAtt.length > 0 ? Math.round((presents / stAtt.length) * 100) : st.attendanceRatePercent ?? 95;

          if (tab === 'attendance') {
            return (
              <InspectorSection index={0} title={t('edu_tab_rollcall')}>
                <InspectorCard>
                  {stAtt.length === 0 ? (
                    <InspectorListItem title={t('edu_no_sessions')} isLast />
                  ) : (
                    stAtt.slice(0, 8).map((a, idx) => (
                      <InspectorListItem
                        key={a.id}
                        title={a.recordedAt ? a.recordedAt.split('T')[0] : 'Session'}
                        subtitle={a.minutesLate ? `+${a.minutesLate}m` : undefined}
                        badge={{
                          label: a.status,
                          tone: a.status === 'Present' ? 'ok' : a.status === 'Late' ? 'warn' : 'danger',
                        }}
                        isLast={idx === Math.min(7, stAtt.length - 1)}
                      />
                    ))
                  )}
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (tab === 'grades') {
            return (
              <>
                <InspectorSection index={0} title={t('edu_tab_gradebook')}>
                  {stGrades.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`att-grades-empty-${st.id}`}>
                      <EmptyState
                        variant="compact"
                        tone="neutral"
                        icon={<Award size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد علامات مسجلة' : isEn ? 'No grades recorded' : 'Aucune note enregistrée'}
                        description={
                          isAr
                            ? 'لم يتم إدخال تقييمات لهذا الطالب بعد.'
                            : isEn
                            ? 'No assessments have been recorded for this student yet.'
                            : 'Aucune évaluation saisie pour cet étudiant.'
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {stGrades.map((g, idx) => (
                        <InspectorListItem
                          key={g.id}
                          title={g.assessmentTitle}
                          subtitle={g.teacherRemarks}
                          metaRight={`${g.score} / ${g.maxScore}`}
                          isLast={idx === stGrades.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={t('edu_btn_record_grade')}
                      icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => {
                        setGradeForm((prev) => ({ ...prev, studentId: st.id }));
                        setIsGradeModalOpen(true);
                      }}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          return (
            <>
              {!isReadOnlyAuditor && (
                <InspectorSection index={0}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'rollcall',
                        label: t('edu_btn_roll_call'),
                        icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => setIsRollCallOpen(true),
                      },
                      {
                        id: 'grade',
                        label: t('edu_btn_record_grade'),
                        icon: <Award size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          setGradeForm((prev) => ({ ...prev, studentId: st.id }));
                          setIsGradeModalOpen(true);
                        },
                      },
                    ]}
                  />
                </InspectorSection>
              )}
              <InspectorSection index={1}>
                <InspectorBigStat
                  value={`${rate}%`}
                  tone={rate >= minAttendancePercent ? 'ok' : rate >= warnAttendancePercent ? 'default' : 'danger'}
                  caption={t('edu_col_attendance')}
                />
              </InspectorSection>
              <InspectorSection index={2} title={t('edu_col_student')}>
                <InspectorCard>
                  <InspectorKeyValue label={t('edu_col_attendance')} value={`${rate}%`} tone={rate >= minAttendancePercent ? 'ok' : 'danger'} />
                  <InspectorProgressBar percent={rate} tone={rate >= minAttendancePercent ? 'ok' : rate >= warnAttendancePercent ? 'warn' : 'danger'} animateKey={st.id} />
                  <InspectorKeyValue label="Grade / Level" value={st.schoolGrade || 'Standard'} mono={false} />
                  <InspectorKeyValue label="NFC" value={st.nfcBadgeCode || '—'} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isGradeModalOpen && !isReadOnlyAuditor}
        onClose={() => setIsGradeModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] flex flex-col overflow-hidden"
        >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                {t('edu_grade_modal_title')}
              </h2>
              <button
                type="button"
                onClick={() => setIsGradeModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <form
              id="edu-grade-form"
              onSubmit={handleRecordGrade}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <LabelSelect
                field="Student"
                label={t('edu_grade_student')}
                value={gradeForm.studentId}
                onChange={(val) => setGradeForm({ ...gradeForm, studentId: val })}
                options={cohortStudents.map((s) => ({ value: s.id, label: s.fullName }))}
                width="100%"
                height={40}
                corner={12}
              />

              <div>
                <LabelInput
                  field="AssessmentTitle"
                  label={t('edu_grade_assessment')}
                  required
                  value={gradeForm.assessmentTitle}
                  onChange={(val) => setGradeForm({ ...gradeForm, assessmentTitle: val })}
                  placeholder="e.g. Midterm Exam, Project 1, Final Defense"
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <LabelInput
                    field="Score"
                    label={t('edu_grade_score')}
                    type="number"
                    required
                    value={gradeForm.score}
                    onChange={(val) => setGradeForm({ ...gradeForm, score: Number(val) || 0 })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div>
                  <LabelInput
                    field="MaxScore"
                    label={t('edu_grade_max')}
                    type="number"
                    required
                    value={gradeForm.maxScore}
                    onChange={(val) => setGradeForm({ ...gradeForm, maxScore: Number(val) || 100 })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              </div>

              <LabelTextarea
                field="TeacherRemarks"
                label={t('edu_grade_remarks')}
                rows={2}
                value={gradeForm.teacherRemarks}
                onChange={(val) => setGradeForm({ ...gradeForm, teacherRemarks: val })}
                width="100%"
                corner={12}
              />
            </form>

            <div className="shrink-0 flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button tone="soft" size={40} type="button" onClick={() => setIsGradeModalOpen(false)}>
                {t('common_cancel')}
              </Button>
              <Button tone="accent" size={40} type="submit" form="edu-grade-form">
                {t('edu_grade_save')}
              </Button>
            </div>
        </div>
      </KineticModalShell>

      <RollCallModal
        isOpen={isRollCallOpen && !isReadOnlyAuditor}
        cohortId={selectedCohortId === 'all' ? eduCohorts[0]?.id : selectedCohortId}
        onClose={() => setIsRollCallOpen(false)}
      />

      <PrintSheetModal
        isOpen={Boolean(reportCardPages)}
        onClose={() => setReportCardPages(null)}
        language={language}
        format="a4"
        title={t('edu_btn_report_card')}
        pages={reportCardPages || []}
      />
    </div>
  );
};
