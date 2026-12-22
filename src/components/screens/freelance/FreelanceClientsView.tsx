import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Users,
  Plus,
  Play,
  FileText,
  Briefcase,
  Mail,
  Phone,
  Globe,
  Edit2,
  CheckCircle,
  Trash2,
  AlertTriangle,
  X,
  Eye,
  QrCode,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentTimeLogsFromState,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmCredentialsFromState,
  showToast,
} from '../../../services/store';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { convertFreelanceAmountToTarget, getConfiguredFreelanceFxRates } from '../../../utils/freelanceDepth';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatCurrencyAmount, formatDuration } from '../../../utils/rules';
import { FreelanceClient, FreelanceClientStatus, CurrencyCode } from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { AtriumButton } from '../../ui/AtriumButton';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { buildClientQrPassPayload, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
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
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  useRetainedModalValue,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export const FreelanceClientsView: React.FC = () => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    freelanceClients,
    freelanceProjects,
    timeLogs,
    freelanceInvoices,
    branches,
    currentBranch,
    crmCredentials,
    currentBusinessConfig,
    currentUser,
  } = useAtriumSelector(
    (s) => ({
      freelanceClients: selectCurrentFreelanceClientsFromState(s),
      freelanceProjects: selectCurrentFreelanceProjectsFromState(s),
      timeLogs: selectCurrentTimeLogsFromState(s),
      freelanceInvoices: selectCurrentFreelanceInvoicesFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('freelance_solo', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessInvoices = useCanAccessScreen('shop');
  const configuredHourlyRate = currentBusinessConfig.categorySettings?.defaultHourlyRate ?? 45;
  const configuredCurrency = (currentBusinessConfig.currency || businessCurrency) as CurrencyCode;
  const tenantFxRates = useMemo(
    () => getConfiguredFreelanceFxRates(currentBusinessConfig.categorySettings),
    [currentBusinessConfig.categorySettings]
  );
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const {
    addFreelanceClient,
    updateFreelanceClient,
    deleteFreelanceClient,
    startTimer,
    billUnbilledHours,
    setScreen,
    upsertCrmCredential,
    revokeCrmCredential,
  } = useAtriumActions();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedClient, setSelectedClient] = useState<FreelanceClient | null>(null);
  const [smartPassClient, setSmartPassClient] = useState<FreelanceClient | null>(null);
  const [bulkSmartPassClients, setBulkSmartPassClients] = useState<FreelanceClient[] | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('profile');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [clientToEdit, setClientToEdit] = useState<FreelanceClient | null>(null);
  const [clientToDelete, setClientToDelete] = useState<FreelanceClient | null>(null);
  const [deleteCascade, setDeleteCascade] = useState(false);

  const [selectedClientIds, setSelectedClientIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedClientIds, setPinnedClientIds] = useState<Set<string>>(() => new Set<string>());
  const [clientSortBy, setClientSortBy] = useState<string>('client');
  const [clientSortDir, setClientSortDir] = useState<'asc' | 'desc'>('asc');

  const [formData, setFormData] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    country: 'Algeria',
    currency: configuredCurrency,
    hourlyRate: configuredHourlyRate,
    status: 'ProjectBased' as FreelanceClientStatus,
    monthlyRetainerHours: 0,
    monthlyRetainerAmount: 0,
    notes: '',
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const found = freelanceClients.find((c) => c.id === targetId);
      if (found) {
        setSearchQuery('');
        setSelectedStatus('all');
        setBranchFilter('All');
        setSelectedClient(found);
        setInspectorTab('profile');
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocus);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
  }, [freelanceClients]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    freelanceClients.forEach((c) => {
      const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [freelanceClients, branchesById, currentBranch, language]);

  const filteredClients = useMemo(() => {
    return freelanceClients.filter((client) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(client, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          client.name.toLowerCase().includes(q) ||
          (client.company && client.company.toLowerCase().includes(q)) ||
          client.email.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }
      if (selectedStatus !== 'all') {
        if (client.status.toLowerCase() !== selectedStatus.toLowerCase()) return false;
      }
      return true;
    });
  }, [freelanceClients, branchFilter, searchQuery, selectedStatus, branchesById, currentBranch, language]);

  const sortedClients = useMemo(() => {
    return [...filteredClients].sort((a, b) => {
      const aPinned = pinnedClientIds.has(a.id);
      const bPinned = pinnedClientIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (clientSortBy === 'client') {
        const cmp = a.name.localeCompare(b.name);
        return clientSortDir === 'asc' ? cmp : -cmp;
      }
      if (clientSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return clientSortDir === 'asc' ? cmp : -cmp;
      }
      if (clientSortBy === 'rate') {
        return clientSortDir === 'asc' ? a.hourlyRate - b.hourlyRate : b.hourlyRate - a.hourlyRate;
      }
      return 0;
    });
  }, [filteredClients, pinnedClientIds, clientSortBy, clientSortDir, branchesById, currentBranch, language]);

  const activeClient = useMemo(() => {
    if (!selectedClient) return null;
    return freelanceClients.find((c) => c.id === selectedClient.id) || selectedClient;
  }, [selectedClient, freelanceClients]);

  const totalClientsCount = freelanceClients.length;
  const activeRetainersCount = freelanceClients.filter((c) => c.status === 'ActiveRetainer').length;
  const projectBasedCount = freelanceClients.filter((c) => c.status === 'ProjectBased').length;
  const totalBilledEquiv = Math.round(
    freelanceInvoices
      .filter((inv) => inv.status === 'Paid')
      .reduce(
        (sum, inv) =>
          sum +
          convertFreelanceAmountToTarget(
            inv.totalAmount,
            inv.currency,
            businessCurrency,
            tenantFxRates,
            inv.fxRateToDzd
          ),
        0
      )
  );

  const getClientUnbilledTime = useCallback(
    (clientId: string) => {
      const unbilledLogs = timeLogs.filter(
        (log) => log.clientId === clientId && log.isBillable && !log.isInvoiced
      );
      const totalSeconds = unbilledLogs.reduce((acc, log) => acc + log.durationSeconds, 0);
      const unbilledAmount = unbilledLogs.reduce(
        (acc, log) => acc + (log.durationSeconds / 3600) * log.rateAtMoment,
        0
      );
      return {
        hours: Number((totalSeconds / 3600).toFixed(1)),
        seconds: totalSeconds,
        amount: Math.round(unbilledAmount),
        count: unbilledLogs.length,
      };
    },
    [timeLogs]
  );

  const handleOpenAddModal = useCallback(() => {
    setClientToEdit(null);
    setFormData({
      name: '',
      company: '',
      email: '',
      phone: '',
      country: 'Algeria',
      currency: configuredCurrency,
      hourlyRate: configuredHourlyRate,
      status: 'ProjectBased',
      monthlyRetainerHours: 0,
      monthlyRetainerAmount: 0,
      notes: '',
    });
    setIsAddModalOpen(true);
  }, [configuredCurrency, configuredHourlyRate]);

  const handleOpenEditModal = useCallback((client: FreelanceClient) => {
    setClientToEdit(client);
    setFormData({
      name: client.name,
      company: client.company || '',
      email: client.email,
      phone: client.phone || '',
      country: client.country || 'Algeria',
      currency: client.currency,
      hourlyRate: client.hourlyRate,
      status: client.status,
      monthlyRetainerHours: client.monthlyRetainerHours || 0,
      monthlyRetainerAmount: client.monthlyRetainerAmount || 0,
      notes: client.notes || '',
    });
    setIsAddModalOpen(true);
  }, []);

  const handleSubmitClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const trimmedEmail = formData.email.trim();
    if (!formData.name.trim()) {
      notifyModalValidationError();
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      notifyModalValidationError();
      showToast({
        type: 'error',
        title: isAr ? 'بريد غير صالح' : isFr ? 'Email invalide' : 'Invalid email',
        message: isAr
          ? 'يرجى التحقق من صيغة البريد الإلكتروني.'
          : isFr
          ? 'Veuillez saisir une adresse email valide.'
          : 'Please enter a valid email address.',
        category: 'freelance_solo',
      });
      return;
    }

    if (clientToEdit) {
      updateFreelanceClient(clientToEdit.id, {
        name: formData.name,
        company: formData.company,
        email: formData.email,
        phone: formData.phone,
        country: formData.country,
        currency: formData.currency,
        hourlyRate: Number(formData.hourlyRate),
        status: formData.status,
        monthlyRetainerHours: Number(formData.monthlyRetainerHours),
        monthlyRetainerAmount: Number(formData.monthlyRetainerAmount),
        notes: formData.notes,
      });
      if (selectedClient?.id === clientToEdit.id) {
        setSelectedClient({
          ...selectedClient,
          ...formData,
        });
      }
    } else {
      addFreelanceClient({
        name: formData.name,
        company: formData.company,
        email: formData.email,
        phone: formData.phone,
        country: formData.country,
        currency: formData.currency,
        hourlyRate: Number(formData.hourlyRate),
        status: formData.status,
        monthlyRetainerHours: Number(formData.monthlyRetainerHours),
        monthlyRetainerAmount: Number(formData.monthlyRetainerAmount),
        notes: formData.notes,
      });
    }

    setIsAddModalOpen(false);
  };

  const handleQuickStartTimer = useCallback(
    (client: FreelanceClient) => {
      if (isReadOnlyAuditor) return;
      const clientProjects = freelanceProjects.filter((p) => p.clientId === client.id);
      const activeProject = clientProjects[0];
      startTimer(
        client.id,
        client.name,
        activeProject ? activeProject.id : 'proj_general',
        activeProject ? activeProject.title : t('free_inv_default_item_desc', language),
        `${t('free_time_working_on_label', language)} ${client.name}`,
        activeProject?.deliverables[0]?.id,
        activeProject?.deliverables[0]?.title,
        true,
        false
      );
      showToast({
        type: 'success',
        title: t('free_timer_start', language),
        message: client.name,
        category: 'freelance_solo',
      });
    },
    [isReadOnlyAuditor, freelanceProjects, startTimer, t, language]
  );

  const handleQuickBill = useCallback(
    (client: FreelanceClient) => {
      if (isReadOnlyAuditor || !canAccessInvoices) return;
      try {
        billUnbilledHours(client.id, 0, `Invoice for unbilled hours - ${client.name}`);
        setScreen('shop');
      } catch (err: any) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر الفوترة' : isFr ? 'Facturation impossible' : 'Billing failed',
          message: String(err?.message || err),
          category: 'freelance_solo',
        });
      }
    },
    [isReadOnlyAuditor, canAccessInvoices, billUnbilledHours, setScreen, isAr, isFr]
  );

  const getClientRowMeta = useCallback(
    (client: FreelanceClient): KineticRowMeta => {
      const unbilled = getClientUnbilledTime(client.id);
      const clientProjectsCount = freelanceProjects.filter((p) => p.clientId === client.id).length;
      const branchInfo = resolveRecordBranch(client, branchesById, currentBranch, language);
      return {
        avatarText: client.name.slice(0, 2).toUpperCase(),
        subline: client.company || t('free_clients_private_client', language),
        categoryLabel: client.currency,
        statusVariant:
          client.status === 'ActiveRetainer'
            ? 'active'
            : client.status === 'ProjectBased'
            ? 'warning'
            : 'info',
        statusLabel:
          client.status === 'ActiveRetainer'
            ? t('free_clients_status_active_retainer', language)
            : client.status === 'ProjectBased'
            ? t('free_clients_status_project_based', language)
            : client.status,
        metricPrimary: `${formatCurrencyAmount(client.hourlyRate, client.currency)}${t('free_dash_per_hour', language)}`,
        metricSecondary:
          unbilled.amount > 0
            ? `${unbilled.hours}h ${isAr ? 'غير مفوترة' : isFr ? 'non fact.' : 'unbilled'}`
            : `${clientProjectsCount} ${t('free_nav_deliverables', language)}`,
        detailCol1: {
          heading: isAr ? 'التواصل والموقع' : isFr ? 'Contact & Pays' : 'Contact & Region',
          primaryText: client.email || client.phone || '—',
          secondaryText: client.country || (client.phone ? client.phone : '—'),
        },
        detailCol2: {
          heading: isAr ? 'التسعير والنشاط' : isFr ? 'Tarif & Activité' : 'Rate & Activity',
          primaryText: `${formatCurrencyAmount(client.hourlyRate, client.currency)}${t('free_dash_per_hour', language)}`,
          secondaryText:
            unbilled.amount > 0
              ? `${unbilled.hours}h · ${formatCurrencyAmount(unbilled.amount, client.currency)}`
              : `${clientProjectsCount} ${t('free_nav_deliverables', language)}`,
        },
        detailCol3: {
          heading: isAr ? 'الفرع والعقد' : isFr ? 'Branche & Contrat' : 'Branch & Terms',
          primaryText: branchInfo.name,
          secondaryText:
            client.status === 'ActiveRetainer' && client.monthlyRetainerHours
              ? `${client.monthlyRetainerHours}h / ${isAr ? 'شهر' : isFr ? 'mois' : 'mo'}`
              : client.currency,
        },
      };
    },
    [freelanceProjects, getClientUnbilledTime, branchesById, currentBranch, language, t, isAr, isFr]
  );

  const getClientFanActions = useCallback(
    (client: FreelanceClient): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedClient(client);
          setInspectorTab('profile');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'timer',
              label: t('free_timer_start', language),
              icon: <Play size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleQuickStartTimer(client),
            },
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => setClientToDelete(client),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, isAr, isFr, language, t, handleQuickStartTimer]
  );

  const getClientDetailActions = useCallback(
    (client: FreelanceClient): KineticDetailAction[] => {
      const unbilled = getClientUnbilledTime(client.id);
      return [
        {
          id: 'inspect',
          label: isAr ? 'فتح' : isFr ? 'Ouvrir' : 'Open',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => {
            setSelectedClient(client);
            setInspectorTab('profile');
          },
        },
        ...(!isReadOnlyAuditor
          ? [
              {
                id: 'timer',
                label: t('free_timer_start', language),
                icon: <Play size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleQuickStartTimer(client),
              },
              {
                id: 'edit',
                label: t('common_edit', language) || (isFr ? 'Modifier' : 'Edit'),
                icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => handleOpenEditModal(client),
              },
              ...(canAccessInvoices && unbilled.count > 0
                ? [
                    {
                      id: 'bill',
                      label: `${t('free_clients_quick_bill', language)} (${unbilled.hours}h)`,
                      icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
                      onClick: () => handleQuickBill(client),
                    },
                  ]
                : []),
              {
                id: 'del',
                label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
                icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                onClick: () => setClientToDelete(client),
              },
            ]
          : []),
      ];
    },
    [isReadOnlyAuditor, canAccessInvoices, getClientUnbilledTime, isAr, isFr, language, t, handleQuickStartTimer, handleOpenEditModal, handleQuickBill]
  );

  const clientColumns: ColumnDefinition<FreelanceClient>[] = useMemo(
    () => [
      {
        key: 'client',
        header: t('free_clients_table_client', language) || 'Client',
        width: '2.3*',
        minWidth: '210px',
        sortable: true,
        renderCell: (client) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-small shrink-0"
            >
              {client.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate hover:text-[var(--brand-text)] transition-colors">
                {client.name}
              </div>
              <div className="t-cap text-[var(--muted)] truncate flex items-center gap-1.5">
                <span className="truncate">{client.company || t('free_clients_private_client', language)}</span>
                {client.crmPartyId && (
                  <span className="shrink-0 text-emerald-700 dark:text-emerald-300 font-medium">
                    · {t('free_depth_crm_linked', language)}
                  </span>
                )}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.3*',
        minWidth: '125px',
        sortable: true,
        renderCell: (client) => {
          const bInfo = resolveRecordBranch(client, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'status',
        header: t('free_clients_table_status', language) || 'Status',
        width: '1.6*',
        minWidth: '130px',
        renderCell: (client) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold ${
              client.status === 'ActiveRetainer'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : client.status === 'ProjectBased'
                ? 'bg-[var(--atr-hl)] text-[var(--brand-text)]'
                : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
            }`}
          >
            {client.status === 'ActiveRetainer'
              ? t('free_clients_status_active_retainer', language)
              : client.status === 'ProjectBased'
              ? t('free_clients_status_project_based', language)
              : client.status}
          </span>
        ),
      },
      {
        key: 'rate',
        header: t('free_clients_hourly_rate', language),
        width: '1.6*',
        minWidth: '140px',
        sortable: true,
        renderCell: (client) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] tabular-nums">
              {formatCurrencyAmount(client.hourlyRate, client.currency)}
              {t('free_dash_per_hour', language)}
            </span>
            {client.monthlyRetainerHours ? (
              <span className="block t-cap text-[var(--muted)]">
                {client.monthlyRetainerHours}h Retainer
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: 'projects',
        header: t('free_kpi_active_projects', language),
        width: '1.2*',
        minWidth: '100px',
        renderCell: (client) => {
          const count = freelanceProjects.filter((p) => p.clientId === client.id).length;
          return (
            <span className="inline-flex items-center px-2 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--atr-ink-2)] tabular-nums">
              {count} {t('free_nav_deliverables', language)}
            </span>
          );
        },
      },
      {
        key: 'unbilled',
        header: t('free_kpi_unbilled_hours', language),
        width: '1.6*',
        minWidth: '130px',
        renderCell: (client) => {
          const unbilled = getClientUnbilledTime(client.id);
          return unbilled.amount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full t-small font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 tabular-nums">
              {unbilled.hours}h · {formatCurrencyAmount(unbilled.amount, client.currency)}
            </span>
          ) : (
            <span className="text-[var(--muted)] t-cap">0h</span>
          );
        },
      },
    ],
    [freelanceProjects, getClientUnbilledTime, language, t, branchesById, currentBranch, isAr, isFr]
  );

  const handleExportCSV = useCallback(() => {
    if (sortedClients.length === 0) return;
    const headers = [
      isAr ? 'معرف العميل' : 'Client ID',
      isAr ? 'اسم العميل' : 'Client Name',
      isAr ? 'الشركة' : 'Company',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'البريد الإلكتروني' : 'Email',
      isAr ? 'الهاتف' : 'Phone',
      isAr ? 'البلد' : 'Country',
      isAr ? 'العملة' : 'Currency',
      isAr ? 'سعر الساعة' : 'Hourly Rate',
      isAr ? 'الحالة' : 'Status',
      isAr ? 'ساعات الحجز الشهري' : 'Retainer Hours',
      isAr ? 'مبلغ الحجز الشهري' : 'Retainer Amount',
      isAr ? 'المشاريع' : 'Projects Count',
      isAr ? 'الساعات غير المفوترة' : 'Unbilled Hours',
      'QR Token',
      'Barcode EAN-13',
      'NFC UID',
    ];

    const rows = sortedClients.map((client) => {
      const clientProjects = freelanceProjects.filter((p) => p.clientId === client.id);
      const unbilled = getClientUnbilledTime(client.id);
      const bName = resolveRecordBranch(client, branchesById, currentBranch, language).name;
      const activeCreds = crmCredentials.filter((c) => c.entityId === client.id && c.status === 'active');
      const qr = activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue || buildClientQrPassPayload({ vertical: 'freelance_solo', clientId: client.id, businessId: client.businessId });
      const barcode = activeCreds.find((c) => c.credentialType === 'barcode_ean13' || c.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(client.id.replace(/\D/g, '').slice(-9) || client.id);
      const nfc = activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue || '';
      return [
        client.id,
        client.name,
        client.company || '',
        bName,
        client.email,
        client.phone || '',
        client.country || '',
        client.currency,
        client.hourlyRate,
        client.status,
        client.monthlyRetainerHours || 0,
        client.monthlyRetainerAmount || 0,
        clientProjects.length,
        unbilled.hours,
        qr,
        barcode,
        nfc,
      ];
    });

    downloadCsvSafe(
      `atrium_freelance_clients_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedClients, freelanceProjects, getClientUnbilledTime, crmCredentials, branchesById, currentBranch, language, isAr, isFr]);

  const handleBatchSetRetainer = () => {
    if (selectedClientIds.size === 0) return;
    const count = selectedClientIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `تفعيل عقد شهري (${count})`
          : isFr
          ? `Passage forfait (${count})`
          : `Set Active Retainer (${count})`,
      },
      () => {
        selectedClientIds.forEach((id) => {
          updateFreelanceClient(id, { status: 'ActiveRetainer' });
        });
      }
    );
    setSelectedClientIds(new Set());
  };

  const handleBatchSetProject = () => {
    if (selectedClientIds.size === 0) return;
    const count = selectedClientIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `تحويل للمشاريع (${count})`
          : isFr
          ? `Passage au projet (${count})`
          : `Set Project Based (${count})`,
      },
      () => {
        selectedClientIds.forEach((id) => {
          updateFreelanceClient(id, { status: 'ProjectBased' });
        });
      }
    );
    setSelectedClientIds(new Set());
  };

  const handleBatchDelete = () => {
    if (selectedClientIds.size === 0) return;
    const count = selectedClientIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `حذف عملاء (${count})`
          : isFr
          ? `Suppression clients (${count})`
          : `Delete clients (${count})`,
      },
      () => {
        selectedClientIds.forEach((id) => {
          deleteFreelanceClient(id, false);
          if (selectedClient?.id === id) setSelectedClient(null);
        });
      }
    );
    setSelectedClientIds(new Set());
  };

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('free_clients_all_statuses', language) },
      { value: 'activeretainer', label: t('free_clients_status_active_retainer', language) },
      { value: 'projectbased', label: t('free_clients_status_project_based', language) },
      { value: 'prospect', label: t('free_clients_status_prospect', language) },
    ],
    [t, language]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      { value: 'All', label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches', count: freelanceClients.length },
      ...Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];

    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الموقع' : isFr ? 'Branche' : 'Branch',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOpts,
      },
      {
        id: 'status',
        label: t('free_clients_status', language),
        value: selectedStatus,
        onChange: setSelectedStatus,
        resetValue: 'all',
        kind: 'segmented',
        options: statusOptions.map((o) => ({ value: o.value, label: String(o.label) })),
      },
    ];
  }, [isAr, isFr, freelanceClients.length, branchCounts, branchFilter, t, language, selectedStatus, statusOptions]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (selectedStatus !== 'all') {
      const matched = statusOptions.find((o) => o.value === selectedStatus);
      chips.push({
        key: 'status',
        label: String(matched?.label || selectedStatus),
        onRemove: () => setSelectedStatus('all'),
      });
    }
    return chips;
  }, [branchFilter, selectedStatus, statusOptions, isAr, isFr]);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (selectedStatus !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (freelanceClients || []).length > 0,
  });

  const retainedClientToDelete = useRetainedModalValue(clientToDelete);

  if (showSkeleton && ((freelanceClients || []).length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '220px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.4*', minWidth: '120px' },
          { width: '1.4*', minWidth: '120px' },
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
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('free_clients_crm_title', language)}
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : {
                label: t('free_clients_add_new', language),
                onClick: handleOpenAddModal,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-freelance-client',
              }
        }
      />

      {!isReadOnlyAuditor && selectedClientIds.size > 0 && (
        <div
          data-sq="card"
          data-sq-border="none"
          className="flex items-center justify-between p-3 px-4 bg-[var(--atr-hl)] animate-in fade-in slide-in-from-top-2"
        >
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--pri)] animate-pulse" />
            <span className="t-small font-semibold text-[var(--ink)]">
              {selectedClientIds.size}{' '}
              {isAr ? 'عملاء محددين' : isFr ? 'clients sélectionnés' : 'clients selected'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedClientIds(new Set())}
              className="px-3 py-2 t-small text-[var(--atr-ink-2)] hover:text-[var(--ink)] font-medium cursor-pointer"
            >
              {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect'}
            </button>
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl-sm"
              data-sq-border="none"
              onClick={handleBatchSetRetainer}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'تحويل لعقد شهري' : isFr ? 'Passer en Retainer' : 'Set Active Retainer'}</span>
            </button>
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl-sm"
              data-sq-border="none"
              onClick={handleBatchSetProject}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Briefcase size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'تحويل لمشروع' : isFr ? 'Passer au Projet' : 'Set Project Based'}</span>
            </button>
            {capabilities.supportsClientCardStudio && (
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={() => {
                  const chosen = freelanceClients.filter((c) => selectedClientIds.has(c.id));
                  if (chosen.length > 0) setBulkSmartPassClients(chosen);
                }}
                className="px-4 py-2 bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <QrCode size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'بطاقات CR80' : isFr ? 'Badges CR80' : 'CR80 Badges'}</span>
              </button>
            )}
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl-sm"
              data-sq-border="none"
              onClick={handleBatchDelete}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>{isAr ? 'حذف المحدد' : isFr ? 'Supprimer' : 'Delete'}</span>
            </button>
          </div>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'سعة ومؤشرات شبكة العملاء'
            : isFr
            ? 'Capacité & Santé du Portefeuille Clients'
            : 'Client Roster & Capacity'
        }
        language={language}
        primaryCard={{
          label: t('free_kpi_active_clients', language),
          badgeText: `${activeRetainersCount} ${isAr ? 'عقد شهري' : isFr ? 'forfaits' : 'retainers'}`,
          count: activeRetainersCount,
          tone: 'emerald',
          isActive: selectedStatus === 'activeretainer',
          onToggle: () =>
            setSelectedStatus((prev) => (prev === 'activeretainer' ? 'all' : 'activeretainer')),
        }}
        secondaryCard={{
          label: t('free_clients_status_project_based', language),
          badgeText: isAr ? 'بالـمشروع' : isFr ? 'au projet' : 'project-based',
          count: projectBasedCount,
          tone: 'terracotta',
          isActive: selectedStatus === 'projectbased',
          onToggle: () =>
            setSelectedStatus((prev) => (prev === 'projectbased' ? 'all' : 'projectbased')),
        }}
        darkCard={{
          label: t('free_kpi_invoiced_ytd', language),
          badgeCount: totalClientsCount,
          badgePrefix: '',
          badgeSuffix: isAr ? 'عميل' : 'clients',
          valueCount: totalBilledEquiv,
          valuePrefix: '',
          valueSuffix: ` ${businessCurrency}`,
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          caption: isAr ? 'إجمالي المقبوضات المسواة' : isFr ? 'Volume cumulé réglé' : 'Total paid revenue',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_clients_crm_title', language)}
          liveRegionText={`${sortedClients.length} ${isAr ? 'عملاء' : 'clients'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('free_search_clients_ph', language)}
          statusOptions={statusOptions}
          statusValue={selectedStatus}
          onStatusChange={setSelectedStatus}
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
            setSelectedStatus('all');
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
        <UniversalDataCollection<FreelanceClient>
          hideToolbar
          items={sortedClients}
          keyExtractor={(c) => c.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={clientColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          sortBy={clientSortBy}
          sortDirection={clientSortDir}
          onSortChange={(key, dir) => {
            setClientSortBy(key);
            setClientSortDir(dir);
          }}
          openItemId={activeClient?.id ?? null}
          onItemClick={(client, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedClient(client);
            setInspectorTab('profile');
          }}
          onViewDetails={(client, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedClient(client);
            setInspectorTab('profile');
          }}
          getRowMeta={getClientRowMeta}
          getFanActions={getClientFanActions}
          getDetailActions={getClientDetailActions}
          onEdit={isReadOnlyAuditor ? undefined : (client) => handleOpenEditModal(client)}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            const target = freelanceClients.find((c) => c.id === id);
            setPinnedClientIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) {
                next.delete(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Unpinned',
                    message: `${target.name} unpinned`,
                  });
                }
              } else {
                next.add(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Pinned',
                    message: `${target.name} pinned to top`,
                  });
                }
              }
              return next;
            });
          }}
          onDelete={isReadOnlyAuditor ? undefined : (client) => setClientToDelete(client)}
          customActions={
            isReadOnlyAuditor
              ? undefined
              : (client) => {
                  const unbilled = getClientUnbilledTime(client.id);
                  const actions = [
                    {
                      id: 'timer',
                      tooltip: t('free_timer_start', language),
                      icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                      iconColor: 'var(--pri)',
                      onClick: () => handleQuickStartTimer(client),
                    },
                  ];
                  if (canAccessInvoices && unbilled.count > 0) {
                    actions.push({
                      id: 'bill',
                      tooltip: `${t('free_clients_quick_bill', language)} (${unbilled.hours}h)`,
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      iconColor: '#10B981',
                      onClick: () => handleQuickBill(client),
                    });
                  }
                  return actions;
                }
          }
          pinnedIds={pinnedClientIds}
          selectedIds={isReadOnlyAuditor ? undefined : selectedClientIds}
          onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedClientIds}
          emptyTitle={t('free_clients_no_clients', language)}
          emptyDescription={t('free_clients_no_clients_desc', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_clients_add_new', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : handleOpenAddModal}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedClients.length}
        entityPluralLabel={isAr ? 'عملاء' : 'clients'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setSelectedStatus('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<FreelanceClient>
        isOpen={Boolean(activeClient)}
        item={activeClient}
        allItems={sortedClients}
        keyExtractor={(c) => c.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeClient?.name || ''}
        subtitle={activeClient?.company || t('free_clients_private_client', language)}
        categoryLabel={activeClient?.currency || businessCurrency}
        avatarText={activeClient ? activeClient.name.slice(0, 2).toUpperCase() : 'CL'}
        avatarColor="var(--pri)"
        branchName={
          activeClient
            ? resolveRecordBranch(activeClient, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeClient
            ? activeClient.status === 'ActiveRetainer'
              ? t('free_clients_status_active_retainer', language)
              : activeClient.status === 'ProjectBased'
              ? t('free_clients_status_project_based', language)
              : activeClient.status
            : undefined
        }
        statusClassName={
          activeClient?.status === 'ActiveRetainer'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeClient?.status === 'ProjectBased'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'profile', label: isAr ? 'الملف' : isFr ? 'Profil' : 'Profile' },
          { id: 'projects', label: isAr ? 'المشاريع' : isFr ? 'Projets' : 'Projects' },
          { id: 'unbilled', label: isAr ? 'الفوترة' : isFr ? 'À facturer' : 'Unbilled' },
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(c) => {
          setSelectedClient(c);
          setInspectorTab('profile');
        }}
        onClose={() => setSelectedClient(null)}
        onDelete={isReadOnlyAuditor ? undefined : (c) => setClientToDelete(c)}
        holdToDelete={false}
        renderBody={(client, tab) => {
          const clientProjects = freelanceProjects.filter((p) => p.clientId === client.id);
          const unbilled = getClientUnbilledTime(client.id);
          const clientLogs = timeLogs
            .filter((tl) => tl.clientId === client.id && !tl.isInvoiced)
            .slice(0, 6);

          if (isPhase2_5Enabled() && tab === 'crm360') {
            return (
              <Customer360Panel
                sourceVertical="freelance_solo"
                entityType="freelance_client"
                entityId={client.id}
                partyKind={client.company ? 'company' : 'person'}
                displayName={client.company ? `${client.name} (${client.company})` : client.name}
                phone={client.phone}
                email={client.email}
                nif={(client as any).nif}
              />
            );
          }

          if (tab === 'projects') {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={`${t('free_kpi_active_projects', language)} (${clientProjects.length})`}
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClient(null);
                        setScreen('scheduler');
                      }}
                      className="text-[var(--brand-text)] hover:underline t-small font-semibold cursor-pointer"
                    >
                      {t('free_clients_manage_deliv', language)}
                    </button>
                  }
                >
                  {clientProjects.length > 0 ? (
                    <InspectorCard>
                      {clientProjects.map((project, idx) => (
                        <InspectorListItem
                          key={project.id}
                          title={project.title}
                          subtitle={`${project.loggedHours}h / ${project.estimatedHours}h · ${formatCurrencyAmount(project.budget, project.currency)}`}
                          badge={{
                            label:
                              project.stage === 'InProgress'
                                ? t('free_stage_in_progress', language)
                                : project.stage === 'ClientReview'
                                ? t('free_stage_client_review', language)
                                : project.stage === 'Approved'
                                ? t('free_stage_approved', language)
                                : String(project.stage),
                            tone: project.stage === 'Approved' ? 'ok' : 'accent',
                          }}
                          isLast={idx === clientProjects.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  ) : (
                    <InspectorCard>
                      <InspectorKeyValue
                        label={t('free_kpi_active_projects', language)}
                        value={isAr ? 'لا توجد مشاريع مرتبطة' : isFr ? 'Aucun projet associé' : 'No active projects yet'}
                        isLast
                      />
                    </InspectorCard>
                  )}
                </InspectorSection>
                <InspectorSection index={1} title={t('free_clients_notes', language)}>
                  {isReadOnlyAuditor ? (
                    <InspectorCard>
                      <InspectorKeyValue
                        label={t('free_clients_notes', language)}
                        value={client.notes || '—'}
                        isLast
                      />
                    </InspectorCard>
                  ) : (
                    <InspectorNotesField
                      value={client.notes || ''}
                      onSave={(next) => updateFreelanceClient(client.id, { notes: next })}
                    />
                  )}
                </InspectorSection>
              </>
            );
          }

          if (tab === 'unbilled') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatCurrencyAmount(unbilled.amount, client.currency)}
                    tone={unbilled.amount > 0 ? 'accent' : 'ok'}
                    caption={`${unbilled.hours}h ${t('free_kpi_unbilled_hours', language)}`}
                    action={
                      !isReadOnlyAuditor && canAccessInvoices && unbilled.count > 0
                        ? {
                            label: `${t('free_clients_gen_invoice', language)} (${unbilled.hours}h)`,
                            onClick: () => handleQuickBill(client),
                          }
                        : undefined
                    }
                  />
                </InspectorSection>
                <InspectorSection
                  index={1}
                  title={`${t('free_clients_unbilled_logs', language)} (${clientLogs.length})`}
                >
                  {clientLogs.length > 0 ? (
                    <InspectorCard>
                      {clientLogs.map((log, idx) => (
                        <InspectorListItem
                          key={log.id}
                          title={log.taskDescription}
                          subtitle={log.date}
                          metaRight={formatDuration(log.durationSeconds)}
                          isLast={idx === clientLogs.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  ) : (
                    <InspectorCard>
                      <InspectorKeyValue
                        label={t('free_clients_unbilled_logs', language)}
                        value={isAr ? 'لا توجد ساعات غير مفوترة' : isFr ? 'Aucune heure non facturée' : 'No unbilled entries'}
                        isLast
                      />
                    </InspectorCard>
                  )}
                </InspectorSection>
                {!isReadOnlyAuditor && canAccessInvoices && unbilled.count > 0 && (
                  <InspectorSection index={2}>
                    <InspectorWideButton
                      label={`${t('free_clients_gen_invoice', language)} (${unbilled.hours}h)`}
                      icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => handleQuickBill(client)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'timer',
                            label: t('free_timer_start', language),
                            icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleQuickStartTimer(client),
                          },
                          {
                            id: 'edit',
                            label: t('common_edit', language) || (isFr ? 'Modifier' : 'Edit'),
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenEditModal(client),
                          },
                        ]
                      : []),
                    ...(capabilities.supportsClientCardStudio
                      ? [
                          {
                            id: 'smartpass',
                            label: isAr ? 'بطاقة Smart Pass' : isFr ? 'Smart Pass' : 'Smart Pass',
                            icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setSmartPassClient(client),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && canAccessInvoices && unbilled.count > 0
                      ? [
                          {
                            id: 'bill',
                            label: t('free_clients_quick_bill', language),
                            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleQuickBill(client),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>
              <InspectorSection
                index={1}
                title={isAr ? 'بيانات الاتصال' : isFr ? 'Coordonnées' : 'Contact Information'}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('free_clients_email', language)}
                    value={client.email}
                    icon={<Mail size={20} strokeWidth={1.8} aria-hidden="true" />}
                    copyText={client.email}
                  />
                  {client.phone && (
                    <InspectorKeyValue
                      label={t('free_clients_phone', language)}
                      value={client.phone}
                      icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                      copyText={client.phone}
                    />
                  )}
                  <InspectorKeyValue
                    label={isAr ? 'البلد والعملة' : isFr ? 'Pays & Devise' : 'Country & Billing'}
                    value={`${client.country || 'Algeria'} · ${client.currency}`}
                    icon={<Globe size={20} strokeWidth={1.8} aria-hidden="true" />}
                    isLast={!client.crmPartyId}
                  />
                  {client.crmPartyId && (
                    <InspectorKeyValue
                      label={t('free_depth_crm_linked', language)}
                      value={client.crmPartyId}
                      mono
                      tone="ok"
                      isLast
                    />
                  )}
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={2} title={t('free_clients_contract_terms', language)}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('free_clients_hourly_rate', language)}
                    value={`${formatCurrencyAmount(client.hourlyRate, client.currency)}${t('free_dash_per_hour', language)}`}
                    mono
                    tone="accent"
                  />
                  <InspectorKeyValue
                    label={t('free_clients_monthly_retainer', language)}
                    value={`${client.monthlyRetainerHours || 0} ${t('free_dash_hours_unit', language)}`}
                    mono
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      {/* Add / Edit Client Modal */}
      <KineticModalShell
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={
          clientToEdit
            ? t('free_clients_modal_title_edit', language)
            : t('free_clients_modal_title_add', language)
        }
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {clientToEdit
                ? t('free_clients_modal_title_edit', language)
                : t('free_clients_modal_title_add', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="free-client-form" onSubmit={handleSubmitClient} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="ClientName"
                label={`${t('free_clients_full_name', language)} *`}
                required
                value={formData.name}
                onChange={(v) => setFormData({ ...formData, name: v })}
                placeholder={t('free_clients_ph_name', language)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="Company"
                label={t('free_clients_company', language)}
                value={formData.company}
                onChange={(v) => setFormData({ ...formData, company: v })}
                placeholder={t('free_clients_ph_company', language)}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="ClientEmail"
                label={t('free_clients_email', language)}
                type="email"
                value={formData.email}
                onChange={(v) => setFormData({ ...formData, email: v })}
                placeholder={t('free_clients_ph_email', language)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="ClientPhone"
                label={t('free_clients_phone', language)}
                type="tel"
                value={formData.phone}
                onChange={(v) => setFormData({ ...formData, phone: v })}
                placeholder={t('free_clients_ph_phone', language)}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelSelect
                field="Currency"
                label={t('free_clients_currency', language)}
                value={formData.currency}
                onChange={(val) =>
                  setFormData({
                    ...formData,
                    currency: val as CurrencyCode,
                  })
                }
                options={[
                  { value: 'DZD', label: 'DZD (DA)' },
                  { value: 'EUR', label: 'EUR (€)' },
                  { value: 'USD', label: 'USD ($)' },
                ]}
                height={40}
                corner={12}
              />
              <LabelInput
                field="HourlyRate"
                label={t('free_clients_hourly_rate', language)}
                type="number"
                value={formData.hourlyRate ? String(formData.hourlyRate) : ''}
                onChange={(v) => setFormData({ ...formData, hourlyRate: Number(v) || 0 })}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="Status"
                label={t('free_clients_status', language)}
                value={formData.status}
                onChange={(val) =>
                  setFormData({
                    ...formData,
                    status: val as FreelanceClientStatus,
                  })
                }
                options={[
                  {
                    value: 'ActiveRetainer',
                    label: t('free_clients_status_active_retainer', language),
                  },
                  {
                    value: 'ProjectBased',
                    label: t('free_clients_status_project_based', language),
                  },
                  { value: 'Prospect', label: t('free_clients_status_prospect', language) },
                  { value: 'Archived', label: t('free_clients_status_archived', language) },
                ]}
                height={40}
                corner={12}
              />
            </div>

            {formData.status === 'ActiveRetainer' && (
              <div
                data-sq="card"
                data-sq-border="none"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-amber-50/70 dark:bg-amber-950/25"
              >
                <LabelInput
                  field="RetainerHours"
                  label={t('free_clients_retainer_hours', language)}
                  type="number"
                  value={formData.monthlyRetainerHours ? String(formData.monthlyRetainerHours) : ''}
                  onChange={(v) =>
                    setFormData({ ...formData, monthlyRetainerHours: Number(v) || 0 })
                  }
                  placeholder={t('free_clients_ph_retainer_hrs', language)}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="FlatFee"
                  label={t('free_clients_flat_fee', language)}
                  type="number"
                  value={formData.monthlyRetainerAmount ? String(formData.monthlyRetainerAmount) : ''}
                  onChange={(v) =>
                    setFormData({
                      ...formData,
                      monthlyRetainerAmount: Number(v) || 0,
                    })
                  }
                  placeholder={t('free_clients_ph_flat_fee', language)}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            )}

            <div className="pt-3 border-t border-[var(--atr-divider)]">
              <LabelTextarea
                field="ClientNotes"
                label={t('free_clients_notes', language)}
                rows={2}
                value={formData.notes}
                onChange={(v) => setFormData({ ...formData, notes: v })}
                placeholder={t('free_clients_notes_ph', language)}
                width="100%"
                corner={12}
              />
            </div>
          </form>

          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAddModalOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-client-form" tone="accent" size={40}>
              {clientToEdit
                ? t('free_clients_save_changes', language)
                : t('free_clients_create_btn', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Delete Client Confirmation Modal */}
      <KineticModalShell
        isOpen={Boolean(clientToDelete)}
        onClose={() => {
          setClientToDelete(null);
          setDeleteCascade(false);
        }}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_clients_delete', language)}
      >
        {retainedClientToDelete && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center gap-3 text-rose-600 dark:text-rose-400 shrink-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-10 h-10 bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center shrink-0"
              >
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('free_clients_delete', language)}
              </h3>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
              <p className="t-cap text-[var(--atr-ink-2)]">
                {t('free_clients_delete_confirm', language)}{' '}
                <strong className="text-[var(--ink)] font-semibold">
                  {retainedClientToDelete.name}
                </strong>{' '}
                ({retainedClientToDelete.company || t('free_clients_private_badge', language)})?
              </p>

              <div
                data-sq="card"
                data-sq-border="none"
                className="flex items-start justify-between gap-3 p-3 bg-[var(--panel)] t-cap text-[var(--atr-ink-2)]"
              >
                <div>
                  <span className="font-semibold block text-[var(--ink)]">
                    {t('free_clients_cascade_delete', language)}
                  </span>
                  <span className="t-cap text-[var(--muted)] block mt-0.5">
                    {t('free_clients_cascade_desc', language)}
                  </span>
                </div>
                <LiveSwitch
                  checked={deleteCascade}
                  onCheckedChange={setDeleteCascade}
                  aria-label={t('free_clients_cascade_delete', language)}
                  className="shrink-0 mt-0.5"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => {
                  setClientToDelete(null);
                  setDeleteCascade(false);
                }}
              >
                {t('free_clients_cancel', language)}
              </Button>
              <AtriumButton
                type="button"
                variant="danger"
                size="md"
                onClick={() => {
                  if (clientToDelete) {
                    deleteFreelanceClient(clientToDelete.id, deleteCascade);
                    if (selectedClient?.id === clientToDelete.id) {
                      setSelectedClient(null);
                    }
                    setClientToDelete(null);
                    setDeleteCascade(false);
                  }
                }}
              >
                {t('free_clients_delete', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {capabilities.supportsClientCardStudio && (smartPassClient || (bulkSmartPassClients && bulkSmartPassClients.length > 0)) && (() => {
        const toSubject = (c: FreelanceClient): ClientSmartPassSubject => {
          const activeCreds = crmCredentials.filter((cr) => cr.entityId === c.id && cr.status === 'active');
          return {
            id: c.id,
            vertical: 'freelance_solo',
            businessId: c.businessId,
            branchName: resolveRecordBranch(c, branchesById, currentBranch, language).name,
            fullName: c.name,
            roleLabel: c.status === 'ActiveRetainer' ? 'RETAINER VIP' : 'CLIENT PROJET',
            subtitle: c.company || c.email,
            phone: c.phone,
            codeNumber: c.id.slice(0, 12).toUpperCase(),
            qrToken: activeCreds.find((cr) => cr.credentialType === 'qr')?.credentialValue,
            nfcUid: activeCreds.find((cr) => cr.credentialType === 'nfc_uid')?.credentialValue,
            statusLabel: c.status,
          };
        };
        const primaryClient = smartPassClient || bulkSmartPassClients![0];
        const batchSubjects = bulkSmartPassClients ? bulkSmartPassClients.map(toSubject) : undefined;
        return (
          <ClientSmartPassModal
            isOpen={Boolean(smartPassClient || bulkSmartPassClients)}
            onClose={() => {
              setSmartPassClient(null);
              setBulkSmartPassClients(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primaryClient)}
            subjects={batchSubjects}
            credentials={crmCredentials.filter((c) => c.entityId === primaryClient.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                partyId: primaryClient.crmPartyId,
                sourceVertical: 'freelance_solo',
                entityId: primaryClient.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Freelance Smart Pass');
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
    </div>
  );
};
