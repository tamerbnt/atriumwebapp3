import React, { useState, useMemo, useRef, useEffect, useCallback, useDeferredValue } from 'react';
import { resolveScreenTitle } from '../../../utils/screenTitles';
import {
  Users,
  Plus,
  Mail,
  Phone,
  Lock,
  Unlock,
  RotateCcw,
  Trash2,
  Edit,
  Eye,
  CreditCard,
  Activity,
  BellRing,
  RefreshCw,
  X,
  QrCode,
} from 'lucide-react';
import { compactFilterLabel } from '../../../utils/filterLexicon';
import {
  useAtriumSelector,
  useAtriumActions,
  selectCurrentMembersFromState,
  selectCurrentPlansFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmCredentialsFromState,
  selectCurrentMemberCheckInsFromState,
  selectCurrentMemberFreezeLogsFromState,
  selectTerminologyFromState,
  selectSelectedMemberFromState,
  shallowEqualObjects,
  selectMemberAction,
  closeDetailAction,
  addMemberAction,
  updateMemberAction,
  deleteMemberAction,
  checkInMemberAction,
  retryCloudSyncAction,
  openFastSwitchAction,
  showToast as showToastAction,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { resolveEmptyState } from '../../../atrium/components/EmptyState';
import { Member } from '../../../types/index';
import { calculateDaysRemaining, formatMoney, localizeStatus } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { collectAutoRenewalCandidates } from '../../../utils/membershipDepth';
import { selectCurrentBusinessConfigFromState } from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { MemberSlideOverInspector } from './MemberSlideOverInspector';
import { MemberFreezeModal } from './MemberLifecycleModals';
import {
  ClientSmartPassModal,
  type ClientSmartPassSubject,
} from '../../common/autoid/ClientSmartPassModal';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import { selectCurrentCrmPartyLinksFromState } from '../../../services/store';
import { t } from '../../../utils/i18n';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen, SkeletonTable, SkeletonCardGrid } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  buildStructuredPrintTableHtml,
  emitPrintFallbackEvent,
  executePrintHtml,
} from '../../../utils/printEngine';
import { Button } from '@/atrium/core';
import {
  ScreenHeaderBar,
  ScreenPod,
  ScreenKpiBanner,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticCollectionStage,
  KineticColumnHeader,
  KineticRowData,
  KineticFilterModal,
  KineticFilterSection,
  KineticModalShell,
  KineticFloatingBulkBar,
  KineticBulkAction,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
  useSpringCountRef,
} from '../../ui/kinetic';

const MEMBER_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' });
const EMPTY_MEMBERS: Member[] = [];
const extractMemberId = (m: Member) => m.id;

const computeMemberAge = (
  dobString: any,
  refYear: number,
  refMonth: number,
  refDate: number
): number | null => {
  if (!dobString) return null;
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) return null;
  let age = refYear - dob.getFullYear();
  const m = refMonth - dob.getMonth();
  if (m < 0 || (m === 0 && refDate < dob.getDate())) age--;
  return age >= 0 ? age : null;
};

const matchesAgeValue = (age: number | null, group: string) => {
  if (group === 'All') return true;
  if (group === 'unspecified') return age === null;
  if (age === null) return false;
  if (group === 'under18') return age < 18;
  if (group === '18-25') return age >= 18 && age <= 25;
  if (group === '26-40') return age >= 26 && age <= 40;
  if (group === '41-60') return age >= 41 && age <= 60;
  if (group === 'over60') return age > 60;
  return true;
};

const getMemberInitialsColor = (name: any) => {
  const ch = name ? String(name).trim()[0]?.toLowerCase() : '';
  if (ch === 'a') return '#D946EF';
  if (ch === 's') return '#2563EB';
  if (ch === 'y') return '#E11D48';
  if (ch === 'n') return '#10B981';
  if (ch === 'r') return '#06B6D4';
  return '#8B5CF6';
};

interface PreparedMemberEntry {
  member: Member;
  daysRemaining: number;
  age: number | null;
  searchHaystack: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  balanceNum: number;
  expStr: string;
  isBlocked: boolean;
  isExpired: boolean;
  rowData: KineticRowData;
}

