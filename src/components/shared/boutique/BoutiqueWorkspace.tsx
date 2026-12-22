import React, {
  Suspense,
  lazy,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ShoppingBag,
  Boxes,
  Truck,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentCrmPartyLinksFromState,
  selectCurrentMembersFromState,
  selectCurrentStaffFromState,
  selectCurrentParkedOrdersFromState,
  selectCurrentPosCashSessionsFromState,
  selectCurrentPosCreditEntriesFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentWmsNegativeStockPolicyFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  useDashboardShellState,
} from '../../../services/store';
import type { RefundLineRequest } from '../../../utils/step6Persistence';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { extractAutoIdTokenFromInput } from '../../../utils/autoIdEngine';
import {
  buildPosLineKey,
  parseScaleBarcodeOrPlu,
  summarizeCustomerCarnetBalance,
} from '../../../utils/posDepth';
import {
  computeTicketTotalsWithRewards,
  computeWalletAvailableBalances,
  isRewardsActiveForBusiness,
} from '../../../utils/rewardsEngine';
import { normalizeAlgerianPhoneForCrm } from '../../../utils/crmPartyEngine';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import type {
  BusinessCategory,
  ParkedOrder,
  PosOrderChannel,
  Product,
  Sale,
} from '../../../types/index';
import { ScreenHeaderBar, buildBranchesByIdMap, resolveRecordBranch } from '../../ui/kinetic';
import { BeadTabs, BeadTabOption } from '../../ui/live/BeadTabs';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { SkeletonPosRegister } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { ArticlesCatalogPanel, getToneForKey } from './ArticlesCatalogPanel';
import { TicketPanel } from './TicketPanel';
import { ActionsPaymentPanel } from './ActionsPaymentPanel';
import { CatalogueStockTab } from './CatalogueStockTab';
import { getBoutiqueStrings } from './boutiqueI18n';
import { resolveBoutiquePermissions } from './boutiqueRbac';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import type {
  BoutiqueCatalogItem,
  BoutiqueCustomerOption,
  BoutiqueHeldTicketLocal,
  BoutiquePaymentMode,
  BoutiqueReceiptSnapshot,
  BoutiqueTicketLine,
  BoutiqueVerticalTabSpec,
} from './boutiqueTypes';

const loadFournisseursTab = () =>
  import('./FournisseursTab').then((m) => ({ default: m.FournisseursTab }));
const FournisseursTabLazy = lazy(loadFournisseursTab);

const TicketNoteModalLazy = lazy(() =>
  import('./BoutiqueModals').then((m) => ({ default: m.TicketNoteModal }))
);
const TicketQuantityKeypadModalLazy = lazy(() =>
  import('./BoutiqueModals').then((m) => ({ default: m.TicketQuantityKeypadModal }))
);
const RetourRefundModalLazy = lazy(() =>
  import('./BoutiqueModals').then((m) => ({ default: m.RetourRefundModal }))
);
const ThermalReceiptModalLazy = lazy(() =>
  import('./BoutiqueModals').then((m) => ({ default: m.ThermalReceiptModal }))
);

export interface BoutiqueWorkspaceProps {
  category: BusinessCategory | string;
  headerTitle?: string;
  headerSubtitle?: string;
  headerIcon?: React.ReactNode;
  headerSecondaryActions?: React.ReactNode;
  catalogItems: BoutiqueCatalogItem[];
  initialTab?: string;
  verticalTabs?: BoutiqueVerticalTabSpec[];
  extraRegisterHeaderSlot?: React.ReactNode;
  extraArticlesToolbarSlot?: React.ReactNode;
  extraTicketHeaderSlot?: React.ReactNode;
  onOpenCustomItem?: () => void;
  customItemLabel?: string;
  supportExtendedMethods?: boolean;
  requiresCashSession?: boolean;
  onOpenSplitModal?: (args: {
    lines: BoutiqueTicketLine[];
    totalToPay: number;
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    customerId: string;
    clearTicket: () => void;
    promoApplied?: Array<{ promotionId: string; discountDzd: number; label: string }>;
    promoSubtotalHtDzd?: number;
    promoTvaRate?: number;
    promoTtcDiscountDzd?: number;
  }) => void;
  resolveAddItem?: (
    item: BoutiqueCatalogItem,
    commit: (override?: Partial<BoutiqueTicketLine>) => void
  ) => boolean;
  onSaleCompleted?: (sale: Sale | null, receipt: BoutiqueReceiptSnapshot) => void;
  onSendOrderOnly?: (lines: BoutiqueTicketLine[], customerId: string, note: string, clearTicket: () => void) => void;
  orderChannel?: PosOrderChannel;
  tableId?: string;
  tableLabel?: string;
  injectLineTrigger?: {
    nonce: number;
    line?: BoutiqueTicketLine;
    lines?: BoutiqueTicketLine[];
    customerId?: string;
    note?: string;
    replaceTicket?: boolean;
  } | null;
  externalTabRequest?: { nonce: number; tab: string } | null;
  extraCatalogueToolbarActions?: React.ReactNode;
  onAddCustomCatalogItem?: () => void;
  onEditCustomCatalogItem?: (item: BoutiqueCatalogItem) => boolean | void;
  onDeleteCustomCatalogItem?: (item: BoutiqueCatalogItem) => void;
  onBulkDeleteCustomCatalogItems?: (items: BoutiqueCatalogItem[]) => void;
  hideHeader?: boolean;
}

