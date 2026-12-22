import React, { useState, useMemo, useEffect } from 'react';
import {
  GraduationCap,
  Clock,
  CheckCircle2,
  Search,
  Users,
  Send,
  Unlock,
  Check,
  MessageCircle,
  BookOpen,
  MapPin,
  QrCode,
} from 'lucide-react';
import {
  playScanFeedbackTone,
  registerScanLookupEntries,
  subscribeScanBus,
} from '../../../services/scanBus';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentEduSessionsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentEduEnrollmentsFromState,
  selectCurrentEduAttendanceFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
} from '../../../services/store';
import { AttendanceStatus, EduStudent } from '../../../types/index';
import { dedupeEduAttendanceRecords } from '../../../utils/step6Persistence';
import { extractAutoIdTokenFromInput } from '../../../utils/autoIdEngine';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { FilterSelect } from '../../ui/FilterSelect';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { useTranslation } from '../../../utils/useTranslation';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonKioskGrid } from '../../ui/skeleton/StructuralSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import {
  KineticModalShell,
  useRetainedModalValue,
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ListAdvancedMenuButton,
} from '../../ui/kinetic';

type QuickStatus = 'present' | 'absent' | 'late' | 'excused';
type AttendanceMapState = Record<string, { status: QuickStatus }>;

