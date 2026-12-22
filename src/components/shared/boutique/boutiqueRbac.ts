import type { BusinessCategory, PosSubRole } from '../../../types/index';
import {
  getDefaultScreenAccessMode,
  getEffectivePermissionContext,
  getScreenAccessMode,
  RolePermissionState,
} from '../../../utils/routePermissions';
import { getRoleDefinition, normalizeCategoryRoleKey } from '../../../utils/roleCatalog';
import type { BoutiqueRolePermissions } from './boutiqueTypes';

const FRONTLINE_CASHIER_ROLES = new Set([
  'cashier',
  'cashier_shop',
  'front_desk',
  'reception_caisse',
  'reception',
  'caisse',
  'caisse_compta',
  'booking_agent',
  'commercial',
  'sales',
  'vendeur',
  'secretaire_caisse',
]);

const CATALOG_MANAGER_ROLES = new Set([
  'owner',
  'gerant',
  'directeur_general',
  'directeur_commercial',
  'admin',
  'direction',
  'club_manager',
  'salon_manager',
  'booking_manager',
  'chef_atelier',
  'branch_manager',
  'branch_director',
  'branch_depot_manager',
  'shift_supervisor',
  'stock_manager',
  'central_buyer',
  'stock_buyer',
  'magasinier',
  'responsable_depot',
  'purchasing_import_director',
  'manager',
  'supervisor',
]);

const SUPPLIER_ACCESS_ROLES = new Set([
  'owner',
  'gerant',
  'directeur_general',
  'directeur_commercial',
  'admin',
  'direction',
  'club_manager',
  'salon_manager',
  'booking_manager',
  'chef_atelier',
  'branch_manager',
  'branch_director',
  'branch_depot_manager',
  'shift_supervisor',
  'stock_manager',
  'central_buyer',
  'stock_buyer',
  'magasinier',
  'responsable_depot',
  'purchasing_import_director',
  'hq_auditor',
  'hq_controller',
  'manager',
]);

const CASHIER_ONLY_DENY_CATALOG_WRITE = new Set([
  'cashier',
  'cashier_shop',
  'front_desk',
  'reception_caisse',
  'reception',
  'caisse',
  'caisse_compta',
  'booking_agent',
  'commercial',
  'sales',
  'vendeur',
  'waiter',
  'stylist',
  'coach',
  'kitchen',
  'mecanicien',
  'logistics_tech',
  'fleet_auditor',
  'credit_controller',
  'hq_auditor',
  'hq_controller',
]);

