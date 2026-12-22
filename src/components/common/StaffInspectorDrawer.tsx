import React, { useState, useMemo } from 'react';
import {
  Edit,
  Lock,
  PauseCircle,
  Plane,
  AlertTriangle,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  Clock,
  BadgeCheck,
  Briefcase,
} from 'lucide-react';
import { StaffMember, BusinessCategory } from '../../types/index';
import {
  useAtriumSelector,
  shallowEqualObjects,
  useAtriumActions,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../services/store';
import {
  canViewSensitivePayroll,
  computeStaffAttendanceScore,
  getCategoryPerformanceMetricLabel,
  getEffectiveUserRole,
} from '../../utils/staffRules';
import { getScreenAccessMode, type RolePermissionState } from '../../utils/routePermissions';
import { getRoleDefinition } from '../../utils/roleCatalog';
import { formatMoney } from '../../utils/rules';
import {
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
  buildBranchesByIdMap,
  resolveRecordBranch,
  extractInitials,
  computeInitialsColor,
} from '../ui/kinetic';

interface StaffInspectorDrawerProps {
  staff: StaffMember | null;
  allStaff?: StaffMember[];
  openerElement?: HTMLElement | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectStaff?: (staff: StaffMember) => void;
  onEdit?: (staff: StaffMember) => void;
  currentCategory: BusinessCategory | string;
}

export const StaffInspectorDrawer: React.FC<StaffInspectorDrawerProps> = React.memo(({
  staff,
  allStaff = [],
  openerElement,
  isOpen,
  onClose,
  onSelectStaff,
  onEdit,
  currentCategory,
}) => {
  const storeSlice = useAtriumSelector(
    (s) => ({
      branches: s.branches,
      accountId: s.account?.id || null,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      currentUser: s.currentUser,
      staffAttendanceLogs: s.staffAttendanceLogs || [],
      language: s.language,
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
    }),
    shallowEqualObjects
  );
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);

  const {
    freezeStaffMember,
    vacationStaffMember,
    terminateStaffMember,
    deleteStaffMember,
    punchStaffAttendance,
    updateStaffMember,
  } = useAtriumActions();

  const isAr = storeSlice.language === 'ar';
  const isEn = storeSlice.language === 'en';

  const effectiveRole = useMemo(
    () =>
      getEffectiveUserRole(currentCategory, {
        currentUser: storeSlice.currentUser,
        activePmRole: storeSlice.activePmRole,
        activeGarageRole: storeSlice.activeGarageRole,
        activeRealEstateRole: storeSlice.activeRealEstateRole,
        activeManufacturingRole: storeSlice.activeManufacturingRole,
        activeLegalRole: storeSlice.activeLegalRole,
        activeLogisticsRole: storeSlice.activeLogisticsRole,
        activeContractorRole: storeSlice.activeContractorRole,
        activeAgriRole: storeSlice.activeAgriRole,
        activeMembershipRole: storeSlice.activeMembershipRole,
        activeAppointmentRole: storeSlice.activeAppointmentRole,
        activePosRole: storeSlice.activePosRole,
        activeEducationRole: storeSlice.activeEducationRole,
        activeTradingRole: storeSlice.activeTradingRole,
        activeMedicalRole: storeSlice.activeMedicalRole,
        activeRentalRole: storeSlice.activeRentalRole,
        activeFreelanceRole: storeSlice.activeFreelanceRole,
      }),
    [currentCategory, storeSlice]
  );

  const permissionState: RolePermissionState = useMemo(
    () => ({
      currentUser: storeSlice.currentUser,
      accountId: storeSlice.accountId,
      businessId: storeSlice.currentBusinessId,
      branchId: storeSlice.currentBranchId,
      activeScreen: 'staff',
      activePmRole: storeSlice.activePmRole,
      activeGarageRole: storeSlice.activeGarageRole,
      activeRealEstateRole: storeSlice.activeRealEstateRole,
      activeManufacturingRole: storeSlice.activeManufacturingRole,
      activeLegalRole: storeSlice.activeLegalRole,
      activeLogisticsRole: storeSlice.activeLogisticsRole,
      activeContractorRole: storeSlice.activeContractorRole,
      activeAgriRole: storeSlice.activeAgriRole,
      activeMembershipRole: storeSlice.activeMembershipRole,
      activeAppointmentRole: storeSlice.activeAppointmentRole,
      activePosRole: storeSlice.activePosRole,
      activeEducationRole: storeSlice.activeEducationRole,
      activeTradingRole: storeSlice.activeTradingRole,
      activeMedicalRole: storeSlice.activeMedicalRole,
      activeRentalRole: storeSlice.activeRentalRole,
      activeFreelanceRole: storeSlice.activeFreelanceRole,
      businessConfig: currentBusinessConfig,
    }),
    [storeSlice, currentBusinessConfig]
  );

  const isOwnerViewer = canViewSensitivePayroll(effectiveRole, currentCategory);
  const canEdit = getScreenAccessMode(currentCategory, permissionState, 'staff') === 'full';
  const metricLabel = useMemo(() => getCategoryPerformanceMetricLabel(currentCategory), [currentCategory]);

  const branchesById = useMemo(
    () => buildBranchesByIdMap(storeSlice.branches),
    [storeSlice.branches]
  );
  const currentBranch = useMemo(
    () =>
      storeSlice.branches?.find((b) => b.id === storeSlice.currentBranchId) ||
      storeSlice.branches?.[0],
    [storeSlice.branches, storeSlice.currentBranchId]
  );

  const staffBranch = useMemo(
    () =>
      staff
        ? resolveRecordBranch(staff, branchesById, currentBranch, storeSlice.language)
        : null,
    [staff, branchesById, currentBranch, storeSlice.language]
  );

  const getStatusClass = (status?: string) => {
    switch (status) {
      case 'frozen':
        return 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
      case 'vacation':
      case 'on_leave':
        return 'bg-[var(--info-bg)] text-[var(--info-fg)]';
      case 'terminated':
        return 'bg-[var(--danger-bg)] text-[var(--danger-fg)]';
      case 'active':
      default:
        return 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
    }
  };

  const getStatusLabel = (status?: string) => {
    switch (status) {
      case 'frozen':
        return isAr ? 'معلق / مجمد' : isEn ? 'Paused' : 'Suspendu';
      case 'vacation':
      case 'on_leave':
        return isAr ? 'في عطلة' : isEn ? 'On Leave' : 'En congé';
      case 'terminated':
        return isAr ? 'منتهي العقد' : isEn ? 'Terminated' : 'Fin de contrat';
      case 'active':
      default:
        return isAr ? 'نشط' : isEn ? 'Active' : 'Actif';
    }
  };

  const handleLifecycleAction = (action: 'freeze' | 'vacation' | 'terminate', targetId: string) => {
    try {
      if (action === 'freeze') freezeStaffMember(targetId);
      else if (action === 'vacation') vacationStaffMember(targetId);
      else if (action === 'terminate') terminateStaffMember(targetId);
    } catch (e: any) {
      showToast({
        type: 'warning',
        title: isAr ? 'تعذر إتمام العملية' : isEn ? 'Operation Restricted' : 'Action refusée',
        message: e.message || 'Action impossible.',
      });
    }
  };

  const handleCopyToast = (text: string) => {
    showToast({
      type: 'success',
      title: isAr ? 'تم النسخ' : isEn ? 'Copied' : 'Copié',
      message: text,
    });
  };

  const tabs = useMemo(
    () => [
      { id: 'overview', label: isAr ? 'نظرة عامة' : isEn ? 'Overview' : 'Aperçu & Profil' },
      { id: 'access', label: isAr ? 'الحضور والبادج' : isEn ? 'Attendance & NFC' : 'Pointage & Accès' },
      { id: 'payroll', label: isAr ? 'العقد والراتب' : isEn ? 'Contract & Payroll' : 'Contrat & Paie' },
    ],
    [isAr, isEn]
  );

  return (
    <>
      <KineticSlideOverInspector<StaffMember>
        isOpen={isOpen}
        item={staff}
        allItems={allStaff}
        keyExtractor={(s) => s.id}
        openerElement={openerElement}
        language={storeSlice.language}
        title={staff?.fullName || (isAr ? 'عضو الفريق' : isEn ? 'Staff Member' : 'Collaborateur')}
        subtitle={staff?.id ? `ID: ${staff.id.slice(0, 8).toUpperCase()}` : 'ID: —'}
        avatarText={staff ? extractInitials(staff.fullName) : 'ST'}
        avatarColor={staff ? computeInitialsColor(staff.fullName) : 'var(--pri)'}
        branchName={staffBranch?.name}
        statusLabel={getStatusLabel(staff?.status)}
        statusClassName={getStatusClass(staff?.status)}
        headerPills={
          staff ? (
            <>
              <span className="pill inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small bg-[var(--atr-hl)] text-[var(--brand-text)] truncate max-w-full">
                {(() => {
                  const langKey: 'fr' | 'en' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';
                  const def = staff.role ? getRoleDefinition(currentCategory, staff.role) : undefined;
                  const roleLabel = def ? def.label[langKey] : staff.role || 'Staff';
                  return staff.customJobTitle ? `${roleLabel} · ${staff.customJobTitle}` : roleLabel;
                })()}
              </span>
              {staff.status === 'active' && (
                <span className="pill inline-flex items-center gap-[var(--pill-gap,6px)] h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small bg-[var(--ok-bg)] text-[var(--ok-fg)]">
                  <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                  {isAr ? 'في الخدمة' : isEn ? 'In Service' : 'En Poste'}
                </span>
              )}
            </>
          ) : null
        }
        tabs={tabs}
        onClose={onClose}
        onSelectItem={onSelectStaff}
        onDelete={
          canEdit && staff
            ? (target) => {
                deleteStaffMember(target.id);
                onClose();
              }
            : undefined
        }
        holdToDelete={canEdit}
        renderBody={(activeStaff, activeTab, entranceEpoch) => {
          const computedAttendanceScore = computeStaffAttendanceScore(
            activeStaff.id,
            storeSlice.staffAttendanceLogs,
            activeStaff.attendanceLogs || []
          );
          const perfScore =
            typeof activeStaff.performance?.scorePercentage === 'number'
              ? activeStaff.performance.scorePercentage
              : computedAttendanceScore;
          const perfLabel = isAr ? metricLabel.labelAr : isEn ? metricLabel.labelEn : metricLabel.labelFr;
          const contractLabel = (activeStaff.contractType || activeStaff.recruitmentType || '').toUpperCase() || '—';

          if (activeTab === 'access') {
            const liveStaffLogs = storeSlice.staffAttendanceLogs.filter((l) => l.staffId === activeStaff.id);
            const recentLogs = (liveStaffLogs.length > 0 ? liveStaffLogs : activeStaff.attendanceLogs || []).slice(0, 4);
            return (
              <>
                <InspectorSection
                  index={0}
                  title={isAr ? 'البصمة والبادج' : isEn ? 'Badge & Check-In' : 'Badge & Pointage'}
                >
                  <div className="flex flex-col gap-[var(--s3,12px)]">
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'رقم البادج' : isEn ? 'NFC Badge' : 'Badge'}
                        value={activeStaff.badgeToken || activeStaff.cardId || '—'}
                        copyText={activeStaff.badgeToken || activeStaff.cardId}
                        onCopied={handleCopyToast}
                      />
                      <InspectorKeyValue
                        label={isAr ? 'حالة الحضور' : isEn ? 'Attendance Today' : 'Statut du jour'}
                        value={
                          activeStaff.isClockedInToday
                            ? activeStaff.lastClockInTime
                              ? `${isAr ? 'حاضر' : isEn ? 'Clocked In' : 'Présent'} · ${activeStaff.lastClockInTime}`
                              : isAr
                              ? 'حاضر'
                              : isEn
                              ? 'Clocked In'
                              : 'Présent'
                            : isAr
                            ? 'غير مسجل'
                            : isEn
                            ? 'Not Clocked In'
                            : 'Non pointé'
                        }
                        tone={activeStaff.isClockedInToday ? 'ok' : 'default'}
                      />
                      <InspectorKeyValue
                        label={perfLabel}
                        value={activeStaff.performance?.kpiValue ?? (perfScore != null ? `${perfScore}%` : '—')}
                        tone={perfScore != null ? 'ok' : 'default'}
                        isLast
                      />
                      {perfScore != null && (
                        <InspectorProgressBar
                          percent={perfScore}
                          tone="ok"
                          animateKey={`${activeStaff.id}-${entranceEpoch}`}
                        />
                      )}
                    </InspectorCard>
                    {canEdit && (
                      <InspectorWideButton
                        label={
                          activeStaff.isClockedInToday
                            ? isAr
                              ? 'تسجيل الخروج الآن'
                              : isEn
                              ? 'Clock Out Now'
                              : 'Pointer la sortie'
                            : isAr
                            ? 'تسجيل الحضور الآن'
                            : isEn
                            ? 'Clock In Now'
                            : "Pointer l'entrée"
                        }
                        icon={<Clock size={16} strokeWidth={2} aria-hidden="true" />}
                        tone={activeStaff.isClockedInToday ? 'dark' : 'accent'}
                        onClick={() => punchStaffAttendance(activeStaff.id)}
                      />
                    )}
                  </div>
                </InspectorSection>

                <InspectorSection
                  index={1}
                  title={isAr ? 'سجل الحضور الأخير' : isEn ? 'Recent Punches' : 'Pointages récents'}
                >
                  <InspectorCard>
                    {recentLogs.length > 0 ? (
                      recentLogs.map((log, i, arr) => (
                        <InspectorListItem
                          key={log.id || String(i)}
                          title={
                            log.type === 'in'
                              ? isAr
                                ? 'تسجيل دخول'
                                : isEn
                                ? 'Check-In'
                                : 'Entrée poste'
                              : isAr
                              ? 'تسجيل خروج'
                              : isEn
                              ? 'Check-Out'
                              : 'Sortie poste'
                          }
                          subtitle={(log.timestamp || '').replace('T', ' · ').slice(0, 18) || '—'}
                          badge={{
                            label:
                              log.type === 'in'
                                ? isAr
                                  ? 'مسجل'
                                  : isEn
                                  ? 'Logged'
                                  : 'Validé'
                                : isAr
                                ? 'خروج'
                                : isEn
                                ? 'Out'
                                : 'Sortie',
                            tone: log.type === 'in' ? 'ok' : 'neutral',
                          }}
                          isLast={i === arr.length - 1}
                        />
                      ))
                    ) : (
                      <div className="px-4 py-5 text-center t-small text-[var(--muted)]">
                        {isAr
                          ? 'لا توجد سجلات حضور مسجلة لهذا الموظف بعد.'
                          : isEn
                          ? 'No attendance punches recorded yet.'
                          : 'Aucun pointage enregistré pour le moment.'}
                      </div>
                    )}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (activeTab === 'payroll') {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={isAr ? 'التعويض الشهري' : isEn ? 'Monthly Compensation' : 'Rémunération mensuelle'}
                >
                  {isOwnerViewer ? (
                    <InspectorBigStat
                      value={`${formatMoney(activeStaff.salary || 0)} DZD`}
                      tone="accent"
                      caption={`${contractLabel} · ${isAr ? 'يوم الدفع' : isEn ? 'Payday' : 'Versement le'} ${activeStaff.paymentDay || 28}`}
                    />
                  ) : (
                    <InspectorCard>
                      <div className="py-[var(--s5,20px)] text-center flex flex-col items-center gap-[var(--s2,8px)]">
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--text-2)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                        <p className="t-small font-semibold text-[var(--text-1)]">
                          {isAr ? 'بيانات مقيدة للإدارة' : isEn ? 'Restricted Compensation Data' : 'Données salariales restreintes'}
                        </p>
                      </div>
                    </InspectorCard>
                  )}
                </InspectorSection>

                <InspectorSection
                  index={1}
                  title={isAr ? 'تفاصيل العقد والدفع' : isEn ? 'Contract & Payment Details' : 'Contrat & Règlement'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'نوع العقد' : isEn ? 'Contract Type' : 'Type de contrat'}
                      value={contractLabel}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement'}
                      value={
                        activeStaff.paymentMethod === 'ccp'
                          ? activeStaff.ccpNumber || 'CCP'
                          : activeStaff.paymentMethod === 'bank_transfer'
                          ? activeStaff.bankRib || 'RIB'
                          : isAr
                          ? 'نقداً'
                          : isEn
                          ? 'Cash'
                          : 'Espèces'
                      }
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الموقع المخصص' : isEn ? 'Assigned Station' : 'Poste assigné'}
                      value={activeStaff.chairOrStudio || staffBranch?.name || '—'}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                {canEdit && (
                  <InspectorSection
                    index={2}
                    title={isAr ? 'إجراءات العقد' : isEn ? 'Lifecycle Actions' : 'Gestion du contrat'}
                  >
                    <InspectorQuickActions
                      actions={[
                        {
                          id: 'freeze',
                          label: isAr ? 'تجميد' : isEn ? 'Pause' : 'Suspendre accès',
                          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-warn)]"><PauseCircle size={16} strokeWidth={2} aria-hidden="true" /></span>,
                          disabled: activeStaff.status === 'frozen',
                          onClick: () => handleLifecycleAction('freeze', activeStaff.id),
                        },
                        {
                          id: 'leave',
                          label: isAr ? 'عطلة' : isEn ? 'Leave' : 'Mettre en congé',
                          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Plane size={16} strokeWidth={2} aria-hidden="true" /></span>,
                          disabled: activeStaff.status === 'vacation' || activeStaff.status === 'on_leave',
                          onClick: () => handleLifecycleAction('vacation', activeStaff.id),
                        },
                        {
                          id: 'end',
                          label: isAr ? 'إنهاء العقد' : isEn ? 'Terminate' : 'Fin de contrat',
                          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><AlertTriangle size={16} strokeWidth={2} aria-hidden="true" /></span>,
                          disabled: activeStaff.status === 'terminated',
                          onClick: () => handleLifecycleAction('terminate', activeStaff.id),
                        },
                      ]}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          const quickActions = [
            ...(canEdit
              ? [
                  {
                    id: 'punch',
                    label: isAr ? 'تسجيل الحضور' : isEn ? 'Clock In' : 'Pointer présence',
                    icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
                    primary: true,
                    onClick: () => punchStaffAttendance(activeStaff.id),
                  },
                  ...(onEdit
                    ? [
                        {
                          id: 'edit',
                          label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
                          onClick: () => onEdit(activeStaff),
                        },
                      ]
                    : []),
                  {
                    id: 'leave',
                    label: isAr ? 'عطلة' : isEn ? 'Set Leave' : 'Congé',
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Plane size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                    disabled: activeStaff.status === 'vacation' || activeStaff.status === 'on_leave',
                    onClick: () => handleLifecycleAction('vacation', activeStaff.id),
                  },
                  {
                    id: 'freeze',
                    label: isAr ? 'تجميد' : isEn ? 'Pause' : 'Suspendre',
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-warn)]"><PauseCircle size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                    disabled: activeStaff.status === 'frozen',
                    onClick: () => handleLifecycleAction('freeze', activeStaff.id),
                  },
                ]
              : [
                  {
                    id: 'badge',
                    label: isAr ? 'البادج' : isEn ? 'Verified' : 'Badge actif',
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><BadgeCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                    onClick: () =>
                      handleCopyToast(
                        activeStaff.badgeToken || activeStaff.cardId || activeStaff.id.slice(0, 8)
                      ),
                  },
                ]),
          ];

          return (
            <>
              <InspectorSection
                index={0}
                title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}
              >
                <InspectorQuickActions actions={quickActions} />
              </InspectorSection>

              <InspectorSection index={1}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'الوظيفة' : isEn ? 'Role' : 'Poste / Fonction'}
                    icon={<Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={
                      activeStaff.customJobTitle
                        ? `${activeStaff.role || 'Staff'} · ${activeStaff.customJobTitle}`
                        : activeStaff.role || 'Staff'
                    }
                  />
                  <InspectorKeyValue
                    label={isAr ? 'العقد' : isEn ? 'Contract' : 'Contrat'}
                    value={contractLabel}
                    tone="accent"
                  />
                  <InspectorKeyValue
                    label={isAr ? 'حضور اليوم' : isEn ? 'Today' : 'Présence du jour'}
                    value={
                      activeStaff.isClockedInToday
                        ? `${isAr ? 'حاضر' : isEn ? 'Clocked In' : 'Présent'}${activeStaff.lastClockInTime ? ` · ${activeStaff.lastClockInTime}` : ''}`
                        : isAr
                        ? 'غير مسجل'
                        : isEn
                        ? 'Pending'
                        : 'Non pointé'
                    }
                    tone={activeStaff.isClockedInToday ? 'ok' : 'default'}
                  />
                  <InspectorKeyValue
                    label={perfLabel}
                    value={activeStaff.performance?.kpiValue ?? (perfScore != null ? `${perfScore}%` : '—')}
                    tone={perfScore != null ? 'ok' : 'default'}
                    isLast
                  />
                  {perfScore != null && (
                    <InspectorProgressBar
                      percent={perfScore}
                      tone="ok"
                      animateKey={`${activeStaff.id}-${entranceEpoch}`}
                    />
                  )}
                </InspectorCard>
              </InspectorSection>

              <InspectorSection
                index={2}
                title={isAr ? 'الاتصال والطوارئ' : isEn ? 'Contact & Emergency' : 'Contact & Coordonnées'}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone'}
                    icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={activeStaff.phoneNumber || '—'}
                    copyText={activeStaff.phoneNumber}
                    onCopied={handleCopyToast}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'البريد' : isEn ? 'Email' : 'E-mail'}
                    icon={<Mail size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={activeStaff.email || '—'}
                    copyText={activeStaff.email}
                    onCopied={handleCopyToast}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'العنوان' : isEn ? 'Address' : 'Adresse'}
                    icon={<MapPin size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={activeStaff.address || staffBranch?.name || '—'}
                    mono={false}
                    isLast={!activeStaff.emergencyContactName}
                  />
                  {activeStaff.emergencyContactName && (
                    <InspectorKeyValue
                      label={isAr ? 'الطوارئ' : isEn ? 'Emergency' : 'Contact urgence'}
                      value={`${activeStaff.emergencyContactName} (${activeStaff.emergencyContactPhone || '—'})`}
                      mono={false}
                      tone="danger"
                      isLast
                    />
                  )}
                </InspectorCard>
              </InspectorSection>

              <InspectorSection
                index={3}
                title={isAr ? 'ملاحظات الموارد البشرية' : isEn ? 'HR Notes' : 'Notes RH & suivi'}
              >
                <InspectorNotesField
                  ariaLabel={isAr ? 'ملاحظات الموارد البشرية' : isEn ? 'HR Notes' : 'Notes RH'}
                  value={activeStaff.notes || ''}
                  placeholder={
                    isAr
                      ? 'أضف ملاحظة إدارية حول هذا الموظف…'
                      : isEn
                      ? 'Add internal note for this staff member…'
                      : 'Ajouter une note RH relative à ce collaborateur…'
                  }
                  onSave={
                    canEdit
                      ? (nextNotes) => {
                          updateStaffMember(activeStaff.id, { notes: nextNotes });
                        }
                      : undefined
                  }
                />
              </InspectorSection>
            </>
          );
        }}
      />
    </>
  );
});

StaffInspectorDrawer.displayName = 'StaffInspectorDrawer';
