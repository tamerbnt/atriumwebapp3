import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronUp,
  ChevronDown,
  UserCheck,
  Pencil,
  Lock,
  Unlock,
  RotateCcw,
  Phone,
  Mail,
  Copy,
  Check,
  Trash2,
  Plus,
  ShieldCheck,
  Printer,
  PauseCircle,
  PlayCircle,
  ArrowRightLeft,
  QrCode,
  RefreshCw,
  Users,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { Member, UnifiedDocument } from '../../../types/index';
import { calculateDaysRemaining, formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import {
  Sp,
  TUNES,
  subscribeFrame,
  wake,
  checkInstantMotion,
  checkReducedMotion,
} from './motion/adherentsMotion';
import {
  clamp,
  computePanelMetrics,
  computePanelBaseWidth,
  computePanelFullWidth,
  canExpandPanel,
  computePanelExpandMetrics,
} from './motion/adherentsMath';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentMemberCheckInsFromState,
  selectCurrentMemberFreezeLogsFromState,
  selectCurrentSalesFromState,
  selectCurrentPlansFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentBusinessConfigFromState,
} from '../../../services/store';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { t } from '../../../utils/i18n';
import {
  EmptyState,
  resolveCompactCheckinsEmptyState,
  resolveCompactInvoicesEmptyState,
} from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { buildBranchesByIdMap, resolveRecordBranch } from '../../ui/kinetic/branchUtils';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { LabelInput } from '../../ui/LabelInput';
import { BinderTabs } from '../../ui/live/BinderTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { BinderTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { Button, Toggle } from '@/atrium/core';
import { UnifiedPaymentModal } from '../../common/invoicing/UnifiedPaymentModal';
import { UnifiedInvoiceComposerModal } from '../../common/invoicing/UnifiedInvoiceComposerModal';
import { UnifiedInvoicePrintModal } from '../../common/invoicing/UnifiedInvoicePrintModal';
import { Customer360Panel } from '../../common/crm/Customer360Panel';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import {
  MemberFreezeModal,
  MemberPlanSwitchModal,
  MemberQrPassModal,
  MemberSessionRefundModal,
} from './MemberLifecycleModals';

export interface MemberSlideOverInspectorProps {
  isOpen: boolean;
  member: Member | null;
  allMembers: Member[];
  openerElement?: HTMLElement | null;
  initialTab?: 'overview' | 'access' | 'billing' | 'crm360';
  onClose: () => void;
  onSelectMember: (member: Member) => void;
  onEdit: (member: Member, originEl?: HTMLElement | null) => void;
  onDelete: (member: Member) => void;
  onCheckIn: (member: Member) => void;
  onRenew: (member: Member) => void;
  onToggleBlock: (member: Member) => void;
  onUpdateNotes: (memberId: string, notes: string) => void;
  showToast: (msg: string) => void;
}