export const AcademyRollCallKiosk: React.FC = () => {
  const { language, isRtl } = useTranslation();
  const isEn = language === 'en';
  const { eduSessions, eduCohorts, eduStudents, eduEnrollments, eduAttendance, crmCredentials, currentUser, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      eduSessions: selectCurrentEduSessionsFromState(s),
      eduCohorts: selectCurrentEduCohortsFromState(s),
      eduStudents: selectCurrentEduStudentsFromState(s),
      eduEnrollments: selectCurrentEduEnrollmentsFromState(s),
      eduAttendance: selectCurrentEduAttendanceFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      currentUser: s.currentUser,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const { batchRecordAttendance, unlockEduSessionAttendance, sendEduParentCommunication, retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: eduStudents.length > 0 || eduSessions.length > 0,
  });

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => eduSessions[0]?.id || '');

  const activeSession = useMemo(
    () => eduSessions.find((s) => s.id === selectedSessionId) || eduSessions[0] || null,
    [eduSessions, selectedSessionId]
  );

  const activeCohort = useMemo(() => {
    if (!activeSession) return null;
    return eduCohorts.find((c) => c.id === activeSession.cohortId) || null;
  }, [activeSession, eduCohorts]);

  const enrolledStudents = useMemo(() => {
    if (!activeSession) return [];
    const enrollments = eduEnrollments.filter(
      (e) => e.cohortId === activeSession.cohortId && e.status === 'Active'
    );
    if (enrollments.length > 0) {
      const studentIds = new Set(enrollments.map((e) => e.studentId));
      return eduStudents.filter((s) => studentIds.has(s.id));
    }
    return eduStudents.slice(0, 15);
  }, [activeSession, eduEnrollments, eduStudents]);

  const [attendanceMap, setAttendanceMap] = useState<AttendanceMapState>({});
  const [isSessionLocked, setIsSessionLocked] = useState(false);
  const effectiveLocked = isSessionLocked || isReadOnlyAuditor;
  const [lockedTimestamp, setLockedTimestamp] = useState<string | null>(null);
  const [lockedByStaff, setLockedByStaff] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pedagogyTopic, setPedagogyTopic] = useState('');
  const [homeworkNotes, setHomeworkNotes] = useState('');
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isUnlockReasonModalOpen, setIsUnlockReasonModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [pendingSaveReason, setPendingSaveReason] = useState<string | undefined>(undefined);
  const [notifyingStudent, setNotifyingStudent] = useState<EduStudent | null>(null);
  const [isRollCallScannerOpen, setIsRollCallScannerOpen] = useState(false);

  const sessionEduRecords = useMemo(() => {
    if (!activeSession) return [];
    return dedupeEduAttendanceRecords(eduAttendance.filter((r) => r.sessionId === activeSession.id));
  }, [eduAttendance, activeSession]);

  const sessionChangeCount = useMemo(
    () =>
      sessionEduRecords.reduce(
        (sum, rec) => sum + (Array.isArray(rec.changeHistory) ? rec.changeHistory.length : 0),
        0
      ),
    [sessionEduRecords]
  );

  useEffect(() => {
    if (!activeSession) return;
    if (sessionEduRecords.length > 0) {
      const initialMap: AttendanceMapState = {};
      let locked = false;
      let lastLockedTime = '';
      let staffSig = '';
      enrolledStudents.forEach((st) => {
        initialMap[st.id] = { status: 'present' };
      });
      sessionEduRecords.forEach((r) => {
        initialMap[r.studentId] = { status: r.status.toLowerCase() as QuickStatus };
        if (r.isLocked) {
          locked = true;
          lastLockedTime = r.markedAt || r.recordedAt;
          staffSig = r.markedBy || '';
        }
      });
      setAttendanceMap(initialMap);
      setIsSessionLocked(locked);
      setLockedTimestamp(
        lastLockedTime
          ? new Date(lastLockedTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : null
      );
      setLockedByStaff(staffSig || currentUser?.fullName || 'Professeur');
    } else {
      const defaultMap: AttendanceMapState = {};
      enrolledStudents.forEach((s) => {
        defaultMap[s.id] = { status: 'present' };
      });
      setAttendanceMap(defaultMap);
      setIsSessionLocked(false);
      setLockedTimestamp(null);
      setLockedByStaff('');
    }
    setPedagogyTopic(activeSession.topic || '');
    setHomeworkNotes(activeSession.homeworkNotes || '');
  }, [activeSession?.id, activeSession?.topic, activeSession?.homeworkNotes, enrolledStudents.length, sessionEduRecords.length]);

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return enrolledStudents;
    const q = searchQuery.toLowerCase().trim();
    return enrolledStudents.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        Boolean(s.phone && s.phone.includes(q)) ||
        Boolean(s.guardianPhone && s.guardianPhone.includes(q)) ||
        s.id.toLowerCase().includes(q)
    );
  }, [enrolledStudents, searchQuery]);

  const stats = useMemo(() => {
    const total = enrolledStudents.length;
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    enrolledStudents.forEach((s) => {
      const st = attendanceMap[s.id]?.status || 'present';
      if (st === 'present') present++;
      else if (st === 'absent') absent++;
      else if (st === 'late') late++;
      else if (st === 'excused') excused++;
    });
    const ratePercent = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { total, present, absent, late, excused, ratePercent };
  }, [enrolledStudents, attendanceMap]);

  const handleMarkAllPresent = () => {
    if (effectiveLocked) return;
    const updated: AttendanceMapState = {};
    enrolledStudents.forEach((s) => {
      updated[s.id] = { status: 'present' };
    });
    setAttendanceMap(updated);
    showToast({
      type: 'info',
      title: isRtl ? 'تم تحديد جميع الطلاب حاضرين' : 'Tous marqués présents',
      message: isRtl
        ? 'يمكنك الآن تحديد الغائبين بشكل فردي بلمسة واحدة'
        : "Vous pouvez marquer les éventuels absents d'un clic.",
    });
  };

  const handleSetStatus = (studentId: string, status: QuickStatus) => {
    if (effectiveLocked) return;
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: {
        status,
      },
    }));
  };

  useEffect(() => {
    if (enrolledStudents.length === 0) return;
    registerScanLookupEntries(
      enrolledStudents.map((s) => {
        const credKeys = crmCredentials
          .filter((c) => c.entityId === s.id && c.status === 'active')
          .map((c) => c.credentialValue);
        return {
          keys: [
            s.id,
            s.phone,
            s.guardianPhone,
            s.studentCardQr,
            `ATRIUM:CLI:education_cohort:${s.id}`,
            ...credKeys,
          ],
          hit: {
            kind: 'client',
            id: s.id,
            vertical: 'education_cohort',
            label: s.fullName,
            subtitle: activeCohort?.name || activeSession?.cohortName || s.phone,
            tokenValue: s.id,
          },
        };
      })
    );
  }, [enrolledStudents, crmCredentials, activeCohort?.name, activeSession?.cohortName]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const unwrapped = extractAutoIdTokenFromInput(event.raw.trim());
      const clean = unwrapped.toLowerCase();
      const targetId = (event.lookupHit?.id || event.parsed.entityId || '').toLowerCase();
      const credHit = crmCredentials.find(
        (c) => c.status === 'active' && c.credentialValue.trim().toLowerCase() === clean
      );
      const student = enrolledStudents.find(
        (s) =>
          (credHit && s.id === credHit.entityId) ||
          s.id.toLowerCase() === targetId ||
          s.id.toLowerCase() === clean ||
          (s.studentCardQr && s.studentCardQr.trim().toLowerCase() === clean) ||
          (s.phone && s.phone.trim() === unwrapped)
      );
      if (!student) return false;
      if (effectiveLocked) {
        playScanFeedbackTone('warn');
        showToast({
          type: 'warning',
          title: isRtl ? 'ورقة الحضور مغلقة' : 'Appel verrouillé',
          message: student.fullName,
        });
        return true;
      }
      setAttendanceMap((prev) => ({
        ...prev,
        [student.id]: { status: 'present' },
      }));
      playScanFeedbackTone('ok');
      showToast({
        type: 'success',
        title: student.fullName,
        message: isRtl ? 'تم تسجيل الحضور بالمسح' : isEn ? 'Marked Present via Scan' : 'Pointé Présent par scan',
      });
      return true;
    });
  }, [enrolledStudents, crmCredentials, effectiveLocked, isRtl, isEn]);

  const handleSubmitRollCall = () => {
    if (!activeSession || effectiveLocked) return;
    const statusMap: Record<QuickStatus, AttendanceStatus> = {
      present: 'Present',
      absent: 'Absent',
      late: 'Late',
      excused: 'Excused',
    };
    const nextLockedTs = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nextLockedBy = currentUser?.fullName || 'Enseignant';

    const records = enrolledStudents.map((s) => {
      const current = attendanceMap[s.id] || { status: 'present' as QuickStatus };
      return {
        studentId: s.id,
        studentName: s.fullName,
        status: statusMap[current.status] || 'Present',
        reason: pendingSaveReason || 'Roll call locked',
      };
    });

    batchRecordAttendance(activeSession.id, activeSession.cohortId, records, {
      topic: pedagogyTopic,
      homeworkNotes,
    });
    setPendingSaveReason(undefined);
    setIsSessionLocked(true);
    setLockedTimestamp(nextLockedTs);
    setLockedByStaff(nextLockedBy);
  };

  const handleConfirmUnlockReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!activeSession || !unlockReason.trim()) {
      notifyModalValidationError();
      return;
    }
    const reasonText = unlockReason.trim();
    unlockEduSessionAttendance(activeSession.id, reasonText);
    setPendingSaveReason(reasonText);
    setIsSessionLocked(false);
    setIsUnlockReasonModalOpen(false);
    setUnlockReason('');
    showToast({
      type: 'info',
      title: isRtl ? 'تم إلغاء قفل الحضور' : 'Appel Déverrouillé',
      message: isRtl
        ? `تم توثيق السبب: ${reasonText}`
        : `Modifications autorisées (${reasonText}).`,
    });
  };

  const handleSendGuardianAlert = (student: EduStudent) => {
    if (isReadOnlyAuditor) return;
    const sessionTime = `${activeSession?.startTime || '09:00'} - ${activeSession?.endTime || '11:00'}`;
    const cohortName = activeCohort?.name || activeSession?.cohortName || 'Cours Académie';
    const subject = isRtl
      ? `إشعار غياب: ${student.fullName} (${cohortName})`
      : isEn
      ? `Absence Notice: ${student.fullName} (${cohortName})`
      : `Avis d'absence : ${student.fullName} (${cohortName})`;
    const text = isRtl
      ? `السلام عليكم، نعلمكم بغياب الطالب(ة) ${student.fullName} اليوم في حصة [${cohortName}] المنعقدة في الفترة (${sessionTime}). يرجى التواصل مع إدارة المركز للتبرير.`
      : isEn
      ? `Hello, the academy administration informs you that ${student.fullName} was absent today for [${cohortName}] (${sessionTime}). Please contact the registrar to justify.`
      : `Bonjour, l'administration de l'académie vous informe de l'absence de l'étudiant(e) ${student.fullName} aujourd'hui pour la séance de [${cohortName}] (${sessionTime}). Merci de contacter la scolarité pour régulariser.`;

    sendEduParentCommunication({
      studentId: student.id,
      channel: 'whatsapp',
      category: 'attendance',
      subject,
      body: text,
    });
    setNotifyingStudent(null);
  };

  const retainedNotifyingStudent = useRetainedModalValue(notifyingStudent);

  if (showSkeleton && (eduSessions.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync}
        />
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="p-5 bg-[var(--card)]"
        >
          <SkeletonKioskGrid count={6} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />

      <ScreenHeaderBar
        icon={<GraduationCap size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isRtl ? 'الحضور السريع' : isEn ? 'Roll Call Kiosk' : 'Appel Rapide'}
        secondaryActions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="min-w-[230px]">
              <FilterSelect
                value={selectedSessionId}
                onChange={setSelectedSessionId}
                ariaLabel={isRtl ? 'اختيار الحصة' : 'Sélectionner la séance'}
                options={eduSessions.map((s) => ({
                  value: s.id,
                  label: `${s.startTime} - ${s.endTime} · ${s.cohortName} (${s.classroomName || 'Salle'})`,
                }))}
              />
            </div>
            {isSessionLocked && !isReadOnlyAuditor ? (
              <button
                type="button"
                data-guide-action="edu-rollcall-unlock"
                data-sq="ctl"
                data-sq-border="solid"
                onClick={() => setIsPinModalOpen(true)}
                className="h-10 px-4 [--sq-stroke:#fcd34d] dark:[--sq-stroke:#b45309] bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 t-small font-semibold flex items-center gap-2 hover:bg-amber-100 cursor-pointer"
              >
                <Unlock size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isRtl ? 'إلغاء القفل (PIN)' : 'Déverrouiller (PIN)'}</span>
              </button>
            ) : null}
          </div>
        }
        primaryAction={
          !effectiveLocked
            ? {
                label: isRtl ? 'تأكيد وقفل ورقة الحضور' : "Valider & Verrouiller l'Appel",
                icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleSubmitRollCall,
                dataAction: 'edu-rollcall',
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={isRtl ? 'مؤشرات الحضور والانضباط الفوري' : isEn ? 'Live Roll Call Indicators' : 'Indicateurs Appel & Assiduité'}
        language={language}
        primaryCard={{
          label: isRtl ? 'نسبة الحضور' : isEn ? 'Attendance Rate' : 'Taux de Présence',
          count: stats.ratePercent,
          formatValue: (v) => `${v}%`,
          badgeText: `${stats.present} ${isRtl ? 'حاضر' : 'présents'}`,
          tone: 'emerald',
        }}
        secondaryCard={{
          label: isRtl ? 'إجمالي الطلبة' : isEn ? 'Enrolled Roster' : 'Effectif Séance',
          count: stats.total,
          badgeText: isSessionLocked && lockedTimestamp
            ? `${isRtl ? 'مغلق' : 'Verrouillé'} ${lockedTimestamp}${sessionChangeCount > 0 ? ` · ${sessionChangeCount} édits` : ''}`
            : sessionChangeCount > 0
            ? `${sessionChangeCount} modifications auditées`
            : `${stats.excused} ${isRtl ? 'مبرر' : 'excusés'}`,
          tone: 'terracotta',
        }}
        darkCard={{
          label: isRtl ? 'الغياب والتأخر' : isEn ? 'Absences & Late' : 'Absences & Retards',
          valueCount: stats.absent,
          valueSuffix: isRtl ? ' غائب' : ' absents',
          badgeCount: stats.late,
          badgeSuffix: isRtl ? ' متأخر' : ' retards',
          caption: isRtl ? 'متابعة فورية مع الأولياء' : 'Suivi disciplinaire & alertes parents',
        }}
      />

      <ScreenPod>
        <div className="space-y-5">
          {activeSession && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="bg-[var(--pod)] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 t-cap"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><BookOpen size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <div>
                  <span className="t-cap text-[var(--muted)] block">
                    {isRtl ? 'الفوج / الدورة' : 'Promotion'}
                  </span>
                  <span className="font-semibold text-[var(--ink)] truncate block">
                    {activeCohort?.name || activeSession.cohortName}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <div>
                  <span className="t-cap text-[var(--muted)] block">
                    {isRtl ? 'القاعة' : 'Salle'}
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {activeSession.classroomName || 'Salle Polyvalente'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <div>
                  <span className="t-cap text-[var(--muted)] block">
                    {isRtl ? 'التوقيت' : 'Horaires'}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {activeSession.startTime} — {activeSession.endTime}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <div>
                  <span className="t-cap text-[var(--muted)] block">
                    {isRtl ? 'الأستاذ المعين' : 'Formateur'}
                  </span>
                  <span className="font-semibold text-[var(--ink)] truncate block">
                    {activeSession.instructorName || currentUser?.fullName || 'Professeur Titulaire'}
                  </span>
                </div>
              </div>
            </div>
          )}

      <div
        data-sq="card"
        data-sq-border="solid"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--pod)] p-4"
      >
        {!isReadOnlyAuditor && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-sq="ctl"
              data-sq-border="none"
              disabled={effectiveLocked}
              onClick={handleMarkAllPresent}
              className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white t-small font-semibold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isRtl ? 'تحديد الكل حاضرون بلمسة واحدة' : 'Tout Marquer Présent (1 Clic)'}</span>
            </button>
            <span className="t-cap text-[var(--muted)] hidden sm:inline">
              {isRtl
                ? 'ثم انقر على الغائبين لتعديل حالتهم فورياً'
                : 'Puis basculez les 1 ou 2 absents individuellement.'}
            </span>
          </div>
        )}
        <div className="w-full sm:w-auto flex items-center gap-2">
          <div className="w-full sm:w-72">
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="relative h-10 bg-[var(--card)]"
            >
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="absolute start-3 top-3 pointer-events-none" /></span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isRtl ? 'بحث باسم الطالب أو الهاتف...' : 'Filtrer par nom ou tél...'}
                className="lbi-field w-full h-full ps-9 pe-3 bg-transparent border-0 t-small font-medium focus:outline-none"
              />
            </div>
          </div>
          {!isReadOnlyAuditor && (
            <button
              type="button"
              data-sq="ctl"
              data-sq-border="solid"
              onClick={() => setIsRollCallScannerOpen(true)}
              className="h-10 px-3 bg-[var(--card)] text-[var(--ink)] t-small font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90 shrink-0"
              title={isRtl ? 'مسح بطاقة الطالب QR / NFC' : 'Scanner Badge Étudiant QR / NFC'}
            >
              <QrCode size={16} strokeWidth={2} aria-hidden="true" />
              <span className="hidden md:inline">{isRtl ? 'مسح البطاقات' : isEn ? 'Scan Cards' : 'Scanner Badges'}</span>
            </button>
          )}
          <ListAdvancedMenuButton
            language={language}
            canResetFilters={searchQuery.trim().length > 0}
            onResetAllFilters={() => setSearchQuery('')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredStudents.map((student) => {
          const status = attendanceMap[student.id]?.status || 'present';
          return (
            <div key={student.id} className="sq-elev-card sq-elev-card-hover">
              <div
                data-sq="card"
                data-sq-border="solid"
                data-sq-stroke-w={status !== 'present' ? 2 : undefined}
                className={`p-4 transition-colors duration-200 h-full ${
                  status === 'present'
                    ? 'bg-[var(--card)] hover:bg-[var(--hover)]'
                    : status === 'absent'
                    ? 'bg-rose-50/50 dark:bg-rose-950/20 [--sq-stroke:#fda4af] dark:[--sq-stroke:rgba(136,19,55,0.6)]'
                    : status === 'late'
                    ? 'bg-amber-50/50 dark:bg-amber-950/20 [--sq-stroke:#fcd34d] dark:[--sq-stroke:rgba(120,53,15,0.6)]'
                    : 'bg-blue-50/50 dark:bg-blue-950/20 [--sq-stroke:#93c5fd] dark:[--sq-stroke:rgba(30,58,138,0.6)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      data-sq="tile"
                      data-sq-border="solid"
                      className="w-10 h-10 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-label shrink-0"
                    >
                      {student.fullName.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold t-small text-[var(--ink)] truncate">{student.fullName}</h3>
                      <p className="t-cap text-[var(--muted)] tabular-nums">
                        ID: {student.id.slice(0, 10)} {student.phone && `· ${student.phone}`}
                      </p>
                    </div>
                  </div>
                  <span className="t-small font-semibold px-2 py-1 rounded-full bg-[var(--chip)] text-[var(--atr-ink-2)] shrink-0">
                    {student.attendanceRatePercent ?? 95}% {isRtl ? 'حضور' : 'assiduité'}
                  </span>
                </div>

                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="grid grid-cols-4 gap-2 p-[3px] bg-[var(--chip)]"
                >
                  <button
                    type="button"
                    data-sq="thumb"
                    data-sq-border="none"
                    disabled={effectiveLocked}
                    onClick={() => handleSetStatus(student.id, 'present')}
                    className={`h-9 t-small font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed ${
                      status === 'present'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[var(--atr-ink-2)] hover:text-black'
                    }`}
                    title={isRtl ? 'حاضر' : 'Présent'}
                  >
                    <span>P</span>
                    <span className="t-cap hidden sm:inline">{isRtl ? 'حاضر' : 'Présent'}</span>
                  </button>
                  <button
                    type="button"
                    data-sq="thumb"
                    data-sq-border="none"
                    disabled={effectiveLocked}
                    onClick={() => handleSetStatus(student.id, 'absent')}
                    className={`h-9 t-small font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed ${
                      status === 'absent'
                        ? 'bg-rose-600 text-white'
                        : 'text-[var(--atr-ink-2)] hover:text-rose-600'
                    }`}
                    title={isRtl ? 'غائب' : 'Absent'}
                  >
                    <span>A</span>
                    <span className="t-cap hidden sm:inline">{isRtl ? 'غائب' : 'Absent'}</span>
                  </button>
                  <button
                    type="button"
                    data-sq="thumb"
                    data-sq-border="none"
                    disabled={effectiveLocked}
                    onClick={() => handleSetStatus(student.id, 'late')}
                    className={`h-9 t-small font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed ${
                      status === 'late'
                        ? 'bg-amber-600 text-white'
                        : 'text-[var(--atr-ink-2)] hover:text-amber-600'
                    }`}
                    title={isRtl ? 'متأخر' : 'En retard'}
                  >
                    <span>R</span>
                    <span className="t-cap hidden sm:inline">{isRtl ? 'تأخر' : 'Retard'}</span>
                  </button>
                  <button
                    type="button"
                    data-sq="thumb"
                    data-sq-border="none"
                    disabled={effectiveLocked}
                    onClick={() => handleSetStatus(student.id, 'excused')}
                    className={`h-9 t-small font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed ${
                      status === 'excused'
                        ? 'bg-blue-600 text-white'
                        : 'text-[var(--atr-ink-2)] hover:text-blue-600'
                    }`}
                    title={isRtl ? 'غياب مبرر' : 'Excusé'}
                  >
                    <span>E</span>
                    <span className="t-cap hidden sm:inline">{isRtl ? 'مبرر' : 'Excusé'}</span>
                  </button>
                </div>

              {status === 'absent' && (
                <div className="mt-3 pt-2.5 border-t border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between t-cap text-rose-700 dark:text-rose-300">
                  <span className="truncate">
                    {student.guardianName
                      ? `${student.guardianRelation || 'Tuteur'}: ${student.guardianName}`
                      : 'Tuteur non renseigné'}
                  </span>
                  {!isReadOnlyAuditor && (
                    <button
                      type="button"
                      data-sq="ctl-sm"
                      data-sq-border="none"
                      onClick={() => setNotifyingStudent(student)}
                      className="flex items-center gap-1 px-2 py-1 bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 font-semibold cursor-pointer transition-colors"
                    >
                      <MessageCircle size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{isRtl ? 'إشعار الولي' : "Avis d'absence"}</span>
                    </button>
                  )}
                </div>
              )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="sq-elev-card">
        <div
          data-sq="card"
          data-sq-border="solid"
          className="bg-[var(--card)] p-5 space-y-4"
        >
        <h3 className="t-small font-semibold text-[var(--muted)]">
          {isRtl ? 'دفتر المتابعة البيداغوجية للحصة' : 'Cahier de Texte & Progression du Cours'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block t-small font-semibold text-[var(--atr-ink-2)] mb-1">
              {isRtl ? 'موضوع الدرس المنجز اليوم' : 'Objectifs & Chapitre Traité'}
            </label>
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="h-10 bg-[var(--panel)]"
            >
              <input
                type="text"
                disabled={effectiveLocked}
                value={pedagogyTopic}
                onChange={(e) => setPedagogyTopic(e.target.value)}
                placeholder={
                  isRtl
                    ? 'مثال: الوحدة 4 - قواعد التراكيب والنحو...'
                    : 'Ex: Module 3 - Exercices pratiques et analyse de cas'
                }
                className="lbi-field w-full h-full px-3 bg-transparent border-0 t-small font-medium focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block t-small font-semibold text-[var(--atr-ink-2)] mb-1">
              {isRtl ? 'الواجبات المنزلية للحصة القادمة' : 'Devoirs & Consignes pour la Prochaine Séance'}
            </label>
            <div
              data-sq="ctl"
              data-sq-border="solid"
              className="h-10 bg-[var(--panel)]"
            >
              <input
                type="text"
                disabled={effectiveLocked}
                value={homeworkNotes}
                onChange={(e) => setHomeworkNotes(e.target.value)}
                placeholder={
                  isRtl ? 'مثال: إنجاز التمرين رقم 5 صفحة 42...' : 'Ex: Préparer les exercices 4 et 5 page 68'
                }
                className="lbi-field w-full h-full px-3 bg-transparent border-0 t-small font-medium focus:outline-none"
              />
            </div>
          </div>
        </div>
        </div>
      </div>
        </div>
      </ScreenPod>

      <KineticModalShell
        isOpen={Boolean(notifyingStudent) && !isReadOnlyAuditor}
        onClose={() => setNotifyingStudent(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {retainedNotifyingStudent && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center gap-2.5 px-6 py-4 border-b border-[var(--atr-divider)]">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-rose-100 text-rose-700 flex items-center justify-center shrink-0"
              >
                <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {isRtl ? 'إشعار فوري بغياب الطالب' : "Notification d'Absence Immédiate"}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <div
                data-sq="card"
                data-sq-border="none"
                className="bg-[var(--panel)] p-4 t-cap space-y-2"
              >
                <span className="t-small text-[var(--muted)] font-semibold block">
                  {isRtl ? 'نص الرسالة الموجهة للولي' : 'Aperçu du Message WhatsApp'}
                </span>
                <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed font-sans">
                  {isRtl
                    ? `السلام عليكم، نعلمكم بغياب الطالب(ة) ${retainedNotifyingStudent.fullName} اليوم في حصة [${
                        activeCohort?.name || activeSession?.cohortName
                      }]. يرجى التواصل مع إدارة المركز للتبرير.`
                    : `Bonjour, l'administration de l'académie vous informe de l'absence de l'étudiant(e) ${retainedNotifyingStudent.fullName} aujourd'hui pour la séance de [${
                        activeCohort?.name || activeSession?.cohortName
                      }].`}
                </p>
              </div>
            </div>
            <div className="shrink-0 flex justify-end gap-2.5 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => setNotifyingStudent(null)}
              >
                {isRtl ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button
                type="button"
                tone="success"
                size={40}
                leading={<Send size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => handleSendGuardianAlert(retainedNotifyingStudent)}
              >
                {isRtl ? 'إرسال عبر واتساب' : 'Envoyer WhatsApp'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <PinVerificationModal
        isOpen={isPinModalOpen && !isReadOnlyAuditor}
        onClose={() => setIsPinModalOpen(false)}
        onSuccess={() => {
          setIsPinModalOpen(false);
          setUnlockReason(
            isRtl ? 'تصحيح حضور بعد مراجعة القسم' : isEn ? 'Instructor roll-call correction' : 'Correction feuille de présence'
          );
          setIsUnlockReasonModalOpen(true);
        }}
        title={isRtl ? 'إلغاء قفل ورقة الحضور' : 'Déverrouiller la Séance'}
        description={
          isRtl
            ? 'أدخل رمز PIN لتعديل إحصائيات الحضور المسجلة'
            : "Saisissez votre code PIN pour modifier la feuille d'émargement."
        }
      />

      <KineticModalShell
        isOpen={isUnlockReasonModalOpen}
        onClose={() => setIsUnlockReasonModalOpen(false)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {isRtl ? 'سبب إلغاء القفل' : isEn ? 'Audit Reason for Unlock' : 'Motif de déverrouillage'}
            </h3>
          </div>
          <form
            id="edu-unlock-reason-form"
            onSubmit={handleConfirmUnlockReason}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            <div data-sq="ctl" data-sq-border="solid" className="h-10 bg-[var(--panel)]">
              <input
                type="text"
                required
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder={isRtl ? 'مثال: طالب وصل متأخراً' : 'Ex: Étudiant arrivé après appel'}
                className="lbi-field w-full h-full px-3 bg-transparent border-0 t-small font-medium focus:outline-none"
              />
            </div>
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsUnlockReasonModalOpen(false)}>
              {isRtl ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button type="submit" form="edu-unlock-reason-form" tone="accent" size={40}>
              {isRtl ? 'تأكيد وفتح القفل' : 'Déverrouiller'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {isRollCallScannerOpen && !isReadOnlyAuditor && (
        <UniversalCameraScannerModal
          isOpen={isRollCallScannerOpen}
          onClose={() => setIsRollCallScannerOpen(false)}
          continuous
          title={isRtl ? 'تسجيل الحضور السريع · بطاقات الطلبة' : isEn ? 'Roll-Call Badge Scanner' : 'Appel Rapide · Scan Badges Étudiants'}
        />
      )}
    </div>
  );
};
