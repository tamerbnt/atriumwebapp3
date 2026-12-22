import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveScreenTitle } from '../../../utils/screenTitles';
import { printActivePrintModal } from '../../../utils/printEngine';
import {
  ShoppingBag,
  UtensilsCrossed,
  Settings2,
  Volume2,
  VolumeX,
  LockOpen,
  Printer,
  Download,
  FileCode2,
  Share2,
  Truck,
  Package,
  Store,
  Wallet,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCrmCredentialsFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentCrmPartyLinksFromState,
  selectCurrentFormulesFromState,
  selectCurrentMembersFromState,
  selectCurrentPosCashSessionsFromState,
  selectCurrentPosFloorTablesFromState,
  selectCurrentPosKitchenOrdersFromState,
  selectCurrentProductsFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentSalesFromState,
  selectCurrentStaffFromState,
  selectCurrentWmsNegativeStockPolicyFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { computeTicketTotalsWithRewards } from '../../../utils/rewardsEngine';
import type { CheckoutRewardRedemptionDraft } from '../../common/rewards/CheckoutRewardsWidget';
import { normalizeAlgerianPhoneForCrm } from '../../../utils/crmPartyEngine';
import type {
  PosFloorTable,
  PosKitchenOrder,
  PosOrderChannel,
  PosSubRole,
  Product,
  Sale,
} from '../../../types/index';
import {
  useResolvedPrintTemplate,
  useTaxRegimeContext,
} from '../../../hooks/useOrganizationGovernance';
import {
  useBusinessCurrency,
  useIsReadOnlyAuditor,
} from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import {
  buildPosLineKey,
  canPerformPosActionBySubRole,
  snapshotPosOrderLine,
} from '../../../utils/posDepth';
import { formatMoney } from '../../../utils/rules';
import { dzdToCentimes } from '../../../utils/money';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { useTranslation } from '../../../utils/useTranslation';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { ScreenPod, useRetainedModalValue } from '../../ui/kinetic';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { PosVariantModifierModal } from './PosVariantModifierModal';
import { PosSplitTipModal } from './PosSplitTipModal';
import { PosTablesKdsPanel } from './PosTablesKdsPanel';
import { PosFinanceView } from './PosFinanceView';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import { canAccessRoute } from '../../../utils/routePermissions';
import type {
  BoutiqueCatalogItem,
  BoutiqueTicketLine,
  BoutiqueVerticalTabSpec,
} from '../../shared/boutique/boutiqueTypes';

const playBeep = (freq = 880, duration = 0.08) => {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // ignore audio failure in headless environments
  }
};

export interface PosRegisterViewProps {
  initialTab?: 'register' | 'parked' | 'floor_kds' | 'receipt_settings' | 'inventory' | 'drawer';
}

