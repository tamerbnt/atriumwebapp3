import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  Scissors,
  Play,
  Check,
  CreditCard,
  Plus,
  User,
  Building2,
  Clock,
  QrCode,
  ShoppingBag,
  XCircle,
  Settings2,
  Trash2,
  Edit2,
} from 'lucide-react';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import {
  showToast,
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentAppointmentsFromState,
  selectCurrentServicesFromState,
  selectCurrentStaffFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmCredentialsFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentCrmPartyLinksFromState,
  selectCurrentMembersFromState,
  selectCurrentProductsFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentSalonChairStationsFromState,
} from '../../../services/store';
import { INITIAL_SALON_WORKSTATIONS } from '../../../services/seedData';
import { SalonChairStation, SalonWorkstation } from '../../../types/index';
import { sequenceService, toValidUuid } from '../../../lib/supabase/index';
import { dzdToCentimes, centimesToDzd } from '../../../utils/money';
import { computeElapsedMinutesFromIso } from '../../../utils/step6Persistence';
import { calculateArt317Timbre, formatMoney } from '../../../utils/rules';
import { normalizeAlgerianPhoneForCrm } from '../../../utils/crmPartyEngine';
import { computeWalletAvailableBalances } from '../../../utils/rewardsEngine';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { PrintSheetModal, type PrintSheetPage } from '../../modals/PrintSheetModal';
import { SkeletonKioskGrid } from '../../ui/skeleton/StructuralSkeletons';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs, BeadTabOption } from '../../ui/live/BeadTabs';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import type { BoutiqueCatalogItem } from '../../shared/boutique/boutiqueTypes';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import {
  KineticEmptyStateMotion,
  KineticModalShell,
  useRetainedModalValue,
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorWideButton,
  ListAdvancedMenuButton,
  resolveRecordBranch,
  buildBranchesByIdMap,
} from '../../ui/kinetic';

