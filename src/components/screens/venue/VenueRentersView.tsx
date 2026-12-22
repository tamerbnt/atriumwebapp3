import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Users,
  Plus,
  Mail,
  Phone,
  Calendar,
  Edit2,
  Check,
  X,
  QrCode,
  Printer,
  ChevronDown,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentRentalRentersFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentSecurityDepositsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmCredentialsFromState,
  useAtriumActions,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { runUndoBatch } from '../../../services/undoEngine';
import { RentalRenter } from '../../../types/index';
import { formatCurrencyAmount } from '../../../utils/rules';
import { convertFreelanceAmountToTarget } from '../../../utils/freelanceDepth';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { BookingModal } from './BookingModal';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { ClientSmartPassModal, type ClientSmartPassSubject } from '../../common/autoid/ClientSmartPassModal';
import { buildClientQrPassPayload, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelTextarea } from '../../ui/LabelTextarea';
import {
  resolveInitialDisclosureState,
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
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
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  InspectorNotesField,
  InspectorWideButton,
  KineticEmptyStateMotion,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type DrawerTab = 'dossier' | 'bookings' | 'finances' | 'crm360';

const extractStr = (val: unknown): string => {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'target' in val) {
    const targetVal = (val as { target?: { value?: unknown } }).target?.value;
    if (targetVal !== undefined && targetVal !== null) return String(targetVal);
  }
  return String(val ?? '');
};

