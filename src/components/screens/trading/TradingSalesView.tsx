import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  FileText,
  Plus,
  Printer,
  Edit,
  Trash2,
  Truck,
  Download,
  ArrowRight,
  X,
  CheckCircle,
  Layers,
  Mail,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { SendEmailSidePanel } from '../../common/messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../../common/messaging/ClickToWhatsAppButton';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentCommercialDocsFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentProductsFromState,
  selectCurrentTradingDeliveryRoundsFromState,
  selectCurrentB2bClientsFromState,
  selectCurrentStaffFromState,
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
import { runUndoBatch } from '../../../services/undoEngine';
import {
  CommercialDocument,
  CommercialDocType,
  UnifiedDocument,
  TradingDeliveryRound,
  TradingDeliveryStop,
} from '../../../types';
import { formatMoney, localizeStatus } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { computeRemainingConvertibleItems, reconcileDeliveryRoundStops } from '../../../utils/tradingDepth';
import { resolveBatchSelection, formatBatchSelectionWarning } from '../../../utils/step5Actions';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { CommercialDocComposerModal } from './CommercialDocComposerModal';
import { CommercialDocPrintModal } from './CommercialDocPrintModal';
import { UnifiedInvoiceComposerModal, type UnifiedInvoiceComposerPrefill } from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { UnifiedInvoicePrintModal } from '../../common/invoicing/UnifiedInvoicePrintModal';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { AtriumButton } from '../../ui/AtriumButton';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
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
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  InspectorWideButton,
  KineticRowFanAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { useBusinessCurrency, useCanAccessScreen } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { TradingFinanceView } from './TradingFinanceView';

const STATUS_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const STATUS_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
const STATUS_PILL_INFO =
  'bg-[var(--info-bg)] text-[var(--info-fg)]';

type TabKey = 'all' | 'devis' | 'commande' | 'bl' | 'facture' | 'avoir';
type StatusFilterKey = 'all' | 'Draft' | 'open' | 'Paid';
type DrawerTab = 'overview' | 'items' | 'reglement';

export interface TradingSalesViewProps {
  initialTab?: 'caisse' | 'documents' | 'rounds' | 'receivables';
}

