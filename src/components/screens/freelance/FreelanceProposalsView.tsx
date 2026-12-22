import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  FileText,
  Plus,
  CheckCircle,
  Calendar,
  X,
  Edit2,
  Trash2,
  AlertTriangle,
  XCircle,
  Eye,
  FileSignature,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentFreelanceProposalsFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceContractTemplatesFromState,
  selectCurrentFreelanceClientContractsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatCurrencyAmount } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  buildDefaultFreelanceContractTemplates,
  convertFreelanceAmountToTarget,
  getConfiguredFreelanceFxRates,
  renderFreelanceContractBody,
} from '../../../utils/freelanceDepth';
import { BeadTabs } from '../../ui/live/BeadTabs';
import {
  FreelanceProposal,
  FreelanceClientContract,
  FreelanceContractCategory,
  PricingModel,
  CurrencyCode,
} from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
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
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

export interface FreelanceProposalsViewProps {
  embedded?: boolean;
}

export const FreelanceProposalsView: React.FC<FreelanceProposalsViewProps> = ({ embedded = false }) => {
  const { t, language } = useTranslation();
  const businessCurrency = useBusinessCurrency() as CurrencyCode;
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    freelanceProposals,
    freelanceClients,
    contractTemplates,
    clientContracts,
    account,
    branches,
    currentBranch,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      freelanceProposals: selectCurrentFreelanceProposalsFromState(s),
      freelanceClients: selectCurrentFreelanceClientsFromState(s),
      contractTemplates: selectCurrentFreelanceContractTemplatesFromState(s),
      clientContracts: selectCurrentFreelanceClientContractsFromState(s),
      account: s.account,
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const tenantFxRates = useMemo(
    () => getConfiguredFreelanceFxRates(currentBusinessConfig?.categorySettings),
    [currentBusinessConfig?.categorySettings]
  );
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();
  const {
    createFreelanceProposal,
    updateFreelanceProposal,
    deleteFreelanceProposal,
    convertProposalToProject,
    createFreelanceContract,
    signFreelanceContract,
    deleteFreelanceContract,
    setScreen,
  } = useAtriumActions();

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'proposals' | 'contracts'>('proposals');
  useGuideEnsureTab(['registrations'], ['proposals', 'contracts'], setActiveWorkspaceTab);
  const tabTransition = useTabTransition(activeWorkspaceTab, { kind: 'bead' });
  const displayWorkspaceTab = tabTransition.settledTab;
  const [isNewContractOpen, setIsNewContractOpen] = useState(false);
  const [contractToSign, setContractToSign] = useState<FreelanceClientContract | null>(null);
  const [signerNameInput, setSignerNameInput] = useState('');

  const availableTemplates = useMemo(() => {
    const defaults = buildDefaultFreelanceContractTemplates();
    if (!contractTemplates || contractTemplates.length === 0) return defaults;
    const seen = new Set(contractTemplates.map((tpl) => tpl.templateKey));
    return [...contractTemplates, ...defaults.filter((tpl) => !seen.has(tpl.templateKey))];
  }, [contractTemplates]);

  const [contractClientId, setContractClientId] = useState(freelanceClients[0]?.id || '');
  const [contractTemplateId, setContractTemplateId] = useState(
    () => availableTemplates[0]?.id || 'tpl_freelance_msa'
  );
  const [contractTitle, setContractTitle] = useState('');
  const [contractScope, setContractScope] = useState('');
  const [contractValue, setContractValue] = useState(150000);
  const [contractCurrency, setContractCurrency] = useState<CurrencyCode>(() => businessCurrency);
  const [contractEffectiveDate, setContractEffectiveDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  const [selectedProposalIds, setSelectedProposalIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedProposalIds, setPinnedProposalIds] = useState<Set<string>>(() => new Set<string>());
  const [proposalSortBy, setProposalSortBy] = useState<string>('title');
  const [proposalSortDir, setProposalSortDir] = useState<'asc' | 'desc'>('asc');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedProposal, setSelectedProposal] = useState<FreelanceProposal | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('summary');

  const [isDraftModalOpen, setIsDraftModalOpen] = useState(false);
  const [proposalToEdit, setProposalToEdit] = useState<FreelanceProposal | null>(null);
  const [proposalToDelete, setProposalToDelete] = useState<FreelanceProposal | null>(null);

  const [editFormData, setEditFormData] = useState<{
    clientName: string;
    clientCompany: string;
    clientEmail: string;
    title: string;
    overview: string;
    scopeItems: string[];
    pricingModel: PricingModel;
    proposedBudget: number;
    currency: CurrencyCode;
    estimatedTimelineWeeks: number;
    validUntil: string;
  }>({
    clientName: '',
    clientCompany: '',
    clientEmail: '',
    title: '',
    overview: '',
    scopeItems: [],
    pricingModel: 'Fixed',
    proposedBudget: 0,
    currency: businessCurrency,
    estimatedTimelineWeeks: 4,
    validUntil: '',
  });

  const [formData, setFormData] = useState({
    clientName: '',
    clientCompany: '',
    clientEmail: '',
    title: '',
    overview: '',
    scopeItems:
      language === 'ar'
        ? [
            'دراسة المتطلبات وهندسة تجربة المستخدم',
            'تصميم واجهات المستخدم عالية الدقة على Figma',
            'تطوير النظام البرمجي المتكامل واختبارات الجودة',
          ]
        : language === 'fr'
        ? [
            'Analyse des besoins & parcours',
            'Conception UI haute-fidélité sur Figma',
            'Ingénierie full-stack & tests unitaires',
          ]
        : [
            'Discovery & user journey architecture',
            'High-fidelity Figma UI design',
            'Full-stack engineering & unit tests',
          ],
    pricingModel: 'Fixed' as PricingModel,
    proposedBudget: 250000,
    currency: businessCurrency as CurrencyCode,
    estimatedTimelineWeeks: 4,
    validUntil: new Date(Date.now() + 1814400000).toISOString().split('T')[0],
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    freelanceProposals.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [freelanceProposals, branchesById, currentBranch, language]);

  const filteredProposals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return freelanceProposals.filter((p) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const matches =
          p.title.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q) ||
          (p.clientCompany && p.clientCompany.toLowerCase().includes(q)) ||
          p.overview.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [freelanceProposals, branchFilter, statusFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedProposals = useMemo(() => {
    return [...filteredProposals].sort((a, b) => {
      const aPinned = pinnedProposalIds.has(a.id);
      const bPinned = pinnedProposalIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (proposalSortBy === 'title') {
        const cmp = a.title.localeCompare(b.title);
        return proposalSortDir === 'asc' ? cmp : -cmp;
      }
      if (proposalSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return proposalSortDir === 'asc' ? cmp : -cmp;
      }
      if (proposalSortBy === 'client') {
        const cmp = a.clientName.localeCompare(b.clientName);
        return proposalSortDir === 'asc' ? cmp : -cmp;
      }
      if (proposalSortBy === 'budget') {
        return proposalSortDir === 'asc'
          ? a.proposedBudget - b.proposedBudget
          : b.proposedBudget - a.proposedBudget;
      }
      if (proposalSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return proposalSortDir === 'asc' ? cmp : -cmp;
      }
      if (proposalSortBy === 'validUntil') {
        const cmp = a.validUntil.localeCompare(b.validUntil);
        return proposalSortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [
    filteredProposals,
    pinnedProposalIds,
    proposalSortBy,
    proposalSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const activeProposal = useMemo(() => {
    if (!selectedProposal) return null;
    return freelanceProposals.find((p) => p.id === selectedProposal.id) || selectedProposal;
  }, [selectedProposal, freelanceProposals]);

  const draftOrPendingProposals = useMemo(
    () => freelanceProposals.filter((p) => p.status === 'Pending'),
    [freelanceProposals]
  );
  const acceptedProposals = useMemo(
    () => freelanceProposals.filter((p) => p.status === 'Accepted'),
    [freelanceProposals]
  );
  const pipelineValue = useMemo(
    () =>
      draftOrPendingProposals.reduce(
        (sum, p) =>
          sum +
          convertFreelanceAmountToTarget(
            Number(p.proposedBudget) || 0,
            p.currency,
            businessCurrency,
            tenantFxRates
          ),
        0
      ),
    [draftOrPendingProposals, businessCurrency, tenantFxRates]
  );
  const wonValue = useMemo(
    () =>
      acceptedProposals.reduce(
        (sum, p) =>
          sum +
          convertFreelanceAmountToTarget(
            Number(p.proposedBudget) || 0,
            p.currency,
            businessCurrency,
            tenantFxRates
          ),
        0
      ),
    [acceptedProposals, businessCurrency, tenantFxRates]
  );

  const handleScopeItemChange = (index: number, val: string) => {
    const next = [...formData.scopeItems];
    next[index] = val;
    setFormData({ ...formData, scopeItems: next });
  };

  const handleAddScopeItem = () => {
    setFormData({ ...formData, scopeItems: [...formData.scopeItems, ''] });
  };

  const handleRemoveScopeItem = (index: number) => {
    setFormData({
      ...formData,
      scopeItems: formData.scopeItems.filter((_, i) => i !== index),
    });
  };

  const handleSubmitProposal = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!formData.clientName.trim() || !formData.title.trim()) {
      notifyModalValidationError();
      return;
    }
    createFreelanceProposal({
      clientName: formData.clientName,
      clientCompany: formData.clientCompany,
      clientEmail: formData.clientEmail,
      title: formData.title,
      overview: formData.overview,
      scopeItems: formData.scopeItems.filter((s) => s.trim().length > 0),
      pricingModel: formData.pricingModel,
      proposedBudget: Number(formData.proposedBudget),
      currency: formData.currency,
      estimatedTimelineWeeks: Number(formData.estimatedTimelineWeeks),
      validUntil: formData.validUntil,
      status: 'Pending',
    });
    setIsDraftModalOpen(false);
  };

  const handleOpenEditModal = useCallback((prop: FreelanceProposal) => {
    if (isReadOnlyAuditor) return;
    setProposalToEdit(prop);
    setEditFormData({
      clientName: prop.clientName,
      clientCompany: prop.clientCompany || '',
      clientEmail: prop.clientEmail,
      title: prop.title,
      overview: prop.overview,
      scopeItems: [...prop.scopeItems],
      pricingModel: prop.pricingModel,
      proposedBudget: prop.proposedBudget,
      currency: prop.currency,
      estimatedTimelineWeeks: prop.estimatedTimelineWeeks,
      validUntil: prop.validUntil,
    });
  }, [isReadOnlyAuditor]);

  const handleEditProposalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!proposalToEdit || !editFormData.clientName.trim() || !editFormData.title.trim()) {
      notifyModalValidationError();
      return;
    }
    updateFreelanceProposal(proposalToEdit.id, {
      clientName: editFormData.clientName,
      clientCompany: editFormData.clientCompany,
      clientEmail: editFormData.clientEmail,
      title: editFormData.title,
      overview: editFormData.overview,
      scopeItems: editFormData.scopeItems.filter((s) => s.trim().length > 0),
      pricingModel: editFormData.pricingModel,
      proposedBudget: Number(editFormData.proposedBudget),
      currency: editFormData.currency,
      estimatedTimelineWeeks: Number(editFormData.estimatedTimelineWeeks),
      validUntil: editFormData.validUntil,
    });
    setProposalToEdit(null);
  };

  const handleConvert = useCallback(
    (proposalId: string) => {
      if (isReadOnlyAuditor) return;
      try {
        convertProposalToProject(proposalId);
        setScreen('scheduler');
      } catch (err: any) {
        showToast({
          type: 'error',
          title: isAr ? 'تعذر التحويل' : isFr ? 'Erreur' : 'Conversion failed',
          message: String(err?.message || err),
        });
      }
    },
    [isReadOnlyAuditor, convertProposalToProject, setScreen, isAr, isFr]
  );

  const getProposalRowMeta = useCallback(
    (proposal: FreelanceProposal): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(proposal, branchesById, currentBranch, language);
      return {
        avatarText: proposal.clientName.slice(0, 2).toUpperCase(),
        subline: `${proposal.clientName}${proposal.clientCompany ? ` · ${proposal.clientCompany}` : ''}`,
        categoryLabel: proposal.pricingModel,
        statusVariant:
          proposal.status === 'Accepted'
            ? 'active'
            : proposal.status === 'Declined'
            ? 'blocked'
            : 'warning',
        statusLabel:
          proposal.status === 'Accepted'
            ? isAr
              ? 'موقّع ونشط'
              : isFr
              ? 'Signé & Actif'
              : 'Signed & Active'
            : proposal.status === 'Declined'
            ? t('free_prop_status_rejected', language)
            : isAr
            ? 'بانتظار المراجعة'
            : isFr
            ? 'En attente'
            : 'Pending',
        metricPrimary: formatCurrencyAmount(proposal.proposedBudget, proposal.currency),
        metricSecondary: `${proposal.estimatedTimelineWeeks}w · ${proposal.validUntil}`,
        detailCol1: {
          heading: isAr ? 'العميل' : 'Client',
          primaryText: proposal.clientName,
          secondaryText: proposal.clientCompany || proposal.clientEmail || '—',
        },
        detailCol2: {
          heading: isAr ? 'الميزانية والنطاق' : isFr ? 'Budget & Périmètre' : 'Budget & Scope',
          primaryText: formatCurrencyAmount(proposal.proposedBudget, proposal.currency),
          secondaryText: `${proposal.scopeItems.length} ${isAr ? 'بنود' : isFr ? 'livrables' : 'scope items'} · ${proposal.pricingModel}`,
        },
        detailCol3: {
          heading: isAr ? 'المدة والفرع' : isFr ? 'Délai & Branche' : 'Timeline & Branch',
          primaryText: `${proposal.estimatedTimelineWeeks}${isAr ? ' أسبوع' : isFr ? ' sem.' : 'w'} · ${proposal.validUntil}`,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, isAr, isFr, language, t]
  );

  const getProposalFanActions = useCallback(
    (proposal: FreelanceProposal): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedProposal(proposal);
          setInspectorTab('summary');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEditModal(proposal),
            },
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => setProposalToDelete(proposal),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, isAr, isFr, handleOpenEditModal]
  );

  const getProposalDetailActions = useCallback(
    (proposal: FreelanceProposal): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isFr ? 'Ouvrir' : 'Open',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedProposal(proposal);
          setInspectorTab('summary');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenEditModal(proposal),
            },
            ...(proposal.status === 'Pending'
              ? [
                  {
                    id: 'convert',
                    label: t('free_prop_btn_convert', language),
                    icon: <CheckCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
                    onClick: () => handleConvert(proposal.id),
                  },
                ]
              : []),
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => setProposalToDelete(proposal),
            },
          ]
        : []),
    ],
    [isReadOnlyAuditor, isAr, isFr, language, t, handleOpenEditModal, handleConvert]
  );

  const proposalColumns: ColumnDefinition<FreelanceProposal>[] = useMemo(
    () => [
      {
        key: 'title',
        header: isAr
          ? 'عرض السعر والعميل'
          : isFr
          ? 'Proposition & Client'
          : 'Proposal & Client',
        width: '2.4*',
        minWidth: '210px',
        sortable: true,
        renderCell: (proposal) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-small shrink-0"
            >
              <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate hover:text-[var(--brand-text)] transition-colors">
                {proposal.title}
              </div>
              <div className="t-cap text-[var(--muted)] truncate flex items-center gap-2">
                <span>{proposal.clientName}</span>
                {proposal.clientCompany && (
                  <>
                    <span>·</span>
                    <span className="text-[var(--brand-text)] font-medium">{proposal.clientCompany}</span>
                  </>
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
        minWidth: '120px',
        sortable: true,
        renderCell: (proposal) => {
          const bInfo = resolveRecordBranch(proposal, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'budget',
        header: isAr
          ? 'الميزانية المقترحة'
          : isFr
          ? 'Budget Proposé'
          : 'Proposed Budget',
        width: '1.8*',
        minWidth: '140px',
        sortable: true,
        renderCell: (proposal) => (
          <div>
            <span className="font-semibold text-[var(--ink)] tabular-nums block">
              {formatCurrencyAmount(proposal.proposedBudget, proposal.currency)}
            </span>
            <span className="t-cap text-[var(--muted)]">
              {proposal.pricingModel} · {proposal.estimatedTimelineWeeks}{' '}
              {isAr ? 'أسابيع' : 'wks'}
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : isFr ? 'Statut' : 'Status',
        width: '1.5*',
        minWidth: '120px',
        sortable: true,
        renderCell: (proposal) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold ${
              proposal.status === 'Accepted'
                ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400'
                : proposal.status === 'Declined'
                ? 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400'
                : 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400'
            }`}
          >
            {proposal.status === 'Accepted'
              ? isAr
                ? 'موقّع ونشط'
                : isFr
                ? 'Signé & Actif'
                : 'Signed & Active'
              : proposal.status === 'Declined'
              ? t('free_prop_status_rejected', language)
              : isAr
              ? 'بانتظار المراجعة'
              : isFr
              ? 'En attente'
              : 'Pending'}
          </span>
        ),
      },
      {
        key: 'validUntil',
        header: isAr ? 'صالح حتى' : isFr ? 'Validité' : 'Valid Until',
        width: '1.4*',
        minWidth: '115px',
        sortable: true,
        renderCell: (proposal) => (
          <div className="flex items-center gap-2 t-cap text-[var(--atr-ink-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{proposal.validUntil}</span>
          </div>
        ),
      },
    ],
    [language, t, branchesById, currentBranch, isAr, isFr]
  );

  const handleExportCSV = useCallback(() => {
    if (sortedProposals.length === 0) return;
    const headers = [
      isAr ? 'معرف العرض' : 'Proposal ID',
      isAr ? 'العنوان' : 'Title',
      isAr ? 'العميل' : 'Client',
      isAr ? 'الشركة' : 'Company',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'البريد الإلكتروني' : 'Email',
      isAr ? 'نموذج التسعير' : 'Pricing Model',
      isAr ? 'الميزانية المقترحة' : 'Proposed Budget',
      isAr ? 'العملة' : 'Currency',
      isAr ? 'الجدول الزمني (أسابيع)' : 'Timeline Weeks',
      isAr ? 'الحالة' : 'Status',
      isAr ? 'صالح حتى' : 'Valid Until',
    ];
    const rows = sortedProposals.map((p) => [
      p.id,
      p.title,
      p.clientName,
      p.clientCompany || '',
      resolveRecordBranch(p, branchesById, currentBranch, language).name,
      p.clientEmail,
      p.pricingModel,
      p.proposedBudget,
      p.currency,
      p.estimatedTimelineWeeks,
      p.status,
      p.validUntil,
    ]);
    downloadCsvSafe(
      `atrium_freelance_proposals_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedProposals, branchesById, currentBranch, language, isAr, isFr]);

  const handleBatchAccept = () => {
    if (selectedProposalIds.size === 0) return;
    const count = selectedProposalIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `قبول عروض (${count})`
          : isFr
          ? `Acceptation devis (${count})`
          : `Accept proposals (${count})`,
      },
      () => {
        selectedProposalIds.forEach((id) => {
          updateFreelanceProposal(id, { status: 'Accepted' });
        });
      }
    );
    setSelectedProposalIds(new Set());
  };

  const handleBatchDecline = () => {
    if (selectedProposalIds.size === 0) return;
    const count = selectedProposalIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `رفض عروض (${count})`
          : isFr
          ? `Refus devis (${count})`
          : `Decline proposals (${count})`,
      },
      () => {
        selectedProposalIds.forEach((id) => {
          updateFreelanceProposal(id, { status: 'Declined' });
        });
      }
    );
    setSelectedProposalIds(new Set());
  };

  const handleBatchDelete = () => {
    if (selectedProposalIds.size === 0) return;
    const count = selectedProposalIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `حذف عروض (${count})`
          : isFr
          ? `Suppression devis (${count})`
          : `Delete proposals (${count})`,
      },
      () => {
        selectedProposalIds.forEach((id) => {
          deleteFreelanceProposal(id);
          if (selectedProposal?.id === id) setSelectedProposal(null);
        });
      }
    );
    setSelectedProposalIds(new Set());
  };

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('common_all', language) },
      { value: 'Pending', label: isAr ? 'بانتظار المراجعة' : isFr ? 'En attente' : 'Pending' },
      { value: 'Accepted', label: isAr ? 'موقّع' : isFr ? 'Signé' : 'Accepted' },
      { value: 'Declined', label: t('free_prop_status_rejected', language) },
    ],
    [t, language, isAr, isFr]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      {
        value: 'All',
        label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
        count: freelanceProposals.length,
      },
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
        label: t('common_status', language),
        value: statusFilter,
        onChange: setStatusFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: statusOptions.map((o) => ({ value: o.value, label: String(o.label) })),
      },
    ];
  }, [isAr, isFr, freelanceProposals.length, branchCounts, branchFilter, statusFilter, statusOptions, t, language]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (statusFilter !== 'all') {
      const m = statusOptions.find((o) => o.value === statusFilter);
      chips.push({
        key: 'status',
        label: String(m?.label || statusFilter),
        onRemove: () => setStatusFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, statusFilter, statusOptions, isAr, isFr]);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: freelanceProposals.length > 0,
  });

  const retainedProposalToEdit = useRetainedModalValue(proposalToEdit);
  const retainedProposalToDelete = useRetainedModalValue(proposalToDelete);

  const selectedTemplate = useMemo(
    () => availableTemplates.find((tpl) => tpl.id === contractTemplateId) || availableTemplates[0],
    [availableTemplates, contractTemplateId]
  );

  const contractPreview = useMemo(() => {
    const cl =
      freelanceClients.find((c) => c.id === contractClientId) || freelanceClients[0];
    return renderFreelanceContractBody(selectedTemplate?.bodyTemplate || '', {
      provider_name: account?.fullName || 'Studio Provider',
      client_name: cl?.name || 'Client',
      client_company: cl?.company || cl?.name || 'Client',
      scope_summary: contractScope || contractTitle || selectedTemplate?.title || '',
      contract_value: contractValue,
      currency: contractCurrency,
      effective_date: contractEffectiveDate,
    });
  }, [
    selectedTemplate,
    freelanceClients,
    contractClientId,
    account?.fullName,
    contractScope,
    contractTitle,
    contractValue,
    contractCurrency,
    contractEffectiveDate,
  ]);

  const handleCreateContractSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedClientId = contractClientId || freelanceClients[0]?.id;
    if (!resolvedClientId || !contractTitle.trim()) return;
    createFreelanceContract({
      clientId: resolvedClientId,
      templateId: selectedTemplate?.id,
      category: (selectedTemplate?.category || 'service_agreement') as FreelanceContractCategory,
      title: contractTitle.trim(),
      renderedBody: contractPreview.renderedBody,
      currency: contractCurrency,
      contractValue: Number(contractValue) || 0,
      effectiveDate: contractEffectiveDate,
    });
    setContractTitle('');
    setContractScope('');
    setIsNewContractOpen(false);
  };

  if (
    activeWorkspaceTab === 'proposals' &&
    showSkeleton &&
    (freelanceProposals.length === 0 || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '150px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded && (
        <ScreenHeaderBar
          icon={activeWorkspaceTab === 'contracts' ? <FileSignature size={20} strokeWidth={1.8} aria-hidden="true" /> : <FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={
            activeWorkspaceTab === 'contracts'
              ? t('free_depth_tab_contracts', language)
              : t('free_prop_title', language)
          }
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : {
                  label:
                    activeWorkspaceTab === 'contracts'
                      ? t('free_depth_ctr_new', language)
                      : t('free_prop_btn_new', language),
                  onClick: () => {
                    if (activeWorkspaceTab === 'contracts') {
                      if (!contractClientId && freelanceClients[0]?.id) {
                        setContractClientId(freelanceClients[0].id);
                      }
                      setIsNewContractOpen(true);
                    } else {
                      setIsDraftModalOpen(true);
                    }
                  },
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction:
                    activeWorkspaceTab === 'contracts' ? 'add-freelance-contract' : 'add-freelance-proposal',
                }
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <BeadTabs
          value={activeWorkspaceTab}
          onValueChange={(v) => setActiveWorkspaceTab(v as 'proposals' | 'contracts')}
          onTransitionSettle={tabTransition.notifySettled}
          aria-label={t('free_prop_title', language)}
          options={[
            { value: 'proposals', label: t('free_depth_tab_proposals', language) },
            { value: 'contracts', label: t('free_depth_tab_contracts', language) },
          ]}
        />
        {embedded && !isReadOnlyAuditor && (
          <AtriumButton
            type="button"
            variant="primary"
            size="md"
            icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => {
              if (activeWorkspaceTab === 'contracts') {
                if (!contractClientId && freelanceClients[0]?.id) {
                  setContractClientId(freelanceClients[0].id);
                }
                setIsNewContractOpen(true);
              } else {
                setIsDraftModalOpen(true);
              }
            }}
          >
            {activeWorkspaceTab === 'contracts'
              ? t('free_depth_ctr_new', language)
              : t('free_prop_btn_new', language)}
          </AtriumButton>
        )}
      </div>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={activeWorkspaceTab === 'contracts' ? 'collection_grid' : 'collection_table'}
          />
        }
      >
      {displayWorkspaceTab === 'contracts' ? (
        <ScreenPod>
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('free_depth_tab_contracts', language)} ({clientContracts.length})
                </h3>
              </div>
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    if (!contractClientId && freelanceClients[0]?.id) {
                      setContractClientId(freelanceClients[0].id);
                    }
                    setIsNewContractOpen(true);
                  }}
                >
                  {t('free_depth_ctr_new', language)}
                </AtriumButton>
              )}
            </div>

            {clientContracts.length === 0 ? (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-8 text-center space-y-3"
              >
                <p className="t-body text-[var(--muted)]">
                  {isAr
                    ? 'لا توجد عقود عملاء مسجلة بعد. أنشئ عقداً من القوالب الجاهزة.'
                    : isFr
                    ? 'Aucun contrat client généré pour l’instant. Créez-en un depuis les modèles.'
                    : 'No client contracts drafted yet. Generate an MSA, NDA, or release from presets.'}
                </p>
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<FileSignature size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setIsNewContractOpen(true)}
                  >
                    {t('free_depth_ctr_new', language)}
                  </AtriumButton>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {clientContracts.map((ctr) => {
                  const isSigned = ctr.status === 'signed';
                  return (
                    <div
                      key={ctr.id}
                      data-sq="card"
                      data-sq-border="solid"
                      className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-4 lg:p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono t-small font-semibold text-[var(--muted)]">
                              {ctr.contractNumber}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full t-small font-semibold ${
                                isSigned
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                              }`}
                            >
                              {isSigned && <Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
                              <span>
                                {isSigned
                                  ? t('free_depth_ctr_signed_badge', language)
                                  : t('free_depth_ctr_draft_badge', language)}
                              </span>
                            </span>
                          </div>
                          <h4 className="t-label font-semibold text-[var(--ink)] mt-1 truncate">
                            {ctr.title}
                          </h4>
                          <p className="t-cap text-[var(--muted)]">
                            {ctr.clientName} · {ctr.effectiveDate} ·{' '}
                            <span className="tabular-nums font-semibold">
                              {formatCurrencyAmount(ctr.contractValue, ctr.currency)}
                            </span>
                          </p>
                        </div>
                        {!isReadOnlyAuditor && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isSigned && (
                              <AtriumButton
                                type="button"
                                variant="primary"
                                size="sm"
                                icon={<FileSignature size={16} strokeWidth={2} aria-hidden="true" />}
                                onClick={() => {
                                  setContractToSign(ctr);
                                  setSignerNameInput(ctr.clientName);
                                }}
                              >
                                {t('free_depth_ctr_sign_btn', language)}
                              </AtriumButton>
                            )}
                            {!isSigned && (
                              <button
                                type="button"
                                onClick={() => deleteFreelanceContract(ctr.id)}
                                className="p-2 rounded-lg text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                                aria-label={`${t('common_delete', language)} ${ctr.contractNumber}`}
                              >
                                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <pre className="whitespace-pre-wrap font-sans t-small text-[var(--atr-ink-2)] bg-[var(--panel)] p-3 rounded-xl max-h-36 overflow-y-auto">
                        {ctr.renderedBody}
                      </pre>
                      {isSigned && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--atr-divider)] t-small text-[var(--muted)]">
                          <span>
                            {t('free_depth_ctr_signer_name', language)}:{' '}
                            <strong className="text-[var(--ink)]">{ctr.signerName}</strong>
                          </span>
                          <span className="font-mono">
                            {t('free_depth_ctr_hash', language)}: {ctr.signatureHash}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ScreenPod>
      ) : (
        <div className="space-y-6">

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات العروض التجارية والفرص التعاقدية'
            : isFr
            ? 'Indicateurs des Devis & Opportunités'
            : 'Proposals & Deal Pipeline Indicators'
        }
        language={language}
        primaryCard={{
          label: isAr
            ? 'عروض قيد المراجعة'
            : isFr
            ? 'Devis en Négociation'
            : 'Pending Review',
          badgeText: `${draftOrPendingProposals.length} ${isAr ? 'عروض' : 'active'}`,
          count: draftOrPendingProposals.length,
          tone: 'emerald',
          isActive: statusFilter === 'Pending',
          onToggle: () => setStatusFilter((prev) => (prev === 'Pending' ? 'all' : 'Pending')),
        }}
        secondaryCard={{
          label: isAr
            ? 'قيمة خط العروض (Pipeline)'
            : isFr
            ? 'Pipeline Devis Actif'
            : 'Active Pipeline',
          badgeText: `${draftOrPendingProposals.length} ${isAr ? 'عرض' : 'devis'}`,
          count: Math.round(pipelineValue),
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          tone: 'terracotta',
          isActive: statusFilter === 'Accepted',
          onToggle: () => setStatusFilter((prev) => (prev === 'Accepted' ? 'all' : 'Accepted')),
        }}
        darkCard={{
          label: isAr
            ? 'عقود موقّعة ومحققة'
            : isFr
            ? 'Contrats Signés & Gagnés'
            : 'Won Contracts Value',
          badgeCount: acceptedProposals.length,
          badgePrefix: '',
          badgeSuffix: isAr ? 'عقد' : isFr ? 'gagnés' : 'won',
          valueCount: Math.round(wonValue),
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          caption: isAr
            ? 'قيمة المشاريع المحولة للإنتاج'
            : isFr
            ? 'Volume converti en projets'
            : 'Converted project value',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_prop_title', language)}
          liveRegionText={`${sortedProposals.length} ${isAr ? 'عروض' : 'proposals'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث عن عروض الأسعار حسب العنوان أو العميل...'
              : isFr
              ? 'Rechercher devis par titre, client...'
              : 'Search proposals by title, client...'
          }
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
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
            setStatusFilter('all');
            setSearchQuery('');
          }}
        />

        {!isReadOnlyAuditor && selectedProposalIds.size > 0 && (
          <div
            data-sq="card"
            data-sq-border="none"
            className="flex items-center justify-between p-3 px-4 bg-[var(--atr-hl)] animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--pri)] animate-pulse" />
              <span className="t-small font-semibold text-[var(--ink)]">
                {selectedProposalIds.size}{' '}
                {isAr
                  ? 'عروض محددة'
                  : isFr
                  ? 'devis sélectionnés'
                  : 'proposals selected'}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedProposalIds(new Set())}
                className="px-3 py-2 t-small text-[var(--atr-ink-2)] hover:text-[var(--ink)] font-medium cursor-pointer"
              >
                {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect'}
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleBatchAccept}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>
                  {isAr ? 'قبول العروض' : isFr ? 'Marquer Accepté' : 'Mark Accepted'}
                </span>
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleBatchDecline}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>
                  {isAr ? 'رفض العروض' : isFr ? 'Marquer Refusé' : 'Mark Declined'}
                </span>
              </button>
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

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<FreelanceProposal>
          hideToolbar
          items={sortedProposals}
          keyExtractor={(p) => p.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={proposalColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          sortBy={proposalSortBy}
          sortDirection={proposalSortDir}
          onSortChange={(key, dir) => {
            setProposalSortBy(key);
            setProposalSortDir(dir);
          }}
          openItemId={activeProposal?.id ?? null}
          onItemClick={(proposal, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedProposal(proposal);
            setInspectorTab('summary');
          }}
          onViewDetails={(proposal, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedProposal(proposal);
            setInspectorTab('summary');
          }}
          getRowMeta={getProposalRowMeta}
          getFanActions={getProposalFanActions}
          getDetailActions={getProposalDetailActions}
          onEdit={isReadOnlyAuditor ? undefined : (proposal) => handleOpenEditModal(proposal)}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            const target = freelanceProposals.find((p) => p.id === id);
            setPinnedProposalIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) {
                next.delete(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Unpinned',
                    message: `${target.title} unpinned`,
                  });
                }
              } else {
                next.add(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Pinned',
                    message: `${target.title} pinned to top`,
                  });
                }
              }
              return next;
            });
          }}
          onDelete={isReadOnlyAuditor ? undefined : (proposal) => setProposalToDelete(proposal)}
          customActions={
            isReadOnlyAuditor
              ? undefined
              : (proposal) => [
                  {
                    id: 'convert',
                    tooltip: t('free_prop_btn_convert', language),
                    icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                    iconColor: '#10B981',
                    onClick: () => handleConvert(proposal.id),
                  },
                ]
          }
          pinnedIds={pinnedProposalIds}
          selectedIds={isReadOnlyAuditor ? undefined : selectedProposalIds}
          onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedProposalIds}
          emptyTitle={t('free_prop_empty_title', language)}
          emptyDescription={t('free_prop_empty_desc', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_prop_btn_new', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsDraftModalOpen(true)}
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
        displayCount={sortedProposals.length}
        entityPluralLabel={isAr ? 'عروض' : 'devis'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setStatusFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<FreelanceProposal>
        isOpen={Boolean(activeProposal)}
        item={activeProposal}
        allItems={sortedProposals}
        keyExtractor={(p) => p.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeProposal?.title || ''}
        subtitle={
          activeProposal
            ? `${activeProposal.clientName}${
                activeProposal.clientCompany ? ` · ${activeProposal.clientCompany}` : ''
              }`
            : ''
        }
        categoryLabel={activeProposal?.pricingModel || 'Fixed'}
        avatarText={activeProposal ? activeProposal.clientName.slice(0, 2).toUpperCase() : 'PR'}
        avatarColor="var(--pri)"
        branchName={
          activeProposal
            ? resolveRecordBranch(activeProposal, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeProposal
            ? activeProposal.status === 'Accepted'
              ? isAr
                ? 'موقّع ونشط'
                : isFr
                ? 'Signé & Actif'
                : 'Accepted'
              : activeProposal.status === 'Declined'
              ? t('free_prop_status_rejected', language)
              : isAr
              ? 'بانتظار المراجعة'
              : isFr
              ? 'En attente'
              : 'Pending'
            : undefined
        }
        statusClassName={
          activeProposal?.status === 'Accepted'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeProposal?.status === 'Declined'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'summary', label: isAr ? 'الملخص' : isFr ? 'Synthèse' : 'Summary' },
          { id: 'scope', label: isAr ? 'النطاق' : isFr ? 'Périmètre' : 'Scope' },
          { id: 'terms', label: isAr ? 'الشروط' : isFr ? 'Conditions' : 'Terms & Actions' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(p) => {
          setSelectedProposal(p);
          setInspectorTab('summary');
        }}
        onClose={() => setSelectedProposal(null)}
        onDelete={isReadOnlyAuditor ? undefined : (p) => setProposalToDelete(p)}
        holdToDelete={false}
        renderBody={(proposal, tab) => {
          if (tab === 'scope') {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={`${t('free_prop_scope', language)} (${proposal.scopeItems.length})`}
                >
                  <InspectorCard>
                    {proposal.scopeItems.map((item, idx) => (
                      <InspectorListItem
                        key={idx}
                        title={item}
                        metaRight={`#${idx + 1}`}
                        isLast={idx === proposal.scopeItems.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection
                  index={1}
                  title={isAr ? 'نظرة عامة على العرض' : isFr ? 'Présentation du Devis' : 'Proposal Overview'}
                >
                  {isReadOnlyAuditor ? (
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'نظرة عامة' : isFr ? 'Présentation' : 'Overview'}
                        value={proposal.overview || '—'}
                        isLast
                      />
                    </InspectorCard>
                  ) : (
                    <InspectorNotesField
                      value={proposal.overview || ''}
                      onSave={(next) => updateFreelanceProposal(proposal.id, { overview: next })}
                    />
                  )}
                </InspectorSection>
              </>
            );
          }
          if (tab === 'terms') {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={isAr ? 'شروط العرض والتسليم' : isFr ? 'Termes & Délais' : 'Commercial Terms'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('free_prop_total_quote', language)}
                      value={formatCurrencyAmount(proposal.proposedBudget, proposal.currency)}
                      mono
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={t('free_deliv_field_pricing', language)}
                      value={proposal.pricingModel}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الجدول الزمني' : isFr ? 'Durée estimée' : 'Timeline'}
                      value={`${proposal.estimatedTimelineWeeks} ${isAr ? 'أسابيع' : 'weeks'}`}
                      mono
                    />
                    <InspectorKeyValue
                      label={t('free_prop_valid_until', language)}
                      value={proposal.validUntil}
                      mono
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && proposal.status === 'Pending' && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={t('free_prop_btn_convert', language)}
                      icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => handleConvert(proposal.id)}
                    />
                  </InspectorSection>
                )}
              </>
            );
          }
          return (
            <>
              {!isReadOnlyAuditor && (
                <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                  <InspectorQuickActions
                    actions={[
                      ...(proposal.status === 'Pending'
                        ? [
                            {
                              id: 'convert',
                              label: t('free_prop_btn_convert', language),
                              icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => handleConvert(proposal.id),
                            },
                          ]
                        : []),
                      {
                        id: 'edit',
                        label: t('common_edit', language) || (isFr ? 'Modifier' : 'Edit'),
                        icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: proposal.status !== 'Pending',
                        onClick: () => handleOpenEditModal(proposal),
                      },
                      ...(proposal.status === 'Pending'
                        ? [
                            {
                              id: 'decline',
                              label: t('free_prop_status_rejected', language),
                              icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => updateFreelanceProposal(proposal.id, { status: 'Declined' }),
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
              )}
              <InspectorSection index={1}>
                <InspectorBigStat
                  value={formatCurrencyAmount(proposal.proposedBudget, proposal.currency)}
                  tone={proposal.status === 'Accepted' ? 'ok' : proposal.status === 'Declined' ? 'danger' : 'accent'}
                  caption={`${proposal.pricingModel} · ${proposal.estimatedTimelineWeeks}w · ${t('free_prop_valid_until', language)} ${proposal.validUntil}`}
                />
              </InspectorSection>
              <InspectorSection
                index={2}
                title={isAr ? 'تفاصيل العميل' : isFr ? 'Coordonnées Client' : 'Client & Contact'}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('free_clients_field_contact', language)}
                    value={proposal.clientName}
                  />
                  {proposal.clientCompany && (
                    <InspectorKeyValue
                      label={t('free_clients_field_company', language)}
                      value={proposal.clientCompany}
                    />
                  )}
                  <InspectorKeyValue
                    label={t('free_clients_email', language)}
                    value={proposal.clientEmail || '—'}
                    copyText={proposal.clientEmail}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      {/* Draft Proposal Modal */}
      <KineticModalShell
        isOpen={isDraftModalOpen}
        onClose={() => setIsDraftModalOpen(false)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_prop_modal_new_title', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_prop_modal_new_title', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsDraftModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-draft-proposal-form" onSubmit={handleSubmitProposal} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                id="draft-client-name"
                field="DraftClientName"
                label={t('free_clients_field_contact', language)}
                required
                placeholder={t('free_prop_ph_contact', language)}
                value={formData.clientName}
                onChange={(v) => setFormData({ ...formData, clientName: v })}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                id="draft-client-company"
                field="DraftClientCompany"
                label={t('free_clients_field_company', language)}
                placeholder={t('free_prop_ph_company', language)}
                value={formData.clientCompany}
                onChange={(v) => setFormData({ ...formData, clientCompany: v })}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              id="draft-client-email"
              field="DraftClientEmail"
              label={t('free_clients_field_email', language)}
              type="email"
              required
              placeholder="contact@company.com"
              value={formData.clientEmail}
              onChange={(v) => setFormData({ ...formData, clientEmail: v })}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              id="draft-proposal-title"
              field="DraftProposalTitle"
              label={t('free_prop_engagement_title', language)}
              required
              placeholder={t('free_prop_ph_title', language)}
              value={formData.title}
              onChange={(v) => setFormData({ ...formData, title: v })}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelTextarea
              field="DraftOverview"
              label={t('free_prop_exec_summary', language)}
              rows={2}
              placeholder={t('free_prop_scope_ph', language)}
              value={formData.overview}
              onChange={(v) => setFormData({ ...formData, overview: v })}
              width="100%"
              corner={12}
            />
            <div className="space-y-2 pt-3 border-t border-[var(--atr-divider)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ink)]">
                  {t('free_prop_scope', language)}
                </span>
                <button
                  type="button"
                  onClick={handleAddScopeItem}
                  className="text-[var(--brand-text)] hover:underline font-semibold cursor-pointer"
                >
                  {t('free_prop_btn_add_item', language)}
                </button>
              </div>
              <div className="space-y-2">
                {formData.scopeItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1">
                      <LabelInput
                        field={`ScopeItem-${idx}`}
                        label={`${t('free_prop_deliverable_item', language)} ${idx + 1}`}
                        value={item}
                        onChange={(v) => handleScopeItemChange(idx, v)}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    {formData.scopeItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveScopeItem(idx)}
                        className="p-2 text-[var(--muted)] hover:text-rose-500 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <X size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelSelect
                field="DraftCurrency"
                label={t('free_invoices_currency', language)}
                value={formData.currency}
                onChange={(val) =>
                  setFormData({ ...formData, currency: val as CurrencyCode })
                }
                options={[
                  { value: 'DZD', label: 'DZD' },
                  { value: 'EUR', label: 'EUR' },
                  { value: 'USD', label: 'USD' },
                ]}
                height={40}
                corner={12}
              />
              <LabelInput
                id="draft-budget"
                field="DraftBudget"
                label={isAr ? 'الميزانية' : isFr ? 'Budget' : 'Budget'}
                type="number"
                value={String(formData.proposedBudget)}
                onChange={(v) =>
                  setFormData({ ...formData, proposedBudget: Number(v) || 0 })
                }
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                id="draft-weeks"
                field="DraftWeeks"
                label={isAr ? 'المدة (أسابيع)' : isFr ? 'Délai (sem.)' : 'Est. Weeks'}
                type="number"
                value={String(formData.estimatedTimelineWeeks)}
                onChange={(v) =>
                  setFormData({
                    ...formData,
                    estimatedTimelineWeeks: Number(v) || 1,
                  })
                }
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              id="draft-valid-until"
              field="DraftValidUntil"
              label={t('free_prop_valid_until', language)}
              type="date"
              value={formData.validUntil}
              onChange={(v) => setFormData({ ...formData, validUntil: v })}
              width="100%"
              height={40}
              corner={12}
            />
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsDraftModalOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-draft-proposal-form" tone="accent" size={40}>
              {isAr
                ? 'حفظ عرض السعر'
                : isFr
                ? 'Enregistrer le Devis'
                : 'Save Proposal'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Edit Proposal Scope Modal */}
      <KineticModalShell
        isOpen={Boolean(proposalToEdit)}
        onClose={() => setProposalToEdit(null)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={
          isAr
            ? 'تعديل عرض السعر ونطاق العمل'
            : isFr
            ? 'Modifier le Devis & Périmètre'
            : 'Edit Proposal Scope & Terms'
        }
      >
        {retainedProposalToEdit && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {isAr
                  ? 'تعديل عرض السعر ونطاق العمل'
                  : isFr
                  ? 'Modifier le Devis & Périmètre'
                  : 'Edit Proposal Scope & Terms'}
              </h3>
              <button
                type="button"
                onClick={() => setProposalToEdit(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
                aria-label={t('free_clients_cancel', language)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="free-edit-proposal-form" onSubmit={handleEditProposalSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  id="edit-client-name"
                  field="EditClientName"
                  label={t('free_clients_field_contact', language)}
                  required
                  value={editFormData.clientName}
                  onChange={(v) =>
                    setEditFormData({ ...editFormData, clientName: v })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  id="edit-client-company"
                  field="EditClientCompany"
                  label={t('free_clients_field_company', language)}
                  value={editFormData.clientCompany}
                  onChange={(v) =>
                    setEditFormData({ ...editFormData, clientCompany: v })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                id="edit-proposal-title"
                field="EditProposalTitle"
                label={
                  isAr
                    ? 'عنوان المشروع / المهمة'
                    : isFr
                    ? 'Intitulé de la Mission'
                    : 'Proposal Title'
                }
                required
                value={editFormData.title}
                onChange={(v) => setEditFormData({ ...editFormData, title: v })}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelTextarea
                field="EditOverview"
                label={
                  isAr
                    ? 'ملخص تنفيذي للمشروع'
                    : isFr
                    ? 'Résumé Exécutif du Projet'
                    : 'Executive Overview'
                }
                rows={2}
                value={editFormData.overview}
                onChange={(v) => setEditFormData({ ...editFormData, overview: v })}
                width="100%"
                corner={12}
              />
              <div className="space-y-2 pt-3 border-t border-[var(--atr-divider)]">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[var(--atr-ink-2)]">
                    {t('free_prop_scope', language)}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditFormData({
                        ...editFormData,
                        scopeItems: [...editFormData.scopeItems, ''],
                      })
                    }
                    className="t-small font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                  >
                    {isAr ? '+ إضافة تسليمة' : isFr ? '+ Ajouter un livrable' : '+ Add Item'}
                  </button>
                </div>
                {editFormData.scopeItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1">
                      <LabelInput
                        field={`EditScopeItem-${idx}`}
                        label={`${
                          isAr ? 'تسليمة' : isFr ? 'Livrable' : 'Deliverable Item'
                        } ${idx + 1}`}
                        value={item}
                        onChange={(v) => {
                          const updated = [...editFormData.scopeItems];
                          updated[idx] = v;
                          setEditFormData({ ...editFormData, scopeItems: updated });
                        }}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    {editFormData.scopeItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditFormData({
                            ...editFormData,
                            scopeItems: editFormData.scopeItems.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[var(--muted)] hover:text-rose-600 p-1 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <X size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
                <LabelSelect
                  field="EditCurrency"
                  label={t('free_invoices_currency', language)}
                  value={editFormData.currency}
                  onChange={(val) =>
                    setEditFormData({
                      ...editFormData,
                      currency: val as CurrencyCode,
                    })
                  }
                  options={[
                    { value: 'DZD', label: 'DZD' },
                    { value: 'EUR', label: 'EUR' },
                    { value: 'USD', label: 'USD' },
                  ]}
                  height={40}
                  corner={12}
                />
                <LabelInput
                  id="edit-budget"
                  field="EditBudget"
                  label={isAr ? 'الميزانية' : isFr ? 'Budget' : 'Budget'}
                  type="number"
                  value={String(editFormData.proposedBudget)}
                  onChange={(v) =>
                    setEditFormData({
                      ...editFormData,
                      proposedBudget: Number(v) || 0,
                    })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  id="edit-weeks"
                  field="EditWeeks"
                  label={isAr ? 'المدة (أسابيع)' : isFr ? 'Délai (sem.)' : 'Est. Weeks'}
                  type="number"
                  value={String(editFormData.estimatedTimelineWeeks)}
                  onChange={(v) =>
                    setEditFormData({
                      ...editFormData,
                      estimatedTimelineWeeks: Number(v) || 1,
                    })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                id="edit-valid-until"
                field="EditValidUntil"
                label={t('free_prop_valid_until', language)}
                type="date"
                value={editFormData.validUntil}
                onChange={(v) => setEditFormData({ ...editFormData, validUntil: v })}
                width="100%"
                height={40}
                corner={12}
              />
            </form>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setProposalToEdit(null)}>
                {t('free_clients_cancel', language)}
              </Button>
              <Button type="submit" form="free-edit-proposal-form" tone="accent" size={40}>
                {isAr
                  ? 'حفظ التعديلات'
                  : isFr
                  ? 'Enregistrer les Modifications'
                  : 'Save Changes'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Delete Proposal Modal */}
      <KineticModalShell
        isOpen={Boolean(proposalToDelete)}
        onClose={() => setProposalToDelete(null)}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'حذف عرض السعر' : isFr ? 'Supprimer le Devis' : 'Delete Proposal'}
      >
        {retainedProposalToDelete && (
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
                {isAr ? 'حذف عرض السعر' : isFr ? 'Supprimer le Devis' : 'Delete Proposal'}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed">
                {isAr
                  ? `هل أنت متأكد من حذف عرض السعر "${retainedProposalToDelete.title}"؟`
                  : isFr
                  ? `Supprimer le devis "${retainedProposalToDelete.title}" du pipeline ?`
                  : `Delete proposal "${retainedProposalToDelete.title}" from your pipeline?`}
              </p>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setProposalToDelete(null)}>
                {t('free_clients_cancel', language)}
              </Button>
              <AtriumButton
                variant="danger"
                size="md"
                type="button"
                onClick={() => {
                  if (!proposalToDelete) return;
                  deleteFreelanceProposal(proposalToDelete.id);
                  if (selectedProposal?.id === proposalToDelete.id) setSelectedProposal(null);
                  setProposalToDelete(null);
                }}
              >
                {t('free_prop_delete_modal_title', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* New Client Contract Modal */}
      <KineticModalShell
        isOpen={isNewContractOpen}
        onClose={() => setIsNewContractOpen(false)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-[60]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_ctr_new', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_depth_ctr_new', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsNewContractOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-new-contract-form" onSubmit={handleCreateContractSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="CtrClient"
                label={t('free_invoice_client', language)}
                value={contractClientId || freelanceClients[0]?.id || ''}
                onChange={setContractClientId}
                options={freelanceClients.map((c) => ({
                  value: c.id,
                  label: c.company || c.name,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="CtrTemplate"
                label={t('free_depth_ctr_template', language)}
                value={contractTemplateId}
                onChange={setContractTemplateId}
                options={availableTemplates.map((tpl) => ({
                  value: tpl.id,
                  label: tpl.title,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="CtrTitle"
              label={t('free_prop_field_title', language)}
              required
              value={contractTitle}
              onChange={setContractTitle}
              placeholder={selectedTemplate?.title}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <LabelInput
                field="CtrDate"
                label={t('free_depth_ae_effective_from', language)}
                type="date"
                required
                value={contractEffectiveDate}
                onChange={setContractEffectiveDate}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="CtrValue"
                label={t('common_amount', language)}
                type="number"
                min={0}
                value={String(contractValue)}
                onChange={(v) => setContractValue(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="CtrCurrency"
                label={t('common_currency', language)}
                value={contractCurrency}
                onChange={(v) => setContractCurrency(v as CurrencyCode)}
                options={[
                  { value: 'DZD', label: 'DZD' },
                  { value: 'EUR', label: 'EUR' },
                  { value: 'USD', label: 'USD' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="CtrScope"
              label={t('free_prop_scope_items', language)}
              value={contractScope}
              onChange={setContractScope}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="space-y-1 pt-3 border-t border-[var(--atr-divider)]">
              <span className="t-small font-medium text-[var(--muted)]">
                {selectedTemplate?.title}
              </span>
              <pre className="whitespace-pre-wrap font-sans t-small text-[var(--ink)] bg-[var(--panel)] p-3 rounded-xl max-h-36 overflow-y-auto">
                {contractPreview.renderedBody}
              </pre>
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsNewContractOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-new-contract-form" tone="accent" size={40}>
              {t('free_depth_ctr_new', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Sign & Lock Contract Modal */}
      <KineticModalShell
        isOpen={Boolean(contractToSign)}
        onClose={() => setContractToSign(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[75]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_ctr_sign_btn', language)}
      >
        {contractToSign && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('free_depth_ctr_sign_btn', language)} · {contractToSign.contractNumber}
              </h3>
              <button
                type="button"
                onClick={() => setContractToSign(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
                aria-label={t('free_clients_cancel', language)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form
              id="free-sign-contract-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!signerNameInput.trim()) return;
                signFreelanceContract(contractToSign.id, signerNameInput.trim());
                setContractToSign(null);
              }}
              className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap"
            >
              <LabelInput
                field="SignerFullName"
                label={t('free_depth_ctr_signer_name', language)}
                required
                value={signerNameInput}
                onChange={setSignerNameInput}
                width="100%"
                height={40}
                corner={12}
              />
            </form>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setContractToSign(null)}>
                {t('free_clients_cancel', language)}
              </Button>
              <Button type="submit" form="free-sign-contract-form" tone="accent" size={40}>
                {t('free_depth_ctr_sign_btn', language)}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
};
