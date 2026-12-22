import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  MousePointerClick,
  Package,
  Palette,
  PanelRightOpen,
  PhoneCall,
  Power,
  QrCode,
  RefreshCw,
  Rocket,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  XCircle,
} from 'lucide-react';
import { Button, Segmented, Toggle } from '@/atrium/core';
import { BeadTabs } from '../../ui/live/BeadTabs';
import {
  SettingsAccordionRow,
  useSettingsExpandGroup,
} from '../settings/SettingsAccordionRow';
import { getWebsiteStrings } from '../../../website/resources/i18n';
import {
  populateAllEmptyCustomSections,
  populateSectionStarterData,
} from '../../../website/resources/starterContent';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  ActiveFilterChip,
  KineticBulkAction,
  KineticCollectionStage,
  KineticColumnHeader,
  KineticDetailAction,
  KineticEmptyStateMotion,
  KineticFilterModal,
  KineticFilterSection,
  KineticFloatingBulkBar,
  KineticRowData,
  KineticRowFanAction,
  ScreenCollectionToolbar,
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  computeInitialsColor,
  downloadCsvSafe,
  extractInitials,
  useSpringCountRef,
} from '../../ui/kinetic';
import {
  SkeletonCardGrid,
  SkeletonCollectionScreen,
  SkeletonTable,
} from '../../ui/skeleton/StructuralSkeletons';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, preloadTabModule, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { WebsiteStudioTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';
import { authenticatedFetch } from '../../../lib/supabase/authenticatedFetch';

const GUIDE_WEBSITE_TABS: readonly WebsiteTabId[] = [
  'overview',
  'design',
  'catalog',
  'inbox',
  'analytics',
];
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentEduAdmissionsFromState,
  selectCurrentEduCoursesFromState,
  selectCurrentLeadsFromState,
  selectCurrentPlansFromState,
  selectCurrentPmCollateralCatalogFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentProductsFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRewardVouchersFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentServicesFromState,
  selectCurrentStaffFromState,
  selectCurrentMembersFromState,
  selectCurrentAppointmentsFromState,
  selectCurrentStylistSchedulesFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalRentersFromState,
  clearWebsiteNavigationHintAction,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { websiteService } from '../../../lib/supabase/services/websiteService';
import { getSiteSyncConfig } from '../../../website/resources/catalogResolver';
import { evaluateDynamicTenantEntitlement } from '../../../utils/workspaceEngine';
import { medicalService } from '../../../lib/supabase/services/medicalService';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import { convertSubmissionToVerticalErpRecord } from './websiteErpConversions';
import {
  getUnifiedSliceSnapshot,
  setUnifiedSliceValue,
} from '../../../lib/unifiedCategoryStore';
import { storageService } from '../../../lib/supabase/services/storageService';
import { supabase } from '../../../lib/supabase/client';
import { processImageForSiteUpload } from '../../../utils/imageProcessor';
import {
  getCategoryWebsiteTemplate,
  SOCIAL_PLATFORM_REGISTRY,
} from '../../../utils/categoryContextRegistry';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { isWebsiteScopedToInboxOnly } from '../../../utils/routePermissions';
import { centimesToDzd } from '../../../utils/money';
import {
  computeAppointmentEndTime,
  evaluateStylistAvailability,
  minutesToTimeString,
  timeStringToMinutes,
} from '../../../utils/appointmentDepth';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
const loadWebsitePreviewStudio = () => import('./WebsitePreviewStudio');
const loadWebsiteMembershipInscriptionsPanel = () => import('./WebsiteMembershipInscriptionsPanel');
const loadWebsiteEducationAdmissionsPanel = () => import('./WebsiteEducationAdmissionsPanel');
const loadWebsiteProjectTalentSignupPanel = () => import('./WebsiteProjectTalentSignupPanel');

const WebsitePreviewStudio = React.lazy(() =>
  loadWebsitePreviewStudio().then((m) => ({ default: m.WebsitePreviewStudio }))
);
const ModularDesignControls = React.lazy(() =>
  import('./ModularDesignControls').then((m) => ({ default: m.ModularDesignControls }))
);
import {
  CatalogItemSlideOverInspector,
  PreviewSlideOverInspector,
  SubmissionSlideOverInspector,
} from './WebsiteSlideOverInspectors';
const WebsiteMembershipInscriptionsPanel = React.lazy(() =>
  loadWebsiteMembershipInscriptionsPanel().then((m) => ({
    default: m.WebsiteMembershipInscriptionsPanel,
  }))
);
const WebsiteEducationAdmissionsPanel = React.lazy(() =>
  loadWebsiteEducationAdmissionsPanel().then((m) => ({
    default: m.WebsiteEducationAdmissionsPanel,
  }))
);
const WebsiteProjectTalentSignupPanel = React.lazy(() =>
  loadWebsiteProjectTalentSignupPanel().then((m) => ({
    default: m.WebsiteProjectTalentSignupPanel,
  }))
);
import type {
  BusinessCategory,
  BusinessSiteRecord,
  MedicalAppointmentSlot,
  MedicalPatient,
  MedicalPractitioner,
  SiteCatalogItem,
  SiteSectionKind,
  SiteSubmissionRecord,
  WebsiteLanguage,
  WebsiteSubmissionStatus,
} from '../../../types/index';

type WebsiteTabId = 'overview' | 'design' | 'catalog' | 'inbox' | 'analytics';

const ACCENT_PRESETS = [
  '#D4522F',
  '#2563EB',
  '#059669',
  '#7C3AED',
  '#0F172A',
  '#C2410C',
] as const;

const extractSubmissionId = (s: SiteSubmissionRecord) => s.id;
const extractCatalogItemId = (c: SiteCatalogItem) => c.id;

const SpringNumber: React.FC<{ value: number; className?: string }> = ({
  value,
  className = '',
}) => {
  const ref = useSpringCountRef<HTMLSpanElement>(value);
  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
};

export interface WebsiteStudioWorkspaceProps {
  onAddLead?: () => void;
}

export const WebsiteStudioWorkspace: React.FC<WebsiteStudioWorkspaceProps> = ({ onAddLead }) => {
  const {
    account,
    currentBusiness,
    mainBranch,
    businessConfig,
    products,
    plans,
    services,
    staffList,
    members,
    appointments,
    stylistSchedules,
    rentableUnits,
    rentalBookings,
    rentalRenters,
    eduCourses,
    leads,
    eduAdmissions,
    pmTalents,
    pmCollateralCatalog,
    rewardVouchers,
    rewardsPolicy,
    currentUser,
    activeMembershipRole,
    activeEducationRole,
    activePmRole,
    websitePreferredTab,
    websitePreferredInboxType,
    language,
    isSyncing,
    networkMode,
    subscription,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      subscription: s.subscription,
      currentBusiness: selectCurrentBusinessFromState(s),
      mainBranch: selectCurrentBranchFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      products: selectCurrentProductsFromState(s),
      plans: selectCurrentPlansFromState(s),
      services: selectCurrentServicesFromState(s),
      staffList: selectCurrentStaffFromState(s),
      members: selectCurrentMembersFromState(s),
      appointments: selectCurrentAppointmentsFromState(s),
      stylistSchedules: selectCurrentStylistSchedulesFromState(s),
      rentableUnits: selectCurrentRentableUnitsFromState(s),
      rentalBookings: selectCurrentRentalBookingsFromState(s),
      rentalRenters: selectCurrentRentalRentersFromState(s),
      eduCourses: selectCurrentEduCoursesFromState(s),
      leads: selectCurrentLeadsFromState(s),
      eduAdmissions: selectCurrentEduAdmissionsFromState(s),
      pmTalents: selectCurrentPmTalentsFromState(s),
      pmCollateralCatalog: selectCurrentPmCollateralCatalogFromState(s),
      rewardVouchers: selectCurrentRewardVouchersFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      currentUser: s.currentUser,
      activeMembershipRole: s.activeMembershipRole,
      activeEducationRole: s.activeEducationRole,
      activePmRole: s.activePmRole,
      websitePreferredTab: s.websitePreferredTab,
      websitePreferredInboxType: s.websitePreferredInboxType,
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );

  const {
    adjustStock,
    processSale,
    createAppointment,
    addMember,
    addLead,
    createRentalRenter,
    createRentalBooking,
    addEduAdmissionLead,
    addPmTalent,
    addPmProject,
    createCommercialDoc,
    addFreelanceClient,
    createFreelanceProposal,
    updateBusinessIdentity,
    ensurePartyForEntity,
    reserveRewardRedemption,
    commitRewardRedemption,
    emitBusinessRewardEvent,
    reverseRewardEventsForSource,
    openDesktopUpgradeModal,
  } = useAtriumActions();

  const category = normalizeBusinessCategory(currentBusiness.category) as BusinessCategory;
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en),
    [isAr, isFr]
  );

  const isScopedInboxOnly = useMemo(
    () =>
      isWebsiteScopedToInboxOnly(category, {
        currentUser,
        accountId: account?.id || null,
        businessId: currentBusiness.id,
        branchId: mainBranch?.id || null,
        activeMembershipRole,
        activeEducationRole,
        activePmRole,
        businessConfig,
      }),
    [
      category,
      currentUser,
      account?.id,
      currentBusiness.id,
      mainBranch?.id,
      activeMembershipRole,
      activeEducationRole,
      activePmRole,
      businessConfig,
    ]
  );

  // Core state
  const [activeTab, setActiveTab] = useState<WebsiteTabId>(isScopedInboxOnly ? 'inbox' : 'overview');
  const [inboxOfferingFilter, setInboxOfferingFilter] = useState<string>('all');
  const inboxOfferingTransition = useTabTransition(inboxOfferingFilter, { kind: 'segmented' });
  const displayInboxOffering = inboxOfferingTransition.settledTab;
  const [site, setSite] = useState<BusinessSiteRecord | null>(null);
  const [submissions, setSubmissions] = useState<SiteSubmissionRecord[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  useEffect(() => {
    setInboxOfferingFilter('all');
  }, [category]);

  useEffect(() => {
    if (isScopedInboxOnly) {
      if (activeTab !== 'inbox') setActiveTab('inbox');
    } else if (websitePreferredTab) {
      setActiveTab(websitePreferredTab);
    }
    if (websitePreferredInboxType) {
      setInboxOfferingFilter(websitePreferredInboxType);
    }
    if (websitePreferredTab || websitePreferredInboxType) {
      clearWebsiteNavigationHintAction();
    }
  }, [isScopedInboxOnly, activeTab, websitePreferredTab, websitePreferredInboxType]);

  const effectiveTab: WebsiteTabId = isScopedInboxOnly ? 'inbox' : activeTab;

  useGuideEnsureTab('website', GUIDE_WEBSITE_TABS, (tab: WebsiteTabId) => {
    if (!isScopedInboxOnly) {
      setActiveTab(tab);
    }
  });
  const tabTransition = useTabTransition(effectiveTab, {
    kind: 'bead',
    resetKey: isScopedInboxOnly,
  });
  const displayTab = tabTransition.settledTab;

  // Inbox collection state (Membership Clients parity)
  const [inboxSearch, setInboxSearch] = useState('');
  const deferredInboxSearch = useDeferredValue(inboxSearch);
  const [statusFilter, setStatusFilter] = useState<WebsiteSubmissionStatus | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [inboxViewMode, setInboxViewMode] = useState<'list' | 'grid'>('list');
  const inboxViewTransition = useTabTransition(inboxViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayInboxViewMode = inboxViewTransition.settledTab;
  const [inboxSortBy, setInboxSortBy] = useState<string>('date');
  const [inboxSortDir, setInboxSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedSubmissionIds, setSelectedSubmissionIds] = useState<Set<string>>(() => new Set());
  const [expandedSubmissionIds, setExpandedSubmissionIds] = useState<Set<string>>(() => new Set());
  const [isInboxFilterModalOpen, setIsInboxFilterModalOpen] = useState(false);

  // Catalog collection state (Membership Clients parity)
  const [catalogSearch, setCatalogSearch] = useState('');
  const deferredCatalogSearch = useDeferredValue(catalogSearch);
  const [catalogVisFilter, setCatalogVisFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [catalogSourceFilter, setCatalogSourceFilter] = useState<string>('all');
  const [catalogStockFilter, setCatalogStockFilter] = useState<string>('all');
  const [catalogPriceFilter, setCatalogPriceFilter] = useState<'all' | 'priced' | 'on_request'>('all');
  const [catalogViewMode, setCatalogViewMode] = useState<'list' | 'grid'>('list');
  const catalogViewTransition = useTabTransition(catalogViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayCatalogViewMode = catalogViewTransition.settledTab;
  const [catalogSortBy, setCatalogSortBy] = useState<string>('title');
  const [catalogSortDir, setCatalogSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<Set<string>>(() => new Set());
  const [expandedCatalogIds, setExpandedCatalogIds] = useState<Set<string>>(() => new Set());
  const [isCatalogFilterModalOpen, setIsCatalogFilterModalOpen] = useState(false);
  const [isResyncingCatalog, setIsResyncingCatalog] = useState(false);

  // Showcase uploads
  const [newShowcaseTitle, setNewShowcaseTitle] = useState('');
  const [newShowcasePriceDzd, setNewShowcasePriceDzd] = useState('');

  // Slide-over Inspector Drawers
  const [inspectedSubmissionId, setInspectedSubmissionId] = useState<string | null>(null);
  const [inspectedCatalogId, setInspectedCatalogId] = useState<string | null>(null);
  const [isPreviewDrawerOpen, setIsPreviewDrawerOpen] = useState(false);

  // Design tab organization
  const [designSubTab, setDesignSubTab] = useState<'brand' | 'theme' | 'modules' | 'content'>('brand');
  const [contentJumpTarget, setContentJumpTarget] = useState<{
    sectionKind: SiteSectionKind;
    moduleId?: string;
    seq: number;
  } | null>(null);
  const [copyLang, setCopyLang] = useState<WebsiteLanguage>('fr');
  const brandAccordion = useSettingsExpandGroup({ allowMultiple: true });
  const wsStrings = useMemo(
    () => getWebsiteStrings(isAr ? 'ar' : language === 'en' ? 'en' : 'fr'),
    [isAr, language]
  );

  const handleJumpToSectionEditor = useCallback(
    (sectionKind?: SiteSectionKind, moduleId?: string) => {
      if (!sectionKind || sectionKind === 'listings' || sectionKind === 'gallery') {
        setActiveTab('catalog');
        return;
      }
      setActiveTab('design');
      setDesignSubTab('content');
      setContentJumpTarget((prev) => ({
        sectionKind,
        moduleId,
        seq: (prev?.seq || 0) + 1,
      }));
    },
    []
  );

  // Refs & Two-phase stage mount
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const showcaseInputRef = useRef<HTMLInputElement>(null);
  const inboxFilterBtnRef = useRef<HTMLButtonElement | null>(null);
  const catalogFilterBtnRef = useRef<HTMLButtonElement | null>(null);
  const inboxScrollRef = useRef<HTMLDivElement | null>(null);
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);
  const drawerOpenerRef = useRef<HTMLElement | null>(null);
  const lastInboxSelectedIdxRef = useRef<number>(-1);
  const lastCatalogSelectedIdxRef = useRef<number>(-1);

  const [mountStage, setMountStage] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMountStage(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || isInitialLoading || networkMode === 'force_skeleton',
    hasCachedData: Boolean(site),
  });

  const erpBundle = useMemo(
    () => ({
      products,
      plans,
      services,
      staff: staffList,
      pmCollateralCatalog,
      rentableUnits: rentableUnits.map((u) => ({
        id: u.id,
        businessId: u.businessId || currentBusiness.id,
        name: u.name,
        dailyRateDzd: u.dailyRate,
        isActive: u.status !== 'Maintenance',
      })),
      eduCourses: eduCourses.map((c) => ({
        id: c.id,
        businessId: c.businessId || currentBusiness.id,
        title: c.title,
        feeDzd: c.defaultPrice,
        isActive: true,
      })),
    }),
    [products, plans, services, staffList, pmCollateralCatalog, rentableUnits, eduCourses, currentBusiness.id]
  );

  const seenSubmissionIdsRef = useRef<Set<string>>(new Set());
  const loadWorkspace = useCallback(async () => {
    setIsInitialLoading(true);
    try {
      // Server-first hydration so returning on a fresh device or cleared browser loads the existing site
      await websiteService.fetchSiteFromServerForBusiness(currentBusiness.id);
      const loaded = websiteService.initializeOrLoadSiteFromBusiness({
        business: currentBusiness,
        branch: mainBranch,
        config: businessConfig,
        source: erpBundle,
      });
      setSite(loaded);
      const subs = await websiteService.fetchSubmissions(loaded.id);
      seenSubmissionIdsRef.current = new Set(subs.map((x) => x.id));
      setSubmissions(subs);
      // Support deep-link opening of a specific submission from NotificationDropdown (any screen)
      const pendingDeepSubId = websiteService.consumePendingSubmissionDeepLink();
      const urlDeepSubId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('submission')
          : null;
      const deepSubId = pendingDeepSubId || urlDeepSubId;
      if (deepSubId && subs.some((x) => x.id === deepSubId)) {
        setActiveTab('inbox');
        setInspectedSubmissionId(deepSubId);
      }
    } finally {
      setIsInitialLoading(false);
    }
  }, [currentBusiness, mainBranch, businessConfig, erpBundle]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Keep Inbox synchronized with the global Realtime submission listener mounted in App.tsx
  // (no duplicate WebSocket listener or double notifications).
  useEffect(() => {
    if (!site) return;
    return websiteService.onSubmissionsChange(() => {
      const latest = websiteService.getSiteForBusiness(currentBusiness.id);
      if (!latest) return;
      void websiteService.fetchSubmissions(latest.id).then((subs) => {
        seenSubmissionIdsRef.current = new Set(subs.map((x) => x.id));
        setSubmissions(subs);
      });
    });
  }, [site?.id, currentBusiness.id]);

  // Also consume deep-link hint if the user is already on the Website screen and clicks a notification
  useEffect(() => {
    const pendingId = websiteService.consumePendingSubmissionDeepLink();
    if (pendingId && submissions.some((x) => x.id === pendingId)) {
      setActiveTab('inbox');
      setInspectedSubmissionId(pendingId);
    }
  }, [submissions]);

  // Surface background server sync failures instead of silently swallowing them.
  const lastSyncWarnAtRef = useRef<number>(0);
  useEffect(() => {
    return websiteService.onSyncError((res) => {
      const now = Date.now();
      if (now - lastSyncWarnAtRef.current < 15000) return;
      lastSyncWarnAtRef.current = now;
      showToast({
        type: 'warning',
        title: L(
          'Public Site Sync Pending',
          'Synchronisation du site en attente',
          'تزامن الموقع العام معلق'
        ),
        message:
          res.error ||
          L(
            'Changes saved locally; check connection or session.',
            'Modifications enregistrées localement ; vérifiez votre session.',
            'تم الحفظ محلياً؛ تحقق من الاتصال أو الجلسة.'
          ),
      });
    });
  }, [L]);

  // Derive real blocked days for the current month from active ERP RentalBookings.
  const realRentalBlockedDays = useMemo(() => {
    if (category !== 'rental_booking' || !Array.isArray(rentalBookings) || rentalBookings.length === 0) {
      return [] as number[];
    }
    const now = new Date();
    const yr = now.getUTCFullYear();
    const mo = now.getUTCMonth();
    const daysInMonth = new Date(yr, mo + 1, 0).getUTCDate();
    const blocked = new Set<number>();
    for (const bk of rentalBookings) {
      const statusStr = String(bk.status || '').toLowerCase();
      if (statusStr === 'cancelled' || statusStr === 'rejected') continue;
      const start = new Date(bk.startDateTime);
      const end = new Date(bk.endDateTime);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
      for (let d = 1; d <= daysInMonth; d++) {
        const dayStart = Date.UTC(yr, mo, d, 0, 0, 0);
        const dayEnd = Date.UTC(yr, mo, d, 23, 59, 59);
        if (start.getTime() <= dayEnd && end.getTime() >= dayStart) {
          blocked.add(d);
        }
      }
    }
    return Array.from(blocked).sort((a, b) => a - b);
  }, [category, rentalBookings]);

  const previewSite = useMemo(() => {
    if (!site || category !== 'rental_booking' || realRentalBlockedDays.length === 0) {
      return site;
    }
    const existingCustom = (site.draftContent.customSectionsData || {}) as Record<string, unknown>;
    const existingBlocked = Array.isArray(existingCustom.blockedDays)
      ? (existingCustom.blockedDays as number[])
      : [];
    const mergedBlocked = Array.from(new Set([...existingBlocked, ...realRentalBlockedDays])).sort(
      (a, b) => a - b
    );
    return {
      ...site,
      draftContent: {
        ...site.draftContent,
        customSectionsData: {
          ...existingCustom,
          blockedDays: mergedBlocked,
        },
      },
    };
  }, [site, category, realRentalBlockedDays]);

  useEffect(() => {
    if (!site || !currentBusiness?.id || typeof fetch === 'undefined') return;
    let cancelled = false;
    (async () => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const sessionRes = await supabase?.auth.getSession();
        const token = sessionRes?.data?.session?.access_token;
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        if (cancelled) return;
        await authenticatedFetch(`/api/sites/${encodeURIComponent(site.id)}/vouchers/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ businessId: currentBusiness.id, vouchers: rewardVouchers }),
        });
      } catch {
        // Offline/local preview tolerance
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [site, currentBusiness?.id, rewardVouchers]);

  const publicSiteUrl = useMemo(() => {
    if (!site || typeof window === 'undefined') return '';
    return `${window.location.origin}/s/${site.slug}`;
  }, [site]);

  const publicTrackUrl = useMemo(() => {
    if (!site || typeof window === 'undefined') return '';
    return `${window.location.origin}/s/${site.slug}/track`;
  }, [site]);

  useEffect(() => {
    if (!qrCanvasRef.current || !publicSiteUrl) return;
    QRCode.toCanvas(qrCanvasRef.current, publicSiteUrl, { width: 148, margin: 1 }).catch(() => {
      // ignore qr render warnings in headless environments
    });
  }, [publicSiteUrl, activeTab]);

  // Actions
  const handlePublish = useCallback(() => {
    if (!site) return;
    const websiteEnt = evaluateDynamicTenantEntitlement(subscription, 'branch_website', 0, {
      category,
    });
    if (!websiteEnt.allowed) {
      openDesktopUpgradeModal('general');
      showToast({
        type: 'warning',
        title: L('Upgrade Required', 'Mise à niveau requise', 'الترقية مطلوبة'),
        message:
          websiteEnt.reason === 'PLAN_FEATURE_LOCKED'
            ? L(
                'Branch websites are available starting from the Essential plan.',
                'Les sites web de succursale sont disponibles à partir de l’offre Essential.',
                'مواقع الفروع متاحة ابتداءً من باقة Essential.'
              )
            : L(
                'Your subscription is currently read-only. Renew to publish website updates.',
                'Votre abonnement est en lecture seule. Renouvelez pour publier.',
                'اشتراكك حالياً للقراءة فقط. جدّد الباقة لنشر التحديثات.'
              ),
      });
      return;
    }
    if (category === 'rental_booking' && realRentalBlockedDays.length > 0 && previewSite) {
      websiteService.saveDraftAutosave(site.id, {
        draftContent: previewSite.draftContent,
      });
    }
    const published = websiteService.publishSiteVersion({
      siteId: site.id,
      businessName: currentBusiness.displayName || currentBusiness.name,
      staffId: currentUser.id,
    });
    if (published) {
      setSite(published);
      showToast({
        type: 'success',
        title: L('Website Published', 'Site publié en ligne', 'تم نشر الموقع بنجاح'),
        message: `/s/${published.slug} · v${published.publishedVersionNumber || 1}`,
      });
      void websiteService.syncSiteToServerNow(published).then((syncRes) => {
        if (!syncRes.ok) {
          showToast({
            type: 'warning',
            title: L('Public Server Sync Warning', 'Synchronisation serveur incomplète', 'تعذر تحديث الخادم العام'),
            message: syncRes.error || L('Saved locally; verify connection or session.', 'Enregistré localement ; vérifiez votre session.', 'تم الحفظ محلياً؛ تحقق من الاتصال.'),
          });
        }
      });
    }
  }, [
    site,
    subscription,
    openDesktopUpgradeModal,
    category,
    realRentalBlockedDays,
    previewSite,
    currentBusiness.displayName,
    currentBusiness.name,
    currentUser.id,
    L,
  ]);

  const handleToggleOnline = useCallback(() => {
    if (!site) return;
    const toggled = websiteService.toggleSiteOnlineStatus(site.id);
    if (toggled) {
      setSite(toggled);
      showToast({
        type: toggled.status === 'published' ? 'success' : 'warning',
        title:
          toggled.status === 'published'
            ? L('Website Online', 'Site activé', 'الموقع مفعل الآن')
            : L('Website Temporarily Disabled (503/noindex)', 'Site mis en pause (503/noindex)', 'تم إيقاف الموقع مؤقتاً'),
        message: `/s/${toggled.slug}`,
      });
      void websiteService.syncSiteToServerNow(toggled).then((syncRes) => {
        if (!syncRes.ok) {
          showToast({
            type: 'warning',
            title: L('Public Server Sync Warning', 'Synchronisation serveur incomplète', 'تعذر تحديث الخادم العام'),
            message: syncRes.error || L('Saved locally; verify connection or session.', 'Enregistré localement ; vérifiez votre session.', 'تم الحفظ محلياً؛ تحقق من الاتصال.'),
          });
        }
      });
    }
  }, [site, L]);

  const handleRollbackVersion = useCallback(
    (versionId: string) => {
      if (!site) return;
      const restored = websiteService.rollbackToVersion(site.id, versionId);
      if (restored) {
        setSite(restored);
        showToast({
          type: 'info',
          title: L('Rolled Back', 'Version restaurée', 'تمت الاستعادة'),
          message: `v${restored.publishedVersionNumber || 1}`,
        });
      }
    },
    [site, L]
  );

  const handleDraftPatch = useCallback(
    (patch: Parameters<typeof websiteService.saveDraftAutosave>[1]) => {
      if (!site) return;
      const updated = websiteService.saveDraftAutosave(site.id, patch);
      if (updated) setSite(updated);
    },
    [site]
  );

  const handleFillSectionSample = useCallback(
    (sectionKind: SiteSectionKind, moduleId: string) => {
      if (!site) return;
      const targetLang: WebsiteLanguage = isAr ? 'ar' : language === 'en' ? 'en' : 'fr';
      const { draftContent, filledCount } = populateSectionStarterData(
        site,
        sectionKind,
        moduleId,
        targetLang
      );
      if (filledCount === 0) return;
      handleDraftPatch({ draftContent });
      showToast({
        type: 'success',
        title: L('Section Pre-filled', 'Section pré-remplie', 'تم ملء القسم'),
        message: L(
          `${filledCount} starter items added. Publish to update live site.`,
          `${filledCount} éléments ajoutés. Publiez pour mettre à jour le site en ligne.`,
          `تمت إضافة ${filledCount} عناصر. انشر التحديث لتفعيله.`
        ),
      });
    },
    [site, isAr, language, handleDraftPatch, L]
  );

  const handleFillAllEmptySections = useCallback(() => {
    if (!site) return;
    const targetLang: WebsiteLanguage = isAr ? 'ar' : language === 'en' ? 'en' : 'fr';
    const { draftContent, filledSections } = populateAllEmptyCustomSections(site, targetLang);
    if (filledSections.length === 0) return;
    handleDraftPatch({ draftContent });
    showToast({
      type: 'success',
      title: L('Empty Sections Populated', 'Sections vides complétées', 'تم ملء الأقسام الفارغة'),
      message: L(
        `${filledSections.length} sections populated. Publish to sync with your live site.`,
        `${filledSections.length} sections complétées. Publiez pour synchroniser le site public.`,
        `تم ملء ${filledSections.length} أقسام. انشر للمزامنة مع الموقع العام.`
      ),
    });
  }, [site, isAr, language, handleDraftPatch, L]);

  const handleDownloadQrPng = useCallback(async () => {
    if (!site || !publicSiteUrl) return;
    try {
      const dataUrl = await QRCode.toDataURL(publicSiteUrl, { width: 512, margin: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${site.slug}-qr-standee.png`;
      a.click();
      showToast({
        type: 'success',
        title: L('QR Downloaded', 'QR Code téléchargé', 'تم تحميل رمز QR'),
        message: `${site.slug}-qr-standee.png`,
      });
    } catch {
      showToast({
        type: 'error',
        title: L('QR Export Failed', 'Échec export QR', 'تعذر تصدير QR'),
        message: publicSiteUrl,
      });
    }
  }, [site, publicSiteUrl, L]);

  const handleCopyLink = useCallback(
    (url: string) => {
      void navigator.clipboard?.writeText(url);
      showToast({
        type: 'success',
        title: L('Copied', 'Copié dans le presse-papiers', 'تم النسخ'),
        message: url,
      });
    },
    [L]
  );

  const handleLogoUpload = async (file: File) => {
    if (!site) return;
    const processed = await processImageForSiteUpload(file, { maxWidth: 640, maxHeight: 640 });
    if (processed.ok === false) {
      showToast({
        type: 'error',
        title: L('Upload Error', 'Erreur image', 'خطأ في الصورة'),
        message: processed.error,
      });
      return;
    }
    const oldLogoPath = site.draftContent.logoPath;
    const uploaded = await storageService.uploadScopedFile({
      bucket: 'site-assets',
      file: processed.result.file,
      accountId: currentBusiness.accountId,
      businessId: currentBusiness.id,
      branchId: mainBranch?.id,
      prefix: 'logo',
    });
    if (!uploaded.success) {
      showToast({
        type: 'error',
        title: L('Upload Error', 'Erreur téléversement', 'خطأ في رفع الملف'),
        message:
          uploaded.error ||
          L('Unable to save logo to storage.', 'Impossible d’enregistrer le logo.', 'تعذر حفظ الشعار.'),
      });
      return;
    }
    const finalUrl = uploaded.publicUrl || uploaded.localPreviewUrl || processed.result.dataUrl;
    if (!uploaded.publicUrl && !uploaded.localPreviewUrl && processed.result.dataUrl.length > 3 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: L('Large Inline Image', 'Image intégrée volumineuse', 'صورة مدمجة كبيرة'),
        message: L(
          'Logo stored inline (>3 MB). Consider uploading a smaller image for faster sync.',
          'Logo intégré (>3 Mo). Utilisez une image plus légère pour une synchro plus rapide.',
          'الشعار مدمج بحجم كبير (>3 ميغابايت). يُفضل استخدام صورة أصغر لمزامنة أسرع.'
        ),
      });
    }
    handleDraftPatch({
      draftContent: {
        logoUrl: finalUrl,
        logoPath: uploaded.storagePath,
      },
    });
    if (oldLogoPath && oldLogoPath !== uploaded.storagePath) {
      void storageService.deleteScopedFiles('site-assets', [oldLogoPath]);
    }
    updateBusinessIdentity({ logoUrl: finalUrl });
    showToast({
      type: 'success',
      title: L('Business Logo Updated', 'Logo mis à jour', 'تم تحديث الشعار'),
      message: `${processed.result.width}×${processed.result.height}`,
    });
  };

  const handleShowcaseUpload = async (file: File) => {
    if (!site) return;
    const processed = await processImageForSiteUpload(file, { maxWidth: 1400, maxHeight: 1400 });
    if (processed.ok === false) {
      showToast({
        type: 'error',
        title: L('Image Error', 'Erreur image', 'خطأ في الصورة'),
        message: processed.error,
      });
      return;
    }
    const uploaded = await storageService.uploadScopedFile({
      bucket: 'site-assets',
      file: processed.result.file,
      accountId: currentBusiness.accountId,
      businessId: currentBusiness.id,
      branchId: mainBranch?.id,
      prefix: 'showcase',
    });
    if (!uploaded.success) {
      showToast({
        type: 'error',
        title: L('Upload Error', 'Erreur téléversement', 'خطأ في رفع الملف'),
        message:
          uploaded.error ||
          L('Unable to save photo to storage.', 'Impossible d’enregistrer la photo.', 'تعذر حفظ الصورة.'),
      });
      return;
    }
    const photoUrl = uploaded.publicUrl || uploaded.localPreviewUrl || processed.result.dataUrl;
    if (!uploaded.publicUrl && !uploaded.localPreviewUrl && processed.result.dataUrl.length > 3 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: L('Large Inline Image', 'Image intégrée volumineuse', 'صورة مدمجة كبيرة'),
        message: L(
          'Photo stored inline (>3 MB). Consider uploading a smaller image for faster sync.',
          'Photo intégrée (>3 Mo). Utilisez une image plus légère pour une synchro plus rapide.',
          'الصورة مدمجة بحجم كبير (>3 ميغابايت). يُفضل استخدام صورة أصغر لمزامنة أسرع.'
        ),
      });
    }
    const label = newShowcaseTitle.trim() || file.name.replace(/\.[^.]+$/, '');
    const priceCentimes = newShowcasePriceDzd.trim()
      ? Math.round(Number(newShowcasePriceDzd) * 100)
      : null;

    const updated = websiteService.addShowcaseItem(site.id, {
      businessId: currentBusiness.id,
      titleFr: label,
      titleAr: label,
      photoUrl,
      priceCentimes,
      isVisible: true,
    });
    if (updated) {
      setSite(updated);
      setNewShowcaseTitle('');
      setNewShowcasePriceDzd('');
      showToast({
        type: 'success',
        title: L('Photo Showcase Added', 'Photo ajoutée au site', 'تمت إضافة الصورة للموقع'),
        message: label,
      });
    }
  };

  const handleAcceptSubmission = useCallback(
    async (sub: SiteSubmissionRecord) => {
      if (!site) return;
      const updated = await websiteService.transitionSubmissionStatus({
        siteId: site.id,
        submissionId: sub.id,
        nextStatus: 'confirmed',
        deductStockCallback: (stockLines) => {
          for (const line of stockLines) {
            adjustStock(
              line.productId,
              -line.quantity,
              'delta',
              `Website order ${sub.referenceCode}`,
              'Sale'
            );
          }
        },
      });
      if (updated) {
        setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        showToast({
          type: 'success',
          title: L('Submission Accepted', 'Demande acceptée', 'تم قبول الطلب'),
          message: updated.stockDeductedAt
            ? L('Confirmed & inventory updated.', 'Confirmée et stock mis à jour.', 'تم التأكيد وخصم المخزون.')
            : updated.referenceCode,
        });
      }
    },
    [site, adjustStock, L]
  );

  const handleRejectSubmission = useCallback(
    async (sub: SiteSubmissionRecord) => {
      if (!site) return;
      const rej = await websiteService.transitionSubmissionStatus({
        siteId: site.id,
        submissionId: sub.id,
        nextStatus: 'rejected',
      });
      if (rej) {
        reverseRewardEventsForSource(
          'website_submission',
          sub.id,
          `Website submission ${sub.referenceCode} rejected`
        );
        if (
          (sub.convertedLinkType === 'pos_order' || sub.convertedLinkType === 'invoice') &&
          sub.convertedLinkId
        ) {
          reverseRewardEventsForSource(
            'pos_sale',
            sub.convertedLinkId,
            `Website order ${sub.referenceCode} rejected`
          );
        }
        setSubmissions((prev) => prev.map((x) => (x.id === rej.id ? rej : x)));
        showToast({
          type: 'info',
          title: L('Submission Rejected', 'Demande refusée', 'تم رفض الطلب'),
          message: rej.referenceCode,
        });
      }
    },
    [site, reverseRewardEventsForSource, L]
  );

  const handleConvertSubmissionToErp = useCallback(
    async (sub: SiteSubmissionRecord) => {
      if (!site) return;
      if (sub.status === 'converted' || sub.status === 'rejected' || sub.status === 'cancelled') {
        showToast({
          type: 'info',
          title: L('Already Processed', 'Déjà traité', 'تمت المعالجة مسبقاً'),
          message: sub.referenceCode,
        });
        return;
      }
      const conv = websiteService.buildErpConversionTarget({ category, submission: sub });
      let createdRef = conv.erpRecordId;
      const subPayload = (sub.payload || {}) as Record<string, unknown>;
      const subNotes = (
        sub.notes ||
        (typeof subPayload.notes === 'string' ? subPayload.notes : '')
      ).trim();
      const selectedCatalogId =
        typeof subPayload.selectedCatalogItemId === 'string'
          ? subPayload.selectedCatalogItemId
          : '';
      const selectedCatalogTitle =
        typeof subPayload.selectedCatalogTitle === 'string'
          ? subPayload.selectedCatalogTitle.trim()
          : '';
      const voucherId = typeof subPayload.voucherId === 'string' ? subPayload.voucherId : undefined;
      const voucherDiscountCentimes = Math.max(0, Number(subPayload.voucherDiscountCentimes || 0));

      let partyIdForOrder: string | undefined;
      let reservedRedemptionId: string | undefined;
      if (sub.kind === 'order' || voucherId) {
        const ensured = ensurePartyForEntity({
          businessId: currentBusiness.id,
          branchId: mainBranch?.id,
          sourceVertical: category,
          entityType: 'lead',
          entityId: sub.id,
          displayName: sub.customerName,
          phone: sub.customerPhone,
          email: sub.customerEmail,
        });
        partyIdForOrder = ensured.party.id;
        if (voucherId) {
          const res = reserveRewardRedemption({
            partyId: ensured.party.id,
            sourceDocType: 'website_submission',
            sourceDocId: sub.id,
            voucherId,
            idempotencyKey: `web_voucher_${sub.id}`,
          });
          if (res.ok) {
            reservedRedemptionId = res.redemption.id;
          }
        }
      }

      let saleDeductedStockHere = false;
      const hasRetailProductLines = sub.items.some(
        (it) => it.sourceTable === 'products' && Boolean(it.sourceId)
      );
      const hasPlanLines = sub.items.some((it) => it.sourceTable === 'gym_plans');
      const hasCourseLines = sub.items.some((it) => it.sourceTable === 'edu_courses');
      const supportsRetailSale =
        category === 'pos_inventory' ||
        category === 'membership_session' ||
        category === 'education_cohort';

      if (supportsRetailSale && hasRetailProductLines) {
        const saleItems = sub.items
          .filter((it) => it.sourceTable === 'products')
          .map((it) => {
            const prod = products.find((p) => p.id === it.sourceId);
            return prod ? { product: prod, quantity: Math.max(1, it.quantity) } : null;
          })
          .filter((x): x is { product: (typeof products)[number]; quantity: number } => Boolean(x));
        if (saleItems.length === 0) {
          showToast({
            type: 'warning',
            title: L('Product Not Found', 'Produit introuvable', 'المنتج غير موجود'),
            message: L('Link or restore the product in Inventory before converting.', 'Vérifiez le produit dans le stock avant conversion.', 'يرجى التحقق من المنتج في المخزون قبل التحويل.'),
          });
          return;
        }
        // Prevent double stock deduction in BOTH orders:
        // If Accept already deducted stock (`stockDeductedAt`), pass skipStockDecrement: true.
        const sale = processSale(saleItems, 'Cash', undefined, `source=website · ${sub.referenceCode}`, {
          orderChannel: 'delivery',
          deliveryFee: centimesToDzd(sub.deliveryFeeCentimes),
          discountAmount: centimesToDzd(voucherDiscountCentimes),
          customerName: sub.customerName,
          customerPhone: sub.customerPhone,
          partyId: partyIdForOrder,
          rewardRedemptionId: reservedRedemptionId,
          skipStockDecrement: Boolean(sub.stockDeductedAt),
        });
        createdRef = sale.id;
        saleDeductedStockHere = true;
        reservedRedemptionId = undefined; // committed inside processSale

        // Mixed cart support: also create membership lead / education admission when cart combines retail + plan/course
        if (category === 'membership_session' && hasPlanLines) {
          const matchedPlan = plans.find((p) => sub.items.some((it) => it.sourceId === p.id));
          addLead({
            fullName: sub.customerName,
            email: sub.customerEmail || '',
            phoneNumber: sub.customerPhone,
            source: 'website',
            siteSubmissionId: sub.id,
            status: 'Pending',
            preferredPlanId: matchedPlan?.id,
            preferredPlanName: matchedPlan?.name || undefined,
            notes: subNotes || `Mixed cart · Ref ${sub.referenceCode}`,
          });
        } else if (category === 'education_cohort' && hasCourseLines) {
          const matchedCourse = eduCourses.find((c) => sub.items.some((it) => it.sourceId === c.id));
          addEduAdmissionLead({
            studentName: sub.customerName,
            phone: sub.customerPhone,
            email: sub.customerEmail || undefined,
            desiredCourseId: matchedCourse?.id || 'general',
            desiredCourseTitle: matchedCourse?.title || L('Training Program', 'Formation', 'تكوين'),
            stage: 'Inquiry',
            source: 'website',
            notes: subNotes || `Mixed cart · Ref ${sub.referenceCode}`,
          });
        }
      } else if (category === 'medical_clinic') {
        const targetBranchId = mainBranch?.id || currentBusiness.id;
        const tenantAccountId = currentBusiness.accountId || account?.id || '';
        const rawPrefDate =
          typeof subPayload.preferredDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(subPayload.preferredDate)
            ? subPayload.preferredDate.slice(0, 10)
            : typeof subPayload.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(subPayload.date)
            ? subPayload.date.slice(0, 10)
            : new Date().toISOString().slice(0, 10);
        const rawTimeStr =
          typeof subPayload.preferredTime === 'string' && /^\d{1,2}:\d{2}/.test(subPayload.preferredTime)
            ? subPayload.preferredTime
            : typeof subPayload.time === 'string' && /^\d{1,2}:\d{2}/.test(subPayload.time)
            ? subPayload.time
            : '10:00';
        const [hh, mm] = rawTimeStr.slice(0, 5).split(':');
        const preferredStartTime = `${String(Number(hh || 10)).padStart(2, '0')}:${String(Number(mm || 0)).padStart(2, '0')}`;

        const subPhoneDigits = (sub.customerPhone || '').replace(/\D/g, '');
        const subNameLower = (sub.customerName || '').trim().toLowerCase();
        const currentPatients = getUnifiedSliceSnapshot<MedicalPatient[]>(
          targetBranchId,
          'patients',
          [],
          'atrium_medical_patients_v2'
        );
        const currentPractitioners = getUnifiedSliceSnapshot<MedicalPractitioner[]>(
          targetBranchId,
          'medical_practitioners',
          [],
          'atrium_medical_practitioners_v2'
        );

        let resolvedPatient = currentPatients.find((p) => {
          const pDigits = (p.phone || '').replace(/\D/g, '');
          if (subPhoneDigits.length >= 6 && pDigits && (pDigits === subPhoneDigits || pDigits.endsWith(subPhoneDigits.slice(-8)))) {
            return true;
          }
          return Boolean(subNameLower && p.fullName.trim().toLowerCase() === subNameLower);
        });

        if (!resolvedPatient) {
          const patientId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `pat_web_${Date.now()}`;
          resolvedPatient = {
            id: patientId,
            accountId: tenantAccountId,
            businessId: currentBusiness.id,
            branchId: targetBranchId,
            staffId: currentUser.id,
            fullName: sub.customerName.trim() || L('Website Patient', 'Patient Site Web', 'مريض الموقع'),
            phone: sub.customerPhone || '',
            notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
            createdAt: new Date().toISOString(),
          } as MedicalPatient;
          const createdPat = resolvedPatient;
          setUnifiedSliceValue<MedicalPatient[]>(
            targetBranchId,
            'patients',
            (prev) => (prev.some((x) => x.id === createdPat.id) ? prev : [createdPat, ...prev]),
            [],
            'atrium_medical_patients_v2'
          );
          void medicalService.upsertPatient(createdPat);
        }

        const preferredDocId =
          typeof subPayload.practitionerId === 'string'
            ? subPayload.practitionerId
            : typeof subPayload.staffId === 'string'
            ? subPayload.staffId
            : undefined;
        const chosenDoc =
          currentPractitioners.find((d) => d.id === preferredDocId) ||
          currentPractitioners[0];

        const medApptId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `mapt_web_${Date.now()}`;
        const medAppt: MedicalAppointmentSlot = {
          id: medApptId,
          doctorId: chosenDoc?.id || currentUser.id,
          doctorName: chosenDoc?.fullName || currentUser.fullName,
          patientId: resolvedPatient.id,
          patientName: resolvedPatient.fullName,
          patientPhone: resolvedPatient.phone || sub.customerPhone,
          date: rawPrefDate,
          startTime: preferredStartTime,
          durationMinutes: 30,
          reason:
            sub.items[0]?.title ||
            selectedCatalogTitle ||
            subNotes ||
            L('Website Consultation', 'Consultation Site Web', 'استشارة طبية (الموقع)'),
          status: 'Booked',
          urgency: 'Normal',
          notes: `source=website · ${sub.referenceCode}`,
        };

        setUnifiedSliceValue<MedicalAppointmentSlot[]>(
          targetBranchId,
          'medical_appointments',
          (prev) => [medAppt, ...prev],
          [],
          'atrium_medical_appointments_v2'
        );
        void medicalService.upsertAppointment(medAppt, {
          accountId: tenantAccountId,
          businessId: currentBusiness.id,
          branchId: targetBranchId,
          staffId: currentUser.id,
        });

        ensurePartyForEntity({
          businessId: currentBusiness.id,
          branchId: targetBranchId,
          sourceVertical: 'medical_clinic',
          entityType: 'patient',
          entityId: resolvedPatient.id,
          displayName: resolvedPatient.fullName,
          phone: resolvedPatient.phone,
          email: sub.customerEmail,
        });
        createdRef = medAppt.id;
      } else if (
        category === 'appointment_service' &&
        (services[0] || sub.items.length > 0)
      ) {
        const matchedCatalogItem = site.catalogItems.find(
          (ci) => ci.id === selectedCatalogId
        );
        const matchedService =
          services.find((s) => sub.items.some((it) => it.sourceId === s.id)) ||
          (matchedCatalogItem
            ? services.find((s) => s.id === matchedCatalogItem.sourceId)
            : undefined) ||
          services.find(
            (s) =>
              sub.items.some(
                (it) => it.title.trim().toLowerCase() === s.name.trim().toLowerCase()
              ) ||
              (selectedCatalogTitle &&
                s.name.trim().toLowerCase() === selectedCatalogTitle.toLowerCase())
          );

        const durationMinutes = Math.max(5, Number(matchedService?.durationMinutes || 45));
        const servicePrice =
          matchedService?.price !== undefined
            ? Number(matchedService.price)
            : centimesToDzd(sub.computedTotalCentimes || 0);

        const rawPrefDate =
          typeof subPayload.preferredDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(subPayload.preferredDate)
            ? subPayload.preferredDate.slice(0, 10)
            : typeof subPayload.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(subPayload.date)
            ? subPayload.date.slice(0, 10)
            : new Date().toISOString().slice(0, 10);

        const rawTimeStr =
          typeof subPayload.preferredTime === 'string' && /^\d{1,2}:\d{2}/.test(subPayload.preferredTime)
            ? subPayload.preferredTime
            : typeof subPayload.time === 'string' && /^\d{1,2}:\d{2}/.test(subPayload.time)
            ? subPayload.time
            : '10:00';
        const [hh, mm] = rawTimeStr.slice(0, 5).split(':');
        const preferredStartTime = `${String(Number(hh || 10)).padStart(2, '0')}:${String(Number(mm || 0)).padStart(2, '0')}`;

        // 1. Resolve or create a real client record in salon_clients (never synthetic web_client_*)
        const subPhoneDigits = (sub.customerPhone || '').replace(/\D/g, '');
        const subEmailLower = (sub.customerEmail || '').trim().toLowerCase();
        const subNameLower = (sub.customerName || '').trim().toLowerCase();
        const existingClient = members.find((m) => {
          const mDigits = (m.phoneNumber || '').replace(/\D/g, '');
          if (subPhoneDigits.length >= 6 && mDigits && (mDigits === subPhoneDigits || mDigits.endsWith(subPhoneDigits.slice(-8)))) {
            return true;
          }
          if (subEmailLower && m.email && m.email.trim().toLowerCase() === subEmailLower) {
            return true;
          }
          return Boolean(subNameLower && m.fullName.trim().toLowerCase() === subNameLower);
        });

        const resolvedClient =
          existingClient ||
          addMember({
            fullName: sub.customerName.trim() || L('Website Client', 'Client Site Web', 'عميل الموقع'),
            email: sub.customerEmail || '',
            phoneNumber: sub.customerPhone || '',
            status: 'Active',
            startDate: rawPrefDate,
            expirationDate: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
            remainingSessions: 0,
            source: 'Website',
            clientType: 'regular',
            notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
          } as Parameters<typeof addMember>[0]);

        // 2. Pick a real active stylist & conflict-free slot respecting stylistSchedules + existing appointments
        const preferredStaffId =
          typeof subPayload.staffId === 'string'
            ? subPayload.staffId
            : typeof subPayload.practitionerId === 'string'
            ? subPayload.practitionerId
            : undefined;
        const activeStylists = staffList.filter((s) => s.isActive);
        const orderedStylists =
          activeStylists.length > 0
            ? [
                ...activeStylists.filter((s) => s.id === preferredStaffId),
                ...activeStylists.filter((s) => s.id !== preferredStaffId),
              ]
            : [{ id: currentUser.id, fullName: currentUser.fullName }];

        const slotInterval = Math.max(15, Number(businessConfig?.categorySettings?.slotIntervalMinutes ?? 30));
        const closingTime = businessConfig?.categorySettings?.salonClosingTime || '20:00';
        const closingMins = Math.max(10 * 60, timeStringToMinutes(closingTime));
        const candidateTimes: string[] = [preferredStartTime];
        for (let m = 9 * 60; m <= closingMins - durationMinutes; m += slotInterval) {
          const slot = minutesToTimeString(m);
          if (!candidateTimes.includes(slot)) candidateTimes.push(slot);
        }

        const nextDayObj = new Date(`${rawPrefDate}T00:00:00Z`);
        nextDayObj.setUTCDate(nextDayObj.getUTCDate() + 1);
        const nextDate = nextDayObj.toISOString().slice(0, 10);
        const candidateDates = [rawPrefDate, nextDate];

        let chosenStylist = orderedStylists[0];
        let chosenDate = rawPrefDate;
        let chosenStartTime = preferredStartTime;
        let foundCleanSlot = false;

        outerSearch: for (const d of candidateDates) {
          for (const tSlot of candidateTimes) {
            for (const st of orderedStylists) {
              const sched = stylistSchedules.find((sc) => sc.staffId === st.id) || null;
              const avail = evaluateStylistAvailability({
                schedule: sched,
                appointments,
                staffId: st.id,
                date: d,
                startTime: tSlot,
                durationMinutes,
                defaultClosingTime: closingTime,
              });
              if (avail.available) {
                chosenStylist = st;
                chosenDate = d;
                chosenStartTime = tSlot;
                foundCleanSlot = true;
                break outerSearch;
              }
            }
          }
        }

        if (!foundCleanSlot) {
          outerOverlapFallback: for (const d of candidateDates) {
            for (const tSlot of candidateTimes) {
              for (const st of orderedStylists) {
                const sched = stylistSchedules.find((sc) => sc.staffId === st.id) || null;
                const avail = evaluateStylistAvailability({
                  schedule: sched,
                  appointments,
                  staffId: st.id,
                  date: d,
                  startTime: tSlot,
                  durationMinutes,
                  defaultClosingTime: closingTime,
                });
                if (!avail.issues.includes('APPOINTMENT_OVERLAP')) {
                  chosenStylist = st;
                  chosenDate = d;
                  chosenStartTime = tSlot;
                  break outerOverlapFallback;
                }
              }
            }
          }
        }

        const computedEnd = computeAppointmentEndTime(chosenStartTime, durationMinutes);
        const createdApt = createAppointment(
          {
            clientId: resolvedClient.id,
            clientName: resolvedClient.fullName,
            clientPhone: resolvedClient.phoneNumber || sub.customerPhone,
            staffId: chosenStylist.id,
            staffName: chosenStylist.fullName,
            serviceId: matchedService?.id || sub.items[0]?.sourceId || 'srv_custom',
            serviceName:
              matchedService?.name ||
              sub.items[0]?.title ||
              L('Salon Service', 'Prestation Salon', 'خدمة صالون'),
            date: chosenDate,
            startTime: chosenStartTime,
            endTime: computedEnd.endTime,
            durationMinutes,
            price: servicePrice,
            status: 'Booked',
            notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
            bookingChannel: 'online',
            source: 'website',
            siteSubmissionId: sub.id,
          },
          { allowOverlap: !foundCleanSlot }
        );
        createdRef = createdApt.id;
      } else if (category === 'education_cohort') {
        const matchedCourseItem = site.catalogItems.find((ci) => ci.id === selectedCatalogId);
        const matchedCourse =
          eduCourses.find((c) => sub.items.some((it) => it.sourceId === c.id)) ||
          (matchedCourseItem
            ? eduCourses.find((c) => c.id === matchedCourseItem.sourceId)
            : undefined) ||
          (selectedCatalogTitle
            ? eduCourses.find(
                (c) => c.title.trim().toLowerCase() === selectedCatalogTitle.toLowerCase()
              )
            : undefined);
        const eduLead = addEduAdmissionLead({
          studentName: sub.customerName,
          phone: sub.customerPhone,
          email: sub.customerEmail || undefined,
          desiredCourseId: matchedCourse?.id || 'general',
          desiredCourseTitle:
            matchedCourse?.title ||
            sub.items[0]?.title ||
            selectedCatalogTitle ||
            L('Training Program', 'Formation', 'تكوين'),
          stage: 'Inquiry',
          source: 'website',
          notes: subNotes || `${sub.kind} · Ref ${sub.referenceCode}`,
        });
        createdRef = eduLead.id;
      } else if (
        category === 'project_milestone' &&
        (subPayload.signupType === 'talent' || sub.kind === 'callback')
      ) {
        const wilayaCodeVal = sub.wilayaCode ? String(sub.wilayaCode).padStart(2, '0') : '';
        const newTalent = addPmTalent({
          tenantId: currentBusiness.accountId || account?.id || '',
          facilityId: mainBranch?.id || currentBusiness.id,
          fullName: sub.customerName,
          phone: sub.customerPhone,
          email: sub.customerEmail || undefined,
          wilayaCode: wilayaCodeVal,
          wilayaName: wilayaCodeVal,
          commune: sub.commune || '',
          hasDriverLicense: false,
          isVehicleOwner: false,
          desiredRoles: [],
          languages: [],
          ccpNumber: '',
          ccpKey: '',
          initialHrScore: 0,
          averageMissionRating: 0,
          completedMissionsCount: 0,
          absencesCount: 0,
          isHrVerified: false,
          status: 'in_review',
          hrNotes: `Site Web · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
        } as unknown as Parameters<typeof addPmTalent>[0]);
        createdRef = newTalent.id;
      } else if (category === 'membership_session') {
        const matchedPlanItem = site.catalogItems.find((ci) => ci.id === selectedCatalogId);
        const matchedPlan =
          plans.find((p) => sub.items.some((it) => it.sourceId === p.id)) ||
          (matchedPlanItem
            ? plans.find((p) => p.id === matchedPlanItem.sourceId)
            : undefined) ||
          (selectedCatalogTitle
            ? plans.find(
                (p) => p.name.trim().toLowerCase() === selectedCatalogTitle.toLowerCase()
              )
            : undefined);
        const lead = addLead({
          fullName: sub.customerName,
          email: sub.customerEmail || '',
          phoneNumber: sub.customerPhone,
          source: 'website',
          siteSubmissionId: sub.id,
          status: 'Pending',
          preferredPlanId: matchedPlan?.id,
          preferredPlanName: matchedPlan?.name || selectedCatalogTitle || undefined,
          notes: subNotes || `${sub.kind} · Ref ${sub.referenceCode}`,
        });
        createdRef = lead.id;
      } else if (category === 'rental_booking') {
        const subPhoneDigits = (sub.customerPhone || '').replace(/\D/g, '');
        const subNameLower = (sub.customerName || '').trim().toLowerCase();
        const existingRenter = rentalRenters.find((r) => {
          const rDigits = (r.phone || '').replace(/\D/g, '');
          if (subPhoneDigits.length >= 6 && rDigits && (rDigits === subPhoneDigits || rDigits.endsWith(subPhoneDigits.slice(-8)))) {
            return true;
          }
          return Boolean(subNameLower && r.fullName.trim().toLowerCase() === subNameLower);
        });
        const ensuredParty = ensurePartyForEntity({
          businessId: currentBusiness.id,
          branchId: mainBranch?.id,
          sourceVertical: 'rental_booking',
          entityType: 'renter',
          entityId: existingRenter?.id || sub.id,
          displayName: sub.customerName,
          phone: sub.customerPhone,
          email: sub.customerEmail,
        });
        const resolvedRenter =
          existingRenter ||
          createRentalRenter({
            fullName: sub.customerName.trim() || L('Website Renter', 'Locataire Site Web', 'مستأجر الموقع'),
            email: sub.customerEmail || '',
            phone: sub.customerPhone || '',
            crmPartyId: ensuredParty.party.id,
            currency: businessConfig?.currency || 'DZD',
            notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
          });
        const extraMap =
          subPayload.extra && typeof subPayload.extra === 'object'
            ? (subPayload.extra as Record<string, string>)
            : {};
        const rawFrom =
          typeof extraMap.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}/.test(extraMap.dateFrom)
            ? extraMap.dateFrom.slice(0, 10)
            : typeof subPayload.preferredDate === 'string' &&
                /^\d{4}-\d{2}-\d{2}/.test(subPayload.preferredDate)
              ? subPayload.preferredDate.slice(0, 10)
              : '';
        const rawTo =
          typeof extraMap.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}/.test(extraMap.dateTo)
            ? extraMap.dateTo.slice(0, 10)
            : rawFrom;
        const matchedUnitItem = site.catalogItems.find((ci) => ci.id === selectedCatalogId);
        const matchedUnit =
          rentableUnits.find((u) => sub.items.some((it) => it.sourceId === u.id)) ||
          (matchedUnitItem
            ? rentableUnits.find((u) => u.id === matchedUnitItem.sourceId)
            : undefined) ||
          (selectedCatalogTitle
            ? rentableUnits.find(
                (u) => u.name.trim().toLowerCase() === selectedCatalogTitle.toLowerCase()
              )
            : undefined);
        let createdBookingId: string | null = null;
        if (matchedUnit && rawFrom) {
          const startIso = `${rawFrom}T09:00:00.000Z`;
          const endIso = `${rawTo || rawFrom}T18:00:00.000Z`;
          const durHours = Math.max(
            1,
            Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 3_600_000)
          );
          const amt = centimesToDzd(sub.computedTotalCentimes || 0);
          const createdBooking = createRentalBooking({
            renterId: resolvedRenter.id,
            renterName: resolvedRenter.fullName,
            renterPhone: resolvedRenter.phone || sub.customerPhone,
            renterEmail: sub.customerEmail || undefined,
            renterCompany: extraMap.company || undefined,
            unitId: matchedUnit.id,
            unitName: matchedUnit.name,
            unitType: matchedUnit.type,
            purpose: selectedCatalogTitle || subNotes || `Website Booking ${sub.referenceCode}`,
            startDateTime: startIso,
            endDateTime: endIso,
            durationHours: durHours,
            attendeeCount: 1,
            status: 'Tentative',
            baseAmount: amt,
            addonsAmount: 0,
            totalAmount: amt,
            currency: businessConfig?.currency || 'DZD',
            depositAmount: 0,
            depositStatus: 'Pending',
            paidAmount: 0,
            balanceDue: amt,
            addons: [],
            contractSigned: false,
            notes: `source=website · ${sub.referenceCode}${subNotes ? ` — ${subNotes}` : ''}`,
          });
          if (createdBooking) createdBookingId = createdBooking.id;
        }
        tasksService.createTask({
          accountId: currentBusiness.accountId || account?.id || '',
          businessId: currentBusiness.id,
          branchId: mainBranch?.id || currentBusiness.id,
          category: 'rental_booking',
          title: `${L('Website rental inquiry', 'Demande location Site Web', 'طلب تأجير من الموقع')}: ${resolvedRenter.fullName}`,
          description: `${sub.referenceCode} · ${sub.items.map((i) => i.title).join(', ') || selectedCatalogTitle || subNotes || ''}`,
          kind: 'follow_up',
          priority: sub.kind === 'order' ? 'high' : 'normal',
          linkType: 'rental_booking',
          linkId: createdBookingId || resolvedRenter.id,
          linkLabel: sub.referenceCode,
          dedupeKey: `web_sub_${sub.id}`,
          createdByStaffId: currentUser.id,
        });
        createdRef = createdBookingId || resolvedRenter.id;
      } else {
        const crmEntityTypeByCat: Partial<Record<BusinessCategory, 'pos_customer' | 'b2b_client' | 'pm_client' | 'freelance_client' | 'legal_client' | 're_client' | 'garage_client' | 'mfg_client' | 'contractor_client' | 'logistics_client' | 'agri_client'>> = {
          pos_inventory: 'pos_customer',
          trading_commercial: 'b2b_client',
          project_milestone: 'pm_client',
          freelance_solo: 'freelance_client',
          legal_accounting: 'legal_client',
          real_estate: 're_client',
          auto_garage: 'garage_client',
          manufacturing_production: 'mfg_client',
          construction_contractor: 'contractor_client',
          logistics_delivery: 'logistics_client',
          agriculture_farming: 'agri_client',
        };
        const ensuredParty = ensurePartyForEntity({
          businessId: currentBusiness.id,
          branchId: mainBranch?.id,
          sourceVertical: category,
          entityType: crmEntityTypeByCat[category] || 'lead',
          entityId: sub.id,
          displayName: sub.customerName,
          phone: sub.customerPhone,
          email: sub.customerEmail,
        });
        partyIdForOrder = partyIdForOrder || ensuredParty.party.id;
        const nativeRecordId = convertSubmissionToVerticalErpRecord({
          category,
          submission: sub,
          accountId: currentBusiness.accountId || account?.id || '',
          businessId: currentBusiness.id,
          branchId: mainBranch?.id || currentBusiness.id,
          staffId: currentUser.id,
          staffName: currentUser.fullName,
          currency: businessConfig?.currency || 'DZD',
          partyId: ensuredParty.party.id,
          subNotes,
          selectedCatalogTitle,
          addPmProject,
          createCommercialDoc,
          addFreelanceClient,
          createFreelanceProposal,
        });
        const createdTask = tasksService.createTask({
          accountId: currentBusiness.accountId || account?.id || '',
          businessId: currentBusiness.id,
          branchId: mainBranch?.id || currentBusiness.id,
          category,
          title: `${sub.customerName} — ${sub.referenceCode}`,
          description: subNotes || sub.items.map((i) => `${i.title} x${i.quantity}`).join(', ') || selectedCatalogTitle || sub.kind,
          kind: 'follow_up',
          priority: sub.kind === 'order' ? 'high' : 'normal',
          linkType: conv.linkType,
          linkId: nativeRecordId || ensuredParty.party.id,
          linkLabel: sub.referenceCode,
          dedupeKey: `web_sub_${sub.id}`,
          createdByStaffId: currentUser.id,
        });
        createdRef = nativeRecordId || createdTask.task.id;
      }

      if (reservedRedemptionId) {
        commitRewardRedemption(reservedRedemptionId);
      }
      if (sub.kind === 'order' && partyIdForOrder) {
        const totalCentimes = Math.max(0, sub.computedTotalCentimes || 0);
        emitBusinessRewardEvent({
          eventType: 'website_order_settled',
          sourceVertical: category,
          partyId: partyIdForOrder,
          amountCentimes: totalCentimes,
          excludedCentimes: rewardsPolicy.excludeCodPrincipal ? sub.deliveryFeeCentimes : 0,
          items: sub.items.map((it) => ({
            itemId: it.sourceId || it.catalogItemId || it.title,
            name: it.title,
            quantity: it.quantity,
            amountCentimes: it.lineTotalCentimes,
          })),
          sourceRecordType: 'website_submission',
          sourceRecordId: sub.id,
          idempotencyKey: `evt_web_order_${sub.id}`,
        });
      }

      const updated = await websiteService.transitionSubmissionStatus({
        siteId: site.id,
        submissionId: sub.id,
        nextStatus: 'converted',
        skipStockDeduct: saleDeductedStockHere || Boolean(sub.stockDeductedAt),
        deductStockCallback:
          !saleDeductedStockHere && !sub.stockDeductedAt
            ? (stockLines) => {
                for (const line of stockLines) {
                  adjustStock(
                    line.productId,
                    -line.quantity,
                    'delta',
                    `Converted website order ${sub.referenceCode}`,
                    'Sale'
                  );
                }
              }
            : undefined,
        convertedLinkType: conv.linkType,
        convertedLinkId: createdRef,
      });
      if (updated) {
        setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        showToast({
          type: 'success',
          title: L('Converted to ERP Record', 'Converti en dossier ERP', 'تم التحويل إلى سجل النظام'),
          message: `source=website · ${updated.referenceCode}`,
        });
      }
    },
    [
      site,
      category,
      products,
      plans,
      services,
      staffList,
      members,
      appointments,
      stylistSchedules,
      rentalRenters,
      eduCourses,
      businessConfig?.categorySettings?.slotIntervalMinutes,
      businessConfig?.categorySettings?.salonClosingTime,
      businessConfig?.currency,
      currentBusiness.accountId,
      currentBusiness.id,
      mainBranch?.id,
      account?.id,
      currentUser.id,
      currentUser.fullName,
      rewardsPolicy.excludeCodPrincipal,
      ensurePartyForEntity,
      reserveRewardRedemption,
      commitRewardRedemption,
      emitBusinessRewardEvent,
      processSale,
      createAppointment,
      addMember,
      addLead,
      createRentalRenter,
      createRentalBooking,
      rentableUnits,
      addEduAdmissionLead,
      addPmTalent,
      addPmProject,
      createCommercialDoc,
      addFreelanceClient,
      createFreelanceProposal,
      adjustStock,
      site?.catalogItems,
      L,
    ]
  );

  const handleResyncCatalog = useCallback(() => {
    if (!site) return;
    setIsResyncingCatalog(true);
    const resynced = websiteService.resyncLiveCatalogPricesAndStock(site.id, erpBundle);
    if (resynced) {
      setSite(resynced);
      showToast({
        type: 'success',
        title: L('ERP Catalog Synced', 'Catalogue synchronisé', 'تمت مزامنة الكتالوج'),
        message: `${resynced.catalogItems.length} ${L('items updated', 'éléments mis à jour', 'عنصر محدث')}`,
      });
    }
    setTimeout(() => setIsResyncingCatalog(false), 350);
  }, [site, erpBundle, L]);

  const handleToggleCatalogVisibility = useCallback(
    (item: SiteCatalogItem) => {
      if (!site) return;
      const updated = websiteService.toggleCatalogItemVisibility(site.id, item.id);
      if (updated) setSite(updated);
    },
    [site]
  );

  const handleToggleCatalogItemSync = useCallback(
    (item: SiteCatalogItem) => {
      if (!site) return;
      const updated = websiteService.toggleCatalogItemSync(site.id, item.id);
      if (updated) setSite(updated);
    },
    [site]
  );

  const handleUpdateCatalogItemOverrides = useCallback(
    (
      item: SiteCatalogItem,
      patch: {
        priceOnRequestManual?: boolean;
        customTitleFr?: string;
        customTitleAr?: string;
      }
    ) => {
      if (!site) return;
      const updated = websiteService.updateCatalogItemOverrides(site.id, item.id, patch);
      if (updated) {
        setSite(updated);
        showToast({
          type: 'success',
          title: L('Item Overrides Saved', 'Paramètres enregistrés', 'تم حفظ التعديلات'),
          message: patch.customTitleFr?.trim() || item.titleFr,
        });
      }
    },
    [site, L]
  );

  const handleUpdateSyncConfig = useCallback(
    (patch: { autoSyncCatalog?: boolean; syncLiveStock?: boolean }) => {
      if (!site) return;
      const updated = websiteService.updateSyncConfig(site.id, patch);
      if (updated) setSite(updated);
    },
    [site]
  );

  // Derived metrics & filtered lists
  const template = useMemo(
    () => getCategoryWebsiteTemplate(category, site?.tradeVariant),
    [category, site?.tradeVariant]
  );
  const inboxTotals = useMemo(
    () => websiteService.computeInboxSalesTotals(submissions),
    [submissions]
  );
  const visibleCatalogCount = useMemo(
    () => (site ? site.catalogItems.filter((c) => c.isVisible).length : 0),
    [site]
  );
  const hasUnpublishedChanges = Boolean(
    site &&
      (!site.publishedAt ||
        new Date(site.draftUpdatedAt).getTime() > new Date(site.publishedAt).getTime())
  );

  // ── Catalog Filtering & Columns ─────────────────────────────────────────
  const catalogSources = useMemo(() => {
    if (!site) return [];
    return Array.from(new Set(site.catalogItems.map((c) => c.sourceTable)));
  }, [site]);

  const filteredCatalog = useMemo(() => {
    if (!site) return [];
    const q = deferredCatalogSearch.trim().toLowerCase();
    const list = site.catalogItems.filter((c) => {
      if (catalogVisFilter === 'visible' && !c.isVisible) return false;
      if (catalogVisFilter === 'hidden' && c.isVisible) return false;
      if (catalogSourceFilter !== 'all' && c.sourceTable !== catalogSourceFilter) return false;
      if (catalogStockFilter === 'in_stock' && !c.available) return false;
      if (catalogStockFilter === 'out_of_stock' && c.available) return false;
      if (catalogPriceFilter === 'priced' && c.priceOnRequest) return false;
      if (catalogPriceFilter === 'on_request' && !c.priceOnRequest) return false;
      if (q) {
        const hay = `${c.titleFr} ${c.titleAr || ''} ${c.sourceTable} ${c.descFr || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const dir = catalogSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (catalogSortBy === 'price') return (a.priceCentimes - b.priceCentimes) * dir;
      if (catalogSortBy === 'status') return ((a.isVisible ? 1 : 0) - (b.isVisible ? 1 : 0)) * dir;
      if (catalogSortBy === 'source') return a.sourceTable.localeCompare(b.sourceTable) * dir;
      return a.titleFr.localeCompare(b.titleFr) * dir;
    });
  }, [
    site,
    deferredCatalogSearch,
    catalogVisFilter,
    catalogSourceFilter,
    catalogStockFilter,
    catalogPriceFilter,
    catalogSortBy,
    catalogSortDir,
  ]);

  const catalogById = useMemo(
    () => new Map(filteredCatalog.map((c) => [c.id, c])),
    [filteredCatalog]
  );

  const inspectedCatalogItem = useMemo(
    () => site?.catalogItems.find((c) => c.id === inspectedCatalogId) || null,
    [site, inspectedCatalogId]
  );

  const catalogColumns = useMemo<KineticColumnHeader[]>(
    () => [
      { key: 'title', label: L('Catalog Item', 'Article vitrine', 'العنصر'), sortable: true },
      { key: 'status', label: L('Visibility', 'Visibilité', 'الظهور'), sortable: true },
      { key: 'price', label: L('Price & Stock', 'Prix & Stock', 'السعر والمخزون'), sortable: true },
    ],
    [L]
  );

  const getCatalogRowData = useCallback(
    (item: SiteCatalogItem): KineticRowData => {
      const priceText = item.priceOnRequest
        ? L('On request', 'Sur devis', 'عند الطلب')
        : `${centimesToDzd(item.priceCentimes).toLocaleString()} DZD`;
      const isFrozen = item.syncEnabled === false;
      const stockSub =
        item.stockQty !== null && item.stockQty !== undefined
          ? `${L('Stock', 'Stock', 'المخزون')}: ${item.stockQty}`
          : L('Live service', 'Service actif', 'خدمة مفعلة');
      return {
        id: item.id,
        title: item.titleFr,
        subline: item.titleAr && item.titleAr !== item.titleFr ? item.titleAr : item.descFr || item.itemKind,
        avatarText: extractInitials(item.titleFr),
        avatarColor: computeInitialsColor(item.titleFr),
        categoryLabel: isFrozen ? `${item.sourceTable} · ${L('Frozen', 'Figé', 'مجمد')}` : item.sourceTable,
        statusLabel: item.isVisible
          ? isFrozen
            ? L('Frozen · Orderable', 'Figé · Commandable', 'مجمد · متاح للطلب')
            : L('Visible', 'Visible', 'ظاهر')
          : L('Hidden', 'Masqué', 'مخفي'),
        statusVariant: item.isVisible ? (isFrozen ? 'info' : 'active') : 'warning',
        metricPrimary: priceText,
        metricSecondary: stockSub,
        branchName: item.available ? L('In stock', 'Disponible', 'متوفر') : L('Paused', 'Épuisé', 'غير متوفر'),
        branchCode: item.itemKind.toUpperCase(),
        detailCol1: {
          heading: L('Storefront Label', 'Libellé vitrine', 'عنوان العرض'),
          primaryText: item.titleFr,
          secondaryText: item.titleAr || undefined,
        },
        detailCol2: {
          heading: L('Live ERP Sync', 'Synchronisation ERP', 'مزامنة النظام'),
          primaryText: priceText,
          secondaryText: isFrozen
            ? L('Paused (keeps last price & stock)', 'En pause (dernier prix/stock figés)', 'متوقف (يحتفظ بآخر سعر ومخزون)')
            : stockSub,
        },
        detailCol3: {
          heading: L('Catalog Control', 'Visibilité', 'التحكم'),
          primaryText: item.sourceTable,
          secondaryText: item.isVisible ? L('Published', 'Affiché', 'منشور') : L('Hidden', 'Masqué', 'مخفي'),
        },
      };
    },
    [L]
  );

  // ── Offering Switcher & Inbox Filtering ─────────────────────────────────
  const supportsInscriptionsMerge =
    category === 'membership_session' ||
    category === 'education_cohort' ||
    category === 'project_milestone';

  const inboxOfferingOptions = useMemo(() => {
    if (!site) return [];
    const svcCount = site.catalogItems.filter(
      (c) => c.itemKind === 'service' || c.sourceTable === 'services'
    ).length;
    const prodCount = site.catalogItems.filter(
      (c) => c.itemKind === 'product' || c.sourceTable === 'products'
    ).length;

    if (category === 'membership_session') {
      const unconvertedPlanSubsCount = submissions.filter(
        (s) =>
          s.status !== 'converted' &&
          (s.kind === 'membership_lead' || s.items.some((i) => i.sourceTable === 'gym_plans'))
      ).length;
      return [
        { value: 'all', label: L('All', 'Tous', 'الكل'), count: leads.length + submissions.length },
        { value: 'plans', label: L('Plans & Signups', 'Plans & Inscriptions', 'الباقات والتسجيلات'), count: leads.length + unconvertedPlanSubsCount },
        { value: 'services', label: L('Services & Coaching', 'Services & Coaching', 'الخدمات والتدريب'), count: svcCount },
        { value: 'products', label: L('Products & Gear', 'Produits & Matériel', 'المنتجات والمعدات'), count: prodCount },
        { value: 'web', label: L('Web Requests', 'Demandes Web', 'طلبات الموقع'), count: submissions.length },
      ];
    }
    if (category === 'education_cohort') {
      const courseCount = site.catalogItems.filter(
        (c) => c.itemKind === 'course' || c.sourceTable === 'edu_courses'
      ).length;
      return [
        { value: 'all', label: L('All', 'Tous', 'الكل'), count: eduAdmissions.length + submissions.length },
        { value: 'admissions', label: L('Admissions Pipeline', 'Admissions & Inscriptions', 'القبول والتسجيلات'), count: eduAdmissions.length },
        { value: 'courses', label: L('Courses & Programs', 'Cours & Formations', 'الدورات والتكوينات'), count: courseCount },
        { value: 'web', label: L('Web Requests', 'Demandes Web', 'طلبات الموقع'), count: submissions.length },
      ];
    }
    if (category === 'project_milestone') {
      const briefCount = submissions.filter(
        (s) => (s.payload as Record<string, unknown> | undefined)?.signupType !== 'talent'
      ).length;
      const matCount = site.catalogItems.filter(
        (c) => c.sourceTable === 'products' || c.itemKind === 'product' || c.itemKind === 'service'
      ).length;
      return [
        { value: 'all', label: L('All', 'Tous', 'الكل'), count: pmTalents.length + submissions.length },
        { value: 'talents', label: L('Talent Signups', 'Inscriptions Talents', 'تسجيلات المنشطين'), count: pmTalents.length },
        { value: 'briefs', label: L('Client Briefs', 'Demandes Clients', 'طلبات العملاء'), count: briefCount },
        { value: 'materials', label: L('Equipment & PLV', 'Matériel & PLV', 'المعدات والتجهيزات'), count: matCount },
      ];
    }
    return [];
  }, [site, category, leads.length, eduAdmissions.length, pmTalents.length, submissions, L]);

  const filteredInboxCatalogItems = useMemo(() => {
    if (!site) return [];
    if (displayInboxOffering === 'services') {
      return site.catalogItems.filter(
        (c) => c.itemKind === 'service' || c.sourceTable === 'services'
      );
    }
    if (displayInboxOffering === 'products') {
      return site.catalogItems.filter(
        (c) => c.itemKind === 'product' || c.sourceTable === 'products'
      );
    }
    if (displayInboxOffering === 'courses') {
      return site.catalogItems.filter(
        (c) => c.itemKind === 'course' || c.sourceTable === 'edu_courses'
      );
    }
    if (displayInboxOffering === 'materials') {
      return site.catalogItems.filter(
        (c) => c.sourceTable === 'products' || c.itemKind === 'product' || c.itemKind === 'service'
      );
    }
    return [];
  }, [site, displayInboxOffering]);

  const filteredSubmissions = useMemo(() => {
    const q = deferredInboxSearch.trim().toLowerCase();
    const list = submissions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (kindFilter !== 'all' && s.kind !== kindFilter) return false;
      if (deliveryFilter !== 'all' && s.deliveryMode !== deliveryFilter) return false;
      if (paymentFilter !== 'all' && s.paymentMethod !== paymentFilter) return false;
      if (supportsInscriptionsMerge && displayInboxOffering !== 'all' && displayInboxOffering !== 'web') {
        const payloadType = (s.payload as Record<string, unknown> | undefined)?.signupType;
        if (displayInboxOffering === 'services') {
          if (
            !s.items.some((i) => i.sourceTable === 'services') &&
            !(s.kind === 'booking' && !s.items.some((i) => i.sourceTable === 'gym_plans' || i.sourceTable === 'edu_courses' || i.sourceTable === 'products'))
          ) {
            return false;
          }
        } else if (displayInboxOffering === 'products') {
          if (s.kind !== 'order' && !s.items.some((i) => i.sourceTable === 'products' || i.sourceTable === 'pm_collateral')) return false;
        } else if (displayInboxOffering === 'plans') {
          if (
            s.kind !== 'membership_lead' &&
            !s.items.some((i) => i.sourceTable === 'gym_plans')
          ) {
            return false;
          }
        } else if (displayInboxOffering === 'courses') {
          if (
            !s.items.some((i) => i.sourceTable === 'edu_courses') &&
            !(s.kind === 'membership_lead' && category === 'education_cohort')
          ) {
            return false;
          }
        } else if (displayInboxOffering === 'talents') {
          if (payloadType !== 'talent' && s.kind !== 'callback') return false;
        } else if (displayInboxOffering === 'briefs') {
          if (payloadType === 'talent') return false;
        } else if (displayInboxOffering === 'materials') {
          if (
            s.kind !== 'quote' &&
            s.kind !== 'order' &&
            !s.items.some((i) => i.sourceTable === 'products' || i.sourceTable === 'pm_collateral' || i.sourceTable === 'services')
          ) {
            return false;
          }
        }
      }
      if (q) {
        const hay = `${s.referenceCode} ${s.customerName} ${s.customerPhone} ${
          s.commune || ''
        } ${s.utmSource || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const dir = inboxSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (inboxSortBy === 'customer') return a.customerName.localeCompare(b.customerName) * dir;
      if (inboxSortBy === 'amount') return (a.computedTotalCentimes - b.computedTotalCentimes) * dir;
      if (inboxSortBy === 'status') return a.status.localeCompare(b.status) * dir;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    });
  }, [
    submissions,
    deferredInboxSearch,
    statusFilter,
    kindFilter,
    deliveryFilter,
    paymentFilter,
    supportsInscriptionsMerge,
    displayInboxOffering,
    category,
    inboxSortBy,
    inboxSortDir,
  ]);

  const submissionsById = useMemo(
    () => new Map(filteredSubmissions.map((s) => [s.id, s])),
    [filteredSubmissions]
  );

  const inspectedSubmission = useMemo(
    () => submissions.find((s) => s.id === inspectedSubmissionId) || null,
    [submissions, inspectedSubmissionId]
  );

  const inboxColumns = useMemo<KineticColumnHeader[]>(
    () => [
      { key: 'customer', label: L('Customer & Ref', 'Client & Réf', 'العميل والمرجع'), sortable: true },
      { key: 'status', label: L('Status', 'Statut', 'الحالة'), sortable: true },
      { key: 'amount', label: L('Amount', 'Montant', 'المبلغ'), sortable: true },
    ],
    [L]
  );

  const getSubmissionRowData = useCallback(
    (sub: SiteSubmissionRecord): KineticRowData => {
      const statusVariant: KineticRowData['statusVariant'] =
        sub.status === 'converted' || sub.status === 'confirmed'
          ? 'active'
          : sub.status === 'rejected' || sub.status === 'cancelled'
          ? 'blocked'
          : 'warning';
      return {
        id: sub.id,
        title: sub.customerName,
        subline: `${sub.referenceCode} · ${sub.customerPhone}`,
        avatarText: extractInitials(sub.customerName),
        avatarColor: computeInitialsColor(sub.customerName),
        categoryLabel: sub.wilayaCode
          ? `${sub.kind} · W${sub.wilayaCode}`
          : sub.kind,
        statusLabel: sub.status.toUpperCase(),
        statusVariant,
        metricPrimary: `${centimesToDzd(sub.computedTotalCentimes).toLocaleString()} DZD`,
        metricSecondary: `${sub.paymentMethod.toUpperCase()} · ${sub.deliveryMode.replace(/_/g, ' ')}`,
        branchName: sub.utmSource || L('Direct', 'Direct', 'مباشر'),
        branchCode: sub.items.length > 0 ? `${sub.items.length}×` : undefined,
        notes: sub.notes || undefined,
        detailCol1: {
          heading: L('Contact & Delivery', 'Client & Livraison', 'التوصيل والاتصال'),
          primaryText: sub.customerPhone,
          secondaryText: sub.wilayaCode
            ? `Wilaya ${sub.wilayaCode}${sub.commune ? ` · ${sub.commune}` : ''}`
            : L('Local', 'Sur place', 'محلي'),
        },
        detailCol2: {
          heading: L('Cart Totals', 'Montants', 'المبلغ'),
          primaryText: `${centimesToDzd(sub.computedSubtotalCentimes).toLocaleString()} DZD`,
          secondaryText: `${L('Delivery', 'Livraison', 'التوصيل')}: ${centimesToDzd(sub.deliveryFeeCentimes).toLocaleString()} DZD`,
        },
        detailCol3: {
          heading: L('ERP Link', 'Intégration ERP', 'الربط بالنظام'),
          primaryText: sub.stockDeductedAt ? L('Deducted', 'Déduit', 'مخصوم') : L('Pending', 'En attente', 'معلق'),
          secondaryText: sub.utmSource || 'Direct',
        },
      };
    },
    [L]
  );

  // CSV Exports
  const handleExportInboxCsv = useCallback(() => {
    if (!site) return;
    const headers = [
      'Reference',
      'Date',
      'Kind',
      'Status',
      'Customer',
      'Phone',
      'Wilaya',
      'DeliveryMode',
      'PaymentMethod',
      'Subtotal_DZD',
      'DeliveryFee_DZD',
      'Total_DZD',
      'UTM_Source',
    ];
    const rows = filteredSubmissions.map((s) => [
      s.referenceCode,
      s.createdAt,
      s.kind,
      s.status,
      s.customerName,
      s.customerPhone,
      String(s.wilayaCode ?? ''),
      s.deliveryMode,
      s.paymentMethod,
      (s.computedSubtotalCentimes / 100).toFixed(2),
      (s.deliveryFeeCentimes / 100).toFixed(2),
      (s.computedTotalCentimes / 100).toFixed(2),
      s.utmSource || 'direct',
    ]);
    downloadCsvSafe(`${site.slug}_submissions_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'success',
      title: L('CSV Exported', 'Export CSV prêt', 'تم تصدير CSV'),
      message: `${filteredSubmissions.length} ${L('rows exported.', 'lignes exportées.', 'صفوف مصدرة.')}`,
    });
  }, [site, filteredSubmissions, L]);

  const handleExportCatalogCsv = useCallback(() => {
    if (!site) return;
    const headers = ['Title_FR', 'Title_AR', 'Source', 'Kind', 'Price_DZD', 'Stock', 'Visible'];
    const rows = filteredCatalog.map((c) => [
      c.titleFr,
      c.titleAr || '',
      c.sourceTable,
      c.itemKind,
      c.priceOnRequest ? 'On Request' : String(centimesToDzd(c.priceCentimes)),
      c.stockQty !== null && c.stockQty !== undefined ? String(c.stockQty) : 'Unlimited',
      c.isVisible ? 'Yes' : 'No',
    ]);
    downloadCsvSafe(`${site.slug}_catalog_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'success',
      title: L('Catalog Exported', 'Catalogue exporté', 'تم تصدير الكتالوج'),
      message: `${filteredCatalog.length} ${L('items exported.', 'articles exportés.', 'عنصر مصدر.')}`,
    });
  }, [site, filteredCatalog, L]);

  // Selection Handlers
  const handleSelectInboxRow = useCallback(
    (id: string, e: React.MouseEvent) => {
      const idx = filteredSubmissions.findIndex((s) => s.id === id);
      setSelectedSubmissionIds((prev) => {
        const next = new Set(prev);
        if (e.shiftKey && lastInboxSelectedIdxRef.current > -1 && idx > -1) {
          const [start, end] = [
            Math.min(lastInboxSelectedIdxRef.current, idx),
            Math.max(lastInboxSelectedIdxRef.current, idx),
          ];
          for (let i = start; i <= end; i++) next.add(filteredSubmissions[i].id);
        } else if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      if (idx > -1) lastInboxSelectedIdxRef.current = idx;
    },
    [filteredSubmissions]
  );

  const handleSelectCatalogRow = useCallback(
    (id: string, e: React.MouseEvent) => {
      const idx = filteredCatalog.findIndex((c) => c.id === id);
      setSelectedCatalogIds((prev) => {
        const next = new Set(prev);
        if (e.shiftKey && lastCatalogSelectedIdxRef.current > -1 && idx > -1) {
          const [start, end] = [
            Math.min(lastCatalogSelectedIdxRef.current, idx),
            Math.max(lastCatalogSelectedIdxRef.current, idx),
          ];
          for (let i = start; i <= end; i++) next.add(filteredCatalog[i].id);
        } else if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      if (idx > -1) lastCatalogSelectedIdxRef.current = idx;
    },
    [filteredCatalog]
  );

  // Filter chips & modal sections
  const inboxFilterChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (supportsInscriptionsMerge && inboxOfferingFilter !== 'all') {
      const optLabel =
        inboxOfferingOptions.find((o) => o.value === inboxOfferingFilter)?.label ||
        inboxOfferingFilter;
      chips.push({
        key: 'offering',
        label: `${L('Offering', 'Offre', 'العرض')}: ${optLabel}`,
        onRemove: () => setInboxOfferingFilter('all'),
      });
    }
    if (kindFilter !== 'all') {
      chips.push({
        key: 'kind',
        label: `${L('Type', 'Type', 'النوع')}: ${kindFilter}`,
        onRemove: () => setKindFilter('all'),
      });
    }
    if (deliveryFilter !== 'all') {
      chips.push({
        key: 'delivery',
        label: `${L('Delivery', 'Livraison', 'التوصيل')}: ${deliveryFilter.replace(/_/g, ' ')}`,
        onRemove: () => setDeliveryFilter('all'),
      });
    }
    if (paymentFilter !== 'all') {
      chips.push({
        key: 'payment',
        label: `${L('Payment', 'Paiement', 'الدفع')}: ${paymentFilter.toUpperCase()}`,
        onRemove: () => setPaymentFilter('all'),
      });
    }
    return chips;
  }, [
    supportsInscriptionsMerge,
    inboxOfferingFilter,
    inboxOfferingOptions,
    kindFilter,
    deliveryFilter,
    paymentFilter,
    L,
  ]);

  const catalogFilterChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (catalogSourceFilter !== 'all') {
      chips.push({
        key: 'source',
        label: `${L('Source', 'Source', 'المصدر')}: ${catalogSourceFilter}`,
        onRemove: () => setCatalogSourceFilter('all'),
      });
    }
    if (catalogStockFilter !== 'all') {
      chips.push({
        key: 'stock',
        label:
          catalogStockFilter === 'in_stock'
            ? L('Available', 'En stock', 'متوفر')
            : L('Out of stock', 'Rupture', 'نفد'),
        onRemove: () => setCatalogStockFilter('all'),
      });
    }
    if (catalogPriceFilter !== 'all') {
      chips.push({
        key: 'priceMode',
        label:
          catalogPriceFilter === 'priced'
            ? L('Fixed price', 'Tarif affiché', 'بسعر محدد')
            : L('On request', 'Sur devis', 'عند الطلب'),
        onRemove: () => setCatalogPriceFilter('all'),
      });
    }
    return chips;
  }, [catalogSourceFilter, catalogStockFilter, catalogPriceFilter, L]);

  const inboxFilterSections = useMemo<KineticFilterSection[]>(() => {
    const sections: KineticFilterSection[] = [];
    if (supportsInscriptionsMerge && inboxOfferingOptions.length > 0) {
      sections.push({
        id: 'offering',
        label: L('Offering & Workspace Section', 'Type d’offre & Module', 'نوع العرض والقسم'),
        value: inboxOfferingFilter,
        onChange: (v) => setInboxOfferingFilter(v),
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: inboxOfferingOptions,
      });
    }
    sections.push(
      {
        id: 'kind',
        label: L('Request Type', 'Nature de demande', 'نوع الطلب'),
        value: kindFilter,
        onChange: setKindFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: L('All', 'Tous', 'الكل') },
          { value: 'order', label: L('Order', 'Commande', 'طلب شراء') },
          { value: 'booking', label: L('Booking', 'Réservation', 'حجز') },
          { value: 'quote', label: L('Quote', 'Devis', 'عرض سعر') },
          { value: 'callback', label: L('Callback', 'Rappel', 'اتصال') },
        ],
      },
      {
        id: 'delivery',
        label: L('Delivery Mode', 'Mode de livraison', 'التوصيل'),
        value: deliveryFilter,
        onChange: setDeliveryFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: L('All', 'Tous', 'الكل') },
          { value: 'pickup', label: L('Pickup', 'Retrait', 'استلام') },
          { value: 'local_delivery', label: L('Local', 'Local', 'محلي') },
          { value: 'wilaya_courier', label: L('Wilaya Courier', 'Yalidine / Express', 'شحن ولايات') },
        ],
      },
      {
        id: 'payment',
        label: L('Payment Method', 'Mode de paiement', 'طريقة الدفع'),
        value: paymentFilter,
        onChange: setPaymentFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: L('All', 'Tous', 'الكل') },
          { value: 'cod', label: L('Cash on Delivery', 'COD / Espèces', 'الدفع عند الاستلام'), count: submissions.filter((s) => s.paymentMethod === 'cod').length },
          { value: 'ccp_baridimob_info', label: 'CCP / BaridiMob', count: submissions.filter((s) => s.paymentMethod === 'ccp_baridimob_info').length },
          { value: 'pickup_cash', label: L('Pickup Cash', 'Paiement retrait', 'دفع عند الاستلام بالمحل'), count: submissions.filter((s) => s.paymentMethod === 'pickup_cash').length },
          { value: 'quote_only', label: L('Quote Only', 'Sur devis', 'عرض سعر فقط'), count: submissions.filter((s) => s.paymentMethod === 'quote_only').length },
        ],
      }
    );
    return sections;
  }, [
    supportsInscriptionsMerge,
    inboxOfferingOptions,
    inboxOfferingFilter,
    kindFilter,
    deliveryFilter,
    paymentFilter,
    submissions,
    L,
  ]);

  const catalogFilterSections = useMemo<KineticFilterSection[]>(
    () => [
      {
        id: 'source',
        label: L('ERP Table Source', 'Source Catalogue ERP', 'مصدر البيانات'),
        value: catalogSourceFilter,
        onChange: setCatalogSourceFilter,
        resetValue: 'all',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'all', label: L('All Sources', 'Toutes sources', 'كل المصادر') },
          ...catalogSources.map((src) => ({ value: src, label: src })),
        ],
      },
      {
        id: 'stock',
        label: L('Availability', 'Disponibilité Stock', 'التوفر'),
        value: catalogStockFilter,
        onChange: setCatalogStockFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: L('All', 'Tous', 'الكل') },
          { value: 'in_stock', label: L('Available', 'Disponible', 'متوفر') },
          { value: 'out_of_stock', label: L('Unavailable', 'Rupture / Pause', 'غير متوفر') },
        ],
      },
      {
        id: 'priceMode',
        label: L('Pricing Mode', 'Tarification', 'التسعير'),
        value: catalogPriceFilter,
        onChange: (v) => setCatalogPriceFilter(v as 'all' | 'priced' | 'on_request'),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: L('All', 'Tous', 'الكل') },
          { value: 'priced', label: L('Fixed Price', 'Prix affiché', 'بسعر محدد') },
          { value: 'on_request', label: L('On Request', 'Sur devis', 'عند الطلب') },
        ],
      },
    ],
    [catalogSourceFilter, catalogSources, catalogStockFilter, catalogPriceFilter, L]
  );

  // Bulk Actions
  const inboxBulkActions = useMemo<KineticBulkAction[]>(
    () => [
      {
        id: 'bulk-accept',
        label: L('Accept & Deduct', 'Accepter & Stock', 'قبول وخصم'),
        icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        tone: 'accent',
        onClick: async () => {
          for (const id of selectedSubmissionIds) {
            const sub = submissionsById.get(id);
            if (sub && sub.status === 'new') await handleAcceptSubmission(sub);
          }
          setSelectedSubmissionIds(new Set());
        },
      },
      {
        id: 'bulk-convert',
        label: L('Convert ERP', 'Convertir ERP', 'تحويل للنظام'),
        icon: <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: async () => {
          for (const id of selectedSubmissionIds) {
            const sub = submissionsById.get(id);
            if (sub && sub.status !== 'converted' && sub.status !== 'rejected') {
              await handleConvertSubmissionToErp(sub);
            }
          }
          setSelectedSubmissionIds(new Set());
        },
      },
      {
        id: 'bulk-reject',
        label: L('Reject', 'Refuser', 'رفض'),
        icon: <XCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
        tone: 'danger',
        onClick: async () => {
          for (const id of selectedSubmissionIds) {
            const sub = submissionsById.get(id);
            if (sub && sub.status !== 'rejected' && sub.status !== 'converted') {
              await handleRejectSubmission(sub);
            }
          }
          setSelectedSubmissionIds(new Set());
        },
      },
    ],
    [
      selectedSubmissionIds,
      submissionsById,
      handleAcceptSubmission,
      handleConvertSubmissionToErp,
      handleRejectSubmission,
      L,
    ]
  );

  const catalogBulkActions = useMemo<KineticBulkAction[]>(
    () => [
      {
        id: 'cat-show',
        label: L('Show on Site', 'Afficher', 'إظهار'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        tone: 'accent',
        onClick: () => {
          if (!site) return;
          let latest = site;
          for (const id of selectedCatalogIds) {
            const item = catalogById.get(id);
            if (item && !item.isVisible) {
              const u = websiteService.toggleCatalogItemVisibility(latest.id, item.id);
              if (u) latest = u;
            }
          }
          setSite(latest);
          setSelectedCatalogIds(new Set());
        },
      },
      {
        id: 'cat-hide',
        label: L('Hide', 'Masquer', 'إخفاء'),
        icon: <EyeOff size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          if (!site) return;
          let latest = site;
          for (const id of selectedCatalogIds) {
            const item = catalogById.get(id);
            if (item && item.isVisible) {
              const u = websiteService.toggleCatalogItemVisibility(latest.id, item.id);
              if (u) latest = u;
            }
          }
          setSite(latest);
          setSelectedCatalogIds(new Set());
        },
      },
    ],
    [site, selectedCatalogIds, catalogById, L]
  );

  // Skeleton early return matching MembershipMembersView
  if (
    showSkeleton &&
    !isTimedOut &&
    (!site || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.2*', minWidth: '100px' },
        ]}
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={() => {
          retry();
          void loadWorkspace();
        }}
      />
    );
  }

  if (!site) {
    return (
      <ScreenPod>
        <KineticEmptyStateMotion motionKey="site_uninitialized">
          <EmptyState
            variant="island"
            icon={<Globe size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('Website Studio Ready to Initialize', 'Studio Web prêt à démarrer', 'استوديو الموقع جاهز للإنشاء')}
            description={L(
              'Initialize your public bilingual storefront with automatic ERP catalog & online order routing.',
              'Initialisez votre vitrine bilingue FR/AR synchronisée avec votre catalogue ERP.',
              'أنشئ متجرك الإلكتروني ثنائي اللغة المرتبط مباشرة بالنظام.'
            )}
            primaryAction={{
              label: L('Initialize Website', 'Créer mon site', 'إنشاء الموقع'),
              onClick: () => void loadWorkspace(),
            }}
          />
        </KineticEmptyStateMotion>
      </ScreenPod>
    );
  }

  const utmEntries = Object.entries(site.analytics.utmSources || {});
  const totalAnalyticsTraffic =
    site.analytics.views +
    site.analytics.shares +
    site.analytics.submissions +
    site.analytics.whatsappClicks +
    site.analytics.callClicks;

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {/* 1. Branded Header Bar + Header Segmented Tabs */}
      <div className="flex flex-col gap-3">
        <ScreenHeaderBar
          icon={<Globe size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={
            isScopedInboxOnly
              ? L('Signups', 'Inscriptions', 'التسجيلات')
              : L('Website', 'Site Web', 'الموقع')
          }
          secondaryActions={
            !isScopedInboxOnly ? (
              <>
                <Button
                  type="button"
                  tone="soft"
                  size="md"
                  leading={<PanelRightOpen size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={(e) => {
                    drawerOpenerRef.current = e.currentTarget;
                    setIsPreviewDrawerOpen(true);
                  }}
                >
                  {L('Versions & QR', 'Versions & QR', 'النسخ وQR')}
                </Button>
                <Button
                  type="button"
                  tone="soft"
                  size="md"
                  leading={<Power size={16} strokeWidth={2} aria-hidden="true" />}
                  disabled={site.status === 'suspended'}
                  onClick={handleToggleOnline}
                >
                  {site.status === 'published'
                    ? L('Disable (503)', 'Mettre en pause', 'إيقاف مؤقت')
                    : L('Go Online', 'Activer en ligne', 'تفعيل الموقع')}
                </Button>
              </>
            ) : undefined
          }
          primaryAction={
            !isScopedInboxOnly
              ? {
                  label: L('Publish Changes', 'Publier', 'نشر التعديلات'),
                  icon: <Rocket size={16} strokeWidth={2} aria-hidden="true" />,
                  disabled: site.status === 'suspended',
                  onClick: handlePublish,
                  dataAction: 'publish-site',
                }
              : undefined
          }
        />

        {/* Branded Header Bead Navigation (hidden for scoped Staff / RH roles) */}
        {!isScopedInboxOnly && (
          <div data-guide-target="website-tabs">
          <BeadTabs
            aria-label={L('Website Studio Sections', 'Sections Site Web', 'أقسام الموقع')}
            value={effectiveTab}
            onValueChange={(v) => setActiveTab(v as WebsiteTabId)}
            onTransitionSettle={tabTransition.notifySettled}
            onTabHover={(v) => {
              if (v === 'overview' || v === 'design') {
                preloadTabModule(loadWebsitePreviewStudio);
              } else if (v === 'inbox') {
                preloadTabModule(loadWebsiteMembershipInscriptionsPanel);
                preloadTabModule(loadWebsiteEducationAdmissionsPanel);
                preloadTabModule(loadWebsiteProjectTalentSignupPanel);
              }
            }}
            options={[
              {
                value: 'overview',
                icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                label: L('Overview & Link', 'Aperçu & Lien', 'المعاينة والرابط'),
              },
              {
                value: 'design',
                icon: <Palette size={16} strokeWidth={2} aria-hidden="true" />,
                label: L('Design & FR/AR', 'Design & FR/AR', 'التصميم والمحتوى'),
              },
              {
                value: 'catalog',
                icon: <Layers size={16} strokeWidth={2} aria-hidden="true" />,
                label: L('Catalog & Gallery', 'Catalogue & Galerie', 'الكتالوج والصور'),
                count: visibleCatalogCount,
              },
              {
                value: 'inbox',
                icon: <ShoppingBag size={16} strokeWidth={2} aria-hidden="true" />,
                label: supportsInscriptionsMerge
                  ? L('Requests & Signups', 'Demandes & Inscriptions', 'الطلبات والتسجيلات')
                  : L('Orders Inbox', 'Boîte Demandes', 'الطلبات الواردة'),
                count: inboxTotals.pendingCount,
              },
              {
                value: 'analytics',
                icon: <BarChart2 size={16} strokeWidth={2} aria-hidden="true" />,
                label: L('Analytics', 'Statistiques', 'الإحصائيات'),
              },
            ]}
          />
          </div>
        )}
      </div>

      {/* Moderation / Pending Draft Squircle Alerts */}
      {site.status === 'suspended' && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3.5 bg-rose-50 dark:bg-rose-950/40 [--sq-stroke:rgba(225,29,72,0.35)] text-rose-800 dark:text-rose-200 t-small flex items-center gap-2.5"
        >
          <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>
            {L(
              'This website was suspended by platform moderation.',
              'Ce site a été suspendu par la modération plateforme.',
              'تم تعليق هذا الموقع من طرف إدارة المنصة.'
            )}
          </span>
        </div>
      )}

      {!isScopedInboxOnly && site.status === 'draft' && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3.5 bg-amber-50 dark:bg-amber-950/30 [--sq-stroke:rgba(217,119,6,0.35)] text-amber-900 dark:text-amber-200 t-small flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            {L(
              'Your website is currently a draft. Publish it once to make /s/' + site.slug + ' live for visitors.',
              'Votre site est encore en brouillon. Publiez-le une fois pour activer /s/' + site.slug + ' en ligne.',
              'موقعك لا يزال مسودة. انشره لتفعيل الرابط العام /s/' + site.slug + '.'
            )}
          </span>
          <Button type="button" tone="accent" size="sm" leading={<Rocket size={16} strokeWidth={2} aria-hidden="true" />} onClick={handlePublish}>
            {L('Publish First Version', 'Publier le site', 'نشر الموقع الآن')}
          </Button>
        </div>
      )}

      {!isScopedInboxOnly && hasUnpublishedChanges && site.status === 'published' && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-3.5 bg-amber-50 dark:bg-amber-950/30 [--sq-stroke:rgba(217,119,6,0.35)] text-amber-900 dark:text-amber-200 t-small flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            {(() => {
              const syncCfg = getSiteSyncConfig(site);
              if (!syncCfg.autoSyncCatalog) {
                return L(
                  'Draft design edits are awaiting Publish. Catalog auto-sync is currently paused.',
                  'Des modifications design attendent d’être publiées. La synchro catalogue est en pause.',
                  'توجد تعديلات تصميم بانتظار النشر. مزامنة الكتالوج متوقفة مؤقتاً.'
                );
              }
              return syncCfg.syncLiveStock
                ? L(
                    'Draft design edits are awaiting Publish. Live prices & stock stay synced automatically.',
                    'Des modifications design attendent d’être publiées. Prix et stocks restent synchronisés en direct.',
                    'توجد تعديلات تصميم بانتظار النشر، بينما الأسعار والمخزون محدثة مباشرة.'
                  )
                : L(
                    'Draft design edits are awaiting Publish. Prices stay synced live; live stock is hidden.',
                    'Des modifications design attendent d’être publiées. Prix en direct ; stock masqué.',
                    'توجد تعديلات تصميم بانتظار النشر. الأسعار مباشرة والمخزون مخفي.'
                  );
            })()}
          </span>
          <Button type="button" tone="accent" size="sm" leading={<Rocket size={16} strokeWidth={2} aria-hidden="true" />} onClick={handlePublish}>
            {L('Publish Now', 'Publier maintenant', 'نشر الآن')}
          </Button>
        </div>
      )}

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        className="space-y-6"
        skeleton={<WebsiteStudioTabSkeleton tab={tabTransition.activeTab} />}
      >
      {/* 2. Branded 3-Card KPI Banner */}
      {(isScopedInboxOnly || displayTab === 'overview' || displayTab === 'catalog' || displayTab === 'inbox') && (
        <ScreenKpiBanner
          heading={
            isScopedInboxOnly
              ? L('Admissions, Signups & Web Requests', 'Inscriptions & Demandes en ligne', 'التسجيلات وطلبات الموقع')
              : L('Storefront Health & Online Pipeline', 'Vitrine en ligne & Pipeline Commandes', 'صحة المتجر والطلبات')
          }
          language={language}
          primaryCard={
            isScopedInboxOnly
              ? {
                  label:
                    category === 'membership_session'
                      ? L('Registration Leads', 'Demandes d’inscription', 'طلبات التسجيل')
                      : category === 'education_cohort'
                      ? L('Admission Prospects', 'Dossiers d’admission', 'ملفات القبول')
                      : L('Talent Pool Signups', 'Candidatures Talents', 'سجل المنشطين'),
                  badgeText: L('Active pipeline', 'En cours', 'قيد المتابعة'),
                  count:
                    category === 'membership_session'
                      ? leads.length
                      : category === 'education_cohort'
                      ? eduAdmissions.length
                      : pmTalents.length,
                  tone: 'emerald',
                  isActive: inboxOfferingFilter === 'all',
                  onToggle: () => setInboxOfferingFilter('all'),
                }
              : {
                  label: L('Published Catalog Items', 'Articles visibles en vitrine', 'عناصر الكتالوج المنشورة'),
                  badgeText: `↗ ${site.catalogItems.length} ${L('ERP total', 'ERP total', 'في النظام')}`,
                  count: visibleCatalogCount,
                  tone: 'emerald',
                  isActive: displayTab === 'catalog' && catalogVisFilter === 'visible',
                  onToggle: () => {
                    setActiveTab('catalog');
                    setCatalogVisFilter('visible');
                  },
                  title: L('View visible catalog items', 'Voir les articles visibles', 'عرض العناصر الظاهرة'),
                }
          }
          secondaryCard={{
            label: L('Pending Online Requests', 'Demandes en attente', 'الطلبات قيد الانتظار'),
            badgeText: L('awaiting review', 'à traiter', 'تحتاج للمراجعة'),
            count: inboxTotals.pendingCount,
            tone: 'terracotta',
            isActive: (isScopedInboxOnly || displayTab === 'inbox') && statusFilter === 'new',
            onToggle: () => {
              if (!isScopedInboxOnly) setActiveTab('inbox');
              setStatusFilter((prev) => (prev === 'new' ? 'all' : 'new'));
            },
            title: L('Filter pending website submissions', 'Filtrer les nouvelles demandes', 'تصفية الطلبات الجديدة'),
          }}
          darkCard={
            isScopedInboxOnly
              ? {
                  label: L('Web Intake Queue', 'File de réception web', 'استقبال الموقع'),
                  badgeCount: visibleCatalogCount,
                  badgePrefix: '',
                  badgeSuffix: L(' visible', ' visibles', ' منشور'),
                  valueCount: submissions.length,
                  valuePrefix: '',
                  valueSuffix: L(' web', ' web', ' طلب'),
                  caption: L('Direct intake & public storefront sync', 'Synchronisé avec le site public', 'متزامن مع الموقع العام'),
                }
              : {
                  label: L('Confirmed Online Sales', 'Ventes web confirmées', 'المبيعات المؤكدة عبر الموقع'),
                  badgeCount: site.analytics.views,
                  badgePrefix: '',
                  badgeSuffix: L(' views', ' vues', ' مشاهدة'),
                  valueCount: centimesToDzd(inboxTotals.totalConfirmedDzdCentimes),
                  valuePrefix: '',
                  valueSuffix: ' DZD',
                  caption: L('Live public storefront conversion & order ledger', 'Suivi en direct des commandes & réservations', 'متابعة فورية لمبيعات المتجر'),
                }
          }
        />
      )}

      {/* 3. TAB 1: OVERVIEW & LINK (CREATIVE PREVIEW STUDIO + QR POD) */}
      {displayTab === 'overview' && (
        <div data-guide-target="website-overview" className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2">
            <WebsitePreviewStudio
              site={previewSite || site}
              businessName={currentBusiness.displayName || currentBusiness.name}
              publicSiteUrl={publicSiteUrl}
              hasUnpublishedChanges={hasUnpublishedChanges}
              language={language}
              onInspectPreviewDrawer={(el) => {
                drawerOpenerRef.current = el || null;
                setIsPreviewDrawerOpen(true);
              }}
              onInspectCatalogItem={(item, el) => {
                drawerOpenerRef.current = el || null;
                setInspectedCatalogId(item.id);
              }}
              onJumpToCatalog={handleJumpToSectionEditor}
              onFillSectionSample={handleFillSectionSample}
              onFillAllEmptySections={handleFillAllEmptySections}
            />
          </div>

          <div className="flex flex-col gap-4">
            <ScreenPod>
              <div className="flex items-center justify-between px-1">
                <h2 className="t-pod text-[var(--ink)] flex items-center gap-2">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><QrCode size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span>{L('Counter QR & Links', 'QR Comptoir & Liens', 'رمز QR والروابط')}</span>
                </h2>
                <Button
                  type="button"
                  tone="soft"
                  size="sm"
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => void handleDownloadQrPng()}
                >
                  PNG
                </Button>
              </div>

              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] flex flex-col items-center text-center gap-2.5"
              >
                <canvas ref={qrCanvasRef} className="rounded-xl bg-white p-2 shadow-2xs" />
                <div className="t-small font-semibold text-[var(--ink)]">
                  /s/{site.slug}
                </div>
                <p className="t-cap text-[var(--muted)]">
                  {L('Scan to open bilingual site & track orders', 'Scanner pour commander ou suivre un dossier', 'امسح الرمز لفتح الموقع')}
                </p>
              </div>

              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3.5 bg-[var(--card)] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="t-cap text-[var(--muted)]">{L('Public URL', 'Lien public', 'الرابط العام')}</span>
                    <p className="t-small font-semibold truncate">{publicSiteUrl}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      tone="soft"
                      size="sm"
                      iconOnly
                      aria-label={L('Copy URL', 'Copier lien', 'نسخ الرابط')}
                      onClick={() => handleCopyLink(publicSiteUrl)}
                    >
                      <Copy size={16} strokeWidth={2} aria-hidden="true" />
                    </Button>
                    <a
                      href={publicSiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      data-sq="ctl-sm"
                      className="h-8 px-2.5 bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink size={20} strokeWidth={1.8} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--atr-divider)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="t-cap text-[var(--muted)]">{L('Order Tracking', 'Suivi client', 'تتبع الطلبات')}</span>
                    <p className="t-cap truncate text-[var(--ink)]">/s/{site.slug}/track</p>
                  </div>
                  <Button
                    type="button"
                    tone="soft"
                    size="sm"
                    iconOnly
                    aria-label={L('Copy tracking link', 'Copier suivi', 'نسخ رابط التتبع')}
                    onClick={() => handleCopyLink(publicTrackUrl)}
                  >
                    <Copy size={16} strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </ScreenPod>

            <ScreenPod>
              <div className="flex items-center justify-between px-1">
                <h3 className="t-pod text-[var(--ink)] flex items-center gap-2">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><History size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span>{L('Version Snapshots', 'Versions publiées', 'سجل النسخ')}</span>
                </h3>
                <button
                  type="button"
                  onClick={(e) => {
                    drawerOpenerRef.current = e.currentTarget;
                    setIsPreviewDrawerOpen(true);
                  }}
                  className="t-cap font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  {L('Open Drawer', 'Tout voir', 'عرض السجل')}
                </button>
              </div>

              {site.versions.length === 0 ? (
                <KineticEmptyStateMotion motionKey="overview_versions_empty">
                  <EmptyState
                    variant="compact"
                    icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No published versions yet', 'Aucune version publiée', 'لم يتم النشر بعد')}
                    description={L(
                      'Publish your storefront to unlock instant version snapshots and rollback.',
                      'Publiez votre vitrine pour activer l’historique et le retour arrière.',
                      'انشر موقعك لحفظ نقاط الاسترجاع الفورية.'
                    )}
                    primaryAction={{
                      label: L('Publish First Version', 'Publier v1', 'نشر النسخة الأولى'),
                      onClick: handlePublish,
                    }}
                  />
                </KineticEmptyStateMotion>
              ) : (
                <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] divide-y divide-[var(--atr-divider)]">
                  {site.versions.slice(0, 4).map((ver) => (
                    <div key={ver.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 t-cap">
                      <div className="min-w-0">
                        <div className="t-small font-semibold truncate">v{ver.versionNumber}</div>
                        <div className="t-cap text-[var(--muted)] truncate tabular-nums">
                          {new Date(ver.publishedAt).toLocaleString()}
                        </div>
                      </div>
                      {site.publishedVersionId === ver.id ? (
                        <span className="px-2 py-0.5 rounded-[6px] bg-[var(--ok-bg)] text-[var(--ok-fg)] font-semibold shrink-0">
                          {L('Live', 'En ligne', 'الحالية')}
                        </span>
                      ) : (
                        <Button
                          type="button"
                          tone="soft"
                          size="sm"
                          onClick={() => handleRollbackVersion(ver.id)}
                        >
                          {L('Restore', 'Restaurer', 'استعادة')}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </ScreenPod>
          </div>
        </div>
      )}

      {/* 4. TAB 2: DESIGN & FR/AR + LIVE SIDE-BY-SIDE STUDIO */}
      {displayTab === 'design' && (
        <div data-guide-target="website-design" className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          <ScreenPod className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="t-pod text-[var(--ink)]">
                {L('Website Design Studio', 'Studio Design du Site', 'استوديو تصميم الموقع')}
              </h2>
            </div>

            <BeadTabs
              aria-label={L('Design sub-sections', 'Sous-sections Design', 'أقسام التصميم')}
              variant="compact"
              value={designSubTab}
              onValueChange={(v) =>
                setDesignSubTab(v as 'brand' | 'theme' | 'modules' | 'content')
              }
              options={[
                { value: 'brand', label: wsStrings.studioSubTabBrand },
                { value: 'theme', label: wsStrings.studioSubTabTheme },
                { value: 'modules', label: wsStrings.studioSubTabModules },
                { value: 'content', label: wsStrings.studioSubTabContent },
              ]}
            />

            {template.isRegulatedLight && (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3 bg-teal-500/10 text-teal-800 dark:text-teal-200 t-cap"
              >
                {L(
                  'Regulated Profession Mode: Kept informational and light (hours, specialty/practice areas, appointment/callback contact only).',
                  'Mode cabinet réglementé : site sobre et informatif (horaires, domaines, prise de contact uniquement).',
                  'وضع مهني مخفف: يعرض المعلومات الأساسية وطلب الموعد فقط.'
                )}
              </div>
            )}

            {designSubTab === 'brand' && (
              <div className="space-y-4">
                <div data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--card)] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      label={L('URL Slug', 'Identifiant URL (slug)', 'معرف الرابط')}
                      value={site.slug}
                      onChange={(val) => handleDraftPatch({ slug: val })}
                    />
                    <LabelSelect
                      label={L('Default Language', 'Langue par défaut', 'اللغة الافتراضية')}
                      value={site.defaultLang}
                      onChange={(val) => handleDraftPatch({ defaultLang: val as 'fr' | 'ar' | 'en' })}
                      options={[
                        { value: 'fr', label: 'Français' },
                        { value: 'ar', label: 'العربية' },
                        { value: 'en', label: 'English' },
                      ]}
                    />
                  </div>

                  {template.supportsVariantSwitch && (
                    <LabelSelect
                      label={L('Business Trade Variant', 'Variante métier', 'نمط العرض التجاري')}
                      value={site.tradeVariant || ''}
                      onChange={(val) => handleDraftPatch({ tradeVariant: val })}
                      options={
                        category === 'pos_inventory'
                          ? [
                              { value: 'retail_shop', label: L('Retail Store / Catalogue COD', 'Boutique Commerce / Catalogue COD', 'متجر تجزئة') },
                              { value: 'restaurant_menu', label: L('Restaurant & Café Menu', 'Restaurant & Menu du jour', 'قائمة مطعم ومقهى') },
                            ]
                          : [
                              { value: 'visible_prices', label: L('Visible Wholesale Prices', 'Prix affichés B2B', 'عرض أسعار الجملة') },
                              { value: 'price_on_request', label: L('Prices on Proforma Request', 'Prix sur devis proforma', 'الأسعار عند الطلب') },
                            ]
                      }
                    />
                  )}

                  {/* FR / AR / EN Copy Switcher */}
                  <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="t-small font-semibold text-[var(--ink)]">
                        {L('Hero & About Copy', 'Textes Hero & À propos', 'نصوص الواجهة والتعريف')}
                      </span>
                      <Segmented
                        aria-label={L('Copy Language', 'Langue rédaction', 'لغة التحرير')}
                        size="sm"
                        value={copyLang}
                        onValueChange={(v) => setCopyLang(v as WebsiteLanguage)}
                        options={[
                          { value: 'fr', label: 'FR' },
                          { value: 'ar', label: 'AR' },
                          { value: 'en', label: 'EN' },
                        ]}
                      />
                    </div>

                    {copyLang === 'fr' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <LabelInput
                            label="Titre Hero (FR)"
                            value={site.draftContent.heroTitleFr}
                            onChange={(val) => handleDraftPatch({ draftContent: { heroTitleFr: val } })}
                          />
                          <LabelInput
                            label="Bouton Action (FR)"
                            value={site.draftContent.ctaLabelFr}
                            onChange={(val) => handleDraftPatch({ draftContent: { ctaLabelFr: val } })}
                          />
                        </div>
                        <LabelInput
                          label="Sous-titre (FR)"
                          value={site.draftContent.heroSubtitleFr}
                          onChange={(val) => handleDraftPatch({ draftContent: { heroSubtitleFr: val } })}
                        />
                        <LabelTextarea
                          label="Présentation / À propos (FR)"
                          rows={3}
                          value={site.draftContent.aboutFr || ''}
                          onChange={(val) => handleDraftPatch({ draftContent: { aboutFr: val } })}
                        />
                      </div>
                    )}

                    {copyLang === 'ar' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <LabelInput
                            label="العنوان الرئيسي (AR)"
                            value={site.draftContent.heroTitleAr}
                            onChange={(val) => handleDraftPatch({ draftContent: { heroTitleAr: val } })}
                          />
                          <LabelInput
                            label="زر الطلب (AR)"
                            value={site.draftContent.ctaLabelAr}
                            onChange={(val) => handleDraftPatch({ draftContent: { ctaLabelAr: val } })}
                          />
                        </div>
                        <LabelInput
                          label="الوصف المختصر (AR)"
                          value={site.draftContent.heroSubtitleAr}
                          onChange={(val) => handleDraftPatch({ draftContent: { heroSubtitleAr: val } })}
                        />
                        <LabelTextarea
                          label="نبذة عن النشاط (AR)"
                          rows={3}
                          value={site.draftContent.aboutAr || ''}
                          onChange={(val) => handleDraftPatch({ draftContent: { aboutAr: val } })}
                        />
                      </div>
                    )}

                    {copyLang === 'en' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <LabelInput
                            label="Hero Title (EN)"
                            value={site.draftContent.heroTitleEn || ''}
                            onChange={(val) => handleDraftPatch({ draftContent: { heroTitleEn: val } })}
                          />
                          <LabelInput
                            label="CTA Label (EN)"
                            value={site.draftContent.ctaLabelEn || ''}
                            onChange={(val) => handleDraftPatch({ draftContent: { ctaLabelEn: val } })}
                          />
                        </div>
                        <LabelInput
                          label="Hero Subtitle (EN)"
                          value={site.draftContent.heroSubtitleEn || ''}
                          onChange={(val) => handleDraftPatch({ draftContent: { heroSubtitleEn: val } })}
                        />
                        <LabelTextarea
                          label="About / Description (EN)"
                          rows={3}
                          value={site.draftContent.aboutEn || ''}
                          onChange={(val) => handleDraftPatch({ draftContent: { aboutEn: val } })}
                        />
                      </div>
                    )}
                  </div>

                  {/* Branded Accent Color Swatches + Logo Upload */}
                  <div className="pt-3 border-t border-[var(--atr-divider)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="t-cap text-[var(--muted)] me-1">
                        {L('Accent', 'Couleur thème', 'اللون')}:
                      </span>
                      {ACCENT_PRESETS.map((hex) => {
                        const active = site.draftContent.accentHex.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Select accent ${hex}`}
                            onClick={() => handleDraftPatch({ draftContent: { accentHex: hex } })}
                            className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                              active ? 'scale-110 ring-2 ring-offset-2 ring-[var(--ink)]' : 'hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        );
                      })}
                      <label
                        data-sq="ctl-sm"
                        data-sq-border="solid"
                        className="h-7 px-2 inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--atr-divider)] bg-[var(--chip)] cursor-pointer t-cap"
                      >
                        <input
                          type="color"
                          value={site.draftContent.accentHex}
                          onChange={(e) => handleDraftPatch({ draftContent: { accentHex: e.target.value } })}
                          className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                        />
                        <span className="tabular-nums text-[var(--ink)]">{site.draftContent.accentHex}</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*,.heic,.heif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleLogoUpload(file);
                        }}
                      />
                      <Button
                        type="button"
                        tone="soft"
                        size="sm"
                        leading={<Upload size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        {L('Upload Logo', 'Charger logo', 'رفع الشعار')}
                      </Button>
                    </div>
                  </div>
                </div>

                <SettingsAccordionRow
                  id="contact_social"
                  icon={<PhoneCall size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={wsStrings.studioContactLinksTitle}
                  summary={site.settings.phone || site.settings.addressFr || '/s/' + site.slug}
                  isExpanded={brandAccordion.isExpanded('contact_social')}
                  onToggle={brandAccordion.toggle}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      label={L('Phone', 'Téléphone', 'رقم الهاتف')}
                      value={site.settings.phone || ''}
                      onChange={(val) => handleDraftPatch({ settings: { phone: val } })}
                    />
                    <LabelInput
                      label="WhatsApp"
                      value={site.settings.whatsapp || ''}
                      onChange={(val) => handleDraftPatch({ settings: { whatsapp: val } })}
                    />
                    <LabelInput
                      label={L('Address (FR)', 'Adresse (FR)', 'العنوان (FR)')}
                      value={site.settings.addressFr || ''}
                      onChange={(val) => handleDraftPatch({ settings: { addressFr: val } })}
                    />
                    <LabelInput
                      label={L('Address (AR)', 'Adresse (AR)', 'العنوان (AR)')}
                      value={site.settings.addressAr || ''}
                      onChange={(val) => handleDraftPatch({ settings: { addressAr: val } })}
                    />
                    {SOCIAL_PLATFORM_REGISTRY.map((platform) => (
                      <LabelInput
                        key={platform.key}
                        label={platform.label}
                        placeholder={platform.placeholder}
                        value={site.settings.socialLinks?.[platform.key] || ''}
                        onChange={(val) =>
                          handleDraftPatch({
                            settings: {
                              socialLinks: {
                                [platform.key]: val,
                              },
                            },
                          })
                        }
                      />
                    ))}
                  </div>
                </SettingsAccordionRow>
              </div>
            )}

            {(designSubTab === 'theme' || designSubTab === 'modules' || designSubTab === 'content') && (
              <React.Suspense fallback={<WebsiteStudioTabSkeleton tab="design" />}>
                <ModularDesignControls
                  site={site}
                  businessName={currentBusiness.displayName || currentBusiness.name}
                  accountId={currentBusiness.accountId}
                  branchId={mainBranch?.id}
                  category={category}
                  language={language}
                  erpStaff={staffList}
                  sectionMode={designSubTab}
                  contentJumpTarget={contentJumpTarget}
                  onOpenContentForSection={handleJumpToSectionEditor}
                  onPatchDraft={handleDraftPatch}
                  onNotifyToast={(opts) =>
                    showToast({
                      type: opts.type,
                      title: opts.title,
                      message: opts.message || '',
                    })
                  }
                />
              </React.Suspense>
            )}
          </ScreenPod>

          <WebsitePreviewStudio
            site={previewSite || site}
            businessName={currentBusiness.displayName || currentBusiness.name}
            publicSiteUrl={publicSiteUrl}
            hasUnpublishedChanges={hasUnpublishedChanges}
            language={language}
            onInspectPreviewDrawer={(el) => {
              drawerOpenerRef.current = el || null;
              setIsPreviewDrawerOpen(true);
            }}
            onInspectCatalogItem={(item, el) => {
              drawerOpenerRef.current = el || null;
              setInspectedCatalogId(item.id);
            }}
            onJumpToCatalog={handleJumpToSectionEditor}
            onFillSectionSample={handleFillSectionSample}
            onFillAllEmptySections={handleFillAllEmptySections}
          />
        </div>
      )}

      {/* 5. TAB 3: CATALOG & PHOTO SHOWCASE (100% KINETIC STAGE PARITY) */}
      {displayTab === 'catalog' && (
        <div data-guide-target="website-catalog" className="flex flex-col gap-5">
          {(() => {
            const syncCfg = getSiteSyncConfig(site);
            return (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] [--sq-stroke:var(--atr-divider)] flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-3">
                    <Toggle
                      checked={syncCfg.autoSyncCatalog}
                      onCheckedChange={(checked) => handleUpdateSyncConfig({ autoSyncCatalog: checked })}
                      aria-label={L('Auto-sync prices & catalog', 'Synchro auto prix & catalogue', 'مزامنة الأسعار والكتالوج تلقائياً')}
                    />
                    <div>
                      <div className="t-small font-semibold text-[var(--ink)]">
                        {L('Auto-sync prices & catalog', 'Synchro auto prix & catalogue', 'مزامنة الأسعار والكتالوج تلقائياً')}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {syncCfg.autoSyncCatalog
                          ? L('Price edits push live immediately; design stays gated by Publish.', 'Prix mis à jour en direct ; design soumis à Publication.', 'الأسعار تتحدث مباشرة والتصميم ينتظر النشر.')
                          : L('Paused: storefront keeps last synced prices & stays orderable.', 'En pause : derniers prix figés, articles toujours commandables.', 'متوقفة: تبقى آخر الأسعار متاحة للطلب.')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Toggle
                      checked={syncCfg.syncLiveStock}
                      disabled={!syncCfg.autoSyncCatalog}
                      onCheckedChange={(checked) => handleUpdateSyncConfig({ syncLiveStock: checked })}
                      aria-label={L('Sync & show live stock', 'Afficher le stock en direct', 'مزامنة وعرض المخزون المباشر')}
                    />
                    <div>
                      <div className="t-small font-semibold text-[var(--ink)]">
                        {L('Sync & show live stock', 'Afficher le stock en direct', 'مزامنة وعرض المخزون المباشر')}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {syncCfg.syncLiveStock
                          ? L('Enforce stock limits and show availability badges.', 'Appliquer les limites de stock et afficher la disponibilité.', 'تطبيق حدود المخزون وعرض حالة التوفر.')
                          : L('Hide stock counts and keep items orderable.', 'Masquer les quantités et garder la commande active.', 'إخفاء كمية المخزون وإبقاء الطلب متاحاً.')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          <ScreenPod podRole="list">
            <ScreenCollectionToolbar
              title={L('Live ERP Storefront Catalog', 'Catalogue Vitrine Synchronisé ERP', 'الكتالوج المتزامن مع النظام')}
              liveRegionText={`${filteredCatalog.length} ${L('catalog items', 'articles', 'عنصر')}`}
              language={language}
              searchQuery={catalogSearch}
              onSearchChange={setCatalogSearch}
              searchPlaceholder={L('Search items, table...', 'Rechercher un article...', 'ابحث عن منتج أو خدمة...')}
              statusValue={catalogVisFilter}
              onStatusChange={(v) => setCatalogVisFilter(v as 'all' | 'visible' | 'hidden')}
              statusOptions={[
                { value: 'all', label: L('All', 'Tous', 'الكل'), count: site.catalogItems.length },
                { value: 'visible', label: L('Visible', 'Visibles', 'ظاهرة'), count: visibleCatalogCount },
                {
                  value: 'hidden',
                  label: L('Hidden', 'Masqués', 'مخفية'),
                  count: site.catalogItems.length - visibleCatalogCount,
                },
              ]}
              hasActiveAdvancedFilters={catalogSourceFilter !== 'all' || catalogStockFilter !== 'all' || catalogPriceFilter !== 'all'}
              activeFiltersCount={catalogFilterChips.length}
              isFilterModalOpen={isCatalogFilterModalOpen}
              filterButtonRef={catalogFilterBtnRef}
              onToggleFilterModal={() => setIsCatalogFilterModalOpen((p) => !p)}
              viewMode={catalogViewMode}
              onViewModeChange={(m) => setCatalogViewMode(m === 'grid' ? 'grid' : 'list')}
              onViewTransitionSettle={catalogViewTransition.notifySettled}
              showViewToggle
              onExport={handleExportCatalogCsv}
              activeChips={catalogFilterChips}
              onResetAllFilters={() => {
                setCatalogSearch('');
                setCatalogVisFilter('all');
                setCatalogSourceFilter('all');
                setCatalogStockFilter('all');
                setCatalogPriceFilter('all');
              }}
              extraTrailingControls={
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="solid"
                  onClick={handleResyncCatalog}
                  className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title={L('Sync ERP', 'Synchro ERP', 'تحديث الأسعار')}
                  aria-label={L('Sync ERP', 'Synchro ERP', 'تحديث الأسعار')}
                >
                  <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className={isResyncingCatalog ? 'animate-spin' : ''} />
                </button>
              }
            />

            <KineticFilterModal
              isOpen={isCatalogFilterModalOpen}
              onClose={() => setIsCatalogFilterModalOpen(false)}
              triggerRef={catalogFilterBtnRef}
              language={language}
              displayCount={filteredCatalog.length}
              entityPluralLabel={L('catalog items', 'articles', 'عناصر')}
              hasActiveFilters={catalogFilterChips.length > 0}
              onResetFilters={() => {
                setCatalogSourceFilter('all');
                setCatalogStockFilter('all');
                setCatalogPriceFilter('all');
              }}
              sections={catalogFilterSections}
            />

            {catalogViewTransition.isSwitching ? (
              <WebsiteStudioTabSkeleton tab="catalog" />
            ) : mountStage ? (
              <KineticCollectionStage<SiteCatalogItem>
                items={filteredCatalog}
                keyExtractor={extractCatalogItemId}
                columns={catalogColumns}
                getRowData={getCatalogRowData}
                viewMode={displayCatalogViewMode}
                filterKey={`${catalogVisFilter}|${catalogSourceFilter}|${catalogStockFilter}|${deferredCatalogSearch}|${catalogSortBy}|${catalogSortDir}`}
                expandedIds={expandedCatalogIds}
                selectedIds={selectedCatalogIds}
                openItemId={inspectedCatalogId}
                sortBy={catalogSortBy}
                sortDir={catalogSortDir}
                language={language}
                ariaLabel={L('Storefront catalog collection', 'Catalogue vitrine', 'كتالوج الموقع')}
                scrollContainerRef={catalogScrollRef}
                onPruneSelection={(hiddenIds) => {
                  setSelectedCatalogIds((prev) => {
                    const next = new Set(prev);
                    hiddenIds.forEach((id) => next.delete(id));
                    return next;
                  });
                }}
                onToggleSelectAll={() => {
                  setSelectedCatalogIds((prev) =>
                    prev.size === filteredCatalog.length && filteredCatalog.length > 0
                      ? new Set()
                      : new Set(filteredCatalog.map((c) => c.id))
                  );
                }}
                onToggleSort={(col) => {
                  if (catalogSortBy === col) setCatalogSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  else {
                    setCatalogSortBy(col);
                    setCatalogSortDir('asc');
                  }
                }}
                onSelectRow={handleSelectCatalogRow}
                onToggleExpand={(id) =>
                  setExpandedCatalogIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onOpenDetails={(id, opener) => {
                  drawerOpenerRef.current = opener || null;
                  setInspectedCatalogId(id);
                }}
                getFanActions={(item): KineticRowFanAction[] => [
                  {
                    id: 'inspect',
                    label: L('Details', 'Détails', 'التفاصيل'),
                    icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      e.stopPropagation();
                      drawerOpenerRef.current = e.currentTarget;
                      setInspectedCatalogId(item.id);
                    },
                  },
                  {
                    id: 'toggle',
                    label: item.isVisible
                      ? L('Hide on site', 'Masquer du site', 'إخفاء')
                      : L('Show on site', 'Afficher sur le site', 'إظهار'),
                    icon: item.isVisible ? <EyeOff size={16} strokeWidth={2} aria-hidden="true" /> : <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      e.stopPropagation();
                      handleToggleCatalogVisibility(item);
                    },
                  },
                  {
                    id: 'toggle-sync',
                    label:
                      item.syncEnabled === false
                        ? L('Resume sync', 'Reprendre synchro', 'استئناف المزامنة')
                        : L('Pause sync (freeze)', 'Figer prix/stock', 'تجميد السعر والمخزون'),
                    icon: item.syncEnabled === false ? <Unlock size={16} strokeWidth={2} aria-hidden="true" /> : <Lock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => {
                      e.stopPropagation();
                      handleToggleCatalogItemSync(item);
                    },
                  },
                ]}
                getDetailActions={(item): KineticDetailAction[] => [
                  {
                    id: 'inspect',
                    label: L('Open Drawer', 'Ouvrir fiche', 'فتح التفاصيل'),
                    icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => {
                      drawerOpenerRef.current = document.activeElement as HTMLElement | null;
                      setInspectedCatalogId(item.id);
                    },
                  },
                  {
                    id: 'toggle',
                    label: item.isVisible
                      ? L('Hide Item', 'Masquer', 'إخفاء')
                      : L('Make Visible', 'Rendre visible', 'إظهار'),
                    icon: item.isVisible ? <EyeOff size={16} strokeWidth={2} aria-hidden="true" /> : <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleToggleCatalogVisibility(item),
                  },
                  {
                    id: 'toggle-sync',
                    label:
                      item.syncEnabled === false
                        ? L('Resume Live Sync', 'Reprendre synchro', 'استئناف المزامنة')
                        : L('Freeze Item Sync', 'Figer cet article', 'تجميد هذا العنصر'),
                    icon: item.syncEnabled === false ? <Unlock size={16} strokeWidth={2} aria-hidden="true" /> : <Lock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleToggleCatalogItemSync(item),
                  },
                ]}
                emptyState={
                  site.catalogItems.length === 0 ? (
                    <EmptyState
                      variant="island"
                      icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No ERP Catalog Items Found Yet', 'Aucun élément ERP synchronisé', 'لا توجد عناصر متزامنة بعد')}
                      description={L(
                        'Add products, services, plans, courses, or rentable units in your ERP or run a live resync.',
                        'Ajoutez des produits ou services dans votre ERP puis lancez une synchronisation.',
                        'أضف منتجات أو خدمات في النظام ثم قم بالمزامنة الفورية.'
                      )}
                      primaryAction={{
                        label: L('Resync ERP Now', 'Synchroniser ERP', 'مزامنة الآن'),
                        onClick: handleResyncCatalog,
                      }}
                    />
                  ) : (
                    <EmptyState
                      variant="island"
                      icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No Catalog Items Match Filters', 'Aucun article correspondant', 'لا توجد نتائج مطابقة')}
                      description={L(
                        'Reset your search or visibility filters to display all synced items.',
                        'Réinitialisez la recherche ou les filtres pour afficher tout le catalogue.',
                        'أعد ضبط الفلاتر لعرض جميع العناصر.'
                      )}
                      primaryAction={{
                        label: L('Reset Filters', 'Réinitialiser', 'إعادة الضبط'),
                        onClick: () => {
                          setCatalogSearch('');
                          setCatalogVisFilter('all');
                          setCatalogSourceFilter('all');
                          setCatalogStockFilter('all');
                        },
                      }}
                    />
                  )
                }
              />
            ) : catalogViewMode === 'grid' ? (
              <SkeletonCardGrid count={6} />
            ) : (
              <SkeletonTable rowCount={5} showHeaderControls={false} />
            )}

            <KineticFloatingBulkBar
              selectedCount={selectedCatalogIds.size}
              language={language}
              actions={catalogBulkActions}
              onExport={handleExportCatalogCsv}
              onClear={() => setSelectedCatalogIds(new Set())}
            />
          </ScreenPod>

          {/* Website-Only Photo Showcase Pod */}
          {!template.isRegulatedLight && (
            <ScreenPod>
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2.5">
                  <div
                    data-sq="tile"
                    data-sq-border="none"
                    className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] grid place-items-center shrink-0"
                  >
                    <ImageIcon size={20} strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <h3 className="t-pod text-[var(--ink)]">
                    {L('Website Photo Showcase', 'Galerie Photos Vitrine (Site uniquement)', 'معرض صور الموقع')}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-[170px]">
                    <LabelInput
                      label=""
                      value={newShowcaseTitle}
                      onChange={setNewShowcaseTitle}
                      placeholder={L('Caption / Title', 'Titre photo', 'عنوان الصورة')}
                      height={36}
                    />
                  </div>
                  <div className="w-[115px]">
                    <LabelInput
                      type="number"
                      label=""
                      value={newShowcasePriceDzd}
                      onChange={setNewShowcasePriceDzd}
                      placeholder="DZD"
                      height={36}
                    />
                  </div>
                  <input
                    ref={showcaseInputRef}
                    type="file"
                    accept="image/*,.heic,.heif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleShowcaseUpload(file);
                    }}
                  />
                  <Button
                    type="button"
                    tone="accent"
                    size="sm"
                    leading={<Upload size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => showcaseInputRef.current?.click()}
                  >
                    {L('Add Photo', 'Ajouter photo', 'إضافة صورة')}
                  </Button>
                </div>
              </div>

              {site.showcaseItems.length === 0 ? (
                <KineticEmptyStateMotion motionKey="showcase_empty">
                  <EmptyState
                    variant="island"
                    icon={<ImageIcon size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('Showcase Gallery is Empty', 'Aucune photo en vitrine', 'معرض الصور فارغ')}
                    description={L(
                      'Upload high-resolution JPG, PNG, or HEIC photos to enrich your public website hero and gallery.',
                      'Ajoutez des photos JPG, PNG ou HEIC pour illustrer votre site vitrine.',
                      'ارفع صور منتجاتك أو مساحتك لإثراء واجهة الموقع.'
                    )}
                    primaryAction={{
                      label: L('Upload Showcase Photo', 'Ajouter une photo', 'رفع صورة'),
                      onClick: () => showcaseInputRef.current?.click(),
                    }}
                  />
                </KineticEmptyStateMotion>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                  {site.showcaseItems.map((sh) => (
                    <div
                      key={sh.id}
                      data-sq="card"
                      data-sq-border="solid"
                      className="bg-[var(--card)] overflow-hidden flex flex-col group"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-black/5">
                        <img
                          src={sh.photoUrl}
                          alt={sh.titleFr}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="t-small font-semibold truncate">{sh.titleFr}</div>
                          {sh.priceCentimes !== null && sh.priceCentimes !== undefined && (
                            <div className="t-cap text-[var(--muted)] tabular-nums">
                              {centimesToDzd(sh.priceCentimes).toLocaleString()} DZD
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = websiteService.removeShowcaseItem(site.id, sh.id);
                            if (updated) setSite(updated);
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          aria-label={`Remove ${sh.titleFr}`}
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScreenPod>
          )}
        </div>
      )}

      {/* 6. TAB 4: BOITE DEMANDES & INSCRIPTIONS / INBOX */}
      {displayTab === 'inbox' && (
        <div data-guide-target="website-inbox" className="space-y-5">
          <TabTransitionPanel
            isSwitching={inboxOfferingTransition.isSwitching}
            revealKey={inboxOfferingTransition.revealKey}
            skeleton={<WebsiteStudioTabSkeleton tab="catalog" />}
          >
          {/* Offering Breakdown Pod when user picks Services / Products / Courses / Equipment */}
          {supportsInscriptionsMerge &&
            (displayInboxOffering === 'services' ||
              displayInboxOffering === 'products' ||
              displayInboxOffering === 'courses' ||
              displayInboxOffering === 'materials') && (
              <ScreenPod>
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="t-pod text-[var(--ink)]">
                    {displayInboxOffering === 'services'
                      ? L('Published Services & Coaching', 'Services & Coaching en ligne', 'الخدمات وبرامج التدريب')
                      : displayInboxOffering === 'products'
                      ? L('Products & Gear Offerings', 'Produits & Matériel en vitrine', 'المنتجات والمعدات')
                      : displayInboxOffering === 'courses'
                      ? L('Courses & Training Programs', 'Cours & Formations publiés', 'الدورات والتكوينات')
                      : L('Equipment & Activation Gear (PLV)', 'Matériel & Équipements PLV', 'المعدات والتجهيزات')}
                  </h3>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--chip)] text-[var(--ink)] t-small font-semibold tabular-nums">
                    {filteredInboxCatalogItems.length}
                  </span>
                </div>

                {filteredInboxCatalogItems.length === 0 ? (
                  <EmptyState
                    variant="compact"
                    icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No items in this category yet', 'Aucun article dans cette catégorie', 'لا توجد عناصر في هذا القسم')}
                    description={L(
                      'Add items in ERP inventory/services and run Sync ERP to display them here.',
                      'Ajoutez des articles côté ERP puis synchronisez le catalogue.',
                      'أضف عناصر في النظام ثم قم بمزامنة الكتالوج.'
                    )}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredInboxCatalogItems.map((item) => (
                      <div
                        key={item.id}
                        data-sq="card"
                        data-sq-border="solid"
                        className="p-3.5 bg-[var(--card)] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="t-small font-semibold text-[var(--ink)] truncate">
                            {isAr && item.titleAr ? item.titleAr : item.titleFr}
                          </div>
                          {item.descFr && (
                            <p className="t-cap text-[var(--muted)] line-clamp-2">{item.descFr}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="t-small font-semibold text-[var(--brand-text)] tabular-nums">
                              {item.priceOnRequest
                                ? L('On request', 'Sur devis', 'عند الطلب')
                                : `${centimesToDzd(item.priceCentimes).toLocaleString()} DZD`}
                            </span>
                            {item.stockQty !== null && item.stockQty !== undefined && (
                              <span className="t-cap text-[var(--muted)] tabular-nums">
                                · {L('Stock', 'Stock', 'المخزون')}: {item.stockQty}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              item.isVisible
                                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {item.isVisible ? L('Visible', 'Visible', 'ظاهر') : L('Hidden', 'Masqué', 'مخفي')}
                          </span>
                          {!isScopedInboxOnly && (
                            <button
                              type="button"
                              onClick={() => handleToggleCatalogVisibility(item)}
                              className="t-cap font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                            >
                              {item.isVisible ? L('Hide', 'Masquer', 'إخفاء') : L('Show', 'Afficher', 'إظهار')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScreenPod>
            )}

          {/* Integrated Vertical Inscriptions Panels */}
          {category === 'membership_session' &&
            (displayInboxOffering === 'all' || displayInboxOffering === 'plans') && (
              <WebsiteMembershipInscriptionsPanel onAddLead={onAddLead} />
            )}

          {category === 'education_cohort' &&
            (displayInboxOffering === 'all' || displayInboxOffering === 'admissions') && (
              <WebsiteEducationAdmissionsPanel />
            )}

          {category === 'project_milestone' &&
            (displayInboxOffering === 'all' || displayInboxOffering === 'talents') && (
              <WebsiteProjectTalentSignupPanel />
            )}
          </TabTransitionPanel>

          {/* Website Online Submissions Inbox */}
          <ScreenPod podRole="list">
            <ScreenCollectionToolbar
              title={L('Online Orders & Submissions Inbox', 'Boîte Demandes & Commandes Web', 'صندوق الطلبات والاستفسارات')}
              liveRegionText={`${filteredSubmissions.length} ${L('submissions', 'demandes', 'طلب')}`}
              language={language}
              searchQuery={inboxSearch}
              onSearchChange={setInboxSearch}
              searchPlaceholder={L('Search ref, customer, phone...', 'Rechercher réf, client, tél...', 'ابحث بالمرجع، الاسم، الهاتف...')}
              statusValue={statusFilter}
              onStatusChange={(v) => setStatusFilter(v as WebsiteSubmissionStatus | 'all')}
              statusOptions={[
                { value: 'all', label: L('All', 'Toutes', 'الكل'), count: submissions.length },
                {
                  value: 'new',
                  label: L('New', 'Nouvelles', 'جديدة'),
                  count: submissions.filter((s) => s.status === 'new').length,
                },
                {
                  value: 'confirmed',
                  label: L('Confirmed', 'Confirmées', 'مؤكدة'),
                  count: submissions.filter((s) => s.status === 'confirmed').length,
                },
                {
                  value: 'converted',
                  label: L('Converted', 'Converties', 'محولة'),
                  count: submissions.filter((s) => s.status === 'converted').length,
                },
              ]}
              hasActiveAdvancedFilters={
                (supportsInscriptionsMerge && inboxOfferingFilter !== 'all') ||
                kindFilter !== 'all' ||
                deliveryFilter !== 'all' ||
                paymentFilter !== 'all'
              }
              activeFiltersCount={inboxFilterChips.length}
              isFilterModalOpen={isInboxFilterModalOpen}
              filterButtonRef={inboxFilterBtnRef}
              onToggleFilterModal={() => setIsInboxFilterModalOpen((p) => !p)}
              viewMode={inboxViewMode}
              onViewModeChange={(m) => setInboxViewMode(m === 'grid' ? 'grid' : 'list')}
              onViewTransitionSettle={inboxViewTransition.notifySettled}
              showViewToggle
              onExport={handleExportInboxCsv}
              activeChips={inboxFilterChips}
              extraTrailingControls={
                !isScopedInboxOnly ? (
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="solid"
                    onClick={() => handleCopyLink(publicSiteUrl)}
                    className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    title={L('Copy Public Link', 'Copier lien public', 'نسخ الرابط العام')}
                    aria-label={L('Copy Public Link', 'Copier lien public', 'نسخ الرابط العام')}
                  >
                    <Copy size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : undefined
              }
              onResetAllFilters={() => {
                setInboxSearch('');
                setStatusFilter('all');
                setKindFilter('all');
                setDeliveryFilter('all');
                setPaymentFilter('all');
                setInboxOfferingFilter('all');
              }}
            />

            <KineticFilterModal
              isOpen={isInboxFilterModalOpen}
              onClose={() => setIsInboxFilterModalOpen(false)}
              triggerRef={inboxFilterBtnRef}
              language={language}
              displayCount={filteredSubmissions.length}
              entityPluralLabel={L('submissions', 'demandes', 'طلبات')}
              hasActiveFilters={inboxFilterChips.length > 0}
              onResetFilters={() => {
                setKindFilter('all');
                setDeliveryFilter('all');
                setPaymentFilter('all');
                setInboxOfferingFilter('all');
              }}
              sections={inboxFilterSections}
            />

            {inboxViewTransition.isSwitching ? (
              <WebsiteStudioTabSkeleton tab="inbox" />
            ) : mountStage ? (
              <KineticCollectionStage<SiteSubmissionRecord>
                items={filteredSubmissions}
                keyExtractor={extractSubmissionId}
                columns={inboxColumns}
                getRowData={getSubmissionRowData}
                viewMode={displayInboxViewMode}
                filterKey={`${inboxOfferingFilter}|${statusFilter}|${kindFilter}|${deliveryFilter}|${paymentFilter}|${deferredInboxSearch}|${inboxSortBy}|${inboxSortDir}`}
                expandedIds={expandedSubmissionIds}
                selectedIds={selectedSubmissionIds}
                openItemId={inspectedSubmissionId}
                sortBy={inboxSortBy}
                sortDir={inboxSortDir}
                language={language}
                ariaLabel={L('Website orders inbox collection', 'Boîte demandes web', 'طلبات الموقع')}
                scrollContainerRef={inboxScrollRef}
                onPruneSelection={(hiddenIds) => {
                  setSelectedSubmissionIds((prev) => {
                    const next = new Set(prev);
                    hiddenIds.forEach((id) => next.delete(id));
                    return next;
                  });
                }}
                onToggleSelectAll={() => {
                  setSelectedSubmissionIds((prev) =>
                    prev.size === filteredSubmissions.length && filteredSubmissions.length > 0
                      ? new Set()
                      : new Set(filteredSubmissions.map((s) => s.id))
                  );
                }}
                onToggleSort={(col) => {
                  if (inboxSortBy === col) setInboxSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  else {
                    setInboxSortBy(col);
                    setInboxSortDir('desc');
                  }
                }}
                onSelectRow={handleSelectInboxRow}
                onToggleExpand={(id) =>
                  setExpandedSubmissionIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onOpenDetails={(id, opener) => {
                  drawerOpenerRef.current = opener || null;
                  setInspectedSubmissionId(id);
                }}
                getFanActions={(sub): KineticRowFanAction[] => {
                  const actions: KineticRowFanAction[] = [
                    {
                      id: 'inspect',
                      label: L('Open Drawer', 'Ouvrir fiche', 'فتح التفاصيل'),
                      icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e) => {
                        e.stopPropagation();
                        drawerOpenerRef.current = e.currentTarget;
                        setInspectedSubmissionId(sub.id);
                      },
                    },
                  ];
                  if (sub.status === 'new') {
                    actions.push({
                      id: 'accept',
                      label: L('Accept & Deduct Stock', 'Accepter & Déduire Stock', 'قبول وخصم'),
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e) => {
                        e.stopPropagation();
                        void handleAcceptSubmission(sub);
                      },
                    });
                  }
                  if (sub.status !== 'converted' && sub.status !== 'rejected') {
                    actions.push({
                      id: 'convert',
                      label: L('Convert to ERP', 'Convertir en ERP', 'تحويل للنظام'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: (e) => {
                        e.stopPropagation();
                        void handleConvertSubmissionToErp(sub);
                      },
                    });
                  }
                  return actions;
                }}
                getDetailActions={(sub): KineticDetailAction[] => {
                  const actions: KineticDetailAction[] = [
                    {
                      id: 'inspect',
                      label: L('Details', 'Fiche complète', 'التفاصيل'),
                      icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        drawerOpenerRef.current = document.activeElement as HTMLElement | null;
                        setInspectedSubmissionId(sub.id);
                      },
                    },
                  ];
                  if (sub.status === 'new') {
                    actions.push({
                      id: 'accept',
                      label: L('Accept & Deduct', 'Accepter & Stock', 'قبول وخصم'),
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => void handleAcceptSubmission(sub),
                    });
                  }
                  if (sub.status !== 'converted' && sub.status !== 'rejected') {
                    actions.push({
                      id: 'convert',
                      label: L('Convert ERP', 'Convertir ERP', 'تحويل للنظام'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => void handleConvertSubmissionToErp(sub),
                    });
                  }
                  return actions;
                }}
                emptyState={
                  submissions.length === 0 ? (
                    <EmptyState
                      variant="island"
                      icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No Online Orders or Inquiries Yet', 'Aucune demande reçue pour le moment', 'لا توجد طلبات واردة بعد')}
                      description={L(
                        'Share your storefront link or countertop QR code with customers to start receiving online orders and booking requests.',
                        'Partagez le lien de votre site ou votre QR comptoir pour recevoir vos premières commandes en ligne.',
                        'شارك رابط موقعك أو رمز QR لاستقبال الطلبات والحجوزات عبر الإنترنت.'
                      )}
                      primaryAction={{
                        label: L('Copy Public Site Link', 'Copier le lien du site', 'نسخ رابط الموقع'),
                        onClick: () => handleCopyLink(publicSiteUrl),
                      }}
                      secondaryAction={
                        !isScopedInboxOnly
                          ? {
                              label: L('Show QR & Preview', 'Afficher QR & Aperçu', 'عرض QR والمعاينة'),
                              onClick: () => setActiveTab('overview'),
                            }
                          : undefined
                      }
                    />
                  ) : (
                    <EmptyState
                      variant="island"
                      icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No Submissions Match Active Filters', 'Aucune demande correspondante', 'لا توجد طلبات مطابقة')}
                      description={L(
                        'Clear status filters or search text to view all incoming website submissions.',
                        'Réinitialisez vos filtres pour afficher toutes les demandes web.',
                        'أعد ضبط المرشحات لعرض كافة الطلبات.'
                      )}
                      primaryAction={{
                        label: L('Reset Filters', 'Réinitialiser filtres', 'إعادة الضبط'),
                        onClick: () => {
                          setInboxSearch('');
                          setStatusFilter('all');
                          setKindFilter('all');
                          setDeliveryFilter('all');
                          setPaymentFilter('all');
                          setInboxOfferingFilter('all');
                        },
                      }}
                    />
                  )
                }
              />
            ) : inboxViewMode === 'grid' ? (
              <SkeletonCardGrid count={6} />
            ) : (
              <SkeletonTable rowCount={5} showHeaderControls={false} />
            )}

            <KineticFloatingBulkBar
              selectedCount={selectedSubmissionIds.size}
              language={language}
              actions={inboxBulkActions}
              onExport={handleExportInboxCsv}
              onClear={() => setSelectedSubmissionIds(new Set())}
            />
          </ScreenPod>
        </div>
      )}

      {/* 7. TAB 5: ANALYTICS STUDIO */}
      {displayTab === 'analytics' && (
        <div data-guide-target="website-analytics" className="flex flex-col gap-4">
          <ScreenPod className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <h2 className="t-pod text-[var(--ink)]">
                {L('Storefront Engagement & Conversion Metrics', 'Statistiques de visite & Engagement', 'إحصائيات الزيارات والتفاعل')}
              </h2>
              <Button
                type="button"
                tone="soft"
                size="sm"
                leading={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => handleCopyLink(publicSiteUrl)}
              >
                {L('Share Site Link', 'Partager le lien', 'مشاركة الرابط')}
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: L('Page Views', 'Vues page', 'المشاهدات'), val: site.analytics.views, icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" /> },
                { label: L('Shares', 'Partages', 'المشاركات'), val: site.analytics.shares, icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" /> },
                { label: L('Submissions', 'Demandes reçues', 'الطلبات'), val: site.analytics.submissions, icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" /> },
                { label: L('WhatsApp Clicks', 'Clics WhatsApp', 'نقرات واتساب'), val: site.analytics.whatsappClicks, icon: <MousePointerClick size={20} strokeWidth={1.8} aria-hidden="true" /> },
                { label: L('Call Clicks', 'Clics Appel', 'نقرات الاتصال'), val: site.analytics.callClicks, icon: <PhoneCall size={20} strokeWidth={1.8} aria-hidden="true" /> },
              ].map((stat) => (
                <div
                  key={stat.label}
                  data-sq="card"
                  data-sq-border="solid"
                  className="p-4 bg-[var(--card)] flex flex-col justify-between gap-2 min-h-[116px]"
                >
                  <div className="flex items-center justify-between gap-2 text-[var(--muted)]">
                    <span className="t-cap truncate">{stat.label}</span>
                    <span className="text-[var(--brand-text)] shrink-0">{stat.icon}</span>
                  </div>
                  <SpringNumber
                    value={stat.val}
                    className="t-kpi-m font-semibold tabular-nums text-[var(--ink)]"
                  />
                </div>
              ))}
            </div>

            {totalAnalyticsTraffic === 0 && (
              <KineticEmptyStateMotion motionKey="analytics_zero_traffic">
                <EmptyState
                  variant="island"
                  icon={<Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No Visitor Traffic Recorded Yet', 'Aucune visite enregistrée pour l’instant', 'لا توجد زيارات مسجلة بعد')}
                  description={L(
                    'Publish your storefront and share your direct URL or print the countertop QR code to start measuring customer visits and UTM attribution.',
                    'Publiez votre vitrine et partagez le lien ou imprimez votre QR code pour suivre les visites et conversions.',
                    'انشر موقعك وشارك الرابط أو اطبع رمز QR لبدء قياس الزيارات والطلبات.'
                  )}
                  primaryAction={{
                    label: L('Copy & Share Link', 'Copier & Partager', 'نسخ ومشاركة الرابط'),
                    onClick: () => handleCopyLink(publicSiteUrl),
                  }}
                  secondaryAction={{
                    label: L('Download QR PNG', 'Télécharger QR', 'تحميل QR'),
                    onClick: () => void handleDownloadQrPng(),
                  }}
                />
              </KineticEmptyStateMotion>
            )}
          </ScreenPod>

          <ScreenPod>
            <h3 className="t-pod text-[var(--ink)] px-1">
              {L('Campaign & UTM Traffic Sources', 'Sources de trafic UTM & Campagnes', 'مصادر الزيارات والحملات')}
            </h3>
            {utmEntries.length === 0 ? (
              <KineticEmptyStateMotion motionKey="analytics_utm_empty">
                <EmptyState
                  variant="compact"
                  icon={<BarChart2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No UTM campaigns detected yet', 'Aucune campagne UTM détectée', 'لا توجد حملات UTM بعد')}
                  description={L(
                    'Append ?utm_source=instagram or ?utm_source=facebook to your storefront link to compare social ad ROI.',
                    'Ajoutez ?utm_source=instagram ou facebook à votre lien pour comparer vos sources.',
                    'أضف ?utm_source=instagram لقياس أداء الحملات.'
                  )}
                />
              </KineticEmptyStateMotion>
            ) : (
              <div data-sq="card" data-sq-border="solid" className="bg-[var(--card)] divide-y divide-[var(--atr-divider)]">
                {utmEntries.map(([source, count]) => (
                  <div key={source} className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="t-small font-semibold">{source}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-small font-semibold tabular-nums">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ScreenPod>
        </div>
      )}
      </TabTransitionPanel>

      {/* 8. THREE SLIDE-IN INSPECTOR DRAWERS */}
      <SubmissionSlideOverInspector
        isOpen={Boolean(inspectedSubmission)}
        submission={inspectedSubmission}
        allSubmissions={filteredSubmissions}
        openerElement={drawerOpenerRef.current}
        language={language}
        onClose={() => setInspectedSubmissionId(null)}
        onSelectSubmission={(sub) => setInspectedSubmissionId(sub.id)}
        onAcceptAndDeduct={handleAcceptSubmission}
        onConvertToErp={handleConvertSubmissionToErp}
        onReject={handleRejectSubmission}
        onCopied={(txt) =>
          showToast({ type: 'success', title: L('Copied', 'Copié', 'تم النسخ'), message: txt })
        }
      />

      <CatalogItemSlideOverInspector
        isOpen={Boolean(inspectedCatalogItem)}
        item={inspectedCatalogItem}
        allItems={filteredCatalog}
        openerElement={drawerOpenerRef.current}
        language={language}
        onClose={() => setInspectedCatalogId(null)}
        onSelectItem={(item) => setInspectedCatalogId(item.id)}
        onToggleVisibility={handleToggleCatalogVisibility}
        onToggleSync={handleToggleCatalogItemSync}
        onUpdateOverrides={handleUpdateCatalogItemOverrides}
        onResyncErp={handleResyncCatalog}
      />

      <PreviewSlideOverInspector
        isOpen={isPreviewDrawerOpen}
        site={site}
        publicSiteUrl={publicSiteUrl}
        publicTrackUrl={publicTrackUrl}
        hasUnpublishedChanges={hasUnpublishedChanges}
        openerElement={drawerOpenerRef.current}
        language={language}
        onClose={() => setIsPreviewDrawerOpen(false)}
        onPublish={handlePublish}
        onRollbackVersion={handleRollbackVersion}
        onDownloadQrPng={() => void handleDownloadQrPng()}
        onCopied={(txt) =>
          showToast({ type: 'success', title: L('Copied', 'Copié', 'تم النسخ'), message: txt })
        }
      />
    </div>
  );
};
