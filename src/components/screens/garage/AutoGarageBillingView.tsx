import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  CreditCard,
  Printer,
  CheckCircle2,
  Receipt,
  X,
  Building2,
  FileText,
  Wallet,
  Pin,
  RotateCcw,
  AlertTriangle,
  Plus,
  Edit3,
  Trash2,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { formatMoney } from '../../../utils/rules';
import { formatLegalIdsSummaryLines } from '../../../utils/organizationGovernanceEngine';
import {
  formatGarageSequentialCode,
  computeGarageInvoiceTotalsCentimes,
  detectQuoteToInvoicePriceDrift,
  buildGarageInvoiceScfDraft,
} from '../../../utils/garageDepth';
import {
  useGarageData,
  RepairOrder,
  GarageInvoice,
  CorporateFleetAccount,
} from './garageData';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { Button } from '@/atrium/core';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import { dzdToCentimes } from '../../../utils/money';
import { useResolvedPrintTemplate, useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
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
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  useRetainedModalValue,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

export interface AutoGarageBillingViewProps {
  embedded?: boolean;
}

export const AutoGarageBillingView: React.FC<AutoGarageBillingViewProps> = ({ embedded = false }) => {
  const {
    account,
    language,
    currentBranch,
    currentBusiness,
    currentBusinessConfig,
    activeGarageRole,
    branches,
    isSyncing,
    networkMode,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activeGarageRole: s.activeGarageRole,
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
      isSyncTimeout: s.isSyncTimeout,
    }),
    shallowEqualObjects
  );
  const {
    retryCloudSync,
    ensurePartyForEntity,
    createUnifiedDocument,
    recordUnifiedPayment,
    createCreditNoteForDocument,
    postManualJournalEntry,
    recordPromotionRedemptions,
    reserveRewardRedemption,
    commitRewardRedemption,
  } = useAtriumActions();
  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('auto_garage', activeGarageRole, currentBusinessConfig),
    [activeGarageRole, currentBusinessConfig]
  );
  const isFleetBillingEnabled = categoryCaps.isModuleEnabled('fleet_billing');
  const garagePrintTemplate = useResolvedPrintTemplate('facture', 'invoice');
  const configuredTvaRate = taxContext.isZeroTva ? 0 : (currentBusinessConfig.defaultTvaRate ?? 19);
  const applyTimbre = currentBusinessConfig.applyTimbreFiscal !== false;
  const workshopHourlyRate = currentBusinessConfig.categorySettings?.workshopHourlyRateDzd ?? 2500;
  const warrantyDays = currentBusinessConfig.categorySettings?.warrantyDays ?? 90;
  const warrantyKm = currentBusinessConfig.categorySettings?.warrantyKm ?? 5000;
  const defaultLaborFallback = Math.round(workshopHourlyRate * 1.5);
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    orders,
    fleets,
    invoices,
    parts,
    updateOrder,
    createInvoice,
    closeCashRegisterZ,
    reopenInvoicedWorkOrder,
    addFleet,
    updateFleet,
    deleteFleet,
  } = useGarageData();

  const [activeScreenTab, setActiveScreenTab] = useState<'orders' | 'fleets' | 'invoices'>('orders');
  useGuideEnsureTab(['finance'], ['orders', 'fleets', 'invoices'], setActiveScreenTab);
  useEffect(() => {
    if (!isFleetBillingEnabled && activeScreenTab === 'fleets') {
      setActiveScreenTab('orders');
    }
  }, [isFleetBillingEnabled, activeScreenTab]);
  const screenTabTransition = useTabTransition(activeScreenTab, { kind: 'bead' });
  const displayScreenTab = screenTabTransition.settledTab;
  const [billingFilter, setBillingFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [clientTypeFilter, setClientTypeFilter] = useState<string>('All');
  const [technicianFilter, setTechnicianFilter] = useState<string>('All');
  const [invoiceBillingTypeFilter, setInvoiceBillingTypeFilter] = useState<string>('all');
  const [invoicePaymentFilter, setInvoicePaymentFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedOrderIds, setPinnedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedInvoiceIds, setPinnedInvoiceIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('orderNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleOrderPin = useCallback(
    (id: string) => {
      setPinnedOrderIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast({
          type: 'info',
          title: nowPinned ? (isAr ? 'تم التثبيت' : 'OR Épinglé') : (isAr ? 'تم إلغاء التثبيت' : 'OR Désépinglé'),
          message: nowPinned ? (isAr ? 'تمت إضافة الأمر للأعلى' : 'Ordre prioritaire en tête de liste') : (isAr ? 'تمت الإزالة من الأعلى' : 'Ordre retiré des épinglés'),
        });
        return next;
      });
    },
    [isAr]
  );

  const toggleInvoicePin = useCallback(
    (id: string) => {
      setPinnedInvoiceIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast({
          type: 'info',
          title: nowPinned ? (isAr ? 'تم التثبيت' : 'Facture Épinglée') : (isAr ? 'تم إلغاء التثبيت' : 'Facture Désépinglée'),
          message: nowPinned ? (isAr ? 'تم تثبيت الفاتورة بالأعلى' : 'Facture maintenue en tête') : (isAr ? 'تم إلغاء التثبيت' : 'Facture retirée des épinglés'),
        });
        return next;
      });
    },
    [isAr]
  );

  const [inspectedOrder, setInspectedOrder] = useState<RepairOrder | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('facturation');

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [orderToSettle, setOrderToSettle] = useState<RepairOrder | null>(null);
  const [billingType, setBillingType] = useState<'facture_dgi' | 'bon_caisse'>('facture_dgi');
  const [paymentMethod, setPaymentMethod] = useState<'especes' | 'cib_dahabia' | 'cheque' | 'virement'>('especes');
  const [partsDiscountPercent, setPartsDiscountPercent] = useState('0');
  const [settlePromoCode, setSettlePromoCode] = useState('');
  const [settleRewardsDraft, setSettleRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [reopenTargetOrder, setReopenTargetOrder] = useState<RepairOrder | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [activePrintInvoice, setActivePrintInvoice] = useState<GarageInvoice | null>(null);
  const [isTillModalOpen, setIsTillModalOpen] = useState(false);

  const [isFleetModalOpen, setIsFleetModalOpen] = useState(false);
  const [editingFleet, setEditingFleet] = useState<CorporateFleetAccount | null>(null);
  const [deleteFleetTarget, setDeleteFleetTarget] = useState<CorporateFleetAccount | null>(null);
  const [isSavingFleet, setIsSavingFleet] = useState(false);
  const [fleetForm, setFleetForm] = useState({
    companyName: '',
    tradeName: '',
    contactPerson: '',
    phone: '',
    email: '',
    nif: '',
    nis: '',
    rcNumber: '',
    articleImposition: '',
    creditLimitDzd: '200000',
    paymentTermsDays: '30',
    negotiatedHourlyRateDzd: String(workshopHourlyRate),
    partsDiscountPercent: '10',
    activeVehicleCount: '5',
    contractActive: true,
  });

  const openCreateFleetModal = useCallback(() => {
    setEditingFleet(null);
    setFleetForm({
      companyName: '',
      tradeName: '',
      contactPerson: '',
      phone: '',
      email: '',
      nif: '',
      nis: '',
      rcNumber: '',
      articleImposition: '',
      creditLimitDzd: '200000',
      paymentTermsDays: '30',
      negotiatedHourlyRateDzd: String(workshopHourlyRate),
      partsDiscountPercent: '10',
      activeVehicleCount: '5',
      contractActive: true,
    });
    setIsFleetModalOpen(true);
  }, [workshopHourlyRate]);

  const openEditFleetModal = useCallback((fleet: CorporateFleetAccount) => {
    setEditingFleet(fleet);
    setFleetForm({
      companyName: fleet.companyName || '',
      tradeName: fleet.tradeName || '',
      contactPerson: fleet.contactPerson || '',
      phone: fleet.phone || '',
      email: fleet.email || '',
      nif: fleet.nif || '',
      nis: fleet.nis || '',
      rcNumber: fleet.rcNumber || '',
      articleImposition: fleet.articleImposition || '',
      creditLimitDzd: String(fleet.creditLimitDzd ?? 0),
      paymentTermsDays: String(fleet.paymentTermsDays ?? 30),
      negotiatedHourlyRateDzd: String(fleet.negotiatedHourlyRateDzd ?? workshopHourlyRate),
      partsDiscountPercent: String(fleet.partsDiscountPercent ?? 0),
      activeVehicleCount: String(fleet.activeVehicleCount ?? 1),
      contractActive: fleet.contractActive !== false,
    });
    setIsFleetModalOpen(true);
  }, [workshopHourlyRate]);

  const handleSaveFleet = useCallback(() => {
    if (isSavingFleet || isReadOnlyAuditor) return;
    const companyName = fleetForm.companyName.trim();
    if (!companyName) {
      showToast({
        type: 'error',
        title: isAr ? 'حقل مطلوب' : isEn ? 'Required field' : 'Champ requis',
        message: isAr ? 'أدخل الاسم القانوني للشركة' : isEn ? 'Enter company legal name.' : 'Saisissez la raison sociale.',
      });
      return;
    }
    const activeVehicleCount = Math.floor(Number(fleetForm.activeVehicleCount));
    if (!Number.isFinite(activeVehicleCount) || activeVehicleCount < 1) {
      showToast({
        type: 'error',
        title: isAr ? 'عدد المركبات غير صالح' : isEn ? 'Invalid vehicle count' : 'Nombre de véhicules invalide',
        message: isAr ? 'يجب أن يكون عدد المركبات 1 على الأقل' : isEn ? 'At least 1 contracted vehicle is required.' : 'Indiquez au moins 1 véhicule sous contrat.',
      });
      return;
    }
    const partsDiscountPercent = Number(fleetForm.partsDiscountPercent);
    if (!Number.isFinite(partsDiscountPercent) || partsDiscountPercent < 0 || partsDiscountPercent > 100) {
      showToast({
        type: 'error',
        title: isAr ? 'نسبة خصم غير صالحة' : isEn ? 'Invalid discount' : 'Remise invalide',
        message: isAr ? 'يجب أن تكون نسبة الخصم بين 0 و 100' : isEn ? 'Parts discount must be between 0% and 100%.' : 'La remise pièces doit être comprise entre 0 et 100%.',
      });
      return;
    }
    const creditLimitDzd = Number(fleetForm.creditLimitDzd);
    const paymentTermsDays = Number(fleetForm.paymentTermsDays);
    const negotiatedHourlyRateDzd = Number(fleetForm.negotiatedHourlyRateDzd);
    if (
      !Number.isFinite(creditLimitDzd) || creditLimitDzd < 0 ||
      !Number.isFinite(paymentTermsDays) || paymentTermsDays < 0 ||
      !Number.isFinite(negotiatedHourlyRateDzd) || negotiatedHourlyRateDzd < 0
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'قيم رقمية غير صالحة' : isEn ? 'Invalid numeric values' : 'Valeurs numériques invalides',
        message: isAr ? 'تأكد من أن السقف، الأجل وسعر الساعة ≥ 0' : isEn ? 'Credit limit, payment terms, and hourly rate must be ≥ 0.' : 'Le plafond, le délai et le taux horaire doivent être ≥ 0.',
      });
      return;
    }
    setIsSavingFleet(true);
    try {
      const payload: CorporateFleetAccount = {
        id: editingFleet ? editingFleet.id : `fleet_${crypto.randomUUID()}`,
        accountId: editingFleet?.accountId || account?.id || 'acc_local',
        businessId: editingFleet?.businessId || currentBusiness?.id || 'biz_local',
        branchId: editingFleet?.branchId || currentBranch?.id || 'branch_main',
        staffId: editingFleet?.staffId || 'staff_owner',
        companyName,
        tradeName: fleetForm.tradeName.trim() || companyName,
        contactPerson: fleetForm.contactPerson.trim(),
        phone: fleetForm.phone.trim(),
        email: fleetForm.email.trim(),
        nif: fleetForm.nif.trim(),
        nis: fleetForm.nis.trim(),
        rcNumber: fleetForm.rcNumber.trim(),
        articleImposition: fleetForm.articleImposition.trim(),
        creditLimitDzd,
        currentOutstandingDzd: editingFleet?.currentOutstandingDzd ?? 0,
        paymentTermsDays: Math.floor(paymentTermsDays),
        negotiatedHourlyRateDzd,
        partsDiscountPercent,
        activeVehicleCount,
        contractActive: fleetForm.contractActive,
        version: editingFleet?.version,
      };
      if (editingFleet) {
        updateFleet(payload);
        showToast({
          type: 'success',
          title: isAr ? 'تم تحديث الأسطول' : isEn ? 'Fleet updated' : 'Flotte mise à jour',
          message: payload.companyName,
        });
      } else {
        addFleet(payload);
        showToast({
          type: 'success',
          title: isAr ? 'تمت إضافة الأسطول' : isEn ? 'Fleet created' : 'Flotte ajoutée',
          message: payload.companyName,
        });
      }
      setIsFleetModalOpen(false);
      setEditingFleet(null);
    } finally {
      setIsSavingFleet(false);
    }
  }, [
    isSavingFleet,
    isReadOnlyAuditor,
    fleetForm,
    editingFleet,
    account?.id,
    currentBusiness?.id,
    currentBranch?.id,
    addFleet,
    updateFleet,
    isAr,
    isEn,
  ]);
  const [billingPrintState, setBillingPrintState] = useState<{
    format: 'a4' | '80mm';
    page: PrintSheetPage;
    onExportCsv?: () => void;
  } | null>(null);
  const [shareInvoiceTarget, setShareInvoiceTarget] = useState<GarageInvoice | null>(null);

  const resolveOrderAmounts = useCallback(
    (order: RepairOrder) => {
      const labor =
        order.laborLines && order.laborLines.length > 0
          ? order.laborLines.reduce((sum, l) => sum + l.totalDzd, 0)
          : order.laborCostDzd ?? (order.estimatedCostDzd > 0 ? Math.round(order.estimatedCostDzd * 0.35) : defaultLaborFallback);
      const partsCost =
        order.partsUsed && order.partsUsed.length > 0
          ? order.partsUsed.reduce((sum, p) => sum + p.totalPriceDzd, 0)
          : order.partsCostDzd ?? Math.max(0, (order.estimatedCostDzd || 0) - labor);
      return { labor, partsCost };
    },
    [defaultLaborFallback]
  );

  const liveBusinessName =
    currentBusinessConfig.fiscalProfile?.companyLegalName ||
    currentBusiness?.displayName ||
    currentBusiness?.name ||
    (isAr ? 'ورشة السيارات' : isEn ? 'Auto Workshop' : 'Atelier Automobile');
  const liveFiscalRc = currentBusinessConfig.fiscalProfile?.rc || '—';
  const liveFiscalNif = currentBusinessConfig.fiscalProfile?.nif || '—';
  const liveFiscalNis = currentBusinessConfig.fiscalProfile?.nis || '—';
  const liveFiscalAi = currentBusinessConfig.fiscalProfile?.ai || '—';

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeOrder = useMemo(() => {
    if (!inspectedOrder) return null;
    return orders.find((o) => o.id === inspectedOrder.id) || inspectedOrder;
  }, [inspectedOrder, orders]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      const bName = resolveRecordBranch(o, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [orders, branchesById, currentBranch, language]);

  const invoiceBranchCounts = useMemo(() => {
    const map = new Map<string, number>();
    invoices.forEach((inv) => {
      const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [invoices, branchesById, currentBranch, language]);

  const technicianCounts = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      const tech = (o.technicianName || '').trim();
      if (tech) map.set(tech, (map.get(tech) || 0) + 1);
    });
    return map;
  }, [orders]);

  const invoiceTypeCounts = useMemo(
    () => ({
      all: invoices.length,
      facture_dgi: invoices.filter((i) => i.billingType === 'facture_dgi').length,
      bon_caisse: invoices.filter((i) => i.billingType === 'bon_caisse').length,
    }),
    [invoices]
  );

  const settledOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'Delivered' || o.isPaid).length,
    [orders]
  );
  const pendingOrdersCount = orders.length - settledOrdersCount;

  const totalOrdersAmount = useMemo(
    () => orders.reduce((acc, o) => acc + (o.finalCostDzd || o.estimatedCostDzd), 0),
    [orders]
  );
  const settledAmount = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'Delivered' || o.isPaid)
        .reduce((acc, o) => acc + (o.finalCostDzd || o.estimatedCostDzd), 0),
    [orders]
  );
  const corporateFleetArTotal = useMemo(
    () => fleets.reduce((acc, f) => acc + f.currentOutstandingDzd, 0),
    [fleets]
  );
  const timbreTotal = useMemo(
    () => invoices.reduce((acc, i) => acc + (i.timbreFiscal || 0), 0),
    [invoices]
  );

  const filteredBillingOrders = useMemo(() => {
    return orders.filter((o) => {
      const isSettled = o.status === 'Delivered' || Boolean(o.isPaid);
      if (billingFilter === 'settled' && !isSettled) return false;
      if (billingFilter === 'pending' && isSettled) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(o, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (clientTypeFilter !== 'All') {
        const cType = o.clientType || 'individual';
        if (cType !== clientTypeFilter) return false;
      }
      if (technicianFilter !== 'All') {
        if ((o.technicianName || '').trim() !== technicianFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.vehiclePlate.toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.orderNumber.toLowerCase().includes(q) ||
          o.vehicleModel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, billingFilter, branchFilter, clientTypeFilter, technicianFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedBillingOrders = useMemo(() => {
    const list = [...filteredBillingOrders];
    list.sort((a, b) => {
      const aPinned = pinnedOrderIds.has(a.id);
      const bPinned = pinnedOrderIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'orderNumber') {
        cmp = a.orderNumber.localeCompare(b.orderNumber);
      } else if (sortBy === 'vehicle') {
        cmp = a.vehiclePlate.localeCompare(b.vehiclePlate);
      } else if (sortBy === 'client') {
        cmp = a.clientName.localeCompare(b.clientName);
      } else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'amount') {
        cmp = (a.finalCostDzd || a.estimatedCostDzd) - (b.finalCostDzd || b.estimatedCostDzd);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredBillingOrders, pinnedOrderIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceBillingTypeFilter !== 'all' && inv.billingType !== invoiceBillingTypeFilter) {
        return false;
      }
      if (invoicePaymentFilter !== 'All' && inv.paymentMethod !== invoicePaymentFilter) {
        return false;
      }
      if (clientTypeFilter !== 'All') {
        const cType = inv.clientType || 'individual';
        if (cType !== clientTypeFilter) return false;
      }
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q) ||
          inv.vehiclePlate.toLowerCase().includes(q) ||
          inv.orderNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invoices, invoiceBillingTypeFilter, invoicePaymentFilter, clientTypeFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedInvoices = useMemo(() => {
    const list = [...filteredInvoices];
    list.sort((a, b) => {
      const aPinned = pinnedInvoiceIds.has(a.id);
      const bPinned = pinnedInvoiceIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return 0;
    });
    return list;
  }, [filteredInvoices, pinnedInvoiceIds]);

  const settleTargetForPromo = orderToSettle;
  const settleAmountsForPromo = useMemo(
    () => (settleTargetForPromo ? resolveOrderAmounts(settleTargetForPromo) : { labor: 0, partsCost: 0 }),
    [settleTargetForPromo, resolveOrderAmounts]
  );
  const settleParsedPartsDiscPct = Math.max(0, Math.min(100, parseFloat(partsDiscountPercent) || 0));
  const settleSubtotalBeforePromoHt = useMemo(() => {
    if (!settleTargetForPromo) return 0;
    const partsAfterDisc = settleAmountsForPromo.partsCost * (1 - settleParsedPartsDiscPct / 100);
    return Math.max(0, Math.round(settleAmountsForPromo.labor + partsAfterDisc));
  }, [settleTargetForPromo, settleAmountsForPromo, settleParsedPartsDiscPct]);
  const settlePartIds = useMemo(
    () => (settleTargetForPromo?.partsUsed || []).map((p) => p.partId).filter(Boolean),
    [settleTargetForPromo?.partsUsed]
  );
  const settleTvaRate = billingType === 'facture_dgi' ? configuredTvaRate : 0;
  const settlePromoEval = useCheckoutPromotionEvaluation({
    branchId: settleTargetForPromo?.branchId || currentBranch?.id,
    partyId: settleTargetForPromo?.clientCrmPartyId,
    customerName: settleTargetForPromo?.clientName,
    subtotalHtDzd: settleSubtotalBeforePromoHt,
    tvaRate: settleTvaRate,
    itemIds: settlePartIds,
    manualCode: settlePromoCode,
  });
  const settlePromoDiscountHtDzd = Math.min(
    settleSubtotalBeforePromoHt,
    Math.max(0, Math.round(settlePromoEval.totalDiscountHtDzd || 0))
  );

  const openSettlementModal = useCallback((order: RepairOrder) => {
    if (isReadOnlyAuditor) return;
    setOrderToSettle(order);
    setBillingType(order.billingType === 'bon_caisse' ? 'bon_caisse' : 'facture_dgi');
    setPartsDiscountPercent('0');
    setSettlePromoCode('');
    setSettleRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setIsPaymentModalOpen(true);
  }, [isReadOnlyAuditor]);

  const handleExecutePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderToSettle) return;
    if (orderToSettle.isLockedInvoiced && orderToSettle.invoiceId) {
      showToast({
        type: 'warning',
        title: orderToSettle.orderNumber,
        message: isAr
          ? 'أمر الإصلاح مغلق ومفوتر. افتحه أولاً عبر إشعار دائن (Avoir).'
          : 'OR verrouillé après facturation : utilisez Réouvrir via Avoir avant refacturation.',
      });
      return;
    }
    const activeAccountId = (orderToSettle.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (orderToSettle.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const { labor, partsCost } = resolveOrderAmounts(orderToSettle);
    const parsedDiscPct = Math.max(0, Math.min(100, parseFloat(partsDiscountPercent) || 0));
    const totalsRaw = computeGarageInvoiceTotalsCentimes({
      laborTotalDzd: labor,
      partsTotalDzd: partsCost,
      partsDiscountPercent: parsedDiscPct,
      additionalPromoDiscountHtDzd: settlePromoDiscountHtDzd,
      billingType,
      paymentMethod,
      tvaRatePercent: configuredTvaRate,
    });
    const timbreFiscal = applyTimbre ? totalsRaw.timbreFiscal : 0;
    const netToPayDzd = applyTimbre ? totalsRaw.netToPayDzd : totalsRaw.totalTtc;

    const matchedFleet =
      orderToSettle.clientType === 'corporate_fleet'
        ? fleets.find((f) => f.id === orderToSettle.fleetId || f.companyName === orderToSettle.clientName)
        : undefined;

    const sequentialNumber = formatGarageSequentialCode(
      billingType === 'facture_dgi' ? 'FAC' : 'BC',
      invoices.map((i) => i.invoiceNumber)
    );

    let partyId = orderToSettle.clientCrmPartyId || '';
    let unifiedDocId = orderToSettle.unifiedDocumentId || '';
    let postedJournalEntryId = orderToSettle.journalEntryId || '';
    const todayIso = new Date().toISOString().slice(0, 10);

    try {
      const partyResult = ensurePartyForEntity({
        businessId: orderToSettle.businessId || currentBranch?.businessId || '',
        branchId: activeBranchId,
        sourceVertical: 'auto_garage',
        entityType: 'garage_client',
        entityId: matchedFleet?.id || orderToSettle.vehiclePlate || orderToSettle.id,
        partyKind: orderToSettle.clientType === 'corporate_fleet' ? 'company' : 'person',
        displayName: orderToSettle.clientName,
        phone: orderToSettle.clientPhone,
        nif: matchedFleet?.nif,
        nis: matchedFleet?.nis,
      });
      partyId = partyResult.party.id;

      let reservedRedemptionId: string | undefined;
      const requestedRewardDiscount = Math.max(0, Math.round(settleRewardsDraft.totalDiscountDzd || 0));
      if (requestedRewardDiscount > 0 || settleRewardsDraft.voucherId) {
        const res = reserveRewardRedemption({
          partyId: settleRewardsDraft.resolvedPartyId || partyId,
          sourceDocType: 'garage_invoice',
          sourceDocId: orderToSettle.id,
          avoirCentimes: dzdToCentimes(settleRewardsDraft.avoirDzd),
          creditCentimes: dzdToCentimes(settleRewardsDraft.creditDzd),
          points: settleRewardsDraft.pointsSpent,
          voucherId: settleRewardsDraft.voucherId,
        });
        if (!res.ok) {
          showToast({
            type: 'warning',
            title: isAr ? 'تعذر تطبيق المكافأة' : isEn ? 'Reward deduction declined' : 'Déduction fidélité refusée',
            message: res.errorMessage,
          });
          return;
        }
        reservedRedemptionId = res.redemption.id;
      }

      const effectiveNetToPayDzd = Math.max(0, netToPayDzd - requestedRewardDiscount);

      const mappedPaymentMethod =
        paymentMethod === 'especes'
          ? 'cash'
          : paymentMethod === 'cib_dahabia'
          ? 'cib_dahabia'
          : paymentMethod === 'cheque'
          ? 'cheque'
          : 'bank_transfer';

      const docItems = [
        ...(labor > 0
          ? [
              {
                description: `Main-d'œuvre atelier · ${orderToSettle.orderNumber} (${orderToSettle.vehiclePlate})`,
                isService: true,
                quantity: 1,
                unit: 'forfait',
                unitPriceHt: labor,
                tvaPercent: totalsRaw.tvaRate,
              },
            ]
          : []),
        ...(partsCost > 0
          ? [
              {
                description: `Pièces de rechange & fluides · ${orderToSettle.orderNumber}`,
                isService: false,
                quantity: 1,
                unit: 'lot',
                unitPriceHt: partsCost,
                tvaPercent: totalsRaw.tvaRate,
                discountPercent: parsedDiscPct,
              },
            ]
          : []),
      ];

      const docGeneralPromoPct =
        settleSubtotalBeforePromoHt > 0 && settlePromoDiscountHtDzd > 0
          ? Math.min(100, Math.round((settlePromoDiscountHtDzd / settleSubtotalBeforePromoHt) * 10000) / 100)
          : 0;

      if (docItems.length > 0) {
        const createdDoc = createUnifiedDocument({
          docType: billingType === 'facture_dgi' ? 'facture' : 'bl',
          sourceVertical: 'auto_garage',
          partyId,
          partyName: orderToSettle.clientName,
          partyNif: matchedFleet?.nif,
          partyNis: matchedFleet?.nis,
          partyPhone: orderToSettle.clientPhone,
          docDate: todayIso,
          paymentMethod: mappedPaymentMethod,
          timbreBasis: 'art_317',
          isCashFiscalStampEnabled: applyTimbre,
          generalDiscountPercent: docGeneralPromoPct,
          sourceEntityType: 'garage_work_order',
          sourceEntityId: orderToSettle.id,
          items: docItems,
          issueImmediately: true,
        });
        unifiedDocId = createdDoc.id;

        recordUnifiedPayment({
          sourceVertical: 'auto_garage',
          partyId,
          partyName: orderToSettle.clientName,
          method: mappedPaymentMethod,
          direction: 'inflow',
          amountDzd: effectiveNetToPayDzd,
          paymentDate: todayIso,
          allocations: [{ documentId: createdDoc.id, requestedDzd: effectiveNetToPayDzd }],
          idempotencyKey: `garage_pay_${orderToSettle.id}_${sequentialNumber}`,
        });
      }
      if (reservedRedemptionId) {
        commitRewardRedemption(reservedRedemptionId);
      }
    } catch (err: any) {
      if (err?.message) {
        showToast({
          type: 'warning',
          title: isAr ? 'ملاحظة مالية' : 'Note comptable',
          message: err.message,
        });
      }
    }

    const newInvoice: GarageInvoice = {
      id: `inv_${Date.now()}`,
      accountId: activeAccountId,
      businessId: orderToSettle.businessId || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: orderToSettle.staffId || '',
      invoiceNumber: sequentialNumber,
      orderId: orderToSettle.id,
      orderNumber: orderToSettle.orderNumber,
      vehiclePlate: orderToSettle.vehiclePlate,
      vehicleModel: orderToSettle.vehicleModel,
      clientId: partyId || orderToSettle.fleetId || '',
      clientName: orderToSettle.clientName,
      clientPhone: orderToSettle.clientPhone,
      clientType: orderToSettle.clientType || 'individual',
      clientNif: matchedFleet?.nif || undefined,
      clientNis: matchedFleet?.nis || undefined,
      billingType,
      paymentMethod,
      laborTotalHt: totalsRaw.laborTotalHt,
      partsTotalHt: totalsRaw.partsTotalHt,
      discountHt: totalsRaw.discountHt,
      subtotalHt: totalsRaw.subtotalHt,
      tvaRate: totalsRaw.tvaRate,
      tvaAmount: totalsRaw.tvaAmount,
      totalTtc: totalsRaw.totalTtc,
      timbreFiscal,
      netToPayDzd,
      issuedAt: new Date().toISOString(),
      isPaid: true,
      warrantyDays,
      warrantyKm,
    };

    try {
      const scfDraft = buildGarageInvoiceScfDraft({
        invoiceNumber: newInvoice.invoiceNumber,
        orderNumber: orderToSettle.orderNumber,
        clientName: orderToSettle.clientName,
        partyId: partyId || undefined,
        laborTotalHtDzd: newInvoice.laborTotalHt,
        partsTotalHtDzd: newInvoice.partsTotalHt,
        discountHtDzd: newInvoice.discountHt,
        tvaAmountDzd: newInvoice.tvaAmount,
        timbreFiscalDzd: newInvoice.timbreFiscal,
        totalTtcDzd: newInvoice.totalTtc,
        netToPayDzd: newInvoice.netToPayDzd,
        paymentMethod,
        isPaid: true,
      });
      const entry = postManualJournalEntry({
        journalCode: scfDraft.journalCode,
        entryDate: todayIso,
        pieceRef: newInvoice.invoiceNumber,
        libelle: scfDraft.memo,
        lines: scfDraft.lines,
        sourceVertical: 'auto_garage',
        sourceEventType: scfDraft.eventType,
        sourceDocId: unifiedDocId || newInvoice.id,
        idempotencyKey: `garage_scf_${newInvoice.id}`,
        silentSuccessToast: true,
      });
      if (entry && typeof entry === 'object' && 'id' in entry) {
        postedJournalEntryId = (entry as { id: string }).id;
      }
    } catch {
      // Non-blocking fallback when SCF period guard handled above
    }

    const updatedOrder: RepairOrder = {
      ...orderToSettle,
      status: 'Delivered',
      laborCostDzd: totalsRaw.laborTotalHt,
      partsCostDzd: totalsRaw.partsTotalHt,
      finalCostDzd: netToPayDzd,
      isPaid: true,
      isLockedInvoiced: true,
      billingType,
      invoiceId: newInvoice.id,
      unifiedDocumentId: unifiedDocId || orderToSettle.unifiedDocumentId,
      journalEntryId: postedJournalEntryId || orderToSettle.journalEntryId,
      clientCrmPartyId: partyId || orderToSettle.clientCrmPartyId,
    };
    runUndoBatch(
      {
        operationType: 'create',
        vertical: 'auto_garage',
        summary: pickLocalizedText(language, {
          fr: `Facture ${newInvoice.invoiceNumber} émise & OR soldé`,
          en: `Invoice ${newInvoice.invoiceNumber} issued & RO settled`,
          ar: `تم إصدار الفاتورة ${newInvoice.invoiceNumber} وتسوية الأمر`,
        }),
        toastTitle: pickLocalizedText(language, {
          fr: 'Facturation & Caisse',
          en: 'Garage Billing',
          ar: 'الفوترة والصندوق',
        }),
      },
      () => {
        createInvoice(newInvoice);
        updateOrder(updatedOrder);
      }
    );
    if (settlePromoDiscountHtDzd > 0 && settlePromoEval.appliedPromotions.length > 0) {
      recordPromotionRedemptions({
        appliedPromotions: settlePromoEval.appliedPromotions.map((a) => ({
          promotionId: a.promotion.id,
          discountDzd: a.discountDzd,
        })),
        sourceType: 'garage_order',
        sourceId: orderToSettle.id,
        partyId: partyId || orderToSettle.clientCrmPartyId,
        customerName: orderToSettle.clientName,
        orderSubtotalHtDzd: settleSubtotalBeforePromoHt,
        tvaRate: settleTvaRate,
      });
    }
    if (inspectedOrder?.id === updatedOrder.id) setInspectedOrder(updatedOrder);
    setSettlePromoCode('');
    setIsPaymentModalOpen(false);
    setActivePrintInvoice(newInvoice);
    setIsPrintModalOpen(true);
  };

  const handleExportCsv = useCallback(() => {
    if (activeScreenTab === 'invoices') {
      const headers = ['Invoice', 'Order', 'Client', 'Plate', 'Branch', 'Type', `TVA ${configuredTvaRate}%`, 'Timbre', `Net ${businessCurrency}`];
      const rows = filteredInvoices.map((inv) => {
        const b = resolveRecordBranch(inv, branchesById, currentBranch, language);
        return [
          inv.invoiceNumber,
          inv.orderNumber,
          inv.clientName,
          inv.vehiclePlate,
          b.name,
          inv.billingType,
          String(inv.tvaAmount),
          String(inv.timbreFiscal),
          String(inv.netToPayDzd),
        ];
      });
      downloadCsvSafe(`factures_garage_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    } else {
      const headers = ['OR', 'Plate', 'Vehicle', 'Client', 'Type', 'Branch', 'Status', `Total ${businessCurrency}`];
      const rows = sortedBillingOrders.map((o) => {
        const b = resolveRecordBranch(o, branchesById, currentBranch, language);
        return [
          o.orderNumber,
          o.vehiclePlate,
          o.vehicleModel,
          o.clientName,
          o.clientType || 'individual',
          b.name,
          o.status,
          String(o.finalCostDzd || o.estimatedCostDzd),
        ];
      });
      downloadCsvSafe(`caisse_garage_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }
    showToast({
      type: 'info',
      title: isAr ? 'تصدير CSV' : 'Export CSV',
      message: isAr ? 'تم تصدير البيانات المحاسبية' : 'Export comptable généré',
    });
  }, [activeScreenTab, filteredInvoices, sortedBillingOrders, branchesById, currentBranch, language, isAr, configuredTvaRate, businessCurrency]);

  const getOrderRowMeta = useCallback(
    (o: RepairOrder): Partial<KineticRowData> => {
      const settled = o.status === 'Delivered' || Boolean(o.isPaid);
      const br = resolveRecordBranch(o, branchesById, currentBranch, language);
      return {
        isPinned: pinnedOrderIds.has(o.id),
        title: `${o.orderNumber} · ${o.vehiclePlate}`,
        subline: `${o.clientName} · ${o.vehicleModel}`,
        categoryLabel: o.bayName || (isAr ? 'الورشة' : isEn ? 'Workshop' : 'Atelier'),
        statusLabel: settled
          ? isAr ? 'مسوى' : isEn ? 'Settled' : 'Réglé'
          : isAr ? 'قيد التحصيل' : isEn ? 'Pending' : 'À Encaisser',
        statusVariant: settled ? 'active' : 'warning',
        metricPrimary: formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency),
        metricSecondary: br.name,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'العميل والمركبة' : isEn ? 'Client & Vehicle' : 'Client & Véhicule',
          primaryText: o.clientName,
          secondaryText: `${o.vehicleModel} · ${o.vehiclePlate}`,
        },
        detailCol2: {
          heading: isAr ? 'التكلفة والوضع' : isEn ? 'Amount & Type' : 'Montant & Type',
          primaryText: formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency),
          secondaryText:
            o.clientType === 'corporate_fleet'
              ? isAr ? 'أسطول B2B' : isEn ? 'Fleet B2B' : 'Flotte B2B'
              : isAr ? 'فردي' : isEn ? 'Individual' : 'Particulier',
        },
        detailCol3: {
          heading: isAr ? 'الفرع والورشة' : isEn ? 'Branch & Bay' : 'Succursale & Pont',
          primaryText: br.name,
          secondaryText: o.bayName || o.technicianName || '—',
        },
      };
    },
    [pinnedOrderIds, branchesById, currentBranch, language, isAr, isEn]
  );

  const getOrderFanActions = useCallback(
    (o: RepairOrder): KineticRowFanAction[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'settle',
              label: o.isPaid || o.status === 'Delivered' ? 'Facturer' : 'Encaisser',
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openSettlementModal(o),
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedOrderIds.has(o.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
        onClick: () => toggleOrderPin(o.id),
      },
    ],
    [openSettlementModal, pinnedOrderIds, toggleOrderPin, isAr, isReadOnlyAuditor]
  );

  const getOrderDetailActions = useCallback(
    (o: RepairOrder): KineticDetailAction[] => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'settle',
              label: o.isPaid || o.status === 'Delivered' ? 'Rééditer Facture DGI' : 'Encaisser & Facturer',
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openSettlementModal(o),
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedOrderIds.has(o.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
        onClick: () => toggleOrderPin(o.id),
      },
    ],
    [openSettlementModal, pinnedOrderIds, toggleOrderPin, isAr, isReadOnlyAuditor]
  );

  const getInvoiceRowMeta = useCallback(
    (inv: GarageInvoice): Partial<KineticRowData> => {
      const br = resolveRecordBranch(inv, branchesById, currentBranch, language);
      return {
        isPinned: pinnedInvoiceIds.has(inv.id),
        title: `${inv.invoiceNumber} · ${inv.clientName}`,
        subline: `${inv.vehiclePlate} · ${inv.orderNumber}`,
        categoryLabel: inv.billingType === 'facture_dgi' ? 'Facture DGI' : 'Bon Caisse',
        statusLabel: inv.billingType === 'facture_dgi' ? `DGI ${inv.tvaRate}%` : 'Bon Caisse',
        statusVariant: inv.billingType === 'facture_dgi' ? 'info' : 'neutral',
        metricPrimary: formatMoney(inv.netToPayDzd, businessCurrency),
        metricSecondary: br.name,
        branchName: br.name,
        branchCode: br.code,
        detailCol1: {
          heading: isAr ? 'العميل والمركبة' : isEn ? 'Client & Vehicle' : 'Client & Véhicule',
          primaryText: inv.clientName,
          secondaryText: `${inv.vehiclePlate} · ${inv.vehicleModel}`,
        },
        detailCol2: {
          heading: isAr ? 'الصافي والرسوم' : isEn ? 'Net & Tax' : 'Net TTC & Timbre',
          primaryText: formatMoney(inv.netToPayDzd, businessCurrency),
          secondaryText: `TVA ${inv.tvaRate}% · Timbre ${formatMoney(inv.timbreFiscal, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'الدفع والفرع' : isEn ? 'Payment & Branch' : 'Paiement & Succursale',
          primaryText: inv.paymentMethod,
          secondaryText: br.name,
        },
      };
    },
    [pinnedInvoiceIds, branchesById, currentBranch, language, isAr, isEn, businessCurrency]
  );

  const getInvoiceFanActions = useCallback(
    (inv: GarageInvoice): KineticRowFanAction[] => [
      {
        id: 'print',
        label: 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setActivePrintInvoice(inv);
          setIsPrintModalOpen(true);
        },
      },
      {
        id: 'pin',
        label: pinnedInvoiceIds.has(inv.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
        onClick: () => toggleInvoicePin(inv.id),
      },
    ],
    [pinnedInvoiceIds, toggleInvoicePin, isAr]
  );

  const getInvoiceDetailActions = useCallback(
    (inv: GarageInvoice): KineticDetailAction[] => [
      {
        id: 'print',
        label: isAr ? 'طباعة الفاتورة' : 'Imprimer Facture',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setActivePrintInvoice(inv);
          setIsPrintModalOpen(true);
        },
      },
      {
        id: 'pin',
        label: pinnedInvoiceIds.has(inv.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true"  />,
        onClick: () => toggleInvoicePin(inv.id),
      },
    ],
    [isAr, pinnedInvoiceIds, toggleInvoicePin]
  );

  const orderColumns: ColumnDefinition<RepairOrder>[] = useMemo(
    () => [
      {
        key: 'orderNumber',
        header: 'N° OR',
        width: '1.2*',
        sortable: true,
        renderCell: (o) => <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{o.orderNumber}</span>,
      },
      {
        key: 'vehicle',
        header: isAr ? 'المركبة والترقيم' : 'Véhicule & Immatriculation',
        width: '2*',
        sortable: true,
        renderCell: (o) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block tabular-nums">{o.vehiclePlate}</span>
            <span className="t-cap text-[var(--muted)] block truncate">{o.vehicleModel}</span>
          </div>
        ),
      },
      {
        key: 'client',
        header: isAr ? 'الزبون / الحساب' : 'Client & Compte',
        width: '2*',
        sortable: true,
        renderCell: (o) => (
          <div>
            <span className="font-medium t-small text-[var(--ink)] block truncate">{o.clientName}</span>
            <span className="t-cap text-[var(--brand-text)]">
              {o.clientType === 'corporate_fleet' ? `Flotte: ${o.fleetName}` : 'Particulier'}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : 'Succursale',
        width: '1.4*',
        sortable: true,
        renderCell: (o) => {
          const info = resolveRecordBranch(o, branchesById, currentBranch, language);
          return <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block">{info.name}</span>;
        },
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Statut Règlement',
        width: '1.3*',
        renderCell: (o) => {
          const settled = o.status === 'Delivered' || Boolean(o.isPaid);
          return (
            <span
              className={`t-small px-2.5 py-1 rounded-full font-semibold ${
                settled
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
              }`}
            >
              {settled ? (isAr ? 'مسوى' : 'Réglé & Livré') : isAr ? 'قيد التحصيل' : 'À Encaisser'}
            </span>
          );
        },
      },
      {
        key: 'amount',
        header: isAr ? 'المبلغ الإجمالي' : 'Montant TTC',
        width: '1.4*',
        sortable: true,
        renderCell: (o) => (
          <div className="text-right tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)}
          </div>
        ),
      },
    ],
    [isAr, branchesById, currentBranch, language, businessCurrency]
  );

  const invoiceColumns: ColumnDefinition<GarageInvoice>[] = useMemo(
    () => [
      {
        key: 'invoiceNumber',
        header: 'N° Facture / BC',
        width: '1.6*',
        renderCell: (inv) => (
          <div className="flex items-center gap-2">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0"
            >
              <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <span className="tabular-nums font-semibold t-small text-[var(--ink)] block">{inv.invoiceNumber}</span>
              <span className="t-cap text-[var(--muted)] tabular-nums">{inv.orderNumber}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'client',
        header: isAr ? 'الزبون والمركبة' : 'Client & Véhicule',
        width: '2.2*',
        renderCell: (inv) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block">{inv.clientName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {inv.vehiclePlate} · {inv.vehicleModel}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : 'Succursale',
        width: '1.4*',
        sortable: true,
        renderCell: (inv) => {
          const info = resolveRecordBranch(inv, branchesById, currentBranch, language);
          return <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block">{info.name}</span>;
        },
      },
      {
        key: 'type',
        header: 'Régime Fiscal',
        width: '1.4*',
        renderCell: (inv) => (
          <span
            className={`px-2 py-1 rounded-full t-small font-semibold ${
              inv.billingType === 'facture_dgi'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
            }`}
          >
            {inv.billingType === 'facture_dgi' ? 'Facture Fiscale DGI' : 'Bon de Caisse'}
          </span>
        ),
      },
      {
        key: 'net',
        header: 'Net Payé',
        width: '1.6*',
        renderCell: (inv) => (
          <div className="text-right tabular-nums">
            <span className="t-small font-semibold text-[var(--brand-text)] block">{formatMoney(inv.netToPayDzd, businessCurrency)}</span>
            <span className="t-cap text-[var(--muted)]">
              TVA: {formatMoney(inv.tvaAmount, businessCurrency)} · Timbre: {formatMoney(inv.timbreFiscal, businessCurrency)}
            </span>
          </div>
        ),
      },
    ],
    [isAr, branchesById, currentBranch, language, businessCurrency]
  );

  const hasAdvancedFilters = branchFilter !== 'All' || clientTypeFilter !== 'All' || technicianFilter !== 'All';
  const activeAdvancedCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (clientTypeFilter !== 'All' ? 1 : 0) +
    (technicianFilter !== 'All' ? 1 : 0);

  const hasInvoicesAdvancedFilters =
    branchFilter !== 'All' || clientTypeFilter !== 'All' || invoicePaymentFilter !== 'All';
  const activeInvoicesAdvancedCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (clientTypeFilter !== 'All' ? 1 : 0) +
    (invoicePaymentFilter !== 'All' ? 1 : 0);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'clientType',
        label: isAr ? 'نوع الحساب' : isEn ? 'Account Type' : 'Type Client',
        value: clientTypeFilter,
        onChange: setClientTypeFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'individual', label: isAr ? 'فردي' : isEn ? 'Individual' : 'Particuliers' },
          { value: 'corporate_fleet', label: isAr ? 'أساطيل B2B' : isEn ? 'B2B Fleets' : 'Flottes B2B' },
        ],
      },
      {
        id: 'technician',
        label: isAr ? 'الفني المسؤول' : isEn ? 'Technician' : 'Mécanicien / Technicien',
        value: technicianFilter,
        onChange: setTechnicianFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفنيين' : isEn ? 'All Technicians' : 'Tous', count: orders.length },
          ...Array.from(technicianCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الصندوق' : isEn ? 'Branch' : 'Succursale',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes', count: orders.length },
          ...Array.from(branchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
    ],
    [isAr, isEn, branchFilter, clientTypeFilter, technicianFilter, orders.length, branchCounts, technicianCounts]
  );

  const invoiceFilterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'paymentMethod',
        label: isAr ? 'وسيلة الدفع' : isEn ? 'Payment Method' : 'Mode de Paiement',
        value: invoicePaymentFilter,
        onChange: setInvoicePaymentFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'especes', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces' },
          { value: 'cib_dahabia', label: 'CIB / Dahabia' },
          { value: 'cheque', label: isAr ? 'شيك' : isEn ? 'Cheque' : 'Chèque' },
          { value: 'virement', label: isAr ? 'تحويل' : isEn ? 'Transfer' : 'Virement' },
        ],
      },
      {
        id: 'clientType',
        label: isAr ? 'نوع الحساب' : isEn ? 'Account Type' : 'Type Client',
        value: clientTypeFilter,
        onChange: setClientTypeFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'individual', label: isAr ? 'فردي' : isEn ? 'Individual' : 'Particuliers' },
          { value: 'corporate_fleet', label: isAr ? 'أساطيل B2B' : isEn ? 'B2B Fleets' : 'Flottes B2B' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الصندوق' : isEn ? 'Branch' : 'Succursale',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الفروع' : isEn ? 'All Branches' : 'Toutes', count: invoices.length },
          ...Array.from(invoiceBranchCounts.entries()).map(([bName, count]) => ({
            value: bName,
            label: bName,
            count,
          })),
        ],
      },
    ],
    [isAr, isEn, invoicePaymentFilter, clientTypeFilter, branchFilter, invoices.length, invoiceBranchCounts]
  );

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : 'Succursale'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (clientTypeFilter !== 'All') {
      chips.push({
        key: 'clientType',
        label: clientTypeFilter === 'corporate_fleet' ? 'Flotte B2B' : 'Particulier',
        onRemove: () => setClientTypeFilter('All'),
      });
    }
    if (technicianFilter !== 'All') {
      chips.push({
        key: 'technician',
        label: technicianFilter,
        onRemove: () => setTechnicianFilter('All'),
      });
    }
    return chips;
  }, [branchFilter, clientTypeFilter, technicianFilter, isAr]);

  const invoiceActiveChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (invoicePaymentFilter !== 'All') {
      const paymentLabels: Record<string, string> = {
        especes: isAr ? 'نقداً' : 'Espèces',
        cib_dahabia: 'CIB / Dahabia',
        cheque: isAr ? 'شيك' : 'Chèque',
        virement: isAr ? 'تحويل' : 'Virement',
      };
      chips.push({
        key: 'paymentMethod',
        label: paymentLabels[invoicePaymentFilter] || invoicePaymentFilter,
        onRemove: () => setInvoicePaymentFilter('All'),
      });
    }
    if (clientTypeFilter !== 'All') {
      chips.push({
        key: 'clientType',
        label: clientTypeFilter === 'corporate_fleet' ? 'Flotte B2B' : 'Particulier',
        onRemove: () => setClientTypeFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : 'Succursale'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [invoicePaymentFilter, clientTypeFilter, branchFilter, isAr]);

  const handleResetModalFilters = useCallback(() => {
    setBranchFilter('All');
    setClientTypeFilter('All');
    if (activeScreenTab === 'invoices') {
      setInvoicePaymentFilter('All');
    } else {
      setTechnicianFilter('All');
    }
  }, [activeScreenTab]);

  const handleResetAllFilters = useCallback(() => {
    setSearchQuery('');
    setBillingFilter('all');
    setInvoiceBillingTypeFilter('all');
    setInvoicePaymentFilter('All');
    setBranchFilter('All');
    setClientTypeFilter('All');
    setTechnicianFilter('All');
  }, []);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: orders.length > 0 || invoices.length > 0,
  });

  const retainedOrderToSettle = useRetainedModalValue(orderToSettle);
  const retainedPrintInvoice = useRetainedModalValue(activePrintInvoice);

  if (showSkeleton && (orders.length === 0 && invoices.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '140px' },
          { width: '2*', minWidth: '140px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn={false}
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded && (
        <ScreenHeaderBar
          icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الفوترة' : isEn ? 'Billing' : 'Caisse'}
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : activeScreenTab === 'fleets' && isFleetBillingEnabled
              ? {
                  label: isAr ? 'أسطول جديد' : isEn ? 'New Fleet' : 'Nouvelle Flotte',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: openCreateFleetModal,
                  dataAction: 'garage-new-fleet',
                }
              : {
                  label: isAr ? 'حالة الصندوق (Z Caisse)' : isEn ? 'Cash Register (Z)' : 'Point de Caisse (Z)',
                  icon: <Wallet size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => setIsTillModalOpen(true),
                  dataAction: 'garage-invoice',
                }
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <BeadTabs
          value={activeScreenTab}
          onValueChange={(v) => setActiveScreenTab(v as 'orders' | 'fleets' | 'invoices')}
          onTransitionSettle={screenTabTransition.notifySettled}
          aria-label={isAr ? 'أقسام الفوترة' : isEn ? 'Billing Sections' : 'Sections Caisse'}
          options={[
            { value: 'orders', label: isAr ? 'تسوية' : isEn ? 'Orders' : 'Ordres' },
            ...(isFleetBillingEnabled
              ? [{ value: 'fleets', label: isAr ? 'أساطيل' : isEn ? 'Fleets' : 'Flottes' }]
              : []),
            { value: 'invoices', label: isAr ? 'فواتير' : isEn ? 'Invoices' : 'Factures', count: invoices.length },
          ]}
        />
        {embedded && !isReadOnlyAuditor && (
          activeScreenTab === 'fleets' && isFleetBillingEnabled ? (
            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={openCreateFleetModal}
              data-action="garage-new-fleet"
            >
              {isAr ? 'أسطول جديد' : isEn ? 'New Fleet' : 'Nouvelle Flotte'}
            </AtriumButton>
          ) : (
            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              icon={<Wallet size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setIsTillModalOpen(true)}
              data-action="garage-invoice"
            >
              {isAr ? 'حالة الصندوق (Z Caisse)' : isEn ? 'Cash Register (Z)' : 'Point de Caisse (Z)'}
            </AtriumButton>
          )
        )}
      </div>

      <TabTransitionPanel
        isSwitching={screenTabTransition.isSwitching}
        revealKey={screenTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeScreenTab === 'fleets'
                ? 'collection_grid'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      {displayScreenTab === 'orders' && (
        <div className="space-y-6">
        <ScreenKpiBanner
          heading={isAr ? 'المؤشرات المالية والضريبية DGI' : isEn ? 'Billing & DGI Tax KPIs' : 'Trésorerie Caisse & Fiscalité DGI'}
          language={language}
          primaryCard={{
            label: isAr ? 'أوامر محصّلة ومغلقة' : isEn ? 'Settled Orders' : 'Ordres Réglés & Livrés',
            badgeText: isAr ? 'محصّل' : 'Encaissés',
            count: settledOrdersCount,
            isActive: billingFilter === 'settled',
            onToggle: () => {
              setActiveScreenTab('orders');
              setBillingFilter((prev) => (prev === 'settled' ? 'all' : 'settled'));
            },
            tone: 'emerald',
            filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
          }}
          secondaryCard={{
            label: isAr ? 'مستحقات قيد التحصيل' : isEn ? 'Pending Collection' : 'En Attente Règlement',
            badgeText: isAr ? 'مستحق' : 'À Encaisser',
            count: pendingOrdersCount,
            isActive: billingFilter === 'pending',
            onToggle: () => {
              setActiveScreenTab('orders');
              setBillingFilter((prev) => (prev === 'pending' ? 'all' : 'pending'));
            },
            tone: 'terracotta',
            filteredLabel: isAr ? 'تمت التصفية' : 'Filtre actif',
          }}
          darkCard={{
            label: isAr ? 'إجمالي المداخيل والديون B2B' : isEn ? 'Revenue & B2B Receivables' : 'Chiffre Encaissé & Encours B2B',
            badgeCount: timbreTotal,
            badgeSuffix: ` ${businessCurrency} timbre`,
            valueCount: settledAmount,
            valueSuffix: ` ${businessCurrency}`,
            caption: `${isAr ? 'ديون أساطيل B2B:' : 'Créances Flottes B2B:'} ${formatMoney(corporateFleetArTotal, businessCurrency)} · ${isAr ? 'الإجمالي المتوقع:' : 'Total OR:'} ${formatMoney(totalOrdersAmount, businessCurrency)}`,
          }}
        />
        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'أوامر التصليح للتسوية' : 'Ordres de Réparation à Encaisser'}
            language={language}
            liveRegionText={`${sortedBillingOrders.length} ${isAr ? 'أمر' : 'OR'}`}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr ? 'البحث عن مركبة أو أمر للتسوية...' : 'Recherche véhicule, client ou N° OR...'
            }
            statusValue={billingFilter}
            onStatusChange={setBillingFilter}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : 'Tous', count: orders.length },
              { value: 'pending', label: isAr ? 'قيد التحصيل' : 'À Encaisser', count: pendingOrdersCount },
              { value: 'settled', label: isAr ? 'محصّلة' : 'Réglés', count: settledOrdersCount },
            ]}
            hasActiveAdvancedFilters={hasAdvancedFilters}
            activeFiltersCount={activeAdvancedCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            showViewToggle
            onExport={handleExportCsv}
            activeChips={activeChips}
            onResetAllFilters={handleResetAllFilters}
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
          <UniversalDataCollection
            hideToolbar
            items={sortedBillingOrders}
            keyExtractor={(o) => o.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            columns={orderColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedOrderIds}
            onSelectionChange={setSelectedOrderIds}
            openItemId={activeOrder?.id || null}
            onItemClick={(order, el) => {
              setDrawerOpenerEl(el || null);
              setInspectedOrder(order);
              setInspectorTab('facturation');
            }}
            onViewDetails={(order, el) => {
              setDrawerOpenerEl(el || null);
              setInspectedOrder(order);
              setInspectorTab('facturation');
            }}
            getRowMeta={getOrderRowMeta}
            getFanActions={getOrderFanActions}
            getDetailActions={getOrderDetailActions}
            isPinned={(o) => pinnedOrderIds.has(o.id)}
            onTogglePin={(o) => toggleOrderPin(o.id)}
            customActions={(order) =>
              isReadOnlyAuditor
                ? []
                : [
                    {
                      id: 'settle',
                      label: order.isPaid || order.status === 'Delivered' ? 'Facturer' : 'Encaisser',
                      icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                      variant: 'primary',
                      onClick: () => openSettlementModal(order),
                    },
                  ]
            }
          />
          </TabTransitionPanel>
        </ScreenPod>
        </div>
      )}

      {displayScreenTab === 'fleets' && isFleetBillingEnabled && (
        <ScreenPod>
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="t-pod text-[var(--text-1)] dark:text-white">
              {isAr ? 'حسابات الأساطيل المتعاقدة B2B' : isEn ? 'B2B Fleet Accounts' : 'Comptes Flottes B2B'}
            </h2>
            <ListAdvancedMenuButton language={language} />
          </div>
          {fleets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--atr-divider)] bg-[var(--chip)]/40 p-8 text-center space-y-3">
              <p className="t-small text-[var(--muted)]">
                {isAr
                  ? 'لا توجد حسابات أساطيل B2B مسجلة بعد.'
                  : isEn
                  ? 'No B2B corporate fleet accounts yet.'
                  : 'Aucun compte flotte B2B enregistré pour le moment.'}
              </p>
              {!isReadOnlyAuditor && (
                <Button type="button" tone="accent" size={38} onClick={openCreateFleetModal}>
                  <Plus size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{isAr ? 'أسطول جديد' : isEn ? 'New Fleet' : 'Nouvelle Flotte'}</span>
                </Button>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {fleets.map((fleet) => {
              const percentUsed =
                fleet.creditLimitDzd > 0
                  ? Math.min(100, Math.round((fleet.currentOutstandingDzd / fleet.creditLimitDzd) * 100))
                  : fleet.currentOutstandingDzd > 0
                  ? 100
                  : 0;
              const isOverLimit = fleet.currentOutstandingDzd > fleet.creditLimitDzd;
              const fleetBranch = resolveRecordBranch(fleet, branchesById, currentBranch, language);
              return (
                <div key={fleet.id} className="sq-elev-card">
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-5 bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] space-y-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="t-small font-semibold text-[var(--brand-text)] block">
                        Contrat B2B Flotte · {fleetBranch.name}
                      </span>
                      <h3 className="font-semibold t-label text-[var(--ink)] mt-0.5">{fleet.companyName}</h3>
                      <span className="t-cap text-[var(--muted)]">{fleet.tradeName}</span>
                    </div>
                    <span
                      data-sq="tile"
                      data-sq-border="none"
                      className="p-2 bg-[var(--chip)] text-[var(--atr-ink-2)]"
                    >
                      <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                  </div>
                  <div className="space-y-2 t-cap tabular-nums">
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>NIF / NIS :</span>
                      <span className="font-semibold text-[var(--ink)]">{fleet.nif}</span>
                    </div>
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>Véhicules sous contrat :</span>
                      <span className="font-semibold text-[var(--ink)]">
                        {fleet.activeVehicleCount} utilitaires
                      </span>
                    </div>
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>Délai de paiement :</span>
                      <span className="font-semibold text-[var(--ink)]">
                        {fleet.paymentTermsDays} jours fin de mois
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-[var(--atr-divider)]">
                    <div className="flex justify-between t-cap tabular-nums">
                      <span className="text-[var(--muted)]">Encours Actuel :</span>
                      <span className={`font-semibold ${isOverLimit ? 'text-rose-600' : 'text-[var(--ink)]'}`}>
                        {formatMoney(fleet.currentOutstandingDzd, businessCurrency)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--chip)] overflow-hidden">
                      <div
                        style={{ width: `${percentUsed}%` }}
                        className={`h-full rounded-full transition-all ${
                          isOverLimit ? 'bg-rose-500' : percentUsed > 75 ? 'bg-amber-500' : 'bg-[var(--pri)]'
                        }`}
                      />
                    </div>
                    <div className="flex justify-between t-cap text-[var(--muted)] tabular-nums">
                      <span>Plafond: {formatMoney(fleet.creditLimitDzd, businessCurrency)}</span>
                      <span>{percentUsed}% utilisé</span>
                    </div>
                  </div>
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      data-no-liquid="true"
                      data-sq="ctl-sm"
                      data-sq-border="none"
                      onClick={() => {
                        const fleetInvoices = invoices.filter(
                          (inv) =>
                            inv.clientName.toLowerCase().includes(fleet.companyName.toLowerCase()) ||
                            inv.clientName.toLowerCase().includes(fleet.tradeName.toLowerCase())
                        );
                        const fleetOrders = orders.filter(
                          (ord) =>
                            (ord.clientName || '').toLowerCase().includes(fleet.companyName.toLowerCase()) ||
                            (ord.clientName || '').toLowerCase().includes(fleet.tradeName.toLowerCase())
                        );
                        const rows = fleetInvoices.map((inv) => [
                          inv.invoiceNumber,
                          inv.issuedAt.slice(0, 10),
                          inv.vehiclePlate || '—',
                          inv.paymentMethod,
                          formatMoney(inv.netToPayDzd, businessCurrency),
                          inv.isPaid ? (isAr ? 'مسدد' : 'Payée') : (isAr ? 'آجل' : 'En attente'),
                        ]);
                        setBillingPrintState({
                          format: 'a4',
                          page: {
                            id: fleet.id,
                            title: `${isAr ? 'الكشف الشهري للأسطول' : 'Relevé Mensuel Flotte'} — ${fleet.tradeName}`,
                            subtitle: `${fleet.companyName} · NIF: ${fleet.nif || '—'}`,
                            badgeText: `${fleetInvoices.length} ${isAr ? 'فواتير' : 'factures'}`,
                            qrValue: `ATRIUM:FLEET:${fleet.id}`,
                            verifyUrl: buildVerificationUrl(`ATRIUM:FLEET:${fleet.id}`),
                            barcodeValue: fleet.nif || fleet.id,
                            barcodeFormat: 'code128',
                            sections: [
                              {
                                rows: [
                                  { label: isAr ? 'العميل' : 'Raison Sociale', value: fleet.companyName },
                                  { label: isAr ? 'الرصيد المستحق' : 'Encours Actuel', value: formatMoney(fleet.currentOutstandingDzd, businessCurrency) },
                                  { label: isAr ? 'السقف الائتماني' : 'Plafond Accordé', value: formatMoney(fleet.creditLimitDzd, businessCurrency) },
                                  { label: isAr ? 'أوامر التصليح' : 'OR Flotte', value: String(fleetOrders.length) },
                                ],
                              },
                            ],
                            tableHeaders: [
                              'N° Facture',
                              'Date',
                              'Matricule',
                              'Paiement',
                              'Net TTC',
                              'Statut',
                            ],
                            tableRows: rows.length > 0 ? rows : [['—', '—', '—', '—', formatMoney(fleet.currentOutstandingDzd, businessCurrency), 'Encours reporté']],
                            signatureLeft: isAr ? 'إدارة الأسطول' : 'Visa Gestionnaire Flotte',
                            signatureRight: isAr ? 'ختم الورشة' : 'Cachet Atelier & Comptabilité',
                          },
                          onExportCsv: () => {
                            downloadCsvSafe(
                              `releve-flotte-${fleet.tradeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
                              ['Facture', 'Date', 'Matricule', 'Paiement', 'Net TTC', 'Statut'],
                              rows.length > 0 ? rows : [['ENCOURS', new Date().toISOString().slice(0, 10), '-', '-', fleet.currentOutstandingDzd, 'Ouvert']]
                            );
                          },
                        });
                      }}
                      className="flex-1 py-2 bg-[var(--chip)] hover:bg-[var(--pri)] hover:text-[var(--on-pri)] text-[var(--atr-ink-2)] font-semibold t-small flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileText size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{isAr ? 'كشف شهري' : isEn ? 'Statement' : 'Relevé Mensuel'}</span>
                    </button>
                    {!isReadOnlyAuditor && (
                      <>
                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          aria-label={isAr ? 'تعديل الأسطول' : isEn ? 'Edit fleet' : 'Modifier la flotte'}
                          title={isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier'}
                          onClick={() => openEditFleetModal(fleet)}
                          className="p-2 bg-[var(--chip)] hover:bg-[var(--pri)]/15 text-[var(--atr-ink-2)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                        >
                          <Edit3 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          aria-label={isAr ? 'حذف الأسطول' : isEn ? 'Delete fleet' : 'Supprimer la flotte'}
                          title={isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer'}
                          onClick={() => setDeleteFleetTarget(fleet)}
                          className="p-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-300 transition-colors cursor-pointer"
                        >
                          <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                </div>
              );
            })}
          </div>
          )}
        </ScreenPod>
      )}

      {displayScreenTab === 'invoices' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'سجل الفواتير الصادرة' : 'Factures & Bons de Caisse Émis'}
            language={language}
            liveRegionText={`${filteredInvoices.length} ${isAr ? 'فاتورة' : 'factures'}`}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={isAr ? 'بحث برقم الفاتورة، الزبون، الترقيم...' : 'Rechercher N° facture, client, matricule...'}
            statusValue={invoiceBillingTypeFilter}
            onStatusChange={setInvoiceBillingTypeFilter}
            statusOptions={[
              { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: invoiceTypeCounts.all },
              { value: 'facture_dgi', label: isAr ? 'فاتورة DGI' : 'Facture DGI', count: invoiceTypeCounts.facture_dgi },
              { value: 'bon_caisse', label: isAr ? 'وصل صندوق' : 'Bon Caisse', count: invoiceTypeCounts.bon_caisse },
            ]}
            hasActiveAdvancedFilters={hasInvoicesAdvancedFilters}
            activeFiltersCount={activeInvoicesAdvancedCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            showViewToggle
            onExport={handleExportCsv}
            activeChips={invoiceActiveChips}
            onResetAllFilters={handleResetAllFilters}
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
          <UniversalDataCollection
            hideToolbar
            items={sortedInvoices}
            keyExtractor={(inv) => inv.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode}
            columns={invoiceColumns}
            onItemClick={(inv) => {
              setActivePrintInvoice(inv);
              setIsPrintModalOpen(true);
            }}
            getRowMeta={getInvoiceRowMeta}
            getFanActions={getInvoiceFanActions}
            getDetailActions={getInvoiceDetailActions}
            isPinned={(inv) => pinnedInvoiceIds.has(inv.id)}
            onTogglePin={(inv) => toggleInvoicePin(inv.id)}
            customActions={(inv) => [
              {
                id: 'print',
                label: 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                variant: 'primary',
                onClick: () => {
                  setActivePrintInvoice(inv);
                  setIsPrintModalOpen(true);
                },
              },
            ]}
          />
          </TabTransitionPanel>
        </ScreenPod>
      )}
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={activeScreenTab === 'invoices' ? filteredInvoices.length : sortedBillingOrders.length}
        entityPluralLabel={activeScreenTab === 'invoices' ? 'factures' : 'ordres de réparation'}
        hasActiveFilters={activeScreenTab === 'invoices' ? hasInvoicesAdvancedFilters : hasAdvancedFilters}
        onResetFilters={handleResetModalFilters}
        sections={activeScreenTab === 'invoices' ? invoiceFilterSections : filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(activeOrder)}
        item={activeOrder}
        allItems={sortedBillingOrders}
        keyExtractor={(o) => o.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeOrder ? `${activeOrder.orderNumber} · ${activeOrder.vehiclePlate}` : ''}
        subtitle={activeOrder ? `${activeOrder.clientName} · ${activeOrder.vehicleModel}` : ''}
        categoryLabel={
          activeOrder?.clientType === 'corporate_fleet'
            ? activeOrder.fleetName || 'Flotte B2B'
            : isAr
            ? 'زبون فردي'
            : 'Particulier'
        }
        avatarText={activeOrder?.orderNumber.slice(-2) || 'OR'}
        branchName={activeOrder ? resolveRecordBranch(activeOrder, branchesById, currentBranch, language).name : ''}
        statusLabel={
          activeOrder?.isPaid || activeOrder?.status === 'Delivered'
            ? isAr
              ? 'مسوى'
              : 'Réglé'
            : isAr
            ? 'قيد التحصيل'
            : 'À Encaisser'
        }
        statusClassName={
          activeOrder?.isPaid || activeOrder?.status === 'Delivered'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'facturation', label: isAr ? 'الفوترة' : 'Facturation' },
          { id: 'client', label: isAr ? 'الزبون' : 'Client & Atelier' },
          { id: 'actions', label: isAr ? 'التسوية' : 'Règlement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(item) => setInspectedOrder(item)}
        onClose={() => setInspectedOrder(null)}
        renderBody={(o, tab) => {
          const settled = o.status === 'Delivered' || Boolean(o.isPaid) || Boolean(o.isLockedInvoiced);
          const { labor, partsCost } = resolveOrderAmounts(o);
          const existingInv = o.invoiceId ? invoices.find((i) => i.id === o.invoiceId) : null;
          const priceDrift = detectQuoteToInvoicePriceDrift({
            partsUsed: o.partsUsed || [],
            quoteUnitPricesSnapshot: o.quoteUnitPricesSnapshot,
            catalogParts: parts,
          });

          if (tab === 'client') {
            return (
              <InspectorSection index={0} title={isAr ? 'معلومات الحساب والورشة' : 'Compte Client & Atelier'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label="Compte Client"
                    value={o.clientType === 'corporate_fleet' ? `Flotte B2B (${o.fleetName})` : 'Particulier'}
                    mono={false}
                  />
                  <InspectorKeyValue label="Nom Client" value={o.clientName} mono={false} />
                  <InspectorKeyValue label="Téléphone" value={o.clientPhone} />
                  <InspectorKeyValue label="Véhicule" value={`${o.vehiclePlate} · ${o.vehicleModel}`} />
                  <InspectorKeyValue label="Technicien" value={o.technicianName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (tab === 'actions') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'إجراءات التحصيل' : 'Actions de Caisse'}>
                  <InspectorQuickActions
                    actions={[
                      ...(!settled && !isReadOnlyAuditor
                        ? [
                            {
                              id: 'settle',
                              label: 'Encaisser DGI',
                              icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => openSettlementModal(o),
                            },
                          ]
                        : []),
                      ...(existingInv
                        ? [
                            {
                              id: 'print',
                              label: 'Imprimer',
                              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: settled,
                              onClick: () => {
                                setActivePrintInvoice(existingInv);
                                setIsPrintModalOpen(true);
                              },
                            },
                          ]
                        : []),
                      ...(settled && !isReadOnlyAuditor
                        ? [
                            {
                              id: 'reopen',
                              label: isAr ? 'إشعار دائن' : 'Avoir & Réouvrir',
                              icon: <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                setReopenTargetOrder(o);
                                setReopenReason('');
                              },
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'تأكيد الفاتورة' : 'Document Fiscal'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label="Régime"
                      value={
                        existingInv?.billingType === 'bon_caisse'
                          ? 'Bon de Caisse'
                          : `Facture DGI (${existingInv?.tvaRate ?? configuredTvaRate}% TVA)`
                      }
                      mono={false}
                    />
                    <InspectorKeyValue
                      label="Garantie Atelier"
                      value={`${existingInv?.warrantyDays ?? warrantyDays} j / ${(existingInv?.warrantyKm ?? warrantyKm).toLocaleString()} km`}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label="N° Facture"
                      value={existingInv?.invoiceNumber || 'Non émise'}
                      tone={existingInv ? 'ok' : 'warn'}
                      isLast
                    />
                  </InspectorCard>
                  <div className="mt-3 space-y-2">
                    {!settled && !isReadOnlyAuditor ? (
                      <InspectorWideButton
                        tone="accent"
                        label={isAr ? 'تحصيل وإصدار الفاتورة DGI' : 'Encaisser & Facturer (DGI)'}
                        icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => openSettlementModal(o)}
                      />
                    ) : existingInv ? (
                      <InspectorWideButton
                        label={isAr ? 'طباعة الفاتورة' : `Imprimer (${existingInv.invoiceNumber})`}
                        icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => {
                          setActivePrintInvoice(existingInv);
                          setIsPrintModalOpen(true);
                        }}
                      />
                    ) : null}
                    {settled && !isReadOnlyAuditor && (
                      <InspectorWideButton
                        label={isAr ? 'إعادة فتح الأمر عبر إشعار دائن' : 'Réouvrir OR via Avoir'}
                        icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => {
                          setReopenTargetOrder(o);
                          setReopenReason('');
                        }}
                      />
                    )}
                  </div>
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)}
                  tone={settled ? 'ok' : 'accent'}
                  caption={settled ? 'Règlement soldé & livré (verrouillé)' : 'Montant atelier TTC en attente d’encaissement'}
                />
              </InspectorSection>
              {priceDrift.hasDrift && (
                <InspectorSection index={1}>
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {isAr ? 'فارق أسعار عن عرض السعر المعتمد' : 'Écart de tarif détecté vs devis approuvé'}
                      </p>
                      <p className="opacity-85 tabular-nums">
                        {priceDrift.items.length} pièce(s) · Delta: {priceDrift.totalDeltaDzd > 0 ? '+' : ''}
                        {formatMoney(priceDrift.totalDeltaDzd, businessCurrency)}
                      </p>
                    </div>
                  </div>
                </InspectorSection>
              )}
              <InspectorSection index={2} title={isAr ? 'تفصيل الفاتورة' : 'Décompte Atelier HT'}>
                <InspectorCard>
                  <InspectorKeyValue label="Main d'œuvre HT" value={formatMoney(labor, businessCurrency)} />
                  <InspectorKeyValue label="Pièces utilisées HT" value={formatMoney(partsCost, businessCurrency)} />
                  <InspectorKeyValue
                    label="Total Atelier"
                    value={formatMoney(o.finalCostDzd || o.estimatedCostDzd, businessCurrency)}
                    tone="accent"
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={3}>
                <div className="space-y-2">
                  {!settled && !isReadOnlyAuditor ? (
                    <InspectorWideButton
                      tone="accent"
                      label={isAr ? 'تحصيل وإصدار الفاتورة DGI' : 'Encaisser & Facturer (DGI)'}
                      icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => openSettlementModal(o)}
                    />
                  ) : existingInv ? (
                    <InspectorWideButton
                      label={isAr ? 'طباعة الفاتورة' : `Imprimer (${existingInv.invoiceNumber})`}
                      icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => {
                        setActivePrintInvoice(existingInv);
                        setIsPrintModalOpen(true);
                      }}
                    />
                  ) : null}
                  {settled && !isReadOnlyAuditor && (
                    <InspectorWideButton
                      label={isAr ? 'إعادة فتح الأمر عبر إشعار دائن' : 'Réouvrir OR via Avoir'}
                      icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => {
                        setReopenTargetOrder(o);
                        setReopenReason('');
                      }}
                    />
                  )}
                </div>
              </InspectorSection>
              <InspectorSection index={4}>
                <EntityAttachmentsPod
                  entityType="garage_order"
                  entityId={o.id}
                  entityLabel={o.orderNumber}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isPaymentModalOpen && Boolean(orderToSettle)}
        onClose={() => setIsPaymentModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'تسوية المستحقات وإصدار الفاتورة' : 'Règlement Financier & Facturation'}
      >
        {retainedOrderToSettle && (() => {
          const { labor, partsCost } = resolveOrderAmounts(retainedOrderToSettle);
          const parsedDiscPct = Math.max(0, Math.min(100, parseFloat(partsDiscountPercent) || 0));
          const totals = computeGarageInvoiceTotalsCentimes({
            laborTotalDzd: labor,
            partsTotalDzd: partsCost,
            partsDiscountPercent: parsedDiscPct,
            additionalPromoDiscountHtDzd: settlePromoDiscountHtDzd,
            billingType,
            paymentMethod,
            tvaRatePercent: configuredTvaRate,
          });
          const modalTimbre = applyTimbre ? totals.timbreFiscal : 0;
          const modalGrossNet = applyTimbre ? totals.netToPayDzd : totals.totalTtc;
          const modalRewardDiscount = Math.min(
            modalGrossNet,
            Math.max(0, Math.round(settleRewardsDraft.totalDiscountDzd || 0))
          );
          const modalNet = Math.max(0, modalGrossNet - modalRewardDiscount);
          const modalDrift = detectQuoteToInvoicePriceDrift({
            partsUsed: retainedOrderToSettle.partsUsed || [],
            quoteUnitPricesSnapshot: retainedOrderToSettle.quoteUnitPricesSnapshot,
            catalogParts: parts,
          });

          return (
            <div
              data-sq="panel"
              data-sq-border="solid"
              className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
            >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    data-sq="tile"
                    data-sq-border="none"
                    className="w-9 h-9 shrink-0 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center"
                  >
                    <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold t-label text-[var(--ink)] truncate">
                      {isAr ? 'تسوية المستحقات وإصدار الفاتورة' : 'Règlement Financier & Facturation'}
                    </h3>
                    <span className="t-cap text-[var(--muted)] tabular-nums block truncate">
                      {retainedOrderToSettle.orderNumber} · {retainedOrderToSettle.vehiclePlate}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  aria-label={isAr ? 'إغلاق' : 'Fermer'}
                  className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] transition-colors cursor-pointer"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <form
                id="garage-payment-form"
                onSubmit={handleExecutePayment}
                className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4"
              >
                <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
                <div
                  data-sq="ctl"
                  data-sq-border="none"
                  className="grid grid-cols-2 gap-1 p-[3px] bg-[var(--pod)]"
                >
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="thumb"
                    data-sq-border="none"
                    onClick={() => setBillingType('facture_dgi')}
                    className={`py-2 t-small font-semibold transition-all cursor-pointer ${
                      billingType === 'facture_dgi' ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {`Facture DGI (${configuredTvaRate}% TVA)`}
                  </button>
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="thumb"
                    data-sq-border="none"
                    onClick={() => setBillingType('bon_caisse')}
                    className={`py-2 t-small font-semibold transition-all cursor-pointer ${
                      billingType === 'bon_caisse' ? 'bg-[var(--pri)] text-[var(--on-pri)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    Bon de Caisse (Atelier)
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="t-small font-semibold text-[var(--atr-ink-2)] block">Mode de Paiement</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 t-cap">
                    {(
                      [
                        { id: 'especes', label: 'Espèces (Cash)' },
                        { id: 'cib_dahabia', label: 'Carte CIB/Dahabia' },
                        { id: 'cheque', label: 'Chèque' },
                        { id: 'virement', label: 'Virement' },
                      ] as const
                    ).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border={paymentMethod === pm.id ? 'solid' : 'none'}
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`p-3 font-semibold text-center transition-all cursor-pointer ${
                          paymentMethod === pm.id
                            ? '[--sq-stroke:var(--pri)] bg-[var(--pri)]/10 text-[var(--brand-text)]'
                            : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {modalDrift.hasDrift && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {isAr ? 'فارق أسعار عن عرض السعر المعتمد' : 'Écart de tarif détecté vs devis approuvé'}
                      </p>
                      <p className="opacity-85 tabular-nums">
                        {modalDrift.items.map((d) => `${d.sku}: ${d.quotedUnitPriceDzd} → ${d.currentUnitPriceDzd} ${businessCurrency}`).join(' · ')}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
                  <LabelInput
                    field="partsDiscountPercent"
                    label={isAr ? 'نسبة التخفيض على القطع (%)' : 'Remise Pièces (%)'}
                    type="number"
                    placeholder="0"
                    value={partsDiscountPercent}
                    onChange={setPartsDiscountPercent}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <CheckoutPromotionsWidget
                    branchId={retainedOrderToSettle.branchId || currentBranch?.id}
                    partyId={retainedOrderToSettle.clientCrmPartyId}
                    customerName={retainedOrderToSettle.clientName}
                    subtotalHtDzd={settleSubtotalBeforePromoHt}
                    tvaRate={settleTvaRate}
                    itemIds={settlePartIds}
                    manualCode={settlePromoCode}
                    onManualCodeChange={setSettlePromoCode}
                    evaluation={settlePromoEval}
                    compact
                  />
                  <CheckoutRewardsWidget
                    partyId={retainedOrderToSettle.clientCrmPartyId}
                    phone={retainedOrderToSettle.clientPhone}
                    grossPayableDzd={modalGrossNet}
                    value={settleRewardsDraft}
                    onChange={setSettleRewardsDraft}
                    compact
                  />
                </div>

                <div className="pt-3 border-t border-[var(--atr-divider)] space-y-1.5 t-cap tabular-nums">
                  <div className="flex justify-between text-[var(--muted)]">
                    <span>Main d'œuvre HT :</span>
                    <span>{formatMoney(totals.laborTotalHt, businessCurrency)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--muted)]">
                    <span>Pièces utilisées HT :</span>
                    <span>{formatMoney(totals.partsTotalHt, businessCurrency)}</span>
                  </div>
                  {totals.discountHt > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>
                        {settlePromoDiscountHtDzd > 0
                          ? (isAr ? 'التخفيض + العرض (HT) :' : isEn ? 'Parts & Promo Discount (HT):' : 'Remise Pièces & Promo (HT) :')
                          : `Remise Pièces (${parsedDiscPct}%) :`}
                      </span>
                      <span>-{formatMoney(totals.discountHt, businessCurrency)}</span>
                    </div>
                  )}
                  {billingType === 'facture_dgi' && configuredTvaRate > 0 && (
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>TVA Réglementaire ({configuredTvaRate}%) :</span>
                      <span className="text-[var(--brand-text)] font-semibold">
                        {formatMoney(totals.tvaAmount, businessCurrency)}
                      </span>
                    </div>
                  )}
                  {applyTimbre && paymentMethod === 'especes' && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>Droit de Timbre Fiscal (Espèces) :</span>
                      <span className="font-semibold">{formatMoney(modalTimbre, businessCurrency)}</span>
                    </div>
                  )}
                  {modalRewardDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>{isAr ? 'خصم رصيد / نقاط الولاء :' : isEn ? 'Loyalty / Credit Deduction:' : 'Déduction Fidélité / Avoir :'}</span>
                      <span className="font-semibold">-{formatMoney(modalRewardDiscount, businessCurrency)}</span>
                    </div>
                  )}
                </div>
              </form>

              <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
                <div className="flex items-baseline justify-between gap-3 tabular-nums">
                  <span className="t-small font-semibold text-[var(--muted)]">Net à Payer Client :</span>
                  <span className="t-card font-semibold text-[var(--brand-text)]">
                    {formatMoney(modalNet, businessCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <AtriumButton type="button" variant="secondary" onClick={() => setIsPaymentModalOpen(false)}>
                    Annuler
                  </AtriumButton>
                  <AtriumButton
                    type="submit"
                    form="garage-payment-form"
                    variant="primary"
                    icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    Valider l'Encaissement & Imprimer
                  </AtriumButton>
                </div>
              </div>
            </div>
          );
        })()}
      </KineticModalShell>

      <KineticModalShell
        isOpen={isPrintModalOpen && Boolean(activePrintInvoice)}
        onClose={() => setIsPrintModalOpen(false)}
        isPrintModal={true}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/70"
        ariaLabel={retainedPrintInvoice?.invoiceNumber || 'Invoice Preview'}
      >
        {retainedPrintInvoice && (() => {
          const legalLines = formatLegalIdsSummaryLines(
            currentBusinessConfig?.fiscalProfile,
            garagePrintTemplate.visibleLegalIds,
            currentBusiness?.category || 'auto_garage',
            language as 'fr' | 'en' | 'ar'
          );
          return (
          <div className="printable-document print-format-a4 relative bg-white rounded-[var(--r-panel,28px)] w-full shadow-2xl border border-black/[0.14] text-black max-h-[92dvh] print:max-h-none flex flex-col overflow-hidden print:overflow-visible print:border-0 print:shadow-none">
            {garagePrintTemplate.watermarkText && (
              <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06] text-6xl font-bold uppercase tracking-widest -rotate-12">
                {garagePrintTemplate.watermarkText}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible p-8 print:p-0 space-y-6">
              <div
                className="flex items-start justify-between border-b-2 pb-4"
                style={{ borderColor: garagePrintTemplate.accentColor }}
              >
                <div>
                  <h2 className="t-dialog font-semibold text-black">{liveBusinessName}</h2>
                  <p className="t-cap text-black/55 mt-0.5">
                    {currentBranch?.name || (isAr ? 'ورشة الصيانة والميكانيك' : 'Atelier Mécanique, Carrosserie & Flottes B2B')}
                  </p>
                  <div className="t-cap text-black/55 tabular-nums mt-1 space-x-2">
                    {legalLines.length > 0 ? (
                      legalLines.map((item, idx) => (
                        <React.Fragment key={item.key}>
                          {idx > 0 && <span>·</span>}
                          <span>{item.label}: {item.value}</span>
                        </React.Fragment>
                      ))
                    ) : (
                      <>
                        <span>RC: {liveFiscalRc}</span>
                        <span>·</span>
                        <span>NIF: {liveFiscalNif}</span>
                        <span>·</span>
                        <span>NIS: {liveFiscalNis}</span>
                        <span>·</span>
                        <span>AI: {liveFiscalAi}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3 text-right">
                  <div>
                    <span
                      className="tabular-nums t-card font-semibold block"
                      style={{ color: garagePrintTemplate.accentColor }}
                    >
                      {retainedPrintInvoice.invoiceNumber}
                    </span>
                    <span className="t-cap text-black/55 block tabular-nums">
                      {new Date(retainedPrintInvoice.issuedAt).toLocaleDateString()}
                    </span>
                    <div className="w-32 mt-1">
                      <StandardBarcodeSvg value={retainedPrintInvoice.invoiceNumber} format="code128" height={24} className="w-full h-6" />
                    </div>
                  </div>
                  {garagePrintTemplate.showQr !== false && (
                    <div className="p-1 rounded border border-black/15 bg-white shrink-0">
                      <IsoQrSvg
                        value={buildVerificationUrl(`ATRIUM:INV:${retainedPrintInvoice.invoiceNumber}`)}
                        sizePx={64}
                        className="w-16 h-16"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 p-4 rounded-[var(--r-card,16px)] bg-neutral-50 t-cap tabular-nums">
                <div>
                  <span className="text-black/55 block">Client / Bénéficiaire :</span>
                  <span className="font-semibold text-black block t-label">{retainedPrintInvoice.clientName}</span>
                  <span className="text-black/55">{retainedPrintInvoice.clientPhone}</span>
                  {garagePrintTemplate.showClientFiscalIds !== false && retainedPrintInvoice.clientNif && (
                    <span className="text-black/55 block">NIF Client: {retainedPrintInvoice.clientNif}</span>
                  )}
                </div>
                <div>
                  <span className="text-black/55 block">Véhicule Pris en Charge :</span>
                  <span className="font-semibold text-black block t-label">{retainedPrintInvoice.vehiclePlate}</span>
                  <span className="text-black/55">{retainedPrintInvoice.vehicleModel}</span>
                  <span className="text-black/55 block">Réf OR: {retainedPrintInvoice.orderNumber}</span>
                </div>
              </div>
              <table className="w-full t-cap tabular-nums">
                <thead>
                  <tr className="border-b border-black/[0.16] text-black/55 text-left">
                    <th className="py-2">Désignation des Prestations & Pièces</th>
                    <th className="py-2 text-right">Montant HT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.10]">
                  <tr>
                    <td className="py-2">Main d'œuvre mécanique spécialisée & diagnostic</td>
                    <td className="py-2 text-right font-semibold">{formatMoney(retainedPrintInvoice.laborTotalHt, businessCurrency)}</td>
                  </tr>
                  <tr>
                    <td className="py-2">Pièces de rechange et lubrifiants certifiés conformes</td>
                    <td className="py-2 text-right font-semibold">{formatMoney(retainedPrintInvoice.partsTotalHt, businessCurrency)}</td>
                  </tr>
                  {retainedPrintInvoice.discountHt > 0 && (
                    <tr className="text-emerald-700">
                      <td className="py-2">Remise commerciale accordée</td>
                      <td className="py-2 text-right font-semibold">-{formatMoney(retainedPrintInvoice.discountHt, businessCurrency)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="border-t border-black/[0.14] pt-3 flex justify-end">
                <div className="w-64 space-y-2 t-cap tabular-nums">
                  <div className="flex justify-between text-black/55">
                    <span>Total HT :</span>
                    <span>{formatMoney(retainedPrintInvoice.subtotalHt, businessCurrency)}</span>
                  </div>
                  {retainedPrintInvoice.tvaAmount > 0 && (
                    <div className="flex justify-between text-black/55">
                      <span>TVA ({retainedPrintInvoice.tvaRate}%) :</span>
                      <span>{formatMoney(retainedPrintInvoice.tvaAmount, businessCurrency)}</span>
                    </div>
                  )}
                  {retainedPrintInvoice.tvaAmount === 0 && taxContext.isZeroTva && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                      {taxContext.legalNotice}
                    </div>
                  )}
                  {retainedPrintInvoice.timbreFiscal > 0 && (
                    <div className="flex justify-between text-amber-700 font-semibold">
                      <span>Timbre Fiscal (Espèces) :</span>
                      <span>{formatMoney(retainedPrintInvoice.timbreFiscal, businessCurrency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-black/[0.16] t-label font-semibold text-black">
                    <span>Net à Payer :</span>
                    <span style={{ color: garagePrintTemplate.accentColor }}>{formatMoney(retainedPrintInvoice.netToPayDzd, businessCurrency)}</span>
                  </div>
                </div>
              </div>
              <div className="p-3 bg-neutral-50 rounded-[var(--r-ctl,12px)] t-cap text-black/75 italic border border-black/[0.09]">
                Arrêté la présente facture à la somme de : {formatMoney(retainedPrintInvoice.netToPayDzd, businessCurrency)}.
                <div className="not-italic text-[11px] text-black/70 mt-1">
                  Garantie atelier : {(retainedPrintInvoice.warrantyDays ?? warrantyDays)} jours ou {(retainedPrintInvoice.warrantyKm ?? warrantyKm).toLocaleString()} km (pièces & main-d'œuvre).
                </div>
                {garagePrintTemplate.footerNote && (
                  <div className="not-italic text-[11px] text-black/60 mt-1">{garagePrintTemplate.footerNote}</div>
                )}
              </div>
              <div className="flex justify-start pt-2">
                <div className="text-center w-44 border border-black/[0.16] rounded-[var(--r-ctl,12px)] p-2 h-20 t-cap text-black/55">
                  {garagePrintTemplate.signatureRightLabel || "Cachet de l'Atelier"}
                </div>
              </div>
            </div>

            <div className="shrink-0 px-8 py-4 border-t border-black/[0.12] bg-white flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <AtriumButton
                  variant="secondary"
                  onClick={async () => {
                    const blob = await renderCardOrLabelPngBlob({
                      title: `${retainedPrintInvoice.invoiceNumber} · ${retainedPrintInvoice.clientName}`,
                      subtitle: `${retainedPrintInvoice.vehiclePlate} · ${retainedPrintInvoice.vehicleModel}`,
                      badgeText: formatMoney(retainedPrintInvoice.netToPayDzd, businessCurrency),
                      qrValue: buildVerificationUrl(`ATRIUM:INV:${retainedPrintInvoice.invoiceNumber}`),
                      barcodeValue: retainedPrintInvoice.invoiceNumber,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(blob, `${retainedPrintInvoice.invoiceNumber}.png`);
                  }}
                >
                  PNG
                </AtriumButton>
                <AtriumButton
                  variant="secondary"
                  onClick={() => {
                    const svg = exportCompositeCardSvgMarkup({
                      title: `${retainedPrintInvoice.invoiceNumber} · ${retainedPrintInvoice.clientName}`,
                      subtitle: `${retainedPrintInvoice.vehiclePlate} · ${retainedPrintInvoice.vehicleModel}`,
                      badgeText: formatMoney(retainedPrintInvoice.netToPayDzd, businessCurrency),
                      qrValue: buildVerificationUrl(`ATRIUM:INV:${retainedPrintInvoice.invoiceNumber}`),
                      barcodeValue: retainedPrintInvoice.invoiceNumber,
                      barcodeFormat: 'code128',
                    });
                    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml' }), `${retainedPrintInvoice.invoiceNumber}.svg`);
                  }}
                >
                  SVG
                </AtriumButton>
                <AtriumButton variant="secondary" onClick={() => setShareInvoiceTarget(retainedPrintInvoice)}>
                  Partager
                </AtriumButton>
              </div>
              <div className="flex items-center gap-2">
                <AtriumButton variant="secondary" onClick={() => setIsPrintModalOpen(false)}>
                  Fermer
                </AtriumButton>
                <AtriumButton
                  variant="primary"
                  icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => printActivePrintModal({ title: 'Facture Garage', format: 'a4' })}
                >
                  Imprimer Document
                </AtriumButton>
              </div>
            </div>
          </div>
          );
        })()}
      </KineticModalShell>

      <KineticModalShell
        isOpen={isTillModalOpen}
        onClose={() => setIsTillModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel="Point de Caisse Journalier (Z de Caisse)"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Wallet size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <span>Point de Caisse Journalier (Z de Caisse)</span>
            </h3>
            <button
              type="button"
              onClick={() => setIsTillModalOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 divide-y divide-[var(--atr-divider)] t-cap tabular-nums">
            <div className="py-3 flex justify-between items-center">
              <span className="text-[var(--atr-ink-2)]">Total Espèces en Caisse :</span>
              <span className="font-semibold t-small text-emerald-600">
                {formatMoney(
                  invoices.filter((i) => i.paymentMethod === 'especes').reduce((acc, i) => acc + i.netToPayDzd, 0),
                  businessCurrency
                )}
              </span>
            </div>
            <div className="py-3 flex justify-between items-center">
              <span className="text-[var(--atr-ink-2)]">Total Cartes CIB / Dahabia :</span>
              <span className="font-semibold t-small text-blue-600">
                {formatMoney(
                  invoices.filter((i) => i.paymentMethod === 'cib_dahabia').reduce((acc, i) => acc + i.netToPayDzd, 0),
                  businessCurrency
                )}
              </span>
            </div>
            <div className="py-3 flex justify-between items-center">
              <span className="text-[var(--atr-ink-2)]">Total Chèques & Virements :</span>
              <span className="font-semibold t-small text-[var(--ink)]">
                {formatMoney(
                  invoices
                    .filter((i) => i.paymentMethod === 'cheque' || i.paymentMethod === 'virement')
                    .reduce((acc, i) => acc + i.netToPayDzd, 0),
                  businessCurrency
                )}
              </span>
            </div>
          </div>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsTillModalOpen(false)}>
              {isAr ? 'إغلاق' : 'Fermer'}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={40}
              disabled={isReadOnlyAuditor}
              onClick={() => {
                if (isReadOnlyAuditor) return;
                const closure = closeCashRegisterZ();
                setIsTillModalOpen(false);
                setBillingPrintState({
                  format: '80mm',
                  page: {
                    id: closure.id,
                    title: `${isAr ? 'إغلاق الصندوق Z' : 'Clôture Z de Caisse'} — ${closure.zNumber}`,
                    subtitle: new Date(closure.closedAt).toLocaleString(),
                    badgeText: `${closure.invoiceCount} ${isAr ? 'فواتير' : 'tickets'}`,
                    qrValue: `ATRIUM:Z:${closure.zNumber}`,
                    verifyUrl: buildVerificationUrl(`ATRIUM:Z:${closure.zNumber}`),
                    barcodeValue: closure.zNumber,
                    barcodeFormat: 'code128',
                    sections: [
                      {
                        rows: [
                          { label: isAr ? 'نقداً (Espèces)' : 'Espèces', value: formatMoney(closure.cashTotalDzd, businessCurrency) },
                          { label: 'CIB / Edahabia', value: formatMoney(closure.cardTotalDzd, businessCurrency) },
                          { label: isAr ? 'تحويلات بنكية' : 'Virements', value: formatMoney(closure.transferTotalDzd, businessCurrency) },
                          { label: isAr ? 'شيكات' : 'Chèques', value: formatMoney(closure.checkTotalDzd, businessCurrency) },
                          { label: 'Timbre Fiscal (Art. 317)', value: formatMoney(closure.timbreFiscalTotalDzd, businessCurrency) },
                          { label: isAr ? 'الإجمالي الكلي' : 'Total Général Z', value: formatMoney(closure.grandTotalDzd, businessCurrency) },
                        ],
                      },
                    ],
                    footerNote: `${isAr ? 'أُغلق بواسطة:' : 'Clôturé par :'} ${closure.closedBy}`,
                  },
                });
              }}
            >
              {isAr ? 'إغلاق الصندوق (Z)' : 'Clôturer la Caisse (Z)'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(reopenTargetOrder)}
        onClose={() => setReopenTargetOrder(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={isAr ? 'إعادة فتح أمر الإصلاح بإشعار دائن' : 'Réouvrir OR via Avoir'}
      >
        {reopenTargetOrder && (
          <div
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h3 className="font-semibold t-label text-[var(--ink)] flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="truncate">{isAr ? `إشعار دائن وإعادة فتح ${reopenTargetOrder.orderNumber}` : `Réouvrir ${reopenTargetOrder.orderNumber} via Avoir`}</span>
              </h3>
              <button
                type="button"
                onClick={() => setReopenTargetOrder(null)}
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? 'سيؤدي هذا الإجراء إلى إصدار إشعار دائن إلزامي وإلغاء قفل الفوترة مع تسجيل السبب.'
                  : 'La réouverture d’un OR déjà facturé génère obligatoirement un Avoir (note de crédit) tracé avec motif.'}
              </p>
              <LabelInput
                field="reopenReason"
                label={isAr ? 'سبب إعادة الفتح (3 أحرف على الأقل) *' : 'Motif de réouverture (obligatoire, min. 3 car.) *'}
                placeholder="Ex: Complément diagnostic embrayage / erreur quantité"
                value={reopenReason}
                onChange={setReopenReason}
                width="100%"
                height={40}
                corner={12}
                required
              />
            </div>
            <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button type="button" tone="soft" size={40} onClick={() => setReopenTargetOrder(null)}>
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={40}
                onClick={() => {
                  const cleanReason = reopenReason.trim();
                  if (cleanReason.length < 3) {
                    showToast({
                      type: 'error',
                      title: isAr ? 'السبب مطلوب' : 'Motif requis',
                      message: isAr ? 'أدخل سبباً لا يقل عن 3 أحرف' : 'Saisissez un motif de réouverture d’au moins 3 caractères.',
                    });
                    return;
                  }
                  const creditDoc = reopenTargetOrder.unifiedDocumentId
                    ? createCreditNoteForDocument(reopenTargetOrder.unifiedDocumentId, cleanReason, undefined, true)
                    : null;
                  const creditNoteId = creditDoc?.id || `cn_gar_${Date.now()}`;
                  const creditNoteNumber =
                    creditDoc?.docNumber ||
                    creditDoc?.draftNumber ||
                    formatGarageSequentialCode('AV', invoices.map((i) => i.invoiceNumber));
                  try {
                    const updated = reopenInvoicedWorkOrder({
                      orderId: reopenTargetOrder.id,
                      creditNoteId,
                      creditNoteNumber,
                      reason: cleanReason,
                    });
                    if (inspectedOrder?.id === updated.id) setInspectedOrder(updated);
                    setReopenTargetOrder(null);
                  } catch (err: any) {
                    showToast({
                      type: 'error',
                      title: isAr ? 'تعذر إعادة الفتح' : 'Réouverture impossible',
                      message: err?.message || 'Erreur Avoir',
                    });
                  }
                }}
              >
                {isAr ? 'إصدار الإشعار وإعادة الفتح' : 'Émettre Avoir & Réouvrir OR'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <KineticModalShell
        isOpen={isFleetModalOpen}
        onClose={() => {
          if (!isSavingFleet) {
            setIsFleetModalOpen(false);
            setEditingFleet(null);
          }
        }}
        maxWidthClass="max-w-2xl"
      >
        <div className="flex flex-col max-h-[90dvh] bg-[var(--atr-pop)] text-[var(--ink)]">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-h3 font-bold">
              {editingFleet
                ? isAr ? 'تعديل حساب الأسطول B2B' : isEn ? 'Edit B2B Fleet Account' : 'Modifier le Compte Flotte B2B'
                : isAr ? 'حساب أسطول B2B جديد' : isEn ? 'New B2B Fleet Account' : 'Nouveau Compte Flotte B2B'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFleetModalOpen(false)}
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                field={isAr ? 'الاسم القانوني للشركة' : isEn ? 'Legal Company Name' : 'Raison Sociale'}
                value={fleetForm.companyName}
                onChange={(v) => setFleetForm((p) => ({ ...p, companyName: v }))}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field={isAr ? 'الاسم التجاري' : isEn ? 'Trade Name' : 'Nom Commercial'}
                value={fleetForm.tradeName}
                onChange={(v) => setFleetForm((p) => ({ ...p, tradeName: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'الشخص المسؤول' : isEn ? 'Contact Person' : 'Interlocuteur / Gestionnaire'}
                value={fleetForm.contactPerson}
                onChange={(v) => setFleetForm((p) => ({ ...p, contactPerson: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'رقم الهاتف' : isEn ? 'Phone' : 'Téléphone'}
                value={fleetForm.phone}
                onChange={(v) => setFleetForm((p) => ({ ...p, phone: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'البريد الإلكتروني' : isEn ? 'Email' : 'Email'}
                value={fleetForm.email}
                onChange={(v) => setFleetForm((p) => ({ ...p, email: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'عدد المركبات' : isEn ? 'Contracted Vehicles' : 'Véhicules sous Contrat'}
                type="number"
                value={fleetForm.activeVehicleCount}
                onChange={(v) => setFleetForm((p) => ({ ...p, activeVehicleCount: v }))}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field={isAr ? 'سقف الائتمان (دج)' : isEn ? 'Credit Limit (DZD)' : 'Plafond Crédit (DZD)'}
                type="number"
                value={fleetForm.creditLimitDzd}
                onChange={(v) => setFleetForm((p) => ({ ...p, creditLimitDzd: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'أجل الدفع (أيام)' : isEn ? 'Payment Terms (days)' : 'Délai Paiement (jours)'}
                type="number"
                value={fleetForm.paymentTermsDays}
                onChange={(v) => setFleetForm((p) => ({ ...p, paymentTermsDays: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'سعر الساعة التفاوضي (دج)' : isEn ? 'Hourly Rate (DZD)' : 'Taux Horaire Négocié (DZD)'}
                type="number"
                value={fleetForm.negotiatedHourlyRateDzd}
                onChange={(v) => setFleetForm((p) => ({ ...p, negotiatedHourlyRateDzd: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'خصم قطع الغيار (%)' : isEn ? 'Parts Discount (%)' : 'Remise Pièces (%)'}
                type="number"
                value={fleetForm.partsDiscountPercent}
                onChange={(v) => setFleetForm((p) => ({ ...p, partsDiscountPercent: v }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <div className="pt-2 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                field="NIF"
                value={fleetForm.nif}
                onChange={(v) => setFleetForm((p) => ({ ...p, nif: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="NIS"
                value={fleetForm.nis}
                onChange={(v) => setFleetForm((p) => ({ ...p, nis: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'السجل التجاري (RC)' : isEn ? 'RC Number' : 'N° Registre Commerce (RC)'}
                value={fleetForm.rcNumber}
                onChange={(v) => setFleetForm((p) => ({ ...p, rcNumber: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'مادة الضريبة (AI)' : isEn ? 'Tax Article (AI)' : 'Article d’Imposition (AI)'}
                value={fleetForm.articleImposition}
                onChange={(v) => setFleetForm((p) => ({ ...p, articleImposition: v }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <label className="flex items-center gap-2.5 pt-2 cursor-pointer select-none t-small font-medium text-[var(--ink)]">
              <input
                type="checkbox"
                checked={fleetForm.contractActive}
                onChange={(e) => setFleetForm((p) => ({ ...p, contractActive: e.target.checked }))}
                className="w-4 h-4 accent-[var(--pri)]"
              />
              <span>
                {isAr
                  ? 'العقد نشط (يسمح بالفوترة الآجلة B2B)'
                  : isEn
                  ? 'Contract active (enables B2B credit billing)'
                  : 'Contrat actif (autorise la facturation flotte B2B)'}
              </span>
            </label>
          </div>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              disabled={isSavingFleet}
              onClick={() => {
                setIsFleetModalOpen(false);
                setEditingFleet(null);
              }}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={40}
              disabled={isSavingFleet}
              onClick={handleSaveFleet}
            >
              {editingFleet
                ? isAr ? 'حفظ التعديلات' : isEn ? 'Save Changes' : 'Enregistrer'
                : isAr ? 'إضافة الأسطول' : isEn ? 'Create Fleet' : 'Créer la Flotte'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(deleteFleetTarget)}
        onClose={() => setDeleteFleetTarget(null)}
        maxWidthClass="max-w-md"
        role="alertdialog"
      >
        {deleteFleetTarget && (
          <div className="bg-[var(--atr-pop)] text-[var(--ink)] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 shrink-0">
                <AlertTriangle size={20} strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="space-y-1.5">
                <h3 className="t-h3 font-bold">
                  {isAr ? 'حذف حساب الأسطول' : isEn ? 'Delete Fleet Account' : 'Supprimer le Compte Flotte'}
                </h3>
                <p className="t-small text-[var(--muted)]">
                  {isAr
                    ? `هل تريد حذف "${deleteFleetTarget.companyName}"؟`
                    : isEn
                    ? `Are you sure you want to delete "${deleteFleetTarget.companyName}"?`
                    : `Confirmez-vous la suppression de « ${deleteFleetTarget.companyName} » ?`}
                </p>
                {deleteFleetTarget.currentOutstandingDzd > 0 && (
                  <p className="t-small font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-lg px-3 py-2">
                    {isAr
                      ? `تحذير: يوجد رصيد مستحق غير مدفوع بقيمة ${formatMoney(deleteFleetTarget.currentOutstandingDzd, businessCurrency)}.`
                      : isEn
                      ? `Warning: This account has an unpaid balance of ${formatMoney(deleteFleetTarget.currentOutstandingDzd, businessCurrency)}.`
                      : `Attention : un encours impayé de ${formatMoney(deleteFleetTarget.currentOutstandingDzd, businessCurrency)} est rattaché à ce compte.`}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" tone="soft" size={38} onClick={() => setDeleteFleetTarget(null)}>
                {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={38}
                onClick={() => {
                  const target = deleteFleetTarget;
                  deleteFleet(target.id);
                  setDeleteFleetTarget(null);
                  showToast({
                    type: 'info',
                    title: isAr ? 'تم حذف الأسطول' : isEn ? 'Fleet deleted' : 'Flotte supprimée',
                    message: target.companyName,
                  });
                }}
              >
                {isAr ? 'تأكيد الحذف' : isEn ? 'Delete' : 'Supprimer'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(billingPrintState)}
        onClose={() => setBillingPrintState(null)}
        language={language}
        format={billingPrintState?.format || 'a4'}
        title={billingPrintState?.page.title || 'Impression'}
        subtitle={billingPrintState?.page.subtitle}
        pages={billingPrintState ? [billingPrintState.page] : []}
        onExportCsv={billingPrintState?.onExportCsv}
      />

      <ShareArtifactModal
        isOpen={Boolean(shareInvoiceTarget)}
        onClose={() => setShareInvoiceTarget(null)}
        language={language}
        title={shareInvoiceTarget ? `${shareInvoiceTarget.invoiceNumber} · ${shareInvoiceTarget.clientName}` : ''}
        subtitle={shareInvoiceTarget ? `${shareInvoiceTarget.vehiclePlate} · ${formatMoney(shareInvoiceTarget.netToPayDzd, businessCurrency)}` : undefined}
        shareText={
          shareInvoiceTarget
            ? `Facture Atelier ${shareInvoiceTarget.invoiceNumber} (${shareInvoiceTarget.vehiclePlate}) — Net à payer: ${formatMoney(shareInvoiceTarget.netToPayDzd, businessCurrency)}`
            : ''
        }
        verifyUrl={shareInvoiceTarget ? buildVerificationUrl(`ATRIUM:INV:${shareInvoiceTarget.invoiceNumber}`) : undefined}
        qrValue={shareInvoiceTarget ? buildVerificationUrl(`ATRIUM:INV:${shareInvoiceTarget.invoiceNumber}`) : undefined}
        recipientPhone={shareInvoiceTarget?.clientPhone}
        filenameBase={shareInvoiceTarget ? `facture-${shareInvoiceTarget.invoiceNumber}` : 'facture-atelier'}
      />
    </div>
  );
};
