import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Users,
  Plus,
  Phone,
  FileText,
  Edit,
  Trash2,
  Download,
  QrCode,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentB2bClientsFromState,
  selectCurrentCommercialDocsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { runUndoBatch } from '../../../services/undoEngine';
import { B2bClient, B2bSupplier } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { B2bEntityModal } from './B2bEntityModal';
import { CommercialDocComposerModal } from './CommercialDocComposerModal';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { buildClientQrPassPayload, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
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
  InspectorListItem,
  InspectorWideButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_DANGER =
  'bg-[var(--danger-bg)] text-[var(--danger-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type DirectoryMode = 'clients' | 'suppliers';
type DrawerTab = 'fiche' | 'credit' | 'docs' | 'crm360';

export const TradingDirectoryView: React.FC = () => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const dirAccessMode = useScreenAccessMode('trading_directory');
  const canMutateDirectory = !isReadOnlyAuditor && dirAccessMode === 'full';
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { b2bClients, b2bSuppliers, commercialDocs, currentBranch, branches, crmCredentials, currentBusinessConfig, currentUser, isSyncing, networkMode, lastSyncedAt, isSyncTimeout } = useAtriumSelector(
    (s) => ({
      b2bClients: selectCurrentB2bClientsFromState(s),
      b2bSuppliers: s.b2bSuppliers || [],
      commercialDocs: selectCurrentCommercialDocsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('trading_commercial', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const { deleteB2bClient, deleteB2bSupplier, retryCloudSync, upsertCrmCredential, revokeCrmCredential } = useAtriumActions();

  const [mode, setMode] = useState<DirectoryMode>('clients');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [clientRiskFilter, setClientRiskFilter] = useState<'all' | 'safe' | 'over_limit'>('all');
  const [supplierDebtFilter, setSupplierDebtFilter] = useState<'all' | 'with_debt' | 'settled'>('all');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sectorFilter, setSectorFilter] = useState<string>('All');
  const [selectedEntityIds, setSelectedEntityIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const tabTransition = useTabTransition(mode, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayMode = tabTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('company');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<B2bClient | B2bSupplier | null>(null);
  const [smartPassEntity, setSmartPassEntity] = useState<B2bClient | B2bSupplier | null>(null);
  const [bulkSmartPassEntities, setBulkSmartPassEntities] = useState<Array<B2bClient | B2bSupplier> | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('fiche');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [entityModalOpen, setEntityModalOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<B2bClient | B2bSupplier | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const clientHit = b2bClients.find((c) => c.id === targetId);
      if (clientHit) {
        setMode('clients');
        setSearchQuery('');
        setBranchFilter('All');
        setClientRiskFilter('all');
        setCityFilter('All');
        setSectorFilter('All');
        setSelectedEntity(clientHit);
        setDrawerTab('fiche');
        return;
      }
      const supplierHit = b2bSuppliers.find((s) => s.id === targetId);
      if (supplierHit) {
        setMode('suppliers');
        setSearchQuery('');
        setBranchFilter('All');
        setSupplierDebtFilter('all');
        setCityFilter('All');
        setSectorFilter('All');
        setSelectedEntity(supplierHit);
        setDrawerTab('fiche');
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocus);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
  }, [b2bClients, b2bSuppliers]);

  const metrics = useMemo(() => {
    const totalClientDebt = b2bClients.reduce((sum, c) => sum + (c.outstandingBalance || 0), 0);
    const totalCreditLimit = b2bClients.reduce((sum, c) => sum + (c.creditLimit || 0), 0);
    const branchCounts = new Map<string, number>();
    [...b2bClients, ...b2bSuppliers].forEach((e) => {
      const bName = resolveRecordBranch(e, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });
    return {
      totalClientDebt,
      totalCreditLimit,
      totalSupplierDebt: b2bSuppliers.reduce((sum, s) => sum + (s.outstandingPayable || 0), 0),
      creditUtilization: totalCreditLimit > 0 ? (totalClientDebt / totalCreditLimit) * 100 : 0,
      overLimitClients: b2bClients.filter((c) => (c.outstandingBalance || 0) > (c.creditLimit || 0)).length,
      branchCounts,
    };
  }, [b2bClients, b2bSuppliers, branchesById, currentBranch, language]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return b2bClients
      .filter((c) => {
        const isOver = (c.outstandingBalance || 0) > (c.creditLimit || 0);
        if (clientRiskFilter === 'over_limit' && !isOver) return false;
        if (clientRiskFilter === 'safe' && isOver) return false;
        if (cityFilter !== 'All' && (c.city || '') !== cityFilter) return false;
        if (sectorFilter !== 'All' && (c.sector || '') !== sectorFilter) return false;
        if (branchFilter !== 'All') {
          const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
          if (bName !== branchFilter) return false;
        }
        if (q) {
          const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name.toLowerCase();
          if (
            !c.companyName.toLowerCase().includes(q) &&
            !(c.contactName || '').toLowerCase().includes(q) &&
            !(c.nif || '').toLowerCase().includes(q) &&
            !(c.city || '').toLowerCase().includes(q) &&
            !bName.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const ap = pinnedIds.has(a.id);
        const bp = pinnedIds.has(b.id);
        if (ap && !bp) return -1;
        if (!ap && bp) return 1;
        let cmp = 0;
        if (sortBy === 'balance') cmp = (a.outstandingBalance || 0) - (b.outstandingBalance || 0);
        else if (sortBy === 'city') cmp = (a.city || '').localeCompare(b.city || '');
        else cmp = a.companyName.localeCompare(b.companyName);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [b2bClients, clientRiskFilter, cityFilter, sectorFilter, branchFilter, searchQuery, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return b2bSuppliers
      .filter((s) => {
        const hasDebt = (s.outstandingPayable || 0) > 0;
        if (supplierDebtFilter === 'with_debt' && !hasDebt) return false;
        if (supplierDebtFilter === 'settled' && hasDebt) return false;
        if (cityFilter !== 'All' && (s.city || '') !== cityFilter) return false;
        if (sectorFilter !== 'All' && (s.sector || '') !== sectorFilter) return false;
        if (branchFilter !== 'All') {
          const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name;
          if (bName !== branchFilter) return false;
        }
        if (q) {
          const bName = resolveRecordBranch(s, branchesById, currentBranch, language).name.toLowerCase();
          if (
            !s.supplierName.toLowerCase().includes(q) &&
            !(s.contactName || '').toLowerCase().includes(q) &&
            !(s.nif || '').toLowerCase().includes(q) &&
            !(s.city || '').toLowerCase().includes(q) &&
            !bName.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const ap = pinnedIds.has(a.id);
        const bp = pinnedIds.has(b.id);
        if (ap && !bp) return -1;
        if (!ap && bp) return 1;
        const cmp = a.supplierName.localeCompare(b.supplierName);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [b2bSuppliers, supplierDebtFilter, cityFilter, sectorFilter, branchFilter, searchQuery, pinnedIds, sortDir, branchesById, currentBranch, language]);

  const handleExportCsv = useCallback(() => {
    const readCreds = (id: string, bId?: string) => {
      const activeCreds = crmCredentials.filter((cr) => cr.entityId === id && cr.status === 'active');
      return {
        qr: activeCreds.find((cr) => cr.credentialType === 'qr')?.credentialValue || buildClientQrPassPayload({ vertical: 'trading_commercial', clientId: id, businessId: bId }),
        barcode: activeCreds.find((cr) => cr.credentialType === 'barcode_ean13' || cr.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(id.replace(/\D/g, '').slice(-9) || id),
        nfc: activeCreds.find((cr) => cr.credentialType === 'nfc_uid')?.credentialValue || '',
      };
    };
    if (mode === 'clients') {
      const headers = ['Raison Sociale', 'NIF', 'RC', 'Interlocuteur', 'Téléphone', 'Wilaya', 'Branche', 'Encours', 'Plafond', 'QR Token', 'Barcode EAN-13', 'NFC UID'];
      const rows = filteredClients.map((c) => {
        const creds = readCreds(c.id, c.businessId);
        return [
          c.companyName,
          c.nif || '',
          c.rc || '',
          c.contactName || '',
          c.phone || c.contactPhone || '',
          c.city || '',
          resolveRecordBranch(c, branchesById, currentBranch, language).name,
          c.outstandingBalance || 0,
          c.creditLimit || 0,
          creds.qr,
          creds.barcode,
          creds.nfc,
        ];
      });
      downloadCsvSafe(`atrium-b2b-clients-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    } else {
      const headers = ['Fournisseur', 'NIF', 'RC', 'Contact', 'Téléphone', 'Ville', 'Branche', 'Dette', 'QR Token', 'Barcode EAN-13', 'NFC UID'];
      const rows = filteredSuppliers.map((s) => {
        const creds = readCreds(s.id, s.businessId);
        return [
          s.supplierName,
          s.nif || '',
          s.rc || '',
          s.contactName || '',
          s.phone || '',
          s.city || '',
          resolveRecordBranch(s, branchesById, currentBranch, language).name,
          s.outstandingPayable || 0,
          creds.qr,
          creds.barcode,
          creds.nfc,
        ];
      });
      downloadCsvSafe(`atrium-b2b-suppliers-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
    }
  }, [mode, filteredClients, filteredSuppliers, crmCredentials, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches' },
      ...Array.from(metrics.branchCounts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
    ];
    const activeEntities = displayMode === 'clients' ? b2bClients : b2bSuppliers;
    const cityCounts = new Map<string, number>();
    const sectorCounts = new Map<string, number>();
    activeEntities.forEach((ent) => {
      if (ent.city) cityCounts.set(ent.city, (cityCounts.get(ent.city) || 0) + 1);
      if (ent.sector) sectorCounts.set(ent.sector, (sectorCounts.get(ent.sector) || 0) + 1);
    });
    const sections: KineticFilterSection[] = [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];
    if (cityCounts.size > 0) {
      sections.push({
        id: 'city',
        label: isAr ? 'الولاية / المدينة' : isEn ? 'City / Wilaya' : 'Wilaya / Ville',
        value: cityFilter,
        onChange: setCityFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع الولايات' : isEn ? 'All Cities' : 'Toutes les wilayas', count: activeEntities.length },
          ...Array.from(cityCounts.entries()).map(([c, count]) => ({ value: c, label: c, count })),
        ],
      });
    }
    if (sectorCounts.size > 0) {
      sections.push({
        id: 'sector',
        label: isAr ? 'القطاع' : isEn ? 'Sector' : 'Secteur d’activité',
        value: sectorFilter,
        onChange: setSectorFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع القطاعات' : isEn ? 'All Sectors' : 'Tous les secteurs', count: activeEntities.length },
          ...Array.from(sectorCounts.entries()).map(([s, count]) => ({ value: s, label: s, count })),
        ],
      });
    }
    return sections;
  }, [displayMode, b2bClients, b2bSuppliers, branchFilter, cityFilter, sectorFilter, metrics.branchCounts, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (cityFilter !== 'All') {
      chips.push({
        key: 'city',
        label: `${isAr ? 'الولاية' : isEn ? 'City' : 'Wilaya'}: ${cityFilter}`,
        onRemove: () => setCityFilter('All'),
      });
    }
    if (sectorFilter !== 'All') {
      chips.push({
        key: 'sector',
        label: `${isAr ? 'القطاع' : isEn ? 'Sector' : 'Secteur'}: ${sectorFilter}`,
        onRemove: () => setSectorFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, cityFilter, sectorFilter, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (cityFilter !== 'All' ? 1 : 0) + (sectorFilter !== 'All' ? 1 : 0);

  const clientColumns: ColumnDefinition<B2bClient>[] = useMemo(
    () => [
      {
        key: 'company',
        header: t('trading_col_company', 'Raison Sociale & Secteur'),
        minWidth: '210px',
        sortable: true,
        renderCell: (c) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{c.companyName}</span>
            <span className="t-cap text-[var(--muted)]">{c.sector || 'Entreprise B2B'}</span>
          </div>
        ),
      },
      {
        key: 'legal',
        header: 'N.I.F. / R.C.',
        width: '170px',
        renderCell: (c) => (
          <div className="t-cap tabular-nums">
            <span className="block font-medium text-[var(--ink)]">NIF: {c.nif || 'N/A'}</span>
            <span className="t-cap text-[var(--muted)]">RC: {c.rc || 'N/A'}</span>
          </div>
        ),
      },
      {
        key: 'contact',
        header: t('trading_col_contact', 'Interlocuteur'),
        width: '165px',
        renderCell: (c) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{c.contactName || 'N/A'}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">{c.phone || c.contactPhone}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '135px',
        renderCell: (c) => {
          const b = resolveRecordBranch(c, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'city',
        header: t('trading_col_city', 'Wilaya'),
        width: '100px',
        sortable: true,
        renderCell: (c) => <span className="t-cap text-[var(--atr-ink-2)]">{c.city}</span>,
      },
      {
        key: 'balance',
        header: t('trading_col_balance', 'Encours / Crédit'),
        width: '155px',
        sortable: true,
        renderCell: (c) => {
          const isOver = (c.outstandingBalance || 0) > (c.creditLimit || 0);
          return (
            <div className="t-cap tabular-nums">
              <span className={`font-semibold block ${isOver ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--ink)]'}`}>
                {formatMoney(c.outstandingBalance || 0, businessCurrency)}
              </span>
              <span className="t-cap text-[var(--muted)]">
                Plafond: {formatMoney(c.creditLimit || 0, businessCurrency)}
              </span>
            </div>
          );
        },
      },
      ...(canMutateDirectory
        ? [
            {
              key: 'actions',
              header: '',
              width: '90px',
              renderCell: (c: B2bClient) => (
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingEntity(c);
                      setEntityModalOpen(true);
                    }}
                    aria-label={t('action_edit', 'Modifier')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                  >
                    <Edit size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteB2bClient(c.id);
                      if (selectedEntity?.id === c.id) setSelectedEntity(null);
                    }}
                    aria-label={t('action_delete', 'Supprimer')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ),
            },
          ]
        : []),
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, deleteB2bClient, selectedEntity?.id, businessCurrency, canMutateDirectory]
  );

  const supplierColumns: ColumnDefinition<B2bSupplier>[] = useMemo(
    () => [
      {
        key: 'name',
        header: t('trading_col_supplier', 'Fournisseur Référencé'),
        minWidth: '210px',
        sortable: true,
        renderCell: (s) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{s.supplierName}</span>
            <span className="t-cap text-[var(--muted)]">{s.sector || 'Fournisseur'}</span>
          </div>
        ),
      },
      {
        key: 'legal',
        header: 'N.I.F. / R.C.',
        width: '170px',
        renderCell: (s) => (
          <div className="t-cap tabular-nums">
            <span className="block font-medium text-[var(--ink)]">NIF: {s.nif || 'N/A'}</span>
            <span className="t-cap text-[var(--muted)]">RC: {s.rc || 'N/A'}</span>
          </div>
        ),
      },
      {
        key: 'contact',
        header: t('trading_col_contact', 'Contact & Tél'),
        width: '165px',
        renderCell: (s) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{s.contactName || 'Standard'}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">{s.phone}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '135px',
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
        key: 'city',
        header: t('trading_col_city', 'Ville'),
        width: '105px',
        renderCell: (s) => <span className="t-cap text-[var(--atr-ink-2)]">{s.city}</span>,
      },
      {
        key: 'payable',
        header: t('trading_col_debt', 'Dette Fournisseur'),
        width: '145px',
        renderCell: (s) => (
          <span className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(s.outstandingPayable || 0, businessCurrency)}
          </span>
        ),
      },
      ...(canMutateDirectory
        ? [
            {
              key: 'actions',
              header: '',
              width: '90px',
              renderCell: (s: B2bSupplier) => (
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingEntity(s);
                      setEntityModalOpen(true);
                    }}
                    aria-label={t('action_edit', 'Modifier')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                  >
                    <Edit size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteB2bSupplier(s.id);
                      if (selectedEntity?.id === s.id) setSelectedEntity(null);
                    }}
                    aria-label={t('action_delete', 'Supprimer')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ),
            },
          ]
        : []),
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, deleteB2bSupplier, selectedEntity?.id, businessCurrency, canMutateDirectory]
  );

  const entityHistory = useMemo(() => {
    if (!selectedEntity || mode !== 'clients') return [];
    return commercialDocs.filter((d) => d.clientId === selectedEntity.id);
  }, [selectedEntity, mode, commercialDocs]);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: b2bClients.length > 0 || b2bSuppliers.length > 0,
  });

  if (showSkeleton && ((b2bClients.length === 0 && b2bSuppliers.length === 0) || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '140px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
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
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('trading_directory_title', 'Partenaires')}
        primaryAction={
          canMutateDirectory
            ? {
                label:
                  mode === 'clients'
                    ? isAr
                      ? 'عميل تجاري جديد'
                      : 'Nouveau Client B2B'
                    : isAr
                    ? 'مورد جديد'
                    : 'Nouveau Fournisseur',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setEditingEntity(null);
                  setEntityModalOpen(true);
                },
                dataAction: 'trading-partner',
              }
            : undefined
        }
      />

      <BeadTabs
        value={mode}
        onValueChange={(val) => {
          setMode(val as DirectoryMode);
          setSelectedEntity(null);
          setSelectedEntityIds(new Set<string>());
        }}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label={t('trading_directory_sections', isAr ? 'أقسام الدليل' : isEn ? 'Directory Sections' : 'Sections annuaire')}
        options={[
          { value: 'clients', label: isAr ? 'العملاء' : 'Clients', count: b2bClients.length },
          { value: 'suppliers', label: isAr ? 'الموردون' : isEn ? 'Suppliers' : 'Fournisseurs', count: b2bSuppliers.length },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
      >
      <div className="space-y-6">
        <ScreenKpiBanner
          heading={isAr ? 'مؤشرات الشركاء B2B' : isEn ? 'B2B Partners Metrics' : 'Indicateurs Partenaires B2B'}
          language={language}
          primaryCard={{
            label: isAr ? 'العملاء التجاريون المعتمدون' : 'Clients B2B Référencés',
            count: b2bClients.length,
            badgeText: `${b2bClients.length} comptes`,
            tone: 'emerald',
            title: `Plafond global: ${formatMoney(metrics.totalCreditLimit, businessCurrency)}`,
            isActive: displayMode === 'clients',
            onToggle: () => {
              setMode('clients');
              setSelectedEntity(null);
              setSelectedEntityIds(new Set<string>());
            },
          }}
          secondaryCard={{
            label: isAr ? 'الموردون والمستحقات' : 'Fournisseurs & Dettes Achats',
            count: metrics.totalSupplierDebt,
            formatValue: (v) => formatMoney(v, businessCurrency),
            badgeText: `(${b2bSuppliers.length} fournisseurs)`,
            tone: 'terracotta',
            title: 'Dettes fournisseurs exigibles sous 30/60j',
            isActive: displayMode === 'suppliers',
            onToggle: () => {
              setMode('suppliers');
              setSelectedEntity(null);
              setSelectedEntityIds(new Set<string>());
            },
          }}
          darkCard={
            displayMode === 'suppliers'
              ? {
                  label: isAr
                    ? 'إجمالي مستحقات الموردين'
                    : isEn
                    ? 'Supplier Payables & Terms'
                    : 'Dettes Fournisseurs & Échéances',
                  valueCount: metrics.totalSupplierDebt,
                  valuePrefix: '',
                  formatValue: (v) => formatMoney(v, businessCurrency),
                  badgeCount: b2bSuppliers.length,
                  badgePrefix: '',
                  badgeSuffix: isAr ? ' مورد' : isEn ? ' suppliers' : ' fourn.',
                  caption: isAr
                    ? 'التزامات الدفع المستحقة خلال 30/60 يوماً'
                    : isEn
                    ? 'Active trade payables due in 30/60d'
                    : 'Échéances fournisseurs actives sous 30/60j',
                }
              : {
                  label: isAr ? 'إجمالي الديون التجارية للعملاء' : 'Encours B2B & Risque Crédit',
                  valueCount: metrics.totalClientDebt,
                  valuePrefix: '',
                  formatValue: (v) => formatMoney(v, businessCurrency),
                  badgeCount: Math.round(metrics.creditUtilization),
                  badgePrefix: '',
                  badgeSuffix: '% Plafond',
                  caption:
                    metrics.overLimitClients > 0
                      ? `${metrics.overLimitClients} dépassement(s) de plafond`
                      : 'Tous les encours dans les limites',
                }
          }
        />

        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              displayMode === 'clients'
                ? t('trading_directory_clients_title', 'Portefeuille Clients')
                : t('trading_directory_suppliers_title', 'Fournisseurs Référencés')
            }
            liveRegionText={
              displayMode === 'clients' ? `${filteredClients.length} clients` : `${filteredSuppliers.length} fournisseurs`
            }
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr ? 'بحث باسم الشركة، المسؤول، NIF...' : 'Rechercher raison sociale, contact, NIF...'
            }
            statusOptions={
              displayMode === 'clients'
                ? [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                    { value: 'safe', label: isAr ? 'ضمن السقف' : isEn ? 'Within Limit' : 'Sous plafond' },
                    { value: 'over_limit', label: isAr ? 'تجاوز السقف' : isEn ? 'Over Limit' : 'Hors plafond' },
                  ]
                : [
                    { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
                    { value: 'with_debt', label: isAr ? 'مستحقات مفتوحة' : isEn ? 'With Balance' : 'Solde dû' },
                    { value: 'settled', label: isAr ? 'مسدد' : isEn ? 'Settled' : 'Soldés' },
                  ]
            }
            statusValue={displayMode === 'clients' ? clientRiskFilter : supplierDebtFilter}
            onStatusChange={(v) => {
              if (displayMode === 'clients') setClientRiskFilter(v as 'all' | 'safe' | 'over_limit');
              else setSupplierDebtFilter(v as 'all' | 'with_debt' | 'settled');
            }}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={handleExportCsv}
            activeChips={activeChips}
            onResetAllFilters={() => {
              setBranchFilter('All');
              setCityFilter('All');
              setSectorFilter('All');
              setClientRiskFilter('all');
              setSupplierDebtFilter('all');
              setSearchQuery('');
            }}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
          >
        {displayMode === 'clients' ? (
          <UniversalDataCollection<B2bClient>
            hideToolbar
            items={filteredClients}
            keyExtractor={(c) => c.id}
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            columns={clientColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            openItemId={selectedEntity?.id ?? null}
            selectedIds={selectedEntityIds}
            onSelectionChange={setSelectedEntityIds}
            pinnedIds={pinnedIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            bulkSecondaryAction={{
              label: isAr ? 'تصدير الشركاء' : 'Exporter Partenaires',
              icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const resolved = resolveBatchSelection(Array.from(ids), filteredClients, (c) => c.id, 1000);
                if (resolved.selectedItems.length === 0) {
                  showToast({
                    type: 'warning',
                    title: isAr ? 'لا يوجد عملاء' : 'Aucun client sélectionné',
                    message: isAr ? 'اختر عميلاً واحداً على الأقل للتصدير.' : 'Sélectionnez au moins un client valide.',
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
                const headers = ['Raison Sociale', 'NIF', 'Contact', 'Téléphone', 'Wilaya', 'Encours', 'Plafond'];
                const rows = resolved.selectedItems.map((c) => [
                  c.companyName,
                  c.nif || '',
                  c.contactName || '',
                  c.phone || c.contactPhone || '',
                  c.city || '',
                  c.outstandingBalance || 0,
                  c.creditLimit || 0,
                ]);
                downloadCsvSafe(`atrium-b2b-clients-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
                showToast({
                  type: 'success',
                  title: isAr ? 'تم التصدير' : 'Export B2B CSV',
                  message: isAr
                    ? `تم تصدير ${resolved.selectedItems.length} عملاء`
                    : `${resolved.selectedItems.length} client(s) exporté(s)`,
                });
              },
            }}
            bulkCustomActions={
              capabilities.supportsClientCardStudio
                ? [
                    {
                      id: 'cr80_badges',
                      label: isAr ? 'بطاقات CR80' : isEn ? 'CR80 Badges' : 'Badges CR80',
                      icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        const chosen = filteredClients.filter((c) => ids.has(c.id));
                        if (chosen.length > 0) setBulkSmartPassEntities(chosen);
                      },
                    },
                  ]
                : undefined
            }
            onBulkDelete={
              canMutateDirectory
                ? (ids) => {
                    if (ids.size === 0) return;
                    runUndoBatch(
                      {
                        vertical: 'trading_commercial',
                        operationType: 'bulk',
                        affectedCount: ids.size,
                        summary: isAr
                          ? `حذف عملاء (${ids.size})`
                          : isEn
                          ? `Delete clients (${ids.size})`
                          : `Suppression clients (${ids.size})`,
                      },
                      () => {
                        ids.forEach((id) => deleteB2bClient(id));
                      }
                    );
                    setSelectedEntityIds(new Set<string>());
                    if (selectedEntity && ids.has(selectedEntity.id)) setSelectedEntity(null);
                  }
                : undefined
            }
            onItemClick={(c, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedEntity(c);
            }}
            onViewDetails={(c, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedEntity(c);
            }}
            onEdit={
              canMutateDirectory
                ? (c) => {
                    setEditingEntity(c);
                    setEntityModalOpen(true);
                  }
                : undefined
            }
            onDelete={
              canMutateDirectory
                ? (c) => {
                    deleteB2bClient(c.id);
                    if (selectedEntity?.id === c.id) setSelectedEntity(null);
                  }
                : undefined
            }
            getRowMeta={(c) => {
              const isOver = (c.outstandingBalance || 0) > (c.creditLimit || 0);
              const branchInfo = resolveRecordBranch(c, branchesById, currentBranch, language);
              return {
                title: c.companyName,
                subline: `NIF: ${c.nif || 'Non renseigné'}${c.city ? ` · ${c.city}` : ''}`,
                avatarText: c.companyName.slice(0, 2).toUpperCase(),
                avatarColor: 'var(--pri)',
                categoryLabel: c.sector || 'Client B2B',
                statusLabel: isOver ? 'Hors plafond' : 'Sous plafond',
                statusVariant: isOver ? 'blocked' : 'active',
                metricPrimary: formatMoney(c.outstandingBalance || 0, businessCurrency),
                metricSecondary: `Plafond ${formatMoney(c.creditLimit || 0, businessCurrency)}`,
                branchName: branchInfo.name,
                isPinned: pinnedIds.has(c.id),
                detailCol1: { heading: 'Interlocuteur', primaryText: c.contactName || 'Standard' },
                detailCol2: { heading: 'Téléphone', primaryText: c.phone || c.contactPhone || '—' },
                detailCol3: { heading: 'Wilaya', primaryText: c.city || '—' },
              };
            }}
            getFanActions={
              canMutateDirectory
                ? (c) => [
                    {
                      id: 'doc',
                      label: isAr ? 'إنشاء مستند' : 'Nouveau Document',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setSelectedEntity(c);
                        setComposerOpen(true);
                      },
                    },
                    {
                      id: 'edit',
                      label: t('action_edit', 'Modifier'),
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setEditingEntity(c);
                        setEntityModalOpen(true);
                      },
                    },
                    {
                      id: 'delete',
                      label: t('action_delete', 'Supprimer'),
                      icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                      isDanger: true,
                      onClick: () => {
                        deleteB2bClient(c.id);
                        if (selectedEntity?.id === c.id) setSelectedEntity(null);
                      },
                    },
                  ]
                : undefined
            }
            getDetailActions={
              canMutateDirectory
                ? (c) => [
                    {
                      id: 'doc',
                      label: '+ Facture/BL',
                      icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setSelectedEntity(c);
                        setComposerOpen(true);
                      },
                    },
                    {
                      id: 'edit',
                      label: t('action_edit', 'Modifier'),
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setEditingEntity(c);
                        setEntityModalOpen(true);
                      },
                    },
                  ]
                : undefined
            }
            emptyTitle={isAr ? 'لم يتم العثور على عملاء' : 'Aucun client B2B trouvé'}
            emptyDescription={
              isAr ? 'أضف أول عميل تجاري.' : 'Ajoutez votre premier client commercial en cliquant sur Nouveau Client B2B.'
            }
          />
        ) : (
          <UniversalDataCollection<B2bSupplier>
            hideToolbar
            items={filteredSuppliers}
            keyExtractor={(s) => s.id}
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            defaultViewMode="list"
            columns={supplierColumns}
            selectedIds={selectedEntityIds}
            onSelectionChange={setSelectedEntityIds}
            pinnedIds={pinnedIds}
            onPinToggle={(idOrItem) => {
              const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
              setPinnedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            bulkSecondaryAction={{
              label: isAr ? 'تصدير الموردين' : 'Exporter Fournisseurs',
              icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (ids) => {
                const resolved = resolveBatchSelection(Array.from(ids), filteredSuppliers, (s) => s.id, 1000);
                if (resolved.selectedItems.length === 0) {
                  showToast({
                    type: 'warning',
                    title: isAr ? 'لا يوجد موردين' : 'Aucun fournisseur sélectionné',
                    message: isAr ? 'اختر مورداً واحداً على الأقل للتصدير.' : 'Sélectionnez au moins un fournisseur valide.',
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
                const headers = ['Fournisseur', 'NIF', 'Contact', 'Téléphone', 'Catégorie', 'Délai (j)'];
                const rows = resolved.selectedItems.map((s) => [
                  s.supplierName,
                  s.nif || '',
                  s.contactName || '',
                  s.phone || '',
                  s.sector || 'Import/Gros',
                  'leadTimeDays' in s && typeof s.leadTimeDays === 'number' ? s.leadTimeDays : 0,
                ]);
                downloadCsvSafe(`atrium-b2b-fournisseurs-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
                showToast({
                  type: 'success',
                  title: isAr ? 'تم التصدير' : 'Export Fournisseurs CSV',
                  message: `${resolved.selectedItems.length} fournisseur(s) exporté(s)`,
                });
              },
            }}
            bulkCustomActions={
              capabilities.supportsClientCardStudio
                ? [
                    {
                      id: 'cr80_badges',
                      label: isAr ? 'بطاقات CR80' : isEn ? 'CR80 Badges' : 'Badges CR80',
                      icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (ids) => {
                        const chosen = filteredSuppliers.filter((s) => ids.has(s.id));
                        if (chosen.length > 0) setBulkSmartPassEntities(chosen);
                      },
                    },
                  ]
                : undefined
            }
            onBulkDelete={
              canMutateDirectory
                ? (ids) => {
                    if (ids.size === 0) return;
                    runUndoBatch(
                      {
                        vertical: 'trading_commercial',
                        operationType: 'bulk',
                        affectedCount: ids.size,
                        summary: isAr
                          ? `حذف موردين (${ids.size})`
                          : isEn
                          ? `Delete suppliers (${ids.size})`
                          : `Suppression fournisseurs (${ids.size})`,
                      },
                      () => {
                        ids.forEach((id) => deleteB2bSupplier(id));
                      }
                    );
                    setSelectedEntityIds(new Set<string>());
                    if (selectedEntity && ids.has(selectedEntity.id)) setSelectedEntity(null);
                  }
                : undefined
            }
            onItemClick={(s, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedEntity(s);
            }}
            onViewDetails={(s, el) => {
              setDrawerOpenerEl(el || null);
              setSelectedEntity(s);
            }}
            onEdit={
              canMutateDirectory
                ? (s) => {
                    setEditingEntity(s);
                    setEntityModalOpen(true);
                  }
                : undefined
            }
            onDelete={
              canMutateDirectory
                ? (s) => {
                    deleteB2bSupplier(s.id);
                    if (selectedEntity?.id === s.id) setSelectedEntity(null);
                  }
                : undefined
            }
            getRowMeta={(s) => {
              const branchInfo = resolveRecordBranch(s, branchesById, currentBranch, language);
              return {
                title: s.supplierName,
                subline: `NIF: ${s.nif || 'N/A'}${s.city ? ` · ${s.city}` : ''}`,
                avatarText: s.supplierName.slice(0, 2).toUpperCase(),
                avatarColor: 'var(--pri)',
                categoryLabel: s.sector || 'Fournisseur',
                statusLabel: 'Agréé',
                statusVariant: 'info',
                metricPrimary: formatMoney(s.outstandingPayable || 0, businessCurrency),
                metricSecondary: 'Dette fournisseur',
                branchName: branchInfo.name,
                isPinned: pinnedIds.has(s.id),
                detailCol1: { heading: 'Contact', primaryText: s.contactName || 'Standard' },
                detailCol2: { heading: 'Téléphone', primaryText: s.phone || '—' },
                detailCol3: { heading: 'Ville', primaryText: s.city || '—' },
              };
            }}
            getFanActions={
              canMutateDirectory
                ? (s) => [
                    {
                      id: 'edit',
                      label: t('action_edit', 'Modifier'),
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setEditingEntity(s);
                        setEntityModalOpen(true);
                      },
                    },
                    {
                      id: 'delete',
                      label: t('action_delete', 'Supprimer'),
                      icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                      isDanger: true,
                      onClick: () => {
                        deleteB2bSupplier(s.id);
                        if (selectedEntity?.id === s.id) setSelectedEntity(null);
                      },
                    },
                  ]
                : undefined
            }
            getDetailActions={
              canMutateDirectory
                ? (s) => [
                    {
                      id: 'edit',
                      label: t('action_edit', 'Modifier'),
                      icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        setEditingEntity(s);
                        setEntityModalOpen(true);
                      },
                    },
                    {
                      id: 'delete',
                      label: t('action_delete', 'Supprimer'),
                      icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        deleteB2bSupplier(s.id);
                        if (selectedEntity?.id === s.id) setSelectedEntity(null);
                      },
                    },
                  ]
                : undefined
            }
            emptyTitle={isAr ? 'لم يتم العثور على موردين' : 'Aucun fournisseur trouvé'}
            emptyDescription={isAr ? 'أضف أول مورد.' : 'Ajoutez votre premier fournisseur.'}
          />
        )}
        </TabTransitionPanel>
      </ScreenPod>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={mode === 'clients' ? filteredClients.length : filteredSuppliers.length}
        entityPluralLabel={mode === 'clients' ? 'clients' : 'fournisseurs'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setCityFilter('All');
          setSectorFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<B2bClient | B2bSupplier>
        isOpen={!!selectedEntity}
        item={selectedEntity}
        allItems={mode === 'clients' ? filteredClients : filteredSuppliers}
        keyExtractor={(e) => e.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={
          selectedEntity
            ? 'companyName' in selectedEntity
              ? selectedEntity.companyName
              : selectedEntity.supplierName
            : ''
        }
        subtitle={selectedEntity?.sector || (mode === 'clients' ? 'Client B2B' : 'Fournisseur Agréé')}
        avatarText={
          selectedEntity
            ? ('companyName' in selectedEntity ? selectedEntity.companyName : selectedEntity.supplierName)
                .slice(0, 2)
                .toUpperCase()
            : 'B2'
        }
        avatarColor="var(--pri)"
        branchName={
          selectedEntity ? resolveRecordBranch(selectedEntity, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={
          selectedEntity && 'outstandingBalance' in selectedEntity
            ? (selectedEntity.outstandingBalance || 0) > (selectedEntity.creditLimit || 0)
              ? 'Hors plafond'
              : 'Sous plafond'
            : 'Fournisseur'
        }
        statusClassName={
          selectedEntity && 'outstandingBalance' in selectedEntity
            ? (selectedEntity.outstandingBalance || 0) > (selectedEntity.creditLimit || 0)
              ? STATUS_PILL_DANGER
              : STATUS_PILL_OK
            : STATUS_PILL_INFO
        }
        tabs={[
          { id: 'fiche', label: isAr ? 'الملف' : isEn ? 'Profile' : 'Identité' },
          { id: 'credit', label: isAr ? 'الائتمان' : isEn ? 'Credit' : 'Encours' },
          { id: 'docs', label: isAr ? 'المستندات' : isEn ? 'Docs' : 'Pièces' },
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onClose={() => setSelectedEntity(null)}
        onSelectItem={(e) => setSelectedEntity(e)}
        onDelete={
          canMutateDirectory
            ? (e) => {
                if (mode === 'clients') deleteB2bClient(e.id);
                else deleteB2bSupplier(e.id);
                setSelectedEntity(null);
              }
            : undefined
        }
        holdToDelete={canMutateDirectory}
        renderBody={(ent, tab) => {
          const isClient = 'outstandingBalance' in ent;
          const balance = isClient ? ent.outstandingBalance || 0 : ent.outstandingPayable || 0;
          const limit = isClient ? ent.creditLimit || 0 : 0;
          const ratio = limit > 0 ? Math.min(100, Math.round((balance / limit) * 100)) : 0;

          if (isPhase2_5Enabled() && tab === 'crm360') {
            return (
              <Customer360Panel
                sourceVertical="trading_commercial"
                entityType={isClient ? 'b2b_client' : 'b2b_supplier'}
                entityId={ent.id}
                partyKind="company"
                displayName={'companyName' in ent ? ent.companyName : ent.supplierName}
                phone={ent.phone}
                email={ent.email}
                nif={ent.nif}
                rc={ent.rc}
                ai={ent.ai}
                address={ent.address}
              />
            );
          }

          if (tab === 'credit') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isClient ? 'Position Crédit B2B' : 'Dette Fournisseur'}>
                  <InspectorBigStat
                    value={formatMoney(balance, businessCurrency)}
                    tone={isClient && limit > 0 && balance > limit ? 'danger' : 'accent'}
                    caption={isClient ? `Plafond autorisé : ${formatMoney(limit, businessCurrency)}` : 'Solde exigible fournisseur'}
                  />
                  {isClient && (
                    <InspectorCard>
                      <InspectorProgressBar
                        percent={ratio}
                        tone={balance > limit ? 'danger' : ratio > 80 ? 'warn' : 'ok'}
                        animateKey={ent.id}
                      />
                      <InspectorKeyValue label="Utilisation plafond" value={`${ratio}%`} mono isLast />
                    </InspectorCard>
                  )}
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'docs') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={`Historique Pièces (${entityHistory.length})`}
                  action={
                    canMutateDirectory && mode === 'clients' ? (
                      <button
                        type="button"
                        onClick={() => setComposerOpen(true)}
                        className="t-small font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                      >
                        + Créer document
                      </button>
                    ) : undefined
                  }
                >
                  {entityHistory.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`tr-dir-hist-empty-${ent.id}`}>
                      <EmptyState
                        variant="compact"
                        tone="neutral"
                        icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={isAr ? 'لا توجد مستندات' : isEn ? 'No documents yet' : 'Aucune pièce enregistrée'}
                        description={
                          isAr
                            ? 'ستظهر عروض الأسعار والفواتير المرتبطة بهذا الحساب هنا.'
                            : isEn
                            ? 'Quotes, orders, and invoices for this partner will appear here.'
                            : 'Les devis, BL et factures de ce tiers apparaîtront ici.'
                        }
                        secondaryAction={
                          canMutateDirectory && mode === 'clients'
                            ? {
                                label: isAr ? 'إنشاء مستند' : isEn ? 'Create document' : 'Créer document',
                                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => setComposerOpen(true),
                              }
                            : undefined
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {entityHistory.slice(0, 8).map((d, idx) => (
                        <InspectorListItem
                          key={d.id}
                          title={d.docNumber}
                          subtitle={d.date}
                          metaRight={formatMoney(d.netToPay, businessCurrency)}
                          isLast={idx === Math.min(entityHistory.length, 8) - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {(canMutateDirectory || capabilities.supportsClientCardStudio) && (
                <InspectorQuickActions
                  actions={[
                    ...(canMutateDirectory && mode === 'clients'
                      ? [
                          {
                            id: 'doc',
                            label: '+ Facture/BL',
                            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => setComposerOpen(true),
                          },
                        ]
                      : []),
                    ...(canMutateDirectory
                      ? [
                          {
                            id: 'edit',
                            label: t('action_edit', 'Modifier'),
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              setEditingEntity(ent);
                              setEntityModalOpen(true);
                            },
                          },
                        ]
                      : []),
                    ...(capabilities.supportsClientCardStudio
                      ? [
                          {
                            id: 'smartpass',
                            label: isAr ? 'بطاقة B2B' : isEn ? 'Smart Pass' : 'Carte B2B / QR',
                            icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setSmartPassEntity(ent),
                          },
                        ]
                      : []),
                  ]}
                />
              )}
              <InspectorSection index={0} title="Identifiants Fiscaux Certifiés">
                <InspectorCard>
                  <InspectorKeyValue label="N.I.F." value={ent.nif || 'Non renseigné'} mono copyText={ent.nif} />
                  <InspectorKeyValue label="R.C. N°" value={ent.rc || 'Non renseigné'} mono copyText={ent.rc} />
                  <InspectorKeyValue label="Art. Imposition" value={ent.ai || 'Non renseigné'} mono isLast />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={1} title="Contact Direct">
                <InspectorCard>
                  <InspectorKeyValue label="Interlocuteur" value={ent.contactName || 'Standard'} />
                  <InspectorKeyValue
                    label="Téléphone"
                    value={ent.phone || 'Non renseigné'}
                    icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Phone size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                    mono
                    copyText={ent.phone}
                  />
                  <InspectorKeyValue label="Wilaya" value={ent.city || 'Non renseignée'} isLast />
                </InspectorCard>
              </InspectorSection>
              {canMutateDirectory && (
                <InspectorWideButton
                  label={t('action_edit', 'Modifier la fiche')}
                  icon={<Edit size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="neutral"
                  onClick={() => {
                    setEditingEntity(ent);
                    setEntityModalOpen(true);
                  }}
                />
              )}
            </div>
          );
        }}
      />

      {canMutateDirectory && (
        <>
          <B2bEntityModal
            isOpen={entityModalOpen}
            onClose={() => setEntityModalOpen(false)}
            entityType={mode === 'clients' ? 'client' : 'supplier'}
            editingEntity={editingEntity as any}
          />
          <CommercialDocComposerModal isOpen={composerOpen} onClose={() => setComposerOpen(false)} />
        </>
      )}
      {capabilities.supportsClientCardStudio && (smartPassEntity || (bulkSmartPassEntities && bulkSmartPassEntities.length > 0)) && (() => {
        const toSubject = (ent: B2bClient | B2bSupplier): ClientSmartPassSubject => {
          const activeCreds = crmCredentials.filter((c) => c.entityId === ent.id && c.status === 'active');
          return {
            id: ent.id,
            vertical: 'trading_commercial',
            businessId: ent.businessId,
            branchName: resolveRecordBranch(ent, branchesById, currentBranch, language).name,
            fullName: 'companyName' in ent ? ent.companyName : ent.supplierName,
            roleLabel: 'outstandingBalance' in ent ? 'CLIENT B2B' : 'FOURNISSEUR B2B',
            subtitle: `${ent.contactName || 'Standard'} · NIF ${ent.nif || '—'}`,
            phone: ent.phone,
            codeNumber: ent.nif || ent.rc || ent.id.slice(0, 12).toUpperCase(),
            qrToken: activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue,
            nfcUid: activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue,
            statusLabel: ent.city || undefined,
          };
        };
        const primaryEntity = smartPassEntity || bulkSmartPassEntities![0];
        const batchSubjects = bulkSmartPassEntities ? bulkSmartPassEntities.map(toSubject) : undefined;
        return (
          <ClientSmartPassModal
            isOpen={Boolean(smartPassEntity || bulkSmartPassEntities)}
            onClose={() => {
              setSmartPassEntity(null);
              setBulkSmartPassEntities(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primaryEntity)}
            subjects={batchSubjects}
            credentials={crmCredentials.filter((c) => c.entityId === primaryEntity.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                partyId: 'crmPartyId' in primaryEntity ? primaryEntity.crmPartyId : undefined,
                sourceVertical: 'trading_commercial',
                entityId: primaryEntity.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Trading Smart Pass');
            }}
            showToast={(msg) =>
              showToast({
                type: 'info',
                title: 'Smart Pass B2B',
                message: msg,
              })
            }
          />
        );
      })()}
    </div>
  );
};
