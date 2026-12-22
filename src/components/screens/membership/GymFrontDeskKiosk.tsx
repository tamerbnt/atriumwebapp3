import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Scan,
  UserCheck,
  AlertTriangle,
  XCircle,
  Clock,
  Printer,
  CheckCircle2,
  Ticket,
  CreditCard,
  Banknote,
  Building2,
  QrCode,
  Search,
  RotateCcw,
  Ban,
} from 'lucide-react';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { StaffCardScannerPanel } from '../../common/cards/StaffCardScannerPanel';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentMembersFromState,
  selectCurrentPlansFromState,
  selectCurrentMemberCheckInsFromState,
  selectCurrentWalkInTicketsFromState,
  selectCurrentCrmCredentialsFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { evaluateDayPassTotals, parseMemberQrPayload } from '../../../utils/membershipDepth';
import { extractAutoIdTokenFromInput, parseAtriumToken } from '../../../utils/autoIdEngine';
import { sequenceService, toValidUuid } from '../../../lib/supabase/index';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonKioskGrid, SkeletonPageHeader } from '../../ui/skeleton/StructuralSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { BeadTabs, BeadTabOption } from '../../ui/live/BeadTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import type { BoutiqueCatalogItem } from '../../shared/boutique/boutiqueTypes';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentProductsFromState,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { ShoppingBag } from 'lucide-react';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorProgressBar,
  InspectorListItem,
  KineticEmptyStateMotion,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  useRetainedModalValue,
} from '../../ui/kinetic';

