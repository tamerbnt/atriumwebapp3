import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  Settings,
  Building2,
  Monitor,
  ShieldCheck,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Database,
  Cloud,
  RotateCw,
  Laptop,
  Download,
  HardDrive,
  Globe,
  Check,
  Sun,
  Moon,
  Palette,
  Layout,
  ChevronUp,
  History,
  Layers,
  Bell,
  Lock,
  Pencil,
  Shield,
  Rows2,
  Rows3,
  Rows4,
  Focus,
  Zap,
  RotateCcw,
  Volume2,
  VolumeX,
  BookOpen,
  Search,
  Blocks,
  UserCog,
  Mail,
  MessageCircle,
  MessageSquareText,
  MessageSquareOff,
  User,
} from 'lucide-react';
import { previewSoundLevel } from '../../utils/soundEngine';
import { resolveTransitionOrigin } from '../../utils/themeTransition';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentDevicesFromState,
  selectQuotasFromState,
  isSupabaseConfigured as checkSupabaseConfigured,
  showToast,
  validateBackupSnapshot,
  type BackupValidationResult,
} from '../../services/store';
import { useSyncLedgerSnapshot } from '../../lib/supabase/syncStatusStore';
import { decryptBackupJson, encryptBackupJson, isEncryptedBackupEnvelope } from '../../utils/backupCrypto';
import { getDefaultBrowserTerminalLabel, getOrCreateBrowserTerminalHardwareId } from '../../utils/terminalBinding';
import { resolveCategoryCapabilities } from '../../utils/categoryCapabilities';
import { computeCategoryBackupCounts, isSettingsTabVisibleForContext } from '../../utils/settingsPolicyResolver';
import {
  evaluateDynamicTenantEntitlement,
  getActiveBranches,
  getActiveBusinesses,
} from '../../utils/workspaceEngine';

import { AppPalette, AppThemeMode, BusinessCategory, SettingsTabId } from '../../types/index';
import { Modal } from '../ui/Modal';
import { AuditLogViewerModal } from '../modals/AuditLogViewerModal';
import { LabelInput } from '../ui/LabelInput';
import { Button, LiquidButton, Toggle, notifyModalValidationError } from '@/atrium/core';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { BeadTabs } from '../ui/live/BeadTabs';
import { LivePopoverPanel, popoverClasses } from '../ui/live/LivePopoverPanel';
import { Seek } from '../ui/Seek';
import { AtriumButton } from '../ui/AtriumButton';
import { t, getSystemDefaultLanguage } from '../../utils/i18n';
import { readUserMotionOverride } from '../../utils/motionCoordinator';
import { useSkeletonLoading } from '../../hooks/useSkeletonLoading';
import { SkeletonSettingsView } from '../ui/skeleton/StructuralSkeletons';
import { useTabTransition, preloadTabModule } from '../../hooks/useTabTransition';
import { TabTransitionPanel } from '../ui/skeleton/TabTransitionPanel';
import { SettingsTabSkeleton } from '../ui/skeleton/TabSkeletons';
import { SettingsAccordionRow, useSettingsExpandGroup } from './settings/SettingsAccordionRow';
import { searchSettingsEntries, type SettingsSearchEntry } from './settings/settingsSearchIndex';
const loadSettingsBusinessFiscalTab = () => import('./settings/SettingsBusinessFiscalTab');
const loadSettingsFormulesTab = () => import('./settings/SettingsFormulesTab');
const loadAutoIdPeripheralsPod = () => import('./settings/AutoIdPeripheralsPod');
const loadReminderEngineWorkspace = () => import('../common/reminders/ReminderEngineWorkspace');
const loadSecurityRbacWorkspace = () => import('../common/security/SecurityRbacWorkspace');
const loadSettingsGuideDocsTab = () => import('./settings/SettingsGuideDocsTab');
const loadSettingsModulesTab = () => import('./settings/SettingsModulesTab');
const loadSettingsRolesAccessTab = () => import('./settings/SettingsRolesAccessTab');
const loadSettingsEmailIntegrationsTab = () => import('./settings/SettingsEmailIntegrationsTab');
const loadSettingsMessagingTab = () => import('./settings/SettingsMessagingTab');
const loadSettingsProfileTab = () => import('./settings/SettingsProfileTab');
const loadSettingsPlanTab = () => import('./settings/SettingsPlanTab');

const SettingsBusinessFiscalTab = React.lazy(() =>
  loadSettingsBusinessFiscalTab().then((m) => ({ default: m.SettingsBusinessFiscalTab }))
);
const SettingsFormulesTab = React.lazy(() =>
  loadSettingsFormulesTab().then((m) => ({ default: m.SettingsFormulesTab }))
);
const AutoIdPeripheralsPod = React.lazy(() =>
  loadAutoIdPeripheralsPod().then((m) => ({ default: m.AutoIdPeripheralsPod }))
);
const ReminderEngineWorkspace = React.lazy(() =>
  loadReminderEngineWorkspace().then((m) => ({ default: m.ReminderEngineWorkspace }))
);
const SecurityRbacWorkspace = React.lazy(() =>
  loadSecurityRbacWorkspace().then((m) => ({ default: m.SecurityRbacWorkspace }))
);
const SettingsPlanTab = React.lazy(() =>
  loadSettingsPlanTab().then((m) => ({ default: m.SettingsPlanTab }))
);
const SettingsGuideDocsTab = React.lazy(() =>
  loadSettingsGuideDocsTab().then((m) => ({ default: m.SettingsGuideDocsTab }))
);
const SettingsModulesTab = React.lazy(() =>
  loadSettingsModulesTab().then((m) => ({ default: m.SettingsModulesTab }))
);
const SettingsRolesAccessTab = React.lazy(() =>
  loadSettingsRolesAccessTab().then((m) => ({ default: m.SettingsRolesAccessTab }))
);
const SettingsEmailIntegrationsTab = React.lazy(() =>
  loadSettingsEmailIntegrationsTab().then((m) => ({ default: m.SettingsEmailIntegrationsTab }))
);
const SettingsMessagingTab = React.lazy(() =>
  loadSettingsMessagingTab().then((m) => ({ default: m.SettingsMessagingTab }))
);
const SettingsProfileTab = React.lazy(() =>
  loadSettingsProfileTab().then((m) => ({ default: m.SettingsProfileTab }))
);

const SETTINGS_TAB_LOADERS: Partial<Record<SettingsTabId, () => Promise<unknown>>> = {
  profile: loadSettingsProfileTab,
  business_fiscal: loadSettingsBusinessFiscalTab,
  formules: loadSettingsFormulesTab,
  modules: loadSettingsModulesTab,
  roles_access: loadSettingsRolesAccessTab,
  integrations: loadSettingsEmailIntegrationsTab,
  messaging: loadSettingsMessagingTab,
  reminders: loadReminderEngineWorkspace,
  security_rbac: loadSecurityRbacWorkspace,
  license: loadSettingsPlanTab,
  branches_devices: loadAutoIdPeripheralsPod,
  guide: loadSettingsGuideDocsTab,
};
import {
  getEffectivePermissionContext,
  getScreenAccessMode,
} from '../../utils/routePermissions';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../utils/staffRules';
import { isPhase2_5Enabled } from '../../config/featureFlags';

const SettingsBackupStatsGrid: React.FC<{
  businessesCount: number;
  branchesCount: number;
  language: 'en' | 'fr' | 'ar';
}> = React.memo(({ businessesCount, branchesCount, language }) => {
  const counts = useAtriumSelector(
    (s) => {
      const biz = selectCurrentBusinessFromState(s);
      return computeCategoryBackupCounts(s, s.currentBusinessId, biz?.category);
    },
    shallowEqualObjects
  );

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-[var(--card-gap,12px)]">
      <div data-sq="card" className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
        <span className="t-small text-[var(--muted)] block">
          {language === 'ar' ? 'المنشآت' : language === 'fr' ? 'Entités' : 'Tenants'}
        </span>
        <span className="t-card text-[var(--ink)] block tabular-nums">
          {businessesCount} {language === 'ar' ? 'منشأة' : language === 'fr' ? 'Entreprise(s)' : `Business${businessesCount !== 1 ? 'es' : ''}`}
        </span>
        <span className="t-cap text-[var(--muted)] block tabular-nums">
          {branchesCount} {language === 'ar' ? 'فروع' : language === 'fr' ? 'Succursales' : 'Branches'}
        </span>
      </div>

      <div data-sq="card" className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
        <span className="t-small text-[var(--muted)] block">
          {language === 'ar' ? 'جهات الاتصال والعملاء' : language === 'fr' ? 'Contacts & Clients' : 'Contacts & Clients'}
        </span>
        <span className="t-card text-[var(--ink)] block tabular-nums">
          {counts.contactsCount} {language === 'ar' ? 'جهة اتصال' : language === 'fr' ? 'Contacts' : 'Contacts'}
        </span>
        <span className="t-cap text-[var(--muted)] block">
          {language === 'ar' ? 'حسب تصنيف النشاط' : language === 'fr' ? 'Selon le secteur actif' : 'Scoped to active category'}
        </span>
      </div>

      <div data-sq="card" className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
        <span className="t-small text-[var(--muted)] block">
          {language === 'ar' ? 'الأصول والكتالوج' : language === 'fr' ? 'Catalogue & Actifs' : 'Catalog & Assets'}
        </span>
        <span className="t-card text-[var(--ink)] block tabular-nums">
          {counts.inventoryOrAssetsCount} {language === 'ar' ? 'عنصر' : language === 'fr' ? 'Éléments' : 'Items'}
        </span>
        <span className="t-cap text-[var(--muted)] block">
          {language === 'ar' ? 'المنتجات، العقارات أو المركبات' : language === 'fr' ? 'Produits, biens ou équipements' : 'Products, units or assets'}
        </span>
      </div>

      <div data-sq="card" className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
        <span className="t-small text-[var(--muted)] block">
          {language === 'ar' ? 'العمليات والفواتير' : language === 'fr' ? 'Opérations & Factures' : 'Operations & Docs'}
        </span>
        <span className="t-card text-[var(--ink)] block tabular-nums">
          {counts.operationsCount + counts.financialDocsCount} {language === 'ar' ? 'سجل' : language === 'fr' ? 'Dossiers' : 'Records'}
        </span>
        <span className="t-cap text-[var(--muted)] block">
          {language === 'ar' ? 'المبيعات، الملفات والمستندات' : language === 'fr' ? 'Activité & documents' : 'Activity & financial docs'}
        </span>
      </div>

      <div data-sq="card" className="p-[var(--card-pad,20px)] card-opt bg-[var(--card)] col-span-2 sm:col-span-1 flex flex-col gap-[var(--s1,4px)]">
        <span className="t-small text-[var(--muted)] block">
          {language === 'ar' ? 'حالة التخزين المحلي' : language === 'fr' ? 'Cache navigateur' : 'Local Storage'}
        </span>
        <span className="t-card text-[var(--ink)] block">
          {language === 'ar' ? 'JSON غير مشفر' : language === 'fr' ? 'JSON brut local' : 'Plain JSON'}
        </span>
        <span className="t-cap text-[var(--muted)] block">
          {language === 'ar' ? 'التشفير متاح عند التصدير' : language === 'fr' ? 'Chiffrement possible à l’export' : 'Optional on export'}
        </span>
      </div>
    </div>
  );
});
SettingsBackupStatsGrid.displayName = 'SettingsBackupStatsGrid';

