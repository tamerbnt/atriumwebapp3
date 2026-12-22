import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Kanban,
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Layers,
  X,
  FileCheck,
  Edit2,
  Trash2,
  CheckCircle,
  Eye,
  Languages,
  Camera,
  Award,
  Receipt,
  ShieldAlert,
  ExternalLink,
  List,
  LayoutGrid,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceTranslationEntriesFromState,
  selectCurrentFreelancePhotoShootsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import {
  computeTranslationQuote,
  detectPhotoShootOverlap,
  canTransitionGalleryStage,
} from '../../../utils/freelanceDepth';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  FreelanceProject,
  FreelanceDeliverable,
  FreelanceTranslationEntry,
  FreelancePhotoShoot,
  TranslationCertificationKind,
  TranslationPricingUnit,
  PhotoGalleryStatus,
  DeliverableStage,
  PricingModel,
  CurrencyCode,
} from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { FilterSelect } from '../../ui/FilterSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { FreelanceTimeTrackerView } from './FreelanceTimeTrackerView';
import { useTranslation } from '../../../utils/useTranslation';
import { compactFilterLabel } from '../../../utils/filterLexicon';
import { TranslationKey } from '../../../utils/i18n';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonKanbanPipeline } from '../../ui/skeleton/StructuralSkeletons';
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
  InspectorProgressBar,
  InspectorBigStat,
  InspectorNotesField,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  useRetainedModalValue,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

interface FlatDeliverableItem {
  id: string;
  title: string;
  description?: string;
  stage: DeliverableStage;
  estimatedHours: number;
  loggedHours: number;
  dueDate: string;
  isCompleted: boolean;
  projectId: string;
  projectTitle: string;
  clientId: string;
  clientName: string;
  currency: CurrencyCode;
  hourlyRate?: number;
  project: FreelanceProject;
  deliverable: FreelanceDeliverable;
}

const STAGE_KEYS: Record<string, TranslationKey> = {
  Briefing: 'free_deliv_stage_briefing',
  InProgress: 'free_deliv_stage_in_progress',
  ClientReview: 'free_deliv_stage_review',
  Approved: 'free_deliv_stage_delivered',
  Billed: 'free_kanban_invoiced',
};

const STAGES: Array<{ id: DeliverableStage; countColor: string }> = [
  { id: 'Briefing', countColor: 'text-[var(--muted)]' },
  { id: 'InProgress', countColor: 'text-amber-500' },
  { id: 'ClientReview', countColor: 'text-blue-500' },
  { id: 'Approved', countColor: 'text-emerald-500' },
  { id: 'Billed', countColor: 'text-[var(--muted)]' },
];

export interface FreelanceDeliverablesViewProps {
  initialTab?: 'deliverables' | 'translator' | 'photo' | 'timetracker';
}

