import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  ClipboardList,
  Plus,
  Check,
  X,
  UserCheck,
  Calendar,
  Phone,
  Mail,
  Eye,
  Pin,
  Edit,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentLeadsFromState,
  selectCurrentPlansFromState,
  selectCurrentBranchFromState,
  selectTerminologyFromState,
  showToast,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { RegistrationLead } from '../../../types/index';
import { Avatar } from '../../ui/Avatar';
import { Modal } from '../../ui/Modal';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { LeadModal } from '../../modals/LeadModal';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import {
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { localizeStatus } from '../../../utils/rules';
import { compactFilterLabel } from '../../../utils/filterLexicon';
import { t } from '../../../utils/i18n';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';

export interface WebsiteMembershipInscriptionsPanelProps {
  onAddLead?: () => void;
  titleOverride?: string;
}

export const WebsiteMembershipInscriptionsPanel: React.FC<WebsiteMembershipInscriptionsPanelProps> = React.memo(({
  onAddLead,
  titleOverride,
}) => {
  const {
    leads,
    plans,
    branches,
    currentBranch,
    terminology,
    language,
    isSyncing,
    networkMode,
    isSyncTimeout,
    lastSyncedAt,
  } = useAtriumSelector(
    (s) => ({
      leads: selectCurrentLeadsFromState(s),
      plans: selectCurrentPlansFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      terminology: selectTerminologyFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      isSyncTimeout: s.isSyncTimeout || false,
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );

  const {
    updateLeadStatus,
    deleteLead,
    convertLeadToMember,
    retryCloudSync,
    openSettingsTab,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();

  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isLocalLeadModalOpen, setIsLocalLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<RegistrationLead | null>(null);

  const [selectedLead, setSelectedLead] = useState<RegistrationLead | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [conversionLead, setConversionLead] = useState<RegistrationLead | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [convBillingMode, setConvBillingMode] = useState<'paid' | 'unpaid'>('paid');
  const [convPaymentMethod, setConvPaymentMethod] = useState<'cash' | 'cib' | 'baridimob' | 'bank_transfer'>('cash');
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(() => new Set());
  const [pinnedLeadIds, setPinnedLeadIds] = useState<Set<string>>(() => new Set());
  const [leadSortBy, setLeadSortBy] = useState('date');
  const [leadSortDir, setLeadSortDir] = useState<'asc' | 'desc'>('desc');

  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const handleTriggerAddLead = useCallback(() => {
    if (isReadOnlyAuditor) return;
    if (onAddLead) {
      onAddLead();
    } else {
      setEditingLead(null);
      setIsLocalLeadModalOpen(true);
    }
  }, [onAddLead, isReadOnlyAuditor]);

  const handleOpenEditLead = useCallback((lead: RegistrationLead) => {
    if (isReadOnlyAuditor) return;
    setEditingLead(lead);
    setIsLocalLeadModalOpen(true);
  }, [isReadOnlyAuditor]);

  const branchOptionsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    leads.forEach((l) => {
      const bName = resolveRecordBranch(l, branchesById, currentBranch, language).name;
      counts.set(bName, (counts.get(bName) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({
      value: name,
      label: name,
      count,
    }));
  }, [leads, branchesById, currentBranch, language]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (statusFilter !== 'All' && lead.status !== statusFilter) return false;
      if (planFilter !== 'All') {
        if (lead.preferredPlanId !== planFilter && lead.preferredPlanName !== planFilter) return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(lead, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const bName = resolveRecordBranch(lead, branchesById, currentBranch, language).name.toLowerCase();
        const matchesName = lead.fullName.toLowerCase().includes(q);
        const matchesPhone = (lead.phoneNumber || '').includes(q);
        const matchesEmail = (lead.email || '').toLowerCase().includes(q);
        if (!matchesName && !matchesPhone && !matchesEmail && !bName.includes(q)) return false;
      }
      return true;
    });
  }, [leads, statusFilter, planFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedLeads = useMemo(() => {
    return [...filteredLeads].sort((a, b) => {
      const aPinned = pinnedLeadIds.has(a.id);
      const bPinned = pinnedLeadIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (leadSortBy === 'applicant') {
        const cmp = a.fullName.localeCompare(b.fullName);
        return leadSortDir === 'asc' ? cmp : -cmp;
      }
      if (leadSortBy === 'plan') {
        const cmp = (a.preferredPlanName || '').localeCompare(b.preferredPlanName || '');
        return leadSortDir === 'asc' ? cmp : -cmp;
      }
      if (leadSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return leadSortDir === 'asc' ? cmp : -cmp;
      }
      if (leadSortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        const cmp = ba.localeCompare(bb);
        return leadSortDir === 'asc' ? cmp : -cmp;
      }
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return leadSortDir === 'asc' ? dateA - dateB : dateB - dateA;
    });
  }, [filteredLeads, pinnedLeadIds, leadSortBy, leadSortDir, branchesById, currentBranch, language]);

  const pendingCount = useMemo(() => leads.filter((l) => l.status === 'Pending').length, [leads]);
  const approvedCount = useMemo(() => leads.filter((l) => l.status === 'Approved').length, [leads]);
  const declinedCount = useMemo(() => leads.filter((l) => l.status === 'Declined').length, [leads]);

  const handleTogglePinLead = useCallback((leadOrId: RegistrationLead | string) => {
    const id = typeof leadOrId === 'string' ? leadOrId : leadOrId.id;
    setPinnedLeadIds((prev) => {
      const next = new Set<string>(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleStartConversion = useCallback((lead: RegistrationLead) => {
    if (isReadOnlyAuditor) return;
    setConversionLead(lead);
    setSelectedPlanId(lead.preferredPlanId || '');
    setConvBillingMode('paid');
    setConvPaymentMethod('cash');
  }, [isReadOnlyAuditor]);

  const selectedConversionPlan = useMemo(
    () => (selectedPlanId ? plans.find((p) => p.id === selectedPlanId) : undefined),
    [plans, selectedPlanId]
  );
  const selectedConversionPriceDzd = useMemo(() => {
    if (!selectedConversionPlan) return 0;
    const raw = (selectedConversionPlan as any).price;
    return Math.max(0, Number(typeof raw === 'number' ? raw : raw?.amount ?? 0));
  }, [selectedConversionPlan]);

  const handleConfirmConversion = useCallback(() => {
    if (!conversionLead || isReadOnlyAuditor) return;
    const plan = selectedConversionPlan;
    if (!plan) return;
    convertLeadToMember(
      conversionLead.id,
      plan.id,
      plan.name,
      plan.durationDays ?? 30,
      {
        billingMode: convBillingMode,
        paymentMethod: convPaymentMethod,
        amountDzd: selectedConversionPriceDzd,
      }
    );
    setConversionLead(null);
    if (selectedLead?.id === conversionLead.id) setSelectedLead(null);
  }, [
    conversionLead,
    isReadOnlyAuditor,
    selectedConversionPlan,
    convertLeadToMember,
    convBillingMode,
    convPaymentMethod,
    selectedConversionPriceDzd,
    selectedLead,
  ]);

  const handleBatchApprove = useCallback(() => {
    const targetIds = Array.from(selectedLeadIds);
    if (targetIds.length === 0) return;
    const convertible = targetIds
      .map((id) => leads.find((l) => l.id === id))
      .filter((lead): lead is RegistrationLead => {
        if (!lead || lead.status !== 'Pending') return false;
        return Boolean(lead.preferredPlanId && plans.some((p) => p.id === lead.preferredPlanId));
      });
    if (convertible.length === 0) return;
    runUndoBatch(
      {
        vertical: 'membership_session',
        operationType: 'bulk',
        affectedCount: convertible.length,
        toastType: 'success',
        summary: pickLocalizedText(language, {
          en: `Converted ${convertible.length} registration(s)`,
          fr: `${convertible.length} demande(s) convertie(s)`,
          ar: `تم اعتماد ${convertible.length} طلبات تسجيل`,
        }),
      },
      () => {
        convertible.forEach((lead) => {
          const matchedPlan = plans.find((p) => p.id === lead.preferredPlanId);
          if (!matchedPlan) return;
          convertLeadToMember(
            lead.id,
            matchedPlan.id,
            lead.preferredPlanName || matchedPlan.name,
            matchedPlan.durationDays ?? 0
          );
        });
      }
    );
    setSelectedLeadIds(new Set<string>());
  }, [selectedLeadIds, plans, leads, convertLeadToMember, language]);

  const handleBatchDelete = useCallback(() => {
    const targetIds = Array.from(selectedLeadIds);
    if (targetIds.length === 0) return;
    runUndoBatch(
      {
        vertical: 'membership_session',
        operationType: 'bulk',
        affectedCount: targetIds.length,
        toastType: 'info',
        summary: pickLocalizedText(language, {
          en: `Deleted ${targetIds.length} registration(s)`,
          fr: `${targetIds.length} demande(s) supprimée(s)`,
          ar: `تم حذف ${targetIds.length} طلبات`,
        }),
      },
      () => {
        targetIds.forEach((id) => deleteLead(id));
      }
    );
    setSelectedLeadIds(new Set<string>());
  }, [selectedLeadIds, deleteLead, language]);

  const handleExportCSV = useCallback(() => {
    const headers = [
      language === 'ar' ? 'مقدم الطلب' : language === 'fr' ? 'Candidat' : 'Applicant Name',
      language === 'ar' ? 'الهاتف' : language === 'fr' ? 'Téléphone' : 'Phone',
      language === 'ar' ? 'البريد الإلكتروني' : language === 'fr' ? 'E-mail' : 'Email',
      language === 'ar' ? 'الباقة المفضلة' : language === 'fr' ? 'Formule souhaitée' : 'Preferred Plan',
      language === 'ar' ? 'قناة الاستقطاب' : language === 'fr' ? "Canal d'acquisition" : 'Source',
      language === 'ar' ? 'الحالة' : language === 'fr' ? 'Statut' : 'Status',
      language === 'ar' ? 'الفرع' : language === 'fr' ? 'Branche' : 'Branch',
      language === 'ar' ? 'تاريخ التقديم' : language === 'fr' ? 'Date de soumission' : 'Submitted Date',
    ];
    const rows = sortedLeads.map((l) => [
      l.fullName,
      l.phoneNumber,
      l.email,
      l.preferredPlanName || '—',
      l.source,
      localizeStatus(l.status, language),
      resolveRecordBranch(l, branchesById, currentBranch, language).name,
      new Date(l.createdAt).toLocaleDateString(),
    ]);
    downloadCsvSafe(`atrium-leads-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [sortedLeads, language, plans, branchesById, currentBranch]);

  const handleResetFilters = useCallback(() => {
    setStatusFilter('All');
    setPlanFilter('All');
    setBranchFilter('All');
    setSearchQuery('');
    setIsFilterModalOpen(false);
  }, []);

  const hasActiveAdvancedFilters = planFilter !== 'All' || branchFilter !== 'All' || statusFilter === 'Declined';
  const activeFiltersCount =
    (planFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0) +
    (statusFilter === 'Declined' ? 1 : 0);

  const leadColumns = useMemo<ColumnDefinition<RegistrationLead>[]>(() => [
    {
      key: 'applicant',
      header: language === 'ar' ? 'مقدم الطلب' : language === 'fr' ? 'Candidat / Prospect' : 'Applicant',
      sortable: true,
      renderCell: (lead) => {
        const isPinned = pinnedLeadIds.has(lead.id);
        return (
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={lead.fullName} size={36} />
            <div className="min-w-0">
              <div className="t-label font-semibold text-[var(--ink)] truncate flex items-center gap-2">
                <span>{lead.fullName}</span>
                {isPinned && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
              </div>
              <div className="t-cap text-[var(--muted)] truncate">
                {lead.phoneNumber} · {lead.email}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'plan',
      header: language === 'ar' ? 'الباقة المفضلة' : language === 'fr' ? 'Formule souhaitée' : `Preferred ${terminology.plan}`,
      sortable: true,
      renderCell: (lead) => (
        <span className="inline-block px-2 py-1 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-small font-semibold truncate max-w-full">
          {lead.preferredPlanName || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: language === 'ar' ? 'الحالة' : language === 'fr' ? 'Statut' : 'Status',
      sortable: true,
      renderCell: (lead) => {
        const isApp = lead.status === 'Approved';
        const isDec = lead.status === 'Declined';
        return (
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
              isApp
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : isDec
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isApp ? 'bg-emerald-500' : isDec ? 'bg-rose-500' : 'bg-amber-500'
              }`}
            />
            {localizeStatus(lead.status, language)}
          </span>
        );
      },
    },
    {
      key: 'date',
      header: language === 'ar' ? 'التاريخ والاستقطاب' : language === 'fr' ? 'Date & Canal' : 'Date & Source',
      sortable: true,
      renderCell: (lead) => (
        <div className="tabular-nums">
          <span className="t-small font-medium text-[var(--ink)] block">
            {new Date(lead.createdAt).toLocaleDateString()}
          </span>
          <span className="t-cap text-[var(--muted)] truncate block">
            {lead.source}
          </span>
        </div>
      ),
    },
    {
      key: 'branch',
      header: language === 'ar' ? 'الفرع' : language === 'fr' ? 'Branche' : 'Branch',
      sortable: true,
      renderCell: (lead) => (
        <span className="t-small font-medium text-[var(--ink)]/85 truncate block">
          {resolveRecordBranch(lead, branchesById, currentBranch, language).name}
        </span>
      ),
    },
  ], [language, pinnedLeadIds, terminology.plan, plans, branchesById, currentBranch]);

  const statusOptions = useMemo(() => [
    {
      value: 'All',
      label: t('member_filter_all', language),
      count: leads.length,
    },
    {
      value: 'Pending',
      label: language === 'ar' ? 'منتظر' : language === 'fr' ? 'Attente' : 'Pending',
      count: pendingCount,
    },
    {
      value: 'Approved',
      label: language === 'ar' ? 'معتمد' : language === 'fr' ? 'Approuvé' : 'Approved',
      count: approvedCount,
    },
  ], [language, leads.length, pendingCount, approvedCount]);

  const filterSections = useMemo<KineticFilterSection[]>(() => [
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
          count: leads.length,
        },
        ...branchOptionsWithCounts,
      ],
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
          count: leads.length,
        },
        ...plans.map((p) => ({
          value: p.id,
          label: compactFilterLabel(p.name).label,
          tooltip: p.name,
        })),
      ],
    },
    {
      id: 'status',
      label: language === 'ar' ? 'حالة الطلب' : language === 'fr' ? 'Statut du dossier' : 'Request Status',
      value: statusFilter,
      onChange: setStatusFilter,
      kind: 'segmented',
      options: [
        ...statusOptions,
        {
          value: 'Declined',
          label: language === 'ar' ? 'مرفوض' : language === 'fr' ? 'Refusé' : 'Declined',
          count: declinedCount,
        },
      ],
    },
  ], [language, branchFilter, leads.length, branchOptionsWithCounts, planFilter, plans, statusFilter, statusOptions, declinedCount]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
    }
    if (planFilter !== 'All') {
      const fullName = plans.find((p) => p.id === planFilter)?.name || planFilter;
      chips.push({
        key: 'plan',
        label: compactFilterLabel(fullName).label,
        title: fullName,
        onRemove: () => setPlanFilter('All'),
      });
    }
    if (statusFilter === 'Declined') {
      chips.push({
        key: 'status',
        label: localizeStatus('Declined', language),
        onRemove: () => setStatusFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, planFilter, plans, statusFilter, language]);

  const getRowMeta = useCallback(
    (lead: RegistrationLead): Partial<KineticRowData> => {
      const planLabel = lead.preferredPlanName || '—';
      const branch = resolveRecordBranch(lead, branchesById, currentBranch, language);
      const statusVariant: KineticRowData['statusVariant'] =
        lead.status === 'Approved' ? 'active' : lead.status === 'Declined' ? 'blocked' : 'warning';
      return {
        subline: lead.phoneNumber || lead.email,
        categoryLabel: planLabel,
        statusLabel: localizeStatus(lead.status, language),
        statusVariant,
        metricPrimary: new Date(lead.createdAt).toLocaleDateString(),
        metricSecondary: lead.source || 'Direct',
        detailCol1: {
          heading: language === 'ar' ? 'بيانات المتقدم' : language === 'fr' ? 'Coordonnées' : 'Applicant Info',
          primaryText: lead.phoneNumber || '—',
          secondaryText: lead.email || '—',
          tertiaryText: branch.name,
        },
        detailCol2: {
          heading: language === 'ar' ? 'الاشتراك المطلوب' : language === 'fr' ? 'Formule & Canal' : 'Requested Plan',
          primaryText: planLabel,
          secondaryText: `${language === 'ar' ? 'القناة:' : language === 'fr' ? 'Source :' : 'Source:'} ${lead.source}`,
          tertiaryText: `${language === 'ar' ? 'البدء:' : language === 'fr' ? 'Début :' : 'Start:'} ${
            lead.preferredStartDate || (language === 'ar' ? 'فوري' : 'Immédiat')
          }`,
        },
        detailCol3: {
          heading: language === 'ar' ? 'ملاحظات الطلب' : language === 'fr' ? 'Notes du prospect' : 'Notes',
          primaryText: localizeStatus(lead.status, language),
          secondaryText: lead.notes || (language === 'ar' ? 'طلب جاهز للمراجعة' : 'Dossier prêt pour validation'),
        },
      };
    },
    [plans, branchesById, currentBranch, language]
  );

  const getFanActions = useCallback(
    (lead: RegistrationLead): KineticRowFanAction[] => {
      if (isReadOnlyAuditor) {
        return [
          {
            id: 'view',
            label: language === 'ar' ? 'عرض' : language === 'fr' ? 'Fiche' : 'View',
            icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
            onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
              setDrawerOpenerEl(e.currentTarget);
              setSelectedLead(lead);
            },
          },
        ];
      }
      return [
        ...(lead.status === 'Pending'
          ? [
              {
                id: 'convert',
                label: language === 'ar' ? 'اعتماد' : language === 'fr' ? 'Valider & Inscrire' : 'Convert',
                icon: <UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleStartConversion(lead),
              },
            ]
          : [
              {
                id: 'view',
                label: language === 'ar' ? 'عرض' : language === 'fr' ? 'Fiche' : 'View',
                icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
                  setDrawerOpenerEl(e.currentTarget);
                  setSelectedLead(lead);
                },
              },
            ]),
        {
          id: 'edit',
          label: language === 'ar' ? 'تعديل' : language === 'fr' ? 'Modifier' : 'Edit',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => handleOpenEditLead(lead),
        },
        {
          id: 'del',
          label: language === 'ar' ? 'حذف' : language === 'fr' ? 'Supprimer' : 'Delete',
          icon: <X size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => {
            if (deleteLead) deleteLead(lead.id);
            else updateLeadStatus(lead.id, 'Declined');
          },
        },
      ];
    },
    [isReadOnlyAuditor, language, handleStartConversion, handleOpenEditLead, deleteLead, updateLeadStatus]
  );

  const getDetailActions = useCallback(
    (lead: RegistrationLead): KineticDetailAction[] => [
      {
        id: 'view',
        label: language === 'ar' ? 'معاينة' : language === 'fr' ? 'Fiche complète' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedLead(lead),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: language === 'ar' ? 'تعديل' : language === 'fr' ? 'Modifier' : 'Edit',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEditLead(lead),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && lead.status === 'Pending'
        ? [
            {
              id: 'convert',
              label: language === 'ar' ? 'اعتماد' : language === 'fr' ? 'Convertir' : 'Convert',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)] dark:text-[var(--ok-fg)]"><UserCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleStartConversion(lead),
            },
            {
              id: 'decline',
              label: language === 'ar' ? 'رفض' : language === 'fr' ? 'Refuser' : 'Decline',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><X size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => updateLeadStatus(lead.id, 'Declined'),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, language, handleOpenEditLead, handleStartConversion, updateLeadStatus]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: leads.length > 0,
  });

  if (showSkeleton && (leads.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.2*', minWidth: '100px' },
        ]}
        viewMode={viewMode}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const conversionRate = leads.length > 0 ? Math.round((approvedCount / leads.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Compact Pipeline Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-[10px] bg-[var(--atr-hl)] text-[var(--brand-text)] grid place-items-center shrink-0">
            <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h3 className="t-small font-semibold text-[var(--ink)]">
            {titleOverride || `${terminology.registration} ${t('reg_requests_title', language)}`}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isReadOnlyAuditor && (
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleTriggerAddLead}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              <span>{t('reg_add_lead', language)}</span>
            </AtriumButton>
          )}
        </div>
      </div>

      <ScreenPod podRole="list">
        <ScreenCollectionToolbar
          title={`${terminology.registration} ${t('reg_requests_title', language)}`}
          liveRegionText={`${sortedLeads.length} ${language === 'ar' ? 'سجل' : language === 'fr' ? 'dossiers' : 'leads'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            language === 'ar'
              ? 'بحث باسم المتقدم، الهاتف...'
              : language === 'fr'
              ? 'Rechercher nom, tél, e-mail...'
              : 'Search applicant name, phone, email...'
          }
          statusOptions={statusOptions}
          statusValue={statusFilter === 'Declined' ? 'All' : statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={hasActiveAdvancedFilters}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={(mode) => setViewMode(mode === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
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
        <UniversalDataCollection<RegistrationLead>
          items={sortedLeads}
          keyExtractor={(lead) => lead.id}
          viewMode={displayViewMode}
          hideToolbar
          openItemId={selectedLead?.id ?? null}
          columns={leadColumns}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          selectedIds={selectedLeadIds}
          onSelectionChange={setSelectedLeadIds}
          pinnedIds={pinnedLeadIds}
          onPinToggle={handleTogglePinLead}
          onItemClick={(lead, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedLead(lead);
          }}
          onViewDetails={(lead, opener) => {
            setDrawerOpenerEl(opener || null);
            setSelectedLead(lead);
          }}
          onDelete={
            isReadOnlyAuditor
              ? undefined
              : (lead) => {
                  if (deleteLead) deleteLead(lead.id);
                  else updateLeadStatus(lead.id, 'Declined');
                }
          }
          bulkSecondaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label: language === 'ar' ? 'اعتماد وتحويل' : language === 'fr' ? 'Valider sélection' : 'Approve Selected',
                  icon: <UserCheck size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: handleBatchApprove,
                  variant: 'primary',
                }
          }
          onBulkDelete={isReadOnlyAuditor ? undefined : handleBatchDelete}
          sortBy={leadSortBy}
          sortDirection={leadSortDir}
          onSortChange={(colKey, dir) => {
            setLeadSortBy(colKey);
            setLeadSortDir(dir);
          }}
          customActions={(lead) =>
            !isReadOnlyAuditor && lead.status === 'Pending'
              ? [
                  {
                    label: language === 'ar' ? 'اعتماد وتحويل' : language === 'fr' ? 'Valider' : 'Convert',
                    icon: <UserCheck size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleStartConversion(lead),
                  },
                ]
              : [
                  {
                    label: language === 'ar' ? 'معاينة' : language === 'fr' ? 'Fiche' : 'View',
                    icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => setSelectedLead(lead),
                  },
                ]
          }
          emptyTitle={
            language === 'ar'
              ? 'لا توجد طلبات تسجيل'
              : language === 'fr'
              ? "Aucune demande d'inscription"
              : 'No Registration Requests'
          }
          emptyDescription={
            language === 'ar'
              ? 'لا توجد طلبات تطابق الفلتر الحالي'
              : language === 'fr'
              ? 'Aucun prospect ne correspond aux critères actuels.'
              : 'No intake leads match current filters.'
          }
          onResetFilters={handleResetFilters}
          hasActiveFilters={hasActiveAdvancedFilters || statusFilter !== 'All' || searchQuery.trim().length > 0}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedLeads.length}
        entityPluralLabel={language === 'ar' ? 'طلبات' : language === 'fr' ? 'dossiers' : 'leads'}
        hasActiveFilters={hasActiveAdvancedFilters}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<RegistrationLead>
        isOpen={selectedLead !== null}
        item={selectedLead}
        allItems={sortedLeads}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedLead?.fullName || ''}
        subtitle={selectedLead ? `${selectedLead.phoneNumber} · ${selectedLead.email}` : undefined}
        avatarText={selectedLead ? selectedLead.fullName.slice(0, 2).toUpperCase() : undefined}
        branchName={
          selectedLead
            ? resolveRecordBranch(selectedLead, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={selectedLead ? localizeStatus(selectedLead.status, language) : undefined}
        statusClassName={
          selectedLead?.status === 'Approved'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : selectedLead?.status === 'Declined'
            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
        }
        tabs={[
          { id: 'overview', label: language === 'ar' ? 'المرشح' : language === 'fr' ? 'Aperçu candidat' : 'Overview' },
          { id: 'plan', label: language === 'ar' ? 'الباقة المفضلة' : language === 'fr' ? 'Formule & Canal' : 'Preferred Plan' },
          { id: 'tracking', label: language === 'ar' ? 'المتابعة' : language === 'fr' ? 'Historique' : 'Tracking' },
        ]}
        holdToDelete={!isReadOnlyAuditor}
        onClose={() => setSelectedLead(null)}
        onSelectItem={(lead) => setSelectedLead(lead)}
        onDelete={
          !isReadOnlyAuditor
            ? (lead) => {
                deleteLead(lead.id);
                setSelectedLead(null);
              }
            : undefined
        }
        renderBody={(lead, activeTab) => {
          const planLabel = lead.preferredPlanName || '—';
          if (activeTab === 'plan') {
            return (
              <>
                <InspectorSection index={0} title={language === 'ar' ? 'الاشتراك المطلوب' : language === 'fr' ? 'Formule choisie' : 'Selected Plan'}>
                  <InspectorCard>
                    <InspectorKeyValue label={t('member_field_plan_package', language)} value={planLabel} mono={false} tone="accent" />
                    <InspectorKeyValue label={language === 'ar' ? 'قناة الاستقطاب' : 'Source'} value={lead.source} mono={false} />
                    <InspectorKeyValue
                      label={language === 'ar' ? 'تاريخ البدء' : 'Début souhaité'}
                      value={lead.preferredStartDate || (language === 'ar' ? 'فوري' : 'Immédiat')}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && lead.status === 'Pending' && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={language === 'ar' ? 'تحويل إلى مشترك الآن' : language === 'fr' ? "Valider l'adhésion & Créer" : 'Convert to Active Member'}
                      icon={<UserCheck size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => handleStartConversion(lead)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          if (activeTab === 'tracking') {
            return (
              <InspectorSection index={0} title={language === 'ar' ? 'سجل الطلب' : language === 'fr' ? 'Journal d’admission' : 'Intake Log'}>
                <InspectorCard>
                  <InspectorListItem
                    title={language === 'ar' ? 'تقديم الطلب' : 'Demande soumise'}
                    subtitle={`${new Date(lead.createdAt).toLocaleDateString()} · ${lead.source}`}
                    badge={{ label: localizeStatus(lead.status, language), tone: lead.status === 'Approved' ? 'ok' : lead.status === 'Declined' ? 'danger' : 'warn' }}
                    isLast={!lead.notes}
                  />
                  {lead.notes && (
                    <InspectorListItem title={lead.notes} subtitle={language === 'ar' ? 'ملاحظات المتقدم' : 'Remarques'} isLast />
                  )}
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={language === 'ar' ? 'إجراءات سريعة' : language === 'fr' ? 'Actions rapides' : 'Quick Actions'}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: language === 'ar' ? 'تعديل' : language === 'fr' ? 'Modifier' : 'Edit',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenEditLead(lead),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && lead.status === 'Pending'
                      ? [
                          {
                            id: 'convert',
                            label: language === 'ar' ? 'اعتماد وتحويل' : language === 'fr' ? 'Valider adhésion' : 'Convert',
                            icon: <UserCheck size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleStartConversion(lead),
                          },
                          {
                            id: 'decline',
                            label: language === 'ar' ? 'رفض الطلب' : language === 'fr' ? 'Refuser dossier' : 'Decline',
                            icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><X size={16} strokeWidth={2} aria-hidden="true" /></span>,
                            onClick: () => {
                              updateLeadStatus(lead.id, 'Declined');
                              setSelectedLead(null);
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'call',
                      label: language === 'ar' ? 'نسخ الهاتف' : language === 'fr' ? 'Copier Tél.' : 'Copy Phone',
                      icon: <Phone size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        navigator.clipboard?.writeText(lead.phoneNumber);
                        showToast?.({ type: 'success', title: 'Copié', message: lead.phoneNumber });
                      },
                    },
                    {
                      id: 'mail',
                      label: language === 'ar' ? 'نسخ الإيميل' : language === 'fr' ? 'Copier E-mail' : 'Copy Email',
                      icon: <Mail size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        navigator.clipboard?.writeText(lead.email);
                        showToast?.({ type: 'success', title: 'Copié', message: lead.email });
                      },
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={language === 'ar' ? 'بيانات الاتصال' : language === 'fr' ? 'Contact & Préférences' : 'Contact Info'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={language === 'ar' ? 'الهاتف' : 'Téléphone'}
                    icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={lead.phoneNumber || '—'}
                    copyText={lead.phoneNumber}
                    onCopied={(v) => showToast?.({ type: 'success', title: 'Copié', message: v })}
                  />
                  <InspectorKeyValue
                    label="E-mail"
                    icon={<Mail size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={lead.email || '—'}
                    copyText={lead.email}
                    onCopied={(v) => showToast?.({ type: 'success', title: 'Copié', message: v })}
                  />
                  <InspectorKeyValue
                    label={language === 'ar' ? 'الباقة المطلوبة' : 'Formule souhaitée'}
                    value={planLabel}
                    tone="accent"
                    mono={false}
                  />
                  <InspectorKeyValue
                    label={language === 'ar' ? 'تاريخ البدء' : 'Début souhaité'}
                    icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                    value={lead.preferredStartDate || (language === 'ar' ? 'فوري' : 'Immédiat')}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <Modal
        isOpen={conversionLead !== null}
        onClose={() => setConversionLead(null)}
        title={
          language === 'ar'
            ? 'اعتماد العضوية وتسجيل المشترك'
            : language === 'fr'
            ? "Valider l'adhésion et créer l'adhérent"
            : 'Convert Lead to Active Member'
        }
      >
        {conversionLead && (
          <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="space-y-4">
            <div
              data-sq="card"
              data-sq-border="solid"
              className="p-4 bg-[var(--chip)] t-cap space-y-1"
            >
              <div>
                <strong className="text-[var(--ink)]">
                  {language === 'ar' ? 'المتقدم:' : language === 'fr' ? 'Candidat :' : 'Applicant:'}
                </strong>{' '}
                {conversionLead.fullName}
              </div>
              <div>
                <strong className="text-[var(--ink)]">
                  {language === 'ar' ? 'الهاتف:' : language === 'fr' ? 'Téléphone :' : 'Phone:'}
                </strong>{' '}
                {conversionLead.phoneNumber} · {conversionLead.email}
              </div>
              <div>
                <strong className="text-[var(--ink)]">
                  {language === 'ar' ? 'القناة:' : language === 'fr' ? 'Canal :' : 'Source:'}
                </strong>{' '}
                {conversionLead.source}
              </div>
            </div>
            <div>
              <LabelSelect
                field="MembershipPlan"
                label={`${t('member_field_plan_package', language)} *`}
                value={selectedPlanId}
                onChange={(val) => setSelectedPlanId(val)}
                options={plans.map((p) => {
                  const rawPrice = (p as any).price;
                  const priceNum = Number(typeof rawPrice === 'number' ? rawPrice : rawPrice?.amount ?? 0);
                  return {
                    value: p.id,
                    label: p.name,
                    sublabel: `${p.durationDays != null ? `${p.durationDays} ${t('member_days_unit', language)}` : '—'} · ${priceNum.toLocaleString()} ${
                      language === 'ar' ? 'د.ج' : 'DA'
                    }`,
                  };
                })}
                searchable
                emptyActionLabel={
                  language === 'ar'
                    ? '+ إضافة باقة في الإعدادات'
                    : language === 'en'
                    ? '+ Add Plan in Settings'
                    : '+ Créer une formule (Paramètres)'
                }
                onEmptyAction={() => {
                  setConversionLead(null);
                  openSettingsTab('formules', 'formules_plans');
                }}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            {selectedConversionPlan && (
              <div
                data-sq="card"
                data-sq-border="none"
                className="bg-[var(--panel)] p-3.5 flex flex-wrap items-center justify-between gap-2 t-cap"
              >
                <div className="flex flex-wrap items-center gap-2 text-[var(--muted)] tabular-nums">
                  <span className="font-semibold text-[var(--ink)]">{selectedConversionPlan.name}</span>
                  <span>·</span>
                  <span>
                    {selectedConversionPlan.durationDays != null
                      ? `${selectedConversionPlan.durationDays} ${t('member_days_unit', language)}`
                      : '30 j'}
                  </span>
                  <span>·</span>
                  <span>
                    {selectedConversionPlan.totalSessions != null && selectedConversionPlan.totalSessions > 0
                      ? `${selectedConversionPlan.totalSessions} ${language === 'ar' ? 'حصص' : language === 'en' ? 'sessions' : 'séances'}`
                      : language === 'ar'
                      ? 'غير محدود'
                      : language === 'en'
                      ? 'Unlimited'
                      : 'Illimité'}
                  </span>
                </div>
                <span className="font-semibold tabular-nums text-[var(--brand-text)]">
                  {selectedConversionPriceDzd.toLocaleString('en-US')} DZD
                </span>
              </div>
            )}
            {selectedConversionPriceDzd > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="flex flex-col gap-1">
                  <label className="t-small font-medium text-[var(--text-2)]">
                    {language === 'ar' ? 'حالة الدفع' : language === 'en' ? 'Conversion Billing' : 'Règlement conversion'}
                  </label>
                  <LiveSegmentedControl
                    fullWidth
                    size="md"
                    value={convBillingMode}
                    onValueChange={(val) => setConvBillingMode(val as 'paid' | 'unpaid')}
                    options={[
                      {
                        value: 'paid',
                        label: language === 'ar' ? 'مدفوع الآن' : language === 'en' ? 'Paid Now' : 'Payé maintenant',
                      },
                      {
                        value: 'unpaid',
                        label: language === 'ar' ? 'غير مدفوع' : language === 'en' ? 'Unpaid / Balance' : 'À encaisser',
                      },
                    ]}
                    aria-label="Conversion billing mode"
                  />
                </div>
                {convBillingMode === 'paid' ? (
                  <LabelSelect
                    field="ConversionPaymentMethod"
                    label={language === 'ar' ? 'طريقة الدفع' : language === 'en' ? 'Payment Method' : 'Mode de paiement'}
                    value={convPaymentMethod}
                    onChange={(val) => setConvPaymentMethod(val as any)}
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
                    <span>+{selectedConversionPriceDzd.toLocaleString('en-US')} DZD</span>
                  </div>
                )}
              </div>
            )}
            <div
              data-sq="card"
              data-sq-border="solid"
              className="p-3 bg-[var(--atr-hl)] [--sq-stroke:var(--pri)]/25 t-cap text-[var(--brand-text)]"
            >
              {language === 'ar'
                ? 'عند التأكيد، سيتم إنشاء معرف بطاقة NFC تلقائياً، واعتماد الطلب، وتسجيل المشترك مباشرة.'
                : language === 'fr'
                ? "Dès validation, un badge NFC unique sera attribué, le dossier sera approuvé et l'adhérent actif immédiatement."
                : 'Upon confirmation, a unique NFC card credential will be generated automatically, the lead will be marked Approved, and the member will be enrolled immediately.'}
            </div>
            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
              <AtriumButton type="button" variant="ghost" onClick={() => setConversionLead(null)}>
                <span>{t('action_cancel', language)}</span>
              </AtriumButton>
              <AtriumButton
                type="button"
                variant="primary"
                onClick={handleConfirmConversion}
                icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
              >
                <span>
                  {language === 'ar'
                    ? 'تأكيد وإنشاء المشترك'
                    : language === 'fr'
                    ? "Confirmer & Créer l'adhérent"
                    : 'Confirm & Create Member'}
                </span>
              </AtriumButton>
            </div>
          </div>
        )}
      </Modal>

      {isLocalLeadModalOpen && (
        <LeadModal
          isOpen={isLocalLeadModalOpen}
          onClose={() => {
            setIsLocalLeadModalOpen(false);
            setEditingLead(null);
          }}
          leadToEdit={editingLead}
        />
      )}
    </div>
  );
});

WebsiteMembershipInscriptionsPanel.displayName = 'WebsiteMembershipInscriptionsPanel';