export const VenueRentersView: React.FC = () => {
  const { t, language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    rentalRenters,
    rentalBookings,
    securityDeposits,
    currentBranch,
    currentBusiness,
    currentBusinessConfig,
    currentUser,
    branches,
    crmCredentials,
    isSyncing,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      rentalRenters: selectCurrentRentalRentersFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      securityDeposits: selectCurrentSecurityDepositsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      branches: s.branches,
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () => resolveCategoryCapabilities('rental_booking', currentUser?.role, currentBusinessConfig),
    [currentUser?.role, currentBusinessConfig]
  );
  const {
    createRentalRenter,
    updateRentalRenter,
    deleteRentalRenter,
    ensurePartyForEntity,
    retryCloudSync,
    upsertCrmCredential,
    revokeCrmCredential,
  } = useAtriumActions();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [renterToEdit, setRenterToEdit] = useState<RentalRenter | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedRenterIds, setPinnedRenterIds] = useState<Set<string>>(() => new Set<string>());
  const [renterSortBy, setRenterSortBy] = useState<string>('renter');
  const [renterSortDir, setRenterSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedRenter, setSelectedRenter] = useState<RentalRenter | null>(null);
  const [smartPassRenter, setSmartPassRenter] = useState<RentalRenter | null>(null);
  const [bulkSmartPassRenters, setBulkSmartPassRenters] = useState<RentalRenter[] | null>(null);
  const [cautionPrintRenter, setCautionPrintRenter] = useState<RentalRenter | null>(null);
  const [cautionPrintFormat, setCautionPrintFormat] = useState<'a4' | '80mm'>('a4');
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('dossier');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingRenterId, setBookingRenterId] = useState<string | undefined>(undefined);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [idDocNumber, setIdDocNumber] = useState('');
  const [driverLicenseNumber, setDriverLicenseNumber] = useState('');
  const [driverLicenseExpiry, setDriverLicenseExpiry] = useState('');
  const [notes, setNotes] = useState('');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const found = rentalRenters.find((r) => r.id === targetId);
      if (found) {
        setSearchQuery('');
        setFilterType('All');
        setBranchFilter('All');
        setSelectedRenter(found);
        setDrawerTab('dossier');
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocus);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocus);
  }, [rentalRenters]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    rentalRenters.forEach((r) => {
      const bName = resolveRecordBranch(r, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [rentalRenters, branchesById, currentBranch, language]);

  const activeRenter = useMemo(() => {
    if (!selectedRenter) return null;
    return rentalRenters.find((r) => r.id === selectedRenter.id) || null;
  }, [selectedRenter, rentalRenters]);

  const filteredRenters = useMemo(() => {
    return rentalRenters.filter((r) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(r, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (filterType === 'Corporate' && !r.companyName) return false;
      if (filterType === 'Individual' && r.companyName) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.fullName.toLowerCase().includes(q) ||
          (r.companyName && r.companyName.toLowerCase().includes(q)) ||
          r.phone.includes(q) ||
          r.email.toLowerCase().includes(q) ||
          (r.idDocNumber && r.idDocNumber.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [rentalRenters, branchFilter, filterType, searchQuery, branchesById, currentBranch, language]);

  const sortedRenters = useMemo(() => {
    return [...filteredRenters].sort((a, b) => {
      const aPinned = pinnedRenterIds.has(a.id);
      const bPinned = pinnedRenterIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (renterSortBy === 'renter') {
        const cmp = a.fullName.localeCompare(b.fullName);
        return renterSortDir === 'asc' ? cmp : -cmp;
      }
      if (renterSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return renterSortDir === 'asc' ? cmp : -cmp;
      }
      if (renterSortBy === 'bookings') {
        return renterSortDir === 'asc'
          ? a.totalBookings - b.totalBookings
          : b.totalBookings - a.totalBookings;
      }
      if (renterSortBy === 'spent') {
        return renterSortDir === 'asc' ? a.totalSpent - b.totalSpent : b.totalSpent - a.totalSpent;
      }
      return 0;
    });
  }, [
    filteredRenters,
    pinnedRenterIds,
    renterSortBy,
    renterSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const totalRentersCount = rentalRenters.length;
  const corporateCount = rentalRenters.filter((r) => Boolean(r.companyName)).length;
  const individualCount = totalRentersCount - corporateCount;
  const totalRevenue = rentalRenters.reduce(
    (sum, r) =>
      sum +
      convertFreelanceAmountToTarget(
        r.totalSpent,
        r.currency || businessCurrency,
        businessCurrency,
        currentBusinessConfig?.categorySettings
      ),
    0
  );

  const handleOpenAdd = useCallback(() => {
    setRenterToEdit(null);
    setFullName('');
    setCompanyName('');
    setEmail('');
    setPhone('+213 ');
    setIdDocNumber('');
    setDriverLicenseNumber('');
    setDriverLicenseExpiry('');
    setNotes('');
    setShowOptionalDetails(false);
    setIsAddModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((renter: RentalRenter) => {
    setRenterToEdit(renter);
    setFullName(renter.fullName);
    setCompanyName(renter.companyName || '');
    setEmail(renter.email);
    setPhone(renter.phone);
    setIdDocNumber(renter.idDocNumber || '');
    setDriverLicenseNumber(renter.driverLicenseNumber || '');
    setDriverLicenseExpiry(renter.driverLicenseExpiry || '');
    setNotes(renter.notes || '');
    setShowOptionalDetails(
      resolveInitialDisclosureState(true, [
        renter.idDocNumber,
        renter.driverLicenseNumber,
        renter.driverLicenseExpiry,
        renter.notes,
      ])
    );
    setIsAddModalOpen(true);
  }, []);

  const handleSaveRenter = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    if (!fullName.trim()) {
      showToast({
        type: 'warning',
        title: isFr ? 'Nom manquant' : 'Missing Full Name',
        message: isFr
          ? 'Veuillez saisir le nom du locataire.'
          : 'Please enter the renter full name or organizer contact.',
      });
      return;
    }
    if (!phone.trim()) {
      showToast({
        type: 'warning',
        title: isFr ? 'Téléphone manquant' : 'Missing Telephone',
        message: isFr
          ? 'Veuillez saisir un numéro de téléphone.'
          : 'Please enter a telephone number for booking confirmations.',
      });
      return;
    }

    if (renterToEdit) {
      updateRentalRenter(renterToEdit.id, {
        fullName: fullName.trim(),
        companyName: companyName.trim() || undefined,
        email: email.trim(),
        phone: phone.trim(),
        idDocNumber: idDocNumber.trim() || undefined,
        driverLicenseNumber: driverLicenseNumber.trim() || undefined,
        driverLicenseExpiry: driverLicenseExpiry.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      createRentalRenter({
        fullName: fullName.trim(),
        companyName: companyName.trim() || undefined,
        email: email.trim(),
        phone: phone.trim(),
        idDocNumber: idDocNumber.trim() || undefined,
        driverLicenseNumber: driverLicenseNumber.trim() || undefined,
        driverLicenseExpiry: driverLicenseExpiry.trim() || undefined,
        currency: businessCurrency,
        notes: notes.trim() || undefined,
      });
    }
    setIsAddModalOpen(false);
  };

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setFilterType('All');
    setBranchFilter('All');
  }, []);

  const activeFiltersCount = (branchFilter !== 'All' ? 1 : 0) + (filterType !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterType !== 'All') {
      chips.push({
        key: 'type',
        label: `${isAr ? 'الفئة' : isFr ? 'Catégorie' : 'Category'}: ${filterType}`,
        onRemove: () => setFilterType('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [filterType, branchFilter, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'branch',
        label: isAr ? 'الفرع / المرفق' : isFr ? 'Branche / Complexe' : 'Branch / Facility',
        value: branchFilter,
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
            count: rentalRenters.length,
          },
          ...Array.from(branchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
      {
        id: 'type',
        label: isAr ? 'نوع المستأجر' : isFr ? 'Type de Locataire' : 'Renter Segment',
        value: filterType,
        onChange: setFilterType,
        kind: 'segmented',
        options: [
          {
            value: 'All',
            label: isAr ? 'الكل' : isFr ? 'Tous' : 'All',
            count: totalRentersCount,
          },
          {
            value: 'Corporate',
            label: isAr ? 'شركات' : isFr ? 'Entreprises' : 'Corporate',
            count: corporateCount,
          },
          {
            value: 'Individual',
            label: isAr ? 'أفراد' : isFr ? 'Particuliers' : 'Private',
            count: individualCount,
          },
        ],
      },
    ],
    [
      isAr,
      isFr,
      branchFilter,
      rentalRenters.length,
      branchCounts,
      filterType,
      totalRentersCount,
      corporateCount,
      individualCount,
    ]
  );

  const handleExportCSV = useCallback(() => {
    const headers = [
      isAr ? 'الاسم الكامل' : isFr ? 'Nom complet' : 'Full Name',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'الشركة / المؤسسة' : isFr ? 'Entreprise' : 'Company',
      isAr ? 'الهاتف' : isFr ? 'Téléphone' : 'Phone',
      isAr ? 'البريد الإلكتروني' : isFr ? 'E-mail' : 'Email',
      isAr ? 'رقم وثيقة الهوية' : isFr ? "N° Pièce Identité" : 'ID Doc Number',
      isAr ? 'عدد الحجوزات' : isFr ? 'Total Réservations' : 'Total Bookings',
      isAr ? 'إجمالي المداخيل' : isFr ? 'Total Dépensé' : 'Total Spent',
      isAr ? 'العملة' : isFr ? 'Devise' : 'Currency',
      isAr ? 'ملاحظات' : isFr ? 'Remarques' : 'Notes',
      'QR Token',
      'Barcode EAN-13',
      'NFC UID',
    ];
    const rows = sortedRenters.map((r) => {
      const activeCreds = crmCredentials.filter((c) => c.entityId === r.id && c.status === 'active');
      const qr = activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue || buildClientQrPassPayload({ vertical: 'rental_booking', clientId: r.id, businessId: r.businessId });
      const barcode = activeCreds.find((c) => c.credentialType === 'barcode_ean13' || c.credentialType === 'barcode_128')?.credentialValue || generateAlgerianEan13(r.id.replace(/\D/g, '').slice(-9) || r.id);
      const nfc = activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue || '';
      return [
        r.fullName,
        resolveRecordBranch(r, branchesById, currentBranch, language).name,
        r.companyName || '',
        r.phone,
        r.email,
        r.idDocNumber || '',
        r.totalBookings,
        r.totalSpent,
        r.currency || currentBusinessConfig?.currency || 'DZD',
        r.notes || '',
        qr,
        barcode,
        nfc,
      ];
    });
    downloadCsvSafe(
      `atrium-venue-renters-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
    showToast({
      type: 'success',
      title: isAr ? 'تم التصدير' : isFr ? 'Export CSV réussi' : 'CSV Exported',
      message: `${sortedRenters.length} ${isFr ? 'locataires exportés.' : 'renters exported.'}`,
      category: 'rental_booking',
    });
  }, [sortedRenters, crmCredentials, branchesById, currentBranch, currentBusinessConfig?.currency, language, isAr, isFr]);

  const renterColumns: ColumnDefinition<RentalRenter>[] = useMemo(
    () => [
      {
        key: 'renter',
        header: isAr
          ? 'المستأجر / المنظم'
          : isFr
          ? 'Locataire / Organisateur'
          : 'Renter / Organizer',
        width: '2.3*',
        minWidth: '210px',
        sortable: true,
        renderCell: (renter) => (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold t-small shrink-0">
              {renter.fullName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] truncate">{renter.fullName}</div>
              <div className="t-cap text-[var(--muted)] truncate">
                {renter.companyName ||
                  (renter.idDocNumber
                    ? `ID: ${renter.idDocNumber}`
                    : isAr
                    ? 'مستأجر خاص'
                    : isFr
                    ? 'Locataire Particulier'
                    : 'Private Renter')}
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
        renderCell: (renter) => {
          const bInfo = resolveRecordBranch(renter, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'contact',
        header: isAr ? 'بيانات الاتصال' : isFr ? 'Coordonnées' : 'Contact',
        width: '2*',
        minWidth: '180px',
        renderCell: (renter) => (
          <div className="space-y-0.5 t-cap">
            <div className="flex items-center gap-2 text-[var(--atr-ink-2)] tabular-nums t-cap">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Phone size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span>{renter.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-[var(--muted)] truncate t-cap">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Mail size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{renter.email}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'bookings',
        header: isAr ? 'الحجوزات' : isFr ? 'Réservations' : 'Bookings',
        width: '1.2*',
        minWidth: '110px',
        sortable: true,
        renderCell: (renter) => (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold bg-[var(--chip)] text-[var(--atr-ink-2)] tabular-nums">
            {renter.totalBookings} {isAr ? 'حجز' : isFr ? 'réservations' : 'bookings'}
          </span>
        ),
      },
      {
        key: 'spent',
        header: t('venue_renters_kpi_revenue'),
        width: '1.4*',
        minWidth: '130px',
        sortable: true,
        renderCell: (renter) => (
          <span className="font-semibold text-[var(--ink)] tabular-nums">
            {formatCurrencyAmount(renter.totalSpent, renter.currency)}
          </span>
        ),
      },
    ],
    [isAr, isFr, t, branchesById, currentBranch, language]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: rentalRenters.length > 0,
  });

  if (showSkeleton && (rentalRenters.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.3*', minWidth: '200px' },
          { width: '1.8*', minWidth: '150px' },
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
    <div className="space-y-6">
      <ScreenHeaderBar
        icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('venue_renters_page_title')}
        primaryAction={
          !isReadOnlyAuditor
            ? {
                label: t('venue_renters_btn_add'),
                onClick: handleOpenAdd,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'new-venue-renter',
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={
          isAr
            ? 'دليل المستأجرين & مؤشرات النشاط'
            : isFr
            ? 'Dossiers Locataires & Indicateurs'
            : 'Renters Directory & Portfolio Health'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'إجمالي المستأجرين' : isFr ? 'Base Totale Locataires' : 'Total Renters',
          badgeText: isAr ? 'أفراد نشطون' : isFr ? 'Particuliers' : 'Private Active',
          count: totalRentersCount,
          tone: 'emerald',
          isActive: filterType === 'Individual',
          onToggle: () =>
            setFilterType((prev) => (prev === 'Individual' ? 'All' : 'Individual')),
        }}
        secondaryCard={{
          label: t('venue_renters_kpi_corporate'),
          badgeText: isAr ? 'شركات وهيئات' : isFr ? 'entreprises' : 'corporate',
          count: corporateCount,
          tone: 'terracotta',
          isActive: filterType === 'Corporate',
          onToggle: () =>
            setFilterType((prev) => (prev === 'Corporate' ? 'All' : 'Corporate')),
        }}
        darkCard={{
          label: t('venue_renters_kpi_revenue'),
          badgeCount: corporateCount,
          badgePrefix: '',
          badgeSuffix: isAr ? 'شركات' : isFr ? 'comptes pro' : 'corporate',
          valueCount: totalRevenue,
          valuePrefix: '',
          formatValue: (v) => formatCurrencyAmount(v, businessCurrency),
          caption: isAr
            ? 'حجم التعاقدات التراكمي'
            : isFr
            ? 'Masse locative cumulée'
            : 'Cumulative Bookings Turnover',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr ? 'دليل المستأجرين' : isFr ? 'Dossiers Locataires' : 'Venue Renters'
          }
          liveRegionText={`${sortedRenters.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('venue_renters_search_ph')}
          statusOptions={[
            {
              value: 'All',
              label: isAr ? 'الكل' : isFr ? 'Tous' : 'All',
              count: totalRentersCount,
            },
            {
              value: 'Corporate',
              label: isAr ? 'شركات' : isFr ? 'Entreprises' : 'Corporate',
              count: corporateCount,
            },
            {
              value: 'Individual',
              label: isAr ? 'أفراد' : isFr ? 'Particuliers' : 'Private',
              count: individualCount,
            },
          ]}
          statusValue={filterType}
          onStatusChange={setFilterType}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={(m: 'list' | 'grid' | 'calendar') => {
            if (m === 'list' || m === 'grid') setViewMode(m);
          }}
          onViewTransitionSettle={viewTransition.notifySettled}
          showViewToggle
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<RentalRenter>
          hideToolbar
          items={sortedRenters}
          keyExtractor={(r) => r.id}
          viewMode={viewTransition.settledTab}
          defaultViewMode="list"
          columns={renterColumns}
          sortBy={renterSortBy}
          sortDirection={renterSortDir}
          onSortChange={(key, dir) => {
            setRenterSortBy(key);
            setRenterSortDir(dir);
          }}
          openItemId={activeRenter?.id || null}
          onItemClick={(r, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedRenter(r);
          }}
          onViewDetails={(r, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedRenter(r);
          }}
          onEdit={!isReadOnlyAuditor ? handleOpenEdit : undefined}
          pinnedIds={pinnedRenterIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedRenterIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onDelete={
            !isReadOnlyAuditor
              ? (r) => {
                  deleteRentalRenter(r.id);
                  if (selectedRenter?.id === r.id) setSelectedRenter(null);
                }
              : undefined
          }
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          bulkCustomActions={
            !isReadOnlyAuditor && capabilities.supportsClientCardStudio
              ? [
                  {
                    id: 'cr80_badges',
                    label: isAr ? 'بطاقات CR80' : isFr ? 'Badges CR80' : 'CR80 Badges',
                    icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (ids) => {
                      const chosen = rentalRenters.filter((r) => ids.has(r.id));
                      if (chosen.length > 0) setBulkSmartPassRenters(chosen);
                    },
                  },
                ]
              : undefined
          }
          onBulkDelete={
            !isReadOnlyAuditor
              ? (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'rental_booking',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف مستأجرين (${ids.size})`
                        : isFr
                        ? `Suppression locataires (${ids.size})`
                        : `Delete renters (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteRentalRenter(id));
                    }
                  );
                  setSelectedIds(new Set<string>());
                }
              : undefined
          }
          getRowMeta={(renter) => {
            const bInfo = resolveRecordBranch(renter, branchesById, currentBranch, language);
            const segmentLabel = renter.companyName
              ? isAr
                ? 'شركة'
                : isFr
                ? 'Entreprise'
                : 'Corporate'
              : isAr
              ? 'فرد'
              : isFr
              ? 'Particulier'
              : 'Private';
            return {
              title: renter.fullName,
              subline: renter.companyName || renter.phone,
              avatarText: (renter.fullName || 'LO').slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: segmentLabel,
              statusLabel: segmentLabel,
              statusVariant: renter.companyName ? 'info' : 'active',
              metricPrimary: formatCurrencyAmount(renter.totalSpent, renter.currency),
              metricSecondary: `${renter.totalBookings} ${isAr ? 'حجز' : isFr ? 'rés.' : 'bookings'}`,
              branchName: bInfo.name,
              isPinned: pinnedRenterIds.has(renter.id),
              notes: renter.notes,
              detailCol1: { heading: isAr ? 'الهاتف' : 'Téléphone', primaryText: renter.phone },
              detailCol2: { heading: isAr ? 'البريد' : 'E-mail', primaryText: renter.email },
              detailCol3: {
                heading: isAr ? 'الهوية / NIF' : 'Pièce / NIF',
                primaryText: renter.idDocNumber || '--',
              },
            };
          }}
          getFanActions={(r) =>
            isReadOnlyAuditor
              ? [
                  {
                    id: 'caution_print',
                    label: isAr ? 'وصل الكفالة' : isFr ? 'Reçu Caution' : 'Caution Receipt',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setCautionPrintFormat('a4');
                      setCautionPrintRenter(r);
                    },
                  },
                ]
              : [
                  {
                    id: 'book',
                    label: isAr ? 'حجز قاعة' : isFr ? 'Réserver' : 'Book',
                    icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setBookingRenterId(r.id);
                      setIsBookingModalOpen(true);
                    },
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
                    icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(r),
                  },
                ]
          }
          getDetailActions={(r) =>
            isReadOnlyAuditor
              ? [
                  {
                    id: 'caution_print',
                    label: isAr ? 'وصل الكفالة' : isFr ? 'Reçu Caution' : 'Caution Receipt',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setCautionPrintFormat('a4');
                      setCautionPrintRenter(r);
                    },
                  },
                ]
              : [
                  {
                    id: 'book',
                    label: isAr ? 'حجز قاعة' : isFr ? 'Réserver' : 'Book',
                    icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      setBookingRenterId(r.id);
                      setIsBookingModalOpen(true);
                    },
                  },
                  {
                    id: 'edit',
                    label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
                    icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleOpenEdit(r),
                  },
                ]
          }
          emptyTitle={isAr ? 'لا يوجد مستأجرون' : isFr ? 'Aucun locataire trouvé' : 'No renters found'}
          primaryActionLabel={!isReadOnlyAuditor ? t('venue_renters_btn_add') : undefined}
          onAddFirstItem={!isReadOnlyAuditor ? handleOpenAdd : undefined}
          hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
          onResetFilters={handleResetFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedRenters.length}
        entityPluralLabel={isAr ? 'مستأجرين' : isFr ? 'locataires' : 'renters'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<RentalRenter>
        isOpen={Boolean(activeRenter)}
        item={activeRenter}
        allItems={sortedRenters}
        keyExtractor={(r) => r.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeRenter?.fullName || ''}
        subtitle={
          activeRenter?.companyName ||
          (isAr ? 'مستأجر خاص' : isFr ? 'Particulier' : 'Private Renter')
        }
        avatarText={(activeRenter?.fullName || 'RE').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeRenter
            ? resolveRecordBranch(activeRenter, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeRenter?.companyName
            ? isFr
              ? 'Entreprise'
              : 'Corporate'
            : isFr
            ? 'Particulier'
            : 'Private'
        }
        statusClassName={activeRenter?.companyName ? STATUS_PILL_INFO : STATUS_PILL_OK}
        tabs={[
          { id: 'dossier', label: isFr ? 'Dossier' : 'Profile' },
          { id: 'bookings', label: isFr ? 'Réservations' : 'Bookings' },
          { id: 'finances', label: 'Finances' },
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onSelectItem={(r) => setSelectedRenter(r)}
        onClose={() => setSelectedRenter(null)}
        onDelete={!isReadOnlyAuditor ? (r) => deleteRentalRenter(r.id) : undefined}
        holdToDelete={!isReadOnlyAuditor}
        renderBody={(renter, tab) => {
          const renterBookings = rentalBookings.filter((b) => b.renterId === renter.id);

          if (isPhase2_5Enabled() && tab === 'crm360') {
            return (
              <Customer360Panel
                sourceVertical="rental_booking"
                entityType="renter"
                entityId={renter.id}
                partyKind={renter.companyName ? 'company' : 'person'}
                displayName={renter.fullName}
                phone={renter.phone}
                email={renter.email}
                notes={renter.notes}
              />
            );
          }

          if (tab === 'bookings') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={`${isAr ? 'الحجوزات' : 'Historique & Prévues'} (${renterBookings.length})`}
                >
                  {renterBookings.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`venue-renter-${renter.id}`}>
                      <EmptyState
                        variant="compact"
                        icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={
                          isAr
                            ? 'لا توجد حجوزات حالياً'
                            : 'Aucune réservation active pour le moment.'
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {renterBookings.map((b, idx) => (
                        <InspectorListItem
                          key={b.id}
                          title={b.purpose || 'Séance de réservation'}
                          subtitle={new Date(b.startDateTime).toLocaleDateString()}
                          metaRight={formatCurrencyAmount(b.totalAmount, b.currency)}
                          badge={{
                            label: b.status,
                            tone: b.status === 'Confirmed' || b.status === 'CheckedIn' ? 'ok' : 'neutral',
                          }}
                          isLast={idx === renterBookings.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>

                {!isReadOnlyAuditor && (
                  <InspectorWideButton
                    label={isAr ? 'حجز قاعة جديدة' : isFr ? 'Nouvelle réservation' : 'New Booking'}
                    icon={<Calendar size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setBookingRenterId(renter.id);
                      setIsBookingModalOpen(true);
                    }}
                  />
                )}
              </div>
            );
          }

          if (tab === 'finances') {
            const avgBasket =
              renter.totalBookings > 0 ? Math.round(renter.totalSpent / renter.totalBookings) : 0;
            const bookingIds = new Set(renterBookings.map((b) => b.id));
            const renterNameLower = renter.fullName.trim().toLowerCase();
            const renterDeposits = securityDeposits.filter(
              (d) => bookingIds.has(d.bookingId) || d.renterName?.trim().toLowerCase() === renterNameLower
            );
            const heldTotal = renterDeposits
              .filter((d) => d.status === 'Held')
              .reduce((s, d) => s + Number(d.amount || 0), 0);
            const releasedTotal = renterDeposits
              .filter((d) => d.status === 'Released')
              .reduce((s, d) => s + Number(d.amount || 0), 0);
            const deductedTotal = renterDeposits.reduce(
              (s, d) => s + Number(d.deductedAmount || 0),
              0
            );
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={isAr ? 'ملخص التعاملات المالية' : 'Performance locative'}
                >
                  <InspectorBigStat
                    value={formatCurrencyAmount(renter.totalSpent, renter.currency)}
                    tone="accent"
                    caption={
                      isAr
                        ? 'إجمالي المداخيل التراكمية'
                        : "Chiffre d'affaires cumulé"
                    }
                  />
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'عدد الحجوزات' : 'Volume de contrats'}
                      value={`${renter.totalBookings} ${isAr ? 'حجوزات' : 'créneaux'}`}
                      mono
                    />
                    <InspectorKeyValue
                      label={isAr ? 'متوسط الفاتورة' : 'Panier moyen'}
                      value={
                        renter.totalBookings > 0
                          ? formatCurrencyAmount(avgBasket, renter.currency)
                          : '--'
                      }
                      mono
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection
                  index={1}
                  title={isAr ? 'الكفالة والضمان المالي' : isFr ? 'Caution & Séquestre' : 'Caution Escrow'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'كفالة محتجزة' : isFr ? 'Caution bloquée (Held)' : 'Held Escrow'}
                      value={formatCurrencyAmount(heldTotal, renter.currency)}
                      mono
                      tone={heldTotal > 0 ? 'warn' : 'ok'}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'مفرج عنها' : isFr ? 'Libérée (Released)' : 'Released'}
                      value={formatCurrencyAmount(releasedTotal, renter.currency)}
                      mono
                    />
                    <InspectorKeyValue
                      label={isAr ? 'اقتطاعات' : isFr ? 'Retenues' : 'Deducted'}
                      value={formatCurrencyAmount(deductedTotal, renter.currency)}
                      mono
                      isLast
                    />
                  </InspectorCard>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <InspectorWideButton
                      label={isAr ? 'طباعة وصل الكفالة' : isFr ? 'Imprimer Reçu Caution (A4)' : 'Print Caution Receipt (A4)'}
                      icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={() => {
                        setCautionPrintFormat('a4');
                        setCautionPrintRenter(renter);
                      }}
                    />
                    <InspectorWideButton
                      label={isAr ? 'تذكرة حرارية 80mm' : isFr ? 'Ticket Caution 80mm' : '80mm Caution Ticket'}
                      icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => {
                        setCautionPrintFormat('80mm');
                        setCautionPrintRenter(renter);
                      }}
                    />
                  </div>
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorQuickActions
                actions={[
                  ...(!isReadOnlyAuditor
                    ? [
                        {
                          id: 'book',
                          label: isAr ? 'حجز قاعة' : isFr ? 'Réserver' : 'Book',
                          icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                          primary: true,
                          onClick: () => {
                            setBookingRenterId(renter.id);
                            setIsBookingModalOpen(true);
                          },
                        },
                        {
                          id: 'edit',
                          label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
                          icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleOpenEdit(renter),
                        },
                      ]
                    : []),
                  {
                    id: 'caution_print',
                    label: isAr ? 'وصل الكفالة' : isFr ? 'Reçu Caution' : 'Caution Receipt',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: isReadOnlyAuditor,
                    onClick: () => {
                      setCautionPrintFormat('a4');
                      setCautionPrintRenter(renter);
                    },
                  },
                  ...(!isReadOnlyAuditor && capabilities.supportsClientCardStudio
                    ? [
                        {
                          id: 'smartpass',
                          label: isAr ? 'بطاقة الدخول' : isFr ? 'Badge / Pass QR' : 'Smart Access Pass',
                          icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => setSmartPassRenter(renter),
                        },
                      ]
                    : []),
                ]}
              />

              <InspectorSection index={0} title={isAr ? 'بيانات المستأجر' : 'Coordonnées & Dossier'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'الهاتف' : 'Téléphone'}
                    value={renter.phone}
                    mono
                    copyText={renter.phone}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'البريد الإلكتروني' : 'E-mail'}
                    value={renter.email}
                    copyText={renter.email}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'الهيئة / المؤسسة' : 'Organisme / Entité'}
                    value={renter.companyName || (isFr ? 'Particulier' : 'Private')}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'وثيقة الهوية / NIF' : 'N° Pièce / NIF'}
                    value={renter.idDocNumber || (isFr ? 'Non renseigné' : '--')}
                    mono
                    copyText={renter.idDocNumber}
                  />
                  <InspectorKeyValue
                    label={t('venue_depth_driver_license')}
                    value={
                      renter.driverLicenseNumber
                        ? `${renter.driverLicenseNumber}${renter.driverLicenseExpiry ? ` (${renter.driverLicenseExpiry})` : ''}`
                        : '--'
                    }
                    mono
                  />
                  <InspectorKeyValue
                    label="CRM Party (6.4)"
                    value={renter.crmPartyId || '--'}
                    mono
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'التعليمات والملاحظات' : 'Consignes & Notes'}>
                {isReadOnlyAuditor ? (
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'ملاحظات' : 'Notes'}
                      value={renter.notes || '--'}
                      isLast
                    />
                  </InspectorCard>
                ) : (
                  <InspectorNotesField
                    value={renter.notes || ''}
                    onSave={(val) => updateRentalRenter(renter.id, { notes: val })}
                    placeholder={
                      isAr
                        ? 'متطلبات تقنية، صوتيات، شارات الدخول...'
                        : 'Exigences techniques, sonorisation, badges sécurité, consignes traiteur...'
                    }
                  />
                )}
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'المرفقات' : 'Pièces jointes & Identité'}>
                <EntityAttachmentsPod
                  entityType="rental_booking"
                  entityId={renter.id}
                  entityLabel={renter.fullName}
                  compact
                  readOnly={isReadOnlyAuditor}
                />
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
            <h3 className="t-pod font-semibold text-[var(--ink)] text-start">
              {renterToEdit ? t('venue_renters_btn_edit') : t('venue_renters_btn_add')}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="w-8 h-8 rounded-full bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="venue-renter-form" onSubmit={handleSaveRenter} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <LabelInput
              label={isAr ? 'الاسم الكامل *' : isFr ? 'Nom Complet *' : 'Full Name *'}
              placeholder="e.g. Tarek Benaissa"
              value={fullName}
              onChange={(v) => setFullName(extractStr(v))}
              required
            />
            <LabelInput
              label={
                isAr
                  ? 'اسم المؤسسة / الشركة المنظمة'
                  : isFr
                  ? "Nom de l'Entreprise / Organisation"
                  : 'Company or Organization Name'
              }
              placeholder="e.g. SARL Event Horizon"
              value={companyName}
              onChange={(v) => setCompanyName(extractStr(v))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                label={
                  isAr ? 'رقم الهاتف *' : isFr ? 'Numéro de Téléphone *' : 'Telephone *'
                }
                placeholder="+213 550 12 34 56"
                value={phone}
                onChange={(v) => setPhone(extractStr(v))}
                required
              />
              <LabelInput
                label={
                  isAr ? 'البريد الإلكتروني' : isFr ? 'Adresse E-mail' : 'Email Address'
                }
                type="email"
                placeholder="contact@organisation.dz"
                value={email}
                onChange={(v) => setEmail(extractStr(v))}
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                onClick={() => setShowOptionalDetails((prev) => !prev)}
                aria-expanded={showOptionalDetails}
                className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors block">
                    {isAr ? 'الهوية، رخصة السياقة والملاحظات' : isFr ? 'Pièce d’identité, permis & remarques' : 'ID document, license & notes'}
                  </span>
                  {!showOptionalDetails && (
                    <span className="t-cap text-[var(--muted)] block truncate">
                      {formatDisclosureSummary(
                        [idDocNumber, driverLicenseNumber, notes],
                        isAr ? 'معلومات إضافية اختيارية' : isFr ? 'Documents et préférences optionnels' : 'Optional identity & notes'
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showOptionalDetails ? 'rotate-180' : ''}`}
                />
              </button>

              {showOptionalDetails && (
                <div className="space-y-4 pt-3">
                  <LabelInput
                    label={
                      isAr
                        ? 'رقم بطاقة الهوية / السجل التجاري'
                        : isFr
                        ? "N° Pièce d'Identité / Registre du Commerce"
                        : 'National ID / RC / NIF'
                    }
                    placeholder="e.g. 16/00-1234567B19"
                    value={idDocNumber}
                    onChange={(v) => setIdDocNumber(extractStr(v))}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <LabelInput
                      label={t('venue_depth_driver_license')}
                      placeholder="16/987654-B"
                      value={driverLicenseNumber}
                      onChange={(v) => setDriverLicenseNumber(extractStr(v))}
                    />
                    <LabelInput
                      label={t('venue_depth_driver_license_exp')}
                      type="date"
                      value={driverLicenseExpiry}
                      onChange={(v) => setDriverLicenseExpiry(extractStr(v))}
                    />
                  </div>
                  <LabelTextarea
                    label={
                      isAr
                        ? 'ملاحظات وتفضيلات الحجز'
                        : isFr
                        ? 'Remarques & Préférences'
                        : 'Notes & Preferences'
                    }
                    rows={3}
                    value={notes}
                    onChange={setNotes}
                    placeholder={
                      isAr
                        ? 'متطلبات تقنية، سجل المدفوعات...'
                        : isFr
                        ? 'Exigences techniques, historique...'
                        : 'Technical needs, catering...'
                    }
                  />
                </div>
              )}
            </div>
          </form>
          <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <AtriumButton
              type="button"
              variant="secondary"
              onClick={() => setIsAddModalOpen(false)}
            >
              {isAr ? 'إلغاء' : isFr ? 'Annuler' : 'Cancel'}
            </AtriumButton>
            <AtriumButton type="submit" form="venue-renter-form" variant="primary" icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
              {renterToEdit
                ? isAr
                  ? 'تحديث البيانات'
                  : isFr
                  ? 'Mettre à jour'
                  : 'Update Renter'
                : isAr
                ? 'حفظ المستأجر'
                : isFr
                ? 'Enregistrer'
                : 'Save Renter'}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        initialRenterId={bookingRenterId}
      />

      {capabilities.supportsClientCardStudio && (smartPassRenter || (bulkSmartPassRenters && bulkSmartPassRenters.length > 0)) && (() => {
        const toSubject = (r: RentalRenter): ClientSmartPassSubject => {
          const activeCreds = crmCredentials.filter((c) => c.entityId === r.id && c.status === 'active');
          return {
            id: r.id,
            vertical: 'rental_booking',
            businessId: r.businessId,
            branchName: resolveRecordBranch(r, branchesById, currentBranch, language).name,
            fullName: r.fullName,
            roleLabel: r.companyName ? 'CORPORATE RENTER' : 'LOCATAIRE PRIVÉ',
            subtitle: r.companyName || r.idDocNumber || r.email,
            phone: r.phone,
            codeNumber: r.idDocNumber || r.id.slice(0, 12).toUpperCase(),
            qrToken: activeCreds.find((c) => c.credentialType === 'qr')?.credentialValue,
            nfcUid: activeCreds.find((c) => c.credentialType === 'nfc_uid')?.credentialValue,
            statusLabel: `${r.totalBookings} réservations`,
          };
        };
        const primaryRenter = smartPassRenter || bulkSmartPassRenters![0];
        const batchSubjects = bulkSmartPassRenters ? bulkSmartPassRenters.map(toSubject) : undefined;
        return (
          <ClientSmartPassModal
            isOpen={Boolean(smartPassRenter || bulkSmartPassRenters)}
            onClose={() => {
              setSmartPassRenter(null);
              setBulkSmartPassRenters(null);
            }}
            locale={language as 'en' | 'fr' | 'ar'}
            subject={toSubject(primaryRenter)}
            subjects={batchSubjects}
            credentials={crmCredentials.filter((c) => c.entityId === primaryRenter.id && c.status === 'active')}
            onBindCredential={async ({ type, value, label }) => {
              upsertCrmCredential({
                partyId: primaryRenter.crmPartyId,
                sourceVertical: 'rental_booking',
                entityId: primaryRenter.id,
                credentialType: type,
                credentialValue: value,
                label,
              });
            }}
            onRevokeCredential={async (credIdOrType) => {
              revokeCrmCredential(credIdOrType, 'Revoked from Rental Smart Pass');
            }}
            showToast={(msg) =>
              showToast({
                type: 'info',
                title: 'Rental Smart Pass',
                message: msg,
              })
            }
          />
        );
      })()}
      {cautionPrintRenter && (() => {
        const renterBookingsForPrint = rentalBookings.filter((b) => b.renterId === cautionPrintRenter.id);
        const bookingIdsForPrint = new Set(renterBookingsForPrint.map((b) => b.id));
        const rNameLower = cautionPrintRenter.fullName.trim().toLowerCase();
        const depositsForPrint = securityDeposits.filter(
          (d) => bookingIdsForPrint.has(d.bookingId) || d.renterName?.trim().toLowerCase() === rNameLower
        );
        const heldSum = depositsForPrint
          .filter((d) => d.status === 'Held')
          .reduce((s, d) => s + Number(d.amount || 0), 0);
        const releasedSum = depositsForPrint
          .filter((d) => d.status === 'Released')
          .reduce((s, d) => s + Number(d.amount || 0), 0);
        const deductedSum = depositsForPrint.reduce((s, d) => s + Number(d.deductedAmount || 0), 0);

        const pages: PrintSheetPage[] = [
          {
            id: `caution_${cautionPrintRenter.id}`,
            title: isAr
              ? `وصل كفالة الضمان — ${cautionPrintRenter.fullName}`
              : isFr
              ? `Reçu de Caution / Séquestre — ${cautionPrintRenter.fullName}`
              : `Caution Escrow Receipt — ${cautionPrintRenter.fullName}`,
            subtitle: `${currentBusiness?.name || currentBranch?.name || 'ATRIUM'} · ${new Date().toLocaleDateString()}`,
            badgeText: heldSum > 0 ? (isFr ? 'CAUTION BLOQUÉE' : 'HELD ESCROW') : isFr ? 'SOLDÉ' : 'SETTLED',
            sections: [
              {
                heading: isFr ? 'Identité Organisateur / Locataire' : 'Renter Identity',
                rows: [
                  { label: isFr ? 'Nom complet' : 'Full Name', value: cautionPrintRenter.fullName },
                  { label: isFr ? 'Organisme' : 'Company', value: cautionPrintRenter.companyName || 'Particulier' },
                  { label: isFr ? 'Téléphone' : 'Phone', value: cautionPrintRenter.phone || '—' },
                  { label: isFr ? 'N° Pièce / NIF' : 'ID / NIF', value: cautionPrintRenter.idDocNumber || '—' },
                ],
              },
              {
                heading: isFr ? 'Synthèse Séquestre' : 'Escrow Summary',
                rows: [
                  {
                    label: isFr ? 'Caution retenue (Active)' : 'Held Caution',
                    value: formatCurrencyAmount(heldSum, cautionPrintRenter.currency),
                  },
                  {
                    label: isFr ? 'Caution restituée' : 'Released Caution',
                    value: formatCurrencyAmount(releasedSum, cautionPrintRenter.currency),
                  },
                  {
                    label: isFr ? 'Retenues / Dommages' : 'Deductions',
                    value: formatCurrencyAmount(deductedSum, cautionPrintRenter.currency),
                  },
                  {
                    label: isFr ? 'Dossiers de caution' : 'Deposit Records',
                    value: String(depositsForPrint.length),
                  },
                ],
              },
            ],
            tableHeaders:
              depositsForPrint.length > 0
                ? ['N° Reçu', 'Unité / Salle', 'Méthode', 'Montant', 'Statut', 'Date']
                : undefined,
            tableRows:
              depositsForPrint.length > 0
                ? depositsForPrint.map((d) => [
                    d.depositReceiptNumber || d.id.slice(0, 8).toUpperCase(),
                    d.unitName || '—',
                    d.paymentMethod,
                    formatCurrencyAmount(d.amount, d.currency),
                    d.status,
                    d.collectedAt ? d.collectedAt.split('T')[0] : '—',
                  ])
                : undefined,
            signatureLeft: isFr ? 'Signature Organisateur / Locataire' : 'Renter Signature',
            signatureRight: isFr ? 'Cachet & Signature Établissement' : 'Facility Stamp & Signature',
            qrValue: `ATRIUM:CERT:CAUTION:${cautionPrintRenter.id}`,
            barcodeValue: cautionPrintRenter.idDocNumber || cautionPrintRenter.id.slice(0, 12).toUpperCase(),
            barcodeFormat: 'code128',
            footerNote: isFr
              ? 'La caution est restituée après état des lieux de sortie contradictoire sans réserve.'
              : 'Security deposit is released upon satisfactory post-event inspection.',
          },
        ];

        return (
          <PrintSheetModal
            isOpen={Boolean(cautionPrintRenter)}
            onClose={() => setCautionPrintRenter(null)}
            language={language as 'en' | 'fr' | 'ar'}
            format={cautionPrintFormat}
            title={isFr ? 'Reçu Officiel de Caution' : 'Security Deposit Receipt'}
            subtitle={cautionPrintRenter.fullName}
            pages={pages}
          />
        );
      })()}
    </div>
  );
};
