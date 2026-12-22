import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Edit, Eye, Trash2, CheckCircle2, Pin, QrCode } from 'lucide-react';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import {
  ScreenPod,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  resolveRecordBranch,
  extractInitials,
  computeInitialsColor,
} from '../../ui/kinetic';
import { StaffHeaderTray } from './StaffHeaderTray';
import { StaffActionToolbar } from './StaffActionToolbar';
import { QuickPointageModal } from './QuickPointageModal';
import { StaffModal } from '../../modals/StaffModal';
import { StaffInspectorDrawer } from '../StaffInspectorDrawer';
import { StaffMember, BusinessCategory } from '../../../types/index';
import { useStaffFoundation } from './useStaffFoundation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { formatMoney } from '../../../utils/rules';
import { AccessRestrictedView } from '../AccessRestrictedView';
import {
  ClientSmartPassModal,
  type ClientSmartPassSubject,
} from '../autoid/ClientSmartPassModal';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmCredentialsFromState,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { getRoleDefinition } from '../../../utils/roleCatalog';
import { computeStaffAttendanceScore } from '../../../utils/staffRules';

export interface StandardStaffScreenProps {
  foundation: ReturnType<typeof useStaffFoundation>;
  category: BusinessCategory | string;
  columns: ColumnDefinition<StaffMember>[];
  categoryTitle: string;
  headerTitle?: string;
  headerIcon?: React.ReactNode;
  newStaffButtonLabel: string;
}

