import { StaffMember, BusinessCategory } from '../types/index';
import { validateCcpAccount } from './algerianPtt';
import { calculateCcpKey } from './logisticsRules';
import {
  getDefaultOperationalRoleKey,
  getRoleDefinition,
  isExecutiveRole,
  normalizeCategoryKey,
} from './roleCatalog';

export interface StaffValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

/**
 * Normalizes phone numbers by stripping whitespace, dashes, plus signs, and parentheses.
 */
export function normalizePhone(phone: string): string {
  return (phone || '').replace(/[\s\-\(\)\+]/g, '');
}

/**
 * Checks if a staff member is the sole active Owner in the facility/business.
 */
export function isSoleActiveOwner(staffId: string, staffList: StaffMember[]): boolean {
  const target = staffList.find((s) => s.id === staffId);
  if (!target) return false;

  const isOwner = isExecutiveRole(target.role, target.roleRank);

  if (!isOwner) return false;

  const otherActiveOwners = staffList.filter((s) => {
    if (s.id === staffId) return false;
    const sIsOwner = isExecutiveRole(s.role, s.roleRank);
    const sIsActive = s.isActive && s.status !== 'terminated';
    return sIsOwner && sIsActive;
  });

  return otherActiveOwners.length === 0;
}

/**
 * Validates staff credentials (email, phone, PIN, NFC card, CCP) ensuring uniqueness and regulatory conformity.
 */
