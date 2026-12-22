import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Edit,
  ExternalLink,
  Eye,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmCredentialsFromState,
  selectCurrentCrmMessageTemplatesFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentPosCreditEntriesFromState,
  selectCurrentSalesFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectCurrentUnifiedPaymentsFromState,
  selectCurrentGarageOrdersFromState,
  selectCurrentReLeasesFromState,
  selectCurrentContractorProjectsFromState,
  selectCurrentLogisticsShipmentsFromState,
  selectCurrentAgriTicketsFromState,
  selectCurrentMfgOrdersFromState,
  selectCurrentLegalMattersFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type {
  CrmChannel,
  CrmCredential,
  CrmCredentialType,
  CrmLifecycleStage,
  CrmLinkEntityType,
  CrmPartyKind,
  UndoVerticalKey,
  UnifiedDocument,
  VerticalClientRecord,
} from '../../../types/index';
import {
  verticalClientsService,
  type VerticalClientTableName,
} from '../../../lib/supabase/services/verticalClientsService';
import { registerScanLookupEntries, type ScanLookupEntry } from '../../../services/scanBus';
import { buildClientQrPassPayload, buildVerificationUrl, generateAlgerianEan13 } from '../../../utils/autoIdEngine';
import {
  buildLegacyClientBackfillRecords,
  computePartyRfmScore,
  readGroupBTimelineCache,
  renderCrmTemplate,
  type Party360TimelineItem,
} from '../../../utils/crmPartyEngine';
import { IsoQrSvg, StandardBarcodeSvg } from '../autoid/AutoIdSvg';
import { ALGERIA_58_WILAYAS } from '../../../utils/algerianWilayas';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { runUndoBatch, pickLocalizedText } from '../../../services/undoEngine';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { WhatsAppReadyBadge } from '../messaging/ClientContactMenu';
import { buildWhatsAppMeUrl, normalizePhoneNumber } from '../../../utils/phoneNumber';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  ActiveFilterChip,
  InspectorBigStat,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorNotesField,
  InspectorProgressBar,
  InspectorQuickActions,
  InspectorSection,
  KineticBulkAction,
  KineticCollectionStage,
  KineticColumnHeader,
  KineticDetailAction,
  KineticFilterModal,
  KineticFilterSection,
  KineticFloatingBulkBar,
  KineticModalShell,
  KineticRowData,
  KineticRowFanAction,
  KineticSlideOverInspector,
  ScreenCollectionToolbar,
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  buildBranchesByIdMap,
  downloadCsvSafe,
  resolveRecordBranch,
} from '../../ui/kinetic';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { Button } from '@/atrium/core';
import { Customer360Panel } from '../crm/Customer360Panel';
import { ClientSmartPassModal } from '../autoid/ClientSmartPassModal';
import { UnifiedPaymentModal } from '../invoicing/UnifiedPaymentModal';
import { UnifiedInvoiceComposerModal } from '../invoicing/UnifiedInvoiceComposerModal';
import { UnifiedInvoicePrintModal } from '../invoicing/UnifiedInvoicePrintModal';
import { EmptyState, resolveCompactInvoicesEmptyState } from '../../../atrium/components/EmptyState';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';

export interface VerticalRoleTabDef {
  value: string;
  label: string;
  partyKind?: CrmPartyKind;
}

export interface VerticalExtraFieldDef {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  /** Which roles see this field; omit for all roles */
  visibleForRoles?: string[];
}

export interface VerticalClientsWorkspaceProps {
  tableName: VerticalClientTableName;
  sourceVertical: string;
  entityType: CrmLinkEntityType;
  headerIcon: React.ReactNode;
  title: string;
  subtitle?: string;
  singularLabel: string;
  pluralLabel: string;
  roleTabs: VerticalRoleTabDef[];
  /** Custom primary KPI override; defaults to Active & VIP count */
  primaryKpiLabel?: string;
  secondaryKpiLabel?: string;
  darkKpiLabel?: string;
  showFiscalFields?: boolean;
  showBalanceField?: boolean;
  balanceLabel?: string;
  domainTabLabel: string;
  extraFields?: VerticalExtraFieldDef[];
  headerSecondaryActions?: React.ReactNode;
  /** Column labels matching Kinetic 5-column layout */
  columns: [string, string, string, string, string];
  /** Format a row's role badge & metric columns specifically for the vertical */
  formatRowOverrides?: (
    client: VerticalClientRecord,
    context: {
      locale: 'en' | 'fr' | 'ar';
      roleLabel: string;
      branchName: string;
      rfmTierLabel: string;
    }
  ) => Partial<KineticRowData>;
  /** Extra custom quick action tile on inspector overview tab */
  domainQuickAction?: {
    id: string;
    label: string;
    icon: React.ReactNode;
    onTrigger: (
      client: VerticalClientRecord,
      upsertClient: (updated: VerticalClientRecord) => Promise<void>
    ) => void;
  };
  /** Custom cards inside the Inspector Overview tab */
  renderOverviewExtras?: (
    client: VerticalClientRecord,
    upsertClient: (updated: VerticalClientRecord) => Promise<void>
  ) => React.ReactNode;
  /** Vertical-specific operational tab inside the Slide-Over Inspector */
  renderDomainTab: (
    client: VerticalClientRecord,
    upsertClient: (updated: VerticalClientRecord) => Promise<void>
  ) => React.ReactNode;
  /** Optional external hook to sync created/updated clients (e.g. pm_clients store sync) */
  onClientSaved?: (client: VerticalClientRecord, isNew: boolean) => void;
  onClientDeleted?: (client: VerticalClientRecord) => void;
  /** Optional external initial records hydration (e.g. from pmClients in store) */
  externalSeedRecords?: VerticalClientRecord[];
  /** Optional scan-lookup enricher for this vertical */
  buildExtraScanEntries?: (client: VerticalClientRecord) => ScanLookupEntry[];
  /** Optional billing amount suggestion in DZD for UnifiedInvoiceComposer */
  defaultInvoiceItemLabel?: string;
  defaultInvoiceUnitPrice?: number;
  /** Optional role-level delete permission gate (defaults to true when not read-only auditor) */
  canDelete?: boolean;
}