export const StandardStaffScreen: React.FC<StandardStaffScreenProps> = React.memo(({
  foundation,
  category,
  columns,
  categoryTitle,
  headerTitle,
  headerIcon,
  newStaffButtonLabel,
}) => {
  const { isAr, isEn, language } = foundation;
  const crmCredentials = useAtriumSelector(selectCurrentCrmCredentialsFromState);
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const staffAttendanceLogs = useAtriumSelector((s) => s.staffAttendanceLogs || []);
  const capabilities = React.useMemo(
    () => resolveCategoryCapabilities(category, foundation.effectiveRole, currentBusinessConfig),
    [category, foundation.effectiveRole, currentBusinessConfig]
  );
  const { upsertCrmCredential, revokeCrmCredential } = useAtriumActions();
  const [badgeStaff, setBadgeStaff] = useState<StaffMember | null>(null);
  const [batchBadgeStaff, setBatchBadgeStaff] = useState<StaffMember[] | null>(null);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent).detail as { entityId?: string; tokenType?: string } | undefined;
      if (!detail?.entityId || (detail.tokenType && detail.tokenType !== 'staff')) return;
      const hit = foundation.facilityStaff.find(
        (s) => s.id === detail.entityId || s.cardId === detail.entityId || s.badgeToken === detail.entityId
      );
      if (hit) {
        foundation.handleOpenDrawer(hit);
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [foundation]);

  const { showSkeleton, isOffline, isTimedOut, retry } = useSkeletonLoading({
    isLoading: foundation.isSyncing || foundation.networkMode === 'force_skeleton',
    hasCachedData: foundation.facilityStaff.length > 0,
  });

  const viewTransition = useTabTransition(foundation.viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const getStaffStatusMeta = useCallback(
    (status?: string): { label: string; variant: KineticRowData['statusVariant'] } => {
      switch (status) {
        case 'frozen':
          return {
            label: isAr ? 'موقف مؤقتاً' : isEn ? 'Paused' : 'Suspendu',
            variant: 'warning',
          };
        case 'vacation':
        case 'on_leave':
          return {
            label: isAr ? 'في عطلة' : isEn ? 'On Leave' : 'En congé',
            variant: 'info',
          };
        case 'terminated':
          return {
            label: isAr ? 'منتهي' : isEn ? 'Ended' : 'Archivé',
            variant: 'blocked',
          };
        case 'active':
        default:
          return {
            label: isAr ? 'نشط' : isEn ? 'Active' : 'Actif',
            variant: 'active',
          };
      }
    },
    [isAr, isEn]
  );

  const getRowMeta = useCallback(
    (s: StaffMember): Partial<KineticRowData> => {
      const branch = resolveRecordBranch(s, foundation.branchesById, foundation.currentBranch, language);
      const st = getStaffStatusMeta(s.status);
      const contractType = (s.contractType || s.recruitmentType || '').toUpperCase() || '—';
      const computedScore = computeStaffAttendanceScore(
        s.id,
        staffAttendanceLogs,
        s.attendanceLogs || []
      );
      const effectiveScore =
        typeof s.performance?.scorePercentage === 'number'
          ? s.performance.scorePercentage
          : computedScore;
      const score = s.performance?.kpiValue || (effectiveScore != null ? `${effectiveScore}%` : '—');
      const salaryDisplay = foundation.isOwnerViewer
        ? `${formatMoney(s.salary || 0)} DZD`
        : s.badgeToken || s.cardId || contractType;

      const langKey: 'fr' | 'en' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';
      const roleDef = s.role ? getRoleDefinition(category, s.role) : undefined;
      const resolvedRoleLabel = roleDef ? roleDef.label[langKey] : s.role || contractType;
      const roleDisplay = s.customJobTitle
        ? `${resolvedRoleLabel} · ${s.customJobTitle}`
        : resolvedRoleLabel;

      return {
        title: s.fullName,
        subline: s.phoneNumber || s.email || roleDisplay,
        avatarText: extractInitials(s.fullName),
        avatarColor: computeInitialsColor(s.fullName),
        categoryLabel: roleDisplay,
        statusLabel: st.label,
        statusVariant: st.variant,
        metricPrimary: foundation.isOwnerViewer ? `${formatMoney(s.salary || 0)} DZD` : String(score),
        metricSecondary: s.isClockedInToday
          ? s.lastClockInTime
            ? isAr
              ? `حاضر · ${s.lastClockInTime}`
              : isEn
              ? `In · ${s.lastClockInTime}`
              : `Pointé · ${s.lastClockInTime}`
            : isAr
            ? 'حاضر'
            : isEn
            ? 'In'
            : 'Pointé'
          : contractType,
        branchName: branch.name,
        branchCode: branch.code,
        isPinned: foundation.pinnedStaffIds.has(s.id),
        detailCol1: {
          heading: isAr ? 'بيانات الاتصال والوظيفة' : isEn ? 'Contact & Role' : 'Contact & Poste',
          primaryText: s.phoneNumber || '—',
          secondaryText: s.email || roleDisplay || '—',
          tertiaryText: s.badgeToken ? `NFC: ${s.badgeToken}` : branch.name,
        },
        detailCol2: {
          heading: isAr ? 'العقد والراتب' : isEn ? 'Contract & Pay' : 'Contrat & Paie',
          primaryText: `${contractType} · ${salaryDisplay}`,
          secondaryText: s.chairOrStudio
            ? `${isAr ? 'الموقع:' : isEn ? 'Station:' : 'Poste :'} ${s.chairOrStudio}`
            : undefined,
          tertiaryText: s.isClockedInToday
            ? s.lastClockInTime
              ? isAr
                ? `حاضر (${s.lastClockInTime})`
                : isEn
                ? `Present (${s.lastClockInTime})`
                : `Présent (${s.lastClockInTime})`
              : isAr
              ? 'حاضر'
              : isEn
              ? 'Present'
              : 'Présent'
            : isAr
            ? 'غير مسجل اليوم'
            : isEn
            ? 'Not clocked in'
            : "Non pointé aujourd'hui",
        },
        detailCol3: {
          heading: isAr ? 'الأداء والملاحظات' : isEn ? 'Performance & Notes' : 'Performance & Notes',
          primaryText: `${isAr ? 'مؤشر الأداء' : isEn ? 'Score' : 'Score'} · ${score}`,
          secondaryText:
            s.notes ||
            (s.address
              ? s.address
              : isAr
              ? 'سجل نشط متوافق مع البصمة'
              : isEn
              ? 'Active NFC profile'
              : 'Profil collaborateur actif'),
        },
      };
    },
    [foundation.branchesById, foundation.currentBranch, foundation.isOwnerViewer, staffAttendanceLogs, language, getStaffStatusMeta, isAr, isEn]
  );

  const getFanActions = useCallback(
    (s: StaffMember): KineticRowFanAction[] => {
      const acts: KineticRowFanAction[] = [
        ...(capabilities.supportsStaffBadgeCard
          ? [
              {
                id: 'badge',
                label: isAr ? 'بطاقة الموظف' : isEn ? 'Smart Badge' : 'Badge QR/NFC',
                icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => setBadgeStaff(s),
              },
            ]
          : []),
      ];
      if (foundation.canCreate) {
        acts.push({
          id: 'punch',
          label: isAr ? 'تسجيل الحضور' : isEn ? 'Clock In / Out' : 'Pointer entrée/sortie',
          icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => foundation.handlePunchPointage(s.id),
        });
        acts.push({
          id: 'edit',
          label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => foundation.handleOpenEdit(s),
        });
        acts.push({
          id: 'del',
          label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => foundation.handleDeleteStaff(s),
        });
      }
      return acts;
    },
    [foundation, isAr, isEn, capabilities.supportsStaffBadgeCard]
  );

  const getDetailActions = useCallback(
    (s: StaffMember): KineticDetailAction[] => {
      const acts: KineticDetailAction[] = [
        {
          id: 'view',
          label: isAr ? 'عرض الملف' : isEn ? 'Full Profile' : 'Fiche complète',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => foundation.handleOpenDrawer(s),
        },
        ...(capabilities.supportsStaffBadgeCard
          ? [
              {
                id: 'badge',
                label: isAr ? 'بطاقة QR/NFC' : isEn ? 'Smart Badge' : 'Badge Smart Pass',
                icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => setBadgeStaff(s),
              },
            ]
          : []),
        ...(foundation.canCreate
          ? [
              {
                id: 'punch',
                label: s.isClockedInToday
                  ? isAr
                    ? 'خروج'
                    : isEn
                    ? 'Clock Out'
                    : 'Sortie'
                  : isAr
                  ? 'دخول'
                  : isEn
                  ? 'Clock In'
                  : 'Pointer',
                icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => foundation.handlePunchPointage(s.id),
              },
            ]
          : []),
        {
          id: 'pin',
          label: foundation.pinnedStaffIds.has(s.id)
            ? isAr ? 'إلغاء التثبيت' : isEn ? 'Unpin' : 'Détacher'
            : isAr ? 'تثبيت' : isEn ? 'Pin' : 'Épingler',
          icon: <Pin size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => {
            const next = new Set(foundation.pinnedStaffIds);
            if (next.has(s.id)) next.delete(s.id);
            else next.add(s.id);
            foundation.setPinnedStaffIds(next);
          },
        },
      ];
      if (foundation.canCreate) {
        acts.push({
          id: 'edit',
          label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => foundation.handleOpenEdit(s),
        });
        acts.push({
          id: 'del',
          label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
          onClick: () => foundation.handleDeleteStaff(s),
        });
      }
      return acts;
    },
    [foundation, isAr, isEn, capabilities.supportsStaffBadgeCard]
  );

  if (!foundation.hasAccess) {
    return (
      <AccessRestrictedView
        attemptedScreen="staff"
        category={String(category)}
        effectiveRole={foundation.effectiveRole}
      />
    );
  }

  if (showSkeleton && (foundation.facilityStaff.length === 0 || foundation.networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        viewMode={foundation.viewMode}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '140px' },
          { width: '1.5*', minWidth: '110px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={150}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={foundation.retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="w-full flex flex-col gap-[var(--ph-mb,24px)] animate-in fade-in duration-200 relative">
      <StaffHeaderTray
        totalStaffCount={foundation.facilityStaff.length}
        activeCount={foundation.activeCount}
        onLeaveCount={foundation.onLeaveCount}
        frozenCount={foundation.frozenCount}
        presentPercentage={foundation.presentPercentage}
        todayPresentCount={foundation.todayPresentCount}
        totalMonthlyPayroll={foundation.totalMonthlyPayroll}
        isOwnerViewer={foundation.isOwnerViewer}
        metricLabel={foundation.metricLabel}
        language={language}
        categoryTitle={categoryTitle}
        headerTitle={headerTitle || (isAr ? 'الفريق' : isEn ? 'Team' : 'Équipe')}
        headerIcon={headerIcon}
        onOpenCreate={foundation.handleOpenCreate}
        canCreate={foundation.canCreate}
        newStaffButtonLabel={newStaffButtonLabel}
        statusFilter={foundation.statusFilter}
        onStatusFilterChange={foundation.setStatusFilter}
      />

      <ScreenPod>
        <StaffActionToolbar
          title={categoryTitle}
          searchQuery={foundation.searchQuery}
          onSearchChange={foundation.setSearchQuery}
          statusFilter={foundation.statusFilter}
          onStatusFilterChange={foundation.setStatusFilter}
          viewMode={foundation.viewMode}
          onViewModeChange={foundation.setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onOpenCreate={foundation.handleOpenCreate}
          onOpenPointage={
            foundation.canCreate ? () => foundation.setIsPointageScannerOpen(true) : undefined
          }
          canCreate={foundation.canCreate}
          language={language}
          newStaffButtonLabel={newStaffButtonLabel}
          branchFilter={foundation.branchFilter}
          onBranchFilterChange={foundation.setBranchFilter}
          contractFilter={foundation.contractFilter}
          onContractFilterChange={foundation.setContractFilter}
          branches={foundation.branches}
          isFilterModalOpen={foundation.isFilterModalOpen}
          onToggleFilterModal={() => foundation.setIsFilterModalOpen((p) => !p)}
          onCloseFilterModal={() => foundation.setIsFilterModalOpen(false)}
          onResetFilters={foundation.handleResetFilters}
          onExportCsv={foundation.handleExportCsv}
          totalCount={foundation.facilityStaff.length}
          filteredCount={foundation.filteredStaff.length}
          activeCount={foundation.activeCount}
          onLeaveCount={foundation.onLeaveCount}
          frozenCount={foundation.frozenCount}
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
        <UniversalDataCollection
          data={foundation.filteredStaff}
          columns={columns}
          keyExtractor={(item) => item.id}
          viewMode={displayViewMode}
          hideToolbar
          openItemId={foundation.isDrawerOpen ? foundation.drawerStaff?.id ?? null : null}
          selectedIds={foundation.selectedStaffIds}
          onSelectionChange={foundation.setSelectedStaffIds}
          pinnedIds={foundation.pinnedStaffIds}
          onPinToggle={(id: any) => {
            const key = typeof id === 'string' ? id : id?.id;
            const next = new Set(foundation.pinnedStaffIds);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            foundation.setPinnedStaffIds(next);
          }}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          onItemClick={(item, openerEl) => foundation.handleOpenDrawer(item, openerEl)}
          onViewDetails={(item, openerEl) => foundation.handleOpenDrawer(item, openerEl)}
          onEdit={foundation.canCreate ? (item) => foundation.handleOpenEdit(item) : undefined}
          onDelete={foundation.canCreate ? foundation.handleDeleteStaff : undefined}
          onBulkDelete={foundation.canCreate ? foundation.handleBulkDelete : undefined}
          bulkCustomActions={(() => {
            const actions = [
              ...(foundation.canCreate
                ? [
                    {
                      id: 'punch_in',
                      label: isAr ? 'تسجيل حضور' : isEn ? 'Punch In' : 'Pointer Présents',
                      onClick: foundation.handleBulkPointage,
                    },
                  ]
                : []),
              ...(capabilities.supportsStaffBadgeCard
                ? [
                    {
                      id: 'staff_badges',
                      label: isAr ? 'بطاقات CR80' : isEn ? 'Smart Badges' : 'Badges CR80',
                      onClick: () => {
                        const picked = foundation.filteredStaff.filter((s) =>
                          foundation.selectedStaffIds.has(s.id)
                        );
                        if (picked.length > 0) setBatchBadgeStaff(picked);
                      },
                    },
                  ]
                : []),
              ...(foundation.canCreate
                ? [
                    {
                      id: 'on_leave',
                      label: isAr ? 'تحويل لعطلة' : isEn ? 'Set On Leave' : 'Mettre en Congé',
                      onClick: () => foundation.handleBulkStatusChange('on_leave'),
                    },
                    {
                      id: 'frozen',
                      label: isAr ? 'تجميد مؤقت' : isEn ? 'Suspend' : 'Suspendre',
                      onClick: () => foundation.handleBulkStatusChange('frozen'),
                    },
                  ]
                : []),
            ];
            return actions.length > 0 ? actions : undefined;
          })()}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <StaffInspectorDrawer
        staff={foundation.drawerStaff}
        allStaff={foundation.filteredStaff}
        openerElement={foundation.drawerOpenerEl}
        isOpen={foundation.isDrawerOpen}
        onClose={foundation.handleCloseDrawer}
        onSelectStaff={(nextStaff) => foundation.handleOpenDrawer(nextStaff)}
        onEdit={
          foundation.canCreate
            ? (member) => {
                foundation.handleCloseDrawer();
                foundation.handleOpenEdit(member);
              }
            : undefined
        }
        currentCategory={category}
      />

      <StaffModal
        isOpen={foundation.isModalOpen}
        onClose={foundation.handleCloseModal}
        staffToEdit={foundation.staffToEdit}
        currentCategory={category}
      />

      <QuickPointageModal
        isOpen={foundation.isPointageScannerOpen}
        onClose={() => foundation.setIsPointageScannerOpen(false)}
        staffList={foundation.facilityStaff}
        onPunch={foundation.handlePunchPointage}
        language={language}
      />

      {capabilities.supportsStaffBadgeCard && (badgeStaff || (batchBadgeStaff && batchBadgeStaff.length > 0)) && (() => {
        const toSubject = (st: StaffMember): ClientSmartPassSubject => ({
          id: st.id,
          vertical: String(category),
          businessId: st.businessId,
          branchName: resolveRecordBranch(st, foundation.branchesById, foundation.currentBranch, language).name,
          fullName: st.fullName,
          roleLabel: st.role || 'STAFF',
          subtitle: st.chairOrStudio || st.contractType || undefined,
          phone: st.phoneNumber,
          email: st.email,
          codeNumber: st.cardId || st.badgeToken || st.id.slice(0, 12).toUpperCase(),
          nfcUid: st.badgeToken,
          statusLabel: st.status,
        });
        const primary = badgeStaff || batchBadgeStaff![0];
        return (
          <ClientSmartPassModal
            isOpen={Boolean(badgeStaff || (batchBadgeStaff && batchBadgeStaff.length > 0))}
            onClose={() => {
              setBadgeStaff(null);
              setBatchBadgeStaff(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primary)}
            subjects={batchBadgeStaff && batchBadgeStaff.length > 1 ? batchBadgeStaff.map(toSubject) : undefined}
            credentials={crmCredentials.filter((c) => c.entityId === primary.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                sourceVertical: String(category),
                entityId: primary.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Staff Smart Badge');
            }}
            showToast={(msg) =>
              showToast({
                type: 'info',
                title: 'Staff Smart Badge',
                message: msg,
              })
            }
          />
        );
      })()}
    </div>
  );
});

StandardStaffScreen.displayName = 'StandardStaffScreen';
