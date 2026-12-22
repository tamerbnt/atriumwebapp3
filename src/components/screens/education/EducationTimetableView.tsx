import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  User,
  Plus,
  CheckCircle2,
  AlertTriangle,
  X,
  Eye,
  Printer,
  Trash2,
  ClipboardList,
  Car,
  Bus,
  Utensils,
  ChevronDown,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentEduSessionsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduClassroomsFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentEduEnrollmentsFromState,
  selectCurrentEduDrivingLogsFromState,
  selectCurrentEduK12ServicesFromState,
  selectCurrentStaffFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
import { runUndoBatch } from '../../../services/undoEngine';
import { EduDrivingLogKind, EduSession } from '../../../types';
import {
  computeSessionDurationHours,
  detectDrivingVehicleOrInstructorConflict,
  detectEduSessionConflicts,
  summarizeDrivingStudentProgress,
  summarizeK12Services,
} from '../../../utils/educationDepth';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { RollCallModal } from './RollCallModal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button } from '@/atrium/core';
import { useTranslation } from '../../../utils/useTranslation';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCalendarTimeline } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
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
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { EducationAttendanceView } from './EducationAttendanceView';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';

export interface EducationTimetableViewProps {
  initialTab?: 'timetable' | 'driving' | 'k12' | 'attendance';
}

