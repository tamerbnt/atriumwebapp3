import type { AppState } from '../../services/store';
import {
  selectCurrentAppointmentsFromState,
  selectCurrentBusinessFromState,
  selectCurrentCommercialDocsFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduCoursesFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentFormulesFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentFreelanceProposalsFromState,
  selectCurrentMembersFromState,
  selectCurrentPmMissionsFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmProjectsFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentPosCreditEntriesFromState,
  selectCurrentPosFloorTablesFromState,
  selectCurrentPosKitchenOrdersFromState,
  selectCurrentPosOpticalPrescriptionsFromState,
  selectCurrentProductsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalRentersFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentSalesFromState,
  selectCurrentScheduleFromState,
  selectCurrentServicesFromState,
  selectCurrentStaffFromState,
  selectCurrentUnifiedDocumentsFromState,
  selectTerminologyFromState,
} from '../../services/store';
import type {
  AgriCropCycle,
  AgriDairyCow,
  AgriParcel,
  AgriWeighbridgeTicket,
  AtriumTask,
  BusinessCategory,
  ChifaClaimRecord,
  ContractorDgp,
  ContractorProject,
  EscrowAccount,
  LegalMatter,
  LogisticsManifest,
  LogisticsShipment,
  ManufacturingBom,
  ManufacturingOrder,
  MedicalConsultation,
  MedicalPatient,
  MedicalPrescription,
  NotaryDeed,
  QualityInspectionRecord,
  RawMaterialStockItem,
  RealEstateLease,
  RealEstateMandate,
  RealEstateProperty,
  RentalQuittanceRecord,
  SupportedLanguage,
} from '../../types/index';
import type {
  RepairOrder,
  SparePart,
  VehicleAsset,
} from '../../components/screens/garage/garageData';
import { canAccessRoute, type RolePermissionState } from '../routePermissions';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../staffRules';
import { getLocalStorageItem, setLocalStorageItem } from '../../config/localStorageRegistry';
import { readUnifiedOrLegacyArray } from '../../lib/unifiedCategoryStore';
import { registerSearchCacheReset } from './searchCacheRegistry';
import { expandSearchTokens } from './searchDictionaries';
import {
  boundedDamerauLevenshtein,
  findHighlightRanges,
  getFuzzyThreshold,
  normalizeCompactCode,
  normalizeSearchText,
  sanitizeLegacyMetadataText,
  tokenizeSearchText,
} from './searchNormalizer';
import {
  buildCategoryQuickActionDocuments,
  buildCategoryScreenDocuments,
  isReadOnlySearchRole,
} from './categoryScreenCatalog';
import type {
  GroupedSearchResults,
  IndexedSearchDocument,
  RecentSearchEntry,
  SearchDocument,
  SearchMatch,
} from './searchTypes';

const SYNC_THRESHOLD = 1500;
const CHUNK_SIZE = 500;
const MAX_RECENTS_PER_BUSINESS = 6;
const RECENT_STORAGE_KEY = 'atrium_search_recents_v1';

interface CacheStamp {
  businessId: string;
  branchId: string;
  category: BusinessCategory;
  roleKey: string;
  language: SupportedLanguage;
  theme: 'light' | 'dark';
  isFocusMode: boolean;
  motionTier: 'full' | 'lite' | 'off';
  storageRev: number;
  refSignature: string;
}

interface ActiveIndexState {
  stamp: CacheStamp;
  buildGeneration: number;
  sourceDocs: SearchDocument[];
  indexedDocs: IndexedSearchDocument[];
  exactIdMap: Map<string, number[]>;
  tokenDocs: Map<string, Set<number>>;
  prefix2Docs: Map<string, Set<number>>;
  prefix3Docs: Map<string, Set<number>>;
  vocabByFirstChar: Map<string, string[]>;
  vocabSet: Set<string>;
  isComplete: boolean;
  scheduledHandle: number | null;
  scheduledKind: 'raf' | 'timeout' | null;
}

let activeIndex: ActiveIndexState | null = null;
let globalGeneration = 0;
let storageRevision = 0;
const indexProgressListeners = new Set<() => void>();
const memoryRecentsByBusiness = new Map<string, RecentSearchEntry[]>();

export function bumpSearchStorageRevision(): void {
  storageRevision++;
}

export function subscribeSearchIndexProgress(listener: () => void): () => void {
  indexProgressListeners.add(listener);
  return () => {
    indexProgressListeners.delete(listener);
  };
}

function notifyIndexProgress(): void {
  for (const fn of Array.from(indexProgressListeners)) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

function cancelScheduledBuild(state: ActiveIndexState | null): void {
  if (!state || state.scheduledHandle === null) return;
  try {
    if (state.scheduledKind === 'raf' && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(state.scheduledHandle);
    } else {
      clearTimeout(state.scheduledHandle);
    }
  } catch {
    // ignore
  }
  state.scheduledHandle = null;
  state.scheduledKind = null;
}

/**
 * Immediately wipes the single-tenant in-memory search index and in-memory recents.
 * Wired to logoutAction, session lock, and business/branch context transitions.
 */
export function clearEnterpriseSearchCache(): void {
  globalGeneration++;
  cancelScheduledBuild(activeIndex);
  activeIndex = null;
  memoryRecentsByBusiness.clear();
}

registerSearchCacheReset(clearEnterpriseSearchCache);

export function getSearchCacheDebugInfo(): {
  hasActiveIndex: boolean;
  generation: number;
  docCount: number;
} {
  return {
    hasActiveIndex: activeIndex !== null,
    generation: globalGeneration,
    docCount: activeIndex?.sourceDocs.length ?? 0,
  };
}

const LEGACY_CACHE_TO_SLICE_KEY: Record<string, string> = {
  atrium_medical_patients_v2: 'patients',
  atrium_medical_consultations_v2: 'consultations',
  atrium_medical_prescriptions_v2: 'medical_prescriptions',
  atrium_medical_chifa_v2: 'medical_chifa',
  atrium_garage_vehicles_v2: 'vehicles',
  atrium_garage_orders_v2: 'orders',
  atrium_garage_parts_v2: 'garage_parts',
  atrium_realestate_props_v2: 'properties',
  atrium_realestate_mandates_v2: 'mandates',
  atrium_realestate_leases_v2: 'leases',
  atrium_realestate_quittances_v2: 'quittances',
  atrium_mfg_orders: 'orders',
  atrium_mfg_boms: 'boms',
  atrium_mfg_raw_materials_v2: 'mfg_materials',
  atrium_mfg_qc_records: 'mfg_qc_records',
  atrium_legal_matters: 'legal_matters',
  atrium_legal_notary_deeds: 'legal_notary_deeds',
  atrium_legal_escrow_accounts: 'legal_escrow_accounts',
  atrium_logistics_shipments_v2: 'logistics_shipments',
  atrium_logistics_manifests_v2: 'logistics_manifests',
  atrium_contractor_projects: 'btp_projects',
  atrium_contractor_dgps: 'btp_dgps',
  atrium_agri_parcels_v2: 'agri_parcels',
  atrium_agri_cycles_v2: 'agri_crop_cycles',
  atrium_agri_weighbridge_v2: 'agri_weighbridge',
  atrium_agri_dairy_cows_v2: 'agri_dairy_cows',
};

function safeReadLocalArray<T extends object>(key: string, activeBranchId: string): T[] {
  const filterRows = (rows: T[]): T[] =>
    rows.filter((row) => {
      const r = row as { deletedAt?: string | null; branchId?: string; facilityId?: string };
      if (r.deletedAt) return false;
      const b = r.branchId || r.facilityId;
      return !b || !activeBranchId || b === activeBranchId;
    });

  try {
    const sliceKey = LEGACY_CACHE_TO_SLICE_KEY[key];
    if (sliceKey && activeBranchId) {
      const unified = readUnifiedOrLegacyArray<T>(activeBranchId, sliceKey, key);
      if (unified.length > 0) return filterRows(unified);
    }
    const raw =
      getLocalStorageItem(key) ??
      (typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(key)
        : null);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return filterRows(parsed as T[]);
  } catch {
    return [];
  }
}

function safeReadTasksCache(businessId: string, branchId: string, category: BusinessCategory): AtriumTask[] {
  try {
    const raw =
      getLocalStorageItem('atrium_tasks_cache_v1') ??
      (typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem('atrium_tasks_cache_v1')
        : null);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { tasks?: AtriumTask[] };
    if (!Array.isArray(parsed?.tasks)) return [];
    return parsed.tasks.filter((task) => {
      if (!task || task.deletedAt || task.archivedAt) return false;
      if (task.businessId && task.businessId !== businessId) return false;
      if (task.context && normalizeBusinessCategory(task.context) !== category) return false;
      if (task.branchId && branchId && task.branchId !== branchId) return false;
      return true;
    });
  } catch {
    return [];
  }
}

export function buildPermissionStateFromAppState(state: AppState): RolePermissionState {
  const businessId = state.currentBusinessId || '';
  return {
    currentUser: state.currentUser,
    accountId: state.account?.id,
    businessId,
    branchId: state.currentBranchId,
    activePmRole: state.activePmRole || 'direction',
    activeGarageRole: state.activeGarageRole || 'gerant',
    activeRealEstateRole: state.activeRealEstateRole || 'direction',
    activeManufacturingRole: state.activeManufacturingRole || 'gerant',
    activeLegalRole: state.activeLegalRole || 'avocat_associe',
    activeLogisticsRole: state.activeLogisticsRole || 'gerant',
    activeContractorRole: state.activeContractorRole || 'gerant',
    activeAgriRole: state.activeAgriRole || 'gerant',
    activeMembershipRole: state.activeMembershipRole || 'owner',
    activeAppointmentRole: state.activeAppointmentRole || 'owner',
    activePosRole: state.activePosRole || 'owner',
    activeEducationRole: state.activeEducationRole || 'owner',
    activeScreen: state.activeScreen,
    activeTradingRole: state.activeTradingRole || 'owner',
    activeMedicalRole: state.activeMedicalRole || 'medecin_chef',
    activeRentalRole: state.activeRentalRole || 'owner',
    activeFreelanceRole: state.activeFreelanceRole || 'owner',
    businessConfig: businessId ? state.businessConfigs?.[businessId] : undefined,
  };
}

function parseTimestampMs(raw?: string | number | null): number | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : undefined;
}

function computeStamp(state: AppState, permState: RolePermissionState): CacheStamp {
  const business = selectCurrentBusinessFromState(state);
  const category = normalizeBusinessCategory(business?.category || 'membership_session') as BusinessCategory;
  const effectiveRole = getEffectiveUserRole(category, permState);
  const businessId = state.currentBusinessId || business?.id || 'default';
  const branchId = state.currentBranchId || '';

  // Fast length+head+tail signature over array slices to detect mutations cheaply without hashing contents
  const sliceSig = (arr: unknown[] | undefined) => {
    if (!arr || arr.length === 0) return '0';
    const first = (arr[0] as { id?: string; version?: number; updatedAt?: string }) || {};
    const last = (arr[arr.length - 1] as { id?: string; version?: number; updatedAt?: string }) || {};
    return `${arr.length}:${first.id || ''}:${first.version || 0}:${last.id || ''}:${last.version || 0}`;
  };

  const refSignature = [
    sliceSig(state.members),
    sliceSig(state.products),
    sliceSig(state.sales),
    sliceSig(state.commercialDocs),
    sliceSig(state.unifiedDocuments),
    sliceSig(state.crmParties),
    sliceSig(state.staff),
    sliceSig(state.appointments),
    sliceSig(state.servicesCatalog),
    sliceSig(state.schedule),
    sliceSig(state.rentableUnits),
    sliceSig(state.rentalBookings),
    sliceSig(state.rentalRenters),
    sliceSig(state.eduCourses),
    sliceSig(state.eduCohorts),
    sliceSig(state.eduStudents),
    sliceSig(state.freelanceClients),
    sliceSig(state.freelanceProjects),
    sliceSig(state.freelanceInvoices),
    sliceSig(state.freelanceProposals),
    sliceSig(state.pmProjects),
    sliceSig(state.pmPrintOrders),
    sliceSig(state.pmTalents),
    sliceSig(state.pmMissions),
    sliceSig(state.posFloorTables),
    sliceSig(state.posKitchenOrders),
    sliceSig(state.posCustomerCreditEntries),
    sliceSig(state.posOpticalPrescriptions),
    sliceSig(state.categoryFormules),
    JSON.stringify(permState.businessConfig?.enabledModules || []),
    JSON.stringify(permState.businessConfig?.disabledModules || []),
    JSON.stringify(permState.businessConfig?.categorySettings?.__screenAccessByRole || {}),
    String(Boolean(permState.businessConfig?.categorySettings?.__otherRoleConfigured)),
  ].join('|');

  return {
    businessId,
    branchId,
    category,
    roleKey: effectiveRole,
    language: state.language || 'fr',
    theme: state.theme || 'light',
    isFocusMode: Boolean(state.isFocusMode),
    motionTier: state.motionTier || 'full',
    storageRev: storageRevision,
    refSignature,
  };
}