export const MemberSlideOverInspector: React.FC<MemberSlideOverInspectorProps> = React.memo(({
  isOpen,
  member,
  allMembers,
  openerElement,
  initialTab = 'overview',
  onClose,
  onSelectMember,
  onEdit,
  onDelete,
  onCheckIn,
  onRenew,
  onToggleBlock,
  onUpdateNotes,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'access' | 'billing' | 'crm360'>(initialTab);
  const [notesText, setNotesText] = useState(() => member?.notes || '');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [composerModalOpen, setComposerModalOpen] = useState(false);
  const [printUnifiedDoc, setPrintUnifiedDoc] = useState<UnifiedDocument | null>(null);
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [switchPlanModalOpen, setSwitchPlanModalOpen] = useState(false);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [qrPassModalOpen, setQrPassModalOpen] = useState(false);
  const [familyGroupInput, setFamilyGroupInput] = useState(() => member?.familyGroupId || '');
  const [familyRoleInput, setFamilyRoleInput] = useState<'primary' | 'dependent'>(
    () => member?.familyRole || 'primary'
  );
  const {
    openShopForMember,
    freezeMemberSubscription,
    resumeMemberSubscription,
    switchMemberPlanMidCycle,
    refundMemberUnusedSessions,
    toggleMemberAutoRenew,
    updateMemberFamilyGroup,
  } = useAtriumActions();

  const branchState = useAtriumSelector(
    (s) => ({
      branches: s.branches,
      currentBranchId: s.currentBranchId,
      language: s.language,
      memberCheckIns: selectCurrentMemberCheckInsFromState(s),
      memberFreezeLogs: selectCurrentMemberFreezeLogsFromState(s),
      sales: selectCurrentSalesFromState(s),
      plans: selectCurrentPlansFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      activeMembershipRole: s.activeMembershipRole,
    }),
    shallowEqualObjects
  );
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'membership_session',
        branchState.activeMembershipRole || 'owner',
        branchState.businessConfig
      ),
    [branchState.activeMembershipRole, branchState.businessConfig]
  );
  const canShowQrPass = Boolean(
    capabilities.channels.clientCardCr80 || capabilities.channels.cameraQr
  );
  const passExpiryWarningDays = Math.max(
    1,
    branchState.businessConfig?.categorySettings?.passExpiryWarningDays ?? 5
  );
  const taxContext = useTaxRegimeContext();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const currency = useBusinessCurrency();
  const esLocale =
    branchState.language === 'ar' ? 'ar' : branchState.language === 'en' ? 'en' : 'fr';
  const L = useCallback(
    (en: string, fr: string, ar: string) =>
      esLocale === 'ar' ? ar : esLocale === 'en' ? en : fr,
    [esLocale]
  );

  // Retain the last displayed member during close bounce so content stays visible until settled
  const retainedMemberRef = useRef<Member | null>(member);
  if (member) {
    retainedMemberRef.current = member;
  }
  const activeMember = member || retainedMemberRef.current;

  const branchesById = useMemo(
    () => buildBranchesByIdMap(branchState.branches),
    [branchState.branches]
  );
  const currentBranch = useMemo(
    () =>
      branchState.branches?.find((b: any) => b.id === branchState.currentBranchId) ||
      branchState.branches?.[0],
    [branchState.branches, branchState.currentBranchId]
  );
  const memberBranch = useMemo(
    () =>
      activeMember
        ? resolveRecordBranch(activeMember, branchesById, currentBranch, branchState.language)
        : null,
    [activeMember, branchesById, currentBranch, branchState.language]
  );

  const memberCheckInHistory = useMemo(() => {
    if (!activeMember) return [];
    return branchState.memberCheckIns.filter((log) => log.memberId === activeMember.id);
  }, [activeMember, branchState.memberCheckIns]);

  const memberInvoiceHistory = useMemo(() => {
    if (!activeMember) return [];
    const nameLower = (activeMember.fullName || '').trim().toLowerCase();
    return branchState.sales.filter(
      (sale) =>
        sale.memberId === activeMember.id ||
        (nameLower.length > 0 && sale.memberName?.trim().toLowerCase() === nameLower)
    );
  }, [activeMember, branchState.sales]);

  const memberUnifiedDocs = useMemo(() => {
    if (!activeMember) return [];
    const nameLower = (activeMember.fullName || '').trim().toLowerCase();
    return branchState.unifiedDocuments.filter(
      (doc) =>
        doc.partyId === activeMember.id ||
        (nameLower.length > 0 && doc.partyName?.trim().toLowerCase() === nameLower)
    );
  }, [activeMember, branchState.unifiedDocuments]);

  // DOM refs for direct rAF style writes (zero per-frame React state updates)
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const binderPanelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const barFillRef = useRef<HTMLElement | null>(null);
  const holdFillRef = useRef<HTMLSpanElement | null>(null);
  const holdLabelRef = useRef<HTMLSpanElement | null>(null);
  const holdTextWrapRef = useRef<HTMLSpanElement | null>(null);

  const PANEL_INSET_PX = 14;
  const [isExpanded, setIsExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(() =>
    typeof window !== 'undefined' ? canExpandPanel(window.innerWidth, PANEL_INSET_PX) : true
  );

  const openerRef = useRef<HTMLElement | null>(null);
  const isHoldingRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
  const baseWidthRef = useRef<number>(
    typeof window !== 'undefined' ? computePanelBaseWidth(window.innerWidth, PANEL_INSET_PX) : 580
  );
  const fullWidthRef = useRef<number>(
    typeof window !== 'undefined' ? computePanelFullWidth(window.innerWidth, PANEL_INSET_PX) : 1200
  );

  // Panel springs on shared loop
  const ppRef = useRef<Sp | null>(null);
  const expRef = useRef<Sp | null>(null);
  const holdRef = useRef<Sp | null>(null);

  if (!ppRef.current) {
    ppRef.current = new Sp(0, TUNES.panel);
    expRef.current = new Sp(0, TUNES.panelExpand);
    holdRef.current = new Sp(0, 22);
  }

  const wasOpenRef = useRef(false);
  const prevMemberIdRef = useRef<string | null>(null);
  const prevSyncedNotesKeyRef = useRef<string>('');
  const prevTabRef = useRef(activeTab);
  const entranceEpochRef = useRef(0);
  const memberEpochRef = useRef(0);
  const binderMotionRef = useRef<'enter' | 'tab'>('enter');
  const suppressTabMotionOnOpenRef = useRef(false);

  // Compute entrance epoch & sync notes/initialTab synchronously during render (eliminates double mount passes)
  {
    const curId = activeMember?.id ?? null;
    const justOpened = isOpen && !wasOpenRef.current;
    const switchedMember = isOpen && curId !== prevMemberIdRef.current;
    const switchedTab = isOpen && activeTab !== prevTabRef.current;
    if (justOpened && initialTab && initialTab !== activeTab) {
      suppressTabMotionOnOpenRef.current = true;
      setActiveTab(initialTab);
    }
    const notesSyncKey = `${curId ?? ''}|${activeMember?.notes ?? ''}`;
    if (activeMember && notesSyncKey !== prevSyncedNotesKeyRef.current) {
      prevSyncedNotesKeyRef.current = notesSyncKey;
      const nextNotes = activeMember.notes || '';
      if (notesText !== nextNotes) {
        setNotesText(nextNotes);
      }
      setFamilyGroupInput(activeMember.familyGroupId || '');
      setFamilyRoleInput(activeMember.familyRole || 'primary');
    }
    if (justOpened || switchedMember || switchedTab) {
      entranceEpochRef.current += 1;
    }
    if (justOpened || switchedMember) {
      memberEpochRef.current += 1;
      binderMotionRef.current = 'enter';
    } else if (switchedTab) {
      if (suppressTabMotionOnOpenRef.current) {
        suppressTabMotionOnOpenRef.current = false;
        binderMotionRef.current = 'enter';
      } else {
        binderMotionRef.current = 'tab';
      }
    }
    wasOpenRef.current = isOpen;
    prevMemberIdRef.current = curId;
    prevTabRef.current = activeTab;
  }
  const entranceEpoch = entranceEpochRef.current;
  const memberEpoch = memberEpochRef.current;
  const binderMotion = binderMotionRef.current;
  const tabTransition = useTabTransition(activeTab, {
    kind: 'binder',
    enabled: isOpen,
    resetKey: isOpen ? (activeMember?.id ?? null) : null,
  });

  const planName = activeMember?.membershipPlanName || (activeMember as any)?.membershipType || '—';
  const matchedPlan = useMemo(() => {
    if (!activeMember) return null;
    if (activeMember.membershipPlanId) {
      const byId = branchState.plans.find((p) => p.id === activeMember.membershipPlanId);
      if (byId) return byId;
    }
    if (activeMember.membershipPlanName) {
      const target = activeMember.membershipPlanName.trim().toLowerCase();
      return branchState.plans.find((p) => p.name.trim().toLowerCase() === target) || null;
    }
    return null;
  }, [activeMember, branchState.plans]);

  const totalPlanSessions =
    matchedPlan?.totalSessions != null && matchedPlan.totalSessions > 0
      ? matchedPlan.totalSessions
      : null;
  const remainingSessions =
    activeMember?.remainingSessions != null ? activeMember.remainingSessions : null;
  const sessionPct =
    totalPlanSessions != null && remainingSessions != null
      ? clamp((remainingSessions / Math.max(1, totalPlanSessions)) * 100, 0, 100)
      : 0;

  const lastPanelKeyRef = useRef<string>('');
  const lastExpandKeyRef = useRef<string>('');
  const lastHoldQRef = useRef<number>(-1);
  const panelWillChangeRef = useRef<string>('');

  // Draw panel, scrim, and hold-to-delete fill inside shared rAF loop
  const drawPanel = useCallback(() => {
    const pp = ppRef.current;
    const exp = expRef.current;
    const hold = holdRef.current;
    if (!pp || !exp || !hold) return;

    // 0. Width expansion spring (strictly clamped to floating viewport inset)
    const em = computePanelExpandMetrics(exp.x, baseWidthRef.current, fullWidthRef.current);
    const shouldApplyWidth = !(exp.t === 0 && exp.rest() && em.isAtCollapsedEdge);
    const expandKey = shouldApplyWidth ? `${em.widthPx}` : 'css';
    if (expandKey !== lastExpandKeyRef.current) {
      lastExpandKeyRef.current = expandKey;
      if (panelRef.current) {
        panelRef.current.style.width = shouldApplyWidth ? `${em.widthPx}px` : '';
      }
    }

    // 1. Panel + Scrim (only when pp moves or target changes)
    const currentW = shouldApplyWidth
      ? em.widthPx
      : panelRef.current?.offsetWidth || baseWidthRef.current || 580;
    const panelTravel = currentW + 40;
    const isRtl =
      typeof document !== 'undefined' &&
      (document.documentElement.dir === 'rtl' || document.documentElement.getAttribute('dir') === 'rtl');
    const pm = computePanelMetrics(pp.x, pp.t, panelTravel, isRtl);
    const signedTx = Math.round(pm.translateX * 2) / 2;
    const opQ = Math.round(pm.scrimOpacity * 100) / 100;
    const vis = pm.visible ? 'visible' : 'hidden';
    const ptr = pp.t > 0 ? 'auto' : 'none';
    const panelKey = `${vis}|${signedTx}|${opQ}|${ptr}`;

    const isPanelMoving = !pp.rest();
    const isExpandMoving = !exp.rest();
    const nextWillChange =
      isPanelMoving && isExpandMoving
        ? 'transform, width'
        : isPanelMoving
        ? 'transform'
        : isExpandMoving
        ? 'width'
        : '';
    if (nextWillChange !== panelWillChangeRef.current) {
      panelWillChangeRef.current = nextWillChange;
      if (panelRef.current) panelRef.current.style.willChange = nextWillChange;
      if (scrimRef.current) scrimRef.current.style.willChange = isPanelMoving ? 'opacity' : '';
    }

    if (panelKey !== lastPanelKeyRef.current) {
      lastPanelKeyRef.current = panelKey;
      if (panelRef.current) {
        panelRef.current.style.visibility = vis;
        panelRef.current.style.transform = `translate3d(${signedTx}px, 0, 0)`;
      }
      if (scrimRef.current) {
        scrimRef.current.style.visibility = vis;
        scrimRef.current.style.opacity = String(opQ);
        scrimRef.current.style.pointerEvents = ptr;
      }
    }

    if (
      !isOpenRef.current &&
      !pm.visible &&
      (exp.x !== 0 || exp.t !== 0 || isExpandedRef.current)
    ) {
      exp.t = 0;
      exp.x = 0;
      exp.v = 0;
      isExpandedRef.current = false;
      lastExpandKeyRef.current = 'css';
      if (panelRef.current) {
        panelRef.current.style.width = '';
        panelRef.current.removeAttribute('data-expanded');
      }
      setIsExpanded(false);
    }

    // 2. Hold-to-delete spring fill (only when hold moves)
    const hp = clamp(hold.x / 100, 0, 1);
    const holdQ = Math.round(hp * 100);
    if (holdQ !== lastHoldQRef.current) {
      lastHoldQRef.current = holdQ;
      if (holdFillRef.current) {
        holdFillRef.current.style.transform = `translate3d(0, 0, 0) scaleY(${hp})`;
      }
      if (holdTextWrapRef.current) {
        holdTextWrapRef.current.style.color = hp > 0.4 ? '#FFFFFF' : '';
      }
      if (holdLabelRef.current) {
        const nextText =
          hp > 0.1
            ? L('Keep holding…', 'Maintenez…', 'استمر بالضغط…')
            : L('Hold to delete', 'Maintenir pour supprimer', 'اضغط مطولاً للحذف');
        if (holdLabelRef.current.textContent !== nextText) {
          holdLabelRef.current.textContent = nextText;
        }
      }
    }

    if (isHoldingRef.current && hp >= 0.96 && activeMember && !isReadOnlyAuditor) {
      isHoldingRef.current = false;
      hold.t = 0;
      hold.x = 0;
      hold.v = 0;
      onDelete(activeMember);
      onClose();
    }
  }, [activeMember, isReadOnlyAuditor, onClose, onDelete, L]);

  useLayoutEffect(() => {
    const unsub = subscribeFrame(drawPanel);
    drawPanel();
    return () => {
      unsub();
    };
  }, [drawPanel]);

  const syncViewportMetrics = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    baseWidthRef.current = computePanelBaseWidth(vw, PANEL_INSET_PX);
    fullWidthRef.current = computePanelFullWidth(vw, PANEL_INSET_PX);
    setCanExpand(canExpandPanel(vw, PANEL_INSET_PX));
    lastExpandKeyRef.current = '';
  }, []);

  useLayoutEffect(() => {
    const exp = expRef.current;
    if (!exp || !isOpen) return;
    syncViewportMetrics();
    exp.setTarget(isExpanded ? 100 : 0);
    if (panelRef.current) {
      if (isExpanded) {
        panelRef.current.setAttribute('data-expanded', 'true');
      } else {
        panelRef.current.removeAttribute('data-expanded');
      }
    }
    if (checkInstantMotion() || checkReducedMotion()) {
      exp.snap();
    }
    drawPanel();
    if (!checkInstantMotion() && !checkReducedMotion()) {
      wake();
    }
  }, [isExpanded, isOpen, drawPanel, syncViewportMetrics]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    let raf = 0;
    const onResize = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        syncViewportMetrics();
        drawPanel();
      });
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isOpen, syncViewportMetrics, drawPanel]);

  // Open / close orchestration matching Section B exact order (pre-paint for <17ms frame-0)
  useLayoutEffect(() => {
    const pp = ppRef.current;
    if (!pp) return;

    if (isOpen && activeMember) {
      syncViewportMetrics();
      openerRef.current = openerElement || (document.activeElement as HTMLElement | null);

      if (panelRef.current) {
        panelRef.current.setAttribute('aria-hidden', 'false');
      }

      pp.setTarget(100);
      if (checkInstantMotion() || checkReducedMotion()) {
        pp.snap();
        drawPanel();
        closeBtnRef.current?.focus({ preventScroll: true });
        return;
      }
      drawPanel();
      wake();

      const focusTimer = setTimeout(() => {
        closeBtnRef.current?.focus({ preventScroll: true });
      }, 40);

      return () => clearTimeout(focusTimer);
    } else {
      pp.setTarget(0);
      if (panelRef.current) {
        panelRef.current.setAttribute('aria-hidden', 'true');
      }
      if (checkInstantMotion() || checkReducedMotion()) {
        pp.snap();
      }
      drawPanel();
      if (!checkInstantMotion() && !checkReducedMotion()) {
        wake();
      }

      if (openerRef.current && openerRef.current.isConnected) {
        openerRef.current.focus({ preventScroll: true });
      }
    }
  }, [isOpen, activeMember?.id]);

  // Progress bar .bar2 pre-paint reset + single-rAF GPU scaleX fill
  useLayoutEffect(() => {
    if (!isOpen || tabTransition.settledTab !== 'overview') return;
    const fillEl = barFillRef.current;
    if (!fillEl) return;
    fillEl.style.transform = 'scaleX(0)';
    const raf = requestAnimationFrame(() => {
      if (barFillRef.current) {
        barFillRef.current.style.transform = `scaleX(${sessionPct / 100})`;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [entranceEpoch, isOpen, tabTransition.settledTab]);

  // Update progress bar scale dynamically when sessions change in-place without replaying sections
  useEffect(() => {
    if (!isOpen || tabTransition.settledTab !== 'overview') return;
    if (barFillRef.current) {
      barFillRef.current.style.transform = `scaleX(${sessionPct / 100})`;
    }
  }, [sessionPct, isOpen, tabTransition.settledTab]);

  // O(1) Prev / Next index lookup across 1,000+ filtered+sorted rows
  const memberIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < allMembers.length; i++) {
      map.set(allMembers[i].id, i);
    }
    return map;
  }, [allMembers]);

  const currentIndex = activeMember ? memberIndexMap.get(activeMember.id) ?? -1 : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < allMembers.length - 1;

  const handleStep = useCallback(
    (delta: -1 | 1) => {
      if (allMembers.length === 0 || currentIndex < 0) return;
      const nextIdx = clamp(currentIndex + delta, 0, allMembers.length - 1);
      const nextMember = allMembers[nextIdx];
      if (nextMember && nextMember.id !== activeMember?.id) {
        onSelectMember(nextMember);
      }
    },
    [allMembers, currentIndex, activeMember?.id, onSelectMember]
  );

  // Keyboard navigation: Esc closes, ArrowUp/Down steps, Tab focus trap inside .pnl
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Defer only to genuinely visible higher-z modal dialogs
        const otherModals = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
        let hasHigherDialog = false;
        otherModals.forEach((d) => {
          if (d === panelRef.current) return;
          if (
            d.hasAttribute('hidden') ||
            (d as HTMLElement).hidden ||
            d.getAttribute('aria-hidden') === 'true'
          ) {
            return;
          }
          const cs = getComputedStyle(d);
          const z = parseInt(cs.zIndex || '0', 10) || 0;
          if (
            cs.display !== 'none' &&
            cs.visibility !== 'hidden' &&
            parseFloat(cs.opacity || '1') > 0 &&
            z >= 52
          ) {
            hasHigherDialog = true;
          }
        });
        if (hasHigherDialog) return;
        e.preventDefault();
        e.stopPropagation();
        if (isExpandedRef.current) {
          isExpandedRef.current = false;
          setIsExpanded(false);
          return;
        }
        onClose();
        return;
      }

      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleStep(-1);
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleStep(1);
          return;
        }
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        ).filter(
          (el) => !el.hasAttribute('disabled') && el.tabIndex >= 0 && el.offsetParent !== null
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const insidePanel = panelRef.current.contains(document.activeElement);

        if (!insidePanel) {
          e.preventDefault();
          first.focus();
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose, handleStep]);

  // Destroy springs on unmount
  useEffect(() => {
    return () => {
      ppRef.current?.destroy();
      expRef.current?.destroy();
      holdRef.current?.destroy();
      ppRef.current = null;
      expRef.current = null;
      holdRef.current = null;
    };
  }, []);

  const memberName = activeMember?.fullName || (activeMember as any)?.name || L('Member', 'Adhérent', 'عضو');
  const memberPhone = activeMember?.phoneNumber || (activeMember as any)?.phone || '';
  const memberEmail = activeMember?.email || '';
  const memberExp = activeMember?.expirationDate || (activeMember as any)?.expiryDate || '';
  const daysRemaining = activeMember ? calculateDaysRemaining(false, memberExp) : 0;
  const isBlocked = Boolean(
    activeMember &&
      (activeMember.status === 'Suspended' ||
        activeMember.status === 'Banned' ||
        (activeMember as any).isBlocked)
  );
  const isFrozenStatus = activeMember?.status === 'Frozen';
  const isExpired = daysRemaining <= 0 || activeMember?.status === 'Expired';
  const statusLabel = isBlocked
    ? L('Blocked', 'Bloqué', 'محظور')
    : isFrozenStatus
    ? L('Frozen', 'Gelé', 'مجمد')
    : isExpired
    ? L('Expired', 'Expiré', 'منتهي')
    : L('Active', 'Actif', 'نشط');
  const statusPillCls = isBlocked
    ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
    : isFrozenStatus
    ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
    : isExpired
    ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
    : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';

  const balanceAmount = Math.round((activeMember as any)?.balance || 0);

  const initials = memberName
    .split(' ')
    .filter(Boolean)
    .map((w: string) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleCopy = (text: string, fieldKey: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedField(fieldKey);
    showToast(`${L('Copied', 'Copié', 'تم النسخ')}: ${text}`);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const portalContent = (
    <>
      {/* Full-Screen Scrim (.scrim) */}
      <div
        ref={scrimRef}
        className="scrim scrim-inspector fixed inset-0 z-[50] bg-black/40"
        onMouseDown={onClose}
        aria-hidden="true"
      />

      {/* Floating Card Slide-In Panel (.pnl) */}
      <aside
        ref={panelRef}
        dir={esLocale === 'ar' ? 'rtl' : 'ltr'}
        role="dialog"
        aria-modal="true"
        aria-hidden={!isOpen}
        aria-labelledby="member-drawer-title"
        data-sq="panel"
        data-sq-border="solid"
        className="pnl pnl-inspector fixed end-[14px] top-[14px] bottom-[14px] w-[clamp(420px,42vw,680px)] max-w-[calc(100vw-28px)] z-[51] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] text-[var(--ink)] flex flex-col overflow-hidden font-sans select-none"
      >
        {activeMember && (
          <>
            {/* COMPACT HEADER (.ph) */}
            <div className="ph flex gap-3 items-start px-5 pt-3.5 pb-2">
              <span
                data-sq="tile-lg"
                data-sq-border="none"
                className="pav w-12 h-12 bg-[var(--pri)] text-[var(--on-pri)] font-semibold t-label grid place-items-center shrink-0"
                aria-hidden="true"
              >
                {initials}
              </span>

              <div className="pt flex-1 min-w-0">
                <h2
                  id="member-drawer-title"
                  className="m-0 mb-1 font-semibold t-dialog leading-tight text-[var(--ink)] truncate"
                >
                  {memberName}
                </h2>
                <div className="pills flex gap-1.5 flex-wrap">
                  <span className="pill inline-flex items-center px-2 py-[2px] rounded-full t-small font-medium bg-[var(--atr-hl)] text-[var(--atr-acc-text)] truncate max-w-full">
                    {planName}
                  </span>
                  {memberBranch && (
                    <span className="pill inline-flex items-center px-2 py-[2px] rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate max-w-full">
                      {memberBranch.name}
                    </span>
                  )}
                  <span className={`pill inline-flex items-center gap-1.5 px-2 py-[2px] rounded-full t-small font-medium ${statusPillCls}`}>
                    <i className="w-1.5 h-1.5 rounded-full bg-current" />
                    {statusLabel}
                  </span>
                  {!isBlocked && (
                    <span className="pill inline-flex items-center gap-1 px-2 py-[2px] rounded-full t-small font-medium bg-[var(--ok-bg)] text-[var(--ok-fg)]">
                      <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                      {L('Verified', 'Vérifié', 'موثق')}
                    </span>
                  )}
                </div>
                <small className="block mt-1 tabular-nums t-cap text-[var(--muted)]">
                  ID: NFC-{activeMember.id.slice(0, 8).toUpperCase()}
                </small>
              </div>

              <div className="pnav flex gap-2 shrink-0">
                <button
                  type="button"
                  data-no-liquid="true"
                  disabled={!hasPrev}
                  onClick={() => handleStep(-1)}
                  aria-label={L('Previous member', 'Adhérent précédent', 'العضو السابق')}
                  title={L('Previous member', 'Adhérent précédent', 'العضو السابق')}
                  className="w-[34px] h-[34px] rounded-full bg-[var(--chip)] grid place-items-center p-0 text-[var(--ink)] hover:not-disabled:bg-[var(--atr-hl)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-no-liquid="true"
                  disabled={!hasNext}
                  onClick={() => handleStep(1)}
                  aria-label={L('Next member', 'Adhérent suivant', 'العضو التالي')}
                  title={L('Next member', 'Adhérent suivant', 'العضو التالي')}
                  className="w-[34px] h-[34px] rounded-full bg-[var(--chip)] grid place-items-center p-0 text-[var(--ink)] hover:not-disabled:bg-[var(--atr-hl)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                {canExpand && (
                  <button
                    type="button"
                    data-no-liquid="true"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    aria-expanded={isExpanded}
                    aria-label={
                      isExpanded
                        ? L('Collapse drawer', 'Réduire le panneau', 'تصغير اللوحة')
                        : L('Expand drawer', 'Agrandir le panneau', 'توسيع اللوحة')
                    }
                    title={
                      isExpanded
                        ? L('Collapse', 'Réduire', 'تصغير')
                        : L('Expand', 'Agrandir', 'توسيع')
                    }
                    className="w-[34px] h-[34px] rounded-full bg-[var(--chip)] grid place-items-center p-0 text-[var(--ink)] hover:bg-[var(--atr-hl)] cursor-pointer transition-colors"
                  >
                    {isExpanded ? (
                      <Minimize2 size={16} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
                    )}
                  </button>
                )}
                <button
                  ref={closeBtnRef}
                  type="button"
                  data-no-liquid="true"
                  onClick={onClose}
                  aria-label={L('Close drawer', 'Fermer la fiche', 'إغلاق اللوحة')}
                  title={L('Close', 'Fermer', 'إغلاق')}
                  className="w-[34px] h-[34px] rounded-full bg-[var(--chip)] grid place-items-center p-0 text-[var(--ink)] hover:bg-[var(--atr-hl)] cursor-pointer transition-colors"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 14 · Binder Liquid Tabs + Expanded Full Black Binder Body */}
            <div className="px-2.5 pb-2.5 flex-1 min-h-0 flex flex-col">
              <BinderTabs
                value={activeTab}
                onValueChange={(val) => setActiveTab(val as 'overview' | 'access' | 'billing' | 'crm360')}
                onTransitionSettle={tabTransition.notifySettled}
                panelRef={binderPanelRef}
                aria-label={L('Member sections', 'Sections du dossier adhérent', 'أقسام ملف العضو')}
                options={[
                  { value: 'overview', label: L('Overview', 'Aperçu', 'نظرة عامة') },
                  { value: 'access', label: L('Access', 'Accès', 'الدخول') },
                  { value: 'billing', label: L('Billing', 'Factures', 'الفواتير') },
                  ...(isPhase2_5Enabled()
                    ? [{ value: 'crm360', label: 'CRM', 'aria-label': L('360° CRM', 'CRM 360°', 'CRM 360°') }]
                    : []),
                ]}
                floatingAction={
                  isReadOnlyAuditor ? undefined : (
                  <button
                    type="button"
                    data-no-liquid="true"
                    onPointerDown={(e) => {
                      isHoldingRef.current = true;
                      e.currentTarget.setAttribute('data-holding', 'true');
                      holdRef.current?.setTarget(100);
                      wake();
                    }}
                    onPointerUp={(e) => {
                      isHoldingRef.current = false;
                      e.currentTarget.removeAttribute('data-holding');
                      holdRef.current?.setTarget(0);
                      wake();
                    }}
                    onPointerLeave={(e) => {
                      isHoldingRef.current = false;
                      e.currentTarget.removeAttribute('data-holding');
                      holdRef.current?.setTarget(0);
                      wake();
                    }}
                    onPointerCancel={(e) => {
                      isHoldingRef.current = false;
                      e.currentTarget.removeAttribute('data-holding');
                      holdRef.current?.setTarget(0);
                      wake();
                    }}
                    onClick={(e) => {
                      if (e.detail === 0 && activeMember) {
                        onDelete(activeMember);
                        onClose();
                      }
                    }}
                    aria-label={L('Hold to delete member', "Maintenir pour supprimer l'adhérent", 'اضغط مطولاً لحذف العضو')}
                    title={L('Hold to delete', 'Maintenir pour supprimer', 'اضغط مطولاً للحذف')}
                    className="atr-binder-fab-del"
                  >
                    <span
                      ref={holdFillRef}
                      className="absolute inset-0 bg-[var(--atr-danger)] pointer-events-none origin-bottom transform-gpu"
                      style={{ transform: 'translate3d(0, 0, 0) scaleY(0)' }}
                    />
                    <span ref={holdTextWrapRef} className="relative z-10 inline-flex items-center">
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                      <span className="atr-binder-fab-del-text-clip">
                        <span ref={holdLabelRef} className="atr-binder-fab-del-text-inner">
                          {L('Hold to delete', 'Maintenir pour supprimer', 'اضغط مطولاً للحذف')}
                        </span>
                      </span>
                    </span>
                  </button>
                  )
                }
              >
                {/* SCROLLABLE BODY (.pb) WITH ACCOUNT STAGGER + BINDER TAB SLIDE */}
                <div
                  data-anim={memberEpoch & 1}
                  data-binder-panel="true"
                  data-binder-motion={binderMotion}
                  role="tabpanel"
                  className="pb flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 pb-16 select-text"
                >
                  <div
                    ref={binderPanelRef}
                    className={`flex flex-col gap-[var(--drawer-section-gap,24px)] w-full ${
                      isExpanded ? 'max-w-[980px] mx-auto' : ''
                    }`}
                  >
                  <TabTransitionPanel
                    surface="binder"
                    isSwitching={tabTransition.isSwitching}
                    revealKey={`${activeMember.id}-${tabTransition.settledTab}`}
                    skeleton={<BinderTabSkeleton kind={tabTransition.activeTab} />}
                    className="flex flex-col gap-[var(--drawer-section-gap,24px)]"
                  >
                  {tabTransition.settledTab === 'overview' && (
                <>
                  <section style={{ '--k': 0 } as React.CSSProperties}>
                    <h3>{L('Quick actions', 'Actions rapides', 'إجراءات سريعة')}</h3>
                    {!isReadOnlyAuditor && (
                      <div className="qa grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          onClick={() => onCheckIn(activeMember)}
                          className="flex flex-col items-center gap-2 pt-4 px-2 pb-3 border-0 bg-[var(--atr-hl)] text-[var(--atr-acc-text)] t-small font-medium leading-tight text-center cursor-pointer"
                        >
                          <span data-sq="tile" data-sq-border="none" className="ic w-[38px] h-[38px] bg-[var(--card)] grid place-items-center">
                            <UserCheck size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span>{L('Check in', 'Enregistrer présence', 'تسجيل الحضور')}</span>
                        </button>

                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          onClick={(e) => onEdit(activeMember, e.currentTarget)}
                          className="flex flex-col items-center gap-2 pt-4 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                        >
                          <span data-sq="tile" data-sq-border="none" className="ic w-[38px] h-[38px] bg-[var(--card)] grid place-items-center">
                            <Pencil size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span>{L('Edit', 'Modifier', 'تعديل')}</span>
                        </button>

                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          onClick={() => onToggleBlock(activeMember)}
                          className="flex flex-col items-center gap-2 pt-4 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                        >
                          <span data-sq="tile" data-sq-border="none" className="ic w-[38px] h-[38px] bg-[var(--card)] grid place-items-center">
                            {isBlocked ? (
                              <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Unlock size={16} strokeWidth={2} aria-hidden="true" /></span>
                            ) : (
                              <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-warn)]"><Lock size={16} strokeWidth={2} aria-hidden="true" /></span>
                            )}
                          </span>
                          <span>{isBlocked ? L('Unblock card', 'Débloquer badge', 'إلغاء الحظر') : L('Block card', 'Bloquer badge', 'حظر البطاقة')}</span>
                        </button>

                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          onClick={() => onRenew(activeMember)}
                          className="flex flex-col items-center gap-2 pt-4 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                        >
                          <span data-sq="tile" data-sq-border="none" className="ic w-[38px] h-[38px] bg-[var(--card)] grid place-items-center">
                            <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span>{L('Renew plan', 'Renouveler', 'تجديد الاشتراك')}</span>
                        </button>
                      </div>
                    )}
                    <div className="qa grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {!isReadOnlyAuditor && (
                        <>
                          <button
                            type="button"
                            data-no-liquid="true"
                            data-sq="card"
                            data-sq-border="none"
                            data-testid="member-freeze-trigger"
                            onClick={() => setFreezeModalOpen(true)}
                            className="flex flex-col items-center gap-2 pt-3 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                          >
                            <span data-sq="tile" data-sq-border="none" className="ic w-[34px] h-[34px] bg-[var(--card)] grid place-items-center">
                              {isFrozenStatus ? (
                                <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><PlayCircle size={16} strokeWidth={2} aria-hidden="true" /></span>
                              ) : (
                                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><PauseCircle size={16} strokeWidth={2} aria-hidden="true" /></span>
                              )}
                            </span>
                            <span>
                              {isFrozenStatus
                                ? L('Resume', 'Reprendre', 'استئناف')
                                : L('Freeze', 'Geler', 'تجميد')}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-no-liquid="true"
                            data-sq="card"
                            data-sq-border="none"
                            data-testid="member-switch-plan-trigger"
                            onClick={() => setSwitchPlanModalOpen(true)}
                            className="flex flex-col items-center gap-2 pt-3 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                          >
                            <span data-sq="tile" data-sq-border="none" className="ic w-[34px] h-[34px] bg-[var(--card)] grid place-items-center">
                              <ArrowRightLeft size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                            <span>{L('Switch plan', 'Changer pack', 'تبديل الباقة')}</span>
                          </button>

                          <button
                            type="button"
                            data-no-liquid="true"
                            data-sq="card"
                            data-sq-border="none"
                            data-testid="member-refund-sessions-trigger"
                            onClick={() => setRefundModalOpen(true)}
                            className="flex flex-col items-center gap-2 pt-3 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                          >
                            <span data-sq="tile" data-sq-border="none" className="ic w-[34px] h-[34px] bg-[var(--card)] grid place-items-center">
                              <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-warn)]"><RotateCcw size={16} strokeWidth={2} aria-hidden="true" /></span>
                            </span>
                            <span>{L('Refund', 'Rembourser', 'استرداد حصص')}</span>
                          </button>
                        </>
                      )}

                      {canShowQrPass && (
                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          data-testid="member-qr-pass-trigger"
                          onClick={() => setQrPassModalOpen(true)}
                          className="flex flex-col items-center gap-2 pt-3 px-2 pb-3 border-0 bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] t-small font-medium leading-tight text-center transition-colors cursor-pointer"
                        >
                          <span data-sq="tile" data-sq-border="none" className="ic w-[34px] h-[34px] bg-[var(--card)] grid place-items-center">
                            <QrCode size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span>{L('QR Pass', 'Badge QR', 'بطاقة QR')}</span>
                        </button>
                      )}
                    </div>
                  </section>

                  <section style={{ '--k': 1 } as React.CSSProperties}>
                    <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0">
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)]">{L('Membership plan', 'Formule d’abonnement', 'باقة الاشتراك')}</span>
                        <b className="tabular-nums t-body text-end">{planName}</b>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)]">{L('Expiration date', 'Date d’échéance', 'تاريخ الانتهاء')}</span>
                        <b className="tabular-nums t-body text-end">{memberExp || L('Not specified', 'Non spécifiée', 'غير محدد')}</b>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)]">{L('Days remaining', 'Jours restants', 'الأيام المتبقية')}</span>
                        <b
                          className="tabular-nums t-body text-end"
                          style={{
                            color:
                              daysRemaining < 0
                                ? 'var(--atr-danger)'
                                : daysRemaining < passExpiryWarningDays
                                ? 'var(--brand-text)'
                                : 'var(--ok-fg)',
                          }}
                        >
                          {daysRemaining < 0
                            ? L(`Expired (${-daysRemaining}d)`, `Expiré (${-daysRemaining}j)`, `منتهي (${-daysRemaining} ي)`)
                            : L(`${daysRemaining} days`, `${daysRemaining} jours`, `${daysRemaining} يوم`)}
                        </b>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] t-body">
                        <span className="text-[var(--muted)]">{L('Remaining sessions', 'Séances restantes', 'الحصص المتبقية')}</span>
                        {remainingSessions != null && totalPlanSessions != null ? (
                          <b className="tabular-nums t-body text-end text-[var(--ok-fg)]">
                            {remainingSessions} / {totalPlanSessions} {L('sessions', 'séances', 'حصص')}
                          </b>
                        ) : remainingSessions != null ? (
                          <b className="tabular-nums t-body text-end text-[var(--warn-fg)]">
                            {remainingSessions} · {L('Configure plan quota', 'Quota formule à définir', 'يرجى ضبط حصص الباقة')}
                          </b>
                        ) : (
                          <b className="t-small font-medium text-[var(--warn-fg)] text-end">
                            {L('Configure plan sessions in Settings', 'Définir séances dans Paramètres', 'يرجى ضبط الحصص في الإعدادات')}
                          </b>
                        )}
                      </div>
                      <div className="bar2 h-[8px] rounded-full bg-[var(--atr-divider)] overflow-hidden mt-0.5 mb-3">
                        <i
                          ref={barFillRef}
                          className="block w-full h-full rounded-full bg-[var(--ok-fg)] origin-left rtl:origin-right"
                          style={{ transform: 'scaleX(0)' }}
                        />
                      </div>
                    </div>
                  </section>

                  <section style={{ '--k': 2 } as React.CSSProperties}>
                    <h3>{L('Contact & access', 'Contact & accès', 'الاتصال والدخول')}</h3>
                    <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0">
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)] flex items-center gap-2">
                          <Phone size={20} strokeWidth={1.8} aria-hidden="true" />
                          {L('Phone', 'Téléphone', 'الهاتف')}
                        </span>
                        <span className="flex items-center gap-2">
                          <b className="tabular-nums t-body">{memberPhone || L('Not provided', 'Non renseigné', 'غير مسجل')}</b>
                          {memberPhone && (
                            <button
                              type="button"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => handleCopy(memberPhone, 'phone')}
                              className="w-7 h-7 border-0 bg-transparent hover:bg-[var(--atr-hl)] grid place-items-center text-[var(--muted)] hover:text-[var(--brand-text)] cursor-pointer"
                              aria-label={L('Copy phone', 'Copier le téléphone', 'نسخ الهاتف')}
                            >
                              {copiedField === 'phone' ? <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                          )}
                        </span>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] t-body">
                        <span className="text-[var(--muted)] flex items-center gap-2">
                          <Mail size={20} strokeWidth={1.8} aria-hidden="true" />
                          {L('Email', 'E-mail', 'البريد الإلكتروني')}
                        </span>
                        <span className="flex items-center gap-2 min-w-0">
                          <b className="tabular-nums t-body truncate">{memberEmail || '—'}</b>
                          {memberEmail && (
                            <button
                              type="button"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => handleCopy(memberEmail, 'email')}
                              className="w-7 h-7 border-0 bg-transparent hover:bg-[var(--atr-hl)] grid place-items-center text-[var(--muted)] hover:text-[var(--brand-text)] cursor-pointer"
                              aria-label={L('Copy email', "Copier l'e-mail", 'نسخ البريد')}
                            >
                              {copiedField === 'email' ? <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                          )}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section style={{ '--k': 2 } as React.CSSProperties}>
                    <h3>{L('Auto-renew & Family pack', 'Renouvellement & Famille', 'التجديد التلقائي والعائلة')}</h3>
                    <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-3 border-0 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 t-body">
                          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><RefreshCw size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                          <span>{L('Auto-renew subscription', 'Renouvellement auto', 'تجديد تلقائي')}</span>
                        </span>
                        <Toggle
                          size="sm"
                          checked={Boolean(activeMember.autoRenew)}
                          disabled={isReadOnlyAuditor}
                          aria-label={L('Auto-renew subscription', 'Renouvellement auto', 'تجديد تلقائي')}
                          data-testid="member-autorenew-toggle"
                          onCheckedChange={() => {
                            if (isReadOnlyAuditor) return;
                            const nextVal = toggleMemberAutoRenew(activeMember.id);
                            showToast(
                              nextVal
                                ? L('Auto-renew enabled', 'Renouvellement auto activé', 'تم تفعيل التجديد التلقائي')
                                : L('Auto-renew disabled', 'Renouvellement auto désactivé', 'تم إيقاف التجديد التلقائي')
                            );
                          }}
                        />
                      </div>

                      <div className="pt-2 border-t border-[var(--atr-divider)] space-y-2">
                        <div className="flex items-center gap-2 t-cap text-[var(--muted)]">
                          <Users size={20} strokeWidth={1.8} aria-hidden="true" />
                          <span>{L('Family / Couple Pack ID', 'Groupe Famille / Couple', 'كود باقة العائلة')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <LabelInput
                              field="familyGroupCode"
                              label={L('Family ID', 'Code famille', 'رمز العائلة')}
                              value={familyGroupInput}
                              onChange={(val) => {
                                if (!isReadOnlyAuditor) setFamilyGroupInput(val);
                              }}
                              disabled={isReadOnlyAuditor}
                              placeholder="FAM-2026-01"
                              height={36}
                            />
                          </div>
                          <select
                            aria-label={L('Family role', 'Rôle famille', 'الدور')}
                            value={familyRoleInput}
                            disabled={isReadOnlyAuditor}
                            onChange={(e) => setFamilyRoleInput(e.target.value as 'primary' | 'dependent')}
                            className="h-9 px-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)] disabled:opacity-60"
                          >
                            <option value="primary">{L('Primary', 'Titulaire', 'رئيسي')}</option>
                            <option value="dependent">{L('Dependent', 'Rattaché', 'تابع')}</option>
                          </select>
                          {!isReadOnlyAuditor && (
                            <Button
                              type="button"
                              tone="soft"
                              size={36}
                              onClick={() => {
                                updateMemberFamilyGroup(
                                  activeMember.id,
                                  familyGroupInput.trim() || undefined,
                                  familyRoleInput
                                );
                                showToast(
                                  familyGroupInput.trim()
                                    ? L('Family group linked', 'Groupe famille associé', 'تم ربط باقة العائلة')
                                    : L('Family group cleared', 'Groupe famille dissocié', 'تم إلغاء ربط العائلة')
                                );
                              }}
                            >
                              {L('Save', 'OK', 'حفظ')}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>

                  <section style={{ '--k': 3 } as React.CSSProperties}>
                    <LabelTextarea
                      field="memberStaffNotes"
                      label={L('Staff Notes', 'Notes du personnel', 'ملاحظات الموظفين')}
                      value={notesText}
                      onChange={(val) => {
                        if (!isReadOnlyAuditor) setNotesText(val);
                      }}
                      disabled={isReadOnlyAuditor}
                      onBlur={() => {
                        if (!isReadOnlyAuditor && activeMember && notesText.trim() !== (activeMember.notes || '').trim()) {
                          onUpdateNotes(activeMember.id, notesText.trim());
                        }
                      }}
                      rows={3}
                      corner={12}
                    />
                  </section>
                </>
              )}

              {tabTransition.settledTab === 'access' && (
                <>
                  <section style={{ '--k': 0 } as React.CSSProperties}>
                    <h3>{L('Badge & turnstile', 'Badge & portique', 'البطاقة والبوابة')}</h3>
                    <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0">
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)]">{L('Badge', 'Badge', 'البطاقة')}</span>
                        <b className="tabular-nums t-body">NFC-{activeMember.id.slice(0, 8).toUpperCase()}</b>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] border-b border-[var(--atr-divider)] t-body">
                        <span className="text-[var(--muted)]">{L('Status', 'Statut', 'الحالة')}</span>
                        <span className={`pill inline-flex items-center gap-2 px-2.5 py-[3px] rounded-full t-small font-medium ${statusPillCls}`}>
                          <i className="w-1.5 h-1.5 rounded-full bg-current" />
                          {statusLabel}
                        </span>
                      </div>
                      <div className="kv flex justify-between items-center gap-3 py-[11px] t-body">
                        <span className="text-[var(--muted)]">{L('Remaining sessions', 'Séances restantes', 'الحصص المتبقية')}</span>
                        <b className="tabular-nums t-body">{remainingSessions}</b>
                      </div>
                    </div>
                    <div className="h-2.5" />
                    <div className="grid grid-cols-2 gap-2">
                      {canShowQrPass && (
                        <Button
                          type="button"
                          tone="soft"
                          size={40}
                          className="w-full"
                          onClick={() => setQrPassModalOpen(true)}
                        >
                          <QrCode size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
                          {L('Show QR Pass', 'Badge QR', 'بطاقة QR')}
                        </Button>
                      )}
                      {!isReadOnlyAuditor && (
                        <Button
                          type="button"
                          tone="soft"
                          size={40}
                          className="w-full"
                          onClick={() => onToggleBlock(activeMember)}
                        >
                          {isBlocked ? L('Unblock card', 'Débloquer le badge', 'إلغاء حظر البطاقة') : L('Block card', 'Bloquer le badge', 'حظر البطاقة')}
                        </Button>
                      )}
                    </div>
                  </section>

                  <section style={{ '--k': 1 } as React.CSSProperties}>
                    <h3>{L('Recent check-ins', 'Passages récents', 'سجل الدخول الأخير')}</h3>
                    {memberCheckInHistory.length > 0 ? (
                      <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0">
                        {memberCheckInHistory.slice(0, 8).map((log) => {
                          const ok =
                            log.accessStatus === 'Granted' ||
                            log.accessStatus === 'Warning_Expiring';
                          const tsLabel = (() => {
                            try {
                              return new Date(log.timestamp).toLocaleString(
                                esLocale === 'ar' ? 'ar-DZ' : esLocale === 'en' ? 'en-US' : 'fr-FR',
                                { dateStyle: 'short', timeStyle: 'short' }
                              );
                            } catch {
                              return log.timestamp;
                            }
                          })();
                          return (
                            <div
                              key={log.id}
                              className="li flex justify-between items-center py-[11px] border-b last:border-b-0 border-[var(--atr-divider)] t-body"
                            >
                              <span>
                                <span className="font-medium block">
                                  {log.checkInMethod === 'nfc_card'
                                    ? L('NFC Turnstile', 'Portique NFC', 'بوابة NFC')
                                    : log.checkInMethod === 'barcode_scanner'
                                    ? L('Front Desk Scanner', 'Scanner Accueil', 'ماسح الاستقبال')
                                    : L('Desk Check-in', 'Validation Accueil', 'تأكيد الاستقبال')}
                                </span>
                                <small className="tabular-nums t-cap text-[var(--muted)]">
                                  {tsLabel}
                                </small>
                              </span>
                              <span
                                className={`pill px-2.5 py-[3px] rounded-full t-small font-medium ${
                                  ok
                                    ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                                    : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                                }`}
                              >
                                {ok ? L('Granted', 'Accepté', 'مقبول') : L('Denied', 'Refusé', 'مرفوض')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <KineticEmptyStateMotion motionKey={`member-checkins-empty-${activeMember.id}-${esLocale}`}>
                        <EmptyState
                          {...resolveCompactCheckinsEmptyState({
                            name: memberName,
                            onAction: isReadOnlyAuditor ? undefined : () => onCheckIn(activeMember),
                            locale: esLocale,
                          })}
                        />
                      </KineticEmptyStateMotion>
                    )}
                  </section>

                  {!isReadOnlyAuditor && memberCheckInHistory.length > 0 && (
                    <section style={{ '--k': 2 } as React.CSSProperties}>
                      <Button
                        type="button"
                        tone="accent"
                        size={40}
                        className="w-full"
                        onClick={() => onCheckIn(activeMember)}
                      >
                        {L('Record check-in', 'Enregistrer une présence', 'تسجيل الحضور')}
                      </Button>
                    </section>
                  )}
                </>
              )}

              {tabTransition.settledTab === 'billing' && (
                <>
                  <section style={{ '--k': 0 } as React.CSSProperties}>
                    <h3>{L('Balance due', 'Solde à régler', 'الرصيد المستحق')}</h3>
                    <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-4 border-0">
                      <div
                        className="big tabular-nums t-kpi-m uppercase my-1"
                        style={{
                          color: balanceAmount > 0 ? 'var(--brand-text)' : 'var(--ok-fg)',
                        }}
                      >
                        {balanceAmount > 0 ? formatMoney(balanceAmount, currency) : L('Settled', 'Soldé', 'مسدد')}
                      </div>
                      {balanceAmount > 0 && !isReadOnlyAuditor && (
                        <Button
                          type="button"
                          data-testid="member-3-1-collect-btn"
                          tone="accent"
                          size={40}
                          className="mt-2 w-full"
                          disabled={!isPhase2_5Enabled()}
                          title={!isPhase2_5Enabled() ? t('feature_not_available_phase2', esLocale) : undefined}
                          onClick={() => {
                            if (!isPhase2_5Enabled()) return;
                            setPaymentModalOpen(true);
                          }}
                        >
                          {isPhase2_5Enabled()
                            ? L('Collect balance', 'Encaisser le solde', 'تحصيل الرصيد')
                            : `${L('Collect balance', 'Encaisser le solde', 'تحصيل الرصيد')} — ${t('feature_not_available_yet', esLocale)}`}
                        </Button>
                      )}
                    </div>
                  </section>

                  <section style={{ '--k': 1 } as React.CSSProperties}>
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="!m-0">{L('Invoices', 'Factures', 'الفواتير')}</h3>
                      {!isReadOnlyAuditor && (
                        <Button
                          type="button"
                          data-testid="member-3-2-new-invoice-btn"
                          tone="accent"
                          size={32}
                          leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                          disabled={!isPhase2_5Enabled()}
                          title={!isPhase2_5Enabled() ? t('feature_not_available_phase2', esLocale) : undefined}
                          onClick={() => {
                            if (!isPhase2_5Enabled()) return;
                            setComposerModalOpen(true);
                          }}
                        >
                          {isPhase2_5Enabled()
                            ? L('New', 'Nouvelle', 'جديدة')
                            : t('feature_not_available_yet', esLocale)}
                        </Button>
                      )}
                    </div>
                    {memberUnifiedDocs.length > 0 && (
                      <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0 mb-2">
                        {memberUnifiedDocs.slice(0, 8).map((doc) => {
                          const totalDzd = centimesToDzd(doc.totalTtcCentimes);
                          const dueDzd = centimesToDzd(doc.balanceDueCentimes);
                          const paid = dueDzd <= 0 && doc.status !== 'Voided' && doc.status !== 'Canceled';
                          return (
                            <div
                              key={doc.id}
                              className="li flex justify-between items-center py-[11px] border-b last:border-b-0 border-[var(--atr-divider)] t-body gap-2"
                            >
                              <span className="min-w-0">
                                <span className="font-medium block truncate">
                                  {doc.docNumber || doc.draftNumber} · {doc.docType.toUpperCase()}
                                </span>
                                <small className="tabular-nums t-cap text-[var(--muted)]">
                                  {doc.docDate}
                                </small>
                              </span>
                              <span className="flex items-center gap-2 shrink-0">
                                <b className="tabular-nums t-cap">
                                  {formatMoney(Math.round(totalDzd), currency)}
                                </b>
                                <span
                                  className={`px-2 py-[2px] rounded-full t-small font-medium ${
                                    paid
                                      ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                                      : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                                  }`}
                                >
                                  {paid ? L('Paid', 'Payée', 'مدفوعة') : L('Due', 'À régler', 'مستحقة')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPrintUnifiedDoc(doc)}
                                  className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
                                  aria-label={L('Print', 'Imprimer', 'طباعة')}
                                >
                                  <Printer size={16} strokeWidth={2} aria-hidden="true" />
                                </button>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {memberInvoiceHistory.length > 0 ? (
                      <div data-sq="card" data-sq-border="none" className="card bg-[var(--panel)] px-[18px] py-2 border-0">
                        {memberInvoiceHistory.slice(0, 8).map((inv) => {
                          const paid = inv.status !== 'Voided' && inv.paymentMethod !== 'Credit';
                          const label =
                            inv.items?.[0]?.productName ||
                            `${inv.id.slice(0, 8).toUpperCase()} · ${planName}`;
                          const dateStr = inv.createdAt ? inv.createdAt.split('T')[0] : '—';
                          return (
                            <div
                              key={inv.id}
                              className="li flex justify-between items-center py-[11px] border-b last:border-b-0 border-[var(--atr-divider)] t-body gap-2"
                            >
                              <span>
                                <span className="font-medium block">{label}</span>
                                <small className="tabular-nums t-cap text-[var(--muted)]">
                                  {dateStr}
                                </small>
                              </span>
                              <span className="flex items-center gap-2 shrink-0">
                                <b className="tabular-nums t-cap">
                                  {formatMoney(Math.round(inv.totalAmount), currency)}
                                </b>
                                <span
                                  className={`pill px-2 py-[2px] rounded-full t-small font-medium ${
                                    paid
                                      ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                                      : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                                  }`}
                                >
                                  {paid ? L('Paid', 'Payée', 'مدفوعة') : L('Due', 'À régler', 'مستحقة')}
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : memberUnifiedDocs.length === 0 ? (
                      <KineticEmptyStateMotion motionKey={`member-billing-empty-${activeMember.id}-${esLocale}`}>
                        <EmptyState
                          {...resolveCompactInvoicesEmptyState({
                            onAction:
                              isPhase2_5Enabled() && !isReadOnlyAuditor
                                ? () => {
                                    setComposerModalOpen(true);
                                  }
                                : undefined,
                            locale: esLocale,
                          })}
                        />
                      </KineticEmptyStateMotion>
                    ) : null}
                  </section>

                  <section style={{ '--k': 2 } as React.CSSProperties}>
                    <EntityAttachmentsPod
                      entityType="gym_member"
                      entityId={activeMember.id}
                      entityLabel={activeMember.fullName}
                      compact
                    />
                  </section>
                </>
              )}

              {isPhase2_5Enabled() && tabTransition.settledTab === 'crm360' && (
                <section style={{ '--k': 0 } as React.CSSProperties}>
                  <Customer360Panel
                    sourceVertical="membership_session"
                    entityType="member"
                    entityId={activeMember.id}
                    partyKind="person"
                    displayName={activeMember.fullName}
                    phone={activeMember.phoneNumber}
                    email={activeMember.email}
                  />
                </section>
              )}
                  </TabTransitionPanel>
                  </div>
                </div>
              </BinderTabs>
            </div>
          </>
        )}
      </aside>
      {activeMember && (
        <>
          {isPhase2_5Enabled() && (
            <>
              <UnifiedPaymentModal
                isOpen={paymentModalOpen}
                onClose={() => setPaymentModalOpen(false)}
                sourceVertical="membership_session"
                partyId={activeMember.id}
                partyName={activeMember.fullName}
                defaultAmountDzd={Number(activeMember.balance || 0)}
                onRecorded={() => {
                  showToast(L('Payment recorded', 'Règlement enregistré', 'تم تسجيل الدفعة'));
                }}
              />
              <UnifiedInvoiceComposerModal
                isOpen={composerModalOpen}
                onClose={() => setComposerModalOpen(false)}
                prefill={{
                  docType: 'facture',
                  sourceVertical: 'membership_session',
                  partyId: activeMember.id,
                  partyName: activeMember.fullName,
                  partyPhone: activeMember.phoneNumber || '',
                  items: [
                    {
                      description: planName !== '—' ? planName : L('Membership fee', 'Cotisation adhérent', 'اشتراك العضوية'),
                      isService: true,
                      quantity: 1,
                      unit: 'mois',
                      unitPriceHt: Number(
                        matchedPlan?.price?.amount ??
                          (matchedPlan?.price as any) ??
                          activeMember.balance ??
                          0
                      ),
                      tvaPercent: taxContext.isZeroTva ? 0 : (branchState.businessConfig?.defaultTvaRate ?? 19),
                      discountPercent: 0,
                    },
                  ],
                }}
                onSaved={(doc) => {
                  setPrintUnifiedDoc(doc);
                }}
              />
              <UnifiedInvoicePrintModal
                isOpen={Boolean(printUnifiedDoc)}
                onClose={() => setPrintUnifiedDoc(null)}
                document={printUnifiedDoc}
              />
            </>
          )}
          <MemberFreezeModal
            isOpen={freezeModalOpen}
            onClose={() => setFreezeModalOpen(false)}
            member={activeMember}
            checkInLogs={branchState.memberCheckIns}
            freezeLogs={branchState.memberFreezeLogs}
            locale={esLocale}
            onFreeze={freezeMemberSubscription}
            onResume={resumeMemberSubscription}
            showToast={showToast}
          />
          <MemberPlanSwitchModal
            isOpen={switchPlanModalOpen}
            onClose={() => setSwitchPlanModalOpen(false)}
            member={activeMember}
            plans={branchState.plans}
            locale={esLocale}
            onSwitchPlan={switchMemberPlanMidCycle}
            showToast={showToast}
          />
          <MemberSessionRefundModal
            isOpen={refundModalOpen}
            onClose={() => setRefundModalOpen(false)}
            member={activeMember}
            plans={branchState.plans}
            locale={esLocale}
            onRefundSessions={refundMemberUnusedSessions}
            showToast={showToast}
          />
          <MemberQrPassModal
            isOpen={qrPassModalOpen}
            onClose={() => setQrPassModalOpen(false)}
            member={activeMember}
            branchName={memberBranch?.name}
            locale={esLocale}
            showToast={showToast}
          />
        </>
      )}
    </>
  );

  return createPortal(
    portalContent,
    typeof document !== 'undefined' ? document.body : (null as unknown as Element)
  );
});

MemberSlideOverInspector.displayName = 'MemberSlideOverInspector';
