import React, { useState, useMemo, useRef, useCallback, useEffect, Suspense, lazy } from 'react';
import {
  Plus,
  DoorOpen,
  Edit2,
  Check,
  X,
  Calendar,
  Power,
  AlertTriangle,
  Trash2,
  ShoppingBag,
  Boxes,
  Truck,
  ShieldAlert,
  ChevronDown,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalPricingRulesFromState,
  selectCurrentRentalContractTemplatesFromState,
  selectCurrentRentalAssetLogsFromState,
  selectCurrentRentalCoworkingSubscriptionsFromState,
  selectCurrentRentalRentersFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentMembersFromState,
  selectCurrentProductsFromState,
  useAtriumActions,
} from '../../../services/store';
import { BoutiqueCaissePanel } from '../../shared/boutique/BoutiqueCaissePanel';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import { getBoutiqueStrings } from '../../shared/boutique/boutiqueI18n';
import { getToneForKey } from '../../shared/boutique/ArticlesCatalogPanel';
import type {
  BoutiqueCatalogItem,
  BoutiqueCustomerOption,
} from '../../shared/boutique/boutiqueTypes';

const loadFournisseursTab = () =>
  import('../../shared/boutique/FournisseursTab').then((m) => ({ default: m.FournisseursTab }));
const FournisseursTabLazy = lazy(loadFournisseursTab);
import { runUndoBatch } from '../../../services/undoEngine';
import {
  RentableUnit,
  RentableUnitType,
  RentableUnitStatus,
  RentalMode,
} from '../../../types/index';
import { formatCurrencyAmount, localizeStatus } from '../../../utils/rules';
import { convertFreelanceAmountToTarget } from '../../../utils/freelanceDepth';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import {
  evaluateCoworkingSubscriptionUsage,
  evaluateGearAssetAvailability,
  evaluateVehicleFleetAlerts,
  resolveUnitRentalMode,
} from '../../../utils/rentalDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { BookingModal } from './BookingModal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { AtriumButton } from '../../ui/AtriumButton';
import {
  resolveInitialDisclosureState,
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';
import { BeadTabs } from '../../ui/live/BeadTabs';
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
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type DrawerTab = 'fiche' | 'planning' | 'rates';

const extractStr = (val: any): string =>
  typeof val === 'string' ? val : val?.target?.value ?? String(val ?? '');

export const VenueInventoryView: React.FC = () => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    account,
    currentUser,
    currentBusiness,
    rentableUnits,
    rentalBookings,
    rentalPricingRules,
    rentalContractTemplates,
    rentalAssetLogs,
    rentalCoworkingSubscriptions,
    rentalRenters,
    members,
    products,
    currentBranch,
    branches,
    activeRentalRole,
    currentBusinessConfig,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      rentalPricingRules: selectCurrentRentalPricingRulesFromState(s),
      rentalContractTemplates: selectCurrentRentalContractTemplatesFromState(s),
      rentalAssetLogs: selectCurrentRentalAssetLogsFromState(s),
      rentalCoworkingSubscriptions: selectCurrentRentalCoworkingSubscriptionsFromState(s),
      rentalRenters: selectCurrentRentalRentersFromState(s),
      members: selectCurrentMembersFromState(s),
      products: selectCurrentProductsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      activeRentalRole: s.activeRentalRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    createRentableUnit,
    updateRentableUnit,
    deleteRentableUnit,
    upsertRentalPricingRule,
    deleteRentalPricingRule,
    upsertRentalContractTemplate,
    deleteRentalContractTemplate,
    recordRentalAssetCheckLog,
    upsertRentalCoworkingSubscription,
    consumeRentalCoworkingHours,
    retryCloudSync,
  } = useAtriumActions();

  const boutiqueStrings = useMemo(() => getBoutiqueStrings(language), [language]);
  const businessCurrency = useBusinessCurrency();
  const categoryCaps = useMemo(
    () =>
      resolveCategoryCapabilities(
        currentBusiness?.category || 'rental_booking',
        currentUser?.role,
        currentBusinessConfig
      ),
    [currentBusiness?.category, currentUser?.role, currentBusinessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    currentBusinessConfig?.tradePresetId ||
      Array.isArray(currentBusinessConfig?.enabledModules)
  );
  const canShowFleetTab =
    !hasExplicitModuleOrPreset ||
    categoryCaps.isModuleEnabled('car_fleet_records');
  const canShowGearTab =
    !hasExplicitModuleOrPreset ||
    categoryCaps.isModuleEnabled('asset_serial_checkout');
  const canShowCoworkingTab =
    !hasExplicitModuleOrPreset ||
    categoryCaps.isModuleEnabled('coworking_desks');

  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('rental_booking', {
        currentUser,
        accountId: account?.id,
        businessId: currentBusiness?.id,
        branchId: currentBranch?.id,
        activeRentalRole,
        businessConfig: currentBusinessConfig,
      }),
    [
      currentUser,
      account?.id,
      currentBusiness?.id,
      currentBranch?.id,
      activeRentalRole,
      currentBusinessConfig,
    ]
  );

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<
    'caisse' | 'catalog' | 'fournisseurs' | 'fleet' | 'gear' | 'coworking' | 'rules'
  >(() => (perms.canUseCaisse ? 'caisse' : 'catalog'));

  useGuideEnsureTab(
    ['shop'],
    ['caisse', 'catalog', 'fournisseurs', 'fleet', 'gear', 'coworking', 'rules'],
    setActiveWorkspaceTab
  );

  const workspaceTabOptions = useMemo(() => {
    const maintenanceAlertCount =
      rentableUnits.filter((u) => u.status === 'Maintenance').length +
      products.filter((p) => p.stockQuantity <= (p.reorderLevel ?? 5)).length;
    const opts: Array<{
      value: 'caisse' | 'catalog' | 'fournisseurs' | 'fleet' | 'gear' | 'coworking' | 'rules';
      label: string;
      icon?: React.ReactNode;
      count?: number;
    }> = [];
    if (perms.canUseCaisse) {
      opts.push({
        value: 'caisse',
        label: boutiqueStrings.tabCaisse,
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    opts.push({
      value: 'catalog',
      label: boutiqueStrings.tabCatalogue,
      icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
      count: maintenanceAlertCount > 0 ? maintenanceAlertCount : undefined,
    });
    if (perms.canViewSuppliers) {
      opts.push({
        value: 'fournisseurs',
        label: boutiqueStrings.tabSuppliers,
        icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    if (canShowFleetTab) {
      opts.push({ value: 'fleet', label: t('venue_depth_tab_fleet') });
    }
    if (canShowGearTab) {
      opts.push({ value: 'gear', label: t('venue_depth_tab_gear') });
    }
    if (canShowCoworkingTab) {
      opts.push({ value: 'coworking', label: t('venue_depth_tab_coworking') });
    }
    if ((perms.canManageCatalogue || perms.isExecutive) && !perms.isReadOnlyAuditor) {
      opts.push({ value: 'rules', label: t('venue_depth_tab_rules') });
    }
    return opts;
  }, [
    perms,
    rentableUnits,
    products,
    boutiqueStrings,
    t,
    canShowFleetTab,
    canShowGearTab,
    canShowCoworkingTab,
  ]);

  useEffect(() => {
    if (!workspaceTabOptions.some((o) => o.value === activeWorkspaceTab)) {
      setActiveWorkspaceTab(workspaceTabOptions[0]?.value || 'catalog');
    }
  }, [workspaceTabOptions, activeWorkspaceTab]);

  const venueCatalogItems: BoutiqueCatalogItem[] = useMemo(() => {
    const unitItems: BoutiqueCatalogItem[] = rentableUnits.map((u) => ({
      id: u.id,
      kind: u.status === 'Maintenance' ? 'product' : 'service',
      name: u.name,
      sku: u.code,
      barcode: u.serialNumber || u.plateNumber || u.code,
      category: u.type,
      priceDzd: u.hourlyRate || u.dailyRate || 0,
      costDzd: 0,
      stockQuantity: u.status === 'Maintenance' ? 0 : 1,
      reorderLevel: 0,
      unit: 'h',
      branchId: u.branchId,
      description: `${formatCurrencyAmount(u.hourlyRate, u.currency)}/h · ${formatCurrencyAmount(u.dailyRate, u.currency)}/j · ${u.capacity} pl.`,
      isActive: u.status !== 'Maintenance',
    }));
    const productItems: BoutiqueCatalogItem[] = products.map((p) => ({
      id: p.id,
      kind: 'product',
      name: p.name,
      sku: p.sku || p.id.slice(-6).toUpperCase(),
      barcode: p.barcode,
      pluCode: p.pluCode,
      category: p.category || 'Boutique',
      priceDzd: p.price.amount,
      costDzd: perms.canManageCatalogue ? p.costPrice ?? p.cost?.amount ?? 0 : 0,
      stockQuantity: p.stockQuantity,
      reorderLevel: p.reorderLevel ?? 5,
      unit: p.unit,
      taxRate: p.taxRate,
      branchId: p.branchId,
      description: p.description,
      isActive: p.isActive !== false,
      rawProduct: p,
    }));
    return [...unitItems, ...productItems];
  }, [rentableUnits, products, perms.canManageCatalogue]);

  const venueCustomerOptions: BoutiqueCustomerOption[] = useMemo(() => {
    const out: BoutiqueCustomerOption[] = [];
    const seen = new Set<string>();
    rentalRenters.forEach((r) => {
      if (seen.has(r.id)) return;
      seen.add(r.id);
      out.push({
        id: r.id,
        name: r.fullName,
        subtitle: [r.companyName, r.phone].filter(Boolean).join(' · '),
        mono: (r.fullName || 'L').charAt(0).toUpperCase(),
        tone: getToneForKey(r.id),
        phone: r.phone,
      });
    });
    members.forEach((m) => {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      out.push({
        id: m.id,
        name: m.fullName,
        subtitle: [m.membershipPlanName, m.phoneNumber].filter(Boolean).join(' · '),
        mono: (m.fullName || 'C').charAt(0).toUpperCase(),
        tone: getToneForKey(m.id),
        phone: m.phoneNumber,
      });
    });
    return out;
  }, [rentalRenters, members]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const tabTransition = useTabTransition(activeWorkspaceTab, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayTab = tabTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [unitToEdit, setUnitToEdit] = useState<RentableUnit | null>(null);
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedUnitIds, setPinnedUnitIds] = useState<Set<string>>(() => new Set<string>());
  const [unitSortBy, setUnitSortBy] = useState<string>('name');
  const [unitSortDir, setUnitSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedUnit, setSelectedUnit] = useState<RentableUnit | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('fiche');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedUnitForBooking, setSelectedUnitForBooking] = useState<string | undefined>(
    undefined
  );

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<RentableUnitType>('Hall');
  const [capacity, setCapacity] = useState('');
  const [surfaceAreaSqm, setSurfaceAreaSqm] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [amenitiesStr, setAmenitiesStr] = useState('');
  const [description, setDescription] = useState('');
  const [colorHex, setColorHex] = useState('#8B5CF6');
  const [plateNumber, setPlateNumber] = useState('');
  const [vin, setVin] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [odometerKm, setOdometerKm] = useState('');
  const [fuelLevelPct, setFuelLevelPct] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [techControlExpiry, setTechControlExpiry] = useState('');
  const [weekendMultiplier, setWeekendMultiplier] = useState('1');
  const [graceMinutes, setGraceMinutes] = useState('15');
  const [lateHourlyRate, setLateHourlyRate] = useState('');
  const [showAdvancedUnitDetails, setShowAdvancedUnitDetails] = useState(false);

  // Sub-tab forms: Fleet / Gear Inspection
  const [logUnitId, setLogUnitId] = useState('');
  const [logType, setLogType] = useState<'checkout' | 'checkin' | 'maintenance'>('checkin');
  const [logMileage, setLogMileage] = useState('');
  const [logFuelPct, setLogFuelPct] = useState('');
  const [logDamageDetected, setLogDamageDetected] = useState(false);
  const [logDamageDzd, setLogDamageDzd] = useState('0');
  const [logNotes, setLogNotes] = useState('');

  // Sub-tab forms: Coworking Pass / Hour Pack
  const [cwRenterId, setCwRenterId] = useState('');
  const [cwPlanName, setCwPlanName] = useState('Pro Desk 40h Pack');
  const [cwPlanKind, setCwPlanKind] = useState<'monthly_pass' | 'hour_pack'>('hour_pack');
  const [cwIncludedHours, setCwIncludedHours] = useState('40');
  const [cwMonthlyFeeDzd, setCwMonthlyFeeDzd] = useState('18000');

  // Sub-tab forms: Pricing Rule & Contract Template
  const [ruleName, setRuleName] = useState('');
  const [ruleWeekendMult, setRuleWeekendMult] = useState('1.25');
  const [ruleSeasonalMult, setRuleSeasonalMult] = useState('1.15');
  const [ruleSeasonStart, setRuleSeasonStart] = useState('');
  const [ruleSeasonEnd, setRuleSeasonEnd] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplMode, setTplMode] = useState<RentalMode | 'all'>('all');
  const [tplBody, setTplBody] = useState(
    'RENTAL AGREEMENT — {{business_name}}\nLessee: {{renter_name}}\nUnit: {{unit_name}} ({{plate_or_serial}})\nPeriod: {{start_date}} -> {{end_date}}\nTotal: {{total_amount}}'
  );

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    rentableUnits.forEach((u) => {
      const bName = resolveRecordBranch(u, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [rentableUnits, branchesById, currentBranch, language]);

  const activeUnit = useMemo(() => {
    if (!selectedUnit) return null;
    return rentableUnits.find((u) => u.id === selectedUnit.id) || null;
  }, [selectedUnit, rentableUnits]);

  const filteredUnits = useMemo(() => {
    return rentableUnits.filter((u) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(u, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (selectedTypeFilter !== 'All' && u.type !== selectedTypeFilter) return false;
      if (statusFilter !== 'All' && u.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          u.name.toLowerCase().includes(q) ||
          u.code.toLowerCase().includes(q) ||
          (u.description && u.description.toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }
      return true;
    });
  }, [
    rentableUnits,
    branchFilter,
    selectedTypeFilter,
    statusFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedUnits = useMemo(() => {
    return [...filteredUnits].sort((a, b) => {
      const aPinned = pinnedUnitIds.has(a.id);
      const bPinned = pinnedUnitIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      if (unitSortBy === 'name' || unitSortBy === 'code') {
        const cmp = a.name.localeCompare(b.name);
        return unitSortDir === 'asc' ? cmp : -cmp;
      }
      if (unitSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return unitSortDir === 'asc' ? cmp : -cmp;
      }
      if (unitSortBy === 'capacity') {
        return unitSortDir === 'asc' ? a.capacity - b.capacity : b.capacity - a.capacity;
      }
      if (unitSortBy === 'surface') {
        const aSurf = a.surfaceAreaSqm || 0;
        const bSurf = b.surfaceAreaSqm || 0;
        return unitSortDir === 'asc' ? aSurf - bSurf : bSurf - aSurf;
      }
      if (unitSortBy === 'rates') {
        return unitSortDir === 'asc' ? a.hourlyRate - b.hourlyRate : b.hourlyRate - a.hourlyRate;
      }
      if (unitSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return unitSortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [
    filteredUnits,
    pinnedUnitIds,
    unitSortBy,
    unitSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const totalSpaces = rentableUnits.length;
  const availableSpaces = rentableUnits.filter((u) => u.status === 'Available').length;
  const totalCapacity = rentableUnits.reduce((sum, u) => sum + u.capacity, 0);
  const averageHourlyRate =
    totalSpaces > 0
      ? Math.round(
          rentableUnits.reduce(
            (sum, u) =>
              sum +
              convertFreelanceAmountToTarget(
                u.hourlyRate,
                u.currency || businessCurrency,
                businessCurrency,
                currentBusinessConfig?.categorySettings
              ),
            0
          ) / totalSpaces
        )
      : 0;

  const handleOpenAdd = useCallback(() => {
    setUnitToEdit(null);
    setName('');
    setCode('');
    setType('Room');
    setCapacity('');
    setSurfaceAreaSqm('');
    setHourlyRate('');
    setDailyRate('');
    setAmenitiesStr('');
    setDescription('');
    setColorHex('#3B82F6');
    setPlateNumber('');
    setVin('');
    setMakeModel('');
    setSerialNumber('');
    setOdometerKm('');
    setFuelLevelPct('');
    setInsuranceExpiry('');
    setTechControlExpiry('');
    setWeekendMultiplier('1');
    setGraceMinutes('15');
    setLateHourlyRate('');
    setShowAdvancedUnitDetails(false);
    setIsAddModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((unit: RentableUnit) => {
    setUnitToEdit(unit);
    setName(unit.name);
    setCode(unit.code);
    setType(unit.type);
    setCapacity(unit.capacity ? String(unit.capacity) : '');
    setSurfaceAreaSqm(unit.surfaceAreaSqm ? String(unit.surfaceAreaSqm) : '');
    setHourlyRate(unit.hourlyRate !== undefined ? String(unit.hourlyRate) : '');
    setDailyRate(unit.dailyRate !== undefined ? String(unit.dailyRate) : '');
    setAmenitiesStr(unit.amenities.join(', '));
    setDescription(unit.description);
    setColorHex(unit.colorHex || '#8B5CF6');
    setPlateNumber(unit.plateNumber || '');
    setVin(unit.vin || '');
    setMakeModel(unit.makeModel || '');
    setSerialNumber(unit.serialNumber || '');
    setOdometerKm(unit.odometerKm !== undefined ? String(unit.odometerKm) : '');
    setFuelLevelPct(unit.fuelLevelPct !== undefined ? String(unit.fuelLevelPct) : '');
    setInsuranceExpiry(unit.insuranceExpiry || '');
    setTechControlExpiry(unit.techControlExpiry || '');
    setWeekendMultiplier(unit.weekendMultiplier !== undefined ? String(unit.weekendMultiplier) : '1');
    setGraceMinutes(unit.graceMinutes !== undefined ? String(unit.graceMinutes) : '15');
    setLateHourlyRate(unit.lateHourlyRate !== undefined ? String(unit.lateHourlyRate) : '');
    setShowAdvancedUnitDetails(
      resolveInitialDisclosureState(true, [
        unit.weekendMultiplier !== undefined && unit.weekendMultiplier !== 1,
        unit.graceMinutes !== undefined && unit.graceMinutes !== 15,
        unit.lateHourlyRate,
        unit.amenities.length > 0,
        unit.description,
      ])
    );
    setIsAddModalOpen(true);
  }, []);

  const handleSaveUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast({
        type: 'warning',
        title: isFr ? 'Nom manquant' : 'Missing Space Name',
        message: isFr
          ? 'Veuillez saisir un nom pour cet espace.'
          : 'Please provide a name for this rentable hall or unit.',
      });
      return;
    }
    const parsedCapacity = capacity.trim() === '' ? 1 : parseInt(capacity, 10);
    const hasHourly = hourlyRate.trim() !== '';
    const hasDaily = dailyRate.trim() !== '';
    const parsedHourly = hasHourly ? parseFloat(hourlyRate) : 0;
    const parsedDaily = hasDaily ? parseFloat(dailyRate) : 0;
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      showToast({
        type: 'warning',
        title: isFr ? 'Capacité invalide' : 'Invalid Capacity',
        message: isFr
          ? 'La capacité doit être d’au moins 1 place.'
          : 'Capacity must be at least 1.',
      });
      return;
    }
    if (
      (!hasHourly && !hasDaily) ||
      !Number.isFinite(parsedHourly) ||
      parsedHourly < 0 ||
      !Number.isFinite(parsedDaily) ||
      parsedDaily < 0
    ) {
      showToast({
        type: 'warning',
        title: isFr ? 'Tarif requis' : 'Rate Required',
        message: isFr
          ? `Veuillez saisir au moins un tarif horaire ou journalier (${businessCurrency}).`
          : `Please enter at least an hourly or daily rate (${businessCurrency}).`,
      });
      return;
    }
    const parsedSurface =
      surfaceAreaSqm.trim() !== '' && Number.isFinite(parseFloat(surfaceAreaSqm))
        ? parseFloat(surfaceAreaSqm)
        : undefined;
    const amenitiesList = amenitiesStr
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    const extraFields: Partial<RentableUnit> = {
      rentalMode: resolveUnitRentalMode({ type }),
      plateNumber: plateNumber.trim() || undefined,
      vin: vin.trim() || undefined,
      makeModel: makeModel.trim() || undefined,
      serialNumber: serialNumber.trim() || undefined,
      odometerKm: odometerKm.trim() !== '' ? Number(odometerKm) : undefined,
      fuelLevelPct: fuelLevelPct.trim() !== '' ? Number(fuelLevelPct) : undefined,
      insuranceExpiry: insuranceExpiry.trim() || undefined,
      techControlExpiry: techControlExpiry.trim() || undefined,
      weekendMultiplier: weekendMultiplier.trim() !== '' ? Number(weekendMultiplier) : undefined,
      graceMinutes: graceMinutes.trim() !== '' ? Number(graceMinutes) : undefined,
      lateHourlyRate: lateHourlyRate.trim() !== '' ? Number(lateHourlyRate) : undefined,
    };

    if (unitToEdit) {
      updateRentableUnit(unitToEdit.id, {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        type,
        capacity: parsedCapacity,
        surfaceAreaSqm: parsedSurface,
        hourlyRate: parsedHourly,
        dailyRate: parsedDaily,
        amenities: amenitiesList,
        description: description.trim(),
        colorHex,
        ...extraFields,
      });
    } else {
      createRentableUnit({
        name: name.trim(),
        code: code.trim().toUpperCase() || `UNIT-${Date.now().toString().slice(-4)}`,
        type,
        capacity: parsedCapacity,
        surfaceAreaSqm: parsedSurface,
        hourlyRate: parsedHourly,
        dailyRate: parsedDaily,
        currency: businessCurrency,
        status: 'Available',
        amenities: amenitiesList,
        description: description.trim(),
        colorHex,
        ...extraFields,
      });
    }
    setIsAddModalOpen(false);
  };

  const handleToggleStatus = useCallback(
    (unit: RentableUnit) => {
      const nextStatus: RentableUnitStatus =
        unit.status === 'Available' ? 'Maintenance' : 'Available';
      updateRentableUnit(unit.id, { status: nextStatus });
    },
    [updateRentableUnit]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedTypeFilter('All');
    setStatusFilter('All');
    setBranchFilter('All');
  }, []);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (selectedTypeFilter !== 'All' ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedTypeFilter !== 'All') {
      chips.push({
        key: 'type',
        label: `${isAr ? 'النوع' : isFr ? 'Type' : 'Type'}: ${selectedTypeFilter}`,
        onRemove: () => setSelectedTypeFilter('All'),
      });
    }
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: `${t('venue_inv_col_status')}: ${statusFilter}`,
        onRemove: () => setStatusFilter('All'),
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
  }, [selectedTypeFilter, statusFilter, branchFilter, t, isAr, isFr]);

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
            count: rentableUnits.length,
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
        label: t('venue_inv_type'),
        value: selectedTypeFilter,
        onChange: setSelectedTypeFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All' },
          { value: 'Hall', label: t('venue_type_hall') },
          { value: 'Studio', label: t('venue_type_studio') },
          { value: 'Room', label: t('venue_type_room') },
          { value: 'Court', label: t('venue_type_court') },
          { value: 'Desk', label: t('venue_type_desk') },
          { value: 'Vehicle', label: t('venue_type_vehicle') },
          { value: 'Gear', label: t('venue_type_gear') },
        ],
      },
      {
        id: 'status',
        label: t('venue_inv_col_status'),
        value: statusFilter,
        onChange: setStatusFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All', count: rentableUnits.length },
          {
            value: 'Available',
            label: isAr ? 'متاحة' : isFr ? 'Disponible' : 'Available',
            count: availableSpaces,
          },
          {
            value: 'Occupied',
            label: t('venue_kpi_in_use'),
            count: rentableUnits.filter((u) => u.status === 'Occupied').length,
          },
          {
            value: 'Maintenance',
            label: isAr ? 'صيانة' : 'Maintenance',
            count: rentableUnits.filter((u) => u.status === 'Maintenance').length,
          },
        ],
      },
    ],
    [
      isAr,
      isFr,
      branchFilter,
      rentableUnits,
      branchCounts,
      t,
      selectedTypeFilter,
      statusFilter,
      availableSpaces,
    ]
  );

  const handleExportUnitsCSV = useCallback(() => {
    const headers = [
      isAr ? 'رمز القاعة' : 'Code',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'الاسم' : 'Name',
      isAr ? 'النوع' : 'Type',
      isAr ? 'الطاقة الاستيعابية' : 'Capacity',
      isAr ? 'المساحة م²' : 'Surface (sqm)',
      isAr ? 'السعر بالساعة' : 'Hourly Rate',
      isAr ? 'السعر باليوم' : 'Daily Rate',
      isAr ? 'الحالة' : 'Status',
      isAr ? 'الميزات والتجهيزات' : 'Amenities',
    ];
    const rows = sortedUnits.map((u) => [
      u.code,
      resolveRecordBranch(u, branchesById, currentBranch, language).name,
      u.name,
      u.type,
      u.capacity,
      u.surfaceAreaSqm || '',
      u.hourlyRate,
      u.dailyRate,
      u.status,
      u.amenities.join('; '),
    ]);
    downloadCsvSafe(
      `atrium-venue-spaces-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
    showToast({
      type: 'success',
      title: isAr ? 'تم التصدير' : isFr ? 'Export CSV réussi' : 'CSV Exported',
      message: `${sortedUnits.length} ${isFr ? 'espaces exportés.' : 'spaces exported.'}`,
      category: 'rental_booking',
    });
  }, [sortedUnits, branchesById, currentBranch, language, isAr, isFr]);

  const unitColumns: ColumnDefinition<RentableUnit>[] = useMemo(
    () => [
      {
        key: 'name',
        header: t('venue_inv_col_space'),
        width: '2.3*',
        minWidth: '210px',
        sortable: true,
        renderCell: (u) => {
          const localizedType =
            u.type === 'Hall'
              ? t('venue_type_hall')
              : u.type === 'Studio'
              ? t('venue_type_studio')
              : u.type === 'Room'
              ? t('venue_type_room')
              : u.type === 'Court'
              ? t('venue_type_court')
              : u.type === 'Vehicle'
              ? t('venue_type_vehicle')
              : u.type === 'Gear' || u.type === 'Equipment'
              ? t('venue_type_gear')
              : t('venue_type_desk');
          return (
            <div className="flex items-center gap-3">
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs"
                style={{ backgroundColor: u.colorHex || '#8B5CF6' }}
              />
              <div className="min-w-0">
                <div className="font-semibold text-[var(--ink)] truncate">{u.name}</div>
                <div className="t-cap text-[var(--muted)] truncate">
                  {u.code} · {localizedType}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.3*',
        minWidth: '125px',
        sortable: true,
        renderCell: (u) => {
          const bInfo = resolveRecordBranch(u, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--r-check,6px)] t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'capacity',
        header: t('venue_inv_col_capacity'),
        width: '1.1*',
        minWidth: '105px',
        sortable: true,
        renderCell: (u) => (
          <span className="font-medium t-small text-[var(--ink)] tabular-nums">
            {t('venue_card_capacity', language, { count: u.capacity })}
          </span>
        ),
      },
      {
        key: 'surface',
        header: t('venue_inv_surface'),
        width: '1.1*',
        minWidth: '100px',
        sortable: true,
        renderCell: (u) => (
          <span className="t-cap text-[var(--atr-ink-2)] tabular-nums">
            {u.surfaceAreaSqm
              ? t('venue_inv_surface_unit', language, { surface: u.surfaceAreaSqm })
              : '--'}
          </span>
        ),
      },
      {
        key: 'rates',
        header: t('venue_inv_col_rates'),
        width: '1.8*',
        minWidth: '160px',
        sortable: true,
        renderCell: (u) => (
          <div className="t-cap space-y-0.5">
            <div className="font-semibold text-[var(--ink)] tabular-nums">
              {formatCurrencyAmount(u.hourlyRate, u.currency)} / {t('venue_inv_hourly_short')}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums">
              {formatCurrencyAmount(u.dailyRate, u.currency)} / {t('venue_inv_daily_short')}
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: t('venue_inv_col_status'),
        width: '1.2*',
        minWidth: '110px',
        sortable: true,
        renderCell: (u) => {
          const localizedStatus =
            u.status === 'Available'
              ? isAr
                ? 'متاحة'
                : isFr
                ? 'Disponible'
                : 'Available'
              : u.status === 'Occupied'
              ? t('venue_kpi_in_use')
              : isAr
              ? 'صيانة'
              : 'Maintenance';
          return (
            <span
              className={`inline-block px-2.5 py-1 rounded-full t-small font-semibold tracking-wide ${
                u.status === 'Available'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : u.status === 'Occupied'
                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
            >
              {localizedStatus}
            </span>
          );
        },
      },
    ],
    [t, language, isAr, isFr, branchesById, currentBranch]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: rentableUnits.length > 0,
  });

  if (showSkeleton && (rentableUnits.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.3*', minWidth: '180px' },
          { width: '1.5*', minWidth: '130px' },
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
        icon={<DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('venue_inv_title')}
        primaryAction={
          !perms.canManageCatalogue ||
          activeWorkspaceTab === 'caisse' ||
          activeWorkspaceTab === 'fournisseurs' ||
          activeWorkspaceTab === 'rules'
            ? undefined
            : activeWorkspaceTab === 'fleet'
            ? {
                label: isAr ? 'مركبة جديدة' : isFr ? 'Nouveau Véhicule' : 'New Vehicle',
                onClick: () => {
                  handleOpenAdd();
                  setType('Vehicle');
                  setCapacity('5');
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'new-venue-vehicle',
              }
            : activeWorkspaceTab === 'gear'
            ? {
                label: isAr ? 'معدات جديدة' : isFr ? 'Nouveau Matériel' : 'New Gear',
                onClick: () => {
                  handleOpenAdd();
                  setType('Gear');
                  setCapacity('1');
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'new-venue-gear',
              }
            : activeWorkspaceTab === 'coworking'
            ? {
                label: isAr ? 'اشتراك جديد' : isFr ? 'Nouveau Pass' : 'New Pass',
                onClick: () => {
                  const el = document.getElementById('venue-coworking-form');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => el?.querySelector<HTMLInputElement>('input')?.focus(), 80);
                },
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'new-coworking-pass',
              }
            : {
                label: t('venue_inv_btn_new_space'),
                onClick: handleOpenAdd,
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'new-venue-space',
              }
        }
      />

      {/* 7.5 Vertical Modes & Configuration Switcher */}
      <BeadTabs
        value={activeWorkspaceTab}
        onValueChange={(v) => setActiveWorkspaceTab(v as typeof activeWorkspaceTab)}
        onTransitionSettle={tabTransition.notifySettled}
        onTabHover={(id) => {
          if (id === 'fournisseurs') void loadFournisseursTab();
        }}
        aria-label={isAr ? 'أقسام الأصول' : isFr ? 'Modes de location' : 'Rental workspace modes'}
        options={workspaceTabOptions}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeWorkspaceTab === 'caisse'
                ? 'kiosk'
                : activeWorkspaceTab === 'fournisseurs'
                ? 'split_workspace'
                : activeWorkspaceTab === 'catalog'
                ? viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
                : activeWorkspaceTab === 'rules'
                ? 'form_cards'
                : 'collection_grid'
            }
          />
        }
      >
      {displayTab === 'caisse' && perms.canUseCaisse && (
        <BoutiqueCaissePanel
          category="rental_booking"
          catalogItems={venueCatalogItems}
          perms={perms}
          isActiveTab={displayTab === 'caisse'}
          customerOptionsOverride={venueCustomerOptions}
          onAddCatalogItem={perms.canManageCatalogue ? handleOpenAdd : undefined}
          onInspectItem={(item) => {
            const unit = rentableUnits.find((u) => u.id === item.id);
            if (unit) {
              setSelectedUnit(unit);
              setActiveWorkspaceTab('catalog');
            }
          }}
        />
      )}

      {displayTab === 'fournisseurs' && perms.canViewSuppliers && (
        <Suspense fallback={<VerticalTabSkeleton preset="split_workspace" />}>
          <FournisseursTabLazy
            canManageSuppliers={perms.canManageSuppliers}
            language={language}
            strings={boutiqueStrings}
          />
        </Suspense>
      )}

      {displayTab === 'catalog' && (
        <div className="space-y-6">
          <ScreenKpiBanner
            heading={
              isAr
                ? 'سعة المرافق & أداء الحظيرة'
                : isFr
                ? 'Capacité des Espaces & Performance'
                : 'Venue Capacity & Portfolio Performance'
            }
            language={language}
            primaryCard={{
              label: isAr
                ? 'القاعات الجاهزة للاستغلال'
                : isFr
                ? 'Espaces Disponibles'
                : 'Available Spaces',
              badgeText: `${availableSpaces} / ${totalSpaces} ${isAr ? 'جاهزة' : isFr ? 'prêtes' : 'ready'}`,
              count: availableSpaces,
              tone: 'emerald',
              isActive: statusFilter === 'Available',
              onToggle: () =>
                setStatusFilter((prev) => (prev === 'Available' ? 'All' : 'Available')),
            }}
            secondaryCard={{
              label: isAr
                ? 'طاقة الاستقبال الإجمالية'
                : isFr
                ? "Capacité d'Accueil Totale"
                : 'Total Guest Capacity',
              badgeText: isAr ? 'مقعد / ضيف' : isFr ? 'places' : 'seats',
              count: totalCapacity,
              tone: 'terracotta',
              isActive: selectedTypeFilter === 'Hall',
              onToggle: () => setSelectedTypeFilter((prev) => (prev === 'Hall' ? 'All' : 'Hall')),
            }}
            darkCard={{
              label: isAr
                ? 'متوسط السعر الساعي'
                : isFr
                ? 'Tarif Horaire Moyen'
                : 'Average Hourly Rate',
              badgeCount: totalSpaces,
              badgePrefix: '',
              badgeSuffix: isAr ? 'مرافق' : isFr ? 'espaces' : 'spaces',
              valueCount: averageHourlyRate,
              valuePrefix: '',
              formatValue: (v) => formatCurrencyAmount(v, businessCurrency),
              caption: isFr ? 'Tarification de base' : 'Baseline Facility Index',
            }}
          />
          <ScreenPod>
        {!perms.canManageCatalogue && (
          <div className="mb-3 px-3.5 py-2 rounded-[10px] bg-[var(--atr-soft)] border border-[var(--atr-line)] flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-2)]">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span>{boutiqueStrings.readOnlyBanner}</span>
          </div>
        )}
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'دليل القاعات والمرافق'
              : isFr
              ? 'Catalogue des Espaces'
              : 'Spaces Catalog'
          }
          liveRegionText={`${sortedUnits.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('venue_inv_search_ph')}
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : isFr ? 'Tous' : 'All', count: totalSpaces },
            { value: 'Hall', label: isAr ? 'قاعات' : isFr ? 'Salles' : 'Halls' },
            { value: 'Studio', label: isAr ? 'أستوديوهات' : 'Studios' },
            { value: 'Room', label: isAr ? 'اجتماعات' : isFr ? 'Réunion' : 'Rooms' },
            { value: 'Court', label: isAr ? 'ملاعب' : isFr ? 'Terrains' : 'Courts' },
            { value: 'Desk', label: isAr ? 'مكاتب' : isFr ? 'Bureaux' : 'Desks' },
            { value: 'Vehicle', label: t('venue_type_vehicle') },
            { value: 'Gear', label: t('venue_type_gear') },
          ]}
          statusValue={selectedTypeFilter}
          onStatusChange={setSelectedTypeFilter}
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
          onExport={handleExportUnitsCSV}
          activeChips={activeChips}
          onResetAllFilters={handleResetFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<RentableUnit>
          hideToolbar
          items={sortedUnits}
          keyExtractor={(u) => u.id}
          viewMode={viewTransition.settledTab}
          defaultViewMode="grid"
          columns={unitColumns}
          sortBy={unitSortBy}
          sortDirection={unitSortDir}
          onSortChange={(key, dir) => {
            setUnitSortBy(key);
            setUnitSortDir(dir);
          }}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          openItemId={activeUnit?.id || null}
          onItemClick={(u, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedUnit(u);
          }}
          onViewDetails={(u, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedUnit(u);
          }}
          onEdit={perms.canManageCatalogue ? handleOpenEdit : undefined}
          pinnedIds={pinnedUnitIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedUnitIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onDelete={
            perms.canManageCatalogue
              ? (u) => {
                  deleteRentableUnit(u.id);
                  if (selectedUnit?.id === u.id) setSelectedUnit(null);
                }
              : undefined
          }
          selectedIds={selectedUnitIds}
          onSelectionChange={setSelectedUnitIds}
          bulkSecondaryAction={
            perms.canManageCatalogue
              ? {
                  label: isAr ? 'تعيين كمتاحة' : isFr ? 'Rendre Disponible' : 'Mark Available',
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: (ids: Set<string>) => {
                    if (ids.size === 0) return;
                    runUndoBatch(
                      {
                        vertical: 'rental_booking',
                        operationType: 'bulk',
                        affectedCount: ids.size,
                        summary: isAr
                          ? `تفعيل فضاءات (${ids.size})`
                          : isFr
                          ? `Mise à disposition (${ids.size})`
                          : `Mark spaces available (${ids.size})`,
                      },
                      () => {
                        ids.forEach((id) => updateRentableUnit(id, { status: 'Available' }));
                      }
                    );
                    setSelectedUnitIds(new Set<string>());
                  },
                }
              : undefined
          }
          onBulkDelete={
            perms.canManageCatalogue
              ? (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'rental_booking',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف فضاءات (${ids.size})`
                        : isFr
                        ? `Suppression espaces (${ids.size})`
                        : `Delete spaces (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteRentableUnit(id));
                    }
                  );
                  setSelectedUnitIds(new Set<string>());
                }
              : undefined
          }
          getRowMeta={(unit) => {
            const bInfo = resolveRecordBranch(unit, branchesById, currentBranch, language);
            const localizedType =
              unit.type === 'Hall'
                ? t('venue_type_hall')
                : unit.type === 'Studio'
                ? t('venue_type_studio')
                : unit.type === 'Room'
                ? t('venue_type_room')
                : unit.type === 'Court'
                ? t('venue_type_court')
                : unit.type === 'Vehicle'
                ? t('venue_type_vehicle')
                : unit.type === 'Gear' || unit.type === 'Equipment'
                ? t('venue_type_gear')
                : t('venue_type_desk');
            const localizedStatus =
              unit.status === 'Available'
                ? isAr
                  ? 'متاحة'
                  : isFr
                  ? 'Disponible'
                  : 'Available'
                : unit.status === 'Occupied'
                ? t('venue_kpi_in_use')
                : isAr
                ? 'صيانة'
                : 'Maintenance';
            return {
              title: unit.name,
              subline: `${unit.code} · ${localizedType}`,
              avatarText: (
                (unit.code || unit.name || 'SP').replace(/[^A-Za-z0-9]/g, '') || 'SP'
              )
                .slice(0, 2)
                .toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: localizedType,
              statusLabel: localizedStatus,
              statusVariant:
                unit.status === 'Available'
                  ? 'active'
                  : unit.status === 'Occupied'
                  ? 'info'
                  : 'warning',
              metricPrimary: `${formatCurrencyAmount(unit.hourlyRate, unit.currency)} / ${t('venue_inv_hourly_short')}`,
              metricSecondary: t('venue_card_capacity', language, { count: unit.capacity }),
              branchName: bInfo.name,
              isPinned: pinnedUnitIds.has(unit.id),
              notes: unit.description,
              detailCol1: {
                heading: t('venue_inv_capacity'),
                primaryText: t('venue_card_capacity', language, { count: unit.capacity }),
              },
              detailCol2: {
                heading: t('venue_inv_surface'),
                primaryText: unit.surfaceAreaSqm
                  ? t('venue_inv_surface_unit', language, { surface: unit.surfaceAreaSqm })
                  : '--',
              },
              detailCol3: {
                heading: t('venue_inv_daily_rate'),
                primaryText: formatCurrencyAmount(unit.dailyRate, unit.currency),
              },
            };
          }}
          getFanActions={(u) => {
            const actions: any[] = [];
            if (!perms.isReadOnlyAuditor) {
              actions.push({
                id: 'book',
                label: t('venue_btn_reserve'),
                icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setSelectedUnitForBooking(u.id);
                  setIsBookingModalOpen(true);
                },
              });
            }
            if (perms.canManageCatalogue) {
              actions.push(
                {
                  id: 'toggle',
                  label: isAr ? 'تبديل الحالة' : 'Statut',
                  icon: <Power size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleToggleStatus(u),
                },
                {
                  id: 'edit',
                  label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
                  icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleOpenEdit(u),
                }
              );
            }
            return actions;
          }}
          getDetailActions={(u) => {
            const actions: any[] = [];
            if (!perms.isReadOnlyAuditor) {
              actions.push({
                id: 'book',
                label: t('venue_reserve_space'),
                icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setSelectedUnitForBooking(u.id);
                  setIsBookingModalOpen(true);
                },
              });
            }
            if (perms.canManageCatalogue) {
              actions.push({
                id: 'toggle',
                label: u.status,
                icon: <Power size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleToggleStatus(u),
              });
            }
            return actions;
          }}
          totalCount={rentableUnits.length}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeChips={activeChips}
          emptyIcon={<DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
          emptyTitle={t('venue_no_spaces_filter')}
          emptyDescription={
            isAr
              ? 'أضف أول قاعة أو أصل قابل للحجز لبدء تنظيم الإيجار والتوافر.'
              : isFr
              ? 'Ajoutez votre premier espace, salle ou équipement louable.'
              : 'Add your first rentable hall, vehicle, or equipment unit.'
          }
          primaryActionLabel={perms.canManageCatalogue ? t('venue_inv_btn_new_space') : undefined}
          onAddFirstItem={perms.canManageCatalogue ? handleOpenAdd : undefined}
          hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
          onResetFilters={handleResetFilters}
        />
        </TabTransitionPanel>
          </ScreenPod>
        </div>
      )}

      {displayTab === 'fleet' && canShowFleetTab && (() => {
        const vehicleUnits = rentableUnits.filter((u) => resolveUnitRentalMode(u) === 'vehicle');
        const alerts = evaluateVehicleFleetAlerts(rentableUnits);
        return (
          <ScreenPod>
            <div className="p-6 space-y-6 pb-16">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h3 className="t-pod font-semibold text-[var(--ink)]">
                  {t('venue_depth_tab_fleet')} ({vehicleUnits.length})
                </h3>
                {perms.canManageCatalogue && (
                  <AtriumButton
                    variant="primary"
                    size="sm"
                    icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      handleOpenAdd();
                      setType('Vehicle');
                      setCapacity('5');
                    }}
                  >
                    {t('venue_type_vehicle')}
                  </AtriumButton>
                )}
              </div>
              {vehicleUnits.length === 0 ? (
                <KineticEmptyStateMotion>
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={
                      isAr
                        ? 'لا توجد مركبات في الأسطول'
                        : isFr
                        ? 'Aucun véhicule dans la flotte'
                        : 'No fleet vehicles added yet'
                    }
                    description={
                      isAr
                        ? 'أضف مركبة لمتابعة الترقيم، العداد، الوقود، التأمين والمراقبة التقنية.'
                        : isFr
                        ? 'Ajoutez un véhicule pour suivre immatriculation, kilométrage, assurance et contrôle technique.'
                        : 'Add a Vehicle unit to track plate, odometer, fuel, insurance & contrôle technique.'
                    }
                    primaryAction={
                      perms.canManageCatalogue
                        ? {
                            label: t('venue_type_vehicle'),
                            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              handleOpenAdd();
                              setType('Vehicle');
                              setCapacity('5');
                            },
                          }
                        : undefined
                    }
                  />
                </KineticEmptyStateMotion>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {vehicleUnits.map((v) => {
                    const al = alerts.find((a) => a.unitId === v.id);
                    return (
                      <div
                        key={v.id}
                        data-sq="card"
                        data-sq-border="solid"
                        className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2 t-cap"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="t-small text-[var(--ink)]">
                            {v.name} {v.plateNumber ? `· ${v.plateNumber}` : ''}
                          </strong>
                          {al?.needsAttention && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 font-semibold">
                              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" /> Attention
                            </span>
                          )}
                        </div>
                        <div className="text-[var(--muted)] tabular-nums">
                          {v.makeModel || v.code} · {v.odometerKm ?? 0} km · Fuel {v.fuelLevelPct ?? 100}%
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px]">
                          <span className={`px-2 py-0.5 rounded ${
                            al?.insuranceState === 'expired' || al?.insuranceState === 'expiring_soon'
                              ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                              : al?.insuranceState === 'ok'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-black/[0.06] text-black/65 dark:bg-white/[0.08] dark:text-white/65'
                          }`}>
                            Insurance: {v.insuranceExpiry || '--'} ({al?.insuranceState || 'unset'})
                          </span>
                          <span className={`px-2 py-0.5 rounded ${
                            al?.techControlState === 'expired' || al?.techControlState === 'expiring_soon'
                              ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                              : al?.techControlState === 'ok'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-black/[0.06] text-black/65 dark:bg-white/[0.08] dark:text-white/65'
                          }`}>
                            Tech Control: {v.techControlExpiry || '--'} ({al?.techControlState || 'unset'})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {!perms.isReadOnlyAuditor && vehicleUnits.length > 0 && (
                <div className="p-4 bg-[var(--panel)] rounded-xl space-y-3">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    Log Fleet Inspection / Maintenance
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <LabelSelect
                      label={t('venue_type_vehicle')}
                      value={logUnitId || vehicleUnits[0]?.id || ''}
                      onChange={setLogUnitId}
                      options={vehicleUnits.map((v) => ({ value: v.id, label: v.name }))}
                    />
                    <LabelSelect
                      label="Log Type"
                      value={logType}
                      onChange={(val) => setLogType(val as 'checkout' | 'checkin' | 'maintenance')}
                      options={[
                        { value: 'checkout', label: 'Check-out' },
                        { value: 'checkin', label: 'Check-in' },
                        { value: 'maintenance', label: 'Maintenance' },
                      ]}
                    />
                    <LabelInput label="Odometer (km)" type="number" value={logMileage} onChange={setLogMileage} />
                    <LabelInput label="Fuel (%)" type="number" value={logFuelPct} onChange={setLogFuelPct} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <LabelInput label={t('venue_depth_condition_notes')} value={logNotes} onChange={setLogNotes} />
                    </div>
                    <AtriumButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const target = vehicleUnits.find((v) => v.id === (logUnitId || vehicleUnits[0]?.id));
                        if (!target) return;
                        recordRentalAssetCheckLog({
                          unitId: target.id,
                          unitName: target.name,
                          logType,
                          mileageKm: logMileage ? Number(logMileage) : undefined,
                          fuelLevelPct: logFuelPct ? Number(logFuelPct) : undefined,
                          damageDetected: logDamageDetected,
                          damageAmountDzd: Number(logDamageDzd) || 0,
                          conditionNotes: logNotes.trim() || undefined,
                        });
                        setLogNotes('');
                      }}
                    >
                      Save Log
                    </AtriumButton>
                  </div>
                </div>
              )}
              {rentalAssetLogs.length > 0 && (
                <div className="space-y-1.5 t-cap">
                  {rentalAssetLogs.slice(0, 6).map((l) => (
                    <div key={l.id} className="flex justify-between p-2.5 bg-[var(--panel)] rounded">
                      <span>
                        <strong>{l.unitName}</strong> · {l.logType} · {l.conditionNotes || '--'}
                      </span>
                      <span className="tabular-nums text-[var(--muted)]">
                        {l.mileageKm !== undefined ? `${l.mileageKm} km` : ''} {l.loggedAt.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ScreenPod>
        );
      })()}

      {displayTab === 'gear' && canShowGearTab && (() => {
        const gearUnits = rentableUnits.filter((u) => resolveUnitRentalMode(u) === 'gear');
        return (
          <ScreenPod>
            <div className="p-6 space-y-5 pb-16">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h3 className="t-pod font-semibold text-[var(--ink)]">
                  {t('venue_depth_tab_gear')} ({gearUnits.length})
                </h3>
                {perms.canManageCatalogue && (
                  <AtriumButton
                    variant="primary"
                    size="sm"
                    icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      handleOpenAdd();
                      setType('Gear');
                      setCapacity('1');
                    }}
                  >
                    {t('venue_type_gear')}
                  </AtriumButton>
                )}
              </div>
              {gearUnits.length === 0 ? (
                <KineticEmptyStateMotion>
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={
                      isAr
                        ? 'لا توجد معدات مسجلة'
                        : isFr
                        ? 'Aucun matériel / équipement enregistré'
                        : 'No gear or equipment units added yet'
                    }
                    description={
                      isAr
                        ? 'أضف معدات لتتبع الأرقام التسلسلية، التسليم والاستلام، والأضرار.'
                        : isFr
                        ? 'Ajoutez un équipement pour suivre numéros de série, remises et journal d’état.'
                        : 'Add a Gear / Equipment unit to track serial numbers & custody logs.'
                    }
                    primaryAction={
                      perms.canManageCatalogue
                        ? {
                            label: t('venue_type_gear'),
                            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              handleOpenAdd();
                              setType('Gear');
                              setCapacity('1');
                            },
                          }
                        : undefined
                    }
                  />
                </KineticEmptyStateMotion>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {gearUnits.map((g) => {
                    const avail = evaluateGearAssetAvailability(g, rentalAssetLogs);
                    return (
                      <div
                        key={g.id}
                        data-sq="card"
                        data-sq-border="solid"
                        className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] space-y-2 t-cap"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="t-small text-[var(--ink)]">
                            {g.name} ({g.serialNumber || g.code})
                          </strong>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--card)] font-semibold">
                            {avail.custodyState}
                          </span>
                        </div>
                        <div className="flex justify-between text-[var(--muted)]">
                          <span>Damage ledger: {formatCurrencyAmount(avail.totalDamageChargesDzd, g.currency)}</span>
                          {!perms.isReadOnlyAuditor && (
                            <button
                              type="button"
                              className="text-[var(--brand-text)] font-semibold cursor-pointer"
                              onClick={() =>
                                recordRentalAssetCheckLog({
                                  unitId: g.id,
                                  unitName: g.name,
                                  serialNumber: g.serialNumber,
                                  logType: avail.custodyState === 'checked_out' ? 'checkin' : 'checkout',
                                  conditionNotes: 'Custody swap',
                                })
                              }
                            >
                              Toggle Custody
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </ScreenPod>
        );
      })()}

      {displayTab === 'coworking' && canShowCoworkingTab && (
        <ScreenPod>
          <div className="p-6 space-y-6 pb-16">
            <h3 className="t-pod font-semibold text-[var(--ink)]">
              {t('venue_depth_tab_coworking')} ({rentalCoworkingSubscriptions.length})
            </h3>
            {perms.canManageCatalogue && (
            <div id="venue-coworking-form" className="p-4 bg-[var(--panel)] rounded-xl grid grid-cols-1 md:grid-cols-5 gap-3 items-end scroll-mt-24">
              <LabelSelect
                label={t('venue_voucher_renter_name')}
                value={cwRenterId || rentalRenters[0]?.id || ''}
                onChange={setCwRenterId}
                options={rentalRenters.map((r) => ({ value: r.id, label: r.fullName }))}
              />
              <LabelInput label="Plan Name" value={cwPlanName} onChange={setCwPlanName} />
              <LabelSelect
                label="Kind"
                value={cwPlanKind}
                onChange={(v) => setCwPlanKind(v as 'monthly_pass' | 'hour_pack')}
                options={[
                  { value: 'hour_pack', label: 'Hour Pack' },
                  { value: 'monthly_pass', label: 'Monthly Pass' },
                ]}
              />
              <LabelInput
                label="Included Hours"
                type="number"
                value={cwIncludedHours}
                onChange={setCwIncludedHours}
              />
              <AtriumButton
                variant="primary"
                onClick={() => {
                  const targetRenter =
                    rentalRenters.find((r) => r.id === (cwRenterId || rentalRenters[0]?.id)) ||
                    rentalRenters[0];
                  if (!targetRenter || !cwPlanName.trim()) return;
                  const today = new Date().toISOString().slice(0, 10);
                  const endD = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
                  upsertRentalCoworkingSubscription({
                    renterId: targetRenter.id,
                    renterName: targetRenter.fullName,
                    planName: cwPlanName.trim(),
                    planKind: cwPlanKind,
                    includedHours: Number(cwIncludedHours) || 40,
                    usedHours: 0,
                    monthlyFeeDzd: Number(cwMonthlyFeeDzd) || 18000,
                    startDate: today,
                    endDate: endD,
                    status: 'active',
                  });
                }}
              >
                Create Pass
              </AtriumButton>
            </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rentalCoworkingSubscriptions.map((sub) => {
                const check = evaluateCoworkingSubscriptionUsage(sub, 1);
                return (
                  <div
                    key={sub.id}
                    data-sq="card"
                    data-sq-border="solid"
                    className="p-4 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] flex items-center justify-between gap-3 t-cap"
                  >
                    <div>
                      <div className="font-semibold t-small text-[var(--ink)]">
                        {sub.renterName} — {sub.planName}
                      </div>
                      <div className="text-[var(--muted)] tabular-nums">
                        {sub.usedHours}h / {sub.includedHours}h ({check.remainingHours}h left) · {sub.status}
                      </div>
                    </div>
                    {!perms.isReadOnlyAuditor && (perms.canUseCaisse || perms.canManageCatalogue) && (
                      <AtriumButton
                        size="sm"
                        variant="secondary"
                        onClick={() => consumeRentalCoworkingHours(sub.id, 2)}
                      >
                        -2h Session
                      </AtriumButton>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </ScreenPod>
      )}

      {displayTab === 'rules' && perms.canManageCatalogue && !perms.isReadOnlyAuditor && (
        <ScreenPod>
          <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 pb-16">
            <div className="space-y-4">
              <h3 className="t-pod font-semibold text-[var(--ink)]">
                {t('venue_depth_pricing_rule_label')} ({rentalPricingRules.length})
              </h3>
              <div className="p-4 bg-[var(--panel)] rounded-xl space-y-3">
                <LabelInput label="Rule Name" value={ruleName} onChange={setRuleName} placeholder="Summer / Fri-Sat Peak" />
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput label={t('venue_depth_weekend_mult')} type="number" step={0.05} value={ruleWeekendMult} onChange={setRuleWeekendMult} />
                  <LabelInput label={t('venue_depth_seasonal_mult')} type="number" step={0.05} value={ruleSeasonalMult} onChange={setRuleSeasonalMult} />
                  <LabelInput label="Season Start" type="date" value={ruleSeasonStart} onChange={setRuleSeasonStart} />
                  <LabelInput label="Season End" type="date" value={ruleSeasonEnd} onChange={setRuleSeasonEnd} />
                </div>
                <AtriumButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!ruleName.trim()) return;
                    upsertRentalPricingRule({
                      name: ruleName.trim(),
                      unitType: 'All',
                      rentalMode: 'all',
                      weekendMultiplier: Number(ruleWeekendMult) || 1.25,
                      weekendDays: [5, 6],
                      seasonalMultiplier: Number(ruleSeasonalMult) || 1,
                      seasonStartDate: ruleSeasonStart || undefined,
                      seasonEndDate: ruleSeasonEnd || undefined,
                      isActive: true,
                    });
                    setRuleName('');
                  }}
                >
                  Save Pricing Rule
                </AtriumButton>
              </div>
              {rentalPricingRules.map((r) => (
                <div key={r.id} className="flex items-center justify-between p-3 bg-[var(--panel)] rounded t-cap">
                  <div>
                    <strong className="text-[var(--ink)]">{r.name}</strong> · Wknd ×{r.weekendMultiplier} · Seas ×{r.seasonalMultiplier}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteRentalPricingRule(r.id)}
                    className="text-black/55 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              <h3 className="t-pod font-semibold text-[var(--ink)]">
                {t('venue_depth_contract_template')} ({rentalContractTemplates.length})
              </h3>
              <div className="p-4 bg-[var(--panel)] rounded-xl space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <LabelInput label="Template Name" value={tplName} onChange={setTplName} placeholder="Wedding / Fleet Standard" />
                  <LabelSelect
                    label="Mode"
                    value={tplMode}
                    onChange={(v) => setTplMode(v as RentalMode | 'all')}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'venue', label: 'Venue' },
                      { value: 'vehicle', label: 'Vehicle' },
                      { value: 'gear', label: 'Gear' },
                      { value: 'coworking_desk', label: 'Coworking' },
                    ]}
                  />
                </div>
                <LabelTextarea label="Contract Body ({{tokens}})" rows={3} value={tplBody} onChange={setTplBody} />
                <AtriumButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (!tplName.trim() || !tplBody.trim()) return;
                    upsertRentalContractTemplate({
                      name: tplName.trim(),
                      rentalMode: tplMode,
                      bodyTemplate: tplBody,
                      requireSignature: true,
                    });
                    setTplName('');
                  }}
                >
                  Save Template
                </AtriumButton>
              </div>
              {rentalContractTemplates.map((tpl) => (
                <div key={tpl.id} className="flex items-center justify-between p-3 bg-[var(--panel)] rounded t-cap">
                  <div>
                    <strong className="text-[var(--ink)]">{tpl.name}</strong> ({tpl.rentalMode})
                  </div>
                  {perms.canManageCatalogue && (
                    <button
                      type="button"
                      onClick={() => deleteRentalContractTemplate(tpl.id)}
                      className="text-black/55 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedUnits.length}
        entityPluralLabel={isAr ? 'مساحات' : isFr ? 'espaces' : 'spaces'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={handleResetFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<RentableUnit>
        isOpen={Boolean(activeUnit)}
        item={activeUnit}
        allItems={sortedUnits}
        keyExtractor={(u) => u.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeUnit?.name || ''}
        subtitle={activeUnit ? `${activeUnit.code} · ${activeUnit.type}` : ''}
        avatarText={(
          (activeUnit?.code || 'SP').replace(/[^A-Za-z0-9]/g, '') || 'SP'
        )
          .slice(0, 2)
          .toUpperCase()}
        avatarColor="var(--pri)"
        branchName={
          activeUnit
            ? resolveRecordBranch(activeUnit, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={activeUnit ? localizeStatus(activeUnit.status, language) : undefined}
        statusClassName={
          activeUnit?.status === 'Available'
            ? STATUS_PILL_OK
            : activeUnit?.status === 'Occupied'
            ? STATUS_PILL_INFO
            : STATUS_PILL_WARN
        }
        tabs={[
          { id: 'fiche', label: isFr ? 'Fiche Espace' : 'Space Specs' },
          { id: 'planning', label: isFr ? 'Planning' : 'Schedule' },
          { id: 'rates', label: isFr ? 'Tarifs' : 'Rates' },
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        onSelectItem={(u) => setSelectedUnit(u)}
        onClose={() => setSelectedUnit(null)}
        onDelete={perms.canManageCatalogue ? (u) => deleteRentableUnit(u.id) : undefined}
        holdToDelete
        renderBody={(unit, tab) => {
          const unitBookings = rentalBookings.filter((b) => b.unitId === unit.id);

          if (tab === 'planning') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={`${isFr ? 'Créneaux réservés' : 'Reserved Slots'} (${unitBookings.length})`}
                >
                  {unitBookings.length === 0 ? (
                    <KineticEmptyStateMotion motionKey={`venue-inv-plan-${unit.id}`}>
                      <EmptyState
                        variant="compact"
                        icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                        title={
                          isFr
                            ? 'Aucun créneau planifié sur cet espace.'
                            : 'No scheduled slots for this space.'
                        }
                      />
                    </KineticEmptyStateMotion>
                  ) : (
                    <InspectorCard>
                      {unitBookings.map((b, idx) => (
                        <InspectorListItem
                          key={b.id}
                          title={b.purpose || 'Session'}
                          subtitle={new Date(b.startDateTime).toLocaleDateString()}
                          metaRight={formatCurrencyAmount(b.totalAmount, b.currency)}
                          badge={{
                            label: b.status,
                            tone: b.status === 'Confirmed' || b.status === 'CheckedIn' ? 'ok' : 'neutral',
                          }}
                          isLast={idx === unitBookings.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  )}
                </InspectorSection>

                {!perms.isReadOnlyAuditor && (
                  <InspectorWideButton
                    label={t('venue_reserve_space')}
                    icon={<Calendar size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setSelectedUnitForBooking(unit.id);
                      setIsBookingModalOpen(true);
                    }}
                  />
                )}
              </div>
            );
          }

          if (tab === 'rates') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isFr ? 'Grille tarifaire' : 'Hire Rates'}>
                  <InspectorBigStat
                    value={`${formatCurrencyAmount(unit.hourlyRate, unit.currency)} / h`}
                    tone="accent"
                    caption={t('venue_inv_hourly_rate')}
                  />
                  <InspectorCard>
                    <InspectorKeyValue
                      label={t('venue_inv_hourly_rate')}
                      value={`${formatCurrencyAmount(unit.hourlyRate, unit.currency)} / h`}
                      mono
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={t('venue_inv_daily_rate')}
                      value={`${formatCurrencyAmount(unit.dailyRate, unit.currency)} / j`}
                      mono
                    />
                    <InspectorKeyValue label="Devise" value={unit.currency} mono isLast />
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {(!perms.isReadOnlyAuditor || perms.canManageCatalogue) && (
                <InspectorQuickActions
                  actions={[
                    ...(!perms.isReadOnlyAuditor
                      ? [
                          {
                            id: 'book',
                            label: t('venue_btn_reserve'),
                            icon: <Calendar size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              setSelectedUnitForBooking(unit.id);
                              setIsBookingModalOpen(true);
                            },
                          },
                        ]
                      : []),
                    ...(perms.canManageCatalogue
                      ? [
                          {
                            id: 'toggle',
                            label: localizeStatus(unit.status, language),
                            icon: <Power size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleToggleStatus(unit),
                          },
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit',
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => handleOpenEdit(unit),
                          },
                        ]
                      : []),
                  ]}
                />
              )}

              <InspectorSection index={0} title={isAr ? 'مواصفات القاعة' : 'Fiche technique'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('venue_inv_capacity')}
                    value={`${unit.capacity} places`}
                    mono
                  />
                  <InspectorKeyValue
                    label={t('venue_inv_surface')}
                    value={`${unit.surfaceAreaSqm || '--'} m²`}
                    mono
                  />
                  <InspectorKeyValue label={t('venue_inv_type')} value={unit.type} />
                  <InspectorKeyValue
                    label={t('venue_inv_amenities')}
                    value={unit.amenities.join(', ') || '--'}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection
                index={1}
                title={isFr ? "Consignes d'accès & Entretien" : 'Access & Maintenance Notes'}
              >
                {perms.canManageCatalogue ? (
                  <InspectorNotesField
                    value={unit.description || ''}
                    onSave={(val) => updateRentableUnit(unit.id, { description: val })}
                    placeholder={
                      isAr
                        ? 'تعليمات التكييف، ترتيب الطاولات، مفاتيح...'
                        : 'Consignes de climatisation, disposition des tables, clés des portes...'
                    }
                  />
                ) : (
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isFr ? 'Notes' : 'Notes'}
                      value={unit.description || '--'}
                      isLast
                    />
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }}
      />

      <KineticModalShell
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        maxWidthClass="max-w-xl"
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
              {unitToEdit ? t('venue_inv_btn_edit') : t('venue_inv_btn_new_space')}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="w-8 h-8 rounded-full bg-[var(--chip)] hover:bg-[var(--hover)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="venue-unit-form" onSubmit={handleSaveUnit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                label={`${t('venue_inv_space_name')} *`}
                placeholder="e.g. Grand Hall Atlas"
                value={name}
                onChange={(v) => setName(extractStr(v))}
                required
              />
              <LabelInput
                label={t('venue_inv_code')}
                placeholder="e.g. HALL-A"
                value={code}
                onChange={(v) => setCode(extractStr(v))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <LabelSelect
                  label={t('venue_inv_type')}
                  value={type}
                  onChange={(val) => setType(extractStr(val) as RentableUnitType)}
                  options={[
                    { value: 'Hall', label: t('venue_type_hall') },
                    { value: 'Studio', label: t('venue_type_studio') },
                    { value: 'Room', label: t('venue_type_room') },
                    { value: 'Court', label: t('venue_type_court') },
                    { value: 'Desk', label: t('venue_type_desk') },
                    { value: 'Vehicle', label: t('venue_type_vehicle') },
                    { value: 'Gear', label: t('venue_type_gear') },
                  ]}
                />
              </div>
              <LabelInput
                label={t('venue_inv_capacity')}
                type="number"
                min={1}
                placeholder="50"
                value={capacity}
                onChange={(v) => setCapacity(extractStr(v))}
              />
              <LabelInput
                label={t('venue_inv_surface')}
                type="number"
                min={1}
                placeholder="120"
                value={surfaceAreaSqm}
                onChange={(v) => setSurfaceAreaSqm(extractStr(v))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--atr-divider)]">
              <LabelInput
                label={`${t('venue_inv_hourly_rate')} (${businessCurrency})`}
                type="number"
                min={0}
                step="any"
                placeholder="5000"
                value={hourlyRate}
                onChange={(v) => setHourlyRate(extractStr(v))}
              />
              <LabelInput
                label={`${t('venue_inv_daily_rate')} (${businessCurrency})`}
                type="number"
                min={0}
                step="any"
                placeholder="35000"
                value={dailyRate}
                onChange={(v) => setDailyRate(extractStr(v))}
              />
            </div>
            {(type === 'Vehicle' || type === 'Gear' || type === 'Equipment') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--atr-divider)]">
                {type === 'Vehicle' ? (
                  <>
                    <LabelInput label="Plate Number" value={plateNumber} onChange={(v) => setPlateNumber(extractStr(v))} placeholder="00123-124-16" />
                    <LabelInput label="Make & Model" value={makeModel} onChange={(v) => setMakeModel(extractStr(v))} placeholder="Renault Master / Dacia" />
                    <LabelInput label="Odometer (km)" type="number" value={odometerKm} onChange={(v) => setOdometerKm(extractStr(v))} />
                    <LabelInput label="Fuel Level (%)" type="number" min={0} max={100} value={fuelLevelPct} onChange={(v) => setFuelLevelPct(extractStr(v))} />
                    <LabelInput label="Insurance Expiry" type="date" value={insuranceExpiry} onChange={(v) => setInsuranceExpiry(extractStr(v))} />
                    <LabelInput label="Tech Control Expiry" type="date" value={techControlExpiry} onChange={(v) => setTechControlExpiry(extractStr(v))} />
                  </>
                ) : (
                  <LabelInput label="Serial Number" value={serialNumber} onChange={(v) => setSerialNumber(extractStr(v))} placeholder="SN-CAM-001" />
                )}
              </div>
            )}

            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                onClick={() => setShowAdvancedUnitDetails((prev) => !prev)}
                aria-expanded={showAdvancedUnitDetails}
                className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors block">
                    {isAr ? 'رسوم التأخير، التجهيزات والوصف' : isFr ? 'Règles de retard, équipements & description' : 'Overtime rules, amenities & description'}
                  </span>
                  {!showAdvancedUnitDetails && (
                    <span className="t-cap text-[var(--muted)] block truncate">
                      {formatDisclosureSummary(
                        [
                          weekendMultiplier !== '1' ? `×${weekendMultiplier}` : null,
                          lateHourlyRate ? `${lateHourlyRate} ${businessCurrency}/h` : null,
                          amenitiesStr || null,
                        ],
                        isAr ? 'خيارات إضافية للتسعير والوصف' : isFr ? 'Majoration week-end, équipements et notes' : 'Optional multipliers, amenities & description'
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showAdvancedUnitDetails ? 'rotate-180' : ''}`}
                />
              </button>

              {showAdvancedUnitDetails && (
                <div className="space-y-4 pt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <LabelInput
                      label={t('venue_depth_weekend_mult')}
                      type="number"
                      step={0.05}
                      value={weekendMultiplier}
                      onChange={(v) => setWeekendMultiplier(extractStr(v))}
                    />
                    <LabelInput
                      label={t('venue_depth_grace_minutes')}
                      type="number"
                      value={graceMinutes}
                      onChange={(v) => setGraceMinutes(extractStr(v))}
                    />
                    <LabelInput
                      label={`Late Rate /h (${businessCurrency})`}
                      type="number"
                      value={lateHourlyRate}
                      onChange={(v) => setLateHourlyRate(extractStr(v))}
                    />
                  </div>
                  <LabelInput
                    label={t('venue_inv_amenities')}
                    placeholder="Wifi, Climatisation, Rétroprojecteur, Sonorisation"
                    value={amenitiesStr}
                    onChange={(v) => setAmenitiesStr(extractStr(v))}
                  />
                  <LabelTextarea
                    label={t('venue_inv_desc')}
                    rows={2}
                    value={description}
                    onChange={setDescription}
                    placeholder="Description commerciale de l'espace..."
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
            <AtriumButton type="submit" form="venue-unit-form" variant="primary" icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}>
              {unitToEdit ? t('venue_inv_btn_edit') : t('venue_inv_btn_save')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        initialUnitId={selectedUnitForBooking}
      />
    </div>
  );
};