export function validateStaffCredentials(
  data: Partial<StaffMember>,
  existingStaff: StaffMember[],
  excludeId?: string
): StaffValidationResult {
  const errors: Record<string, string> = {};
  const otherStaff = existingStaff.filter((s) => s.id !== excludeId);

  // 1. Full Name
  if (!data.fullName || data.fullName.trim().length < 2) {
    errors.fullName = 'Le nom complet est obligatoire (min 2 caractères).';
  }

  // 2. Email validation & uniqueness (required only when email login is enabled)
  const trimmedEmail = (data.email || '').trim();
  if (trimmedEmail.length === 0) {
    if (data.canLoginEmail) {
      errors.email = 'Format d\'adresse email invalide.';
    }
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Format d\'adresse email invalide.';
  } else {
    const cleanEmail = trimmedEmail.toLowerCase();
    const emailConflict = otherStaff.some((s) => (s.email || '').toLowerCase() === cleanEmail);
    if (emailConflict) {
      errors.email = 'Cette adresse email est déjà attribuée à un autre collaborateur.';
    }
  }

  // 3. Phone validation & uniqueness (required only when phone login is enabled)
  const trimmedPhone = (data.phoneNumber || '').trim();
  if (trimmedPhone.length === 0) {
    if (data.canLoginPhone) {
      errors.phoneNumber = 'Numéro de téléphone requis (ex: 0550 12 34 56).';
    }
  } else if (trimmedPhone.length < 8) {
    errors.phoneNumber = 'Numéro de téléphone requis (ex: 0550 12 34 56).';
  } else {
    const norm = normalizePhone(trimmedPhone);
    const phoneConflict = otherStaff.some((s) => normalizePhone(s.phoneNumber) === norm);
    if (phoneConflict) {
      errors.phoneNumber = 'Ce numéro de téléphone est déjà utilisé par un autre collaborateur.';
    }
  }

  // 4. PIN Code validation (4 digits) & uniqueness
  if (data.canLoginPin || data.pinCode) {
    if (!data.pinCode || !/^\d{4}$/.test(data.pinCode.trim())) {
      errors.pinCode = 'Le code PIN doit comporter exactement 4 chiffres.';
    } else {
      const pin = data.pinCode.trim();
      const pinConflict = otherStaff.some((s) => s.pinCode === pin);
      if (pinConflict) {
        errors.pinCode = 'Ce code PIN à 4 chiffres est déjà attribué.';
      }
    }
  }

  // 5. NFC / Card ID uniqueness
  if (data.cardId && data.cardId.trim().length > 0) {
    const card = data.cardId.trim().toUpperCase();
    const cardConflict = otherStaff.some((s) => (s.cardId || '').toUpperCase() === card);
    if (cardConflict) {
      errors.cardId = 'Ce badge NFC / QR est déjà associé à un autre membre.';
    }
  }

  // 6. Payment method & CCP validation
  if (data.paymentMethod === 'ccp' || data.ccpNumber) {
    if (!data.ccpNumber || data.ccpNumber.trim().length === 0) {
      errors.ccpNumber = 'Le numéro de compte CCP est requis pour ce mode de règlement.';
    } else {
      const cleanAccount = data.ccpNumber.replace(/\D/g, '');
      if (!cleanAccount || cleanAccount.length < 3) {
        errors.ccpNumber = 'Le numéro de compte CCP est invalide.';
      } else if (data.ccpKey !== undefined && data.ccpKey.trim().length > 0) {
        const expectedKey = String(calculateCcpKey(cleanAccount)).padStart(2, '0');
        const providedKey = data.ccpKey.trim().padStart(2, '0');
        if (providedKey !== expectedKey) {
          errors.ccpKey = `Clé CCP invalide (Clé calculée: ${expectedKey}).`;
        }
      }
    }
  }

  // 7. Salary payment day clamping (1 - 31)
  if (data.paymentDay !== undefined && (data.paymentDay < 1 || data.paymentDay > 31)) {
    errors.paymentDay = 'Le jour de paie doit être compris entre 1 et 31.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function normalizeBusinessCategory(category: BusinessCategory | string | undefined): string {
  return normalizeCategoryKey(category);
}

export function normalizeOperationalRole(role: string | undefined): string {
  const trimmed = (role || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'conducteur_travaux') return 'conducteur';
  if (lower === 'daf_metreur') return 'metreur';
  if (lower === 'controleur') return 'qualite';
  return trimmed;
}

/**
 * Step 4 / 5.5: Migrates legacy persisted operational role identifiers to canonical stored roles.
 */
export function migrateStoredOperationalRole(
  role: string | undefined | null,
  category?: BusinessCategory | string
): string {
  const trimmed = (role || '').toString().trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'staff' || lower === 'employee' || lower === 'employe') {
    return getDefaultOperationalRoleKey(category);
  }
  if (lower === 'conducteur') return 'conducteur_travaux';
  if (lower === 'metreur') return 'daf_metreur';
  if (lower === 'controleur') return 'qualite';
  return trimmed;
}

/**
 * Safely hydrates a persisted currentUser snapshot:
 * - Missing/null currentUser returns null (fail-closed in getEffectiveUserRole -> category default role).
 * - Existing legitimate account owner whose role field was unset/blank recovers 'Owner' (no lockout).
 * - Non-owner accounts with unset or legacy 'staff' role normalize to real operational default role.
 */
export function hydrateCurrentUserSafe<
  T extends { id?: string; email?: string; role?: string; roleRank?: number }
>(
  rawUser: T | null | undefined,
  staffList: Array<{ id?: string; email?: string; role?: string; roleRank?: number }> = [],
  account?: { email?: string | null } | null,
  category?: BusinessCategory | string
): T | null {
  if (!rawUser || typeof rawUser !== 'object') return null;

  const existingRole = typeof rawUser.role === 'string' ? rawUser.role.trim() : '';
  if (existingRole) {
    return {
      ...rawUser,
      role: migrateStoredOperationalRole(existingRole, category),
    };
  }

  const matchedStaff = staffList.find(
    (s) =>
      (rawUser.id && s.id === rawUser.id) ||
      (rawUser.email && s.email && s.email.toLowerCase() === rawUser.email.toLowerCase())
  );
  if (matchedStaff && matchedStaff.role && matchedStaff.role.trim()) {
    return {
      ...rawUser,
      role: migrateStoredOperationalRole(matchedStaff.role, category),
      roleRank: rawUser.roleRank ?? matchedStaff.roleRank,
    };
  }

  const matchesAccountEmail = Boolean(
    account?.email &&
      rawUser.email &&
      rawUser.email.toLowerCase() === account.email.toLowerCase()
  );
  const isOwnerFallback =
    matchesAccountEmail || Number(rawUser.roleRank ?? 0) >= 8;

  if (isOwnerFallback) {
    return {
      ...rawUser,
      role: 'Owner',
      roleRank: Number(rawUser.roleRank) >= 8 ? Number(rawUser.roleRank) : 8,
    };
  }

  return {
    ...rawUser,
    role: getDefaultOperationalRoleKey(category),
    roleRank: Number(rawUser.roleRank) || 1,
  };
}