const AVATAR_PALETTE = [
  'var(--pri)',
  '#096b40',
  '#1d4ed8',
  '#9333ea',
  '#b45309',
  '#0f766e',
  '#be123c',
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function getInitials(name: string): string {
  const parts = (name || 'CL').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (name || 'CL').slice(0, 2).toUpperCase();
}

const LIFECYCLE_LABELS: Record<CrmLifecycleStage, { en: string; fr: string; ar: string }> = {
  lead: { en: 'Lead', fr: 'Prospect', ar: 'عميل محتمل' },
  qualified: { en: 'Qualified', fr: 'Qualifié', ar: 'مؤهل' },
  customer: { en: 'Active', fr: 'Client actif', ar: 'نشط' },
  vip: { en: 'VIP', fr: 'VIP', ar: 'VIP' },
  at_risk: { en: 'At Risk', fr: 'À risque', ar: 'معرض للخطر' },
  churned: { en: 'Archived', fr: 'Archivé', ar: 'مؤرشف' },
};

const RFM_BADGE_MAP: Record<string, { labelFr: string; labelEn: string; labelAr: string; cls: string }> = {
  champion: {
    labelFr: 'Champion',
    labelEn: 'Champion',
    labelAr: 'ممتاز',
    cls: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
  },
  loyal: {
    labelFr: 'Fidèle',
    labelEn: 'Loyal',
    labelAr: 'وفي',
    cls: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
  },
  promising: {
    labelFr: 'Prometteur',
    labelEn: 'Promising',
    labelAr: 'واعد',
    cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  new: {
    labelFr: 'Nouveau',
    labelEn: 'New',
    labelAr: 'جديد',
    cls: 'bg-[var(--chip)] text-[var(--ink)]',
  },
  at_risk: {
    labelFr: 'À relancer',
    labelEn: 'At Risk',
    labelAr: 'يحتاج متابعة',
    cls: 'bg-[var(--tip-bg)] text-[var(--tip-fg)]',
  },
  dormant: {
    labelFr: 'Dormant',
    labelEn: 'Dormant',
    labelAr: 'خامل',
    cls: 'bg-rose-500/12 text-[var(--atr-danger)]',
  },
};

type SmartFilterPresetKey = 'none' | 'dormant_45' | 'over_credit' | 'missing_tax';

export const VerticalClientsWorkspace: React.FC<VerticalClientsWorkspaceProps> = ({
  tableName,
  sourceVertical,
  entityType,
  headerIcon,
  title,
  subtitle: _deprecatedSubtitle,
  singularLabel,
  pluralLabel,
  roleTabs,
  primaryKpiLabel,
  secondaryKpiLabel,
  darkKpiLabel,
  showFiscalFields = true,
  showBalanceField = true,
  balanceLabel,
  domainTabLabel,
  extraFields = [],
  headerSecondaryActions,
  columns,
  formatRowOverrides,
  domainQuickAction,
  renderOverviewExtras,
  renderDomainTab,
  onClientSaved,
  onClientDeleted,
  externalSeedRecords,
  buildExtraScanEntries,
  defaultInvoiceItemLabel,
  defaultInvoiceUnitPrice = 0,
  canDelete = true,
}) => {
  const {
    accountId,
    businessId,
    branchId,
    currentBranch,
    branches,
    currentBusiness,
    currentBusinessConfig,
    currentUser,
    language,
    crmParties,
    crmCredentials,
    crmMessageTemplates,
    posCarnetEntries,
    unifiedDocuments,
    unifiedPayments,
    sales,
    storeGarageOrders,
    storeReLeases,
    storeContractorProjects,
    storeLogisticsShipments,
    storeAgriTickets,
    storeMfgOrders,
    storeLegalMatters,
  } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || 'acc_default',
      businessId: s.currentBusinessId || 'biz_default',
      branchId: s.currentBranchId || 'branch_main',
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches || [],
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      language: s.language || 'fr',
      crmParties: selectCurrentCrmPartiesFromState(s),
      crmCredentials: selectCurrentCrmCredentialsFromState(s),
      crmMessageTemplates: selectCurrentCrmMessageTemplatesFromState(s),
      posCarnetEntries: selectCurrentPosCreditEntriesFromState(s),
      unifiedDocuments: selectCurrentUnifiedDocumentsFromState(s),
      unifiedPayments: selectCurrentUnifiedPaymentsFromState(s),
      sales: selectCurrentSalesFromState(s),
      storeGarageOrders: selectCurrentGarageOrdersFromState(s),
      storeReLeases: selectCurrentReLeasesFromState(s),
      storeContractorProjects: selectCurrentContractorProjectsFromState(s),
      storeLogisticsShipments: selectCurrentLogisticsShipmentsFromState(s),
      storeAgriTickets: selectCurrentAgriTicketsFromState(s),
      storeMfgOrders: selectCurrentMfgOrdersFromState(s),
      storeLegalMatters: selectCurrentLegalMattersFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    ensurePartyForEntity,
    upsertCrmParty,
    logCrmCommunicationEvent,
    trackFunnelEventClient,
    upsertCrmCredential,
    revokeCrmCredential,
    dispatchCrmCommunicationViaServer,
  } = useAtriumActions();

  const locale: 'en' | 'fr' | 'ar' =
    language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  const L = useCallback(
    (en: string, fr: string, ar: string) =>
      locale === 'ar' ? ar : locale === 'en' ? en : fr,
    [locale]
  );
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const effectiveCanDelete = !isReadOnlyAuditor && canDelete;
  const tenantCurrency =
    (currentBusiness as { currency?: string } | undefined)?.currency ||
    currentBusinessConfig?.currency ||
    'DZD';
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        sourceVertical || currentBusiness?.category,
        currentUser?.role,
        currentBusinessConfig
      ),
    [sourceVertical, currentBusiness?.category, currentUser?.role, currentBusinessConfig]
  );

  const [clients, setClients] = useState<VerticalClientRecord[]>(() =>
    externalSeedRecords && externalSeedRecords.length > 0 ? externalSeedRecords : []
  );
  const [isLoading, setIsLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [wilayaFilter, setWilayaFilter] = useState<string>('All');
  const [rfmFilter, setRfmFilter] = useState<string>('All');
  const [smartPreset, setSmartPreset] = useState<SmartFilterPresetKey>('none');

  const [bulkCampaignOpen, setBulkCampaignOpen] = useState(false);
  const [campaignChannel, setCampaignChannel] = useState<CrmChannel>('whatsapp');
  const [campaignLanguage, setCampaignLanguage] = useState<'en' | 'fr' | 'ar'>(locale);
  const [campaignTemplateId, setCampaignTemplateId] = useState('');
  const [campaignSubject, setCampaignSubject] = useState('');
  const [campaignBody, setCampaignBody] = useState('');
  const [isCampaignSending, setIsCampaignSending] = useState(false);
  const [waChecklistStatus, setWaChecklistStatus] = useState<Record<string, 'to_send' | 'opened' | 'sent'>>({});
  const [waChecklistFallbackUrl, setWaChecklistFallbackUrl] = useState<{ clientId: string; url: string } | null>(null);
  const waRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [badgeSheetOpen, setBadgeSheetOpen] = useState(false);
  const [badgeSheetClients, setBadgeSheetClients] = useState<VerticalClientRecord[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const backfillDoneRef = useRef<string>('');

  const [inspectedClient, setInspectedClient] = useState<VerticalClientRecord | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'records' | 'billing' | 'crm360'>('overview');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<VerticalClientRecord | null>(null);
  const [formOpenerEl, setFormOpenerEl] = useState<HTMLElement | null>(null);

  // Add/Edit form fields
  const [fFullName, setFFullName] = useState('');
  const [fRole, setFRole] = useState(roleTabs[0]?.value || 'Standard');
  const [fPhone, setFPhone] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fWilaya, setFWilaya] = useState('16');
  const [fAddress, setFAddress] = useState('');
  const [fNif, setFNif] = useState('');
  const [fRc, setFRc] = useState('');
  const [fNis, setFNis] = useState('');
  const [fAi, setFAi] = useState('');
  const [fLifecycle, setFLifecycle] = useState<CrmLifecycleStage>('customer');
  const [fCreditLimitDzd, setFCreditLimitDzd] = useState('0');
  const [fBalanceDzd, setFBalanceDzd] = useState('0');
  const [fTags, setFTags] = useState('');
  const [fNotes, setFNotes] = useState('');
  const [fConsentContact, setFConsentContact] = useState(true);
  const [fMeta, setFMeta] = useState<Record<string, string>>({});
  const [showClientExtras, setShowClientExtras] = useState(false);

  // Smart Pass & Billing Modals
  const [passTarget, setPassTarget] = useState<VerticalClientRecord | null>(null);
  const [paymentModalClient, setPaymentModalClient] = useState<VerticalClientRecord | null>(null);
  const [invoiceComposerClient, setInvoiceComposerClient] = useState<VerticalClientRecord | null>(null);
  const [printUnifiedDoc, setPrintUnifiedDoc] = useState<UnifiedDocument | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  // Initial fetch, hydration & idempotent legacy text backfill
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    verticalClientsService
      .fetchClients(tableName, businessId, branchId)
      .then((rows) => {
        if (!active) return;
        const mergedMap = new Map<string, VerticalClientRecord>();
        for (const row of rows) {
          mergedMap.set(row.id, row);
        }
        if (externalSeedRecords) {
          for (const seed of externalSeedRecords) {
            if (!mergedMap.has(seed.id)) {
              mergedMap.set(seed.id, seed);
            }
          }
        }

        const backfillScopeKey = `${tableName}|${businessId}|${branchId}`;
        if (backfillDoneRef.current !== backfillScopeKey) {
          backfillDoneRef.current = backfillScopeKey;
          const groupB = readGroupBTimelineCache(branchId);
          const backfilled = buildLegacyClientBackfillRecords({
            sourceVertical,
            accountId,
            businessId,
            branchId,
            existingClients: Array.from(mergedMap.values()),
            garageOrders:
              storeGarageOrders.length > 0 ? storeGarageOrders : groupB.garageOrders,
            mfgOrders: storeMfgOrders.length > 0 ? storeMfgOrders : groupB.mfgOrders,
            contractorProjects:
              storeContractorProjects.length > 0
                ? storeContractorProjects
                : groupB.contractorProjects,
            posCarnetEntries,
            agriTickets: storeAgriTickets.length > 0 ? storeAgriTickets : groupB.agriTickets,
            logisticsShipments:
              storeLogisticsShipments.length > 0
                ? storeLogisticsShipments
                : groupB.logisticsShipments,
            legalMatters: storeLegalMatters.length > 0 ? storeLegalMatters : groupB.legalMatters,
            reLeases: storeReLeases.length > 0 ? storeReLeases : groupB.reLeases,
          });
          for (const bf of backfilled) {
            if (!mergedMap.has(bf.id)) {
              mergedMap.set(bf.id, bf);
              void verticalClientsService.upsertClient(tableName, bf, currentUser?.id);
              ensurePartyForEntity({
                businessId: bf.businessId,
                branchId: bf.branchId,
                sourceVertical,
                entityType,
                entityId: bf.id,
                partyKind: 'person',
                displayName: bf.fullName,
                phone: bf.phone,
                wilayaCode: bf.wilayaCode,
                preferredLanguage: locale,
              });
            }
          }
        }

        setClients(Array.from(mergedMap.values()));
      })
      .catch((err) => {
        void err;
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    tableName,
    businessId,
    branchId,
    accountId,
    sourceVertical,
    entityType,
    locale,
    currentUser?.id,
    externalSeedRecords,
    posCarnetEntries,
    ensurePartyForEntity,
  ]);

  // Keep inspected client fresh when list changes
  const activeInspectedClient = useMemo(() => {
    if (!inspectedClient) return null;
    return clients.find((c) => c.id === inspectedClient.id) || inspectedClient;
  }, [inspectedClient, clients]);

  // Listen for global ScanBus focus-client event
  useEffect(() => {
    const handleFocusClient = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string; entityId?: string; tab?: string }>).detail;
      const targetId = detail?.clientId || detail?.entityId;
      if (!targetId) return;
      const found = clients.find((c) => c.id === targetId);
      if (found) {
        setInspectedClient(found);
        const nextTab =
          detail?.tab === 'records' || detail?.tab === 'billing' || detail?.tab === 'crm360'
            ? detail.tab
            : 'overview';
        setInspectorTab(nextTab);
      }
    };
    window.addEventListener('atrium:focus-client-id', handleFocusClient);
    return () => window.removeEventListener('atrium:focus-client-id', handleFocusClient);
  }, [clients]);

  // Register client tokens in global ScanBus
  useEffect(() => {
    if (clients.length === 0) return;
    const entries: ScanLookupEntry[] = [];
    for (const c of clients) {
      if (c.cardToken) {
        entries.push({
          token: c.cardToken,
          entityKind: 'client',
          entityId: c.id,
          label: c.fullName,
          vertical: sourceVertical,
          meta: { tableName, phone: c.phone },
        });
      }
      if (c.barcodeValue) {
        entries.push({
          token: c.barcodeValue,
          entityKind: 'client',
          entityId: c.id,
          label: c.fullName,
          vertical: sourceVertical,
        });
      }
      if (c.nfcUid) {
        entries.push({
          token: c.nfcUid,
          entityKind: 'client',
          entityId: c.id,
          label: c.fullName,
          vertical: sourceVertical,
        });
      }
      if (buildExtraScanEntries) {
        entries.push(...buildExtraScanEntries(c));
      }
    }
    registerScanLookupEntries(entries);
  }, [clients, sourceVertical, tableName, buildExtraScanEntries]);

  // Compute live RFM enrichment per client using O(n + m) pre-indexed maps and real transactions only
  const rfmByClientId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computePartyRfmScore>>();
    const byPartyId = new Map<string, typeof crmParties[number]>();
    crmParties.forEach((p) => byPartyId.set(p.id, p));

    const paymentsByParty = new Map<string, typeof unifiedPayments>();
    for (const p of unifiedPayments) {
      if (!p.partyId) continue;
      const list = paymentsByParty.get(p.partyId);
      if (list) list.push(p);
      else paymentsByParty.set(p.partyId, [p]);
    }

    const docsByParty = new Map<string, typeof unifiedDocuments>();
    for (const d of unifiedDocuments) {
      if (!d.partyId) continue;
      const list = docsByParty.get(d.partyId);
      if (list) list.push(d);
      else docsByParty.set(d.partyId, [d]);
    }

    const salesByMember = new Map<string, typeof sales>();
    for (const s of sales) {
      if (!s.memberId) continue;
      const list = salesByMember.get(s.memberId);
      if (list) list.push(s);
      else salesByMember.set(s.memberId, [s]);
    }

    for (const client of clients) {
      const party = client.crmPartyId ? byPartyId.get(client.crmPartyId) : undefined;
      const clientPayments = paymentsByParty.get(client.id) || [];
      const clientDocs = docsByParty.get(client.id) || [];
      const clientSales = salesByMember.get(client.id) || [];

      const totalSpendDzd =
        clientPayments.reduce((sum, p) => sum + Number(p.amountCentimes || 0) / 100, 0) +
        clientSales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0) +
        Number(client.meta?.total_spent || 0);

      const timeline: Party360TimelineItem[] = [];
      for (const p of clientPayments) {
        const dt = p.paymentDate || p.createdAt;
        if (!dt) continue;
        timeline.push({ id: `pay_${p.id}`, kind: 'payment', date: dt, title: p.partyName || client.fullName });
      }
      for (const d of clientDocs) {
        const dt = d.issuedAt || d.createdAt;
        if (!dt) continue;
        timeline.push({ id: `doc_${d.id}`, kind: 'document', date: dt, title: d.docNumber || client.fullName });
      }
      for (const s of clientSales) {
        const dt = s.createdAt;
        if (!dt) continue;
        timeline.push({ id: `sale_${s.id}`, kind: 'document', date: dt, title: client.fullName });
      }

      if (timeline.length === 0 && Number(client.meta?.total_visits || 0) > 0) {
        const fallbackDate = party?.updatedAt || client.updatedAt;
        const visitCount = Math.max(0, Math.floor(Number(client.meta?.total_visits || 0)));
        if (fallbackDate && visitCount > 0) {
          for (let i = 0; i < visitCount; i++) {
            timeline.push({
              id: `${client.id}_visit_${i}`,
              kind: 'document',
              date: fallbackDate,
              title: client.fullName,
            });
          }
        }
      }

      const rfm = computePartyRfmScore({
        timeline,
        totalBilledDzd: Math.max(0, totalSpendDzd),
      });
      map.set(client.id, rfm);
    }
    return map;
  }, [clients, crmParties, unifiedPayments, unifiedDocuments, sales]);

  const roleLabelByValue = useMemo(() => {
    const map = new Map<string, string>();
    roleTabs.forEach((r) => map.set(r.value, r.label));
    return map;
  }, [roleTabs]);

  const upsertClientRecord = useCallback(
    async (record: VerticalClientRecord, isNew = false) => {
      const partyKind: CrmPartyKind =
        roleTabs.find((r) => r.value === record.clientRole)?.partyKind ||
        (record.nif || record.rc ? 'company' : 'person');

      const { party } = ensurePartyForEntity({
        businessId: record.businessId || businessId,
        branchId: record.branchId || branchId,
        sourceVertical,
        entityType,
        entityId: record.id,
        partyKind,
        displayName: record.fullName,
        phone: record.phone,
        email: record.email,
        nif: record.nif,
        rc: record.rc,
        nis: record.nis,
        ai: record.ai,
        address: record.address,
        wilayaCode: record.wilayaCode,
        preferredLanguage: locale,
      });

      const desiredConsent = typeof record.meta?.consentContact === 'boolean' ? record.meta.consentContact : true;
      upsertCrmParty({
        id: party.id,
        displayName: party.displayName,
        consentWhatsapp: desiredConsent,
        consentEmail: desiredConsent,
      });

      const enriched: VerticalClientRecord = {
        ...record,
        crmPartyId: party.id,
        barcodeValue:
          record.barcodeValue ||
          generateAlgerianEan13(record.id.replace(/\D/g, '').slice(-9) || String(Date.now()).slice(-9)),
      };

      setClients((prev) => {
        const exists = prev.some((c) => c.id === enriched.id);
        return exists
          ? prev.map((c) => (c.id === enriched.id ? enriched : c))
          : [enriched, ...prev];
      });

      await verticalClientsService.upsertClient(tableName, enriched, currentUser?.id);
      onClientSaved?.(enriched, isNew);
    },
    [
      roleTabs,
      ensurePartyForEntity,
      businessId,
      branchId,
      sourceVertical,
      entityType,
      locale,
      tableName,
      currentUser?.id,
      onClientSaved,
    ]
  );

  const deleteClientRecord = useCallback(
    async (record: VerticalClientRecord) => {
      setClients((prev) => prev.filter((c) => c.id !== record.id));
      await verticalClientsService.deleteClient(tableName, record, currentUser?.id);
      onClientDeleted?.(record);
      if (inspectedClient?.id === record.id) {
        setInspectedClient(null);
      }
    },
    [tableName, currentUser?.id, onClientDeleted, inspectedClient?.id]
  );

  // Open add/edit modal
  const openCreateModal = useCallback(
    (originEl?: HTMLElement | null) => {
      setFormOpenerEl(originEl || null);
      setEditingClient(null);
      setFFullName('');
      setFRole(
        roleFilter !== 'All' && roleTabs.some((r) => r.value === roleFilter)
          ? roleFilter
          : roleTabs[0]?.value || 'Standard'
      );
      setFPhone('');
      setFEmail('');
      setFWilaya('16');
      setFAddress('');
      setFNif('');
      setFRc('');
      setFNis('');
      setFAi('');
      setFLifecycle('customer');
      setFCreditLimitDzd('0');
      setFBalanceDzd('0');
      setFTags('');
      setFNotes('');
      setFConsentContact(true);
      const initialMeta: Record<string, string> = {};
      extraFields.forEach((ef) => {
        if (ef.defaultValue !== undefined) initialMeta[ef.key] = ef.defaultValue;
      });
      setFMeta(initialMeta);
      setShowClientExtras(false);
      setFormOpen(true);
    },
    [roleFilter, roleTabs, extraFields]
  );

  const openEditModal = useCallback(
    (client: VerticalClientRecord, originEl?: HTMLElement | null) => {
      setFormOpenerEl(originEl || null);
      setEditingClient(client);
      setFFullName(client.fullName);
      setFRole(client.clientRole || roleTabs[0]?.value || 'Standard');
      setFPhone(client.phone || '');
      setFEmail(client.email || '');
      setFWilaya(client.wilayaCode || '16');
      setFAddress(client.address || '');
      setFNif(client.nif || '');
      setFRc(client.rc || '');
      setFNis(client.nis || '');
      setFAi(client.ai || '');
      setFLifecycle(client.lifecycleStage || 'customer');
      setFCreditLimitDzd(String(Math.round(centimesToDzd(client.creditLimitCentimes || 0))));
      setFBalanceDzd(String(Math.round(centimesToDzd(client.balanceCentimes || 0))));
      setFTags((client.tags || []).join(', '));
      setFNotes(client.notes || '');
      const linkedParty = crmParties.find((p) => p.id === client.crmPartyId);
      const metaConsent = client.meta?.consentContact;
      setFConsentContact(
        linkedParty
          ? Boolean(linkedParty.consentWhatsapp && linkedParty.consentEmail && !linkedParty.optOutAll)
          : typeof metaConsent === 'boolean'
          ? metaConsent
          : true
      );
      const nextMeta: Record<string, string> = {};
      extraFields.forEach((ef) => {
        const val = client.meta?.[ef.key];
        nextMeta[ef.key] = val !== undefined && val !== null ? String(val) : ef.defaultValue || '';
      });
      setFMeta(nextMeta);
      setShowClientExtras(
        Boolean(
          client.nif ||
            client.rc ||
            client.nis ||
            client.ai ||
            (client.tags && client.tags.length > 0) ||
            client.notes?.trim()
        )
      );
      setFormOpen(true);
    },
    [roleTabs, extraFields, crmParties]
  );

  const handleSaveForm = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedName = fFullName.trim();
      if (!trimmedName) {
        showToast({
          type: 'warning',
          title: L('Missing name', 'Nom requis', 'الاسم مطلوب'),
          message: L('Please enter a full name or company name.', 'Veuillez saisir un nom complet ou raison sociale.', 'يرجى إدخال الاسم الكامل.'),
        });
        return;
      }

      const isNew = !editingClient;
      const newId =
        editingClient?.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${tableName}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

      const parsedMeta: Record<string, string | number | boolean | undefined> = {
        ...(editingClient?.meta || {}),
        consentContact: fConsentContact,
      };
      extraFields.forEach((ef) => {
        const raw = fMeta[ef.key];
        if (ef.type === 'number') {
          parsedMeta[ef.key] = raw ? Number(raw) : 0;
        } else {
          parsedMeta[ef.key] = raw?.trim() || undefined;
        }
      });

      const parsedTags = fTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const record: VerticalClientRecord = {
        id: newId,
        accountId,
        businessId,
        branchId,
        fullName: trimmedName,
        clientRole: fRole,
        phone: fPhone.trim() || undefined,
        email: fEmail.trim() || undefined,
        wilayaCode: fWilaya || undefined,
        address: fAddress.trim() || undefined,
        nif: fNif.trim() || undefined,
        rc: fRc.trim() || undefined,
        nis: fNis.trim() || undefined,
        ai: fAi.trim() || undefined,
        balanceCentimes: Math.round((parseFloat(fBalanceDzd) || 0) * 100),
        creditLimitCentimes: Math.round((parseFloat(fCreditLimitDzd) || 0) * 100),
        loyaltyPoints: editingClient?.loyaltyPoints || 0,
        lifecycleStage: fLifecycle,
        rfmTier: editingClient?.rfmTier || 'new',
        crmPartyId: editingClient?.crmPartyId,
        cardToken: editingClient?.cardToken,
        barcodeValue: editingClient?.barcodeValue,
        nfcUid: editingClient?.nfcUid,
        tags: parsedTags,
        notes: fNotes.trim() || undefined,
        meta: parsedMeta,
        version: (editingClient?.version || 0) + 1,
        createdAt: editingClient?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await upsertClientRecord(record, isNew);
      setFormOpen(false);
      showToast({
        type: 'success',
        title: isNew ? L('Client added', 'Client ajouté', 'تمت إضافة العميل') : L('Client updated', 'Fiche mise à jour', 'تم تحديث العميل'),
        message: record.fullName,
      });
    },
    [
      fFullName,
      editingClient,
      tableName,
      extraFields,
      fMeta,
      fTags,
      accountId,
      businessId,
      branchId,
      fRole,
      fPhone,
      fEmail,
      fWilaya,
      fAddress,
      fNif,
      fRc,
      fNis,
      fAi,
      fBalanceDzd,
      fCreditLimitDzd,
      fLifecycle,
      fNotes,
      upsertClientRecord,
      L,
    ]
  );

  // KPI metrics
  const { activeCount, attentionCount, vipCount, totalBalanceDzd } = useMemo(() => {
    let act = 0;
    let att = 0;
    let vip = 0;
    let bal = 0;
    for (const c of clients) {
      if (c.lifecycleStage !== 'churned') act++;
      if (c.lifecycleStage === 'vip') vip++;
      const rfm = rfmByClientId.get(c.id);
      if (
        c.lifecycleStage === 'at_risk' ||
        rfm?.tier === 'at_risk' ||
        rfm?.tier === 'dormant' ||
        (c.balanceCentimes || 0) > 0
      ) {
        att++;
      }
      bal += centimesToDzd(c.balanceCentimes || 0);
    }
    return {
      activeCount: act,
      attentionCount: att,
      vipCount: vip,
      totalBalanceDzd: Math.round(bal),
    };
  }, [clients, rfmByClientId]);

  // Filtering + Sorting
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = clients.filter((c) => {
      if (roleFilter !== 'All' && c.clientRole !== roleFilter) return false;
      if (statusFilter === 'Active' && (c.lifecycleStage === 'churned' || c.lifecycleStage === 'at_risk')) return false;
      if (statusFilter === 'VIP' && c.lifecycleStage !== 'vip') return false;
      if (statusFilter === 'Attention') {
        const rfm = rfmByClientId.get(c.id);
        const needsAtt =
          c.lifecycleStage === 'at_risk' ||
          rfm?.tier === 'at_risk' ||
          rfm?.tier === 'dormant' ||
          (c.balanceCentimes || 0) > 0;
        if (!needsAtt) return false;
      }
      if (statusFilter === 'Archived' && c.lifecycleStage !== 'churned') return false;
      if (branchFilter !== 'All' && c.branchId !== branchFilter) return false;
      if (wilayaFilter !== 'All') {
        const normalizedClientWilaya = c.wilayaCode ? String(c.wilayaCode).padStart(2, '0') : '';
        if (normalizedClientWilaya !== wilayaFilter) return false;
      }
      if (rfmFilter !== 'All') {
        const tier = rfmByClientId.get(c.id)?.tier || c.rfmTier;
        if (tier !== rfmFilter) return false;
      }
      if (smartPreset === 'dormant_45') {
        const rfm = rfmByClientId.get(c.id);
        const isDormant =
          rfm?.tier === 'dormant' ||
          rfm?.tier === 'at_risk' ||
          (rfm?.recencyDays !== null && rfm?.recencyDays !== undefined && rfm.recencyDays >= 45);
        if (!isDormant) return false;
      } else if (smartPreset === 'over_credit') {
        const limit = c.creditLimitCentimes || 0;
        const bal = c.balanceCentimes || 0;
        if (!(limit > 0 && bal > limit)) return false;
      } else if (smartPreset === 'missing_tax') {
        if (c.nif?.trim() && c.rc?.trim()) return false;
      }
      if (q) {
        const hay = `${c.fullName} ${c.phone || ''} ${c.email || ''} ${c.nif || ''} ${c.rc || ''} ${c.barcodeValue || ''} ${c.nfcUid || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const aPinned = pinnedIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;

      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.fullName.localeCompare(b.fullName);
      } else if (sortBy === 'role') {
        cmp = a.clientRole.localeCompare(b.clientRole);
      } else if (sortBy === 'balance') {
        cmp = (a.balanceCentimes || 0) - (b.balanceCentimes || 0);
      } else if (sortBy === 'rfm') {
        const ra = rfmByClientId.get(a.id)?.score || 0;
        const rb = rfmByClientId.get(b.id)?.score || 0;
        cmp = ra - rb;
      } else {
        cmp = a.fullName.localeCompare(b.fullName);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [
    clients,
    roleFilter,
    statusFilter,
    branchFilter,
    wilayaFilter,
    rfmFilter,
    smartPreset,
    searchQuery,
    pinnedIds,
    sortBy,
    sortDir,
    rfmByClientId,
  ]);

  const clientsById = useMemo(() => {
    const map = new Map<string, VerticalClientRecord>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const stageColumns = useMemo<KineticColumnHeader[]>(
    () => [
      { key: 'name', label: columns[0] },
      { key: 'rfm', label: columns[2] },
      { key: 'balance', label: columns[3] },
    ],
    [columns]
  );

  const getRowData = useCallback(
    (client: VerticalClientRecord): KineticRowData => {
      const branch = resolveRecordBranch(client, branchesById, currentBranch, language);
      const rfm = rfmByClientId.get(client.id);
      const rfmInfo = RFM_BADGE_MAP[rfm?.tier || client.rfmTier || 'new'] || RFM_BADGE_MAP.new;
      const rfmLabel = locale === 'ar' ? rfmInfo.labelAr : locale === 'en' ? rfmInfo.labelEn : rfmInfo.labelFr;
      const roleLabel = roleLabelByValue.get(client.clientRole) || client.clientRole;
      const balDzd = Math.round(centimesToDzd(client.balanceCentimes || 0));

      const statusVariant =
        client.lifecycleStage === 'churned'
          ? 'blocked'
          : client.lifecycleStage === 'at_risk' || rfm?.tier === 'at_risk'
          ? 'warning'
          : client.lifecycleStage === 'vip'
          ? 'active'
          : 'active';

      const baseRow: KineticRowData = {
        id: client.id,
        title: client.fullName,
        subline: client.phone || client.email || client.nif || '—',
        avatarColor: getAvatarColor(client.fullName),
        vipBadge:
          client.lifecycleStage === 'vip' || pinnedIds.has(client.id) ? 'VIP' : undefined,
        categoryLabel: roleLabel,
        statusLabel: `${rfmLabel} (${rfm?.score ?? 50})`,
        statusVariant,
        metricPrimary:
          balDzd > 0 ? `${balDzd.toLocaleString('en-US')} ${tenantCurrency}` : L('Settled', 'À jour', 'مسدد'),
        metricSecondary:
          client.barcodeValue || client.nfcUid || `PASS-${client.id.slice(0, 6).toUpperCase()}`,
        branchName: branch.name,
        branchCode: branch.code,
        notes: client.notes,
        detailCol1: {
          heading: L('Contact & Wilaya', 'Contact & Wilaya', 'الاتصال والولاية'),
          primaryText: client.phone || L('No phone', 'Sans téléphone', 'لا يوجد هاتف'),
          secondaryText: client.email || client.address || '—',
          tertiaryText: client.wilayaCode
            ? `W${client.wilayaCode} · ${
                ALGERIA_58_WILAYAS.find((w) => String(w.code).padStart(2, '0') === client.wilayaCode || String(w.code) === client.wilayaCode)?.nameFr || ''
              }`
            : branch.name,
        },
        detailCol2: {
          heading: L('CRM & Auto-ID', 'CRM & Identification', 'المتابعة والبطاقة'),
          primaryText: LIFECYCLE_LABELS[client.lifecycleStage || 'customer'][locale],
          secondaryText: client.nif ? `NIF ${client.nif}` : `${L('RFM Score', 'Score RFM', 'نقاط RFM')}: ${rfm?.score ?? 50}/100`,
          tertiaryText: client.nfcUid
            ? `NFC: ${client.nfcUid}`
            : client.barcodeValue
            ? `EAN: ${client.barcodeValue}`
            : L('Smart Pass ready', 'Pass QR prêt', 'البطاقة جاهزة'),
        },
      };

      if (formatRowOverrides) {
        return {
          ...baseRow,
          ...formatRowOverrides(client, {
            locale,
            roleLabel,
            branchName: branch.name,
            rfmTierLabel: rfmLabel,
          }),
        };
      }
      return baseRow;
    },
    [
      branchesById,
      currentBranch,
      language,
      rfmByClientId,
      locale,
      roleLabelByValue,
      pinnedIds,
      L,
      formatRowOverrides,
    ]
  );

  const getFanActions = useCallback(
    (client: VerticalClientRecord): KineticRowFanAction[] => [
      ...(capabilities.supportsClientCardStudio
        ? [
            {
              id: 'pass',
              label: L('Smart Pass', 'Badge QR / NFC', 'البطاقة الذكية'),
              icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setPassTarget(client),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: L(`Edit ${client.fullName}`, `Modifier ${client.fullName}`, `تعديل ${client.fullName}`),
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: (e: React.MouseEvent<HTMLElement>) => openEditModal(client, e.currentTarget),
            },
            ...(effectiveCanDelete
              ? [
                  {
                    id: 'del',
                    label: L(`Delete ${client.fullName}`, `Supprimer ${client.fullName}`, `حذف ${client.fullName}`),
                    icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
                    isDanger: true,
                    onClick: () => void deleteClientRecord(client),
                  },
                ]
              : []),
          ]
        : []),
    ],
    [L, openEditModal, deleteClientRecord, capabilities.supportsClientCardStudio, isReadOnlyAuditor, effectiveCanDelete]
  );

  const getDetailActions = useCallback(
    (client: VerticalClientRecord): KineticDetailAction[] => [
      {
        id: 'details',
        label: L('Open 360°', 'Ouvrir fiche', 'فتح الملف'),
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectorTab('overview');
          setInspectedClient(client);
        },
      },
      ...(capabilities.supportsClientCardStudio
        ? [
            {
              id: 'pass',
              label: L('QR / NFC Pass', 'Pass QR/NFC', 'بطاقة QR/NFC'),
              icon: <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => setPassTarget(client),
            },
          ]
        : []),
      {
        id: 'crm',
        label: 'CRM 360°',
        icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setInspectorTab('crm360');
          setInspectedClient(client);
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: L('Edit', 'Modifier', 'تعديل'),
              icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(client),
            },
            ...(effectiveCanDelete
              ? [
                  {
                    id: 'delete',
                    label: L('Delete', 'Supprimer', 'حذف'),
                    icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
                    onClick: () => void deleteClientRecord(client),
                  },
                ]
              : []),
          ]
        : []),
    ],
    [L, openEditModal, deleteClientRecord, capabilities.supportsClientCardStudio, isReadOnlyAuditor, effectiveCanDelete]
  );

  const handleToggleSort = useCallback((colKey: string) => {
    setSortBy((prev) => {
      if (prev === colKey) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prev;
      }
      setSortDir('asc');
      return colKey;
    });
  }, []);

  const handleSelectRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (prev.size === filteredClients.length && filteredClients.length > 0) {
        return new Set();
      }
      return new Set(filteredClients.map((c) => c.id));
    });
  }, [filteredClients]);

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = [
      L('Full Name', 'Nom complet', 'الاسم الكامل'),
      L('Role', 'Catégorie', 'الدور'),
      L('Phone', 'Téléphone', 'الهاتف'),
      L('Email', 'E-mail', 'البريد'),
      'Wilaya',
      'NIF',
      'RC',
      L('Lifecycle', 'Statut CRM', 'المرحلة'),
      L('RFM Tier', 'Segment RFM', 'RFM'),
      L('Balance (DZD)', 'Solde (DZD)', 'الرصيد (دج)'),
      'QR Token',
      'Barcode EAN-13',
      'NFC UID',
    ];
    const rows = filteredClients.map((c) => [
      c.fullName,
      roleLabelByValue.get(c.clientRole) || c.clientRole,
      c.phone || '',
      c.email || '',
      c.wilayaCode || '',
      c.nif || '',
      c.rc || '',
      LIFECYCLE_LABELS[c.lifecycleStage || 'customer'][locale],
      rfmByClientId.get(c.id)?.tier || c.rfmTier,
      String(Math.round(centimesToDzd(c.balanceCentimes || 0))),
      c.cardToken || buildClientQrPassPayload({ vertical: sourceVertical, clientId: c.id, businessId: c.businessId || businessId }),
      c.barcodeValue || '',
      c.nfcUid || '',
    ]);
    downloadCsvSafe(
      `atrium-${tableName}-${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [filteredClients, L, roleLabelByValue, locale, rfmByClientId, tableName, sourceVertical, businessId]);

  const handleBulkVip = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    runUndoBatch(
      {
        vertical: sourceVertical as UndoVerticalKey,
        operationType: 'bulk',
        affectedCount: ids.length,
        toastType: 'success',
        summary: pickLocalizedText(language, {
          en: `Promoted ${ids.length} client(s) to VIP`,
          fr: `${ids.length} client(s) promu(s) VIP`,
          ar: `تمت ترقية ${ids.length} عملاء إلى VIP`,
        }),
      },
      () => {
        ids.forEach((id) => {
          const c = clientsById.get(id);
          if (c) void upsertClientRecord({ ...c, lifecycleStage: 'vip' });
        });
      }
    );
    setSelectedIds(new Set());
  }, [selectedIds, sourceVertical, language, clientsById, upsertClientRecord]);

  const handleBulkDelete = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    runUndoBatch(
      {
        vertical: sourceVertical as UndoVerticalKey,
        operationType: 'bulk',
        affectedCount: ids.length,
        toastType: 'info',
        summary: pickLocalizedText(language, {
          en: `Deleted ${ids.length} client(s)`,
          fr: `${ids.length} client(s) supprimé(s)`,
          ar: `تم حذف ${ids.length} عملاء`,
        }),
      },
      () => {
        ids.forEach((id) => {
          const c = clientsById.get(id);
          if (c) void deleteClientRecord(c);
        });
      }
    );
    setSelectedIds(new Set());
  }, [selectedIds, sourceVertical, language, clientsById, deleteClientRecord]);

  const handleOpenBadgeSheet = useCallback(
    (targets?: VerticalClientRecord[]) => {
      const chosen =
        targets && targets.length > 0
          ? targets
          : selectedIds.size > 0
          ? Array.from(selectedIds)
              .map((id) => clientsById.get(id))
              .filter((c): c is VerticalClientRecord => Boolean(c))
          : filteredClients.slice(0, 8);
      setBadgeSheetClients(chosen);
      setBadgeSheetOpen(true);
    },
    [selectedIds, clientsById, filteredClients]
  );

  const handleOpenBulkCampaign = useCallback(() => {
    setCampaignLanguage(locale);
    const defaultTpl = crmMessageTemplates[0];
    if (defaultTpl) {
      setCampaignTemplateId(defaultTpl.id);
      const rendered = renderCrmTemplate(defaultTpl, locale, {
        name: '{{name}}',
        amount: '{{amount}}',
        company: currentBusiness?.name || 'ATRIUM',
      });
      setCampaignSubject(rendered.subject || '');
      setCampaignBody(rendered.body);
    } else {
      setCampaignTemplateId('');
      setCampaignBody(
        locale === 'ar'
          ? 'مرحباً {{name}}، نود التواصل معكم بخصوص حسابكم لدى {{company}}.'
          : locale === 'en'
          ? 'Hello {{name}}, quick update regarding your account with {{company}}.'
          : 'Bonjour {{name}}, un message de suivi concernant votre dossier chez {{company}}.'
      );
    }
    setBulkCampaignOpen(true);
  }, [locale, crmMessageTemplates, currentBusiness?.name]);

  const bulkSelectedClients = useMemo(
    () =>
      Array.from(selectedIds)
        .map((id) => clientsById.get(id))
        .filter((c): c is VerticalClientRecord => Boolean(c)),
    [selectedIds, clientsById]
  );

  const handleSendBulkCampaign = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (campaignChannel === 'whatsapp') return;
      if (bulkSelectedClients.length === 0 || !campaignBody.trim()) return;
      setIsCampaignSending(true);
      let dispatched = 0;
      let skipped = 0;
      try {
        for (const client of bulkSelectedClients) {
          const hasContact =
            campaignChannel === 'email'
              ? Boolean(client.email?.trim())
              : Boolean(client.phone?.trim());
          if (!hasContact) {
            skipped += 1;
            continue;
          }
          const balStr = `${Math.round(centimesToDzd(client.balanceCentimes || 0)).toLocaleString('en-US')} ${tenantCurrency}`;
          const interpBody = campaignBody
            .replace(/\{\{\s*name\s*\}\}/gi, client.fullName)
            .replace(/\{\{\s*amount\s*\}\}/gi, balStr)
            .replace(/\{\{\s*company\s*\}\}/gi, currentBusiness?.name || 'ATRIUM');
          const interpSubject = campaignSubject
            .replace(/\{\{\s*name\s*\}\}/gi, client.fullName)
            .replace(/\{\{\s*amount\s*\}\}/gi, balStr)
            .replace(/\{\{\s*company\s*\}\}/gi, currentBusiness?.name || 'ATRIUM');

          const { party } = ensurePartyForEntity({
            businessId: client.businessId || businessId,
            branchId: client.branchId || branchId,
            sourceVertical,
            entityType,
            entityId: client.id,
            partyKind: client.nif || client.rc ? 'company' : 'person',
            displayName: client.fullName,
            phone: client.phone,
            email: client.email,
            preferredLanguage: campaignLanguage,
          });
          await dispatchCrmCommunicationViaServer({
            partyId: party.id,
            templateId: campaignTemplateId || undefined,
            channel: campaignChannel,
            language: campaignLanguage,
            customSubject: interpSubject || undefined,
            customBody: interpBody,
            allowMissingVariables: true,
          });
          dispatched += 1;
        }
        setBulkCampaignOpen(false);
        setSelectedIds(new Set());
        showToast({
          type: dispatched > 0 ? 'success' : 'warning',
          title: L('Campaign processed', 'Campagne envoyée', 'تمت معالجة الحملة'),
          message: L(
            `${dispatched} sent/queued · ${skipped} skipped (missing contact)`,
            `${dispatched} envoyé(s)/en file · ${skipped} ignoré(s) (contact manquant)`,
            `تم إرسال ${dispatched} · تم تجاوز ${skipped}`
          ),
        });
      } finally {
        setIsCampaignSending(false);
      }
    },
    [
      bulkSelectedClients,
      campaignBody,
      campaignSubject,
      campaignChannel,
      campaignLanguage,
      campaignTemplateId,
      currentBusiness?.name,
      ensurePartyForEntity,
      businessId,
      branchId,
      sourceVertical,
      entityType,
      dispatchCrmCommunicationViaServer,
      L,
    ]
  );

  const bulkActions = useMemo<KineticBulkAction[]>(
    () => [
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'vip',
              label: L('Mark VIP', 'Passer VIP', 'ترقية VIP'),
              icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: handleBulkVip,
            },
            {
              id: 'campaign',
              label: L('Campaign', 'Campagne CRM', 'حملة تواصل'),
              icon: <Send size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: handleOpenBulkCampaign,
            },
          ]
        : []),
      ...(capabilities.supportsClientCardStudio
        ? [
            {
              id: 'badges',
              label: L('CR80 Badges', 'Badges CR80', 'بطاقات CR80'),
              icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleOpenBadgeSheet(),
            },
          ]
        : []),
    ],
    [L, handleBulkVip, handleOpenBulkCampaign, handleOpenBadgeSheet, capabilities.supportsClientCardStudio, isReadOnlyAuditor]
  );

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (roleFilter !== 'All') {
      chips.push({
        key: 'role',
        label: roleLabelByValue.get(roleFilter) || roleFilter,
        onRemove: () => setRoleFilter('All'),
      });
    }
    if (statusFilter !== 'All') {
      chips.push({
        key: 'status',
        label: statusFilter,
        onRemove: () => setStatusFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: branchesById.get(branchFilter)?.name || branchFilter,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (wilayaFilter !== 'All') {
      chips.push({
        key: 'wilaya',
        label: `W${wilayaFilter}`,
        onRemove: () => setWilayaFilter('All'),
      });
    }
    if (rfmFilter !== 'All') {
      chips.push({
        key: 'rfm',
        label: `RFM: ${rfmFilter}`,
        onRemove: () => setRfmFilter('All'),
      });
    }
    if (smartPreset !== 'none') {
      const presetLabel =
        smartPreset === 'dormant_45'
          ? L('Dormant 45d+', 'Dormants 45j+', 'خامل +45 يوم')
          : smartPreset === 'over_credit'
          ? L('Over Credit Limit', 'Plafond dépassé', 'تجاوز السقف')
          : L('Missing NIF/RC', 'NIF/RC manquant', 'NIF/RC ناقص');
      chips.push({
        key: 'smartPreset',
        label: presetLabel,
        onRemove: () => setSmartPreset('none'),
      });
    }
    return chips;
  }, [roleFilter, roleLabelByValue, statusFilter, branchFilter, branchesById, wilayaFilter, rfmFilter, smartPreset, L]);

  const resetAllFilters = useCallback(() => {
    setRoleFilter('All');
    setStatusFilter('All');
    setBranchFilter('All');
    setWilayaFilter('All');
    setRfmFilter('All');
    setSmartPreset('none');
    setSearchQuery('');
  }, []);

  const filterSections = useMemo<KineticFilterSection[]>(() => {
    const rfmCounts: Record<string, number> = {
      All: clients.length,
      champion: 0,
      loyal: 0,
      promising: 0,
      at_risk: 0,
      dormant: 0,
    };
    const wilayaCounts = new Map<string, number>();
    let dormant45Count = 0;
    let overCreditCount = 0;
    let missingTaxCount = 0;

    for (const c of clients) {
      const rfm = rfmByClientId.get(c.id);
      const tier = rfm?.tier || c.rfmTier;
      if (tier && tier in rfmCounts) {
        rfmCounts[tier] += 1;
      }
      if (c.wilayaCode) {
        const wCode = String(c.wilayaCode).padStart(2, '0');
        wilayaCounts.set(wCode, (wilayaCounts.get(wCode) || 0) + 1);
      }
      if (
        rfm?.tier === 'dormant' ||
        rfm?.tier === 'at_risk' ||
        (rfm?.recencyDays !== null && rfm?.recencyDays !== undefined && rfm.recencyDays >= 45)
      ) {
        dormant45Count += 1;
      }
      const limit = c.creditLimitCentimes || 0;
      const bal = c.balanceCentimes || 0;
      if (limit > 0 && bal > limit) {
        overCreditCount += 1;
      }
      if (!(c.nif?.trim() && c.rc?.trim())) {
        missingTaxCount += 1;
      }
    }

    const sections: KineticFilterSection[] = [];

    if (roleTabs.length > 0) {
      sections.push({
        id: 'role',
        label: L('Category / Segment', 'Catégorie / Segment', 'الفئة / التصنيف'),
        value: roleFilter,
        onChange: setRoleFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: L('All', 'Tous', 'الكل'), count: clients.length },
          ...roleTabs.map((rt) => ({
            value: rt.value,
            label: rt.label,
            count: clients.filter((c) => c.clientRole === rt.value).length,
          })),
        ],
      });
    }

    sections.push({
      id: 'smartPreset',
      label: L('Risk & Compliance Criteria', 'Critères Risque & Conformité', 'معايير المخاطر والامتثال'),
      value: smartPreset,
      onChange: (val) => setSmartPreset(val as SmartFilterPresetKey),
      resetValue: 'none',
      resetLabel: L('All', 'Tous', 'الكل'),
      kind: 'segmented',
      options: [
        { value: 'none', label: L('All', 'Tous', 'الكل'), count: clients.length },
        { value: 'dormant_45', label: L('Dormant 45d+', 'Dormants 45j+', 'خامل +45 يوم'), count: dormant45Count },
        { value: 'over_credit', label: L('Over Credit', 'Plafond dépassé', 'تجاوز السقف'), count: overCreditCount },
        ...(showFiscalFields
          ? [{ value: 'missing_tax', label: L('No NIF/RC', 'Sans NIF/RC', 'بدون NIF/RC'), count: missingTaxCount }]
          : []),
      ],
    });

    sections.push({
      id: 'rfm',
      label: L('RFM Segment', 'Segmentation RFM', 'تصنيف RFM'),
      value: rfmFilter,
      onChange: setRfmFilter,
      kind: 'tiles',
      columns: 3,
      options: [
        { value: 'All', label: L('All', 'Tous', 'الكل'), count: rfmCounts.All },
        { value: 'champion', label: L('Champion', 'Champion', 'ممتاز'), count: rfmCounts.champion },
        { value: 'loyal', label: L('Loyal', 'Fidèle', 'وفي'), count: rfmCounts.loyal },
        { value: 'promising', label: L('Promising', 'Prometteur', 'واعد'), count: rfmCounts.promising },
        { value: 'at_risk', label: L('At Risk', 'À risque', 'معرض للخطر'), count: rfmCounts.at_risk },
        { value: 'dormant', label: L('Dormant', 'Dormant', 'خامل'), count: rfmCounts.dormant },
      ],
    });

    sections.push({
      id: 'wilaya',
      label: L('Wilaya', 'Wilaya', 'الولاية'),
      value: wilayaFilter,
      onChange: setWilayaFilter,
      kind: 'tiles',
      columns: 2,
      options: [
        { value: 'All', label: L('All Wilayas', 'Toutes les wilayas', 'كل الولايات'), count: clients.length },
        ...ALGERIA_58_WILAYAS.map((w) => {
          const code = String(w.code).padStart(2, '0');
          return {
            value: code,
            label: `${code} · ${locale === 'ar' ? w.nameAr : w.nameFr}`,
            count: wilayaCounts.get(code) || 0,
          };
        }),
      ],
    });

    sections.push({
      id: 'branch',
      label: L('Branch', 'Branche', 'الفرع'),
      value: branchFilter,
      onChange: setBranchFilter,
      kind: 'tiles',
      columns: 2,
      options: [
        { value: 'All', label: L('All Branches', 'Toutes', 'الكل'), count: clients.length },
        ...branches.map((b) => ({
          value: b.id,
          label: b.name,
          count: clients.filter((c) => c.branchId === b.id).length,
        })),
      ],
    });

    sections.push({
      id: 'status',
      label: L('Lifecycle Stage', 'Cycle de vie', 'المرحلة'),
      value: statusFilter,
      onChange: setStatusFilter,
      kind: 'segmented',
      options: [
        { value: 'All', label: L('All', 'Tous', 'الكل'), count: clients.length },
        { value: 'Active', label: L('Active', 'Actifs', 'نشط'), count: activeCount },
        { value: 'VIP', label: 'VIP', count: vipCount },
        { value: 'Attention', label: L('Attention', 'À suivre', 'متابعة'), count: attentionCount },
        {
          value: 'Archived',
          label: L('Archived', 'Archivés', 'مؤرشف'),
          count: clients.filter((c) => c.lifecycleStage === 'churned').length,
        },
      ],
    });

    return sections;
  }, [
    L,
    locale,
    clients,
    rfmByClientId,
    roleTabs,
    roleFilter,
    smartPreset,
    showFiscalFields,
    rfmFilter,
    wilayaFilter,
    branchFilter,
    branches,
    statusFilter,
    activeCount,
    vipCount,
    attentionCount,
  ]);

  // Unified billing helpers for inspected client
  const inspectedClientDocs = useMemo(() => {
    if (!activeInspectedClient) return [];
    const nameLower = activeInspectedClient.fullName.trim().toLowerCase();
    return unifiedDocuments.filter(
      (d) =>
        d.partyId === activeInspectedClient.id ||
        (nameLower && d.partyName?.trim().toLowerCase() === nameLower)
    );
  }, [activeInspectedClient, unifiedDocuments]);

  const inspectedClientCredentials = useMemo(() => {
    if (!passTarget && !activeInspectedClient) return [];
    const targetId = (passTarget || activeInspectedClient)!.id;
    return crmCredentials.filter((c) => c.entityId === targetId && !c.deletedAt);
  }, [passTarget, activeInspectedClient, crmCredentials]);

  const filterKey = `${roleFilter}|${statusFilter}|${branchFilter}|${wilayaFilter}|${rfmFilter}|${smartPreset}|${searchQuery}`;

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      <ScreenHeaderBar
        icon={headerIcon}
        title={title}
        secondaryActions={headerSecondaryActions}
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : {
                label: `${L('Add', 'Nouveau', 'إضافة')} ${singularLabel}`,
                onClick: (originEl) => openCreateModal(originEl),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-vertical-client',
              }
        }
      />

      <ScreenKpiBanner
        heading={`${pluralLabel} · ${L('CRM & Retention', 'CRM & Fidélisation', 'إدارة العملاء')}`}
        language={language}
        primaryCard={{
          label: primaryKpiLabel || L(`Active ${pluralLabel}`, `Base active ${pluralLabel.toLowerCase()}`, `قاعدة ${pluralLabel} النشطة`),
          badgeText: `↗ ${vipCount} VIP`,
          count: activeCount,
          isActive: statusFilter === 'Active',
          onToggle: () => setStatusFilter((s) => (s === 'Active' ? 'All' : 'Active')),
        }}
        secondaryCard={{
          label: secondaryKpiLabel || L('Follow-up / Balance Due', 'Relances & Soldes ouverts', 'متابعة / أرصدة مفتوحة'),
          badgeText: L('Requires action', 'Action requise', 'يتطلب متابعة'),
          count: attentionCount,
          isActive: statusFilter === 'Attention',
          onToggle: () => setStatusFilter((s) => (s === 'Attention' ? 'All' : 'Attention')),
        }}
        darkCard={{
          label: darkKpiLabel || L('Portfolio Outstanding / Value', 'Encours & Valeur Portefeuille', 'قيمة المحفظة / الرصيد'),
          badgeCount: clients.length,
          badgeSuffix: ` ${pluralLabel.toLowerCase()}`,
          valueCount: totalBalanceDzd,
          valueSuffix: ` ${tenantCurrency}`,
          caption: L('Synced to CRM 360° & Smart Pass ID', 'Synchronisé CRM 360° & Smart Pass', 'متزامن مع CRM 360° والبطاقة الذكية'),
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={pluralLabel}
          liveRegionText={`${filteredClients.length} ${pluralLabel.toLowerCase()}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={L('Search name, phone, NIF, NFC, barcode...', 'Rechercher nom, tél, NIF, NFC, code-barres...', 'بحث بالاسم، الهاتف، NIF، NFC، البطاقة...')}
          statusOptions={[
            { value: 'All', label: L('All', 'Tous', 'الكل'), count: clients.length },
            { value: 'Active', label: L('Active', 'Actifs', 'نشط'), count: activeCount },
            { value: 'VIP', label: 'VIP', count: vipCount },
            { value: 'Attention', label: L('Follow-up', 'À suivre', 'متابعة'), count: attentionCount },
          ]}
          statusValue={statusFilter === 'Archived' ? 'All' : statusFilter}
          onStatusChange={setStatusFilter}
          hasActiveAdvancedFilters={activeChips.length > 0}
          activeFiltersCount={activeChips.length}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          extraTrailingControls={
            capabilities.supportsClientCardStudio && filteredClients.length > 0 ? (
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl"
                data-sq-border="none"
                onClick={() => handleOpenBadgeSheet(filteredClients.slice(0, 8))}
                className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                title={L('CR80 Sheet', 'Badges CR80', 'بطاقات CR80')}
                aria-label={L('CR80 Sheet', 'Badges CR80', 'بطاقات CR80')}
              >
                <Printer size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : undefined
          }
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewTransition.activeTab === 'grid' ? 'collection_grid' : 'collection_table'}
              rowCount={6}
              cardCount={6}
            />
          }
        >
        {isLoading && clients.length === 0 ? (
          <div className="py-12 text-center t-small text-[var(--muted)]">
            {L('Loading client directory...', 'Chargement du répertoire clients...', 'جاري تحميل قائمة العملاء...')}
          </div>
        ) : (
          <KineticCollectionStage<VerticalClientRecord>
            scrollContainerRef={scrollContainerRef}
            items={filteredClients}
            keyExtractor={(c) => c.id}
            columns={stageColumns}
            getRowData={getRowData}
            viewMode={displayViewMode}
            filterKey={filterKey}
            expandedIds={expandedIds}
            selectedIds={selectedIds}
            pinnedIds={pinnedIds}
            openItemId={activeInspectedClient?.id ?? null}
            sortBy={sortBy}
            sortDir={sortDir}
            language={language}
            ariaLabel={pluralLabel}
            emptyMessage={L(
              `No ${pluralLabel.toLowerCase()} yet. Click "Add ${singularLabel}" to create your first CRM profile.`,
              `Aucun(e) ${singularLabel.toLowerCase()} enregistré(e). Cliquez sur « Nouveau ${singularLabel} » pour créer la première fiche CRM.`,
              `لا يوجد ${pluralLabel} بعد. انقر لإضافة أول ملف عميل.`
            )}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSort={handleToggleSort}
            onSelectRow={handleSelectRow}
            onToggleExpand={handleToggleExpand}
            onOpenDetails={(id, el) => {
              const found = clientsById.get(id);
              if (found) {
                setDrawerOpenerEl(el || null);
                setInspectorTab('overview');
                setInspectedClient(found);
              }
            }}
            onEdit={
              isReadOnlyAuditor
                ? undefined
                : (id, el) => {
                    const found = clientsById.get(id);
                    if (found) openEditModal(found, el);
                  }
            }
            onSecondaryAction={
              capabilities.supportsClientCardStudio
                ? (id) => {
                    const found = clientsById.get(id);
                    if (found) setPassTarget(found);
                  }
                : undefined
            }
            secondaryIcon={<QrCode size={20} strokeWidth={1.8} aria-hidden="true" />}
            secondaryLabel={L('Smart Pass', 'Pass QR/NFC', 'البطاقة الذكية')}
            onDelete={
              !effectiveCanDelete
                ? undefined
                : (id) => {
                    const found = clientsById.get(id);
                    if (found) void deleteClientRecord(found);
                  }
            }
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
          />
        )}
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredClients.length}
        entityPluralLabel={pluralLabel.toLowerCase()}
        hasActiveFilters={activeChips.length > 0}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticFloatingBulkBar
        selectedCount={selectedIds.size}
        language={language}
        actions={bulkActions}
        onExport={handleExportCsv}
        onDelete={!effectiveCanDelete ? undefined : handleBulkDelete}
        onClear={() => setSelectedIds(new Set())}
      />

      {/* Slide-Over 360° CRM Inspector matching MembershipMembersView */}
      <KineticSlideOverInspector<VerticalClientRecord>
        isOpen={Boolean(activeInspectedClient)}
        item={activeInspectedClient}
        allItems={filteredClients}
        keyExtractor={(c) => c.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeInspectedClient?.fullName || singularLabel}
        subtitle={`ID: ${activeInspectedClient?.barcodeValue || activeInspectedClient?.cardToken || activeInspectedClient?.id.slice(0, 8).toUpperCase() || ''}`}
        avatarText={activeInspectedClient ? getInitials(activeInspectedClient.fullName) : 'CL'}
        avatarColor={activeInspectedClient ? getAvatarColor(activeInspectedClient.fullName) : 'var(--pri)'}
        categoryLabel={activeInspectedClient ? (roleLabelByValue.get(activeInspectedClient.clientRole) || activeInspectedClient.clientRole) : undefined}
        branchName={
          activeInspectedClient
            ? resolveRecordBranch(activeInspectedClient, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeInspectedClient
            ? LIFECYCLE_LABELS[activeInspectedClient.lifecycleStage || 'customer'][locale]
            : undefined
        }
        tabs={[
          { id: 'overview', label: L('Overview', 'Aperçu', 'نظرة عامة') },
          { id: 'records', label: domainTabLabel },
          { id: 'billing', label: L('Billing', 'Factures', 'الفواتير') },
          ...(isPhase2_5Enabled() ? [{ id: 'crm360', label: 'CRM 360°' }] : []),
        ]}
        activeTab={inspectorTab}
        onTabChange={(t) => {
          if (t === 'overview' || t === 'records' || t === 'billing' || t === 'crm360') {
            setInspectorTab(t);
          }
        }}
        onClose={() => setInspectedClient(null)}
        onSelectItem={(c) => setInspectedClient(c)}
        onDelete={!effectiveCanDelete ? undefined : (c) => void deleteClientRecord(c)}
        renderBody={(client, tab) => {
          const rfm = rfmByClientId.get(client.id);
          const balDzd = Math.round(centimesToDzd(client.balanceCentimes || 0));
          const limitDzd = Math.round(centimesToDzd(client.creditLimitCentimes || 0));

          if (tab === 'overview') {
            return (
              <>
                <InspectorSection index={0} title={L('Quick actions', 'Actions rapides', 'إجراءات سريعة')}>
                  <InspectorQuickActions
                    actions={[
                      ...(capabilities.supportsClientCardStudio
                        ? [
                            {
                              id: 'pass',
                              label: L('Smart Pass', 'Pass QR/NFC', 'بطاقة QR/NFC'),
                              icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                              primary: true,
                              onClick: () => setPassTarget(client),
                            },
                          ]
                        : []),
                      ...(!isReadOnlyAuditor
                        ? [
                            {
                              id: 'edit',
                              label: L('Edit', 'Modifier', 'تعديل'),
                              icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: (e: React.MouseEvent<HTMLElement>) => openEditModal(client, e.currentTarget),
                            },
                          ]
                        : []),
                      {
                        id: 'pin',
                        label: pinnedIds.has(client.id) ? L('Unpin', 'Détacher', 'إلغاء التثبيت') : L('Pin VIP', 'Épingler VIP', 'تثبيت VIP'),
                        icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => {
                          setPinnedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(client.id)) next.delete(client.id);
                            else next.add(client.id);
                            return next;
                          });
                        },
                      },
                      !isReadOnlyAuditor && domainQuickAction
                        ? {
                            id: domainQuickAction.id,
                            label: domainQuickAction.label,
                            icon: domainQuickAction.icon,
                            onClick: () =>
                              domainQuickAction.onTrigger(client, (updated) =>
                                upsertClientRecord(updated, false)
                              ),
                          }
                        : {
                            id: 'crm_go',
                            label: 'CRM 360°',
                            icon: <Sparkles size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => setInspectorTab('crm360'),
                          },
                    ]}
                  />
                </InspectorSection>

                <InspectorSection index={1}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={L('Role / Segment', 'Catégorie', 'الفئة')}
                      value={roleLabelByValue.get(client.clientRole) || client.clientRole}
                    />
                    <InspectorKeyValue
                      label={L('RFM Health Score', 'Score Santé RFM', 'مؤشر RFM')}
                      value={`${rfm?.score ?? 50} / 100`}
                      tone={(rfm?.score ?? 50) >= 65 ? 'ok' : (rfm?.score ?? 50) < 35 ? 'danger' : 'warn'}
                    />
                    <div className="pt-1 pb-2">
                      <InspectorProgressBar
                        percent={rfm?.score ?? 50}
                        tone={(rfm?.score ?? 50) >= 65 ? 'ok' : (rfm?.score ?? 50) < 35 ? 'danger' : 'warn'}
                      />
                    </div>
                    {showBalanceField && (
                      <InspectorKeyValue
                        label={balanceLabel || L('Current Balance', 'Solde en cours', 'الرصيد الحالي')}
                        value={`${balDzd.toLocaleString('en-US')} ${tenantCurrency}`}
                        tone={balDzd > 0 ? 'accent' : 'ok'}
                        isLast={!limitDzd}
                      />
                    )}
                    {limitDzd > 0 && (
                      <InspectorKeyValue
                        label={L('Credit Ceiling', 'Plafond crédit', 'سقف الائتمان')}
                        value={`${limitDzd.toLocaleString('en-US')} ${tenantCurrency}`}
                        isLast
                      />
                    )}
                  </InspectorCard>
                </InspectorSection>

                {renderOverviewExtras && renderOverviewExtras(client, (u) => upsertClientRecord(u, false))}

                <InspectorSection index={2} title={L('Contact & Fiscal Identity', 'Contact & Identité Fiscale', 'الاتصال والهوية الضريبية')}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={L('Phone', 'Téléphone', 'الهاتف')}
                      icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={client.phone || L('Not provided', 'Non renseigné', 'غير مسجل')}
                      copyText={client.phone}
                    />
                    <InspectorKeyValue
                      label={L('Email', 'E-mail', 'البريد')}
                      icon={<Mail size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={client.email || '—'}
                      copyText={client.email}
                    />
                    <InspectorKeyValue
                      label="Wilaya"
                      icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                      value={
                        client.wilayaCode
                          ? `${client.wilayaCode} — ${
                              ALGERIA_58_WILAYAS.find((w) => String(w.code).padStart(2, '0') === client.wilayaCode || String(w.code) === client.wilayaCode)?.nameFr || ''
                            }`
                          : '—'
                      }
                      isLast={!showFiscalFields && !client.nif && !client.rc}
                    />
                    {(showFiscalFields || client.nif || client.rc) && (
                      <>
                        <InspectorKeyValue
                          label="NIF"
                          value={client.nif || '—'}
                          copyText={client.nif}
                        />
                        <InspectorKeyValue
                          label="RC"
                          value={client.rc || '—'}
                          copyText={client.rc}
                          isLast={!client.nis && !client.ai}
                        />
                        {(client.nis || client.ai) && (
                          <InspectorKeyValue
                            label="NIS / AI"
                            value={[client.nis, client.ai].filter(Boolean).join(' · ') || '—'}
                            isLast
                          />
                        )}
                      </>
                    )}
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={3} title={L('Staff Notes', 'Notes internes', 'ملاحظات الفريق')}>
                  <InspectorNotesField
                    value={client.notes || ''}
                    onSave={
                      isReadOnlyAuditor
                        ? undefined
                        : (nextNotes) => {
                            void upsertClientRecord({ ...client, notes: nextNotes });
                            showToast({
                              type: 'info',
                              title: L('Notes saved', 'Notes enregistrées', 'تم حفظ الملاحظات'),
                              message: client.fullName,
                            });
                          }
                    }
                  />
                </InspectorSection>
              </>
            );
          }

          if (tab === 'records') {
            return renderDomainTab(client, (updated) => upsertClientRecord(updated, false));
          }

          if (tab === 'billing') {
            return (
              <>
                <InspectorSection index={0} title={balanceLabel || L('Financial Balance', 'Situation Financière', 'الوضعية المالية')}>
                  <InspectorBigStat
                    value={balDzd > 0 ? `${balDzd.toLocaleString('en-US')} ${tenantCurrency}` : L('Settled', 'Soldé', 'مسدد')}
                    tone={balDzd > 0 ? 'accent' : 'ok'}
                    action={
                      !isReadOnlyAuditor && balDzd > 0 && isPhase2_5Enabled()
                        ? {
                            label: L('Collect payment', 'Encaisser un règlement', 'تحصيل دفعة'),
                            onClick: () => setPaymentModalClient(client),
                          }
                        : undefined
                    }
                  />
                </InspectorSection>

                <InspectorSection
                  index={1}
                  title={L('Invoices & Documents', 'Factures & Pièces', 'الفواتير والمستندات')}
                  action={
                    !isReadOnlyAuditor && isPhase2_5Enabled() ? (
                      <Button
                        type="button"
                        tone="accent"
                        size={32}
                        leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => setInvoiceComposerClient(client)}
                      >
                        {L('New', 'Nouvelle', 'جديدة')}
                      </Button>
                    ) : undefined
                  }
                >
                  {inspectedClientDocs.length > 0 ? (
                    <InspectorCard>
                      {inspectedClientDocs.slice(0, 10).map((doc, idx) => {
                        const totalDzd = Math.round(centimesToDzd(doc.totalTtcCentimes));
                        const dueDzd = Math.round(centimesToDzd(doc.balanceDueCentimes));
                        const paid = dueDzd <= 0 && doc.status !== 'Voided' && doc.status !== 'Canceled';
                        return (
                          <InspectorListItem
                            key={doc.id}
                            title={`${doc.docNumber || doc.draftNumber} · ${doc.docType.toUpperCase()}`}
                            subtitle={doc.docDate}
                            metaRight={`${totalDzd.toLocaleString('en-US')} ${doc.currency || tenantCurrency}`}
                            badge={{
                              label: paid ? L('Paid', 'Payée', 'مدفوعة') : L('Due', 'À régler', 'مستحقة'),
                              tone: paid ? 'ok' : 'warn',
                            }}
                            onClick={() => setPrintUnifiedDoc(doc)}
                            isLast={idx === Math.min(9, inspectedClientDocs.length - 1)}
                          />
                        );
                      })}
                    </InspectorCard>
                  ) : (
                    <EmptyState
                      {...resolveCompactInvoicesEmptyState({
                        onAction:
                          !isReadOnlyAuditor && isPhase2_5Enabled()
                            ? () => setInvoiceComposerClient(client)
                            : undefined,
                        locale,
                      })}
                    />
                  )}
                </InspectorSection>
              </>
            );
          }

          return (
            <Customer360Panel
              sourceVertical={sourceVertical}
              entityType={entityType}
              entityId={client.id}
              partyKind={client.nif || client.rc ? 'company' : 'person'}
              displayName={client.fullName}
              phone={client.phone}
              email={client.email}
              nif={client.nif}
              rc={client.rc}
              nis={client.nis}
              ai={client.ai}
              address={client.address}
              wilayaCode={client.wilayaCode}
            />
          );
        }}
      />

      {/* Add / Edit Client Modal */}
      <KineticModalShell
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        originElement={formOpenerEl}
        maxWidthClass="max-w-2xl"
        zIndexClass="z-[70]"
      >
        <div
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5">
              <span
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] grid place-items-center"
              >
                <Users size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {editingClient
                  ? `${L('Edit', 'Modifier', 'تعديل')} ${singularLabel}`
                  : `${L('New', 'Nouveau', 'جديد')} ${singularLabel}`}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] cursor-pointer"
              aria-label={L('Close', 'Fermer', 'إغلاق')}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="vertical-client-form" onSubmit={handleSaveForm} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <LabelInput
                  field="clientFullName"
                  label={`${L('Full Name / Company', 'Nom complet / Raison sociale', 'الاسم الكامل / الشركة')} *`}
                  value={fFullName}
                  onChange={setFFullName}
                  placeholder={L('e.g. SARL Atlas Distribution', 'ex. Benali Mohamed / SARL Atlas', 'مثال: شركة أطلس')}
                  required
                />
              </div>

              {roleTabs.length > 0 && (
                <LabelSelect
                  field="clientRole"
                  label={L('Role / Category', 'Catégorie client', 'نوع العميل')}
                  value={fRole}
                  onChange={setFRole}
                  options={roleTabs.map((r) => ({ value: r.value, label: r.label }))}
                />
              )}

              <LabelSelect
                field="clientLifecycle"
                label={L('CRM Stage', 'Statut CRM', 'مرحلة CRM')}
                value={fLifecycle}
                onChange={(v) => setFLifecycle(v as CrmLifecycleStage)}
                options={(Object.keys(LIFECYCLE_LABELS) as CrmLifecycleStage[]).map((k) => ({
                  value: k,
                  label: LIFECYCLE_LABELS[k][locale],
                }))}
              />

              <div className="space-y-1.5">
                <LabelInput
                  field="clientPhone"
                  label={L('Phone / WhatsApp', 'Téléphone / WhatsApp', 'الهاتف / واتساب')}
                  value={fPhone}
                  onChange={setFPhone}
                  placeholder="0550 12 34 56"
                />
                {fPhone.trim().length > 0 && <WhatsAppReadyBadge phone={fPhone} language={locale} />}
              </div>

              <LabelInput
                field="clientEmail"
                label={L('Email', 'E-mail', 'البريد الإلكتروني')}
                value={fEmail}
                onChange={setFEmail}
                placeholder="client@example.dz"
              />

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--panel)] border border-[var(--line)] cursor-pointer text-xs font-medium text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={fConsentContact}
                    onChange={(e) => setFConsentContact(e.target.checked)}
                    className="w-4 h-4 accent-[var(--pri)] shrink-0"
                  />
                  <span>
                    {L(
                      'OK to contact by WhatsApp/email',
                      'Accord pour contact par WhatsApp/e-mail',
                      'موافق على التواصل عبر واتساب / البريد'
                    )}
                  </span>
                </label>
              </div>

              <LabelSelect
                field="clientWilaya"
                label="Wilaya"
                value={fWilaya}
                onChange={setFWilaya}
                options={ALGERIA_58_WILAYAS.map((w) => ({
                  value: String(w.code).padStart(2, '0'),
                  label: `${String(w.code).padStart(2, '0')} — ${locale === 'ar' ? w.nameAr : w.nameFr}`,
                }))}
              />

              <LabelInput
                field="clientAddress"
                label={L('Address', 'Adresse', 'العنوان')}
                value={fAddress}
                onChange={setFAddress}
                placeholder={L('Street / District', 'Rue, Commune', 'الحي / الشارع')}
              />
            </div>

            {showBalanceField && (
              <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  field="clientBalance"
                  label={balanceLabel || L('Current Balance (DZD)', 'Solde actuel (DZD)', 'الرصيد الحالي (دج)')}
                  type="number"
                  value={fBalanceDzd}
                  onChange={setFBalanceDzd}
                />
                <LabelInput
                  field="clientCreditLimit"
                  label={L('Credit Limit (DZD)', 'Plafond crédit (DZD)', 'سقف الائتمان (دج)')}
                  type="number"
                  value={fCreditLimitDzd}
                  onChange={setFCreditLimitDzd}
                />
              </div>
            )}

            {/* Vertical-specific custom fields */}
            {extraFields.filter((ef) => !ef.visibleForRoles || ef.visibleForRoles.includes(fRole)).length > 0 && (
              <div className="pt-4 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                {extraFields
                  .filter((ef) => !ef.visibleForRoles || ef.visibleForRoles.includes(fRole))
                  .map((ef) =>
                    ef.type === 'select' && ef.options ? (
                      <LabelSelect
                        key={ef.key}
                        field={`meta_${ef.key}`}
                        label={ef.label}
                        value={fMeta[ef.key] || ef.defaultValue || ef.options[0]?.value || ''}
                        onChange={(v) => setFMeta((m) => ({ ...m, [ef.key]: v }))}
                        options={ef.options}
                      />
                    ) : (
                      <LabelInput
                        key={ef.key}
                        field={`meta_${ef.key}`}
                        label={ef.label}
                        type={ef.type === 'number' ? 'number' : 'text'}
                        value={fMeta[ef.key] || ''}
                        onChange={(v) => setFMeta((m) => ({ ...m, [ef.key]: v }))}
                        placeholder={ef.placeholder}
                      />
                    )
                  )}
              </div>
            )}

            {/* Progressive Disclosure: Fiscal IDs, Tags & Notes */}
            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                aria-expanded={showClientExtras}
                onClick={() => setShowClientExtras((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--ink)] block">
                    {showFiscalFields
                      ? L('Fiscal IDs, Tags & Notes (optional)', 'Identifiants fiscaux, tags & notes (optionnel)', 'المعرفات الجبائية، الوسوم والملاحظات (اختياري)')
                      : L('Tags & Internal Notes (optional)', 'Tags & notes internes (optionnel)', 'الوسوم والملاحظات (اختياري)')}
                  </span>
                  {!showClientExtras && (
                    <span className="t-cap text-[var(--muted)] truncate block tabular-nums">
                      {formatDisclosureSummary(
                        [
                          { label: 'NIF', value: fNif.trim() || undefined },
                          { label: 'RC', value: fRc.trim() || undefined },
                          { label: 'Tags', value: fTags.trim() || undefined },
                          { label: L('Notes', 'Notes', 'ملاحظات'), active: Boolean(fNotes.trim()) },
                        ],
                        showFiscalFields
                          ? L('NIF, RC, NIS, AI, tags or notes', 'NIF, RC, NIS, AI, tags ou notes', 'NIF، RC، الوسوم أو الملاحظات')
                          : L('Tags or internal notes', 'Tags ou notes internes', 'الوسوم أو الملاحظات')
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform ${showClientExtras ? 'rotate-180' : ''}`}
                />
              </button>

              {showClientExtras && (
                <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in duration-150">
                  {showFiscalFields && (
                    <>
                      <LabelInput
                        field="clientNif"
                        label="NIF"
                        value={fNif}
                        onChange={setFNif}
                        placeholder="001616012345678"
                      />
                      <LabelInput
                        field="clientRc"
                        label="RC"
                        value={fRc}
                        onChange={setFRc}
                        placeholder="16/00-0123456B24"
                      />
                      <LabelInput
                        field="clientNis"
                        label="NIS"
                        value={fNis}
                        onChange={setFNis}
                        placeholder="001616010012345"
                      />
                      <LabelInput
                        field="clientAi"
                        label="AI"
                        value={fAi}
                        onChange={setFAi}
                        placeholder="16012345678"
                      />
                    </>
                  )}

                  <div className="sm:col-span-2">
                    <LabelInput
                      field="clientTags"
                      label={L('Tags (comma separated)', 'Tags (séparés par virgule)', 'الوسوم')}
                      value={fTags}
                      onChange={setFTags}
                      placeholder="VIP, Grossiste, Alger"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <LabelTextarea
                      field="clientNotes"
                      label={L('Notes', 'Notes internes', 'ملاحظات')}
                      value={fNotes}
                      onChange={setFNotes}
                      rows={2}
                    />
                  </div>
                </div>
              )}
            </div>
          </form>

          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button type="button" tone="soft" size={40} onClick={() => setFormOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button type="submit" form="vertical-client-form" tone="accent" size={40}>
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
              {L('Save Client', 'Enregistrer', 'حفظ العميل')}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* CR80 Smart Pass (ISO QR + EAN-13 + WebNFC) */}
      {capabilities.supportsClientCardStudio && passTarget && (
        <ClientSmartPassModal
          isOpen={Boolean(passTarget)}
          onClose={() => setPassTarget(null)}
          locale={locale}
          subject={{
            id: passTarget.id,
            vertical: sourceVertical,
            businessId: passTarget.businessId || businessId,
            branchName:
              currentBranch?.name || currentBusiness?.name || 'ATRIUM',
            fullName: passTarget.fullName,
            roleLabel: roleLabelByValue.get(passTarget.clientRole) || passTarget.clientRole,
            subtitle: passTarget.nif ? `NIF: ${passTarget.nif}` : passTarget.wilayaCode ? `Wilaya ${passTarget.wilayaCode}` : undefined,
            phone: passTarget.phone,
            codeNumber: passTarget.barcodeValue,
            qrToken: passTarget.cardToken,
            barcodeValue: passTarget.barcodeValue,
            nfcUid: passTarget.nfcUid,
            statusLabel: LIFECYCLE_LABELS[passTarget.lifecycleStage || 'customer'][locale],
          }}
          credentials={inspectedClientCredentials as CrmCredential[]}
          onBindCredential={async ({ type, value, label }) => {
            upsertCrmCredential({
              sourceVertical,
              entityId: passTarget.id,
              credentialType: type as CrmCredentialType,
              credentialValue: value,
              label,
            });
            const patch: Partial<VerticalClientRecord> = {};
            if (type === 'qr') patch.cardToken = value;
            if (type === 'barcode_ean13' || type === 'barcode_128') patch.barcodeValue = value;
            if (type === 'nfc_uid') patch.nfcUid = value;
            const nextRec = { ...passTarget, ...patch };
            setPassTarget(nextRec);
            await upsertClientRecord(nextRec, false);
          }}
          onRevokeCredential={async (credId) => {
            revokeCrmCredential(credId);
          }}
          showToast={(msg) => showToast({ type: 'info', title: 'Smart Pass', message: msg })}
        />
      )}

      {/* Unified Payment & Invoice Composer */}
      {paymentModalClient && isPhase2_5Enabled() && (
        <UnifiedPaymentModal
          isOpen={Boolean(paymentModalClient)}
          onClose={() => setPaymentModalClient(null)}
          sourceVertical={sourceVertical}
          partyId={paymentModalClient.id}
          partyName={paymentModalClient.fullName}
          defaultAmountDzd={Math.round(centimesToDzd(paymentModalClient.balanceCentimes || 0))}
          onRecorded={() => {
            const target = paymentModalClient;
            setPaymentModalClient(null);
            if (target) {
              void upsertClientRecord({ ...target, balanceCentimes: 0 }, false);
            }
          }}
        />
      )}

      {invoiceComposerClient && isPhase2_5Enabled() && (
        <UnifiedInvoiceComposerModal
          isOpen={Boolean(invoiceComposerClient)}
          onClose={() => setInvoiceComposerClient(null)}
          prefill={{
            docType: 'facture',
            sourceVertical,
            partyId: invoiceComposerClient.id,
            partyName: invoiceComposerClient.fullName,
            partyPhone: invoiceComposerClient.phone || '',
            items: [
              {
                description: defaultInvoiceItemLabel || singularLabel,
                isService: true,
                quantity: 1,
                unit: 'u',
                unitPriceHt: defaultInvoiceUnitPrice,
                tvaPercent:
                  currentBusinessConfig?.fiscalProfile?.taxRegime === 'ifu' ||
                  currentBusinessConfig?.fiscalProfile?.taxRegime === 'exonere'
                    ? 0
                    : currentBusinessConfig?.defaultTvaRate ?? 19,
                discountPercent: 0,
              },
            ],
          }}
          onSaved={(doc) => {
            setInvoiceComposerClient(null);
            setPrintUnifiedDoc(doc);
          }}
        />
      )}

      <UnifiedInvoicePrintModal
        isOpen={Boolean(printUnifiedDoc)}
        onClose={() => setPrintUnifiedDoc(null)}
        document={printUnifiedDoc}
      />

      {/* Bulk Omnichannel Campaign Composer Modal */}
      <KineticModalShell
        isOpen={bulkCampaignOpen}
        onClose={() => setBulkCampaignOpen(false)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-[75]"
      >
        <div
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] text-[var(--ink)] flex flex-col max-h-[92dvh] overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5">
              <span
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] grid place-items-center"
              >
                <Send size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h3 className="t-card font-semibold text-[var(--ink)]">
                {L('Bulk Omnichannel Campaign', 'Campagne Omnicanale Groupée', 'حملة تواصل جماعية')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setBulkCampaignOpen(false)}
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--hover)] cursor-pointer"
              aria-label={L('Close', 'Fermer', 'إغلاق')}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form id="vertical-bulk-campaign-form" onSubmit={handleSendBulkCampaign} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="campaignChannel"
                label={L('Channel', 'Canal', 'القناة')}
                value={campaignChannel}
                onChange={(v) => setCampaignChannel(v as CrmChannel)}
                options={[
                  { value: 'whatsapp', label: 'WhatsApp' },
                  { value: 'email', label: 'Email' },
                ]}
              />
              <LabelSelect
                field="campaignLang"
                label={L('Language', 'Langue', 'اللغة')}
                value={campaignLanguage}
                onChange={(v) => setCampaignLanguage(v as 'en' | 'fr' | 'ar')}
                options={[
                  { value: 'fr', label: 'Français' },
                  { value: 'ar', label: 'العربية' },
                  { value: 'en', label: 'English' },
                ]}
              />
            </div>

            {crmMessageTemplates.length > 0 && (
              <LabelSelect
                field="campaignTemplate"
                label={L('Template (Optional)', 'Modèle (Optionnel)', 'نموذج رسالة')}
                value={campaignTemplateId}
                onChange={(tplId) => {
                  setCampaignTemplateId(tplId);
                  const found = crmMessageTemplates.find((t) => t.id === tplId);
                  if (found) {
                    const rendered = renderCrmTemplate(found, campaignLanguage, {
                      name: '{{name}}',
                      amount: '{{amount}}',
                      company: currentBusiness?.name || 'ATRIUM',
                    });
                    setCampaignSubject(rendered.subject || '');
                    setCampaignBody(rendered.body);
                  }
                }}
                options={[
                  { value: '', label: L('Custom message', 'Message libre', 'رسالة مخصصة') },
                  ...crmMessageTemplates.map((t) => ({ value: t.id, label: t.name })),
                ]}
              />
            )}

            {campaignChannel === 'email' && (
              <LabelInput
                field="campaignSubject"
                label={L('Email Subject', 'Objet de l’email', 'موضوع البريد')}
                value={campaignSubject}
                onChange={setCampaignSubject}
                placeholder={L('Follow-up from {{company}}', 'Suivi dossier {{company}}', 'متابعة من {{company}}')}
              />
            )}

            <LabelTextarea
              field="campaignBody"
              label={L('Message ({{name}}, {{amount}}, {{company}})', 'Message ({{name}}, {{amount}}, {{company}})', 'نص الرسالة ({{name}}، {{amount}})')}
              value={campaignBody}
              onChange={setCampaignBody}
              rows={4}
              required
            />

            {campaignChannel === 'whatsapp' ? (
              <div className="space-y-3">
                {/* Sticky Progress + Next client jump */}
                {(() => {
                  const eligibleClients = bulkSelectedClients.filter((c) =>
                    normalizePhoneNumber(c.phone, 'DZ').whatsappReady
                  );
                  const sentCount = eligibleClients.filter((c) => waChecklistStatus[c.id] === 'sent').length;
                  const nextUnsent = eligibleClients.find((c) => waChecklistStatus[c.id] !== 'sent');
                  return (
                    <>
                      <div
                        data-sq="card"
                        data-sq-border="none"
                        className="p-3 bg-[var(--panel)] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ink)] tabular-nums">
                            {L(
                              `${sentCount} of ${eligibleClients.length} sent`,
                              `${sentCount} sur ${eligibleClients.length} envoyé(s)`,
                              `تم إرسال ${sentCount} من ${eligibleClients.length}`
                            )}
                          </span>
                          {nextUnsent && (
                            <button
                              type="button"
                              onClick={() =>
                                waRowRefs.current[nextUnsent.id]?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                })
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              {L('Next client', 'Client suivant', 'العميل التالي')}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-[var(--muted)] m-0">
                          {L(
                            'WhatsApp opens one chat at a time with the message prefilled — you tap Send manually in WhatsApp.',
                            'WhatsApp s’ouvre un contact à la fois avec le message pré-rempli — vous validez l’envoi dans WhatsApp.',
                            'يفتح واتساب محادثة واحدة في كل مرة مع تجهيز النص — وأنت تضغط إرسال بنفسك.'
                          )}
                        </p>
                      </div>

                      <div className="space-y-2 max-h-[260px] overflow-y-auto">
                        {bulkSelectedClients.map((client) => {
                          const pNorm = normalizePhoneNumber(client.phone, 'DZ');
                          const rowState = waChecklistStatus[client.id] || 'to_send';
                          const balStr = `${Math.round(centimesToDzd(client.balanceCentimes || 0)).toLocaleString('en-US')} ${tenantCurrency}`;
                          const interpBody = campaignBody
                            .replace(/\{\{\s*name\s*\}\}|\{\s*client_name\s*\}/gi, client.fullName)
                            .replace(/\{\{\s*amount\s*\}\}|\{\s*amount\s*\}/gi, balStr)
                            .replace(/\{\{\s*company\s*\}\}|\{\s*business_name\s*\}/gi, currentBusiness?.name || 'ATRIUM');
                          const waUrl = pNorm.waDigits ? buildWhatsAppMeUrl(pNorm.waDigits, interpBody) : null;

                          return (
                            <div
                              key={client.id}
                              ref={(el) => {
                                waRowRefs.current[client.id] = el;
                              }}
                              className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--line)] space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--ink)] truncate">{client.fullName}</div>
                                  <div className="text-[var(--muted)] tabular-nums">
                                    {pNorm.formatted || client.phone || L('No phone', 'Sans tél.', 'بدون هاتف')}
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold ${
                                    rowState === 'sent'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : rowState === 'opened'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : 'bg-[var(--chip)] text-[var(--muted)]'
                                  }`}
                                >
                                  {rowState === 'sent' ? (
                                    <CheckCircle2 size={12} aria-hidden="true" />
                                  ) : rowState === 'opened' ? (
                                    <Clock size={12} aria-hidden="true" />
                                  ) : (
                                    <MessageCircle size={12} aria-hidden="true" />
                                  )}
                                  <span>
                                    {rowState === 'sent'
                                      ? L('Sent', 'Envoyé', 'تم الإرسال')
                                      : rowState === 'opened'
                                      ? L('Opened', 'Ouvert', 'تم الفتح')
                                      : L('To send', 'À envoyer', 'بانتظار الإرسال')}
                                  </span>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!waUrl || !interpBody.trim()}
                                  onClick={() => {
                                    if (!waUrl) return;
                                    const win = window.open(waUrl, '_blank', 'noopener,noreferrer');
                                    if (!win) {
                                      setWaChecklistFallbackUrl({ clientId: client.id, url: waUrl });
                                    } else {
                                      setWaChecklistFallbackUrl(null);
                                    }
                                    setWaChecklistStatus((prev) => ({ ...prev, [client.id]: 'opened' }));
                                    const { party } = ensurePartyForEntity({
                                      businessId: client.businessId || businessId,
                                      branchId: client.branchId || branchId,
                                      sourceVertical,
                                      entityType,
                                      entityId: client.id,
                                      partyKind: client.nif || client.rc ? 'company' : 'person',
                                      displayName: client.fullName,
                                      phone: client.phone,
                                      email: client.email,
                                      preferredLanguage: campaignLanguage,
                                    });
                                    logCrmCommunicationEvent({
                                      partyId: party.id,
                                      channel: 'whatsapp',
                                      status: 'opened',
                                      recipientAddress: pNorm.waDigits || client.phone || '',
                                      body: interpBody,
                                      templateId: campaignTemplateId || undefined,
                                      providerName: 'click_to_whatsapp',
                                    });
                                    void trackFunnelEventClient('first_whatsapp_opened', {
                                      mode: 'bulk_checklist_client_workspace',
                                      partyId: party.id,
                                    });
                                  }}
                                  className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                                >
                                  <MessageCircle size={15} aria-hidden="true" />
                                  <span>{L('Open in WhatsApp', 'Ouvrir WhatsApp', 'فتح واتساب')}</span>
                                  <ExternalLink size={13} aria-hidden="true" />
                                </button>

                                {rowState === 'opened' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setWaChecklistStatus((prev) => ({ ...prev, [client.id]: 'sent' }));
                                        const { party } = ensurePartyForEntity({
                                          businessId: client.businessId || businessId,
                                          branchId: client.branchId || branchId,
                                          sourceVertical,
                                          entityType,
                                          entityId: client.id,
                                          partyKind: client.nif || client.rc ? 'company' : 'person',
                                          displayName: client.fullName,
                                          phone: client.phone,
                                          email: client.email,
                                          preferredLanguage: campaignLanguage,
                                        });
                                        logCrmCommunicationEvent({
                                          partyId: party.id,
                                          channel: 'whatsapp',
                                          status: 'sent',
                                          recipientAddress: pNorm.waDigits || client.phone || '',
                                          body: interpBody,
                                          templateId: campaignTemplateId || undefined,
                                          providerName: 'click_to_whatsapp',
                                        });
                                        void trackFunnelEventClient('first_whatsapp_marked_sent', {
                                          mode: 'bulk_checklist_client_workspace',
                                          partyId: party.id,
                                        });
                                      }}
                                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ok-bg)] text-[var(--ok-fg)] font-semibold cursor-pointer"
                                    >
                                      {L('Yes, sent', 'Oui, envoyé', 'نعم، تم الإرسال')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setWaChecklistStatus((prev) => ({ ...prev, [client.id]: 'to_send' }))
                                      }
                                      className="min-h-[44px] px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] font-semibold cursor-pointer"
                                    >
                                      {L('Not yet', 'Pas encore', 'ليس بعد')}
                                    </button>
                                  </>
                                )}
                              </div>

                              {waChecklistFallbackUrl?.clientId === client.id && (
                                <a
                                  href={waChecklistFallbackUrl.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 underline font-semibold"
                                >
                                  <ExternalLink size={13} aria-hidden="true" />
                                  <span>{L('Pop-up blocked? Open link', 'Lien direct WhatsApp', 'رابط واتساب المباشر')}</span>
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-3 bg-[var(--panel)] t-cap flex flex-wrap items-center justify-between gap-2"
              >
                <span className="text-[var(--ink)]">
                  {L('Eligible contacts', 'Contacts joignables', 'جهات الاتصال المتوفرة')}:{' '}
                  <strong className="tabular-nums">
                    {bulkSelectedClients.filter((c) => Boolean(c.email?.trim())).length} /{' '}
                    {bulkSelectedClients.length}
                  </strong>
                </span>
                <span className="text-[var(--muted)]">
                  {L('Sent via your Brevo connection', 'Envoyé via votre connexion Brevo', 'إرسال عبر اتصال Brevo الخاص بك')}
                </span>
              </div>
            )}
          </form>

          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            {campaignChannel === 'whatsapp' ? (
              <Button type="button" tone="soft" size={40} onClick={() => setBulkCampaignOpen(false)}>
                {L('Done', 'Terminer', 'تم')}
              </Button>
            ) : (
              <>
                <Button type="button" tone="soft" size={40} onClick={() => setBulkCampaignOpen(false)}>
                  {L('Cancel', 'Annuler', 'إلغاء')}
                </Button>
                <Button type="submit" form="vertical-bulk-campaign-form" tone="accent" size={40} disabled={isCampaignSending || !campaignBody.trim()}>
                  <Send size={16} strokeWidth={2} aria-hidden="true" className="me-1.5" />
                  {isCampaignSending
                    ? L('Sending...', 'Envoi...', 'جاري الإرسال...')
                    : L('Send Campaign', 'Envoyer la campagne', 'إرسال الحملة')}
                </Button>
              </>
            )}
          </div>
        </div>
      </KineticModalShell>

      {/* Printable A4 8-up CR80 Smart Badge Sheet Modal (batch ClientSmartPassModal with PNG/SVG/Print/Share) */}
      {capabilities.supportsClientCardStudio && badgeSheetOpen && badgeSheetClients.length > 0 && (
        <ClientSmartPassModal
          isOpen={badgeSheetOpen}
          onClose={() => setBadgeSheetOpen(false)}
          locale={locale}
          subject={{
            id: badgeSheetClients[0].id,
            vertical: sourceVertical,
            businessId: badgeSheetClients[0].businessId || businessId,
            branchName: currentBranch?.name || currentBusiness?.name || 'ATRIUM',
            fullName: badgeSheetClients[0].fullName,
            roleLabel: roleLabelByValue.get(badgeSheetClients[0].clientRole) || badgeSheetClients[0].clientRole,
            subtitle: badgeSheetClients[0].nif ? `NIF: ${badgeSheetClients[0].nif}` : badgeSheetClients[0].wilayaCode ? `Wilaya ${badgeSheetClients[0].wilayaCode}` : undefined,
            phone: badgeSheetClients[0].phone,
            codeNumber: badgeSheetClients[0].barcodeValue,
            qrToken: badgeSheetClients[0].cardToken,
            barcodeValue: badgeSheetClients[0].barcodeValue,
            nfcUid: badgeSheetClients[0].nfcUid,
            statusLabel: LIFECYCLE_LABELS[badgeSheetClients[0].lifecycleStage || 'customer'][locale],
          }}
          subjects={badgeSheetClients.map((client) => ({
            id: client.id,
            vertical: sourceVertical,
            businessId: client.businessId || businessId,
            branchName: currentBranch?.name || currentBusiness?.name || 'ATRIUM',
            fullName: client.fullName,
            roleLabel: roleLabelByValue.get(client.clientRole) || client.clientRole,
            subtitle: client.nif ? `NIF: ${client.nif}` : client.wilayaCode ? `Wilaya ${client.wilayaCode}` : undefined,
            phone: client.phone,
            codeNumber: client.barcodeValue || generateAlgerianEan13(client.id.replace(/\D/g, '').slice(-9) || client.id),
            qrToken: client.cardToken || buildClientQrPassPayload({ vertical: sourceVertical, clientId: client.id, businessId: client.businessId || businessId }),
            barcodeValue: client.barcodeValue || generateAlgerianEan13(client.id.replace(/\D/g, '').slice(-9) || client.id),
            nfcUid: client.nfcUid,
            statusLabel: LIFECYCLE_LABELS[client.lifecycleStage || 'customer'][locale],
          }))}
          showToast={(msg) => showToast({ type: 'info', title: 'Smart Pass', message: msg })}
        />
      )}
    </div>
  );
};