export const FreelanceDeliverablesView: React.FC<FreelanceDeliverablesViewProps> = ({ initialTab }) => {
  const { t, language } = useTranslation();
  const businessCurrency = useBusinessCurrency() as CurrencyCode;
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    freelanceProjects,
    freelanceClients,
    translationEntries,
    photoShoots,
    branches,
    currentBranch,
    currentUser,
    activeFreelanceRole,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      freelanceProjects: selectCurrentFreelanceProjectsFromState(s),
      freelanceClients: selectCurrentFreelanceClientsFromState(s),
      translationEntries: selectCurrentFreelanceTranslationEntriesFromState(s),
      photoShoots: selectCurrentFreelancePhotoShootsFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      activeFreelanceRole: s.activeFreelanceRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();
  const {
    updateDeliverableStage,
    addDeliverable,
    updateDeliverable,
    deleteDeliverable,
    addFreelanceProject,
    deleteFreelanceProject,
    startTimer,
    upsertTranslationEntry,
    deleteTranslationEntry,
    billTranslationEntry,
    upsertPhotoShoot,
    deletePhotoShoot,
    billPhotoShoot,
    setScreen,
  } = useAtriumActions();

  const effectiveRole = activeFreelanceRole || currentUser?.role;
  const isSubcontractor = effectiveRole === 'subcontractor';
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('freelance_solo', effectiveRole, currentBusinessConfig),
    [effectiveRole, currentBusinessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    currentBusinessConfig?.tradePresetId ||
      (currentBusinessConfig?.enabledModules && currentBusinessConfig.enabledModules.length > 0)
  );
  const isTranslatorEnabled =
    (capabilities.isModuleEnabled('sworn_translation_register') || !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('sworn_translation_register');
  const isPhotoEnabled =
    (capabilities.isModuleEnabled('photo_shoot_booking') || !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('photo_shoot_booking');

  const [workspaceTab, setWorkspaceTab] = useState<'deliverables' | 'translator' | 'photo' | 'timetracker'>(
    () => {
      if (initialTab === 'translator' && !isTranslatorEnabled) return 'deliverables';
      if (initialTab === 'photo' && !isPhotoEnabled) return 'deliverables';
      return initialTab || 'deliverables';
    }
  );
  useEffect(() => {
    if (initialTab === 'translator' && !isTranslatorEnabled) {
      setWorkspaceTab('deliverables');
    } else if (initialTab === 'photo' && !isPhotoEnabled) {
      setWorkspaceTab('deliverables');
    } else if (initialTab) {
      setWorkspaceTab(initialTab);
    }
  }, [initialTab, isTranslatorEnabled, isPhotoEnabled]);
  useEffect(() => {
    if (workspaceTab === 'translator' && !isTranslatorEnabled) {
      setWorkspaceTab('deliverables');
    } else if (workspaceTab === 'photo' && !isPhotoEnabled) {
      setWorkspaceTab('deliverables');
    }
  }, [workspaceTab, isTranslatorEnabled, isPhotoEnabled]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const displayWorkspaceTab = workspaceTransition.settledTab;
  const [isNewTranslationOpen, setIsNewTranslationOpen] = useState(false);
  const [isNewShootOpen, setIsNewShootOpen] = useState(false);

  const [trClientId, setTrClientId] = useState(freelanceClients[0]?.id || '');
  const [trDocTitle, setTrDocTitle] = useState('');
  const [trSourceLang, setTrSourceLang] = useState('AR');
  const [trTargetLang, setTrTargetLang] = useState('FR');
  const [trCertKind, setTrCertKind] = useState<TranslationCertificationKind>('sworn_official');
  const [trPricingUnit, setTrPricingUnit] = useState<TranslationPricingUnit>('page');
  const [trUnitCount, setTrUnitCount] = useState(3);
  const [trUnitRate, setTrUnitRate] = useState(1200);
  const [trCurrency, setTrCurrency] = useState<CurrencyCode>(() => businessCurrency);
  const [trIssuedDate, setTrIssuedDate] = useState(new Date().toISOString().split('T')[0]);
  const [trSealRef, setTrSealRef] = useState('');

  const [phClientId, setPhClientId] = useState(freelanceClients[0]?.id || '');
  const [phTitle, setPhTitle] = useState('');
  const [phLocation, setPhLocation] = useState('');
  const [phDate, setPhDate] = useState(new Date().toISOString().split('T')[0]);
  const [phStartTime, setPhStartTime] = useState('09:00');
  const [phEndTime, setPhEndTime] = useState('12:00');
  const [phPackageName, setPhPackageName] = useState('Full Editorial Coverage');
  const [phPackageFee, setPhPackageFee] = useState(45000);
  const [phCurrency, setPhCurrency] = useState<CurrencyCode>(() => businessCurrency);
  const [phGalleryUrl, setPhGalleryUrl] = useState('');

  const [viewLayout, setViewLayout] = useState<'kanban' | 'collection'>('kanban');
  const layoutTransition = useTabTransition(viewLayout, { kind: 'bead' });
  const displayViewLayout = layoutTransition.settledTab;
  const [collectionViewMode, setCollectionViewMode] = useState<'list' | 'grid'>('list');
  const collectionViewTransition = useTabTransition(collectionViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayCollectionViewMode = collectionViewTransition.settledTab;
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedDeliverableItem, setSelectedDeliverableItem] =
    useState<FlatDeliverableItem | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('details');

  const [selectedDeliverableIds, setSelectedDeliverableIds] = useState<Set<string>>(
    () => new Set<string>()
  );
  const [pinnedDeliverableIds, setPinnedDeliverableIds] = useState<Set<string>>(
    () => new Set<string>()
  );
  const [deliverableSortBy, setDeliverableSortBy] = useState<string>('title');
  const [deliverableSortDir, setDeliverableSortDir] = useState<'asc' | 'desc'>('asc');

  const [isAddDeliverableModalOpen, setIsAddDeliverableModalOpen] = useState(false);
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState(false);
  const [deliverableToEdit, setDeliverableToEdit] = useState<{
    project: FreelanceProject;
    deliverable: FreelanceDeliverable;
  } | null>(null);
  const [editDeliverableForm, setEditDeliverableForm] = useState({
    title: '',
    description: '',
    estimatedHours: 10,
    dueDate: '',
  });
  const [deliverableToDelete, setDeliverableToDelete] = useState<{
    projectId: string;
    deliverableId: string;
    title: string;
  } | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<FreelanceProject | null>(null);

  const scopedProjects = useMemo(() => {
    if (isSubcontractor && currentUser?.id) {
      return freelanceProjects.filter((p) => !p.staffId || p.staffId === currentUser.id);
    }
    return freelanceProjects;
  }, [freelanceProjects, isSubcontractor, currentUser?.id]);

  const [targetProjectId, setTargetProjectId] = useState(scopedProjects[0]?.id || '');
  const [deliverableTitle, setDeliverableTitle] = useState('');
  const [deliverableDescription, setDeliverableDescription] = useState('');
  const [estimatedHours, setEstimatedHours] = useState(10);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 604800000).toISOString().split('T')[0]
  );

  const [newProjectData, setNewProjectData] = useState({
    clientId: freelanceClients[0]?.id || '',
    title: '',
    description: '',
    pricingModel: 'Fixed' as PricingModel,
    currency: businessCurrency as CurrencyCode,
    budget: 150000,
    estimatedHours: 40,
    deadline: new Date(Date.now() + 2592000000).toISOString().split('T')[0],
  });

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    scopedProjects.forEach((p) => {
      const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + p.deliverables.length);
    });
    return map;
  }, [scopedProjects, branchesById, currentBranch, language]);

  const activeProjects = useMemo(() => {
    return scopedProjects.filter((p) => {
      if (selectedProjectId !== 'all' && p.id !== selectedProjectId) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(p, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      return true;
    });
  }, [scopedProjects, selectedProjectId, branchFilter, branchesById, currentBranch, language]);

  const flatDeliverablesList = useMemo<FlatDeliverableItem[]>(() => {
    const list: FlatDeliverableItem[] = [];
    const q = searchQuery.trim().toLowerCase();
    activeProjects.forEach((project) => {
      project.deliverables.forEach((deliv) => {
        if (stageFilter !== 'all' && deliv.stage !== stageFilter) return;
        const isOverrun = deliv.loggedHours > deliv.estimatedHours;
        if (scopeFilter === 'overrun' && !isOverrun) return;
        if (scopeFilter === 'within_budget' && isOverrun) return;
        const matchesQuery =
          !q ||
          deliv.title.toLowerCase().includes(q) ||
          (deliv.description && deliv.description.toLowerCase().includes(q)) ||
          project.title.toLowerCase().includes(q) ||
          project.clientName.toLowerCase().includes(q);
        if (matchesQuery) {
          list.push({
            id: deliv.id,
            title: deliv.title,
            description: deliv.description,
            stage: deliv.stage,
            estimatedHours: deliv.estimatedHours,
            loggedHours: deliv.loggedHours,
            dueDate: deliv.dueDate,
            isCompleted: deliv.isCompleted,
            projectId: project.id,
            projectTitle: project.title,
            clientId: project.clientId,
            clientName: project.clientName,
            currency: project.currency,
            hourlyRate: project.hourlyRate,
            project,
            deliverable: deliv,
          });
        }
      });
    });
    return list;
  }, [activeProjects, stageFilter, scopeFilter, searchQuery]);

  const sortedDeliverables = useMemo(() => {
    return [...flatDeliverablesList].sort((a, b) => {
      const aPinned = pinnedDeliverableIds.has(a.id);
      const bPinned = pinnedDeliverableIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (deliverableSortBy === 'title') {
        const cmp = a.title.localeCompare(b.title);
        return deliverableSortDir === 'asc' ? cmp : -cmp;
      }
      if (deliverableSortBy === 'branch') {
        const cmp = resolveRecordBranch(
          a.project,
          branchesById,
          currentBranch,
          language
        ).name.localeCompare(
          resolveRecordBranch(b.project, branchesById, currentBranch, language).name
        );
        return deliverableSortDir === 'asc' ? cmp : -cmp;
      }
      if (deliverableSortBy === 'project') {
        const cmp = a.projectTitle.localeCompare(b.projectTitle);
        return deliverableSortDir === 'asc' ? cmp : -cmp;
      }
      if (deliverableSortBy === 'stage') {
        const cmp = a.stage.localeCompare(b.stage);
        return deliverableSortDir === 'asc' ? cmp : -cmp;
      }
      if (deliverableSortBy === 'dueDate') {
        const cmp = a.dueDate.localeCompare(b.dueDate);
        return deliverableSortDir === 'asc' ? cmp : -cmp;
      }
      if (deliverableSortBy === 'hours') {
        return deliverableSortDir === 'asc'
          ? a.loggedHours - b.loggedHours
          : b.loggedHours - a.loggedHours;
      }
      return 0;
    });
  }, [
    flatDeliverablesList,
    pinnedDeliverableIds,
    deliverableSortBy,
    deliverableSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const activeInspectorItem = useMemo(() => {
    if (!selectedDeliverableItem) return null;
    return (
      flatDeliverablesList.find((item) => item.id === selectedDeliverableItem.id) ||
      selectedDeliverableItem
    );
  }, [selectedDeliverableItem, flatDeliverablesList]);

  const handleCreateDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const projectTarget = targetProjectId || scopedProjects[0]?.id;
    if (!deliverableTitle.trim() || !projectTarget) {
      notifyModalValidationError();
      return;
    }
    addDeliverable(
      projectTarget,
      deliverableTitle,
      Number(estimatedHours),
      dueDate,
      deliverableDescription
    );
    setDeliverableTitle('');
    setDeliverableDescription('');
    setIsAddDeliverableModalOpen(false);
  };

  const handleEditDeliverableSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!deliverableToEdit || !editDeliverableForm.title.trim()) {
      notifyModalValidationError();
      return;
    }
    updateDeliverable(deliverableToEdit.project.id, deliverableToEdit.deliverable.id, {
      title: editDeliverableForm.title,
      description: editDeliverableForm.description,
      estimatedHours: Number(editDeliverableForm.estimatedHours),
      dueDate: editDeliverableForm.dueDate,
    });
    setDeliverableToEdit(null);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || isSubcontractor) return;
    if (!newProjectData.title.trim() || !newProjectData.clientId) {
      notifyModalValidationError();
      return;
    }
    const client = freelanceClients.find((c) => c.id === newProjectData.clientId);
    addFreelanceProject({
      clientId: newProjectData.clientId,
      clientName: client?.name || 'Client',
      title: newProjectData.title,
      description: newProjectData.description,
      pricingModel: newProjectData.pricingModel,
      currency: newProjectData.currency,
      budget: Number(newProjectData.budget),
      estimatedHours: Number(newProjectData.estimatedHours),
      stage: 'InProgress',
      startDate: new Date().toISOString().split('T')[0],
      deadline: newProjectData.deadline,
      deliverables: [],
    });
    setNewProjectData((prev) => ({ ...prev, title: '', description: '' }));
    setIsAddProjectModalOpen(false);
  };

  const handleStartTimerForDeliverable = useCallback(
    (project: FreelanceProject, deliv: FreelanceDeliverable) => {
      if (isReadOnlyAuditor) return;
      startTimer(
        project.clientId,
        project.clientName,
        project.id,
        project.title,
        `${deliv.title} - Working sprint`,
        deliv.id,
        deliv.title,
        true,
        false
      );
      showToast({
        type: 'success',
        title: t('free_timer_start', language),
        message: deliv.title,
        category: 'freelance_solo',
      });
    },
    [isReadOnlyAuditor, startTimer, t, language]
  );

  const getDeliverableRowMeta = useCallback(
    (item: FlatDeliverableItem): KineticRowMeta => {
      const isCreep = item.loggedHours > item.estimatedHours;
      const branchInfo = resolveRecordBranch(item.project, branchesById, currentBranch, language);
      return {
        avatarText: item.title.slice(0, 2).toUpperCase(),
        subline: `${item.projectTitle} · ${item.clientName}`,
        categoryLabel: item.projectTitle,
        statusVariant: isCreep
          ? 'blocked'
          : item.stage === 'Approved'
          ? 'active'
          : item.stage === 'InProgress'
          ? 'warning'
          : 'info',
        statusLabel: t(STAGE_KEYS[item.stage], language),
        metricPrimary: `${item.loggedHours}h / ${item.estimatedHours}h`,
        metricSecondary: item.dueDate,
        detailCol1: {
          heading: isAr ? 'المشروع والعميل' : isFr ? 'Projet & Client' : 'Project & Client',
          primaryText: item.projectTitle,
          secondaryText: item.clientName,
        },
        detailCol2: {
          heading: isAr ? 'الساعات والتسليم' : isFr ? 'Heures & Échéance' : 'Hours & Due Date',
          primaryText: `${item.loggedHours}h / ${item.estimatedHours}h`,
          secondaryText: `${isAr ? 'الاستحقاق' : isFr ? 'Échéance' : 'Due'}: ${item.dueDate}`,
        },
        detailCol3: {
          heading: isAr ? 'الفرع والمرحلة' : isFr ? 'Branche & Étape' : 'Branch & Stage',
          primaryText: branchInfo.name,
          secondaryText: isCreep
            ? isAr
              ? 'تجاوز الساعات'
              : isFr
              ? 'Dépassement'
              : 'Over estimate'
            : item.currency,
        },
      };
    },
    [branchesById, currentBranch, language, t, isAr, isFr]
  );

  const getDeliverableFanActions = useCallback(
    (item: FlatDeliverableItem): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedDeliverableItem(item);
          setInspectorTab('details');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'timer',
              label: t('free_timer_start', language),
              icon: <Play size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleStartTimerForDeliverable(item.project, item.deliverable),
            },
            ...(!isSubcontractor
              ? [
                  {
                    id: 'del',
                    label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
                    icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () =>
                      setDeliverableToDelete({
                        projectId: item.projectId,
                        deliverableId: item.id,
                        title: item.title,
                      }),
                  },
                ]
              : []),
          ]
        : []),
    ],
    [isReadOnlyAuditor, isSubcontractor, isAr, isFr, language, t, handleStartTimerForDeliverable]
  );

  const getDeliverableDetailActions = useCallback(
    (item: FlatDeliverableItem): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isFr ? 'Ouvrir' : 'Open',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedDeliverableItem(item);
          setInspectorTab('details');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'timer',
              label: t('free_timer_start', language),
              icon: <Play size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleStartTimerForDeliverable(item.project, item.deliverable),
            },
            {
              id: 'edit',
              label: t('free_deliv_edit', language),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setDeliverableToEdit({ project: item.project, deliverable: item.deliverable });
                setEditDeliverableForm({
                  title: item.title,
                  description: item.description || '',
                  estimatedHours: item.estimatedHours,
                  dueDate: item.dueDate,
                });
              },
            },
            ...(!isSubcontractor
              ? [
                  {
                    id: 'del',
                    label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
                    icon: (
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]">
                        <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                    ),
                    onClick: () =>
                      setDeliverableToDelete({
                        projectId: item.projectId,
                        deliverableId: item.id,
                        title: item.title,
                      }),
                  },
                ]
              : []),
          ]
        : []),
    ],
    [isReadOnlyAuditor, isSubcontractor, isAr, isFr, language, t, handleStartTimerForDeliverable]
  );

  const deliverableColumns: ColumnDefinition<FlatDeliverableItem>[] = useMemo(
    () => [
      {
        key: 'title',
        header: isAr ? 'المهمة والمشروع' : isFr ? 'Livrable & Projet' : 'Deliverable & Project',
        width: '2.4*',
        minWidth: '210px',
        sortable: true,
        renderCell: (item) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="none"
              className={`w-9 h-9 flex items-center justify-center font-semibold t-small shrink-0 ${
                item.isCompleted
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[var(--chip)] text-[var(--ink)]'
              }`}
            >
              {item.isCompleted ? <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" /> : <FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate hover:text-[var(--brand-text)] transition-colors">
                {item.title}
              </div>
              <div className="t-cap text-[var(--muted)] truncate flex items-center gap-2">
                <span>{item.projectTitle}</span>
                <span>·</span>
                <span className="text-[var(--brand-text)] font-medium">{item.clientName}</span>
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
        renderCell: (item) => {
          const bInfo = resolveRecordBranch(item.project, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'stage',
        header: t('free_deliv_field_stage', language) || 'Stage',
        width: '1.6*',
        minWidth: '130px',
        sortable: true,
        renderCell: (item) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold ${
              item.stage === 'Approved'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : item.stage === 'InProgress'
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : item.stage === 'ClientReview'
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
            }`}
          >
            {t(STAGE_KEYS[item.stage], language)}
          </span>
        ),
      },
      {
        key: 'hours',
        header: isAr ? 'ساعات الإنجاز' : isFr ? 'Heures Réalisées' : 'Hours Logged',
        width: '1.8*',
        minWidth: '140px',
        sortable: true,
        renderCell: (item) => {
          const isCreep = item.loggedHours > item.estimatedHours;
          const pct = Math.min(100, Math.round((item.loggedHours / (item.estimatedHours || 1)) * 100));
          return (
            <div className="space-y-1 min-w-[115px]">
              <div className="flex items-center justify-between t-cap">
                <span
                  className={`font-semibold tabular-nums ${
                    isCreep ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-[var(--ink)]'
                  }`}
                >
                  {item.loggedHours}h / {item.estimatedHours}h
                </span>
                <span className="t-cap text-[var(--muted)] tabular-nums">
                  {pct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--chip)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isCreep ? 'bg-rose-500' : pct >= 100 ? 'bg-emerald-500' : 'bg-[var(--pri)]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        key: 'dueDate',
        header: isAr ? 'تاريخ التسليم' : isFr ? 'Échéance' : 'Due Date',
        width: '1.4*',
        minWidth: '115px',
        sortable: true,
        renderCell: (item) => (
          <div className="flex items-center gap-2 t-cap text-[var(--atr-ink-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{item.dueDate}</span>
          </div>
        ),
      },
    ],
    [language, t, branchesById, currentBranch, isAr, isFr]
  );

  const handleExportCSV = useCallback(() => {
    if (sortedDeliverables.length === 0) return;
    const headers = [
      isAr ? 'معرف المهمة' : 'Deliverable ID',
      isAr ? 'عنوان المهمة' : 'Deliverable Title',
      isAr ? 'المشروع' : 'Project',
      isAr ? 'العميل' : 'Client',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'المرحلة' : 'Stage',
      isAr ? 'الساعات المقدرة' : 'Estimated Hours',
      isAr ? 'الساعات المسجلة' : 'Logged Hours',
      isAr ? 'تاريخ الاستحقاق' : 'Due Date',
      isAr ? 'مكتمل' : 'Completed',
    ];
    const rows = sortedDeliverables.map((item) => [
      item.id,
      item.title,
      item.projectTitle,
      item.clientName,
      resolveRecordBranch(item.project, branchesById, currentBranch, language).name,
      item.stage,
      item.estimatedHours,
      item.loggedHours,
      item.dueDate,
      item.isCompleted ? 'Oui' : 'Non',
    ]);
    downloadCsvSafe(
      `atrium_freelance_deliverables_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedDeliverables, branchesById, currentBranch, language, isAr, isFr]);

  const handleBatchSetStage = (newStage: DeliverableStage) => {
    if (isReadOnlyAuditor || selectedDeliverableIds.size === 0) return;
    const targets = flatDeliverablesList.filter((item) => selectedDeliverableIds.has(item.id));
    if (targets.length === 0) return;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: targets.length,
        summary: isAr
          ? `تحديث المهام (${targets.length})`
          : isFr
          ? `Mise à jour livrables (${targets.length})`
          : `Move deliverables (${targets.length})`,
      },
      () => {
        targets.forEach((item) => {
          updateDeliverableStage(item.projectId, item.id, newStage);
        });
      }
    );
    setSelectedDeliverableIds(new Set());
  };

  const handleBatchDeleteDeliverables = () => {
    if (isReadOnlyAuditor || isSubcontractor || selectedDeliverableIds.size === 0) return;
    const targets = flatDeliverablesList.filter((item) => selectedDeliverableIds.has(item.id));
    if (targets.length === 0) return;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: targets.length,
        summary: isAr
          ? `حذف المهام (${targets.length})`
          : isFr
          ? `Suppression livrables (${targets.length})`
          : `Delete deliverables (${targets.length})`,
      },
      () => {
        targets.forEach((item) => {
          deleteDeliverable(item.projectId, item.id);
        });
      }
    );
    setSelectedDeliverableIds(new Set());
  };

  const totalScopeCreepItems = flatDeliverablesList.filter(
    (item) => item.loggedHours > item.estimatedHours
  ).length;
  const totalLoggedHours = flatDeliverablesList.reduce(
    (acc, item) => acc + (item.loggedHours || 0),
    0
  );
  const totalEstimatedHours = flatDeliverablesList.reduce(
    (acc, item) => acc + (item.estimatedHours || 0),
    0
  );
  const inProgressCount = flatDeliverablesList.filter(
    (item) => item.stage === 'InProgress'
  ).length;
  const reviewCount = flatDeliverablesList.filter(
    (item) => item.stage === 'ClientReview'
  ).length;
  const hoursPct =
    totalEstimatedHours > 0 ? Math.round((totalLoggedHours / totalEstimatedHours) * 100) : 0;

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('common_all', language) },
      { value: 'InProgress', label: t('free_deliv_stage_in_progress', language) },
      { value: 'ClientReview', label: t('free_deliv_stage_review', language) },
      { value: 'Approved', label: t('free_deliv_stage_delivered', language) },
    ],
    [t, language]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      {
        value: 'All',
        label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
        count: scopedProjects.reduce((acc, p) => acc + p.deliverables.length, 0),
      },
      ...Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];

    const projectOpts = [
      {
        value: 'all',
        label: t('free_deliv_all_projects', language),
        count: scopedProjects.reduce((acc, p) => acc + p.deliverables.length, 0),
      },
      ...scopedProjects.map((p) => ({
        value: p.id,
        label: compactFilterLabel(p.title, p.clientName).label,
        sublabel: p.clientName,
        count: p.deliverables.length,
        tooltip: `${p.title} · ${p.clientName}`,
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
        id: 'project',
        label: t('free_deliv_field_project', language),
        value: selectedProjectId,
        onChange: setSelectedProjectId,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: projectOpts,
      },
      {
        id: 'scope',
        label: isAr ? 'الميزانية الزمنية' : isFr ? 'Budget horaire' : 'Hours Budget',
        value: scopeFilter,
        onChange: setScopeFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: t('common_all', language) },
          { value: 'within_budget', label: isAr ? 'ضمن الميزانية' : isFr ? 'Dans budget' : 'On budget' },
          { value: 'overrun', label: isAr ? 'تجاوز الساعات' : isFr ? 'Dépassement' : 'Overrun' },
        ],
      },
    ];
  }, [
    isAr,
    isFr,
    scopedProjects,
    branchCounts,
    branchFilter,
    selectedProjectId,
    scopeFilter,
    t,
    language,
  ]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (selectedProjectId !== 'all') {
      const p = scopedProjects.find((pr) => pr.id === selectedProjectId);
      chips.push({
        key: 'project',
        label: p ? p.title : selectedProjectId,
        onRemove: () => setSelectedProjectId('all'),
      });
    }
    if (scopeFilter !== 'all') {
      chips.push({
        key: 'scope',
        label: scopeFilter === 'overrun'
          ? isAr ? 'تجاوز الساعات' : isFr ? 'Dépassement' : 'Overrun'
          : isAr ? 'ضمن الميزانية' : isFr ? 'Dans budget' : 'On budget',
        onRemove: () => setScopeFilter('all'),
      });
    }
    return chips;
  }, [branchFilter, selectedProjectId, scopeFilter, scopedProjects, isAr, isFr]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (selectedProjectId !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: scopedProjects.length > 0,
  });

  const retainedDeliverableToEdit = useRetainedModalValue(deliverableToEdit);
  const retainedDeliverableToDelete = useRetainedModalValue(deliverableToDelete);
  const retainedProjectToDelete = useRetainedModalValue(projectToDelete);

  const trQuotePreview = useMemo(
    () =>
      computeTranslationQuote({
        pricingUnit: trPricingUnit,
        unitCount: Number(trUnitCount) || 0,
        unitRate: Number(trUnitRate) || 0,
      }),
    [trPricingUnit, trUnitCount, trUnitRate]
  );

  const phOverlapCheck = useMemo(
    () =>
      detectPhotoShootOverlap(
        {
          shootDate: phDate,
          startTime: phStartTime,
          endTime: phEndTime,
          galleryStatus: 'scheduled',
        },
        photoShoots
      ),
    [phDate, phStartTime, phEndTime, photoShoots]
  );

  const handleSaveTranslationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const resolvedClient = trClientId || freelanceClients[0]?.id;
    if (!resolvedClient || !trDocTitle.trim()) return;
    upsertTranslationEntry({
      clientId: resolvedClient,
      documentTitle: trDocTitle.trim(),
      sourceLanguage: trSourceLang,
      targetLanguage: trTargetLang,
      certificationKind: trCertKind,
      pricingUnit: trPricingUnit,
      unitCount: Number(trUnitCount) || 1,
      unitRate: Number(trUnitRate) || 0,
      currency: trCurrency,
      issuedDate: trIssuedDate,
      swornSealRef: trSealRef.trim() || undefined,
    });
    setTrDocTitle('');
    setTrSealRef('');
    setIsNewTranslationOpen(false);
  };

  const handleSavePhotoShootSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (phOverlapCheck.hasConflict) return;
    const resolvedClient = phClientId || freelanceClients[0]?.id;
    if (!resolvedClient || !phTitle.trim()) return;
    const saved = upsertPhotoShoot({
      clientId: resolvedClient,
      shootTitle: phTitle.trim(),
      location: phLocation.trim() || undefined,
      shootDate: phDate,
      startTime: phStartTime,
      endTime: phEndTime,
      packageName: phPackageName.trim() || undefined,
      packageFee: Number(phPackageFee) || 0,
      currency: phCurrency,
      galleryUrl: phGalleryUrl.trim() || undefined,
      galleryStatus: 'scheduled',
      watermarkEnabled: true,
    });
    if (saved) {
      setPhTitle('');
      setPhLocation('');
      setPhGalleryUrl('');
      setIsNewShootOpen(false);
    }
  };

  if (
    workspaceTab === 'deliverables' &&
    showSkeleton &&
    (scopedProjects.length === 0 || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonKanbanPipeline
        columnsCount={4}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={
          workspaceTab === 'timetracker' ? (
            <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : workspaceTab === 'translator' ? (
            <Languages size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : displayWorkspaceTab === 'photo' ? (
            <Camera size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />
          )
        }
        title={isAr ? 'المهام' : 'Missions'}
        secondaryActions={
          workspaceTab === 'deliverables' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <AtriumButton
                type="button"
                variant="secondary"
                size="md"
                icon={<Clock size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setWorkspaceTab('timetracker')}
              >
                {isAr ? 'الميقاتي' : isFr ? 'Minuteur' : 'Timer'}
              </AtriumButton>
              {!isReadOnlyAuditor && !isSubcontractor && (
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={<Layers size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setIsAddProjectModalOpen(true)}
                >
                  {t('free_deliv_field_project', language)}
                </AtriumButton>
              )}
            </div>
          ) : undefined
        }
        primaryAction={
          isReadOnlyAuditor || workspaceTab === 'timetracker'
            ? undefined
            : {
                label:
                  workspaceTab === 'translator'
                    ? t('free_depth_tr_new', language)
                    : workspaceTab === 'photo'
                    ? t('free_depth_ph_new', language)
                    : t('free_deliv_btn_new', language),
                onClick: () => {
                  if (workspaceTab === 'translator') {
                    if (!trClientId && freelanceClients[0]?.id) setTrClientId(freelanceClients[0].id);
                    setIsNewTranslationOpen(true);
                  } else if (workspaceTab === 'photo') {
                    if (!phClientId && freelanceClients[0]?.id) setPhClientId(freelanceClients[0].id);
                    setIsNewShootOpen(true);
                  } else {
                    setIsAddDeliverableModalOpen(true);
                  }
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction:
                  workspaceTab === 'translator'
                    ? 'add-translation-entry'
                    : workspaceTab === 'photo'
                    ? 'add-photo-shoot'
                    : 'add-deliverable',
              }
        }
      />

      <BeadTabs
        value={workspaceTab}
        onValueChange={(val) =>
          setWorkspaceTab(val as 'deliverables' | 'translator' | 'photo' | 'timetracker')
        }
        onTransitionSettle={workspaceTransition.notifySettled}
        aria-label={t('free_deliv_title', language)}
        options={[
          { value: 'deliverables', label: t('free_depth_tab_deliverables', language) },
          { value: 'timetracker', label: isAr ? 'الميقاتي والساعات' : isFr ? 'Suivi Temps' : 'Time Tracker' },
          ...(isTranslatorEnabled ? [{ value: 'translator' as const, label: t('free_depth_tab_translator', language) }] : []),
          ...(isPhotoEnabled ? [{ value: 'photo' as const, label: t('free_depth_tab_photo', language) }] : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={workspaceTab === 'deliverables' ? 'kanban' : workspaceTab === 'timetracker' ? 'split_workspace' : 'collection_grid'}
          />
        }
      >
      {displayWorkspaceTab === 'timetracker' ? (
        <FreelanceTimeTrackerView embedded />
      ) : isTranslatorEnabled && displayWorkspaceTab === 'translator' ? (
        <ScreenPod>
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Award size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('free_depth_tab_translator', language)} ({translationEntries.length})
                </h3>
              </div>
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    if (!trClientId && freelanceClients[0]?.id) setTrClientId(freelanceClients[0].id);
                    setIsNewTranslationOpen(true);
                  }}
                >
                  {t('free_depth_tr_new', language)}
                </AtriumButton>
              )}
            </div>

            {translationEntries.length === 0 ? (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-8 text-center space-y-3"
              >
                <p className="t-body text-[var(--muted)]">
                  {isAr
                    ? 'سجل الترجمة المحلفة فارغ حالياً.'
                    : isFr
                    ? 'Aucune entrée au registre assermenté pour le moment.'
                    : 'No sworn translation register entries logged yet.'}
                </p>
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Languages size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setIsNewTranslationOpen(true)}
                  >
                    {t('free_depth_tr_new', language)}
                  </AtriumButton>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {translationEntries.map((entry: FreelanceTranslationEntry) => (
                  <div
                    key={entry.id}
                    data-sq="card"
                    data-sq-border="solid"
                    className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-4 lg:p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono t-small font-semibold text-[var(--muted)]">
                            {entry.registerNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--ink)]">
                            {entry.sourceLanguage} → {entry.targetLanguage}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full t-small font-semibold ${
                              entry.invoiceId
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {entry.status}
                          </span>
                        </div>
                        <h4 className="t-label font-semibold text-[var(--ink)] mt-1 truncate">
                          {entry.documentTitle}
                        </h4>
                        <p className="t-cap text-[var(--muted)] tabular-nums">
                          {entry.clientName} · {entry.unitCount} × {entry.unitRate.toLocaleString()}{' '}
                          {entry.currency} ={' '}
                          <strong className="text-[var(--ink)]">
                            {entry.totalAmount.toLocaleString()} {entry.currency}
                          </strong>
                        </p>
                      </div>
                      {!isReadOnlyAuditor && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!entry.invoiceId && !isSubcontractor && (
                            <AtriumButton
                              type="button"
                              variant="primary"
                              size="sm"
                              icon={<Receipt size={16} strokeWidth={2} aria-hidden="true" />}
                              onClick={() => billTranslationEntry(entry.id)}
                            >
                              {t('free_depth_tr_bill', language)}
                            </AtriumButton>
                          )}
                          {!isSubcontractor && (
                            <button
                              type="button"
                              onClick={() => deleteTranslationEntry(entry.id)}
                              className="p-2 rounded-lg text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                              aria-label={`${t('common_delete', language)} ${entry.registerNumber}`}
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--atr-divider)] t-small text-[var(--muted)]">
                      <span>{entry.certificationKind}</span>
                      <span>
                        {entry.swornSealRef ? `${t('free_depth_tr_seal_ref', language)}: ${entry.swornSealRef}` : entry.issuedDate}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScreenPod>
      ) : isPhotoEnabled && displayWorkspaceTab === 'photo' ? (
        <ScreenPod>
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Camera size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('free_depth_tab_photo', language)} ({photoShoots.length})
                </h3>
              </div>
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    if (!phClientId && freelanceClients[0]?.id) setPhClientId(freelanceClients[0].id);
                    setIsNewShootOpen(true);
                  }}
                >
                  {t('free_depth_ph_new', language)}
                </AtriumButton>
              )}
            </div>

            {photoShoots.length === 0 ? (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-8 text-center space-y-3"
              >
                <p className="t-body text-[var(--muted)]">
                  {isAr
                    ? 'لا توجد جلسات تصوير مجدولة بعد.'
                    : isFr
                    ? 'Aucune séance photo planifiée pour le moment.'
                    : 'No photo shoots scheduled yet.'}
                </p>
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Camera size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setIsNewShootOpen(true)}
                  >
                    {t('free_depth_ph_new', language)}
                  </AtriumButton>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {photoShoots.map((shoot: FreelancePhotoShoot) => {
                  const stageOptions: PhotoGalleryStatus[] = [
                    'scheduled',
                    'shot',
                    'editing',
                    'proofing',
                    'watermarked_preview',
                    'final_delivered',
                    'cancelled',
                  ];
                  return (
                    <div
                      key={shoot.id}
                      data-sq="card"
                      data-sq-border="solid"
                      className="bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] p-4 lg:p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono t-small text-[var(--muted)]">
                              {shoot.shootDate} · {shoot.startTime}–{shoot.endTime}
                            </span>
                            {shoot.watermarkEnabled && (
                              <span className="px-2 py-0.5 rounded-full t-small font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                {t('free_depth_ph_watermark', language)}
                              </span>
                            )}
                          </div>
                          <h4 className="t-label font-semibold text-[var(--ink)] mt-1 truncate">
                            {shoot.shootTitle}
                          </h4>
                          <p className="t-cap text-[var(--muted)] tabular-nums">
                            {shoot.clientName}
                            {shoot.location ? ` · ${shoot.location}` : ''} ·{' '}
                            <strong className="text-[var(--ink)]">
                              {shoot.packageFee.toLocaleString()} {shoot.currency}
                            </strong>
                          </p>
                        </div>
                        {!isReadOnlyAuditor && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!shoot.invoiceId && !isSubcontractor && (
                              <AtriumButton
                                type="button"
                                variant="primary"
                                size="sm"
                                icon={<Receipt size={16} strokeWidth={2} aria-hidden="true" />}
                                onClick={() => billPhotoShoot(shoot.id)}
                              >
                                {t('free_depth_ph_bill', language)}
                              </AtriumButton>
                            )}
                            {!isSubcontractor && (
                              <button
                                type="button"
                                onClick={() => deletePhotoShoot(shoot.id)}
                                className="p-2 rounded-lg text-[var(--muted)] hover:text-rose-600 cursor-pointer"
                                aria-label={`${t('common_delete', language)} ${shoot.shootTitle}`}
                              >
                                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--atr-divider)]">
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`gallery-stage-${shoot.id}`}
                            className="t-small text-[var(--muted)]"
                          >
                            {t('free_depth_ph_gallery_stage', language)}:
                          </label>
                          <select
                            id={`gallery-stage-${shoot.id}`}
                            value={shoot.galleryStatus}
                            disabled={isReadOnlyAuditor}
                            onChange={(e) =>
                              !isReadOnlyAuditor &&
                              upsertPhotoShoot({
                                id: shoot.id,
                                clientId: shoot.clientId,
                                shootTitle: shoot.shootTitle,
                                location: shoot.location,
                                shootDate: shoot.shootDate,
                                startTime: shoot.startTime,
                                endTime: shoot.endTime,
                                packageName: shoot.packageName,
                                packageFee: shoot.packageFee,
                                currency: shoot.currency,
                                galleryUrl: shoot.galleryUrl,
                                galleryStatus: e.target.value as PhotoGalleryStatus,
                                watermarkEnabled: e.target.value !== 'final_delivered',
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--chip)] text-[var(--ink)] t-small font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {stageOptions.map((st) => (
                              <option
                                key={st}
                                value={st}
                                disabled={!canTransitionGalleryStage(shoot.galleryStatus, st)}
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        {shoot.galleryUrl && (
                          <span className="inline-flex items-center gap-1 t-small text-[var(--muted)] truncate max-w-[160px]">
                            <ExternalLink size={20} strokeWidth={1.8} aria-hidden="true" />
                            <span className="truncate">{shoot.galleryUrl}</span>
                          </span>
                        )}
                      </div>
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
            ? 'مؤشرات إنجاز المشاريع والمهام'
            : isFr
            ? 'Indicateurs des Livrables & Projets'
            : 'Deliverables & Production Performance'
        }
        language={language}
        primaryCard={{
          label: isAr
            ? 'قيد الإنجاز'
            : isFr
            ? 'En cours'
            : 'In Progress',
          badgeText: `${inProgressCount + reviewCount} ${isAr ? 'نشطة' : 'active'}`,
          count: inProgressCount,
          tone: 'emerald',
          isActive: stageFilter === 'InProgress',
          onToggle: () =>
            setStageFilter((prev) => (prev === 'InProgress' ? 'all' : 'InProgress')),
        }}
        secondaryCard={{
          label: isAr ? 'ساعات الإنتاج المسجلة' : isFr ? 'Heures Déployées' : 'Hours Logged',
          badgeText: `/ ${totalEstimatedHours}h est. (${hoursPct}%)`,
          count: totalLoggedHours,
          tone: 'terracotta',
          isActive: stageFilter === 'ClientReview',
          onToggle: () =>
            setStageFilter((prev) => (prev === 'ClientReview' ? 'all' : 'ClientReview')),
        }}
        darkCard={{
          label: isAr
            ? 'تجاوزات النطاق والميزانية'
            : isFr
            ? 'Dépassement & Dérive Scope'
            : 'Scope Creep & Overruns',
          badgeCount: totalScopeCreepItems,
          badgePrefix: '',
          badgeSuffix: isAr ? 'تنبيهات' : 'alerts',
          valueCount: totalScopeCreepItems,
          valuePrefix: '',
          valueSuffix: isAr ? ' مهام' : isFr ? ' tâches' : ' over',
          caption:
            totalScopeCreepItems > 0
              ? isAr
                ? 'يتطلب إعادة فوترة أو تسوية'
                : isFr
                ? 'Facturation additionnelle requise'
                : 'Additional billing review needed'
              : isAr
              ? 'كافة الساعات ضمن الميزانيات'
              : isFr
              ? 'Toutes les heures respectent le devis'
              : 'All logged hours within estimates',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_deliv_title', language)}
          liveRegionText={`${sortedDeliverables.length} ${isAr ? 'مهام' : 'deliverables'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('free_search_deliverables_ph', language)}
          statusOptions={statusOptions}
          statusValue={stageFilter}
          onStatusChange={setStageFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          showViewToggle
          viewMode={collectionViewMode}
          onViewModeChange={(m) => setCollectionViewMode(m === 'grid' ? 'grid' : 'list')}
          customViewOptions={[
            { value: 'kanban', icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />, 'aria-label': isAr ? 'كانبان' : 'Kanban' },
            { value: 'list', icon: <List size={20} strokeWidth={1.8} aria-hidden="true" />, 'aria-label': isAr ? 'قائمة' : isFr ? 'Liste' : 'List View' },
            { value: 'grid', icon: <LayoutGrid size={20} strokeWidth={1.8} aria-hidden="true" />, 'aria-label': isAr ? 'شبكة' : isFr ? 'Grille' : 'Grid View' },
          ]}
          customViewValue={viewLayout === 'kanban' ? 'kanban' : collectionViewMode}
          onCustomViewChange={(v) => {
            if (v === 'kanban') {
              setViewLayout('kanban');
            } else {
              setViewLayout('collection');
              setCollectionViewMode(v === 'grid' ? 'grid' : 'list');
            }
          }}
          onViewTransitionSettle={
            viewLayout === 'kanban'
              ? layoutTransition.notifySettled
              : collectionViewTransition.notifySettled
          }
          extraTrailingControls={
            !isReadOnlyAuditor && !isSubcontractor && selectedProjectId !== 'all' ? (
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl"
                data-sq-border="none"
                onClick={() => {
                  const targetProj = scopedProjects.find((p) => p.id === selectedProjectId);
                  if (targetProj) setProjectToDelete(targetProj);
                }}
                className="h-10 px-3 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 t-small font-semibold flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors cursor-pointer shrink-0"
                title={t('common_delete', language)}
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            ) : undefined
          }
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setSelectedProjectId('all');
            setStageFilter('all');
            setScopeFilter('all');
            setSearchQuery('');
          }}
        />

        {!isReadOnlyAuditor && selectedDeliverableIds.size > 0 && (
          <div
            data-sq="card"
            data-sq-border="none"
            className="flex items-center justify-between p-3 px-4 bg-[var(--atr-hl)] animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--pri)] animate-pulse" />
              <span className="t-small font-semibold text-[var(--ink)]">
                {selectedDeliverableIds.size}{' '}
                {isAr
                  ? 'مهام محددة'
                  : isFr
                  ? 'livrables sélectionnés'
                  : 'deliverables selected'}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedDeliverableIds(new Set())}
                className="px-3 py-2 t-small text-[var(--atr-ink-2)] hover:text-[var(--ink)] font-medium cursor-pointer"
              >
                {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect'}
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={() => handleBatchSetStage('InProgress')}
                className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Clock size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('free_deliv_stage_in_progress', language)}</span>
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={() => handleBatchSetStage('ClientReview')}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Layers size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('free_deliv_stage_review', language)}</span>
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={() => handleBatchSetStage('Approved')}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('free_deliv_stage_delivered', language)}</span>
              </button>
              {!isSubcontractor && (
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={handleBatchDeleteDeliverables}
                  className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{isAr ? 'حذف المحدد' : isFr ? 'Supprimer' : 'Delete'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <TabTransitionPanel
          isSwitching={
            layoutTransition.isSwitching ||
            (displayViewLayout === 'collection' && collectionViewTransition.isSwitching)
          }
          revealKey={`${layoutTransition.revealKey}-${collectionViewTransition.revealKey}`}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewLayout === 'kanban'
                  ? 'kanban'
                  : collectionViewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        {scopedProjects.length === 0 ? (
          <KineticEmptyStateMotion motionKey="free-deliv-empty">
            <EmptyState
              variant="island"
              icon={<Kanban size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={t('free_deliv_empty_column', language)}
              description={t('free_deliv_modal_add_desc', language)}
              primaryAction={
                isReadOnlyAuditor || isSubcontractor
                  ? undefined
                  : {
                      label: t('free_deliv_field_project', language),
                      icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setIsAddProjectModalOpen(true),
                    }
              }
              width={500}
            />
          </KineticEmptyStateMotion>
        ) : displayViewLayout === 'collection' ? (
          <UniversalDataCollection<FlatDeliverableItem>
            hideToolbar
            items={sortedDeliverables}
            keyExtractor={(item) => item.id}
            viewMode={displayCollectionViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayCollectionViewMode === 'grid' ? 'grid' : 'list'}
            columns={deliverableColumns}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            sortBy={deliverableSortBy}
            sortDirection={deliverableSortDir}
            onSortChange={(key, dir) => {
              setDeliverableSortBy(key);
              setDeliverableSortDir(dir);
            }}
            openItemId={activeInspectorItem?.id ?? null}
            onItemClick={(item, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedDeliverableItem(item);
              setInspectorTab('details');
            }}
            onViewDetails={(item, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedDeliverableItem(item);
              setInspectorTab('details');
            }}
            getRowMeta={getDeliverableRowMeta}
            getFanActions={getDeliverableFanActions}
            getDetailActions={getDeliverableDetailActions}
            onEdit={
              isReadOnlyAuditor
                ? undefined
                : (item) => {
                    setDeliverableToEdit({ project: item.project, deliverable: item.deliverable });
                    setEditDeliverableForm({
                      title: item.title,
                      description: item.description || '',
                      estimatedHours: item.estimatedHours,
                      dueDate: item.dueDate,
                    });
                  }
            }
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              const target = flatDeliverablesList.find((x) => x.id === id);
              setPinnedDeliverableIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) {
                  next.delete(id);
                  if (target) {
                    showToast({ type: 'info', title: 'Unpinned', message: `${target.title} unpinned` });
                  }
                } else {
                  next.add(id);
                  if (target) {
                    showToast({ type: 'info', title: 'Pinned', message: `${target.title} pinned` });
                  }
                }
                return next;
              });
            }}
            onDelete={
              isReadOnlyAuditor || isSubcontractor
                ? undefined
                : (item) =>
                    setDeliverableToDelete({
                      projectId: item.projectId,
                      deliverableId: item.id,
                      title: item.title,
                    })
            }
            customActions={
              isReadOnlyAuditor
                ? undefined
                : (item) => [
                    {
                      id: 'timer',
                      tooltip: t('free_timer_start', language),
                      icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                      iconColor: 'var(--pri)',
                      onClick: () => handleStartTimerForDeliverable(item.project, item.deliverable),
                    },
                  ]
            }
            pinnedIds={pinnedDeliverableIds}
            selectedIds={isReadOnlyAuditor ? undefined : selectedDeliverableIds}
            onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedDeliverableIds}
            emptyTitle={t('free_deliv_empty_column', language)}
            emptyDescription={t('free_deliv_modal_add_desc', language)}
            primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_deliv_btn_new', language)}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsAddDeliverableModalOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-start">
            {STAGES.map((stage) => {
              const itemsInStage = sortedDeliverables.filter((item) => item.stage === stage.id);
              return (
                <div
                  key={stage.id}
                  data-sq="card"
                  data-sq-border="none"
                  className="bg-[var(--pod)] p-3 min-h-[480px] flex flex-col"
                >
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--atr-divider)]">
                    <span className="t-small font-semibold text-[var(--ink)]">
                      {t(STAGE_KEYS[stage.id], language)}
                    </span>
                    <span className={`t-small font-semibold tabular-nums ${stage.countColor}`}>
                      {itemsInStage.length}
                    </span>
                  </div>

                  <div className="space-y-3 flex-1 overflow-y-auto">
                    {itemsInStage.map((item) => {
                      const isCreep = item.loggedHours > item.estimatedHours;
                      const ratioPercent = Math.round(
                        (item.loggedHours / (item.estimatedHours || 1)) * 100
                      );
                      return (
                        <div key={item.id} className="sq-elev-card sq-elev-card-hover">
                          <div
                            data-sq="ctl"
                            data-sq-border="solid"
                            className="p-4 bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] hover:bg-[var(--hover)] transition-colors flex flex-col justify-between gap-2 group"
                          >
                          <div>
                            <div className="flex items-center justify-between t-cap text-[var(--muted)] mb-1 gap-1">
                              <span className="truncate font-medium text-black/65 dark:text-white/75">
                                {item.projectTitle}
                              </span>
                              <span className="shrink-0 truncate max-w-[90px]">
                                {item.clientName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                setDrawerOpenerEl(e.currentTarget);
                                setSelectedDeliverableItem(item);
                              }}
                              className="text-left rtl:text-right t-small font-semibold text-[var(--ink)] leading-snug hover:text-[var(--brand-text)] transition-colors cursor-pointer"
                            >
                              {item.title}
                            </button>
                            {item.description && (
                              <p className="t-cap text-[var(--muted)] mt-1 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-[var(--atr-divider)] space-y-2 t-cap">
                            <div className="flex items-center justify-between">
                              <span className="text-[var(--muted)] flex items-center gap-1">
                                <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
                                {t('free_clients_ph_hours_label', language)}
                              </span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  isCreep
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : 'text-[var(--atr-ink-2)]'
                                }`}
                              >
                                {item.loggedHours}h / {item.estimatedHours}h ({ratioPercent}%)
                              </span>
                            </div>

                            {isCreep && (
                              <div className="px-2 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 t-small font-semibold flex items-center gap-1">
                                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                                <span>
                                  {t('free_clients_ph_over_est_label', language)} (+
                                  {(item.loggedHours - item.estimatedHours).toFixed(1)}h)
                                </span>
                              </div>
                            )}

                            <div className="flex items-center justify-between text-[var(--muted)]">
                              <span className="flex items-center gap-1">
                                <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />
                                {t('free_clients_ph_due_label', language)}
                              </span>
                              <span>{item.dueDate}</span>
                            </div>
                          </div>

                          {!isReadOnlyAuditor && (
                            <div className="flex items-center justify-between gap-1 pt-2 border-t border-[var(--atr-divider)]">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  data-no-liquid="true"
                                  data-sq="ctl-sm"
                                  data-sq-border="none"
                                  onClick={() =>
                                    handleStartTimerForDeliverable(item.project, item.deliverable)
                                  }
                                  className="h-7 px-2 bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--pri)] hover:text-[var(--on-pri)] t-small font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title={t('free_btn_log_time', language)}
                                >
                                  <Play size={16} strokeWidth={2} aria-hidden="true" />
                                  <span>{t('free_btn_log_time', language)}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeliverableToEdit({
                                      project: item.project,
                                      deliverable: item.deliverable,
                                    });
                                    setEditDeliverableForm({
                                      title: item.title,
                                      description: item.description || '',
                                      estimatedHours: item.estimatedHours,
                                      dueDate: item.dueDate,
                                    });
                                  }}
                                  className="h-7 w-7 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] flex items-center justify-center transition-colors cursor-pointer"
                                  aria-label={t('free_deliv_edit', language)}
                                >
                                  <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                                </button>
                                {!isSubcontractor && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeliverableToDelete({
                                        projectId: item.projectId,
                                        deliverableId: item.id,
                                        title: item.title,
                                      })
                                    }
                                    className="h-7 w-7 rounded-full text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
                                    aria-label={t('free_deliv_delete', language)}
                                  >
                                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                                  </button>
                                )}
                              </div>

                              <FilterSelect
                                value={item.stage}
                                onChange={(val) =>
                                  updateDeliverableStage(
                                    item.projectId,
                                    item.id,
                                    val as DeliverableStage
                                  )
                                }
                                options={STAGES.map((s) => {
                                  const fullLabel = t(STAGE_KEYS[s.id], language);
                                  return {
                                    value: s.id,
                                    label: compactFilterLabel(fullLabel).label,
                                    tooltip: fullLabel,
                                  };
                                })}
                              />
                            </div>
                          )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
        displayCount={sortedDeliverables.length}
        entityPluralLabel={isAr ? 'مهام' : 'livrables'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setSelectedProjectId('all');
          setScopeFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<FlatDeliverableItem>
        isOpen={Boolean(activeInspectorItem)}
        item={activeInspectorItem}
        allItems={sortedDeliverables}
        keyExtractor={(item) => item.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeInspectorItem?.title || ''}
        subtitle={
          activeInspectorItem
            ? `${activeInspectorItem.projectTitle} · ${activeInspectorItem.clientName}`
            : ''
        }
        categoryLabel={activeInspectorItem?.projectTitle || 'Deliverable'}
        avatarText={
          activeInspectorItem ? activeInspectorItem.title.slice(0, 2).toUpperCase() : 'DL'
        }
        avatarColor="var(--pri)"
        branchName={
          activeInspectorItem
            ? resolveRecordBranch(activeInspectorItem.project, branchesById, currentBranch, language)
                .name
            : undefined
        }
        statusLabel={
          activeInspectorItem ? t(STAGE_KEYS[activeInspectorItem.stage], language) : undefined
        }
        statusClassName={
          activeInspectorItem?.stage === 'Approved'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeInspectorItem && activeInspectorItem.loggedHours > activeInspectorItem.estimatedHours
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : activeInspectorItem?.stage === 'InProgress'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'details', label: isAr ? 'التفاصيل' : isFr ? 'Détails' : 'Details' },
          { id: 'hours', label: isAr ? 'الساعات' : isFr ? 'Heures' : 'Hours & Scope' },
          { id: 'stage', label: isAr ? 'المرحلة' : isFr ? 'Étape' : 'Workflow' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(item) => {
          setSelectedDeliverableItem(item);
          setInspectorTab('details');
        }}
        onClose={() => setSelectedDeliverableItem(null)}
        onDelete={
          isReadOnlyAuditor || isSubcontractor
            ? undefined
            : (item) =>
                setDeliverableToDelete({
                  projectId: item.projectId,
                  deliverableId: item.id,
                  title: item.title,
                })
        }
        holdToDelete={false}
        renderBody={(item, tab) => {
          const isCreep = item.loggedHours > item.estimatedHours;
          const pct = Math.min(100, Math.round((item.loggedHours / (item.estimatedHours || 1)) * 100));
          if (tab === 'hours') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={`${item.loggedHours}h / ${item.estimatedHours}h`}
                    tone={isCreep ? 'danger' : pct >= 100 ? 'ok' : 'accent'}
                    caption={`${pct}% ${isAr ? 'مستنفد من الميزانية' : isFr ? 'du budget horaire' : 'of estimated budget'}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'مؤشر الإنجاز' : isFr ? 'Progression' : 'Hours Progress'}>
                  <InspectorCard>
                    <InspectorProgressBar
                      percent={pct}
                      tone={isCreep ? 'danger' : pct >= 100 ? 'ok' : 'accent'}
                      animateKey={item.id}
                    />
                    <div className="mt-3">
                      <InspectorKeyValue
                        label={t('free_deliv_field_est_hours', language)}
                        value={`${item.estimatedHours}h`}
                        mono
                      />
                      <InspectorKeyValue
                        label={t('free_dash_logged_label', language)}
                        value={`${item.loggedHours}h`}
                        mono
                        tone={isCreep ? 'danger' : 'default'}
                        isLast
                      />
                    </div>
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'stage') {
            return (
              <InspectorSection index={0} title={t('free_deliv_field_stage', language)}>
                <div className="grid grid-cols-2 gap-2">
                  {STAGES.map((st) => {
                    const active = item.stage === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border={active ? 'solid' : 'none'}
                        disabled={isReadOnlyAuditor}
                        onClick={() => !isReadOnlyAuditor && updateDeliverableStage(item.projectId, item.id, st.id)}
                        className={`px-3 py-2 t-small font-semibold transition-colors ${
                          isReadOnlyAuditor ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-[var(--pri)] text-[var(--on-pri)] [--sq-stroke:rgba(201,70,31,0.5)]'
                            : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        {t(STAGE_KEYS[st.id], language)}
                      </button>
                    );
                  })}
                </div>
              </InspectorSection>
            );
          }
          return (
            <>
              {!isReadOnlyAuditor && (
                <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 'timer',
                        label: t('free_timer_start', language),
                        icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => handleStartTimerForDeliverable(item.project, item.deliverable),
                      },
                      {
                        id: 'edit',
                        label: t('free_deliv_edit', language),
                        icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          setDeliverableToEdit({ project: item.project, deliverable: item.deliverable });
                          setEditDeliverableForm({
                            title: item.title,
                            description: item.description || '',
                            estimatedHours: item.estimatedHours,
                            dueDate: item.dueDate,
                          });
                        },
                      },
                    ]}
                  />
                </InspectorSection>
              )}
              <InspectorSection index={1} title={isAr ? 'معلومات التسليمة' : isFr ? 'Détails Livrable' : 'Deliverable Details'}>
                <InspectorCard>
                  <InspectorKeyValue label={t('free_deliv_field_project', language)} value={item.projectTitle} />
                  <InspectorKeyValue label={t('free_invoice_client', language)} value={item.clientName} />
                  <InspectorKeyValue label={t('free_deliv_field_due_date', language)} value={item.dueDate} mono isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={2} title={t('free_deliv_field_tags', language)}>
                {isReadOnlyAuditor ? (
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('free_deliv_field_tags', language)}
                      value={item.description || '—'}
                      isLast
                    />
                  </InspectorCard>
                ) : (
                  <InspectorNotesField
                    value={item.description || ''}
                    onSave={(next) =>
                      updateDeliverable(item.projectId, item.id, { description: next })
                    }
                  />
                )}
              </InspectorSection>
            </>
          );
        }}
      />

      {/* Add Deliverable Modal */}
      <KineticModalShell
        isOpen={isAddDeliverableModalOpen}
        onClose={() => setIsAddDeliverableModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_deliv_btn_new', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_deliv_btn_new', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddDeliverableModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-add-deliverable-form" onSubmit={handleCreateDeliverable} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <LabelSelect
              field="TargetProject"
              label={`${t('free_deliv_field_project', language)} *`}
              value={targetProjectId || scopedProjects[0]?.id || ''}
              onChange={setTargetProjectId}
              options={scopedProjects.map((p) => ({
                value: p.id,
                label: `${p.title} (${p.clientName})`,
              }))}
              placeholder={t('free_deliv_ph_select_project', language)}
              height={40}
              corner={12}
            />
            <LabelInput
              id="deliverable-title"
              field="DeliverableTitle"
              label={t('free_deliv_field_title', language)}
              required
              placeholder={t('free_deliv_ph_title', language)}
              value={deliverableTitle}
              onChange={setDeliverableTitle}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelTextarea
              field="DeliverableNotes"
              label={t('free_deliv_field_tags', language)}
              rows={2}
              placeholder={t('free_deliv_ph_desc', language)}
              value={deliverableDescription}
              onChange={setDeliverableDescription}
              width="100%"
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                id="deliverable-estimated-hours"
                field="DeliverableEstHours"
                label={t('free_deliv_field_est_hours', language)}
                type="number"
                min={1}
                required
                value={String(estimatedHours)}
                onChange={(v) => setEstimatedHours(Number(v) || 1)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                id="deliverable-due-date"
                field="DeliverableDueDate"
                label={t('free_deliv_field_due_date', language)}
                type="date"
                required
                value={dueDate}
                onChange={setDueDate}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAddDeliverableModalOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-add-deliverable-form" tone="accent" size={40}>
              {t('free_deliv_btn_new', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Add Project Modal */}
      <KineticModalShell
        isOpen={isAddProjectModalOpen}
        onClose={() => setIsAddProjectModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_deliv_field_project', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_deliv_field_project', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddProjectModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-add-project-form" onSubmit={handleCreateProject} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="NewProjClient"
                label={`${t('free_invoice_client', language)} *`}
                value={newProjectData.clientId}
                onChange={(val) =>
                  setNewProjectData({ ...newProjectData, clientId: val })
                }
                options={freelanceClients.map((c) => ({
                  value: c.id,
                  label: `${c.name} (${c.company || t('free_clients_private_badge', language)})`,
                }))}
                placeholder={t('free_deliv_ph_select_client', language)}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="NewProjPricing"
                label={t('free_deliv_field_pricing', language)}
                value={newProjectData.pricingModel}
                onChange={(val) =>
                  setNewProjectData({
                    ...newProjectData,
                    pricingModel: val as PricingModel,
                  })
                }
                options={[
                  { value: 'Fixed', label: t('free_deliv_pricing_fixed', language) },
                  { value: 'Hourly', label: t('free_deliv_pricing_hourly', language) },
                  { value: 'Retainer', label: t('free_deliv_pricing_retainer', language) },
                ]}
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              id="new-project-title"
              field="NewProjTitle"
              label={t('free_deliv_field_title', language)}
              required
              placeholder={t('free_deliv_ph_proj_title', language)}
              value={newProjectData.title}
              onChange={(v) => setNewProjectData({ ...newProjectData, title: v })}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelTextarea
              field="NewProjNotes"
              label={t('free_deliv_field_tags', language)}
              rows={2}
              placeholder={t('free_deliv_ph_proj_desc', language)}
              value={newProjectData.description}
              onChange={(v) => setNewProjectData({ ...newProjectData, description: v })}
              width="100%"
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelSelect
                field="NewProjCurrency"
                label={t('free_clients_currency', language)}
                value={newProjectData.currency}
                onChange={(val) =>
                  setNewProjectData({
                    ...newProjectData,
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
                id="new-project-budget"
                field="NewProjBudget"
                label={t('free_prop_total_quote', language)}
                type="number"
                value={String(newProjectData.budget)}
                onChange={(v) =>
                  setNewProjectData({ ...newProjectData, budget: Number(v) || 0 })
                }
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                id="new-project-hours"
                field="NewProjHours"
                label={t('free_deliv_field_est_hours', language)}
                type="number"
                value={String(newProjectData.estimatedHours)}
                onChange={(v) =>
                  setNewProjectData({
                    ...newProjectData,
                    estimatedHours: Number(v) || 0,
                  })
                }
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              id="new-project-deadline"
              field="NewProjDeadline"
              label={t('free_deliv_field_due_date', language)}
              type="date"
              value={newProjectData.deadline}
              onChange={(v) => setNewProjectData({ ...newProjectData, deadline: v })}
              width="100%"
              height={40}
              corner={12}
            />
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAddProjectModalOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-add-project-form" tone="accent" size={40}>
              {t('free_deliv_field_project', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Edit Deliverable Modal */}
      <KineticModalShell
        isOpen={Boolean(deliverableToEdit)}
        onClose={() => setDeliverableToEdit(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_deliv_edit', language)}
      >
        {retainedDeliverableToEdit && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('free_deliv_edit', language)}
              </h3>
              <button
                type="button"
                onClick={() => setDeliverableToEdit(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
                aria-label={t('common_cancel', language)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="free-edit-deliverable-form" onSubmit={handleEditDeliverableSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
              <LabelInput
                id="edit-deliverable-title"
                field="EditDeliverableTitle"
                label={t('free_deliv_field_title', language)}
                required
                value={editDeliverableForm.title}
                onChange={(v) =>
                  setEditDeliverableForm({ ...editDeliverableForm, title: v })
                }
                width="100%"
                height={40}
                corner={12}
              />
              <LabelTextarea
                field="EditDeliverableNotes"
                label={t('free_deliv_field_tags', language)}
                rows={2}
                value={editDeliverableForm.description}
                onChange={(v) =>
                  setEditDeliverableForm({ ...editDeliverableForm, description: v })
                }
                width="100%"
                corner={12}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
                <LabelInput
                  id="edit-deliverable-estimated-hours"
                  field="EditDeliverableEstHours"
                  label={t('free_deliv_field_est_hours', language)}
                  type="number"
                  min={1}
                  required
                  value={String(editDeliverableForm.estimatedHours)}
                  onChange={(v) =>
                    setEditDeliverableForm({
                      ...editDeliverableForm,
                      estimatedHours: Number(v) || 1,
                    })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  id="edit-deliverable-due-date"
                  field="EditDeliverableDueDate"
                  label={t('free_deliv_field_due_date', language)}
                  type="date"
                  required
                  value={editDeliverableForm.dueDate}
                  onChange={(v) =>
                    setEditDeliverableForm({ ...editDeliverableForm, dueDate: v })
                  }
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </form>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setDeliverableToEdit(null)}>
                {t('common_cancel', language)}
              </Button>
              <Button type="submit" form="free-edit-deliverable-form" tone="accent" size={40}>
                {t('common_save', language)}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Delete Deliverable Modal */}
      <KineticModalShell
        isOpen={Boolean(deliverableToDelete)}
        onClose={() => setDeliverableToDelete(null)}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_deliv_delete', language)}
      >
        {retainedDeliverableToDelete && (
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
                {t('free_deliv_delete', language)}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed">
                {isAr
                  ? `هل أنت متأكد من حذف التسليمة "${retainedDeliverableToDelete.title}"؟`
                  : isFr
                  ? `Supprimer définitivement le livrable "${retainedDeliverableToDelete.title}" ?`
                  : `Permanently remove deliverable "${retainedDeliverableToDelete.title}"?`}
              </p>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setDeliverableToDelete(null)}>
                {t('common_cancel', language)}
              </Button>
              <AtriumButton
                type="button"
                variant="danger"
                size="md"
                onClick={() => {
                  if (!deliverableToDelete) return;
                  deleteDeliverable(
                    deliverableToDelete.projectId,
                    deliverableToDelete.deliverableId
                  );
                  if (selectedDeliverableItem?.id === deliverableToDelete.deliverableId) {
                    setSelectedDeliverableItem(null);
                  }
                  setDeliverableToDelete(null);
                }}
              >
                {t('common_delete', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Delete Project Modal */}
      <KineticModalShell
        isOpen={Boolean(projectToDelete)}
        onClose={() => setProjectToDelete(null)}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'حذف المشروع' : isFr ? 'Supprimer le Projet' : 'Delete Project'}
      >
        {retainedProjectToDelete && (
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
                {isAr ? 'حذف المشروع' : isFr ? 'Supprimer le Projet' : 'Delete Project'}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed">
                {isAr
                  ? `هل أنت متأكد من حذف مشروع "${retainedProjectToDelete.title}" وكافة تسليماته؟`
                  : isFr
                  ? `Supprimer le projet "${retainedProjectToDelete.title}" et tous ses livrables ?`
                  : `Delete project "${retainedProjectToDelete.title}" and all associated deliverables?`}
              </p>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setProjectToDelete(null)}>
                {t('common_cancel', language)}
              </Button>
              <AtriumButton
                type="button"
                variant="danger"
                size="md"
                onClick={() => {
                  if (!projectToDelete) return;
                  deleteFreelanceProject(projectToDelete.id);
                  setSelectedProjectId('all');
                  setProjectToDelete(null);
                }}
              >
                {t('common_delete', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Log Sworn Translation Entry Modal */}
      <KineticModalShell
        isOpen={isNewTranslationOpen}
        onClose={() => setIsNewTranslationOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-[60]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_tr_new', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_depth_tr_new', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsNewTranslationOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('common_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-new-translation-form" onSubmit={handleSaveTranslationSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <LabelSelect
              field="TrClient"
              label={t('free_invoice_client', language)}
              value={trClientId || freelanceClients[0]?.id || ''}
              onChange={setTrClientId}
              options={freelanceClients.map((c) => ({
                value: c.id,
                label: c.company || c.name,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="TrDocTitle"
              label={`${t('free_depth_tr_doc_title', language)} *`}
              required
              value={trDocTitle}
              onChange={setTrDocTitle}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <LabelInput
                field="TrSrcLang"
                label="Source Lang"
                required
                value={trSourceLang}
                onChange={setTrSourceLang}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TrTgtLang"
                label="Target Lang"
                required
                value={trTargetLang}
                onChange={setTrTargetLang}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="TrCert"
                label={t('free_depth_tr_cert_kind', language)}
                value={trCertKind}
                onChange={(v) => setTrCertKind(v as TranslationCertificationKind)}
                options={[
                  { value: 'sworn_official', label: 'Sworn Official' },
                  { value: 'certified_copy', label: 'Certified Copy' },
                  { value: 'apostille_prep', label: 'Apostille Prep' },
                  { value: 'standard', label: 'Standard' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelSelect
                field="TrUnit"
                label={t('free_depth_tr_pricing_unit', language)}
                value={trPricingUnit}
                onChange={(v) => setTrPricingUnit(v as TranslationPricingUnit)}
                options={[
                  { value: 'page', label: 'Page' },
                  { value: 'word', label: 'Word' },
                  { value: 'fixed', label: 'Fixed' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TrCount"
                label={t('free_depth_tr_unit_count', language)}
                type="number"
                min={1}
                disabled={trPricingUnit === 'fixed'}
                value={String(trPricingUnit === 'fixed' ? 1 : trUnitCount)}
                onChange={(v) => setTrUnitCount(Number(v) || 1)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TrRate"
                label={t('free_depth_tr_unit_rate', language)}
                type="number"
                min={0}
                value={String(trUnitRate)}
                onChange={(v) => setTrUnitRate(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="TrCurr"
                label={t('common_currency', language)}
                value={trCurrency}
                onChange={(v) => setTrCurrency(v as CurrencyCode)}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="TrIssued"
                label="Issued Date"
                type="date"
                required
                value={trIssuedDate}
                onChange={setTrIssuedDate}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TrSealRef"
                label={t('free_depth_tr_seal_ref', language)}
                value={trSealRef}
                onChange={setTrSealRef}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="p-3 rounded-xl bg-[var(--panel)] flex items-center justify-between t-cap tabular-nums">
              <span className="text-[var(--muted)]">{t('common_total', language)}</span>
              <strong className="t-card text-[var(--ink)]">
                {trQuotePreview.totalAmount.toLocaleString()} {trCurrency}
              </strong>
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsNewTranslationOpen(false)}>
              {t('common_cancel', language)}
            </Button>
            <Button type="submit" form="free-new-translation-form" tone="accent" size={40}>
              {t('free_depth_tr_new', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Schedule Photo Shoot Modal (half-open overlap check) */}
      <KineticModalShell
        isOpen={isNewShootOpen}
        onClose={() => setIsNewShootOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-[65]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_ph_new', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_depth_ph_new', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsNewShootOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('common_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-new-shoot-form" onSubmit={handleSavePhotoShootSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            {phOverlapCheck.hasConflict && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small font-medium">
                <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                <span>
                  {t('free_depth_ph_overlap_err', language)}
                  {phOverlapCheck.conflictingShoot
                    ? `: ${phOverlapCheck.conflictingShoot.shootTitle} (${phOverlapCheck.conflictingShoot.startTime}–${phOverlapCheck.conflictingShoot.endTime})`
                    : ''}
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="PhClient"
                label={t('free_invoice_client', language)}
                value={phClientId || freelanceClients[0]?.id || ''}
                onChange={setPhClientId}
                options={freelanceClients.map((c) => ({
                  value: c.id,
                  label: c.company || c.name,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PhTitle"
                label={`${t('free_depth_ph_title', language)} *`}
                required
                value={phTitle}
                onChange={setPhTitle}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <LabelInput
                field="PhDate"
                label={t('free_depth_ph_date', language)}
                type="date"
                required
                value={phDate}
                onChange={setPhDate}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PhStart"
                label={t('free_depth_ph_start', language)}
                type="time"
                required
                value={phStartTime}
                onChange={setPhStartTime}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PhEnd"
                label={t('free_depth_ph_end', language)}
                type="time"
                required
                value={phEndTime}
                onChange={setPhEndTime}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelInput
                field="PhPackage"
                label={t('free_depth_ph_package', language)}
                value={phPackageName}
                onChange={setPhPackageName}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PhFee"
                label={t('free_depth_ph_fee', language)}
                type="number"
                min={0}
                value={String(phPackageFee)}
                onChange={(v) => setPhPackageFee(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="PhCurr"
                label={t('common_currency', language)}
                value={phCurrency}
                onChange={(v) => setPhCurrency(v as CurrencyCode)}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="PhLocation"
                label={t('free_depth_ph_location', language)}
                value={phLocation}
                onChange={setPhLocation}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="PhGalleryUrl"
                label="Gallery URL"
                value={phGalleryUrl}
                onChange={setPhGalleryUrl}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsNewShootOpen(false)}>
              {t('common_cancel', language)}
            </Button>
            <Button
              type="submit"
              form="free-new-shoot-form"
              tone="accent"
              size={40}
              disabled={phOverlapCheck.hasConflict}
            >
              {t('free_depth_ph_new', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
