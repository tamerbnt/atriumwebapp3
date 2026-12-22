import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { resolveScreenTitle } from '../../../utils/screenTitles';
import {
  Scale,
  Calendar,
  Edit,
  BookOpen,
  Gavel,
  Printer,
  MapPin,
  Eye,
  Trash2,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { LegalMatter, NotaryDeed } from '../../../types';
import { LegalCabinetRoleKey, filterMattersByRole } from '../../../utils/legalDepth';
import { useLegalData } from './legalData';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { LegalMatterModal } from './LegalMatterModal';
import { NotaryDeedModal } from '../../modals/NotaryDeedModal';
import { LegalTrustView } from './LegalTrustView';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface LegalMattersViewProps {
  initialTab?: 'matters' | 'escrow';
}

export const LegalMattersView: React.FC<LegalMattersViewProps> = ({ initialTab }) => {
  const {
    language,
    activeLegalRole,
    currentBranch,
    businessConfig,
    branches,
    isSyncing,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      activeLegalRole: s.activeLegalRole,
      currentBranch: selectCurrentBranchFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const canViewEscrowTab = useCanAccessScreen('finance');
  const taxContext = useTaxRegimeContext();
  const configuredTvaRate = taxContext.defaultTvaRate;
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isNotary =
    activeLegalRole === 'notaire_titulaire' ||
    (activeLegalRole === 'avocat_associe' &&
      businessConfig?.categorySettings?.legalPracticeMode === 'Notaire');
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canDeleteMatter =
    !isReadOnlyAuditor &&
    !['avocat_collaborateur', 'clerc_notaire', 'premier_clerc', 'secretaire_caisse'].includes(
      String(activeLegalRole || '')
    );

  const [workspaceTab, setWorkspaceTab] = useState<'matters' | 'escrow'>(
    initialTab === 'escrow' && canViewEscrowTab ? 'escrow' : 'matters'
  );
  useEffect(() => {
    if (initialTab === 'escrow' && canViewEscrowTab) {
      setWorkspaceTab('escrow');
    } else if (initialTab === 'matters') {
      setWorkspaceTab('matters');
    }
  }, [initialTab, canViewEscrowTab]);
  useEffect(() => {
    if (!canViewEscrowTab && workspaceTab === 'escrow') {
      setWorkspaceTab('matters');
    }
  }, [canViewEscrowTab, workspaceTab]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const settledWorkspaceTab = workspaceTransition.settledTab;

  const {
    entities,
    matters,
    notaryDeeds,
    addMatter,
    updateMatter,
    deleteMatter,
    addNotaryDeed,
  } = useLegalData();

  const roleScopedMatters = useMemo(
    () => filterMattersByRole(matters, activeLegalRole as LegalCabinetRoleKey),
    [matters, activeLegalRole]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [kpiStatusFilter, setKpiStatusFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['mat_01', 'deed_01']));
  const [sortBy, setSortBy] = useState<string>('matterNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isMatterModalOpen, setIsMatterModalOpen] = useState(false);
  const [matterToEdit, setMatterToEdit] = useState<LegalMatter | null>(null);
  const [isNotaryModalOpen, setIsNotaryModalOpen] = useState(false);

  const [selectedMatter, setSelectedMatter] = useState<LegalMatter | null>(null);
  const [selectedDeed, setSelectedDeed] = useState<NotaryDeed | null>(null);
  const [deedToPrint, setDeedToPrint] = useState<NotaryDeed | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('fiche');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeMatter = useMemo(() => {
    if (!selectedMatter) return null;
    return roleScopedMatters.find((m) => m.id === selectedMatter.id) || null;
  }, [selectedMatter, roleScopedMatters]);

  const activeDeed = useMemo(() => {
    if (!selectedDeed) return null;
    return notaryDeeds.find((d) => d.id === selectedDeed.id) || selectedDeed;
  }, [selectedDeed, notaryDeeds]);

  const activeDataset = isNotary ? notaryDeeds : roleScopedMatters;

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    activeDataset.forEach((item) => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [activeDataset, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: activeDataset.length },
    ];
    const seen = new Set<string>();
    branches.forEach((b) => {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        opts.push({ value: b.id, label: b.name, count: branchCounts.get(b.id) || 0 });
      }
    });
    if (seen.size === 0 && currentBranch) {
      opts.push({
        value: currentBranch.id,
        label: currentBranch.name,
        count: branchCounts.get(currentBranch.id) || activeDataset.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, activeDataset.length, isAr, isEn]);

  const filteredDeeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = notaryDeeds.filter((d) => {
      if (filterCategory !== 'All' && d.actType !== filterCategory) return false;
      if (kpiStatusFilter === 'Published' && d.status !== 'publie_conservation') return false;
      if (kpiStatusFilter === 'Pending' && d.status === 'publie_conservation') return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(d, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (q) {
        const matches =
          d.repertoireNumber.toLowerCase().includes(q) ||
          d.title.toLowerCase().includes(q) ||
          d.parties.vendorName.toLowerCase().includes(q) ||
          d.parties.purchaserName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'tarifs') {
        cmp = a.transactionValueDzd - b.transactionValueDzd;
      } else {
        cmp = a.repertoireNumber.localeCompare(b.repertoireNumber);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    notaryDeeds,
    filterCategory,
    kpiStatusFilter,
    branchFilter,
    searchQuery,
    sortBy,
    sortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const filteredMatters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = roleScopedMatters.filter((m) => {
      if (filterCategory !== 'All' && m.category !== filterCategory) return false;
      if (kpiStatusFilter === 'Active' && m.status !== 'Active') return false;
      if (kpiStatusFilter === 'PendingHearing' && m.status !== 'PendingHearing') return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (q) {
        const matches =
          m.matterNumber.toLowerCase().includes(q) ||
          m.title.toLowerCase().includes(q) ||
          m.clientName.toLowerCase().includes(q) ||
          (m.courtJurisdiction || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'retainer') {
        cmp = a.retainerAmountDzd - b.retainerAmountDzd;
      } else {
        cmp = a.matterNumber.localeCompare(b.matterNumber);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    roleScopedMatters,
    filterCategory,
    kpiStatusFilter,
    branchFilter,
    searchQuery,
    sortBy,
    sortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const togglePin = useCallback((item: { id: string }) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const notaryColumns: ColumnDefinition<NotaryDeed>[] = useMemo(
    () => [
      {
        key: 'repertoireNumber',
        header: isAr ? 'رقم الفهرس الرسمي' : 'N° au Répertoire & Intitulé',
        width: '3.2*',
        sortable: true,
        renderCell: (d) => (
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0"
            >
              <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="t-small font-semibold text-[var(--ink)] truncate">
                  {isAr && d.titleAr ? d.titleAr : d.title}
                </span>
                {pinnedIds.has(d.id) && (
                  <span className="t-small text-amber-500 font-semibold shrink-0">★ VIP</span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                <span className="font-semibold text-[var(--brand-text)]">{d.repertoireNumber}</span>
                <span>·</span>
                <span>{d.actType.replace('_', ' ').toUpperCase()}</span>
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'parties',
        header: isAr ? 'الأطراف الموقعة (NIN)' : 'Parties Contractantes (NIN)',
        width: '2.5*',
        renderCell: (d) => (
          <div className="t-cap min-w-0">
            <div className="font-medium text-[var(--ink)] truncate">
              {d.parties.vendorName} {'➔'} {d.parties.purchaserName}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5 truncate">
              NIN: {d.parties.purchaserNin}
            </div>
          </div>
        ),
      },
      {
        key: 'tarifs',
        header: isAr ? 'المعاملة والتعريفة (08-243)' : 'Valeur & Honoraires',
        width: '2*',
        sortable: true,
        renderCell: (d) => (
          <div className="t-cap">
            <div className="font-semibold tabular-nums text-[var(--ink)]">
              {formatMoney(d.transactionValueDzd, businessCurrency)}
            </div>
            <div className="t-cap tabular-nums text-[var(--brand-text)] mt-0.5">
              HT: {formatMoney(d.financials.honorairesHtDzd, businessCurrency)}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche',
        width: '1.6*',
        sortable: true,
        renderCell: (d) => {
          const br = resolveRecordBranch(d, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{br.name}</span>
            </span>
          );
        },
      },
      {
        key: 'status',
        header: isAr ? 'الشهر العقاري' : 'Conservation',
        width: '1.8*',
        renderCell: (d) => {
          const isPublished = d.status === 'publie_conservation';
          return (
            <span
              className={`t-small font-semibold px-2 py-1 rounded-full ${
                isPublished
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
              }`}
            >
              {isPublished
                ? `Publié (${d.conservationVolume || 'Vol.'})`
                : isAr
                ? 'في انتظار النشر'
                : 'En attente'}
            </span>
          );
        },
      },
    ],
    [language, isAr, isEn, pinnedIds, branchesById, currentBranch]
  );

  const matterColumns: ColumnDefinition<LegalMatter>[] = useMemo(
    () => [
      {
        key: 'matterNumber',
        header: isAr ? 'رقم القضية / الموضوع' : 'Dossier & Objet du Litige',
        width: '3*',
        sortable: true,
        renderCell: (m) => (
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0"
            >
              <Gavel size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="t-small font-semibold text-[var(--ink)] truncate">
                  {isAr && m.titleAr ? m.titleAr : m.title}
                </span>
                {pinnedIds.has(m.id) && (
                  <span className="t-small text-amber-500 font-semibold shrink-0">★ VIP</span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5 t-cap text-[var(--muted)] tabular-nums">
                <span className="font-semibold text-[var(--brand-text)]">{m.matterNumber}</span>
                <span>·</span>
                <span>{m.category}</span>
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'court',
        header: isAr ? 'المحكمة والغرفة' : 'Juridiction & Chambre',
        width: '2.2*',
        renderCell: (m) => (
          <div className="t-cap min-w-0">
            <div className="font-semibold text-[var(--ink)] truncate">
              {m.courtJurisdiction}
            </div>
            {m.nextHearingDate && (
              <div className="t-cap text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 flex items-center gap-1">
                <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {isAr ? 'جلسة: ' : 'Audience : '}
                  {m.nextHearingDate}
                </span>
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'client',
        header: isAr ? 'الموكل والطرف الخصم' : 'Client & Partie Adverse',
        width: '2.2*',
        renderCell: (m) => (
          <div className="t-cap min-w-0">
            <div className="font-medium text-[var(--ink)] truncate">
              {isAr && m.clientNameAr ? m.clientNameAr : m.clientName}
            </div>
            <div className="t-cap text-[var(--muted)] truncate mt-0.5">
              c/ {m.adversePartyName || 'N/A'}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche',
        width: '1.6*',
        sortable: true,
        renderCell: (m) => {
          const br = resolveRecordBranch(m, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{br.name}</span>
            </span>
          );
        },
      },
      {
        key: 'retainer',
        header: isAr ? `الأتعاب والوديعة (${businessCurrency})` : 'Honoraires & CARPA',
        width: '1.8*',
        sortable: true,
        renderCell: (m) => (
          <div className="t-cap tabular-nums">
            <div className="font-semibold text-[var(--ink)]">
              {formatMoney(m.retainerAmountDzd, businessCurrency)}
            </div>
            <div className="t-cap text-[var(--brand-text)] mt-0.5">
              CARPA: {formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}
            </div>
          </div>
        ),
      },
    ],
    [language, isAr, isEn, pinnedIds, branchesById, currentBranch]
  );

  const getDeedRowMeta = useCallback(
    (d: NotaryDeed): KineticRowMeta => {
      const isPublished = d.status === 'publie_conservation';
      const branchInfo = resolveRecordBranch(d, branchesById, currentBranch, language);
      return {
        avatarText: d.repertoireNumber.slice(-2).toUpperCase(),
        subline: `${d.parties.vendorName} ➔ ${d.parties.purchaserName}`,
        categoryLabel: d.actType.replace('_', ' ').toUpperCase(),
        statusVariant: isPublished ? 'active' : 'warning',
        statusLabel: isPublished
          ? `Publié (${d.conservationVolume || 'Vol.'})`
          : isAr
          ? 'في انتظار النشر'
          : isEn
          ? 'Pending'
          : 'En attente',
        metricPrimary: formatMoney(d.transactionValueDzd, businessCurrency),
        metricSecondary: `HT: ${formatMoney(d.financials.honorairesHtDzd, businessCurrency)}`,
        detailCol1: {
          heading: isAr ? 'الأطراف الموقعة' : isEn ? 'Parties' : 'Parties Contractantes',
          primaryText: `${d.parties.vendorName} ➔ ${d.parties.purchaserName}`,
          secondaryText: `NIN: ${d.parties.purchaserNin}`,
        },
        detailCol2: {
          heading: isAr ? 'القيمة والتعريفة' : isEn ? 'Value & Fees' : 'Valeur & Honoraires',
          primaryText: formatMoney(d.transactionValueDzd, businessCurrency),
          secondaryText: `HT: ${formatMoney(d.financials.honorairesHtDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'الفهرس والفرع' : isEn ? 'Repertoire & Branch' : 'Répertoire & Branche',
          primaryText: d.repertoireNumber,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, isAr, isEn, language]
  );

  const getDeedFanActions = useCallback(
    (d: NotaryDeed): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة العقد' : 'Consulter Acte',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedMatter(null);
          setSelectedDeed(d);
          setActiveTab('decompte');
        },
      },
      {
        id: 'print_grosse',
        label: isAr ? 'طباعة النسخة الرسمية' : 'Imprimer Grosse',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setDeedToPrint(d),
      },
    ],
    [isAr]
  );

  const getDeedDetailActions = useCallback(
    (d: NotaryDeed): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'التفاصيل والتعريفة' : 'Décompte 08-243',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedMatter(null);
          setSelectedDeed(d);
          setActiveTab('decompte');
        },
      },
      {
        id: 'parties',
        label: isAr ? 'الأطراف' : 'Parties',
        icon: <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedMatter(null);
          setSelectedDeed(d);
          setActiveTab('parties');
        },
      },
      {
        id: 'print_grosse',
        label: isAr ? 'طباعة النسخة الرسمية' : 'Imprimer Grosse',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setDeedToPrint(d),
      },
    ],
    [isAr]
  );

  const getMatterRowMeta = useCallback(
    (m: LegalMatter): KineticRowMeta => {
      const isActive = m.status === 'Active';
      const branchInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
      return {
        avatarText: (m.clientName || 'LG').slice(0, 2).toUpperCase(),
        subline: `${m.matterNumber} · ${m.clientName}`,
        categoryLabel: m.category,
        statusVariant: isActive ? 'active' : m.status === 'PendingHearing' ? 'warning' : 'neutral',
        statusLabel:
          m.status === 'Active'
            ? isAr
              ? 'جارية'
              : isEn
              ? 'Active'
              : 'Actif'
            : m.status === 'PendingHearing'
            ? isAr
              ? 'جلسة قادمة'
              : isEn
              ? 'Hearing'
              : 'Audience'
            : m.status,
        metricPrimary: formatMoney(m.retainerAmountDzd, businessCurrency),
        metricSecondary: `CARPA: ${formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}`,
        detailCol1: {
          heading: isAr ? 'الموكل والخصم' : isEn ? 'Client & Adverse' : 'Client & Partie Adverse',
          primaryText: isAr && m.clientNameAr ? m.clientNameAr : m.clientName,
          secondaryText: `c/ ${m.adversePartyName || 'N/A'}`,
        },
        detailCol2: {
          heading: isAr ? 'المحكمة والجلسة' : isEn ? 'Court & Hearing' : 'Juridiction & Audience',
          primaryText: m.courtJurisdiction || '—',
          secondaryText: m.nextHearingDate
            ? `${isAr ? 'جلسة:' : isEn ? 'Hearing:' : 'Audience :'} ${m.nextHearingDate}`
            : m.category,
        },
        detailCol3: {
          heading: isAr ? 'الأتعاب والفرع' : isEn ? 'Fees & Branch' : 'Honoraires & Branche',
          primaryText: formatMoney(m.retainerAmountDzd, businessCurrency),
          secondaryText: `CARPA ${formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)} · ${branchInfo.name}`,
        },
      };
    },
    [branchesById, currentBranch, isAr, isEn, language]
  );

  const getMatterFanActions = useCallback(
    (m: LegalMatter): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح الملف' : 'Ouvrir Dossier',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedDeed(null);
          setSelectedMatter(m);
          setActiveTab('fiche');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setMatterToEdit(m);
                setIsMatterModalOpen(true);
              },
            },
            ...(canDeleteMatter
              ? [
                  {
                    id: 'del',
                    label: isAr ? 'حذف' : 'Supprimer',
                    icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () => {
                      deleteMatter(m.id);
                      if (activeMatter?.id === m.id) setSelectedMatter(null);
                    },
                  },
                ]
              : []),
          ]
        : []),
    ],
    [isAr, isReadOnlyAuditor, canDeleteMatter, deleteMatter, activeMatter]
  );

  const getMatterDetailActions = useCallback(
    (m: LegalMatter): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'ملف القضية' : 'Ouvrir Fiche',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedDeed(null);
          setSelectedMatter(m);
          setActiveTab('fiche');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: isAr ? 'تعديل' : 'Modifier',
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                setMatterToEdit(m);
                setIsMatterModalOpen(true);
              },
            },
          ]
        : []),
      {
        id: 'carpa',
        label: 'CARPA',
        icon: <Scale size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedDeed(null);
          setSelectedMatter(m);
          setActiveTab('carpa');
        },
      },
      ...(canDeleteMatter
        ? [
            {
              id: 'delete',
              label: isAr ? 'حذف' : 'Supprimer',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                deleteMatter(m.id);
                if (activeMatter?.id === m.id) setSelectedMatter(null);
              },
            },
          ]
        : []),
    ],
    [isAr, isReadOnlyAuditor, canDeleteMatter, deleteMatter, activeMatter]
  );

  const handleExportCsv = useCallback(() => {
    if (isNotary) {
      downloadCsvSafe(
        'atrium-notary-deeds.csv',
        [
          'Répertoire',
          'Type Acte',
          'Intitulé',
          'Vendeur',
          'Acquéreur',
          `Valeur (${businessCurrency})`,
          'Honoraires HT',
          'Statut',
          'Branche',
        ],
        filteredDeeds.map((d) => [
          d.repertoireNumber,
          d.actType,
          d.title,
          d.parties.vendorName,
          d.parties.purchaserName,
          d.transactionValueDzd,
          d.financials.honorairesHtDzd,
          d.status,
          resolveRecordBranch(d, branchesById, currentBranch, language).name,
        ])
      );
    } else {
      downloadCsvSafe(
        'atrium-legal-matters.csv',
        [
          'N° Dossier',
          'Catégorie',
          'Intitulé',
          'Client',
          'Partie Adverse',
          'Juridiction',
          'Prochaine Audience',
          `Honoraires (${businessCurrency})`,
          `CARPA (${businessCurrency})`,
          'Statut',
          'Branche',
        ],
        filteredMatters.map((m) => [
          m.matterNumber,
          m.category,
          m.title,
          m.clientName,
          m.adversePartyName || '',
          m.courtJurisdiction || '',
          m.nextHearingDate || '',
          m.retainerAmountDzd,
          m.trustEscrowBalanceDzd || 0,
          m.status,
          resolveRecordBranch(m, branchesById, currentBranch, language).name,
        ])
      );
    }
    showToast(isAr ? 'تم تصدير السجل بنجاح' : 'Export CSV généré avec succès', 'success');
  }, [isNotary, filteredDeeds, filteredMatters, branchesById, currentBranch, language, isAr]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    if (isNotary) {
      return [
        {
          id: 'actType',
          label: isAr ? 'نوع العقد الرسمي' : "Type d'Acte Authentique",
          value: filterCategory,
          onChange: setFilterCategory,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'كل العقود' : 'Tous les Actes', count: notaryDeeds.length },
            {
              value: 'vente_immobiliere',
              label: isAr ? 'بيع عقاري' : 'Ventes Immobilières',
              count: notaryDeeds.filter((d) => d.actType === 'vente_immobiliere').length,
            },
            {
              value: 'bail_commercial',
              label: isAr ? 'إيجار تجاري' : 'Baux Commerciaux',
              count: notaryDeeds.filter((d) => d.actType === 'bail_commercial').length,
            },
            {
              value: 'fredha',
              label: isAr ? 'فرائض شرعية' : 'Actes de Frédha',
              count: notaryDeeds.filter((d) => d.actType === 'fredha').length,
            },
            {
              value: 'statuts_societe',
              label: isAr ? 'تأسيس شركات' : 'Statuts Sociétés',
              count: notaryDeeds.filter((d) => d.actType === 'statuts_societe').length,
            },
          ],
        },
        {
          id: 'branch',
          label: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche / Étude',
          value: branchFilter,
          onChange: setBranchFilter,
          resetValue: 'All',
          kind: 'tiles',
          columns: 2,
          options: branchOptions,
        },
      ];
    }

    return [
      {
        id: 'category',
        label: isAr ? 'طبيعة النزاع' : 'Branche du Droit',
        value: filterCategory,
        onChange: setFilterCategory,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous les Dossiers', count: matters.length },
          {
            value: 'Commercial',
            label: isAr ? 'تجاري' : 'Commercial',
            count: matters.filter((m) => m.category === 'Commercial').length,
          },
          {
            value: 'Civil',
            label: isAr ? 'مدني وعقاري' : 'Civil & Immobilier',
            count: matters.filter((m) => m.category === 'Civil').length,
          },
          {
            value: 'Labor',
            label: isAr ? 'عمالي' : 'Droit Social',
            count: matters.filter((m) => m.category === 'Labor').length,
          },
          {
            value: 'Penal',
            label: isAr ? 'جزائي' : 'Pénal',
            count: matters.filter((m) => m.category === 'Penal').length,
          },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche / Cabinet',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];
  }, [isNotary, isAr, isEn, filterCategory, branchFilter, notaryDeeds, matters, branchOptions]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterCategory !== 'All') {
      chips.push({
        key: 'category',
        label: filterCategory,
        onRemove: () => setFilterCategory('All'),
      });
    }
    if (kpiStatusFilter !== 'All') {
      chips.push({
        key: 'kpiStatus',
        label: kpiStatusFilter,
        onRemove: () => setKpiStatusFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      const label = branchOptions.find((o) => o.value === branchFilter)?.label || branchFilter;
      chips.push({
        key: 'branch',
        label,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [filterCategory, kpiStatusFilter, branchFilter, branchOptions]);

  const activeAdvancedCount =
    (filterCategory !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterCategory('All');
    setKpiStatusFilter('All');
    setBranchFilter('All');
  }, []);

  const hasAnyFilters =
    Boolean(searchQuery.trim()) || activeChips.length > 0;

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: matters.length > 0 || notaryDeeds.length > 0,
  });

  if (
    workspaceTab === 'matters' &&
    showSkeleton &&
    ((matters.length === 0 && notaryDeeds.length === 0) || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
        ]}
        viewMode={viewMode === 'grid' ? 'grid' : 'list'}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const publishedDeedsCount = notaryDeeds.filter((d) => d.status === 'publie_conservation').length;
  const pendingDeedsCount = notaryDeeds.length - publishedDeedsCount;
  const totalNotaryHonoraires = notaryDeeds.reduce(
    (acc, d) => acc + (d.financials?.honorairesHtDzd || 0),
    0
  );

  const activeMattersCount = roleScopedMatters.filter((m) => m.status === 'Active').length;
  const pendingHearingCount = roleScopedMatters.filter((m) => m.status === 'PendingHearing').length;
  const totalCarpaTrust = roleScopedMatters.reduce((acc, m) => acc + (m.trustEscrowBalanceDzd || 0), 0);

  const headerTitle = resolveScreenTitle('legal_accounting', 'members', language, {
    role: activeLegalRole,
    legalPracticeMode:
      typeof businessConfig?.categorySettings?.legalPracticeMode === 'string'
        ? businessConfig.categorySettings.legalPracticeMode
        : undefined,
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={isNotary ? <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" /> : <Scale size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={headerTitle}
        primaryAction={
          workspaceTab === 'matters' && !isReadOnlyAuditor
            ? {
                label: isNotary
                  ? isAr
                    ? 'عقد رسمي في الفهرس'
                    : 'Nouvel Acte au Répertoire'
                  : isAr
                  ? 'فتح ملف قضية'
                  : 'Nouveau Dossier',
                onClick: () => {
                  if (isNotary) {
                    setIsNotaryModalOpen(true);
                  } else {
                    setMatterToEdit(null);
                    setIsMatterModalOpen(true);
                  }
                },
                dataAction: 'legal-matter',
              }
            : undefined
        }
      />

      {canViewEscrowTab && (
        <BeadTabs
          value={workspaceTab}
          onValueChange={(val) => setWorkspaceTab(val as 'matters' | 'escrow')}
          onTransitionSettle={workspaceTransition.notifySettled}
          aria-label={isAr ? 'أقسام الملفات والأمانات' : isEn ? 'Matters & Escrow' : 'Dossiers & Caisse CARPA'}
          options={[
            {
              value: 'matters',
              label: isNotary
                ? isAr
                  ? 'الفهرس والعقود'
                  : 'Actes & Répertoire'
                : isAr
                ? 'القضايا والملفات'
                : 'Dossiers & Contentieux',
              count: isNotary ? notaryDeeds.length : roleScopedMatters.length,
            },
            {
              value: 'escrow',
              label: isAr ? 'حساب الأمانات والأتعاب' : isEn ? 'Trust & Fees' : 'CARPA, Séquestre & Honoraires',
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledWorkspaceTab === 'escrow' && canViewEscrowTab ? (
          <LegalTrustView embedded />
        ) : (
          <div className="space-y-6">

      {isNotary ? (
        <ScreenKpiBanner
          heading={isAr ? 'مؤشرات الفهرس التوثيقي' : 'Indicateurs du Répertoire Notarial'}
          language={language}
          primaryCard={{
            label: isAr ? 'عقود مشهرة بالمحافظة' : 'Actes Publiés Conservation',
            badgeText: isAr ? 'مشهر رسمياً' : 'Publiés CF',
            count: publishedDeedsCount,
            isActive: kpiStatusFilter === 'Published',
            onToggle: () =>
              setKpiStatusFilter((prev) => (prev === 'Published' ? 'All' : 'Published')),
            tone: 'emerald',
          }}
          secondaryCard={{
            label: isAr ? 'بانتظار الإشهار والتسجيل' : 'En Attente Publication',
            badgeText: isAr ? 'قيد الإجراء' : 'en cours',
            count: pendingDeedsCount,
            isActive: kpiStatusFilter === 'Pending',
            onToggle: () => setKpiStatusFilter((prev) => (prev === 'Pending' ? 'All' : 'Pending')),
            tone: 'terracotta',
          }}
          darkCard={{
            label: isAr ? 'أتعاب التوثيق (مرسوم 08-243)' : 'Honoraires Décret 08-243',
            badgeCount: notaryDeeds.length,
            badgePrefix: '',
            badgeSuffix: isAr ? 'عقد' : 'actes',
            valueCount: totalNotaryHonoraires,
            valuePrefix: '',
            formatValue: (v) => formatMoney(v, businessCurrency),
            caption: isAr ? 'إجمالي التعريفة الصافية (HT)' : 'Total honoraires HT répertoriés',
          }}
        />
      ) : (
        <ScreenKpiBanner
          heading={isAr ? 'مؤشرات ملفات المكتب' : 'Portefeuille Contentieux & CARPA'}
          language={language}
          primaryCard={{
            label: isAr ? 'قضايا جارية' : 'Dossiers Actifs',
            badgeText: isAr ? 'قيد المتابعة' : 'En cours',
            count: activeMattersCount,
            isActive: kpiStatusFilter === 'Active',
            onToggle: () => setKpiStatusFilter((prev) => (prev === 'Active' ? 'All' : 'Active')),
            tone: 'emerald',
          }}
          secondaryCard={{
            label: isAr ? 'قضايا في انتظار الجلسة' : "En Attente d'Audience",
            badgeText: isAr ? 'مبرمجة' : 'fixées',
            count: pendingHearingCount,
            isActive: kpiStatusFilter === 'PendingHearing',
            onToggle: () =>
              setKpiStatusFilter((prev) => (prev === 'PendingHearing' ? 'All' : 'PendingHearing')),
            tone: 'terracotta',
          }}
          darkCard={{
            label: isAr ? 'رصيد حساب الحراسة CARPA' : 'Fonds Séquestres CARPA',
            badgeCount: roleScopedMatters.length,
            badgePrefix: '',
            badgeSuffix: isAr ? 'ملفات' : 'dossiers',
            valueCount: totalCarpaTrust,
            valuePrefix: '',
            formatValue: (v) => formatMoney(v, businessCurrency),
            caption: isAr ? 'ودائع الموكلين المضمونة' : 'Fonds mandants sous séquestre',
          }}
        />
      )}

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isNotary
              ? isAr
                ? 'سجل العقود الرسمية'
                : 'Répertoire des Actes'
              : isAr
              ? 'سجل القضايا الجارية'
              : 'Registre des Dossiers'
          }
          liveRegionText={`${isNotary ? filteredDeeds.length : filteredMatters.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isNotary
              ? isAr
                ? 'بحث في الفهرس، الأطراف، أو رقم العقد...'
                : 'Rechercher au répertoire, partie, référence...'
              : isAr
              ? 'بحث في القضايا، الموكلين، أو المحكمة...'
              : 'Rechercher une affaire, client, juridiction...'
          }
          statusOptions={
            isNotary
              ? [
                  { value: 'All', label: isAr ? 'الكل' : 'Tous' },
                  { value: 'vente_immobiliere', label: isAr ? 'عقار' : 'Ventes' },
                  { value: 'bail_commercial', label: isAr ? 'إيجار' : 'Baux' },
                  { value: 'fredha', label: isAr ? 'فرائض' : 'Frédha' },
                ]
              : [
                  { value: 'All', label: isAr ? 'الكل' : 'Tous' },
                  { value: 'Commercial', label: isAr ? 'تجاري' : 'Commercial' },
                  { value: 'Civil', label: isAr ? 'مدني' : 'Civil' },
                  { value: 'Labor', label: isAr ? 'عمالي' : 'Social' },
                ]
          }
          statusValue={filterCategory}
          onStatusChange={setFilterCategory}
          hasActiveAdvancedFilters={activeAdvancedCount > 0}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : viewTransition.activeTab === 'calendar'
                  ? 'timeline'
                  : 'collection_table'
              }
            />
          }
        >
        {isNotary ? (
          <UniversalDataCollection<NotaryDeed>
            hideToolbar
            items={filteredDeeds}
            keyExtractor={(d) => d.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={notaryColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            isPinned={(d) => pinnedIds.has(d.id)}
            onTogglePin={togglePin}
            openItemId={activeDeed?.id ?? null}
            onItemClick={(d, el) => {
              setSelectedMatter(null);
              setSelectedDeed(d);
              setDrawerOpenerEl(el || null);
              setActiveTab('decompte');
            }}
            onViewDetails={(d, el) => {
              setSelectedMatter(null);
              setSelectedDeed(d);
              setDrawerOpenerEl(el || null);
              setActiveTab('decompte');
            }}
            getRowMeta={getDeedRowMeta}
            getFanActions={getDeedFanActions}
            getDetailActions={getDeedDetailActions}
            customActions={(d) => [
              {
                id: 'print_grosse',
                label: isAr ? 'طباعة النسخة الرسمية' : 'Imprimer Grosse',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setDeedToPrint(d),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد عقود مطابقة' : 'Aucun acte répertorié'}
            emptyDescription={
              isAr
                ? 'أضف عقداً رسمياً جديداً أو أعد ضبط المرشحات.'
                : 'Inscrivez un nouvel acte au répertoire ou réinitialisez les filtres.'
            }
            primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'عقد رسمي جديد' : 'Nouvel Acte'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsNotaryModalOpen(true)}
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
        ) : (
          <UniversalDataCollection<LegalMatter>
            hideToolbar
            items={filteredMatters}
            keyExtractor={(m) => m.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={matterColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            onBulkDelete={
              !canDeleteMatter
                ? undefined
                : (ids) => {
                    const count = ids.size;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'legal_accounting',
                        affectedCount: count,
                        summary: pickLocalizedText(language, {
                          fr: `${count} dossiers supprimés`,
                          en: `${count} legal matters deleted`,
                          ar: `تم حذف ${count} ملفات قضايا`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Dossiers & Actes',
                          en: 'Matters & Deeds',
                          ar: 'ملفات القضايا',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteMatter(id));
                      }
                    );
                    setSelectedIds(new Set());
                  }
            }
            isPinned={(m) => pinnedIds.has(m.id)}
            onTogglePin={togglePin}
            openItemId={activeMatter?.id ?? null}
            onItemClick={(m, el) => {
              setSelectedDeed(null);
              setSelectedMatter(m);
              setDrawerOpenerEl(el || null);
              setActiveTab('fiche');
            }}
            onViewDetails={(m, el) => {
              setSelectedDeed(null);
              setSelectedMatter(m);
              setDrawerOpenerEl(el || null);
              setActiveTab('fiche');
            }}
            getRowMeta={getMatterRowMeta}
            getFanActions={getMatterFanActions}
            getDetailActions={getMatterDetailActions}
            onEdit={
              isReadOnlyAuditor
                ? undefined
                : (m) => {
                    setMatterToEdit(m);
                    setIsMatterModalOpen(true);
                  }
            }
            onDelete={
              !canDeleteMatter
                ? undefined
                : (m) => {
                    deleteMatter(m.id);
                    if (activeMatter?.id === m.id) setSelectedMatter(null);
                  }
            }
            emptyTitle={isAr ? 'لا توجد قضايا مطابقة' : 'Aucun dossier juridique'}
            emptyDescription={
              isAr
                ? 'افتح ملف قضية جديدة أو أعد ضبط معايير البحث.'
                : 'Ouvrez un nouveau dossier ou modifiez les filtres.'
            }
            primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'فتح ملف قضية' : 'Nouveau Dossier'}
            onAddFirstItem={
              isReadOnlyAuditor
                ? undefined
                : () => {
                    setMatterToEdit(null);
                    setIsMatterModalOpen(true);
                  }
            }
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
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
        displayCount={isNotary ? filteredDeeds.length : filteredMatters.length}
        entityPluralLabel={
          isNotary
            ? isAr
              ? 'عقد'
              : 'actes'
            : isAr
            ? 'قضية'
            : 'dossiers'
        }
        hasActiveFilters={hasAnyFilters}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      {isNotary ? (
        <KineticSlideOverInspector<NotaryDeed>
          isOpen={Boolean(activeDeed)}
          item={activeDeed}
          allItems={filteredDeeds}
          keyExtractor={(d) => d.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={
            activeDeed ? (isAr && activeDeed.titleAr ? activeDeed.titleAr : activeDeed.title) : ''
          }
          subtitle={activeDeed?.repertoireNumber}
          categoryLabel={activeDeed ? activeDeed.actType.replace('_', ' ').toUpperCase() : 'Acte'}
          avatarText={activeDeed ? activeDeed.repertoireNumber.slice(-2).toUpperCase() : 'AC'}
          branchName={
            activeDeed
              ? resolveRecordBranch(activeDeed, branchesById, currentBranch, language).name
              : ''
          }
          statusLabel={
            activeDeed?.status === 'publie_conservation'
              ? 'Publié Conservation'
              : 'En attente publication'
          }
          statusClassName={
            activeDeed?.status === 'publie_conservation'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
          }
          tabs={[
            { id: 'decompte', label: isAr ? 'التعريفة 08-243' : 'Décompte 08-243' },
            { id: 'parties', label: isAr ? 'الأطراف' : 'Parties' },
            { id: 'cadastre', label: isAr ? 'الشهر العقاري' : 'Cadastre' },
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onSelectItem={(d) => setSelectedDeed(d)}
          onClose={() => setSelectedDeed(null)}
          renderBody={(d, tab) => {
            if (tab === 'parties') {
              return (
                <>
                  <InspectorSection index={0} title={isAr ? 'البائع / المتنازل' : 'Vendeur / Cédant'}>
                    <InspectorCard>
                      <InspectorKeyValue label={isAr ? 'الاسم' : 'Identité'} value={d.parties.vendorName} mono={false} />
                      <InspectorKeyValue label="NIN" value={d.parties.vendorNin} copyText={d.parties.vendorNin} onCopied={() => showToast('NIN copié', 'info')} isLast />
                    </InspectorCard>
                  </InspectorSection>
                  <InspectorSection index={1} title={isAr ? 'المشتري / المستفيد' : 'Acquéreur / Bénéficiaire'}>
                    <InspectorCard>
                      <InspectorKeyValue label={isAr ? 'الاسم' : 'Identité'} value={d.parties.purchaserName} mono={false} />
                      <InspectorKeyValue label="NIN" value={d.parties.purchaserNin} copyText={d.parties.purchaserNin} onCopied={() => showToast('NIN copié', 'info')} isLast />
                    </InspectorCard>
                  </InspectorSection>
                </>
              );
            }
            if (tab === 'cadastre') {
              return (
                <InspectorSection index={0} title={isAr ? 'الشهر العقاري والمسح' : 'Publicité Foncière & Cadastre'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label="Volume Conservation"
                      value={d.conservationVolume || 'En instance'}
                      tone={d.conservationVolume ? 'ok' : 'warn'}
                    />
                    <InspectorKeyValue
                      label="Numéro"
                      value={d.conservationNumber || '—'}
                      isLast={!d.cadastralReference}
                    />
                    {d.cadastralReference && (
                      <InspectorKeyValue
                        label="Commune / Section"
                        value={`${d.cadastralReference.commune} · Sec ${d.cadastralReference.section}`}
                        mono={false}
                        isLast
                      />
                    )}
                  </InspectorCard>
                </InspectorSection>
              );
            }
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(d.financials.totalProvisionClientDzd, businessCurrency)}
                    tone="accent"
                    caption={isAr ? 'إجمالي الوديعة المطلوبة' : 'Total Provision Due (Décret 08-243)'}
                  />
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'تفصيل التعريفة 08-243' : 'Décompte Légal 08-243'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'مبلغ المعاملة' : 'Valeur Transaction'}
                      value={formatMoney(d.transactionValueDzd, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'أتعاب التوثيق الخام' : 'Honoraires Notaire HT'}
                      value={formatMoney(d.financials.honorairesHtDzd, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? `الرسم ${d.financials.tvaAmountDzd === 0 ? 0 : configuredTvaRate}% TVA` : `TVA (${d.financials.tvaAmountDzd === 0 ? 0 : configuredTvaRate}%)`}
                      value={`+${formatMoney(d.financials.tvaAmountDzd, businessCurrency)}`}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'حقوق التسجيل والشهر' : 'Enregistrement & Publicité'}
                      value={`+${formatMoney(
                        d.financials.droitsEnregistrementDzd + d.financials.droitsPubliciteDzd,
                        businessCurrency
                      )}`}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة النسخة الرسمية' : 'Imprimer Grosse Authentique'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => setDeedToPrint(d)}
                  />
                </InspectorSection>
              </>
            );
          }}
        />
      ) : (
        <KineticSlideOverInspector<LegalMatter>
          isOpen={Boolean(activeMatter)}
          item={activeMatter}
          allItems={filteredMatters}
          keyExtractor={(m) => m.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={
            activeMatter
              ? isAr && activeMatter.titleAr
                ? activeMatter.titleAr
                : activeMatter.title
              : ''
          }
          subtitle={`${activeMatter?.matterNumber || ''} · ${activeMatter?.courtJurisdiction || ''}`}
          categoryLabel={activeMatter?.category || 'Contentieux'}
          avatarText={activeMatter ? activeMatter.clientName.slice(0, 2).toUpperCase() : 'LG'}
          branchName={
            activeMatter
              ? resolveRecordBranch(activeMatter, branchesById, currentBranch, language).name
              : ''
          }
          statusLabel={
            activeMatter?.status === 'Active'
              ? isAr
                ? 'جارية'
                : 'Actif'
              : activeMatter?.status === 'PendingHearing'
              ? isAr
                ? 'جلسة قادمة'
                : 'Audience'
              : activeMatter?.status
          }
          statusClassName={
            activeMatter?.status === 'Active'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : activeMatter?.status === 'PendingHearing'
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
          }
          tabs={[
            { id: 'fiche', label: isAr ? 'الملف' : 'Dossier' },
            { id: 'parties', label: isAr ? 'الأطراف' : 'Parties' },
            { id: 'carpa', label: 'CARPA' },
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onSelectItem={(m) => setSelectedMatter(m)}
          onClose={() => setSelectedMatter(null)}
          onDelete={
            !canDeleteMatter
              ? undefined
              : (m) => {
                  deleteMatter(m.id);
                }
          }
          holdToDelete={canDeleteMatter}
          renderBody={(m, tab) => {
            if (tab === 'parties') {
              return (
                <>
                  <InspectorSection index={0} title={isAr ? 'أطراف الدعوى' : 'Parties au Litige'}>
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'الموكل' : 'Client'}
                        value={m.clientName}
                        mono={false}
                      />
                      <InspectorKeyValue
                        label={isAr ? 'الهاتف' : 'Téléphone'}
                        value={m.clientPhone || '—'}
                        copyText={m.clientPhone || undefined}
                        onCopied={() => showToast(isAr ? 'تم النسخ' : 'Téléphone copié', 'info')}
                      />
                      <InspectorKeyValue
                        label="NIN/NIF"
                        value={m.clientNinOrNif || '—'}
                        copyText={m.clientNinOrNif || undefined}
                        onCopied={() => showToast(isAr ? 'تم النسخ' : 'NIN/NIF copié', 'info')}
                      />
                      <InspectorKeyValue
                        label={isAr ? 'الطرف الخصم' : 'Partie Adverse'}
                        value={m.adversePartyName || 'N/A'}
                        mono={false}
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>
                </>
              );
            }
            if (tab === 'carpa') {
              return (
                <>
                  <InspectorSection index={0}>
                    <InspectorBigStat
                      value={formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}
                      tone="ok"
                      caption={isAr ? 'رصيد حساب الحراسة CARPA' : 'Solde Séquestre CARPA Protégé'}
                    />
                  </InspectorSection>
                  <InspectorSection index={1} title={isAr ? 'اتفاقية الأتعاب' : 'Honoraires & CARPA'}>
                    <InspectorCard>
                      <InspectorKeyValue
                        label={isAr ? 'الأتعاب المتفق عليها' : 'Convention Retainer'}
                        value={formatMoney(m.retainerAmountDzd, businessCurrency)}
                        tone="accent"
                      />
                      <InspectorKeyValue
                        label={isAr ? 'رصيد حساب الحراسة' : 'Solde CARPA'}
                        value={formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}
                        tone="ok"
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>
                </>
              );
            }
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorQuickActions
                    actions={[
                      ...(!isReadOnlyAuditor
                        ? [
                            {
                              id: 'edit',
                              label: isAr ? 'تعديل' : 'Modifier',
                              icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => {
                                setMatterToEdit(m);
                                setIsMatterModalOpen(true);
                              },
                            },
                          ]
                        : []),
                      {
                        id: 'carpa',
                        label: 'CARPA',
                        icon: <Scale size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setActiveTab('carpa'),
                      },
                      {
                        id: 'parties',
                        label: isAr ? 'الأطراف' : 'Parties',
                        icon: <BookOpen size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setActiveTab('parties'),
                      },
                    ]}
                  />
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'معلومات القضية' : 'Informations Dossier'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'الموكل' : 'Client'}
                      value={m.clientName}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المحكمة المختصة' : 'Juridiction'}
                      value={m.courtJurisdiction || '—'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الجلسة القادمة' : 'Prochaine Audience'}
                      value={m.nextHearingDate || '—'}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الأتعاب' : 'Honoraires'}
                      value={formatMoney(m.retainerAmountDzd, businessCurrency)}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'مستوى السرية' : 'Confidentialité'}
                      value={m.confidentialityLevel || 'Internal'}
                      tone={m.confidentialityLevel === 'SecretDefense' || m.confidentialityLevel === 'Restricted' ? 'warn' : 'ok'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'فحص تضارب المصالح' : 'Conflit d’Intérêts'}
                      value={
                        m.conflictStatus === 'overridden'
                          ? `${isAr ? 'تجاوز مبرر:' : 'Dérogation :'} ${m.conflictOverrideReason || '—'}`
                          : isAr
                          ? 'خالي من التضارب'
                          : 'Aucun conflit détecté'
                      }
                      tone={m.conflictStatus === 'overridden' ? 'warn' : 'ok'}
                      mono={false}
                      isLast={!m.portalEnabled}
                    />
                    {m.portalEnabled && (() => {
                      const portalUrl = m.clientPortalToken
                        ? `https://app.atrium-dz.com/portal/legal/${encodeURIComponent(m.clientPortalToken)}`
                        : '';
                      return (
                        <InspectorKeyValue
                          label={isAr ? 'رابط بوابة الموكل' : 'Portail Client (Lecture seule)'}
                          value={portalUrl || (isAr ? 'غير مُنشأ بعد' : 'Non généré')}
                          copyText={portalUrl || undefined}
                          onCopied={portalUrl ? () => showToast(isAr ? 'تم نسخ رابط الموكل' : 'Lien portail copié', 'info') : undefined}
                          tone="accent"
                          isLast
                        />
                      );
                    })()}
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={2} title={isAr ? 'استراتيجية المكتب وملاحظات' : 'Stratégie & Notes du Cabinet'}>
                  <InspectorNotesField
                    value={m.notes || ''}
                    placeholder={isAr ? 'ملاحظات المحامي والاستراتيجية...' : 'Stratégie du cabinet, consignes...'}
                    onSave={(next) => {
                      updateMatter({ ...m, notes: next });
                    }}
                  />
                </InspectorSection>

                <InspectorSection index={3}>
                  <InspectorWideButton
                    label={isAr ? 'تعديل ملف القضية' : 'Modifier le Dossier'}
                    icon={<Edit size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="neutral"
                    onClick={() => {
                      setMatterToEdit(m);
                      setIsMatterModalOpen(true);
                    }}
                  />
                </InspectorSection>

                <InspectorSection index={4} title={isAr ? 'المرفقات والوثائق' : 'Pièces & Annexes'}>
                  <EntityAttachmentsPod
                    entityType="legal_matter"
                    entityId={m.id}
                    entityLabel={m.matterNumber}
                    compact
                  />
                </InspectorSection>
              </>
            );
          }}
        />
      )}

      <LegalMatterModal
        isOpen={isMatterModalOpen}
        onClose={() => setIsMatterModalOpen(false)}
        onSave={matterToEdit ? updateMatter : addMatter}
        matterToEdit={matterToEdit}
        existingMatters={matters}
        existingClients={entities}
        existingDeeds={notaryDeeds}
      />

      <NotaryDeedModal
        isOpen={isNotaryModalOpen}
        onClose={() => setIsNotaryModalOpen(false)}
        nextIndex={notaryDeeds.length + 1}
        onSaveDeed={addNotaryDeed}
      />

      <PrintSheetModal
        isOpen={Boolean(deedToPrint)}
        onClose={() => setDeedToPrint(null)}
        language={language}
        format="a4"
        docTypeKey="legal_deed"
        title={isAr ? 'النسخة التنفيذية الرسمية للعقد' : 'Grosse Authentique — Extrait Notarié'}
        subtitle={deedToPrint ? `${deedToPrint.repertoireNumber} · ${isAr && deedToPrint.titleAr ? deedToPrint.titleAr : deedToPrint.title}` : undefined}
        pages={
          deedToPrint
            ? [
                {
                  id: deedToPrint.id,
                  title: isAr
                    ? `عقد توثيقي رسمي — ${deedToPrint.repertoireNumber}`
                    : `GROSSE AUTHENTIQUE — Répertoire ${deedToPrint.repertoireNumber}`,
                  subtitle: isAr && deedToPrint.titleAr ? deedToPrint.titleAr : deedToPrint.title,
                  badgeText:
                    deedToPrint.status === 'publie_conservation'
                      ? 'Publié Conservation'
                      : 'En instance publication',
                  qrValue: buildVerificationUrl(`ATRIUM:DEED:${deedToPrint.repertoireNumber}`),
                  verifyUrl: buildVerificationUrl(`ATRIUM:DEED:${deedToPrint.repertoireNumber}`),
                  barcodeValue: deedToPrint.repertoireNumber,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'أطراف العقد' : 'Parties Comparantes',
                      rows: [
                        {
                          label: isAr ? 'البائع / المتنازل' : 'Vendeur / Cédant',
                          value: `${deedToPrint.parties.vendorName} (NIN: ${deedToPrint.parties.vendorNin})`,
                        },
                        {
                          label: isAr ? 'المشتري / المستفيد' : 'Acquéreur / Bénéficiaire',
                          value: `${deedToPrint.parties.purchaserName} (NIN: ${deedToPrint.parties.purchaserNin})`,
                        },
                        {
                          label: isAr ? 'الشهر العقاري' : 'Conservation Foncière',
                          value: deedToPrint.conservationVolume
                            ? `Vol. ${deedToPrint.conservationVolume} / N° ${deedToPrint.conservationNumber || '—'}`
                            : 'En instance',
                        },
                        ...(deedToPrint.cadastralReference
                          ? [
                              {
                                label: 'Cadastre',
                                value: `${deedToPrint.cadastralReference.commune} · Sec ${deedToPrint.cadastralReference.section}`,
                              },
                            ]
                          : []),
                      ],
                    },
                    {
                      heading: isAr ? 'التعريفة الرسمية (المرسوم 08-243)' : 'Décompte Légal (Décret 08-243)',
                      rows: [
                        {
                          label: isAr ? 'قيمة المعاملة' : 'Valeur Transaction',
                          value: formatMoney(deedToPrint.transactionValueDzd, businessCurrency),
                        },
                        {
                          label: isAr ? 'أتعاب التوثيق' : 'Honoraires HT',
                          value: formatMoney(deedToPrint.financials.honorairesHtDzd, businessCurrency),
                        },
                        {
                          label: `TVA (${deedToPrint.financials.tvaAmountDzd === 0 ? 0 : configuredTvaRate}%)`,
                          value: formatMoney(deedToPrint.financials.tvaAmountDzd, businessCurrency),
                        },
                        {
                          label: isAr ? 'حقوق التسجيل والشهر' : 'Enregistrement & Publicité',
                          value: formatMoney(
                            deedToPrint.financials.droitsEnregistrementDzd +
                              deedToPrint.financials.droitsPubliciteDzd,
                            businessCurrency
                          ),
                        },
                        {
                          label: isAr ? 'إجمالي الوديعة' : 'Total Provision Due',
                          value: formatMoney(deedToPrint.financials.totalProvisionClientDzd, businessCurrency),
                        },
                      ],
                    },
                  ],
                  signatureLeft: isAr ? 'الموثق الرئيسي (الختم والتوقيع)' : 'Le Notaire Titulaire (Sceau & Signature)',
                  signatureRight: isAr ? 'توقيع الأطراف' : 'Signatures des Parties',
                },
              ]
            : []
        }
      />
    </div>
  );
};