export const PosRegisterView: React.FC<PosRegisterViewProps> = ({
  initialTab = 'register',
}) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const {
    account,
    currentUser,
    products,
    categoryFormules,
    members,
    crmParties,
    crmPartyLinks,
    crmCredentials,
    rewardWallets,
    rewardsPolicy,
    staff,
    currentBranch,
    currentBusinessConfig,
    sales,
    receiptConfig,
    posCashSessions,
    posFloorTables,
    posKitchenOrders,
    activePosSubRole,
    activePosRole,
    wmsNegativeStockPolicy,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      products: selectCurrentProductsFromState(s),
      categoryFormules: selectCurrentFormulesFromState(s),
      members: selectCurrentMembersFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      staff: selectCurrentStaffFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      sales: selectCurrentSalesFromState(s),
      receiptConfig: s.receiptConfig,
      posCashSessions: selectCurrentPosCashSessionsFromState(s),
      posFloorTables: selectCurrentPosFloorTablesFromState(s),
      posKitchenOrders: selectCurrentPosKitchenOrdersFromState(s),
      activePosSubRole: (s.activePosSubRole || 'cashier') as PosSubRole,
      activePosRole: s.activePosRole || 'owner',
      wmsNegativeStockPolicy: selectCurrentWmsNegativeStockPolicyFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    processSale,
    updateReceiptConfig,
    openPosCashSession,
    setActivePosSubRole,
    upsertPosFloorTable,
    sendPosKitchenOrder,
    updatePosKitchenOrderStatus,
    transferPosOrderTable,
    voidPosKitchenOrder,
    settlePosKitchenOrder,
    recordCrmWalletEntry,
    reserveRewardRedemption,
    commitRewardRedemption,
    recordPromotionRedemptions,
  } = useAtriumActions();

  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('pos_inventory', {
        currentUser,
        accountId: account?.id,
        branchId: currentBranch?.id,
        activePosRole,
        activePosSubRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBranch?.id, activePosRole, activePosSubRole, currentBusinessConfig]
  );

  const canViewCashDrawerTab = useMemo(() => {
    if (
      activePosRole === 'waiter' ||
      activePosRole === 'kitchen' ||
      activePosRole === 'stock_manager' ||
      activePosSubRole === 'waiter' ||
      activePosSubRole === 'kitchen'
    ) {
      return false;
    }
    return canAccessRoute(
      'pos_inventory',
      {
        currentUser,
        accountId: account?.id,
        branchId: currentBranch?.id,
        activePosRole,
        businessConfig: currentBusinessConfig,
      },
      'finance'
    );
  }, [activePosRole, activePosSubRole, currentUser, account?.id, currentBranch?.id, currentBusinessConfig]);

  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'pos_inventory',
        activePosRole,
        currentBusinessConfig
      ),
    [activePosRole, currentBusinessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    currentBusinessConfig?.tradePresetId ||
      (currentBusinessConfig?.enabledModules && currentBusinessConfig.enabledModules.length > 0)
  );
  const isTablesKdsEnabledByConfig =
    (capabilities.isModuleEnabled('table_floor_plan') ||
      capabilities.isModuleEnabled('kitchen_display') ||
      !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('table_floor_plan');
  const effectiveAllowNegativeStock =
    wmsNegativeStockPolicy === 'allow' ||
    Boolean(currentBusinessConfig?.categorySettings?.allowNegativeStock);
  const posTicketTemplate = useResolvedPrintTemplate('pos_ticket', 'receipt');
  const configuredDefaultTva = taxContext.isZeroTva ? 0 : (currentBusinessConfig.defaultTvaRate ?? 19);
  const openingCashFloatDzd = Math.max(
    0,
    currentBusinessConfig?.categorySettings?.openingCashFloatDzd ?? 0
  );
  const lowStockThreshold = Math.max(
    0,
    currentBusinessConfig?.categorySettings?.lowStockThreshold ?? 10
  );
  const openCashSession = useMemo(
    () => posCashSessions.find((cs) => cs.status === 'open') || null,
    [posCashSessions]
  );

  // Vertical state preserved from POS Register
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [orderChannel, setOrderChannel] = useState<PosOrderChannel>('counter');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [activeKitchenOrderId, setActiveKitchenOrderId] = useState<string | null>(null);
  const [settlingKitchenOrder, setSettlingKitchenOrder] = useState<PosKitchenOrder | null>(null);

  // Variant / modifier / weighted modal state
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const pendingVariantCommitRef = useRef<((ov?: Partial<BoutiqueTicketLine>) => void) | null>(null);

  // Custom item modal
  const [isCustomItemModalOpen, setIsCustomItemModalOpen] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemCategory, setCustomItemCategory] = useState('General');

  // Split / Tip / Delivery modal context
  const [splitContext, setSplitContext] = useState<{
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
  } | null>(null);

  // Rich Receipt / Export modal (PNG / SVG / Share / 80mm Print)
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [lastCompletedSale, setLastCompletedSale] = useState<Sale | null>(null);
  const [shareCompletedSale, setShareCompletedSale] = useState<Sale | null>(null);
  const retainedCompletedSale = useRetainedModalValue(completedSale);

  // Imperative bridge into BoutiqueWorkspace ticket & tab
  const [injectLineTrigger, setInjectLineTrigger] = useState<{
    nonce: number;
    line?: BoutiqueTicketLine;
    lines?: BoutiqueTicketLine[];
    customerId?: string;
    note?: string;
    replaceTicket?: boolean;
  } | null>(null);

  const [externalTabRequest, setExternalTabRequest] = useState<{
    nonce: number;
    tab: string;
  } | null>(null);

  // Map Store Products + Active POS Formules -> Unified BoutiqueCatalogItem[]
  const catalogItems: BoutiqueCatalogItem[] = useMemo(() => {
    const productEntries: BoutiqueCatalogItem[] = products.map((p) => ({
      id: p.id,
      kind: 'product',
      name: p.name,
      sku: p.sku || p.id,
      barcode: p.barcode,
      category: p.category || 'General',
      priceDzd: Number(p.price?.amount || 0),
      costDzd: Number(p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount || 0) * 0.6)),
      stockQuantity: Number(p.stockQuantity || 0),
      reorderLevel: Number(p.reorderLevel ?? lowStockThreshold),
      unit: p.unit || 'pcs',
      taxRate: taxContext.isZeroTva ? 0 : (p.taxRate ?? configuredDefaultTva),
      isActive: p.isActive !== false,
      isWeighted: Boolean(p.isWeighted),
      pluCode: p.pluCode,
      branchId: p.branchId,
      facilityId: p.facilityId,
      description: p.description,
      rawProduct: p,
    }));
    const existingIds = new Set(productEntries.map((item) => item.id));
    const formuleEntries: BoutiqueCatalogItem[] = categoryFormules
      .filter((f) => f.isActive && f.priceAmount > 0 && !existingIds.has(f.id))
      .map((f) => ({
        id: f.id,
        kind: 'service',
        name: f.name,
        sku: f.code || f.id,
        category: 'Formules & Menus',
        priceDzd: Number(f.priceAmount || 0),
        costDzd: Math.round(Number(f.priceAmount || 0) * 0.5),
        stockQuantity: 9999,
        reorderLevel: 0,
        unit: f.durationUnit || 'forfait',
        taxRate: taxContext.isZeroTva ? 0 : (f.taxRate ?? configuredDefaultTva),
        isActive: true,
        description: f.description,
      }));
    return [...productEntries, ...formuleEntries];
  }, [products, categoryFormules, configuredDefaultTva, lowStockThreshold, taxContext.isZeroTva]);

  // Resolve CRM wallet (Avoir + reward credit) via link -> credential -> normalized +213 phone -> name
  const resolveCustomerPartyAndWallet = useCallback(
    (customerId: string) => {
      if (!customerId) return { party: null, walletDzd: 0 };
      const link = crmPartyLinks.find((l) => !l.deletedAt && l.entityId === customerId);
      let party = link
        ? crmParties.find((p) => p.id === link.partyId && !p.deletedAt) || null
        : null;

      if (!party) {
        const cred = crmCredentials.find(
          (c) =>
            !c.deletedAt &&
            c.status === 'active' &&
            (c.entityId === customerId || c.credentialValue === customerId || c.partyId === customerId)
        );
        if (cred) {
          party =
            (cred.partyId
              ? crmParties.find((p) => p.id === cred.partyId && !p.deletedAt)
              : undefined) ||
            crmParties.find((p) => p.id === cred.entityId && !p.deletedAt) ||
            null;
        }
      }

      const m = members.find((mem) => mem.id === customerId);
      if (!party && m?.phoneNumber) {
        const normPhone = normalizeAlgerianPhoneForCrm(m.phoneNumber);
        if (normPhone.e164) {
          party =
            crmParties.find(
              (p) =>
                !p.deletedAt &&
                (p.phoneE164 === normPhone.e164 ||
                  normalizeAlgerianPhoneForCrm(p.phoneRaw).e164 === normPhone.e164)
            ) || null;
        }
      }

      if (!party) {
        const nameLower = m?.fullName?.trim().toLowerCase();
        party =
          crmParties.find(
            (p) =>
              !p.deletedAt &&
              (p.id === customerId ||
                (nameLower && p.displayName.trim().toLowerCase() === nameLower))
          ) || null;
      }

      if (!party) return { party: null, walletDzd: 0 };
      const rewardWallet = rewardWallets.find((w) => w.partyId === party!.id && !w.deletedAt);
      const spendableCentimes = rewardWallet
        ? Math.max(0, rewardWallet.prepaidAvoirCentimes - rewardWallet.reservedAvoirCentimes)
        : Math.max(0, party.walletBalanceCentimes || 0);
      return { party, walletDzd: Math.round(spendableCentimes / 100) };
    },
    [crmPartyLinks, crmCredentials, crmParties, members, rewardWallets]
  );

  const selectedTable = useMemo(
    () => posFloorTables.find((tb) => tb.id === selectedTableId) || null,
    [posFloorTables, selectedTableId]
  );

  const handleQuickOpenCashDrawer = useCallback(
    (explicitFloatDzd?: number) => {
      if (isReadOnlyAuditor) return;
      const floatVal = typeof explicitFloatDzd === 'number' ? explicitFloatDzd : openingCashFloatDzd;
      openPosCashSession({
        openingFloatCentimes: dzdToCentimes(Math.max(0, floatVal)),
        notes: 'Opened from POS Register',
      });
    },
    [isReadOnlyAuditor, openPosCashSession, openingCashFloatDzd]
  );

  // Intercept items with variants/modifiers/weighted scale to open PosVariantModifierModal
  const resolveAddItem = useCallback(
    (item: BoutiqueCatalogItem, commit: (ov?: Partial<BoutiqueTicketLine>) => void) => {
      const prod = item.rawProduct;
      if (!prod) return false;
      const hasConfig = Boolean(
        (prod.variants && prod.variants.length > 0) ||
          (prod.modifierGroups && prod.modifierGroups.length > 0) ||
          prod.isWeighted
      );
      if (!hasConfig) return false;
      pendingVariantCommitRef.current = commit;
      setVariantPickerProduct(prod);
      return true;
    },
    []
  );

  // Listen for TopBar / Command Palette quick-add item events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onQuickAdd = (event: Event) => {
      const detail = (event as CustomEvent<{ productId?: string; productName?: string }>).detail;
      if (!detail?.productId) return;
      const item = catalogItems.find((ci) => ci.id === detail.productId);
      if (!item) return;
      setExternalTabRequest({ nonce: Date.now(), tab: 'register' });
      const commitLine = (ov?: Partial<BoutiqueTicketLine>) => {
        setInjectLineTrigger({
          nonce: Date.now(),
          line: {
            lineKey: ov?.lineKey || item.id,
            item,
            quantity: ov?.quantity ?? 1,
            lineDiscountPct: ov?.lineDiscountPct ?? 0,
            ...ov,
          },
        });
        if (soundEnabled) playBeep(920, 0.06);
      };
      if (!resolveAddItem(item, commitLine)) {
        commitLine();
      }
    };
    window.addEventListener('atrium:pos-quick-add', onQuickAdd);
    return () => window.removeEventListener('atrium:pos-quick-add', onQuickAdd);
  }, [catalogItems, resolveAddItem, soundEnabled]);

  // Custom item entry -> injects into unified ticket
  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(customItemPrice);
    if (!customItemName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      notifyModalValidationError();
      return;
    }
    const activeAccountId = account?.id?.trim();
    if (!activeAccountId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title'),
        message: t('tenant_context_missing_msg'),
      });
      return;
    }
    const id = `custom_${Date.now()}`;
    const tempProduct: Product = {
      id,
      tenantId: activeAccountId,
      facilityId: currentBranch.id,
      name: customItemName.trim(),
      description: 'Quick custom entered register item',
      price: { amount: parsedPrice, currency: businessCurrency },
      cost: { amount: Math.round(parsedPrice * 0.6), currency: businessCurrency },
      costPrice: Math.round(parsedPrice * 0.6),
      stockQuantity: 9999,
      sku: `QUICK-${Date.now().toString().slice(-4)}`,
      category: customItemCategory,
      reorderLevel: 0,
      isActive: true,
      isPinned: false,
    };
    const line: BoutiqueTicketLine = {
      lineKey: id,
      item: {
        id,
        kind: 'product',
        name: tempProduct.name,
        sku: tempProduct.sku,
        category: customItemCategory,
        priceDzd: parsedPrice,
        costDzd: Math.round(parsedPrice * 0.6),
        stockQuantity: 9999,
        reorderLevel: 0,
        isActive: true,
        rawProduct: tempProduct,
      },
      quantity: 1,
      lineDiscountPct: 0,
    };
    setInjectLineTrigger({ nonce: Date.now(), line });
    if (soundEnabled) playBeep(920, 0.06);
    setCustomItemName('');
    setCustomItemPrice('');
    setIsCustomItemModalOpen(false);
  };

  // Load KDS order into active register ticket
  const handleLoadKdsOrderIntoRegister = useCallback(
    (order: PosKitchenOrder) => {
      const rebuilt: BoutiqueTicketLine[] = order.currentItems.map((line, idx) => {
        const prod = products.find((p) => p.id === line.productId);
        const item: BoutiqueCatalogItem = prod
          ? {
              id: prod.id,
              kind: 'product',
              name: prod.name,
              sku: prod.sku || prod.id,
              barcode: prod.barcode,
              category: prod.category || 'General',
              priceDzd: prod.price.amount,
              costDzd: prod.costPrice || prod.cost?.amount || Math.round(prod.price.amount * 0.6),
              stockQuantity: prod.stockQuantity,
              reorderLevel: prod.reorderLevel ?? lowStockThreshold,
              unit: prod.unit || 'pcs',
              taxRate: taxContext.isZeroTva ? 0 : (prod.taxRate ?? configuredDefaultTva),
              isActive: prod.isActive !== false,
              isWeighted: prod.isWeighted,
              pluCode: prod.pluCode,
              rawProduct: prod,
            }
          : {
              id: line.productId,
              kind: 'product',
              name: line.productName,
              sku: line.pluCode || 'KDS',
              category: 'Cuisine',
              priceDzd: line.unitPriceDzd,
              costDzd: Math.round(line.unitPriceDzd * 0.6),
              stockQuantity: 999,
              reorderLevel: 0,
              isActive: true,
            };
        return {
          lineKey: line.lineKey || `${line.productId}_${idx}`,
          item,
          quantity: line.quantity,
          lineDiscountPct: 0,
          variantId: line.variantId,
          variantLabel: line.variantLabel,
          modifiers: line.modifiers,
          modifiersUnitDeltaDzd: line.modifiersUnitDeltaDzd,
          unitPriceOverride: line.unitPriceDzd,
          weightKg: line.weightKg,
          pluCode: line.pluCode,
          notes: line.notes,
        };
      });

      setActiveKitchenOrderId(order.id);
      setOrderChannel(order.orderChannel);
      setSelectedTableId(order.tableId || '');
      setInjectLineTrigger({
        nonce: Date.now(),
        lines: rebuilt,
        customerId: order.customerId || '',
        replaceTicket: true,
      });
      setExternalTabRequest({ nonce: Date.now(), tab: 'caisse' });
    },
    [products, configuredDefaultTva]
  );

  const handleSelectTableForRegister = useCallback(
    (tbl: PosFloorTable) => {
      setSelectedTableId(tbl.id);
      setOrderChannel('dine_in');
      const existingOrder = posKitchenOrders.find(
        (o) =>
          (o.id === tbl.currentOrderId || o.tableId === tbl.id) &&
          o.kdsStatus !== 'settled' &&
          o.kdsStatus !== 'voided'
      );
      if (existingOrder) {
        handleLoadKdsOrderIntoRegister(existingOrder);
      } else {
        setActiveKitchenOrderId(null);
        setExternalTabRequest({ nonce: Date.now(), tab: 'caisse' });
      }
    },
    [posKitchenOrders, handleLoadKdsOrderIntoRegister]
  );

  // Send ticket to Kitchen KDS (used for waiters or restaurant flow)
  const handleSendToKitchen = useCallback(
    (
      lines: BoutiqueTicketLine[],
      customerId: string,
      _note: string,
      clearTicket: () => void
    ) => {
      if (lines.length === 0) return;
      const perm = canPerformPosActionBySubRole(activePosSubRole, 'send_to_kitchen');
      if (!perm.allowed) {
        showToast({
          type: 'warning',
          title: L('Role Restricted', 'Rôle restreint', 'صلاحية مقيدة'),
          message: L(
            'Switch sub-role to Waiter or Cashier to send kitchen tickets.',
            'Passez en mode Serveur ou Caissier pour envoyer en cuisine.',
            'حوّل الدور إلى نادل أو أمين صندوق لإرسال الطلب للمطبخ.'
          ),
        });
        return;
      }
      const customer = members.find((m) => m.id === customerId);
      const snapshotItems = lines.map((l) => {
        const prod: Product = l.item.rawProduct || {
          id: l.item.id,
          tenantId: account?.id || '',
          facilityId: currentBranch.id,
          name: l.item.name,
          description: l.item.category,
          price: { amount: l.item.priceDzd, currency: businessCurrency },
          cost: { amount: l.item.costDzd, currency: businessCurrency },
          costPrice: l.item.costDzd,
          stockQuantity: l.item.stockQuantity,
          sku: l.item.sku,
          category: l.item.category,
          reorderLevel: l.item.reorderLevel,
          isActive: true,
          isPinned: false,
        };
        const variant = l.variantId
          ? prod.variants?.find((v) => v.id === l.variantId)
          : undefined;
        return snapshotPosOrderLine({
          product: prod,
          quantity: l.quantity,
          variant,
          modifiers: l.modifiers,
          weightKg: l.weightKg,
          notes: l.notes,
        });
      });

      const discDzd = lines.reduce((sum, l) => {
        const unitP =
          l.unitPriceOverride ??
          Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
        const g = unitP * l.quantity;
        return (
          sum +
          Math.round((g * (l.lineDiscountPct || 0)) / 100) +
          (l.lineDiscountFixedDzd || 0)
        );
      }, 0);

      const order = sendPosKitchenOrder({
        orderId: activeKitchenOrderId || undefined,
        orderChannel: selectedTableId ? 'dine_in' : orderChannel,
        tableId: selectedTableId || undefined,
        customerId: customerId || undefined,
        customerName: customer?.fullName,
        customerPhone: customer?.phoneNumber,
        discountDzd: discDzd,
        items: snapshotItems,
      });
      if (soundEnabled) playBeep(1040, 0.12);
      showToast({
        type: 'success',
        title: L('Sent to Kitchen (KDS)', 'Envoyé en Cuisine (KDS)', 'تم الإرسال للمطبخ'),
        message: `${order.orderNumber} · v${order.revision}`,
      });
      clearTicket();
      setActiveKitchenOrderId(null);
      setExternalTabRequest({ nonce: Date.now(), tab: 'tables_kds' });
    },
    [
      activePosSubRole,
      members,
      account?.id,
      currentBranch.id,
      activeKitchenOrderId,
      selectedTableId,
      orderChannel,
      sendPosKitchenOrder,
      soundEnabled,
    ]
  );

  // Confirm Split / Tip / Delivery / Avoir checkout
  const handleSplitTipConfirm = (payload: {
    paymentMethod: 'Cash' | 'Card' | 'MemberBalance' | 'BankTransfer' | 'Split' | 'Credit';
    payments?: any[];
    tipAmount: number;
    orderChannel: PosOrderChannel;
    deliveryAddress?: string;
    deliveryCourier?: string;
    deliveryFee: number;
    amountTendered: number;
    changeGiven: number;
    cashierName: string;
    customerPhone?: string;
    notes?: string;
    rewardsRedemption?: CheckoutRewardRedemptionDraft;
    promoRedemptions?: {
      appliedPromotions: Array<{ promotionId: string; discountDzd: number }>;
      orderSubtotalHtDzd: number;
      tvaRate: number;
      totalDiscountTtcDzd: number;
    };
  }) => {
    const preRedemption = payload.rewardsRedemption;
    let reservedRedemptionId: string | undefined;

    if (preRedemption && preRedemption.totalDiscountDzd > 0) {
      const targetPartyId =
        preRedemption.resolvedPartyId ||
        resolveCustomerPartyAndWallet(
          splitContext?.customerId || settlingKitchenOrder?.customerId || ''
        ).party?.id;
      if (targetPartyId) {
        const res = reserveRewardRedemption({
          partyId: targetPartyId,
          sourceDocType: 'pos_sale',
          sourceDocId: settlingKitchenOrder?.id || `pos_${Date.now()}`,
          avoirCentimes: dzdToCentimes(preRedemption.avoirDzd),
          creditCentimes: dzdToCentimes(preRedemption.creditDzd),
          points: preRedemption.pointsSpent,
          voucherId: preRedemption.voucherId,
        });
        if (!res.ok) {
          showToast({
            type: 'warning',
            title: L('Reward Redemption Failed', 'Échec déduction fidélité', 'فشل خصم المكافأة'),
            message: res.errorMessage,
          });
          return;
        }
        reservedRedemptionId = res.redemption.id;
      }
    }

    if (settlingKitchenOrder) {
      const kdsPromoTtc = payload.promoRedemptions?.totalDiscountTtcDzd || 0;
      const res = settlePosKitchenOrder({
        orderId: settlingKitchenOrder.id,
        paymentMethod: payload.paymentMethod,
        discountDzd:
          settlingKitchenOrder.discountCentimes / 100 +
          kdsPromoTtc +
          (preRedemption?.totalDiscountDzd || 0),
        tipDzd: payload.tipAmount,
        payments: payload.payments,
        amountTendered: payload.amountTendered,
        changeGiven: payload.changeGiven,
        customerPhone: payload.customerPhone,
        rewardRedemptionId: reservedRedemptionId,
        partyId: preRedemption?.resolvedPartyId,
      });
      if (res.success && res.sale) {
        if (payload.promoRedemptions && payload.promoRedemptions.appliedPromotions.length > 0) {
          recordPromotionRedemptions({
            appliedPromotions: payload.promoRedemptions.appliedPromotions,
            sourceType: 'pos_sale',
            sourceId: res.sale.id,
            partyId: preRedemption?.resolvedPartyId || activeSplitPartyId,
            customerName: settlingKitchenOrder.customerName || t('shop_receipt_walkin'),
            orderSubtotalHtDzd: payload.promoRedemptions.orderSubtotalHtDzd,
            tvaRate: payload.promoRedemptions.tvaRate,
          });
        }
        if (soundEnabled) playBeep(1200, 0.15);
        setCompletedSale(res.sale);
        setLastCompletedSale(res.sale);
      }
      setSettlingKitchenOrder(null);
      return;
    }

    if (!splitContext) return;
    const customer = members.find((m) => m.id === splitContext.customerId);
    const { party: customerParty, walletDzd } = resolveCustomerPartyAndWallet(
      splitContext.customerId
    );
    const activeTable = posFloorTables.find((tb) => tb.id === selectedTableId);

    const saleItems = splitContext.lines.map((l) => {
      const prod: Product = l.item.rawProduct || {
        id: l.item.id,
        tenantId: account?.id || '',
        facilityId: currentBranch.id,
        name: l.item.name,
        description: l.item.category,
        price: { amount: l.item.priceDzd, currency: businessCurrency },
        cost: { amount: l.item.costDzd, currency: businessCurrency },
        costPrice: l.item.costDzd,
        stockQuantity: l.item.stockQuantity,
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
      const lineDisc =
        Math.round((g * (l.lineDiscountPct || 0)) / 100) +
        (l.lineDiscountFixedDzd || 0);
      return {
        product: prod,
        quantity: l.quantity,
        discount: lineDisc,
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

    const rewardDiscDzd = preRedemption?.totalDiscountDzd || 0;
    const recomputedTotals =
      rewardDiscDzd > 0
        ? computeTicketTotalsWithRewards({
            lines: splitContext.lines.map((l) => {
              const unitP =
                l.unitPriceOverride ??
                Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
              const g = unitP * l.quantity;
              const lineDisc =
                Math.round((g * (l.lineDiscountPct || 0)) / 100) +
                (l.lineDiscountFixedDzd || 0);
              return {
                grossDzd: g,
                lineDiscountDzd: lineDisc,
                taxRatePercent: l.item.taxRate ?? configuredDefaultTva,
              };
            }),
            ticketDiscountPct: 0,
            rewardDiscountDzd: rewardDiscDzd,
            taxDiscountMode: rewardsPolicy.taxDiscountMode,
          })
        : null;

    const sale = processSale(
      saleItems,
      payload.paymentMethod,
      splitContext.customerId || undefined,
      [
        payload.notes?.trim(),
        splitContext.promoTtcDiscountDzd && splitContext.promoTtcDiscountDzd > 0
          ? `Promotions: -${splitContext.promoTtcDiscountDzd} ${businessCurrency}`
          : '',
        rewardDiscDzd > 0
          ? `Rewards/Avoir: -${rewardDiscDzd} ${businessCurrency}${preRedemption?.voucherCode ? ` (${preRedemption.voucherCode})` : ''}`
          : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
      {
        subtotal: splitContext.subtotal,
        discount: splitContext.discountAmount + rewardDiscDzd,
        discountAmount: splitContext.discountAmount + rewardDiscDzd,
        taxAmount: recomputedTotals ? recomputedTotals.taxAmountDzd : splitContext.taxAmount,
        taxIncluded: true,
        tipAmount: payload.tipAmount,
        orderChannel: payload.orderChannel,
        tableId: activeTable?.id,
        tableLabel: activeTable?.label,
        deliveryAddress: payload.deliveryAddress,
        deliveryCourier: payload.deliveryCourier,
        deliveryFee: payload.deliveryFee,
        payments: payload.payments,
        amountTendered: payload.amountTendered,
        changeGiven: payload.changeGiven,
        cashierName: payload.cashierName,
        customerPhone: payload.customerPhone || customer?.phoneNumber,
        customerName: customer?.fullName || t('shop_receipt_walkin'),
        partyId: customerParty?.id || preRedemption?.resolvedPartyId,
        rewardRedemptionId: reservedRedemptionId,
      }
    );

    if (splitContext.promoApplied && splitContext.promoApplied.length > 0) {
      recordPromotionRedemptions({
        appliedPromotions: splitContext.promoApplied.map((p) => ({
          promotionId: p.promotionId,
          discountDzd: p.discountDzd,
        })),
        sourceType: 'pos_sale',
        sourceId: sale?.id || `pos_split_${Date.now()}`,
        partyId: customerParty?.id || preRedemption?.resolvedPartyId,
        customerName: customer?.fullName || t('shop_receipt_walkin'),
        orderSubtotalHtDzd: splitContext.promoSubtotalHtDzd ?? splitContext.subtotal,
        tvaRate: splitContext.promoTvaRate ?? configuredDefaultTva,
      });
    }

    if (customerParty) {
      const requestedWalletDzd =
        payload.paymentMethod === 'MemberBalance'
          ? Math.min(walletDzd, sale?.totalAmount || splitContext.totalToPay)
          : payload.paymentMethod === 'Split' && payload.payments
          ? Math.min(
              walletDzd,
              payload.payments
                .filter((p) => p.method === 'MemberBalance' && p.amount > 0)
                .reduce((s, p) => s + Number(p.amount || 0), 0)
            )
          : 0;
      if (requestedWalletDzd > 0) {
        const docId = sale?.id || `pos_split_${Date.now()}`;
        const reserveRes = reserveRewardRedemption({
          partyId: customerParty.id,
          sourceDocType: 'pos_sale',
          sourceDocId: docId,
          avoirCentimes: dzdToCentimes(requestedWalletDzd),
        });
        if (reserveRes.ok) {
          commitRewardRedemption(reserveRes.redemption.id);
        } else {
          recordCrmWalletEntry({
            partyId: customerParty.id,
            entryType: 'credit_spend',
            amountDzd: requestedWalletDzd,
            referenceDocId: sale?.id,
            note:
              payload.paymentMethod === 'Split'
                ? 'Règlement mixte POS (part Avoir)'
                : 'Règlement POS par Avoir client',
          });
        }
      }
    }

    if (soundEnabled) playBeep(1200, 0.15);
    if (sale) {
      setCompletedSale(sale);
      setLastCompletedSale(sale);
    }
    splitContext.clearTicket();
    setActiveKitchenOrderId(null);
    setSelectedTableId('');
    setSplitContext(null);
  };

  // Vertical Tabs: Tables & KDS + Paramètres Ticket (role-gated)
  const verticalTabs: BoutiqueVerticalTabSpec[] = useMemo(() => {
    const tabs: BoutiqueVerticalTabSpec[] = [];
    if (perms.canViewTablesKds && isTablesKdsEnabledByConfig) {
      const activeKdsCount = posKitchenOrders.filter(
        (o) => o.kdsStatus !== 'settled' && o.kdsStatus !== 'voided'
      ).length;
      tabs.push({
        id: 'tables_kds',
        label: L('Tables & KDS', 'Tables & KDS', 'الطاولات والمطبخ'),
        icon: <UtensilsCrossed size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: activeKdsCount > 0 ? activeKdsCount : undefined,
        renderContent: () => (
          <PosTablesKdsPanel
            floorTables={posFloorTables}
            kitchenOrders={posKitchenOrders}
            activeSubRole={activePosSubRole}
            selectedTableId={selectedTableId}
            isViewOnly={isReadOnlyAuditor}
            onSelectTableForRegister={handleSelectTableForRegister}
            onUpsertFloorTable={upsertPosFloorTable}
            onUpdateKdsStatus={updatePosKitchenOrderStatus}
            onTransferTable={transferPosOrderTable}
            onLoadOrderIntoRegister={handleLoadKdsOrderIntoRegister}
            onOpenSettleOrder={(order) => setSettlingKitchenOrder(order)}
            onVoidKitchenOrder={voidPosKitchenOrder}
          />
        ),
      });
    }

    if (perms.canEditReceiptSettings) {
      tabs.push({
        id: 'receipt_settings',
        label: L('Receipt Settings', 'Paramètres Ticket', 'إعدادات الوصل'),
        icon: <Settings2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => {
          const latestSale = sales[0];
          const previewLines = latestSale
            ? (latestSale.items || []).map((it, idx) => ({
                key: `${it.productId}_${idx}`,
                label: `${it.quantity}x ${it.productName}`,
                amount: it.totalPrice,
              }))
            : [
                {
                  key: 'sample_1',
                  label: L('1x Sample Item', '1x Article Exemple', '1x منتج نموذجي'),
                  amount: 1000,
                },
              ];
          const previewSubtotal = latestSale
            ? Number(latestSale.subtotal ?? latestSale.totalAmount ?? 0)
            : 1000;
          const previewTax = latestSale
            ? Number(latestSale.taxAmount ?? 0)
            : Math.round(1000 * (configuredDefaultTva / 100));
          const previewTotal = latestSale
            ? Number(latestSale.totalAmount ?? 0)
            : previewSubtotal + (receiptConfig.showTaxBreakdown ? previewTax : 0);
          const previewReceiptNumber = latestSale
            ? `#${latestSale.id.slice(-8).toUpperCase()}`
            : t('shop_receipt_sample_num');

          return (
            <ScreenPod>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-5 bg-[var(--card)] sq-elev-card space-y-4"
                >
                  <h2 className="t-card font-semibold text-[var(--ink)]">
                    {t('shop_receipt_branding_title')}
                  </h2>
                  <div className="space-y-3 t-cap">
                    <LabelInput
                      field="StoreTitle"
                      label={t('shop_field_store_title')}
                      value={receiptConfig.headerTitle}
                      onChange={(v) => updateReceiptConfig({ headerTitle: v })}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="Tagline"
                      label={t('shop_field_tagline')}
                      value={receiptConfig.subHeader || ''}
                      onChange={(v) => updateReceiptConfig({ subHeader: v })}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <LabelInput
                        field="Phone"
                        label={t('shop_field_phone')}
                        value={receiptConfig.phone || ''}
                        onChange={(v) => updateReceiptConfig({ phone: v })}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                      <LabelInput
                        field="TaxId"
                        label={t('shop_field_tax_id')}
                        value={receiptConfig.taxId || ''}
                        onChange={(v) => updateReceiptConfig({ taxId: v })}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <LabelInput
                      field="Address"
                      label={t('shop_field_address')}
                      value={receiptConfig.address || ''}
                      onChange={(v) => updateReceiptConfig({ address: v })}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="Footer"
                      label={t('shop_field_footer')}
                      value={receiptConfig.footerMessage || ''}
                      onChange={(v) => updateReceiptConfig({ footerMessage: v })}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <div className="pt-2 space-y-2">
                      <div
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--chip)]"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                      >
                        <span className="t-cap font-semibold text-[var(--ink)]/80">
                          {t('shop_toggle_tax')}
                        </span>
                        <LiveSwitch
                          checked={receiptConfig.showTaxBreakdown}
                          onCheckedChange={(checked) =>
                            updateReceiptConfig({ showTaxBreakdown: checked })
                          }
                          aria-label={t('shop_toggle_tax')}
                        />
                      </div>
                      <div
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--chip)]"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                      >
                        <span className="t-cap font-semibold text-[var(--ink)]/80">
                          {t('shop_toggle_cashier')}
                        </span>
                        <LiveSwitch
                          checked={receiptConfig.showCashier}
                          onCheckedChange={(checked) =>
                            updateReceiptConfig({ showCashier: checked })
                          }
                          aria-label={t('shop_toggle_cashier')}
                        />
                      </div>
                      <div
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--chip)]"
                        data-sq="ctl-sm"
                        data-sq-border="none"
                      >
                        <span className="t-cap font-semibold text-[var(--ink)]/80">
                          {t('shop_toggle_barcode')}
                        </span>
                        <LiveSwitch
                          checked={receiptConfig.showBarcode}
                          onCheckedChange={(checked) =>
                            updateReceiptConfig({ showBarcode: checked })
                          }
                          aria-label={t('shop_toggle_barcode')}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-5 bg-[var(--card)] sq-elev-card flex flex-col items-center"
                >
                  <div className="mb-3 t-small font-semibold text-[var(--muted)]">
                    {t('shop_preview_title')}
                  </div>
                  <div className="w-[300px] bg-white text-black p-5 shadow-xl tabular-nums t-cap leading-relaxed border-t-4 border-[var(--pri)]">
                    <div className="text-center space-y-1 pb-3 border-b border-dashed border-black/[0.22]">
                      <div className="t-card font-semibold">{receiptConfig.headerTitle}</div>
                      {receiptConfig.subHeader && (
                        <div className="t-cap text-black/75">{receiptConfig.subHeader}</div>
                      )}
                      {receiptConfig.address && (
                        <div className="t-cap text-black/55">{receiptConfig.address}</div>
                      )}
                      {receiptConfig.phone && (
                        <div className="t-cap text-black/55">Tel: {receiptConfig.phone}</div>
                      )}
                      {receiptConfig.taxId && (
                        <div className="t-small font-semibold text-black/75 pt-0.5">
                          {receiptConfig.taxId}
                        </div>
                      )}
                    </div>
                    <div className="py-2 t-cap border-b border-dashed border-black/[0.22] space-y-0.5">
                      <div className="flex justify-between">
                        <span>{previewReceiptNumber}</span>
                        <span>{new Date().toLocaleDateString()}</span>
                      </div>
                      {receiptConfig.showCashier && (
                        <div className="flex justify-between">
                          <span>{currentUser?.fullName || 'Caisse'}</span>
                          <span>{new Date().toLocaleTimeString()}</span>
                        </div>
                      )}
                    </div>
                    <div className="py-2 space-y-1.5 border-b border-dashed border-black/[0.22]">
                      {previewLines.map((line) => (
                        <div key={line.key} className="flex justify-between gap-2">
                          <span className="truncate">{line.label}</span>
                          <span className="shrink-0">{formatMoney(line.amount, businessCurrency)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="py-2 space-y-1 border-b border-dashed border-black/[0.22]">
                      <div className="flex justify-between">
                        <span>{t('shop_receipt_subtotal_header')}</span>
                        <span>{formatMoney(previewSubtotal, businessCurrency)}</span>
                      </div>
                      {receiptConfig.showTaxBreakdown && (
                        <div className="flex justify-between t-cap text-black/75">
                          <span>{t('shop_receipt_vat_header')}</span>
                          <span>{formatMoney(previewTax, businessCurrency)}</span>
                        </div>
                      )}
                      <div className="flex justify-between t-label font-semibold pt-1">
                        <span>{t('shop_receipt_total_due_header')}</span>
                        <span>{formatMoney(previewTotal, businessCurrency)}</span>
                      </div>
                    </div>
                    <div className="pt-3 text-center space-y-2">
                      {receiptConfig.showBarcode && (
                        <div className="flex flex-col items-center gap-1.5">
                          <StandardBarcodeSvg
                            value={
                              previewReceiptNumber.replace(/[^A-Za-z0-9_-]/g, '') || 'POS-RECEIPT'
                            }
                            format="code128"
                            height={24}
                            className="w-40 h-6 mx-auto"
                          />
                          <IsoQrSvg
                            value={buildVerificationUrl(`ATRIUM:INV:${previewReceiptNumber}`)}
                            sizePx={48}
                            className="w-12 h-12 mx-auto"
                          />
                        </div>
                      )}
                      <div className="t-small font-semibold text-black">
                        {receiptConfig.footerMessage || t('shop_receipt_default_footer')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </ScreenPod>
          );
        },
      });
    }

    if (canViewCashDrawerTab) {
      tabs.push({
        id: 'drawer',
        label: L('Drawer & Z', 'Caisse & Z', 'الدرج والتقرير'),
        icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => <PosFinanceView embedded />,
      });
    }

    return tabs;
  }, [
    perms.canViewTablesKds,
    isTablesKdsEnabledByConfig,
    isReadOnlyAuditor,
    perms.canEditReceiptSettings,
    canViewCashDrawerTab,
    posFloorTables,
    posKitchenOrders,
    activePosSubRole,
    selectedTableId,
    handleSelectTableForRegister,
    upsertPosFloorTable,
    updatePosKitchenOrderStatus,
    transferPosOrderTable,
    handleLoadKdsOrderIntoRegister,
    voidPosKitchenOrder,
    sales,
    configuredDefaultTva,
    receiptConfig,
    updateReceiptConfig,
    currentUser?.fullName,
    t,
  ]);

  const mappedInitialTab = useMemo(() => {
    if (initialTab === 'floor_kds') return 'tables_kds';
    if (initialTab === 'receipt_settings') return 'receipt_settings';
    if (initialTab === 'inventory') return 'catalogue';
    if (initialTab === 'drawer' && canViewCashDrawerTab) return 'drawer';
    return 'caisse';
  }, [initialTab, canViewCashDrawerTab]);

  const lastMappedInitialTabRef = useRef(mappedInitialTab);
  useEffect(() => {
    if (lastMappedInitialTabRef.current !== mappedInitialTab) {
      lastMappedInitialTabRef.current = mappedInitialTab;
      setExternalTabRequest({ nonce: Date.now(), tab: mappedInitialTab });
    }
  }, [mappedInitialTab]);

  const headerSecondaryActions = (
    <div className="flex items-center gap-2 flex-wrap">
      {perms.canViewTablesKds && isTablesKdsEnabledByConfig && !isReadOnlyAuditor && (
        <LiveSegmentedControl
          size="sm"
          value={activePosSubRole}
          onChange={(val) => {
            const nextRole = val as PosSubRole;
            setActivePosSubRole(nextRole);
            if (nextRole === 'kitchen') {
              setExternalTabRequest({ nonce: Date.now(), tab: 'tables_kds' });
            } else {
              setExternalTabRequest({ nonce: Date.now(), tab: 'caisse' });
            }
          }}
          options={[
            { value: 'cashier', label: L('Cashier', 'Caissier', 'كاشير') },
            { value: 'waiter', label: L('Waiter', 'Serveur', 'نادل') },
            { value: 'kitchen', label: L('Kitchen', 'Cuisine', 'مطبخ') },
          ]}
        />
      )}

      {!openCashSession ? (
        !isReadOnlyAuditor && (
          <AtriumButton
            variant="secondary"
            size="sm"
            onClick={() => handleQuickOpenCashDrawer(openingCashFloatDzd)}
            icon={<LockOpen size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {L('Open Drawer', 'Ouvrir Caisse', 'فتح الدرج')}
          </AtriumButton>
        )
      ) : (
        <span
          data-sq="ctl-sm"
          data-sq-border="solid"
          className="h-8 px-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold bg-[var(--ok-bg)] text-[var(--ok-fg)]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          <span>{L('Drawer Open', 'Caisse ouverte', 'الدرج مفتوح')}</span>
        </span>
      )}

      {lastCompletedSale && (
        <AtriumButton
          variant="outline"
          size="sm"
          onClick={() => setCompletedSale(lastCompletedSale)}
          icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
        >
          {L('Last Ticket', 'Dernier Ticket', 'آخر وصل')}
        </AtriumButton>
      )}

      <button
        type="button"
        data-no-liquid="true"
        onClick={() => setSoundEnabled((s) => !s)}
        data-sq="ctl-sm"
        data-sq-border="solid"
        className="w-8 h-8 flex items-center justify-center bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
        aria-label={soundEnabled ? 'Mute POS sound' : 'Enable POS sound'}
      >
        {soundEnabled ? <Volume2 size={16} strokeWidth={2} aria-hidden="true" /> : <VolumeX size={16} strokeWidth={2} aria-hidden="true" />}
      </button>
    </div>
  );

  const extraRegisterHeaderSlot = (
    <div className="space-y-2">
      <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact />
      {perms.canViewTablesKds && isTablesKdsEnabledByConfig && (
        <div className="flex items-center justify-between gap-2 flex-wrap px-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <LiveSegmentedControl
              size="sm"
              value={orderChannel}
              onChange={(v) => setOrderChannel(v as PosOrderChannel)}
              options={[
                { value: 'counter', label: L('Counter', 'Comptoir', 'كاونتر'), icon: <Store size={16} strokeWidth={2} aria-hidden="true" /> },
                { value: 'dine_in', label: L('Dine-In', 'Sur place', 'صالة'), icon: <UtensilsCrossed size={16} strokeWidth={2} aria-hidden="true" /> },
                { value: 'takeaway', label: L('Takeaway', 'À emporter', 'سفري'), icon: <Package size={16} strokeWidth={2} aria-hidden="true" /> },
                { value: 'delivery', label: L('Delivery', 'Livraison', 'توصيل'), icon: <Truck size={16} strokeWidth={2} aria-hidden="true" /> },
              ]}
            />
            {selectedTable && (
              <span
                data-sq="ctl-sm"
                data-sq-border="solid"
                className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold bg-[var(--atr-hl)] text-[var(--brand-text)]"
              >
                <UtensilsCrossed size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>{selectedTable.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTableId('');
                    setActiveKitchenOrderId(null);
                  }}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const canSendKitchen =
    !isReadOnlyAuditor &&
    isTablesKdsEnabledByConfig &&
    canPerformPosActionBySubRole(activePosSubRole, 'send_to_kitchen').allowed;

  const activeSplitResolved = resolveCustomerPartyAndWallet(
    splitContext?.customerId || settlingKitchenOrder?.customerId || ''
  );
  const activeSplitWallet = activeSplitResolved.walletDzd;
  const activeSplitPartyId = activeSplitResolved.party?.id || null;

  return (
    <>
      <BoutiqueWorkspace
        category="pos_inventory"
        headerTitle={resolveScreenTitle('pos_inventory', 'shop', language)}
        headerSubtitle={currentBranch?.name}
        headerIcon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
        headerSecondaryActions={headerSecondaryActions}
        catalogItems={catalogItems}
        initialTab={mappedInitialTab}
        verticalTabs={verticalTabs}
        extraRegisterHeaderSlot={extraRegisterHeaderSlot}
        onOpenCustomItem={
          !isReadOnlyAuditor && perms.canUseCaisse ? () => setIsCustomItemModalOpen(true) : undefined
        }
        customItemLabel={t('shop_custom_btn_add')}
        supportExtendedMethods={true}
        requiresCashSession={true}
        onOpenSplitModal={(args) => setSplitContext(args)}
        resolveAddItem={resolveAddItem}
        onSaleCompleted={(sale) => {
          if (soundEnabled) playBeep(1200, 0.14);
          if (sale) setLastCompletedSale(sale);
          setActiveKitchenOrderId(null);
          setSelectedTableId('');
        }}
        onSendOrderOnly={canSendKitchen ? handleSendToKitchen : undefined}
        orderChannel={orderChannel}
        tableId={selectedTable?.id}
        tableLabel={selectedTable?.label}
        injectLineTrigger={injectLineTrigger}
        externalTabRequest={externalTabRequest}
      />

      {/* Quick Custom Item Modal */}
      <Modal
        isOpen={isCustomItemModalOpen}
        onClose={() => setIsCustomItemModalOpen(false)}
        title={t('shop_custom_modal_title')}
      >
        <form onSubmit={handleAddCustomItem} className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'}>
          <LabelInput
            field="CustomItemName"
            label={t('shop_custom_name')}
            required
            value={customItemName}
            onChange={setCustomItemName}
            placeholder="e.g. Special Order"
            width="100%"
            height={40}
            corner={12}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="CustomPrice"
              label={t('shop_custom_price')}
              type="number"
              placeholder="1000"
              required
              value={customItemPrice}
              onChange={setCustomItemPrice}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="CustomCategory"
              label={t('shop_custom_category')}
              value={customItemCategory}
              onChange={setCustomItemCategory}
              placeholder="General"
              width="100%"
              height={40}
              corner={12}
            />
          </div>
          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsCustomItemModalOpen(false)}
            >
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {t('shop_custom_btn_add')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Variant / Modifier / Scale Modal */}
      <PosVariantModifierModal
        isOpen={Boolean(variantPickerProduct)}
        onClose={() => {
          setVariantPickerProduct(null);
          pendingVariantCommitRef.current = null;
        }}
        product={variantPickerProduct}
        allowNegativeStock={effectiveAllowNegativeStock}
        onConfirm={(sel) => {
          const lineKey = buildPosLineKey({
            productId: sel.product.id,
            variantId: sel.variant?.id,
            modifiers: sel.modifiers,
            pluCode: sel.product.pluCode,
          });
          pendingVariantCommitRef.current?.({
            lineKey,
            variantId: sel.variant?.id,
            variantLabel: sel.variant?.label,
            modifiers: sel.modifiers,
            modifiersUnitDeltaDzd: sel.modifiersUnitDeltaDzd,
            unitPriceOverride: sel.unitPriceDzd,
            weightKg: sel.weightKg,
            quantity: sel.quantity,
            notes: sel.notes,
          });
          if (soundEnabled) playBeep(920, 0.06);
          pendingVariantCommitRef.current = null;
          setVariantPickerProduct(null);
        }}
      />

      {/* Split / Tip / Delivery / Avoir Wallet Modal */}
      <PosSplitTipModal
        isOpen={Boolean(splitContext || settlingKitchenOrder)}
        onClose={() => {
          setSplitContext(null);
          setSettlingKitchenOrder(null);
        }}
        subtotalDzd={
          settlingKitchenOrder
            ? settlingKitchenOrder.subtotalCentimes / 100
            : splitContext?.subtotal || 0
        }
        discountDzd={
          settlingKitchenOrder
            ? settlingKitchenOrder.discountCentimes / 100
            : splitContext?.discountAmount || 0
        }
        taxDzd={settlingKitchenOrder ? 0 : splitContext?.taxAmount || 0}
        taxIncluded={!settlingKitchenOrder}
        orderChannel={
          settlingKitchenOrder ? settlingKitchenOrder.orderChannel : orderChannel
        }
        onOrderChannelChange={setOrderChannel}
        tableLabel={settlingKitchenOrder?.tableLabel || selectedTable?.label}
        initialCustomerPhone={
          settlingKitchenOrder?.customerPhone ||
          members.find((m) => m.id === splitContext?.customerId)?.phoneNumber
        }
        customerPartyId={activeSplitPartyId}
        initialDeliveryAddress={settlingKitchenOrder?.deliveryAddress}
        initialDeliveryCourier={settlingKitchenOrder?.deliveryCourier}
        initialDeliveryFeeDzd={
          settlingKitchenOrder ? settlingKitchenOrder.deliveryFeeCentimes / 100 : 0
        }
        hasCustomerSelected={Boolean(
          splitContext?.customerId || settlingKitchenOrder?.customerId
        )}
        walletBalanceDzd={activeSplitWallet}
        hasOpenCashSession={Boolean(openCashSession)}
        onQuickOpenCashDrawer={handleQuickOpenCashDrawer}
        staff={staff}
        branchId={currentBranch?.id}
        customerName={
          settlingKitchenOrder?.customerName ||
          members.find((m) => m.id === splitContext?.customerId)?.fullName
        }
        tvaRate={configuredDefaultTva}
        itemIds={
          settlingKitchenOrder
            ? settlingKitchenOrder.currentItems.map((it) => it.productId)
            : (splitContext?.lines || []).map((l) => l.item.id)
        }
        alreadyAppliedPromoSummary={splitContext?.promoApplied?.map((p) => p.label)}
        itemTotalsForByItems={
          settlingKitchenOrder
            ? settlingKitchenOrder.currentItems.map((it) => ({
                id: it.lineKey,
                label: `${it.quantity}× ${it.productName}`,
                itemTotalDzd: it.lineTotalDzd,
              }))
            : (splitContext?.lines || []).map((l, idx) => {
                const unitP =
                  l.unitPriceOverride ??
                  Math.max(0, l.item.priceDzd + (l.modifiersUnitDeltaDzd || 0));
                const g = unitP * l.quantity;
                const d =
                  Math.round((g * (l.lineDiscountPct || 0)) / 100) +
                  (l.lineDiscountFixedDzd || 0);
                return {
                  id: l.lineKey || `${l.item.id}-${idx}`,
                  label: `${l.quantity}× ${l.item.name}`,
                  itemTotalDzd: Math.max(0, g - d),
                };
              })
        }
        onConfirm={handleSplitTipConfirm}
      />

      {/* Rich Receipt + PNG / SVG / Share Modal */}
      <Modal
        isOpen={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title={t('shop_sale_success_title')}
        isPrintModal={Boolean(completedSale)}
      >
        {retainedCompletedSale &&
          (() => {
            const receiptCode = retainedCompletedSale.id.slice(-8).toUpperCase();
            const receiptQr = buildVerificationUrl(`ATRIUM:INV:${retainedCompletedSale.id}`);
            return (
              <div className="space-y-4" dir="ltr">
                <div className="sq-elev-card mx-auto max-w-[340px] print:max-w-none print:shadow-none">
                  <div
                    id="pos-thermal-receipt-container"
                    data-sq="card"
                    data-sq-border="solid"
                    className="printable-document print-format-80mm bg-white text-black p-4 print:p-0 [--sq-stroke:rgba(23,19,15,0.12)] print:border-0 tabular-nums t-cap leading-relaxed"
                  >
                    <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-black/[0.22]">
                      <div className="t-label font-semibold">{receiptConfig.headerTitle}</div>
                      {receiptConfig.subHeader && (
                        <div className="t-cap text-black/75">{receiptConfig.subHeader}</div>
                      )}
                      {receiptConfig.address && (
                        <div className="t-cap text-black/55">{receiptConfig.address}</div>
                      )}
                      {receiptConfig.phone && (
                        <div className="t-cap text-black/55">Tel: {receiptConfig.phone}</div>
                      )}
                      {receiptConfig.taxId && (
                        <div className="t-small font-semibold text-black/75">
                          {receiptConfig.taxId}
                        </div>
                      )}
                    </div>
                    <div className="py-2 t-cap border-b border-dashed border-black/[0.22] space-y-0.5">
                      <div className="flex justify-between">
                        <span>RECEIPT: #{receiptCode}</span>
                        <span>{new Date(retainedCompletedSale.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>CASHIER: {retainedCompletedSale.cashierName || 'Cashier'}</span>
                        <span>{new Date(retainedCompletedSale.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                    <div className="py-2 space-y-1 border-b border-dashed border-black/[0.22] t-cap">
                      {retainedCompletedSale.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            {it.quantity}x {it.productName}
                          </span>
                          <span className="font-semibold">{formatMoney(it.totalPrice, businessCurrency)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="py-2 space-y-1 border-b border-dashed border-black/[0.22]">
                      <div className="flex justify-between t-label font-semibold pt-1">
                        <span>TOTAL PAYÉ</span>
                        <span>{formatMoney(retainedCompletedSale.totalAmount, businessCurrency)}</span>
                      </div>
                    </div>
                    <div className="pt-2 text-center space-y-2">
                      {taxContext.isIfu && (
                        <div className="text-[10px] font-semibold text-black/75">
                          Régime IFU — TVA non applicable (0 %)
                        </div>
                      )}
                      {receiptConfig.showBarcode && posTicketTemplate.showQr !== false && (
                        <div className="flex flex-col items-center gap-1.5">
                          <StandardBarcodeSvg
                            value={receiptCode}
                            format="code128"
                            height={24}
                            className="w-40 h-6 mx-auto"
                          />
                          <IsoQrSvg value={receiptQr} sizePx={56} className="w-14 h-14 mx-auto" />
                        </div>
                      )}
                      <div className="t-small font-semibold">
                        {posTicketTemplate.footerNote || receiptConfig.footerMessage || t('shop_receipt_default_footer')}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-end gap-2 print:hidden">
                  <Button
                    type="button"
                    tone="soft"
                    size={40}
                    leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={async () => {
                      const blob = await renderCardOrLabelPngBlob({
                        title: `${receiptConfig.headerTitle} · #${receiptCode}`,
                        subtitle: `Total ${formatMoney(retainedCompletedSale.totalAmount, businessCurrency)}`,
                        codeLabel: receiptCode,
                        qrValue: receiptQr,
                        barcodeValue: receiptCode,
                        barcodeFormat: 'code128',
                      });
                      downloadBlobFile(blob, `ticket_${receiptCode}.png`);
                    }}
                  >
                    PNG
                  </Button>
                  <Button
                    type="button"
                    tone="soft"
                    size={40}
                    leading={<FileCode2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      const svg = exportCompositeCardSvgMarkup({
                        title: `${receiptConfig.headerTitle} · #${receiptCode}`,
                        subtitle: `Total ${formatMoney(retainedCompletedSale.totalAmount, businessCurrency)}`,
                        codeLabel: receiptCode,
                        qrValue: receiptQr,
                        barcodeValue: receiptCode,
                        barcodeFormat: 'code128',
                      });
                      downloadBlobFile(
                        new Blob([svg], { type: 'image/svg+xml' }),
                        `ticket_${receiptCode}.svg`
                      );
                    }}
                  >
                    SVG
                  </Button>
                  <Button
                    type="button"
                    tone="soft"
                    size={40}
                    leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setShareCompletedSale(retainedCompletedSale)}
                  >
                    {L('Share', 'Partager', 'مشاركة')}
                  </Button>
                  <Button
                    type="button"
                    tone="soft"
                    size={40}
                    leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => printActivePrintModal({ title: 'Ticket de Caisse 80mm', format: '80mm' })}
                  >
                    {t('shop_btn_print')}
                  </Button>
                  <Button
                    type="button"
                    tone="accent"
                    size={40}
                    onClick={() => setCompletedSale(null)}
                  >
                    {t('shop_btn_new_order')}
                  </Button>
                </div>
              </div>
            );
          })()}
      </Modal>

      {shareCompletedSale && (
        <ShareArtifactModal
          isOpen={Boolean(shareCompletedSale)}
          onClose={() => setShareCompletedSale(null)}
          language={language}
          title={`${receiptConfig.headerTitle} · #${shareCompletedSale.id.slice(-8).toUpperCase()}`}
          subtitle={formatMoney(shareCompletedSale.totalAmount, businessCurrency)}
          shareText={`Ticket POS #${shareCompletedSale.id.slice(-8).toUpperCase()} — Total: ${formatMoney(
            shareCompletedSale.totalAmount,
            businessCurrency
          )}`}
          verifyUrl={buildVerificationUrl(`ATRIUM:INV:${shareCompletedSale.id}`)}
          qrValue={buildVerificationUrl(`ATRIUM:INV:${shareCompletedSale.id}`)}
          filenameBase={`ticket_${shareCompletedSale.id.slice(-8).toUpperCase()}`}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: `${receiptConfig.headerTitle} · #${shareCompletedSale.id
                .slice(-8)
                .toUpperCase()}`,
              subtitle: formatMoney(shareCompletedSale.totalAmount, businessCurrency),
              codeLabel: shareCompletedSale.id.slice(-8).toUpperCase(),
              qrValue: buildVerificationUrl(`ATRIUM:INV:${shareCompletedSale.id}`),
              barcodeValue: shareCompletedSale.id.slice(-8).toUpperCase(),
              barcodeFormat: 'code128',
            })
          }
          svgMarkup={exportCompositeCardSvgMarkup({
            title: `${receiptConfig.headerTitle} · #${shareCompletedSale.id
              .slice(-8)
              .toUpperCase()}`,
            subtitle: formatMoney(shareCompletedSale.totalAmount, businessCurrency),
            codeLabel: shareCompletedSale.id.slice(-8).toUpperCase(),
            qrValue: buildVerificationUrl(`ATRIUM:INV:${shareCompletedSale.id}`),
            barcodeValue: shareCompletedSale.id.slice(-8).toUpperCase(),
            barcodeFormat: 'code128',
          })}
        />
      )}
    </>
  );
};

export const ShopScreen = PosRegisterView;