/**
 * Strict RBAC Access Check for Staff & Workforce Screen.
 */
export function canAccessStaffScreen(category: BusinessCategory | string, userRole: string | undefined): boolean {
  if (!userRole) return false;
  const canonicalCategory = normalizeBusinessCategory(category);
  const role = normalizeOperationalRole(userRole).toLowerCase();

  if (isExecutiveRole(role, undefined, canonicalCategory)) {
    return true;
  }

  // Consult unified size-aware role catalog first
  const roleDef = getRoleDefinition(canonicalCategory, role);
  if (roleDef) {
    return Boolean(roleDef.isExecutive || roleDef.canAccessStaff);
  }

  // Fallback for legacy unmapped titles
  const legacyAllowedByCategory: Record<string, string[]> = {
    membership_session: ['club_manager', 'branch_manager'],
    appointment_service: ['salon_manager', 'branch_director'],
    pos_inventory: ['shift_supervisor', 'branch_manager'],
    education_cohort: ['pedagogical_coordinator', 'campus_director'],
    project_milestone: ['manager', 'agencydirector', 'projectmanager', 'directeur_agence', 'chef_projet', 'direction', 'rh', 'account_director'],
    medical_clinic: ['manager', 'doctor', 'medecinchef', 'medecin_chef', 'cadre_sante', 'surveillant_general', 'branch_medical_director'],
    auto_garage: ['manager', 'chefatelier', 'chef_atelier', 'responsable_service', 'branch_manager'],
    real_estate: ['manager', 'director', 'directeur_agence', 'directeur_commercial', 'commercial_director', 'branch_director', 'direction'],
    manufacturing_production: ['manager', 'productionmanager', 'chefproduction', 'responsable_production', 'chef_atelier', 'plant_director'],
    legal_accounting: ['partner', 'associate', 'avocat_associe', 'notaire_titulaire', 'expert_comptable', 'managing_partner', 'premier_clerc'],
    logistics_delivery: ['manager', 'fleetmanager', 'dispatcher', 'dispatcher_desk', 'responsable_flotte', 'chef_quai', 'wilaya_hub_manager', 'fleet_manager'],
    construction_contractor: ['manager', 'conducteurtravaux', 'chefchantier', 'conducteur_travaux', 'chef_chantier', 'conducteur', 'directeur_travaux'],
    agriculture_farming: ['manager', 'chefexploitation', 'chefculture', 'chef_exploitation', 'chef_culture', 'regisseur', 'regisseur_domaine'],
    trading_commercial: ['manager', 'directeurcommercial', 'directeur_commercial', 'responsable_depot', 'chef_ventes', 'branch_depot_manager'],
    rental_booking: ['manager', 'booking_manager', 'regisseur_general', 'coordinateur_site', 'branch_manager'],
  };

  const allowedRoles = legacyAllowedByCategory[canonicalCategory] || [];
  return allowedRoles.some((r) => role === r || role.replace(/[^a-z0-9]/g, '') === r.replace(/[^a-z0-9]/g, ''));
}