export const BoutiqueWorkspace: React.FC<BoutiqueWorkspaceProps> = ({
  category,
  headerTitle,
  headerSubtitle: _deprecatedHeaderSubtitle,
  headerIcon,
  headerSecondaryActions,
  catalogItems,
  initialTab = 'caisse',
  verticalTabs = [],
  extraRegisterHeaderSlot,
  extraArticlesToolbarSlot,
  extraTicketHeaderSlot,
  onOpenCustomItem,
  customItemLabel,
  supportExtendedMethods = false,
  requiresCashSession = false,
  onOpenSplitModal,
  resolveAddItem,
  onSaleCompleted,
  onSendOrderOnly,
  orderChannel,
  tableId,
  tableLabel,
  injectLineTrigger,
  externalTabRequest,
  extraCatalogueToolbarActions,
  onAddCustomCatalogItem,
  onEditCustomCatalogItem,
  onDeleteCustomCatalogItem,
  onBulkDeleteCustomCatalogItems,
  hideHeader = false,
}) => {
  const {
    account,
    currentUser,
    currentBusiness,
    currentBusinessConfig,
    currentBranch,
    branches,
    members,
    staff,
    parkedOrders,
    pendingShopMemberId,
    pendingRecalledPosOrder,
    posCashSessions,
    posCreditEntries,
    activePosSubRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeGarageRole,
    activeRentalRole,
    activeTradingRole,
    activeEducationRole,
    crmParties,
    crmPartyLinks,
    rewardWallets,
    rewardsPolicy,
    wmsNegativeStockPolicy,
    language,
    isRtl,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      members: selectCurrentMembersFromState(s),
      staff: selectCurrentStaffFromState(s),
      parkedOrders: selectCurrentParkedOrdersFromState(s),
      pendingShopMemberId: s.pendingShopMemberId || null,
      pendingRecalledPosOrder: s.pendingRecalledPosOrder || null,
      posCashSessions: selectCurrentPosCashSessionsFromState(s),
      posCreditEntries: selectCurrentPosCreditEntriesFromState(s),
      activePosSubRole: s.activePosSubRole || 'cashier',
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeGarageRole: s.activeGarageRole,
      activeRentalRole: s.activeRentalRole,
      activeTradingRole: s.activeTradingRole,
      activeEducationRole: s.activeEducationRole,
      crmParties: selectCurrentCrmPartiesFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      wmsNegativeStockPolicy: selectCurrentWmsNegativeStockPolicyFromState(s),
      language: s.language,
      isRtl: s.language === 'ar',
    }),
    shallowEqualObjects
  );

  const {
    processSale,
    refundSale,
    parkOrder,
    resumeParkedOrder,
    clearPendingRecalledPosOrder,
    deleteParkedOrder,
    clearPendingShopMember,
    openPosCashSession,
    reserveRewardRedemption,
    ensurePartyForEntity,
    recordPromotionRedemptions,
  } = useAtriumActions();
  const { isSyncing, networkMode, isSyncTimeout, lastSyncedAt, retryCloudSync } =
    useDashboardShellState();

  const businessCurrency = useBusinessCurrency();
  const strings = useMemo(
    () => getBoutiqueStrings(language, businessCurrency),
    [language, businessCurrency]
  );
  const [selectedStylistId, setSelectedStylistId] = useState<string>('');
  const stylistOptions = useMemo(
    () =>
      category === 'appointment_service'
        ? staff
            .filter((st) => st.status === 'active')
            .map((st) => ({ id: st.id, name: st.fullName }))
        : [],
    [category, staff]
  );
  const selectedStylist = useMemo(
    () => stylistOptions.find((st) => st.id === selectedStylistId) || null,
    [stylistOptions, selectedStylistId]
  );

  const perms = useMemo(
    () =>
      resolveBoutiquePermissions(category, {
        currentUser,
        accountId: account?.id,
        businessId: currentBusiness?.id,
        branchId: currentBranch?.id,
        activeMembershipRole,
        activeAppointmentRole,
        activePosRole,
        activeGarageRole,
        activeRentalRole,
        activeTradingRole,
        activeEducationRole,
        activePosSubRole,
        businessConfig: currentBusinessConfig,
      }),
    [
      category,
      currentUser,
      account?.id,
      currentBusiness?.id,
      currentBranch?.id,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeGarageRole,
      activeRentalRole,
      activeTradingRole,
      activeEducationRole,
      activePosSubRole,
      currentBusinessConfig,
    ]
  );

  const allowNegativeStock =
    currentBusinessConfig?.categorySettings?.allowNegativeStock !== undefined
      ? Boolean(currentBusinessConfig.categorySettings.allowNegativeStock)
      : wmsNegativeStockPolicy === 'allow' || wmsNegativeStockPolicy === 'warn';
  const defaultTvaRate = currentBusinessConfig?.defaultTvaRate ?? 0;
  const defaultLowStockThreshold = Math.max(
    0,
    currentBusinessConfig?.categorySettings?.lowStockThreshold ?? 5
  );

  // Low-stock alert count badge for Catalogue & Stock tab
  const lowStockAlertCount = useMemo(
    () =>
      catalogItems.filter(
        (i) => i.kind !== 'service' && i.stockQuantity <= (i.reorderLevel ?? defaultLowStockThreshold)
      ).length,
    [catalogItems, defaultLowStockThreshold]
  );

  // Build role-gated BeadTabs options
  const tabOptions: BeadTabOption[] = useMemo(() => {
    const opts: BeadTabOption[] = [];
    if (perms.canUseCaisse) {
      opts.push({
        id: 'caisse',
        label: strings.tabCaisse,
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    if (perms.canViewCatalogue) {
      opts.push({
        id: 'catalogue',
        label: strings.tabCatalogue,
        icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: lowStockAlertCount > 0 ? lowStockAlertCount : undefined,
      });
    }
    if (perms.canViewSuppliers) {
      opts.push({
        id: 'fournisseurs',
        label: strings.tabSuppliers,
        icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    verticalTabs.forEach((vt) => {
      opts.push({
        id: vt.id,
        label: vt.label,
        icon: vt.icon,
        count: vt.count,
        disabled: vt.disabled,
      });
    });
    return opts;
  }, [perms, strings, lowStockAlertCount, verticalTabs]);

  const fallbackTabId = useMemo(() => {
    if (
      !perms.canUseCaisse &&
      perms.canViewTablesKds &&
      tabOptions.some((o) => o.id === 'tables_kds')
    ) {
      return 'tables_kds';
    }
    return String(tabOptions[0]?.id || 'catalogue');
  }, [perms.canUseCaisse, perms.canViewTablesKds, tabOptions]);

  const [activeTab, setActiveTab] = useState<string>(() => {
    const wanted = initialTab === 'register' ? 'caisse' : initialTab === 'inventory' ? 'catalogue' : initialTab;
    return tabOptions.some((o) => o.id === wanted) ? wanted : fallbackTabId;
  });

  useEffect(() => {
    if (!tabOptions.some((o) => o.id === activeTab)) {
      setActiveTab(fallbackTabId);
    }
  }, [tabOptions, activeTab, fallbackTabId]);

  useEffect(() => {
    const mapped =
      initialTab === 'register' ? 'caisse' : initialTab === 'inventory' ? 'catalogue' : initialTab;
    if (tabOptions.some((o) => o.id === mapped)) {
      setActiveTab(mapped);
    }
  }, [initialTab]);

  const lastTabReqNonceRef = useRef<number>(0);
  useEffect(() => {
    if (externalTabRequest && externalTabRequest.nonce !== lastTabReqNonceRef.current) {
      lastTabReqNonceRef.current = externalTabRequest.nonce;
      if (tabOptions.some((o) => o.id === externalTabRequest.tab)) {
        setActiveTab(externalTabRequest.tab);
      }
    }
  }, [externalTabRequest, tabOptions]);

  const tabIdsList = useMemo(() => tabOptions.map((o) => String(o.id)), [tabOptions]);
  useGuideEnsureTab(['shop', 'scheduler'], tabIdsList, setActiveTab);

  const tabTransition = useTabTransition(activeTab, { kind: 'bead' });
  const settledTab = tabTransition.settledTab;

  // Catalog lookup maps for O(1) scan/add
  const itemsById = useMemo(() => {
    const m = new Map<string, BoutiqueCatalogItem>();
    catalogItems.forEach((it) => m.set(it.id, it));
    return m;
  }, [catalogItems]);

  const barcodeSkuMap = useMemo(() => {
    const m = new Map<string, BoutiqueCatalogItem>();
    catalogItems.forEach((it) => {
      if (it.sku) m.set(it.sku.trim().toLowerCase(), it);
      if (it.barcode) m.set(it.barcode.trim().toLowerCase(), it);
      if (it.pluCode) m.set(it.pluCode.trim().toLowerCase(), it);
    });
    return m;
  }, [catalogItems]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const allCategories = useMemo(() => {
    const map = new Map<string, number>();
    catalogItems.forEach((it) => {
      if (it.category) map.set(it.category, (map.get(it.category) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({
      value,
      label: value,
      count,
    }));
  }, [catalogItems]);

  const allBranches = useMemo(() => {
    const map = new Map<string, number>();
    catalogItems.forEach((it) => {
      const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({
      value,
      label: value,
      count,
    }));
  }, [catalogItems, branchesById, currentBranch, language]);

  // Column 1 filters & deferred search
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'ok' | 'low' | 'out'>('all');
  const [branchFilter, setBranchFilter] = useState('All');

  const visibleCatalogItems = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return catalogItems.filter((it) => {
      if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (stockFilter !== 'all' && it.kind !== 'service') {
        const isOut = it.stockQuantity <= 0;
        const isLow = !isOut && it.stockQuantity <= (it.reorderLevel ?? defaultLowStockThreshold);
        if (stockFilter === 'out' && !isOut) return false;
        if (stockFilter === 'low' && !isLow) return false;
        if (stockFilter === 'ok' && (isOut || isLow)) return false;
      }
      if (q) {
        return (
          it.name.toLowerCase().includes(q) ||
          it.sku.toLowerCase().includes(q) ||
          (it.barcode && it.barcode.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [
    catalogItems,
    deferredSearch,
    categoryFilter,
    branchFilter,
    stockFilter,
    branchesById,
    currentBranch,
    language,
  ]);

  // Ticket State
  const [ticketLines, setTicketLines] = useState<BoutiqueTicketLine[]>([]);
  const [selectedLineKey, setSelectedLineKey] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    () => pendingShopMemberId || ''
  );
  const [ticketDiscountPct, setTicketDiscountPct] = useState<number>(0);
  const [ticketNote, setTicketNote] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<BoutiquePaymentMode>('Cash');
  const [ticketSeq, setTicketSeq] = useState<number>(142);

  // Modals & Inspector State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isQtyModalOpen, setIsQtyModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<BoutiqueReceiptSnapshot | null>(null);
  const [externalInspectItem, setExternalInspectItem] = useState<BoutiqueCatalogItem | null>(null);
  const [rewardsDraft, setRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [promoManualCode, setPromoManualCode] = useState<string>('');

  // PIN verification gate for frontline cashiers
  const [pendingPinAction, setPendingPinAction] = useState<(() => void) | null>(null);

  const runSensitiveAction = useCallback(
    (action: () => void) => {
      if (perms.requiresPinForSensitive) {
        setPendingPinAction(() => action);
        return;
      }
      action();
    },
    [perms.requiresPinForSensitive]
  );

  // Auto-bind member coming from Members list -> Boutique shortcut
  useEffect(() => {
    if (pendingShopMemberId) {
      setSelectedCustomerId(pendingShopMemberId);
      clearPendingShopMember();
    }
  }, [pendingShopMemberId, clearPendingShopMember]);

  // Consume recalled parked order triggered from PosOrdersView -> Register
  useEffect(() => {
    if (!pendingRecalledPosOrder) return;
    const rebuilt: BoutiqueTicketLine[] = (pendingRecalledPosOrder.items || []).map((it) => {
      const liveItem: BoutiqueCatalogItem = itemsById.get(it.productId) || {
        id: it.productId,
        kind: 'product',
        name: it.productName,
        sku: it.barcode || 'HELD',
        category: 'General',
        priceDzd: it.unitPrice,
        costDzd: it.costPrice || 0,
        stockQuantity: 0,
        reorderLevel: 0,
        isActive: true,
      };
      return {
        lineKey: buildPosLineKey({
          productId: it.productId,
          variantId: it.variantId,
          modifiers: it.modifiers,
          pluCode: it.pluCode,
        }),
        item: liveItem,
        quantity: it.quantity,
        lineDiscountPct: 0,
        lineDiscountFixedDzd: it.discount || 0,
        variantId: it.variantId,
        variantLabel: it.variantLabel,
        modifiers: it.modifiers,
        modifiersUnitDeltaDzd: it.modifiersUnitDeltaDzd,
        notes: it.notes,
      };
    });
    if (rebuilt.length > 0) {
      setTicketLines(rebuilt);
      setSelectedCustomerId(pendingRecalledPosOrder.customerId || '');
      setTicketNote(pendingRecalledPosOrder.notes || '');
      setSelectedLineKey(rebuilt[0]?.lineKey || null);
    }
    clearPendingRecalledPosOrder();
  }, [pendingRecalledPosOrder, itemsById, clearPendingRecalledPosOrder]);

  // Support imperative single or batch line injection (e.g., POS custom item / KDS table load)
  const lastInjectNonceRef = useRef<number>(0);
  useEffect(() => {
    if (injectLineTrigger && injectLineTrigger.nonce !== lastInjectNonceRef.current) {
      lastInjectNonceRef.current = injectLineTrigger.nonce;
      const incoming = injectLineTrigger.lines
        ? injectLineTrigger.lines
        : injectLineTrigger.line
        ? [injectLineTrigger.line]
        : [];
      if (injectLineTrigger.replaceTicket) {
        setTicketLines(incoming);
      } else if (incoming.length > 0) {
        setTicketLines((prev) => [...prev, ...incoming]);
      }
      if (injectLineTrigger.customerId !== undefined) {
        setSelectedCustomerId(injectLineTrigger.customerId);
      }
      if (injectLineTrigger.note !== undefined) {
        setTicketNote(injectLineTrigger.note);
      }
      if (incoming[0]) {
        setSelectedLineKey(incoming[0].lineKey);
      }
    }
  }, [injectLineTrigger]);

  // Customer Options mapped once
  const customerOptions: BoutiqueCustomerOption[] = useMemo(
    () =>
      members.map((m) => ({
        id: m.id,
        name: m.fullName,
        subtitle:
          [m.membershipPlanName, m.phoneNumber, m.status].filter(Boolean).join(' · ') ||
          m.email,
        mono: (m.fullName || 'C').trim().charAt(0).toUpperCase(),
        tone: getToneForKey(m.id),
        phone: m.phoneNumber,
      })),
    [members]
  );

  useEffect(() => {
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
  }, [selectedCustomerId]);

  const { resolvedCustomerParty, resolvedCustomerWalletDzd } = useMemo(() => {
    if (!selectedCustomerId) {
      return { resolvedCustomerParty: null, resolvedCustomerWalletDzd: 0 };
    }
    const member = members.find((m) => m.id === selectedCustomerId);
    const link = crmPartyLinks.find((l) => l.entityId === selectedCustomerId && !l.deletedAt);
    let party =
      (link ? crmParties.find((p) => p.id === link.partyId && !p.deletedAt) : null) ||
      crmParties.find((p) => p.id === selectedCustomerId && !p.deletedAt) ||
      null;
    if (!party && member?.phoneNumber) {
      const norm = normalizeAlgerianPhoneForCrm(member.phoneNumber);
      if (norm.e164) {
        party = crmParties.find((p) => p.phoneE164 === norm.e164 && !p.deletedAt) || null;
      }
    }
    const wallet = party ? rewardWallets.find((w) => w.partyId === party!.id && !w.deletedAt) : null;
    const avail = computeWalletAvailableBalances(wallet);
    const crmWalletDzd = wallet
      ? centimesToDzd(avail.availableAvoirCentimes)
      : Math.round((party?.walletBalanceCentimes || 0) / 100);
    const walletDzd = Math.max(crmWalletDzd, Number(member?.balance || 0));
    return { resolvedCustomerParty: party, resolvedCustomerWalletDzd: walletDzd };
  }, [selectedCustomerId, members, crmPartyLinks, crmParties, rewardWallets]);

  // Quantities per product ID for tile xN badges
  const cartQuantitiesByItemId = useMemo(() => {
    const m = new Map<string, number>();
    ticketLines.forEach((l) => {
      m.set(l.item.id, (m.get(l.item.id) || 0) + l.quantity);
    });
    return m;
  }, [ticketLines]);

  const selectedItemId = useMemo(() => {
    if (!selectedLineKey) return null;
    return ticketLines.find((l) => l.lineKey === selectedLineKey)?.item.id || null;
  }, [ticketLines, selectedLineKey]);

  const ticketItemIds = useMemo(
    () => ticketLines.map((l) => l.item.id),
    [ticketLines]
  );

  const selectedCustomerName = useMemo(
    () => customerOptions.find((c) => c.id === selectedCustomerId)?.name || '',
    [customerOptions, selectedCustomerId]
  );

  const { lineInputs, beforePromoTotals, beforePromoHtDzd } = useMemo(() => {
    const inputs = ticketLines.map((l) => {
      const unitP =
        l.unitPriceOverride ??
        Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
      const g = unitP * l.quantity;
      const pctD = Math.round((g * (l.lineDiscountPct || 0)) / 100);
      const fixD = l.lineDiscountFixedDzd || 0;
      return {
        grossDzd: g,
        lineDiscountDzd: pctD + fixD,
        taxRatePercent: l.item.taxRate ?? defaultTvaRate,
      };
    });

    const beforePromo = computeTicketTotalsWithRewards({
      lines: inputs,
      ticketDiscountPct: ticketDiscountPct || 0,
      rewardDiscountDzd: 0,
      taxDiscountMode: 'pre_tax_discount',
    });

    const htDzd = Math.max(0, Math.round(beforePromo.totalToPayDzd - beforePromo.taxAmountDzd));
    return {
      lineInputs: inputs,
      beforePromoTotals: beforePromo,
      beforePromoHtDzd: htDzd,
    };
  }, [ticketLines, ticketDiscountPct, defaultTvaRate]);

  const promoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: resolvedCustomerParty?.id,
    customerName: selectedCustomerName,
    subtotalHtDzd: beforePromoHtDzd,
    tvaRate: defaultTvaRate,
    itemIds: ticketItemIds,
    manualCode: promoManualCode,
  });

  const promoTtcDiscountDzd = useMemo(
    () =>
      Math.min(
        beforePromoTotals.totalToPayDzd,
        Math.round((promoEval.totalDiscountHtDzd || 0) + (promoEval.tvaSavedDzd || 0))
      ),
    [beforePromoTotals.totalToPayDzd, promoEval.totalDiscountHtDzd, promoEval.tvaSavedDzd]
  );

  // Totals Calculation (DGI pre-tax promotions applied before TVA, then Loyalty Rewards)
  const { grossSubtotal, allDiscountAmount, taxAmount, totalToPay, grossBeforeRewards } = useMemo(() => {
    const afterPromo = computeTicketTotalsWithRewards({
      lines: lineInputs,
      ticketDiscountPct: ticketDiscountPct || 0,
      rewardDiscountDzd: promoTtcDiscountDzd,
      taxDiscountMode: 'pre_tax_discount',
    });

    const rawRewardDzd = rewardsDraft.totalDiscountDzd || 0;
    if (rewardsPolicy.taxDiscountMode === 'pre_tax_discount') {
      const totals = computeTicketTotalsWithRewards({
        lines: lineInputs,
        ticketDiscountPct: ticketDiscountPct || 0,
        rewardDiscountDzd: promoTtcDiscountDzd + rawRewardDzd,
        taxDiscountMode: 'pre_tax_discount',
      });
      return {
        grossSubtotal: totals.grossSubtotalDzd,
        allDiscountAmount: totals.lineDiscountsDzd + totals.ticketDiscountDzd + totals.rewardDiscountDzd,
        taxAmount: totals.taxAmountDzd,
        totalToPay: totals.totalToPayDzd,
        grossBeforeRewards: afterPromo.totalToPayDzd,
      };
    }

    const appliedReward = Math.min(afterPromo.totalToPayDzd, Math.max(0, rawRewardDzd));
    return {
      grossSubtotal: afterPromo.grossSubtotalDzd,
      allDiscountAmount:
        afterPromo.lineDiscountsDzd +
        afterPromo.ticketDiscountDzd +
        promoTtcDiscountDzd +
        appliedReward,
      taxAmount: afterPromo.taxAmountDzd,
      totalToPay: Math.max(0, afterPromo.totalToPayDzd - appliedReward),
      grossBeforeRewards: afterPromo.totalToPayDzd,
    };
  }, [
    lineInputs,
    ticketDiscountPct,
    promoTtcDiscountDzd,
    rewardsDraft.totalDiscountDzd,
    rewardsPolicy.taxDiscountMode,
  ]);

  // Add item helper
  const appendTicketLine = useCallback(
    (item: BoutiqueCatalogItem, override?: Partial<BoutiqueTicketLine>) => {
      const lineKey =
        override?.lineKey ||
        buildPosLineKey({
          productId: item.id,
          variantId: override?.variantId,
          modifiers: override?.modifiers,
          pluCode: override?.pluCode || item.pluCode,
        });

      setTicketLines((prev) => {
        const existingIdx = prev.findIndex((l) => l.lineKey === lineKey);
        if (existingIdx >= 0) {
          const next = [...prev];
          const cur = next[existingIdx];
          const addQty = override?.quantity ?? 1;
          const totalForProduct = prev
            .filter((x) => x.item.id === item.id)
            .reduce((s, x) => s + x.quantity, 0);
          if (
            item.kind !== 'service' &&
            !allowNegativeStock &&
            totalForProduct + addQty > item.stockQuantity
          ) {
            return prev;
          }
          next[existingIdx] = { ...cur, quantity: cur.quantity + addQty };
          return next;
        }
        return [
          ...prev,
          {
            lineKey,
            item,
            quantity: override?.quantity ?? 1,
            lineDiscountPct: override?.lineDiscountPct ?? 0,
            lineDiscountFixedDzd: override?.lineDiscountFixedDzd,
            variantId: override?.variantId,
            variantLabel: override?.variantLabel,
            modifiers: override?.modifiers,
            modifiersUnitDeltaDzd: override?.modifiersUnitDeltaDzd,
            unitPriceOverride: override?.unitPriceOverride,
            weightKg: override?.weightKg,
            pluCode: override?.pluCode,
            notes: override?.notes,
          },
        ];
      });
      setSelectedLineKey(lineKey);
    },
    [allowNegativeStock]
  );

  const handleAddItemById = useCallback(
    (itemId: string) => {
      const it = itemsById.get(itemId);
      if (!it) return;
      if (it.kind !== 'service' && !allowNegativeStock && it.stockQuantity <= 0) return;

      if (resolveAddItem) {
        const handled = resolveAddItem(it, (override) => appendTicketLine(it, override));
        if (handled) return;
      }
      appendTicketLine(it);
    },
    [itemsById, allowNegativeStock, resolveAddItem, appendTicketLine]
  );

  const handleScanLookup = useCallback(
    (rawInput: string) => {
      const cleaned = extractAutoIdTokenFromInput(rawInput).trim().toLowerCase();
      if (!cleaned) return;
      const scaleParsed = parseScaleBarcodeOrPlu(cleaned);
      const key = scaleParsed?.pluCode ? scaleParsed.pluCode.toLowerCase() : cleaned;
      const hit = barcodeSkuMap.get(key) || barcodeSkuMap.get(cleaned);
      if (hit) {
        if (scaleParsed?.weightKg) {
          appendTicketLine(hit, {
            quantity: scaleParsed.weightKg,
            weightKg: scaleParsed.weightKg,
            pluCode: scaleParsed.pluCode,
          });
        } else {
          handleAddItemById(hit.id);
        }
        setSearchQuery('');
      }
    },
    [barcodeSkuMap, appendTicketLine, handleAddItemById]
  );

  // Register scan-bus entries & subscribe
  useEffect(() => {
    if (catalogItems.length === 0) return;
    registerScanLookupEntries(
      catalogItems.map((it) => ({
        keys: [it.sku, it.barcode, it.pluCode, it.id],
        hit: {
          kind: 'product',
          id: it.id,
          vertical: category,
          label: it.name,
          subtitle: it.sku,
          tokenValue: it.barcode || it.sku,
        },
      }))
    );
  }, [catalogItems, category]);

  useEffect(() => {
    return subscribeScanBus((ev) => {
      if (activeTab !== 'caisse' || !perms.canUseCaisse) return false;
      const hit =
        (ev.lookupHit?.id && itemsById.get(ev.lookupHit.id)) ||
        barcodeSkuMap.get(ev.raw.trim().toLowerCase());
      if (hit) {
        handleAddItemById(hit.id);
        return true;
      }
      return false;
    });
  }, [activeTab, perms.canUseCaisse, itemsById, barcodeSkuMap, handleAddItemById]);

  const clearTicket = useCallback(() => {
    setTicketLines([]);
    setSelectedLineKey(null);
    setTicketDiscountPct(0);
    setTicketNote('');
    setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setPromoManualCode('');
  }, []);

  const handleStepLineQty = useCallback(
    (lineKey: string, delta: number) => {
      setTicketLines((prev) => {
        const idx = prev.findIndex((l) => l.lineKey === lineKey);
        if (idx < 0) return prev;
        const target = prev[idx];
        const nextQty = target.quantity + delta;
        if (nextQty <= 0) {
          return prev.filter((l) => l.lineKey !== lineKey);
        }
        if (
          delta > 0 &&
          target.item.kind !== 'service' &&
          !allowNegativeStock &&
          nextQty > target.item.stockQuantity
        ) {
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...target, quantity: nextQty };
        return copy;
      });
    },
    [allowNegativeStock]
  );

  const handleToggleDiscount10 = useCallback((lineKey: string) => {
    setTicketLines((prev) =>
      prev.map((l) =>
        l.lineKey === lineKey
          ? { ...l, lineDiscountPct: l.lineDiscountPct === 10 ? 0 : 10, lineDiscountFixedDzd: 0 }
          : l
      )
    );
  }, []);

  const handleToggleLineFree = useCallback(
    (lineKey: string) => {
      const target = ticketLines.find((l) => l.lineKey === lineKey);
      if (!target) return;
      const willMakeFree = target.lineDiscountPct !== 100;
      const apply = () => {
        setTicketLines((prev) =>
          prev.map((l) =>
            l.lineKey === lineKey
              ? { ...l, lineDiscountPct: willMakeFree ? 100 : 0, lineDiscountFixedDzd: 0 }
              : l
          )
        );
      };
      if (willMakeFree) runSensitiveAction(apply);
      else apply();
    },
    [ticketLines, runSensitiveAction]
  );

  const handleRemoveLine = useCallback((lineKey: string) => {
    setTicketLines((prev) => prev.filter((l) => l.lineKey !== lineKey));
    setSelectedLineKey((prev) => (prev === lineKey ? null : prev));
  }, []);

  const handleGiveSelectedFree = useCallback(() => {
    if (!selectedLineKey || !ticketLines.some((l) => l.lineKey === selectedLineKey)) {
      showToast({
        type: 'info',
        title: strings.actFree,
        message: strings.pickLineFirst,
      });
      return;
    }
    runSensitiveAction(() => {
      setTicketLines((prev) =>
        prev.map((l) =>
          l.lineKey === selectedLineKey
            ? { ...l, lineDiscountPct: 100, lineDiscountFixedDzd: 0 }
            : l
        )
      );
    });
  }, [selectedLineKey, ticketLines, strings, runSensitiveAction]);

  const handleChangeTicketDiscountPct = useCallback(
    (pct: number) => {
      if (pct > 10) {
        runSensitiveAction(() => setTicketDiscountPct(pct));
      } else {
        setTicketDiscountPct(pct);
      }
    },
    [runSensitiveAction]
  );

  // Held Tickets mapped cleanly from store parkedOrders
  const heldTickets: BoutiqueHeldTicketLocal[] = useMemo(
    () =>
      (parkedOrders || []).map((po: ParkedOrder) => ({
        id: po.id,
        referenceName: po.referenceName || po.customerName || `#${po.id.slice(-4)}`,
        customerId: po.customerId || '',
        ticketDiscountPct: 0,
        note: po.notes || '',
        createdAt: po.createdAt,
        lines: (po.items || []).map((it, idx) => {
          const liveItem = itemsById.get(it.productId) || {
            id: it.productId,
            kind: 'product' as const,
            name: it.productName,
            sku: it.barcode || 'HELD',
            category: 'General',
            priceDzd: it.unitPrice,
            costDzd: it.costPrice || 0,
            stockQuantity: 0,
            reorderLevel: 0,
            isActive: true,
          };
          return {
            lineKey: buildPosLineKey({
              productId: it.productId,
              variantId: it.variantId,
              modifiers: it.modifiers,
              pluCode: it.pluCode,
            }) + `_${idx}`,
            item: liveItem,
            quantity: it.quantity,
            lineDiscountPct: 0,
            lineDiscountFixedDzd: it.discount || 0,
            variantId: it.variantId,
            variantLabel: it.variantLabel,
            modifiers: it.modifiers,
            modifiersUnitDeltaDzd: it.modifiersUnitDeltaDzd,
            notes: it.notes,
          };
        }),
      })),
    [parkedOrders, itemsById]
  );

  const handleHoldTicket = useCallback(() => {
    if (ticketLines.length === 0) return;
    const cust = customerOptions.find((c) => c.id === selectedCustomerId);
    parkOrder({
      referenceName: cust
        ? `${cust.name} (${ticketLines.length})`
        : `Ticket #${String(ticketSeq).padStart(4, '0')}`,
      customerId: selectedCustomerId || undefined,
      customerName: cust?.name || strings.walkInTitle,
      customerPhone: cust?.phone,
      subtotal: grossSubtotal,
      discount: allDiscountAmount,
      totalAmount: totalToPay,
      notes: ticketNote || undefined,
      items: ticketLines.map((l) => {
        const unitP =
          l.unitPriceOverride ??
          Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
        const g = unitP * l.quantity;
        const discDzd =
          Math.round((g * (l.lineDiscountPct || 0)) / 100) +
          (l.lineDiscountFixedDzd || 0);
        return {
          productId: l.item.id,
          productName: l.item.name,
          quantity: l.quantity,
          unitPrice: unitP,
          totalPrice: Math.max(0, g - discDzd),
          costPrice: l.item.costDzd,
          barcode: l.item.barcode || l.item.sku,
          unit: l.item.unit,
          discount: discDzd,
          variantId: l.variantId,
          variantLabel: l.variantLabel,
          modifiers: l.modifiers,
          modifiersUnitDeltaDzd: l.modifiersUnitDeltaDzd,
          weightKg: l.weightKg,
          pluCode: l.pluCode,
          notes: l.notes,
        };
      }),
    });
    clearTicket();
    setSelectedCustomerId('');
    showToast({
      type: 'info',
      title: strings.actHold,
      message: strings.ticketHeldToast,
    });
  }, [
    ticketLines,
    customerOptions,
    selectedCustomerId,
    ticketSeq,
    strings,
    grossSubtotal,
    allDiscountAmount,
    totalToPay,
    ticketNote,
    parkOrder,
    clearTicket,
  ]);

  const handleRecallHeldTicket = useCallback(
    (heldId: string) => {
      if (ticketLines.length > 0) {
        showToast({
          type: 'warning',
          title: strings.actRecall,
          message: strings.busyTicketHoldFirst,
        });
        return;
      }
      const resumed = resumeParkedOrder(heldId);
      if (!resumed) return;
      const rebuilt: BoutiqueTicketLine[] = (resumed.items || []).map((it) => {
        const liveItem: BoutiqueCatalogItem = itemsById.get(it.productId) || {
          id: it.productId,
          kind: 'product',
          name: it.productName,
          sku: it.barcode || 'HELD',
          category: 'General',
          priceDzd: it.unitPrice,
          costDzd: it.costPrice || 0,
          stockQuantity: 0,
          reorderLevel: 0,
          isActive: true,
        };
        return {
          lineKey: buildPosLineKey({
            productId: it.productId,
            variantId: it.variantId,
            modifiers: it.modifiers,
            pluCode: it.pluCode,
          }),
          item: liveItem,
          quantity: it.quantity,
          lineDiscountPct: 0,
          lineDiscountFixedDzd: it.discount || 0,
          variantId: it.variantId,
          variantLabel: it.variantLabel,
          modifiers: it.modifiers,
          modifiersUnitDeltaDzd: it.modifiersUnitDeltaDzd,
          notes: it.notes,
        };
      });
      setTicketLines(rebuilt);
      setSelectedCustomerId(resumed.customerId || '');
      setTicketNote(resumed.notes || '');
      setSelectedLineKey(rebuilt[0]?.lineKey || null);
    },
    [ticketLines.length, strings, resumeParkedOrder, itemsById]
  );

  // Sale Settlement
  const openCashSession = useMemo(
    () => posCashSessions.find((cs) => cs.status === 'open') || null,
    [posCashSessions]
  );

  const buildSnapshotFromDraft = useCallback(
    (tendered = totalToPay, change = 0): BoutiqueReceiptSnapshot => {
      const cust = customerOptions.find((c) => c.id === selectedCustomerId);
      return {
        id: `rcpt_${Date.now()}`,
        ticketNo: String(ticketSeq).padStart(4, '0'),
        createdAt: new Date().toISOString(),
        customerName: cust?.name || strings.walkInTitle,
        customerPhone: cust?.phone,
        paymentMethod: paymentMode,
        amountTendered: paymentMode === 'Cash' ? tendered : undefined,
        changeGiven: paymentMode === 'Cash' ? change : undefined,
        subtotal: grossSubtotal,
        discountAmount: allDiscountAmount,
        taxAmount,
        totalAmount: totalToPay,
        note: ticketNote || undefined,
        cashierName: currentUser?.fullName || undefined,
        orderChannel,
        tableLabel,
        items: ticketLines.map((l) => {
          const unitP =
            l.unitPriceOverride ??
            Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
          const g = unitP * l.quantity;
          const pctD = Math.round((g * (l.lineDiscountPct || 0)) / 100);
          const net = Math.max(0, g - pctD - (l.lineDiscountFixedDzd || 0));
          return {
            productName: l.item.name,
            quantity: l.quantity,
            unitPrice: unitP,
            totalPrice: net,
            variantLabel: l.variantLabel,
            discountLabel:
              l.lineDiscountPct === 100
                ? strings.freeItem
                : l.lineDiscountPct > 0
                ? `−${l.lineDiscountPct}%`
                : undefined,
          };
        }),
      };
    },
    [
      totalToPay,
      customerOptions,
      selectedCustomerId,
      ticketSeq,
      strings,
      paymentMode,
      grossSubtotal,
      allDiscountAmount,
      taxAmount,
      ticketNote,
      currentUser?.fullName,
      orderChannel,
      tableLabel,
      ticketLines,
    ]
  );

  const handleCharge = useCallback(
    (tenderedDzd: number, changeDueDzd: number) => {
      if (ticketLines.length === 0) return;
      const cust = customerOptions.find((c) => c.id === selectedCustomerId);
      if (paymentMode === 'Credit' && totalToPay > 0) {
        const defaultLimit =
          currentBusinessConfig?.categorySettings?.defaultCarnetCreditLimitDzd ?? 50_000;
        const summaries = summarizeCustomerCarnetBalance(posCreditEntries);
        const custLower = (cust?.name || '').trim().toLowerCase();
        const existing = summaries.find(
          (c) =>
            (cust?.id && c.customerId === cust.id) ||
            (custLower && c.customerName.trim().toLowerCase() === custLower)
        );
        const limitDzd = existing?.creditLimitDzd || defaultLimit;
        const projected = (existing?.currentBalanceDzd || 0) + totalToPay;
        if (limitDzd > 0 && projected > limitDzd) {
          showToast({
            type: 'warning',
            title: language === 'ar' ? 'تم تجاوز سقف الائتمان' : 'Plafond crédit Carnet dépassé',
            message: `${projected.toLocaleString('fr-FR')} ${businessCurrency} > ${limitDzd.toLocaleString('fr-FR')} ${businessCurrency}`,
          });
          return;
        }
      }

      // Build processSale items array (synthesize Product envelope for Service items cleanly)
      const saleItems = ticketLines.map((l) => {
        const productObj: Product = l.item.rawProduct || {
          id: l.item.id,
          tenantId: account?.id || '',
          facilityId: currentBranch.id,
          name: l.item.name,
          description: l.item.description || l.item.category,
          price: { amount: l.item.priceDzd, currency: businessCurrency },
          cost: { amount: l.item.costDzd, currency: businessCurrency },
          costPrice: l.item.costDzd,
          stockQuantity: l.item.kind === 'service' ? 9999 : l.item.stockQuantity,
          sku: l.item.sku,
          category: l.item.category,
          reorderLevel: l.item.reorderLevel,
          isActive: true,
          isPinned: false,
        };
        const unitP =
          l.unitPriceOverride ??
          Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
        const g = unitP * l.quantity;
        const lineDiscDzd =
          Math.round((g * (l.lineDiscountPct || 0)) / 100) +
          (l.lineDiscountFixedDzd || 0);

        return {
          product: productObj,
          quantity: l.quantity,
          discount: lineDiscDzd,
          notes: l.notes,
          variantId: l.variantId,
          variantLabel: l.variantLabel,
          unitPriceOverride: l.unitPriceOverride,
          modifiers: l.modifiers,
          modifiersUnitDeltaDzd: l.modifiersUnitDeltaDzd,
          weightKg: l.weightKg,
          pluCode: l.pluCode,
        };
      });

      let targetPartyId = rewardsDraft.resolvedPartyId || resolvedCustomerParty?.id;
      let reservedRedemptionId: string | undefined;

      if (rewardsDraft.totalDiscountDzd > 0 || rewardsDraft.voucherId) {
        if (!targetPartyId && cust) {
          targetPartyId = ensurePartyForEntity({
            sourceVertical: (category as BusinessCategory) || 'pos_inventory',
            entityType: 'member',
            entityId: cust.id,
            displayName: cust.name,
            phone: cust.phone,
          }).party.id;
        }
        if (targetPartyId) {
          const res = reserveRewardRedemption({
            partyId: targetPartyId,
            sourceDocType: 'pos_sale',
            sourceDocId: `boutique_${Date.now()}`,
            avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
            creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
            points: rewardsDraft.pointsSpent,
            voucherId: rewardsDraft.voucherId,
          });
          if (!res.ok) {
            showToast({
              type: 'warning',
              title: language === 'ar' ? 'تعذر خصم المكافأة' : 'Déduction fidélité refusée',
              message: res.errorMessage,
            });
            return;
          }
          reservedRedemptionId = res.redemption.id;
        }
      }

      let sale: ReturnType<typeof processSale>;
      try {
        sale = processSale(
          saleItems,
          paymentMode,
          selectedCustomerId || undefined,
          [
            ticketNote?.trim(),
            promoTtcDiscountDzd > 0
              ? `Promotions: -${promoTtcDiscountDzd} ${businessCurrency} (${promoEval.appliedPromotions
                  .map((p) => p.promotion.code || p.promotion.name)
                  .join(', ')})`
              : '',
            rewardsDraft.totalDiscountDzd > 0
              ? `Rewards/Avoir: -${rewardsDraft.totalDiscountDzd} ${businessCurrency}${rewardsDraft.voucherCode ? ` (${rewardsDraft.voucherCode})` : ''}`
              : '',
          ]
            .filter(Boolean)
            .join(' · ') || undefined,
          {
            subtotal: grossSubtotal,
            discount: allDiscountAmount,
            discountAmount: allDiscountAmount,
            taxAmount,
            taxIncluded: true,
            amountTendered: paymentMode === 'Cash' ? tenderedDzd : totalToPay,
            changeGiven: paymentMode === 'Cash' ? changeDueDzd : 0,
            cashierName: currentUser?.fullName || 'Caisse',
            customerPhone: cust?.phone,
            customerName: cust?.name || strings.walkInTitle,
            orderChannel,
            tableId,
            tableLabel,
            partyId: targetPartyId,
            rewardRedemptionId: reservedRedemptionId,
            ...(category === 'appointment_service' && selectedStylist
              ? {
                  stylistId: selectedStylist.id,
                  stylistName: selectedStylist.name,
                }
              : {}),
          }
        );
      } catch {
        return;
      }

      if (promoEval.appliedPromotions.length > 0) {
        recordPromotionRedemptions({
          appliedPromotions: promoEval.appliedPromotions.map((a) => ({
            promotionId: a.promotion.id,
            discountDzd: a.discountDzd,
          })),
          sourceType: 'pos_sale',
          sourceId: sale?.id || `boutique_${Date.now()}`,
          partyId: targetPartyId,
          customerName: cust?.name || strings.walkInTitle,
          orderSubtotalHtDzd: beforePromoHtDzd,
          tvaRate: defaultTvaRate,
        });
      }

      const receipt = buildSnapshotFromDraft(tenderedDzd, changeDueDzd);
      setLastReceipt(receipt);
      setTicketSeq((n) => n + 1);
      clearTicket();
      setSelectedCustomerId('');
      onSaleCompleted?.(sale, receipt);
      showToast({
        type: 'success',
        title: strings.saleRecordedToast,
        message: `${receipt.totalAmount.toLocaleString('fr-FR')} ${businessCurrency}`,
      });
    },
    [
      ticketLines,
      customerOptions,
      selectedCustomerId,
      account?.id,
      currentBranch.id,
      allDiscountAmount,
      processSale,
      paymentMode,
      ticketNote,
      grossSubtotal,
      taxAmount,
      totalToPay,
      currentUser?.fullName,
      strings,
      orderChannel,
      tableId,
      tableLabel,
      buildSnapshotFromDraft,
      clearTicket,
      onSaleCompleted,
      rewardsDraft,
      resolvedCustomerParty?.id,
      category,
      ensurePartyForEntity,
      reserveRewardRedemption,
      language,
      promoTtcDiscountDzd,
      promoEval.appliedPromotions,
      recordPromotionRedemptions,
      beforePromoHtDzd,
      defaultTvaRate,
      businessCurrency,
      posCreditEntries,
      currentBusinessConfig?.categorySettings?.defaultCarnetCreditLimitDzd,
    ]
  );

  const selectedLine = useMemo(
    () => ticketLines.find((l) => l.lineKey === selectedLineKey) || null,
    [ticketLines, selectedLineKey]
  );

  const showInitialSkeleton =
    (isSyncing || networkMode === 'force_skeleton') && catalogItems.length === 0;

  const activeVerticalTab = verticalTabs.find((v) => v.id === settledTab);
  const isCaisseLocked =
    settledTab === 'caisse' && perms.canUseCaisse && !showInitialSkeleton;

  return (
      <div
        className={`flex flex-col gap-3 pb-16 ${
          isCaisseLocked ? 'boutique-caisse-locked md:pb-0' : 'md:pb-3'
        }`}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
      {!hideHeader && (
        <OfflineRetryBanner
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          onRetry={retryCloudSync}
        />
      )}

      {hideHeader ? (
        <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
          <BeadTabs
            options={tabOptions}
            value={activeTab}
            onValueChange={(v) => setActiveTab(v)}
            onTransitionSettle={tabTransition.notifySettled}
            onTabHover={(id) => {
              if (id === 'fournisseurs') void loadFournisseursTab();
              const vt = verticalTabs.find((v) => v.id === id);
              vt?.onHover?.();
            }}
            aria-label={strings.boutiqueTitle}
          />
        </div>
      ) : (
        <div
          className={
            headerSecondaryActions
              ? 'flex flex-col gap-3 shrink-0'
              : 'flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 flex-wrap shrink-0'
          }
        >
          <ScreenHeaderBar
            icon={headerIcon || <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={headerTitle || strings.boutiqueTitle}
            secondaryActions={headerSecondaryActions}
            className={headerSecondaryActions ? '' : 'min-w-0'}
          />

          {/* Top 3-Tab Strip (+ Specialized Vertical Tabs) */}
          <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
            <BeadTabs
              options={tabOptions}
              value={activeTab}
              onValueChange={(v) => setActiveTab(v)}
              onTransitionSettle={tabTransition.notifySettled}
              onTabHover={(id) => {
                if (id === 'fournisseurs') void loadFournisseursTab();
                const vt = verticalTabs.find((v) => v.id === id);
                vt?.onHover?.();
              }}
              aria-label={strings.boutiqueTitle}
            />
          </div>
        </div>
      )}

      {showInitialSkeleton ? (
        <SkeletonPosRegister />
      ) : (
        <TabTransitionPanel
          isSwitching={tabTransition.isSwitching}
          revealKey={tabTransition.revealKey}
          className={isCaisseLocked ? 'flex-1 min-h-0 flex flex-col' : ''}
          skeleton={
            <VerticalTabSkeleton
              preset={
                activeTab === 'caisse'
                  ? 'kiosk'
                  : activeTab === 'fournisseurs'
                  ? 'split_workspace'
                  : 'collection_table'
              }
            />
          }
        >
          {settledTab === 'caisse' && perms.canUseCaisse && (
            <div className="flex flex-col gap-3 flex-1 min-h-0">
              {extraRegisterHeaderSlot && (
                <div className="shrink-0">{extraRegisterHeaderSlot}</div>
              )}

              {/* Exact 3-Column Reference Workspace: Articles | Ticket en cours | Actions & Paiement */}
              <div className="boutique-caisse-grid">
                <ArticlesCatalogPanel
                  items={visibleCatalogItems}
                  allCategories={allCategories}
                  allBranches={allBranches}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  onScanSubmit={handleScanLookup}
                  onOpenScanner={() => setIsScannerOpen(true)}
                  categoryFilter={categoryFilter}
                  onCategoryFilterChange={setCategoryFilter}
                  stockFilter={stockFilter}
                  onStockFilterChange={setStockFilter}
                  branchFilter={branchFilter}
                  onBranchFilterChange={setBranchFilter}
                  cartQuantitiesByItemId={cartQuantitiesByItemId}
                  selectedItemId={selectedItemId}
                  allowNegativeStock={allowNegativeStock}
                  onAddItem={handleAddItemById}
                  onInspectItem={(itemId) => {
                    const it = itemsById.get(itemId);
                    if (it) {
                      setExternalInspectItem(it);
                      if (perms.canViewCatalogue) {
                        setActiveTab('catalogue');
                      }
                    }
                  }}
                  onOpenCustomItem={onOpenCustomItem}
                  customItemLabel={customItemLabel}
                  extraToolbarSlot={extraArticlesToolbarSlot}
                  language={language}
                  strings={strings}
                  totalCatalogCount={catalogItems.length}
                  siteName={currentBranch?.name}
                  canManageCatalogue={perms.canManageCatalogue}
                  onAddCatalogItem={
                    perms.canManageCatalogue
                      ? onAddCustomCatalogItem ||
                        (perms.canViewCatalogue ? () => setActiveTab('catalogue') : undefined)
                      : undefined
                  }
                  isOffline={networkMode === 'offline'}
                  isTimedOut={isSyncTimeout}
                  lastSyncedAt={lastSyncedAt}
                  onRetrySync={retryCloudSync}
                />

                <TicketPanel
                  ticketNo={String(ticketSeq).padStart(4, '0')}
                  lines={ticketLines}
                  selectedLineKey={selectedLineKey}
                  onSelectLine={(lk) =>
                    setSelectedLineKey((prev) => (prev === lk ? null : lk))
                  }
                  onStepLineQty={handleStepLineQty}
                  onToggleLineDiscount10={handleToggleDiscount10}
                  onToggleLineFree={handleToggleLineFree}
                  onRemoveLine={handleRemoveLine}
                  onClearCart={clearTicket}
                  customers={customerOptions}
                  selectedCustomerId={selectedCustomerId}
                  onSelectCustomer={setSelectedCustomerId}
                  grossSubtotal={grossSubtotal}
                  allDiscountAmount={allDiscountAmount}
                  taxAmount={taxAmount}
                  totalToPay={totalToPay}
                  ticketNote={ticketNote}
                  extraTicketHeaderSlot={extraTicketHeaderSlot}
                  promotionsSlot={
                    ticketLines.length > 0 && perms.canSettleCash ? (
                      <CheckoutPromotionsWidget
                        branchId={currentBranch?.id}
                        partyId={resolvedCustomerParty?.id}
                        customerName={selectedCustomerName}
                        subtotalHtDzd={beforePromoHtDzd}
                        tvaRate={defaultTvaRate}
                        itemIds={ticketItemIds}
                        manualCode={promoManualCode}
                        onManualCodeChange={setPromoManualCode}
                        evaluation={promoEval}
                        compact
                      />
                    ) : undefined
                  }
                  rewardsSlot={
                    ticketLines.length > 0 &&
                    perms.canSettleCash &&
                    (Boolean(resolvedCustomerParty?.id) ||
                      isRewardsActiveForBusiness(category as BusinessCategory, rewardsPolicy)) ? (
                      <CheckoutRewardsWidget
                        partyId={resolvedCustomerParty?.id}
                        phone={customerOptions.find((c) => c.id === selectedCustomerId)?.phone}
                        grossPayableDzd={grossBeforeRewards}
                        value={rewardsDraft}
                        onChange={setRewardsDraft}
                        compact
                      />
                    ) : undefined
                  }
                  stylistOptions={stylistOptions.length > 0 ? stylistOptions : undefined}
                  selectedStylistId={selectedStylistId}
                  onSelectStylist={setSelectedStylistId}
                  stylistLabel={language === 'ar' ? 'المصفف (عمولة)' : language === 'en' ? 'Stylist (Commission)' : 'Styliste (Commission)'}
                  stylistPlaceholder={language === 'ar' ? 'بدون تحديد' : language === 'en' ? 'No attribution' : 'Sans attribution'}
                  strings={strings}
                />

                <div className="boutique-caisse-actions min-h-0 flex flex-col">
                  <ActionsPaymentPanel
                    hasCartItems={ticketLines.length > 0}
                    totalToPay={totalToPay}
                    ticketDiscountPct={ticketDiscountPct}
                    onChangeTicketDiscountPct={handleChangeTicketDiscountPct}
                    onGiveSelectedFree={handleGiveSelectedFree}
                    onHoldTicket={handleHoldTicket}
                    heldTickets={heldTickets}
                    onRecallHeldTicket={handleRecallHeldTicket}
                    onDeleteHeldTicket={deleteParkedOrder}
                    onOpenNoteModal={() => setIsNoteModalOpen(true)}
                    onOpenQtyModal={() => {
                      if (!selectedLine) {
                        showToast({
                          type: 'info',
                          title: strings.actQuantity,
                          message: strings.pickLineFirst,
                        });
                        return;
                      }
                      setIsQtyModalOpen(true);
                    }}
                    onOpenReturnModal={() =>
                      runSensitiveAction(() => setIsReturnModalOpen(true))
                    }
                    onOpenPrintModal={() => {
                      if (ticketLines.length > 0) {
                        setLastReceipt(buildSnapshotFromDraft());
                      }
                      if (ticketLines.length > 0 || lastReceipt) {
                        setIsPrintModalOpen(true);
                      }
                    }}
                    canSettleCash={perms.canSettleCash}
                    paymentMode={paymentMode}
                    onChangePaymentMode={setPaymentMode}
                    supportExtendedMethods={supportExtendedMethods}
                    hasBoundCustomer={Boolean(selectedCustomerId)}
                    customerWalletDzd={resolvedCustomerWalletDzd}
                    onOpenSplitModal={
                      onOpenSplitModal
                        ? () =>
                            onOpenSplitModal({
                              lines: ticketLines,
                              totalToPay,
                              subtotal: grossSubtotal,
                              discountAmount: allDiscountAmount,
                              taxAmount,
                              customerId: selectedCustomerId,
                              clearTicket,
                              promoApplied: promoEval.appliedPromotions.map((a) => ({
                                promotionId: a.promotion.id,
                                discountDzd: a.discountDzd,
                                label: `${a.promotion.name}${a.promotion.code ? ` (${a.promotion.code})` : ''}: -${a.discountDzd.toLocaleString('en-US')} ${businessCurrency}`,
                              })),
                              promoSubtotalHtDzd: beforePromoHtDzd,
                              promoTvaRate: defaultTvaRate,
                              promoTtcDiscountDzd,
                            })
                        : undefined
                    }
                    requiresCashSession={requiresCashSession}
                    isCashSessionOpen={Boolean(openCashSession)}
                    onOpenCashSession={(floatDzd) =>
                      openPosCashSession({
                        openingFloatCentimes: Math.round(floatDzd * 100),
                        notes: 'Opened from Caisse',
                      })
                    }
                    onCharge={handleCharge}
                    onSendOrderOnly={
                      onSendOrderOnly
                        ? () =>
                            onSendOrderOnly(
                              ticketLines,
                              selectedCustomerId,
                              ticketNote,
                              clearTicket
                            )
                        : undefined
                    }
                    strings={strings}
                  />
                </div>
              </div>

              {/* Mobile Compact Sticky Checkout Summary Bar (<= 64px height) */}
              {ticketLines.length > 0 && perms.canSettleCash && (
                <div className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[62px] px-4 bg-[var(--card)] border-t border-[var(--line)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12px] text-[var(--muted)]">
                      {strings.ticketTitle} · {ticketLines.reduce((s, l) => s + l.quantity, 0)} art.
                    </div>
                    <div className="font-condensed font-bold text-[22px] leading-none tabular-nums text-[var(--ink)]">
                      {totalToPay.toLocaleString('fr-FR')} {businessCurrency}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-no-liquid="true"
                    onClick={() => handleCharge(totalToPay, 0)}
                    className="h-[42px] px-4 rounded-[11px] bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{strings.chargeCta(totalToPay.toLocaleString('fr-FR'))}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {settledTab === 'catalogue' && perms.canViewCatalogue && (
            <CatalogueStockTab
              items={catalogItems}
              canManageCatalogue={perms.canManageCatalogue}
              language={language}
              strings={strings}
              defaultTvaRate={defaultTvaRate}
              externalInspectItem={externalInspectItem}
              onClearExternalInspect={() => setExternalInspectItem(null)}
              onQuickSellItem={
                perms.canUseCaisse
                  ? (itemId) => {
                      handleAddItemById(itemId);
                      setActiveTab('caisse');
                    }
                  : undefined
              }
              extraToolbarActions={extraCatalogueToolbarActions}
              onAddCustomItem={onAddCustomCatalogItem}
              onEditCustomItem={onEditCustomCatalogItem}
              onDeleteCustomItem={onDeleteCustomCatalogItem}
              onBulkDeleteCustomItems={onBulkDeleteCustomCatalogItems}
            />
          )}

          {settledTab === 'fournisseurs' && perms.canViewSuppliers && (
            <Suspense fallback={<VerticalTabSkeleton preset="split_workspace" />}>
              <FournisseursTabLazy
                canManageSuppliers={perms.canManageSuppliers}
                language={language}
                strings={strings}
              />
            </Suspense>
          )}

          {activeVerticalTab && activeVerticalTab.renderContent()}
        </TabTransitionPanel>
      )}

      {/* Lazy Secondary Modals */}
      <Suspense fallback={null}>
        {isNoteModalOpen && (
          <TicketNoteModalLazy
            isOpen={isNoteModalOpen}
            initialNote={ticketNote}
            onClose={() => setIsNoteModalOpen(false)}
            onSave={setTicketNote}
            strings={strings}
          />
        )}

        {isQtyModalOpen && selectedLine && (
          <TicketQuantityKeypadModalLazy
            isOpen={isQtyModalOpen}
            itemName={selectedLine.item.name}
            initialQty={selectedLine.quantity}
            maxQty={
              selectedLine.item.kind === 'service' || allowNegativeStock
                ? undefined
                : selectedLine.item.stockQuantity
            }
            onClose={() => setIsQtyModalOpen(false)}
            onApply={(newQty) => {
              setTicketLines((prev) =>
                prev.map((l) =>
                  l.lineKey === selectedLine.lineKey ? { ...l, quantity: newQty } : l
                )
              );
            }}
            strings={strings}
          />
        )}

        {isReturnModalOpen && (
          <RetourRefundModalLazy
            isOpen={isReturnModalOpen}
            onClose={() => setIsReturnModalOpen(false)}
            onRefundSale={(saleId: string, reason: string, items: RefundLineRequest[]) =>
              refundSale(saleId, reason, items)
            }
            strings={strings}
          />
        )}

        {isPrintModalOpen && (
          <ThermalReceiptModalLazy
            isOpen={isPrintModalOpen}
            receipt={lastReceipt}
            branchName={currentBranch.name}
            businessName={currentBusiness?.name || account?.fullName || 'Atrium'}
            onClose={() => setIsPrintModalOpen(false)}
            strings={strings}
          />
        )}
      </Suspense>

      {isScannerOpen && (
        <UniversalCameraScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onScanCaptured={(ev) => {
            handleScanLookup(ev.raw);
            setIsScannerOpen(false);
          }}
        />
      )}

      <PinVerificationModal
        isOpen={Boolean(pendingPinAction)}
        onClose={() => setPendingPinAction(null)}
        onSuccess={() => {
          const fn = pendingPinAction;
          setPendingPinAction(null);
          fn?.();
        }}
        title={strings.pinRequiredTitle}
        description={strings.pinRequiredDesc}
      />

      {networkMode === 'offline' && (
        <span className="sr-only">
          <WifiOff size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
      )}
    </div>
  );
};