interface SettingsScreenProps {
  onOpenVoucherModal: () => void;
  preferencesOnly?: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onOpenVoucherModal,
  preferencesOnly = false,
}) => {
  const {
    account,
    subscription,
    businesses,
    branches,
    devices,
    activeStaffCount,
    quotas,
    currentBusiness,
    theme,
    themeMode,
    palette,
    density,
    language,
    isLanguageAuto,
    isTopBarAutoHide,
    isFocusMode,
    currentUser,
    supabaseStatus,
    syncErrorMessage,
    settingsTab,
    settingsFocusSection,
    currentBusinessConfig,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
    currentBusinessId,
    currentBranchId,
    regionalBranchAssignments,
    motionTier,
    soundMuted,
    soundVolume,
    tooltipsEnabled,
    actingStaffSession,
    authAccessScope,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      subscription: s.subscription,
      businesses: s.businesses,
      branches: s.branches,
      devices: selectCurrentDevicesFromState(s),
      activeStaffCount: (s.staff || []).filter((st) => !st.deletedAt && st.isActive !== false).length,
      quotas: selectQuotasFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      regionalBranchAssignments: s.regionalBranchAssignments || [],
      theme: s.theme,
      themeMode: s.themeMode || 'auto',
      palette: s.palette || 'default',
      density: s.density || 'default',
      motionTier: s.motionTier || 'full',
      soundMuted: Boolean(s.soundMuted),
      soundVolume: typeof s.soundVolume === 'number' ? s.soundVolume : 75,
      tooltipsEnabled: s.tooltipsEnabled !== false,
      actingStaffSession: s.actingStaffSession,
      authAccessScope: s.authAccessScope || null,
      language: s.language,
      isLanguageAuto: s.isLanguageAuto,
      isTopBarAutoHide: s.isTopBarAutoHide ?? false,
      isFocusMode: s.isFocusMode ?? false,
      currentUser: s.currentUser,
      supabaseStatus: s.supabaseStatus,
      syncErrorMessage: s.syncErrorMessage,
      settingsTab: s.settingsTab || 'preferences',
      settingsFocusSection: s.settingsFocusSection || null,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
    }),
    shallowEqualObjects
  );
  const canonicalCat = normalizeBusinessCategory(currentBusiness?.category) as BusinessCategory;
  const rolePermState = {
    accountId: account?.id || null,
    currentUser,
    businessId: currentBusinessId,
    branchId: currentBranchId,
    regionalBranchAssignments,
    businessConfig: currentBusinessConfig,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
  };
  const effectiveRole = getEffectiveUserRole(canonicalCat, {
    currentUser,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
  });
  const categoryCapabilities = useMemo(
    () => resolveCategoryCapabilities(canonicalCat, effectiveRole, currentBusinessConfig),
    [canonicalCat, effectiveRole, currentBusinessConfig]
  );
  const businessSize = currentBusinessConfig.businessSize;
  const permissionContext = getEffectivePermissionContext(canonicalCat, rolePermState);
  const settingsScreenMode = getScreenAccessMode(canonicalCat, rolePermState, 'settings');
  const effectivePreferencesOnly =
    Boolean(preferencesOnly) || settingsScreenMode === 'none';
  const isSettingsViewOnly =
    !effectivePreferencesOnly && settingsScreenMode === 'view_only';
  const {
    setTheme,
    setThemeMode,
    setPalette,
    setDensity,
    setLanguage,
    setSystemDefaultLanguage,
    toggleTopBarAutoHide,
    toggleFocusMode,
    updateBranchDetails,
    registerDevice,
    revokeDevice,
    openDesktopUpgradeModal,
    syncWithSupabase,
    exportDatabase,
    importDatabase,
    openSettingsTab,
    setSettingsTab,
    clearSettingsFocusSection,
    restoreSetupBanner,
    setMotionTier,
    clearPersonalMotionOverride,
    setWorkspaceDefaultMotionTier,
    setSoundMuted,
    setSoundVolume,
    setTooltipsEnabled,
    isCurrentSessionOwner,
    openTenantLifecycleModal,
  } = useAtriumActions();
  const isOwnerSession = isCurrentSessionOwner();
  const visibleBranches = useMemo(() => {
    if (isOwnerSession) return branches;
    const allowedIds = new Set<string>();
    if (authAccessScope && authAccessScope.state === 'staff') {
      for (const id of authAccessScope.allowedBranchIds || []) {
        if (id) allowedIds.add(id);
      }
      for (const sp of authAccessScope.availableSpaces || []) {
        if (sp.branchId) allowedIds.add(sp.branchId);
      }
      return branches.filter((b) => allowedIds.has(b.id));
    }
    const staffId = currentUser?.id;
    for (const a of regionalBranchAssignments || []) {
      if (!a.deletedAt && staffId && a.staffId === staffId && a.branchId) {
        allowedIds.add(a.branchId);
      }
    }
    if (allowedIds.size === 0 && currentBranchId && !authAccessScope) {
      return [];
    }
    if (currentBranchId && allowedIds.size > 0) allowedIds.add(currentBranchId);
    return branches.filter((b) => allowedIds.has(b.id));
  }, [isOwnerSession, branches, authAccessScope, regionalBranchAssignments, currentUser?.id, currentBranchId]);
  const phase2_5On = isPhase2_5Enabled();
  const isRequestedTabVisible = isSettingsTabVisibleForContext({
    tab: settingsTab,
    category: canonicalCat,
    capabilities: categoryCapabilities,
    businessSize,
    preferencesOnly: effectivePreferencesOnly,
    phase2_5On,
    isOwner: isOwnerSession,
  });
  const effectiveTab: SettingsTabId = isRequestedTabVisible
    ? settingsTab
    : effectivePreferencesOnly
    ? 'preferences'
    : 'business_fiscal';
  const tabTransition = useTabTransition(effectiveTab, {
    kind: 'bead',
    minHoldMs: 105,
    maxWaitMs: 320,
  });
  const displayTab = tabTransition.settledTab;
  const { isSyncing, networkMode, lastSyncedAt, retryCloudSync } = useDashboardShellState();
  const syncLedger = useSyncLedgerSnapshot();
  const isSupabaseConfigured = checkSupabaseConfigured();

  const darkToggleRef = useRef<HTMLButtonElement | null>(null);
  const darkToggleOriginRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const searchSeekRef = useRef<HTMLDivElement | null>(null);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIdx, setActiveSearchIdx] = useState(0);

  const {
    isExpanded: isCoreExpanded,
    toggle: toggleCoreRow,
    highlightedId: highlightedCoreRow,
  } = useSettingsExpandGroup({
    defaultExpandedId: null,
    focusSection: settingsFocusSection,
    onClearFocus: clearSettingsFocusSection,
    allowMultiple: false,
  });

  const workspaceMotionDefault =
    currentBusinessConfig.defaultMotionTier ??
    (currentBusinessConfig.categorySettings as { defaultMotionTier?: 'full' | 'lite' | 'off' | null } | undefined)
      ?.defaultMotionTier ??
    null;
  const personalMotionOverride = readUserMotionOverride({
    staffId: actingStaffSession?.staffId || null,
    userId: currentUser?.id || account?.id || null,
  });

  const handleSettingsTabChange = useCallback(
    (val: string) => {
      setSettingsTab(val as SettingsTabId);
    },
    [setSettingsTab]
  );

  const handleSettingsTabHover = useCallback((val: string) => {
    const loader = SETTINGS_TAB_LOADERS[val as SettingsTabId];
    if (loader) preloadTabModule(loader);
    if (val === 'business_fiscal') {
      preloadTabModule(() => import('./settings/CardBrandingDefaultsPod'));
    }
  }, []);

  const settingsTabOptions = useMemo(() => {
    const tabs: Array<{ value: SettingsTabId; label: string; icon: React.ReactNode }> = [
      {
        value: 'profile',
        label: language === 'ar' ? 'ملفي الشخصي' : language === 'fr' ? 'Mon Profil' : 'My Profile',
        icon: <User size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'preferences',
        label: language === 'ar' ? 'التفضيلات' : language === 'fr' ? 'Préférences' : 'Preferences',
        icon: <Globe size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'business_fiscal',
        label: language === 'ar' ? 'منشأتي والضرائب' : language === 'fr' ? 'Mon Entreprise' : 'My Organization',
        icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'formules',
        label: language === 'ar' ? 'الصيغ والباقات' : language === 'fr' ? 'Formules & Tarifs' : 'Formules & Catalog',
        icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'modules',
        label: t('settings_modules', language),
        icon: <Blocks size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'roles_access',
        label:
          language === 'ar'
            ? 'الأدوار والصلاحيات'
            : language === 'fr'
            ? 'Rôles & Accès'
            : 'Roles & Access',
        icon: <UserCog size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'integrations',
        label:
          language === 'ar'
            ? 'التكاملات (البريد)'
            : language === 'fr'
            ? 'Intégrations'
            : 'Integrations',
        icon: <Mail size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'messaging',
        label:
          language === 'ar'
            ? 'المراسلة (واتساب)'
            : language === 'fr'
            ? 'Messagerie'
            : 'Messaging',
        icon: <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'reminders',
        label: t('phase2_reminder_tab', language),
        icon: <Bell size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'security_rbac',
        label: t('phase2_sec_tab', language),
        icon: <Lock size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'branches_devices',
        label: language === 'ar' ? 'الفروع والأجهزة' : language === 'fr' ? 'Sites & Terminaux' : 'Branches & Terminals',
        icon: <Monitor size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'license',
        label: language === 'ar' ? 'الباقة' : language === 'fr' ? 'Forfait' : 'Plan',
        icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'cloud_backup',
        label: language === 'ar' ? 'السحابة والنسخ' : language === 'fr' ? 'Cloud & Sauvegardes' : 'Cloud & Backup',
        icon: <Cloud size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
      {
        value: 'guide',
        label: language === 'ar' ? 'الدليل والوثائق' : language === 'fr' ? 'Guide & Docs' : 'Guide & Docs',
        icon: <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
      },
    ];

    return tabs.filter((tab) =>
      isSettingsTabVisibleForContext({
        tab: tab.value,
        category: canonicalCat,
        capabilities: categoryCapabilities,
        businessSize,
        preferencesOnly: effectivePreferencesOnly,
        phase2_5On,
        isOwner: isOwnerSession,
      })
    );
  }, [language, canonicalCat, categoryCapabilities, businessSize, effectivePreferencesOnly, phase2_5On, isOwnerSession]);

  const allowedTabsSet = useMemo(
    () => new Set(settingsTabOptions.map((tab) => tab.value)),
    [settingsTabOptions]
  );

  const searchLang: 'en' | 'fr' | 'ar' =
    language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en';

  const searchResults = useMemo(
    () =>
      searchSettingsEntries(settingsSearch, allowedTabsSet, searchLang, 12, {
        category: canonicalCat,
        businessSize,
        supportsClientCardStudio: categoryCapabilities.supportsClientCardStudio,
      }),
    [
      settingsSearch,
      allowedTabsSet,
      searchLang,
      canonicalCat,
      businessSize,
      categoryCapabilities.supportsClientCardStudio,
    ]
  );

  const handleSelectSearchEntry = useCallback(
    (entry: SettingsSearchEntry) => {
      openSettingsTab(entry.tab, entry.focusSection, entry.subTab ?? null);
      const loader = SETTINGS_TAB_LOADERS[entry.tab];
      if (loader) preloadTabModule(loader);
      setSearchOpen(false);
      setSettingsSearch('');
      setActiveSearchIdx(0);
    },
    [openSettingsTab]
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [pendingBackupContent, setPendingBackupContent] = useState<string | null>(null);
  const [pendingBackupMeta, setPendingBackupMeta] = useState<{
    exportedAt: string;
    businessesCount: number;
    primaryBusiness: string;
    membersCount: number;
    validation: BackupValidationResult;
  } | null>(null);

  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [deviceHwId, setDeviceHwId] = useState('');
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [exportedStatus, setExportedStatus] = useState<string | null>(null);
  const [encryptExportEnabled, setEncryptExportEnabled] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [pendingEncryptedEnvelope, setPendingEncryptedEnvelope] = useState<string | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [restoreDecryptError, setRestoreDecryptError] = useState<string | null>(null);
  const [editingBranch, setEditingBranch] = useState<{
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
  } | null>(null);
  const [editBranchError, setEditBranchError] = useState<string | null>(null);
  const currentBrowserHwId = useMemo(() => getOrCreateBrowserTerminalHardwareId(), []);

  const handleExportDataBackup = async () => {
    try {
      const fullJson = exportDatabase();
      let payloadToDownload = fullJson;
      let fileSuffix = 'json';
      if (encryptExportEnabled) {
        if (exportPassphrase.trim().length < 6) {
          showToast({
            type: 'warning',
            title: language === 'ar' ? 'كلمة المرور قصيرة' : language === 'fr' ? 'Mot de passe trop court' : 'Passphrase too short',
            message:
              language === 'ar'
                ? 'أدخل كلمة مرور من 6 أحرف على الأقل لتشفير النسخة الاحتياطية.'
                : language === 'fr'
                ? 'Saisissez au moins 6 caractères pour chiffrer la sauvegarde.'
                : 'Enter at least 6 characters to encrypt the backup file.',
          });
          return;
        }
        payloadToDownload = await encryptBackupJson(fullJson, exportPassphrase);
        fileSuffix = 'encrypted.json';
      }
      const blob = new Blob([payloadToDownload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().split('T')[0];
      a.download = `atrium_full_backup_${currentBusiness.name.toLowerCase().replace(/\s+/g, '_')}_${dateStr}.${fileSuffix}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast({
        type: 'success',
        title: encryptExportEnabled
          ? language === 'ar' ? 'تم تصدير النسخة المشفرة' : language === 'fr' ? 'Sauvegarde chiffrée exportée' : 'Encrypted Backup Exported'
          : 'Backup Exported',
        message: `Database backup for ${currentBusiness.name} downloaded.`,
      });
      setExportedStatus(
        encryptExportEnabled
          ? language === 'ar'
            ? 'تم تنزيل النسخة الاحتياطية المشفرة (AES-256-GCM) بنجاح!'
            : language === 'fr'
            ? 'Sauvegarde chiffrée (AES-256-GCM) téléchargée avec succès !'
            : 'Encrypted AES-256-GCM backup downloaded successfully!'
          : 'Complete database JSON backup downloaded successfully!'
      );
      setTimeout(() => setExportedStatus(null), 4000);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Export Failed',
        message: err?.message || 'Could not generate backup file.',
      });
    }
  };

  const applyPlainBackupPreview = (plainText: string) => {
    const validation = validateBackupSnapshot(plainText);
    if (!validation.valid || !validation.parsed) {
      showToast({
        type: 'error',
        title: 'Invalid Backup File',
        message:
          validation.errors[0] ||
          'Expected a valid Atrium JSON database export containing account, businesses, and branches.',
      });
      return false;
    }
    const parsed = validation.parsed;
    const primaryBiz = parsed.businesses?.[0];
    const catCounts = computeCategoryBackupCounts(
      parsed,
      primaryBiz?.id,
      primaryBiz?.category || currentBusiness?.category
    );
    setPendingBackupContent(plainText);
    setPendingBackupMeta({
      exportedAt: validation.exportedAt || parsed.exportedAt || 'Unknown Date',
      businessesCount: validation.entityCounts.businesses ?? parsed.businesses?.length ?? 0,
      primaryBusiness: validation.primaryBusiness || primaryBiz?.name || 'Unknown Business',
      membersCount: catCounts.contactsCount,
      validation,
    });
    return true;
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = (event.target?.result as string) || '';
      setPendingEncryptedEnvelope(null);
      setPendingBackupContent(null);
      setPendingBackupMeta(null);
      setRestorePassphrase('');
      setRestoreDecryptError(null);

      if (isEncryptedBackupEnvelope(text)) {
        setPendingEncryptedEnvelope(text);
        setIsRestoreModalOpen(true);
        return;
      }

      if (applyPlainBackupPreview(text)) {
        setIsRestoreModalOpen(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDecryptPendingBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedEnvelope) return;
    setRestoreDecryptError(null);
    try {
      const plainJson = await decryptBackupJson(pendingEncryptedEnvelope, restorePassphrase);
      if (applyPlainBackupPreview(plainJson)) {
        setPendingEncryptedEnvelope(null);
        setRestorePassphrase('');
      }
    } catch (err: any) {
      setRestoreDecryptError(
        err?.message ||
          (language === 'ar'
            ? 'كلمة المرور غير صحيحة أو الملف تالف.'
            : language === 'fr'
            ? 'Mot de passe incorrect ou fichier corrompu.'
            : 'Incorrect passphrase or corrupted encrypted backup.')
      );
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingBackupContent) return;
    const success = importDatabase(pendingBackupContent);
    if (success) {
      setExportedStatus('Database restored successfully from backup!');
      setTimeout(() => setExportedStatus(null), 4000);
    } else {
      showToast({
        type: 'error',
        title: 'Restoration Failed',
        message: 'Database could not be imported. Incompatible backup format.',
      });
    }
    setIsRestoreModalOpen(false);
    setPendingBackupContent(null);
    setPendingBackupMeta(null);
    setPendingEncryptedEnvelope(null);
    setRestorePassphrase('');
    setRestoreDecryptError(null);
  };

  const handleOpenAddBranch = () => {
    if (!isOwnerSession) return;
    const activeBranchCount = getActiveBranches(branches).length;
    const ent = evaluateDynamicTenantEntitlement(subscription, 'branches', activeBranchCount);
    if (!ent.allowed) {
      openDesktopUpgradeModal('branch_limit');
    } else {
      openTenantLifecycleModal({ mode: 'create_branch', businessId: currentBusinessId });
    }
  };

  const handleSaveBranchEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerSession || !editingBranch) return;
    setEditBranchError(null);
    try {
      updateBranchDetails({
        branchId: editingBranch.id,
        name: editingBranch.name,
        code: editingBranch.code,
        address: editingBranch.address,
        phone: editingBranch.phone,
      });
      setEditingBranch(null);
      showToast({
        type: 'success',
        title: editingBranch.name,
        message: language === 'ar' ? 'تم تحديث الفرع' : language === 'fr' ? 'Succursale mise à jour' : 'Branch updated',
      });
    } catch (err: any) {
      setEditBranchError(err?.message || 'Failed to update branch');
      notifyModalValidationError();
    }
  };

  const handleRegisterDevice = (e: React.FormEvent) => {
    e.preventDefault();
    setDeviceError(null);
    try {
      registerDevice(deviceLabel, deviceHwId);
      setIsAddDeviceOpen(false);
      setDeviceLabel('');
      setDeviceHwId('');
    } catch (err: any) {
      setDeviceError(err.message || 'Failed to register terminal');
      notifyModalValidationError();
    }
  };

  const handleRegisterThisBrowserTerminal = () => {
    if (isSettingsViewOnly) return;
    setDeviceError(null);
    try {
      registerDevice(getDefaultBrowserTerminalLabel(), currentBrowserHwId);
      showToast({
        type: 'success',
        title: t('settings_terminals_title', language),
        message:
          language === 'ar'
            ? `تم ربط هذا المتصفح (${currentBrowserHwId})`
            : language === 'fr'
            ? `Ce navigateur est enregistré (${currentBrowserHwId})`
            : `This browser terminal bound (${currentBrowserHwId})`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('settings_terminals_title', language),
        message: err?.message || 'Failed to register terminal',
      });
    }
  };

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: !!account,
  });

  if (showSkeleton && (!account || networkMode === 'force_skeleton')) {
    return (
      <SkeletonSettingsView
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retry}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--ph-mb,24px)] animate-in fade-in duration-200">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Row 0: Clean Screen Header + Universal Seek Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s4,16px)]">
        <div className="flex items-center gap-[var(--ph-gap,16px)]">
          <div className="sq-elev-card shrink-0">
            <div
              data-sq="tile-lg"
              data-sq-border="solid"
              className="w-[var(--ph-tile,48px)] h-[var(--ph-tile,48px)] bg-[var(--tile)] flex items-center justify-center text-[var(--ink)]"
            >
              <Settings size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-col gap-[var(--ph-sub-gap,4px)]">
            <h1 className="t-page text-[var(--ink)]">
              {effectivePreferencesOnly
                ? t('settings_preferences_only_title', language)
                : t('settings_title', language)}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
          {/* Universal Settings Search using Atrium <Seek> */}
          <div className="relative flex items-center shrink-0" data-testid="settings-universal-search">
            <Seek
              value={settingsSearch}
              onChange={(val) => {
                setSettingsSearch(val);
                setActiveSearchIdx(0);
                setSearchOpen(true);
              }}
              placeholder={
                language === 'ar'
                  ? 'ابحث في الإعدادات...'
                  : language === 'fr'
                  ? 'Rechercher un paramètre...'
                  : 'Search settings...'
              }
              openWidth={300}
              shutSize={40}
              shape="squircle"
              squircleSize="ctl"
              variant="ghost"
              containerRefExternal={searchSeekRef}
              outsideIgnoreSelector=".atr-settings-search-dropdown"
              ariaControls="settings-search-listbox"
              ariaExpanded={searchOpen}
              ariaHasPopup="listbox"
              ariaActiveDescendant={
                searchOpen && searchResults[activeSearchIdx]
                  ? `settings-search-opt-${searchResults[activeSearchIdx].id}`
                  : undefined
              }
              onFocusChange={(focused) => {
                setSearchOpen(focused);
              }}
              onArrowNavigate={(delta) => {
                if (!searchOpen) setSearchOpen(true);
                setActiveSearchIdx((prev) =>
                  searchResults.length === 0
                    ? 0
                    : (prev + delta + searchResults.length) % searchResults.length
                );
              }}
              onEnterKey={() => {
                const chosen = searchResults[activeSearchIdx] || searchResults[0];
                if (chosen) {
                  handleSelectSearchEntry(chosen);
                  return true;
                }
                return false;
              }}
              onEscapeKey={() => {
                if (searchOpen) {
                  setSearchOpen(false);
                  return true;
                }
                return false;
              }}
            />

            <LivePopoverPanel
              id="settings-search-listbox"
              anchor={searchSeekRef.current}
              open={searchOpen}
              focus={null}
              role="listbox"
              placement="bottom-end"
              width={360}
              aria-label={
                language === 'ar'
                  ? 'نتائج البحث في الإعدادات'
                  : language === 'fr'
                  ? 'Résultats des paramètres'
                  : 'Settings search results'
              }
              className="atr-settings-search-dropdown max-h-[380px] overflow-y-auto"
              onRequestClose={() => setSearchOpen(false)}
            >
              {searchResults.length === 0 ? (
                <div className="px-4 py-6 flex flex-col items-center gap-1.5 text-center text-[var(--muted)]">
                  <Search size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span className="t-small font-medium text-[var(--ink)]">
                    {language === 'ar'
                      ? 'لا توجد إعدادات مطابقة'
                      : language === 'fr'
                      ? 'Aucun paramètre trouvé'
                      : 'No matching settings'}
                  </span>
                </div>
              ) : (
                searchResults.map((entry, idx) => {
                  const title =
                    language === 'ar'
                      ? entry.titleAr
                      : language === 'fr'
                      ? entry.titleFr
                      : entry.titleEn;
                  const summary =
                    language === 'ar'
                      ? entry.summaryAr
                      : language === 'fr'
                      ? entry.summaryFr
                      : entry.summaryEn;
                  const tabLabel =
                    language === 'ar'
                      ? entry.tabLabelAr
                      : language === 'fr'
                      ? entry.tabLabelFr
                      : entry.tabLabelEn;
                  const isActive = idx === activeSearchIdx;

                  return (
                    <button
                      key={entry.id}
                      id={`settings-search-opt-${entry.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-atr-item="true"
                      onMouseEnter={() => setActiveSearchIdx(idx)}
                      onClick={() => handleSelectSearchEntry(entry)}
                      className={`${popoverClasses.item} w-full text-start flex items-center justify-between gap-2.5`}
                    >
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="t-small font-semibold text-[var(--ink)] truncate">
                          {title}
                        </span>
                        <span className="t-cap text-[var(--muted)] truncate">{summary}</span>
                      </div>
                      <span className="t-cap px-2 py-0.5 rounded-md bg-[var(--chip)] text-[var(--muted)] shrink-0">
                        {tabLabel}
                      </span>
                    </button>
                  );
                })
              )}
            </LivePopoverPanel>
          </div>

          {!effectivePreferencesOnly && permissionContext.isExecutive && (
            <div className="sq-elev-card">
              <button
                type="button"
                data-sq="ctl"
                onClick={() => openDesktopUpgradeModal('general')}
                className="h-[var(--btn-h,40px)] px-[var(--btn-px,14px)] bg-[var(--badge-bg)] hover:opacity-90 text-[var(--badge-fg)] t-btn flex items-center gap-[var(--btn-icon-gap,8px)] transition-opacity cursor-pointer"
              >
                <Laptop size={16} strokeWidth={2} aria-hidden="true" />
                <span className="hidden md:inline">{t('topbar_desktop_app', language)}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {effectivePreferencesOnly && (
        <div
          data-testid="settings-preferences-only-banner"
          data-sq="card"
          className="p-[var(--s3,12px)] bg-[var(--panel)] text-[var(--ink)] t-small flex items-center gap-[var(--s2,8px)]"
        >
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--ink)]"><Globe size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
          <span>{t('settings_preferences_only_notice', language)}</span>
        </div>
      )}

      {isSettingsViewOnly && (
        <div
          data-testid="settings-view-only-banner"
          data-sq="card"
          className="p-[var(--s3,12px)] bg-[var(--warn-bg)] text-[var(--warn-fg)] t-small flex items-center gap-[var(--s2,8px)]"
        >
          <Lock size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>
            {language === 'ar'
              ? 'للعرض فقط — إعدادات المؤسسة للقراءة فقط بينما تبقى التفضيلات الشخصية قابلة للتعديل.'
              : language === 'fr'
              ? 'Lecture seule — les paramètres d’organisation sont en consultation seule, vos préférences restent modifiables.'
              : 'View Only — Organization settings are read-only while personal preferences remain editable.'}
          </span>
        </div>
      )}

      {exportedStatus && (
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'var(--ok-fg)' } as React.CSSProperties}
          className="p-[var(--s4,16px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] t-small flex items-center gap-[var(--s2,8px)] animate-in fade-in"
        >
          <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" className="shrink-0" />
          <span>{exportedStatus}</span>
        </div>
      )}

      {/* Single-line Horizontal Tab Bar */}
      <div
        data-guide-target="settings-tabs"
        data-testid={!effectivePreferencesOnly ? 'settings-two-part-bar' : undefined}
      >
        <BeadTabs
          value={effectiveTab}
          onValueChange={handleSettingsTabChange}
          onTransitionSettle={tabTransition.notifySettled}
          onTabHover={handleSettingsTabHover}
          aria-label={language === 'ar' ? 'أقسام الإعدادات' : language === 'fr' ? 'Onglets des paramètres' : 'Settings sections'}
          options={settingsTabOptions}
        />
      </div>

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={displayTab}
        skeleton={<SettingsTabSkeleton tab={tabTransition.activeTab} />}
        className="flex flex-col gap-[var(--card-gap,12px)]"
      >
      {displayTab === 'profile' && (
        <SettingsProfileTab
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}
      {displayTab === 'business_fiscal' && (
        <SettingsBusinessFiscalTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'formules' && (
        <SettingsFormulesTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'modules' && (
        <SettingsModulesTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'roles_access' && (
        <SettingsRolesAccessTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'integrations' && isOwnerSession && (
        <SettingsEmailIntegrationsTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'messaging' && (
        <SettingsMessagingTab
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {phase2_5On && displayTab === 'reminders' && (
        <ReminderEngineWorkspace
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {phase2_5On && displayTab === 'security_rbac' && (
        <SecurityRbacWorkspace
          isViewOnly={isSettingsViewOnly}
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'guide' && (
        <SettingsGuideDocsTab
          focusSection={settingsFocusSection}
          onClearFocus={clearSettingsFocusSection}
        />
      )}

      {displayTab === 'preferences' && (
        <div className="flex flex-col gap-[var(--card-gap,12px)]">
          {/* 1. Language & Direction */}
          <div data-guide-target="settings-lang-theme">
            <SettingsAccordionRow
              id="pref_language"
              icon={<Globe size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={t('settings_lang_title', language)}
              summary={
                isLanguageAuto
                  ? `${t('topbar_auto_detected', language)} (${language.toUpperCase()})`
                  : language === 'ar'
                  ? 'العربية (RTL)'
                  : language === 'fr'
                  ? 'Français (LTR)'
                  : 'English (LTR)'
              }
              meta={`${getSystemDefaultLanguage().toUpperCase()}`}
              isExpanded={isCoreExpanded('pref_language')}
              isHighlighted={highlightedCoreRow === 'pref_language'}
              onToggle={toggleCoreRow}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--card-gap,12px)]">
                {/* Option 0: System Default */}
                <div className={isLanguageAuto ? 'sq-elev-card' : ''}>
                  <button
                    type="button"
                    data-sq="card"
                    data-sq-stroke-w={isLanguageAuto ? 2 : 1}
                    style={{ '--sq-stroke': isLanguageAuto ? 'var(--pri)' : 'var(--sq-stroke-card)' } as React.CSSProperties}
                    onClick={() => {
                      setSystemDefaultLanguage();
                    }}
                    className={`w-full h-full p-[var(--card-pad,16px)] card-opt flex flex-col gap-[var(--s2,8px)] text-start transition-all cursor-pointer relative ${
                      isLanguageAuto
                        ? 'bg-[var(--card)]'
                        : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="t-unit">🌐</span>
                      {isLanguageAuto && (
                        <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small">
                          <Check size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="t-card text-[var(--ink)]">
                      {t('settings_system_default', language)}
                    </div>
                    <p className="t-cap text-[var(--muted)]">
                      {getSystemDefaultLanguage().toUpperCase()}
                    </p>
                  </button>
                </div>

                {/* Option 1: English */}
                <div className={!isLanguageAuto && language === 'en' ? 'sq-elev-card' : ''}>
                  <button
                    type="button"
                    data-sq="card"
                    data-sq-stroke-w={!isLanguageAuto && language === 'en' ? 2 : 1}
                    style={{ '--sq-stroke': !isLanguageAuto && language === 'en' ? 'var(--pri)' : 'var(--sq-stroke-card)' } as React.CSSProperties}
                    onClick={() => {
                      setLanguage('en', false);
                    }}
                    className={`w-full h-full p-[var(--card-pad,16px)] card-opt flex flex-col gap-[var(--s2,8px)] text-start transition-all cursor-pointer relative ${
                      !isLanguageAuto && language === 'en'
                        ? 'bg-[var(--card)]'
                        : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="t-unit">🇺🇸</span>
                      {!isLanguageAuto && language === 'en' && (
                        <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small">
                          <Check size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="t-card text-[var(--ink)]">English</div>
                    <p className="t-cap text-[var(--muted)]">LTR</p>
                  </button>
                </div>

                {/* Option 2: Français */}
                <div className={!isLanguageAuto && language === 'fr' ? 'sq-elev-card' : ''}>
                  <button
                    type="button"
                    data-sq="card"
                    data-sq-stroke-w={!isLanguageAuto && language === 'fr' ? 2 : 1}
                    style={{ '--sq-stroke': !isLanguageAuto && language === 'fr' ? 'var(--pri)' : 'var(--sq-stroke-card)' } as React.CSSProperties}
                    onClick={() => {
                      setLanguage('fr', false);
                    }}
                    className={`w-full h-full p-[var(--card-pad,16px)] card-opt flex flex-col gap-[var(--s2,8px)] text-start transition-all cursor-pointer relative ${
                      !isLanguageAuto && language === 'fr'
                        ? 'bg-[var(--card)]'
                        : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="t-unit">🇫🇷</span>
                      {!isLanguageAuto && language === 'fr' && (
                        <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small">
                          <Check size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="t-card text-[var(--ink)]">Français</div>
                    <p className="t-cap text-[var(--muted)]">LTR</p>
                  </button>
                </div>

                {/* Option 3: العربية */}
                <div className={!isLanguageAuto && language === 'ar' ? 'sq-elev-card' : ''}>
                  <button
                    type="button"
                    data-sq="card"
                    data-sq-stroke-w={!isLanguageAuto && language === 'ar' ? 2 : 1}
                    style={{ '--sq-stroke': !isLanguageAuto && language === 'ar' ? 'var(--pri)' : 'var(--sq-stroke-card)' } as React.CSSProperties}
                    onClick={() => {
                      setLanguage('ar', false);
                    }}
                    className={`w-full h-full p-[var(--card-pad,16px)] card-opt flex flex-col gap-[var(--s2,8px)] text-start transition-all cursor-pointer relative ${
                      !isLanguageAuto && language === 'ar'
                        ? 'bg-[var(--card)]'
                        : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="t-unit">🇩🇿</span>
                      {!isLanguageAuto && language === 'ar' && (
                        <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small">
                          <Check size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="t-card text-[var(--ink)]">العربية</div>
                    <p className="t-cap text-[var(--muted)]">RTL</p>
                  </button>
                </div>
              </div>
            </SettingsAccordionRow>
          </div>

          {/* 2. Theme Mode & Colour Palette */}
          <SettingsAccordionRow
            id="pref_theme"
            icon={<Palette size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={
              language === 'ar'
                ? 'المظهر ولوحة الألوان'
                : language === 'fr'
                ? 'Apparence et palette'
                : 'Theme & Colour Palette'
            }
            summary={`${
              palette === 'calm'
                ? 'Calm'
                : palette === 'color'
                ? 'Colorful'
                : palette === 'pro'
                ? 'Professional'
                : palette === 'dune'
                ? 'Dune'
                : palette === 'orchid'
                ? 'Orchid'
                : palette === 'cobalt'
                ? 'Cobalt'
                : palette === 'mocha'
                ? 'Mocha'
                : palette === 'emerald'
                ? 'Emerald'
                : palette === 'signal'
                ? 'Signal'
                : palette === 'glacier'
                ? 'Glacier'
                : palette === 'ruby'
                ? 'Ruby'
                : palette === 'spectrum'
                ? 'Spectrum'
                : palette === 'aurora'
                ? 'Aurora'
                : palette === 'sunrise'
                ? 'Sunrise'
                : palette === 'cotton'
                ? 'Cotton'
                : palette === 'mist'
                ? 'Mist'
                : palette === 'peach'
                ? 'Peach'
                : 'Atrium Default'
            } · ${
              themeMode === 'auto'
                ? `${language === 'ar' ? 'تلقائي' : language === 'fr' ? 'Auto' : 'Auto'} (${
                    theme === 'dark'
                      ? language === 'ar'
                        ? 'داكن'
                        : language === 'fr'
                        ? 'Sombre'
                        : 'Dark'
                      : language === 'ar'
                      ? 'فاتح'
                      : language === 'fr'
                      ? 'Clair'
                      : 'Light'
                  })`
                : theme === 'dark'
                ? language === 'ar'
                  ? 'داكن'
                  : language === 'fr'
                  ? 'Sombre'
                  : 'Dark'
                : language === 'ar'
                ? 'فاتح'
                : language === 'fr'
                ? 'Clair'
                : 'Light'
            }`}
            inlineControl={
              <span
                className="inline-flex items-center gap-2"
                onPointerDownCapture={(e) => {
                  darkToggleOriginRef.current = { x: e.clientX, y: e.clientY, at: Date.now() };
                }}
                onPointerUpCapture={(e) => {
                  darkToggleOriginRef.current = { x: e.clientX, y: e.clientY, at: Date.now() };
                }}
              >
                <span className="hidden sm:inline text-[var(--muted)]">
                  {theme === 'dark' ? <Moon size={20} strokeWidth={1.8} aria-hidden="true" /> : <Sun size={20} strokeWidth={1.8} aria-hidden="true" />}
                </span>
                <Toggle
                  ref={darkToggleRef}
                  aria-label="Toggle dark mode"
                  checked={theme === 'dark'}
                  onCheckedChange={(checked) => {
                    const last = darkToggleOriginRef.current;
                    darkToggleOriginRef.current = null;
                    const origin =
                      last && Date.now() - last.at < 1500
                        ? { x: last.x, y: last.y }
                        : resolveTransitionOrigin(darkToggleRef.current);
                    setTheme(checked ? 'dark' : 'light', {
                      origin,
                      sourceElement: darkToggleRef.current,
                    });
                  }}
                />
              </span>
            }
            isExpanded={isCoreExpanded('pref_theme')}
            isHighlighted={highlightedCoreRow === 'pref_theme'}
            onToggle={toggleCoreRow}
          >
            <div className="flex flex-col gap-[var(--card-gap,12px)]">
              {/* Theme Mode Grid: System Auto, Light, Dark */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--card-gap,12px)]">
                {(
                  [
                    {
                      mode: 'auto' as AppThemeMode,
                      title:
                        language === 'ar'
                          ? 'تلقائي (النظام)'
                          : language === 'fr'
                          ? 'Système (Auto)'
                          : 'System (Auto)',
                      desc:
                        language === 'ar'
                          ? `يتطابق مع جهازك (${theme === 'dark' ? 'داكن' : 'فاتح'})`
                          : language === 'fr'
                          ? `Suit l’OS (${theme === 'dark' ? 'Sombre' : 'Clair'})`
                          : `Follows OS (${theme === 'dark' ? 'Dark' : 'Light'})`,
                      icon: <Monitor size={20} strokeWidth={1.8} aria-hidden="true" />,
                    },
                    {
                      mode: 'light' as AppThemeMode,
                      title:
                        language === 'ar'
                          ? 'فاتح'
                          : language === 'fr'
                          ? 'Mode clair'
                          : 'Light',
                      desc:
                        language === 'ar'
                          ? 'واجهة واضحة للاستخدام النهاري'
                          : language === 'fr'
                          ? 'Interface claire et contrastée'
                          : 'Bright daytime canvas',
                      icon: <Sun size={20} strokeWidth={1.8} aria-hidden="true" />,
                    },
                    {
                      mode: 'dark' as AppThemeMode,
                      title:
                        language === 'ar'
                          ? 'داكن'
                          : language === 'fr'
                          ? 'Mode sombre'
                          : 'Dark',
                      desc:
                        language === 'ar'
                          ? 'ألوان داكنة مريحة للعينين'
                          : language === 'fr'
                          ? 'Teintes sombres confortables'
                          : 'Low-light surfaces',
                      icon: <Moon size={20} strokeWidth={1.8} aria-hidden="true" />,
                    },
                  ] as const
                ).map((opt) => {
                  const isSelected = themeMode === opt.mode;
                  return (
                    <div key={opt.mode} className={isSelected ? 'sq-elev-card' : ''}>
                      <button
                        type="button"
                        data-testid={`settings-theme-mode-${opt.mode}`}
                        aria-pressed={isSelected}
                        data-sq="card"
                        data-sq-stroke-w={isSelected ? 2 : 1}
                        style={{
                          '--sq-stroke': isSelected ? 'var(--pri)' : 'var(--sq-stroke-card)',
                        } as React.CSSProperties}
                        onClick={(e) =>
                          setThemeMode(opt.mode, {
                            origin: resolveTransitionOrigin(e),
                            sourceElement: e.currentTarget,
                          })
                        }
                        className={`w-full h-full p-[var(--s4,16px)] text-start transition-all cursor-pointer relative flex flex-col gap-[var(--s2,8px)] card-opt ${
                          isSelected
                            ? 'bg-[var(--card)]'
                            : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div
                            data-sq="tile"
                            data-sq-border="none"
                            className="w-9 h-9 bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center"
                          >
                            {opt.icon}
                          </div>
                          {isSelected && (
                            <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small shadow-xs">
                              <Check size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="t-card text-[var(--ink)]">{opt.title}</div>
                        <p className="t-cap text-[var(--muted)]">{opt.desc}</p>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Colour Palette Selector with Live Scoped Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[var(--card-gap,12px)]">
                {(
                  [
                    {
                      id: 'default' as AppPalette,
                      name: 'Atrium Default',
                      desc:
                        language === 'ar'
                          ? 'الحجر الرملي الدافئ والتيراكوتا'
                          : language === 'fr'
                          ? 'Grès chaud et terre cuite'
                          : 'Warm sandstone & terracotta',
                    },
                    {
                      id: 'calm' as AppPalette,
                      name: 'Calm',
                      desc:
                        language === 'ar'
                          ? 'مريمية وضباب مريح للعينين'
                          : language === 'fr'
                          ? 'Sauge et brume douce'
                          : 'Sage & soft mist',
                    },
                    {
                      id: 'color' as AppPalette,
                      name: 'Colorful',
                      desc:
                        language === 'ar'
                          ? 'خوخية ونيلي ولمسات زاهية'
                          : language === 'fr'
                          ? 'Pêche, indigo & accents vifs'
                          : 'Peach, indigo & vivid accents',
                    },
                    {
                      id: 'pro' as AppPalette,
                      name: 'Professional',
                      desc:
                        language === 'ar'
                          ? 'أزرق داكن وأردواز بارد'
                          : language === 'fr'
                          ? 'Marine et ardoise sobre'
                          : 'Navy & cool slate',
                    },
                    {
                      id: 'dune' as AppPalette,
                      name: 'Dune',
                      desc:
                        language === 'ar'
                          ? 'رمال وزيتوني وتيراكوتا'
                          : language === 'fr'
                          ? 'Sable, olive et terre cuite'
                          : 'Sand, olive & terracotta',
                    },
                    {
                      id: 'orchid' as AppPalette,
                      name: 'Orchid',
                      desc:
                        language === 'ar'
                          ? 'ليلكي وباذنجاني وفوشيا'
                          : language === 'fr'
                          ? 'Lilas, aubergine et fuchsia'
                          : 'Lilac, eggplant & fuchsia',
                    },
                    {
                      id: 'cobalt' as AppPalette,
                      name: 'Cobalt',
                      desc:
                        language === 'ar'
                          ? 'كوبالت عميق وأصفر مشرق'
                          : language === 'fr'
                          ? 'Cobalt profond et jaune soleil'
                          : 'Deep cobalt & sunflower yellow',
                    },
                    {
                      id: 'mocha' as AppPalette,
                      name: 'Mocha',
                      desc:
                        language === 'ar'
                          ? 'إسبريسو دافئ وكريمي مع كراميل'
                          : language === 'fr'
                          ? 'Expresso, crème et accent caramel'
                          : 'Espresso, cream & caramel',
                    },
                    {
                      id: 'emerald' as AppPalette,
                      name: 'Emerald',
                      desc:
                        language === 'ar'
                          ? 'أخضر زمردي عميق وشعار ذهبي'
                          : language === 'fr'
                          ? 'Jade profond et touche dorée'
                          : 'Deep jade green & gold accent',
                    },
                    {
                      id: 'signal' as AppPalette,
                      name: 'Signal',
                      desc:
                        language === 'ar'
                          ? 'غرافيت محايد وأحمر برتقالي جريء'
                          : language === 'fr'
                          ? 'Graphite neutre et rouge vif'
                          : 'Graphite neutral & bold red-orange',
                    },
                    {
                      id: 'glacier' as AppPalette,
                      name: 'Glacier',
                      desc:
                        language === 'ar'
                          ? 'أزرق جليدي هادئ وفولاذي بارد'
                          : language === 'fr'
                          ? 'Bleu glacier apaisant et acier'
                          : 'Cool silver-blue & icy sky accent',
                    },
                    {
                      id: 'ruby' as AppPalette,
                      name: 'Ruby',
                      desc:
                        language === 'ar'
                          ? 'ياقوتي أحمر مع لمسة وردية ناعمة'
                          : language === 'fr'
                          ? 'Rouge rubis intense sur blanc poudré'
                          : 'Crimson accent & soft blush canvas',
                    },
                  ] as const
                ).map((pal) => {
                  const isSelected = palette === pal.id;
                  return (
                    <div key={pal.id} className={isSelected ? 'sq-elev-card' : ''}>
                      <button
                        type="button"
                        data-testid={`settings-palette-${pal.id}`}
                        aria-pressed={isSelected}
                        data-sq="card"
                        data-sq-stroke-w={isSelected ? 2 : 1}
                        style={{
                          '--sq-stroke': isSelected ? 'var(--pri)' : 'var(--sq-stroke-card)',
                        } as React.CSSProperties}
                        onClick={(e) =>
                          setPalette(pal.id, {
                            origin: resolveTransitionOrigin(e),
                            sourceElement: e.currentTarget,
                          })
                        }
                        className={`w-full h-full p-[var(--s4,16px)] text-start transition-all cursor-pointer relative flex flex-col gap-[var(--s3,12px)] card-opt ${
                          isSelected
                            ? 'bg-[var(--card)]'
                            : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                        }`}
                      >
                        <div
                          data-pal={pal.id}
                          data-theme={theme}
                          data-mode={theme}
                          aria-hidden="true"
                          style={{
                            backgroundColor: 'var(--app)',
                            borderColor: 'var(--line)',
                          }}
                          className="w-full h-[80px] rounded-[10px] border p-[5px] flex gap-[5px] overflow-hidden"
                        >
                          <div
                            style={{ backgroundColor: 'var(--rail)' }}
                            className="w-[18px] h-full rounded-[6px] p-[3px] flex flex-col items-center gap-[4px] shrink-0"
                          >
                            <span style={{ backgroundColor: 'var(--logo)' }} className="w-[8px] h-[8px] rounded-[3px] shrink-0" />
                            <span style={{ backgroundColor: 'var(--pri)' }} className="w-[10px] h-[10px] rounded-[3px] shrink-0" />
                            <span style={{ backgroundColor: 'var(--rail-ic)' }} className="w-[8px] h-[3px] rounded-full opacity-75 shrink-0" />
                          </div>
                          <div
                            style={{ backgroundColor: 'var(--panel)' }}
                            className="flex-1 h-full rounded-[7px] p-[5px] flex flex-col justify-between gap-[4px] min-w-0"
                          >
                            <div className="flex items-center justify-between gap-[4px]">
                              <div style={{ backgroundColor: 'var(--chip)' }} className="h-[9px] flex-1 rounded-full px-[4px] flex items-center">
                                <span style={{ backgroundColor: 'var(--muted)' }} className="h-[3px] w-[55%] rounded-full opacity-70" />
                              </div>
                              <span style={{ backgroundColor: 'var(--pri)' }} className="h-[9px] w-[16px] rounded-[4px] shrink-0" />
                            </div>
                            <div className="flex gap-[4px] flex-1 min-h-0">
                              <div style={{ background: 'var(--hero)' }} className="w-[38%] rounded-[6px] p-[4px] flex flex-col justify-between shrink-0">
                                <span style={{ backgroundColor: 'var(--hero-t)' }} className="h-[4px] w-[75%] rounded-full" />
                                <span style={{ backgroundColor: 'var(--hero-m)' }} className="h-[3px] w-[55%] rounded-full" />
                              </div>
                              <div
                                style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)' }}
                                className="flex-1 rounded-[6px] border p-[4px] flex flex-col justify-between min-w-0"
                              >
                                <span style={{ backgroundColor: 'var(--ink)' }} className="h-[4px] w-[50%] rounded-full" />
                                <div className="grid grid-cols-4 gap-[3px]">
                                  <span style={{ backgroundColor: 'var(--m1)' }} className="h-[8px] rounded-[3px]" />
                                  <span style={{ backgroundColor: 'var(--m2)' }} className="h-[8px] rounded-[3px]" />
                                  <span style={{ backgroundColor: 'var(--m3)' }} className="h-[8px] rounded-[3px]" />
                                  <span style={{ backgroundColor: 'var(--m4)' }} className="h-[8px] rounded-[3px]" />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-[var(--s2,8px)] w-full">
                          <div className="flex flex-col gap-[2px] min-w-0">
                            <div className="t-card text-[var(--ink)]">{pal.name}</div>
                            <p className="t-cap text-[var(--muted)]">{pal.desc}</p>
                          </div>
                          {isSelected && (
                            <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small shadow-xs shrink-0">
                              <Check size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Mesh Themes (Spectrum, Aurora, Sunrise, Cotton, Mist, Peach) */}
              <div className="pt-[var(--s2,8px)] flex flex-col gap-[var(--s2,8px)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="t-cap font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                    {language === 'ar'
                      ? 'سمات شبكية'
                      : language === 'fr'
                      ? 'Thèmes Mesh'
                      : 'Mesh Themes'}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[var(--card-gap,12px)]">
                  {(
                    [
                      {
                        id: 'spectrum' as AppPalette,
                        name: 'Spectrum',
                        desc:
                          language === 'ar'
                            ? 'تدرج شبكي نابض ثابت'
                            : language === 'fr'
                            ? 'Maillage vibrant statique'
                            : 'Vibrant static mesh',
                      },
                      {
                        id: 'aurora' as AppPalette,
                        name: 'Aurora',
                        desc:
                          language === 'ar'
                            ? 'تدرج شبكي حي متحرك'
                            : language === 'fr'
                            ? 'Maillage aurore animé'
                            : 'Live animated mesh',
                      },
                      {
                        id: 'sunrise' as AppPalette,
                        name: 'Sunrise',
                        desc:
                          language === 'ar'
                            ? 'تدرج شروق دافئ متحرك'
                            : language === 'fr'
                            ? 'Maillage solaire fluide'
                            : 'Flowing warm mesh',
                      },
                      {
                        id: 'cotton' as AppPalette,
                        name: 'Cotton',
                        desc:
                          language === 'ar'
                            ? 'تدرج باستيل ناعم ثابت'
                            : language === 'fr'
                            ? 'Maillage pastel statique'
                            : 'Pastel static mesh',
                      },
                      {
                        id: 'mist' as AppPalette,
                        name: 'Mist',
                        desc:
                          language === 'ar'
                            ? 'تدرج ضباب باستيل متحرك'
                            : language === 'fr'
                            ? 'Maillage brume pastel animé'
                            : 'Pastel animated mesh',
                      },
                      {
                        id: 'peach' as AppPalette,
                        name: 'Peach',
                        desc:
                          language === 'ar'
                            ? 'تدرج خوخي باستيل متحرك'
                            : language === 'fr'
                            ? 'Maillage pêche pastel animé'
                            : 'Pastel flowing mesh',
                      },
                    ] as const
                  ).map((pal) => {
                    const isSelected = palette === pal.id;
                    return (
                      <div key={pal.id} className={isSelected ? 'sq-elev-card' : ''}>
                        <button
                          type="button"
                          data-testid={`settings-palette-${pal.id}`}
                          aria-pressed={isSelected}
                          data-sq="card"
                          data-sq-stroke-w={isSelected ? 2 : 1}
                          style={{
                            '--sq-stroke': isSelected ? 'var(--pri)' : 'var(--sq-stroke-card)',
                          } as React.CSSProperties}
                          onClick={(e) =>
                            setPalette(pal.id, {
                              origin: resolveTransitionOrigin(e),
                              sourceElement: e.currentTarget,
                            })
                          }
                          className={`w-full h-full p-[var(--s4,16px)] text-start transition-all cursor-pointer relative flex flex-col gap-[var(--s3,12px)] card-opt ${
                            isSelected
                              ? 'bg-[var(--card)]'
                              : 'bg-[var(--card)]/80 hover:bg-[var(--card)]'
                          }`}
                        >
                          <div
                            data-pal={pal.id}
                            data-theme={pal.id}
                            data-mode={theme}
                            aria-hidden="true"
                            style={{
                              background: 'var(--mesh)',
                              borderColor: 'var(--line)',
                            }}
                            className="w-full h-[80px] rounded-[10px] border p-[5px] flex gap-[5px] overflow-hidden"
                          >
                            <div
                              style={{ backgroundColor: 'var(--rail)' }}
                              className="w-[18px] h-full rounded-[6px] p-[3px] flex flex-col items-center gap-[4px] shrink-0"
                            >
                              <span style={{ backgroundColor: 'var(--logo)' }} className="w-[8px] h-[8px] rounded-[3px] shrink-0" />
                              <span style={{ backgroundColor: 'var(--nav-act)' }} className="w-[10px] h-[10px] rounded-[3px] shrink-0" />
                              <span style={{ backgroundColor: 'var(--rail-ic)' }} className="w-[8px] h-[3px] rounded-full opacity-75 shrink-0" />
                            </div>
                            <div
                              style={{ backgroundColor: 'var(--panel)' }}
                              className="flex-1 h-full rounded-[7px] p-[5px] flex flex-col justify-between gap-[4px] min-w-0"
                            >
                              <div className="flex items-center justify-between gap-[4px]">
                                <div style={{ backgroundColor: 'var(--chip)' }} className="h-[9px] flex-1 rounded-full px-[4px] flex items-center">
                                  <span style={{ backgroundColor: 'var(--muted)' }} className="h-[3px] w-[55%] rounded-full opacity-70" />
                                </div>
                                <span style={{ backgroundColor: 'var(--pri)' }} className="h-[9px] w-[16px] rounded-[4px] shrink-0" />
                              </div>
                              <div className="flex gap-[4px] flex-1 min-h-0">
                                <div style={{ background: 'var(--hero)' }} className="w-[38%] rounded-[6px] p-[4px] flex flex-col justify-between shrink-0">
                                  <span style={{ backgroundColor: 'var(--hero-t)' }} className="h-[4px] w-[75%] rounded-full" />
                                  <span style={{ backgroundColor: 'var(--hero-m)' }} className="h-[3px] w-[55%] rounded-full" />
                                </div>
                                <div
                                  style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)' }}
                                  className="flex-1 rounded-[6px] border p-[4px] flex flex-col justify-between min-w-0"
                                >
                                  <span style={{ backgroundColor: 'var(--ink)' }} className="h-[4px] w-[50%] rounded-full" />
                                  <div className="grid grid-cols-4 gap-[3px]">
                                    <span style={{ backgroundColor: 'var(--m1)' }} className="h-[8px] rounded-[3px]" />
                                    <span style={{ backgroundColor: 'var(--m2)' }} className="h-[8px] rounded-[3px]" />
                                    <span style={{ backgroundColor: 'var(--m3)' }} className="h-[8px] rounded-[3px]" />
                                    <span style={{ backgroundColor: 'var(--m4)' }} className="h-[8px] rounded-[3px]" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start justify-between gap-[var(--s2,8px)] w-full">
                            <div className="flex flex-col gap-[2px] min-w-0">
                              <div className="t-card text-[var(--ink)]">{pal.name}</div>
                              <p className="t-cap text-[var(--muted)]">{pal.desc}</p>
                            </div>
                            {isSelected && (
                              <span className="w-[var(--s6,24px)] h-[var(--s6,24px)] rounded-full bg-[var(--pri)] text-[var(--on-pri)] flex items-center justify-center t-small shadow-xs shrink-0">
                                <Check size={16} strokeWidth={2} aria-hidden="true" />
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </SettingsAccordionRow>

          {/* 3. Layout, Row Density & Focus Mode */}
          <div data-guide-target="settings-focus-layout">
            <SettingsAccordionRow
              id="pref_layout"
              icon={<Layout size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={
                language === 'ar'
                  ? 'تخطيط الواجهة والكثافة'
                  : language === 'fr'
                  ? 'Interface et densité'
                  : 'Navigation Bar & Density'
              }
              summary={`${
                density === 'compact'
                  ? language === 'ar'
                    ? 'مكثف'
                    : language === 'fr'
                    ? 'Compact'
                    : 'Compact'
                  : density === 'comfortable'
                  ? language === 'ar'
                    ? 'مريح'
                    : language === 'fr'
                    ? 'Confortable'
                    : 'Comfortable'
                  : language === 'ar'
                  ? 'قياسي'
                  : language === 'fr'
                  ? 'Standard'
                  : 'Standard'
              } · ${
                isTopBarAutoHide
                  ? language === 'ar'
                    ? 'إخفاء تلقائي'
                    : language === 'fr'
                    ? 'Barre masquable'
                    : 'Auto-Hide Bar'
                  : language === 'ar'
                  ? 'شريط ثابت'
                  : language === 'fr'
                  ? 'Barre fixe'
                  : 'Fixed Bar'
              }${isFocusMode ? ` · ${t('focus_mode_label', language)}` : ''}${
                !tooltipsEnabled
                  ? ` · ${
                      language === 'ar'
                        ? 'التلميحات متوقفة'
                        : language === 'fr'
                        ? 'Infobulles masquées'
                        : 'Tooltips Off'
                    }`
                  : ''
              }`}
              isExpanded={isCoreExpanded('pref_layout')}
              isHighlighted={highlightedCoreRow === 'pref_layout'}
              onToggle={toggleCoreRow}
            >
              <div className="flex flex-col gap-[var(--card-gap,12px)]">
                {/* 3-Tier Row Density Selector */}
                <div data-sq="card" className="flex flex-wrap items-center justify-between gap-[var(--s3,12px)] p-[var(--s4,16px)] bg-[var(--card)] card-opt">
                  <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                    <div data-sq="ctl-sm" data-sq-border="none" className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center">
                      <Layout size={20} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                      <div className="t-card text-[var(--ink)]">
                        {language === 'ar' ? 'حجم وكثافة الصفوف' : language === 'fr' ? 'Densité des lignes' : 'Row Density'}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {density === 'compact'
                          ? (language === 'ar' ? 'مكثف: صفوف 56px، بطاقات 16px' : language === 'fr' ? 'Compact : lignes 56 px, cartes 16 px' : 'Compact: rows 56px, cards 16px')
                          : density === 'comfortable'
                          ? (language === 'ar' ? 'مريح: صفوف 80px، تباعد أوسع' : language === 'fr' ? 'Confortable : lignes 80 px, espacement large' : 'Comfortable: rows 80px, generous spacing')
                          : (language === 'ar' ? 'قياسي: صفوف 64px، بطاقات 20px' : language === 'fr' ? 'Standard : lignes 64 px, cartes 20 px' : 'Default: rows 64px, cards 20px')}
                      </div>
                    </div>
                  </div>
                  <LiveSegmentedControl
                    size="md"
                    aria-label={language === 'ar' ? 'حجم الصفوف' : language === 'fr' ? 'Taille des lignes' : 'Row size'}
                    value={density}
                    onValueChange={(val) => setDensity(val as 'compact' | 'default' | 'comfortable')}
                    options={[
                      {
                        value: 'compact',
                        label: language === 'ar' ? 'مكثف' : 'Compact',
                        icon: <Rows4 size={16} strokeWidth={2} aria-hidden="true" />,
                      },
                      {
                        value: 'default',
                        label: language === 'ar' ? 'قياسي' : 'Standard',
                        icon: <Rows3 size={16} strokeWidth={2} aria-hidden="true" />,
                      },
                      {
                        value: 'comfortable',
                        label: language === 'ar' ? 'مريح' : language === 'fr' ? 'Confortable' : 'Comfortable',
                        icon: <Rows2 size={16} strokeWidth={2} aria-hidden="true" />,
                      },
                    ]}
                  />
                </div>

                {/* Auto-Hide Switch */}
                <div data-sq="card" className="flex items-center justify-between p-[var(--s4,16px)] bg-[var(--card)] card-opt">
                  <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                    <div data-sq="ctl-sm" data-sq-border="none" className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center">
                      <ChevronUp size={20} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                      <div className="t-card text-[var(--ink)]">
                        {language === 'ar' ? 'إخفاء تلقائي للشريط العلوي' : language === 'fr' ? 'Masquage automatique' : 'Auto-Hide Top Bar'}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {isTopBarAutoHide
                          ? (language === 'ar' ? 'يختفي عند التمرير للأسفل' : language === 'fr' ? 'Masqué au défilement' : 'Hides on scroll down')
                          : (language === 'ar' ? 'ثابت ودائم الظهور' : language === 'fr' ? 'Toujours visible' : 'Always visible')}
                      </div>
                    </div>
                  </div>
                  <Toggle
                    aria-label="Toggle Top Bar Auto-hide"
                    checked={isTopBarAutoHide}
                    onCheckedChange={() => {
                      toggleTopBarAutoHide();
                    }}
                  />
                </div>

                {/* Focus Mode Switch */}
                <div data-sq="card" className="flex items-center justify-between gap-[var(--s3,12px)] p-[var(--s4,16px)] bg-[var(--card)] card-opt">
                  <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                    <div data-sq="ctl-sm" data-sq-border="none" className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center shrink-0">
                      <Focus size={20} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                      <div className="t-card text-[var(--ink)]">
                        {t('focus_mode_label', language)}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {isFocusMode
                          ? t('focus_mode_active_desc', language)
                          : t('focus_mode_settings_desc', language)}
                      </div>
                    </div>
                  </div>
                  <Toggle
                    aria-label="Toggle Focus Mode"
                    checked={isFocusMode}
                    onCheckedChange={() => {
                      toggleFocusMode();
                    }}
                  />
                </div>

                {/* Tooltips Switch */}
                <div
                  data-sq="card"
                  data-testid="settings-tooltips-card"
                  className="flex items-center justify-between gap-[var(--s3,12px)] p-[var(--s4,16px)] bg-[var(--card)] card-opt"
                >
                  <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                    <div
                      data-sq="ctl-sm"
                      data-sq-border="none"
                      className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center shrink-0"
                    >
                      {tooltipsEnabled ? (
                        <MessageSquareText size={20} strokeWidth={1.8} aria-hidden="true" />
                      ) : (
                        <MessageSquareOff size={20} strokeWidth={1.8} aria-hidden="true" />
                      )}
                    </div>
                    <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                      <div className="t-card text-[var(--ink)]">
                        {language === 'ar'
                          ? 'التلميحات عند التمرير'
                          : language === 'fr'
                          ? 'Infobulles'
                          : 'Tooltips'}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {tooltipsEnabled
                          ? language === 'ar'
                            ? 'إظهار التلميحات واختصارات لوحة المفاتيح عند التمرير'
                            : language === 'fr'
                            ? 'Afficher les infobulles et raccourcis au survol'
                            : 'Show hover hints and shortcut tooltips'
                          : language === 'ar'
                          ? 'مخفية ومعطّلة بالكامل في جميع الشاشات'
                          : language === 'fr'
                          ? 'Masquées et désactivées dans toute l’application'
                          : 'Hidden and disabled across the app'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
                    <span className="t-small font-medium text-[var(--muted)]">
                      {tooltipsEnabled
                        ? language === 'ar'
                          ? 'مفعّلة'
                          : language === 'fr'
                          ? 'Activées'
                          : 'On'
                        : language === 'ar'
                        ? 'مخفية'
                        : language === 'fr'
                        ? 'Masquées'
                        : 'Off'}
                    </span>
                    <Toggle
                      data-testid="settings-tooltips-toggle"
                      aria-label={
                        language === 'ar'
                          ? 'إظهار أو إخفاء التلميحات'
                          : language === 'fr'
                          ? 'Afficher ou masquer les infobulles'
                          : 'Show or hide tooltips'
                      }
                      checked={tooltipsEnabled}
                      onCheckedChange={(nextEnabled) => {
                        setTooltipsEnabled(nextEnabled);
                      }}
                    />
                  </div>
                </div>

                {currentBusinessConfig.setupState?.dismissed && (
                  <div data-sq="card" className="p-[var(--s3,12px)] bg-[var(--card)] flex items-center justify-between gap-[var(--s3,12px)]">
                    <span className="t-small font-semibold text-[var(--ink)]">
                      {language === 'ar'
                        ? 'دليل الإعداد في الرئيسية مخفي'
                        : language === 'fr'
                        ? "Bannière de configuration sur l'accueil masquée"
                        : 'Home setup checklist banner is dismissed'}
                    </span>
                    <AtriumButton
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        restoreSetupBanner();
                      }}
                    >
                      {language === 'ar' ? 'إظهار في الرئيسية' : language === 'fr' ? 'Réafficher' : 'Restore'}
                    </AtriumButton>
                  </div>
                )}
              </div>
            </SettingsAccordionRow>
          </div>

          {/* 4. Motion, Animations & Sound Feedback */}
          <div data-guide-target="settings-motion-sound">
            <SettingsAccordionRow
              id="pref_motion_audio"
              icon={<Zap size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={
                language === 'ar'
                  ? 'الحركة والأصوات والتنبيهات'
                  : language === 'fr'
                  ? 'Animations & Retours sonores'
                  : 'Motion, Animations & Sound'
              }
              summary={`${
                motionTier === 'off'
                  ? language === 'ar'
                    ? 'فوري'
                    : language === 'fr'
                    ? 'Instantané'
                    : 'Instant'
                  : motionTier === 'lite'
                  ? language === 'ar'
                    ? 'خفيف'
                    : language === 'fr'
                    ? 'Léger'
                    : 'Lite'
                  : language === 'ar'
                  ? 'كامل'
                  : language === 'fr'
                  ? 'Complet'
                  : 'Full'
              } · ${
                soundMuted
                  ? language === 'ar'
                    ? 'مكتوم'
                    : language === 'fr'
                    ? 'Muet'
                    : 'Muted'
                  : `${soundVolume}%`
              }`}
              isExpanded={isCoreExpanded('pref_motion_audio')}
              isHighlighted={highlightedCoreRow === 'pref_motion_audio'}
              onToggle={toggleCoreRow}
            >
              <div className="flex flex-col gap-[var(--card-gap,12px)]">
                {/* Motion & Animations Tier */}
                <div
                  data-sq="card"
                  data-testid="settings-motion-card"
                  className="flex flex-col gap-[var(--s3,12px)] p-[var(--s4,16px)] bg-[var(--card)] card-opt"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]">
                    <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                      <div
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center shrink-0"
                      >
                        <Zap size={20} strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                        <div className="t-card text-[var(--ink)]">
                          {language === 'ar'
                            ? 'الحركة والرسوم المتحركة'
                            : language === 'fr'
                            ? 'Mouvement et animations'
                            : 'Motion & Animations'}
                        </div>
                        <div className="t-cap text-[var(--muted)]">
                          {motionTier === 'off'
                            ? language === 'ar'
                              ? 'فوري: بدون رسوم متحركة (0ms)'
                              : language === 'fr'
                              ? 'Instantané : zéro animation (0 ms)'
                              : 'Instant: zero animations (0ms)'
                            : motionTier === 'lite'
                            ? language === 'ar'
                              ? 'خفيف: انتقالات هادئة وتقليل الحركة'
                              : language === 'fr'
                              ? 'Léger : transitions douces, mouvement réduit'
                              : 'Lite: calm fades, reduced motion'
                            : language === 'ar'
                            ? 'كامل: حركة ناعمة وتفاعلات دقيقة'
                            : language === 'fr'
                            ? 'Complet : ressorts fluides et micro-interactions'
                            : 'Full: fluid springs & micro-interactions'}
                        </div>
                      </div>
                    </div>
                    <LiveSegmentedControl
                      size="md"
                      className="whitespace-nowrap shrink-0"
                      aria-label={
                        language === 'ar'
                          ? 'وضع الحركة'
                          : language === 'fr'
                          ? 'Mode d’animation'
                          : 'Motion mode'
                      }
                      value={motionTier}
                      onValueChange={(val) => setMotionTier(val as 'full' | 'lite' | 'off')}
                      options={[
                        {
                          value: 'full',
                          label: language === 'ar' ? 'كامل' : language === 'fr' ? 'Complet' : 'Full',
                        },
                        {
                          value: 'lite',
                          label: language === 'ar' ? 'خفيف' : language === 'fr' ? 'Léger' : 'Lite',
                        },
                        {
                          value: 'off',
                          label: language === 'ar' ? 'فوري' : language === 'fr' ? 'Instantané' : 'Instant',
                        },
                      ]}
                    />
                  </div>

                  {workspaceMotionDefault && (personalMotionOverride || motionTier !== workspaceMotionDefault) && (
                    <div className="flex items-center justify-between gap-[var(--s2,8px)] pt-[var(--s2,8px)] border-t border-[var(--line)]">
                      <span className="t-cap text-[var(--muted)]">
                        {language === 'ar'
                          ? `الافتراضي لمساحة العمل: ${workspaceMotionDefault === 'off' ? 'فوري' : workspaceMotionDefault === 'lite' ? 'خفيف' : 'كامل'}`
                          : language === 'fr'
                          ? `Défaut de l’espace : ${workspaceMotionDefault === 'off' ? 'Instantané' : workspaceMotionDefault === 'lite' ? 'Léger' : 'Complet'}`
                          : `Workspace default: ${workspaceMotionDefault === 'off' ? 'Instant' : workspaceMotionDefault === 'lite' ? 'Lite' : 'Full'}`}
                      </span>
                      <AtriumButton
                        size="xs"
                        variant="secondary"
                        icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => clearPersonalMotionOverride()}
                        className="whitespace-nowrap shrink-0"
                      >
                        {language === 'ar'
                          ? 'إعادة للافتراضي'
                          : language === 'fr'
                          ? 'Rétablir par défaut'
                          : 'Reset to workspace default'}
                      </AtriumButton>
                    </div>
                  )}

                  {permissionContext.isExecutive && !effectivePreferencesOnly && !isSettingsViewOnly && (
                    <div className="flex items-center justify-between gap-[var(--s3,12px)] pt-[var(--s2,8px)] border-t border-[var(--line)]">
                      <span className="t-small font-medium text-[var(--ink)]">
                        {language === 'ar'
                          ? 'تطبيق كافتراضي لمساحة العمل'
                          : language === 'fr'
                          ? 'Appliquer par défaut à l’espace'
                          : 'Apply to Workspace Default'}
                      </span>
                      <Toggle
                        aria-label={
                          language === 'ar'
                            ? 'تطبيق كافتراضي لمساحة العمل'
                            : language === 'fr'
                            ? 'Appliquer par défaut à l’espace'
                            : 'Apply to Workspace Default'
                        }
                        checked={workspaceMotionDefault === motionTier}
                        onCheckedChange={(checked) => {
                          setWorkspaceDefaultMotionTier(checked ? motionTier : null);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Sound & Audio Feedback */}
                <div
                  data-sq="card"
                  data-testid="settings-sound-card"
                  className="flex flex-col gap-[var(--s3,12px)] p-[var(--s4,16px)] bg-[var(--card)] card-opt"
                >
                  <div className="flex items-center justify-between gap-[var(--s3,12px)]">
                    <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                      <div
                        data-sq="ctl-sm"
                        data-sq-border="none"
                        className="w-[var(--tile-sm,32px)] h-[var(--tile-sm,32px)] bg-[var(--tile)] text-[var(--ink)] flex items-center justify-center shrink-0"
                      >
                        {soundMuted || soundVolume <= 0 ? (
                          <VolumeX size={20} strokeWidth={1.8} aria-hidden="true" />
                        ) : (
                          <Volume2 size={20} strokeWidth={1.8} aria-hidden="true" />
                        )}
                      </div>
                      <div className="t-card text-[var(--ink)]">
                        {language === 'ar'
                          ? 'الأصوات والتنبيهات الصوتية'
                          : language === 'fr'
                          ? 'Sons et retours audio'
                          : 'Sound & Audio Feedback'}
                      </div>
                    </div>
                    <div className="flex items-center gap-[var(--s2,8px)] shrink-0">
                      <span className="t-small font-medium text-[var(--muted)]">
                        {soundMuted
                          ? language === 'ar'
                            ? 'مكتوم'
                            : language === 'fr'
                            ? 'Muet'
                            : 'Muted'
                          : language === 'ar'
                          ? 'مفعّل'
                          : language === 'fr'
                          ? 'Activé'
                          : 'Active'}
                      </span>
                      <Toggle
                        data-sound="none"
                        data-testid="settings-sound-mute-toggle"
                        aria-label={
                          language === 'ar'
                            ? 'كتم أصوات التطبيق'
                            : language === 'fr'
                            ? 'Couper les sons de l’application'
                            : 'Mute application sounds'
                        }
                        checked={soundMuted}
                        onCheckedChange={(nextMuted) => {
                          setSoundMuted(nextMuted);
                          if (!nextMuted && soundVolume > 0) {
                            previewSoundLevel(soundVolume);
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-[var(--s3,12px)] pt-[var(--s2,8px)] border-t border-[var(--line)]">
                    <label
                      htmlFor="settings-sound-volume-slider"
                      className="t-small font-medium text-[var(--ink)] shrink-0"
                    >
                      {language === 'ar'
                        ? 'مستوى الصوت'
                        : language === 'fr'
                        ? 'Volume sonore'
                        : 'Volume'}
                    </label>
                    <div className="flex items-center gap-[var(--s3,12px)] flex-1 max-w-[280px]">
                      <input
                        id="settings-sound-volume-slider"
                        data-testid="settings-sound-volume-slider"
                        data-sound="none"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={soundMuted ? 0 : soundVolume}
                        aria-label={
                          language === 'ar'
                            ? 'مستوى صوت الواجهة'
                            : language === 'fr'
                            ? 'Volume des retours sonores'
                            : 'Audio feedback volume'
                        }
                        onChange={(e) => {
                          const nextVol = Number(e.target.value);
                          if (soundMuted && nextVol > 0) {
                            setSoundMuted(false);
                          }
                          setSoundVolume(nextVol);
                        }}
                        onPointerUp={(e) => {
                          const val = Number((e.target as HTMLInputElement).value);
                          if (val > 0) {
                            previewSoundLevel(val);
                          }
                        }}
                        onKeyUp={(e) => {
                          if (
                            e.key === 'ArrowLeft' ||
                            e.key === 'ArrowRight' ||
                            e.key === 'ArrowUp' ||
                            e.key === 'ArrowDown'
                          ) {
                            const val = Number((e.target as HTMLInputElement).value);
                            if (val > 0) {
                              previewSoundLevel(val);
                            }
                          }
                        }}
                        className="w-full accent-[var(--pri)] cursor-pointer"
                      />
                      <span
                        data-testid="settings-sound-volume-value"
                        className="t-small font-semibold tabular-nums text-[var(--ink)] w-[42px] text-end shrink-0"
                      >
                        {soundMuted ? 0 : soundVolume}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </SettingsAccordionRow>
          </div>
        </div>
      )}

      {displayTab === 'license' && (
        <SettingsPlanTab
          subscription={subscription}
          businesses={businesses}
          branches={branches}
          devices={devices}
          activeStaffCount={activeStaffCount}
          language={language}
          isViewOnly={isSettingsViewOnly}
          isOwner={(currentUser?.role || '').toLowerCase() === 'owner'}
          onOpenVoucherModal={onOpenVoucherModal}
          onOpenUpgradeModal={() => openDesktopUpgradeModal('general')}
        />
      )}

      {displayTab === 'cloud_backup' && (
        <div data-guide-target="settings-cloud-backup" className="flex flex-col gap-[var(--card-gap,12px)]">
          {/* 1. Cloud Sync */}
          <SettingsAccordionRow
            id="cloud_sync"
            icon={<Database size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={t('settings_supabase_title', language)}
            summary={`${
              !isSupabaseConfigured
                ? language === 'ar'
                  ? 'تخزين محلي فقط'
                  : language === 'fr'
                  ? 'Mode local'
                  : 'Local-Only'
                : !syncLedger.isOnline || supabaseStatus === 'offline'
                ? language === 'ar'
                  ? 'غير متصل'
                  : language === 'fr'
                  ? 'Hors-ligne'
                  : 'Offline'
                : isSyncing || syncLedger.isSyncingQueue || supabaseStatus === 'connecting'
                ? language === 'ar'
                  ? 'مزامنة...'
                  : language === 'fr'
                  ? 'Sync...'
                  : 'Syncing'
                : language === 'ar'
                ? 'متصل بالسحابة'
                : language === 'fr'
                ? 'Connecté'
                : 'Connected'
            } · ${
              syncLedger.lastSyncedAt || lastSyncedAt
                ? new Date(syncLedger.lastSyncedAt || lastSyncedAt!).toLocaleTimeString()
                : language === 'ar'
                ? 'لم تتم المزامنة'
                : language === 'fr'
                ? 'Jamais synchronisé'
                : 'Never synced'
            }`}
            isExpanded={isCoreExpanded('cloud_sync')}
            isHighlighted={highlightedCoreRow === 'cloud_sync'}
            onToggle={toggleCoreRow}
            inlineControl={
              <div className="flex items-center gap-[var(--s2,8px)]">
                <button
                  type="button"
                  data-sq="ctl-sm"
                  onClick={() => setIsAuditLogOpen(true)}
                  className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] t-small font-semibold bg-[var(--chip)] text-[var(--ink)] hover:bg-[var(--hover)] hidden sm:flex items-center gap-[var(--btn-sm-gap,6px)] cursor-pointer transition-colors whitespace-nowrap"
                >
                  <History size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{language === 'ar' ? 'سجل التدقيق' : language === 'fr' ? 'Audit' : 'Audit Log'}</span>
                </button>
                <button
                  type="button"
                  data-sq="ctl-sm"
                  onClick={() => (syncErrorMessage || syncLedger.lastError ? retryCloudSync() : syncWithSupabase())}
                  disabled={isSyncing || isSettingsViewOnly || !isSupabaseConfigured}
                  className="h-[var(--btn-sm-h,32px)] px-[var(--btn-sm-px,12px)] t-small font-semibold bg-[var(--chip)] text-[var(--ink)] hover:bg-[var(--hover)] flex items-center gap-[var(--btn-sm-gap,6px)] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <RotateCw size={16} strokeWidth={2} aria-hidden="true" className={isSyncing ? 'animate-spin' : ''} />
                  <span>
                    {isSyncing
                      ? language === 'ar'
                        ? 'مزامنة...'
                        : language === 'fr'
                        ? 'Sync...'
                        : 'Syncing...'
                      : language === 'ar'
                      ? 'مزامنة'
                      : language === 'fr'
                      ? 'Synchroniser'
                      : 'Sync Now'}
                  </span>
                </button>
              </div>
            }
          >
            <div className="flex flex-col gap-[var(--card-gap,12px)]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--card-gap,12px)]">
                <div data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
                  <span className="t-small text-[var(--muted)]">
                    {language === 'ar' ? 'حالة الاتصال' : language === 'fr' ? 'Connexion Cloud' : 'Cloud Connection'}
                  </span>
                  <span
                    className={`t-card ${
                      isSupabaseConfigured && syncLedger.isOnline && supabaseStatus === 'connected'
                        ? 'text-[var(--ok-fg)]'
                        : 'text-[var(--ink)]'
                    }`}
                  >
                    {!isSupabaseConfigured
                      ? language === 'ar'
                        ? 'غير مفعّل (وضع محلي)'
                        : language === 'fr'
                        ? 'Non configuré (local)'
                        : 'Unconfigured (Local)'
                      : !syncLedger.isOnline
                      ? language === 'ar'
                        ? 'الشبكة مقطوعة'
                        : language === 'fr'
                        ? 'Navigateur hors-ligne'
                        : 'Browser Offline'
                      : supabaseStatus === 'connected'
                      ? language === 'ar'
                        ? 'متصل'
                        : language === 'fr'
                        ? 'Connecté'
                        : 'Connected'
                      : supabaseStatus === 'connecting'
                      ? language === 'ar'
                        ? 'جاري الاتصال...'
                        : language === 'fr'
                        ? 'Connexion...'
                        : 'Connecting...'
                      : language === 'ar'
                      ? 'متوقف مؤقتاً'
                      : language === 'fr'
                      ? 'Déconnecté'
                      : 'Disconnected'}
                  </span>
                </div>

                <div data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
                  <span className="t-small text-[var(--muted)]">
                    {language === 'ar' ? 'طابور التغييرات والتعارضات' : language === 'fr' ? 'File d’attente & Conflits' : 'Pending Queue & Conflicts'}
                  </span>
                  <span className="t-card text-[var(--ink)] tabular-nums">
                    {syncLedger.pendingQueueCount} {language === 'ar' ? 'معلق' : language === 'fr' ? 'en attente' : 'queued'} ·{' '}
                    {syncLedger.inFlightCount} {language === 'ar' ? 'قيد الإرسال' : language === 'fr' ? 'en cours' : 'saving'}
                  </span>
                  {(syncLedger.quarantinedCount > 0 || syncLedger.conflictsCount > 0) && (
                    <span className="t-cap text-amber-700 dark:text-amber-300 tabular-nums">
                      {syncLedger.quarantinedCount} {language === 'ar' ? 'متعثر' : language === 'fr' ? 'en erreur' : 'failed'} ·{' '}
                      {syncLedger.conflictsCount} {language === 'ar' ? 'تعارض' : language === 'fr' ? 'conflit(s)' : 'conflict(s)'}
                    </span>
                  )}
                </div>

                <div data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
                  <span className="t-small text-[var(--muted)]">
                    {language === 'ar' ? 'آخر مزامنة سحابية' : language === 'fr' ? 'Dernière synchro' : 'Last Cloud Sync'}
                  </span>
                  <span className="t-card text-[var(--ink)] tabular-nums">
                    {syncLedger.lastSyncedAt || lastSyncedAt
                      ? new Date(syncLedger.lastSyncedAt || lastSyncedAt!).toLocaleString()
                      : language === 'ar'
                      ? 'لم تتم المزامنة بعد'
                      : language === 'fr'
                      ? 'Aucune synchro'
                      : 'Not synced yet'}
                  </span>
                </div>
              </div>

              {(syncErrorMessage || syncLedger.lastError) && (
                <div
                  data-sq="card"
                  style={{ '--sq-stroke': 'rgba(244,63,94,0.4)' } as React.CSSProperties}
                  className="p-[var(--s3,12px)] bg-rose-50 dark:bg-rose-950/40 t-cap text-rose-700 dark:text-rose-300 flex items-center justify-between gap-[var(--s2,8px)]"
                >
                  <div className="flex items-center gap-[var(--s2,8px)]">
                    <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                    <span>{syncErrorMessage || syncLedger.lastError}</span>
                  </div>
                  <Button type="button" tone="soft" size={28} onClick={() => retryCloudSync()}>
                    {language === 'ar' ? 'إعادة المحاولة' : language === 'fr' ? 'Réessayer' : 'Retry'}
                  </Button>
                </div>
              )}
            </div>
          </SettingsAccordionRow>

          {/* 2. Local JSON Backup & Restore */}
          <SettingsAccordionRow
            id="local_backup"
            icon={<HardDrive size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={language === 'ar' ? 'النسخ الاحتياطي واستعادة JSON' : language === 'fr' ? 'Sauvegarde & Restauration JSON' : 'JSON Backup & Restore'}
            summary={`${businesses.length} ${
              language === 'ar' ? 'منشأة' : language === 'fr' ? 'entité(s)' : 'business(es)'
            } · ${branches.length} ${
              language === 'ar' ? 'فروع' : language === 'fr' ? 'agences' : 'branches'
            }`}
            isExpanded={isCoreExpanded('local_backup')}
            isHighlighted={highlightedCoreRow === 'local_backup'}
            onToggle={toggleCoreRow}
            inlineControl={
              <div className="flex items-center gap-[var(--s2,8px)]">
                <Button
                  type="button"
                  tone="soft"
                  size="sm"
                  leading={<Download size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    void handleExportDataBackup();
                  }}
                >
                  {language === 'ar' ? 'تصدير JSON' : language === 'fr' ? 'Exporter JSON' : 'Export JSON'}
                </Button>
                <LiquidButton
                  kind="import"
                  size="sm"
                  tone="ink"
                  disabled={isSettingsViewOnly}
                  labels={{
                    idle: t('settings_restore_backup', language),
                    busy: language === 'ar' ? 'استعادة...' : 'Restauration...',
                    done: language === 'ar' ? 'تمت' : 'Restauré',
                  }}
                  onPress={() => {
                    if (!isSettingsViewOnly) fileInputRef.current?.click();
                  }}
                />
              </div>
            }
          >
            <div className="flex flex-col gap-[var(--card-gap,12px)]">
              {/* Optional AES-256-GCM Export Encryption Control */}
              <div
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
              >
                <div className="flex items-center gap-[var(--s2,8px)]">
                  <Shield size={18} strokeWidth={1.8} className="text-[var(--brand-text)] shrink-0" aria-hidden="true" />
                  <div className="flex flex-col">
                    <span className="t-small font-semibold text-[var(--ink)]">
                      {language === 'ar'
                        ? 'تشفير ملف النسخة بكلمة مرور (AES-256-GCM)'
                        : language === 'fr'
                        ? 'Chiffrer l’export par mot de passe (AES-256-GCM)'
                        : 'Encrypt exported backup with passphrase (AES-256-GCM)'}
                    </span>
                    <span className="t-cap text-[var(--muted)]">
                      {language === 'ar'
                        ? 'يحمي ملف التصدير المحمول فقط ولا يغيّر التخزين المحلي'
                        : language === 'fr'
                        ? 'Protège uniquement le fichier exporté avec PBKDF2-SHA256'
                        : 'Protects downloaded backup file using PBKDF2-SHA256 + AES-GCM'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-[var(--s2,8px)]">
                  {encryptExportEnabled && (
                    <input
                      type="password"
                      value={exportPassphrase}
                      onChange={(e) => setExportPassphrase(e.target.value)}
                      placeholder={language === 'ar' ? 'كلمة المرور (6+ أحرف)' : language === 'fr' ? 'Mot de passe (6+ car.)' : 'Passphrase (6+ chars)'}
                      aria-label="Export encryption passphrase"
                      data-sq="ctl"
                      className="h-[34px] px-3 bg-[var(--panel)] text-[var(--ink)] t-small w-48"
                    />
                  )}
                  <Toggle
                    aria-label="Encrypt backup export"
                    checked={encryptExportEnabled}
                    onCheckedChange={(checked) => {
                      setEncryptExportEnabled(checked);
                      if (!checked) setExportPassphrase('');
                    }}
                  />
                </div>
              </div>

              <SettingsBackupStatsGrid
                businessesCount={businesses.length}
                branchesCount={branches.length}
                language={language}
              />

              {exportedStatus && (
                <div
                  data-sq="card"
                  style={{ '--sq-stroke': 'var(--ok-fg)' } as React.CSSProperties}
                  className="p-[var(--s3,12px)] bg-[var(--ok-bg)] t-cap text-[var(--ok-fg)] flex items-center gap-[var(--s2,8px)]"
                >
                  <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" className="shrink-0" />
                  <span>{exportedStatus}</span>
                </div>
              )}
            </div>
          </SettingsAccordionRow>
        </div>
      )}

      {displayTab === 'branches_devices' && (
        <div data-guide-target="settings-branches-devices" className="flex flex-col gap-[var(--card-gap,12px)]">
          {/* Interactive Auto-ID Hardware Peripherals & Messaging Gateway Status */}
          <AutoIdPeripheralsPod
            language={language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr'}
            isViewOnly={isSettingsViewOnly}
            focusSection={settingsFocusSection}
            onClearFocus={clearSettingsFocusSection}
          />

          {/* Branches Management */}
          <SettingsAccordionRow
            id="branches_list"
            icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={t('settings_branches_title', language)}
            summary={
              isOwnerSession
                ? `${branches.length} / ${subscription.plan.maxBranches} · ${subscription.plan.name}`
                : `${visibleBranches.length} ${
                    language === 'ar' ? 'فرع مصرح' : language === 'fr' ? 'site(s) autorisé(s)' : 'assigned site(s)'
                  }`
            }
            isExpanded={isCoreExpanded('branches_list')}
            isHighlighted={highlightedCoreRow === 'branches_list'}
            onToggle={toggleCoreRow}
            inlineControl={
              isOwnerSession ? (
                <AtriumButton
                  disabled={isSettingsViewOnly}
                  onClick={handleOpenAddBranch}
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  size="xs"
                >
                  {t('settings_add_branch', language)}
                </AtriumButton>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-[var(--card-gap,12px)]">
              {isOwnerSession && branches.length >= subscription.plan.maxBranches && (
                <div data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]">
                  <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--ink)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                    <span className="t-small font-semibold text-[var(--ink)] tabular-nums">
                      {language === 'ar'
                        ? `تم بلوغ حد الفروع (${branches.length}/${subscription.plan.maxBranches}) في باقة ${subscription.plan.name}`
                        : language === 'fr'
                        ? `Limite de ${branches.length}/${subscription.plan.maxBranches} agences atteinte sur l'offre ${subscription.plan.name}`
                        : `Branch limit reached (${branches.length}/${subscription.plan.maxBranches}) on ${subscription.plan.name}`}
                    </span>
                  </div>
                  <AtriumButton
                    type="button"
                    variant="primary"
                    size="xs"
                    onClick={() => openDesktopUpgradeModal('branch_limit')}
                    className="shrink-0 self-start sm:self-auto whitespace-nowrap"
                  >
                    {language === 'ar' ? 'ترقية الباقة' : language === 'fr' ? 'Voir les offres' : 'Upgrade Plan'}
                  </AtriumButton>
                </div>
              )}

              <div className="flex flex-col gap-[var(--row-gap,8px)]">
                {visibleBranches.map((b) => (
                  <div key={b.id} data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex items-center justify-between gap-[var(--s4,16px)]">
                    <div className="flex flex-col gap-[var(--s1,4px)]">
                      <div className="flex items-center gap-[var(--s2,8px)] flex-wrap">
                        <span className="t-card text-[var(--ink)]">{b.name}</span>
                        <span className="tabular-nums t-cap text-[var(--muted)] font-mono">
                          · {b.code}
                        </span>
                        {b.isMainBranch && (
                          <span className="t-cap font-semibold text-[var(--brand-text)]">
                            · {language === 'ar' ? 'المقر الرئيسي' : language === 'fr' ? 'Siège' : 'HQ'}
                          </span>
                        )}
                      </div>
                      <div className="t-cap text-[var(--muted)]">
                        {b.address || (language === 'ar' ? 'العنوان غير محدد' : language === 'fr' ? 'Adresse non renseignée' : 'Address not set')} · {b.phone || (language === 'ar' ? 'بدون هاتف' : language === 'fr' ? 'Sans téléphone' : 'No phone')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="t-cap font-medium text-[var(--muted)]">
                        {b.operationalStatus === 'paused'
                          ? language === 'ar' ? 'متوقف مؤقتاً' : language === 'fr' ? 'En pause' : 'Paused'
                          : language === 'ar' ? 'مفتوح' : language === 'fr' ? 'Ouvert' : 'Configured'}
                      </span>
                      {isOwnerSession && (
                        <button
                          type="button"
                          disabled={isSettingsViewOnly}
                          onClick={() =>
                            setEditingBranch({
                              id: b.id,
                              name: b.name,
                              code: b.code || '',
                              address: b.address || '',
                              phone: b.phone || '',
                            })
                          }
                          aria-label={`Edit ${b.name}`}
                          className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--hover)] rounded-full cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Pencil size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SettingsAccordionRow>

          {/* Authorized Devices & Terminals */}
          <SettingsAccordionRow
            id="devices_list"
            icon={<Monitor size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={t('settings_terminals_title', language)}
            summary={`${devices.length} / ${subscription.plan.maxDevices} ${
              language === 'ar' ? 'أجهزة مسجلة' : language === 'fr' ? 'terminaux enregistrés' : 'terminals registered'
            }`}
            isExpanded={isCoreExpanded('devices_list')}
            isHighlighted={highlightedCoreRow === 'devices_list'}
            onToggle={toggleCoreRow}
            inlineControl={
              <div className="flex items-center gap-2">
                {!devices.some((d) => d.hardwareId === currentBrowserHwId) && (
                  <AtriumButton
                    disabled={isSettingsViewOnly}
                    variant="secondary"
                    onClick={handleRegisterThisBrowserTerminal}
                    size="xs"
                  >
                    {language === 'ar' ? 'ربط هذا المتصفح' : language === 'fr' ? 'Lier ce terminal' : 'Bind This Browser'}
                  </AtriumButton>
                )}
                <AtriumButton
                  disabled={isSettingsViewOnly}
                  onClick={() => setIsAddDeviceOpen(true)}
                  icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  size="xs"
                >
                  {t('settings_register_terminal', language)}
                </AtriumButton>
              </div>
            }
          >
            <div className="flex flex-col gap-[var(--row-gap,8px)]">
              {devices.map((dev) => {
                const isThisBrowser = dev.hardwareId === currentBrowserHwId;
                return (
                  <div key={dev.id} data-sq="card" className="p-[var(--s4,16px)] card-opt bg-[var(--card)] flex items-center justify-between gap-[var(--s4,16px)]">
                    <div className="flex items-center gap-[var(--card-head-gap,12px)]">
                      <div data-sq="tile" className="w-9 h-9 bg-[var(--tile)] flex items-center justify-center text-[var(--ink)] shrink-0">
                        <Monitor size={20} strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <div className="flex flex-col gap-[var(--name-sub-gap,2px)]">
                        <div className="t-card text-[var(--ink)]">{dev.label}</div>
                        <div className="t-cap text-[var(--muted)] tabular-nums">
                          ID: {dev.hardwareId} · {new Date(dev.registeredAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-[var(--s3,12px)]">
                      {isThisBrowser ? (
                        <span className="t-small text-[var(--brand-text)] font-semibold">
                          {language === 'ar' ? 'هذا المتصفح' : language === 'fr' ? 'Ce navigateur' : 'This Browser'}
                        </span>
                      ) : (
                        <span className="t-cap text-[var(--muted)]">
                          {language === 'ar' ? 'مسجّل' : language === 'fr' ? 'Enregistré' : 'Registered'}
                        </span>
                      )}
                      {devices.length > 1 && (
                        <button
                          type="button"
                          disabled={isSettingsViewOnly}
                          onClick={() => !isSettingsViewOnly && revokeDevice(dev.id)}
                          className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] flex items-center justify-center t-small text-rose-600 hover:text-rose-700 cursor-pointer rounded-full hover:bg-rose-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          title={language === 'ar' ? 'حذف' : language === 'fr' ? 'Révoquer' : 'Revoke'}
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SettingsAccordionRow>
        </div>
      )}

      {/* Add Device Modal */}
      <Modal
        isOpen={isAddDeviceOpen}
        onClose={() => setIsAddDeviceOpen(false)}
        title={language === 'ar' ? 'إضافة جهاز' : language === 'fr' ? 'Ajouter Terminal' : 'Add Terminal'}
      >
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleRegisterDevice} className="flex flex-col gap-[var(--modal-gap,20px)]">
          {deviceError && (
            <div
              role="alert"
              data-sq="card"
              style={{ '--sq-stroke': 'rgba(244,63,94,0.4)' } as React.CSSProperties}
              className="p-[var(--s3,12px)] bg-rose-50 text-rose-700 t-cap"
            >
              {deviceError}
            </div>
          )}

          <LabelInput
            field="DeviceLabel"
            label={language === 'ar' ? 'اسم الجهاز *' : language === 'fr' ? 'Nom *' : 'Device Name *'}
            required
            value={deviceLabel}
            onChange={setDeviceLabel}
            placeholder="Caisse 2"
            width="100%"
            height={40}
            corner={12}
          />

          <LabelInput
            field="HardwareId"
            label={language === 'ar' ? 'معرّف الجهاز *' : language === 'fr' ? 'ID Matériel *' : 'Device ID *'}
            required
            value={deviceHwId}
            onChange={setDeviceHwId}
            placeholder="POS-03"
            width="100%"
            height={40}
            corner={12}
          />

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s3,12px)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsAddDeviceOpen(false)}
            >
              {language === 'ar' ? 'إلغاء' : language === 'fr' ? 'Annuler' : 'Cancel'}
            </Button>
            <AtriumButton
              type="submit"
              size="md"
            >
              {language === 'ar' ? 'حفظ' : language === 'fr' ? 'Autoriser' : 'Authorize'}
            </AtriumButton>
          </div>
        </form>
      </Modal>

      {/* Edit Branch Modal */}
      <Modal
        isOpen={Boolean(editingBranch)}
        onClose={() => {
          setEditingBranch(null);
          setEditBranchError(null);
        }}
        title={language === 'ar' ? 'تعديل الفرع' : language === 'fr' ? 'Modifier la succursale' : 'Edit Branch'}
      >
        {editingBranch && (
          <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSaveBranchEdit} className="flex flex-col gap-[var(--modal-gap,20px)]">
            {editBranchError && (
              <div
                role="alert"
                data-sq="card"
                style={{ '--sq-stroke': 'rgba(244,63,94,0.4)' } as React.CSSProperties}
                className="p-[var(--s3,12px)] bg-rose-50 dark:bg-rose-950/40 text-rose-700 t-cap"
              >
                {editBranchError}
              </div>
            )}

            <LabelInput
              field="EditBranchName"
              label={language === 'ar' ? 'اسم الفرع *' : language === 'fr' ? 'Nom *' : 'Branch Name *'}
              required
              value={editingBranch.name}
              onChange={(v) => setEditingBranch((prev) => (prev ? { ...prev, name: v } : prev))}
              width="100%"
              height={40}
              corner={12}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--card-gap,12px)]">
              <LabelInput
                field="EditBranchCode"
                label={language === 'ar' ? 'الرمز *' : language === 'fr' ? 'Code *' : 'Code *'}
                required
                value={editingBranch.code}
                onChange={(v) => setEditingBranch((prev) => (prev ? { ...prev, code: v } : prev))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="EditBranchPhone"
                label={language === 'ar' ? 'الهاتف' : language === 'fr' ? 'Téléphone' : 'Phone'}
                type="tel"
                value={editingBranch.phone}
                onChange={(v) => setEditingBranch((prev) => (prev ? { ...prev, phone: v } : prev))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <LabelInput
              field="EditBranchAddress"
              label={language === 'ar' ? 'العنوان' : language === 'fr' ? 'Adresse' : 'Address'}
              value={editingBranch.address}
              onChange={(v) => setEditingBranch((prev) => (prev ? { ...prev, address: v } : prev))}
              width="100%"
              height={40}
              corner={12}
            />

            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s3,12px)]">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => {
                  setEditingBranch(null);
                  setEditBranchError(null);
                }}
              >
                {language === 'ar' ? 'إلغاء' : language === 'fr' ? 'Annuler' : 'Cancel'}
              </Button>
              <AtriumButton type="submit" size="md">
                {language === 'ar' ? 'حفظ' : language === 'fr' ? 'Enregistrer' : 'Save'}
              </AtriumButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Restore Database Modal */}
      <Modal
        isOpen={isRestoreModalOpen}
        onClose={() => {
          setIsRestoreModalOpen(false);
          setPendingBackupContent(null);
          setPendingBackupMeta(null);
          setPendingEncryptedEnvelope(null);
          setRestorePassphrase('');
          setRestoreDecryptError(null);
        }}
        title={language === 'ar' ? 'استعادة قاعدة البيانات من النسخة الاحتياطية' : language === 'fr' ? 'Restaurer la base de données' : 'Restore Database from Backup'}
      >
        {pendingEncryptedEnvelope && !pendingBackupMeta ? (
          <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={(e) => void handleDecryptPendingBackup(e)} className="flex flex-col gap-[var(--modal-gap,20px)]">
            <div
              data-sq="card"
              className="p-[var(--s4,16px)] bg-[var(--panel)] flex items-start gap-[var(--s3,12px)]"
            >
              <Shield size={20} strokeWidth={1.8} className="text-[var(--brand-text)] shrink-0" aria-hidden="true" />
              <div className="flex flex-col gap-[var(--s1,4px)]">
                <p className="t-label font-semibold text-[var(--ink)]">
                  {language === 'ar'
                    ? 'نسخة احتياطية مشفرة (AES-256-GCM)'
                    : language === 'fr'
                    ? 'Sauvegarde chiffrée (AES-256-GCM)'
                    : 'Encrypted Backup Detected (AES-256-GCM)'}
                </p>
                <p className="t-cap text-[var(--muted)]">
                  {language === 'ar'
                    ? 'أدخل كلمة المرور لفك التشفير ومعاينة المحتوى قبل الاستعادة.'
                    : language === 'fr'
                    ? 'Entrez le mot de passe pour déchiffrer et vérifier la sauvegarde.'
                    : 'Enter the export passphrase to decrypt and validate this snapshot before restoring.'}
                </p>
              </div>
            </div>

            {restoreDecryptError && (
              <div
                data-sq="card"
                style={{ '--sq-stroke': 'rgba(244,63,94,0.4)' } as React.CSSProperties}
                className="p-[var(--s3,12px)] bg-rose-50 dark:bg-rose-950/40 text-rose-700 t-cap"
              >
                {restoreDecryptError}
              </div>
            )}

            <LabelInput
              field="RestorePassphrase"
              label={language === 'ar' ? 'كلمة مرور فك التشفير *' : language === 'fr' ? 'Mot de passe de déchiffrement *' : 'Decryption Passphrase *'}
              required
              type="password"
              value={restorePassphrase}
              onChange={setRestorePassphrase}
              width="100%"
              height={40}
              corner={12}
            />

            <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s3,12px)]">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => {
                  setIsRestoreModalOpen(false);
                  setPendingEncryptedEnvelope(null);
                  setRestorePassphrase('');
                  setRestoreDecryptError(null);
                }}
              >
                {language === 'ar' ? 'إلغاء' : language === 'fr' ? 'Annuler' : 'Cancel'}
              </Button>
              <AtriumButton type="submit" size="md">
                {language === 'ar' ? 'فك التشفير والمعاينة' : language === 'fr' ? 'Déchiffrer et prévisualiser' : 'Decrypt & Preview'}
              </AtriumButton>
            </div>
          </form>
        ) : (
        <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-[var(--modal-gap,20px)]">
          <div
            data-sq="card"
            style={{ '--sq-stroke': 'rgba(245,158,11,0.4)' } as React.CSSProperties}
            className="p-[var(--s4,16px)] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-start gap-[var(--s3,12px)]"
          >
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <div className="flex flex-col gap-[var(--s1,4px)]">
              <p className="t-label font-semibold">
                {language === 'ar' ? 'تنبيه: استبدال شامل لبيانات النظام' : language === 'fr' ? 'Attention : Remplacement des données' : 'Caution: State Overwrite'}
              </p>
              <p className="t-cap opacity-90">
                {language === 'ar'
                  ? 'استعادة هذا الملف سيستبدل المنشآت الحالية، الفروع، الأعضاء، والمعاملات بالبيانات المحفوظة في النسخة الاحتياطية.'
                  : language === 'fr'
                  ? 'La restauration remplacera l\'ensemble des entités, succursales, membres et transactions actuels par les données de la sauvegarde.'
                  : 'Restoring this backup file will replace your current businesses, branches, members, and transactions with the backup snapshot.'}
              </p>
            </div>
          </div>

          {pendingBackupMeta && (
            <div className="flex flex-col gap-[var(--card-gap,12px)]">
              <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--panel)] flex flex-col gap-[var(--s2,8px)] t-cap">
                <div className="flex justify-between py-[var(--s1,4px)] border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--text-2)]">
                    {language === 'ar' ? 'تاريخ تصدير النسخة:' : language === 'fr' ? 'Date de la sauvegarde :' : 'Backup Export Date:'}
                  </span>
                  <span className="t-small font-semibold text-[var(--text-1)] tabular-nums">
                    {pendingBackupMeta.exportedAt !== 'Unknown Date'
                      ? new Date(pendingBackupMeta.exportedAt).toLocaleString()
                      : pendingBackupMeta.exportedAt}
                  </span>
                </div>
                <div className="flex justify-between py-[var(--s1,4px)] border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--text-2)]">
                    {language === 'ar' ? 'المنشأة الرئيسية:' : language === 'fr' ? 'Entreprise principale :' : 'Primary Business:'}
                  </span>
                  <span className="t-small font-semibold text-[var(--text-1)]">
                    {pendingBackupMeta.primaryBusiness}
                  </span>
                </div>
                <div className="flex justify-between py-[var(--s1,4px)] border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--text-2)]">
                    {language === 'ar' ? 'نسخة المخطط / البصمة:' : language === 'fr' ? 'Schéma / Empreinte :' : 'Schema / Checksum:'}
                  </span>
                  <span className="t-small font-semibold text-[var(--text-1)] tabular-nums">
                    v{String(pendingBackupMeta.validation.schemaVersion)} · {pendingBackupMeta.validation.checksum}
                  </span>
                </div>
                <div className="flex justify-between py-[var(--s1,4px)] border-b border-[var(--atr-divider)]">
                  <span className="text-[var(--text-2)]">
                    {language === 'ar' ? 'إجمالي السجلات:' : language === 'fr' ? 'Total des enregistrements :' : 'Total Records:'}
                  </span>
                  <span className="t-small font-semibold text-[var(--text-1)] tabular-nums">
                    {pendingBackupMeta.validation.totalRecords.toLocaleString()} ({pendingBackupMeta.businessesCount}{' '}
                    {language === 'ar' ? 'منشأة' : language === 'fr' ? 'entités' : 'businesses'})
                  </span>
                </div>
                <div className="flex justify-between py-[var(--s1,4px)]">
                  <span className="text-[var(--text-2)]">
                    {language === 'ar' ? 'جهات الاتصال / العملاء:' : language === 'fr' ? 'Contacts / Clients :' : 'Contacts / Clients:'}
                  </span>
                  <span className="t-small font-semibold text-[var(--text-1)] tabular-nums">
                    {pendingBackupMeta.membersCount} {language === 'ar' ? 'سجل' : language === 'fr' ? 'enregistrements' : 'records'}
                  </span>
                </div>
                <div className="pt-[var(--s2,8px)] border-t border-[var(--atr-divider)] flex flex-wrap gap-x-[var(--s3,12px)] gap-y-[var(--s1,4px)] t-cap text-[var(--text-2)] tabular-nums">
                  {Object.entries(pendingBackupMeta.validation.entityCounts)
                    .filter(([, count]) => count > 0)
                    .slice(0, 8)
                    .map(([key, count]) => (
                      <span key={key}>
                        {key}: <strong className="font-semibold text-[var(--text-1)]">{count}</strong>
                      </span>
                    ))}
                </div>
              </div>

              {pendingBackupMeta.validation.warnings.length > 0 && (
                <div
                  data-sq="card"
                  style={{ '--sq-stroke': 'rgba(245,158,11,0.4)' } as React.CSSProperties}
                  className="p-[var(--s3,12px)] bg-amber-50/70 dark:bg-amber-950/30 t-cap text-amber-800 dark:text-amber-300 flex flex-col gap-[var(--s1,4px)]"
                >
                  {pendingBackupMeta.validation.warnings.map((w, idx) => (
                    <div key={idx}>{w}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s3,12px)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setIsRestoreModalOpen(false);
                setPendingBackupContent(null);
                setPendingBackupMeta(null);
                setPendingEncryptedEnvelope(null);
                setRestorePassphrase('');
                setRestoreDecryptError(null);
              }}
            >
              {language === 'ar' ? 'إلغاء' : language === 'fr' ? 'Annuler' : 'Cancel'}
            </Button>
            <AtriumButton
              variant="danger"
              onClick={handleConfirmRestore}
              size="md"
            >
              {language === 'ar' ? 'تأكيد واستعادة قاعدة البيانات' : language === 'fr' ? 'Confirmer et restaurer la base' : 'Confirm & Restore Database'}
            </AtriumButton>
          </div>
        </div>
        )}
      </Modal>

      </TabTransitionPanel>
      <AuditLogViewerModal
        isOpen={isAuditLogOpen}
        onClose={() => setIsAuditLogOpen(false)}
      />

    </div>
  );
};