export function resolveBoutiquePermissions(
  category: BusinessCategory | string,
  state: RolePermissionState & {
    businessId?: string | null;
    activePosSubRole?: PosSubRole;
  }
): BoutiqueRolePermissions {
  const ctx = getEffectivePermissionContext(category, state);
  const role = normalizeCategoryRoleKey(ctx.category, ctx.effectiveRole) || ctx.normalizedRole;
  const roleDef = getRoleDefinition(ctx.category, role);
  const shopScreenId =
    ctx.category === 'trading_commercial' ? 'trading_sales' : 'shop';
  const shopAccessMode = getScreenAccessMode(ctx.category, state, shopScreenId);
  const defaultShopMode = getDefaultScreenAccessMode(ctx.category, state, shopScreenId);
  const explicitRoleMap =
    state.businessConfig?.categorySettings?.__screenAccessByRole?.[role] ||
    state.businessConfig?.categorySettings?.__screenAccessByRole?.[ctx.normalizedRole];
  const explicitShopMode = explicitRoleMap?.[shopScreenId] ?? explicitRoleMap?.shop;
  const isExplicitFullOverride =
    explicitShopMode === 'full' && defaultShopMode !== 'full' && !ctx.isExecutive;

  const isViewOnly = shopAccessMode === 'view_only';
  const isDenied = shopAccessMode === 'none';

  const isReadOnlyAuditor = Boolean(
    isViewOnly ||
      (!isExplicitFullOverride &&
        (roleDef?.isReadOnlyAuditor ||
          role === 'hq_auditor' ||
          role === 'hq_controller' ||
          role === 'fleet_auditor' ||
          role === 'credit_controller'))
  );
  const isExecutive = ctx.isExecutive;
  const isUnrestrictedOther =
    role === 'other' && shopAccessMode === 'full';

  const isWaiter = role === 'waiter' || state.activePosSubRole === 'waiter';
  const isKitchen = role === 'kitchen' || state.activePosSubRole === 'kitchen';
  const isWorkshopTechOnly =
    role === 'stylist' ||
    role === 'coach' ||
    role === 'mecanicien' ||
    role === 'logistics_tech';
  const isStockOnly =
    role === 'stock_manager' ||
    role === 'central_buyer' ||
    role === 'stock_buyer' ||
    role === 'magasinier' ||
    role === 'responsable_depot' ||
    role === 'purchasing_import_director';

  const hasFullScreenGrant = shopAccessMode === 'full';

  const canUseCaisse =
    isExecutive ||
    (!isDenied &&
      !isReadOnlyAuditor &&
      (isExplicitFullOverride ||
        isUnrestrictedOther ||
        (!isKitchen &&
          !isWorkshopTechOnly &&
          !isStockOnly &&
          (hasFullScreenGrant ||
            FRONTLINE_CASHIER_ROLES.has(role) ||
            isWaiter ||
            role === 'optician' ||
            CATALOG_MANAGER_ROLES.has(role)))));

  const canSettleCash =
    canUseCaisse &&
    (isExecutive || isUnrestrictedOther || isExplicitFullOverride || (!isWaiter && !isKitchen));

  const canViewCatalogue = isExecutive || !isDenied;

  const canManageCatalogue =
    isExecutive ||
    (!isDenied &&
      !isReadOnlyAuditor &&
      hasFullScreenGrant &&
      (isUnrestrictedOther ||
        isExplicitFullOverride ||
        (!CASHIER_ONLY_DENY_CATALOG_WRITE.has(role) && CATALOG_MANAGER_ROLES.has(role))));

  const canViewSuppliers =
    isExecutive ||
    (!isDenied &&
      !isReadOnlyAuditor &&
      (isUnrestrictedOther ||
        isExplicitFullOverride ||
        (!FRONTLINE_CASHIER_ROLES.has(role) &&
          !isWaiter &&
          !isKitchen &&
          !isWorkshopTechOnly &&
          SUPPLIER_ACCESS_ROLES.has(role))));

  const canManageSuppliers = canViewSuppliers && !isReadOnlyAuditor;

  const canViewTablesKds =
    ctx.category === 'pos_inventory' &&
    !isDenied &&
    !isReadOnlyAuditor &&
    (isExecutive ||
      isUnrestrictedOther ||
      isExplicitFullOverride ||
      (!isStockOnly &&
        (isWaiter ||
          isKitchen ||
          role === 'cashier' ||
          role === 'shift_supervisor' ||
          role === 'branch_manager')));

  const canEditReceiptSettings =
    ctx.category === 'pos_inventory' &&
    !isDenied &&
    !isReadOnlyAuditor &&
    (isExecutive ||
      isUnrestrictedOther ||
      role === 'branch_manager' ||
      role === 'branch_director');

  const requiresPinForSensitive =
    !isExecutive &&
    !isUnrestrictedOther &&
    !isExplicitFullOverride &&
    (FRONTLINE_CASHIER_ROLES.has(role) || role === 'cashier');

  return {
    normalizedRole: role,
    isExecutive,
    isReadOnlyAuditor,
    canUseCaisse,
    canSettleCash,
    canViewCatalogue,
    canManageCatalogue,
    canViewSuppliers,
    canManageSuppliers,
    canViewTablesKds,
    canEditReceiptSettings,
    requiresPinForSensitive,
  };
}