/**
 * Checks if the current viewer is authorized to create or edit staff members.
 */
export function canCreateStaff(category: BusinessCategory | string, userRole: string | undefined): boolean {
  if (!userRole) return false;
  const canonicalCategory = normalizeBusinessCategory(category);
  const role = normalizeOperationalRole(userRole).toLowerCase();

  if (isExecutiveRole(role, undefined, canonicalCategory)) {
    return true;
  }

  const roleDef = getRoleDefinition(canonicalCategory, role);
  if (roleDef) {
    return Boolean(roleDef.isExecutive || roleDef.canCreateStaff);
  }

  const legacyCreationRolesByCategory: Record<string, string[]> = {
    project_milestone: ['manager', 'agencydirector', 'projectmanager', 'directeur_agence', 'chef_projet', 'direction', 'rh'],
    medical_clinic: ['manager', 'doctor', 'medecinchef', 'medecin_chef', 'branch_medical_director'],
    auto_garage: ['manager', 'chefatelier', 'chef_atelier', 'branch_manager'],
    real_estate: ['manager', 'director', 'directeur_agence', 'directeur_commercial', 'commercial_director', 'branch_director', 'direction'],
    manufacturing_production: ['manager', 'productionmanager', 'chefproduction', 'responsable_production', 'chef_atelier', 'plant_director'],
    legal_accounting: ['partner', 'associate', 'avocat_associe', 'notaire_titulaire', 'expert_comptable', 'managing_partner'],
    logistics_delivery: ['manager', 'fleetmanager', 'dispatcher', 'dispatcher_desk', 'responsable_flotte', 'chef_quai', 'wilaya_hub_manager'],
    construction_contractor: ['manager', 'conducteurtravaux', 'conducteur_travaux', 'conducteur', 'directeur_travaux'],
    agriculture_farming: ['manager', 'chefexploitation', 'chefculture', 'chef_exploitation', 'chef_culture', 'regisseur', 'regisseur_domaine'],
    trading_commercial: ['manager', 'directeurcommercial', 'directeur_commercial', 'branch_depot_manager'],
    rental_booking: ['manager', 'booking_manager', 'regisseur_general', 'branch_manager'],
  };

  const allowed = legacyCreationRolesByCategory[canonicalCategory] || [];
  return allowed.some((r) => role === r || role.replace(/[^a-z0-9]/g, '') === r.replace(/[^a-z0-9]/g, ''));
}

/**
 * Resolves the effective active user role by taking into account category-specific switcher states.
 * Least-privilege fail-closed: missing currentUser / unset role NEVER escalates to Owner / Gerant / Direction.
 */