export const SalonQuickChairKiosk: React.FC = React.memo(() => {
  const {
    appointments,
    servicesCatalog,
    staff,
    branches,
    currentBranch,
    currentBusiness,
    crmParties,
    crmPartyLinks,
    crmCredentials,
    rewardWallets,
    members,
    salonChairStations,
    salonWorkstations,
    products,
    account,
    currentUser,
    activeAppointmentRole,
    currentBusinessConfig,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
  } = useAtriumSelector(
    (s) => ({
      appointments: selectCurrentAppointmentsFromState(s),
      servicesCatalog: selectCurrentServicesFromState(s),
      staff: selectCurrentStaffFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
      crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      members: selectCurrentMembersFromState(s),
      salonChairStations: selectCurrentSalonChairStationsFromState(s),
      salonWorkstations: s.salonWorkstations || INITIAL_SALON_WORKSTATIONS,
      products: selectCurrentProductsFromState(s),
      account: s.account,
      currentUser: s.currentUser,
      activeAppointmentRole: s.activeAppointmentRole || 'owner',
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
    }),
    shallowEqualObjects
  );

  const {
    updateSalonChairStation,
    clearSalonChairStation,
    checkoutSalonChairStation,
    addSalonWorkstation,
    updateSalonWorkstation,
    deleteSalonWorkstation,
    recordCrmWalletEntry,
    ensurePartyForEntity,
    reserveRewardRedemption,
    commitRewardRedemption,
    emitBusinessRewardEvent,
    recordPromotionRedemptions,
    retryCloudSync,
  } = useAtriumActions();
  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const applyTimbreFiscalSetting = currentBusinessConfig?.applyTimbreFiscal !== false;
  const isRtl = language === 'ar';

  const boutiquePerms = useMemo(
    () =>
      resolveBoutiquePermissions('appointment_service', {
        currentUser,
        accountId: account?.id,
        branchId: currentBranch?.id,
        activeAppointmentRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBranch?.id, activeAppointmentRole, currentBusinessConfig]
  );

  const [kioskMode, setKioskMode] = useState<'chairs' | 'boutique'>('chairs');
  const kioskTransition = useTabTransition(kioskMode, { kind: 'bead' });

  const boutiqueCatalogItems: BoutiqueCatalogItem[] = useMemo(() => {
    const svc: BoutiqueCatalogItem[] = servicesCatalog.map((sv) => ({
      id: sv.id,
      kind: 'service',
      name: sv.name,
      sku: `SVC-${sv.durationMinutes}M`,
      category: sv.category || 'Soins',
      priceDzd: Number(sv.price || 0),
      costDzd: Number(sv.costPrice || 0),
      stockQuantity: 999,
      reorderLevel: 0,
      unit: `${sv.durationMinutes} min`,
      isActive: sv.isActive !== false,
      rawService: sv,
    }));
    const prd: BoutiqueCatalogItem[] = products.map((p) => ({
      id: p.id,
      kind: 'product',
      name: p.name,
      sku: p.sku || p.id,
      barcode: p.barcode,
      category: p.category || 'Boutique',
      priceDzd: Number(p.price?.amount || 0),
      costDzd: Number(p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount || 0) * 0.6)),
      stockQuantity: Number(p.stockQuantity || 0),
      reorderLevel: Number(p.reorderLevel ?? 5),
      unit: p.unit || 'pcs',
      taxRate: taxContext.isZeroTva ? 0 : p.taxRate,
      isActive: p.isActive !== false,
      rawProduct: p,
    }));
    return [...svc, ...prd];
  }, [servicesCatalog, products, taxContext.isZeroTva]);

  const kioskTabs: BeadTabOption[] = useMemo(() => {
    const list: BeadTabOption[] = [
      {
        id: 'chairs',
        label: isRtl ? 'المحطات والفوتوي' : language === 'en' ? 'Chairs & Stations' : 'Fauteuils',
        icon: <Scissors size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
    ];
    if (boutiquePerms.canUseCaisse || boutiquePerms.canViewCatalogue) {
      list.push({
        id: 'boutique',
        label: isRtl ? 'المتجر والصندوق' : language === 'en' ? 'Boutique & POS' : 'Boutique & Caisse',
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    return list;
  }, [isRtl, language, boutiquePerms.canUseCaisse, boutiquePerms.canViewCatalogue]);

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: appointments.length > 0 || servicesCatalog.length > 0,
  });

  const [stationFilter, setStationFilter] = useState<'all' | 'occupied' | 'free'>('all');
  const [checkoutModalStationKey, setCheckoutModalStationKey] = useState<string | null>(null);
  const [checkoutRewardsDraft, setCheckoutRewardsDraft] = useState<CheckoutRewardRedemptionDraft>(
    EMPTY_CHECKOUT_REWARDS_DRAFT
  );
  const [checkoutPromoCode, setCheckoutPromoCode] = useState<string>('');
  const [checkoutRetailItems, setCheckoutRetailItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [checkoutTipDzd, setCheckoutTipDzd] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [lastReceipt, setLastReceipt] = useState<any>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  const [isWorkstationsModalOpen, setIsWorkstationsModalOpen] = useState(false);
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [wsNameInput, setWsNameInput] = useState('');
  const [wsTypeInput, setWsTypeInput] = useState<SalonWorkstation['type']>('StylingChair');

  useEffect(() => {
    setCheckoutRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
    setCheckoutPromoCode('');
    setCheckoutRetailItems([]);
    setCheckoutTipDzd('0');
  }, [checkoutModalStationKey]);
  const [isAddClientModalOpen, setIsAddClientModalOpen] = useState(false);
  const [targetStationId, setTargetStationId] = useState('ws_1');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientPartyId, setNewClientPartyId] = useState<string | undefined>(undefined);
  const [selectedServiceId, setSelectedServiceId] = useState(servicesCatalog[0]?.id || '');
  const [selectedStylistId, setSelectedStylistId] = useState(staff[0]?.id || '');
  const [inspectedStationId, setInspectedStationId] = useState<string | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [isChairScannerOpen, setIsChairScannerOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const workstationsList = useMemo(() => {
    if (salonWorkstations.length > 0) {
      return salonWorkstations.map((ws) => ({
        id: ws.id,
        name: ws.name,
        type: ws.type || (ws as any).zone || 'Hair',
      }));
    }
    return [
      { id: 'ws_1', name: isRtl ? 'محطة 1 - حلاقة وقص' : 'Fauteuil 1 - Coupe & Coiffage', type: 'Hair' },
      { id: 'ws_2', name: isRtl ? 'محطة 2 - ذقن وعناية' : 'Fauteuil 2 - Barbe & Soins Visage', type: 'Beard' },
      { id: 'ws_3', name: isRtl ? 'محطة 3 - غسيل وعلاج' : 'Bac Lavage & Traitement Capillaire', type: 'Wash' },
      { id: 'ws_4', name: isRtl ? 'محطة 4 - VIP بريميوم' : 'Cabine VIP & Esthétique', type: 'VIP' },
    ];
  }, [salonWorkstations, isRtl]);

  const sellableRetailProducts = useMemo(
    () => products.filter((p) => p.isActive !== false && Number(p.stockQuantity || 0) > 0),
    [products]
  );

  const checkoutRetailTotalDzd = useMemo(
    () =>
      checkoutRetailItems.reduce((sum, item) => {
        const prod = products.find((p) => p.id === item.productId);
        const unit = Number(prod?.price?.amount ?? 0);
        return sum + unit * item.quantity;
      }, 0),
    [checkoutRetailItems, products]
  );

  const activeStations = useMemo(() => {
    const map: Record<string, SalonChairStation> = {};
    workstationsList.forEach((ws) => {
      const wsUuid = toValidUuid(ws.id);
      const found = salonChairStations.find(
        (st) => st.workstationId === ws.id || st.workstationId === wsUuid
      );
      if (found && found.clientName && found.stage !== 'paid') {
        map[ws.id] = found;
      }
    });
    return map;
  }, [workstationsList, salonChairStations]);

  const hasInProgressChair = useMemo(
    () => Object.values(activeStations).some((st) => st.stage === 'in_progress' && Boolean(st.startTime)),
    [activeStations]
  );

  useEffect(() => {
    if (!hasInProgressChair) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [hasInProgressChair]);

  const getStationPriceDzd = useCallback((st?: SalonChairStation | null): number => {
    if (!st) return 0;
    if (st.servicePriceCentimes != null) return centimesToDzd(st.servicePriceCentimes);
    return Number(st.servicePriceDzd || 0);
  }, []);

  const resolveStationPartyAndWallet = useCallback(
    (station?: SalonChairStation | null) => {
      if (!station) return { party: undefined, spendableDzd: 0, availableAvoirCentimes: 0, availableCreditCentimes: 0 };
      let party = station.partyId
        ? crmParties.find((p) => !p.deletedAt && p.id === station.partyId)
        : undefined;

      if (!party && station.partyId) {
        const link = crmPartyLinks.find((l) => !l.deletedAt && l.entityId === station.partyId);
        if (link) {
          party = crmParties.find((p) => !p.deletedAt && p.id === link.partyId);
        }
      }

      if (!party && station.clientPhone) {
        const normPhone = normalizeAlgerianPhoneForCrm(station.clientPhone);
        if (normPhone.e164) {
          party = crmParties.find(
            (p) =>
              !p.deletedAt &&
              (p.phoneE164 === normPhone.e164 ||
                normalizeAlgerianPhoneForCrm(p.phoneRaw).e164 === normPhone.e164)
          );
        }
      }

      if (!party && station.clientName) {
        const nameLower = station.clientName.trim().toLowerCase();
        party = crmParties.find(
          (p) => !p.deletedAt && p.displayName.trim().toLowerCase() === nameLower
        );
      }

      if (!party) {
        return { party: undefined, spendableDzd: 0, availableAvoirCentimes: 0, availableCreditCentimes: 0 };
      }

      const rw = rewardWallets.find((w) => w.partyId === party!.id && !w.deletedAt);
      if (rw) {
        const avail = computeWalletAvailableBalances(rw);
        return {
          party,
          spendableDzd: centimesToDzd(avail.totalSpendableCentimes),
          availableAvoirCentimes: avail.availableAvoirCentimes,
          availableCreditCentimes: avail.availableCreditCentimes,
        };
      }
      const legacyCentimes = Math.max(0, party.walletBalanceCentimes || 0);
      return {
        party,
        spendableDzd: Math.round(legacyCentimes / 100),
        availableAvoirCentimes: legacyCentimes,
        availableCreditCentimes: 0,
      };
    },
    [crmParties, crmPartyLinks, rewardWallets]
  );

  const metrics = useMemo(() => {
    const occupiedCount = workstationsList.filter((w) => Boolean(activeStations[w.id])).length;
    const freeCount = workstationsList.length - occupiedCount;
    const activeRevenue = Object.values(activeStations).reduce(
      (sum: number, st) => sum + getStationPriceDzd(st),
      0
    );
    return { occupiedCount, freeCount, activeRevenue };
  }, [workstationsList, activeStations, getStationPriceDzd]);

  const inspectedStation = useMemo(
    () => (inspectedStationId ? workstationsList.find((w) => w.id === inspectedStationId) || null : null),
    [inspectedStationId, workstationsList]
  );

  const visibleStations = useMemo(
    () =>
      workstationsList.filter((ws) => {
        const occ = Boolean(activeStations[ws.id]);
        if (stationFilter === 'occupied') return occ;
        if (stationFilter === 'free') return !occ;
        return true;
      }),
    [workstationsList, activeStations, stationFilter]
  );

  const handleAdvanceStage = useCallback(
    (stationKey: string) => {
      if (isReadOnlyAuditor) return;
      const current = activeStations[stationKey];
      const wsMeta = workstationsList.find((w) => w.id === stationKey);
      if (!current) return;
      if (current.stage === 'waiting' || current.stage === 'in_progress') {
        const nextStage = current.stage === 'waiting' ? 'in_progress' : 'completed';
        const nowIso = new Date().toISOString();
        updateSalonChairStation({
          ...current,
          workstationId: current.workstationId || stationKey,
          workstationName: current.workstationName || wsMeta?.name || stationKey,
          stage: nextStage,
          startTime: nextStage === 'in_progress' ? nowIso : current.startTime,
          elapsedMinutes:
            nextStage === 'completed'
              ? computeElapsedMinutesFromIso(current.startTime, Date.now())
              : 0,
        });
      } else if (current.stage === 'completed') {
        setCheckoutModalStationKey(stationKey);
      }
    },
    [isReadOnlyAuditor, activeStations, workstationsList, updateSalonChairStation]
  );

  useEffect(() => {
    const entries: Array<{ keys: (string | undefined)[]; hit: any }> = appointments.map((a) => ({
      keys: [a.clientId, a.id, a.clientPhone],
      hit: {
        kind: 'client',
        id: a.clientId || a.id,
        vertical: 'appointment_service',
        label: a.clientName,
        subtitle: a.serviceName || a.clientPhone,
        tokenValue: a.clientId || a.id,
      },
    }));
    members.forEach((m) => {
      const credKeys = crmCredentials
        .filter((c) => c.entityId === m.id && c.status === 'active')
        .map((c) => c.credentialValue);
      entries.push({
        keys: [m.id, m.cardId, m.cardNumber, m.qrToken, m.nfcUid, m.phoneNumber, ...credKeys],
        hit: {
          kind: 'client',
          id: m.id,
          vertical: 'appointment_service',
          label: m.fullName,
          subtitle: m.phoneNumber || m.email,
          tokenValue: m.id,
        },
      });
    });
    if (entries.length > 0) {
      registerScanLookupEntries(entries);
    }
  }, [appointments, members, crmCredentials]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      if (isReadOnlyAuditor) return false;
      const isClient =
        event.lookupHit?.kind === 'client' || event.parsed.tokenType === 'client';
      if (!isClient) return false;
      const clientLabel = event.lookupHit?.label?.trim();
      const hitEntityId = event.lookupHit?.id || event.parsed.entityId;
      const credMatch = crmCredentials.find(
        (c) =>
          !c.deletedAt &&
          c.status === 'active' &&
          (c.credentialValue === event.raw ||
            c.entityId === hitEntityId ||
            (event.parsed.entityId && c.entityId === event.parsed.entityId))
      );
      const linkMatch = hitEntityId
        ? crmPartyLinks.find((l) => !l.deletedAt && l.entityId === hitEntityId)
        : undefined;
      const resolvedParty =
        (credMatch?.partyId
          ? crmParties.find((p) => !p.deletedAt && p.id === credMatch.partyId)
          : undefined) ||
        (linkMatch
          ? crmParties.find((p) => !p.deletedAt && p.id === linkMatch.partyId)
          : undefined) ||
        (hitEntityId
          ? crmParties.find((p) => !p.deletedAt && p.id === hitEntityId)
          : undefined);
      const resolvedPhone =
        resolvedParty?.phoneLocal ||
        resolvedParty?.phoneRaw ||
        members.find((m) => m.id === hitEntityId)?.phoneNumber ||
        '';

      if (clientLabel) {
        const activeEntry = Object.entries(activeStations).find(
          ([, st]) =>
            (resolvedParty && st.partyId === resolvedParty.id) ||
            st.clientName?.toLowerCase() === clientLabel.toLowerCase()
        );
        if (activeEntry) {
          handleAdvanceStage(activeEntry[0]);
          showToast({
            type: 'success',
            title: clientLabel,
            message: isRtl ? 'تم تحديث حالة المحطة بالمسح' : 'Statut fauteuil avancé par scan',
          });
          return true;
        }
        setNewClientName(clientLabel);
      } else if (event.parsed.entityId) {
        setNewClientName(resolvedParty?.displayName || event.parsed.entityId);
      }
      setNewClientPartyId(resolvedParty?.id);
      setNewClientPhone(resolvedPhone);
      const firstFree = workstationsList.find((ws) => !activeStations[ws.id]);
      if (firstFree) {
        setTargetStationId(firstFree.id);
      }
      setIsAddClientModalOpen(true);
      showToast({
        type: 'info',
        title: clientLabel || event.raw,
        message: isRtl ? 'اختر الخدمة لتسكين الزبون' : 'Sélectionnez la prestation pour installer le client',
      });
      return true;
    });
  }, [isReadOnlyAuditor, activeStations, workstationsList, handleAdvanceStage, isRtl, crmCredentials, crmPartyLinks, crmParties, members]);

  const activeCheckoutStation = checkoutModalStationKey
    ? activeStations[checkoutModalStationKey] ?? null
    : null;
  const retainedCheckoutStation = useRetainedModalValue(activeCheckoutStation);
  const retainedReceipt = useRetainedModalValue(lastReceipt);

  const chairStationForPromo = activeCheckoutStation || retainedCheckoutStation;
  const chairPartyForPromo = useMemo(
    () => (chairStationForPromo ? resolveStationPartyAndWallet(chairStationForPromo).party : undefined),
    [chairStationForPromo, resolveStationPartyAndWallet]
  );
  const chairMatchedServiceIds = useMemo(() => {
    if (!chairStationForPromo?.serviceName) return [];
    const hit = servicesCatalog.find(
      (s) => s.name.toLowerCase() === chairStationForPromo.serviceName?.toLowerCase()
    );
    return hit ? [hit.id] : [];
  }, [chairStationForPromo?.serviceName, servicesCatalog]);
  const chairPromoTvaRate = taxContext.isZeroTva ? 0 : (currentBusinessConfig?.defaultTvaRate ?? 0);
  const chairGrossForPromo = getStationPriceDzd(chairStationForPromo);
  const chairPromoEval = useCheckoutPromotionEvaluation({
    branchId: currentBranch?.id,
    partyId: chairPartyForPromo?.id,
    customerName: chairStationForPromo?.clientName,
    subtotalHtDzd: chairGrossForPromo,
    tvaRate: chairPromoTvaRate,
    itemIds: chairMatchedServiceIds,
    manualCode: checkoutPromoCode,
  });
  const chairPromoDiscountDzd = Math.min(
    chairGrossForPromo,
    Math.max(0, Math.round(chairPromoEval.totalDiscountHtDzd || 0))
  );

  const handleConfirmCheckout = useCallback(async () => {
    if (isReadOnlyAuditor || !checkoutModalStationKey || isCheckingOut) return;
    const current = activeStations[checkoutModalStationKey];
    if (!current) return;

    const activeBusinessId = (currentBusiness?.id || currentBranch?.businessId || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeBusinessId || !activeBranchId) {
      showToast({
        type: 'error',
        title: isRtl ? 'سياق الفرع مفقود' : 'Contexte établissement manquant',
        message: isRtl
          ? 'تعذر تحديد المنشأة أو الفرع لإصدار رقم الوصل.'
          : 'Impossible d’identifier l’établissement ou la branche pour numéroter le ticket.',
      });
      return;
    }

    setIsCheckingOut(true);
    try {
      const seqRes = await sequenceService.allocateFromDeviceBlock({
        businessId: activeBusinessId,
        branchId: activeBranchId,
        docType: 'salon_ticket',
      });
      if (!seqRes.data?.formattedNumber) {
        showToast({
          type: 'error',
          title: isRtl
            ? 'تعذر تخصيص رقم التذكرة'
            : language === 'en'
            ? 'Ticket Number Allocation Failed'
            : 'Attribution de numéro indisponible',
          message:
            seqRes.error ||
            (isRtl
              ? 'اتصل بالخادم لحجز نطاق تذاكر الصالون لهذا الجهاز.'
              : language === 'en'
              ? 'Connect once to reserve a sequential salon ticket block for this device.'
              : 'Connectez-vous pour réserver une plage séquentielle salon sur cet appareil.'),
        });
        return;
      }

      const priceDzd = getStationPriceDzd(current);
      const grossWithRetailDzd = priceDzd + checkoutRetailTotalDzd;
      const tipAmountDzd = Math.max(0, Number(checkoutTipDzd || 0));
      const walletInfo = resolveStationPartyAndWallet(current);
      const matchedParty =
        walletInfo.party ||
        (checkoutRewardsDraft.resolvedPartyId
          ? crmParties.find((p) => p.id === checkoutRewardsDraft.resolvedPartyId && !p.deletedAt) || null
          : null);
      const partyWalletDzd = walletInfo.spendableDzd;
      const appliedChairPromoDzd = Math.min(
        priceDzd,
        Math.max(0, Math.round(chairPromoEval.totalDiscountHtDzd || 0))
      );
      const afterPromoDzd = Math.max(0, grossWithRetailDzd - appliedChairPromoDzd);
      const widgetDiscountDzd = Math.min(afterPromoDzd, checkoutRewardsDraft.totalDiscountDzd || 0);
      const netPriceDzd = Math.max(0, afterPromoDzd - widgetDiscountDzd + tipAmountDzd);

      if (paymentMethod === 'wallet' && (!matchedParty || partyWalletDzd < netPriceDzd)) {
        showToast({
          type: 'warning',
          title: isRtl ? 'رصيد Avoir غير كافٍ' : 'Solde Avoir insuffisant',
          message: formatMoney(partyWalletDzd, businessCurrency),
        });
        return;
      }

      let rewardRedemptionId: string | undefined;
      if (widgetDiscountDzd > 0 && matchedParty) {
        const res = reserveRewardRedemption({
          partyId: matchedParty.id,
          sourceDocType: 'salon_chair_checkout',
          sourceDocId: seqRes.data.formattedNumber,
          avoirCentimes: dzdToCentimes(checkoutRewardsDraft.avoirDzd),
          creditCentimes: dzdToCentimes(checkoutRewardsDraft.creditDzd),
          points: checkoutRewardsDraft.pointsSpent,
          voucherId: checkoutRewardsDraft.voucherId,
        });
        if (!res.ok) {
          showToast({
            type: 'warning',
            title: isRtl ? 'تعذر خصم المكافأة' : 'Déduction fidélité refusée',
            message: res.errorMessage,
          });
          return;
        }
        commitRewardRedemption(res.redemption.id);
        rewardRedemptionId = res.redemption.id;
      }

      const timbre =
        applyTimbreFiscalSetting && paymentMethod === 'cash' && netPriceDzd > 0
          ? calculateArt317Timbre(netPriceDzd)
          : 0;
      const nextReceipt = {
        clientName: current.clientName,
        serviceName: current.serviceName,
        amountDzd: netPriceDzd,
        retailTotalDzd: checkoutRetailTotalDzd,
        tipAmountDzd,
        timbreFiscalDzd: timbre,
        paymentMethod,
        receiptNumber: seqRes.data.formattedNumber,
      };

      if (paymentMethod === 'wallet' && matchedParty && netPriceDzd > 0) {
        const targetCentimes = dzdToCentimes(netPriceDzd);
        const remAvoir = Math.max(
          0,
          walletInfo.availableAvoirCentimes - dzdToCentimes(checkoutRewardsDraft.avoirDzd)
        );
        const remCredit = Math.max(
          0,
          walletInfo.availableCreditCentimes - dzdToCentimes(checkoutRewardsDraft.creditDzd)
        );
        const avoirPortion = Math.min(remAvoir, targetCentimes);
        const creditPortion = Math.min(remCredit, Math.max(0, targetCentimes - avoirPortion));
        const res = reserveRewardRedemption({
          partyId: matchedParty.id,
          sourceDocType: 'salon_chair_checkout',
          sourceDocId: `${seqRes.data.formattedNumber}_w`,
          avoirCentimes: avoirPortion,
          creditCentimes: creditPortion,
        });
        if (res.ok) {
          commitRewardRedemption(res.redemption.id);
        } else {
          recordCrmWalletEntry({
            partyId: matchedParty.id,
            entryType: 'credit_spend',
            amountDzd: netPriceDzd,
            referenceDocId: seqRes.data.formattedNumber,
            note: `Salon Express Checkout · ${current.serviceName || ''}`,
          });
        }
      }

      const settledParty =
        matchedParty ||
        (current.clientName || current.clientPhone
          ? ensurePartyForEntity({
              sourceVertical: 'appointment_service',
              entityType: 'appointment_client',
              entityId: current.currentAppointmentId || `salon_chair_${seqRes.data.formattedNumber}`,
              displayName: current.clientName || 'Client Salon',
              phone: current.clientPhone,
            }).party
          : null);

      if (settledParty) {
        emitBusinessRewardEvent({
          eventType: 'appointment_completed',
          sourceVertical: 'appointment_service',
          partyId: settledParty.id,
          amountCentimes: dzdToCentimes(netPriceDzd),
          items: [
            {
              itemId: current.serviceId || `chair_${current.workstationId}`,
              formuleId: current.serviceId,
              name: current.serviceName || 'Salon Service',
              quantity: 1,
              amountCentimes: dzdToCentimes(netPriceDzd),
            },
          ],
          sourceRecordType: 'salon_chair_checkout',
          sourceRecordId: seqRes.data.formattedNumber,
          idempotencyKey: `evt_chair_${seqRes.data.formattedNumber}`,
          payload: {
            serviceName: current.serviceName,
            workstationId: current.workstationId,
            paymentMethod,
          },
        });
      }

      if (chairPromoEval.appliedPromotions.length > 0) {
        recordPromotionRedemptions({
          appliedPromotions: chairPromoEval.appliedPromotions.map((a) => ({
            promotionId: a.promotion.id,
            discountDzd: a.discountDzd,
          })),
          sourceType: 'appointment',
          sourceId: seqRes.data.formattedNumber,
          partyId: settledParty?.id || matchedParty?.id,
          customerName: current.clientName,
          orderSubtotalHtDzd: priceDzd,
          tvaRate: taxContext.isZeroTva ? 0 : (currentBusinessConfig?.defaultTvaRate ?? 0),
        });
      }

      const normalizedSaleMethod =
        paymentMethod === 'wallet'
          ? 'MemberBalance'
          : paymentMethod === 'cib' || paymentMethod === 'baridimob'
          ? 'Card'
          : 'Cash';

      checkoutSalonChairStation({
        workstationId: current.workstationId || checkoutModalStationKey,
        paymentMethod: normalizedSaleMethod,
        promoDiscountDzd: appliedChairPromoDzd,
        rewardDiscountDzd: widgetDiscountDzd,
        rewardRedemptionId,
        partyId: settledParty?.id || matchedParty?.id,
        retailItems: checkoutRetailItems,
        tipAmountDzd,
        timbreFiscalDzd: timbre,
        notes: `${seqRes.data.formattedNumber} · ${paymentMethod.toUpperCase()}`,
      });

      setLastReceipt(nextReceipt);
      setCheckoutModalStationKey(null);
    } finally {
      setIsCheckingOut(false);
    }
  }, [
    isReadOnlyAuditor,
    checkoutModalStationKey,
    isCheckingOut,
    activeStations,
    currentBusiness?.id,
    currentBranch?.businessId,
    currentBranch?.id,
    isRtl,
    language,
    getStationPriceDzd,
    checkoutRetailTotalDzd,
    checkoutTipDzd,
    resolveStationPartyAndWallet,
    paymentMethod,
    businessCurrency,
    applyTimbreFiscalSetting,
    reserveRewardRedemption,
    commitRewardRedemption,
    recordCrmWalletEntry,
    ensurePartyForEntity,
    emitBusinessRewardEvent,
    checkoutSalonChairStation,
    checkoutRetailItems,
    checkoutRewardsDraft,
    crmParties,
    chairPromoEval.totalDiscountHtDzd,
    chairPromoEval.appliedPromotions,
    recordPromotionRedemptions,
    taxContext.isZeroTva,
    currentBusinessConfig?.defaultTvaRate,
  ]);

  const [addClientError, setAddClientError] = useState<string | null>(null);

  const handleAddNewClientToStation = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnlyAuditor) return;
      setAddClientError(null);
      const service = servicesCatalog.find((s) => s.id === selectedServiceId) || servicesCatalog[0];
      const stylist = staff.find((st) => st.id === selectedStylistId) || staff[0];
      const wsMeta = workstationsList.find((w) => w.id === targetStationId);
      const clientLabel = newClientName.trim();
      const priceDzd = Number(service?.price ?? 0);
      if (!clientLabel || !service || priceDzd <= 0) {
        const msg = isRtl
          ? 'يرجى إدخال اسم الزبون واختيار خدمة مسعرة.'
          : 'Veuillez saisir le nom du client et sélectionner une prestation avec tarif.';
        setAddClientError(msg);
        showToast({
          type: 'warning',
          title: isRtl ? 'بيانات مطلوبة' : 'Saisie Requise',
          message: msg,
        });
        return;
      }
      let resolvedPartyId = newClientPartyId;
      const trimmedPhone = newClientPhone.trim();
      if (!resolvedPartyId && (clientLabel || trimmedPhone)) {
        const preMatched = resolveStationPartyAndWallet({
          workstationId: targetStationId,
          workstationName: wsMeta?.name || targetStationId.toUpperCase(),
          clientName: clientLabel,
          clientPhone: trimmedPhone || undefined,
          stage: 'waiting',
        }).party;
        resolvedPartyId = preMatched?.id;
      }
      updateSalonChairStation({
        workstationId: targetStationId,
        workstationName: wsMeta?.name || targetStationId.toUpperCase(),
        partyId: resolvedPartyId,
        clientName: clientLabel,
        clientPhone: trimmedPhone || undefined,
        serviceName: service.name || 'Prestation Salon',
        servicePriceDzd: priceDzd,
        servicePriceCentimes: dzdToCentimes(priceDzd),
        currentStylistName: stylist?.fullName || 'Styliste',
        currentStylistId: stylist?.id,
        stage: 'waiting',
        startTime: new Date().toISOString(),
        elapsedMinutes: 0,
      });
      setIsAddClientModalOpen(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientPartyId(undefined);
      setAddClientError(null);
    },
    [isReadOnlyAuditor, servicesCatalog, selectedServiceId, staff, selectedStylistId, workstationsList, targetStationId, newClientName, newClientPhone, newClientPartyId, resolveStationPartyAndWallet, isRtl, updateSalonChairStation]
  );

  if (showSkeleton && (appointments.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync}
        />
        <ScreenPod>
          <SkeletonKioskGrid count={4} />
        </ScreenPod>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />

      {kioskTabs.length > 1 && (
        <BeadTabs
          options={kioskTabs}
          value={kioskMode}
          onValueChange={(v) => setKioskMode(v as 'chairs' | 'boutique')}
          onTransitionSettle={kioskTransition.notifySettled}
          aria-label="Salon Front Desk Mode"
        />
      )}

      {kioskTransition.settledTab === 'boutique' ? (
        <BoutiqueWorkspace
          category="appointment_service"
          headerIcon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
          headerTitle={isRtl ? 'المتجر والصندوق' : language === 'en' ? 'Boutique & POS' : 'Boutique & Caisse'}
          headerSubtitle={currentBranch?.name}
          catalogItems={boutiqueCatalogItems}
          initialTab={boutiquePerms.canUseCaisse ? 'caisse' : 'catalogue'}
        />
      ) : (
      <TabTransitionPanel
        isSwitching={kioskTransition.isSwitching}
        revealKey={kioskTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="kiosk" />}
      >
      <div className="space-y-6">
      <ScreenHeaderBar
        icon={<Scissors size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isRtl ? 'المحطات' : language === 'en' ? 'Stations' : 'Fauteuils'}
        secondaryActions={
          !isReadOnlyAuditor ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                tone="soft"
                size={40}
                leading={<Settings2 size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setIsWorkstationsModalOpen(true)}
              >
                {isRtl ? 'إدارة المحطات' : language === 'en' ? 'Chairs' : 'Postes'}
              </Button>
              <Button
                type="button"
                tone="soft"
                size={40}
                leading={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => setIsChairScannerOpen(true)}
              >
                {isRtl ? 'مسح بطاقة' : language === 'en' ? 'Scan Pass' : 'Scanner Pass'}
              </Button>
            </div>
          ) : undefined
        }
        primaryAction={
          !isReadOnlyAuditor
            ? {
                label: isRtl ? 'تسكين زبون جديد' : 'Installer un Client',
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsAddClientModalOpen(true),
              }
            : undefined
        }
      />

      <ScreenKpiBanner
        heading={isRtl ? 'متابعة محطات الحلاقة المباشرة' : 'Pilotage des Fauteuils en Direct'}
        language={language}
        primaryCard={{
          label: isRtl ? 'المحطات المشغولة' : 'Fauteuils Occupés',
          badgeText: `/${workstationsList.length} postes`,
          count: metrics.occupiedCount,
          tone: 'emerald',
          isActive: stationFilter === 'occupied',
          onToggle: () => setStationFilter((p) => (p === 'occupied' ? 'all' : 'occupied')),
        }}
        secondaryCard={{
          label: isRtl ? 'المحطات الشاغرة' : 'Fauteuils Libres',
          badgeText: isRtl ? 'متاح' : 'disponibles',
          count: metrics.freeCount,
          tone: 'terracotta',
          isActive: stationFilter === 'free',
          onToggle: () => setStationFilter((p) => (p === 'free' ? 'all' : 'free')),
        }}
        darkCard={{
          label: isRtl ? 'تحصيلات قيد الجلسة' : 'Encours Fauteuils Actifs',
          badgePrefix: '',
          badgeCount: metrics.occupiedCount,
          badgeSuffix: ' en cours',
          valuePrefix: '',
          valueCount: metrics.activeRevenue,
          formatValue: (n) => formatMoney(n, businessCurrency),
          caption: `${currentBranch?.name || 'Salon Principal'} · Live Kiosk`,
        }}
      />

      <ScreenPod>
        <div className="flex items-center justify-between gap-2 pb-1">
          <h2 className="t-card font-semibold tracking-[-0.018em] rtl:tracking-normal text-[var(--ink)]">
            {isRtl ? 'محطات العمل والخدمة السريعة' : 'Postes de Coiffage & Cabines'}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <span className="t-small font-medium text-[var(--muted)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              {resolveRecordBranch({}, branchesById, currentBranch, language).name}
            </span>
            <ListAdvancedMenuButton
              language={language}
              canResetFilters={stationFilter !== 'all'}
              onResetAllFilters={() => setStationFilter('all')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleStations.map((ws) => {
            const active = activeStations[ws.id];
            const isOccupied = Boolean(active);
            const branchName = resolveRecordBranch({}, branchesById, currentBranch, language).name;
            return (
              <div
                key={ws.id}
                data-sq="card"
                data-sq-border={!isOccupied ? 'dashed' : 'solid'}
                data-sq-stroke-w={isOccupied && active.stage === 'in_progress' ? 2 : 1}
                style={
                  isOccupied && active.stage === 'in_progress'
                    ? ({ '--sq-stroke': 'var(--pri)' } as React.CSSProperties)
                    : isOccupied && active.stage === 'completed'
                    ? ({ '--sq-stroke': 'rgba(52, 211, 153, 0.8)' } as React.CSSProperties)
                    : undefined
                }
                className={`border-0 transition-colors duration-200 p-5 flex flex-col justify-between min-h-[290px] ${
                  !isOccupied
                    ? 'bg-[var(--panel)]'
                    : active.stage === 'in_progress'
                    ? 'bg-[var(--card)] hover:bg-[var(--hover)] sq-elev-card sq-elev-card-hover'
                    : active.stage === 'completed'
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 sq-elev-card sq-elev-card-hover'
                    : 'bg-[var(--card)] hover:bg-[var(--hover)] sq-elev-card sq-elev-card-hover'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="t-small font-semibold text-[var(--muted)] tabular-nums">
                      {ws.id.toUpperCase()} · {branchName}
                    </span>
                    {isOccupied ? (
                      <span
                        className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                          active.stage === 'waiting'
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            : active.stage === 'in_progress'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {active.stage === 'waiting'
                          ? isRtl ? 'في الانتظار' : 'En Attente'
                          : active.stage === 'in_progress'
                          ? isRtl ? 'قيد الإنجاز' : 'En Cours'
                          : isRtl ? 'مكتمل' : 'Terminé'}
                      </span>
                    ) : (
                      <span className="t-small font-medium text-[var(--muted)]">
                        {isRtl ? 'شاغر' : 'Libre'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      setDrawerOpenerEl(e.currentTarget);
                      setInspectedStationId(ws.id);
                    }}
                    className="w-full text-left rtl:text-right cursor-pointer"
                  >
                    <h3 className="t-label font-semibold text-[var(--ink)] mb-1 hover:text-[var(--brand-text)] transition-colors">{ws.name}</h3>
                    {isOccupied ? (
                      <div className="mt-4 space-y-2 t-cap">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold shrink-0">
                            <User size={16} strokeWidth={2} aria-hidden="true" />
                          </div>
                          <span className="font-semibold text-[var(--ink)] truncate">{active.clientName}</span>
                        </div>
                        <div
                          data-sq="ctl"
                          data-sq-border="none"
                          className="bg-[var(--pod)] p-3"
                        >
                          <span className="t-cap text-[var(--muted)] block">
                            {isRtl ? 'الخدمة' : 'Prestation'}
                          </span>
                          <span className="font-semibold text-[var(--ink)]">{active.serviceName}</span>
                        </div>
                        <div className="flex items-center justify-between pt-1 font-semibold">
                          <span>{isRtl ? 'السعر' : 'Tarif'} :</span>
                          <span className="text-[var(--brand-text)] tabular-nums t-body">
                            {formatMoney(getStationPriceDzd(active), businessCurrency)}
                          </span>
                        </div>
                        {active.startTime && (
                          <div className="flex items-center justify-between text-[var(--muted)] tabular-nums">
                            <span className="flex items-center gap-1">
                              <Clock size={16} strokeWidth={2} aria-hidden="true" />
                              <span>{isRtl ? 'المدة' : 'Durée'}</span>
                            </span>
                            <span>
                              {active.stage === 'in_progress'
                                ? `${computeElapsedMinutesFromIso(active.startTime, nowMs)} min`
                                : `${active.elapsedMinutes ?? 0} min`}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3">
                        <KineticEmptyStateMotion motionKey={`chair-free-${ws.id}`}>
                          <EmptyState
                            variant="compact"
                            tone="neutral"
                            icon={<Scissors size={16} strokeWidth={2} aria-hidden="true" />}
                            title={isRtl ? 'المحطة شاغرة حالياً' : 'Poste disponible'}
                            description={isRtl ? 'اضغط لتعيين عميل' : 'Cliquez pour affecter un client'}
                          />
                        </KineticEmptyStateMotion>
                      </div>
                    )}
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--atr-divider)]">
                  {isReadOnlyAuditor ? (
                    <span className="t-cap text-[var(--muted)] block text-center py-1.5">
                      {isRtl ? 'وضع القراءة فقط' : language === 'en' ? 'Read-only mode' : 'Lecture seule'}
                    </span>
                  ) : isOccupied ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAdvanceStage(ws.id)}
                        data-sq="ctl"
                        data-sq-border="none"
                        className={`flex-1 py-2 px-3 t-small font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                          active.stage === 'waiting'
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : active.stage === 'in_progress'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)]'
                        }`}
                      >
                        {active.stage === 'waiting' ? (
                          <>
                            <Play size={16} strokeWidth={2} aria-hidden="true" />
                            <span>{isRtl ? 'بدء الخدمة' : 'Démarrer'}</span>
                          </>
                        ) : active.stage === 'in_progress' ? (
                          <>
                            <Check size={16} strokeWidth={2} aria-hidden="true" />
                            <span>{isRtl ? 'إنهاء الخدمة' : 'Terminer'}</span>
                          </>
                        ) : (
                          <>
                            <CreditCard size={16} strokeWidth={2} aria-hidden="true" />
                            <span>{isRtl ? 'تحصيل الفاتورة' : 'Encaisser'}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => clearSalonChairStation(ws.id)}
                        aria-label={isRtl ? 'إخلاء المحطة' : language === 'en' ? 'Clear chair' : 'Libérer le fauteuil'}
                        title={isRtl ? 'إخلاء / إلغاء' : language === 'en' ? 'Clear / Cancel' : 'Libérer / Annuler'}
                        data-sq="ctl"
                        data-sq-border="none"
                        className="p-2 bg-[var(--chip)] hover:bg-rose-500/15 text-[var(--muted)] hover:text-rose-600 transition-colors cursor-pointer shrink-0"
                      >
                        <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetStationId(ws.id);
                        setIsAddClientModalOpen(true);
                      }}
                      data-sq="ctl"
                      data-sq-border="none"
                      className="w-full py-2 px-3 bg-[var(--chip)] hover:bg-[var(--hover)] t-small font-semibold text-[var(--atr-ink-2)] hover:text-[var(--brand-text)] transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus size={16} strokeWidth={2} aria-hidden="true" />
                      <span>{isRtl ? 'إسناد زبون' : 'Assigner'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </ScreenPod>
      </div>
      </TabTransitionPanel>
      )}

      <KineticSlideOverInspector<any>
        isOpen={inspectedStation !== null}
        item={inspectedStation}
        allItems={visibleStations}
        keyExtractor={(w) => w.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectedStation?.name || ''}
        subtitle={
          inspectedStation && activeStations[inspectedStation.id]
            ? `${activeStations[inspectedStation.id].clientName} · ${activeStations[inspectedStation.id].serviceName}`
            : isRtl ? 'محطة شاغرة' : 'Poste libre prêt pour installation'
        }
        avatarText={inspectedStation ? inspectedStation.id.toUpperCase() : undefined}
        categoryLabel={inspectedStation?.type}
        branchName={resolveRecordBranch({}, branchesById, currentBranch, language).name}
        statusLabel={
          inspectedStation && activeStations[inspectedStation.id]
            ? activeStations[inspectedStation.id].stage === 'completed'
              ? isRtl ? 'مكتمل' : 'Terminé'
              : activeStations[inspectedStation.id].stage === 'in_progress'
              ? isRtl ? 'قيد الإنجاز' : 'En Cours'
              : isRtl ? 'انتظار' : 'En Attente'
            : isRtl ? 'شاغر' : 'Libre'
        }
        statusClassName={
          inspectedStation && activeStations[inspectedStation.id]
            ? activeStations[inspectedStation.id].stage === 'completed'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--chip)] text-[var(--ink)]'
        }
        tabs={[
          { id: 'overview', label: isRtl ? 'المحطة' : 'Poste & Statut' },
          { id: 'service', label: isRtl ? 'الخدمة' : 'Prestation' },
          { id: 'checkout', label: isRtl ? 'التحصيل' : 'Encaissement' },
        ]}
        onClose={() => setInspectedStationId(null)}
        onSelectItem={(w) => setInspectedStationId(w.id)}
        renderBody={(ws, activeTab) => {
          const st = activeStations[ws.id];
          if (activeTab === 'service') {
            return (
              <InspectorSection index={0} title={isRtl ? 'تفاصيل الجلسة' : 'Détails prestation'}>
                <InspectorCard>
                  <InspectorKeyValue label="Client" value={st?.clientName || 'Aucun client installé'} mono={false} />
                  <InspectorKeyValue label="Prestation" value={st?.serviceName || '—'} tone="accent" mono={false} />
                  <InspectorKeyValue label="Styliste" value={st?.currentStylistName || '—'} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (activeTab === 'checkout') {
            return (
              <InspectorSection index={0} title={isRtl ? 'قيمة الفاتورة' : 'Encaissement poste'}>
                <InspectorBigStat
                  value={st ? formatMoney(getStationPriceDzd(st), businessCurrency) : formatMoney(0, businessCurrency)}
                  tone={st ? 'accent' : 'ok'}
                  action={
                    st && !isReadOnlyAuditor
                      ? {
                          label: isRtl ? 'تحصيل الآن' : 'Passer en caisse',
                          onClick: () => {
                            setInspectedStationId(null);
                            setCheckoutModalStationKey(ws.id);
                          },
                        }
                      : undefined
                  }
                />
              </InspectorSection>
            );
          }

          return (
            <>
              {!isReadOnlyAuditor && (
                <InspectorSection index={0} title={isRtl ? 'إجراءات المحطة' : 'Actions rapides'}>
                  <InspectorQuickActions
                    actions={[
                      st
                        ? {
                            id: 'advance',
                            label:
                              st.stage === 'waiting'
                                ? 'Démarrer'
                                : st.stage === 'in_progress'
                                ? 'Terminer'
                                : 'Encaisser',
                            icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => handleAdvanceStage(ws.id),
                          }
                        : {
                            id: 'assign',
                            label: 'Assigner Client',
                            icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              setInspectedStationId(null);
                              setTargetStationId(ws.id);
                              setIsAddClientModalOpen(true);
                            },
                          },
                      ...(st
                        ? [
                            {
                              id: 'clear',
                              label: isRtl ? 'إخلاء' : 'Libérer',
                              icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => {
                                clearSalonChairStation(ws.id);
                                setInspectedStationId(null);
                              },
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
              )}
              <InspectorSection index={1} title="Synthèse Poste">
                <InspectorCard>
                  <InspectorKeyValue label="Poste" value={ws.name} mono={false} />
                  <InspectorKeyValue label="Client actif" value={st?.clientName || 'Libre'} mono={false} />
                  <InspectorKeyValue label="Montant en cours" value={st ? formatMoney(getStationPriceDzd(st), businessCurrency) : '—'} tone="accent" isLast />
                </InspectorCard>
              </InspectorSection>
              {!st && !isReadOnlyAuditor && (
                <InspectorSection index={2}>
                  <InspectorWideButton
                    label="Installer un Client au Fauteuil"
                    icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => {
                      setInspectedStationId(null);
                      setTargetStationId(ws.id);
                      setIsAddClientModalOpen(true);
                    }}
                  />
                </InspectorSection>
              )}
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={Boolean(activeCheckoutStation)}
        onClose={() => setCheckoutModalStationKey(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {retainedCheckoutStation &&
          (() => {
            const grossPrice = getStationPriceDzd(retainedCheckoutStation);
            const grossWithRetail = grossPrice + checkoutRetailTotalDzd;
            const tipAmt = Math.max(0, Number(checkoutTipDzd || 0));
            const grossAfterPromo = Math.max(0, grossWithRetail - chairPromoDiscountDzd);
            const netAfterRewards = Math.max(0, grossAfterPromo - checkoutRewardsDraft.totalDiscountDzd + tipAmt);
            const timbreAmt =
              applyTimbreFiscalSetting && paymentMethod === 'cash' && netAfterRewards > 0
                ? calculateArt317Timbre(netAfterRewards)
                : 0;
            const walletInfo = resolveStationPartyAndWallet(retainedCheckoutStation);
            const matchedParty = walletInfo.party;
            const walletDzd = walletInfo.spendableDzd;
            return (
              <div
                data-sq="panel"
                data-sq-border="solid"
                dir={isRtl ? 'rtl' : 'ltr'}
                className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-[var(--atr-divider)] shrink-0">
                  <h3 className="t-card font-semibold text-[var(--ink)] text-start">
                    {isRtl ? 'تحصيل فاتورة الصالون' : 'Encaissement Express Salon'}
                  </h3>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
                  <div
                    data-sq="card"
                    data-sq-border="none"
                    className="bg-[var(--panel)] border-0 p-4 t-cap space-y-2"
                  >
                    <div className="flex justify-between font-medium text-[var(--ink)] pb-2 border-b border-[var(--atr-divider)]">
                      <span>{retainedCheckoutStation.clientName}</span>
                      <span className="text-[var(--muted)]">{retainedCheckoutStation.serviceName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{isRtl ? 'سعر الخدمة' : 'Prestation'}</span>
                      <span className="tabular-nums font-semibold">
                        {formatMoney(grossPrice, businessCurrency)}
                      </span>
                    </div>
                    {checkoutRetailTotalDzd > 0 && (
                      <div className="flex justify-between">
                        <span>{isRtl ? 'منتجات البيع' : 'Produits Boutique'}</span>
                        <span className="tabular-nums font-semibold">
                          +{formatMoney(checkoutRetailTotalDzd, businessCurrency)}
                        </span>
                      </div>
                    )}
                    {tipAmt > 0 && (
                      <div className="flex justify-between">
                        <span>{isRtl ? 'إكرامية' : 'Pourboire'}</span>
                        <span className="tabular-nums font-semibold">
                          +{formatMoney(tipAmt, businessCurrency)}
                        </span>
                      </div>
                    )}
                    {chairPromoDiscountDzd > 0 && (
                      <div className="flex justify-between text-[var(--ok-fg)] font-medium tabular-nums">
                        <span>{isRtl ? 'تخفيض العرض' : language === 'en' ? 'Promotion' : 'Remise Promotion'}</span>
                        <span>-{formatMoney(chairPromoDiscountDzd, businessCurrency)}</span>
                      </div>
                    )}
                    {checkoutRewardsDraft.totalDiscountDzd > 0 && (
                      <div className="flex justify-between text-[var(--ok-fg)] font-medium tabular-nums">
                        <span>{isRtl ? 'خصم المكافآت / الرصيد' : 'Déduction Fidélité / Avoir'}</span>
                        <span>-{formatMoney(checkoutRewardsDraft.totalDiscountDzd, businessCurrency)}</span>
                      </div>
                    )}
                    {timbreAmt > 0 && (
                      <div className="flex justify-between text-amber-600 font-medium tabular-nums">
                        <span>{isRtl ? 'طابع المادة 317' : 'Timbre Art. 317'}</span>
                        <span>+{formatMoney(timbreAmt, businessCurrency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-[var(--atr-divider)] font-semibold t-label">
                      <span>{isRtl ? 'الإجمالي' : 'Total Net'}</span>
                      <span className="text-[var(--brand-text)] tabular-nums">
                        {formatMoney(netAfterRewards + timbreAmt, businessCurrency)}
                      </span>
                    </div>
                  </div>

                  {sellableRetailProducts.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="t-small font-medium text-[var(--atr-ink-2)] block">
                        {isRtl ? 'منتجات إضافية' : language === 'en' ? 'Retail Add-ons' : 'Produits additionnels'}
                      </span>
                      <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                        {sellableRetailProducts.slice(0, 8).map((prod) => {
                          const existing = checkoutRetailItems.find((i) => i.productId === prod.id);
                          const qty = existing?.quantity || 0;
                          const unitPrice = Number(prod.price?.amount ?? 0);
                          return (
                            <div key={prod.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--panel)] t-cap">
                              <span className="truncate flex-1">{prod.name} · {formatMoney(unitPrice, businessCurrency)}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCheckoutRetailItems((prev) =>
                                      qty <= 1
                                        ? prev.filter((i) => i.productId !== prod.id)
                                        : prev.map((i) => (i.productId === prod.id ? { ...i, quantity: qty - 1 } : i))
                                    )
                                  }
                                  className="w-6 h-6 rounded bg-[var(--chip)] font-semibold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-5 text-center tabular-nums font-semibold">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCheckoutRetailItems((prev) =>
                                      existing
                                        ? prev.map((i) =>
                                            i.productId === prod.id
                                              ? { ...i, quantity: Math.min(Number(prod.stockQuantity || 0), qty + 1) }
                                              : i
                                          )
                                        : [...prev, { productId: prod.id, quantity: 1 }]
                                    )
                                  }
                                  className="w-6 h-6 rounded bg-[var(--pri)] text-[var(--on-pri)] font-semibold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <LabelInput
                    field="ChairCheckoutTip"
                    label={isRtl ? 'إكرامية' : language === 'en' ? 'Tip' : 'Pourboire'}
                    type="number"
                    min={0}
                    value={checkoutTipDzd}
                    onChange={setCheckoutTipDzd}
                    width="100%"
                    height={38}
                    corner={12}
                  />

                  <CheckoutPromotionsWidget
                    branchId={currentBranch?.id}
                    partyId={matchedParty?.id}
                    customerName={retainedCheckoutStation.clientName}
                    subtotalHtDzd={grossPrice}
                    tvaRate={chairPromoTvaRate}
                    itemIds={chairMatchedServiceIds}
                    manualCode={checkoutPromoCode}
                    onManualCodeChange={setCheckoutPromoCode}
                    evaluation={chairPromoEval}
                    compact
                  />

                  <CheckoutRewardsWidget
                    partyId={matchedParty?.id}
                    phone={retainedCheckoutStation.clientPhone}
                    grossPayableDzd={grossAfterPromo}
                    value={checkoutRewardsDraft}
                    onChange={setCheckoutRewardsDraft}
                    compact
                  />

                  {matchedParty && walletDzd > 0 && (
                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold tabular-nums">
                      <span>{isRtl ? 'رصيد Avoir متاح' : 'Solde Avoir disponible'}</span>
                      <span>{formatMoney(walletDzd, businessCurrency)}</span>
                    </div>
                  )}
                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={paymentMethod}
                    onChange={setPaymentMethod}
                    options={[
                      { value: 'cash', label: 'Espèces' },
                      { value: 'baridimob', label: 'BaridiMob' },
                      { value: 'cib', label: 'CIB' },
                      ...(matchedParty && walletDzd > 0
                        ? [{ value: 'wallet', label: isRtl ? 'رصيد Avoir' : 'Avoir' }]
                        : []),
                    ]}
                  />
                </div>
                <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
                  <Button
                    type="button"
                    tone="soft"
                    size={40}
                    onClick={() => setCheckoutModalStationKey(null)}
                  >
                    {isRtl ? 'إلغاء' : 'Annuler'}
                  </Button>
                  <Button
                    type="button"
                    tone="accent"
                    size={40}
                    disabled={isCheckingOut || isReadOnlyAuditor}
                    onClick={() => void handleConfirmCheckout()}
                  >
                    {isRtl ? 'تأكيد' : 'Valider'}
                  </Button>
                </div>
              </div>
          );
        })()}
      </KineticModalShell>

      <KineticModalShell
        isOpen={isWorkstationsModalOpen && !isReadOnlyAuditor}
        onClose={() => {
          setIsWorkstationsModalOpen(false);
          setEditingWsId(null);
          setWsNameInput('');
        }}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isRtl ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[85dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {isRtl ? 'إدارة محطات الصالون' : language === 'en' ? 'Manage Salon Chairs' : 'Gestion des Postes & Fauteuils'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setIsWorkstationsModalOpen(false);
                setEditingWsId(null);
                setWsNameInput('');
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!wsNameInput.trim() || isReadOnlyAuditor) return;
                if (editingWsId) {
                  updateSalonWorkstation(editingWsId, {
                    name: wsNameInput.trim(),
                    type: wsTypeInput,
                  });
                } else {
                  addSalonWorkstation({
                    name: wsNameInput.trim(),
                    zone: wsTypeInput,
                  });
                }
                setEditingWsId(null);
                setWsNameInput('');
              }}
              className="space-y-3 pb-4 border-b border-[var(--atr-divider)]"
            >
              <LabelInput
                field="WorkstationName"
                label={isRtl ? 'اسم المحطة' : language === 'en' ? 'Station Name' : 'Nom du poste'}
                value={wsNameInput}
                onChange={setWsNameInput}
                placeholder="Ex: Fauteuil 5 — Brushing"
                required
                width="100%"
                height={40}
                corner={12}
              />
              <LabelSelect
                field="WorkstationType"
                label={isRtl ? 'النوع' : language === 'en' ? 'Zone / Type' : 'Type'}
                value={wsTypeInput}
                onChange={(v) => setWsTypeInput(v as SalonWorkstation['type'])}
                options={[
                  { value: 'StylingChair', label: 'Styling Chair' },
                  { value: 'WashBasin', label: 'Wash Basin' },
                  { value: 'SpaCabin', label: 'Spa Cabin' },
                  { value: 'NailStation', label: 'Nail Station' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <div className="flex justify-end gap-2">
                {editingWsId && (
                  <Button
                    type="button"
                    tone="soft"
                    size={36}
                    onClick={() => {
                      setEditingWsId(null);
                      setWsNameInput('');
                    }}
                  >
                    {isRtl ? 'إلغاء' : 'Annuler'}
                  </Button>
                )}
                <Button type="submit" tone="accent" size={36}>
                  {editingWsId ? (isRtl ? 'تحديث' : 'Mettre à jour') : (isRtl ? 'إضافة محطة' : 'Ajouter Poste')}
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              {workstationsList.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)]"
                >
                  <div className="min-w-0">
                    <div className="t-small font-semibold text-[var(--ink)] truncate">{ws.name}</div>
                    <div className="t-cap text-[var(--muted)]">{ws.type}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWsId(ws.id);
                        setWsNameInput(ws.name);
                        setWsTypeInput((ws.type as SalonWorkstation['type']) || 'StylingChair');
                      }}
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                      aria-label="Modifier poste"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSalonWorkstation(ws.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="Supprimer poste"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={isAddClientModalOpen}
        onClose={() => setIsAddClientModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isRtl ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] border-0 [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] text-start">
              {isRtl ? 'تسكين زبون' : 'Installer un Client au Fauteuil'}
            </h3>
            <button
              type="button"
              aria-label={isRtl ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsAddClientModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] cursor-pointer hover:bg-[var(--hover)] transition-colors"
            >
              ✕
            </button>
          </div>
          <form id="salon-kiosk-add-client-form" onSubmit={handleAddNewClientToStation} noValidate className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            {addClientError && (
              <div role="alert" data-testid="salon-add-client-error" className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
                {addClientError}
              </div>
            )}
            <LabelSelect
              field="targetStationId"
              width="100%"
              height={40}
              corner={12}
              label={isRtl ? 'محطة العمل' : 'Poste'}
              value={targetStationId}
              onChange={setTargetStationId}
              options={workstationsList.map((ws) => ({
                value: ws.id,
                label: ws.name,
              }))}
            />
            <LabelInput
              field="newClientName"
              width="100%"
              height={40}
              corner={12}
              label={isRtl ? 'اسم الزبون' : 'Nom du client'}
              required
              value={newClientName}
              onChange={(val) => {
                setNewClientName(val);
                if (newClientPartyId) setNewClientPartyId(undefined);
              }}
              placeholder="Ex: Karim Mansouri"
            />
            <LabelInput
              field="newClientPhone"
              width="100%"
              height={40}
              corner={12}
              label={isRtl ? 'رقم الهاتف' : 'Téléphone'}
              value={newClientPhone}
              onChange={setNewClientPhone}
              placeholder="0550 12 34 56"
            />
            <LabelSelect
              field="selectedServiceId"
              width="100%"
              height={40}
              corner={12}
              label={isRtl ? 'الخدمة' : 'Prestation'}
              value={selectedServiceId}
              onChange={setSelectedServiceId}
              options={servicesCatalog.map((s) => ({
                value: s.id,
                label: `${s.name} — ${formatMoney(s.price, businessCurrency)}`,
              }))}
            />
            <LabelSelect
              field="selectedStylistId"
              width="100%"
              height={40}
              corner={12}
              label={isRtl ? 'المصففة' : 'Styliste'}
              value={selectedStylistId}
              onChange={setSelectedStylistId}
              options={staff.map((st) => ({
                value: st.id,
                label: st.fullName,
              }))}
            />
          </form>
          <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsAddClientModalOpen(false)}
            >
              {isRtl ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              form="salon-kiosk-add-client-form"
              tone="accent"
              size={40}
            >
              {isRtl ? 'تسكين' : 'Installer'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(lastReceipt)}
        onClose={() => setLastReceipt(null)}
        language={language}
        format="80mm"
        docTypeKey="receipt"
        title={isRtl ? 'وصل التحصيل جاهز' : 'Ticket de Caisse Validé'}
        subtitle={retainedReceipt?.receiptNumber}
        pages={
          retainedReceipt
            ? ([
                {
                  id: String(retainedReceipt.receiptNumber || 'receipt'),
                  title: isRtl ? 'وصل التحصيل جاهز' : 'Ticket de Caisse Validé',
                  subtitle: retainedReceipt.receiptNumber,
                  sections: [
                    {
                      rows: [
                        { label: 'Client', value: retainedReceipt.clientName },
                        { label: 'Service', value: retainedReceipt.serviceName },
                        ...(retainedReceipt.timbreFiscalDzd > 0
                          ? [{ label: 'Timbre Art. 317', value: formatMoney(retainedReceipt.timbreFiscalDzd, businessCurrency) }]
                          : []),
                        {
                          label: 'Total',
                          value: formatMoney(retainedReceipt.amountDzd + retainedReceipt.timbreFiscalDzd, businessCurrency),
                        },
                      ],
                    },
                  ],
                  qrValue: `ATRIUM:SALON:${retainedReceipt.receiptNumber}`,
                },
              ] satisfies PrintSheetPage[])
            : []
        }
      />

      {isChairScannerOpen && (
        <UniversalCameraScannerModal
          isOpen={isChairScannerOpen}
          onClose={() => setIsChairScannerOpen(false)}
          title={isRtl ? 'ماسح الصالون · بطاقة العميل QR / NFC' : 'Scanner Salon · Pass Client QR / NFC'}
        />
      )}
    </div>
  );
});

SalonQuickChairKiosk.displayName = 'SalonQuickChairKiosk';