function stampsEqual(a: CacheStamp, b: CacheStamp): boolean {
  return (
    a.businessId === b.businessId &&
    a.branchId === b.branchId &&
    a.category === b.category &&
    a.roleKey === b.roleKey &&
    a.language === b.language &&
    a.theme === b.theme &&
    a.isFocusMode === b.isFocusMode &&
    a.motionTier === b.motionTier &&
    a.storageRev === b.storageRev &&
    a.refSignature === b.refSignature
  );
}

/**
 * Extract strict category-isolated, RBAC-filtered, sanitized SearchDocuments from store & Group B caches.
 */
export function buildAllSearchDocuments(state: AppState): SearchDocument[] {
  const business = selectCurrentBusinessFromState(state);
  const category = normalizeBusinessCategory(business?.category || 'membership_session') as BusinessCategory;
  const language: SupportedLanguage = state.language || 'fr';
  const branchId = state.currentBranchId || '';
  const businessId = state.currentBusinessId || business?.id || '';
  const terminology = selectTerminologyFromState(state);
  const permState = buildPermissionStateFromAppState(state);
  const readOnly = isReadOnlySearchRole(category, permState);

  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'en' ? en : fr;

  const docs: SearchDocument[] = [];
  const seenDocIds = new Set<string>();
  const addDoc = (doc: SearchDocument) => {
    if (!doc.title || seenDocIds.has(doc.id)) return;
    seenDocIds.add(doc.id);
    docs.push(doc);
  };

  // 1. Contextual Quick Actions & Category Screens
  const quickActions = buildCategoryQuickActionDocuments({
    category,
    permState,
    language,
    theme: state.theme || 'light',
    isFocusMode: Boolean(state.isFocusMode),
    motionTier: state.motionTier || 'full',
    terminology,
  });
  quickActions.forEach(addDoc);

  const screens = buildCategoryScreenDocuments({
    category,
    permState,
    language,
    businessName: business?.name,
    terminology,
  });
  screens.forEach(addDoc);

  // 2. Universal operational tasks (Atrium Tasks module)
  if (canAccessRoute(category, permState, 'tasks')) {
    const tasks = safeReadTasksCache(businessId, branchId, category);
    for (const task of tasks) {
      const isDone = task.status === 'done' || task.status === 'cancelled';
      const cleanDesc = sanitizeLegacyMetadataText(task.description);
      addDoc({
        id: `task:${task.id}`,
        group: 'data',
        kind: 'task',
        category,
        title: task.title,
        subtitle: [
          task.linkLabel || L('Task', 'Tâche', 'مهمة'),
          cleanDesc,
          task.dueAt ? task.dueAt.slice(0, 10) : '',
        ]
          .filter(Boolean)
          .join(' · '),
        metaBadge: isDone
          ? L('Done', 'Terminée', 'مكتملة')
          : task.priority === 'urgent'
          ? L('Urgent', 'Urgente', 'عاجلة')
          : L('Task', 'Tâche', 'مهمة'),
        tone: task.priority === 'urgent' || task.priority === 'high' ? 'amber' : 'emerald',
        icon: 'tasks',
        priorityWeight: isDone ? 0.65 : task.priority === 'urgent' ? 1.05 : 0.92,
        updatedAtMs: parseTimestampMs(task.updatedAt || task.dueAt || task.createdAt),
        identifiers: [task.id, task.linkId || '', task.taskTypeKey || ''].filter(Boolean),
        keywords: [task.status, task.priority, task.linkLabel || '', 'task', 'tache', 'مهمة'],
        primaryAction: {
          type: 'navigate',
          screen: 'tasks',
          entityId: task.id,
          focusMode: 'entity',
          tokenType: 'task',
        },
        trailingAction: readOnly
          ? {
              verb: 'inspect',
              labelEn: 'Open task',
              labelFr: 'Ouvrir la tâche',
              labelAr: 'فتح المهمة',
              action: {
                type: 'navigate',
                screen: 'tasks',
                entityId: task.id,
                focusMode: 'entity',
              },
            }
          : isDone
          ? {
              verb: 'edit',
              labelEn: 'Inspect task',
              labelFr: 'Voir la tâche',
              labelAr: 'عرض المهمة',
              action: {
                type: 'open_quick_task',
                editTaskId: task.id,
              },
            }
          : {
              verb: 'complete_task',
              labelEn: 'Mark completed',
              labelFr: 'Marquer terminée',
              labelAr: 'تحديد كمكتملة',
              action: {
                type: 'toggle_task_done',
                taskId: task.id,
                businessId: task.businessId || businessId,
              },
            },
      });
    }
  }

  // 3. Universal Staff directory (strictly NO pinCode or secret fields)
  if (canAccessRoute(category, permState, 'staff')) {
    const staffList = selectCurrentStaffFromState(state);
    for (const s of staffList) {
      if (s.deletedAt) continue;
      addDoc({
        id: `staff:${s.id}`,
        group: 'data',
        kind: 'staff',
        category,
        title: s.fullName,
        subtitle: [s.role, s.phoneNumber, s.matricule || s.assignedBayId || s.assignedWorkstationId]
          .filter(Boolean)
          .join(' · '),
        metaBadge: L('Staff', 'Équipe', 'موظف'),
        tone: 'emerald',
        icon: 'staff',
        priorityWeight: 0.86,
        updatedAtMs: parseTimestampMs(s.hireDate),
        identifiers: [s.id, s.phoneNumber, s.email, s.matricule || '', s.cardId || '', s.badgeToken || ''].filter(
          Boolean
        ),
        keywords: [
          s.role,
          s.medicalSpecialty || '',
          s.technicalSpecialty || '',
          'staff',
          'employe',
          'موظف',
        ],
        primaryAction: {
          type: 'navigate',
          screen: 'staff',
          entityId: s.id,
          focusMode: 'entity',
          tokenType: 'staff',
        },
        trailingAction: readOnly
          ? {
              verb: 'inspect',
              labelEn: 'Inspect staff',
              labelFr: 'Consulter fiche',
              labelAr: 'عرض البطاقة',
              action: {
                type: 'navigate',
                screen: 'staff',
                entityId: s.id,
                focusMode: 'entity',
                tokenType: 'staff',
              },
            }
          : {
              verb: 'new_task',
              labelEn: 'Assign follow-up task',
              labelFr: 'Créer tâche',
              labelAr: 'إنشاء مهمة',
              action: {
                type: 'open_quick_task',
                presetTitle: `${L('Follow up with', 'Suivi avec', 'متابعة مع')} ${s.fullName}`,
              },
            },
      });
    }
  }

  // Helper to index store Members (used as Members/Clients/Customers in standard verticals)
  const indexStoreMembers = (targetScreen: string, kind: 'member' | 'client', badge: string) => {
    if (!canAccessRoute(category, permState, targetScreen)) return;
    const members = selectCurrentMembersFromState(state);
    for (const m of members) {
      const cleanNotes = sanitizeLegacyMetadataText(m.notes);
      const isNegativeBalance = (m.balance ?? 0) < 0;
      addDoc({
        id: `${kind}:${m.id}`,
        group: 'data',
        kind,
        category,
        title: m.fullName,
        subtitle: [m.status, m.phoneNumber, m.membershipPlanName, cleanNotes]
          .filter(Boolean)
          .join(' · '),
        metaBadge: badge,
        tone: isNegativeBalance || m.status === 'Expired' ? 'amber' : 'emerald',
        icon: 'user',
        priorityWeight: m.status === 'Active' ? 0.96 : 0.82,
        updatedAtMs: parseTimestampMs(m.updatedAt || m.createdAt),
        identifiers: [
          m.id,
          m.phoneNumber,
          m.email,
          m.cardId || '',
          m.cardNumber || '',
          m.nfcUid || '',
        ].filter(Boolean),
        keywords: [m.status, m.clientType || '', m.membershipPlanName || '', badge],
        primaryAction: {
          type: 'navigate',
          screen: targetScreen,
          entityId: m.id,
          focusMode: category === 'membership_session' ? 'member' : 'client',
          tokenType: 'client',
        },
        trailingAction:
          category === 'membership_session' && !readOnly
            ? {
                verb: 'edit',
                labelEn: 'Edit member',
                labelFr: 'Modifier fiche',
                labelAr: 'تعديل البطاقة',
                action: { type: 'open_member_modal', memberId: m.id },
              }
            : readOnly
            ? {
                verb: 'inspect',
                labelEn: 'Inspect profile',
                labelFr: 'Voir fiche',
                labelAr: 'عرض الملف',
                action: {
                  type: 'navigate',
                  screen: targetScreen,
                  entityId: m.id,
                  focusMode: 'client',
                },
              }
            : {
                verb: 'new_task',
                labelEn: 'Follow-up task',
                labelFr: 'Créer relance',
                labelAr: 'مهمة متابعة',
                action: {
                  type: 'open_quick_task',
                  linkType: 'member',
                  linkId: m.id,
                  linkLabel: m.fullName,
                  presetTitle: `${L('Follow up:', 'Relance :', 'متابعة :')} ${m.fullName}`,
                },
              },
      });
    }
  };

  // Helper to index Store Products
  const indexStoreProducts = (targetScreen: string, allowQuickSell: boolean) => {
    if (!canAccessRoute(category, permState, targetScreen)) return;
    const products = selectCurrentProductsFromState(state);
    for (const p of products) {
      const lowStock = p.stockQuantity <= (p.reorderLevel ?? 0);
      const cleanDesc = sanitizeLegacyMetadataText(p.description);
      addDoc({
        id: `product:${p.id}`,
        group: 'data',
        kind: 'product',
        category,
        title: p.name,
        subtitle: [
          `${p.price?.amount ?? 0} ${p.price?.currency || 'DZD'}`,
          `${L('Stock', 'Stock', 'المخزون')}: ${p.stockQuantity}`,
          p.sku || p.barcode || cleanDesc,
        ]
          .filter(Boolean)
          .join(' · '),
        metaBadge: lowStock
          ? L('Low Stock', 'Stock bas', 'نقص مخزون')
          : L('Product', 'Article', 'منتج'),
        tone: lowStock ? 'amber' : 'emerald',
        icon: 'package',
        priorityWeight: lowStock ? 0.96 : 0.88,
        identifiers: [p.id, p.sku, p.barcode || '', p.pluCode || ''].filter(Boolean),
        keywords: [p.category, p.supplier || '', lowStock ? 'low stock rupture نقص' : ''],
        primaryAction: {
          type: 'navigate',
          screen: targetScreen,
          entityId: p.id,
          focusMode: 'entity',
          tokenType: 'product',
        },
        trailingAction:
          allowQuickSell && !readOnly && canAccessRoute(category, permState, 'shop')
            ? {
                verb: 'sell',
                labelEn: 'Add to POS Ticket',
                labelFr: 'Ajouter au ticket',
                labelAr: 'إضافة إلى السلة',
                action: {
                  type: 'pos_quick_add',
                  productId: p.id,
                  productName: p.name,
                },
              }
            : {
                verb: 'inspect',
                labelEn: 'Inspect product',
                labelFr: 'Voir produit',
                labelAr: 'عرض المنتج',
                action: {
                  type: 'navigate',
                  screen: targetScreen,
                  entityId: p.id,
                  focusMode: 'entity',
                  tokenType: 'product',
                },
              },
      });
    }
  };

  // Helper to index CRM Parties (used across B2B / Group B verticals)
  const indexCrmParties = (targetScreen: string) => {
    if (!canAccessRoute(category, permState, targetScreen)) return;
    const parties = selectCurrentCrmPartiesFromState(state);
    for (const c of parties) {
      const debt = (c.walletBalanceCentimes ?? 0) < 0;
      addDoc({
        id: `crm:${c.id}`,
        group: 'data',
        kind: 'client',
        category,
        title: c.displayName,
        subtitle: [
          c.partyKind,
          c.phoneLocal || c.phoneRaw || c.phoneE164 || c.email,
          c.nif || c.rc || c.address,
        ]
          .filter(Boolean)
          .join(' · '),
        metaBadge: L('Partner', 'Tiers', 'شريك'),
        tone: debt ? 'amber' : 'emerald',
        icon: 'building',
        priorityWeight: 0.91,
        updatedAtMs: parseTimestampMs(c.updatedAt || c.createdAt),
        identifiers: [
          c.id,
          c.phoneLocal || c.phoneRaw || c.phoneE164 || '',
          c.email || '',
          c.nif || '',
          c.rc || '',
          c.nis || '',
        ].filter(Boolean),
        keywords: [c.partyKind, c.address || '', c.wilayaCode || '', 'client', 'fournisseur', 'عميل'],
        primaryAction: {
          type: 'navigate',
          screen: targetScreen,
          entityId: c.id,
          focusMode: 'client',
          tokenType: 'client',
        },
        trailingAction: readOnly
          ? {
              verb: 'inspect',
              labelEn: 'Inspect partner',
              labelFr: 'Voir fiche',
              labelAr: 'عرض الشريك',
              action: {
                type: 'navigate',
                screen: targetScreen,
                entityId: c.id,
                focusMode: 'client',
              },
            }
          : {
              verb: 'new_task',
              labelEn: 'Follow-up task',
              labelFr: 'Créer relance',
              labelAr: 'مهمة متابعة',
              action: {
                type: 'open_quick_task',
                linkType: 'member',
                linkId: c.id,
                linkLabel: c.displayName,
                presetTitle: `${L('Follow up:', 'Relance :', 'متابعة :')} ${c.displayName}`,
              },
            },
      });
    }
  };

  // Helper to index Commercial & Unified Docs
  const indexCommercialAndUnifiedDocs = (salesScreen: string, financeScreen: string) => {
    const canSales = canAccessRoute(category, permState, salesScreen);
    const canFin = canAccessRoute(category, permState, financeScreen);

    if (canSales || canFin) {
      const commercialDocs = selectCurrentCommercialDocsFromState(state);
      for (const doc of commercialDocs) {
        const isPending = doc.status !== 'Paid' && doc.status !== 'Delivered' && doc.status !== 'Canceled';
        addDoc({
          id: `cdoc:${doc.id}`,
          group: 'data',
          kind: 'commercial_doc',
          category,
          title: `${doc.docNumber} · ${doc.clientName}`,
          subtitle: `${doc.type.toUpperCase()} · ${doc.totalTtc.toLocaleString()} ${doc.currency || 'DZD'} · ${doc.status}`,
          metaBadge: doc.type.toUpperCase(),
          tone: isPending ? 'amber' : 'emerald',
          icon: 'file_text',
          priorityWeight: isPending ? 0.94 : 0.82,
          updatedAtMs: parseTimestampMs(doc.updatedAt || doc.date || doc.createdAt),
          identifiers: [doc.id, doc.docNumber, doc.clientNif || '', doc.clientRc || '', doc.linkedDocNumber || ''].filter(
            Boolean
          ),
          keywords: [doc.type, doc.status, doc.clientName, 'facture', 'devis', 'bl', 'فاتورة'],
          primaryAction: {
            type: 'navigate',
            screen: canSales ? salesScreen : financeScreen,
            entityId: doc.id,
            focusMode: 'entity',
            tokenType: 'inv',
          },
          trailingAction: {
            verb: 'print',
            labelEn: 'Open document',
            labelFr: 'Ouvrir document',
            labelAr: 'فتح الوثيقة',
            action: {
              type: 'print_doc',
              screen: canSales ? salesScreen : financeScreen,
              entityId: doc.id,
            },
          },
        });
      }

      const unifiedDocs = selectCurrentUnifiedDocumentsFromState(state);
      for (const u of unifiedDocs) {
        const displayNum = u.docNumber || u.draftNumber;
        const unpaid = u.balanceDueCentimes > 0 && u.status !== 'Voided' && u.status !== 'Canceled';
        addDoc({
          id: `udoc:${u.id}`,
          group: 'data',
          kind: 'unified_doc',
          category,
          title: `${displayNum} · ${u.partyName}`,
          subtitle: `${u.docType.toUpperCase()} · ${Math.round(u.netToPayCentimes / 100).toLocaleString()} ${u.currency} · ${u.status}`,
          metaBadge: unpaid ? L('Due', 'À payer', 'مستحق') : u.docType.toUpperCase(),
          tone: unpaid ? 'amber' : 'emerald',
          icon: 'file_text',
          priorityWeight: unpaid ? 0.94 : 0.80,
          updatedAtMs: parseTimestampMs(u.updatedAt || u.docDate || u.createdAt),
          identifiers: [u.id, displayNum, u.partyNif || '', u.partyPhone || ''].filter(Boolean),
          keywords: [u.docType, u.status, u.partyName, unpaid ? 'unpaid creance دين' : ''],
          primaryAction: {
            type: 'navigate',
            screen: canFin ? financeScreen : salesScreen,
            entityId: u.id,
            focusMode: 'entity',
            tokenType: 'inv',
          },
          trailingAction: {
            verb: 'print',
            labelEn: 'Open invoice',
            labelFr: 'Ouvrir pièce',
            labelAr: 'فتح الفاتورة',
            action: {
              type: 'print_doc',
              screen: canFin ? financeScreen : salesScreen,
              entityId: u.id,
            },
          },
        });
      }
    }
  };

  // Helper to index Sales
  const indexSales = (ordersScreen: string) => {
    if (!canAccessRoute(category, permState, ordersScreen)) return;
    const sales = selectCurrentSalesFromState(state);
    for (const s of sales) {
      const itemSummary = s.items.map((i) => i.productName).slice(0, 3).join(', ');
      addDoc({
        id: `sale:${s.id}`,
        group: 'data',
        kind: 'sale',
        category,
        title: `${s.memberName || L('Walk-in Sale', 'Vente comptoir', 'بيع فوري')} · ${s.totalAmount.toLocaleString()} DA`,
        subtitle: [s.paymentMethod, s.tableLabel, itemSummary, s.createdAt?.slice(0, 10)]
          .filter(Boolean)
          .join(' · '),
        metaBadge: s.status || L('Sale', 'Vente', 'مبيع'),
        tone: s.paymentMethod === 'Credit' || s.status === 'Refunded' ? 'amber' : 'emerald',
        icon: 'credit_card',
        priorityWeight: 0.78,
        updatedAtMs: parseTimestampMs(s.createdAt),
        identifiers: [s.id, s.customerPhone || '', s.tableLabel || ''].filter(Boolean),
        keywords: [s.paymentMethod, s.orderChannel || '', itemSummary],
        primaryAction: {
          type: 'navigate',
          screen: ordersScreen,
          entityId: s.id,
          focusMode: 'entity',
          tokenType: 'inv',
        },
        trailingAction: {
          verb: 'inspect',
          labelEn: 'View receipt',
          labelFr: 'Voir ticket',
          labelAr: 'عرض الوصل',
          action: {
            type: 'navigate',
            screen: ordersScreen,
            entityId: s.id,
            focusMode: 'entity',
            tokenType: 'inv',
          },
        },
      });
    }
  };

  // 4. Category-Specific Data Extraction (Strictly Isolated to Active Vertical)
  switch (category) {
    case 'pos_inventory': {
      indexStoreProducts('scheduler', true);
      indexStoreMembers('clients', 'client', L('Client', 'Client', 'زبون'));
      indexSales('registrations');
      indexCommercialAndUnifiedDocs('registrations', 'shop');

      if (canAccessRoute(category, permState, 'shop')) {
        for (const tbl of selectCurrentPosFloorTablesFromState(state)) {
          addDoc({
            id: `pos_table:${tbl.id}`,
            group: 'data',
            kind: 'floor_table',
            category,
            title: `${tbl.label} (${tbl.tableCode})`,
            subtitle: `${tbl.zone} · ${tbl.seats} ${L('seats', 'places', 'مقاعد')} · ${tbl.status}`,
            metaBadge: tbl.status,
            tone: tbl.status === 'occupied' ? 'amber' : 'emerald',
            icon: 'layout',
            priorityWeight: 0.85,
            identifiers: [tbl.id, tbl.tableCode],
            keywords: [tbl.zone, tbl.status, 'table', 'طاولة'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: tbl.id, focusMode: 'entity' },
          });
        }
        for (const kds of selectCurrentPosKitchenOrdersFromState(state)) {
          addDoc({
            id: `pos_kds:${kds.id}`,
            group: 'data',
            kind: 'kitchen_order',
            category,
            title: `${kds.orderNumber} · ${kds.tableLabel || kds.customerName || 'KDS'}`,
            subtitle: `${kds.kdsStatus} · ${Math.round(kds.totalCentimes / 100).toLocaleString()} DA`,
            metaBadge: kds.kdsStatus,
            tone: kds.kdsStatus === 'ready' || kds.kdsStatus === 'preparing' ? 'amber' : 'emerald',
            icon: 'shopping_bag',
            priorityWeight: 0.90,
            updatedAtMs: parseTimestampMs(kds.updatedAt || kds.createdAt),
            identifiers: [kds.id, kds.orderNumber, kds.customerPhone || ''].filter(Boolean),
            keywords: [kds.orderChannel, kds.kdsStatus, 'cuisine', 'kitchen', 'مطبخ'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: kds.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'clients')) {
        for (const cred of selectCurrentPosCreditEntriesFromState(state)) {
          addDoc({
            id: `pos_cred:${cred.id}`,
            group: 'data',
            kind: 'credit_entry',
            category,
            title: `${cred.customerName} · ${Math.round(cred.amountCentimes / 100).toLocaleString()} DA`,
            subtitle: `${cred.entryType} · ${cred.reference}`,
            metaBadge: L('Credit', 'Crédit', 'دين'),
            tone: 'amber',
            icon: 'credit_card',
            priorityWeight: 0.84,
            updatedAtMs: parseTimestampMs(cred.occurredAt),
            identifiers: [cred.id, cred.reference, cred.customerPhone || ''].filter(Boolean),
            keywords: [cred.entryType, 'credit', 'كريدي', 'دين'],
            primaryAction: { type: 'navigate', screen: 'clients', entityId: cred.customerId || cred.id, focusMode: 'client' },
          });
        }
        for (const opt of selectCurrentPosOpticalPrescriptionsFromState(state)) {
          addDoc({
            id: `pos_opt:${opt.id}`,
            group: 'data',
            kind: 'optical_rx',
            category,
            title: `${opt.customerName} · ${opt.frameModel || opt.lensType || 'Optique'}`,
            subtitle: `${opt.labStatus} · ${opt.prescribedAt}`,
            metaBadge: L('Optical', 'Optique', 'بصريات'),
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.84,
            identifiers: [opt.id, opt.customerPhone || ''].filter(Boolean),
            keywords: [opt.labStatus, opt.lensType || '', opt.frameModel || '', 'optique', 'نظارات'],
            primaryAction: { type: 'navigate', screen: 'clients', entityId: opt.customerId || opt.id, focusMode: 'client' },
          });
        }
      }
      break;
    }

    case 'membership_session': {
      indexStoreMembers('members', 'member', terminology.memberSingle);
      indexStoreProducts('shop', false);
      indexSales('shop');
      indexCommercialAndUnifiedDocs('shop', 'dashboard');

      if (canAccessRoute(category, permState, 'shop')) {
        for (const f of selectCurrentFormulesFromState(state)) {
          if (f.category !== 'membership_session') continue;
          addDoc({
            id: `formule:${f.id}`,
            group: 'data',
            kind: 'formule',
            category,
            title: f.name,
            subtitle: `${f.priceAmount.toLocaleString()} ${f.currency} · ${f.durationValue} ${f.durationUnit}`,
            metaBadge: terminology.plan,
            tone: 'emerald',
            icon: 'sparkles',
            priorityWeight: 0.89,
            identifiers: [f.id, f.code || ''].filter(Boolean),
            keywords: [f.formuleType, 'plan', 'formule', 'abonnement', 'اشتراك'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: f.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        for (const ev of selectCurrentScheduleFromState(state)) {
          addDoc({
            id: `event:${ev.id}`,
            group: 'data',
            kind: 'appointment',
            category,
            title: ev.title,
            subtitle: `${ev.trainerOrStaff} · ${ev.roomOrArea} · ${ev.startTime}-${ev.endTime}`,
            metaBadge: L('Class', 'Cours', 'حصة'),
            tone: 'emerald',
            icon: 'calendar',
            priorityWeight: 0.86,
            identifiers: [ev.id, ev.roomOrArea],
            keywords: [ev.category, ev.trainerOrStaff, 'seance', 'cours', 'حصة'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: ev.id, focusMode: 'entity' },
          });
        }
      }
      break;
    }

    case 'appointment_service': {
      indexStoreMembers('members', 'client', terminology.memberSingle);
      indexStoreProducts('shop', false);
      indexSales('scheduler');
      indexCommercialAndUnifiedDocs('scheduler', 'members');

      if (canAccessRoute(category, permState, 'shop')) {
        for (const svc of selectCurrentServicesFromState(state)) {
          addDoc({
            id: `service:${svc.id}`,
            group: 'data',
            kind: 'service',
            category,
            title: svc.name,
            subtitle: `${svc.category} · ${svc.durationMinutes} min · ${svc.price.toLocaleString()} DA`,
            metaBadge: L('Service', 'Prestation', 'خدمة'),
            tone: 'emerald',
            icon: 'sparkles',
            priorityWeight: 0.90,
            identifiers: [svc.id],
            keywords: [svc.category, 'prestation', 'soin', 'coiffure', 'خدمة'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: svc.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        for (const apt of selectCurrentAppointmentsFromState(state)) {
          addDoc({
            id: `apt:${apt.id}`,
            group: 'data',
            kind: 'appointment',
            category,
            title: `${apt.clientName} · ${apt.serviceName}`,
            subtitle: `${apt.date} ${apt.startTime} · ${apt.staffName} · ${apt.status}`,
            metaBadge: L('RDV', 'RDV', 'موعد'),
            tone: apt.status === 'InChair' || apt.status === 'Confirmed' ? 'emerald' : 'amber',
            icon: 'calendar',
            priorityWeight: 0.92,
            updatedAtMs: parseTimestampMs(apt.date || apt.createdAt),
            identifiers: [apt.id, apt.clientPhone, apt.chairName || ''].filter(Boolean),
            keywords: [apt.status, apt.serviceName, apt.staffName, 'rdv', 'rendez vous', 'موعد'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: apt.id, focusMode: 'entity' },
          });
        }
      }
      break;
    }

    case 'trading_commercial': {
      indexStoreProducts('trading_inventory', false);
      indexCrmParties('trading_directory');
      indexStoreMembers('trading_directory', 'client', L('Client', 'Client', 'عميل'));
      indexCommercialAndUnifiedDocs('trading_sales', 'trading_sales');
      indexSales('trading_sales');
      break;
    }

    case 'rental_booking': {
      if (canAccessRoute(category, permState, 'members')) {
        for (const r of selectCurrentRentalRentersFromState(state)) {
          addDoc({
            id: `renter:${r.id}`,
            group: 'data',
            kind: 'renter',
            category,
            title: r.fullName,
            subtitle: [r.companyName, r.phone, r.email].filter(Boolean).join(' · '),
            metaBadge: L('Renter', 'Locataire', 'مكتري'),
            tone: 'emerald',
            icon: 'user',
            priorityWeight: 0.91,
            identifiers: [r.id, r.phone, r.email, r.idDocNumber || '', r.driverLicenseNumber || ''].filter(
              Boolean
            ),
            keywords: ['renter', 'locataire', 'مكتري'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: r.id, focusMode: 'client' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler') || canAccessRoute(category, permState, 'shop')) {
        const unitScreen = canAccessRoute(category, permState, 'shop') ? 'shop' : 'scheduler';
        for (const u of selectCurrentRentableUnitsFromState(state)) {
          addDoc({
            id: `unit:${u.id}`,
            group: 'data',
            kind: 'unit',
            category,
            title: `${u.name} (${u.code})`,
            subtitle: `${u.type} · ${u.dailyRate.toLocaleString()} ${u.currency}/j · ${u.status}`,
            metaBadge: u.status,
            tone: u.status === 'Maintenance' ? 'amber' : 'emerald',
            icon: 'building',
            priorityWeight: 0.89,
            identifiers: [u.id, u.code, u.plateNumber || '', u.serialNumber || '', u.vin || ''].filter(
              Boolean
            ),
            keywords: [u.type, u.makeModel || '', ...u.amenities],
            primaryAction: { type: 'navigate', screen: unitScreen, entityId: u.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'registrations')) {
        for (const b of selectCurrentRentalBookingsFromState(state)) {
          addDoc({
            id: `booking:${b.id}`,
            group: 'data',
            kind: 'booking',
            category,
            title: `${b.renterName} · ${b.unitName}`,
            subtitle: `${b.startDateTime.slice(0, 10)} → ${b.endDateTime.slice(0, 10)} · ${b.status}`,
            metaBadge: b.balanceDue > 0 ? L('Balance Due', 'Solde dû', 'مستحق') : b.status,
            tone: b.balanceDue > 0 ? 'amber' : 'emerald',
            icon: 'calendar',
            priorityWeight: 0.92,
            updatedAtMs: parseTimestampMs(b.updatedAt || b.startDateTime),
            identifiers: [b.id, b.renterPhone, b.driverLicenseNumber || ''].filter(Boolean),
            keywords: [b.purpose, b.status, 'booking', 'reservation', 'حجز'],
            primaryAction: { type: 'navigate', screen: 'registrations', entityId: b.id, focusMode: 'entity' },
          });
        }
      }
      indexCommercialAndUnifiedDocs('registrations', 'registrations');
      break;
    }

    case 'education_cohort': {
      if (canAccessRoute(category, permState, 'members')) {
        for (const st of selectCurrentEduStudentsFromState(state)) {
          addDoc({
            id: `student:${st.id}`,
            group: 'data',
            kind: 'student',
            category,
            title: st.fullName,
            subtitle: [st.schoolGrade, st.phone, st.guardianName, st.status].filter(Boolean).join(' · '),
            metaBadge: st.status,
            tone: st.status === 'Suspended' ? 'amber' : 'emerald',
            icon: 'graduation_cap',
            priorityWeight: 0.93,
            identifiers: [
              st.id,
              st.phone,
              st.email || '',
              st.guardianPhone || '',
              st.studentCardNumber || '',
              st.nfcBadgeCode || '',
            ].filter(Boolean),
            keywords: [st.drivingCategory || '', st.schoolGrade || '', 'student', 'eleve', 'طالب'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: st.id, focusMode: 'client' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        for (const co of selectCurrentEduCohortsFromState(state)) {
          addDoc({
            id: `cohort:${co.id}`,
            group: 'data',
            kind: 'cohort',
            category,
            title: co.name,
            subtitle: `${co.courseTitle} · ${co.instructorName} · ${co.enrolledCount}/${co.maxStudents}`,
            metaBadge: co.status,
            tone: 'emerald',
            icon: 'calendar',
            priorityWeight: 0.89,
            identifiers: [co.id, co.cohortCode || ''].filter(Boolean),
            keywords: [co.courseTitle, co.classroomName || '', co.scheduleSummary, 'cohorte', 'فوج'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: co.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        for (const crs of selectCurrentEduCoursesFromState(state)) {
          addDoc({
            id: `course:${crs.id}`,
            group: 'data',
            kind: 'course',
            category,
            title: `${crs.title} (${crs.code})`,
            subtitle: `${crs.category} · ${crs.totalHours}h · ${crs.defaultPrice.toLocaleString()} ${crs.currency}`,
            metaBadge: L('Course', 'Cours', 'مادة'),
            tone: 'emerald',
            icon: 'graduation_cap',
            priorityWeight: 0.85,
            identifiers: [crs.id, crs.code],
            keywords: [crs.category, 'cours', 'formation', 'دورة'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: crs.id, focusMode: 'entity' },
          });
        }
      }
      indexCommercialAndUnifiedDocs('shop', 'members');
      break;
    }

    case 'freelance_solo': {
      if (canAccessRoute(category, permState, 'members')) {
        for (const cl of selectCurrentFreelanceClientsFromState(state)) {
          addDoc({
            id: `fclient:${cl.id}`,
            group: 'data',
            kind: 'client',
            category,
            title: cl.name,
            subtitle: [cl.company, cl.email, cl.phone, cl.status].filter(Boolean).join(' · '),
            metaBadge: cl.currency,
            tone: 'emerald',
            icon: 'briefcase',
            priorityWeight: 0.92,
            identifiers: [cl.id, cl.email, cl.phone || ''].filter(Boolean),
            keywords: [cl.company || '', cl.status, 'client', 'freelance'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: cl.id, focusMode: 'client' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        for (const pr of selectCurrentFreelanceProjectsFromState(state)) {
          addDoc({
            id: `fproj:${pr.id}`,
            group: 'data',
            kind: 'project',
            category,
            title: pr.title,
            subtitle: `${pr.clientName} · ${pr.stage} · ${pr.budget.toLocaleString()} ${pr.currency}`,
            metaBadge: pr.stage,
            tone: 'emerald',
            icon: 'kanban',
            priorityWeight: 0.90,
            identifiers: [pr.id],
            keywords: [pr.clientName, pr.pricingModel, pr.stage, 'projet', 'مشروع'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: pr.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        for (const inv of selectCurrentFreelanceInvoicesFromState(state)) {
          const overdue = inv.status === 'Overdue';
          addDoc({
            id: `finv:${inv.id}`,
            group: 'data',
            kind: 'invoice',
            category,
            title: `${inv.invoiceNumber} · ${inv.clientName}`,
            subtitle: `${inv.totalAmount.toLocaleString()} ${inv.currency} · ${inv.status}`,
            metaBadge: inv.status,
            tone: overdue ? 'amber' : 'emerald',
            icon: 'file_text',
            priorityWeight: overdue ? 0.95 : 0.88,
            identifiers: [inv.id, inv.invoiceNumber, inv.clientEmail].filter(Boolean),
            keywords: [inv.status, inv.clientName, 'facture', 'invoice', 'فاتورة'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: inv.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'registrations')) {
        for (const prop of selectCurrentFreelanceProposalsFromState(state)) {
          addDoc({
            id: `fprop:${prop.id}`,
            group: 'data',
            kind: 'commercial_doc',
            category,
            title: prop.title,
            subtitle: `${prop.clientName} · ${prop.proposedBudget.toLocaleString()} ${prop.currency} · ${prop.status}`,
            metaBadge: prop.status,
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.84,
            identifiers: [prop.id, prop.clientEmail],
            keywords: [prop.status, 'proposal', 'devis', 'عرض'],
            primaryAction: { type: 'navigate', screen: 'registrations', entityId: prop.id, focusMode: 'entity' },
          });
        }
      }
      break;
    }

    case 'project_milestone': {
      const projScreen = canAccessRoute(category, permState, 'pm_cp_projects')
        ? 'pm_cp_projects'
        : canAccessRoute(category, permState, 'pm_dir_dashboard')
        ? 'pm_dir_dashboard'
        : 'scheduler';
      if (canAccessRoute(category, permState, projScreen)) {
        for (const p of selectCurrentPmProjectsFromState(state)) {
          addDoc({
            id: `pm_proj:${p.id}`,
            group: 'data',
            kind: 'project',
            category,
            title: p.title,
            subtitle: `${p.clientName} · ${p.status} · ${p.budgetCapDzd.toLocaleString()} DA`,
            metaBadge: p.status,
            tone: 'emerald',
            icon: 'kanban',
            priorityWeight: 0.94,
            updatedAtMs: parseTimestampMs(p.updatedAt || p.createdAt),
            identifiers: [p.id],
            keywords: [p.clientName, p.projectManagerName, p.leadCreativeName, 'projet', 'campagne'],
            primaryAction: { type: 'navigate', screen: projScreen, entityId: p.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'pm_cp_projects')) {
        for (const o of selectCurrentPmPrintOrdersFromState(state)) {
          addDoc({
            id: `pm_print:${o.id}`,
            group: 'data',
            kind: 'print_order',
            category,
            title: `${o.orderNumber} · ${o.projectTitle}`,
            subtitle: `${o.status} · ${o.totalCostDzd.toLocaleString()} DA`,
            metaBadge: o.status,
            tone: 'emerald',
            icon: 'printer',
            priorityWeight: 0.87,
            identifiers: [o.id, o.orderNumber],
            keywords: ['print', 'bat', 'impression', o.status],
            primaryAction: { type: 'navigate', screen: 'pm_cp_projects', entityId: o.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'pm_sup_missions')) {
        for (const m of selectCurrentPmMissionsFromState(state)) {
          addDoc({
            id: `pm_mis:${m.id}`,
            group: 'data',
            kind: 'mission',
            category,
            title: `${m.code} · ${m.title}`,
            subtitle: `${m.clientName} · ${m.venueName} (${m.wilayaName})`,
            metaBadge: m.status,
            tone: m.status === 'live_today' ? 'amber' : 'emerald',
            icon: 'kanban',
            priorityWeight: m.status === 'live_today' ? 0.98 : 0.88,
            identifiers: [m.id, m.code],
            keywords: [m.activationType, m.wilayaName, 'mission', 'terrain'],
            primaryAction: { type: 'navigate', screen: 'pm_sup_missions', entityId: m.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'pm_rh_talents')) {
        for (const tl of selectCurrentPmTalentsFromState(state)) {
          addDoc({
            id: `pm_talent:${tl.id}`,
            group: 'data',
            kind: 'talent',
            category,
            title: tl.fullName,
            subtitle: `${tl.wilayaName} · ${tl.desiredRoles.join(', ')}`,
            metaBadge: tl.status,
            tone: tl.status === 'blacklisted' ? 'amber' : 'emerald',
            icon: 'user',
            priorityWeight: 0.87,
            identifiers: [tl.id, tl.phone, tl.email || '', tl.ccpNumber].filter(Boolean),
            keywords: [...tl.desiredRoles, ...tl.languages, tl.wilayaName, 'talent', 'animateur'],
            primaryAction: { type: 'navigate', screen: 'pm_rh_talents', entityId: tl.id, focusMode: 'client' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'medical_clinic': {
      if (canAccessRoute(category, permState, 'members')) {
        const patients = safeReadLocalArray<MedicalPatient>('atrium_medical_patients_v2', branchId);
        for (const pt of patients) {
          const safeFullName = pt.fullName || L('Patient', 'Patient', 'مريض');
          const hasChronic = Boolean(pt.chronicConditions && pt.chronicConditions.length > 0);
          addDoc({
            id: `med_pt:${pt.id}`,
            group: 'data',
            kind: 'patient',
            category,
            title: safeFullName,
            subtitle: [pt.phone, pt.chifaCardNumber ? `Chifa ${pt.chifaCardNumber}` : '', pt.bloodGroup]
              .filter(Boolean)
              .join(' · '),
            metaBadge: L('Patient', 'Patient', 'مريض'),
            tone: hasChronic ? 'amber' : 'emerald',
            icon: 'stethoscope',
            priorityWeight: 0.95,
            identifiers: [
              pt.id,
              pt.phone || '',
              pt.chifaCardNumber || '',
              pt.socialSecurityNumber || '',
              pt.nationalId || '',
            ].filter(Boolean),
            keywords: [
              ...(pt.chronicConditions || []),
              ...(pt.allergies || []),
              sanitizeLegacyMetadataText(pt.notes),
              'patient',
              'chifa',
              'مريض',
            ].filter(Boolean),
            primaryAction: { type: 'navigate', screen: 'members', entityId: pt.id, focusMode: 'client', tokenType: 'client' },
          });
        }
        indexStoreMembers('members', 'client', L('Patient', 'Patient', 'مريض'));
      }
      if (canAccessRoute(category, permState, 'agenda')) {
        const consults = safeReadLocalArray<MedicalConsultation>('atrium_medical_consultations_v2', branchId);
        for (const c of consults) {
          addDoc({
            id: `med_cons:${c.id}`,
            group: 'data',
            kind: 'appointment',
            category,
            title: `${c.patientName} · ${c.chiefComplaint || c.diagnosis || 'Consultation'}`,
            subtitle: `${c.doctorName || ''} · ${c.consultationDate || ''}`,
            metaBadge: L('Consult', 'Consultation', 'استشارة'),
            tone: 'emerald',
            icon: 'stethoscope',
            priorityWeight: 0.88,
            identifiers: [c.id, c.ticketNumber || ''].filter(Boolean),
            keywords: [c.diagnosis || '', c.chiefComplaint || '', 'consultation', 'استشارة'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: c.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        const rxs = safeReadLocalArray<MedicalPrescription>('atrium_medical_prescriptions_v2', branchId);
        for (const rx of rxs) {
          const medNames = (rx.items || []).map((i) => i.drugName || '').filter(Boolean).slice(0, 3).join(', ');
          addDoc({
            id: `med_rx:${rx.id}`,
            group: 'data',
            kind: 'prescription',
            category,
            title: `${L('Rx', 'Ordonnance', 'وصفة')} · ${rx.patientName}`,
            subtitle: [rx.prescriptionDate, medNames, rx.doctorName].filter(Boolean).join(' · '),
            metaBadge: L('Ordonnance', 'Ordonnance', 'وصفة'),
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.89,
            identifiers: [rx.id, rx.qrCodeHash].filter(Boolean),
            keywords: [medNames, 'ordonnance', 'prescription', 'وصفة'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: rx.id, focusMode: 'entity', tokenType: 'rx' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const claims = safeReadLocalArray<ChifaClaimRecord>('atrium_medical_chifa_v2', branchId);
        for (const cl of claims) {
          addDoc({
            id: `med_chifa:${cl.id}`,
            group: 'data',
            kind: 'chifa_claim',
            category,
            title: `${cl.claimNumber || cl.chifaNumber} · ${cl.patientName}`,
            subtitle: `${cl.ngapCode} · ${cl.totalAmountDzd.toLocaleString()} DA · ${cl.status || 'Pending'}`,
            metaBadge: 'Chifa',
            tone: cl.status === 'Rejected' ? 'amber' : 'emerald',
            icon: 'credit_card',
            priorityWeight: 0.87,
            identifiers: [cl.id, cl.claimNumber || '', cl.chifaNumber, cl.bordereauNumber || ''].filter(Boolean),
            keywords: ['chifa', 'cnas', cl.ngapCode, 'شفاء'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: cl.id, focusMode: 'entity' },
          });
        }
      }
      break;
    }

    case 'auto_garage': {
      if (canAccessRoute(category, permState, 'members')) {
        const vehicles = safeReadLocalArray<VehicleAsset>('atrium_garage_vehicles_v2', branchId);
        for (const v of vehicles) {
          addDoc({
            id: `gar_veh:${v.id}`,
            group: 'data',
            kind: 'vehicle',
            category,
            title: `${v.plateNumber} · ${v.brand} ${v.model}`,
            subtitle: [v.ownerName, v.ownerPhone, v.year ? String(v.year) : ''].filter(Boolean).join(' · '),
            metaBadge: v.plateNumber,
            tone: 'emerald',
            icon: 'car',
            priorityWeight: 0.94,
            identifiers: [v.id, v.plateNumber, v.vin || '', v.ownerPhone || '', v.carteGriseNumber || ''].filter(Boolean),
            keywords: [v.brand, v.model, v.fuelType || '', v.ownerName || '', 'vehicule', 'سيارة'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: v.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const orders = safeReadLocalArray<RepairOrder>('atrium_garage_orders_v2', branchId);
        for (const o of orders) {
          addDoc({
            id: `gar_or:${o.id}`,
            group: 'data',
            kind: 'repair_order',
            category,
            title: `${o.orderNumber} · ${o.vehiclePlate || o.vehicleModel || o.clientName}`,
            subtitle: `${o.clientName} · ${o.status} · ${(o.finalCostDzd || o.estimatedCostDzd || 0).toLocaleString()} DA`,
            metaBadge: o.status,
            tone: o.status === 'WaitingParts' || o.status === 'Intake' ? 'amber' : 'emerald',
            icon: 'car',
            priorityWeight: 0.93,
            identifiers: [o.id, o.orderNumber, o.vehiclePlate || '', o.clientPhone || ''].filter(Boolean),
            keywords: [
              sanitizeLegacyMetadataText(o.diagnosticNotes),
              o.technicianName || '',
              'ordre reparation',
              'or',
              'تصليح',
            ].filter(Boolean),
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: o.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        const parts = safeReadLocalArray<SparePart>('atrium_garage_parts_v2', branchId);
        for (const pt of parts) {
          const low = pt.stockQuantity <= (pt.minThreshold || 2);
          addDoc({
            id: `gar_part:${pt.id}`,
            group: 'data',
            kind: 'product',
            category,
            title: pt.name,
            subtitle: `${pt.sku || pt.oemReference || ''} · ${pt.sellingPriceDzd.toLocaleString()} DA · Stock: ${pt.stockQuantity}`,
            metaBadge: low ? L('Low', 'Bas', 'منخفض') : L('Part', 'Pièce', 'قطعة'),
            tone: low ? 'amber' : 'emerald',
            icon: 'package',
            priorityWeight: 0.87,
            identifiers: [pt.id, pt.sku || '', pt.oemReference || ''].filter(Boolean),
            keywords: [pt.brand || '', pt.category || '', pt.locationBin || '', 'piece', 'oem', 'قطع غيار'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: pt.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'real_estate': {
      if (canAccessRoute(category, permState, 'members')) {
        const props = safeReadLocalArray<RealEstateProperty>('atrium_realestate_props_v2', branchId);
        for (const p of props) {
          addDoc({
            id: `re_prop:${p.id}`,
            group: 'data',
            kind: 'property',
            category,
            title: p.title,
            subtitle: `${p.propertyType} · ${p.cityWilaya || p.address || ''} · ${p.listingType}`,
            metaBadge: p.status,
            tone: 'emerald',
            icon: 'building',
            priorityWeight: 0.94,
            identifiers: [p.id, p.mandateNumber || '', p.ownerPhone || '', p.livretFoncierNumber || ''].filter(Boolean),
            keywords: [p.propertyType, p.cityWilaya || '', p.address || '', p.listingType, 'bien', 'عقار'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: p.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'realestate_mandates')) {
        const mandates = safeReadLocalArray<RealEstateMandate>('atrium_realestate_mandates_v2', branchId);
        for (const m of mandates) {
          addDoc({
            id: `re_mandate:${m.id}`,
            group: 'data',
            kind: 'mandate',
            category,
            title: `${m.mandateNumber || m.id} · ${m.propertyTitle || m.ownerFullName}`,
            subtitle: `${m.mandateType} · ${m.status}`,
            metaBadge: L('Mandate', 'Mandat', 'توكيل'),
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.88,
            identifiers: [m.id, m.mandateNumber || '', m.ownerPhone || ''].filter(Boolean),
            keywords: [m.ownerFullName, m.mandateType, 'mandat', 'توكيل'],
            primaryAction: { type: 'navigate', screen: 'realestate_mandates', entityId: m.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const leases = safeReadLocalArray<RealEstateLease>('atrium_realestate_leases_v2', branchId);
        for (const l of leases) {
          addDoc({
            id: `re_lease:${l.id}`,
            group: 'data',
            kind: 'lease',
            category,
            title: `${l.leaseNumber || l.propertyTitle} · ${l.tenantName}`,
            subtitle: `${l.monthlyRentDzd.toLocaleString()} DA/mois · ${l.status}`,
            metaBadge: L('Lease', 'Bail', 'عقد إيجار'),
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.90,
            identifiers: [l.id, l.leaseNumber || '', l.tenantPhone || ''].filter(Boolean),
            keywords: [l.propertyTitle, l.tenantName, 'bail', 'loyer', 'ايجار'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: l.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const quittances = safeReadLocalArray<RentalQuittanceRecord>('atrium_realestate_quittances_v2', branchId);
        for (const q of quittances) {
          const period = `${String(q.periodMonth).padStart(2, '0')}/${q.periodYear}`;
          addDoc({
            id: `re_quit:${q.id}`,
            group: 'data',
            kind: 'invoice',
            category,
            title: `${q.quittanceNumber} · ${q.tenantName}`,
            subtitle: `${period} · ${q.totalCollectedDzd.toLocaleString()} DA · ${q.paymentStatus || 'Paid'}`,
            metaBadge: 'Quittance',
            tone: q.paymentStatus && q.paymentStatus !== 'Paid' ? 'amber' : 'emerald',
            icon: 'credit_card',
            priorityWeight: 0.86,
            identifiers: [q.id, q.quittanceNumber].filter(Boolean),
            keywords: ['quittance', 'loyer', period, 'وصل كراء'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: q.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'manufacturing_production': {
      if (canAccessRoute(category, permState, 'scheduler')) {
        const mfgOrders = safeReadLocalArray<ManufacturingOrder>('atrium_mfg_orders', branchId);
        for (const mo of mfgOrders) {
          addDoc({
            id: `mfg_of:${mo.id}`,
            group: 'data',
            kind: 'mfg_order',
            category,
            title: `${mo.orderNumber} · ${mo.productName}`,
            subtitle: `Lot ${mo.batchLotNumber} · ${mo.targetQuantity} · ${mo.status}`,
            metaBadge: mo.status,
            tone: mo.status === 'QC_Pending' ? 'amber' : 'emerald',
            icon: 'factory',
            priorityWeight: 0.94,
            identifiers: [mo.id, mo.orderNumber, mo.batchLotNumber, mo.bomCode || ''].filter(Boolean),
            keywords: [mo.assignedStation || '', mo.clientName || '', 'of', 'fabrication', 'تصنيع'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: mo.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        const boms = safeReadLocalArray<ManufacturingBom>('atrium_mfg_boms', branchId);
        for (const b of boms) {
          addDoc({
            id: `mfg_bom:${b.id}`,
            group: 'data',
            kind: 'bom',
            category,
            title: `${b.bomCode} · ${b.finishedProductName}`,
            subtitle: `Yield ${b.batchYield} ${b.unit} · ${b.estimatedCostDzd.toLocaleString()} DA`,
            metaBadge: 'BOM',
            tone: 'emerald',
            icon: 'layers',
            priorityWeight: 0.89,
            identifiers: [b.id, b.bomCode, b.finishedProductSku || ''].filter(Boolean),
            keywords: ['bom', 'nomenclature', 'recette', 'قائمة المواد'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: b.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'members')) {
        const mats = safeReadLocalArray<RawMaterialStockItem>('atrium_mfg_raw_materials_v2', branchId);
        for (const rm of mats) {
          const low = rm.currentStock <= (rm.reorderThreshold || 0);
          addDoc({
            id: `mfg_rm:${rm.id}`,
            group: 'data',
            kind: 'product',
            category,
            title: rm.name,
            subtitle: `${rm.sku || ''} · ${rm.currentStock} ${rm.unit}`,
            metaBadge: low ? L('Low', 'Bas', 'منخفض') : L('Material', 'Matière', 'مادة'),
            tone: low ? 'amber' : 'emerald',
            icon: 'package',
            priorityWeight: 0.86,
            identifiers: [rm.id, rm.sku || '', rm.supplierLotNumber || ''].filter(Boolean),
            keywords: [rm.category || '', 'matiere premiere', 'مادة اولية'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: rm.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const qcs = safeReadLocalArray<QualityInspectionRecord>('atrium_mfg_qc_records', branchId);
        for (const q of qcs) {
          addDoc({
            id: `mfg_qc:${q.id}`,
            group: 'data',
            kind: 'mfg_order',
            category,
            title: `QC ${q.orderNumber || q.batchLotNumber || q.id} · ${q.productName || ''}`,
            subtitle: `${q.inspectorName || ''} · ${q.verdict || ''}`,
            metaBadge: 'QC',
            tone: q.verdict === 'Scrapped' || q.verdict === 'Quarantined' ? 'amber' : 'emerald',
            icon: 'check',
            priorityWeight: 0.82,
            identifiers: [q.id, q.inspectionNumber || '', q.orderNumber || '', q.batchLotNumber || ''].filter(Boolean),
            keywords: ['qc', 'qualite', 'جودة'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: q.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'legal_accounting': {
      if (canAccessRoute(category, permState, 'members')) {
        const matters = safeReadLocalArray<LegalMatter>('atrium_legal_matters', branchId);
        for (const m of matters) {
          addDoc({
            id: `leg_mat:${m.id}`,
            group: 'data',
            kind: 'legal_matter',
            category,
            title: `${m.matterNumber} · ${m.title}`,
            subtitle: `${m.clientName} · ${m.courtJurisdiction || ''} · ${m.status}`,
            metaBadge: m.category || L('Matter', 'Dossier', 'قضية'),
            tone: m.conflictStatus === 'conflict' ? 'amber' : 'emerald',
            icon: 'scale',
            priorityWeight: 0.95,
            identifiers: [m.id, m.matterNumber, m.clientPhone || '', m.clientNinOrNif || ''].filter(Boolean),
            keywords: [m.clientName, m.adversePartyName || '', m.courtJurisdiction || '', 'dossier', 'affaire', 'قضية'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: m.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'registrations')) {
        const deeds = safeReadLocalArray<NotaryDeed>('atrium_legal_notary_deeds', branchId);
        for (const d of deeds) {
          const partiesSummary = [d.parties?.vendorName, d.parties?.purchaserName].filter(Boolean).join(' / ');
          addDoc({
            id: `leg_deed:${d.id}`,
            group: 'data',
            kind: 'notary_deed',
            category,
            title: `${d.repertoireNumber || d.id} · ${d.title}`,
            subtitle: `${partiesSummary} · ${d.status}`,
            metaBadge: L('Deed', 'Acte', 'عقد'),
            tone: 'emerald',
            icon: 'file_text',
            priorityWeight: 0.89,
            identifiers: [d.id, d.repertoireNumber || ''].filter(Boolean),
            keywords: [d.actType || '', partiesSummary, 'acte', 'notaire', 'minute', 'عقد توثيقي'],
            primaryAction: { type: 'navigate', screen: 'registrations', entityId: d.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'members')) {
        const escrows = safeReadLocalArray<EscrowAccount>('atrium_legal_escrow_accounts', branchId);
        for (const e of escrows) {
          addDoc({
            id: `leg_esc:${e.id}`,
            group: 'data',
            kind: 'invoice',
            category,
            title: `${e.matterReference || e.id} · ${e.clientName}`,
            subtitle: `${e.currentBalanceDzd.toLocaleString()} DA · ${e.isLocked ? 'Locked' : 'Active'}`,
            metaBadge: 'CARPA / Séquestre',
            tone: 'emerald',
            icon: 'credit_card',
            priorityWeight: 0.85,
            identifiers: [e.id, e.matterReference || '', e.bankAccountRef || ''].filter(Boolean),
            keywords: ['sequestre', 'carpa', 'escrow', 'امانة'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: e.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'logistics_delivery': {
      if (canAccessRoute(category, permState, 'members')) {
        const ships = safeReadLocalArray<LogisticsShipment>('atrium_logistics_shipments_v2', branchId);
        for (const sh of ships) {
          const hasCod = (sh.codAmountDzd ?? 0) > 0;
          addDoc({
            id: `log_ship:${sh.id}`,
            group: 'data',
            kind: 'shipment',
            category,
            title: `${sh.trackingCode} · ${sh.recipientName}`,
            subtitle: `${sh.destinationWilaya || ''} · ${sh.recipientPhone} · ${sh.status}`,
            metaBadge: hasCod ? `${sh.codAmountDzd.toLocaleString()} DA` : sh.status,
            tone: sh.status === 'Returned' || sh.status === 'Cancelled' ? 'amber' : 'emerald',
            icon: 'truck',
            priorityWeight: 0.95,
            updatedAtMs: parseTimestampMs(sh.createdAt),
            identifiers: [sh.id, sh.trackingCode, sh.recipientPhone, sh.merchantName || ''].filter(Boolean),
            keywords: [sh.destinationWilaya || '', sh.deliveryMode || '', sh.status, 'colis', 'طرد'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: sh.id, focusMode: 'entity', tokenType: 'parcel' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const manifests = safeReadLocalArray<LogisticsManifest>('atrium_logistics_manifests_v2', branchId);
        for (const mf of manifests) {
          addDoc({
            id: `log_man:${mf.id}`,
            group: 'data',
            kind: 'mission',
            category,
            title: `${mf.manifestNumber || mf.id} · ${mf.driverName || ''}`,
            subtitle: `${mf.zoneWilaya || ''} · ${mf.shipmentIds?.length || 0} colis · ${mf.status}`,
            metaBadge: L('Manifest', 'Feuille route', 'ورقة طريق'),
            tone: 'emerald',
            icon: 'truck',
            priorityWeight: 0.87,
            identifiers: [mf.id, mf.manifestNumber || '', mf.vehiclePlate || ''].filter(Boolean),
            keywords: [mf.driverName || '', mf.zoneWilaya || '', 'manifeste', 'tournee'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: mf.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'construction_contractor': {
      if (canAccessRoute(category, permState, 'members')) {
        const cProjs = safeReadLocalArray<ContractorProject>('atrium_contractor_projects', branchId);
        for (const p of cProjs) {
          addDoc({
            id: `btp_proj:${p.id}`,
            group: 'data',
            kind: 'contractor_project',
            category,
            title: `${p.projectCode || p.id} · ${p.projectName}`,
            subtitle: `${p.clientName} · ${p.siteLocation || ''} · ${p.status}`,
            metaBadge: L('Site', 'Chantier', 'ورشة'),
            tone: 'emerald',
            icon: 'building',
            priorityWeight: 0.95,
            identifiers: [p.id, p.projectCode || ''].filter(Boolean),
            keywords: [p.clientName, p.siteLocation || '', 'chantier', 'btp', 'ورشة'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: p.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'members')) {
        const dgps = safeReadLocalArray<ContractorDgp>('atrium_contractor_dgps', branchId);
        for (const d of dgps) {
          addDoc({
            id: `btp_dgp:${d.id}`,
            group: 'data',
            kind: 'contractor_dgp',
            category,
            title: `${d.dgpNumber} · ${d.periodLabel || ''}`,
            subtitle: `${d.netPayableDzd.toLocaleString()} DA · ${d.status}`,
            metaBadge: 'DGP / Situation',
            tone: d.status !== 'Paid' ? 'amber' : 'emerald',
            icon: 'file_text',
            priorityWeight: 0.90,
            identifiers: [d.id, d.dgpNumber].filter(Boolean),
            keywords: ['dgp', 'decompte', 'situation', d.periodLabel || '', 'كشف'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: d.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    case 'agriculture_farming': {
      if (canAccessRoute(category, permState, 'members')) {
        const parcels = safeReadLocalArray<AgriParcel>('atrium_agri_parcels_v2', branchId);
        for (const pc of parcels) {
          addDoc({
            id: `agri_pc:${pc.id}`,
            group: 'data',
            kind: 'parcel',
            category,
            title: `${pc.code || pc.name} · ${pc.currentCrop || pc.name}`,
            subtitle: `${pc.surfaceHectares} ha · ${pc.irrigationType || ''} · ${pc.status}`,
            metaBadge: L('Parcel', 'Parcelle', 'قطعة أرض'),
            tone: 'emerald',
            icon: 'tractor',
            priorityWeight: 0.93,
            identifiers: [pc.id, pc.code || ''].filter(Boolean),
            keywords: [pc.currentCrop || '', pc.soilType || '', 'parcelle', 'قطعة'],
            primaryAction: { type: 'navigate', screen: 'members', entityId: pc.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'scheduler')) {
        const cycles = safeReadLocalArray<AgriCropCycle>('atrium_agri_cycles_v2', branchId);
        for (const cy of cycles) {
          addDoc({
            id: `agri_cy:${cy.id}`,
            group: 'data',
            kind: 'project',
            category,
            title: `${cy.cropName} · ${cy.variety || ''}`,
            subtitle: `${cy.surfaceAllocatedHa} ha · ${cy.currentPhase}`,
            metaBadge: L('Cycle', 'Campagne', 'موسم'),
            tone: 'emerald',
            icon: 'tractor',
            priorityWeight: 0.87,
            identifiers: [cy.id, cy.seedLotNumber || ''].filter(Boolean),
            keywords: [cy.cropName, cy.variety || '', 'culture', 'semis'],
            primaryAction: { type: 'navigate', screen: 'scheduler', entityId: cy.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'shop')) {
        const tickets = safeReadLocalArray<AgriWeighbridgeTicket>('atrium_agri_weighbridge_v2', branchId);
        for (const tk of tickets) {
          addDoc({
            id: `agri_wb:${tk.id}`,
            group: 'data',
            kind: 'weighbridge',
            category,
            title: `${tk.ticketNumber} · ${tk.cropDesignation || tk.buyerName || ''}`,
            subtitle: `${tk.netWeightKg.toLocaleString()} kg · ${tk.truckPlate || tk.vehiclePlate || ''}`,
            metaBadge: L('Weighbridge', 'Pesée', 'وزن'),
            tone: 'emerald',
            icon: 'truck',
            priorityWeight: 0.88,
            identifiers: [tk.id, tk.ticketNumber, tk.truckPlate || '', tk.vehiclePlate || ''].filter(Boolean),
            keywords: ['pont bascule', 'pesee', tk.buyerName || '', 'جسر الوزن'],
            primaryAction: { type: 'navigate', screen: 'shop', entityId: tk.id, focusMode: 'entity' },
          });
        }
      }
      if (canAccessRoute(category, permState, 'registrations')) {
        const cows = safeReadLocalArray<AgriDairyCow>('atrium_agri_dairy_cows_v2', branchId);
        for (const cow of cows) {
          addDoc({
            id: `agri_cow:${cow.id}`,
            group: 'data',
            kind: 'parcel',
            category,
            title: `${cow.earTagNumber} · ${cow.nameOrNumber || cow.breed || ''}`,
            subtitle: `${cow.breed || ''} · ${cow.reproStatus}`,
            metaBadge: L('Livestock', 'Cheptel', 'ماشية'),
            tone: cow.isInWithholdingLockout ? 'amber' : 'emerald',
            icon: 'tractor',
            priorityWeight: 0.85,
            identifiers: [cow.id, cow.earTagNumber].filter(Boolean),
            keywords: ['vache', 'elevage', 'lait', 'ابقار'],
            primaryAction: { type: 'navigate', screen: 'registrations', entityId: cow.id, focusMode: 'entity' },
          });
        }
      }
      indexCrmParties('clients');
      break;
    }

    default: {
      indexStoreMembers('members', 'member', terminology.memberSingle);
      indexStoreProducts('shop', false);
      break;
    }
  }

  return docs;
}

function addToIndexBucket(map: Map<string, Set<number>>, key: string, docIdx: number): void {
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(docIdx);
}

function indexDocumentSlice(
  state: ActiveIndexState,
  startIdx: number,
  endIdx: number
): void {
  const limit = Math.min(endIdx, state.sourceDocs.length);
  for (let idx = startIdx; idx < limit; idx++) {
    const doc = state.sourceDocs[idx];
    const titleNorm = normalizeSearchText(doc.title);
    const subtitleNorm = normalizeSearchText(doc.subtitle || '');

    const identifierComps: string[] = [];
    for (const rawId of doc.identifiers) {
      const comp = normalizeCompactCode(rawId);
      if (comp && comp.length >= 2) {
        identifierComps.push(comp);
        const existing = state.exactIdMap.get(comp);
        if (existing) {
          existing.push(idx);
        } else {
          state.exactIdMap.set(comp, [idx]);
        }
      }
    }

    const tokenSet = new Set<string>();
    const addTokensFrom = (text: string | undefined) => {
      if (!text) return;
      for (const tok of tokenizeSearchText(text, { includeAlStripped: true, includeCompact: true })) {
        tokenSet.add(tok);
      }
    };
    addTokensFrom(doc.title);
    addTokensFrom(doc.subtitle);
    addTokensFrom(doc.metaBadge);
    for (const id of doc.identifiers) addTokensFrom(id);
    for (const kw of doc.keywords) addTokensFrom(kw);

    for (const tok of tokenSet) {
      addToIndexBucket(state.tokenDocs, tok, idx);
      if (tok.length >= 2) {
        addToIndexBucket(state.prefix2Docs, tok.slice(0, 2), idx);
      }
      if (tok.length >= 3) {
        addToIndexBucket(state.prefix3Docs, tok.slice(0, 3), idx);
        if (!state.vocabSet.has(tok) && tok.length <= 28) {
          state.vocabSet.add(tok);
          const fc = tok[0];
          let bucket = state.vocabByFirstChar.get(fc);
          if (!bucket) {
            bucket = [];
            state.vocabByFirstChar.set(fc, bucket);
          }
          bucket.push(tok);
        }
      }
    }

    const allTextNorm = `${titleNorm} ${subtitleNorm} ${doc.keywords.map(normalizeSearchText).join(' ')}`.trim();

    state.indexedDocs[idx] = {
      doc,
      titleNorm,
      subtitleNorm,
      identifierComps,
      tokens: tokenSet,
      allTextNorm,
    };
  }
}

function scheduleNextBuildChunk(state: ActiveIndexState, fromIdx: number): void {
  const myGen = state.buildGeneration;
  const runChunk = () => {
    if (!activeIndex || activeIndex.buildGeneration !== myGen) return;
    const nextEnd = Math.min(fromIdx + CHUNK_SIZE, activeIndex.sourceDocs.length);
    indexDocumentSlice(activeIndex, fromIdx, nextEnd);

    if (nextEnd >= activeIndex.sourceDocs.length) {
      activeIndex.isComplete = true;
      activeIndex.scheduledHandle = null;
      activeIndex.scheduledKind = null;
      notifyIndexProgress();
    } else {
      notifyIndexProgress();
      scheduleNextBuildChunk(activeIndex, nextEnd);
    }
  };

  if (typeof requestAnimationFrame === 'function') {
    state.scheduledKind = 'raf';
    state.scheduledHandle = requestAnimationFrame(runChunk);
  } else {
    state.scheduledKind = 'timeout';
    state.scheduledHandle = setTimeout(runChunk, 0) as unknown as number;
  }
}

export function ensureEnterpriseSearchIndex(
  appState: AppState,
  options?: { syncBuild?: boolean }
): ActiveIndexState {
  const permState = buildPermissionStateFromAppState(appState);
  const stamp = computeStamp(appState, permState);

  if (activeIndex && stampsEqual(activeIndex.stamp, stamp)) {
    if (options?.syncBuild && !activeIndex.isComplete) {
      cancelScheduledBuild(activeIndex);
      const startFrom = activeIndex.indexedDocs.filter(Boolean).length;
      indexDocumentSlice(activeIndex, startFrom, activeIndex.sourceDocs.length);
      activeIndex.isComplete = true;
    }
    return activeIndex;
  }

  // Wipe previous tenant/branch index immediately before allocating next one
  cancelScheduledBuild(activeIndex);
  globalGeneration++;
  const gen = globalGeneration;

  const sourceDocs = buildAllSearchDocuments(appState);
  const nextState: ActiveIndexState = {
    stamp,
    buildGeneration: gen,
    sourceDocs,
    indexedDocs: new Array(sourceDocs.length),
    exactIdMap: new Map(),
    tokenDocs: new Map(),
    prefix2Docs: new Map(),
    prefix3Docs: new Map(),
    vocabByFirstChar: new Map(),
    vocabSet: new Set(),
    isComplete: false,
    scheduledHandle: null,
    scheduledKind: null,
  };

  activeIndex = nextState;

  if (options?.syncBuild || sourceDocs.length <= SYNC_THRESHOLD) {
    indexDocumentSlice(nextState, 0, sourceDocs.length);
    nextState.isComplete = true;
  } else {
    // Index Frame 0 immediately (Screens + Quick Actions + first batch up to SYNC_THRESHOLD)
    indexDocumentSlice(nextState, 0, SYNC_THRESHOLD);
    scheduleNextBuildChunk(nextState, SYNC_THRESHOLD);
  }

  return nextState;
}

function readAllRecentsMap(): Record<string, RecentSearchEntry[]> {
  try {
    const raw = getLocalStorageItem(RECENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, RecentSearchEntry[]>;
    }
  } catch {
    // ignore storage read errors
  }
  return {};
}

function readRecentsForBusiness(businessId: string): RecentSearchEntry[] {
  const cached = memoryRecentsByBusiness.get(businessId);
  if (cached) return cached;
  const all = readAllRecentsMap();
  const entries = all[businessId];
  if (Array.isArray(entries)) {
    memoryRecentsByBusiness.set(businessId, entries);
    return entries;
  }
  return [];
}

export function recordRecentSearchSelection(
  businessId: string,
  doc: SearchDocument
): void {
  if (!businessId) return;
  const current = readRecentsForBusiness(businessId);
  const entry: RecentSearchEntry = {
    id: `recent:${doc.id}`,
    docId: doc.id,
    title: doc.title,
    subtitle: doc.subtitle,
    group: doc.group,
    kind: doc.kind,
    tone: doc.tone,
    icon: doc.icon,
    timestamp: Date.now(),
  };
  const next = [entry, ...current.filter((r) => r.docId !== doc.id)].slice(
    0,
    MAX_RECENTS_PER_BUSINESS
  );
  memoryRecentsByBusiness.set(businessId, next);
  const all = readAllRecentsMap();
  all[businessId] = next;
  setLocalStorageItem(RECENT_STORAGE_KEY, JSON.stringify(all));
}

export function clearRecentSearchesForBusiness(businessId: string): void {
  memoryRecentsByBusiness.delete(businessId);
  const all = readAllRecentsMap();
  if (businessId in all) {
    delete all[businessId];
    setLocalStorageItem(RECENT_STORAGE_KEY, JSON.stringify(all));
  }
}

/**
 * Execute an ultra-fast, cross-language AR/FR/EN, phonetic/Arabizi, typo-tolerant query
 * against the active business/branch/role index.
 */
export function runEnterpriseSearch(
  appState: AppState,
  rawQuery: string,
  options?: {
    maxPerGroup?: { actions?: number; screens?: number; data?: number };
    syncBuild?: boolean;
  }
): GroupedSearchResults {
  const idxState = ensureEnterpriseSearchIndex(appState, { syncBuild: options?.syncBuild });
  const indexedCount = idxState.isComplete
    ? idxState.sourceDocs.length
    : Math.min(SYNC_THRESHOLD, idxState.sourceDocs.length);

  const limits = {
    actions: options?.maxPerGroup?.actions ?? 4,
    screens: options?.maxPerGroup?.screens ?? 5,
    data: options?.maxPerGroup?.data ?? 8,
  };

  const trimmed = rawQuery.trim();
  const normalizedQuery = normalizeSearchText(trimmed);
  const compactQuery = normalizeCompactCode(trimmed);

  // Empty query -> recents (filtered against current authorized docs) + top actions & screens
  if (!trimmed || !normalizedQuery) {
    const docById = new Map<string, SearchDocument>();
    for (const d of idxState.sourceDocs) docById.set(d.id, d);

    const recentsRaw = readRecentsForBusiness(idxState.stamp.businessId);
    const recents: SearchMatch[] = [];
    for (const rec of recentsRaw) {
      const liveDoc = docById.get(rec.docId);
      if (!liveDoc) continue;
      recents.push({
        doc: liveDoc,
        score: 100,
        matchedTerms: [],
        titleHighlights: [],
        subtitleHighlights: [],
      });
      if (recents.length >= MAX_RECENTS_PER_BUSINESS) break;
    }

    const actions = idxState.sourceDocs
      .filter((d) => d.group === 'actions')
      .slice(0, limits.actions)
      .map((doc) => ({
        doc,
        score: doc.priorityWeight * 10,
        matchedTerms: [],
        titleHighlights: [],
        subtitleHighlights: [],
      }));

    const screens = idxState.sourceDocs
      .filter((d) => d.group === 'screens')
      .slice(0, limits.screens)
      .map((doc) => ({
        doc,
        score: doc.priorityWeight * 10,
        matchedTerms: [],
        titleHighlights: [],
        subtitleHighlights: [],
      }));

    const data = idxState.sourceDocs
      .filter((d) => d.group === 'data')
      .slice(0, 4)
      .map((doc) => ({
        doc,
        score: doc.priorityWeight * 10,
        matchedTerms: [],
        titleHighlights: [],
        subtitleHighlights: [],
      }));

    return {
      query: trimmed,
      totalMatches: actions.length + screens.length + data.length,
      isPartialIndex: !idxState.isComplete,
      indexedCount,
      totalSourceCount: idxState.sourceDocs.length,
      actions,
      screens,
      data,
      recents,
    };
  }

  const queryTokens = tokenizeSearchText(trimmed, { includeAlStripped: true });
  const { expandedTerms, detectedIntents } = expandSearchTokens(
    queryTokens.length > 0 ? queryTokens : [normalizedQuery],
    idxState.stamp.category
  );

  // Collect candidate doc indices cleanly using inverted maps (never scan 10k docs linearly)
  const candidateScores = new Map<number, { score: number; matched: Set<string> }>();
  const addCandidateScore = (docIdx: number, delta: number, term?: string) => {
    const entry = candidateScores.get(docIdx);
    if (entry) {
      entry.score += delta;
      if (term) entry.matched.add(term);
    } else {
      const matched = new Set<string>();
      if (term) matched.add(term);
      candidateScores.set(docIdx, { score: delta, matched });
    }
  };

  // 1. O(1) Exact Identifier Hash Lookup (SKU, barcode, phone, plate, DOC#, tracking)
  if (compactQuery.length >= 2) {
    const exactList = idxState.exactIdMap.get(compactQuery);
    if (exactList) {
      for (const docIdx of exactList) {
        addCandidateScore(docIdx, 140, trimmed);
      }
    }
  }

  // 2. Prefix & Inverted Token Lookup + Bounded Damerau-Levenshtein Fuzzy Vocabulary Lookup
  for (const exp of expandedTerms) {
    const term = exp.term;
    if (!term) continue;

    // Exact token bucket
    const exactBucket = idxState.tokenDocs.get(term);
    if (exactBucket) {
      for (const docIdx of exactBucket) {
        addCandidateScore(docIdx, 36 * exp.weight, term);
      }
    }

    // Prefix buckets
    if (term.length >= 3) {
      const p3 = idxState.prefix3Docs.get(term.slice(0, 3));
      if (p3) {
        let inspected = 0;
        for (const docIdx of p3) {
          const item = idxState.indexedDocs[docIdx];
          if (!item) continue;
          // Verify actual prefix match on at least one token or title start
          let hitPrefix = item.titleNorm.startsWith(term) || item.allTextNorm.includes(` ${term}`) || item.allTextNorm.startsWith(term);
          if (!hitPrefix) {
            for (const tok of item.tokens) {
              if (tok.startsWith(term)) {
                hitPrefix = true;
                break;
              }
            }
          }
          if (hitPrefix) {
            addCandidateScore(docIdx, 24 * exp.weight, term);
          }
          inspected++;
          if (inspected > 1800) break;
        }
      }
    } else if (term.length === 2) {
      const p2 = idxState.prefix2Docs.get(term);
      if (p2) {
        let inspected = 0;
        for (const docIdx of p2) {
          const item = idxState.indexedDocs[docIdx];
          if (!item) continue;
          if (item.titleNorm.startsWith(term) || item.tokens.has(term)) {
            addCandidateScore(docIdx, 20 * exp.weight, term);
          }
          inspected++;
          if (inspected > 450) break;
        }
      }
    } else if (term.length === 1) {
      // Single-char safety: only match title prefix on Screens, Quick Actions, and first 60 matching records
      let dataCount = 0;
      for (let i = 0; i < idxState.indexedDocs.length; i++) {
        const item = idxState.indexedDocs[i];
        if (!item) continue;
        if (item.titleNorm.startsWith(term)) {
          if (item.doc.group === 'data') {
            if (dataCount >= 60) continue;
            dataCount++;
          }
          addCandidateScore(i, 16 * exp.weight, term);
        }
      }
    }

    // Bounded Damerau-Levenshtein typo tolerance ONLY for original tokens length >= 3
    if (exp.isOriginal && term.length >= 3) {
      const maxDist = getFuzzyThreshold(term.length);
      if (maxDist > 0) {
        // Check words starting with same first char OR swapped first 2 chars (e.g. "fcature")
        const candidateFirstChars = new Set<string>([term[0]]);
        if (term.length >= 2) candidateFirstChars.add(term[1]);

        const fuzzyVocabHits: Array<{ tok: string; dist: number }> = [];
        for (const fc of candidateFirstChars) {
          const bucket = idxState.vocabByFirstChar.get(fc);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const vTok = bucket[i];
            if (vTok === term) continue;
            if (Math.abs(vTok.length - term.length) > maxDist) continue;
            const dist = boundedDamerauLevenshtein(term, vTok, maxDist);
            if (dist <= maxDist) {
              fuzzyVocabHits.push({ tok: vTok, dist });
              if (fuzzyVocabHits.length >= 16) break;
            }
          }
          if (fuzzyVocabHits.length >= 16) break;
        }

        for (const hit of fuzzyVocabHits) {
          const bucket = idxState.tokenDocs.get(hit.tok);
          if (!bucket) continue;
          const fuzzyPoints = hit.dist === 1 ? 19 : 12;
          let count = 0;
          for (const docIdx of bucket) {
            addCandidateScore(docIdx, fuzzyPoints, hit.tok);
            count++;
            if (count >= 250) break;
          }
        }
      }
    }
  }

  // 3. Multi-word phrase & title-start & intent bonuses + Final ranking
  const allMatches: SearchMatch[] = [];
  const highlightExtraTerms = expandedTerms.filter((t) => t.weight >= 0.65).map((t) => t.term);

  for (const [docIdx, entry] of candidateScores.entries()) {
    const item = idxState.indexedDocs[docIdx];
    if (!item) continue;

    let finalScore = entry.score * item.doc.priorityWeight;

    // Strong bonus when full normalized phrase appears in title or full compact code matches identifier
    if (item.titleNorm === normalizedQuery) {
      finalScore += 110;
    } else if (item.titleNorm.startsWith(normalizedQuery)) {
      finalScore += 65;
    } else if (item.titleNorm.includes(normalizedQuery)) {
      finalScore += 42;
    } else if (item.subtitleNorm.includes(normalizedQuery)) {
      finalScore += 22;
    }

    if (compactQuery.length >= 3) {
      for (const idComp of item.identifierComps) {
        if (idComp === compactQuery) {
          finalScore += 95;
          break;
        } else if (idComp.includes(compactQuery)) {
          finalScore += 48;
          break;
        }
      }
    }

    // Multi-word AND fulfillment bonus: reward docs covering more query tokens
    if (queryTokens.length > 1) {
      let coveredTokens = 0;
      for (const qt of queryTokens) {
        if (item.allTextNorm.includes(qt)) coveredTokens++;
      }
      if (coveredTokens === queryTokens.length) {
        finalScore += 36;
      } else if (coveredTokens > 0) {
        finalScore += coveredTokens * 10;
      }
    }

    // Intent boost for quick actions matching detected action verbs
    if (detectedIntents.size > 0 && item.doc.group === 'actions') {
      if (
        (detectedIntents.has('create') && item.doc.id.includes('new')) ||
        (detectedIntents.has('sell') && item.doc.id.includes('pos')) ||
        (detectedIntents.has('pay') && item.doc.id.includes('voucher')) ||
        (detectedIntents.has('task') && item.doc.id.includes('task'))
      ) {
        finalScore += 26;
      }
    }

    // Slight recency tie-breaker (up to +8 points within last 30 days)
    if (item.doc.updatedAtMs) {
      const ageDays = Math.max(0, (Date.now() - item.doc.updatedAtMs) / 86_400_000);
      if (ageDays < 30) {
        finalScore += Math.max(0, (30 - ageDays) * 0.25);
      }
    }

    const matchedArr = Array.from(entry.matched);
    allMatches.push({
      doc: item.doc,
      score: finalScore,
      matchedTerms: matchedArr,
      titleHighlights: [],
      subtitleHighlights: [],
    });
  }

  allMatches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.doc.title < b.doc.title ? -1 : a.doc.title > b.doc.title ? 1 : 0;
  });

  const actions: SearchMatch[] = [];
  const screens: SearchMatch[] = [];
  const data: SearchMatch[] = [];

  for (const m of allMatches) {
    if (m.doc.group === 'actions') {
      if (actions.length < limits.actions) actions.push(m);
    } else if (m.doc.group === 'screens') {
      if (screens.length < limits.screens) screens.push(m);
    } else {
      if (data.length < limits.data) data.push(m);
    }
    if (
      actions.length >= limits.actions &&
      screens.length >= limits.screens &&
      data.length >= limits.data
    ) {
      break;
    }
  }

  const populateHighlights = (list: SearchMatch[]) => {
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      m.titleHighlights = findHighlightRanges(m.doc.title, trimmed, highlightExtraTerms);
      if (m.doc.subtitle) {
        m.subtitleHighlights = findHighlightRanges(m.doc.subtitle, trimmed, highlightExtraTerms);
      }
    }
  };
  populateHighlights(actions);
  populateHighlights(screens);
  populateHighlights(data);

  return {
    query: trimmed,
    totalMatches: allMatches.length,
    isPartialIndex: !idxState.isComplete,
    indexedCount,
    totalSourceCount: idxState.sourceDocs.length,
    actions,
    screens,
    data,
    recents: [],
  };
}