export const EducationTimetableView: React.FC<EducationTimetableViewProps> = ({ initialTab }) => {
  const { t, isRtl, language } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();

  const { eduSessions, eduCohorts, eduClassrooms, eduStudents, eduEnrollments, eduDrivingLogs, eduK12Services, staff, currentBranch, currentBusinessConfig, currentUser, activeEducationRole, branches, isSyncing, networkMode, isSyncTimeout, lastSyncedAt } = useAtriumSelector(
    (s) => ({
      eduSessions: selectCurrentEduSessionsFromState(s),
      eduCohorts: selectCurrentEduCohortsFromState(s),
      eduClassrooms: selectCurrentEduClassroomsFromState(s),
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduEnrollments: selectCurrentEduEnrollmentsFromState(s),
      eduDrivingLogs: selectCurrentEduDrivingLogsFromState(s),
      eduK12Services: selectCurrentEduK12ServicesFromState(s),
      staff: selectCurrentStaffFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      activeEducationRole: s.activeEducationRole,
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      isSyncTimeout: s.isSyncTimeout || false,
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const effectiveEduRole = activeEducationRole || currentUser?.role || 'owner';
  const isInstructor = effectiveEduRole === 'instructor';
  const canManageSchedule = !isReadOnlyAuditor && !isInstructor;
  const canTakeRollCall = !isReadOnlyAuditor;
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('education_cohort', effectiveEduRole, currentBusinessConfig),
    [effectiveEduRole, currentBusinessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    currentBusinessConfig?.tradePresetId ||
      (Array.isArray(currentBusinessConfig?.enabledModules) && currentBusinessConfig.enabledModules.length > 0)
  );
  const isDrivingEnabled =
    !isInstructor &&
    (categoryCaps.isModuleEnabled('driving_hours_log') || !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('driving_hours_log');
  const isK12Enabled =
    !isInstructor &&
    (categoryCaps.isModuleEnabled('k12_canteen_transport') || !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('k12_canteen_transport');
  const {
    addEduSession,
    deleteEduSession,
    recordEduVacataireLog,
    addEduDrivingLog,
    updateEduDrivingLog,
    upsertEduK12Service,
    toggleK12ServiceCheckIn,
    retryCloudSync,
  } = useAtriumActions();

  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('all');
  const [cohortFilter, setCohortFilter] = useState<string>('all');
  const [instructorFilter, setInstructorFilter] = useState<string>('all');
  const [sessionStatusFilter, setSessionStatusFilter] = useState<'all' | 'planned' | 'conflict' | 'vacataire'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isAddSessionModalOpen, setIsAddSessionModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<EduSession | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'seance' | 'salle' | 'emargement'>('seance');

  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedSessionIds, setPinnedSessionIds] = useState<Set<string>>(() => new Set<string>());
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('calendar');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('schedule');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isRollCallOpen, setIsRollCallOpen] = useState(false);
  const [rollCallSession, setRollCallSession] = useState<EduSession | null>(null);
  const [attendancePrintState, setAttendancePrintState] = useState<{
    pages: PrintSheetPage[];
    warning?: string;
  } | null>(null);

  const openAttendanceSheetPrint = useCallback(
    (sessionsToPrint: EduSession[], warning?: string) => {
      const studentsById = new Map(eduStudents.map((st) => [st.id, st]));
      const cohortsById = new Map(eduCohorts.map((c) => [c.id, c]));
      const pages: PrintSheetPage[] = sessionsToPrint.map((s) => {
        const cohort = cohortsById.get(s.cohortId);
        const roster = eduEnrollments
          .filter((enr) => enr.cohortId === s.cohortId && enr.status !== 'Dropped')
          .map((enr, idx) => {
            const stu = studentsById.get(enr.studentId);
            return [
              String(idx + 1),
              stu ? stu.fullName : enr.studentName || enr.studentId,
              stu?.phone || '—',
              enr.status,
              '☐ P   ☐ A   ☐ R',
              '',
            ];
          });
        return {
          id: s.id,
          title: isAr ? `ورقة الحضور — ${s.cohortName || cohort?.name || 'الفوج'}` : isEn ? `Attendance Sheet — ${s.cohortName || cohort?.name || 'Cohort'}` : `Feuille d'émargement — ${s.cohortName || cohort?.name || 'Cohorte'}`,
          subtitle: `${s.date} · ${s.startTime} - ${s.endTime} · ${s.classroomName || 'Salle'}`,
          badgeText: `${roster.length} ${isAr ? 'طالب' : isEn ? 'students' : 'apprenants'}`,
          qrValue: buildVerificationUrl(`ATRIUM:EMARG:${s.id}:${s.date}`),
          verifyUrl: buildVerificationUrl(`ATRIUM:EMARG:${s.id}:${s.date}`),
          barcodeValue: `EMARG-${s.id.slice(0, 10).toUpperCase()}`,
          barcodeFormat: 'code128',
          sections: [
            {
              rows: [
                { label: isAr ? 'الأستاذ / المدرب' : isEn ? 'Instructor' : 'Formateur', value: s.instructorName || '—' },
                { label: isAr ? 'القاعة' : isEn ? 'Classroom' : 'Salle', value: s.classroomName || '—' },
                { label: isAr ? 'الموضوع' : isEn ? 'Topic' : 'Module / Thème', value: s.topic || '—' },
              ],
            },
          ],
          tableHeaders: [
            '#',
            isAr ? 'الاسم الكامل' : isEn ? 'Student' : 'Apprenant',
            isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone',
            isAr ? 'الحالة' : isEn ? 'Status' : 'Statut',
            isAr ? 'الحضور' : isEn ? 'Mark' : 'Présence',
            isAr ? 'التوقيع' : isEn ? 'Signature' : 'Signature',
          ],
          tableRows: roster.length > 0 ? roster : [['1', isAr ? 'لا يوجد طلاب مسجلون' : isEn ? 'No enrolled students' : 'Aucun apprenant inscrit', '—', '—', '—', '—']],
          signatureLeft: isAr ? 'توقيع الأستاذ' : isEn ? 'Instructor Signature' : 'Signature Formateur',
          signatureRight: isAr ? 'توقيع الإدارة' : isEn ? 'Administration Stamp' : 'Visa Administration',
        };
      });
      setAttendancePrintState({ pages, warning });
    },
    [eduStudents, eduCohorts, eduEnrollments, isAr, isEn]
  );

  const [formData, setFormData] = useState({
    cohortId: eduCohorts[0]?.id || '',
    classroomId: eduClassrooms[0]?.id || '',
    instructorId: staff[0]?.id || '',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '11:00',
    topic: '',
    vehicleId: '',
    vehicleLabel: '',
    isVacataire: false,
    hourlyRateDzd: '',
  });
  const [sessionFormError, setSessionFormError] = useState<string | null>(null);
  const [showSessionExtras, setShowSessionExtras] = useState(false);
  const [drivingFormError, setDrivingFormError] = useState<string | null>(null);
  const [k12FormError, setK12FormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAddSessionModalOpen) return;
    setShowSessionExtras(
      Boolean(formData.vehicleId.trim() || formData.vehicleLabel.trim() || formData.isVacataire || formData.topic.trim())
    );
  }, [isAddSessionModalOpen]);

  const [activeMode, setActiveMode] = useState<'timetable' | 'driving' | 'k12' | 'attendance'>(
    () => initialTab || 'timetable'
  );
  useEffect(() => {
    if (initialTab) setActiveMode(initialTab);
  }, [initialTab]);
  useEffect(() => {
    if ((activeMode === 'driving' && !isDrivingEnabled) || (activeMode === 'k12' && !isK12Enabled)) {
      setActiveMode('timetable');
    }
  }, [activeMode, isDrivingEnabled, isK12Enabled]);
  useGuideEnsureTab(['scheduler'], ['timetable', 'driving', 'k12', 'attendance'], setActiveMode);
  const modeTransition = useTabTransition(activeMode, { kind: 'bead' });
  const displayMode = modeTransition.settledTab;
  const [drivingForm, setDrivingForm] = useState<{
    studentId: string;
    instructorId: string;
    logKind: EduDrivingLogKind;
    scheduledDate: string;
    startTime: string;
    endTime: string;
    vehicleLabel: string;
    vehiclePlate: string;
    hoursLogged: string;
    examResult: 'pending' | 'passed' | 'failed' | 'absent';
  }>({
    studentId: eduStudents[0]?.id || '',
    instructorId: staff[0]?.id || '',
    logKind: 'driving_hours',
    scheduledDate: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    endTime: '12:00',
    vehicleLabel: '',
    vehiclePlate: '',
    hoursLogged: '',
    examResult: 'pending',
  });

  const [k12Form, setK12Form] = useState<{
    studentId: string;
    serviceType: 'canteen' | 'transport';
    planName: string;
    routeOrDiet: string;
    pickupStop: string;
    monthlyFeeDzd: string;
  }>({
    studentId: eduStudents[0]?.id || '',
    serviceType: 'transport',
    planName: '',
    routeOrDiet: '',
    pickupStop: '',
    monthlyFeeDzd: '',
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    eduSessions.forEach((s) => {
      const b = resolveRecordBranch(s, branchesById, currentBranch, language).name;
      map.set(b, (map.get(b) || 0) + 1);
    });
    return map;
  }, [eduSessions, branchesById, currentBranch, language]);

  const allConflicts = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < eduSessions.length; i++) {
      for (let j = i + 1; j < eduSessions.length; j++) {
        const a = eduSessions[i];
        const b = eduSessions[j];
        if (a.date === b.date && a.startTime < b.endTime && b.startTime < a.endTime) {
          if (
            (a.classroomId && a.classroomId === b.classroomId) ||
            (a.instructorId && a.instructorId === b.instructorId)
          ) {
            set.add(a.id);
            set.add(b.id);
          }
        }
      }
    }
    return set;
  }, [eduSessions]);

  const filteredSessions = useMemo(() => {
    return eduSessions.filter((s) => {
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(s, branchesById, currentBranch, language).name;
        if (b !== branchFilter) return false;
      }
      if (selectedClassroomId !== 'all' && s.classroomId !== selectedClassroomId) return false;
      if (cohortFilter !== 'all' && s.cohortId !== cohortFilter) return false;
      if (instructorFilter !== 'all' && (s.instructorId || s.instructorName || '') !== instructorFilter) return false;
      if (sessionStatusFilter === 'conflict' && !allConflicts.has(s.id)) return false;
      if (sessionStatusFilter === 'planned' && allConflicts.has(s.id)) return false;
      if (sessionStatusFilter === 'vacataire' && !s.isVacataire) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          (s.topic || '').toLowerCase().includes(q) ||
          (s.instructorName || '').toLowerCase().includes(q) ||
          (s.cohortName || '').toLowerCase().includes(q) ||
          (s.classroomName || '').toLowerCase().includes(q) ||
          s.date.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [eduSessions, branchFilter, selectedClassroomId, cohortFilter, instructorFilter, sessionStatusFilter, allConflicts, searchQuery, branchesById, currentBranch, language]);

  const sortedSessions = useMemo(() => {
    return [...filteredSessions].sort((a, b) => {
      const aPinned = pinnedSessionIds.has(a.id);
      const bPinned = pinnedSessionIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'cohort') {
        cmp = (a.cohortName || '').localeCompare(b.cohortName || '');
      } else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredSessions, pinnedSessionIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const conflicts = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < filteredSessions.length; i++) {
      for (let j = i + 1; j < filteredSessions.length; j++) {
        const a = filteredSessions[i];
        const b = filteredSessions[j];
        if (a.date === b.date && a.startTime < b.endTime && b.startTime < a.endTime) {
          if (
            (a.classroomId && a.classroomId === b.classroomId) ||
            (a.instructorId && a.instructorId === b.instructorId)
          ) {
            set.add(a.id);
            set.add(b.id);
          }
        }
      }
    }
    return set;
  }, [filteredSessions]);

  const activeSession = useMemo(() => {
    if (!selectedSession) return null;
    return eduSessions.find((s) => s.id === selectedSession.id) || selectedSession;
  }, [selectedSession, eduSessions]);

  const sessionConflictPreview = useMemo(() => {
    const cohort = eduCohorts.find((c) => c.id === formData.cohortId) || eduCohorts[0];
    const instructorId = formData.instructorId || cohort?.instructorId || '';
    return detectEduSessionConflicts(
      {
        date: formData.date,
        startTime: formData.startTime,
        endTime: formData.endTime,
        classroomId: formData.classroomId || undefined,
        instructorId,
        vehicleId: formData.vehicleId.trim() || undefined,
        status: 'Scheduled',
      },
      eduSessions
    );
  }, [formData, eduCohorts, eduSessions]);

  const drivingConflictPreview = useMemo(() => {
    const instructorId = drivingForm.instructorId || staff[0]?.id || '';
    const vehicleId = drivingForm.vehiclePlate.trim() || drivingForm.vehicleLabel.trim() || undefined;
    return detectDrivingVehicleOrInstructorConflict(
      {
        scheduledDate: drivingForm.scheduledDate,
        startTime: drivingForm.startTime,
        endTime: drivingForm.endTime,
        instructorId,
        vehicleId,
      },
      eduDrivingLogs
    );
  }, [drivingForm, eduDrivingLogs, staff]);

  const k12Summary = useMemo(() => summarizeK12Services(eduK12Services), [eduK12Services]);

  const handleCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSchedule) return;
    setSessionFormError(null);
    const cohort = eduCohorts.find((c) => c.id === formData.cohortId) || eduCohorts[0];
    const room = eduClassrooms.find((r) => r.id === formData.classroomId) || eduClassrooms[0];
    const instructor = staff.find((s) => s.id === formData.instructorId) || staff[0];
    if (!cohort) return;
    const durationHours = computeSessionDurationHours(formData.startTime, formData.endTime);
    const hourlyRate = parseFloat(formData.hourlyRateDzd);
    if (formData.isVacataire && (!formData.hourlyRateDzd.trim() || !Number.isFinite(hourlyRate) || hourlyRate <= 0)) {
      const msg = isAr
        ? 'يرجى إدخال الأجر الساعي للأستاذ المتعاقد.'
        : isEn
        ? 'Please enter a positive hourly rate for vacataire sessions.'
        : 'Veuillez saisir un taux horaire positif pour la vacation.';
      setSessionFormError(msg);
      showToast(msg, 'error');
      return;
    }
    const resolvedHourlyRate = formData.isVacataire ? hourlyRate : 0;
    const created = addEduSession({
      cohortId: cohort.id,
      cohortName: cohort.name,
      classroomId: room?.id,
      classroomName: room?.name,
      instructorId: instructor?.id || cohort.instructorId,
      instructorName: instructor?.fullName || cohort.instructorName,
      date: formData.date,
      startTime: formData.startTime,
      endTime: formData.endTime,
      topic: formData.topic || undefined,
      vehicleId: formData.vehicleId.trim() || undefined,
      vehicleLabel: formData.vehicleLabel.trim() || undefined,
      isVacataire: formData.isVacataire,
      hourlyRateDzd: formData.isVacataire ? resolvedHourlyRate : undefined,
      durationHours: durationHours > 0 ? durationHours : undefined,
      status: 'Scheduled',
    });
    if (!created) return;
    if (formData.isVacataire && resolvedHourlyRate > 0 && durationHours > 0) {
      recordEduVacataireLog({
        instructorId: created.instructorId,
        instructorName: created.instructorName,
        sessionId: created.id,
        cohortId: created.cohortId,
        cohortName: created.cohortName,
        workDate: created.date,
        hoursWorked: durationHours,
        hourlyRateDzd: resolvedHourlyRate,
        notes: created.topic || created.cohortName,
      });
    }
    setIsAddSessionModalOpen(false);
  };

  const handleAddDrivingLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSchedule) return;
    setDrivingFormError(null);
    const stu = eduStudents.find((s) => s.id === drivingForm.studentId) || eduStudents[0];
    const inst = staff.find((s) => s.id === drivingForm.instructorId) || staff[0];
    if (!stu || !inst) return;
    if (!drivingForm.vehicleLabel.trim() || !drivingForm.vehiclePlate.trim()) {
      const msg = isAr
        ? 'يرجى إدخال اسم السيارة ولوحة التسجيل.'
        : isEn
        ? 'Please enter the vehicle label and plate number.'
        : 'Veuillez saisir le véhicule et le matricule.';
      setDrivingFormError(msg);
      showToast(msg, 'error');
      return;
    }
    const parsedHours = parseFloat(drivingForm.hoursLogged);
    const hours =
      Number.isFinite(parsedHours) && parsedHours > 0
        ? parsedHours
        : computeSessionDurationHours(drivingForm.startTime, drivingForm.endTime);
    if (!hours || hours <= 0) {
      const msg = isAr
        ? 'يرجى إدخال عدد ساعات صحيح.'
        : isEn
        ? 'Please enter valid session hours.'
        : 'Veuillez saisir un nombre d’heures valide.';
      setDrivingFormError(msg);
      showToast(msg, 'error');
      return;
    }
    const created = addEduDrivingLog({
      studentId: stu.id,
      studentName: stu.fullName,
      instructorId: inst.id,
      instructorName: inst.fullName,
      vehicleId: drivingForm.vehiclePlate.trim() || drivingForm.vehicleLabel.trim() || undefined,
      vehicleLabel: drivingForm.vehicleLabel.trim() || undefined,
      vehiclePlate: drivingForm.vehiclePlate.trim() || undefined,
      logKind: drivingForm.logKind,
      scheduledDate: drivingForm.scheduledDate,
      startTime: drivingForm.startTime,
      endTime: drivingForm.endTime,
      hoursLogged: hours,
      examResult: drivingForm.examResult,
    });
    if (created) {
      setDrivingForm((prev) => ({
        ...prev,
        examResult: 'pending',
      }));
    }
  };

  const handleSaveK12Service = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSchedule) return;
    setK12FormError(null);
    const stu = eduStudents.find((s) => s.id === k12Form.studentId) || eduStudents[0];
    const feeNum = parseFloat(k12Form.monthlyFeeDzd);
    if (!stu || !k12Form.planName.trim() || !k12Form.monthlyFeeDzd.trim() || !Number.isFinite(feeNum) || feeNum <= 0) {
      const msg = isAr
        ? `يرجى إدخال اسم الاشتراك والرسم الشهري (${businessCurrency}).`
        : isEn
        ? `Please enter a plan name and positive monthly fee (${businessCurrency}).`
        : `Veuillez saisir une formule et un tarif mensuel positif (${businessCurrency}).`;
      setK12FormError(msg);
      showToast(msg, 'error');
      return;
    }
    upsertEduK12Service({
      studentId: stu.id,
      studentName: stu.fullName,
      serviceType: k12Form.serviceType,
      planName: k12Form.planName.trim(),
      routeOrDiet: k12Form.routeOrDiet.trim() || undefined,
      pickupStop: k12Form.pickupStop.trim() || undefined,
      monthlyFeeCentimes: dzdToCentimes(feeNum),
      status: 'active',
      startDate: new Date().toISOString().split('T')[0],
      checkInToday: false,
    });
    setK12Form((prev) => ({
      ...prev,
      planName: '',
      routeOrDiet: '',
      pickupStop: '',
      monthlyFeeDzd: '',
    }));
  };

  const handleExportCSV = useCallback(() => {
    const headers = [
      isAr ? 'التاريخ' : 'Date',
      isAr ? 'البداية' : 'Début',
      isAr ? 'النهاية' : 'Fin',
      isAr ? 'الفوج' : 'Cohorte',
      isAr ? 'الموضوع' : 'Module',
      isAr ? 'القاعة' : 'Salle',
      isAr ? 'المدرب' : 'Formateur',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
    ];
    const rows = sortedSessions.map((s) => [
      s.date,
      s.startTime,
      s.endTime,
      s.cohortName || '',
      s.topic || '',
      s.classroomName || 'Non assignée',
      s.instructorName || '',
      resolveRecordBranch(s, branchesById, currentBranch, language).name,
    ]);
    downloadCsvSafe(`timetable-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    showToast({
      type: 'success',
      title: isAr ? 'تم التصدير' : isEn ? 'Export Complete' : 'Export réussi',
      message: `${sortedSessions.length} séances exportées`,
    });
  }, [sortedSessions, branchesById, currentBranch, language, isAr, isEn]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: eduSessions.length },
      ...Array.from(branchCounts.entries()).map(([n, c]) => ({ value: n, label: n, count: c })),
    ];
    const instructorCounts = new Map<string, { label: string; count: number }>();
    eduSessions.forEach((s) => {
      const key = s.instructorId || s.instructorName;
      const label = s.instructorName || s.instructorId;
      if (key && label) {
        const prev = instructorCounts.get(key);
        instructorCounts.set(key, { label, count: (prev?.count || 0) + 1 });
      }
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
        id: 'classroom',
        label: isAr ? 'القاعة التدريبية' : isEn ? 'Classroom' : 'Salle Campus',
        value: selectedClassroomId,
        onChange: setSelectedClassroomId,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
          ...eduClassrooms.map((cr) => ({ value: cr.id, label: cr.name })),
        ],
      },
    ];
    if (eduCohorts.length > 0) {
      sections.push({
        id: 'cohort',
        label: isAr ? 'الفوج' : isEn ? 'Cohort' : 'Cohorte / Promotion',
        value: cohortFilter,
        onChange: setCohortFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'جميع الأفواج' : isEn ? 'All Cohorts' : 'Toutes les cohortes', count: eduSessions.length },
          ...eduCohorts.map((c) => ({ value: c.id, label: c.cohortCode || c.name })),
        ],
      });
    }
    if (instructorCounts.size > 0) {
      sections.push({
        id: 'instructor',
        label: isAr ? 'المدرب' : isEn ? 'Instructor' : 'Formateur',
        value: instructorFilter,
        onChange: setInstructorFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'جميع المدربين' : isEn ? 'All Instructors' : 'Tous les formateurs', count: eduSessions.length },
          ...Array.from(instructorCounts.entries()).map(([id, info]) => ({
            value: id,
            label: info.label,
            count: info.count,
          })),
        ],
      });
    }
    return sections;
  }, [branchFilter, selectedClassroomId, cohortFilter, instructorFilter, branchCounts, eduSessions, eduClassrooms, eduCohorts, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (selectedClassroomId !== 'all') {
      const room = eduClassrooms.find((r) => r.id === selectedClassroomId);
      chips.push({
        key: 'classroom',
        label: room?.name || selectedClassroomId,
        onRemove: () => setSelectedClassroomId('all'),
      });
    }
    if (cohortFilter !== 'all') {
      const cohort = eduCohorts.find((c) => c.id === cohortFilter);
      chips.push({
        key: 'cohort',
        label: cohort?.cohortCode || cohort?.name || cohortFilter,
        onRemove: () => setCohortFilter('all'),
      });
    }
    if (instructorFilter !== 'all') {
      const match = eduSessions.find((s) => (s.instructorId || s.instructorName) === instructorFilter);
      chips.push({
        key: 'instructor',
        label: match?.instructorName || instructorFilter,
        onRemove: () => setInstructorFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, selectedClassroomId, cohortFilter, instructorFilter, eduClassrooms, eduCohorts, eduSessions, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (selectedClassroomId !== 'all' ? 1 : 0) +
    (cohortFilter !== 'all' ? 1 : 0) +
    (instructorFilter !== 'all' ? 1 : 0);

  const getSessionRowMeta = useCallback(
    (s: EduSession): KineticRowMeta => {
      const hasConflict = conflicts.has(s.id);
      return {
        avatarText: (s.cohortName || 'SE').slice(0, 2).toUpperCase(),
        subline: `${s.topic || 'Séance de cours'} · ${s.instructorName || 'Formateur'}`,
        categoryLabel: s.classroomName || 'Salle',
        statusVariant: hasConflict ? 'blocked' : 'active',
        statusLabel: hasConflict ? 'Conflit' : 'Planifiée',
        metricPrimary: `${s.startTime} - ${s.endTime}`,
        metricSecondary: s.date,
        detailCol1: {
          heading: isAr ? 'الحصة والأستاذ' : isEn ? 'Topic & Instructor' : 'Séance & Formateur',
          primaryText: s.topic || 'Séance de cours',
          secondaryText: s.instructorName || 'Formateur',
          tertiaryText: s.cohortName,
        },
        detailCol2: {
          heading: isAr ? 'القاعة والتوقيت' : isEn ? 'Room & Schedule' : 'Salle & Créneau',
          primaryText: s.classroomName || 'Salle standard',
          secondaryText: `${s.date} · ${s.startTime} - ${s.endTime}`,
        },
        detailCol3: {
          heading: isAr ? 'حالة الجدولة' : isEn ? 'Conflict Check' : 'Disponibilité',
          primaryText: hasConflict ? (isAr ? 'تعارض قاعة' : 'Conflit détecté') : isAr ? 'مؤكدة' : 'Planifiée',
          secondaryText: s.cohortName,
        },
      };
    },
    [conflicts, isAr, isEn]
  );

  const getSessionFanActions = useCallback(
    (s: EduSession): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isEn ? 'Details' : 'Détails',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedSession(s);
          setInspectorTab('seance');
        },
      },
      ...(canTakeRollCall
        ? [
            {
              id: 'rollcall',
              label: isAr ? 'مناداة الحضور' : isEn ? 'Roll Call' : 'Émargement',
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setRollCallSession(s);
                setIsRollCallOpen(true);
              },
            },
          ]
        : []),
      ...(canManageSchedule
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => {
                deleteEduSession(s.id);
                if (selectedSession?.id === s.id) setSelectedSession(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isEn, deleteEduSession, selectedSession?.id, canTakeRollCall, canManageSchedule]
  );

  const getSessionDetailActions = useCallback(
    (s: EduSession): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isEn ? 'Open' : 'Ouvrir',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedSession(s);
          setInspectorTab('seance');
        },
      },
      ...(canTakeRollCall
        ? [
            {
              id: 'rollcall',
              label: isAr ? 'مناداة الحضور' : 'Émargement',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                setRollCallSession(s);
                setIsRollCallOpen(true);
              },
            },
          ]
        : []),
      ...(canManageSchedule
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                deleteEduSession(s.id);
                if (selectedSession?.id === s.id) setSelectedSession(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isEn, deleteEduSession, selectedSession?.id, canTakeRollCall, canManageSchedule]
  );

  const sessionColumns: ColumnDefinition<EduSession>[] = useMemo(
    () => [
      {
        key: 'schedule',
        header: isAr ? 'التوقيت' : isEn ? 'Date & Time' : 'Horaire & Date',
        width: '165px',
        sortable: true,
        renderCell: (s) => (
          <div className="space-y-0.5 tabular-nums">
            <div className="font-semibold t-small text-[var(--brand-text)] flex items-center gap-2">
              <CalendarIcon size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{s.date}</span>
            </div>
            <div className="t-cap text-[var(--muted)] flex items-center gap-1">
              <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>
                {s.startTime} - {s.endTime}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'cohort',
        header: isAr ? 'الفوج' : isEn ? 'Cohort' : 'Cohorte / Promotion',
        width: '190px',
        sortable: true,
        renderCell: (s) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block">{s.cohortName}</span>
            {s.topic && (
              <span className="t-cap text-[var(--muted)] line-clamp-1">{s.topic}</span>
            )}
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '135px',
        sortable: true,
        renderCell: (s) => {
          const b = resolveRecordBranch(s, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'room',
        header: isAr ? 'القاعة' : isEn ? 'Classroom' : 'Salle Campus',
        width: '140px',
        renderCell: (s) => (
          <span className="t-small font-semibold text-[var(--ink)] flex items-center gap-1">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{s.classroomName || 'Non assignée'}</span>
          </span>
        ),
      },
      {
        key: 'instructor',
        header: isAr ? 'المدرب' : isEn ? 'Instructor' : 'Formateur / Enseignant',
        width: '165px',
        renderCell: (s) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)] flex items-center gap-1">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><User size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{s.instructorName || 'Formateur'}</span>
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الوضعية' : isEn ? 'Status' : 'Statut Séance',
        width: '120px',
        renderCell: (s) =>
          conflicts.has(s.id) ? (
            <span className="px-2 py-1 rounded-full t-small font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 inline-flex items-center gap-1">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
              Conflit
            </span>
          ) : (
            <span className="px-2 py-1 rounded-full t-small font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 inline-flex items-center gap-1">
              <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
              Planifiée
            </span>
          ),
      },
    ],
    [isAr, isEn, branchesById, currentBranch, language, conflicts]
  );

  const renderCalendarGrid = () => {
    const dates = Array.from(new Set(sortedSessions.map((s) => s.date))).sort();
    if (dates.length === 0) {
      return (
        <KineticEmptyStateMotion motionKey="edu-cal-empty">
          <EmptyState
            variant="island"
            icon={<CalendarIcon size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={isAr ? 'لا توجد حصص مجدولة حالياً' : isEn ? 'No sessions scheduled yet' : 'Aucune séance programmée dans le planning'}
          />
        </KineticEmptyStateMotion>
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 w-full">
        {dates.map((dateStr) => {
          const daySessions = sortedSessions
            .filter((s) => s.date === dateStr)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          return (
            <div key={dateStr} className="sq-elev-card">
              <div
                data-sq="card"
                data-sq-border="solid"
                className="bg-[var(--card)] p-4 space-y-3 h-full"
              >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--atr-divider)]">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[var(--pri)]" />
                  <span className="tabular-nums t-small font-semibold text-[var(--ink)]">{dateStr}</span>
                </div>
                <span className="t-small font-semibold text-[var(--muted)] px-2 py-1 bg-[var(--chip)] rounded-full">
                  {daySessions.length} {isAr ? 'حصص' : isEn ? 'sessions' : 'séances'}
                </span>
              </div>
              <div className="space-y-2">
                {daySessions.map((s) => {
                  const hasConflict = conflicts.has(s.id);
                  const isSelected = activeSession?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-sq="ctl"
                      data-sq-border="solid"
                      onClick={(e) => {
                        setDrawerOpenerEl(e.currentTarget);
                        setSelectedSession(s);
                      }}
                      className={`w-full text-left rtl:text-right p-3 transition-all cursor-pointer ${
                        isSelected
                          ? '[--sq-stroke:var(--pri)] bg-[var(--atr-hl)]'
                          : 'hover:[--sq-stroke:var(--pri)] bg-[var(--panel)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="tabular-nums t-small font-semibold text-[var(--brand-text)] flex items-center gap-1">
                          <Clock size={16} strokeWidth={2} aria-hidden="true" />
                          {s.startTime} - {s.endTime}
                        </span>
                        {hasConflict && (
                          <span className="px-2 py-1 rounded-full t-small font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                            {isAr ? 'تعارض' : isEn ? 'Conflict' : 'Conflit'}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{s.cohortName}</div>
                      {s.topic && (
                        <div className="t-cap text-[var(--muted)] line-clamp-1 mt-0.5">
                          {s.topic}
                        </div>
                      )}
                      <div className="mt-2 pt-2 border-t border-[var(--atr-divider)] flex items-center justify-between t-cap text-[var(--muted)]">
                        <span className="flex items-center gap-1 truncate max-w-[110px]">
                          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={16} strokeWidth={2} aria-hidden="true" /></span>
                          {s.classroomName || 'Salle'}
                        </span>
                        <span className="flex items-center gap-1 truncate max-w-[110px]">
                          <User size={16} strokeWidth={2} aria-hidden="true" />
                          {s.instructorName || 'Formateur'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: eduSessions.length > 0,
  });

  if (showSkeleton && (eduSessions.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCalendarTimeline
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<CalendarIcon size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('edu_timetable_title')}
        secondaryActions={
          conflicts.size > 0 ? (
            <div
              data-sq="ctl"
              data-sq-border="none"
              className="flex items-center gap-2 px-3 py-2 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 t-small font-semibold"
            >
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{conflicts.size} {isAr ? 'تعارضات مكتشفة' : isEn ? 'conflicts detected' : 'Conflits détectés'}</span>
            </div>
          ) : undefined
        }
        primaryAction={
          !canManageSchedule || activeMode === 'attendance'
            ? undefined
            : activeMode === 'driving' && isDrivingEnabled
            ? {
                label: isAr ? 'حصة سياقة جديدة' : isEn ? 'New Driving Log' : 'Nouvelle Leçon Conduite',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const el = document.getElementById('edu-driving-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'edu-driving-log',
              }
            : activeMode === 'k12' && isK12Enabled
            ? {
                label: isAr ? 'خدمة مدرسية جديدة' : isEn ? 'New K-12 Service' : 'Nouveau Service K-12',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  const el = document.getElementById('edu-k12-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                dataAction: 'edu-k12-service',
              }
            : {
                label: t('edu_btn_add_session'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsAddSessionModalOpen(true),
                dataAction: 'edu-session',
              }
        }
      />

      <BeadTabs
        value={activeMode}
        onValueChange={(val) => setActiveMode(val as 'timetable' | 'driving' | 'k12' | 'attendance')}
        onTransitionSettle={modeTransition.notifySettled}
        aria-label="Timetable Trade Mode"
        options={[
          { value: 'timetable', label: isAr ? 'الجدول' : isEn ? 'Timetable' : 'Planning' },
          { value: 'attendance', label: isAr ? 'الحضور والدرجات' : isEn ? 'Roll Call & Gradebook' : 'Appels & Notes' },
          ...(isDrivingEnabled ? [{ value: 'driving', label: t('edu_tab_driving_school'), count: eduDrivingLogs.length }] : []),
          ...(isK12Enabled ? [{ value: 'k12', label: t('edu_tab_k12_services'), count: eduK12Services.length }] : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={modeTransition.isSwitching}
        revealKey={modeTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeMode === 'timetable'
                ? viewMode === 'calendar'
                  ? 'timeline'
                  : viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : 'split_workspace'
            }
          />
        }
      >
      {displayMode === 'attendance' ? (
        <EducationAttendanceView embedded />
      ) : displayMode === 'driving' && isDrivingEnabled ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {canManageSchedule && (
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-5 space-y-3 lg:col-span-1">
              <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Car size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>{t('edu_tab_driving_school')}</span>
              </div>
              {drivingConflictPreview.hasConflict && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small font-medium flex items-center gap-2">
                  <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{drivingConflictPreview.reason}</span>
                </div>
              )}
              <form id="edu-driving-form" onSubmit={handleAddDrivingLog} noValidate className="space-y-3 scroll-mt-24">
                {drivingFormError && (
                  <div role="alert" data-testid="edu-driving-form-error" className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
                    {drivingFormError}
                  </div>
                )}
                <LabelSelect
                  field="DrivingStudent"
                  label={t('edu_col_student')}
                  value={drivingForm.studentId}
                  onChange={(v) => setDrivingForm({ ...drivingForm, studentId: v })}
                  options={eduStudents.map((st) => ({ value: st.id, label: st.fullName }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelSelect
                  field="DrivingInstructor"
                  label={t('edu_field_instructor')}
                  value={drivingForm.instructorId}
                  onChange={(v) => setDrivingForm({ ...drivingForm, instructorId: v })}
                  options={staff.map((st) => ({ value: st.id, label: st.fullName }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelSelect
                  field="DrivingKind"
                  label={isAr ? 'النوع' : isEn ? 'Session / Exam Type' : 'Type de séance / examen'}
                  value={drivingForm.logKind}
                  onChange={(v) => setDrivingForm({ ...drivingForm, logKind: v as EduDrivingLogKind })}
                  options={[
                    { value: 'driving_hours', label: isAr ? 'ساعات سياقة عملية' : isEn ? 'Practical Driving Hours' : 'Heures de conduite' },
                    { value: 'code_session', label: isAr ? 'حصة قانون المرور' : isEn ? 'Code Theory Class' : 'Cours Code' },
                    { value: 'code_exam', label: isAr ? 'امتحان القانون' : isEn ? 'Code Exam' : 'Examen Code' },
                    { value: 'circuit_exam', label: isAr ? 'امتحان المناورة (الكرينو)' : isEn ? 'Circuit / Créneau Exam' : 'Examen Créneau' },
                    { value: 'road_exam', label: isAr ? 'امتحان السياقة (الطريق)' : isEn ? 'Road Driving Exam' : 'Examen Conduite' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="grid grid-cols-2 gap-2">
                  <LabelInput
                    field="DrivingVehicle"
                    label={isAr ? 'المركبة' : isEn ? 'Vehicle' : 'Véhicule'}
                    value={drivingForm.vehicleLabel}
                    onChange={(v) => setDrivingForm({ ...drivingForm, vehicleLabel: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="DrivingPlate"
                    label={isAr ? 'الترقيم' : isEn ? 'Plate / ID' : 'Matricule'}
                    value={drivingForm.vehiclePlate}
                    onChange={(v) => setDrivingForm({ ...drivingForm, vehiclePlate: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <LabelInput
                  field="DrivingDate"
                  label="Date"
                  type="date"
                  value={drivingForm.scheduledDate}
                  onChange={(v) => setDrivingForm({ ...drivingForm, scheduledDate: v })}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="grid grid-cols-2 gap-2">
                  <LabelInput
                    field="DrivingStart"
                    label={isAr ? 'من' : isEn ? 'Start' : 'Début'}
                    type="time"
                    value={drivingForm.startTime}
                    onChange={(v) => setDrivingForm({ ...drivingForm, startTime: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="DrivingEnd"
                    label={isAr ? 'إلى' : isEn ? 'End' : 'Fin'}
                    type="time"
                    value={drivingForm.endTime}
                    onChange={(v) => setDrivingForm({ ...drivingForm, endTime: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <LabelInput
                    field="DrivingHours"
                    label={isAr ? 'الساعات' : isEn ? 'Hours' : 'Heures'}
                    type="number"
                    value={drivingForm.hoursLogged}
                    onChange={(v) => setDrivingForm({ ...drivingForm, hoursLogged: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelSelect
                    field="DrivingExamResult"
                    label={isAr ? 'النتيجة' : isEn ? 'Result' : 'Résultat'}
                    value={drivingForm.examResult}
                    onChange={(v) => setDrivingForm({ ...drivingForm, examResult: v as 'pending' | 'passed' | 'failed' | 'absent' })}
                    options={[
                      { value: 'pending', label: isAr ? 'قيد الانتظار' : isEn ? 'Pending' : 'En attente' },
                      { value: 'passed', label: isAr ? 'ناجح' : isEn ? 'Passed' : 'Admis' },
                      { value: 'failed', label: isAr ? 'مؤجل / راسب' : isEn ? 'Failed' : 'Ajourné' },
                      { value: 'absent', label: isAr ? 'غائب' : isEn ? 'Absent' : 'Absent' },
                    ]}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <Button tone="accent" size={40} type="submit" className="w-full" disabled={drivingConflictPreview.hasConflict}>
                  {isAr ? 'حفظ حصة السياقة / الامتحان' : isEn ? 'Save Driving Log' : 'Enregistrer séance / examen'}
                </Button>
              </form>
            </div>
            )}

            <div data-sq="card" data-sq-border="solid" className={`bg-[var(--card)] p-5 space-y-4 ${canManageSchedule ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
              <div className="font-semibold text-[var(--ink)]">
                {isAr ? 'متابعة المترشحين والامتحانات (قانون / كرينو / طريق)' : isEn ? 'Candidate Progress & Exam Log' : 'Suivi Candidats & Examens (Code · Créneau · Conduite)'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {eduStudents.slice(0, 6).map((st) => {
                  const prog = summarizeDrivingStudentProgress(eduDrivingLogs, st.id);
                  return (
                    <div key={st.id} data-sq="ctl" data-sq-border="solid" className="p-3 bg-[var(--panel)] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold t-small text-[var(--ink)] truncate">{st.fullName}</span>
                        <span className="tabular-nums t-cap font-semibold text-[var(--brand-text)]">
                          {prog.totalDrivingHours}h / 20h
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap t-cap">
                        <span className={prog.codePassed ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--muted)]'}>
                          Code: {prog.codePassed ? 'OK' : '—'}
                        </span>
                        <span className={prog.circuitPassed ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--muted)]'}>
                          {isAr ? 'الكرينو' : isEn ? 'Circuit' : 'Créneau'}: {prog.circuitPassed ? 'OK' : '—'}
                        </span>
                        <span className={prog.roadPassed ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--muted)]'}>
                          {isAr ? 'الطريق' : isEn ? 'Road' : 'Conduite'}: {prog.roadPassed ? 'OK' : '—'}
                        </span>
                        {prog.readyForRoadExam && (
                          <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                            · {isAr ? 'جاهز للطريق' : isEn ? 'Road Ready' : 'Prêt Conduite'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 max-h-[340px] overflow-y-auto">
                {eduDrivingLogs.length === 0 ? (
                  <div className="p-6 text-center t-small text-[var(--muted)]">
                    {isAr ? 'لا توجد سجلات سياقة مسجلة بعد.' : isEn ? 'No driving logs recorded yet.' : 'Aucune séance ou examen enregistré.'}
                  </div>
                ) : (
                  eduDrivingLogs.map((log) => (
                    <div key={log.id} data-sq="ctl" data-sq-border="solid" className="p-3 bg-[var(--panel)] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold t-small text-[var(--ink)]">
                          {log.studentName} · <span className="text-[var(--brand-text)]">{log.logKind}</span>
                        </div>
                        <div className="t-cap text-[var(--muted)] tabular-nums">
                          {log.scheduledDate} · {log.startTime}-{log.endTime} · {log.vehicleLabel || '—'} ({log.hoursLogged}h) · {log.instructorName}
                        </div>
                      </div>
                      {canManageSchedule && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            tone={log.examResult === 'passed' ? 'accent' : 'soft'}
                            size={32}
                            onClick={() => updateEduDrivingLog(log.id, { examResult: 'passed' })}
                          >
                            {isAr ? 'ناجح' : isEn ? 'Pass' : 'Admis'}
                          </Button>
                          <Button
                            tone={log.examResult === 'failed' ? 'outline' : 'soft'}
                            className={log.examResult === 'failed' ? 'text-rose-600 border-rose-300 dark:text-rose-400 dark:border-rose-500/40' : ''}
                            size={32}
                            onClick={() => updateEduDrivingLog(log.id, { examResult: 'failed' })}
                          >
                            {isAr ? 'مؤجل' : isEn ? 'Fail' : 'Ajourné'}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : displayMode === 'k12' && isK12Enabled ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4">
              <div className="t-cap text-[var(--muted)]">{isAr ? 'النقل المدرسي' : isEn ? 'Transport Plans' : 'Transport Scolaire'}</div>
              <div className="text-xl font-bold text-[var(--ink)] tabular-nums">{k12Summary.activeTransportCount}</div>
            </div>
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4">
              <div className="t-cap text-[var(--muted)]">{isAr ? 'الإطعام المدرسي' : isEn ? 'Canteen Plans' : 'Cantine & Demi-pension'}</div>
              <div className="text-xl font-bold text-[var(--ink)] tabular-nums">{k12Summary.activeCanteenCount}</div>
            </div>
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4">
              <div className="t-cap text-[var(--muted)]">{isAr ? 'تسجيل الحضور اليوم' : isEn ? 'Checked In Today' : 'Pointages du Jour'}</div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{k12Summary.checkedInTodayCount}</div>
            </div>
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-4">
              <div className="t-cap text-[var(--muted)]">{isAr ? 'العائد الشهري' : isEn ? 'Monthly Recurring' : 'Mensuel K-12'}</div>
              <div className="text-xl font-bold text-[var(--brand-text)] tabular-nums">
                {formatMoney(k12Summary.monthlyRecurringDzd, businessCurrency)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {canManageSchedule && (
            <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] p-5 space-y-3 lg:col-span-1">
              <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                {k12Form.serviceType === 'transport' ? <Bus size={20} strokeWidth={1.8} aria-hidden="true" /> : <Utensils size={20} strokeWidth={1.8} aria-hidden="true" />}
                <span>{t('edu_tab_k12_services')}</span>
              </div>
              <form id="edu-k12-form" onSubmit={handleSaveK12Service} noValidate className="space-y-3 scroll-mt-24">
                {k12FormError && (
                  <div role="alert" data-testid="edu-k12-form-error" className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
                    {k12FormError}
                  </div>
                )}
                <LabelSelect
                  field="K12Student"
                  label={t('edu_col_student')}
                  value={k12Form.studentId}
                  onChange={(v) => setK12Form({ ...k12Form, studentId: v })}
                  options={eduStudents.map((st) => ({ value: st.id, label: st.fullName }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelSelect
                  field="K12Type"
                  label={isAr ? 'نوع الخدمة' : isEn ? 'Service Type' : 'Type de service'}
                  value={k12Form.serviceType}
                  onChange={(v) => setK12Form({ ...k12Form, serviceType: v as 'canteen' | 'transport' })}
                  options={[
                    { value: 'transport', label: isAr ? 'النقل المدرسي (الحافلة)' : isEn ? 'School Bus Transport' : 'Transport Scolaire' },
                    { value: 'canteen', label: isAr ? 'المطعم المدرسي' : isEn ? 'Canteen Meal Plan' : 'Cantine Scolaire' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="K12PlanName"
                  label={isAr ? 'الباقة / الاشتراك' : isEn ? 'Plan Name' : 'Formule'}
                  value={k12Form.planName}
                  onChange={(v) => setK12Form({ ...k12Form, planName: v })}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="K12Route"
                  label={isAr ? 'المسار أو النظام الغذائي' : isEn ? 'Route or Diet' : 'Circuit ou Régime'}
                  value={k12Form.routeOrDiet}
                  onChange={(v) => setK12Form({ ...k12Form, routeOrDiet: v })}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="grid grid-cols-2 gap-2">
                  <LabelInput
                    field="K12Stop"
                    label={isAr ? 'محطة التوقف' : isEn ? 'Pickup Stop' : 'Arrêt'}
                    value={k12Form.pickupStop}
                    onChange={(v) => setK12Form({ ...k12Form, pickupStop: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="K12Fee"
                    label={isAr ? `الرسم الشهري (${businessCurrency})` : isEn ? `Monthly Fee (${businessCurrency})` : `Tarif Mensuel (${businessCurrency})`}
                    type="number"
                    value={k12Form.monthlyFeeDzd}
                    onChange={(v) => setK12Form({ ...k12Form, monthlyFeeDzd: v })}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <Button tone="accent" size={40} type="submit" className="w-full">
                  {isAr ? 'تفعيل الخدمة للطالب' : isEn ? 'Assign K-12 Service' : 'Affecter Service K-12'}
                </Button>
              </form>
            </div>
            )}

            <div data-sq="card" data-sq-border="solid" className={`bg-[var(--card)] p-5 space-y-3 ${canManageSchedule ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
              <div className="font-semibold text-[var(--ink)]">
                {isAr ? 'قوائم النقل والمطعم اليومية' : isEn ? 'Active K-12 Subscriptions & Daily Check-In' : 'Abonnements Cantine & Ramassage Scolaire'}
              </div>
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {eduK12Services.length === 0 ? (
                  <div className="p-6 text-center t-small text-[var(--muted)]">
                    {isAr ? 'لا توجد اشتراكات نقل أو مطعم حالياً.' : isEn ? 'No K-12 canteen or transport services yet.' : 'Aucun abonnement cantine ou transport enregistré.'}
                  </div>
                ) : (
                  eduK12Services.map((svc) => (
                    <div key={svc.id} data-sq="ctl" data-sq-border="solid" className="p-3 bg-[var(--panel)] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2">
                          {svc.serviceType === 'transport' ? <Bus size={20} strokeWidth={1.8} aria-hidden="true" /> : <Utensils size={20} strokeWidth={1.8} aria-hidden="true" />}
                          <span>{svc.studentName}</span>
                          <span className="text-[var(--brand-text)]">· {svc.planName}</span>
                        </div>
                        <div className="t-cap text-[var(--muted)]">
                          {svc.routeOrDiet || '—'} {svc.pickupStop ? `· ${svc.pickupStop}` : ''} · {formatMoney(centimesToDzd(svc.monthlyFeeCentimes), businessCurrency)}{isAr ? '/شهر' : isEn ? '/mo' : '/mois'}
                        </div>
                      </div>
                      {canManageSchedule && (
                        <div className="flex items-center gap-2">
                          <Button
                            tone={svc.checkInToday ? 'accent' : 'soft'}
                            size={32}
                            onClick={() => toggleK12ServiceCheckIn(svc.id)}
                          >
                            {svc.checkInToday ? (isAr ? 'حاضر اليوم ✓' : isEn ? 'Checked In ✓' : 'Pointé ✓') : (isAr ? 'تسجيل اليوم' : isEn ? 'Check In' : 'Pointer')}
                          </Button>
                          <Button
                            tone="soft"
                            size={32}
                            onClick={() =>
                              upsertEduK12Service({
                                ...svc,
                                status: svc.status === 'active' ? 'paused' : 'active',
                              })
                            }
                          >
                            {svc.status === 'active' ? (isAr ? 'إيقاف' : isEn ? 'Pause' : 'Pause') : (isAr ? 'تفعيل' : isEn ? 'Activate' : 'Activer')}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="space-y-6">
      <ScreenKpiBanner
        heading={isAr ? 'تخطيط واستخدام القاعات' : isEn ? 'Timetable & Classroom Utilization' : 'Planning & Utilisation des Espaces'}
        language={language}
        primaryCard={{
          label: isAr ? 'الحصص المبرمجة' : isEn ? 'Scheduled Sessions' : 'Séances Planifiées',
          count: filteredSessions.length,
          badgeText: `${eduSessions.length} total`,
          tone: 'emerald',
          isActive: selectedClassroomId === 'all',
          onToggle: () => setSelectedClassroomId('all'),
        }}
        secondaryCard={{
          label: isAr ? 'القاعات والورشات' : isEn ? 'Classrooms' : 'Salles & Ateliers',
          count: eduClassrooms.length,
          badgeText: '100% actives',
          tone: 'terracotta',
        }}
        darkCard={{
          label: isAr ? 'سلامة الجدول الزمني' : isEn ? 'Schedule Integrity' : 'Intégrité des Horaires',
          valueCount: conflicts.size,
          valueSuffix: conflicts.size === 0 ? ' Conflit' : ' Alertes',
          badgeCount: filteredSessions.length,
          badgeSuffix: isAr ? ' حصة' : ' séances',
          caption: conflicts.size === 0 ? 'Zéro conflit salle ou formateur' : 'Ajustement de planning requis',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'جدول الحصص والقاعات التدريبية' : isEn ? 'Master Timetable' : 'Grille Générale des Séances & Horaires'}
          liveRegionText={`${sortedSessions.length} ${isAr ? 'حصة' : 'séances'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث بالفوج، القاعة، المدرب...'
              : isEn
              ? 'Search topic, cohort, classroom, instructor...'
              : 'Rechercher matière, cohorte, salle, formateur...'
          }
          statusOptions={[
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
            { value: 'planned', label: isAr ? 'مؤكدة' : isEn ? 'Planned' : 'Planifiées' },
            { value: 'conflict', label: isAr ? 'تعارض' : isEn ? 'Conflicts' : 'Conflits' },
            { value: 'vacataire', label: isAr ? 'متعاقد' : isEn ? 'Vacataire' : 'Vacataires' },
          ]}
          statusValue={sessionStatusFilter}
          onStatusChange={(v) => setSessionStatusFilter(v as 'all' | 'planned' | 'conflict' | 'vacataire')}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          showCalendarToggle
          onViewModeChange={(m) => setViewMode(m)}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setSelectedClassroomId('all');
            setCohortFilter('all');
            setInstructorFilter('all');
            setSessionStatusFilter('all');
            setSearchQuery('');
          }}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewMode === 'calendar'
                  ? 'timeline'
                  : viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<EduSession>
          hideToolbar
          items={sortedSessions}
          keyExtractor={(s) => s.id}
          viewMode={displayViewMode}
          defaultViewMode="calendar"
          showCalendarToggle
          onViewModeChange={(m: 'list' | 'grid' | 'calendar') => setViewMode(m)}
          renderCalendarView={renderCalendarGrid}
          columns={sessionColumns}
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
          openItemId={activeSession?.id ?? null}
          selectedIds={selectedSessionIds}
          onSelectionChange={setSelectedSessionIds}
          pinnedIds={pinnedSessionIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedSessionIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onItemClick={(s, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedSession(s);
            setInspectorTab('seance');
          }}
          onViewDetails={(s, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedSession(s);
            setInspectorTab('seance');
          }}
          getRowMeta={getSessionRowMeta}
          getFanActions={getSessionFanActions}
          getDetailActions={getSessionDetailActions}
          onDelete={
            canManageSchedule
              ? (s) => {
                  deleteEduSession(s.id);
                  if (selectedSession?.id === s.id) setSelectedSession(null);
                }
              : undefined
          }
          customActions={(s) => [
            ...(canTakeRollCall
              ? [
                  {
                    id: 'rollcall',
                    tooltip: isAr ? 'مناداة الحضور' : 'Feuille d’Émargement',
                    icon: <ClipboardList size={16} strokeWidth={2} aria-hidden="true" />,
                    iconColor: 'var(--pri)',
                    onClick: () => {
                      setRollCallSession(s);
                      setIsRollCallOpen(true);
                    },
                  },
                ]
              : []),
            {
              id: 'print',
              tooltip: isAr ? 'طباعة المحضر' : 'Imprimer Liste',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => openAttendanceSheetPrint([s]),
            },
          ]}
          bulkSecondaryAction={{
            label: isAr ? 'مناداة الحضور' : 'Feuille d’émargement',
            icon: <ClipboardList size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: (ids) => {
              const resolved = resolveBatchSelection(Array.from(ids), sortedSessions, (s) => s.id, 100);
              if (resolved.selectedItems.length === 0) {
                showToast({
                  type: 'warning',
                  title: isAr ? 'لا توجد حصص' : isEn ? 'No sessions selected' : 'Aucune séance sélectionnée',
                  message: isAr ? 'اختر حصة واحدة على الأقل للطباعة.' : 'Sélectionnez au moins une séance valide.',
                });
                return;
              }
              const batchWarn = formatBatchSelectionWarning(resolved, language);
              if (batchWarn) {
                showToast({
                  type: 'warning',
                  title: isAr ? 'تنبيه التحديد المجمّع' : isEn ? 'Partial Batch Selection' : 'Sélection partielle',
                  message: batchWarn,
                });
              }
              openAttendanceSheetPrint(
                resolved.selectedItems,
                resolved.truncatedCount > 0 ? `Limité à 100 feuilles (${resolved.truncatedCount} ignorées).` : undefined
              );
            },
          }}
          onBulkDelete={
            canManageSchedule
              ? (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'education_cohort',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف حصص (${ids.size})`
                        : isEn
                        ? `Delete sessions (${ids.size})`
                        : `Suppression séances (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteEduSession(id));
                    }
                  );
                  setSelectedSessionIds(new Set<string>());
                  if (selectedSession && ids.has(selectedSession.id)) setSelectedSession(null);
                }
              : undefined
          }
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
        displayCount={sortedSessions.length}
        entityPluralLabel={isAr ? 'حصة' : isEn ? 'sessions' : 'séances'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setSelectedClassroomId('all');
          setCohortFilter('all');
          setInstructorFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<EduSession>
        isOpen={Boolean(activeSession)}
        item={activeSession}
        allItems={sortedSessions}
        keyExtractor={(s) => s.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeSession ? `${activeSession.date} · ${activeSession.startTime}` : ''}
        subtitle={activeSession?.cohortName || ''}
        categoryLabel={activeSession?.classroomName || 'Salle'}
        avatarText={(activeSession?.cohortName || 'SE').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeSession ? resolveRecordBranch(activeSession, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={activeSession && conflicts.has(activeSession.id) ? 'Conflit' : 'Planifiée'}
        statusClassName={
          activeSession && conflicts.has(activeSession.id)
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'seance', label: isAr ? 'تفاصيل الحصة' : 'Séance & Cours' },
          { id: 'salle', label: isAr ? 'القاعة والتجهيزات' : 'Salle & Capacité' },
          { id: 'emargement', label: isAr ? 'ورقة الحضور' : 'Émargement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={(id) => setInspectorTab(id as 'seance' | 'salle' | 'emargement')}
        onSelectItem={(s) => {
          setSelectedSession(s);
          setInspectorTab('seance');
        }}
        onClose={() => setSelectedSession(null)}
        onDelete={
          canManageSchedule
            ? (s) => {
                deleteEduSession(s.id);
                setSelectedSession(null);
              }
            : undefined
        }
        renderBody={(sess, tab) => {
          if (tab === 'salle') {
            return (
              <InspectorSection index={0} title="Espace Pédagogique Assigné">
                <InspectorCard>
                  <InspectorKeyValue label="Salle de cours" value={sess.classroomName || 'Salle A1'} mono={false} />
                  <InspectorKeyValue
                    label="Équipements"
                    value="Vidéoprojecteur HD, Tableau blanc, Wi-Fi"
                    mono={false}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (tab === 'emargement') {
            return (
              <>
                <InspectorSection index={0} title="Appel & Présences Étudiants">
                  <InspectorCard>
                    <InspectorKeyValue label="Cohorte" value={sess.cohortName || '—'} mono={false} />
                    <InspectorKeyValue label="Créneau" value={`${sess.date} · ${sess.startTime} - ${sess.endTime}`} isLast />
                  </InspectorCard>
                </InspectorSection>
                {canTakeRollCall && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label="Lancer l'Appel des Présences"
                      icon={<ClipboardList size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => {
                        setRollCallSession(sess);
                        setIsRollCallOpen(true);
                      }}
                    />
                  </InspectorSection>
                )}
                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة ورقة الحضور' : 'Imprimer Feuille d’Émargement'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="neutral"
                    onClick={() => openAttendanceSheetPrint([sess])}
                  />
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    ...(canTakeRollCall
                      ? [
                          {
                            id: 'rollcall',
                            label: isAr ? 'مناداة الحضور' : 'Faire l’Appel',
                            icon: <ClipboardList size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              setRollCallSession(sess);
                              setIsRollCallOpen(true);
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isAr ? 'طباعة المحضر' : 'Imprimer',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => openAttendanceSheetPrint([sess]),
                    },
                  ]}
                />
              </InspectorSection>
              <InspectorSection index={1} title="Fiche Pédagogique">
                <InspectorCard>
                  <InspectorKeyValue label="Promotion / Cohorte" value={sess.cohortName || '—'} mono={false} />
                  <InspectorKeyValue label="Date" value={sess.date} />
                  <InspectorKeyValue label="Créneau" value={`${sess.startTime} - ${sess.endTime}`} />
                  <InspectorKeyValue label="Formateur" value={sess.instructorName || '—'} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={2} title="Sujet / Module Traité">
                <InspectorCard>
                  <InspectorKeyValue
                    label="Thème"
                    value={sess.topic || 'Séance magistrale et travaux pratiques dirigés.'}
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
        isOpen={isAddSessionModalOpen && canManageSchedule}
        onClose={() => setIsAddSessionModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
                <CalendarIcon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h3 className="font-semibold t-card text-[var(--ink)] truncate">{t('edu_btn_add_session')}</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsAddSessionModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              aria-label={t('common_cancel')}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form
            id="edu-session-form"
            onSubmit={handleCreateSession}
            noValidate
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            {sessionFormError && (
              <div role="alert" data-testid="edu-session-form-error" className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 t-small font-medium">
                {sessionFormError}
              </div>
            )}
            {sessionConflictPreview.hasConflict && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small font-semibold flex items-center gap-2">
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {sessionConflictPreview.reasonCode}
                  {sessionConflictPreview.conflictingSession
                    ? ` · ${sessionConflictPreview.conflictingSession.cohortName} (${sessionConflictPreview.conflictingSession.startTime}-${sessionConflictPreview.conflictingSession.endTime})`
                    : ''}
                </span>
              </div>
            )}
            <LabelSelect
              field="Cohort"
              label={t('edu_label_cohort')}
              value={formData.cohortId}
              onChange={(v) => setFormData({ ...formData, cohortId: v })}
              options={eduCohorts.map((c) => ({ value: c.id, label: c.name }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="SessionInstructor"
              label={t('edu_field_instructor')}
              value={formData.instructorId}
              onChange={(v) => setFormData({ ...formData, instructorId: v })}
              options={staff.map((st) => ({ value: st.id, label: st.fullName }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="Classroom"
              label={t('edu_field_classroom')}
              value={formData.classroomId}
              onChange={(v) => setFormData({ ...formData, classroomId: v })}
              options={eduClassrooms.map((r) => ({
                value: r.id,
                label: `${r.name} (Cap: ${r.capacity})`,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="SessionDate"
                label="Date"
                type="date"
                value={formData.date}
                onChange={(v) => setFormData({ ...formData, date: v })}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <LabelInput
                  field="StartTime"
                  label={isAr ? 'البداية' : isEn ? 'Start' : 'Début'}
                  type="time"
                  value={formData.startTime}
                  onChange={(v) => setFormData({ ...formData, startTime: v })}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
                <LabelInput
                  field="EndTime"
                  label={isAr ? 'النهاية' : isEn ? 'End' : 'Fin'}
                  type="time"
                  value={formData.endTime}
                  onChange={(v) => setFormData({ ...formData, endTime: v })}
                  width="100%"
                  height={40}
                  corner={12}
                  required
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                aria-expanded={showSessionExtras}
                onClick={() => setShowSessionExtras((p) => !p)}
                className="w-full flex items-center justify-between gap-2 text-start py-1 cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors">
                    {isAr
                      ? 'الموضوع، المركبة وساعات التعاقد (اختياري)'
                      : isEn
                      ? 'Topic, Vehicle & Vacataire Pay (optional)'
                      : 'Thème, véhicule & vacation horaire (optionnel)'}
                  </div>
                  {!showSessionExtras && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          formData.topic,
                          formData.vehicleLabel || formData.vehicleId,
                          formData.isVacataire
                            ? isAr
                              ? 'حساب ساعات المتعاقد'
                              : isEn
                              ? 'Vacataire auto-log'
                              : 'Vacation auto'
                            : '',
                        ],
                        isAr ? 'بدون إعدادات إضافية' : isEn ? 'No extra options' : 'Aucune option supplémentaire'
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showSessionExtras ? 'rotate-180' : ''}`}
                />
              </button>

              {showSessionExtras && (
                <div className="pt-3 space-y-4">
                  <LabelInput
                    field="SessionTopic"
                    label={isAr ? 'الموضوع / المحور' : isEn ? 'Module / Course Topic' : 'Module / Thème du cours'}
                    value={formData.topic}
                    onChange={(v) => setFormData({ ...formData, topic: v })}
                    placeholder={isAr ? 'مثال: برمجة الويب المتقدمة' : isEn ? 'e.g. Advanced Web Programming' : 'Ex: Programmation Web Avancée'}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      field="SessionVehicleId"
                      label={isAr ? 'معرف المركبة (اختياري)' : isEn ? 'Vehicle ID (optional)' : 'ID Véhicule (optionnel)'}
                      value={formData.vehicleId}
                      onChange={(v) => setFormData({ ...formData, vehicleId: v })}
                      placeholder="VEH-01"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="SessionVehicleLabel"
                      label={isAr ? 'اسم المركبة' : isEn ? 'Vehicle Label' : 'Véhicule'}
                      value={formData.vehicleLabel}
                      onChange={(v) => setFormData({ ...formData, vehicleLabel: v })}
                      placeholder="Clio 5"
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <div
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-3 bg-[var(--pod)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="t-small font-medium text-[var(--ink)]">
                        {isAr ? 'تسجيل ساعات الأستاذ المتعاقد تلقائياً' : isEn ? 'Auto-log Vacataire Hourly Pay' : 'Enregistrer Vacation Horaire'}
                      </span>
                      <LiveSwitch
                        checked={formData.isVacataire}
                        onCheckedChange={(checked) => setFormData({ ...formData, isVacataire: checked })}
                        aria-label="Vacataire Auto Log"
                      />
                    </div>
                    {formData.isVacataire && (
                      <LabelInput
                        field="VacataireHourlyRate"
                        label={isAr ? `الأجر الساعي (${businessCurrency})` : isEn ? `Hourly Rate (${businessCurrency})` : `Taux Horaire (${businessCurrency})`}
                        type="number"
                        value={formData.hourlyRateDzd}
                        onChange={(v) => setFormData({ ...formData, hourlyRateDzd: v })}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </form>
          <div className="shrink-0 flex justify-end gap-2.5 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button tone="soft" size={40} type="button" onClick={() => setIsAddSessionModalOpen(false)}>
              {t('common_cancel')}
            </Button>
            <Button tone="accent" size={40} type="submit" form="edu-session-form" disabled={sessionConflictPreview.hasConflict}>
              {isAr ? 'إضافة إلى الجدول' : isEn ? 'Add to Schedule' : 'Ajouter au Planning'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <RollCallModal
        isOpen={isRollCallOpen && Boolean(rollCallSession)}
        session={rollCallSession}
        onClose={() => {
          setIsRollCallOpen(false);
          setRollCallSession(null);
        }}
      />

      <PrintSheetModal
        isOpen={Boolean(attendancePrintState)}
        onClose={() => setAttendancePrintState(null)}
        language={language}
        format="a4"
        title={isAr ? 'أوراق الحضور الرسمية' : isEn ? 'Official Attendance Sheets' : 'Feuilles d’émargement'}
        subtitle={`${attendancePrintState?.pages.length || 0} ${isAr ? 'حصص' : isEn ? 'sessions' : 'séances'}`}
        pages={attendancePrintState?.pages || []}
        warningBanner={attendancePrintState?.warning}
      />
    </div>
  );
};