export function getEffectiveUserRole(
  category: BusinessCategory | string,
  state: {
    currentUser?: { role?: string } | null;
    activePmRole?: string;
    activeGarageRole?: string;
    activeRealEstateRole?: string;
    activeManufacturingRole?: string;
    activeLegalRole?: string;
    activeLogisticsRole?: string;
    activeContractorRole?: string;
    activeAgriRole?: string;
    activeMembershipRole?: string;
    activeAppointmentRole?: string;
    activePosRole?: string;
    activeEducationRole?: string;
    activeTradingRole?: string;
    activeMedicalRole?: string;
    activeRentalRole?: string;
    activeFreelanceRole?: string;
  }
): string {
  const canonicalCategory = normalizeBusinessCategory(category);
  const defaultOpRole = getDefaultOperationalRoleKey(canonicalCategory);
  const hasAuthenticatedUser = Boolean(state.currentUser);
  const rawUserRole = normalizeOperationalRole(state.currentUser?.role) || '';
  const isLegacyUserStaff =
    !rawUserRole ||
    rawUserRole.toLowerCase() === 'staff' ||
    rawUserRole.toLowerCase() === 'employee';
  const userRole = isLegacyUserStaff ? '' : rawUserRole;
  const nonExecUserRole =
    userRole && !isExecutiveRole(userRole, undefined, canonicalCategory) ? userRole : '';
  const unauthenticatedOrDefault = hasAuthenticatedUser ? defaultOpRole : 'Staff';

  const resolveDualSwitcher = (switcherVal: string | undefined): string => {
    const val = (switcherVal || '').trim();
    if (!val) return userRole || unauthenticatedOrDefault;
    const lower = val.toLowerCase();
    if (lower === 'owner') return userRole || 'Owner';
    if (lower === 'staff' || lower === 'employee') return nonExecUserRole || defaultOpRole;
    return normalizeOperationalRole(val);
  };

  const resolveStandardSwitcher = (switcherVal: string | undefined): string => {
    const val = (switcherVal || '').trim();
    if (!val) return userRole || unauthenticatedOrDefault;
    const lower = val.toLowerCase();
    if (lower === 'staff' || lower === 'employee') return nonExecUserRole || defaultOpRole;
    return normalizeOperationalRole(val);
  };

  switch (canonicalCategory) {
    case 'membership_session':
      return resolveDualSwitcher(state.activeMembershipRole);
    case 'appointment_service':
      return resolveDualSwitcher(state.activeAppointmentRole);
    case 'pos_inventory':
      return resolveDualSwitcher(state.activePosRole);
    case 'education_cohort':
      return resolveDualSwitcher(state.activeEducationRole);
    case 'auto_garage':
      return resolveStandardSwitcher(state.activeGarageRole);
    case 'construction_contractor':
      return resolveStandardSwitcher(state.activeContractorRole);
    case 'logistics_delivery':
      return resolveStandardSwitcher(state.activeLogisticsRole);
    case 'manufacturing_production':
      return resolveStandardSwitcher(state.activeManufacturingRole);
    case 'agriculture_farming':
      return resolveStandardSwitcher(state.activeAgriRole);
    case 'legal_accounting':
      return resolveStandardSwitcher(state.activeLegalRole);
    case 'real_estate':
      return resolveStandardSwitcher(state.activeRealEstateRole);
    case 'project_milestone':
      return resolveStandardSwitcher(state.activePmRole);
    case 'trading_commercial':
      return resolveStandardSwitcher(state.activeTradingRole);
    case 'medical_clinic':
      return resolveStandardSwitcher(state.activeMedicalRole);
    case 'rental_booking':
      return resolveStandardSwitcher(state.activeRentalRole);
    case 'freelance_solo':
      return resolveStandardSwitcher(state.activeFreelanceRole);
    default:
      return userRole || unauthenticatedOrDefault;
  }
}

/**
 * Checks if the current viewer is authorized to view confidential compensation and bank data (Salary, CCP).
 * Redacted for team managers/leads — visible only to Primary Facility Owners & Executives.
 */
export function canViewSensitivePayroll(
  userRole: string | undefined,
  category?: BusinessCategory | string
): boolean {
  if (!userRole) return false;
  if (isExecutiveRole(userRole, undefined, category)) return true;
  if (category) {
    const canonicalCategory = normalizeBusinessCategory(category);
    const roleDef = getRoleDefinition(canonicalCategory, userRole);
    if (roleDef?.canViewPayroll) return true;
  }
  return false;
}

/**
 * Category-specific performance score presets and labels.
 */
