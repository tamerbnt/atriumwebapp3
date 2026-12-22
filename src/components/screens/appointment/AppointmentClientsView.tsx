import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  User,
  UserPlus,
  Scissors,
  Calendar,
  Plus,
  Star,
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Building2,
  Eye,
  Trash2,
  Phone,
  Edit2,
  MessageCircle,
  Package,
  FileCheck2,
  Sparkles,
  QrCode,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentMembersFromState,
  selectCurrentAppointmentsFromState,
  selectCurrentSalesFromState,
  selectCurrentSalonHammamSessionsFromState,
  selectCurrentStaffFromState,
  selectCurrentBranchFromState,
  selectCurrentSalonLoyaltyLedgerFromState,
  selectCurrentSalonPrepaidPackagesFromState,
  selectCurrentSalonGiftCardsFromState,
  selectCurrentSalonConsentFormsFromState,
  selectCurrentCrmCredentialsFromState,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { Member } from '../../../types/index';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { formatMoney } from '../../../utils/rules';
import { buildWhatsappBookingUrl, normalizeSalonMemberRecord } from '../../../utils/appointmentDepth';
import { AppointmentModal } from '../../modals/AppointmentModal';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { buildClientQrPassPayload, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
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
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

interface AppointmentClientsViewProps {
  onAddMember?: () => void;
  onEditMember?: (member: Member) => void;
}

type ClientSegmentFilter = 'all' | 'vip' | 'walkin' | 'allergies';

export const AppointmentClientsView: React.FC<AppointmentClientsViewProps> = React.memo(
  ({ onAddMember, onEditMember }) => {
    const {
      members,
      appointments,
      sales,
      hammamSessions,
      staff,
      loyaltyLedger,
      prepaidPackages,
      giftCards,
      consentForms,
      branches,
      currentBranch,
      crmCredentials,
      language,
      isSyncing,
      networkMode,
      lastSyncedAt,
      isSyncTimeout,
    } = useAtriumSelector(
      (s) => ({
        members: selectCurrentMembersFromState(s),
        appointments: selectCurrentAppointmentsFromState(s),
        sales: selectCurrentSalesFromState(s),
        hammamSessions: selectCurrentSalonHammamSessionsFromState(s),
        staff: selectCurrentStaffFromState(s),
        loyaltyLedger: selectCurrentSalonLoyaltyLedgerFromState(s),
        prepaidPackages: selectCurrentSalonPrepaidPackagesFromState(s),
        giftCards: selectCurrentSalonGiftCardsFromState(s),
        consentForms: selectCurrentSalonConsentFormsFromState(s),
        branches: s.branches,
        currentBranch: selectCurrentBranchFromState(s),
        crmCredentials: selectCurrentCrmCredentialsFromState(s),
        language: s.language,
        isSyncing: s.isSyncing,
        networkMode: s.networkMode || 'online',
        lastSyncedAt: s.lastSyncedAt,
        isSyncTimeout: s.isSyncTimeout || false,
      }),
      shallowEqualObjects
    );

    const { updateMember, deleteMember, retryCloudSync, upsertCrmCredential, revokeCrmCredential } = useAtriumActions();
    const businessCurrency = useBusinessCurrency();
    const isReadOnlyAuditor = useIsReadOnlyAuditor();
    const isAr = language === 'ar';
    const isEn = language === 'en';

    const [isNewBookingModalOpen, setIsNewBookingModalOpen] = useState(false);
    const [bookingClientId, setBookingClientId] = useState<string | undefined>(undefined);
    const [smartPassClient, setSmartPassClient] = useState<Member | null>(null);
    const [bulkSmartPassClients, setBulkSmartPassClients] = useState<Member[] | null>(null);
    const [segmentFilter, setSegmentFilter] = useState<ClientSegmentFilter>('all');
    const [selectedStylistFilter, setSelectedStylistFilter] = useState('All');
    const [selectedHairFilter, setSelectedHairFilter] = useState('All');
    const [branchFilter, setBranchFilter] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
    const displayViewMode = viewTransition.settledTab;
    const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
    const [sortBy, setSortBy] = useState('name');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

    const [selectedClientIds, setSelectedClientIds] = useState<Set<string>>(() => new Set());
    const [pinnedClientIds, setPinnedClientIds] = useState<Set<string>>(() => new Set());
    const [inspectingClient, setInspectingClient] = useState<Member | null>(null);
    const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
    const [editingFormulaId, setEditingFormulaId] = useState<string | null>(null);
    const [newFormulaText, setNewFormulaText] = useState('');
    const [newFormulaStylist, setNewFormulaStylist] = useState(() => staff[0]?.fullName || '');
    const [newFormulaNotes, setNewFormulaNotes] = useState('');

    const filterButtonRef = useRef<HTMLButtonElement | null>(null);
    const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

    const salonClients = useMemo(() => members.map(normalizeSalonMemberRecord), [members]);

    useEffect(() => {
      const handleFocus = (e: Event) => {
        const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
        const targetId = detail?.clientId || detail?.entityId;
        if (!targetId) return;
        const found = salonClients.find((c) => c.id === targetId);
        if (found) {
          setSearchQuery('');
          setSegmentFilter('all');
          setSelectedStylistFilter('All');
          setSelectedHairFilter('All');
          setBranchFilter('All');
          setInspectingClient(found);
        }
      };
      window.addEventListener('atrium:focus-client-id', handleFocus);
      return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
    }, [salonClients]);

    const salonStylists = useMemo(() => staff, [staff]);
    const defaultStylistFallback = staff[0]?.fullName || '—';

    const metrics = useMemo(() => {
      const totalClients = salonClients.length;
      const vipCount = salonClients.filter(
        (c) => c.segmentData?.isVip || c.membershipPlanName === 'VIP'
      ).length;
      const walkinCount = salonClients.filter(
        (c) => c.clientType === 'walkin' || c.segmentData?.isWalkIn
      ).length;
      const allergiesCount = salonClients.filter(
        (c) => c.segmentData?.allergies && c.segmentData.allergies.length > 0
      ).length;
      const totalFormulasCount = salonClients.reduce(
        (sum, c) => sum + (c.segmentData?.colorFormulas?.length || 0),
        0
      );
      const totalLifetimeSpend = salonClients.reduce(
        (sum, c) => sum + (c.segmentData?.lifetimeSpent || 0),
        0
      );
      const branchCounts = new Map<string, number>();
      salonClients.forEach((c) => {
        const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
        branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      });
      return {
        totalClients,
        vipCount,
        walkinCount,
        allergiesCount,
        totalFormulasCount,
        totalLifetimeSpend,
        vipRatio: totalClients > 0 ? Math.round((vipCount / totalClients) * 100) : 0,
        branchOptionsWithCounts: Array.from(branchCounts.entries()).map(([name, count]) => ({
          value: name,
          label: name,
          count,
        })),
      };
    }, [salonClients, branchesById, currentBranch, language]);

    const filteredClients = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return salonClients.filter((client) => {
        if (
          segmentFilter === 'vip' &&
          !client.segmentData?.isVip &&
          client.membershipPlanName !== 'VIP'
        ) {
          return false;
        }
        if (
          segmentFilter === 'walkin' &&
          client.clientType !== 'walkin' &&
          !client.segmentData?.isWalkIn &&
          !client.fullName.toLowerCase().includes('passage')
        ) {
          return false;
        }
        if (
          segmentFilter === 'allergies' &&
          (!client.segmentData?.allergies || client.segmentData.allergies.length === 0)
        ) {
          return false;
        }
        if (
          selectedStylistFilter !== 'All' &&
          client.segmentData?.preferredStylistName !== selectedStylistFilter
        ) {
          return false;
        }
        if (selectedHairFilter !== 'All' && client.segmentData?.hairType !== selectedHairFilter) {
          return false;
        }
        if (branchFilter !== 'All') {
          const bName = resolveRecordBranch(client, branchesById, currentBranch, language).name;
          if (bName !== branchFilter) return false;
        }
        if (q) {
          const bName = resolveRecordBranch(client, branchesById, currentBranch, language).name.toLowerCase();
          const matchesName = client.fullName.toLowerCase().includes(q);
          const matchesPhone = (client.phoneNumber || '').toLowerCase().includes(q);
          const matchesAllergies = (client.segmentData?.allergies || []).some((a: string) =>
            a.toLowerCase().includes(q)
          );
          const matchesFormula = (client.segmentData?.colorFormulas || []).some((f: any) =>
            String(f.formula).toLowerCase().includes(q)
          );
          if (!matchesName && !matchesPhone && !matchesAllergies && !matchesFormula && !bName.includes(q)) {
            return false;
          }
        }
        return true;
      });
    }, [
      salonClients,
      segmentFilter,
      selectedStylistFilter,
      selectedHairFilter,
      branchFilter,
      searchQuery,
      branchesById,
      currentBranch,
      language,
    ]);

    const sortedClients = useMemo(() => {
      const sign = sortDir === 'asc' ? 1 : -1;
      return [...filteredClients].sort((a, b) => {
        const aPinned = pinnedClientIds.has(a.id) ? 0 : 1;
        const bPinned = pinnedClientIds.has(b.id) ? 0 : 1;
        if (aPinned !== bPinned) return aPinned - bPinned;
        if (sortBy === 'stylist') {
          return (
            (a.segmentData?.preferredStylistName || '').localeCompare(
              b.segmentData?.preferredStylistName || ''
            ) * sign
          );
        }
        if (sortBy === 'visits') {
          return ((a.segmentData?.totalVisits || 1) - (b.segmentData?.totalVisits || 1)) * sign;
        }
        if (sortBy === 'spent') {
          return ((a.segmentData?.lifetimeSpent || 0) - (b.segmentData?.lifetimeSpent || 0)) * sign;
        }
        if (sortBy === 'branch') {
          const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
          const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
          return ba.localeCompare(bb) * sign;
        }
        return a.fullName.localeCompare(b.fullName) * sign;
      });
    }, [filteredClients, pinnedClientIds, sortBy, sortDir, branchesById, currentBranch, language]);

    const handleResetFilters = useCallback(() => {
      setSegmentFilter('all');
      setSelectedStylistFilter('All');
      setSelectedHairFilter('All');
      setBranchFilter('All');
      setSearchQuery('');
      setIsFilterModalOpen(false);
    }, []);

    const hasActiveAdvancedFilters =
      selectedStylistFilter !== 'All' || selectedHairFilter !== 'All' || branchFilter !== 'All';
    const activeFiltersCount =
      (selectedStylistFilter !== 'All' ? 1 : 0) +
      (selectedHairFilter !== 'All' ? 1 : 0) +
      (branchFilter !== 'All' ? 1 : 0);

    const handleTogglePin = useCallback((idOrItem: any) => {
      const clientId = typeof idOrItem === 'string' ? idOrItem : idOrItem?.id;
      if (!clientId) return;
      setPinnedClientIds((prev) => {
        const next = new Set(prev);
        if (next.has(clientId)) next.delete(clientId);
        else next.add(clientId);
        return next;
      });
    }, []);

    const handleBatchSetVIP = useCallback(() => {
      if (isReadOnlyAuditor) return;
      const count = selectedClientIds.size;
      if (count === 0) return;
      runUndoBatch(
        {
          vertical: 'appointment_service',
          operationType: 'bulk',
          affectedCount: count,
          summary: isAr
            ? `ترقية VIP (${count})`
            : isEn
            ? `Promote VIP (${count})`
            : `Promotion VIP (${count})`,
        },
        () => {
          selectedClientIds.forEach((id) => {
            const client = salonClients.find((c) => c.id === id);
            if (client) {
              updateMember(id, {
                membershipPlanName: 'VIP',
                clientType: 'vip',
                segmentData: { ...client.segmentData, isVip: true },
              });
            }
          });
        }
      );
      setSelectedClientIds(new Set());
    }, [isReadOnlyAuditor, selectedClientIds, salonClients, updateMember, isAr, isEn]);

    const handleBatchDelete = useCallback(() => {
      if (isReadOnlyAuditor) return;
      const count = selectedClientIds.size;
      if (count === 0) return;
      runUndoBatch(
        {
          vertical: 'appointment_service',
          operationType: 'bulk',
          affectedCount: count,
          summary: isAr
            ? `حذف ملفات (${count})`
            : isEn
            ? `Remove clients (${count})`
            : `Suppression dossiers (${count})`,
        },
        () => {
          selectedClientIds.forEach((id) => deleteMember(id));
        }
      );
      setSelectedClientIds(new Set());
    }, [isReadOnlyAuditor, selectedClientIds, deleteMember, isAr, isEn]);

    const handleAddOrUpdateFormula = useCallback(
      (e: React.FormEvent) => {
        e.preventDefault();
        if (isReadOnlyAuditor || !inspectingClient || !newFormulaText.trim()) return;
        const existingFormulas = inspectingClient.segmentData?.colorFormulas || [];
        const updatedFormulas = editingFormulaId
          ? existingFormulas.map((f: any) =>
              f.id === editingFormulaId
                ? {
                    ...f,
                    formula: newFormulaText.trim(),
                    stylist: newFormulaStylist,
                    notes: newFormulaNotes.trim() || undefined,
                  }
                : f
            )
          : [
              {
                id: `form_${Date.now()}`,
                date: new Date().toISOString().split('T')[0],
                formula: newFormulaText.trim(),
                stylist: newFormulaStylist,
                notes: newFormulaNotes.trim() || undefined,
              },
              ...existingFormulas,
            ];
        const nextSeg = { ...inspectingClient.segmentData, colorFormulas: updatedFormulas };
        updateMember(inspectingClient.id, { segmentData: nextSeg });
        setInspectingClient({ ...inspectingClient, segmentData: nextSeg });
        setEditingFormulaId(null);
        setNewFormulaText('');
        setNewFormulaNotes('');
      },
      [isReadOnlyAuditor, inspectingClient, editingFormulaId, newFormulaText, newFormulaStylist, newFormulaNotes, updateMember]
    );

    const handleDeleteFormula = useCallback(
      (formulaId: string) => {
        if (isReadOnlyAuditor || !inspectingClient) return;
        const updatedFormulas = (inspectingClient.segmentData?.colorFormulas || []).filter(
          (f: any) => f.id !== formulaId
        );
        const nextSeg = { ...inspectingClient.segmentData, colorFormulas: updatedFormulas };
        updateMember(inspectingClient.id, { segmentData: nextSeg });
        setInspectingClient({ ...inspectingClient, segmentData: nextSeg });
        if (editingFormulaId === formulaId) {
          setEditingFormulaId(null);
          setNewFormulaText('');
          setNewFormulaNotes('');
        }
      },
      [isReadOnlyAuditor, inspectingClient, editingFormulaId, updateMember]
    );

    const handleExportCSV = useCallback(() => {
      const headers = [
        isAr ? 'الاسم الكامل' : 'Nom Complet',
        isAr ? 'الهاتف' : 'Téléphone',
        'Email',
        isAr ? 'نوع الشعر' : 'Type Cheveux',
        isAr ? 'المصففة' : 'Styliste Attitré',
        isAr ? 'الزيارات' : 'Visites',
        isAr ? 'الإجمالي' : 'Total Dépensé',
        isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        'QR Token',
        'Barcode EAN-13',
        'NFC UID',
      ];
      const rows = sortedClients.map((c) => {
        const activeCreds = crmCredentials.filter((cr) => cr.entityId === c.id && cr.status === 'active');
        const qr = c.qrToken || activeCreds.find((cr) => cr.credentialType === 'qr')?.credentialValue || buildClientQrPassPayload({ vertical: 'appointment_service', clientId: c.id, businessId: c.businessId });
        const barcode = c.cardNumber || activeCreds.find((cr) => cr.credentialType === 'barcode_ean13' || cr.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(c.id.replace(/\D/g, '').slice(-9) || c.id);
        const nfc = c.nfcUid || activeCreds.find((cr) => cr.credentialType === 'nfc_uid')?.credentialValue || '';
        return [
          c.fullName,
          c.phoneNumber || '',
          c.email || '',
          c.segmentData?.hairType || '—',
          c.segmentData?.preferredStylistName || defaultStylistFallback,
          c.segmentData?.totalVisits || 1,
          c.segmentData?.lifetimeSpent || 0,
          resolveRecordBranch(c, branchesById, currentBranch, language).name,
          qr,
          barcode,
          nfc,
        ];
      });
      downloadCsvSafe(`atrium-salon-clients-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }, [sortedClients, crmCredentials, defaultStylistFallback, isAr, isEn, branchesById, currentBranch, language]);

    const statusOptions = useMemo(
      () => [
        { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: salonClients.length },
        { value: 'vip', label: 'VIP', count: metrics.vipCount },
        { value: 'walkin', label: isAr ? 'زائر عابر' : isEn ? 'Walk-in' : 'Sans RDV', count: metrics.walkinCount },
        { value: 'allergies', label: isAr ? 'الحساسيات' : isEn ? 'Alerts' : 'Allergies', count: metrics.allergiesCount },
      ],
      [isAr, isEn, salonClients.length, metrics.vipCount, metrics.walkinCount, metrics.allergiesCount]
    );

    const filterSections = useMemo<KineticFilterSection[]>(
      () => [
        {
          id: 'branch',
          label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
          value: branchFilter,
          onChange: setBranchFilter,
          kind: 'tiles',
          columns: 2,
          options: [
            {
              value: 'All',
              label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes les branches',
              count: salonClients.length,
            },
            ...metrics.branchOptionsWithCounts,
          ],
        },
        {
          id: 'stylist',
          label: isAr ? 'المصففة المفضلة' : isEn ? 'Preferred Stylist' : 'Styliste attitré',
          value: selectedStylistFilter,
          onChange: setSelectedStylistFilter,
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الجميع' : isEn ? 'All Stylists' : 'Toutes stylistes' },
            ...salonStylists.map((s) => ({ value: s.fullName, label: s.fullName })),
          ],
        },
        {
          id: 'hair',
          label: isAr ? 'نوع الشعر' : isEn ? 'Hair Type' : 'Nature de cheveux',
          value: selectedHairFilter,
          onChange: setSelectedHairFilter,
          kind: 'tiles',
          columns: 2,
          options: [
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous types' },
            { value: 'Lisse', label: 'Lisse' },
            { value: 'Ondulé', label: 'Ondulé' },
            { value: 'Bouclé', label: 'Bouclé' },
            { value: 'Frisé', label: 'Frisé' },
          ],
        },
        {
          id: 'segment',
          label: isAr ? 'التصنيف' : isEn ? 'Segment' : 'Segment',
          value: segmentFilter,
          onChange: (val) => setSegmentFilter(val as ClientSegmentFilter),
          kind: 'segmented',
          options: statusOptions,
        },
      ],
      [
        isAr,
        isEn,
        branchFilter,
        salonClients.length,
        metrics.branchOptionsWithCounts,
        selectedStylistFilter,
        salonStylists,
        selectedHairFilter,
        segmentFilter,
        statusOptions,
      ]
    );

    const activeChips = useMemo<ActiveFilterChip[]>(() => {
      const chips: ActiveFilterChip[] = [];
      if (branchFilter !== 'All') chips.push({ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') });
      if (selectedStylistFilter !== 'All') {
        chips.push({ key: 'stylist', label: selectedStylistFilter, onRemove: () => setSelectedStylistFilter('All') });
      }
      if (selectedHairFilter !== 'All') {
        chips.push({ key: 'hair', label: selectedHairFilter, onRemove: () => setSelectedHairFilter('All') });
      }
      return chips;
    }, [branchFilter, selectedStylistFilter, selectedHairFilter]);

    const columns: ColumnDefinition<Member>[] = useMemo(
      () => [
        {
          key: 'name',
          header: isAr ? 'الزبونة والهاتف' : isEn ? 'Client & Contact' : 'Cliente & Contact',
          sortable: true,
          renderCell: (client) => {
            const isVip = client.segmentData?.isVip || client.membershipPlanName === 'VIP';
            const isWalkIn = client.clientType === 'walkin' || client.segmentData?.isWalkIn;
            const hasAllergies = client.segmentData?.allergies && client.segmentData.allergies.length > 0;
            return (
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[var(--pod)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0">
                  {client.fullName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="t-label font-semibold text-[var(--ink)] truncate">
                      {client.fullName}
                    </span>
                    {isVip && (
                      <span className="px-2 py-0.5 rounded-[var(--r-check,6px)] t-cap font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        VIP
                      </span>
                    )}
                    {isWalkIn && (
                      <span className="px-2 py-0.5 rounded-[var(--r-check,6px)] t-cap font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                        {isAr ? 'عابر' : isEn ? 'Walk-in' : 'Sans RDV'}
                      </span>
                    )}
                    {hasAllergies && (
                      <span className="px-2 py-0.5 rounded-[var(--r-check,6px)] t-cap font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center gap-0.5">
                        <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <span className="t-cap text-[var(--muted)] tabular-nums truncate block">
                    {client.phoneNumber || '—'} · {Number(client.segmentData?.loyaltyPoints || 0)} pts
                  </span>
                </div>
              </div>
            );
          },
        },
        {
          key: 'diagnostic',
          header: isAr ? 'التشخيص والوصفة' : isEn ? 'Diagnostic & Formula' : 'Diagnostic & Formule',
          sortable: false,
          renderCell: (client) => {
            const seg = client.segmentData;
            const lastFormula = seg?.colorFormulas?.[0]?.formula;
            const hairSummary = [seg?.hairType, seg?.hairLength].filter(Boolean).join(' · ') || '—';
            return (
              <div className="min-w-0">
                <span className="t-small font-semibold text-[var(--ink)] block truncate">
                  {hairSummary}
                </span>
                <span className="t-cap tabular-nums text-[var(--muted)] truncate block">
                  {lastFormula || seg?.scalpCondition || '—'}
                </span>
              </div>
            );
          },
        },
        {
          key: 'stylist',
          header: isAr ? 'المصففة' : isEn ? 'Stylist' : 'Styliste',
          sortable: true,
          renderCell: (client) => (
            <div className="flex items-center gap-2 t-cap text-[var(--ink)] min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><User size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate font-medium">
                {client.segmentData?.preferredStylistName || defaultStylistFallback}
              </span>
            </div>
          ),
        },
        {
          key: 'spent',
          header: isAr ? 'الإنفاق التراكمي' : isEn ? 'Spend & Visits' : 'Cumul & Visites',
          sortable: true,
          renderCell: (client) => (
            <div className="tabular-nums">
              <span className="t-small font-semibold tabular-nums text-[var(--brand-text)] block">
                {formatMoney(client.segmentData?.lifetimeSpent || 0, businessCurrency)}
              </span>
              <span className="t-cap text-[var(--muted)] block">
                {client.segmentData?.totalVisits || client.remainingSessions || 0} visites
              </span>
            </div>
          ),
        },
        {
          key: 'branch',
          header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
          sortable: true,
          renderCell: (client) => (
            <span className="t-small font-medium text-[var(--ink)] truncate block">
              {resolveRecordBranch(client, branchesById, currentBranch, language).name}
            </span>
          ),
        },
      ],
      [isAr, isEn, branchesById, currentBranch, language, defaultStylistFallback, businessCurrency]
    );

    const getRowMeta = useCallback(
      (client: Member): Partial<KineticRowData> => {
        const isVip = Boolean(client.segmentData?.isVip || client.membershipPlanName === 'VIP');
        const hasAllergies = Boolean(client.segmentData?.allergies && client.segmentData.allergies.length > 0);
        const branch = resolveRecordBranch(client, branchesById, currentBranch, language);
        const lastFormula = client.segmentData?.colorFormulas?.[0]?.formula;
        const hairSummary = [client.segmentData?.hairType, client.segmentData?.hairLength].filter(Boolean).join(' · ') || '—';
        return {
          subline: `${client.phoneNumber || '—'} · ${client.segmentData?.preferredStylistName || defaultStylistFallback}`,
          categoryLabel: isVip ? 'VIP LOUNGE' : client.segmentData?.hairType || 'Standard',
          statusLabel: hasAllergies
            ? isAr ? 'حساسية' : isEn ? 'Allergy Alert' : 'Alerte Allergie'
            : isVip
            ? 'VIP'
            : isAr ? 'نشطة' : isEn ? 'Active' : 'Active',
          statusVariant: hasAllergies ? 'blocked' : isVip ? 'warning' : 'active',
          metricPrimary: formatMoney(client.segmentData?.lifetimeSpent || 0, businessCurrency),
          metricSecondary: `${client.segmentData?.totalVisits || 0} ${isAr ? 'زيارات' : 'visites'}`,
          detailCol1: {
            heading: isAr ? 'بيانات الاتصال' : isEn ? 'Contact & Branch' : 'Contact & Salon',
            primaryText: client.phoneNumber || '—',
            secondaryText: client.email || '—',
            tertiaryText: branch.name,
          },
          detailCol2: {
            heading: isAr ? 'التشخيص والوصفة' : isEn ? 'Diagnostic & Formula' : 'Diagnostic Capillaire',
            primaryText: hairSummary,
            secondaryText: lastFormula || client.segmentData?.scalpCondition || '—',
          },
          detailCol3: {
            heading: isAr ? 'المصففة والتنبيهات' : isEn ? 'Stylist & Alerts' : 'Styliste & Préférences',
            primaryText: client.segmentData?.preferredStylistName || defaultStylistFallback,
            secondaryText: hasAllergies
              ? `⚠️ ${client.segmentData?.allergies?.join(', ')}`
              : client.segmentData?.preferredDrink || '—',
          },
        };
      },
      [branchesById, currentBranch, language, isAr, isEn, defaultStylistFallback, businessCurrency]
    );

    const getFanActions = useCallback(
      (client: Member): KineticRowFanAction[] => [
        ...(!isReadOnlyAuditor
          ? [
              {
                id: 'book',
                label: isAr ? 'حجز موعد' : isEn ? 'Book' : 'Prendre RDV',
                icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => {
                  setBookingClientId(client.id);
                  setIsNewBookingModalOpen(true);
                },
              },
            ]
          : []),
        {
          id: 'view',
          label: isAr ? 'معاينة' : isEn ? 'Inspect' : 'Dossier',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: (e) => {
            setDrawerOpenerEl(e.currentTarget);
            setInspectingClient(client);
          },
        },
        ...(!isReadOnlyAuditor
          ? [
              {
                id: 'del',
                label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                isDanger: true,
                onClick: () => {
                  deleteMember(client.id);
                  if (inspectingClient?.id === client.id) setInspectingClient(null);
                },
              },
            ]
          : []),
      ],
      [isReadOnlyAuditor, isAr, isEn, deleteMember, inspectingClient?.id]
    );

    const getDetailActions = useCallback(
      (client: Member): KineticDetailAction[] => [
        {
          id: 'view',
          label: isAr ? 'فتح الملف' : isEn ? 'Open Dossier' : 'Fiche complète',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => setInspectingClient(client),
        },
        ...(!isReadOnlyAuditor
          ? [
              {
                id: 'book',
                label: isAr ? 'حجز جديد' : isEn ? 'New Booking' : 'Nouveau RDV',
                icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                onClick: () => {
                  setBookingClientId(client.id);
                  setIsNewBookingModalOpen(true);
                },
              },
            ]
          : []),
      ],
      [isReadOnlyAuditor, isAr, isEn]
    );

    const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
      isLoading: isSyncing || networkMode === 'force_skeleton',
      hasCachedData: salonClients.length > 0,
    });

    if (showSkeleton && (salonClients.length === 0 || networkMode === 'force_skeleton')) {
      return (
        <SkeletonCollectionScreen
          kpiCount={3}
          columns={[
            { width: '2.5*', minWidth: '200px' },
            { width: '1.8*', minWidth: '150px' },
            { width: '1.4*', minWidth: '130px' },
            { width: '1.3*', minWidth: '120px' },
            { width: '1.2*', minWidth: '110px' },
          ]}
          viewMode={viewMode}
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          onRetry={retryCloudSync || retry}
        />
      );
    }

    return (
      <div className="w-full space-y-6 animate-in fade-in duration-200 relative">
        <ScreenHeaderBar
          icon={<Scissors size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'العملاء' : 'Clients'}
          secondaryActions={
            !isReadOnlyAuditor && onAddMember ? (
              <AtriumButton
                variant="secondary"
                size="md"
                icon={<UserPlus size={16} strokeWidth={2} aria-hidden="true" />}
                data-guide-action="add-member"
                onClick={onAddMember}
              >
                {isAr ? 'عميل جديد' : isEn ? 'New Client' : 'Nouveau Client'}
              </AtriumButton>
            ) : undefined
          }
          primaryAction={
            !isReadOnlyAuditor
              ? {
                  label: isAr ? 'حجز موعد' : isEn ? 'Book Appointment' : 'Prendre RDV',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 'book-appointment',
                  onClick: () => {
                    setBookingClientId(undefined);
                    setIsNewBookingModalOpen(true);
                  },
                }
              : undefined
          }
        />

        <ScreenKpiBanner
          heading={isAr ? 'ملفات الزبونات والوصفات' : isEn ? 'Client Dossiers & VIP Loyalty' : 'Dossiers Clientes & Fidélité VIP'}
          language={language}
          primaryCard={{
            label: isAr ? 'زبونات VIP' : isEn ? 'VIP Lounge Clients' : 'Clientes VIP Lounge',
            badgeText: `↗ ${metrics.vipRatio}% VIP`,
            count: metrics.vipCount,
            tone: 'emerald',
            isActive: segmentFilter === 'vip',
            onToggle: () => setSegmentFilter((p) => (p === 'vip' ? 'all' : 'vip')),
          }}
          secondaryCard={{
            label: isAr ? 'تنبيهات الحساسية' : isEn ? 'Allergy & Safety Alerts' : 'Alertes & Sensibilités',
            badgeText: `${metrics.totalFormulasCount} formules`,
            count: metrics.allergiesCount,
            tone: 'terracotta',
            isActive: segmentFilter === 'allergies',
            onToggle: () => setSegmentFilter((p) => (p === 'allergies' ? 'all' : 'allergies')),
          }}
          darkCard={{
            label: isAr ? 'إجمالي إنفاق الزبونات' : isEn ? 'Lifetime Salon Revenue' : 'Volume Recettes Clientes',
            badgePrefix: '',
            badgeCount: metrics.totalClients,
            badgeSuffix: isAr ? 'ملفات' : 'fiches',
            valuePrefix: '',
            valueCount: metrics.totalLifetimeSpend,
            formatValue: (n) => formatMoney(n, businessCurrency),
            caption: `${currentBranch?.name || 'Luxe Spa'} · ${isAr ? 'سجل الصالون' : 'Dossiers Salon'}`,
          }}
        />

        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'سجل الزبونات والتشخيص' : isEn ? 'Client Directory' : 'Dossiers Clientes & Diagnostics'}
            liveRegionText={`${sortedClients.length} clientes`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr
                ? 'بحث بالاسم، الهاتف، الوصفة أو الفرع...'
                : isEn
                ? 'Search client, phone, formula, branch...'
                : 'Rechercher cliente, tel, formule, branche...'
            }
            statusOptions={statusOptions}
            statusValue={segmentFilter}
            onStatusChange={(v) => setSegmentFilter(v as ClientSegmentFilter)}
            hasActiveAdvancedFilters={hasActiveAdvancedFilters}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode}
            onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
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
                preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection<Member>
            items={sortedClients}
            columns={columns}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            keyExtractor={(c) => c.id}
            viewMode={displayViewMode}
            hideToolbar
            openItemId={inspectingClient?.id ?? null}
            isLoading={isSyncing || networkMode === 'force_skeleton'}
            isOffline={networkMode === 'offline'}
            isTimedOut={isSyncTimeout}
            lastSyncedAt={lastSyncedAt}
            onRetrySync={retryCloudSync}
            selectedIds={selectedClientIds}
            onSelectionChange={setSelectedClientIds}
            pinnedIds={pinnedClientIds}
            onPinToggle={handleTogglePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            onItemClick={(client, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectingClient(client);
            }}
            onViewDetails={(client, opener) => {
              setDrawerOpenerEl(opener || null);
              setInspectingClient(client);
            }}
            onEdit={
              !isReadOnlyAuditor
                ? (client, opener) => {
                    if (onEditMember) onEditMember(client);
                    else {
                      setDrawerOpenerEl(opener || null);
                      setInspectingClient(client);
                    }
                  }
                : undefined
            }
            onDelete={
              !isReadOnlyAuditor
                ? (client) => {
                    deleteMember(client.id);
                    if (inspectingClient?.id === client.id) setInspectingClient(null);
                  }
                : undefined
            }
            bulkSecondaryAction={
              !isReadOnlyAuditor
                ? {
                    label: isAr ? 'ترقية VIP' : 'Promouvoir VIP',
                    icon: <Star size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: handleBatchSetVIP,
                    variant: 'warning',
                  }
                : undefined
            }
            bulkCustomActions={[
              {
                id: 'cr80_badges',
                label: isAr ? 'بطاقات CR80' : isEn ? 'CR80 Badges' : 'Badges CR80',
                icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (ids) => {
                  const chosen = salonClients.filter((c) => ids.has(c.id));
                  if (chosen.length > 0) setBulkSmartPassClients(chosen);
                },
              },
            ]}
            onBulkDelete={!isReadOnlyAuditor ? handleBatchDelete : undefined}
            emptyTitle={isAr ? 'لا توجد زبونات' : 'Aucun dossier cliente trouvé'}
            emptyDescription={isAr ? 'جرب تعديل الفلاتر' : 'Ajustez vos critères de recherche ou filtres.'}
            onResetFilters={handleResetFilters}
            hasActiveFilters={hasActiveAdvancedFilters || segmentFilter !== 'all' || searchQuery.trim().length > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>

        <KineticFilterModal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          triggerRef={filterButtonRef}
          language={language}
          displayCount={sortedClients.length}
          entityPluralLabel={isAr ? 'زبونات' : 'clientes'}
          hasActiveFilters={hasActiveAdvancedFilters}
          onResetFilters={handleResetFilters}
          sections={filterSections}
        />

        <KineticSlideOverInspector<Member>
          isOpen={inspectingClient !== null}
          item={inspectingClient}
          allItems={sortedClients}
          keyExtractor={(c) => c.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={inspectingClient?.fullName || ''}
          subtitle={inspectingClient ? `${inspectingClient.phoneNumber || ''} · ${inspectingClient.email || 'Salon'}` : undefined}
          avatarText={inspectingClient ? inspectingClient.fullName.slice(0, 2).toUpperCase() : undefined}
          categoryLabel={inspectingClient?.segmentData?.hairType || 'Salon'}
          branchName={
            inspectingClient
              ? resolveRecordBranch(inspectingClient, branchesById, currentBranch, language).name
              : undefined
          }
          statusLabel={inspectingClient?.segmentData?.isVip ? 'VIP LOUNGE' : 'Standard'}
          statusClassName={
            inspectingClient?.segmentData?.isVip
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
          }
          tabs={[
            { id: 'overview', label: isAr ? 'التشخيص' : isEn ? 'Diagnostic' : 'Diagnostic & Accueil' },
            { id: 'formulas', label: isAr ? 'الوصفات' : isEn ? 'Formulas' : 'Formules Couleur' },
            { id: 'history', label: isAr ? 'الزيارات' : isEn ? 'Visits' : 'Visites & Notes' },
            ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
          ]}
          onClose={() => {
            setInspectingClient(null);
            setEditingFormulaId(null);
            setNewFormulaText('');
            setNewFormulaNotes('');
          }}
          onSelectItem={(c) => {
            setInspectingClient(c);
            setEditingFormulaId(null);
          }}
          holdToDelete={!isReadOnlyAuditor}
          deleteLabel={isAr ? 'حذف' : 'Supprimer'}
          onDelete={
            !isReadOnlyAuditor
              ? (c) => {
                  deleteMember(c.id);
                  setInspectingClient(null);
                }
              : undefined
          }
          renderBody={(client, activeTab) => {
            const nameLower = client.fullName.trim().toLowerCase();
            const clientAppointments = appointments.filter(
              (a) => a.clientId === client.id || (a.clientName && a.clientName.trim().toLowerCase() === nameLower)
            );
            const clientSales = sales.filter(
              (s) => s.memberId === client.id || (s.memberName && s.memberName.trim().toLowerCase() === nameLower)
            );
            const clientHammams = hammamSessions.filter(
              (h) => h.clientId === client.id || (h.clientName && h.clientName.trim().toLowerCase() === nameLower)
            );
            const historyPackages = prepaidPackages.filter(
              (p) => p.clientId === client.id || (p.clientName && p.clientName.trim().toLowerCase() === nameLower)
            );
            const historyGiftCards = giftCards.filter(
              (g) =>
                (g.recipientName && g.recipientName.trim().toLowerCase() === nameLower) ||
                (g.purchaserName && g.purchaserName.trim().toLowerCase() === nameLower)
            );
            const coveredSaleIds = new Set<string>();
            historyPackages.forEach((p) => {
              if (p.saleId) coveredSaleIds.add(p.saleId);
            });
            historyGiftCards.forEach((g) => {
              if (g.saleId) coveredSaleIds.add(g.saleId);
            });
            const unifiedHistory = [
              ...clientAppointments.map((apt) => ({
                id: `apt_${apt.id}`,
                date: apt.date,
                title: apt.serviceName,
                subtitle: `${apt.date} à ${apt.startTime} · ${apt.staffName || 'RDV'} (${apt.status})`,
                amount: apt.price || 0,
              })),
              ...clientSales
                .filter((s) => !s.appointmentId && !coveredSaleIds.has(s.id) && s.status !== 'Voided')
                .map((s) => ({
                  id: `sale_${s.id}`,
                  date: (s.createdAt || '').slice(0, 10),
                  title: s.items?.[0]?.productName || s.notes || 'Ticket Caisse',
                  subtitle: `${(s.createdAt || '').slice(0, 10)} · ${s.source || 'Boutique'} (${s.paymentMethod})`,
                  amount: s.totalAmount || 0,
                })),
              ...clientHammams.map((h) => ({
                id: `ham_${h.id}`,
                date: h.date,
                title: `${h.cabinName} (Hammam)`,
                subtitle: `${h.date} ${h.startTime} · ${h.attendantName || 'Spa'} (${h.status})`,
                amount: Math.round((h.priceCentimes || 0) / 100),
              })),
              ...historyPackages.map((pkg) => ({
                id: `pkg_${pkg.id}`,
                date: (pkg.createdAt || '').slice(0, 10),
                title: `${pkg.packageName} (Forfait)`,
                subtitle: `${(pkg.createdAt || '').slice(0, 10)} · ${pkg.remainingSessions}/${pkg.totalSessions} séances (${pkg.status})`,
                amount: Math.round((pkg.priceCentimes || 0) / 100),
              })),
              ...historyGiftCards.map((gc) => ({
                id: `gc_${gc.id}`,
                date: (gc.createdAt || '').slice(0, 10),
                title: `Carte Cadeau ${gc.code}`,
                subtitle: `${(gc.createdAt || '').slice(0, 10)} · Solde ${formatMoney(Math.round((gc.remainingCentimes || 0) / 100), businessCurrency)} (${gc.status})`,
                amount: Math.round((gc.initialCentimes || 0) / 100),
              })),
            ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

            const allergies = client.segmentData?.allergies || [];
            const formulas = client.segmentData?.colorFormulas || [];
            const branchName = resolveRecordBranch(client, branchesById, currentBranch, language).name;

            if (isPhase2_5Enabled() && activeTab === 'crm360') {
              return (
                <Customer360Panel
                  sourceVertical="appointment_service"
                  entityType="appointment_client"
                  entityId={client.id}
                  partyKind="person"
                  displayName={client.fullName}
                  phone={client.phoneNumber}
                  email={client.email}
                  notes={client.notes}
                />
              );
            }

            if (activeTab === 'formulas') {
              return (
                <>
                  {!isReadOnlyAuditor && (
                    <InspectorSection
                      index={0}
                      title={
                        editingFormulaId
                          ? isAr ? 'تعديل الوصفة' : isEn ? 'Edit Color Formula' : 'Modifier la formulation'
                          : isAr ? 'إضافة وصفة صبغة' : isEn ? 'Add Color Formula' : 'Nouvelle formulation'
                      }
                    >
                      <InspectorCard className="py-4">
                        <form onSubmit={handleAddOrUpdateFormula} className="space-y-3 py-1">
                          <LabelInput
                            field="Formula"
                            label="Formule exacte (dosages, oxydant, patine)"
                            value={newFormulaText}
                            onChange={setNewFormulaText}
                            placeholder="Ex: Base 6.1 (40g) + Oxy 20vol"
                            width="100%"
                            height={40}
                            corner={12}
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <LabelSelect
                              field="Stylist"
                              label="Styliste"
                              value={newFormulaStylist}
                              onChange={setNewFormulaStylist}
                              options={salonStylists.map((s) => ({ value: s.fullName, label: s.fullName }))}
                              height={40}
                              corner={12}
                            />
                            <LabelInput
                              field="Notes"
                              label="Temps de pose"
                              value={newFormulaNotes}
                              onChange={setNewFormulaNotes}
                              placeholder="Pose: 35 min"
                              width="100%"
                              height={40}
                              corner={12}
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <AtriumButton type="submit" variant="primary" size="sm">
                              {editingFormulaId
                                ? isAr ? 'تحديث الوصفة' : isEn ? 'Update Formula' : 'Mettre à jour'
                                : isAr ? 'حفظ الوصفة' : isEn ? 'Save Formula' : 'Enregistrer la Formule'}
                            </AtriumButton>
                            {editingFormulaId && (
                              <AtriumButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setEditingFormulaId(null);
                                  setNewFormulaText('');
                                  setNewFormulaNotes('');
                                }}
                              >
                                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
                              </AtriumButton>
                            )}
                          </div>
                        </form>
                      </InspectorCard>
                    </InspectorSection>
                  )}

                  <InspectorSection index={1} title={`Historique formules (${formulas.length})`}>
                    {formulas.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`apt-form-${client.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<Scissors size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title="Aucune formulation enregistrée"
                          description={isReadOnlyAuditor ? 'Aucune formule enregistrée' : 'Ajoutez le dosage couleur ci-dessus'}
                        />
                      </KineticEmptyStateMotion>
                    ) : (
                      <InspectorCard>
                        {formulas.map((f: any, idx: number, arr: any[]) => (
                          <div key={f.id} className="relative flex items-center justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <InspectorListItem
                                title={f.formula}
                                subtitle={`${f.date} · Styliste: ${f.stylist || '—'}${f.notes ? ` · ${f.notes}` : ''}`}
                                badge={{ label: 'Tech', tone: 'warn' }}
                                isLast={idx === arr.length - 1}
                              />
                            </div>
                            {!isReadOnlyAuditor && (
                              <div className="flex items-center gap-1 pr-2 shrink-0">
                                <button
                                  type="button"
                                  aria-label="Modifier formule"
                                  onClick={() => {
                                    setEditingFormulaId(f.id);
                                    setNewFormulaText(f.formula || '');
                                    setNewFormulaStylist(f.stylist || salonStylists[0]?.fullName || '');
                                    setNewFormulaNotes(f.notes || '');
                                  }}
                                  className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Supprimer formule"
                                  onClick={() => handleDeleteFormula(f.id)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </InspectorCard>
                    )}
                  </InspectorSection>
                </>
              );
            }

            if (activeTab === 'history') {
              return (
                <>
                  <InspectorSection index={0} title="Cumul Dépenses">
                    <InspectorBigStat
                      value={formatMoney(client.segmentData?.lifetimeSpent || 0, businessCurrency)}
                      tone="accent"
                      action={
                        !isReadOnlyAuditor
                          ? {
                              label: isAr ? 'برمجة موعد' : isEn ? 'Schedule Visit' : 'Programmer un Soin',
                              onClick: () => {
                                setBookingClientId(client.id);
                                setInspectingClient(null);
                                setIsNewBookingModalOpen(true);
                              },
                            }
                          : undefined
                      }
                    />
                  </InspectorSection>

                  <InspectorSection index={1} title={`Historique prestations (${unifiedHistory.length})`}>
                    {unifiedHistory.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`apt-hist-${client.id}`}>
                        <EmptyState
                          variant="compact"
                          icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                          title="Aucun rendez-vous récent"
                          description="Premier dossier enregistré"
                        />
                      </KineticEmptyStateMotion>
                    ) : (
                      <InspectorCard>
                        {unifiedHistory.slice(0, 15).map((item, idx, arr) => (
                          <InspectorListItem
                            key={item.id}
                            title={item.title}
                            subtitle={item.subtitle}
                            metaRight={formatMoney(item.amount, businessCurrency)}
                            isLast={idx === arr.length - 1}
                          />
                        ))}
                      </InspectorCard>
                    )}
                  </InspectorSection>

                  <InspectorSection index={2} title="Notes & Préférences">
                    <InspectorNotesField
                      value={client.notes || ''}
                      placeholder="Ajouter une préférence boisson, protocole cuir chevelu..."
                      onSave={
                        !isReadOnlyAuditor
                          ? (txt) => {
                              updateMember(client.id, { notes: txt });
                            }
                          : undefined
                      }
                    />
                  </InspectorSection>
                </>
              );
            }

            const clientLoyaltyEntries = loyaltyLedger.filter((l) => l.clientId === client.id).slice(0, 4);
            const clientPackages = prepaidPackages.filter((p) => p.clientId === client.id);
            const clientConsents = consentForms.filter((c) => c.clientId === client.id);

            return (
              <>
                <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isEn ? 'Quick Actions' : 'Actions rapides'}>
                  <InspectorQuickActions
                    actions={[
                      ...(!isReadOnlyAuditor
                        ? [
                            {
                              id: 'book',
                              label: isAr ? 'حجز موعد' : isEn ? 'Book Care' : 'Nouveau Soin',
                              icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => {
                                setBookingClientId(client.id);
                                setInspectingClient(null);
                                setIsNewBookingModalOpen(true);
                              },
                            },
                            ...(onEditMember
                              ? [
                                  {
                                    id: 'edit',
                                    label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                                    icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                                    onClick: () => {
                                      setInspectingClient(null);
                                      onEditMember(client);
                                    },
                                  },
                                ]
                              : []),
                            {
                              id: 'vip',
                              label: client.segmentData?.isVip ? 'Retirer VIP' : 'Passer VIP',
                              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Star size={16} strokeWidth={2} aria-hidden="true" /></span>,
                              onClick: () => {
                                const nextVip = !client.segmentData?.isVip;
                                const nextSeg = { ...client.segmentData, isVip: nextVip };
                                updateMember(client.id, {
                                  membershipPlanName: nextVip ? 'VIP' : 'Standard',
                                  clientType: nextVip ? 'vip' : 'regular',
                                  segmentData: nextSeg,
                                });
                                setInspectingClient({
                                  ...client,
                                  membershipPlanName: nextVip ? 'VIP' : 'Standard',
                                  clientType: nextVip ? 'vip' : 'regular',
                                  segmentData: nextSeg,
                                });
                              },
                            },
                          ]
                        : []),
                      {
                        id: 'call',
                        label: isAr ? 'نسخ الهاتف' : isEn ? 'Copy Phone' : 'Copier Tél.',
                        icon: <Phone size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          navigator.clipboard?.writeText(client.phoneNumber || '');
                          showToast?.({ type: 'success', title: 'Copié', message: client.phoneNumber || '—' });
                        },
                      },
                      {
                        id: 'smartpass',
                        label: isAr ? 'بطاقة VIP' : isEn ? 'Smart Pass' : 'Carte Fidélité QR',
                        icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => setSmartPassClient(client),
                      },
                    ]}
                  />
                </InspectorSection>

                <InspectorSection index={1} title="Fiche Morpho-Capillaire">
                  <InspectorCard>
                    <InspectorKeyValue label="Nature cheveux" value={client.segmentData?.hairType || '—'} mono={false} />
                    <InspectorKeyValue label="Longueur" value={client.segmentData?.hairLength || '—'} mono={false} />
                    <InspectorKeyValue label="Cuir chevelu" value={client.segmentData?.scalpCondition || '—'} mono={false} />
                    <InspectorKeyValue label="Patch Test" value={client.segmentData?.patchTestDate || '—'} tone={client.segmentData?.patchTestDate ? 'ok' : undefined} isLast />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={2} title={isEn ? 'Loyalty, Packages & Consents' : 'Fidélité, Forfaits & Décharges'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isEn ? 'Loyalty Points' : 'Points Fidélité'}
                      icon={<Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={`${Number(client.segmentData?.loyaltyPoints || 0)} pts`}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isEn ? 'Active Packages' : 'Forfaits Prépayés'}
                      icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={
                        clientPackages.length > 0
                          ? clientPackages.map((p) => `${p.packageName} (${p.remainingSessions}/${p.totalSessions})`).join(' · ')
                          : isEn ? 'None' : 'Aucun'
                      }
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isEn ? 'Signed Consents' : 'Consentements Signés'}
                      icon={<FileCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={
                        clientConsents.length > 0
                          ? `${clientConsents.length} (${clientConsents[0].protocolType})`
                          : isEn ? '0 signed' : 'Aucun'
                      }
                      tone={clientConsents.length > 0 ? 'ok' : undefined}
                      isLast
                    />
                  </InspectorCard>
                  {clientLoyaltyEntries.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {clientLoyaltyEntries.map((entry) => (
                        <div key={entry.id} className="px-3 py-1.5 rounded-lg bg-[var(--panel)] flex items-center justify-between t-cap">
                          <span>{entry.reason}</span>
                          <span className="font-semibold tabular-nums">
                            {entry.pointsDelta > 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-2">
                    <a
                      href={buildWhatsappBookingUrl({
                        phone: client.phoneNumber || '',
                        clientName: client.fullName,
                        businessName: currentBranch?.name,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 t-small font-semibold hover:bg-emerald-500/25"
                    >
                      <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                      <span>{isEn ? 'Message on WhatsApp' : 'Contacter via WhatsApp'}</span>
                    </a>
                  </div>
                </InspectorSection>

                <InspectorSection index={3} title="Préférences & Alertes">
                  <InspectorCard>
                    <InspectorKeyValue
                      label="Styliste attitrée"
                      value={client.segmentData?.preferredStylistName || defaultStylistFallback}
                      mono={false}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label="Boisson préférée"
                      icon={<Coffee size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={client.segmentData?.preferredDrink || '—'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label="Allergies"
                      icon={<AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={allergies.length > 0 ? allergies.join(', ') : 'Aucune déclarée'}
                      tone={allergies.length > 0 ? 'danger' : 'ok'}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label="Branche"
                      icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={branchName}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={4} title={isEn ? 'Attachments & Before/After' : 'Pièces jointes & Fiches'}>
                  <EntityAttachmentsPod
                    entityType="salon_client"
                    entityId={client.id}
                    entityLabel={client.fullName}
                    compact
                  />
                </InspectorSection>
              </>
            );
          }}
        />

        <AppointmentModal
          isOpen={isNewBookingModalOpen}
          onClose={() => {
            setIsNewBookingModalOpen(false);
            setBookingClientId(undefined);
          }}
          initialClientId={bookingClientId}
        />

        {(smartPassClient || (bulkSmartPassClients && bulkSmartPassClients.length > 0)) && (() => {
          const toSubject = (c: Member): ClientSmartPassSubject => {
            const activeCreds = crmCredentials.filter((cr) => cr.entityId === c.id && cr.status === 'active');
            return {
              id: c.id,
              vertical: 'appointment_service',
              businessId: c.businessId,
              branchName: resolveRecordBranch(c, branchesById, currentBranch, language).name,
              fullName: c.fullName,
              roleLabel: c.segmentData?.isVip ? 'VIP LOUNGE' : 'CLIENT SALON',
              subtitle: `${c.segmentData?.preferredStylistName || 'Salon'} · ${Number(c.segmentData?.loyaltyPoints || 0)} pts`,
              phone: c.phoneNumber,
              codeNumber: c.cardNumber || c.id.slice(0, 12).toUpperCase(),
              qrToken: c.qrToken || activeCreds.find((cr) => cr.credentialType === 'qr')?.credentialValue,
              nfcUid: c.nfcUid || activeCreds.find((cr) => cr.credentialType === 'nfc_uid')?.credentialValue,
              statusLabel: c.segmentData?.isVip ? 'VIP' : 'Standard',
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
                  sourceVertical: 'appointment_service',
                  entityId: primaryClient.id,
                  credentialType: type,
                  credentialValue: value,
                  label,
                });
              }}
              onRevokeCredential={async (credIdOrType) => {
                revokeCrmCredential(credIdOrType, 'Revoked from Salon Smart Pass');
              }}
              showToast={(msg) =>
                showToast?.({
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
  }
);

AppointmentClientsView.displayName = 'AppointmentClientsView';
