import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useLiveEntityState } from '../../../hooks/useLiveEntityState';
import {
  Key,
  Plus,
  Pin,
  FileText,
  ArrowRight,
  MapPin,
  Eye,
  Bell,
  RefreshCw,
  TrendingUp,
  Wallet,
  X,
  Printer,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { RealEstateLease, RentalQuittanceRecord } from '../../../types';
import { useRealEstateData } from './realEstateData';
import { RealEstateLeaseModal } from './RealEstateLeaseModal';
import { QuittanceModal } from './QuittanceModal';
import { RealEstateFinanceView } from './RealEstateFinanceView';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticEmptyStateMotion,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface RealEstateLeasesViewProps {
  initialTab?: 'leases' | 'quittances';
}

export const RealEstateLeasesView: React.FC<RealEstateLeasesViewProps> = ({ initialTab }) => {
  const { language, currentBranch, branches, isSyncing, networkMode, businessConfig } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, runReminderEngineScan } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canViewQuittancesTab = useCanAccessScreen('finance');
  const quittanceBillingDay = businessConfig.categorySettings?.quittanceBillingDay ?? 5;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    leases,
    mandates,
    properties,
    quittances,
    addLease,
    updateLease,
    deleteLease,
    renewLease,
    indexLeaseRent,
    addQuittance,
    recordPartialRentPayment,
  } = useRealEstateData();

  const [workspaceTab, setWorkspaceTab] = useState<'leases' | 'quittances'>(
    initialTab === 'quittances' && canViewQuittancesTab ? 'quittances' : 'leases'
  );
  useEffect(() => {
    if (initialTab === 'quittances' && canViewQuittancesTab) {
      setWorkspaceTab('quittances');
    } else if (initialTab === 'leases') {
      setWorkspaceTab('leases');
    }
  }, [initialTab, canViewQuittancesTab]);
  useEffect(() => {
    if (!canViewQuittancesTab && workspaceTab === 'quittances') {
      setWorkspaceTab('leases');
    }
  }, [canViewQuittancesTab, workspaceTab]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const settledWorkspaceTab = workspaceTransition.settledTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [frequencyFilter, setFrequencyFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['lease_01']));
  const [sortBy, setSortBy] = useState<string>('propertyTitle');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isLeaseModalOpen, setIsLeaseModalOpen] = useState(false);
  const [isQuittanceModalOpen, setIsQuittanceModalOpen] = useState(false);
  const [leaseForQuittance, setLeaseForQuittance] = useLiveEntityState<RealEstateLease>(leases);
  const [quittancePrintPage, setQuittancePrintPage] = useState<PrintSheetPage | null>(null);
  const [leaseForIndexation, setLeaseForIndexation] = useLiveEntityState<RealEstateLease>(leases);
  const [indexRatePct, setIndexRatePct] = useState('5');
  const [indexDate, setIndexDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [indexNote, setIndexNote] = useState('');
  const [quittanceForPartial, setQuittanceForPartial] = useState<RentalQuittanceRecord | null>(null);
  const [partialAmountDzd, setPartialAmountDzd] = useState('');
  const [partialMethod, setPartialMethod] = useState<RentalQuittanceRecord['paymentMethod']>('BaridiMob');

  const [selectedLease, setSelectedLease] = useLiveEntityState<RealEstateLease>(leases);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('bail');
  const [inspectorNotes, setInspectorNotes] = useState('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeLease = selectedLease;

  const leaseCounts = useMemo(
    () => ({
      all: leases.length,
      active: leases.filter((l) => l.status === 'Active').length,
      renew: leases.filter((l) => {
        const end = new Date(l.endDate).getTime();
        const diffDays = Math.ceil((end - Date.now()) / 864e5);
        return diffDays <= 30 && diffDays >= 0;
      }).length,
      terminated: leases.filter((l) => l.status === 'Terminated').length,
      caution: leases.filter((l) => l.securityDepositDzd > 0).length,
    }),
    [leases]
  );

  const totalDeposits = useMemo(() => leases.reduce((acc, l) => acc + l.securityDepositDzd, 0), [leases]);
  const totalMonthlyRent = useMemo(
    () => leases.filter((l) => l.status === 'Active').reduce((acc, l) => acc + l.monthlyRentDzd, 0),
    [leases]
  );

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    leases.forEach((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [leases, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: leases.length },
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
        count: branchCounts.get(currentBranch.id) || leases.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, leases.length, isAr, isEn]);

  const filteredLeases = useMemo(() => {
    return leases.filter((l) => {
      if (statusFilter === 'Renew') {
        const end = new Date(l.endDate).getTime();
        const diffDays = Math.ceil((end - Date.now()) / 864e5);
        if (diffDays > 30 || diffDays < 0) return false;
      } else if (statusFilter === 'Caution') {
        if (l.securityDepositDzd <= 0) return false;
      } else if (statusFilter !== 'All' && l.status !== statusFilter) {
        return false;
      }
      if (frequencyFilter !== 'All' && (l.paymentFrequency || l.paymentCycle) !== frequencyFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(l, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(l, branchesById, currentBranch, language);
        const matches =
          l.propertyTitle.toLowerCase().includes(q) ||
          l.tenantName.toLowerCase().includes(q) ||
          l.tenantPhone.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [leases, statusFilter, frequencyFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedLeases = useMemo(() => {
    const list = [...filteredLeases];
    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'propertyTitle') cmp = a.propertyTitle.localeCompare(b.propertyTitle);
      else if (sortBy === 'tenantName') cmp = a.tenantName.localeCompare(b.tenantName);
      else if (sortBy === 'monthlyRent') cmp = a.monthlyRentDzd - b.monthlyRentDzd;
      else if (sortBy === 'securityDeposit') cmp = a.securityDepositDzd - b.securityDepositDzd;
      else if (sortBy === 'status') cmp = a.status.localeCompare(b.status);
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredLeases, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleTogglePin = useCallback(
    (l: RealEstateLease) => {
      const wasPinned = pinnedIds.has(l.id);
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(l.id)) next.delete(l.id);
        else next.add(l.id);
        return next;
      });
      showToast(wasPinned ? (isAr ? 'تم إلغاء التثبيت' : 'Bail désépinglé') : isAr ? 'تم تثبيت عقد الإيجار' : 'Bail épinglé', 'info');
    },
    [pinnedIds, isAr]
  );

  const handleDelete = useCallback(
    (l: RealEstateLease) => {
      if (isReadOnlyAuditor) return;
      deleteLease(l.id);
      if (selectedLease?.id === l.id) setSelectedLease(null);
    },
    [deleteLease, isReadOnlyAuditor, selectedLease?.id]
  );

  const handleBulkDelete = useCallback(
    (ids: Set<string>) => {
      if (isReadOnlyAuditor) return;
      runUndoBatch(
        {
          vertical: 'real_estate',
          operationType: 'bulk',
          branchId: currentBranch?.id || 'branch_realestate_main',
          summary: isAr
            ? `حذف ${ids.size} عقود إيجار`
            : isEn
            ? `Deleted ${ids.size} leases`
            : `Suppression de ${ids.size} baux locatifs`,
          affectedCount: ids.size,
        },
        () => {
          ids.forEach((id) => deleteLease(id));
        }
      );
      if (selectedLease && ids.has(selectedLease.id)) setSelectedLease(null);
      setSelectedIds(new Set());
    },
    [deleteLease, isReadOnlyAuditor, selectedLease, currentBranch?.id, isAr, isEn]
  );

  const handleEmitReceipt = useCallback((l: RealEstateLease) => {
    setLeaseForQuittance(l);
    setIsQuittanceModalOpen(true);
  }, []);

  const handleExtendLease = useCallback(
    (l: RealEstateLease) => {
      const renewed = renewLease(l.id, 12);
      if (renewed) {
        if (selectedLease?.id === l.id) setSelectedLease(renewed);
        showToast(
          isAr ? `تم تمديد العقد لمدة 12 شهراً (${renewed.endDate})` : isEn ? `Lease renewed 12 months until ${renewed.endDate}` : `Bail reconduit 12 mois jusqu'au ${renewed.endDate}`,
          'success'
        );
      }
    },
    [renewLease, selectedLease?.id, isAr, isEn]
  );

  const handleTerminateLease = useCallback(
    (l: RealEstateLease) => {
      const nextStatus: RealEstateLease['status'] = l.status === 'Active' ? 'Terminated' : 'Active';
      const updated: RealEstateLease = { ...l, status: nextStatus };
      updateLease(updated);
      if (selectedLease?.id === l.id) setSelectedLease(updated);
    },
    [updateLease, selectedLease?.id]
  );

  const handleOpenIndexation = useCallback((l: RealEstateLease) => {
    setLeaseForIndexation(l);
    setIndexRatePct(String(l.indexationRatePercent || 5));
    setIndexDate(new Date().toISOString().slice(0, 10));
    setIndexNote('');
  }, []);

  const handleApplyIndexation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaseForIndexation) return;
    const rate = parseFloat(indexRatePct) || 0;
    const res = indexLeaseRent(leaseForIndexation.id, rate, indexDate, indexNote);
    if (!res.ok) {
      const msg =
        res.errorCode === 'RE_INDEXATION_DATE_NOT_REACHED'
          ? isAr ? 'لم يحن تاريخ المراجعة بعد' : isEn ? 'Next indexation date not reached yet' : `Date d'indexation prévue le ${leaseForIndexation.nextIndexationDate} non atteinte.`
          : res.errorCode === 'RE_LEASE_INDEXATION_DISABLED'
          ? isAr ? 'مراجعة الإيجار غير مفعلة لهذا العقد' : isEn ? 'Indexation disabled on this lease' : 'Indexation désactivée sur ce bail.'
          : isAr ? 'نسبة أو حالة عقد غير صالحة' : isEn ? 'Invalid rate or inactive lease' : 'Taux invalide ou bail clôturé.';
      showToast(msg, 'warning');
      return;
    }
    if (res.updatedLease && selectedLease?.id === res.updatedLease.id) {
      setSelectedLease(res.updatedLease);
    }
    setLeaseForIndexation(null);
    showToast(isAr ? 'تم تطبيق مراجعة الإيجار بنجاح' : isEn ? 'Rent indexation applied' : 'Indexation du loyer appliquée', 'success');
  };

  const handleSubmitPartialPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quittanceForPartial) return;
    const amt = parseFloat(partialAmountDzd) || 0;
    const res = recordPartialRentPayment({
      quittanceId: quittanceForPartial.id,
      paymentAmountDzd: amt,
      paymentMethod: partialMethod,
    });
    if (!res.ok || !('isPartial' in res)) {
      showToast(isAr ? 'المبلغ غير صالح' : isEn ? 'Invalid partial payment amount' : 'Montant de versement invalide.', 'warning');
      return;
    }
    setQuittanceForPartial(null);
    showToast(
      res.isPartial
        ? isAr ? `تم تحصيل دفعة جزئية (المتبقي: ${formatMoney(res.remainingDueDzd, businessCurrency)})` : `Encaissement partiel enregistré (reste dû: ${formatMoney(res.remainingDueDzd, businessCurrency)})`
        : isAr ? 'تم تسديد القسط بالكامل' : 'Échéance soldée intégralement',
      'success'
    );
  };

  const handleSelectLease = useCallback((l: RealEstateLease, openerEl?: HTMLElement | null) => {
    setSelectedLease(l);
    setDrawerOpenerEl(openerEl || null);
    setActiveTab('bail');
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = [
      'ID',
      'Bien Immobilier',
      'Locataire',
      'Téléphone',
      'Agence / Branche',
      `Loyer Mensuel (${businessCurrency})`,
      `Dépôt Garantie (${businessCurrency})`,
      'Date Début',
      'Date Fin',
      'Périodicité',
      'Statut',
    ];
    const rows = sortedLeases.map((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      return [
        l.id,
        l.propertyTitle,
        l.tenantName,
        l.tenantPhone,
        b.name,
        l.monthlyRentDzd,
        l.securityDepositDzd,
        l.startDate,
        l.endDate,
        l.paymentFrequency || l.paymentCycle || 'Monthly',
        l.status,
      ];
    });
    downloadCsvSafe(`baux_locatifs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير عقود الكراء CSV' : 'Export CSV des baux généré', 'info');
  }, [sortedLeases, branchesById, currentBranch, language, isAr]);

  const handleSaveNotes = (val: string) => {
    setInspectorNotes(val);
    showToast(isAr ? 'تم حفظ بنود العقد' : 'Clauses particulières enregistrées', 'success');
  };

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (frequencyFilter !== 'All') c++;
    if (branchFilter !== 'All') c++;
    return c;
  }, [frequencyFilter, branchFilter]);

  const hasAnyFilters = statusFilter !== 'All' || frequencyFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('All');
    setFrequencyFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (statusFilter !== 'All') {
      chips.push({ key: 'status', label: statusFilter, onRemove: () => setStatusFilter('All') });
    }
    if (frequencyFilter !== 'All') {
      chips.push({ key: 'frequency', label: frequencyFilter, onRemove: () => setFrequencyFilter('All') });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [statusFilter, frequencyFilter, branchFilter, branchOptions]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'frequency',
        label: isAr ? 'دورية الدفع' : isEn ? 'Payment Frequency' : 'Périodicité de Règlement',
        value: frequencyFilter,
        onChange: setFrequencyFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: leases.length },
          { value: 'Monthly', label: isAr ? 'شهري' : 'Mensuel', count: leases.filter((l) => (l.paymentFrequency || l.paymentCycle) === 'Monthly').length },
          { value: 'Quarterly', label: isAr ? 'فصلي' : 'Trimestriel', count: leases.filter((l) => (l.paymentFrequency || l.paymentCycle) === 'Quarterly').length },
          { value: 'Annual', label: isAr ? 'سنوي' : 'Annuel', count: leases.filter((l) => (l.paymentFrequency || l.paymentCycle) === 'Annual' || l.paymentCycle === 'Yearly').length },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Agence / Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ],
    [frequencyFilter, branchFilter, leases, branchOptions, isAr, isEn]
  );

  const columns: ColumnDefinition<RealEstateLease>[] = useMemo(
    () => [
      {
        key: 'propertyTitle',
        header: isAr ? 'العقار المؤجر' : 'Bien Loué',
        width: '2.8*',
        sortable: true,
        renderCell: (l) => (
          <div className="flex items-center gap-2 min-w-0">
            <div data-sq="ctl-sm" data-sq-border="none" className="w-8 h-8 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0">
              <Key size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                <span className="truncate">{l.propertyTitle}</span>
                {pinnedIds.has(l.id) && <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>}
              </div>
              <div className="t-cap text-[var(--muted)] tabular-nums">
                Du {l.startDate} au {l.endDate}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'tenantName',
        header: isAr ? 'المستأجر' : 'Locataire & Contact',
        width: '2.2*',
        sortable: true,
        renderCell: (l) => (
          <div>
            <div className="font-semibold t-small text-[var(--ink)] truncate">{l.tenantName}</div>
            <div className="t-cap text-[var(--muted)] tabular-nums">{l.tenantPhone}</div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الوكالة' : isEn ? 'Branch' : 'Agence',
        width: '1.6*',
        sortable: true,
        renderCell: (l) => {
          const b = resolveRecordBranch(l, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'monthlyRent',
        header: isAr ? 'الإيجار الشهري' : 'Loyer Mensuel',
        width: '1.6*',
        sortable: true,
        renderCell: (l) => <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{formatMoney(l.monthlyRentDzd, businessCurrency)}</div>,
      },
      {
        key: 'securityDeposit',
        header: isAr ? 'الوديعة الضامنة' : 'Caution Déposée',
        width: '1.6*',
        sortable: true,
        renderCell: (l) => <div className="tabular-nums t-cap text-[var(--atr-ink-2)]">{formatMoney(l.securityDepositDzd, businessCurrency)}</div>,
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut',
        width: '1.3*',
        sortable: true,
        renderCell: (l) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold ${
              l.status === 'Active'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
            }`}
          >
            {l.status === 'Active' ? (isAr ? 'سارٍ' : 'Actif') : isAr ? 'منتهي' : 'Clôturé'}
          </span>
        ),
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, businessCurrency, isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: leases.length > 0,
  });

  if (workspaceTab === 'leases' && showSkeleton && (leases.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '140px' },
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

  const activeBranchInfo = activeLease ? resolveRecordBranch(activeLease, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Key size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'العقود' : isEn ? 'Leases' : 'Baux'}
        secondaryActions={
          workspaceTab === 'leases' ? (
            <AtriumButton
              type="button"
              variant="outline"
              size="sm"
              icon={<Bell size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => runReminderEngineScan({ externalSources: { leases, mandates }, showSummaryToast: true })}
            >
              {isAr ? 'تذكير الإيجارات' : isEn ? 'Rent Reminders' : 'Rappels Loyers'}
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          workspaceTab === 'leases' && !isReadOnlyAuditor
            ? {
                label: isAr ? 'تحرير عقد كراء' : isEn ? 'New Lease' : 'Nouveau Bail',
                onClick: () => setIsLeaseModalOpen(true),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 're-lease',
              }
            : undefined
        }
      />

      {canViewQuittancesTab && (
        <BeadTabs
          value={workspaceTab}
          onValueChange={(val) => setWorkspaceTab(val as 'leases' | 'quittances')}
          onTransitionSettle={workspaceTransition.notifySettled}
          aria-label={isAr ? 'أقسام العقود والوصولات' : isEn ? 'Leases and Receipts' : 'Baux et Quittances'}
          options={[
            {
              value: 'leases',
              label: isAr ? 'العقود' : isEn ? 'Leases' : 'Baux Locatifs',
              count: leases.length,
            },
            {
              value: 'quittances',
              label: isAr ? 'الوصولات والضمانات' : isEn ? 'Receipts & Escrow' : 'Quittances & Séquestres',
              count: quittances.length,
            },
          ]}
        />
      )}

      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledWorkspaceTab === 'quittances' && canViewQuittancesTab ? (
          <RealEstateFinanceView embedded />
        ) : (
          <div className="space-y-6">

      <ScreenKpiBanner
        heading={isAr ? 'التزامات الإيجار والضمانات المالية' : 'Engagements Locatifs & Cautions Déposées'}
        language={language}
        primaryCard={{
          label: isAr ? 'عقود الإيجار السارية' : 'Baux Actifs en Cours',
          badgeText: isAr ? 'موثقة قانونياً' : 'Conformes & signés',
          count: leaseCounts.active,
          tone: 'emerald',
          isActive: statusFilter === 'Active',
          onToggle: () => setStatusFilter((prev) => (prev === 'Active' ? 'All' : 'Active')),
        }}
        secondaryCard={{
          label: isAr ? 'تجديد < 30 يوم' : 'Échéances & Cautions',
          badgeText: isAr ? 'ودائع ضامنة' : 'Avec caution séquestre',
          count: leaseCounts.caution,
          tone: 'terracotta',
          isActive: statusFilter === 'Caution',
          onToggle: () => setStatusFilter((prev) => (prev === 'Caution' ? 'All' : 'Caution')),
        }}
        darkCard={{
          label: isAr ? 'الكتلة الإيجارية الشهرية' : 'Quittancement Mensuel',
          badgeCount: totalDeposits,
          badgePrefix: '',
          badgeSuffix: '',
          formatBadgeValue: (v) => formatMoney(v, businessCurrency),
          valueCount: totalMonthlyRent,
          valuePrefix: '',
          formatValue: (v) => formatMoney(v, businessCurrency),
          caption: isAr ? `${leaseCounts.active} إيجار جاري` : `${leaseCounts.active} baux actifs · Cautions séquestrées`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل عقود الإيجار والالتزامات' : 'Registre des Baux & Contrats de Location'}
          liveRegionText={`${sortedLeases.length} ${isAr ? 'عقد' : 'baux'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث بالعقار، المستأجر، الهاتف...' : 'Rechercher bien, locataire, téléphone...'}
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Tous', count: leaseCounts.all },
            { value: 'Active', label: isAr ? 'سارية' : 'Actifs', count: leaseCounts.active },
            { value: 'Renew', label: isAr ? 'تجديد' : 'Renouv. <30j', count: leaseCounts.renew },
            { value: 'Terminated', label: isAr ? 'مفسوخة' : 'Résiliés', count: leaseCounts.terminated },
          ]}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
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
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection
          hideToolbar
          items={sortedLeases}
          columns={columns}
          keyExtractor={(l) => l.id}
          defaultViewMode="list"
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onBulkDelete={!isReadOnlyAuditor ? handleBulkDelete : undefined}
          isPinned={(l) => pinnedIds.has(l.id)}
          onTogglePin={handleTogglePin}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          openItemId={activeLease?.id}
          onItemClick={handleSelectLease}
          onViewDetails={handleSelectLease}
          onDelete={!isReadOnlyAuditor ? handleDelete : undefined}
          getRowMeta={(l): Partial<KineticRowData> => {
            const bInfo = resolveRecordBranch(l, branchesById, currentBranch, language);
            const isAct = l.status === 'Active';
            return {
              title: l.propertyTitle,
              subline: `${l.tenantName} · ${l.tenantPhone}`,
              avatarText: (l.tenantName || 'BL').slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: l.paymentFrequency || l.paymentCycle || 'Monthly',
              branchName: bInfo.name,
              branchCode: bInfo.code,
              isPinned: pinnedIds.has(l.id),
              statusLabel: isAct ? (isAr ? 'سارٍ' : 'Actif') : (isAr ? 'منتهي' : 'Clôturé'),
              statusVariant: isAct ? 'active' : 'neutral',
              metricPrimary: formatMoney(l.monthlyRentDzd, businessCurrency),
              metricSecondary: `${l.startDate} → ${l.endDate}`,
              detailCol1: { heading: isAr ? 'المستأجر' : 'Locataire', primaryText: l.tenantName },
              detailCol2: { heading: isAr ? 'الوديعة' : 'Caution', primaryText: formatMoney(l.securityDepositDzd, businessCurrency) },
              detailCol3: { heading: isAr ? 'الانتهاء' : 'Échéance', primaryText: l.endDate },
            };
          }}
          getFanActions={(l): KineticRowFanAction[] => [
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'receipt',
                    label: isAr ? 'مخالصة' : 'Quittance',
                    icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleEmitReceipt(l);
                    },
                  },
                  {
                    id: 'extend',
                    label: isAr ? 'تمديد 12 شهراً' : isEn ? 'Renew 12M' : 'Reconduire 12M',
                    icon: <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleExtendLease(l);
                    },
                  },
                  {
                    id: 'terminate',
                    label: l.status === 'Active' ? (isAr ? 'فسخ' : 'Clôturer') : (isAr ? 'تفعيل' : 'Réactiver'),
                    icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      handleTerminateLease(l);
                    },
                  },
                ]
              : []),
            {
              id: 'inspect',
              label: isAr ? 'عرض' : 'Détails',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: (e) => {
                e.stopPropagation();
                handleSelectLease(l, e.currentTarget);
              },
            },
          ]}
          getDetailActions={(l): KineticDetailAction[] =>
            isReadOnlyAuditor
              ? []
              : [
                  {
                    id: 'receipt',
                    label: isAr ? 'إصدار مخالصة' : 'Quittance de Loyer',
                    icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleEmitReceipt(l),
                  },
                  {
                    id: 'extend',
                    label: isAr ? 'تمديد 12 شهراً' : isEn ? 'Renew 12 Months' : 'Reconduire 12M',
                    icon: <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleExtendLease(l),
                  },
                  {
                    id: 'index',
                    label: isAr ? 'مراجعة الإيجار' : isEn ? 'Index Rent' : 'Indexer Loyer',
                    icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenIndexation(l),
                  },
                ]
          }
          emptyTitle={isAr ? 'لا توجد عقود كراء' : 'Aucun bail trouvé'}
          emptyDescription={
            searchQuery
              ? isAr ? 'لا توجد نتائج مطابقة لبحثك' : 'Aucun résultat ne correspond à votre recherche'
              : isAr ? 'قم بتحرير أول عقد إيجار للبدء' : 'Créez votre premier contrat de bail'
          }
          primaryActionLabel={isAr ? 'تحرير عقد كراء' : 'Nouveau Bail'}
          onAddFirstItem={!isReadOnlyAuditor ? () => setIsLeaseModalOpen(true) : undefined}
          onResetFilters={resetAllFilters}
          hasActiveFilters={hasAnyFilters}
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
        displayCount={sortedLeases.length}
        entityPluralLabel={isAr ? 'عقد' : isEn ? 'leases' : 'baux'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setFrequencyFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeLease)}
        item={activeLease}
        allItems={sortedLeases}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeLease?.propertyTitle || ''}
        subtitle={activeLease ? `${activeLease.tenantName} · ${formatMoney(activeLease.monthlyRentDzd, businessCurrency)}/mois` : ''}
        avatarText={activeLease?.tenantName?.slice(0, 2).toUpperCase() || 'BL'}
        avatarColor="var(--pri)"
        branchName={activeBranchInfo?.name}
        statusLabel={activeLease?.status === 'Active' ? (isAr ? 'سارٍ' : 'Actif') : (isAr ? 'مغلق' : 'Clôturé')}
        statusClassName={
          activeLease?.status === 'Active'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
        }
        tabs={[
          { id: 'bail', label: isAr ? 'العقد' : 'Dossier Bail' },
          { id: 'finance', label: isAr ? 'المالية' : 'Finances' },
          { id: 'quittances', label: isAr ? 'المخالصات' : 'Quittances' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(l) => handleSelectLease(l)}
        onClose={() => setSelectedLease(null)}
        onDelete={!isReadOnlyAuditor ? handleDelete : undefined}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(lease, tab) => {
          const leaseReceipts = quittances.filter((q) => q.leaseId === lease.id);
          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'receipt',
                            label: isAr ? 'مخالصة' : 'Quittance',
                            icon: <FileText size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleEmitReceipt(lease),
                          },
                          {
                            id: 'extend',
                            label: isAr ? 'تمديد 12ش' : 'Reconduire 12M',
                            icon: <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleExtendLease(lease),
                          },
                          {
                            id: 'index',
                            label: isAr ? 'مراجعة' : 'Indexer',
                            icon: <TrendingUp size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenIndexation(lease),
                          },
                          {
                            id: 'terminate',
                            label: lease.status === 'Active' ? (isAr ? 'فسخ' : 'Clôturer') : (isAr ? 'تفعيل' : 'Réactiver'),
                            icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleTerminateLease(lease),
                          },
                        ]
                      : []),
                    {
                      id: 'pin',
                      label: pinnedIds.has(lease.id) ? (isAr ? 'مثبت' : 'Épinglé') : (isAr ? 'تثبيت' : 'Épingler'),
                      icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleTogglePin(lease),
                    },
                  ]}
                />
              </InspectorSection>

              {tab === 'bail' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'بيانات العقد' : 'Parties & Contrat'}>
                    <InspectorCard>
                      <InspectorKeyValue label={isAr ? 'العقار' : 'Bien loué'} value={lease.propertyTitle} mono={false} />
                      <InspectorKeyValue label={isAr ? 'المستأجر' : 'Locataire'} value={lease.tenantName} mono={false} />
                      <InspectorKeyValue label={isAr ? 'الهاتف' : 'Téléphone'} value={lease.tenantPhone} copyText={lease.tenantPhone} />
                      <InspectorKeyValue label={isAr ? 'بداية العقد' : "Date d'effet"} value={lease.startDate} />
                      <InspectorKeyValue label={isAr ? 'انتهاء العقد' : 'Échéance fin'} value={lease.endDate} />
                      <InspectorKeyValue label={isAr ? 'يوم استدعاء الإيجار' : isEn ? 'Rent Billing Day' : 'Appel de loyer'} value={isAr ? `يوم ${quittanceBillingDay} من الشهر` : isEn ? `Day ${quittanceBillingDay} of month` : `Le ${quittanceBillingDay} du mois`} />
                      <InspectorKeyValue label={isAr ? 'الدورية' : 'Périodicité'} value={lease.paymentFrequency || lease.paymentCycle} tone="accent" mono={false} isLast />
                    </InspectorCard>
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'بنود خاصة' : 'Clauses particulières'}>
                    {!isReadOnlyAuditor ? (
                      <InspectorNotesField
                        value={inspectorNotes}
                        onSave={handleSaveNotes}
                        placeholder={isAr ? 'ملاحظات وشروط العقد...' : "Clauses particulières, état des lieux d'entrée..."}
                      />
                    ) : (
                      <p className="t-cap text-[var(--atr-ink-2)]">{inspectorNotes || '—'}</p>
                    )}
                  </InspectorSection>
                </>
              )}

              {tab === 'finance' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'الإيجار الشهري' : 'Loyer Mensuel'}>
                    <InspectorBigStat
                      value={formatMoney(lease.monthlyRentDzd, businessCurrency)}
                      tone="accent"
                      caption={`${lease.paymentFrequency || lease.paymentCycle} · ${lease.status === 'Active' ? 'Actif' : 'Clôturé'}`}
                    />
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'الضمان والأتعاب' : 'Caution & Honoraires'}>
                    <InspectorCard>
                      <InspectorKeyValue label={isAr ? 'الوديعة الضامنة' : 'Caution déposée'} value={formatMoney(lease.securityDepositDzd, businessCurrency)} />
                      <InspectorKeyValue
                        label={isAr ? 'أتعاب الوكالة' : 'Honoraires agence'}
                        value={formatMoney(lease.agencyCommissionDzd || 0, businessCurrency)}
                        tone="ok"
                        isLast
                      />
                    </InspectorCard>
                  </InspectorSection>
                </>
              )}

              {tab === 'quittances' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'سجل المخالصات' : 'Quittances émises'}>
                    {leaseReceipts.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`re-quit-${lease.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title={isAr ? 'لا توجد مخالصات' : 'Aucune quittance émise'}
                          description="Émettez la première quittance ci-dessous"
                        />
                      </KineticEmptyStateMotion>
                    ) : (
                      <InspectorCard>
                        {leaseReceipts.map((q, idx) => (
                          <div key={q.id} className="space-y-1">
                            <InspectorListItem
                              title={`${q.quittanceNumber} · Mois ${q.periodMonth}/${q.periodYear}`}
                              subtitle={`${q.paymentDate} · Timbre ${formatMoney(q.timbreFiscalDzd, businessCurrency)}${q.remainingDueDzd && q.remainingDueDzd > 0 ? ` · Reste ${formatMoney(q.remainingDueDzd, businessCurrency)}` : ''}`}
                              metaRight={formatMoney(q.totalCollectedDzd, businessCurrency)}
                              badge={{
                                label: q.paymentStatus === 'Partial' ? `Partiel · ${q.paymentMethod}` : q.paymentMethod,
                                tone: q.paymentStatus === 'Partial' ? 'warn' : 'ok',
                              }}
                              isLast={false}
                            />
                            <div className="px-3 pb-2 flex flex-wrap justify-end gap-1.5">
                              <AtriumButton
                                type="button"
                                variant="outline"
                                size="xs"
                                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                                onClick={() => {
                                  const token = `ATRIUM:INV:QTC:${q.leaseId || lease.id}:${q.quittanceNumber}`;
                                  setQuittancePrintPage({
                                    id: q.id,
                                    title: isAr ? 'وصل إيجار موثق' : isEn ? 'Certified Rent Receipt' : 'Quittance de Loyer Certifiée',
                                    subtitle: `${q.quittanceNumber} · ${q.propertyTitle}`,
                                    badgeText: formatMoney(q.totalCollectedDzd, businessCurrency),
                                    sections: [
                                      {
                                        rows: [
                                          { label: isAr ? 'المستأجر' : 'Locataire', value: q.tenantName },
                                          { label: isAr ? 'المالك' : 'Propriétaire', value: q.ownerName },
                                          { label: isAr ? 'الفترة' : 'Période', value: `${q.periodMonth}/${q.periodYear}` },
                                          { label: isAr ? 'الإيجار + الأعباء' : 'Loyer + Charges', value: formatMoney(q.amountDueDzd ?? (q.rentAmountDzd + q.chargesDzd), businessCurrency) },
                                          { label: isAr ? 'الطابع الجبائي' : 'Timbre Fiscal', value: formatMoney(q.timbreFiscalDzd, businessCurrency) },
                                          { label: isAr ? 'الصافي المحصل' : 'Total Encaissé', value: formatMoney(q.totalCollectedDzd, businessCurrency) },
                                        ],
                                      },
                                    ],
                                    qrValue: token,
                                    verifyUrl: buildVerificationUrl(token),
                                    barcodeValue: q.quittanceNumber,
                                    barcodeFormat: 'code128',
                                    signatureLeft: isAr ? 'توقيع المستأجر' : 'Signature Locataire',
                                    signatureRight: isAr ? 'ختم الوكالة' : 'Cachet Agence',
                                  });
                                }}
                              >
                                {isAr ? 'طباعة / QR' : isEn ? 'Print / QR' : 'Imprimer / QR'}
                              </AtriumButton>
                              {!isReadOnlyAuditor && q.paymentStatus === 'Partial' && (q.remainingDueDzd || 0) > 0 && (
                                <AtriumButton
                                  type="button"
                                  variant="secondary"
                                  size="xs"
                                  icon={<Wallet size={16} strokeWidth={2} aria-hidden="true" />}
                                  onClick={() => {
                                    setQuittanceForPartial(q);
                                    setPartialAmountDzd(String(q.remainingDueDzd || 0));
                                    setPartialMethod(q.paymentMethod || 'BaridiMob');
                                  }}
                                >
                                  {isAr ? 'تحصيل الباقي' : isEn ? 'Collect Balance' : 'Encaisser Reliquat'}
                                </AtriumButton>
                              )}
                            </div>
                          </div>
                        ))}
                      </InspectorCard>
                    )}
                  </InspectorSection>
                  {!isReadOnlyAuditor && (
                    <InspectorSection index={2}>
                      <InspectorWideButton
                        label={isAr ? 'تحصيل وإصدار مخالصة' : 'Encaisser Loyer & Émettre Quittance'}
                        icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        onClick={() => handleEmitReceipt(lease)}
                      />
                    </InspectorSection>
                  )}
                </>
              )}
            </div>
          );
        }}
      />

      <RealEstateLeaseModal
        isOpen={isLeaseModalOpen}
        onClose={() => setIsLeaseModalOpen(false)}
        properties={properties}
        existingLeases={leases}
        onSave={(newLease) => {
          addLease(newLease);
          setIsLeaseModalOpen(false);
        }}
      />

      <QuittanceModal
        isOpen={isQuittanceModalOpen}
        onClose={() => {
          setIsQuittanceModalOpen(false);
          setLeaseForQuittance(null);
        }}
        leases={leases}
        selectedLease={leaseForQuittance || selectedLease}
        existingQuittances={quittances}
        onSave={(newQ) => {
          addQuittance(newQ);
          setIsQuittanceModalOpen(false);
          setLeaseForQuittance(null);
        }}
      />

      <KineticModalShell
        isOpen={Boolean(leaseForIndexation)}
        onClose={() => setLeaseForIndexation(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'مراجعة / تعديل الإيجار' : isEn ? 'Rent Indexation' : 'Révision / Indexation du Loyer'}
      >
        <div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {isAr ? 'مراجعة / تعديل الإيجار' : isEn ? 'Rent Indexation' : 'Révision / Indexation du Loyer'}
            </h2>
            <button
              type="button"
              onClick={() => setLeaseForIndexation(null)}
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          {leaseForIndexation && (
            <>
              <form id="lease-indexation-form" onSubmit={handleApplyIndexation} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--atr-divider)] tabular-nums">
                  <span className="font-semibold text-[var(--ink)] truncate">{leaseForIndexation.propertyTitle}</span>
                  <span className="t-label font-semibold text-[var(--brand-text)] shrink-0">
                    {formatMoney(leaseForIndexation.monthlyRentDzd, businessCurrency)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    type="number"
                    step={0.5}
                    label={isAr ? 'نسبة الزيادة (%)' : 'Taux Indexation (%)'}
                    value={indexRatePct}
                    onChange={setIndexRatePct}
                    required
                  />
                  <LabelInput
                    type="date"
                    label={isAr ? 'تاريخ التطبيق' : "Date d'application"}
                    value={indexDate}
                    onChange={setIndexDate}
                    required
                  />
                </div>
                <LabelInput
                  label={isAr ? 'ملاحظة / المرجع' : 'Note / Clause'}
                  value={indexNote}
                  onChange={setIndexNote}
                  placeholder="Révision annuelle convenue"
                />
              </form>
              <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setLeaseForIndexation(null)}>
                  {isAr ? 'إلغاء' : 'Annuler'}
                </AtriumButton>
                <AtriumButton type="submit" form="lease-indexation-form" variant="primary" size="sm">
                  {isAr ? 'تطبيق المراجعة' : 'Appliquer Révision'}
                </AtriumButton>
              </div>
            </>
          )}
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(quittanceForPartial)}
        onClose={() => setQuittanceForPartial(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'تحصيل دفعة إيجار متبقية' : isEn ? 'Collect Partial Rent Balance' : 'Encaisser Reliquat de Loyer'}
      >
        <div dir={isAr ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {isAr ? 'تحصيل دفعة إيجار متبقية' : isEn ? 'Collect Partial Rent Balance' : 'Encaisser Reliquat de Loyer'}
            </h2>
            <button
              type="button"
              onClick={() => setQuittanceForPartial(null)}
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          {quittanceForPartial && (
            <>
              <form id="partial-quittance-form" onSubmit={handleSubmitPartialPay} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--atr-divider)] tabular-nums">
                  <span className="font-semibold text-[var(--ink)]">{quittanceForPartial.quittanceNumber}</span>
                  <span className="t-label font-semibold text-[var(--brand-text)]">
                    {isAr ? 'المتبقي:' : 'Reste dû:'} {formatMoney(quittanceForPartial.remainingDueDzd || 0, businessCurrency)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput
                    type="number"
                    label={isAr ? `المبلغ المحصل (${businessCurrency})` : `Montant Encaissé (${businessCurrency})`}
                    value={partialAmountDzd}
                    onChange={setPartialAmountDzd}
                    required
                  />
                  <LabelSelect
                    label={isAr ? 'طريقة الدفع' : 'Mode de Règlement'}
                    value={partialMethod}
                    onChange={(v) => setPartialMethod(v as RentalQuittanceRecord['paymentMethod'])}
                    options={[
                      { value: 'BaridiMob', label: 'BaridiMob' },
                      { value: 'Virement', label: 'Virement' },
                      { value: 'Cheque', label: 'Chèque' },
                      { value: 'Cash', label: 'Espèces (Timbre)' },
                    ]}
                  />
                </div>
              </form>
              <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setQuittanceForPartial(null)}>
                  {isAr ? 'إلغاء' : 'Annuler'}
                </AtriumButton>
                <AtriumButton type="submit" form="partial-quittance-form" variant="primary" size="sm">
                  {isAr ? 'تأكيد التحصيل' : 'Valider Versement'}
                </AtriumButton>
              </div>
            </>
          )}
        </div>
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(quittancePrintPage)}
        onClose={() => setQuittancePrintPage(null)}
        language={language}
        format="a4"
        title={quittancePrintPage?.title || 'Quittance de Loyer'}
        subtitle={quittancePrintPage?.subtitle}
        pages={quittancePrintPage ? [quittancePrintPage] : []}
      />
    </div>
  );
};