export function getCategoryPerformanceMetricLabel(category: BusinessCategory | string): {
  labelFr: string;
  labelEn: string;
  labelAr: string;
  unit: string;
} {
  const canonicalCategory = normalizeBusinessCategory(category);
  switch (canonicalCategory) {
    case 'medical_clinic':
      return { labelFr: 'Consultations', labelEn: 'Consultations', labelAr: 'الاستشارات', unit: 'visits' };
    case 'auto_garage':
      return { labelFr: 'Réparations', labelEn: 'Repairs', labelAr: 'التصليحات', unit: 'jobs' };
    case 'construction_contractor':
      return { labelFr: 'Avancement', labelEn: 'Progress', labelAr: 'الإنجاز', unit: '%' };
    case 'logistics_delivery':
      return { labelFr: 'Livraisons', labelEn: 'Deliveries', labelAr: 'التسليم', unit: '%' };
    case 'manufacturing_production':
      return { labelFr: 'Rendement', labelEn: 'Efficiency', labelAr: 'الكفاءة', unit: '%' };
    case 'trading_commercial':
      return { labelFr: 'Ventes', labelEn: 'Sales', labelAr: 'المبيعات', unit: 'DZD' };
    case 'real_estate':
      return { labelFr: 'Visites', labelEn: 'Visits', labelAr: 'الزيارات', unit: 'visits' };
    case 'project_milestone':
      return { labelFr: 'Livrables', labelEn: 'Deliverables', labelAr: 'التسليمات', unit: 'tasks' };
    case 'appointment_service':
      return { labelFr: 'Prestations', labelEn: 'Services', labelAr: 'الخدمات', unit: 'jobs' };
    case 'education_cohort':
      return { labelFr: 'Cours', labelEn: 'Classes', labelAr: 'الحصص', unit: 'h' };
    case 'agriculture_farming':
      return { labelFr: 'Rendement', labelEn: 'Yield', labelAr: 'الإنتاج', unit: 'ha' };
    case 'legal_accounting':
      return { labelFr: 'Dossiers', labelEn: 'Cases', labelAr: 'الملفات', unit: 'files' };
    case 'pos_inventory':
      return { labelFr: 'Ventes', labelEn: 'Sales', labelAr: 'المبيعات', unit: 'tkt/h' };
    case 'membership_session':
    default:
      return { labelFr: 'Séances', labelEn: 'Sessions', labelAr: 'الحصص', unit: 'sessions' };
  }
}

export interface StaffAttendanceScoreInput {
  staffId?: string;
  date?: string;
  timestamp?: string;
  type?: 'in' | 'out';
  dayStatus?:
    | 'present'
    | 'late'
    | 'half_day'
    | 'absent_justified'
    | 'absent_unjustified'
    | 'vacation'
    | 'rest';
  lateMinutes?: number;
}

/**
 * Computes a transparent attendance/punctuality percentage (0-100) from real recorded logs.
 * Returns null when no qualifying attendance records exist — never returns a fabricated default.
 */
export function computeStaffAttendanceScore(
  staffId: string,
  globalLogs: StaffAttendanceScoreInput[] = [],
  nestedLogs: StaffAttendanceScoreInput[] = []
): number | null {
  const fromGlobal = globalLogs.filter((l) => l.staffId === staffId);
  const source = fromGlobal.length > 0 ? fromGlobal : nestedLogs;
  if (source.length === 0) return null;

  const byDay = new Map<string, number>();
  for (const log of source) {
    const dayKey = (log.date || (log.timestamp ? log.timestamp.slice(0, 10) : '')).trim();
    if (!dayKey) continue;

    if (log.dayStatus === 'vacation' || log.dayStatus === 'rest') {
      continue;
    }

    let weight = 1;
    if (log.dayStatus === 'absent_unjustified') weight = 0;
    else if (log.dayStatus === 'absent_justified') weight = 0.5;
    else if (log.dayStatus === 'half_day') weight = 0.5;
    else if (log.dayStatus === 'late' || (log.lateMinutes != null && log.lateMinutes > 0)) weight = 0.75;
    else if (log.dayStatus === 'present' || log.type === 'in' || log.type === 'out') weight = 1;
    else continue;

    const existing = byDay.get(dayKey);
    if (existing === undefined || weight < existing) {
      byDay.set(dayKey, weight);
    }
  }

  if (byDay.size === 0) return null;
  let sum = 0;
  byDay.forEach((v) => {
    sum += v;
  });
  return Math.round((sum / byDay.size) * 100);
}