export const GymFrontDeskKiosk: React.FC = React.memo(() => {
  const {
    members,
    plans,
    branches,
    currentBranch,
    currentBranchId,
    currentBusinessId,
    account,
    currentUser,
    memberCheckIns,
    walkInTickets,
    crmCredentials,
    language,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
    products,
    activeMembershipRole,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      members: selectCurrentMembersFromState(s),
      plans: selectCurrentPlansFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBranchId: s.currentBranchId,
      currentBusinessId: s.currentBusinessId,
      account: s.account,
      currentUser: s.currentUser,
      memberCheckIns: selectCurrentMemberCheckInsFromState(s),
      walkInTickets: selectCurrentWalkInTicketsFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
      products: selectCurrentProductsFromState(s),
      activeMembershipRole: s.activeMembershipRole,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const defaultDayPassDzd = Math.max(
    1,
    currentBusinessConfig?.categorySettings?.defaultDayPassDzd ?? 1000
  );
  const defaultTimbreEnabled = Boolean(currentBusinessConfig?.applyTimbreFiscal ?? true);
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'membership_session',
        activeMembershipRole || 'owner',
        currentBusinessConfig
      ),
    [activeMembershipRole, currentBusinessConfig]
  );
  const canUseCameraOrNfc = Boolean(
    capabilities.channels.cameraQr || capabilities.channels.webNfc
  );
  const currency = currentBusinessConfig?.currency || 'DZD';
  const dayPassPresetAmounts = useMemo(() => {
    const low = Math.max(100, Math.round((defaultDayPassDzd * 0.5) / 50) * 50);
    const high = Math.round((defaultDayPassDzd * 1.5) / 50) * 50;
    return Array.from(new Set([low, defaultDayPassDzd, high]))
      .sort((a, b) => a - b)
      .map((amt) => String(amt));
  }, [defaultDayPassDzd]);

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const [kioskTab, setKioskTab] = useState<'checkins' | 'day_passes' | 'boutique'>('checkins');
  const kioskTabTransition = useTabTransition(kioskTab, { kind: 'bead' });
  const deskPerms = useMemo(
    () =>
      resolveBoutiquePermissions('membership_session', {
        currentUser,
        accountId: account?.id,
        businessId: currentBusinessId || undefined,
        branchId: currentBranch?.id,
        activeMembershipRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBusinessId, currentBranch?.id, activeMembershipRole, currentBusinessConfig]
  );
  const boutiqueCatalogItems: BoutiqueCatalogItem[] = useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        kind: 'product',
        name: p.name,
        sku: p.sku || p.id.slice(-6).toUpperCase(),
        barcode: p.barcode,
        category: p.category || 'Pro-Shop',
        priceDzd: p.price?.amount ?? 0,
        costDzd: Number(p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount ?? 0) * 0.6)),
        stockQuantity: p.stockQuantity ?? 0,
        reorderLevel: p.reorderLevel ?? 5,
        unit: p.unit || 'pcs',
        taxRate: p.taxRate,
        isActive: p.isActive !== false,
        branchId: p.branchId,
        facilityId: p.facilityId,
        description: p.description,
        rawProduct: p,
      })),
    [products]
  );
  const isRtl = language === 'ar';
  const kioskTabOptions: BeadTabOption[] = useMemo(() => {
    const opts: BeadTabOption[] = [
      {
        id: 'checkins',
        label: isRtl ? 'البوابة والتذاكر' : language === 'en' ? 'Turnstile & Passes' : 'Passages & Tourniquet',
        icon: <Scan size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        id: 'day_passes',
        label: isRtl ? 'سجل التذاكر' : language === 'en' ? 'Day Passes Log' : 'Pass Journée',
        count: walkInTickets.length,
        icon: <Ticket size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
    ];
    if (deskPerms.canUseCaisse && !isReadOnlyAuditor) {
      opts.push({
        id: 'boutique',
        label: isRtl ? 'المتجر والصندوق' : language === 'en' ? 'Pro-Shop Caisse' : 'Boutique & Caisse',
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      });
    }
    return opts;
  }, [deskPerms.canUseCaisse, isReadOnlyAuditor, isRtl, language, walkInTickets.length]);

  const {
    checkInMember,
    addWalkInTicket,
    voidOrRefundWalkInTicket,
    retryCloudSync,
  } = useAtriumActions();

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: members.length > 0,
  });

  const [scanInput, setScanInput] = useState('');
  const [logFilter, setLogFilter] = useState<'All' | 'Granted' | 'Alert'>('All');
  const [lastCheckInResult, setLastCheckInResult] = useState<any>(null);
  const [isWalkInModalOpen, setIsWalkInModalOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInAmount, setWalkInAmount] = useState(() => String(defaultDayPassDzd));
  const [walkInFormError, setWalkInFormError] = useState<string | null>(null);
  const [walkInPaymentMethod, setWalkInPaymentMethod] = useState('cash');
  const [applyTimbreFiscal, setApplyTimbreFiscal] = useState<boolean>(defaultTimbreEnabled);
  const prevDefaultDayPassRef = useRef(defaultDayPassDzd);
  const prevDefaultTimbreRef = useRef(defaultTimbreEnabled);
  const wasWalkInOpenRef = useRef(false);
  const [lastPrintedTicket, setLastPrintedTicket] = useState<any>(null);
  const [inspectedLogId, setInspectedLogId] = useState<string | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [pendingDuplicateMember, setPendingDuplicateMember] = useState<any | null>(null);
  const [overrideMode, setOverrideMode] = useState<'duplicate' | 'expired'>('duplicate');
  const [isPinOverrideOpen, setIsPinOverrideOpen] = useState(false);
  const [isOverrideReasonOpen, setIsOverrideReasonOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [isCreatingWalkIn, setIsCreatingWalkIn] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [dayPassSearch, setDayPassSearch] = useState('');
  const [dayPassActionModal, setDayPassActionModal] = useState<{
    ticket: any;
    mode: 'void' | 'refund';
  } | null>(null);
  const [dayPassActionReason, setDayPassActionReason] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  useEffect(() => {
    const justOpened = isWalkInModalOpen && !wasWalkInOpenRef.current;
    wasWalkInOpenRef.current = isWalkInModalOpen;
    if (prevDefaultDayPassRef.current !== defaultDayPassDzd) {
      prevDefaultDayPassRef.current = defaultDayPassDzd;
      setWalkInAmount(String(defaultDayPassDzd));
    } else if (justOpened) {
      setWalkInAmount((prev) => (prev.trim() ? prev : String(defaultDayPassDzd)));
    }
    if (prevDefaultTimbreRef.current !== defaultTimbreEnabled || justOpened) {
      prevDefaultTimbreRef.current = defaultTimbreEnabled;
      setApplyTimbreFiscal(defaultTimbreEnabled);
    }
  }, [isWalkInModalOpen, defaultDayPassDzd, defaultTimbreEnabled]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [lastCheckInResult, isWalkInModalOpen]);

  const playChime = useCallback((type: 'success' | 'warning' | 'error') => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      if (type === 'success') {
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
        osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.35);
      } else if (type === 'warning') {
        osc.frequency.setValueAtTime(440, audioCtx.currentTime);
        osc.frequency.setValueAtTime(440, audioCtx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.3);
      } else {
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        osc.frequency.setValueAtTime(164.81, audioCtx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.4);
      }
    } catch (err) {
      console.warn('[GymFrontDeskKiosk] Audio chime unavailable:', err);
    }
  }, []);

  const searchResults = useMemo(() => {
    if (!scanInput.trim() || scanInput.length < 2) return [];
    const parsedQr = parseMemberQrPayload(scanInput);
    const q = scanInput.toLowerCase().trim();
    return members
      .filter((m) => {
        if (parsedQr.isAtriumQr) {
          if (parsedQr.memberId && m.id.toLowerCase() === parsedQr.memberId.toLowerCase()) return true;
          if (parsedQr.cardTag && m.cardId?.toLowerCase() === parsedQr.cardTag.toLowerCase()) return true;
        }
        return (
          m.fullName.toLowerCase().includes(q) ||
          (m.phoneNumber && m.phoneNumber.includes(q)) ||
          (m.cardId && m.cardId.toLowerCase().includes(q)) ||
          m.id.toLowerCase().includes(q)
        );
      })
      .slice(0, 5);
  }, [members, scanInput]);

  const handleValidateCheckIn = useCallback(
    (
      member: any,
      override?: {
        overrideByStaffId?: string;
        overrideReason?: string;
        allowExpiredOrQuotaOverride?: boolean;
      },
      method: 'nfc' | 'qr' | 'manual' = 'qr'
    ) => {
      if (isReadOnlyAuditor) return;
      const activeAccountId = (account?.id || currentBranch?.accountId || '').trim();
      const resolvedBranchId = (currentBranchId || currentBranch?.id || member.branchId || '').trim();
      if (!activeAccountId || !resolvedBranchId) {
        showToast?.({
          type: 'error',
          title: t('tenant_context_missing_title', language),
          message: t('tenant_context_missing_msg', language),
        });
        return;
      }

      const evaluation = checkInMember(member.id, {
        method,
        logDenied: true,
        overrideByStaffId: override?.overrideByStaffId,
        overrideReason: override?.overrideReason,
        allowExpiredOrQuotaOverride: override?.allowExpiredOrQuotaOverride,
      });
      if (!evaluation) return;

      if (evaluation.duplicateBlocked) {
        playChime('warning');
        setOverrideMode('duplicate');
        setPendingDuplicateMember(member);
        setOverrideReason(
          isRtl
            ? 'تصريح مرور استثنائي من المدير'
            : language === 'en'
            ? 'Manager PIN override'
            : 'Forçage autorisé par le gérant'
        );
        setIsPinOverrideOpen(true);
        return;
      }

      let message = isRtl ? 'تم التحقق من الاشتراك بنجاح' : language === 'en' ? 'Access granted' : 'Accès validé avec succès';
      if (evaluation.reasonCode === 'denied_frozen') {
        message = isRtl ? 'الاشتراك مجمّد حالياً' : language === 'en' ? 'Membership frozen/suspended' : 'Abonnement actuellement gelé';
      } else if (evaluation.reasonCode === 'denied_quota') {
        message = isRtl ? 'نفدت جميع الحصص المتاحة في الباقة' : language === 'en' ? 'Session quota exhausted' : 'Nombre de séances épuisé';
      } else if (evaluation.reasonCode === 'denied_expired') {
        message = isRtl ? 'الاشتراك منتهي الصلاحية' : language === 'en' ? 'Membership expired' : 'Abonnement expiré';
      } else if (evaluation.reasonCode === 'warning_expiring') {
        message = isRtl ? 'تنبيه: الاشتراك على وشك الانتهاء' : language === 'en' ? 'Warning: Membership expiring soon' : 'Attention: Abonnement expire bientôt';
      }

      if (evaluation.accessStatus === 'Granted') playChime('success');
      else if (evaluation.accessStatus === 'Warning_Expiring') playChime('warning');
      else playChime('error');

      setLastCheckInResult({
        status: evaluation.accessStatus,
        reasonCode: evaluation.reasonCode,
        message,
        member: {
          ...member,
          remainingSessions: evaluation.remainingSessionsAfter ?? member.remainingSessions,
        },
      });
      setScanInput('');
    },
    [isReadOnlyAuditor, account, currentBranchId, currentBranch, checkInMember, isRtl, language, playChime]
  );

  const handleConfirmDuplicateOverride = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!pendingDuplicateMember || !overrideReason.trim()) return;
      const target = pendingDuplicateMember;
      const reasonText = overrideReason.trim();
      const allowExpired = overrideMode === 'expired';
      setIsOverrideReasonOpen(false);
      setPendingDuplicateMember(null);
      handleValidateCheckIn(target, {
        overrideByStaffId:
          currentUser?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(currentUser.id)
            ? currentUser.id
            : undefined,
        overrideReason: reasonText,
        allowExpiredOrQuotaOverride: allowExpired,
      });
    },
    [pendingDuplicateMember, overrideReason, overrideMode, handleValidateCheckIn, currentUser?.id]
  );

  const handleScanSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!scanInput.trim()) return;
      const trimmed = extractAutoIdTokenFromInput(scanInput.trim());
      const parsedQr = parseMemberQrPayload(trimmed);
      const parsedToken = parseAtriumToken(trimmed);
      const credHit = crmCredentials.find(
        (c) =>
          c.status === 'active' &&
          c.credentialValue.trim().toLowerCase() === trimmed.toLowerCase()
      );
      const exactMatch = members.find(
        (m) =>
          (credHit && m.id === credHit.entityId) ||
          (parsedToken.entityId && m.id.toLowerCase() === parsedToken.entityId.toLowerCase()) ||
          (parsedQr.isAtriumQr &&
            ((parsedQr.memberId && m.id.toLowerCase() === parsedQr.memberId.toLowerCase()) ||
              (parsedQr.cardTag && m.cardId?.toLowerCase() === parsedQr.cardTag.toLowerCase()))) ||
          m.cardId?.toLowerCase() === trimmed.toLowerCase() ||
          m.nfcUid?.toLowerCase() === trimmed.toLowerCase() ||
          m.qrToken?.toLowerCase() === trimmed.toLowerCase() ||
          m.id.toLowerCase() === trimmed.toLowerCase() ||
          (m.phoneNumber && m.phoneNumber.trim() === trimmed)
      );
      if (exactMatch) handleValidateCheckIn(exactMatch);
      else if (searchResults.length === 1) handleValidateCheckIn(searchResults[0]);
      else if (searchResults.length === 0) {
        playChime('error');
        showToast?.({
          type: 'error',
          title: isRtl ? 'لم يتم العثور على المشترك' : 'Adhérent introuvable',
          message: isRtl ? 'تأكد من رقم البطاقة أو الاسم' : 'Aucun membre associé à ce code ou numéro',
        });
      }
    },
    [scanInput, members, crmCredentials, searchResults, handleValidateCheckIn, playChime, isRtl]
  );

  useEffect(() => {
    if (members.length === 0) return;
    registerScanLookupEntries(
      members.map((m) => {
        const credKeys = crmCredentials
          .filter((c) => c.entityId === m.id && c.status === 'active')
          .map((c) => c.credentialValue);
        return {
          keys: [
            m.cardId,
            m.cardNumber,
            m.nfcUid,
            m.qrToken,
            m.id,
            m.phoneNumber,
            `ATRIUM:MEM:${m.id}`,
            ...credKeys,
          ],
          hit: {
            kind: 'client',
            id: m.id,
            vertical: 'membership_session',
            label: m.fullName,
            subtitle: m.membershipPlanName || m.phoneNumber || m.status,
            tokenValue: m.cardId || m.id,
          },
        };
      })
    );
  }, [members, crmCredentials]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const trimmed = extractAutoIdTokenFromInput(event.raw.trim());
      const parsedQr = parseMemberQrPayload(trimmed);
      const credHit = crmCredentials.find(
        (c) =>
          c.status === 'active' &&
          c.credentialValue.trim().toLowerCase() === trimmed.toLowerCase()
      );
      const exactMatch = members.find(
        (m) =>
          (credHit && m.id === credHit.entityId) ||
          (event.lookupHit?.kind === 'client' && m.id === event.lookupHit.id) ||
          (event.parsed.entityId && m.id.toLowerCase() === event.parsed.entityId.toLowerCase()) ||
          (parsedQr.isAtriumQr &&
            ((parsedQr.memberId && m.id.toLowerCase() === parsedQr.memberId.toLowerCase()) ||
              (parsedQr.cardTag && m.cardId?.toLowerCase() === parsedQr.cardTag.toLowerCase()))) ||
          (m.cardId && m.cardId.toLowerCase() === trimmed.toLowerCase()) ||
          m.nfcUid?.toLowerCase() === trimmed.toLowerCase() ||
          m.qrToken?.toLowerCase() === trimmed.toLowerCase() ||
          m.id.toLowerCase() === trimmed.toLowerCase() ||
          (m.phoneNumber && m.phoneNumber.trim() === trimmed)
      );
      if (exactMatch) {
        handleValidateCheckIn(exactMatch);
        return true;
      }
      playChime('error');
      showToast?.({
        type: 'warning',
        title: isRtl ? 'بطاقة غير معروفة' : 'Badge non reconnu',
        message: trimmed,
      });
      return true;
    });
  }, [members, crmCredentials, handleValidateCheckIn, playChime, isRtl]);

  const handleCreateWalkIn = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnlyAuditor || isCreatingWalkIn) return;
      setWalkInFormError(null);
      const parsedAmount = parseFloat(walkInAmount);
      if (!walkInName.trim() || !walkInAmount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        const msg = isRtl
          ? 'يرجى إدخال اسم الزائر ومبلغ الحصة أكبر من الصفر.'
          : language === 'en'
          ? `Please enter visitor name and a positive day-pass amount (${currency}).`
          : `Veuillez saisir le nom du visiteur et un tarif de séance positif (${currency}).`;
        setWalkInFormError(msg);
        showToast?.({
          type: 'warning',
          title: isRtl ? 'بيانات غير مكتملة' : language === 'en' ? 'Validation Required' : 'Saisie Requise',
          message: msg,
        });
        return;
      }
      const activeAccountId = (account?.id || currentBranch?.accountId || '').trim();
      const activeBusinessId = (currentBusinessId || currentBranch?.businessId || '').trim();
      const activeBranchId = (currentBranchId || currentBranch?.id || '').trim();
      if (!activeAccountId || !activeBusinessId || !activeBranchId) {
        showToast?.({
          type: 'error',
          title: t('tenant_context_missing_title', language),
          message: t('tenant_context_missing_msg', language),
        });
        return;
      }

      setIsCreatingWalkIn(true);
      try {
        const seqRes = await sequenceService.allocateFromDeviceBlock({
          businessId: activeBusinessId,
          branchId: activeBranchId,
          docType: 'walk_in_ticket',
        });
        if (!seqRes.data?.formattedNumber) {
          playChime('error');
          showToast?.({
            type: 'error',
            title: isRtl
              ? 'تعذر تخصيص رقم التذكرة'
              : language === 'en'
              ? 'Ticket Number Allocation Failed'
              : 'Attribution de numéro indisponible',
            message:
              seqRes.error ||
              (isRtl
                ? 'اتصل بالخادم لحجز نطاق التذاكر لهذا الجهاز.'
                : language === 'en'
                ? 'Connect once to reserve a sequential ticket block for this device.'
                : 'Connectez-vous pour réserver une plage séquentielle sur cet appareil.'),
          });
          return;
        }

        const amountNum = parsedAmount;
        const dayPassCalc = evaluateDayPassTotals({
          baseAmountDzd: amountNum,
          paymentMethod: walkInPaymentMethod,
          applyTimbreFiscal,
        });
        const timbre = dayPassCalc.timbreDzd;
        const ticketId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : toValidUuid(`wi_${Date.now()}`);
        const ticket = {
          id: ticketId,
          accountId: activeAccountId,
          businessId: activeBusinessId,
          branchId: activeBranchId,
          staffId: currentUser?.id || '',
          ticketNumber: seqRes.data.formattedNumber,
          clientName: walkInName.trim(),
          phone: walkInPhone.trim() || undefined,
          amountDzd: amountNum,
          paymentMethod: walkInPaymentMethod,
          timbreFiscalDzd: timbre,
          issuedAt: new Date().toISOString(),
        };
        addWalkInTicket(ticket as any);
        setLastPrintedTicket(ticket);
        setIsWalkInModalOpen(false);
        setWalkInName('');
        setWalkInPhone('');
        setWalkInAmount(String(defaultDayPassDzd));
        setApplyTimbreFiscal(defaultTimbreEnabled);
        setWalkInFormError(null);
        playChime('success');
      } finally {
        setIsCreatingWalkIn(false);
      }
    },
    [
      isCreatingWalkIn,
      walkInAmount,
      defaultDayPassDzd,
      currency,
      walkInPaymentMethod,
      applyTimbreFiscal,
      account,
      currentBusinessId,
      currentBranchId,
      currentBranch,
      currentUser,
      isRtl,
      language,
      walkInName,
      walkInPhone,
      addWalkInTicket,
      playChime,
    ]
  );

  const dayPassPreview = useMemo(
    () =>
      evaluateDayPassTotals({
        baseAmountDzd: parseFloat(walkInAmount) || 0,
        paymentMethod: walkInPaymentMethod,
        applyTimbreFiscal,
      }),
    [walkInAmount, walkInPaymentMethod, applyTimbreFiscal]
  );

  const { activeMembersCount, grantedLogsCount, alertLogsCount, visibleLogs } = useMemo(() => {
    const active = members.filter((m) => m.status === 'Active').length;
    const granted = memberCheckIns.filter((l) => l.accessStatus === 'Granted').length;
    const alerts = memberCheckIns.filter((l) => l.accessStatus !== 'Granted').length;
    const filtered = memberCheckIns.filter((l) => {
      if (logFilter === 'Granted') return l.accessStatus === 'Granted';
      if (logFilter === 'Alert') return l.accessStatus !== 'Granted';
      return true;
    });
    return {
      activeMembersCount: active,
      grantedLogsCount: granted,
      alertLogsCount: alerts,
      visibleLogs: filtered.slice(0, 20),
    };
  }, [members, memberCheckIns, logFilter]);

  const inspectedLog = useMemo(
    () => (inspectedLogId ? visibleLogs.find((l) => l.id === inspectedLogId) || null : null),
    [inspectedLogId, visibleLogs]
  );
  const inspectedMember = useMemo(
    () => (inspectedLog ? members.find((m) => m.id === inspectedLog.memberId) || null : null),
    [inspectedLog, members]
  );

  const filteredWalkInTickets = useMemo(() => {
    const q = dayPassSearch.trim().toLowerCase();
    return walkInTickets.filter((tk) => {
      if (!q) return true;
      return (
        (tk.ticketNumber || '').toLowerCase().includes(q) ||
        (tk.clientName || '').toLowerCase().includes(q) ||
        (tk.phone || '').toLowerCase().includes(q)
      );
    });
  }, [walkInTickets, dayPassSearch]);

  const retainedLastPrintedTicket = useRetainedModalValue(lastPrintedTicket);

  if (showSkeleton && (members.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <div className="w-full space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync}
        />
        <SkeletonPageHeader />
        <ScreenPod>
          <SkeletonKioskGrid count={8} />
        </ScreenPod>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 relative" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync}
      />

      <ScreenHeaderBar
        icon={<Scan size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isRtl ? 'الدخول' : language === 'en' ? 'Check-In' : 'Borne'}
        primaryAction={
          !isReadOnlyAuditor && kioskTab !== 'boutique'
            ? {
                label: isRtl ? 'بيع تذكرة حصة (Pass)' : language === 'en' ? 'Sell Day Pass' : 'Vendre Pass Séance',
                icon: <Ticket size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => setIsWalkInModalOpen(true),
                dataAction: 'primary',
              }
            : undefined
        }
      />

      <BeadTabs
        options={kioskTabOptions}
        value={kioskTab}
        onValueChange={(v) => setKioskTab(v as 'checkins' | 'day_passes' | 'boutique')}
        onTransitionSettle={kioskTabTransition.notifySettled}
        aria-label={isRtl ? 'أقسام الاستقبال' : language === 'en' ? 'Front Desk Views' : 'Vues Accueil'}
      />

      <TabTransitionPanel
        isSwitching={kioskTabTransition.isSwitching}
        revealKey={kioskTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={kioskTab === 'day_passes' ? 'collection_table' : 'kiosk'}
          />
        }
      >
        {kioskTabTransition.settledTab === 'boutique' && deskPerms.canUseCaisse && !isReadOnlyAuditor ? (
          <BoutiqueWorkspace
            hideHeader
            category="membership_session"
            catalogItems={boutiqueCatalogItems}
          />
        ) : kioskTabTransition.settledTab === 'day_passes' ? (
          <div data-testid="gym-day-passes-log" className="space-y-6">
            <ScreenPod>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--atr-divider)]">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" aria-hidden="true" />
                  <input
                    type="search"
                    value={dayPassSearch}
                    onChange={(e) => setDayPassSearch(e.target.value)}
                    placeholder={isRtl ? 'بحث بالاسم أو رقم التذكرة...' : language === 'en' ? 'Search ticket #, visitor, or phone...' : 'Rechercher n° ticket, visiteur ou téléphone...'}
                    className="w-full h-10 ps-9 pe-3 rounded-xl bg-[var(--panel)] border border-[var(--line)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30"
                  />
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums">
                  {filteredWalkInTickets.length} {isRtl ? 'تذكرة' : language === 'en' ? 'passes' : 'tickets'}
                </span>
              </div>

              {filteredWalkInTickets.length === 0 ? (
                <div className="py-10">
                  <EmptyState
                    variant="compact"
                    icon={<Ticket size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={isRtl ? 'لا توجد تذاكر مسجلة' : language === 'en' ? 'No day passes issued' : 'Aucun pass séance émis'}
                    description={isRtl ? 'أصدر تذكرة جديدة للزوار من زر البيع.' : language === 'en' ? 'Issue a walk-in pass from the header button.' : 'Émettez un pass visiteur depuis le bouton ci-dessus.'}
                  />
                </div>
              ) : (
                <div className="divide-y divide-[var(--atr-divider)]">
                  {filteredWalkInTickets.map((tk) => {
                    const totalDzd = Number(tk.amountDzd || 0) + Number(tk.timbreFiscalDzd || 0);
                    const isVoided = tk.status === 'voided';
                    const isRefunded = tk.status === 'refunded';
                    const isInactive = isVoided || isRefunded;
                    return (
                      <div key={tk.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="t-small font-semibold text-[var(--ink)]">{tk.clientName}</span>
                            <span className="t-cap font-mono text-[var(--muted)] tabular-nums">{tk.ticketNumber}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                isVoided
                                  ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  : isRefunded
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                  : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                              }`}
                            >
                              {isVoided
                                ? isRtl ? 'ملغاة' : language === 'en' ? 'Voided' : 'Annulé'
                                : isRefunded
                                ? isRtl ? 'مسترجعة' : language === 'en' ? 'Refunded' : 'Remboursé'
                                : isRtl ? 'نشطة' : language === 'en' ? 'Active' : 'Actif'}
                            </span>
                          </div>
                          <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5">
                            {new Date(tk.issuedAt).toLocaleString()} · {tk.paymentMethod?.toUpperCase() || 'CASH'}
                            {tk.phone ? ` · ${tk.phone}` : ''}
                            {tk.timbreFiscalDzd > 0 ? ` · +${formatMoney(tk.timbreFiscalDzd, currency)} timbre` : ''}
                            {tk.refundReason ? ` · ${tk.refundReason}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`t-label font-semibold tabular-nums ${isInactive ? 'line-through text-[var(--muted)]' : 'text-[var(--brand-text)]'}`}>
                            {formatMoney(totalDzd, currency)}
                          </span>
                          <Button
                            type="button"
                            tone="soft"
                            size={32}
                            onClick={() => setLastPrintedTicket(tk)}
                            aria-label={isRtl ? 'معاينة وطباعة' : 'Preview & Print'}
                          >
                            <Printer size={14} strokeWidth={2} aria-hidden="true" />
                          </Button>
                          {!isInactive && !isReadOnlyAuditor && (
                            <>
                              <Button
                                type="button"
                                tone="soft"
                                size={32}
                                data-testid={`void-walkin-${tk.id}`}
                                onClick={() => {
                                  setDayPassActionReason('');
                                  setDayPassActionModal({ ticket: tk, mode: 'void' });
                                }}
                              >
                                <Ban size={14} strokeWidth={2} aria-hidden="true" className="me-1" />
                                {isRtl ? 'إلغاء' : language === 'en' ? 'Void' : 'Annuler'}
                              </Button>
                              <Button
                                type="button"
                                tone="soft"
                                size={32}
                                data-testid={`refund-walkin-${tk.id}`}
                                onClick={() => {
                                  setDayPassActionReason('');
                                  setDayPassActionModal({ ticket: tk, mode: 'refund' });
                                }}
                              >
                                <RotateCcw size={14} strokeWidth={2} aria-hidden="true" className="me-1" />
                                {isRtl ? 'استرجاع' : language === 'en' ? 'Refund' : 'Rembourser'}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScreenPod>
          </div>
        ) : (
          <div className="space-y-6">
            <ScreenKpiBanner
              heading={isRtl ? 'بوابة الدخول وتدفق الاستقبال' : language === 'en' ? 'Access Control & Check-Ins' : 'Contrôle d’Accès & Passages Directs'}
              language={language}
              primaryCard={{
                label: isRtl ? 'دخول اليوم المقبول' : language === 'en' ? 'Granted Check-Ins' : 'Passages Validés',
                badgeText: `↗ ${memberCheckIns.length} total`,
                count: grantedLogsCount,
                tone: 'emerald',
                isActive: logFilter === 'Granted',
                onToggle: () => setLogFilter((p) => (p === 'Granted' ? 'All' : 'Granted')),
              }}
              secondaryCard={{
                label: isRtl ? 'تنبيهات ورفض البوابة' : language === 'en' ? 'Expiring & Denied' : 'Alertes & Refus Portique',
                badgeText: isRtl ? 'تنبيهات' : 'alertes',
                count: alertLogsCount,
                tone: 'terracotta',
                isActive: logFilter === 'Alert',
                onToggle: () => setLogFilter((p) => (p === 'Alert' ? 'All' : 'Alert')),
              }}
              darkCard={{
                label: isRtl ? 'المشتركون النشطون' : language === 'en' ? 'Active Members' : 'Adhérents Actifs',
                badgePrefix: '',
                badgeCount: walkInTickets.length,
                badgeSuffix: isRtl ? 'تذاكر' : 'pass',
                valuePrefix: '',
                valueCount: activeMembersCount,
                caption: `${currentBranch?.name || 'Portique'} · ${isRtl ? 'متصل' : 'Opérationnel'}`,
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <ScreenPod>
            <form onSubmit={handleScanSubmit} className="relative space-y-3">
              <label
                htmlFor="barcodeInput"
                className="block t-card font-semibold tracking-[-0.018em] rtl:tracking-normal text-[var(--ink)]"
              >
                {isRtl
                  ? 'مسح رمز الباركود أو بطاقة NFC أو الاسم'
                  : 'Scanner Code-Barres / Badge NFC / Recherche Adhérent'}
              </label>
              <div
                data-sq="card"
                data-sq-border="none"
                className="flex items-center gap-3 h-14 px-4 bg-[var(--panel)] focus-within:bg-[var(--card)] focus-within:ring-2 focus-within:ring-[var(--pri)]/30 transition-all"
              >
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Scan size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <input
                  id="barcodeInput"
                  ref={inputRef}
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder={
                    isRtl
                      ? 'امسح الباركود أو ابدأ بالكتابة...'
                      : 'Scanner le badge ou taper le nom/téléphone...'
                  }
                  className="flex-1 min-w-0 h-full bg-transparent border-0 t-card font-medium text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
                  dir="ltr"
                />
                {!isReadOnlyAuditor && (
                  <>
                    {canUseCameraOrNfc && (
                      <button
                        type="button"
                        onClick={() => setIsScannerModalOpen(true)}
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border="solid"
                        className="shrink-0 h-10 px-3 bg-[var(--card)] text-[var(--ink)] t-small font-semibold hover:bg-[var(--hover)] transition-colors cursor-pointer flex items-center gap-1.5"
                        title={isRtl ? 'مسح بالكاميرا / NFC' : 'Scanner Caméra / NFC'}
                        aria-label="Open front desk camera and NFC scanner"
                      >
                        <QrCode size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="submit"
                      data-no-liquid="true"
                      data-sq="ctl"
                      data-sq-border="none"
                      className="shrink-0 h-10 px-4 bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] t-small font-semibold transition-colors cursor-pointer"
                    >
                      {isRtl ? 'تحقق' : 'Valider'}
                    </button>
                  </>
                )}
              </div>
              {searchResults.length > 0 && (
                <div className="sq-elev-pop absolute z-20 left-0 right-0 mt-2">
                  <div
                    data-sq="card"
                    data-sq-border="solid"
                    className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] overflow-hidden divide-y divide-[var(--line)]"
                  >
                    {searchResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isReadOnlyAuditor}
                        onClick={() => {
                          if (!isReadOnlyAuditor) handleValidateCheckIn(m);
                        }}
                        className="w-full text-left rtl:text-right p-3 hover:bg-[var(--hover)] disabled:opacity-60 flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[var(--chip)] flex items-center justify-center font-semibold t-small text-[var(--brand-text)]">
                            {m.fullName.charAt(0)}
                          </div>
                          <div>
                            <p className="t-small font-semibold text-[var(--ink)]">{m.fullName}</p>
                            <p className="t-cap text-[var(--muted)]">
                              {m.phoneNumber || m.id} • {m.membershipPlanName || 'Pass'} •{' '}
                              {resolveRecordBranch(m, branchesById, currentBranch, language).name}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`t-small font-semibold px-2 py-1 rounded-full ${
                            m.status === 'Active'
                              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                          }`}
                        >
                          {m.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {lastCheckInResult && (
              <div
                data-sq="card"
                data-sq-border="solid"
                className={`p-5 transition-all animate-in fade-in duration-200 ${
                  lastCheckInResult.status === 'Granted'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/30 [--sq-stroke:#6EE7B7] dark:[--sq-stroke:#065F46]'
                    : lastCheckInResult.status === 'Warning_Expiring'
                    ? 'bg-amber-50/90 dark:bg-amber-950/30 [--sq-stroke:#FCD34D] dark:[--sq-stroke:#92400E]'
                    : 'bg-rose-50/90 dark:bg-rose-950/30 [--sq-stroke:#FDA4AF] dark:[--sq-stroke:#9F1239]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    data-sq="tile-lg"
                    data-sq-border="none"
                    className={`w-12 h-12 flex items-center justify-center shrink-0 ${
                      lastCheckInResult.status === 'Granted'
                        ? 'bg-emerald-600 text-white'
                        : lastCheckInResult.status === 'Warning_Expiring'
                        ? 'bg-amber-500 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {lastCheckInResult.status === 'Granted' ? (
                      <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
                    ) : lastCheckInResult.status === 'Warning_Expiring' ? (
                      <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <XCircle size={20} strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="t-card font-semibold text-[var(--ink)]">
                        {lastCheckInResult.member.fullName}
                      </h3>
                      <span
                        className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                          lastCheckInResult.status === 'Granted'
                            ? 'bg-emerald-200/80 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                            : lastCheckInResult.status === 'Warning_Expiring'
                            ? 'bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                            : 'bg-rose-200/80 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200'
                        }`}
                      >
                        {lastCheckInResult.status === 'Granted'
                          ? isRtl ? 'دخول مسموح' : 'ACCÈS AUTORISÉ'
                          : lastCheckInResult.status === 'Warning_Expiring'
                          ? isRtl ? 'ينتهي قريباً' : 'EXPIRATION PROCHE'
                          : isRtl ? 'دخول مرفوض' : 'ACCÈS REFUSÉ'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap mt-1">
                      <p className="t-small font-medium text-[var(--ink)]">
                        {lastCheckInResult.message}
                      </p>
                      {lastCheckInResult.status === 'Denied_Expired' && !isReadOnlyAuditor && (
                        <button
                          type="button"
                          data-testid="kiosk-expired-override-btn"
                          onClick={() => {
                            setOverrideMode('expired');
                            setPendingDuplicateMember(lastCheckInResult.member);
                            setOverrideReason(
                              isRtl
                                ? 'تصريح مدير لاشتراك منتهي / حصص منتهية'
                                : language === 'en'
                                ? 'Manager PIN override for expired/quota'
                                : 'Dérogation PIN gérant (expiré/séances)'
                            );
                            setIsPinOverrideOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white t-cap font-semibold cursor-pointer transition-colors"
                        >
                          {isRtl ? 'تجاوز PIN المدير' : language === 'en' ? 'PIN Override' : 'Forcer par PIN'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3 pt-3 border-t border-[var(--atr-divider)] t-cap">
                      <div>
                        <span className="text-[var(--muted)] block t-cap">
                          {isRtl ? 'الاشتراك' : 'Formule'}
                        </span>
                        <span className="font-semibold text-[var(--ink)]">
                          {lastCheckInResult.member.membershipPlanName || 'Standard'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--muted)] block t-cap">
                          {isRtl ? 'الفرع' : 'Branche'}
                        </span>
                        <span className="font-semibold text-[var(--ink)]">
                          {resolveRecordBranch(lastCheckInResult.member, branchesById, currentBranch, language).name}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--muted)] block t-cap">
                          {isRtl ? 'الحصص المتبقية' : 'Séances restantes'}
                        </span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">
                          {lastCheckInResult.member.remainingSessions !== undefined && lastCheckInResult.member.remainingSessions < 999
                            ? `${lastCheckInResult.member.remainingSessions} séances`
                            : 'Illimité'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </ScreenPod>

          {!isReadOnlyAuditor && (
            <StaffCardScannerPanel
              compact
              onCheckInRecorded={(payload) => {
                const clientId = payload.member?.clientId || payload.card?.clientId;
                const matchedMember = clientId ? members.find((m) => m.id === clientId) : undefined;
                if (matchedMember) {
                  handleValidateCheckIn(
                    matchedMember,
                    undefined,
                    payload.card?.nfcUid ? 'nfc' : 'qr'
                  );
                }
              }}
            />
          )}
        </div>

        <ScreenPod className="flex flex-col h-[520px]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold tracking-[-0.018em] rtl:tracking-normal text-[var(--ink)] flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{isRtl ? 'سجل الدخول اللحظي' : 'Journal des Passages Direct'}</span>
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <span className="t-cap text-[var(--muted)] tabular-nums">
                {visibleLogs.length} {isRtl ? 'عمليات' : 'entrées'}
              </span>
              <ListAdvancedMenuButton
                language={language}
                canResetFilters={logFilter !== 'All' || scanInput.trim().length > 0}
                onResetAllFilters={() => {
                  setLogFilter('All');
                  setScanInput('');
                }}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 pe-1">
            {visibleLogs.length === 0 ? (
              <div className="h-full flex flex-col justify-center">
                <KineticEmptyStateMotion motionKey="kiosk-logs-empty">
                  <EmptyState
                    variant="compact"
                    icon={<UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={isRtl ? 'لا توجد عمليات دخول مسجلة اليوم بعد' : "Aucun passage enregistré aujourd'hui"}
                    description={isRtl ? 'امسح الباركود للبدء في التسجيل' : 'Scannez un badge pour voir les entrées en direct'}
                  />
                </KineticEmptyStateMotion>
              </div>
            ) : (
              visibleLogs.map((log) => (
                <div key={log.id} className="sq-elev-card">
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="card"
                    data-sq-border="solid"
                    onClick={(e) => {
                      setDrawerOpenerEl(e.currentTarget);
                      setInspectedLogId(log.id);
                    }}
                    className="w-full text-left rtl:text-right p-3 bg-[var(--card)] hover:bg-[var(--hover)] flex items-center justify-between t-cap transition-colors cursor-pointer"
                  >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        log.accessStatus === 'Granted'
                          ? 'bg-emerald-500'
                          : log.accessStatus === 'Warning_Expiring'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--ink)] truncate">{log.memberName}</p>
                      <p className="t-cap text-[var(--muted)] truncate flex items-center gap-1">
                        <span>{log.planName}</span>
                        <span>·</span>
                        <Building2 size={16} strokeWidth={2} aria-hidden="true" className="inline shrink-0" />
                        <span>{resolveRecordBranch(log, branchesById, currentBranch, language).name}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="t-cap text-[var(--muted)] tabular-nums block">
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                    <span
                      className={`t-small font-semibold ${
                        log.accessStatus === 'Granted'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : log.accessStatus === 'Warning_Expiring'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {log.accessStatus}
                    </span>
                  </div>
                  </button>
                </div>
              ))
            )}
          </div>
        </ScreenPod>
      </div>
          </div>
        )}
      </TabTransitionPanel>

      <KineticSlideOverInspector<any>
        isOpen={inspectedLog !== null}
        item={inspectedLog}
        allItems={visibleLogs}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={inspectedLog?.memberName || ''}
        subtitle={
          inspectedLog
            ? `${inspectedLog.planName} · ${new Date(inspectedLog.timestamp).toLocaleTimeString()}`
            : undefined
        }
        avatarText={inspectedLog ? inspectedLog.memberName.slice(0, 2).toUpperCase() : undefined}
        categoryLabel={inspectedLog?.planName}
        branchName={
          inspectedLog
            ? resolveRecordBranch(inspectedLog, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          inspectedLog
            ? inspectedLog.accessStatus === 'Granted'
              ? isRtl ? 'دخول مسموح' : 'Accordé'
              : inspectedLog.accessStatus === 'Warning_Expiring'
              ? isRtl ? 'ينتهي قريباً' : 'Expire bientôt'
              : isRtl ? 'مرفوض' : 'Refusé'
            : undefined
        }
        statusClassName={
          inspectedLog?.accessStatus === 'Granted'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : inspectedLog?.accessStatus === 'Warning_Expiring'
            ? 'bg-amber-100/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            : 'bg-rose-100/80 dark:bg-rose-950/50 text-[var(--atr-danger)] dark:text-rose-300'
        }
        tabs={[
          { id: 'overview', label: isRtl ? 'المرور الحالي' : 'Passage & Accès' },
          { id: 'plan', label: isRtl ? 'الاشتراك' : 'Forfait & Séances' },
          { id: 'history', label: isRtl ? 'سجل البوابة' : 'Historique portique' },
        ]}
        onClose={() => setInspectedLogId(null)}
        onSelectItem={(l) => setInspectedLogId(l.id)}
        renderBody={(log, activeTab) => {
          const memberLogs = visibleLogs.filter((v) => v.memberId === log.memberId);
          const resolvedPlanName = inspectedMember?.membershipPlanName || log.planName || '—';
          const remaining = inspectedMember?.remainingSessions ?? log.remainingSessionsAfter ?? null;
          const matchedPlan = inspectedMember?.membershipPlanId
            ? (plans || []).find((p) => p.id === inspectedMember.membershipPlanId)
            : undefined;
          const totalSessions =
            matchedPlan && typeof matchedPlan.totalSessions === 'number' && matchedPlan.totalSessions > 0
              ? matchedPlan.totalSessions
              : null;
          const pct =
            remaining != null && totalSessions != null
              ? Math.max(0, Math.min(100, Math.round((remaining / totalSessions) * 100)))
              : null;

          if (activeTab === 'plan') {
            return (
              <InspectorSection index={0} title={isRtl ? 'تفاصيل الاشتراك' : 'Détails du forfait'}>
                <InspectorCard>
                  <InspectorKeyValue label={isRtl ? 'الباقة' : 'Formule'} value={resolvedPlanName} tone="accent" mono={false} />
                  <InspectorKeyValue
                    label={isRtl ? 'الحصص المتبقية' : 'Séances restantes'}
                    value={remaining != null ? `${remaining}` : '—'}
                    tone={remaining != null && remaining <= 3 ? 'danger' : remaining != null ? 'ok' : 'default'}
                  />
                  <InspectorKeyValue
                    label={isRtl ? 'الهاتف' : 'Téléphone'}
                    value={inspectedMember?.phoneNumber || '—'}
                    copyText={inspectedMember?.phoneNumber}
                    isLast={pct == null}
                  />
                  {pct != null && (
                    <InspectorProgressBar percent={pct} tone={remaining != null && remaining <= 3 ? 'danger' : 'ok'} />
                  )}
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (activeTab === 'history') {
            return (
              <InspectorSection index={0} title={isRtl ? 'آخر عمليات الدخول' : 'Passages récents'}>
                <InspectorCard>
                  {(memberLogs.length > 0 ? memberLogs.slice(0, 5) : [log]).map((entry, idx, arr) => (
                    <InspectorListItem
                      key={entry.id}
                      title={entry.planName}
                      subtitle={new Date(entry.timestamp).toLocaleString()}
                      badge={{
                        label: entry.accessStatus === 'Granted' ? (isRtl ? 'مقبول' : 'Accepté') : (isRtl ? 'تنبيه' : 'Alerte'),
                        tone: entry.accessStatus === 'Granted' ? 'ok' : 'danger',
                      }}
                      isLast={idx === arr.length - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              {!isReadOnlyAuditor && (
                <InspectorSection index={0} title={isRtl ? 'إجراءات البوابة' : 'Actions rapides'}>
                  <InspectorQuickActions
                    actions={[
                      {
                        id: 're-checkin',
                        label: isRtl ? 'تسجيل دخول' : 'Re-pointer',
                        icon: <UserCheck size={16} strokeWidth={2} aria-hidden="true" />,
                        primary: true,
                        onClick: () => {
                          if (inspectedMember) handleValidateCheckIn(inspectedMember);
                        },
                      },
                      {
                        id: 'walkin',
                        label: isRtl ? 'تذكرة' : 'Pass séance',
                        icon: <Ticket size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          setInspectedLogId(null);
                          setIsWalkInModalOpen(true);
                        },
                      },
                    ]}
                  />
                </InspectorSection>
              )}

              <InspectorSection index={1} title={isRtl ? 'تفاصيل المسح' : 'Contrôle d’accès'}>
                <InspectorCard>
                  <InspectorKeyValue label="Badge ID" value={inspectedMember?.cardId || log.memberId} />
                  <InspectorKeyValue label={isRtl ? 'الطريقة' : 'Méthode'} value={log.checkInMethod || 'NFC / QR'} mono={false} />
                  <InspectorKeyValue label={isRtl ? 'التوقيت' : 'Horodatage'} value={new Date(log.timestamp).toLocaleTimeString()} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isWalkInModalOpen}
        onClose={() => setIsWalkInModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] flex flex-col overflow-hidden"
        >
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    data-sq="tile"
                    data-sq-border="none"
                    className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] flex items-center justify-center shrink-0"
                  >
                    <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                    {isRtl ? 'إصدار تذكرة حصة منفردة (Pass)' : 'Émission Pass Séance Libre'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsWalkInModalOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
              <form
                id="gym-walkin-form"
                onSubmit={handleCreateWalkIn}
                noValidate
                className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
              >
                {walkInFormError && (
                  <div role="alert" data-testid="gym-walkin-form-error" className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 t-small text-rose-700 dark:text-rose-300 font-medium">
                    {walkInFormError}
                  </div>
                )}
                <LabelInput
                  label={isRtl ? 'اسم الزائر' : 'Nom du visiteur'}
                  value={walkInName}
                  onChange={setWalkInName}
                  placeholder={isRtl ? 'محمد بلقاسم' : 'Ex: Karim Benali'}
                  required
                />
                <LabelInput
                  label={isRtl ? 'رقم الهاتف (اختياري)' : 'Numéro de téléphone (optionnel)'}
                  type="tel"
                  value={walkInPhone}
                  onChange={setWalkInPhone}
                  placeholder="0550 12 34 56"
                />
                <div className="pt-4 border-t border-[var(--atr-divider)] space-y-2">
                  <label className="block t-cap font-semibold text-[var(--muted)]">
                    {isRtl ? `مبلغ الحصة (${currency})` : `Tarif de la séance (${currency})`}
                  </label>
                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={dayPassPresetAmounts.includes(walkInAmount) ? walkInAmount : ''}
                    onValueChange={setWalkInAmount}
                    aria-label={isRtl ? 'مبلغ الحصة' : 'Tarif de la séance'}
                    options={dayPassPresetAmounts.map((amtStr) => {
                      const labelStr = formatMoney(Number(amtStr), currency);
                      return {
                        value: amtStr,
                        label: <span className="tabular-nums">{labelStr}</span>,
                        'aria-label': labelStr,
                      };
                    })}
                  />
                  <LabelInput
                    label={isRtl ? `المبلغ المخصص (${currency})` : `Montant personnalisé (${currency})`}
                    type="number"
                    required
                    value={walkInAmount}
                    onChange={setWalkInAmount}
                  />
                </div>
                <div className="pt-4 border-t border-[var(--atr-divider)] space-y-1.5">
                  <label className="block t-cap font-semibold text-[var(--muted)]">
                    {isRtl ? 'طريقة الدفع' : 'Mode de Paiement'}
                  </label>
                  <LiveSegmentedControl
                    size="md"
                    fullWidth
                    value={walkInPaymentMethod}
                    onValueChange={(v) => setWalkInPaymentMethod(v as 'cash' | 'baridimob' | 'cib')}
                    aria-label={isRtl ? 'طريقة الدفع' : 'Mode de Paiement'}
                    options={[
                      { value: 'cash', label: isRtl ? 'نقداً' : 'Espèces', icon: <Banknote size={16} strokeWidth={2} aria-hidden="true" /> },
                      { value: 'baridimob', label: 'BaridiMob' },
                      { value: 'cib', label: 'CIB', icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" /> },
                    ]}
                  />
                </div>
                {walkInPaymentMethod === 'cash' && (
                  <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--panel)] px-3 py-2.5 cursor-pointer">
                    <span className="t-cap font-semibold text-[var(--ink)]">
                      {isRtl
                        ? 'تطبيق طابع المادة 317 نقداً'
                        : language === 'en'
                        ? 'Apply Art. 317 Cash Stamp Duty'
                        : 'Appliquer Timbre Fiscal Art. 317 (espèces)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={applyTimbreFiscal}
                      onChange={(e) => setApplyTimbreFiscal(e.target.checked)}
                      className="w-4 h-4 accent-[var(--pri)]"
                    />
                  </label>
                )}
                <div data-sq="card" data-sq-border="none" className="bg-[var(--panel)] px-3.5 py-2.5 t-cap space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--muted)]">{isRtl ? 'الحصة' : 'Tarif'}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {formatMoney(parseFloat(walkInAmount) || 0, currency)}
                    </span>
                  </div>
                  {dayPassPreview.timbreDzd > 0 && (
                    <div className="flex justify-between text-amber-600 dark:text-amber-400">
                      <span>{isRtl ? 'طابع المادة 317' : 'Timbre Art. 317'}</span>
                      <span className="tabular-nums font-semibold">+{formatMoney(dayPassPreview.timbreDzd, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 border-t border-[var(--atr-divider)] font-semibold text-[var(--ink)]">
                    <span>{isRtl ? 'الإجمالي' : 'Total'}</span>
                    <span className="tabular-nums text-[var(--brand-text)]">
                      {formatMoney(dayPassPreview.totalDzd, currency)}
                    </span>
                  </div>
                </div>
              </form>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={40}
                  onClick={() => setIsWalkInModalOpen(false)}
                >
                  {isRtl ? 'إلغاء' : 'Annuler'}
                </Button>
                <Button
                  type="submit"
                  form="gym-walkin-form"
                  tone="accent"
                  size={40}
                  leading={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {isRtl ? 'تأكيد وطباعة التذكرة' : 'Valider & Imprimer'}
                </Button>
              </div>
        </div>
      </KineticModalShell>

      <PrintSheetModal
        isOpen={Boolean(lastPrintedTicket)}
        onClose={() => setLastPrintedTicket(null)}
        language={language as 'fr' | 'en' | 'ar'}
        format={capabilities.allows80mmThermal ? '80mm' : 'a4'}
        docTypeKey="receipt"
        title={isRtl ? 'تذكرة الحصة جاهزة' : language === 'en' ? 'Day Pass Receipt' : 'Pass Séance Validé'}
        subtitle={retainedLastPrintedTicket?.ticketNumber || ''}
        pages={
          retainedLastPrintedTicket
            ? [
                {
                  id: retainedLastPrintedTicket.id || retainedLastPrintedTicket.ticketNumber,
                  title: currentBranch?.name || 'Atrium Club',
                  subtitle: retainedLastPrintedTicket.ticketNumber,
                  badgeText:
                    retainedLastPrintedTicket.status === 'voided'
                      ? isRtl ? 'ملغاة' : 'VOID'
                      : retainedLastPrintedTicket.status === 'refunded'
                      ? isRtl ? 'مسترجعة' : 'REFUNDED'
                      : isRtl ? 'مقبوض' : 'PAYÉ',
                  watermarkText:
                    retainedLastPrintedTicket.status === 'voided'
                      ? 'VOID'
                      : retainedLastPrintedTicket.status === 'refunded'
                      ? 'REFUNDED'
                      : undefined,
                  sections: [
                    {
                      rows: [
                        { label: isRtl ? 'الزبون' : 'Client', value: retainedLastPrintedTicket.clientName },
                        { label: isRtl ? 'الطريقة' : 'Paiement', value: String(retainedLastPrintedTicket.paymentMethod || 'cash').toUpperCase() },
                        { label: isRtl ? 'المبلغ' : 'Montant', value: formatMoney(retainedLastPrintedTicket.amountDzd, currency) },
                        ...(retainedLastPrintedTicket.timbreFiscalDzd > 0
                          ? [{ label: isRtl ? 'طابع المادة 317' : 'Timbre Art. 317', value: `+${formatMoney(retainedLastPrintedTicket.timbreFiscalDzd, currency)}` }]
                          : []),
                        {
                          label: isRtl ? 'الإجمالي المقبوض' : 'Total Reçu',
                          value: formatMoney(
                            Number(retainedLastPrintedTicket.amountDzd || 0) + Number(retainedLastPrintedTicket.timbreFiscalDzd || 0),
                            currency
                          ),
                        },
                      ],
                    },
                  ],
                  barcodeValue: retainedLastPrintedTicket.ticketNumber,
                  qrValue: retainedLastPrintedTicket.ticketNumber,
                },
              ]
            : []
        }
      />

      <KineticModalShell
        isOpen={Boolean(dayPassActionModal)}
        onClose={() => setDayPassActionModal(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        {dayPassActionModal && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 px-6 py-4 border-b border-[var(--atr-divider)]">
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {dayPassActionModal.mode === 'refund'
                  ? isRtl ? 'استرجاع تذكرة الحصة' : language === 'en' ? 'Refund Day Pass' : 'Rembourser le Pass'
                  : isRtl ? 'إلغاء تذكرة الحصة' : language === 'en' ? 'Void Day Pass' : 'Annuler le Pass'}
              </h3>
            </div>
            <form
              id="gym-daypass-action-form"
              onSubmit={(e) => {
                e.preventDefault();
                voidOrRefundWalkInTicket(dayPassActionModal.ticket.id, {
                  mode: dayPassActionModal.mode,
                  reason: dayPassActionReason.trim() || undefined,
                });
                setDayPassActionModal(null);
              }}
              className="p-6 space-y-4"
            >
              <p className="t-small text-[var(--muted)]">
                {dayPassActionModal.ticket.ticketNumber} · {dayPassActionModal.ticket.clientName}
              </p>
              <LabelInput
                label={isRtl ? 'السبب' : language === 'en' ? 'Reason' : 'Motif'}
                value={dayPassActionReason}
                onChange={setDayPassActionReason}
                placeholder={dayPassActionModal.mode === 'refund' ? 'Remboursement client' : 'Erreur de saisie'}
                required
              />
            </form>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
              <Button type="button" tone="soft" size={40} onClick={() => setDayPassActionModal(null)}>
                {isRtl ? 'إغلاق' : language === 'en' ? 'Cancel' : 'Fermer'}
              </Button>
              <Button type="submit" form="gym-daypass-action-form" tone="accent" size={40}>
                {dayPassActionModal.mode === 'refund'
                  ? isRtl ? 'تأكيد الاسترجاع' : language === 'en' ? 'Confirm Refund' : 'Confirmer remboursement'
                  : isRtl ? 'تأكيد الإلغاء' : language === 'en' ? 'Confirm Void' : 'Confirmer annulation'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>
      <PinVerificationModal
        isOpen={isPinOverrideOpen}
        onClose={() => {
          setIsPinOverrideOpen(false);
          setPendingDuplicateMember(null);
        }}
        onSuccess={() => {
          setIsPinOverrideOpen(false);
          setIsOverrideReasonOpen(true);
        }}
        title={
          overrideMode === 'expired'
            ? isRtl
              ? 'تجاوز انتهاء الاشتراك / الحصص'
              : language === 'en'
              ? 'Override Expired / Exhausted Quota'
              : 'Dérogation Abonnement Expiré / Séances'
            : isRtl
            ? 'تجاوز حظر الدخول المكرر (5 دقائق)'
            : language === 'en'
            ? 'Override Duplicate Check-In Guard'
            : 'Forcer le Double Pointage (5 min)'
        }
        description={
          overrideMode === 'expired'
            ? isRtl
              ? 'الاشتراك منتهي أو نفدت الحصص. أدخل رمز PIN لتسجيل دخول استثنائي.'
              : language === 'en'
              ? 'Membership is expired or quota exhausted. Enter Owner PIN to log an exception check-in.'
              : 'Abonnement expiré ou séances épuisées. Code PIN gérant requis pour forcer l’entrée.'
            : isRtl
            ? 'تم تسجيل دخول هذا العضو خلال الدقائق الخمس الماضية. أدخل رمز PIN للمتابعة.'
            : language === 'en'
            ? 'Member checked in within the last 5 minutes. Enter Owner PIN to log an override.'
            : 'Passage déjà enregistré il y a moins de 5 minutes. Code PIN requis.'
        }
      />

      <KineticModalShell
        isOpen={isOverrideReasonOpen}
        onClose={() => {
          setIsOverrideReasonOpen(false);
          setPendingDuplicateMember(null);
        }}
        maxWidthClass="max-w-sm"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="shrink-0 px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-card font-semibold text-[var(--ink)]">
              {isRtl ? 'سبب التجاوز الاستثنائي' : language === 'en' ? 'Override Reason Required' : 'Motif de dérogation requis'}
            </h3>
          </div>
          <form
            id="gym-override-reason-form"
            onSubmit={handleConfirmDuplicateOverride}
            className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4"
          >
            <LabelInput
              label={isRtl ? 'السبب الموثق في سجل التدقيق' : language === 'en' ? 'Audit reason' : 'Motif d’audit'}
              value={overrideReason}
              onChange={setOverrideReason}
              placeholder={isRtl ? 'مثال: خروج مؤقت وإعادة دخول' : 'Ex: Sortie temporaire / badge oublié'}
              required
            />
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setIsOverrideReasonOpen(false);
                setPendingDuplicateMember(null);
              }}
            >
              {isRtl ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button type="submit" form="gym-override-reason-form" tone="accent" size={40}>
              {isRtl ? 'تأكيد الدخول' : 'Valider le passage'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {isScannerModalOpen && canUseCameraOrNfc && (
        <UniversalCameraScannerModal
          isOpen={isScannerModalOpen}
          onClose={() => setIsScannerModalOpen(false)}
          continuous
          title={isRtl ? 'بوابة الدخول · QR / NFC' : 'Portique Accueil · Badge QR / NFC'}
        />
      )}
    </div>
  );
});

GymFrontDeskKiosk.displayName = 'GymFrontDeskKiosk';