export const MembershipMembersView: React.FC<any> = React.memo(({ onAddMember, onEditMember }) => {
  const { members, plans, branches, currentBranch, currentBusiness, currentBusinessConfig, crmCredentials, memberCheckIns, memberFreezeLogs, terminology, activeMembershipRole } = useAtriumSelector(
    (s) => ({
      members: selectCurrentMembersFromState(s),
      plans: selectCurrentPlansFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      memberCheckIns: selectCurrentMemberCheckInsFromState(s),
      memberFreezeLogs: selectCurrentMemberFreezeLogsFromState(s),
      terminology: selectTerminologyFromState(s),
      activeMembershipRole: s.activeMembershipRole,
    }),
    shallowEqualObjects
  );
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'membership_session',
        activeMembershipRole || 'owner',
        currentBusinessConfig
      ),
    [activeMembershipRole, currentBusinessConfig]
  );
  const canIssueSmartPass = Boolean(
    capabilities.channels.clientCardCr80 || capabilities.channels.cameraQr
  );
  const expiryWarningDays = Math.max(
    1,
    currentBusinessConfig?.categorySettings?.passExpiryWarningDays ?? 5
  );
  const currency = currentBusinessConfig?.currency || 'DZD';

  const {
    language,
    selectedMember,
    isDetailOpen,
    isSyncing,
    networkMode,
    lastSyncedAt,
    syncErrorMessage,
    isSyncTimeout,
    currentUser,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      selectedMember: selectSelectedMemberFromState(s),
      isDetailOpen: s.isDetailOpen,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      syncErrorMessage: s.syncErrorMessage,
      isSyncTimeout: s.isSyncTimeout,
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );

  const {
    renewMemberSubscription,
    runAutoRenewalsForEligibleMembers,
    runReminderEngineScan,
    freezeMemberSubscription,
    resumeMemberSubscription,
    upsertCrmCredential,
    revokeCrmCredential,
    recordPromotionRedemptions,
  } = useAtriumActions();
  const selectMember = selectMemberAction;
  const closeDetail = closeDetailAction;
  const addMember = addMemberAction;
  const updateMember = updateMemberAction;
  const deleteMember = deleteMemberAction;
  const checkInMember = checkInMemberAction;
  const retryCloudSync = retryCloudSyncAction;
  const openFastSwitch = openFastSwitchAction;
  const showToast = showToastAction;

  const [statusFilter, setStatusFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [ageGroupFilter, setAgeGroupFilter] = useState('All');
  const [planFilter, setPlanFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredStatusFilter = statusFilter;
  const deferredPlanFilter = planFilter;
  const deferredGenderFilter = genderFilter;
  const deferredAgeGroupFilter = ageGroupFilter;
  const deferredBranchFilter = branchFilter;

  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(() => new Set());
  const [pinnedMemberIds, setPinnedMemberIds] = useState<Set<string>>(() => new Set());
  const [expandedMemberIds, setExpandedMemberIds] = useState<Set<string>>(() => new Set());
  const [memberSortBy, setMemberSortBy] = useState('member');
  const [memberSortDir, setMemberSortDir] = useState<'asc' | 'desc'>('asc');
  const [isAutoRenewModalOpen, setIsAutoRenewModalOpen] = useState(false);
  const [renewTargetMember, setRenewTargetMember] = useState<Member | null>(null);
  const [renewPaymentMethod, setRenewPaymentMethod] = useState<string>('cash');
  const [renewRewardsDraft, setRenewRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [renewPromoCode, setRenewPromoCode] = useState<string>('');
  const [smartPassMember, setSmartPassMember] = useState<Member | null>(null);
  const [batchBadgeMembers, setBatchBadgeMembers] = useState<Member[] | null>(null);
  const [freezeTargetMember, setFreezeTargetMember] = useState<Member | null>(null);
  const [panelInitialTab, setPanelInitialTab] = useState<'overview' | 'access' | 'billing'>('overview');
  const [isFilterPopoverOpen, setIsFilterPopoverOpen] = useState(false);
  const crmPartyLinks = useAtriumSelector(selectCurrentCrmPartyLinksFromState);

  useEffect(() => {
    setRenewPromoCode('');
  }, [renewTargetMember?.id]);

  const renewPlanMatch = useMemo(() => {
    if (!renewTargetMember) return undefined;
    return (
      plans.find((p) => p.id === renewTargetMember.membershipPlanId) ||
      plans.find(
        (p) =>
          renewTargetMember.membershipPlanName &&
          p.name.toLowerCase() === renewTargetMember.membershipPlanName.toLowerCase()
      )
    );
  }, [renewTargetMember, plans]);

  const renewGrossPlanDzd = Math.max(0, Number(renewPlanMatch?.price?.amount ?? 0));
  const renewLinkedPartyId = useMemo(
    () =>
      renewTargetMember
        ? crmPartyLinks.find((l) => !l.deletedAt && l.entityId === renewTargetMember.id)?.partyId
        : undefined,
    [renewTargetMember, crmPartyLinks]
  );
  const renewFormuleIds = useMemo(
    () => (renewPlanMatch?.id ? [renewPlanMatch.id] : []),
    [renewPlanMatch?.id]
  );
  const renewPromoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: renewLinkedPartyId,
    customerName: renewTargetMember?.fullName,
    subtotalHtDzd: renewGrossPlanDzd,
    tvaRate: currentBusinessConfig?.defaultTvaRate ?? 0,
    formuleIds: renewFormuleIds,
    manualCode: renewPromoCode,
  });
  const renewPromoDiscountDzd = Math.min(
    renewGrossPlanDzd,
    Math.max(0, Math.round(renewPromoEval.totalDiscountHtDzd || 0))
  );

  const panelOpenerRef = useRef<any>(null);
  const lastSelectedIdxRef = useRef(-1);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const toggleExpandMember = useCallback((id: string) => {
    const key = String(id);
    setExpandedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleFilterPopover = useCallback(() => {
    setIsFilterPopoverOpen((prev) => !prev);
  }, []);

  const closeFilterPopover = useCallback(() => {
    setIsFilterPopoverOpen(false);
  }, []);

  const hasActiveAdvancedFilters =
    planFilter !== 'All' ||
    genderFilter !== 'All' ||
    ageGroupFilter !== 'All' ||
    branchFilter !== 'All' ||
    statusFilter === 'Expired' ||
    statusFilter === 'Frozen' ||
    statusFilter === 'Archived';

  const activeFiltersCount =
    (planFilter !== 'All' ? 1 : 0) +
    (genderFilter !== 'All' ? 1 : 0) +
    (ageGroupFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0) +
    (statusFilter === 'Expired' || statusFilter === 'Frozen' || statusFilter === 'Archived' ? 1 : 0);

  const autoRenewalCandidates = useMemo(
    () => collectAutoRenewalCandidates({ members, plans, leadDays: 7 }),
    [members, plans]
  );

  const handleResetFilters = useCallback(() => {
    setPlanFilter('All');
    setGenderFilter('All');
    setAgeGroupFilter('All');
    setBranchFilter('All');
    setStatusFilter((prev) => (prev === 'Expired' || prev === 'Archived' ? 'All' : prev));
    setSearchQuery('');
    setIsFilterPopoverOpen(false);
  }, []);

  const dynamicAvailablePlans = useMemo(() => {
    const map = new Map<string, { id: string; name: string; price: number }>();
    plans.forEach((p) => {
      map.set(p.id, {
        id: p.id,
        name: p.name,
        price: p.price?.amount || 0,
      });
    });
    members.forEach((m) => {
      if (m.membershipPlanId && !map.has(m.membershipPlanId)) {
        map.set(m.membershipPlanId, {
          id: m.membershipPlanId,
          name: m.membershipPlanName || m.membershipPlanId,
          price: 0,
        });
      }
    });
    return Array.from(map.values());
  }, [plans, members]);

  const daysRemainingByDate = useMemo(() => {
    const cache = new Map<string, number>();
    for (let i = 0; i < members.length; i++) {
      const exp = members[i].expirationDate || '';
      if (!cache.has(exp)) cache.set(exp, calculateDaysRemaining(false, exp));
    }
    return cache;
  }, [members]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const preparedMembers = useMemo<PreparedMemberEntry[]>(() => {
    const now = new Date();
    const refYear = now.getFullYear();
    const refMonth = now.getMonth();
    const refDate = now.getDate();

    return members.map((member) => {
      const daysRemaining =
        daysRemainingByDate.get(member.expirationDate || '') ??
        calculateDaysRemaining(false, member.expirationDate);
      const age = computeMemberAge(member.dateOfBirth, refYear, refMonth, refDate);
      const fullNameLower = (member.fullName || '').toLowerCase();
      const phone = member.phoneNumber || '';
      const cardLower = (member.cardId || '').toLowerCase();
      const branchInfo = resolveRecordBranch(member, branchesById, currentBranch, language);

      const remainingText =
        daysRemaining > 0
          ? language === 'ar'
            ? `${daysRemaining} يوم متبقي`
            : language === 'fr'
            ? `${daysRemaining} j restants`
            : `${daysRemaining}d left`
          : daysRemaining === 0
          ? language === 'ar'
            ? 'ينتهي اليوم'
            : language === 'fr'
            ? 'Expire aujourd’hui'
            : 'Expires today'
          : language === 'ar'
          ? 'منتهي'
          : language === 'fr'
          ? 'Expiré'
          : 'Expired';

      const isBlocked =
        member.status === 'Suspended' ||
        member.status === 'Banned' ||
        Boolean((member as any).isBlocked);
      const isFrozen = member.status === 'Frozen';
      const isExpired = member.status === 'Expired' || daysRemaining <= 0;

      const statusLabel = isBlocked
        ? language === 'ar'
          ? 'محظور'
          : language === 'fr'
          ? 'Bloqué'
          : 'Blocked'
        : isFrozen
        ? language === 'ar'
          ? 'مجمد'
          : language === 'fr'
          ? 'Gelé'
          : 'Frozen'
        : isExpired
        ? language === 'ar'
          ? 'منتهي'
          : language === 'fr'
          ? 'Expiré'
          : 'Expired'
        : language === 'ar'
        ? 'نشط'
        : language === 'fr'
        ? 'Actif'
        : 'Active';

      const rowData: KineticRowData = {
        id: member.id,
        title: member.fullName || 'Adhérent',
        subline: phone || member.email || '—',
        avatarColor: getMemberInitialsColor(member.fullName),
        vipBadge: pinnedMemberIds.has(member.id) ? 'VIP' : undefined,
        categoryLabel: member.membershipPlanName || 'Full Access Monthly',
        statusLabel,
        statusVariant: isBlocked ? 'blocked' : isFrozen ? 'warning' : isExpired ? 'expired' : 'active',
        metricPrimary: member.expirationDate || 'Non spécifié',
        metricSecondary: remainingText,
        branchName: branchInfo.name,
        branchCode: branchInfo.code,
        notes: member.notes,
        detailCol1: {
          heading: language === 'ar' ? 'التواصل والفرع' : language === 'fr' ? 'Contact & Branche' : 'Contact & Branch',
          primaryText: phone || 'Non renseigné',
          secondaryText: member.email || 'E-mail non renseigné',
          tertiaryText: branchInfo.name,
        },
        detailCol2: {
          heading: language === 'ar' ? 'الحصص والرصيد' : language === 'fr' ? 'Séances & Solde' : 'Sessions & Balance',
          primaryText:
            member.balance && member.balance > 0
              ? `${Math.round(member.balance).toLocaleString()} ${currency}`
              : language === 'ar'
              ? 'خالص'
              : language === 'fr'
              ? 'Soldé'
              : 'Settled',
          secondaryText: `${
            member.remainingSessions != null
              ? member.remainingSessions >= 999
                ? '∞'
                : member.remainingSessions
              : 0
          } ${
            language === 'ar' ? 'حصص متبقية' : language === 'fr' ? 'séances restantes' : 'sessions left'
          }`,
          tertiaryText: member.membershipPlanName || 'Standard',
        },
      };

      return {
        member,
        daysRemaining,
        age,
        searchHaystack: `${fullNameLower}\0${phone}\0${cardLower}\0${branchInfo.name.toLowerCase()}`,
        branchId: branchInfo.id,
        branchName: branchInfo.name,
        branchCode: branchInfo.code,
        balanceNum: Number(member.balance || 0),
        expStr: member.expirationDate || '',
        isBlocked,
        isExpired,
        rowData,
      };
    });
  }, [members, daysRemainingByDate, branchesById, currentBranch, language, pinnedMemberIds, currency]);

  const {
    activeMembersCount,
    expiringCount,
    expiredCount,
    frozenCount,
    archivedCount,
    ageGroupCounts,
    planCounts,
    branchOptionsWithCounts,
  } = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    let frozen = 0;
    let archived = 0;
    const ag: Record<string, number> = {
      All: preparedMembers.length,
      under18: 0,
      '18-25': 0,
      '26-40': 0,
      '41-60': 0,
      over60: 0,
      unspecified: 0,
    };
    const pc = new Map<string, number>();
    const bc = new Map<string, { label: string; count: number }>();

    for (let i = 0; i < preparedMembers.length; i++) {
      const item = preparedMembers[i];
      const m = item.member;
      if (m.status === 'Active') active++;
      else if (m.status === 'Frozen') frozen++;
      else if (m.status === 'Expired') expired++;
      else if (m.status === 'Banned' || m.status === 'Suspended') archived++;
      if (item.daysRemaining <= expiryWarningDays && item.daysRemaining > 0) expiring++;
      const age = item.age;
      if (age === null) ag.unspecified++;
      else if (age < 18) ag.under18++;
      else if (age <= 25) ag['18-25']++;
      else if (age <= 40) ag['26-40']++;
      else if (age <= 60) ag['41-60']++;
      else ag.over60++;

      if (m.membershipPlanId) pc.set(m.membershipPlanId, (pc.get(m.membershipPlanId) || 0) + 1);
      if (m.membershipPlanName && m.membershipPlanName !== m.membershipPlanId) {
        pc.set(m.membershipPlanName, (pc.get(m.membershipPlanName) || 0) + 1);
      }

      const bKey = item.branchName;
      const existingB = bc.get(bKey);
      if (existingB) existingB.count++;
      else bc.set(bKey, { label: bKey, count: 1 });
    }

    for (let i = 0; i < dynamicAvailablePlans.length; i++) {
      const p = dynamicAvailablePlans[i];
      if (!pc.has(p.id) && pc.has(p.name)) pc.set(p.id, pc.get(p.name)!);
    }

    return {
      activeMembersCount: active,
      expiringCount: expiring,
      expiredCount: expired,
      frozenCount: frozen,
      archivedCount: archived,
      ageGroupCounts: ag,
      planCounts: pc,
      branchOptionsWithCounts: Array.from(bc.entries()).map(([name, info]) => ({
        value: name,
        label: info.label,
        count: info.count,
      })),
    };
  }, [preparedMembers, dynamicAvailablePlans, expiryWarningDays]);

  const sortedPreparedMembers = useMemo(() => {
    const dirSign = memberSortDir === 'asc' ? 1 : -1;
    const rankWeight = (m: Member) =>
      pinnedMemberIds.has(m.id)
        ? 0
        : m.status === 'Active'
        ? 1
        : m.status === 'Expired'
        ? 2
        : 3;

    const list = [...preparedMembers];
    list.sort((a, b) => {
      const aPinned = pinnedMemberIds.has(a.member.id) ? 0 : 1;
      const bPinned = pinnedMemberIds.has(b.member.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      if (memberSortBy === 'member') {
        return MEMBER_COLLATOR.compare(a.member.fullName || '', b.member.fullName || '') * dirSign;
      }
      if (memberSortBy === 'plan') {
        return (
          MEMBER_COLLATOR.compare(
            a.member.membershipPlanName || '',
            b.member.membershipPlanName || ''
          ) * dirSign
        );
      }
      if (memberSortBy === 'status') {
        return (rankWeight(a.member) - rankWeight(b.member)) * dirSign;
      }
      if (memberSortBy === 'expiration') {
        return MEMBER_COLLATOR.compare(a.expStr, b.expStr) * dirSign;
      }
      if (memberSortBy === 'branch') {
        return MEMBER_COLLATOR.compare(a.branchName, b.branchName) * dirSign;
      }
      return (a.balanceNum - b.balanceNum) * dirSign;
    });
    return list;
  }, [preparedMembers, pinnedMemberIds, memberSortBy, memberSortDir]);

  const sortedMembers = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const hasStatus = deferredStatusFilter !== 'All';
    const hasPlan = deferredPlanFilter !== 'All';
    const hasGender = deferredGenderFilter !== 'All';
    const hasAge = deferredAgeGroupFilter !== 'All';
    const hasBranch = deferredBranchFilter !== 'All';
    const hasQuery = q.length > 0;
    if (!hasStatus && !hasPlan && !hasGender && !hasAge && !hasBranch && !hasQuery) {
      return sortedPreparedMembers.map((item) => item.member);
    }
    const result: Member[] = [];
    for (let i = 0; i < sortedPreparedMembers.length; i++) {
      const item = sortedPreparedMembers[i];
      const member = item.member;
      if (hasStatus) {
        if (deferredStatusFilter === 'Active' && member.status !== 'Active') continue;
        if (deferredStatusFilter === 'Frozen' && member.status !== 'Frozen') continue;
        if (deferredStatusFilter === 'Expired' && member.status !== 'Expired') continue;
        if (deferredStatusFilter === 'Expiring' && item.daysRemaining > expiryWarningDays) continue;
        if (
          deferredStatusFilter === 'Archived' &&
          member.status !== 'Banned' &&
          member.status !== 'Suspended'
        ) {
          continue;
        }
      }
      if (hasPlan) {
        if (
          member.membershipPlanId !== deferredPlanFilter &&
          member.membershipPlanName !== deferredPlanFilter
        ) {
          continue;
        }
      }
      if (hasBranch && item.branchName !== deferredBranchFilter) continue;
      if (hasGender) {
        if (deferredGenderFilter === 'Other') {
          if (member.gender === 'Male' || member.gender === 'Female') continue;
        } else if (member.gender !== deferredGenderFilter) continue;
      }
      if (hasAge && !matchesAgeValue(item.age, deferredAgeGroupFilter)) continue;
      if (hasQuery && !item.searchHaystack.includes(q)) continue;
      result.push(member);
    }
    return result;
  }, [
    sortedPreparedMembers,
    deferredStatusFilter,
    deferredPlanFilter,
    deferredGenderFilter,
    deferredAgeGroupFilter,
    deferredBranchFilter,
    deferredSearchQuery,
    expiryWarningDays,
  ]);

  const displayMembers = sortedMembers;

  const isErrorState =
    isSyncTimeout ||
    Boolean(syncErrorMessage) ||
    (networkMode === 'offline' && members.length === 0);

  const isBranchForbidden = useMemo(() => {
    if (!currentBranch) return false;
    const allowed: string[] | undefined = (currentUser as any)?.allowedBranchIds;
    const restricted: string[] | undefined = (currentUser as any)?.restrictedBranchIds;
    if (Array.isArray(restricted) && restricted.includes(currentBranch.id)) return true;
    if (Array.isArray(allowed) && !allowed.includes(currentBranch.id)) return true;
    return false;
  }, [currentBranch, currentUser]);

  const hideCountsForIssue = isErrorState || isBranchForbidden;

  const quickStatusOptions = useMemo(
    () => [
      {
        value: 'All',
        label: language === 'ar' ? 'الكل' : language === 'fr' ? 'Tous' : 'All',
        tooltip:
          language === 'ar'
            ? 'جميع المشتركين'
            : language === 'fr'
            ? 'Tous les adhérents'
            : 'All Members',
        count: hideCountsForIssue ? '–' : members.length,
      },
      {
        value: 'Active',
        label: language === 'ar' ? 'نشط' : language === 'fr' ? 'Actifs' : 'Active',
        tooltip:
          language === 'ar'
            ? 'اشتراكات نشطة'
            : language === 'fr'
            ? 'Abonnements actifs'
            : 'Active Subscriptions',
        count: hideCountsForIssue ? '–' : activeMembersCount,
      },
      {
        value: 'Expiring',
        label: language === 'ar' ? 'قريب' : language === 'fr' ? 'Imminent' : 'Expiring',
        tooltip:
          language === 'ar'
            ? `قيد التجديد خلال أقل من ${expiryWarningDays} يوماً`
            : language === 'fr'
            ? `À renouveler sous ${expiryWarningDays} jours`
            : `Expiring within ${expiryWarningDays} days`,
        count: hideCountsForIssue ? '–' : expiringCount,
      },
    ],
    [language, hideCountsForIssue, members.length, activeMembersCount, expiringCount, expiryWarningDays]
  );

  const extendedStatusOptions = useMemo(
    () => [
      { value: 'All', label: t('member_filter_all', language), count: members.length },
      { value: 'Active', label: t('member_filter_active', language), count: activeMembersCount },
      { value: 'Expiring', label: t('member_filter_expiring', language), count: expiringCount },
      {
        value: 'Frozen',
        label: language === 'ar' ? 'مجمد' : language === 'fr' ? 'Gelés' : 'Frozen',
        count: frozenCount,
      },
      { value: 'Expired', label: t('member_filter_expired', language), count: expiredCount },
      { value: 'Archived', label: t('member_filter_archived', language), count: archivedCount },
    ],
    [language, members.length, activeMembersCount, expiringCount, frozenCount, expiredCount, archivedCount]
  );

  const genderFilterOptions = useMemo(
    () => [
      { value: 'All', label: language === 'ar' ? 'الكل' : language === 'fr' ? 'Tous' : 'All' },
      { value: 'Male', label: language === 'ar' ? 'ذكور' : language === 'fr' ? 'Hommes' : 'Male' },
      {
        value: 'Female',
        label: language === 'ar' ? 'إناث' : language === 'fr' ? 'Femmes' : 'Female',
      },
      { value: 'Other', label: language === 'ar' ? 'آخر' : language === 'fr' ? 'Autre' : 'Other' },
    ],
    [language]
  );

  const memberRowDataMap = useMemo(() => {
    const map = new Map<string, KineticRowData>();
    for (let i = 0; i < preparedMembers.length; i++) {
      map.set(preparedMembers[i].member.id, preparedMembers[i].rowData);
    }
    return map;
  }, [preparedMembers]);

  const membersByIdRef = useRef<Map<string, Member>>(new Map());
  membersByIdRef.current = useMemo(() => {
    const map = new Map<string, Member>();
    for (let i = 0; i < members.length; i++) map.set(members[i].id, members[i]);
    return map;
  }, [members]);

  const sortedIndexByIdRef = useRef<Map<string, number>>(new Map());
  sortedIndexByIdRef.current = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < sortedMembers.length; i++) map.set(sortedMembers[i].id, i);
    return map;
  }, [sortedMembers]);

  const sortedMembersRef = useRef(sortedMembers);
  sortedMembersRef.current = sortedMembers;

  const selectedMemberIdsRef = useRef(selectedMemberIds);
  selectedMemberIdsRef.current = selectedMemberIds;

  const displayMembersRef = useRef(displayMembers);
  displayMembersRef.current = displayMembers;

  const handlePruneSelection = useCallback((hiddenIds: string[]) => {
    if (hiddenIds.length === 0) return;
    setSelectedMemberIds((prev) => {
      if (!hiddenIds.some((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      hiddenIds.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    const list = sortedMembersRef.current;
    setSelectedMemberIds((prev) => {
      if (prev.size === list.length && list.length > 0) return new Set();
      return new Set(list.map((m) => m.id));
    });
  }, []);

  const handleToggleSort = useCallback((colKey: string) => {
    setMemberSortBy((prevBy) => {
      if (prevBy === colKey) {
        setMemberSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevBy;
      }
      setMemberSortDir('asc');
      return colKey;
    });
  }, []);

  const handleSelectRow = useCallback((id: string, e: React.MouseEvent) => {
    const key = String(id);
    const list = sortedMembersRef.current;
    const idx = sortedIndexByIdRef.current.get(key) ?? -1;
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (e.shiftKey && lastSelectedIdxRef.current > -1 && idx > -1) {
        const start = Math.min(lastSelectedIdxRef.current, idx);
        const end = Math.max(lastSelectedIdxRef.current, idx);
        for (let i = start; i <= end; i++) next.add(list[i].id);
      } else if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    if (idx > -1) lastSelectedIdxRef.current = idx;
  }, []);

  const handleOpenRowDetails = useCallback(
    (id: string, originEl?: HTMLElement | null) => {
      panelOpenerRef.current = originEl || document.activeElement;
      setPanelInitialTab('overview');
      selectMember(String(id));
    },
    [selectMember]
  );

  const handleEditRow = useCallback(
    (id: string, originEl?: HTMLElement | null) => {
      const m = membersByIdRef.current.get(String(id));
      if (m) onEditMember(m, originEl);
    },
    [onEditMember]
  );

  const handleMessageRow = useCallback(
    (id: string) => {
      const m = membersByIdRef.current.get(String(id));
      if (!m) return;
      if (m.email) window.location.href = `mailto:${m.email}`;
      else
        showToast({
          type: 'info',
          title: 'Email draft',
          message: `No email address for ${m.fullName}`,
        });
    },
    [showToast]
  );

  const handleDeleteRow = useCallback(
    (id: string) => {
      const m = membersByIdRef.current.get(String(id));
      if (!m) return;
      deleteMember(m.id);
    },
    [deleteMember]
  );

  const handleRenewRow = useCallback(
    (id: string) => {
      const m = membersByIdRef.current.get(String(id));
      if (!m) return;
      setRenewPaymentMethod('cash');
      setRenewRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
      setRenewTargetMember(m);
    },
    []
  );

  const handleToggleStatusRow = useCallback(
    (id: string) => {
      if (isReadOnlyAuditor) return;
      const m = membersByIdRef.current.get(String(id));
      if (!m) return;
      const isBlocked =
        m.status === 'Suspended' || m.status === 'Banned' || Boolean((m as any).isBlocked);
      if (isBlocked) {
        updateMember(m.id, { status: 'Active', isBlocked: false } as any);
      } else {
        setFreezeTargetMember(m);
      }
    },
    [isReadOnlyAuditor, updateMember]
  );

  const handleTogglePinRow = useCallback(
    (id: string) => {
      const key = String(id);
      const m = membersByIdRef.current.get(key);
      setPinnedMemberIds((prev) => {
        const next = new Set(prev);
        if (next.has(key)) {
          next.delete(key);
          if (m) showToast({ type: 'info', title: 'Détaché', message: `${m.fullName} détaché` });
        } else {
          next.add(key);
          if (m)
            showToast({
              type: 'success',
              title: 'Épinglé',
              message: `${m.fullName} épinglé en tête`,
            });
        }
        return next;
      });
    },
    [showToast]
  );

  useEffect(() => {
    const handleCreated = (e: any) => {
      const newMember = e.detail;
      if (statusFilter !== 'All' && statusFilter !== newMember?.status) setStatusFilter('All');
      setSearchQuery('');
      setPlanFilter('All');
      setGenderFilter('All');
      setAgeGroupFilter('All');
      setBranchFilter('All');
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    };
    const handleFocusMember = (e: Event) => {
      const detail = (e as CustomEvent).detail as { clientId?: string; entityId?: string } | undefined;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const hit = membersByIdRef.current.get(targetId);
      if (!hit) return;
      setSearchQuery('');
      setStatusFilter('All');
      setBranchFilter('All');
      selectMember(hit.id);
    };
    window.addEventListener('atrium-member-created', handleCreated);
    window.addEventListener('atrium:focus-client-id', handleFocusMember);
    return () => {
      window.removeEventListener('atrium-member-created', handleCreated);
      window.removeEventListener('atrium:focus-client-id', handleFocusMember);
    };
  }, [statusFilter, selectMember]);

  const handleInspectorSelectMember = useCallback(
    (m: Member) => selectMember(m.id),
    [selectMember]
  );
  const handleInspectorEdit = useCallback(
    (m: Member, originEl?: HTMLElement | null) =>
      onEditMember(m, originEl || document.activeElement),
    [onEditMember]
  );
  const handleInspectorDelete = useCallback(
    (m: Member) => {
      deleteMember(m.id);
      closeDetail();
    },
    [deleteMember, closeDetail]
  );
  const handleInspectorCheckIn = useCallback(
    (m: Member) => {
      checkInMember(m.id);
    },
    [checkInMember]
  );
  const handleInspectorRenew = useCallback(
    (m: Member) => {
      if (isReadOnlyAuditor) return;
      handleRenewRow(m.id);
    },
    [isReadOnlyAuditor, handleRenewRow]
  );
  const handleInspectorToggleBlock = useCallback(
    (m: Member) => {
      if (isReadOnlyAuditor) return;
      const isCurrentlyBlocked =
        m.status === 'Suspended' || m.status === 'Banned' || Boolean((m as any).isBlocked);
      updateMember(m.id, {
        status: isCurrentlyBlocked ? 'Active' : 'Suspended',
        isBlocked: !isCurrentlyBlocked,
      } as any);
    },
    [isReadOnlyAuditor, updateMember]
  );
  const handleInspectorUpdateNotes = useCallback(
    (id: string, notes: string) => {
      if (isReadOnlyAuditor) return;
      updateMember(id, { notes });
    },
    [isReadOnlyAuditor, updateMember]
  );
  const handleInspectorToast = useCallback(
    (msg: string) => showToast({ type: 'info', title: 'Notification', message: msg }),
    [showToast]
  );

  const handleBulkClear = useCallback(() => setSelectedMemberIds(new Set()), []);
  const handleBulkRenew = useCallback(() => {
    if (isReadOnlyAuditor) return;
    const ids = selectedMemberIdsRef.current;
    if (ids.size === 0) return;
    runUndoBatch(
      {
        vertical: 'membership_session',
        operationType: 'bulk',
        affectedCount: ids.size,
        toastType: 'success',
        summary: pickLocalizedText(language, {
          en: `Renewed ${ids.size} membership(s)`,
          fr: `${ids.size} adhésion(s) renouvelée(s)`,
          ar: `تم تجديد ${ids.size} اشتراكات`,
        }),
      },
      () => {
        ids.forEach((id) => {
          renewMemberSubscription(id, { paymentMethod: 'cash' });
        });
      }
    );
  }, [isReadOnlyAuditor, renewMemberSubscription, language]);
  const handleBulkArchive = useCallback(() => {
    if (isReadOnlyAuditor) return;
    const ids = selectedMemberIdsRef.current;
    if (ids.size === 0) return;
    runUndoBatch(
      {
        vertical: 'membership_session',
        operationType: 'bulk',
        affectedCount: ids.size,
        toastType: 'info',
        summary: pickLocalizedText(language, {
          en: `Suspended ${ids.size} member(s)`,
          fr: `${ids.size} adhérent(s) suspendu(s)`,
          ar: `تم تعليق ${ids.size} مشتركين`,
        }),
      },
      () => {
        ids.forEach((id) => updateMember(id, { status: 'Suspended' }));
      }
    );
    setSelectedMemberIds(new Set());
  }, [isReadOnlyAuditor, updateMember, language]);
  const handleBulkDelete = useCallback(() => {
    if (isReadOnlyAuditor) return;
    const ids = selectedMemberIdsRef.current;
    if (ids.size === 0) return;
    runUndoBatch(
      {
        vertical: 'membership_session',
        operationType: 'bulk',
        affectedCount: ids.size,
        toastType: 'info',
        summary: pickLocalizedText(language, {
          en: `Deleted ${ids.size} member(s)`,
          fr: `${ids.size} adhérent(s) supprimé(s)`,
          ar: `تم حذف ${ids.size} مشتركين`,
        }),
      },
      () => {
        ids.forEach((id) => deleteMember(id));
      }
    );
    setSelectedMemberIds(new Set());
  }, [isReadOnlyAuditor, deleteMember, language]);

  const handleExportCSV = useCallback(() => {
    const list = displayMembersRef.current;
    const headers = [
      language === 'ar' ? 'الاسم الكامل' : language === 'fr' ? 'Nom complet' : 'Full Name',
      language === 'ar' ? 'معرف البطاقة' : language === 'fr' ? 'Identifiant carte' : 'Card ID',
      'QR Token',
      'NFC UID',
      language === 'ar' ? 'الباقة' : language === 'fr' ? 'Formule' : 'Plan',
      language === 'ar' ? 'الحالة' : language === 'fr' ? 'Statut' : 'Status',
      language === 'ar' ? 'الفرع' : language === 'fr' ? 'Branche' : 'Branch',
      language === 'ar' ? 'الهاتف' : language === 'fr' ? 'Téléphone' : 'Phone',
      language === 'ar' ? 'البريد الإلكتروني' : language === 'fr' ? 'E-mail' : 'Email',
      language === 'ar' ? 'تاريخ الانتهاء' : language === 'fr' ? "Date d'expiration" : 'Expiration Date',
    ];
    const rows = list.map((m) => {
      const branch = resolveRecordBranch(m, branchesById, currentBranch, language).name;
      const mCreds = crmCredentials.filter((c) => c.entityId === m.id && c.status === 'active');
      const qrVal = mCreds.find((c) => c.credentialType === 'qr')?.credentialValue || m.qrToken || '';
      const nfcVal = mCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue || m.nfcUid || '';
      return [
        m.fullName,
        m.cardId || m.cardNumber || '',
        qrVal,
        nfcVal,
        m.membershipPlanName || (language === 'ar' ? 'القياسية' : language === 'fr' ? 'Standard' : 'Standard'),
        localizeStatus(m.status, language),
        branch,
        m.phoneNumber,
        m.email,
        m.expirationDate,
      ];
    });
    downloadCsvSafe(
      `atrium-members-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [language, branchesById, currentBranch, crmCredentials]);

  const handlePrintMembers = useCallback(() => {
    const list = displayMembersRef.current;
    const title =
      language === 'ar'
        ? 'قائمة المشتركين'
        : language === 'fr'
        ? 'Liste des adhérents'
        : 'Members Directory';
    const headers = [
      language === 'ar' ? 'الاسم الكامل' : language === 'fr' ? 'Nom complet' : 'Full Name',
      language === 'ar' ? 'المعرف' : language === 'fr' ? 'ID Carte' : 'Card ID',
      language === 'ar' ? 'الباقة' : language === 'fr' ? 'Formule' : 'Plan',
      language === 'ar' ? 'الحالة' : language === 'fr' ? 'Statut' : 'Status',
      language === 'ar' ? 'الفرع' : language === 'fr' ? 'Branche' : 'Branch',
      language === 'ar' ? 'الهاتف' : language === 'fr' ? 'Téléphone' : 'Phone',
      language === 'ar' ? 'تاريخ الانتهاء' : language === 'fr' ? 'Expiration' : 'Expiration',
    ];
    const rows = list.map((m) => [
      m.fullName || '—',
      m.cardId || m.cardNumber || '—',
      m.membershipPlanName || (language === 'ar' ? 'القياسية' : 'Standard'),
      localizeStatus(m.status, language),
      resolveRecordBranch(m, branchesById, currentBranch, language).name || '—',
      m.phoneNumber || '—',
      m.expirationDate || '—',
    ]);
    const html = buildStructuredPrintTableHtml({
      title,
      businessName: currentBusiness?.name || undefined,
      headers,
      rows,
      language,
    });
    const res = executePrintHtml(html);
    if (res.isEmbedded || !res.printed || res.error) {
      emitPrintFallbackEvent({
        title,
        htmlDocument: res.htmlDocument,
        format: 'a4',
        language,
      });
    }
  }, [language, branchesById, currentBranch, currentBusiness?.name]);

  const handleToggleKpiStatusFilter = useCallback((targetStatus: 'Active' | 'Expiring') => {
    setStatusFilter((prev) => (prev === targetStatus ? 'All' : targetStatus));
  }, []);

  const stageColumns = useMemo<KineticColumnHeader[]>(
    () => [
      { key: 'member', label: terminology.memberSingle },
      { key: 'status', label: t('member_col_access', language) },
      { key: 'expiration', label: t('member_col_expiration', language) },
    ],
    [terminology.memberSingle, language]
  );

  const getRowData = useCallback(
    (m: Member): KineticRowData => {
      return (
        memberRowDataMap.get(m.id) || {
          id: m.id,
          title: m.fullName || 'Adhérent',
          categoryLabel: m.membershipPlanName || 'Standard',
          statusLabel: localizeStatus(m.status, language),
          metricPrimary: m.expirationDate || '—',
          branchName: resolveRecordBranch(m, branchesById, currentBranch, language).name,
        }
      );
    },
    [memberRowDataMap, language, branchesById, currentBranch]
  );

  const getFanActions = useCallback(
    (m: Member): KineticRowFanAction[] => {
      if (isReadOnlyAuditor) {
        return canIssueSmartPass
          ? [
              {
                id: 'smart_pass',
                label: language === 'ar' ? `بطاقة ${m.fullName}` : `Smart Pass ${m.fullName}`,
                icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => setSmartPassMember(m),
              },
            ]
          : [];
      }
      const actions: KineticRowFanAction[] = [];
      if (canIssueSmartPass) {
        actions.push({
          id: 'smart_pass',
          label: language === 'ar' ? `بطاقة ${m.fullName}` : `Smart Pass ${m.fullName}`,
          icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setSmartPassMember(m),
        });
      }
      actions.push(
        {
          id: 'edit',
          label: `Modifier ${m.fullName}`,
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: (e) => handleEditRow(m.id, e.currentTarget),
        },
        {
          id: 'msg',
          label: `Contacter ${m.fullName}`,
          icon: <Mail size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleMessageRow(m.id),
        },
        {
          id: 'del',
          label: `Supprimer ${m.fullName}`,
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => handleDeleteRow(m.id),
        }
      );
      return actions;
    },
    [isReadOnlyAuditor, canIssueSmartPass, handleEditRow, handleMessageRow, handleDeleteRow, language]
  );

  const getDetailActions = useCallback(
    (m: Member): KineticDetailAction[] => {
      if (isReadOnlyAuditor) {
        const readOnlyActions: KineticDetailAction[] = [
          {
            id: 'details',
            label: language === 'ar' ? 'فتح الملف' : language === 'en' ? 'Open Profile' : 'Ouvrir fiche',
            icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
            onClick: () => handleOpenRowDetails(m.id),
          },
        ];
        if (canIssueSmartPass) {
          readOnlyActions.push({
            id: 'smart_pass',
            label: 'Smart Pass QR/NFC',
            icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
            onClick: () => setSmartPassMember(m),
          });
        }
        return readOnlyActions;
      }
      const isBlocked =
        m.status === 'Suspended' || m.status === 'Banned' || Boolean((m as any).isBlocked);
      const isFrozen = m.status === 'Frozen';
      const detailActions: KineticDetailAction[] = [
        {
          id: 'details',
          label: 'Ouvrir fiche',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleOpenRowDetails(m.id),
        },
      ];
      if (canIssueSmartPass) {
        detailActions.push({
          id: 'smart_pass',
          label: 'Smart Pass QR/NFC',
          icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setSmartPassMember(m),
        });
      }
      detailActions.push(
        {
          id: 'edit',
          label: 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleEditRow(m.id),
        },
        {
          id: 'pay',
          label: 'Facturation',
          icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => {
            setPanelInitialTab('billing');
            selectMember(m.id);
          },
        },
        {
          id: 'renew',
          label: 'Renouveler',
          icon: <RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleRenewRow(m.id),
        },
        {
          id: 'status',
          label: isBlocked ? 'Débloquer' : isFrozen ? 'Reprendre' : 'Geler',
          icon: isBlocked || isFrozen ? (
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Unlock size={16} strokeWidth={2} aria-hidden="true" /></span>
          ) : (
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Lock size={16} strokeWidth={2} aria-hidden="true" /></span>
          ),
          onClick: () => handleToggleStatusRow(m.id),
        },
        {
          id: 'delete',
          label: 'Supprimer',
          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
          onClick: () => handleDeleteRow(m.id),
        }
      );
      return detailActions;
    },
    [
      isReadOnlyAuditor,
      canIssueSmartPass,
      language,
      handleOpenRowDetails,
      handleEditRow,
      selectMember,
      handleRenewRow,
      handleToggleStatusRow,
      handleDeleteRow,
    ]
  );

  const filterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'branch',
        label: language === 'ar' ? 'الفرع' : language === 'fr' ? 'Branche' : 'Branch',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: language === 'ar' ? 'كل الفروع' : language === 'fr' ? 'Toutes les branches' : 'All Branches',
            count: members.length,
          },
          ...branchOptionsWithCounts,
        ],
      },
      {
        id: 'gender',
        label: language === 'ar' ? 'الجنس' : language === 'fr' ? 'Sexe / Genre' : 'Gender',
        value: genderFilter,
        onChange: setGenderFilter,
        kind: 'segmented',
        options: genderFilterOptions,
      },
      {
        id: 'age',
        label: language === 'ar' ? 'الفئات العمرية' : language === 'fr' ? "Tranches d'âge" : 'Age Groups',
        value: ageGroupFilter,
        onChange: setAgeGroupFilter,
        kind: 'tiles',
        columns: 3,
        options: [
          { val: 'All', label: language === 'ar' ? 'الكل' : language === 'fr' ? 'Tous' : 'All' },
          { val: 'under18', label: '<18' },
          { val: '18-25', label: '18-25' },
          { val: '26-40', label: '26-40' },
          { val: '41-60', label: '41-60' },
          { val: 'over60', label: '>60' },
        ].map((ag) => ({
          value: ag.val,
          label: ag.label,
          count: ageGroupCounts[ag.val] ?? 0,
        })),
      },
      {
        id: 'plan',
        label: t('member_filter_plan_label', language),
        value: planFilter,
        onChange: setPlanFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: t('member_filter_all_plans', language),
            count: members.length,
          },
          ...dynamicAvailablePlans.map((p) => ({
            value: p.id,
            label: compactFilterLabel(p.name).label,
            sublabel: p.price > 0 ? formatMoney(p.price, currency) : undefined,
            count: planCounts.get(p.id) ?? 0,
            tooltip: p.name,
          })),
        ],
      },
      {
        id: 'status',
        label: language === 'ar' ? 'حالة الحساب والوصول' : language === 'fr' ? 'Statut du compte' : 'Account Status',
        value: statusFilter,
        onChange: setStatusFilter,
        kind: 'segmented',
        options: extendedStatusOptions,
      },
    ],
    [
      language,
      branchFilter,
      members.length,
      branchOptionsWithCounts,
      genderFilter,
      genderFilterOptions,
      ageGroupFilter,
      ageGroupCounts,
      planFilter,
      dynamicAvailablePlans,
      planCounts,
      statusFilter,
      extendedStatusOptions,
      currency,
    ]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: branchFilter,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (genderFilter !== 'All') {
      chips.push({
        key: 'gender',
        label: genderFilterOptions.find((g) => g.value === genderFilter)?.label || genderFilter,
        onRemove: () => setGenderFilter('All'),
      });
    }
    if (ageGroupFilter !== 'All') {
      chips.push({
        key: 'age',
        label:
          ageGroupFilter === 'under18'
            ? '<18'
            : ageGroupFilter === 'over60'
            ? '>60'
            : ageGroupFilter,
        onRemove: () => setAgeGroupFilter('All'),
      });
    }
    if (planFilter !== 'All') {
      const fullPlanName =
        dynamicAvailablePlans.find((p) => p.id === planFilter)?.name ||
        plans.find((p) => p.id === planFilter)?.name ||
        planFilter;
      chips.push({
        key: 'plan',
        label: compactFilterLabel(fullPlanName).label,
        title: fullPlanName,
        onRemove: () => setPlanFilter('All'),
      });
    }
    if (statusFilter === 'Expired' || statusFilter === 'Archived') {
      chips.push({
        key: 'status',
        label: localizeStatus(statusFilter, language),
        onRemove: () => setStatusFilter('All'),
      });
    }
    return chips;
  }, [
    branchFilter,
    genderFilter,
    genderFilterOptions,
    ageGroupFilter,
    planFilter,
    dynamicAvailablePlans,
    plans,
    statusFilter,
    language,
  ]);

  const handleBulkBadges = useCallback(() => {
    const ids = selectedMemberIdsRef.current;
    const picked = Array.from(ids)
      .map((id) => membersByIdRef.current.get(id))
      .filter((m): m is Member => Boolean(m));
    if (picked.length > 0) {
      setBatchBadgeMembers(picked);
    }
  }, []);

  const bulkActions = useMemo<KineticBulkAction[]>(() => {
    const actions: KineticBulkAction[] = [
      {
        id: 'renew',
        label: language === 'ar' ? 'تجديد' : language === 'fr' ? 'Renouveler' : 'Renew',
        icon: <RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: handleBulkRenew,
      },
    ];
    if (capabilities.supportsClientCardStudio) {
      actions.push({
        id: 'badges',
        label: language === 'ar' ? 'بطاقات CR80' : language === 'fr' ? 'Badges CR80' : 'CR80 Badges',
        icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: handleBulkBadges,
      });
    }
    actions.push({
      id: 'archive',
      label: language === 'ar' ? 'أرشفة' : language === 'fr' ? 'Archiver' : 'Archive',
      icon: <Lock size={20} strokeWidth={1.8} aria-hidden="true" />,
      onClick: handleBulkArchive,
    });
    return actions;
  }, [language, capabilities.supportsClientCardStudio, handleBulkRenew, handleBulkBadges, handleBulkArchive]);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: members.length > 0,
  });

  // Two-phase mount: render Header, KPIs, and Toolbar immediately on Frame 0 (<16ms),
  // then mount KineticCollectionStage on Frame 1 via RAF to eliminate the 120ms mount freeze.
  const [mountCollectionStage, setMountCollectionStage] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMountCollectionStage(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const nextExpiry = useMemo(() => {
    if (statusFilter !== 'Expiring') return undefined;
    let best: { date: string; name: string; days: number } | undefined;
    for (let i = 0; i < preparedMembers.length; i++) {
      const item = preparedMembers[i];
      if (item.member.status !== 'Active' || item.daysRemaining <= 0) continue;
      if (!best || item.daysRemaining < best.days) {
        best = {
          date: item.expStr || item.member.expirationDate,
          name: item.member.fullName,
          days: item.daysRemaining,
        };
      }
    }
    return best;
  }, [preparedMembers, statusFilter]);

  const handleImportCsv = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) return;

        const defaultPlan = plans[0];
        const todayIso = new Date().toISOString().split('T')[0];

        let imported = 0;
        lines.forEach((line, idx) => {
          const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ''));
          if (idx === 0 && /nom|name|id/i.test(cols[0] || '') && /nom|name|phone|tel/i.test(cols[1] || '')) {
            return;
          }
          const cardId = cols[0] && cols.length >= 2 ? cols[0] : `NFC-${Date.now()}-${idx}`;
          const fullName = cols.length >= 2 ? cols[1] : cols[0];
          const phoneNumber = cols[2] || '';
          const planName = cols[3] || defaultPlan?.name || 'Standard';
          if (!fullName) return;
          const matchedPlan = plans.find((p) => p.name.toLowerCase() === planName.toLowerCase()) || defaultPlan;
          const expIso =
            matchedPlan?.durationDays != null && matchedPlan.durationDays > 0
              ? new Date(Date.now() + matchedPlan.durationDays * 864e5).toISOString().split('T')[0]
              : todayIso;
          addMember({
            fullName,
            email: '',
            phoneNumber,
            cardId,
            status: 'Active',
            startDate: todayIso,
            expirationDate: expIso,
            membershipPlanId: matchedPlan?.id,
            membershipPlanName: matchedPlan?.name || planName,
            remainingSessions:
              matchedPlan?.totalSessions != null && matchedPlan.totalSessions > 0
                ? matchedPlan.totalSessions
                : 999,
            gender: 'Male',
          });
          imported++;
        });
      };
      reader.readAsText(file);
    },
    [plans, addMember]
  );

  const formattedLastSync = useMemo(() => {
    if (!lastSyncedAt) return undefined;
    try {
      return new Date(lastSyncedAt).toLocaleTimeString(
        language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR',
        { hour: '2-digit', minute: '2-digit' }
      );
    } catch {
      return lastSyncedAt;
    }
  }, [lastSyncedAt, language]);

  const emptyStateProps = useMemo(() => {
    if (!isErrorState && !isBranchForbidden && sortedMembers.length > 0) {
      return undefined;
    }
    const esLocale = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
    const siteName = currentBranch?.name || 'Siège Principal';
    const tabParam =
      statusFilter === 'Expiring'
        ? 'renewals'
        : statusFilter !== 'All' && statusFilter !== 'Expired' && statusFilter !== 'Archived'
        ? statusFilter.toLowerCase()
        : undefined;

    return resolveEmptyState({
      error: isErrorState
        ? {
            status: networkMode === 'offline' ? 503 : 500,
            lastSync: formattedLastSync,
          }
        : undefined,
      forbidden: isBranchForbidden ? { site: siteName } : undefined,
      total: members.length,
      results: sortedMembers.length,
      query: searchQuery,
      tab: tabParam,
      filters: activeChips.map((c) => c.label),
      site: siteName,
      nextExpiry,
      locale: esLocale,
      handlers: {
        retry: () => {
          retry();
          void retryCloudSync();
        },
        clearSearch: () => setSearchQuery(''),
        addMember: isReadOnlyAuditor ? undefined : (prefill) => onAddMember(undefined, prefill),
        importFile: isReadOnlyAuditor ? undefined : () => csvInputRef.current?.click(),
        resetFilters: handleResetFilters,
        showAll: () => setStatusFilter('All'),
        requestAccess: () =>
          showToast({
            type: 'info',
            title:
              language === 'ar'
                ? 'تم إرسال طلب الصلاحية'
                : language === 'fr'
                ? 'Demande envoyée'
                : 'Access request sent',
            message: siteName,
          }),
        changeSite: () => openFastSwitch(),
        report: () =>
          showToast({
            type: 'info',
            title:
              language === 'ar'
                ? 'تم الإبلاغ عن المشكلة'
                : language === 'fr'
                ? 'Incident signalé'
                : 'Issue reported',
            message: syncErrorMessage || 'Code 503',
          }),
      },
    });
  }, [
    language,
    currentBranch?.name,
    statusFilter,
    isErrorState,
    networkMode,
    formattedLastSync,
    isBranchForbidden,
    members.length,
    sortedMembers.length,
    searchQuery,
    activeChips,
    nextExpiry,
    retry,
    retryCloudSync,
    onAddMember,
    handleResetFilters,
    showToast,
    openFastSwitch,
    syncErrorMessage,
  ]);

  const filterKey = `${deferredStatusFilter}|${deferredPlanFilter}|${deferredGenderFilter}|${deferredAgeGroupFilter}|${deferredBranchFilter}|${deferredSearchQuery}`;
  const membersLower = terminology.members.toLowerCase();

  if (
    showSkeleton &&
    !isTimedOut &&
    (!isErrorState || networkMode === 'force_skeleton') &&
    (members.length === 0 || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '140px', minWidth: '120px' },
        ]}
        viewMode={viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleImportCsv}
      />
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={resolveScreenTitle('membership_session', 'members', language)}
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : {
                label: `${t('action_add', language)} ${terminology.memberSingle}`,
                onClick: onAddMember,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-member',
              }
        }
      />

      <ScreenKpiBanner
        heading={`${terminology.members} & ${
          language === 'ar'
            ? 'مؤشرات التجديد'
            : language === 'fr'
            ? 'Rétention & Renouvellements'
            : 'Retention Health'
        }`}
        language={language}
        primaryCard={{
          label:
            language === 'ar'
              ? `قاعدة ${terminology.members} النشطة`
              : language === 'fr'
              ? `Base active ${membersLower}`
              : `Active ${terminology.members} Base`,
          badgeText: `↗ 100% ${
            language === 'ar' ? 'نشط' : language === 'fr' ? 'Actifs' : 'Active'
          }`,
          count: activeMembersCount,
          isActive: statusFilter === 'Active',
          onToggle: () => handleToggleKpiStatusFilter('Active'),
          title:
            language === 'ar'
              ? 'تصفية حسب المشتركين النشطين'
              : language === 'fr'
              ? 'Filtrer les adhérents actifs'
              : 'Filter active members',
        }}
        secondaryCard={{
          label:
            language === 'ar'
              ? 'تنبيهات انتهاء الاشتراك'
              : language === 'fr'
              ? 'Alertes de renouvellement'
              : 'Renewal & Retention Alert',
          badgeText:
            language === 'ar'
              ? `تنتهي قريباً (<${expiryWarningDays} يوم)`
              : language === 'fr'
              ? `expirent sous ${expiryWarningDays}j`
              : `expiring (<${expiryWarningDays}d)`,
          count: expiringCount,
          isActive: statusFilter === 'Expiring',
          onToggle: () => handleToggleKpiStatusFilter('Expiring'),
          title:
            language === 'ar'
              ? 'تصفية حسب الاشتراكات التي تنتهي قريباً'
              : language === 'fr'
              ? 'Filtrer les renouvellements imminents'
              : 'Filter expiring memberships',
        }}
        darkCard={{
          label:
            language === 'ar'
              ? 'الوافدون الجدد شهرياً'
              : language === 'fr'
              ? 'Adhésions du mois'
              : 'Monthly Inflow',
          badgeCount: displayMembers.length,
          badgePrefix: '+',
          badgeSuffix: membersLower,
          valueCount: displayMembers.length,
          valuePrefix: '+',
          caption:
            language === 'ar'
              ? 'باقات وحسابات جديدة هذا الشهر'
              : language === 'fr'
              ? 'Nouveaux forfaits et profils ce mois-ci'
              : 'New packages & client profiles this month',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            language === 'ar'
              ? 'قائمة المشتركين'
              : language === 'fr'
              ? 'Liste des adhérents'
              : 'Members Directory'
          }
          liveRegionText={
            displayMembers.length === 0
              ? 'Aucun adhérent ne correspond'
              : `${displayMembers.length} adhérent${displayMembers.length > 1 ? 's' : ''} trouvé${
                  displayMembers.length > 1 ? 's' : ''
                }`
          }
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            language === 'ar'
              ? `البحث في ${terminology.members}...`
              : language === 'fr'
              ? 'Rechercher...'
              : 'Search...'
          }
          statusOptions={quickStatusOptions}
          statusValue={statusFilter === 'Expired' || statusFilter === 'Archived' ? 'All' : statusFilter}
          onStatusChange={setStatusFilter}
          statusAriaLabel={language === 'ar' ? 'تصفية المشتركين' : 'Filtre des adhérents'}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterPopoverOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={toggleFilterPopover}
          viewMode={viewMode}
          onViewModeChange={(val) => setViewMode(val === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          exportTooltip={t('members_export_csv', language)}
          onPrint={handlePrintMembers}
          extraTrailingControls={
            (() => {
              const renewCount = autoRenewalCandidates.length + expiringCount;
              const renewLabel =
                language === 'ar'
                  ? 'التجديد التلقائي وتنبيهات الانتهاء'
                  : language === 'fr'
                  ? 'Renouvellements auto & rappels'
                  : 'Auto-renewals & alerts';
              return (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    data-testid="members-autorenew-alerts-btn"
                    onClick={() => setIsAutoRenewModalOpen(true)}
                    className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--brand-text)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    title={renewLabel}
                    aria-label={renewCount > 0 ? `${renewLabel} (${renewCount})` : renewLabel}
                  >
                    <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  {renewCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold leading-[18px] text-center flex items-center justify-center bg-[var(--badge-bg)] text-[var(--badge-fg)] tabular-nums"
                    >
                      {renewCount}
                    </span>
                  )}
                </div>
              );
            })()
          }
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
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
        {mountCollectionStage ? (
          <KineticCollectionStage<Member>
            scrollContainerRef={scrollContainerRef}
            items={isErrorState || isBranchForbidden ? EMPTY_MEMBERS : sortedMembers}
            keyExtractor={extractMemberId}
            columns={stageColumns}
            getRowData={getRowData}
            viewMode={displayViewMode}
            filterKey={filterKey}
            expandedIds={expandedMemberIds}
            selectedIds={selectedMemberIds}
            pinnedIds={pinnedMemberIds}
            openItemId={isDetailOpen ? selectedMember?.id ?? null : null}
            sortBy={memberSortBy}
            sortDir={memberSortDir}
            language={language}
            ariaLabel="Adhérents"
            emptyMessage={
              language === 'ar'
                ? 'لا يوجد مشتركين مطابقين.'
                : language === 'fr'
                ? 'Aucun adhérent ne correspond. Modifiez la recherche ou les filtres.'
                : 'No members match. Adjust search or filters.'
            }
            emptyState={emptyStateProps}
            onPruneSelection={handlePruneSelection}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSort={handleToggleSort}
            onSelectRow={handleSelectRow}
            onToggleExpand={toggleExpandMember}
            onOpenDetails={handleOpenRowDetails}
            onEdit={isReadOnlyAuditor ? undefined : handleEditRow}
            onSecondaryAction={handleMessageRow}
            onDelete={isReadOnlyAuditor ? undefined : handleDeleteRow}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
          />
        ) : viewMode === 'list' ? (
          <SkeletonTable
            columns={[
              { width: '2.5*', minWidth: '180px' },
              { width: '1.2*', minWidth: '100px' },
              { width: '1.2*', minWidth: '100px' },
            ]}
            rowCount={6}
            showHeaderControls={false}
          />
        ) : (
          <SkeletonCardGrid count={6} />
        )}
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterPopoverOpen}
        onClose={closeFilterPopover}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={displayMembers.length}
        entityPluralLabel={membersLower}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <MemberSlideOverInspector
        isOpen={isDetailOpen && Boolean(selectedMember)}
        member={selectedMember}
        allMembers={sortedMembers}
        openerElement={panelOpenerRef.current}
        initialTab={panelInitialTab}
        onClose={closeDetail}
        onSelectMember={handleInspectorSelectMember}
        onEdit={handleInspectorEdit}
        onDelete={handleInspectorDelete}
        onCheckIn={handleInspectorCheckIn}
        onRenew={handleInspectorRenew}
        onToggleBlock={handleInspectorToggleBlock}
        onUpdateNotes={handleInspectorUpdateNotes}
        showToast={handleInspectorToast}
      />

      <KineticFloatingBulkBar
        selectedCount={selectedMemberIds.size}
        language={language}
        actions={isReadOnlyAuditor ? bulkActions.filter((a) => a.id === 'badges') : bulkActions}
        onExport={handleExportCSV}
        onDelete={isReadOnlyAuditor ? undefined : handleBulkDelete}
        onClear={handleBulkClear}
      />

      <KineticModalShell
        isOpen={isAutoRenewModalOpen}
        onClose={() => setIsAutoRenewModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          data-testid="members-autorenew-modal"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[88dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] grid place-items-center shrink-0"
              >
                <BellRing size={18} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {language === 'ar'
                  ? 'التجديد التلقائي وتذكيرات الانتهاء'
                  : language === 'fr'
                  ? 'Renouvellements Auto & Rappels Échéance'
                  : 'Auto-Renewals & Expiry Reminders'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsAutoRenewModalOpen(false)}
              aria-label={language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            {autoRenewalCandidates.length > 0 ? (
              <div className="divide-y divide-[var(--atr-divider)] rounded-xl border border-[var(--atr-divider)]">
                {autoRenewalCandidates.map((c) => (
                  <div
                    key={c.member.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] truncate">
                        {c.member.fullName}
                      </div>
                      <div className="text-[var(--muted)] truncate">
                        {c.plan.name} → {c.nextExpirationDate}
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums text-[var(--ok-fg)] shrink-0">
                      {formatMoney(centimesToDzd(c.renewalAmountCentimes), currency)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div
                data-sq="card"
                data-sq-border="none"
                className="bg-[var(--panel)] p-4 t-small text-[var(--muted)]"
              >
                {language === 'ar'
                  ? 'لا توجد اشتراكات مفعّلة للتجديد التلقائي مستحقة خلال 7 أيام.'
                  : language === 'fr'
                  ? 'Aucun abonnement avec renouvellement automatique n’arrive à échéance sous 7 jours.'
                  : 'No auto-renew enabled memberships are due within the next 7 days.'}
              </div>
            )}
          </div>

          {!isReadOnlyAuditor && (
            <div className="shrink-0 flex flex-wrap justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button
                type="button"
                tone="soft"
                size={40}
                data-testid="members-send-expiry-reminders-btn"
                onClick={() => {
                  const res = runReminderEngineScan({ showSummaryToast: false });
                  showToast({
                    type: 'success',
                    title:
                      language === 'ar'
                        ? 'تم فحص التذكيرات'
                        : language === 'fr'
                        ? 'Rappels expirations envoyés'
                        : 'Expiry Reminders Processed',
                    message:
                      language === 'ar'
                        ? `تم إرسال ${res.sentCount}، مؤجل ${res.deferredCount}`
                        : language === 'fr'
                        ? `${res.sentCount} envoyé(s), ${res.deferredCount} différé(s) (heures calmes)`
                        : `${res.sentCount} sent, ${res.deferredCount} deferred (quiet hours)`,
                  });
                }}
              >
                <BellRing size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
                {language === 'ar'
                  ? 'إرسال تذكيرات الانتهاء'
                  : language === 'fr'
                  ? 'Envoyer rappels échéance'
                  : 'Send Expiry Reminders'}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={40}
                disabled={autoRenewalCandidates.length === 0}
                data-testid="members-run-autorenew-btn"
                onClick={() => {
                  const renewed = runAutoRenewalsForEligibleMembers(7);
                  showToast({
                    type: 'success',
                    title:
                      language === 'ar'
                        ? 'تم التجديد التلقائي'
                        : language === 'fr'
                        ? 'Renouvellements exécutés'
                        : 'Auto-Renewals Executed',
                    message:
                      language === 'ar'
                        ? `تم تجديد ${renewed.length} اشتراكات`
                        : language === 'fr'
                        ? `${renewed.length} abonnement(s) renouvelé(s)`
                        : `${renewed.length} membership(s) renewed`,
                  });
                  setIsAutoRenewModalOpen(false);
                }}
              >
                <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
                {language === 'ar'
                  ? 'تنفيذ التجديد التلقائي'
                  : language === 'fr'
                  ? 'Renouveler les éligibles'
                  : 'Run Auto-Renewals'}
              </Button>
            </div>
          )}
        </div>
      </KineticModalShell>

      {renewTargetMember && (() => {
        const grossPlanDzd = renewGrossPlanDzd;
        const grossAfterPromo = Math.max(0, grossPlanDzd - renewPromoDiscountDzd);
        const netRenewalDzd = Math.max(0, grossAfterPromo - renewRewardsDraft.totalDiscountDzd);
        const linkedPartyId = renewLinkedPartyId;

        return (
          <KineticModalShell
            isOpen={Boolean(renewTargetMember)}
            onClose={() => setRenewTargetMember(null)}
            maxWidthClass="max-w-md"
            zIndexClass="z-50"
            ariaLabel={language === 'ar' ? 'تجديد الاشتراك' : language === 'en' ? 'Renew Membership' : 'Renouveler l’abonnement'}
          >
            <div
              dir={language === 'ar' ? 'rtl' : 'ltr'}
              data-sq="panel"
              data-sq-border="solid"
              className="w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] text-[var(--ink)] max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                <h3 className="t-card font-semibold">
                  {language === 'ar' ? 'تجديد الاشتراك' : language === 'en' ? 'Renew Subscription' : 'Renouveler l’abonnement'}
                </h3>
                <button
                  type="button"
                  onClick={() => setRenewTargetMember(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
                <div data-sq="card" data-sq-border="none" className="p-3.5 bg-[var(--panel)] space-y-1.5 t-cap">
                  <div className="flex justify-between font-semibold">
                    <span>{renewTargetMember.fullName}</span>
                    <span>{renewPlanMatch?.name || renewTargetMember.membershipPlanName || '—'}</span>
                  </div>
                  <div className="flex justify-between tabular-nums text-[var(--muted)]">
                    <span>{language === 'ar' ? 'سعر الباقة' : language === 'en' ? 'Plan Rate' : 'Tarif formule'}</span>
                    <span className="font-semibold text-[var(--ink)]">{formatMoney(grossPlanDzd, currency)}</span>
                  </div>
                  {renewPromoDiscountDzd > 0 && (
                    <div className="flex justify-between tabular-nums text-[var(--ok-fg)] font-semibold">
                      <span>{language === 'ar' ? 'تخفيض العرض' : language === 'en' ? 'Promotion Discount' : 'Remise Promotion'}</span>
                      <span>-{formatMoney(renewPromoDiscountDzd, currency)}</span>
                    </div>
                  )}
                  {renewRewardsDraft.totalDiscountDzd > 0 && (
                    <div className="flex justify-between tabular-nums text-[var(--ok-fg)] font-semibold">
                      <span>{language === 'ar' ? 'خصم المكافآت' : language === 'en' ? 'Rewards / Avoir' : 'Fidélité / Avoir'}</span>
                      <span>-{formatMoney(renewRewardsDraft.totalDiscountDzd, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[var(--atr-divider)] font-semibold tabular-nums">
                    <span>{language === 'ar' ? 'الصافي للدفع' : language === 'en' ? 'Net Payable' : 'Net à payer'}</span>
                    <span className="text-[var(--brand-text)]">{formatMoney(netRenewalDzd, currency)}</span>
                  </div>
                </div>

                <CheckoutPromotionsWidget
                  branchId={currentBranch?.id}
                  partyId={linkedPartyId}
                  customerName={renewTargetMember.fullName}
                  subtotalHtDzd={grossPlanDzd}
                  tvaRate={currentBusinessConfig?.defaultTvaRate ?? 0}
                  formuleIds={renewFormuleIds}
                  manualCode={renewPromoCode}
                  onManualCodeChange={setRenewPromoCode}
                  evaluation={renewPromoEval}
                  compact
                />

                <CheckoutRewardsWidget
                  partyId={linkedPartyId}
                  phone={renewTargetMember.phoneNumber}
                  grossPayableDzd={grossAfterPromo}
                  value={renewRewardsDraft}
                  onChange={setRenewRewardsDraft}
                  compact
                />

                {netRenewalDzd > 0 && (
                  <label className="flex flex-col gap-1 t-cap pt-2 border-t border-[var(--atr-divider)]">
                    <span className="text-[var(--muted)] font-semibold">
                      {language === 'ar' ? 'طريقة الدفع' : language === 'en' ? 'Payment Method' : 'Mode de règlement'}
                    </span>
                    <select
                      value={renewPaymentMethod}
                      onChange={(e) => setRenewPaymentMethod(e.target.value)}
                      className="h-9 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--ink)]"
                    >
                      <option value="cash">{language === 'ar' ? 'نقداً' : language === 'en' ? 'Cash' : 'Espèces'}</option>
                      <option value="baridimob">BaridiMob</option>
                      <option value="cib">CIB / Edahabia</option>
                      <option value="bank_transfer">{language === 'ar' ? 'تحويل بنكي' : language === 'en' ? 'Bank Transfer' : 'Virement'}</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <Button type="button" tone="soft" size={40} onClick={() => setRenewTargetMember(null)}>
                  {language === 'ar' ? 'إلغاء' : language === 'en' ? 'Cancel' : 'Annuler'}
                </Button>
                <Button
                  type="button"
                  tone="accent"
                  size={40}
                  onClick={() => {
                    const promoLabel = renewPromoEval.appliedPromotions
                      .map((p) => p.promotion.code || p.promotion.name)
                      .join(', ');
                    renewMemberSubscription(renewTargetMember.id, {
                      paymentMethod: renewPaymentMethod,
                      rewardRedemption: renewRewardsDraft.totalDiscountDzd > 0 ? renewRewardsDraft : undefined,
                      promoDiscountDzd: renewPromoDiscountDzd > 0 ? renewPromoDiscountDzd : undefined,
                      promoNote: promoLabel || undefined,
                    });
                    if (renewPromoEval.appliedPromotions.length > 0) {
                      recordPromotionRedemptions({
                        appliedPromotions: renewPromoEval.appliedPromotions.map((a) => ({
                          promotionId: a.promotion.id,
                          discountDzd: a.discountDzd,
                        })),
                        sourceType: 'membership',
                        sourceId: `${renewTargetMember.id}_${Date.now()}`,
                        partyId: linkedPartyId,
                        customerName: renewTargetMember.fullName,
                        orderSubtotalHtDzd: grossPlanDzd,
                        tvaRate: currentBusinessConfig?.defaultTvaRate ?? 0,
                      });
                    }
                    setRenewTargetMember(null);
                  }}
                >
                  <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
                  {language === 'ar' ? 'تأكيد التجديد' : language === 'en' ? 'Confirm Renewal' : 'Valider renouvellement'}
                </Button>
              </div>
            </div>
          </KineticModalShell>
        );
      })()}

      {(smartPassMember || (batchBadgeMembers && batchBadgeMembers.length > 0)) && (() => {
        const toSubject = (m: Member): ClientSmartPassSubject => ({
          id: m.id,
          vertical: 'membership_session',
          businessId: m.businessId || currentBusiness?.id,
          branchName: resolveRecordBranch(m, branchesById, currentBranch, language).name,
          fullName: m.fullName,
          roleLabel: m.membershipPlanName || 'MEMBER',
          subtitle: m.subscriptionStatus ? String(m.subscriptionStatus).toUpperCase() : undefined,
          phone: m.phoneNumber,
          email: m.email,
          codeNumber: m.cardNumber || m.cardId || m.id.slice(0, 12),
          qrToken: m.qrToken,
          nfcUid: m.nfcUid,
          validUntil: m.expirationDate ? String(m.expirationDate).slice(0, 10) : undefined,
          statusLabel: m.subscriptionStatus,
        });
        const primary = smartPassMember || batchBadgeMembers![0];
        return (
          <ClientSmartPassModal
            isOpen={Boolean(smartPassMember || (batchBadgeMembers && batchBadgeMembers.length > 0))}
            onClose={() => {
              setSmartPassMember(null);
              setBatchBadgeMembers(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primary)}
            subjects={batchBadgeMembers && batchBadgeMembers.length > 1 ? batchBadgeMembers.map(toSubject) : undefined}
            credentials={crmCredentials.filter((c) => c.entityId === primary.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                sourceVertical: 'membership_session',
                entityId: primary.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Members Smart Pass');
            }}
            showToast={(msg) =>
              showToast({
                type: 'info',
                title: 'Smart Pass',
                message: msg,
              })
            }
          />
        );
      })()}

      {freezeTargetMember && (
        <MemberFreezeModal
          isOpen={Boolean(freezeTargetMember)}
          onClose={() => setFreezeTargetMember(null)}
          member={freezeTargetMember}
          checkInLogs={memberCheckIns}
          freezeLogs={memberFreezeLogs}
          locale={language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr'}
          onFreeze={freezeMemberSubscription}
          onResume={resumeMemberSubscription}
          showToast={(msg) =>
            showToast({
              type: 'info',
              title: language === 'ar' ? 'تجميد الاشتراك' : language === 'en' ? 'Freeze' : 'Gel',
              message: msg,
            })
          }
        />
      )}
    </div>
  );
});

MembershipMembersView.displayName = 'MembershipMembersView';
export const MembersScreen = MembershipMembersView;