export const TradingSalesView: React.FC<TradingSalesViewProps> = ({ initialTab }) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const canViewReceivables = useCanAccessScreen('trading_finance');
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    account,
    currentUser,
    currentBusiness,
    commercialDocs,
    unifiedDocuments,
    tradingDeliveryRounds,
    b2bClients,
    members,
    products,
    staffList,
    currentBranch,
    branches,
    activeTradingRole,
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
      commercialDocs: selectCurrentCommercialDocsFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      tradingDeliveryRounds: selectCurrentTradingDeliveryRoundsFromState(s),
      b2bClients: selectCurrentB2bClientsFromState(s),
      members: selectCurrentMembersFromState(s),
      products: selectCurrentProductsFromState(s),
      staffList: selectCurrentStaffFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      activeTradingRole: s.activeTradingRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );
  const {
    deleteCommercialDoc,
    convertCommercialDoc,
    convertCommercialDocPartial,
    createTradingDeliveryRound,
    updateTradingDeliveryRound,
    completeTradingDeliveryRound,
    retryCloudSync,
    issueUnifiedDocument,
    createCreditNoteForDocument,
    allocateDocumentNumber,
    setScreen,
  } = useAtriumActions();

  const boutiqueStrings = useMemo(() => getBoutiqueStrings(language, businessCurrency), [language, businessCurrency]);
  const tradingCapabilities = useMemo(
    () => resolveCategoryCapabilities('trading_commercial', activeTradingRole || currentUser?.role, currentBusinessConfig),
    [activeTradingRole, currentUser?.role, currentBusinessConfig]
  );
  const driverRoundsEnabled = tradingCapabilities.isModuleEnabled('driver_rounds');
  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('trading_commercial', {
        currentUser,
        accountId: account?.id,
        businessId: currentBusiness?.id,
        branchId: currentBranch?.id,
        activeTradingRole,
        businessConfig: currentBusinessConfig,
      }),
    [
      currentUser,
      account?.id,
      currentBusiness?.id,
      currentBranch?.id,
      activeTradingRole,
      currentBusinessConfig,
    ]
  );

  const [salesMode, setSalesMode] = useState<'caisse' | 'documents' | 'rounds' | 'receivables'>(
    () => {
      if (initialTab === 'receivables' && canViewReceivables) return 'receivables';
      if (initialTab === 'rounds' && driverRoundsEnabled) return 'rounds';
      if (initialTab === 'documents') return 'documents';
      if (initialTab === 'caisse' && perms.canUseCaisse) return 'caisse';
      return perms.canUseCaisse ? 'caisse' : 'documents';
    }
  );
  useEffect(() => {
    if (initialTab === 'receivables' && canViewReceivables) {
      setSalesMode('receivables');
    } else if (initialTab === 'caisse' && perms.canUseCaisse) {
      setSalesMode('caisse');
    } else if (initialTab === 'rounds') {
      setSalesMode(driverRoundsEnabled ? 'rounds' : 'documents');
    } else if (initialTab === 'documents') {
      setSalesMode('documents');
    }
  }, [initialTab, canViewReceivables, perms.canUseCaisse, driverRoundsEnabled]);
  useGuideEnsureTab(['trading_sales', 'registrations'], ['caisse', 'documents', 'rounds', 'receivables'], setSalesMode);
  const salesTabOptions = useMemo(() => {
    const opts: Array<{
      value: 'caisse' | 'documents' | 'rounds' | 'receivables';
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
      value: 'documents',
      label: isAr ? 'المستندات التجارية' : isEn ? 'Commercial Documents' : 'Documents Commerciaux',
      count: commercialDocs.length,
    });
    if (driverRoundsEnabled) {
      opts.push({
        value: 'rounds',
        label: isAr ? 'جولات التوصيل والتحصيل' : isEn ? 'Delivery Rounds & Cash' : 'Tournées & Encaissements',
        icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: tradingDeliveryRounds.length,
      });
    }
    if (canViewReceivables) {
      opts.push({
        value: 'receivables',
        label: isAr ? 'الذمم والمحاسبة SCF' : isEn ? 'Receivables & SCF' : 'Créances & SCF',
        icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    return opts;
  }, [perms.canUseCaisse, canViewReceivables, driverRoundsEnabled, boutiqueStrings.tabCaisse, isAr, isEn, commercialDocs.length, tradingDeliveryRounds.length]);

  useEffect(() => {
    if (!salesTabOptions.some((o) => o.value === salesMode)) {
      setSalesMode(salesTabOptions[0]?.value || 'documents');
    }
  }, [salesTabOptions, salesMode]);

  const tradingCatalogItems: BoutiqueCatalogItem[] = useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        kind: 'product',
        name: p.name,
        sku: p.sku || p.id.slice(-6).toUpperCase(),
        barcode: p.barcode,
        pluCode: p.pluCode,
        category: p.category || 'Négoce',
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
      })),
    [products, perms.canManageCatalogue]
  );

  const tradingCustomerOptions: BoutiqueCustomerOption[] = useMemo(() => {
    const out: BoutiqueCustomerOption[] = [];
    const seen = new Set<string>();
    b2bClients.forEach((c) => {
      if (seen.has(c.id)) return;
      seen.add(c.id);
      out.push({
        id: c.id,
        name: c.companyName,
        subtitle: [c.contactName, c.phone, c.nif ? `NIF ${c.nif}` : ''].filter(Boolean).join(' · '),
        mono: (c.companyName || 'B').charAt(0).toUpperCase(),
        tone: getToneForKey(c.id),
        phone: c.phone,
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
  }, [b2bClients, members]);

  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedDocIds, setPinnedDocIds] = useState<Set<string>>(() => new Set<string>());
  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [clientFilter, setClientFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const salesTabTransition = useTabTransition(salesMode, { kind: 'bead' });
  const docTabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerType, setComposerType] = useState<CommercialDocType>('devis');
  const [editingDoc, setEditingDoc] = useState<CommercialDocument | null>(null);
  const [prefillLinkedDoc, setPrefillLinkedDoc] = useState<CommercialDocument | null>(null);
  const [printDoc, setPrintDoc] = useState<CommercialDocument | null>(null);
  const [unifiedComposerOpen, setUnifiedComposerOpen] = useState(false);
  const [unifiedEditingDraft, setUnifiedEditingDraft] = useState<UnifiedDocument | null>(null);
  const [unifiedPrefill, setUnifiedPrefill] = useState<UnifiedInvoiceComposerPrefill | null>(null);
  const [printUnifiedDoc, setPrintUnifiedDoc] = useState<UnifiedDocument | null>(null);
  const [emailCommercialDoc, setEmailCommercialDoc] = useState<CommercialDocument | null>(null);

  // Partial conversion modal
  const [partialSourceDoc, setPartialSourceDoc] = useState<CommercialDocument | null>(null);
  const [partialTargetType, setPartialTargetType] = useState<CommercialDocType>('bl');
  const [partialQuantities, setPartialQuantities] = useState<Record<string, number>>({});

  // Delivery rounds modals
  const [newRoundOpen, setNewRoundOpen] = useState(false);
  const [roundRepId, setRoundRepId] = useState('');
  const [roundDate, setRoundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roundVehicle, setRoundVehicle] = useState('Fourgon Logistique 01');
  const [roundNotes, setRoundNotes] = useState('');
  const [roundDraftStops, setRoundDraftStops] = useState<TradingDeliveryStop[]>([]);
  const [reconcilingRound, setReconcilingRound] = useState<TradingDeliveryRound | null>(null);
  const [reconcileStops, setReconcileStops] = useState<TradingDeliveryStop[]>([]);
  const [roundCommissionPercent, setRoundCommissionPercent] = useState('1.5');

  const [inspectingDoc, setInspectingDoc] = useState<CommercialDocument | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const metrics = useMemo(() => {
    const invoices = commercialDocs.filter((d) => d.type === 'facture');
    const totalInvoicedHt = invoices.reduce((sum, d) => sum + (d.totalHtFinal || 0), 0);
    const unpaidInvoices = invoices.filter((d) => d.status !== 'Paid');
    const totalUnpaidAmount = unpaidInvoices.reduce((sum, d) => sum + (d.netToPay || 0), 0);
    const blDocs = commercialDocs.filter((d) => d.type === 'bl');
    const unbilledBls = blDocs.filter((d) => d.status === 'Delivered');
    const unbilledBlAmount = unbilledBls.reduce((sum, d) => sum + (d.netToPay || 0), 0);
    const recoveryRate =
      invoices.length > 0 ? ((invoices.length - unpaidInvoices.length) / invoices.length) * 100 : 100;

    const branchCounts = new Map<string, number>();
    commercialDocs.forEach((doc) => {
      const bName = resolveRecordBranch(doc, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
    });

    return {
      totalInvoicedHt,
      invoicesCount: invoices.length,
      unpaidInvoicesCount: unpaidInvoices.length,
      totalUnpaidAmount,
      unbilledBlCount: unbilledBls.length,
      unbilledBlAmount,
      recoveryRate,
      branchCounts,
    };
  }, [commercialDocs, branchesById, currentBranch, language]);

  const tabCounts = useMemo(
    () => ({
      all: commercialDocs.length,
      devis: commercialDocs.filter((d) => d.type === 'devis').length,
      commande: commercialDocs.filter((d) => d.type === 'commande').length,
      bl: commercialDocs.filter((d) => d.type === 'bl').length,
      facture: commercialDocs.filter((d) => d.type === 'facture').length,
      avoir: commercialDocs.filter((d) => d.type === 'avoir').length,
    }),
    [commercialDocs]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return commercialDocs.filter((doc) => {
      if (docTabTransition.settledTab !== 'all' && doc.type !== docTabTransition.settledTab) return false;
      if (statusFilter === 'Draft' && doc.status !== 'Draft') return false;
      if (statusFilter === 'open' && !['Validated', 'Partial', 'Delivered'].includes(doc.status)) return false;
      if (statusFilter === 'Paid' && doc.status !== 'Paid') return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(doc, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (paymentFilter !== 'all' && (doc.paymentMethod || '') !== paymentFilter) return false;
      if (clientFilter !== 'All' && doc.clientName !== clientFilter) return false;
      if (q) {
        const bName = resolveRecordBranch(doc, branchesById, currentBranch, language).name.toLowerCase();
        const matchesNum = doc.docNumber.toLowerCase().includes(q);
        const matchesClient = doc.clientName.toLowerCase().includes(q);
        const matchesNif = (doc.clientNif || '').toLowerCase().includes(q);
        if (!matchesNum && !matchesClient && !matchesNif && !bName.includes(q)) return false;
      }
      return true;
    });
  }, [commercialDocs, docTabTransition.settledTab, statusFilter, branchFilter, paymentFilter, clientFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedDocs = useMemo(() => {
    return [...filteredDocs].sort((a, b) => {
      const ap = pinnedDocIds.has(a.id);
      const bp = pinnedDocIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      let cmp = 0;
      if (sortBy === 'docNumber') cmp = a.docNumber.localeCompare(b.docNumber);
      else if (sortBy === 'client') cmp = a.clientName.localeCompare(b.clientName);
      else if (sortBy === 'ht') cmp = (a.totalHtFinal || 0) - (b.totalHtFinal || 0);
      else if (sortBy === 'netToPay') cmp = (a.netToPay || 0) - (b.netToPay || 0);
      else if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else {
        cmp = (a.date || '').localeCompare(b.date || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredDocs, pinnedDocIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const handleCreateNew = useCallback((type: CommercialDocType) => {
    setEditingDoc(null);
    setPrefillLinkedDoc(null);
    setComposerType(type);
    setComposerOpen(true);
  }, []);

  const handleOpenAvoirFromInvoice = useCallback((invoiceDoc: CommercialDocument) => {
    setEditingDoc(null);
    setPrefillLinkedDoc(invoiceDoc);
    setComposerType('avoir');
    setComposerOpen(true);
  }, []);

  const handleEdit = useCallback((doc: CommercialDocument) => {
    setEditingDoc(doc);
    setPrefillLinkedDoc(null);
    setComposerType(doc.type);
    setComposerOpen(true);
  }, []);

  const handleOpenPartialConvert = useCallback((doc: CommercialDocument) => {
    const defaultTarget: CommercialDocType =
      doc.type === 'bl' ? 'facture' : 'bl';
    const lines = computeRemainingConvertibleItems({
      sourceDoc: doc,
      targetType: defaultTarget,
    });
    const initQty: Record<string, number> = {};
    lines.forEach((l) => {
      initQty[l.item.id] = l.remainingQty;
    });
    setPartialSourceDoc(doc);
    setPartialTargetType(defaultTarget);
    setPartialQuantities(initQty);
  }, []);

  const handleSubmitPartialConvert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialSourceDoc) return;
    const created = convertCommercialDocPartial(partialSourceDoc.id, partialTargetType, partialQuantities);
    if (created) {
      setPartialSourceDoc(null);
    }
  };

  const handleOpenNewRound = useCallback(() => {
    const activeRep = staffList.find((s) => !s.status || s.status === 'active') || staffList[0];
    setRoundRepId(activeRep?.id || '');
    setRoundDate(new Date().toISOString().slice(0, 10));
    setRoundVehicle('Fourgon Logistique 01');
    setRoundNotes('');
    const firstClient = b2bClients[0];
    setRoundDraftStops(
      firstClient
        ? [
            {
              id: `stop_${Date.now()}_1`,
              clientId: firstClient.id,
              clientName: firstClient.companyName,
              expectedAmountDzd: 0,
              collectedAmountDzd: 0,
              status: 'pending',
            },
          ]
        : []
    );
    setNewRoundOpen(true);
  }, [staffList, b2bClients]);

  const handleCreateRound = (e: React.FormEvent) => {
    e.preventDefault();
    if (perms.isReadOnlyAuditor) return;
    const rep = staffList.find((s) => s.id === roundRepId) || staffList[0];
    const num = allocateDocumentNumber('delivery_round', roundDate, 'TRN').formattedNumber;
    createTradingDeliveryRound({
      roundNumber: num,
      repStaffId: rep?.id,
      repName: rep ? (rep.fullName || 'Chauffeur / Rep') : 'Équipe Livraison',
      roundDate,
      vehicleLabel: roundVehicle.trim() || undefined,
      status: 'in_progress',
      stops: roundDraftStops.filter((s) => s.clientId || s.clientName),
      notes: roundNotes.trim() || undefined,
    });
    setNewRoundOpen(false);
  };

  const handleOpenReconcileRound = useCallback((round: TradingDeliveryRound) => {
    setReconcilingRound(round);
    setReconcileStops((round.stops || []).map((s) => ({ ...s })));
    setRoundCommissionPercent('1.5');
  }, []);

  const handleConvert = useCallback(
    (doc: CommercialDocument) => {
      if (doc.type === 'devis') convertCommercialDoc(doc.id, 'bl');
      else if (doc.type === 'bl') convertCommercialDoc(doc.id, 'facture');
    },
    [convertCommercialDoc]
  );

  const handleExportCsv = useCallback(() => {
    const headers = [
      t('trading_sales_col_doc_num', 'N° Document'),
      'Type',
      'Date',
      'Client',
      'NIF',
      isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      'Total HT',
      'Net TTC',
      'Statut',
    ];
    const rows = sortedDocs.map((doc) => [
      doc.docNumber,
      doc.type.toUpperCase(),
      doc.date,
      doc.clientName,
      doc.clientNif || '',
      resolveRecordBranch(doc, branchesById, currentBranch, language).name,
      doc.totalHtFinal || doc.totalHtRaw || 0,
      doc.netToPay || 0,
      doc.status,
    ]);
    downloadCsvSafe(`atrium-trading-sales-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }, [sortedDocs, t, isAr, isEn, branchesById, currentBranch, language]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOptions = [
      { value: 'All', label: isAr ? 'جميع الفروع' : isEn ? 'All Branches' : 'Toutes les branches', count: commercialDocs.length },
      ...Array.from(metrics.branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];
    const paymentCounts = new Map<string, number>();
    const clientCounts = new Map<string, number>();
    commercialDocs.forEach((d) => {
      if (d.paymentMethod) paymentCounts.set(d.paymentMethod, (paymentCounts.get(d.paymentMethod) || 0) + 1);
      if (d.clientName) clientCounts.set(d.clientName, (clientCounts.get(d.clientName) || 0) + 1);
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
      {
        id: 'payment',
        label: isAr ? 'طريقة الدفع' : isEn ? 'Payment Method' : 'Mode de règlement',
        value: paymentFilter,
        onChange: setPaymentFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: commercialDocs.length },
          ...Array.from(paymentCounts.entries()).map(([m, c]) => ({ value: m, label: m, count: c })),
        ],
      },
    ];
    if (clientCounts.size > 0) {
      sections.push({
        id: 'client',
        label: isAr ? 'العميل' : isEn ? 'Client' : 'Client',
        value: clientFilter,
        onChange: setClientFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع العملاء' : isEn ? 'All Clients' : 'Tous les clients', count: commercialDocs.length },
          ...Array.from(clientCounts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
        ],
      });
    }
    return sections;
  }, [branchFilter, paymentFilter, clientFilter, metrics.branchCounts, commercialDocs, isAr, isEn]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (paymentFilter !== 'all') {
      chips.push({
        key: 'payment',
        label: `${isAr ? 'الدفع' : isEn ? 'Payment' : 'Règlement'}: ${paymentFilter}`,
        onRemove: () => setPaymentFilter('all'),
      });
    }
    if (clientFilter !== 'All') {
      chips.push({
        key: 'client',
        label: `${isAr ? 'العميل' : isEn ? 'Client' : 'Client'}: ${clientFilter}`,
        onRemove: () => setClientFilter('All'),
      });
    }
    if (activeTab !== 'all') {
      chips.push({
        key: 'type',
        label: `Type: ${activeTab.toUpperCase()}`,
        onRemove: () => setActiveTab('all'),
      });
    }
    return chips;
  }, [branchFilter, paymentFilter, clientFilter, activeTab, isAr, isEn]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) + (paymentFilter !== 'all' ? 1 : 0) + (clientFilter !== 'All' ? 1 : 0);

  const columns: ColumnDefinition<CommercialDocument>[] = useMemo(
    () => [
      {
        key: 'docNumber',
        header: t('trading_sales_col_doc_num', 'N° Document'),
        width: '185px',
        sortable: true,
        renderCell: (doc) => {
          const typeBadge =
            doc.type === 'facture'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400'
              : doc.type === 'bl'
              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400'
              : doc.type === 'devis'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400'
              : doc.type === 'commande'
              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400'
              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-400';
          return (
            <div className="flex items-center gap-2">
              <span className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold tabular-nums ${typeBadge}`}>
                {doc.type.slice(0, 3)}
              </span>
              <span className="tabular-nums font-semibold t-small text-[var(--ink)]">{doc.docNumber}</span>
            </div>
          );
        },
      },
      {
        key: 'date',
        header: t('trading_sales_col_date_due', 'Date & Échéance'),
        width: '130px',
        sortable: true,
        renderCell: (doc) => (
          <div className="t-cap tabular-nums">
            <div className="text-[var(--ink)]">{doc.date}</div>
            {doc.dueDate && (
              <div className="t-cap text-[var(--muted)]">Éch: {doc.dueDate}</div>
            )}
          </div>
        ),
      },
      {
        key: 'client',
        header: t('trading_sales_col_client', 'Client Destinataire'),
        minWidth: '200px',
        sortable: true,
        renderCell: (doc) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block">{doc.clientName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              NIF: {doc.clientNif || 'Non renseigné'}
            </span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '140px',
        sortable: true,
        renderCell: (doc) => {
          const b = resolveRecordBranch(doc, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-small font-medium text-[var(--atr-ink-2)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              <span className="truncate">{b.name}</span>
            </span>
          );
        },
      },
      {
        key: 'ht',
        header: t('trading_sales_col_total_ht', 'Total H.T.'),
        width: '130px',
        sortable: true,
        renderCell: (doc) => (
          <span className="t-small tabular-nums font-semibold text-[var(--atr-ink-2)]">
            {formatMoney(doc.totalHtFinal || doc.totalHtRaw || 0, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'netToPay',
        header: t('trading_sales_col_net_to_pay', 'Net à Payer (TTC)'),
        width: '140px',
        sortable: true,
        renderCell: (doc) => (
          <span className="t-small tabular-nums font-semibold text-[var(--ink)]">
            {formatMoney(doc.netToPay, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('trading_sales_col_status', 'Statut'),
        width: '115px',
        renderCell: (doc) => {
          const isPaid = doc.status === 'Paid';
          const isDelivered = doc.status === 'Delivered';
          const isPartial = doc.status === 'Partial';
          const isValidated = doc.status === 'Validated';
          return (
            <span
              className={`inline-flex items-center px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${
                isPaid
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : isDelivered
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                  : isPartial
                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                  : isValidated
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
              }`}
            >
              {localizeStatus(doc.status, language)}
            </span>
          );
        },
      },
      {
        key: 'actions',
        header: '',
        width: '220px',
        renderCell: (doc) => {
          const hasConvertibleRemainder =
            (doc.type === 'devis' || doc.type === 'commande' || doc.type === 'bl') &&
            doc.status !== 'Canceled' &&
            computeRemainingConvertibleItems({
              sourceDoc: doc,
              targetType: doc.type === 'bl' ? 'facture' : 'bl',
            }).some((r) => r.remainingQty > 0);
          return (
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPrintDoc(doc);
                }}
                aria-label={t('action_print', 'Imprimer')}
                title={t('action_print', 'Imprimer')}
                data-sq="ctl-sm"
                data-sq-border="none"
                className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
              >
                <Printer size={16} strokeWidth={2} aria-hidden="true" />
              </button>
              {!perms.isReadOnlyAuditor && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEdit(doc);
                    }}
                    aria-label={t('action_edit', 'Modifier')}
                    title={t('action_edit', 'Modifier')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                  >
                    <Edit size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  {hasConvertibleRemainder && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPartialConvert(doc);
                      }}
                      title={isAr ? 'تحويل جزئي' : isEn ? 'Partial Convert' : 'Conversion Partielle'}
                      data-sq="check"
                      data-sq-border="none"
                      className="px-2 py-1 t-small font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {doc.type === 'bl' ? (isAr ? 'فوترة ←' : 'Facturer →') : 'BL / BC →'}
                    </button>
                  )}
                  {doc.type === 'facture' && doc.status !== 'Canceled' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenAvoirFromInvoice(doc);
                      }}
                      title={isAr ? 'إنشاء إشعار دائن' : isEn ? 'Issue Credit Note' : 'Créer Avoir'}
                      data-sq="check"
                      data-sq-border="none"
                      className="px-2 py-1 t-small font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 transition-colors cursor-pointer"
                    >
                      Avoir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCommercialDoc(doc.id);
                      if (inspectingDoc?.id === doc.id) setInspectingDoc(null);
                    }}
                    aria-label={t('action_delete', 'Supprimer')}
                    title={t('action_delete', 'Supprimer')}
                    data-sq="ctl-sm"
                    data-sq-border="none"
                    className="p-2 text-[var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [t, isAr, isEn, branchesById, currentBranch, language, handleEdit, handleOpenPartialConvert, handleOpenAvoirFromInvoice, deleteCommercialDoc, inspectingDoc?.id, perms.isReadOnlyAuditor]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: commercialDocs.length > 0,
  });

  if (showSkeleton && (commercialDocs.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '150px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '2.5*', minWidth: '180px' },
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
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScreenHeaderBar
        icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('trading_sales_title', 'Ventes')}
        primaryAction={
          perms.isReadOnlyAuditor || salesMode === 'caisse' || salesMode === 'receivables'
            ? undefined
            : salesMode === 'rounds'
            ? {
                label: isAr ? 'جولة توصيل جديدة' : isEn ? 'New Delivery Round' : 'Nouvelle Tournée',
                icon: <Truck size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: handleOpenNewRound,
                dataAction: 'trading-round',
              }
            : {
                label: t('trading_sales_new_invoice', 'Nouvelle Facture'),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleCreateNew('facture'),
                dataAction: 'trading-sale',
              }
        }
        secondaryActions={
          perms.isReadOnlyAuditor || salesMode === 'receivables' ? undefined : (
            <div className="flex flex-wrap items-center gap-2">
              {isPhase2_5Enabled() && (
                <AtriumButton
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setUnifiedEditingDraft(null);
                    setUnifiedPrefill({ docType: 'facture', sourceVertical: 'trading_commercial' });
                    setUnifiedComposerOpen(true);
                  }}
                  icon={<FileText size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  <span>{isAr ? 'فاتورة موحدة' : isEn ? 'Unified Document' : 'Pièce Unifiée'}</span>
                </AtriumButton>
              )}
              <AtriumButton
                variant="secondary"
                size="md"
                onClick={() => handleCreateNew('devis')}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              >
                <span>{t('trading_sales_new_devis', 'Nouveau Devis')}</span>
              </AtriumButton>
              <AtriumButton
                variant="secondary"
                size="md"
                onClick={() => handleCreateNew('bl')}
                icon={<Truck size={16} strokeWidth={2} aria-hidden="true" />}
              >
                <span>{t('trading_sales_new_bl', 'Nouveau BL')}</span>
              </AtriumButton>
            </div>
          )
        }
      />

      <BeadTabs
        value={salesMode}
        onValueChange={(val) => setSalesMode(val as 'caisse' | 'documents' | 'rounds' | 'receivables')}
        onTransitionSettle={salesTabTransition.notifySettled}
        aria-label={isAr ? 'أقسام المبيعات' : isEn ? 'Sales Sections' : 'Sections Ventes'}
        options={salesTabOptions}
      />

      <TabTransitionPanel
        isSwitching={salesTabTransition.isSwitching}
        revealKey={salesTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              salesMode === 'caisse'
                ? 'kiosk'
                : salesMode === 'rounds'
                ? 'collection_table'
                : 'finance_ledger'
            }
          />
        }
      >
      {canViewReceivables && salesTabTransition.settledTab === 'receivables' ? (
        <TradingFinanceView embedded />
      ) : salesTabTransition.settledTab === 'caisse' && perms.canUseCaisse ? (
        <BoutiqueCaissePanel
          category="trading_commercial"
          catalogItems={tradingCatalogItems}
          perms={perms}
          isActiveTab={salesTabTransition.settledTab === 'caisse'}
          customerOptionsOverride={tradingCustomerOptions}
          onAddCatalogItem={
            perms.canManageCatalogue ? () => setScreen('trading_catalog') : undefined
          }
          onInspectItem={
            perms.canViewCatalogue ? () => setScreen('trading_catalog') : undefined
          }
        />
      ) : driverRoundsEnabled && salesTabTransition.settledTab === 'rounds' ? (
        <ScreenPod>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="t-pod font-semibold text-[var(--ink)]">
              {isAr ? 'جولات التوزيع الميداني ومطابقة التحصيل' : isEn ? 'Field Delivery Rounds & Collection Reconciliation' : 'Tournées de Livraison & Rapprochement Cash'}
            </h3>
            {!perms.isReadOnlyAuditor && (
              <AtriumButton variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleOpenNewRound}>
                {isAr ? 'إنشاء جولة' : isEn ? 'New Round' : 'Créer une Tournée'}
              </AtriumButton>
            )}
          </div>
          {tradingDeliveryRounds.length === 0 ? (
            <div className="min-h-[330px] flex flex-col">
              <CollectionEmptyState
                icon={<Truck size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={
                  isAr
                    ? 'لا توجد جولات توصيل مسجلة'
                    : isEn
                    ? 'No delivery rounds scheduled'
                    : 'Aucune tournée enregistrée'
                }
                description={
                  isAr
                    ? 'أنشئ جولة توزيع ميداني لمتابعة محطات الزبائن والمبالغ المحصلة.'
                    : isEn
                    ? 'Schedule a field delivery round to track client stops, expected totals, and collected cash.'
                    : 'Planifiez une tournée terrain pour suivre les arrêts clients et les encaissements.'
                }
                totalCount={tradingDeliveryRounds.length}
                primaryActionLabel={
                  !perms.isReadOnlyAuditor
                    ? isAr
                      ? 'بدء أول جولة'
                      : isEn
                      ? 'Create First Round'
                      : 'Créer la Première Tournée'
                    : undefined
                }
                onPrimaryAction={!perms.isReadOnlyAuditor ? handleOpenNewRound : undefined}
                siteName={currentBranch?.name}
                isError={Boolean(isSyncTimeout || (networkMode === 'offline' && tradingDeliveryRounds.length === 0))}
                lastSyncedAt={lastSyncedAt}
                onRetry={retryCloudSync}
                locale={isAr ? 'ar' : isEn ? 'en' : 'fr'}
              />
            </div>
          ) : (
            <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
              <table className="w-full text-left rtl:text-right t-cap">
                <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                  <tr>
                    <th className="py-2.5 px-3">N° Tournée</th>
                    <th className="py-2.5 px-3">Chauffeur / Rep</th>
                    <th className="py-2.5 px-3">Date & Véhicule</th>
                    <th className="py-2.5 px-3 text-right">Arrêts</th>
                    <th className="py-2.5 px-3 text-right">Attendu</th>
                    <th className="py-2.5 px-3 text-right">Encaissé</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                  {tradingDeliveryRounds.map((round) => {
                    const stats = reconcileDeliveryRoundStops(round.stops || []);
                    return (
                      <tr key={round.id} className="hover:bg-[var(--hover)]">
                        <td className="py-2.5 px-3 font-semibold text-[var(--ink)]">{round.roundNumber}</td>
                        <td className="py-2.5 px-3">{round.repName}</td>
                        <td className="py-2.5 px-3 text-[var(--atr-ink-2)]">
                          {round.roundDate}{round.vehicleLabel ? ` · ${round.vehicleLabel}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {stats.deliveredCount}/{stats.totalStops}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatMoney(stats.totalExpectedDzd, businessCurrency)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatMoney(stats.totalCollectedDzd, businessCurrency)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-[var(--r-check,6px)] t-small font-semibold ${
                              round.status === 'completed'
                                ? STATUS_PILL_OK
                                : round.status === 'in_progress'
                                ? STATUS_PILL_INFO
                                : STATUS_PILL_WARN
                            }`}
                          >
                            {round.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <AtriumButton
                            variant="secondary"
                            size="xs"
                            onClick={() => handleOpenReconcileRound(round)}
                          >
                            {round.status === 'completed' || perms.isReadOnlyAuditor ? 'Détails' : 'Rapprocher & Clôturer'}
                          </AtriumButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ScreenPod>
      ) : (
        <>

      <BeadTabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as TabKey)}
        onTransitionSettle={docTabTransition.notifySettled}
        aria-label={t('trading_sales_docs_register', 'Registre des Ventes')}
        options={[
          { value: 'all', label: t('trading_doc_all', 'Toutes'), count: tabCounts.all },
          { value: 'devis', label: t('trading_doc_devis', 'Devis'), count: tabCounts.devis },
          { value: 'commande', label: t('trading_doc_commande', 'Commandes'), count: tabCounts.commande },
          { value: 'bl', label: t('trading_doc_bl', 'BLs'), count: tabCounts.bl },
          { value: 'facture', label: t('trading_doc_facture', 'Factures'), count: tabCounts.facture },
          { value: 'avoir', label: t('trading_doc_avoir', 'Avoirs'), count: tabCounts.avoir },
        ]}
      />

      <TabTransitionPanel
        isSwitching={docTabTransition.isSwitching}
        revealKey={docTabTransition.revealKey}
        className="space-y-6"
        skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
      >
      {(docTabTransition.settledTab === 'all' ||
        docTabTransition.settledTab === 'facture' ||
        docTabTransition.settledTab === 'bl') && (
        <ScreenKpiBanner
          heading={isAr ? 'مؤشرات دورة المبيعات' : isEn ? 'Sales Pipeline Metrics' : 'Indicateurs Cycle de Vente'}
          language={language}
          primaryCard={{
            label: isAr ? 'إجمالي المبيعات المفوترة HT' : 'Facturation Nette H.T.',
            count: metrics.totalInvoicedHt,
            formatValue: (v) => formatMoney(v, businessCurrency),
            badgeText: `${metrics.invoicesCount} ${isAr ? 'فاتورة' : 'factures'} · ${metrics.recoveryRate.toFixed(0)}%`,
            tone: 'emerald',
            title: isAr ? 'تصفية حسب الفواتير' : 'Filtrer sur les factures',
            isActive: docTabTransition.settledTab === 'facture',
            onToggle: () => setActiveTab((prev) => (prev === 'facture' ? 'all' : 'facture')),
          }}
          secondaryCard={{
            label: isAr ? 'سندات التسليم غير المفوترة' : 'BLs Livrés Non Facturés',
            count: metrics.unbilledBlAmount,
            formatValue: (v) => formatMoney(v, businessCurrency),
            badgeText: `(${metrics.unbilledBlCount} ${isAr ? 'في الانتظار' : 'en attente'})`,
            tone: 'terracotta',
            title: isAr ? 'تصفية حسب سندات التسليم' : 'Filtrer sur les BLs',
            isActive: docTabTransition.settledTab === 'bl',
            onToggle: () => setActiveTab((prev) => (prev === 'bl' ? 'all' : 'bl')),
          }}
          darkCard={{
            label: isAr ? 'الفواتير المستحقة غير المسددة' : 'Créances Clients Exigibles',
            valueCount: metrics.totalUnpaidAmount,
            valuePrefix: '',
            formatValue: (v) => formatMoney(v, businessCurrency),
            badgeCount: metrics.unpaidInvoicesCount,
            badgePrefix: '',
            badgeSuffix: isAr ? 'مفتوحة' : 'en attente',
            caption: isAr ? 'مستحقات تجارية مفتوحة (TTC)' : 'Échéances commerciales ouvertes (TTC)',
          }}
        />
      )}

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('trading_sales_docs_register', 'Registre des Ventes')}
          liveRegionText={`${sortedDocs.length} ${isAr ? 'مستند' : 'pièces'}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('trading_sales_search_placeholder', 'Filtrer N° doc, client, NIF...')}
          statusOptions={[
            { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
            { value: 'Draft', label: isAr ? 'مسودة' : isEn ? 'Draft' : 'Brouillon' },
            { value: 'open', label: isAr ? 'جارية' : isEn ? 'Open' : 'En cours' },
            { value: 'Paid', label: isAr ? 'مدفوع' : isEn ? 'Paid' : 'Payé' },
          ]}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v as StatusFilterKey)}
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
            setPaymentFilter('all');
            setClientFilter('All');
            setStatusFilter('all');
            setActiveTab('all');
            setSearchQuery('');
          }}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection<CommercialDocument>
          hideToolbar
          items={sortedDocs}
          keyExtractor={(d) => d.id}
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          defaultViewMode="list"
          columns={columns}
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
          openItemId={inspectingDoc?.id ?? null}
          selectedIds={selectedDocIds}
          onSelectionChange={setSelectedDocIds}
          pinnedIds={pinnedDocIds}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            setPinnedDocIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onItemClick={(doc, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(doc);
          }}
          onViewDetails={(doc, el) => {
            setDrawerOpenerEl(el || null);
            setInspectingDoc(doc);
          }}
          onEdit={perms.isReadOnlyAuditor ? undefined : (doc) => handleEdit(doc)}
          onDelete={
            perms.isReadOnlyAuditor
              ? undefined
              : (doc) => {
                  deleteCommercialDoc(doc.id);
                  if (inspectingDoc?.id === doc.id) setInspectingDoc(null);
                }
          }
          bulkSecondaryAction={{
            label: isAr ? 'تصدير المستندات' : 'Exporter Sélection',
            icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
            onClick: (ids) => {
              const resolved = resolveBatchSelection(Array.from(ids), sortedDocs, (d) => d.id, 1000);
              if (resolved.selectedItems.length === 0) {
                showToast({
                  type: 'warning',
                  title: isAr ? 'لا توجد مستندات' : 'Aucune sélection valide',
                  message: isAr ? 'اختر مستنداً واحداً على الأقل للتصدير.' : 'Sélectionnez au moins une pièce commerciale.',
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
              const headers = ['N° Pièce', 'Type', 'Client', 'Date', 'Statut', 'Total HT', 'TVA', 'Total TTC'];
              const rows = resolved.selectedItems.map((d) => [
                d.docNumber,
                d.type,
                d.clientName,
                d.date,
                d.status,
                d.totalHtFinal,
                d.totalTva,
                d.totalTtc,
              ]);
              downloadCsvSafe(`atrium-commercial-docs-selection-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
              showToast({
                type: 'success',
                title: isAr ? 'تم التصدير' : 'Export commercial CSV',
                message: isAr
                  ? `تم تصدير ${resolved.selectedItems.length} مستنداً`
                  : `${resolved.selectedItems.length} pièce(s) exportée(s).`,
              });
            },
          }}
          onBulkDelete={
            perms.isReadOnlyAuditor
              ? undefined
              : (ids) => {
                  if (ids.size === 0) return;
                  runUndoBatch(
                    {
                      vertical: 'trading_commercial',
                      operationType: 'bulk',
                      affectedCount: ids.size,
                      summary: isAr
                        ? `حذف مستندات (${ids.size})`
                        : isEn
                        ? `Delete documents (${ids.size})`
                        : `Suppression documents (${ids.size})`,
                    },
                    () => {
                      ids.forEach((id) => deleteCommercialDoc(id));
                    }
                  );
                  setSelectedDocIds(new Set<string>());
                  if (inspectingDoc && ids.has(inspectingDoc.id)) setInspectingDoc(null);
                }
          }
          getRowMeta={(doc) => {
            const branchInfo = resolveRecordBranch(doc, branchesById, currentBranch, language);
            return {
              title: doc.docNumber,
              subline: `${doc.clientName} · ${doc.date}`,
              avatarText: doc.type.slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: doc.type.toUpperCase(),
              statusLabel: localizeStatus(doc.status, language),
              statusVariant:
                doc.status === 'Paid'
                  ? 'active'
                  : doc.status === 'Delivered' || doc.status === 'Partial'
                  ? 'info'
                  : doc.status === 'Validated'
                  ? 'warning'
                  : 'neutral',
              metricPrimary: formatMoney(doc.netToPay, businessCurrency),
              metricSecondary: `HT ${formatMoney(doc.totalHtFinal || doc.totalHtRaw || 0, businessCurrency)}`,
              branchName: branchInfo.name,
              isPinned: pinnedDocIds.has(doc.id),
              detailCol1: { heading: 'Client', primaryText: doc.clientName },
              detailCol2: { heading: 'NIF', primaryText: doc.clientNif || 'Non renseigné' },
              detailCol3: { heading: 'Date', primaryText: doc.date },
            };
          }}
          getFanActions={(doc): KineticRowFanAction<CommercialDocument>[] => {
            const actions: KineticRowFanAction<CommercialDocument>[] = [
              {
                id: 'print',
                label: t('action_print', 'Imprimer'),
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPrintDoc(doc),
              },
            ];
            if (!perms.isReadOnlyAuditor) {
              actions.push({
                id: 'edit',
                label: t('action_edit', 'Modifier'),
                icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleEdit(doc),
              });
              if (doc.type === 'devis' || (doc.type === 'bl' && doc.status === 'Delivered')) {
                actions.push({
                  id: 'convert',
                  label: doc.type === 'devis' ? 'Convertir BL' : 'Facturer',
                  icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleConvert(doc),
                });
              }
              actions.push({
                id: 'delete',
                label: t('action_delete', 'Supprimer'),
                icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                isDanger: true,
                onClick: () => {
                  deleteCommercialDoc(doc.id);
                  if (inspectingDoc?.id === doc.id) setInspectingDoc(null);
                },
              });
            }
            return actions;
          }}
          getDetailActions={(doc) => {
            const actions = [
              {
                id: 'print',
                label: t('action_print', 'Imprimer'),
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setPrintDoc(doc),
              },
            ];
            if (!perms.isReadOnlyAuditor) {
              actions.push({
                id: 'edit',
                label: t('action_edit', 'Modifier'),
                icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleEdit(doc),
              });
              if (doc.type === 'devis' || (doc.type === 'bl' && doc.status === 'Delivered')) {
                actions.push({
                  id: 'convert',
                  label: doc.type === 'devis' ? 'BL →' : 'Facturer →',
                  icon: <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleConvert(doc),
                });
              }
            }
            return actions;
          }}
          totalCount={commercialDocs.length}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeChips={activeChips}
          hasActiveFilters={activeFiltersCount > 0 || statusFilter !== 'all' || activeTab !== 'all' || searchQuery.trim().length > 0}
          onResetFilters={() => {
            setBranchFilter('All');
            setPaymentFilter('all');
            setClientFilter('All');
            setStatusFilter('all');
            setActiveTab('all');
            setSearchQuery('');
          }}
          emptyIcon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
          emptyTitle={
            isAr
              ? 'لا توجد معاملات مسجلة'
              : isEn
              ? 'No commercial documents found'
              : 'Aucun document commercial trouvé'
          }
          emptyDescription={
            isAr
              ? 'أنشئ أول عرض أسعار أو فاتورة تجارية.'
              : isEn
              ? 'Create your first quote, delivery note, or commercial invoice.'
              : 'Créez votre premier devis, bon de livraison ou facture fiscale.'
          }
          primaryActionLabel={
            !perms.isReadOnlyAuditor
              ? t('trading_sales_new_invoice', 'Nouvelle Facture')
              : undefined
          }
          onAddFirstItem={
            !perms.isReadOnlyAuditor ? () => handleCreateNew('facture') : undefined
          }
        />
        </TabTransitionPanel>
      </ScreenPod>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedDocs.length}
        entityPluralLabel={isAr ? 'مستندات' : isEn ? 'documents' : 'pièces'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setPaymentFilter('all');
          setClientFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<CommercialDocument>
        isOpen={!!inspectingDoc}
        item={inspectingDoc}
        allItems={sortedDocs}
        keyExtractor={(d) => d.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectingDoc?.docNumber || ''}
        subtitle={inspectingDoc ? `${inspectingDoc.clientName} · ${inspectingDoc.date}` : undefined}
        avatarText={inspectingDoc ? inspectingDoc.type.slice(0, 2).toUpperCase() : 'DO'}
        avatarColor="var(--pri)"
        branchName={
          inspectingDoc ? resolveRecordBranch(inspectingDoc, branchesById, currentBranch, language).name : undefined
        }
        statusLabel={inspectingDoc ? localizeStatus(inspectingDoc.status, language) : undefined}
        statusClassName={
          inspectingDoc?.status === 'Paid'
            ? STATUS_PILL_OK
            : inspectingDoc?.status === 'Delivered'
            ? STATUS_PILL_INFO
            : STATUS_PILL_WARN
        }
        onClose={() => setInspectingDoc(null)}
        onSelectItem={(doc) => setInspectingDoc(doc)}
        onDelete={
          perms.isReadOnlyAuditor
            ? undefined
            : (doc) => {
                deleteCommercialDoc(doc.id);
                if (inspectingDoc?.id === doc.id) setInspectingDoc(null);
              }
        }
        holdToDelete
        tabs={[
          { id: 'overview', label: isAr ? 'الملخص' : isEn ? 'Overview' : 'Résumé' },
          { id: 'items', label: isAr ? 'البنود' : isEn ? 'Line Items' : 'Articles' },
          { id: 'reglement', label: isAr ? 'التفاصيل' : isEn ? 'Billing' : 'Fiscalité' },
        ]}
        activeTab={drawerTab}
        onTabChange={(tab) => setDrawerTab(tab as DrawerTab)}
        renderBody={(doc, tab) => {
          if (tab === 'items') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={`Articles (${doc.items.length})`}>
                  <InspectorCard>
                    {doc.items.map((it, idx) => (
                      <InspectorListItem
                        key={it.id}
                        title={it.description}
                        subtitle={`${it.quantity} ${it.unit} × ${formatMoney(it.unitPriceHt, businessCurrency)}`}
                        metaRight={formatMoney(it.totalHt, businessCurrency)}
                        isLast={idx === doc.items.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </div>
            );
          }

          if (tab === 'reglement') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title="Détails fiscaux & règlement">
                  <InspectorCard>
                    <InspectorKeyValue label="Total HT" value={formatMoney(doc.totalHtFinal, businessCurrency)} mono />
                    <InspectorKeyValue label="TVA" value={formatMoney(doc.totalTva, businessCurrency)} mono />
                    <InspectorKeyValue label="Timbre fiscal" value={formatMoney(doc.timbreFiscal || 0, businessCurrency)} mono />
                    <InspectorKeyValue label="Net à Payer" value={formatMoney(doc.netToPay, businessCurrency)} mono tone="accent" />
                    <InspectorKeyValue label="Mode règlement" value={doc.paymentMethod} isLast />
                  </InspectorCard>
                </InspectorSection>
                {!perms.isReadOnlyAuditor && (doc.type === 'devis' || (doc.type === 'bl' && doc.status === 'Delivered')) && (
                  <InspectorWideButton
                    label={doc.type === 'devis' ? 'Convertir en BL' : 'Facturer ce BL'}
                    icon={<ArrowRight size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => handleConvert(doc)}
                  />
                )}
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <InspectorQuickActions
                actions={[
                  {
                    id: 'print',
                    label: t('action_print', 'Imprimer'),
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: true,
                    onClick: () => setPrintDoc(doc),
                  },
                  ...(!perms.isReadOnlyAuditor
                    ? [
                        {
                          id: 'edit',
                          label: t('action_edit', 'Modifier'),
                          icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => handleEdit(doc),
                        },
                      ]
                    : []),
                ]}
              />
              <InspectorSection index={0} title="Synthèse Document">
                <InspectorBigStat
                  value={formatMoney(doc.netToPay, businessCurrency)}
                  tone="accent"
                  caption={`Net à Payer · ${doc.clientName}`}
                />
                <InspectorCard>
                  <InspectorKeyValue label="Client" value={doc.clientName} />
                  <InspectorKeyValue label="NIF" value={doc.clientNif || 'Non renseigné'} mono copyText={doc.clientNif} />
                  <InspectorKeyValue label="Mode règlement" value={doc.paymentMethod} />
                  <InspectorKeyValue label="Total HT" value={formatMoney(doc.totalHtFinal, businessCurrency)} mono />
                  <InspectorKeyValue label="TVA" value={formatMoney(doc.totalTva, businessCurrency)} mono isLast />
                </InspectorCard>
              </InspectorSection>
              {!perms.isReadOnlyAuditor && (doc.type === 'devis' || (doc.type === 'bl' && doc.status === 'Delivered')) && (
                <InspectorWideButton
                  label={doc.type === 'devis' ? 'Convertir en BL' : 'Facturer ce BL'}
                  icon={<ArrowRight size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="accent"
                  onClick={() => handleConvert(doc)}
                />
              )}
              {!perms.isReadOnlyAuditor && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEmailCommercialDoc(doc)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <Mail size={16} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                    <span>{isAr ? 'إرسال بريد' : isEn ? 'Send email' : 'Envoyer e-mail'}</span>
                  </button>
                  <ClickToWhatsAppButton
                    compact
                    phone={b2bClients.find((c) => c.id === doc.clientId || c.companyName === doc.clientName)?.phone}
                    recipientName={doc.clientName}
                    defaultMessage={`Document ${doc.docNumber} — ${doc.clientName} (${formatMoney(doc.netToPay, businessCurrency)})`}
                    onOpenEmailFallback={() => setEmailCommercialDoc(doc)}
                  />
                </div>
              )}
            </div>
          );
        }}
      />

      {salesTabTransition.settledTab === 'documents' && unifiedDocuments.length > 0 && (
        <ScreenPod>
          <div className="flex items-center justify-between mb-3">
            <span className="t-label font-semibold text-[var(--ink)]">
              {isAr ? 'سجل الفوترة الموحد' : isEn ? 'Unified Invoicing Register' : 'Registre Facturation Unifiée'}
            </span>
            <span className="t-cap tabular-nums text-[var(--muted)]">
              {unifiedDocuments.length}
            </span>
          </div>
          <div className="divide-y divide-[var(--atr-divider)]">
            {unifiedDocuments.slice(0, 10).map((ud) => (
              <div key={ud.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 t-cap">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--ink)] flex items-center gap-2">
                    <span className="tabular-nums">{ud.docNumber || ud.draftNumber}</span>
                    <span>·</span>
                    <span className="truncate">{ud.partyName}</span>
                    <span className="text-[var(--muted)] uppercase">{ud.docType}</span>
                  </div>
                  <div className="text-[var(--muted)] tabular-nums">
                    {ud.docDate} · {ud.status} · {ud.currency}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="tabular-nums font-semibold t-label">
                    {formatMoney(centimesToDzd(ud.totalTtcCentimes), ud.currency || businessCurrency)}
                  </span>
                  {!perms.isReadOnlyAuditor && ud.status === 'Draft' && (
                    <AtriumButton
                      variant="primary"
                      size="xs"
                      onClick={() => issueUnifiedDocument(ud.id)}
                    >
                      {isAr ? 'إصدار' : isEn ? 'Issue' : 'Émettre'}
                    </AtriumButton>
                  )}
                  {!perms.isReadOnlyAuditor && ud.status === 'Issued' && ud.docType === 'facture' && (
                    <AtriumButton
                      variant="secondary"
                      size="xs"
                      onClick={() => createCreditNoteForDocument(ud.id, 'Retour / Avoir commercial', undefined, true)}
                    >
                      {isAr ? 'إشعار دائن' : isEn ? 'Credit Note' : 'Avoir'}
                    </AtriumButton>
                  )}
                  <AtriumButton
                    variant="ghost"
                    size="xs"
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setPrintUnifiedDoc(ud)}
                  >
                    {isAr ? 'طباعة' : isEn ? 'Print' : 'Imprimer'}
                  </AtriumButton>
                </div>
              </div>
            ))}
          </div>
        </ScreenPod>
      )}
        </>
      )}
      </TabTransitionPanel>

      {/* Partial Conversion Modal */}
      <KineticModalShell
        isOpen={Boolean(partialSourceDoc)}
        onClose={() => setPartialSourceDoc(null)}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {partialSourceDoc && (
          <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Layers size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Conversion Partielle · {partialSourceDoc.docNumber}</span>
              </h2>
              <button type="button" aria-label="Fermer" onClick={() => setPartialSourceDoc(null)} className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer">
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="trading-partial-convert-form" onSubmit={handleSubmitPartialConvert} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
              <LabelSelect
                label="Document cible"
                value={partialTargetType}
                onChange={(val) => setPartialTargetType(val as CommercialDocType)}
                options={
                  partialSourceDoc.type === 'bl'
                    ? [{ value: 'facture', label: 'Facture Fiscale (FAC)' }]
                    : partialSourceDoc.type === 'commande'
                    ? [
                        { value: 'bl', label: 'Bon de Livraison (BL)' },
                        { value: 'facture', label: 'Facture Fiscale (FAC)' },
                      ]
                    : [
                        { value: 'commande', label: 'Bon de Commande (BC)' },
                        { value: 'bl', label: 'Bon de Livraison (BL)' },
                      ]
                }
              />
              <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
                <table className="w-full text-start t-cap">
                  <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2 px-3">Article</th>
                      <th className="py-2 px-2 text-end">Total</th>
                      <th className="py-2 px-2 text-end">Déjà conv.</th>
                      <th className="py-2 px-2 text-end">Reliquat</th>
                      <th className="py-2 px-3 text-end w-28">Qté à convertir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                    {computeRemainingConvertibleItems({
                      sourceDoc: partialSourceDoc,
                      targetType: partialTargetType,
                    }).map((row) => (
                      <tr key={row.item.id}>
                        <td className="py-2 px-3 font-medium text-[var(--ink)]">{row.item.description}</td>
                        <td className="py-2 px-2 text-end">{row.item.quantity}</td>
                        <td className="py-2 px-2 text-end text-[var(--muted)]">{row.alreadyConvertedQty}</td>
                        <td className="py-2 px-2 text-end font-semibold text-blue-600 dark:text-blue-400">{row.remainingQty}</td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min={0}
                            max={row.remainingQty}
                            step="any"
                            value={partialQuantities[row.item.id] ?? row.remainingQty}
                            onChange={(e) =>
                              setPartialQuantities((prev) => ({
                                ...prev,
                                [row.item.id]: Math.max(0, parseFloat(e.target.value) || 0),
                              }))
                            }
                            className="w-full h-8 rounded-[var(--r-check,6px)] bg-[var(--panel)] px-2 text-end tabular-nums text-[var(--ink)]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setPartialSourceDoc(null)}>
                Annuler
              </AtriumButton>
              <AtriumButton type="submit" form="trading-partial-convert-form" variant="primary" size="sm" icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}>
                Convertir Quantités Sélectionnées
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* New Delivery Round Modal */}
      <KineticModalShell
        isOpen={newRoundOpen}
        onClose={() => setNewRoundOpen(false)}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">Nouvelle Tournée de Livraison</h2>
            <button type="button" aria-label="Fermer" onClick={() => setNewRoundOpen(false)} className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer">
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="trading-new-round-form" onSubmit={handleCreateRound} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <LabelSelect
                label="Chauffeur / Commercial"
                value={roundRepId}
                onChange={setRoundRepId}
                options={staffList.map((s) => ({
                  value: s.id,
                  label: `${s.fullName} (${s.role})`,
                }))}
              />
              <LabelInput type="date" label="Date tournée" value={roundDate} onChange={setRoundDate} required />
              <LabelInput label="Véhicule / Matricule" value={roundVehicle} onChange={setRoundVehicle} />
            </div>
            <div className="space-y-2 pt-3 border-t border-[var(--atr-divider)]">
              <div className="flex items-center justify-between">
                <span className="t-small font-semibold">Arrêts Clients ({roundDraftStops.length})</span>
                <AtriumButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    const c = b2bClients[0];
                    setRoundDraftStops((prev) => [
                      ...prev,
                      {
                        id: `stop_${Date.now()}_${prev.length + 1}`,
                        clientId: c?.id || '',
                        clientName: c?.companyName || 'Client',
                        expectedAmountDzd: 0,
                        collectedAmountDzd: 0,
                        status: 'pending',
                      },
                    ]);
                  }}
                >
                  Ajouter arrêt
                </AtriumButton>
              </div>
              <div className="space-y-2">
                {roundDraftStops.map((stop, idx) => (
                  <div key={stop.id} data-sq="ctl-sm" data-sq-border="none" className="grid grid-cols-12 gap-2 items-end p-2.5 bg-[var(--panel)]">
                    <div className="col-span-6">
                      <LabelSelect
                        label="Client"
                        value={stop.clientId || ''}
                        onChange={(cid) => {
                          const c = b2bClients.find((x) => x.id === cid);
                          setRoundDraftStops((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, clientId: cid, clientName: c?.companyName || s.clientName } : s
                            )
                          );
                        }}
                        options={b2bClients.map((c) => ({ value: c.id, label: c.companyName }))}
                      />
                    </div>
                    <div className="col-span-5">
                      <LabelInput
                        type="number"
                        min={0}
                        label={`Attendu à encaisser (${businessCurrency})`}
                        value={stop.expectedAmountDzd}
                        onChange={(val) =>
                          setRoundDraftStops((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, expectedAmountDzd: Math.max(0, parseFloat(val) || 0) } : s))
                          )
                        }
                      />
                    </div>
                    <div className="col-span-1 flex justify-center pb-1">
                      <button
                        type="button"
                        aria-label="Supprimer arrêt"
                        onClick={() => setRoundDraftStops((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-black/55 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <LabelInput label="Observations" value={roundNotes} onChange={setRoundNotes} />
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setNewRoundOpen(false)}>
              Annuler
            </AtriumButton>
            <AtriumButton type="submit" form="trading-new-round-form" variant="primary" size="sm">
              Lancer la Tournée
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      {/* Reconcile & Complete Delivery Round Modal */}
      <KineticModalShell
        isOpen={Boolean(reconcilingRound)}
        onClose={() => setReconcilingRound(null)}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        {reconcilingRound && (
          <div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
              <h2 className="t-card font-semibold text-[var(--ink)]">
                Rapprochement Tournée · {reconcilingRound.roundNumber}
              </h2>
              <button type="button" aria-label="Fermer" onClick={() => setReconcilingRound(null)} className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer">
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div className="space-y-2">
                {reconcileStops.map((stop, idx) => (
                  <div key={stop.id} data-sq="ctl-sm" data-sq-border="none" className="grid grid-cols-12 gap-2 items-end p-2.5 bg-[var(--panel)] t-cap">
                    <div className="col-span-4">
                      <span className="block font-semibold text-[var(--ink)]">{stop.clientName}</span>
                      <span className="tabular-nums text-[var(--muted)]">
                        Attendu: {formatMoney(stop.expectedAmountDzd, businessCurrency)}
                      </span>
                    </div>
                    <div className="col-span-4">
                      <LabelInput
                        type="number"
                        min={0}
                        label={`Encaissé (${businessCurrency})`}
                        value={stop.collectedAmountDzd}
                        disabled={perms.isReadOnlyAuditor}
                        onChange={(val) =>
                          setReconcileStops((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, collectedAmountDzd: Math.max(0, parseFloat(val) || 0) } : s))
                          )
                        }
                      />
                    </div>
                    <div className="col-span-4">
                      <LabelSelect
                        label="Statut arrêt"
                        value={stop.status}
                        disabled={perms.isReadOnlyAuditor}
                        onChange={(val) =>
                          setReconcileStops((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, status: val as TradingDeliveryStop['status'] } : s))
                          )
                        }
                        options={[
                          { value: 'pending', label: 'En attente' },
                          { value: 'delivered', label: 'Livré & Encaissé' },
                          { value: 'partial', label: 'Partiel' },
                          { value: 'failed', label: 'Échec / Absent' },
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {reconcilingRound.status !== 'completed' && !perms.isReadOnlyAuditor && (
                <div className="pt-3 border-t border-[var(--atr-divider)]">
                  <LabelInput
                    type="number"
                    step={0.1}
                    min={0}
                    label="Taux commission rep à la clôture (%) — 0 pour aucune"
                    value={roundCommissionPercent}
                    onChange={setRoundCommissionPercent}
                  />
                </div>
              )}
            </div>
            <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
              {(() => {
                const summary = reconcileDeliveryRoundStops(reconcileStops);
                return (
                  <div className="grid grid-cols-3 gap-3 t-cap tabular-nums">
                    <div>
                      <span className="text-[var(--muted)] block">Total Attendu</span>
                      <span className="font-semibold">{formatMoney(summary.totalExpectedDzd, businessCurrency)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">Total Encaissé</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(summary.totalCollectedDzd, businessCurrency)}</span>
                    </div>
                    <div className="text-end">
                      <span className="text-[var(--muted)] block">Écart</span>
                      <span className={`font-semibold ${summary.varianceDzd < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatMoney(summary.varianceDzd, businessCurrency)}
                      </span>
                    </div>
                  </div>
                );
              })()}
              <div className="flex justify-end gap-2">
                <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setReconcilingRound(null)}>
                  Fermer
                </AtriumButton>
                {!perms.isReadOnlyAuditor && (
                  <AtriumButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      updateTradingDeliveryRound(reconcilingRound.id, { stops: reconcileStops });
                      setReconcilingRound(null);
                    }}
                  >
                    Enregistrer Arrêts
                  </AtriumButton>
                )}
                {!perms.isReadOnlyAuditor && reconcilingRound.status !== 'completed' && (
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      updateTradingDeliveryRound(reconcilingRound.id, { stops: reconcileStops });
                      const bps = Math.max(0, Math.round((parseFloat(roundCommissionPercent) || 0) * 100));
                      completeTradingDeliveryRound(reconcilingRound.id, { commissionRateBps: bps });
                      setReconcilingRound(null);
                    }}
                  >
                    Clôturer Tournée
                  </AtriumButton>
                )}
              </div>
            </div>
          </div>
        )}
      </KineticModalShell>

      <CommercialDocComposerModal
        isOpen={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setPrefillLinkedDoc(null);
        }}
        initialType={composerType}
        editingDoc={editingDoc}
        prefillLinkedDoc={prefillLinkedDoc}
      />
      <CommercialDocPrintModal isOpen={!!printDoc} onClose={() => setPrintDoc(null)} document={printDoc} />
      {isPhase2_5Enabled() && (
        <>
          <UnifiedInvoiceComposerModal
            isOpen={unifiedComposerOpen}
            onClose={() => setUnifiedComposerOpen(false)}
            editingDraft={unifiedEditingDraft}
            prefill={unifiedPrefill}
            onSaved={(doc) => setPrintUnifiedDoc(doc)}
          />
          <UnifiedInvoicePrintModal
            isOpen={Boolean(printUnifiedDoc)}
            onClose={() => setPrintUnifiedDoc(null)}
            document={printUnifiedDoc}
          />
        </>
      )}
      <SendEmailSidePanel
        isOpen={Boolean(emailCommercialDoc)}
        onClose={() => setEmailCommercialDoc(null)}
        recipientEmail={
          emailCommercialDoc
            ? b2bClients.find(
                (c) => c.id === emailCommercialDoc.clientId || c.companyName === emailCommercialDoc.clientName
              )?.email
            : undefined
        }
        recipientName={emailCommercialDoc?.clientName}
        initialSubject={emailCommercialDoc ? `${emailCommercialDoc.docNumber} · ${emailCommercialDoc.clientName}` : ''}
        initialAmount={emailCommercialDoc ? formatMoney(emailCommercialDoc.netToPay, businessCurrency) : ''}
        initialDueDate={emailCommercialDoc?.dueDate || emailCommercialDoc?.date}
        initialBody={
          emailCommercialDoc
            ? `Bonjour {client_name},\n\nVeuillez trouver le document ${emailCommercialDoc.docNumber} d'un montant de {amount}.`
            : ''
        }
      />
    </div>
  );
};
