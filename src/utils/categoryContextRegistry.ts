import {
  AtriumTask,
  AutomationRule,
  AutomationRunLog,
  BusinessCategory,
  NotificationChannel,
  NotificationKind,
  NotificationPreferenceItem,
  NotificationPreset,
  PosTradeVariant,
  SiteDraftContent,
  SiteSocialLinks,
  StaffMember,
  SupportedLanguage,
  TaskLinkType,
  TaskPriority,
  TaskTypePreset,
  WebsiteSubmissionKind,
  WorkweekMode,
} from '../types/index';
import { ALGERIAN_WILAYAS } from './algerianWilayas';
import { dzdToCentimes } from './money';
import { canAccessRoute, resolveSemanticRoute, type RolePermissionState } from './routePermissions';
import { normalizeBusinessCategory } from './staffRules';

export const ALGERIA_TIMEZONE = 'Africa/Algiers';

// ============================================================================
// 1. CANONICAL TASK LINK RESOLUTION & RBAC JUMP MATRIX (16 VERTICALS)
// ============================================================================

export interface TaskLinkMeta {
  linkType: TaskLinkType;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  categories: BusinessCategory[];
}

export const TASK_LINK_REGISTRY: readonly TaskLinkMeta[] = [
  { linkType: 'member', labelEn: 'Member / Client', labelFr: 'Membre / Client', labelAr: 'عضو / عميل', categories: ['membership_session', 'appointment_service', 'pos_inventory', 'education_cohort', 'freelance_solo', 'rental_booking', 'trading_commercial', 'medical_clinic', 'auto_garage', 'real_estate', 'manufacturing_production', 'legal_accounting', 'logistics_delivery', 'construction_contractor', 'agriculture_farming', 'project_milestone'] },
  { linkType: 'invoice', labelEn: 'Invoice / Payment', labelFr: 'Facture / Paiement', labelAr: 'فاتورة / دفعة', categories: ['freelance_solo', 'trading_commercial', 'pos_inventory', 'legal_accounting', 'construction_contractor', 'project_milestone', 'medical_clinic', 'auto_garage', 'real_estate'] },
  { linkType: 'appointment', labelEn: 'Appointment', labelFr: 'Rendez-vous', labelAr: 'موعد', categories: ['appointment_service', 'medical_clinic'] },
  { linkType: 'patient_appointment', labelEn: 'Patient Slot', labelFr: 'Consultation Patient', labelAr: 'موعد مريض', categories: ['medical_clinic'] },
  { linkType: 'work_order', labelEn: 'Repair Order', labelFr: 'Ordre de Réparation', labelAr: 'أمر إصلاح', categories: ['auto_garage'] },
  { linkType: 'parcel', labelEn: 'Shipment / Parcel', labelFr: 'Colis / Expédition', labelAr: 'طرد / شحنة', categories: ['logistics_delivery'] },
  { linkType: 'decompte', labelEn: 'Site / Décompte', labelFr: 'Chantier / Décompte', labelAr: 'ورشة / كشف حساب', categories: ['construction_contractor'] },
  { linkType: 'legal_matter', labelEn: 'Dossier / Hearing', labelFr: 'Dossier / Audience', labelAr: 'ملف / جلسة', categories: ['legal_accounting'] },
  { linkType: 'harvest_batch', labelEn: 'Farm Cycle / Batch', labelFr: 'Cycle / Lot Agricole', labelAr: 'دورة / دفعة زراعية', categories: ['agriculture_farming'] },
  { linkType: 'rental_booking', labelEn: 'Rental Booking', labelFr: 'Réservation Salle/Bien', labelAr: 'حجز قاعة/معدات', categories: ['rental_booking'] },
  { linkType: 'student_admission', labelEn: 'Admission / Cohort', labelFr: 'Inscription / Cohorte', labelAr: 'تسجيل / فوج', categories: ['education_cohort'] },
  { linkType: 'commercial_doc', labelEn: 'Quote / BL / Order', labelFr: 'Devis / BL / Commande', labelAr: 'عرض سعر / وصل تسليم', categories: ['trading_commercial'] },
  { linkType: 're_mandate', labelEn: 'Mandate / Property', labelFr: 'Mandat / Bien Immobilier', labelAr: 'تفويض / عقار', categories: ['real_estate'] },
  { linkType: 'mfg_order', labelEn: 'Production Order', labelFr: 'Ordre de Fabrication', labelAr: 'أمر تصنيع', categories: ['manufacturing_production'] },
  { linkType: 'project_deliverable', labelEn: 'Project / Deliverable', labelFr: 'Projet / Livrable', labelAr: 'مشروع / تسليم', categories: ['project_milestone'] },
  { linkType: 'pos_order', labelEn: 'Counter Order', labelFr: 'Commande Caisse', labelAr: 'طلب نقطة بيع', categories: ['pos_inventory'] },
  { linkType: 'site_submission', labelEn: 'Website Request', labelFr: 'Demande Site Web', labelAr: 'طلب الموقع', categories: ['membership_session', 'appointment_service', 'pos_inventory', 'project_milestone', 'rental_booking', 'education_cohort', 'freelance_solo', 'trading_commercial', 'medical_clinic', 'auto_garage', 'real_estate', 'manufacturing_production', 'legal_accounting', 'logistics_delivery', 'construction_contractor', 'agriculture_farming'] },
];

export function resolveTaskTargetScreen(
  category: BusinessCategory | string,
  linkType?: TaskLinkType | null
): string {
  const cat = normalizeBusinessCategory(category);
  if (!linkType) return cat === 'trading_commercial' ? 'trading_dashboard' : cat === 'project_milestone' ? 'pm_dir_dashboard' : 'dashboard';
  if (linkType === 'site_submission') return 'website';
  if (cat === 'project_milestone') {
    if (linkType === 'invoice') return 'pm_rh_talents';
    if (linkType === 'member') return 'clients';
    return 'pm_cp_projects';
  }
  switch (linkType) {
    case 'member':
      return cat === 'pos_inventory' ? 'clients' : cat === 'trading_commercial' ? 'trading_directory' : 'members';
    case 'invoice':
      return resolveSemanticRoute(cat, {}, 'finance');
    case 'appointment':
    case 'patient_appointment':
      return cat === 'medical_clinic' ? 'agenda' : 'scheduler';
    case 'work_order':
    case 'parcel':
    case 'decompte':
    case 'rental_booking':
    case 'mfg_order':
      return 'scheduler';
    case 'legal_matter':
    case 'student_admission':
    case 'pos_order':
      return 'registrations';
    case 'commercial_doc':
      return 'trading_sales';
    case 're_mandate':
      return 'realestate_mandates';
    case 'harvest_batch':
      return 'registrations';
    case 'project_deliverable':
      return 'pm_cp_projects';
    default:
      return 'dashboard';
  }
}

export function canJumpToTaskLink(
  category: BusinessCategory | string,
  permState: RolePermissionState,
  linkType?: TaskLinkType | null
): { allowed: boolean; targetScreen: string } {
  const targetScreen = resolveTaskTargetScreen(category, linkType);
  if (!linkType) return { allowed: false, targetScreen };
  return {
    allowed: canAccessRoute(category, permState, targetScreen),
    targetScreen,
  };
}

// ============================================================================
// 2. WORKWEEK, STATUTORY/HIJRI HOLIDAYS & AFRICA/ALGIERS RECURRENCE ENGINE
// ============================================================================

export function getDefaultWorkweekMode(category: BusinessCategory | string): WorkweekMode {
  const cat = normalizeBusinessCategory(category);
  if (
    cat === 'membership_session' ||
    cat === 'pos_inventory' ||
    cat === 'rental_booking' ||
    cat === 'agriculture_farming'
  ) {
    return 'seven_days';
  }
  if (
    cat === 'freelance_solo' ||
    cat === 'trading_commercial' ||
    cat === 'legal_accounting' ||
    cat === 'project_milestone'
  ) {
    return 'sun_thu';
  }
  return 'sat_thu';
}

export const DEFAULT_ALGERIAN_FIXED_HOLIDAYS: readonly string[] = [
  '01-01', // New Year
  '01-12', // Yennayer
  '05-01', // Labour Day
  '07-05', // Independence Day
  '11-01', // Revolution Day
];

export function toAlgiersDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ALGERIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function getAlgiersWeekday(date: Date): number {
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: ALGERIA_TIMEZONE,
    weekday: 'short',
  }).format(date);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[short] ?? date.getUTCDay();
}

export function isWeekendDayForMode(date: Date, mode: WorkweekMode): boolean {
  const wd = getAlgiersWeekday(date);
  if (mode === 'seven_days') return false;
  if (mode === 'sat_thu') return wd === 5; // Friday off
  return wd === 5 || wd === 6; // Friday + Saturday off (Sun-Thu administrative)
}

export function isHolidayDate(
  date: Date,
  customHolidayIsoDates: string[] = []
): boolean {
  const iso = toAlgiersDateString(date);
  const mmdd = iso.slice(5);
  if (DEFAULT_ALGERIAN_FIXED_HOLIDAYS.includes(mmdd)) return true;
  return customHolidayIsoDates.includes(iso);
}

export function computeNextRecurrenceDate(params: {
  fromIso: string;
  intervalDays: number;
  workweekMode: WorkweekMode;
  skipWeekends: boolean;
  skipHolidays: boolean;
  customHolidayIsoDates?: string[];
}): string {
  const base = new Date(params.fromIso);
  const stepDays = Math.max(1, Math.round(params.intervalDays || 1));
  const candidate = new Date(base.getTime() + stepDays * 86_400_000);
  let guard = 0;
  while (guard < 30) {
    const weekendHit = params.skipWeekends && isWeekendDayForMode(candidate, params.workweekMode);
    const holidayHit =
      params.skipHolidays && isHolidayDate(candidate, params.customHolidayIsoDates || []);
    if (!weekendHit && !holidayHit) break;
    candidate.setUTCDate(candidate.getUTCDate() + 1);
    guard += 1;
  }
  return candidate.toISOString();
}

// ============================================================================
// 3. CATEGORY-AWARE TASK PRESETS & ROUTINE CHECKLISTS (ALL 16 VERTICALS)
// ============================================================================

const CATEGORY_PRESET_SPECS: Record<
  BusinessCategory,
  {
    routineKey: string;
    routineEn: string;
    routineFr: string;
    routineAr: string;
    routineItems: string[];
    followKey: string;
    followEn: string;
    followFr: string;
    followAr: string;
    followItems: string[];
  }
> = {
  membership_session: {
    routineKey: 'opening_checklist',
    routineEn: 'Club Opening & Closing Routine',
    routineFr: 'Routine ouverture & fermeture club',
    routineAr: 'روتين افتتاح وإغلاق النادي',
    routineItems: ['Inspect floor & cardio machines', 'Verify turnstile / QR badge scanner', 'Check locker rooms & towel stock'],
    followKey: 'renewal_call',
    followEn: 'Expiring Membership Follow-up',
    followFr: 'Relance abonnement expirant',
    followAr: 'متابعة تجديد الاشتراك',
    followItems: ['Review subscription balance', 'Contact member by phone or WhatsApp'],
  },
  appointment_service: {
    routineKey: 'opening_hygiene',
    routineEn: 'Salon Opening & Station Hygiene',
    routineFr: 'Ouverture & hygiène postes salon',
    routineAr: 'افتتاح وتعقيم محطات الصالون',
    routineItems: ['Sterilize stations and instruments', 'Confirm today client appointments', 'Verify cash register float'],
    followKey: 'confirm_booking',
    followEn: 'Appointment Confirmation',
    followFr: 'Confirmation rendez-vous client',
    followAr: 'تأكيد موعد العميل',
    followItems: ['Confirm stylist slot & deposit'],
  },
  pos_inventory: {
    routineKey: 'cash_closing',
    routineEn: 'Register Opening & Z-Closure',
    routineFr: 'Ouverture caisse & clôture Z',
    routineAr: 'فتح الصندوق وإغلاق اليومية',
    routineItems: ['Count opening cash float', 'Verify cold display & shelf prices', 'Reconcile end-of-day Z-report'],
    followKey: 'low_stock_restock',
    followEn: 'Low Stock Restock',
    followFr: 'Réapprovisionnement stock bas',
    followAr: 'إعادة تموين المخزون المنخفض',
    followItems: ['Check physical shelf quantity', 'Notify supplier or warehouse'],
  },
  project_milestone: {
    routineKey: 'studio_daily_sync',
    routineEn: 'Production Daily Standup Checklist',
    routineFr: 'Routine quotidienne studio & brief',
    routineAr: 'روتين متابعة المشاريع اليومي',
    routineItems: ['Review blocking deliverables', 'Verify crew attendance & equipment kit'],
    followKey: 'deliverable_review',
    followEn: 'Deliverable BAT / Milestone Review',
    followFr: 'Contrôle livrable & validation BAT',
    followAr: 'مراجعة التسليم والمرحلة',
    followItems: ['Verify brief alignment', 'Obtain client or direction sign-off'],
  },
  rental_booking: {
    routineKey: 'turnaround_check',
    routineEn: 'Venue / Asset Turnaround Routine',
    routineFr: 'Préparation & remise salle/matériel',
    routineAr: 'تجهيز وتسليم القاعة أو المعدات',
    routineItems: ['Inspect cleanliness & equipment inventory', 'Verify security deposit & contract'],
    followKey: 'deposit_settlement',
    followEn: 'Deposit Return & Condition Check',
    followFr: 'Restitution caution & état des lieux',
    followAr: 'مراجعة الضمان وحالة الاستلام',
    followItems: ['Complete check-out checklist'],
  },
  education_cohort: {
    routineKey: 'campus_opening',
    routineEn: 'Campus Rooms & Roll-Call Prep',
    routineFr: 'Ouverture salles & préparation appels',
    routineAr: 'تجهيز القاعات وقوائم الحضور',
    routineItems: ['Check projector & whiteboard markers', 'Publish today cohort timetable'],
    followKey: 'attendance_follow_up',
    followEn: 'Absence & Tuition Follow-up',
    followFr: 'Suivi absence & frais de scolarité',
    followAr: 'متابعة الغياب والأقساط',
    followItems: ['Contact parent or trainee'],
  },
  freelance_solo: {
    routineKey: 'weekly_admin_wrap',
    routineEn: 'Weekly Billing & Deliverable Wrap',
    routineFr: 'Point hebdomadaire livrables & factures',
    routineAr: 'المراجعة الأسبوعية للتسليمات والفواتير',
    routineItems: ['Export billable timer logs', 'Review upcoming proposal deadlines'],
    followKey: 'invoice_chase',
    followEn: 'Unpaid Invoice Follow-up',
    followFr: 'Relance facture échue',
    followAr: 'متابعة فاتورة مستحقة',
    followItems: ['Send polite payment reminder'],
  },
  trading_commercial: {
    routineKey: 'dispatch_closing',
    routineEn: 'Warehouse BL & Credit Closing',
    routineFr: 'Contrôle BL & plafonds crédit',
    routineAr: 'مراقبة وصولات التسليم وسقف الائتمان',
    routineItems: ['Match Bon de Livraison against loaded pallets', 'Check overdue client cheques'],
    followKey: 'quote_follow_up',
    followEn: 'Proforma & Order Follow-up',
    followFr: 'Suivi devis proforma & commande',
    followAr: 'متابعة عرض الأسعار والطلب',
    followItems: ['Confirm stock allocation & delivery wilaya'],
  },
  medical_clinic: {
    routineKey: 'sterilization_check',
    routineEn: 'Clinic Sterilization & Intake Prep',
    routineFr: 'Stérilisation & ouverture cabinet',
    routineAr: 'تعقيم وتجهيز العيادة',
    routineItems: ['Log autoclave sterilization cycle', 'Verify exam rooms & consumables stock'],
    followKey: 'intake_confirm',
    followEn: 'Patient Slot Confirmation',
    followFr: 'Confirmation rendez-vous patient',
    followAr: 'تأكيد موعد المريض',
    followItems: ['Confirm attendance slot (no clinical details in alerts)'],
  },
  auto_garage: {
    routineKey: 'bay_safety_check',
    routineEn: 'Workshop Bay Opening & Lift Safety',
    routineFr: 'Ouverture atelier & sécurité ponts',
    routineAr: 'افتتاح الورشة وفحص الرافعات',
    routineItems: ['Inspect hydraulic lifts & compressed air', 'Verify open OR parts allocation'],
    followKey: 'or_approval_call',
    followEn: 'Repair Quote Client Approval',
    followFr: 'Accord client devis réparation',
    followAr: 'موافقة العميل على تكلفة الإصلاح',
    followItems: ['Share itemized estimate with vehicle owner'],
  },
  real_estate: {
    routineKey: 'agency_keys_audit',
    routineEn: 'Agency Keys & Mandate Desk Check',
    routineFr: 'Contrôle clés & mandats agence',
    routineAr: 'مراقبة المفاتيح وتفويضات الوكالة',
    routineItems: ['Verify signed-out viewing keys', 'Review expiring residential leases'],
    followKey: 'viewing_prep',
    followEn: 'Property Viewing Preparation',
    followFr: 'Préparation visite & fiche bien',
    followAr: 'تحضير معاينة العقار',
    followItems: ['Confirm owner/prospect time slot'],
  },
  manufacturing_production: {
    routineKey: 'shift_qc_round',
    routineEn: 'Line Startup, PPE & QC Round',
    routineFr: 'Démarrage ligne, EPI & contrôle QC',
    routineAr: 'تشغيل خط الإنتاج وفحص الجودة',
    routineItems: ['Check operator PPE & emergency stops', 'Log first-piece QC tolerances'],
    followKey: 'raw_material_reorder',
    followEn: 'Raw Material Replenishment',
    followFr: 'Réapprovisionnement matière première',
    followAr: 'تموين المواد الأولية',
    followItems: ['Check lot batch traceability'],
  },
  legal_accounting: {
    routineKey: 'chambers_morning_check',
    routineEn: 'Chambers Hearing & Filing Review',
    routineFr: 'Point matinal audiences & dépôts',
    routineAr: 'المراجعة الصباحية للجلسات والملفات',
    routineItems: ['Check today hearing roll & court rooms', 'Confirm fiscal/CPCA statutory deadlines'],
    followKey: 'cpca_deadline_prep',
    followEn: 'Statutory Deadline Filing',
    followFr: 'Préparation délai légal / CPCA',
    followAr: 'تحضير أجل قانوني أو ضريبي',
    followItems: ['Prepare dossier file and notify partner (non-confidential alert)'],
  },
  logistics_delivery: {
    routineKey: 'hub_dispatch_closing',
    routineEn: 'Hub Dispatch & Driver COD Closing',
    routineFr: 'Départ tournée & clôture COD',
    routineAr: 'انطلاق التوزيع وإغلاق التحصيل',
    routineItems: ['Scan outbound manifest bags', 'Reconcile driver COD cash remittances'],
    followKey: 'failed_delivery_retry',
    followEn: 'Undelivered Parcel Follow-up',
    followFr: 'Relance colis non livré',
    followAr: 'متابعة طرد قيد الانتظار',
    followItems: ['Confirm recipient address & re-dispatch window'],
  },
  construction_contractor: {
    routineKey: 'site_hse_round',
    routineEn: 'Site HSE Safety & Daily Log',
    routineFr: 'Ronde sécurité HSE & journal chantier',
    routineAr: 'جولة السلامة المهنية ويومية الورشة',
    routineItems: ['Verify worker PPE (helmets, harnesses)', 'Record concrete curing / daily manpower'],
    followKey: 'decompte_milestone',
    followEn: 'Décompte & Requisition Check',
    followFr: 'Suivi décompte & bon de commande',
    followAr: 'متابعة كشف الحساب وطلب المواد',
    followItems: ['Verify quantities with conducteur travaux'],
  },
  agriculture_farming: {
    routineKey: 'cold_storage_round',
    routineEn: 'Cold Chamber & Irrigation Round',
    routineFr: 'Contrôle chambre froide & irrigation',
    routineAr: 'فحص غرف التبريد وجدول السقي',
    routineItems: ['Record cold storage temperatures', 'Inspect ANRH borehole & valve schedules'],
    followKey: 'harvest_logistics',
    followEn: 'Harvest Packing & Wholesale Prep',
    followFr: 'Préparation récolte & expédition gros',
    followAr: 'تحضير الجني وتسويق الجملة',
    followItems: ['Weigh harvest lot and confirm crates'],
  },
};

export function getTaskPresetsForCategory(category: BusinessCategory | string): TaskTypePreset[] {
  const cat = normalizeBusinessCategory(category) as BusinessCategory;
  const spec = CATEGORY_PRESET_SPECS[cat];
  const workweek = getDefaultWorkweekMode(cat);
  return [
    {
      id: `preset_${cat}_${spec.routineKey}`,
      businessId: null,
      context: cat,
      key: spec.routineKey,
      kind: 'routine_checklist',
      labelEn: spec.routineEn,
      labelFr: spec.routineFr,
      labelAr: spec.routineAr,
      defaultPriority: 'high',
      workweekMode: workweek,
      defaultChecklist: spec.routineItems.map((label) => ({ label })),
      defaultDueHours: 8,
      notifyLeadMinutes: 30,
      isSystem: true,
    },
    {
      id: `preset_${cat}_${spec.followKey}`,
      businessId: null,
      context: cat,
      key: spec.followKey,
      kind: 'follow_up',
      labelEn: spec.followEn,
      labelFr: spec.followFr,
      labelAr: spec.followAr,
      defaultPriority: 'normal',
      workweekMode: workweek,
      defaultChecklist: spec.followItems.map((label) => ({ label })),
      defaultDueHours: 24,
      notifyLeadMinutes: 60,
      isSystem: true,
    },
  ];
}

// ============================================================================
// 4. ROUTINE CHECKLIST COMPLETION & NEUTRAL COUNTS (ZERO STAFF RANKINGS)
// ============================================================================

export function computeChecklistCompletionRate(tasks: AtriumTask[]): {
  totalChecklistItems: number;
  completedChecklistItems: number;
  completionRatePct: number;
  completedRoutines: number;
  totalRoutines: number;
} {
  const routines = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.kind === 'routine_checklist');
  let totalItems = 0;
  let completedItems = 0;
  let completedRoutines = 0;
  for (const r of routines) {
    if (r.checklist.length > 0) {
      totalItems += r.checklist.length;
      completedItems += r.checklist.filter((c) => c.done).length;
    } else {
      totalItems += 1;
      if (r.status === 'done') completedItems += 1;
    }
    if (r.status === 'done') completedRoutines += 1;
  }
  const rate = totalItems === 0 ? 100 : Math.round((completedItems / totalItems) * 100);
  return {
    totalChecklistItems: totalItems,
    completedChecklistItems: completedItems,
    completionRatePct: rate,
    completedRoutines,
    totalRoutines: routines.length,
  };
}

export function computeNeutralTaskCounts(tasks: AtriumTask[], now: Date = new Date()) {
  const active = tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const nowMs = now.getTime();
  const todayStr = toAlgiersDateString(now);

  let open = 0;
  let blocked = 0;
  let waitingExternal = 0;
  let overdue = 0;
  let dueToday = 0;
  let completedToday = 0;
  let reassignmentRequired = 0;

  for (const task of active) {
    if (task.status === 'done') {
      if (task.completedAt && toAlgiersDateString(new Date(task.completedAt)) === todayStr) {
        completedToday += 1;
      }
      continue;
    }
    if (task.status === 'cancelled') continue;

    open += 1;
    if (task.status === 'blocked') blocked += 1;
    if (task.status === 'waiting_external') waitingExternal += 1;
    if (task.reassignmentRequired) reassignmentRequired += 1;

    if (task.dueAt) {
      const dueDate = new Date(task.dueAt);
      if (dueDate.getTime() < nowMs) {
        overdue += 1;
      } else if (toAlgiersDateString(dueDate) === todayStr) {
        dueToday += 1;
      }
    }
  }

  return {
    open,
    blocked,
    waitingExternal,
    overdue,
    dueToday,
    completedToday,
    reassignmentRequired,
  };
}

export function detectTasksNeedingReassignment(
  tasks: AtriumTask[],
  staffList: StaffMember[]
): AtriumTask[] {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  return tasks.filter((t) => {
    if (t.deletedAt || t.archivedAt || t.status === 'done' || t.status === 'cancelled') return false;
    return t.assignees.some((a) => {
      const member = staffMap.get(a.staffId);
      return !member || member.status === 'frozen' || member.status === 'terminated';
    });
  });
}

// ============================================================================
// 5. NOTIFICATION KINDS, PRESETS & REGULATED CATEGORY REDACTION
// ============================================================================

export const NOTIFICATION_KIND_LIST: readonly NotificationKind[] = [
  'task_assigned',
  'task_due_soon',
  'task_overdue',
  'task_comment_mention',
  'task_blocked_or_escalated',
  'routine_checklist_due',
  'site_new_submission',
  'site_new_order',
  'delivery_dead_letter_alert',
  'reward_expiry_notice',
] as const;

export function buildNotificationDefaultsForPreset(
  businessId: string,
  staffId: string,
  preset: Exclude<NotificationPreset, 'custom'>
): NotificationPreferenceItem[] {
  return NOTIFICATION_KIND_LIST.map((kind) => {
    const isCritical =
      kind === 'task_overdue' ||
      kind === 'task_blocked_or_escalated' ||
      kind === 'site_new_order' ||
      kind === 'delivery_dead_letter_alert';

    if (preset === 'minimal') {
      return {
        id: `pref_${staffId}_${kind}`,
        businessId,
        staffId,
        kind,
        inAppEnabled: isCritical || kind === 'task_assigned' || kind === 'task_comment_mention',
        emailEnabled: isCritical,
        webPushEnabled: kind === 'task_overdue' || kind === 'site_new_order',
        preset,
      };
    }

    return {
      id: `pref_${staffId}_${kind}`,
      businessId,
      staffId,
      kind,
      inAppEnabled: true,
      emailEnabled: isCritical || kind === 'site_new_submission' || kind === 'task_assigned',
      webPushEnabled: isCritical || kind === 'task_due_soon' || kind === 'task_comment_mention',
      preset,
    };
  });
}

export function shouldRedactExternalNotificationText(category: BusinessCategory | string): boolean {
  const cat = normalizeBusinessCategory(category);
  return cat === 'medical_clinic' || cat === 'legal_accounting';
}

export function formatNotificationForExternalChannel(params: {
  category: BusinessCategory | string;
  kind: NotificationKind;
  title: string;
  body: string;
  lang: SupportedLanguage;
  channel: NotificationChannel;
}): { title: string; body: string; isSensitiveRedacted: boolean } {
  if (params.channel === 'in_app' || !shouldRedactExternalNotificationText(params.category)) {
    return { title: params.title, body: params.body, isSensitiveRedacted: false };
  }
  const cat = normalizeBusinessCategory(params.category);
  const title =
    params.lang === 'ar'
      ? 'تنبيه جديد في Atrium'
      : params.lang === 'fr'
      ? 'Nouvelle alerte Atrium'
      : 'New Atrium alert';

  const body =
    cat === 'medical_clinic'
      ? params.lang === 'ar'
        ? 'لديكم تحديث في المهام أو المواعيد. افتحوا التطبيق للمعاينة الآمنة.'
        : params.lang === 'fr'
        ? 'Vous avez une mise à jour de tâche ou de demande. Ouvrez Atrium pour consulter en sécurité.'
        : 'You have an updated task or booking request. Open Atrium to view securely.'
      : params.lang === 'ar'
      ? 'لديكم تحديث جديد في المهام أو الطلبات. يرجى فتح المكتب في Atrium.'
      : params.lang === 'fr'
      ? 'Vous avez une mise à jour de dossier ou demande. Ouvrez Atrium pour consulter.'
      : 'You have an updated matter task or client request. Open Atrium to review.';

  return { title, body, isSensitiveRedacted: true };
}

// ============================================================================
// 6. AUTOMATION SAFETY VALVES (DRY-RUN, DAILY CAP, KILL SWITCH, DEDUPE KEY)
// ============================================================================

export function buildTaskDedupeKey(parts: {
  triggerEvent: string;
  linkType?: TaskLinkType;
  linkId?: string;
  periodTag?: string;
}): string {
  return [
    parts.triggerEvent.trim().toLowerCase(),
    parts.linkType || 'general',
    parts.linkId || 'none',
    parts.periodTag || 'active',
  ].join(':');
}

export interface AutomationCandidateInput {
  title: string;
  description?: string;
  linkType?: TaskLinkType;
  linkId?: string;
  linkLabel?: string;
  dedupeKey: string;
}

export function evaluateAutomationRuleWithSafetyValves(params: {
  rule: AutomationRule;
  candidates: AutomationCandidateInput[];
  existingActiveTasks: AtriumTask[];
  now?: Date;
}): {
  mode: AutomationRunLog['mode'];
  eligible: AutomationCandidateInput[];
  createdCount: number;
  skippedDuplicates: number;
  remainingCap: number;
  updatedRunsToday: number;
  todayDate: string;
} {
  const now = params.now || new Date();
  const todayDate = toAlgiersDateString(now);
  const runsToday = params.rule.lastResetDate === todayDate ? params.rule.runsToday : 0;

  if (params.rule.killSwitched || !params.rule.isEnabled) {
    return {
      mode: 'blocked_killswitch',
      eligible: [],
      createdCount: 0,
      skippedDuplicates: 0,
      remainingCap: Math.max(0, params.rule.dailyCap - runsToday),
      updatedRunsToday: runsToday,
      todayDate,
    };
  }

  const activeDedupeKeys = new Set(
    params.existingActiveTasks
      .filter(
        (t) =>
          !t.deletedAt &&
          !t.archivedAt &&
          t.status !== 'done' &&
          t.status !== 'cancelled' &&
          Boolean(t.dedupeKey)
      )
      .map((t) => t.dedupeKey as string)
  );

  const uniqueCandidates: AutomationCandidateInput[] = [];
  let skippedDuplicates = 0;
  for (const cand of params.candidates) {
    if (activeDedupeKeys.has(cand.dedupeKey)) {
      skippedDuplicates += 1;
      continue;
    }
    activeDedupeKeys.add(cand.dedupeKey);
    uniqueCandidates.push(cand);
  }

  const remainingCap = Math.max(0, params.rule.dailyCap - runsToday);
  if (remainingCap === 0 && !params.rule.dryRun && uniqueCandidates.length > 0) {
    return {
      mode: 'blocked_cap',
      eligible: [],
      createdCount: 0,
      skippedDuplicates,
      remainingCap: 0,
      updatedRunsToday: runsToday,
      todayDate,
    };
  }

  const capped = uniqueCandidates.slice(0, params.rule.dryRun ? uniqueCandidates.length : remainingCap);
  if (params.rule.dryRun) {
    return {
      mode: 'dry_run',
      eligible: capped,
      createdCount: 0,
      skippedDuplicates,
      remainingCap,
      updatedRunsToday: runsToday,
      todayDate,
    };
  }

  return {
    mode: 'live',
    eligible: capped,
    createdCount: capped.length,
    skippedDuplicates,
    remainingCap: Math.max(0, remainingCap - capped.length),
    updatedRunsToday: runsToday + capped.length,
    todayDate,
  };
}

// ============================================================================
// 7. ALL 16 CATEGORY WEBSITE TEMPLATES, TRADE VARIANTS & SAFE COPY
// ============================================================================

export type WebsiteLayoutVariant =
  | 'athletic_split'
  | 'editorial_salon'
  | 'storefront_grid'
  | 'menu_board'
  | 'portfolio_bento'
  | 'rental_grid'
  | 'academy_syllabus'
  | 'freelance_packages'
  | 'wholesale_matrix'
  | 'clinic_directory'
  | 'garage_workshop'
  | 'real_estate_listings'
  | 'industrial_specs'
  | 'legal_counsel'
  | 'logistics_tracker'
  | 'btp_showcase'
  | 'harvest_market';

export type WebsiteHeroStyle =
  | 'split_feature'
  | 'editorial_center'
  | 'compact_storefront'
  | 'calm_directory';

export type WebsiteFontPairing =
  | 'condensed_sans'
  | 'editorial_serif'
  | 'geometric_sans'
  | 'industrial_mono';

export type WebsiteSurfaceTone =
  | 'warm_paper'
  | 'crisp_white'
  | 'slate_technical'
  | 'calm_mineral';

export interface WebsiteTemplateHighlight {
  titleFr: string;
  titleAr: string;
  metaFr: string;
  metaAr: string;
}

export interface CategoryWebsiteTemplateSpec {
  category: BusinessCategory;
  templateKey: string;
  layoutVariant: WebsiteLayoutVariant;
  heroStyle: WebsiteHeroStyle;
  fontPairing: WebsiteFontPairing;
  surfaceTone: WebsiteSurfaceTone;
  kickerFr: string;
  kickerAr: string;
  catalogHeadingFr: string;
  catalogHeadingAr: string;
  highlightsHeadingFr: string;
  highlightsHeadingAr: string;
  highlights: WebsiteTemplateHighlight[];
  accentHex: string;
  submissionKind: WebsiteSubmissionKind;
  isRegulatedLight: boolean;
  supportsDirectOrder: boolean;
  supportsVariantSwitch: boolean;
  defaultVariant?: PosTradeVariant | string;
  heroTitleFr: string;
  heroTitleAr: string;
  heroSubtitleFr: string;
  heroSubtitleAr: string;
  aboutFr: string;
  aboutAr: string;
  ctaLabelFr: string;
  ctaLabelAr: string;
  sections: string[];
}

export const CATEGORY_WEBSITE_TEMPLATES: Record<BusinessCategory, CategoryWebsiteTemplateSpec> = {
  membership_session: {
    category: 'membership_session',
    templateKey: 'club_fitness_showcase',
    layoutVariant: 'athletic_split',
    heroStyle: 'split_feature',
    fontPairing: 'condensed_sans',
    surfaceTone: 'warm_paper',
    kickerFr: 'Club · Abonnements & Coaching',
    kickerAr: 'نادي · اشتراكات وتأطير',
    catalogHeadingFr: 'Formules & Pass d’accès',
    catalogHeadingAr: 'صيغ الاشتراك والحصص',
    highlightsHeadingFr: 'Rythme hebdomadaire & Accès',
    highlightsHeadingAr: 'البرنامج الأسبوعي والمرافق',
    highlights: [
      { titleFr: 'Plateau & Cours collectifs', titleAr: 'قاعات التمرين والحصص الجماعية', metaFr: 'Accès 7j/7 selon formule', metaAr: 'ولوج يومي حسب الصيغة' },
      { titleFr: 'Séance d’essai guidée', titleAr: 'حصة تجريبية مؤطرة', metaFr: 'Accueil sur inscription en ligne', metaAr: 'حجز مسبق عبر الموقع' },
      { titleFr: 'Suivi progression & badges', titleAr: 'متابعة التقدم وبطاقة العضوية', metaFr: 'Activation immédiate au club', metaAr: 'تفعيل فوري في النادي' },
    ],
    accentHex: '#E8643F',
    submissionKind: 'membership_lead',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Rejoignez notre club et atteignez vos objectifs',
    heroTitleAr: 'انضموا إلى نادينا وحققوا أهدافكم الرياضية',
    heroSubtitleFr: 'Abonnements mensuels, séances collectives et encadrement certifié.',
    heroSubtitleAr: 'اشتراكات شهرية، حصص جماعية وتأطير رياضي معتمد.',
    aboutFr: 'Découvrez nos formules d’abonnement, nos horaires de cours et réservez votre visite d’essai.',
    aboutAr: 'اكتشفوا صيغ الاشتراك، جدول الحصص واحجزوا حصة تجريبية.',
    ctaLabelFr: 'Demander une inscription',
    ctaLabelAr: 'طلب اشتراك',
    sections: ['hero', 'plans', 'schedule', 'hours', 'lead_form'],
  },
  appointment_service: {
    category: 'appointment_service',
    templateKey: 'atelier_beauty_booking',
    layoutVariant: 'editorial_salon',
    heroStyle: 'editorial_center',
    fontPairing: 'editorial_serif',
    surfaceTone: 'warm_paper',
    kickerFr: 'Atelier · Soins & Rendez-vous',
    kickerAr: 'مركز عناية · حجوزات ومواعيد',
    catalogHeadingFr: 'Carte des prestations',
    catalogHeadingAr: 'قائمة الخدمات والأسعار',
    highlightsHeadingFr: 'Accueil & Prise en charge',
    highlightsHeadingAr: 'الاستقبال وجودة الخدمة',
    highlights: [
      { titleFr: 'Durée & tarif affichés', titleAr: 'مدة الخدمة والسعر بوضوح', metaFr: 'Confirmation rapide par WhatsApp/appel', metaAr: 'تأكيد سريع للموعد' },
      { titleFr: 'Praticiens spécialisés', titleAr: 'فريق مختص ومؤهل', metaFr: 'Soin personnalisé selon créneau', metaAr: 'عناية مخصصة حسب الموعد' },
      { titleFr: 'Hygiène & préparation', titleAr: 'تعقيم وتجهيز مسبق', metaFr: 'Poste préparé avant votre arrivée', metaAr: 'تجهيز قبل وصولكم' },
    ],
    accentHex: '#B8478F',
    submissionKind: 'booking',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Prestations sur mesure & prise de rendez-vous',
    heroTitleAr: 'خدمات راقية وحجز مواعيد بكل سهولة',
    heroSubtitleFr: 'Choisissez votre soin, votre créneau et confirmez en quelques secondes.',
    heroSubtitleAr: 'اختاروا الخدمة والوقت المناسبين وأكدوا موعدكم فوراً.',
    aboutFr: 'Des soins attentifs assurés par notre équipe qualifiée sur rendez-vous.',
    aboutAr: 'عناية متكاملة بإشراف فريق مؤهل وحجز مسبق.',
    ctaLabelFr: 'Réserver un créneau',
    ctaLabelAr: 'حجز موعد',
    sections: ['hero', 'services', 'showcase', 'hours', 'booking_form'],
  },
  pos_inventory: {
    category: 'pos_inventory',
    templateKey: 'storefront_cod_catalog',
    layoutVariant: 'storefront_grid',
    heroStyle: 'compact_storefront',
    fontPairing: 'geometric_sans',
    surfaceTone: 'crisp_white',
    kickerFr: 'Boutique · Stock en direct',
    kickerAr: 'متجر إلكتروني · توفر مباشر',
    catalogHeadingFr: 'Catalogue & Disponibilités',
    catalogHeadingAr: 'المنتجات المتوفرة للطلب',
    highlightsHeadingFr: 'Livraison & Paiement',
    highlightsHeadingAr: 'التوصيل وطرق الدفع',
    highlights: [
      { titleFr: 'Paiement à la livraison', titleAr: 'الدفع عند الاستلام', metaFr: 'Espèces ou retrait au comptoir', metaAr: 'نقداً أو الاستلام من المحل' },
      { titleFr: 'Expédition multi-wilayas', titleAr: 'توصيل عبر الولايات', metaFr: 'Tarif calculé avant validation', metaAr: 'احتساب رسوم الشحن مسبقاً' },
      { titleFr: 'Prix synchronisés en direct', titleAr: 'أسعار وتوفر محدثة فورياً', metaFr: 'Mise à jour depuis la caisse', metaAr: 'تحديث مباشر من النظام' },
    ],
    accentHex: '#D6567A',
    submissionKind: 'order',
    isRegulatedLight: false,
    supportsDirectOrder: true,
    supportsVariantSwitch: true,
    defaultVariant: 'retail_shop',
    heroTitleFr: 'Catalogue en ligne & commande rapide',
    heroTitleAr: 'الكتالوج الإلكتروني والطلب السريع',
    heroSubtitleFr: 'Prix et disponibilités synchronisés en direct, livraison par wilaya ou retrait en boutique.',
    heroSubtitleAr: 'أسعار وتوفر محدثة مباشرة، توصيل عبر الولايات أو استلام من المحل.',
    aboutFr: 'Commandez nos produits disponibles avec paiement à la livraison ou au comptoir.',
    aboutAr: 'اطلبوا منتجاتنا المتوفرة مع الدفع عند الاستلام أو في المحل.',
    ctaLabelFr: 'Commander (Paiement à la livraison)',
    ctaLabelAr: 'تأكيد الطلب (الدفع عند الاستلام)',
    sections: ['hero', 'catalog_cart', 'showcase', 'delivery_wilaya', 'hours'],
  },
  project_milestone: {
    category: 'project_milestone',
    templateKey: 'creative_studio_portfolio',
    layoutVariant: 'portfolio_bento',
    heroStyle: 'editorial_center',
    fontPairing: 'editorial_serif',
    surfaceTone: 'warm_paper',
    kickerFr: 'Studio · Direction & Livrables',
    kickerAr: 'استوديو · إنتاج وإبداع',
    catalogHeadingFr: 'Prestations & Formats',
    catalogHeadingAr: 'الخدمات والباقات',
    highlightsHeadingFr: 'Méthode de production',
    highlightsHeadingAr: 'منهجية العمل والتسليم',
    highlights: [
      { titleFr: '01. Cadrage & Brief', titleAr: '01. دراسة المتطلبات', metaFr: 'Définition des objectifs et livrables', metaAr: 'تحديد الأهداف والمخرجات' },
      { titleFr: '02. Production itérative', titleAr: '02. التنفيذ والمراجعة', metaFr: 'Jalons validés étape par étape', metaAr: 'مراحل واضحة ومضبوطة' },
      { titleFr: '03. Livraison & Fichiers sources', titleAr: '03. التسليم النهائي', metaFr: 'Exports haute définition prêts à diffuser', metaAr: 'تسليم الملفات الجاهزة للنشر' },
    ],
    accentHex: '#5A5FD6',
    submissionKind: 'quote',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Studio créatif, production & livrables sur brief',
    heroTitleAr: 'استوديو إبداعي وإنتاج احترافي حسب الطلب',
    heroSubtitleFr: 'Parcourez nos réalisations et soumettez votre brief de projet.',
    heroSubtitleAr: 'تصفحوا أعمالنا وأرسلوا تفاصيل مشروعكم لطلب عرض سعر.',
    aboutFr: 'De la conception au BAT final, nous accompagnons vos campagnes et projets.',
    aboutAr: 'من التصميم إلى التسليم النهائي، نرافقكم في مشاريعكم وإنتاجكم.',
    ctaLabelFr: 'Envoyer un brief / devis',
    ctaLabelAr: 'إرسال طلب مشروع',
    sections: ['hero', 'showcase', 'packages', 'brief_form'],
  },
  rental_booking: {
    category: 'rental_booking',
    templateKey: 'venue_equipment_availability',
    layoutVariant: 'rental_grid',
    heroStyle: 'split_feature',
    fontPairing: 'geometric_sans',
    surfaceTone: 'calm_mineral',
    kickerFr: 'Location · Espaces & Matériel',
    kickerAr: 'كراء · قاعات وتجهيزات',
    catalogHeadingFr: 'Espaces & Unités à louer',
    catalogHeadingAr: 'القاعات والمعدات المتاحة',
    highlightsHeadingFr: 'Conditions de réservation',
    highlightsHeadingAr: 'شروط الكراء والتجهيز',
    highlights: [
      { titleFr: 'Tarifs journaliers clairs', titleAr: 'تسعيرة يومية شفافة', metaFr: 'Base jour ou forfait multi-jours', metaAr: 'حجز يومي أو لعدة أيام' },
      { titleFr: 'Matériel vérifié avant remise', titleAr: 'فحص التجهيزات قبل التسليم', metaFr: 'Contrôle technique systématique', metaAr: 'مراجعة تقنية قبل كل كراء' },
      { titleFr: 'Option retrait ou installation', titleAr: 'استلام أو تركيب في الموقع', metaFr: 'Selon disponibilité planning', metaAr: 'حسب الجدول الزمني المتاح' },
    ],
    accentHex: '#2E9E7A',
    submissionKind: 'booking',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Location d’espaces et d’équipements professionnels',
    heroTitleAr: 'كراء القاعات والتجهيزات المهنية',
    heroSubtitleFr: 'Consultez nos tarifs journaliers et demandez une réservation datée.',
    heroSubtitleAr: 'اطلعوا على الأسعار اليومية واطلبوا الحجز للتاريخ المطلوب.',
    aboutFr: 'Salles équipées, espaces événementiels et matériel entretenu prêts à réserver.',
    aboutAr: 'قاعات مجهزة ومعدات جاهزة للحجز حسب المدة المطلوبة.',
    ctaLabelFr: 'Vérifier la disponibilité',
    ctaLabelAr: 'طلب حجز وتوافر',
    sections: ['hero', 'assets', 'showcase', 'hours', 'date_request'],
  },
  education_cohort: {
    category: 'education_cohort',
    templateKey: 'academy_cohort_admissions',
    layoutVariant: 'academy_syllabus',
    heroStyle: 'split_feature',
    fontPairing: 'geometric_sans',
    surfaceTone: 'crisp_white',
    kickerFr: 'Académie · Formations & Cohortes',
    kickerAr: 'أكاديمية · دورات وأفواج تكوينية',
    catalogHeadingFr: 'Programmes & Cursus ouverts',
    catalogHeadingAr: 'البرامج والدورات المفتوحة',
    highlightsHeadingFr: 'Parcours d’admission',
    highlightsHeadingAr: 'مراحل التسجيل والدراسة',
    highlights: [
      { titleFr: 'Groupes à effectif maîtrisé', titleAr: 'أفواج بعدد محدود', metaFr: 'Suivi pratique par formateur', metaAr: 'مرافقة تطبيقية مع المؤطرين' },
      { titleFr: 'Sessions présentiel ou hybride', titleAr: 'تكوين حضوري أو عن بعد', metaFr: 'Calendrier adapté par cohorte', metaAr: 'مواعيد مرنة حسب الفوج' },
      { titleFr: 'Attestation de parcours', titleAr: 'شهادة متابعة وتكوين', metaFr: 'Remise en fin de cohorte', metaAr: 'تسلم في نهاية الدورة' },
    ],
    accentHex: '#3A5BB0',
    submissionKind: 'membership_lead',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Formations certifiantes & inscriptions par cohorte',
    heroTitleAr: 'دورات تكوينية وتسجيلات حسب الأفواج',
    heroSubtitleFr: 'Programmes détaillés, prochains démarrages et pré-inscription en ligne.',
    heroSubtitleAr: 'برامج مفصلة، مواعيد الانطلاق والتسجيل الأولي عبر الإنترنت.',
    aboutFr: 'Encadrement pédagogique structuré et suivi personnalisé pour chaque apprenant.',
    aboutAr: 'تأطير بيداغوجي منظم ومتابعة مستمرة لكل متربص.',
    ctaLabelFr: 'Se pré-inscrire',
    ctaLabelAr: 'تسجيل أولي',
    sections: ['hero', 'programs', 'hours', 'admission_form'],
  },
  freelance_solo: {
    category: 'freelance_solo',
    templateKey: 'independent_pro_showcase',
    layoutVariant: 'freelance_packages',
    heroStyle: 'editorial_center',
    fontPairing: 'geometric_sans',
    surfaceTone: 'crisp_white',
    kickerFr: 'Consultant · Prestations directes',
    kickerAr: 'مستشار مستقل · خدمات مخصصة',
    catalogHeadingFr: 'Services & Forfaits',
    catalogHeadingAr: 'الخدمات والباقات المتاحة',
    highlightsHeadingFr: 'Engagements de mission',
    highlightsHeadingAr: 'التزامات العمل',
    highlights: [
      { titleFr: 'Interlocuteur unique', titleAr: 'تواصل مباشر دون وسطاء', metaFr: 'Réponse claire sous 24h ouvrées', metaAr: 'رد واضح خلال 24 ساعة' },
      { titleFr: 'Périmètre & devis détaillé', titleAr: 'عرض سعر محدد المراحل', metaFr: 'Délais convenus avant démarrage', metaAr: 'اتفاق مسبق على الآجال' },
      { titleFr: 'Accompagnement à distance ou sur site', titleAr: 'عمل عن بعد أو ميدانياً', metaFr: 'Intervention partout en Algérie', metaAr: 'خدمات عبر كامل الولايات' },
    ],
    accentHex: '#8F5BD6',
    submissionKind: 'quote',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Expertise indépendante & prestations sur devis',
    heroTitleAr: 'خدمات مهنية مستقلة وعروض أسعار مخصصة',
    heroSubtitleFr: 'Prestations claires, exemples de réalisations et prise de contact directe.',
    heroSubtitleAr: 'خدمات واضحة، نماذج أعمال وتواصل مباشر لطلب عرض سعر.',
    aboutFr: 'Accompagnement réactif pour entreprises et particuliers partout en Algérie.',
    aboutAr: 'مرافقة سريعة واحترافية للمؤسسات والأفراد عبر كامل التراب الوطني.',
    ctaLabelFr: 'Demander un devis',
    ctaLabelAr: 'طلب عرض سعر',
    sections: ['hero', 'services', 'showcase', 'quote_form'],
  },
  trading_commercial: {
    category: 'trading_commercial',
    templateKey: 'b2b_wholesale_proforma',
    layoutVariant: 'wholesale_matrix',
    heroStyle: 'compact_storefront',
    fontPairing: 'industrial_mono',
    surfaceTone: 'slate_technical',
    kickerFr: 'Distribution B2B · Gros & Proforma',
    kickerAr: 'توزيع الجملة · فواتير أولية',
    catalogHeadingFr: 'Références & Tarifs Gros',
    catalogHeadingAr: 'قائمة المواد والتموين بالجملة',
    highlightsHeadingFr: 'Conditions commerciales B2B',
    highlightsHeadingAr: 'شروط التموين والتسليم',
    highlights: [
      { titleFr: 'Facture proforma rapide', titleAr: 'إصدار فاتورة أولية سريعة', metaFr: 'Chiffrage selon quantités demandées', metaAr: 'تسعير حسب الكمية المطلوبة' },
      { titleFr: 'Stock entrepôt actualisé', titleAr: 'مخزون مستودع محدث', metaFr: 'Disponibilité lot vérifiée en direct', metaAr: 'تحقق فوري من توفر الكميات' },
      { titleFr: 'Expédition transporteurs', titleAr: 'شحن عبر الولايات', metaFr: 'Enlèvement dépôt ou livraison pro', metaAr: 'استلام من المستودع أو توصيل' },
    ],
    accentHex: '#8A5A3C',
    submissionKind: 'quote',
    isRegulatedLight: false,
    supportsDirectOrder: true,
    supportsVariantSwitch: true,
    defaultVariant: 'visible_prices',
    heroTitleFr: 'Distribution B2B, catalogue gros & proforma',
    heroTitleAr: 'توزيع الجملة وطلبات الفواتير الأولية',
    heroSubtitleFr: 'Demandes de proforma et commandes professionnelles avec livraison par wilaya.',
    heroSubtitleAr: 'طلبات الفاتورة الأولية والتموين التجاري مع التوصيل عبر الولايات.',
    aboutFr: 'Tarifs professionnels actualisés ou sur demande selon vos quantités.',
    aboutAr: 'أسعار الجملة محدثة أو عند الطلب حسب الكمية.',
    ctaLabelFr: 'Demander une proforma',
    ctaLabelAr: 'طلب فاتورة أولية',
    sections: ['hero', 'b2b_catalog', 'proforma_form', 'hours'],
  },
  medical_clinic: {
    category: 'medical_clinic',
    templateKey: 'clinic_light_directory',
    layoutVariant: 'clinic_directory',
    heroStyle: 'calm_directory',
    fontPairing: 'geometric_sans',
    surfaceTone: 'calm_mineral',
    kickerFr: 'Cabinet médical · Accueil & Rendez-vous',
    kickerAr: 'عيادة طبية · معلومات وحجز المواعيد',
    catalogHeadingFr: 'Spécialités & Consultations',
    catalogHeadingAr: 'التخصصات والاستشارات',
    highlightsHeadingFr: 'Informations pratiques patients',
    highlightsHeadingAr: 'معلومات استقبال المرضى',
    highlights: [
      { titleFr: 'Prise de rendez-vous sobre', titleAr: 'طلب موعد مبسط وآمن', metaFr: 'Nom, téléphone et créneau souhaité uniquement', metaAr: 'الاسم، الهاتف والتوقيت المطلوب فقط' },
      { titleFr: 'Confidentialité respectée', titleAr: 'احترام خصوصية المريض', metaFr: 'Aucune donnée médicale collectée en ligne', metaAr: 'لا تُطلب أي بيانات طبية عبر الإنترنت' },
      { titleFr: 'Confirmation par le secrétariat', titleAr: 'تأكيد الموعد من الأمانة الطبية', metaFr: 'Horaires mis à jour par le cabinet', metaAr: 'تأكيد التوقيت وفق برنامج العيادة' },
    ],
    accentHex: '#2F7FD1',
    submissionKind: 'booking',
    isRegulatedLight: true,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Informations du cabinet & demande de rendez-vous',
    heroTitleAr: 'معلومات العيادة وطلب موعد',
    heroSubtitleFr: 'Praticiens, horaires d’ouverture et créneau souhaité uniquement.',
    heroSubtitleAr: 'الأطباء، أوقات العمل وطلب الموعد فقط.',
    aboutFr: 'Pour toute demande de consultation, renseignez uniquement vos coordonnées et l’horaire souhaité.',
    aboutAr: 'لحجز موعد، يرجى إدخال معلومات الاتصال والتوقيت المرغوب فقط دون تفاصيل طبية.',
    ctaLabelFr: 'Demander un rendez-vous',
    ctaLabelAr: 'طلب موعد',
    sections: ['hero', 'practitioners', 'hours', 'light_appointment_form'],
  },
  auto_garage: {
    category: 'auto_garage',
    templateKey: 'workshop_forfait_booking',
    layoutVariant: 'garage_workshop',
    heroStyle: 'split_feature',
    fontPairing: 'condensed_sans',
    surfaceTone: 'slate_technical',
    kickerFr: 'Atelier auto · Entretien & Diagnostic',
    kickerAr: 'ورشة سيارات · صيانة وتشخيص',
    catalogHeadingFr: 'Forfaits & Interventions',
    catalogHeadingAr: 'باقات الصيانة والخدمات',
    highlightsHeadingFr: 'Prise en charge véhicule',
    highlightsHeadingAr: 'استقبال المركبات في الورشة',
    highlights: [
      { titleFr: 'Diagnostic électronique', titleAr: 'تشخيص إلكتروني شامل', metaFr: 'Lecture défauts et contrôle points clés', metaAr: 'فحص الأعطال والنقاط الأساسية' },
      { titleFr: 'Forfaits annoncés', titleAr: 'تسعيرات صيانة واضحة', metaFr: 'Accord préalable avant travaux supplémentaires', metaAr: 'موافقة مسبقة قبل أي أشغال إضافية' },
      { titleFr: 'Créneau atelier dédié', titleAr: 'موعد محجوز في الورشة', metaFr: 'Précisez modèle et année dans la demande', metaAr: 'اذكر طراز المركبة في الطلب' },
    ],
    accentHex: '#C23B3B',
    submissionKind: 'booking',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Entretien, diagnostic & réparation automobile',
    heroTitleAr: 'صيانة وتشخيص وإصلاح السيارات',
    heroSubtitleFr: 'Forfaits transparents et demande de créneau atelier avec plaque/modèle.',
    heroSubtitleAr: 'خدمات واضحة وحجز موعد في الورشة حسب طراز المركبة.',
    aboutFr: 'Atelier équipé pour l’entretien courant, le diagnostic électronique et la mécanique.',
    aboutAr: 'ورشة مجهزة للصيانة الدورية والتشخيص والميكانيك.',
    ctaLabelFr: 'Réserver en atelier',
    ctaLabelAr: 'حجز موعد بالورشة',
    sections: ['hero', 'forfaits', 'showcase', 'hours', 'garage_form'],
  },
  real_estate: {
    category: 'real_estate',
    templateKey: 'property_listings_agency',
    layoutVariant: 'real_estate_listings',
    heroStyle: 'split_feature',
    fontPairing: 'editorial_serif',
    surfaceTone: 'warm_paper',
    kickerFr: 'Immobilier · Vente, Location & Visites',
    kickerAr: 'عقارات · بيع، كراء ومعاينة',
    catalogHeadingFr: 'Biens & Mandats sélectionnés',
    catalogHeadingAr: 'العقارات والعروض المتوفرة',
    highlightsHeadingFr: 'Accompagnement agence',
    highlightsHeadingAr: 'مرافقة الوكالة العقارية',
    highlights: [
      { titleFr: 'Annonces vérifiées', titleAr: 'عروض موثقة ومحدثة', metaFr: 'Dossier et disponibilité contrôlés', metaAr: 'مراجعة الوثائق والتوفر' },
      { titleFr: 'Visite accompagnée', titleAr: 'معاينة ميدانية مبرمجة', metaFr: 'Planification selon vos disponibilités', metaAr: 'تحديد الموعد حسب وقتكم' },
      { titleFr: 'Suivi transaction & bail', titleAr: 'متابعة إدارية وقانونية', metaFr: 'Accompagnement jusqu’à la signature', metaAr: 'مرافقة إلى غاية إتمام العقد' },
    ],
    accentHex: '#2D8F5B',
    submissionKind: 'booking',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Biens disponibles à la vente et à la location',
    heroTitleAr: 'عقارات متاحة للبيع والكراء',
    heroSubtitleFr: 'Annonces vérifiées et demande de visite accompagnée.',
    heroSubtitleAr: 'عروض عقارية موثقة وطلب معاينة ميدانية.',
    aboutFr: 'Votre agence immobilière pour vos projets d’achat, vente et gestion locative.',
    aboutAr: 'وكالتكم العقارية لمرافقة مشاريع الشراء والبيع والتسيير الإيجاري.',
    ctaLabelFr: 'Planifier une visite',
    ctaLabelAr: 'طلب معاينة عقار',
    sections: ['hero', 'properties', 'showcase', 'visit_form'],
  },
  manufacturing_production: {
    category: 'manufacturing_production',
    templateKey: 'factory_custom_production',
    layoutVariant: 'industrial_specs',
    heroStyle: 'compact_storefront',
    fontPairing: 'industrial_mono',
    surfaceTone: 'slate_technical',
    kickerFr: 'Industrie · Fabrication & Séries',
    kickerAr: 'تصنيع · خطوط إنتاج وطلبات خاصة',
    catalogHeadingFr: 'Gammes & Fiches techniques',
    catalogHeadingAr: 'المنتجات والمواصفات التقنية',
    highlightsHeadingFr: 'Capacités & Contrôle qualité',
    highlightsHeadingAr: 'قدرات التصنيع وضبط الجودة',
    highlights: [
      { titleFr: 'Séries sur cahier des charges', titleAr: 'إنتاج حسب المواصفات', metaFr: 'Adaptation dimensions & conditionnement', metaAr: 'تكييف الأبعاد والتغليف' },
      { titleFr: 'Contrôle qualité atelier', titleAr: 'فحص الجودة في كل مرحلة', metaFr: 'Traçabilité des lots fabriqués', metaAr: 'تتبع دفعات الإنتاج' },
      { titleFr: 'Délais industriels planifiés', titleAr: 'آجال تسليم مضبوطة', metaFr: 'Devis usine selon volume', metaAr: 'تسعير مصنع حسب الكمية' },
    ],
    accentHex: '#5F7480',
    submissionKind: 'quote',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Capacités de production & fabrication sur mesure',
    heroTitleAr: 'قدرات الإنتاج والتصنيع حسب المواصفات',
    heroSubtitleFr: 'Fiches produits, délais indicatifs et demande de devis industriel.',
    heroSubtitleAr: 'بطاقات المنتجات، الآجال التقريبية وطلبات التسعير.',
    aboutFr: 'Production structurée avec contrôle qualité à chaque étape.',
    aboutAr: 'تصنيع منظم مع مراقبة الجودة في كل مرحلة.',
    ctaLabelFr: 'Demander un devis usine',
    ctaLabelAr: 'طلب تسعير تصنيع',
    sections: ['hero', 'products', 'showcase', 'rfq_form'],
  },
  legal_accounting: {
    category: 'legal_accounting',
    templateKey: 'practice_light_counsel',
    layoutVariant: 'legal_counsel',
    heroStyle: 'calm_directory',
    fontPairing: 'editorial_serif',
    surfaceTone: 'calm_mineral',
    kickerFr: 'Cabinet · Conseil & Expertise',
    kickerAr: 'مكتب · استشارة وخبرة مهنية',
    catalogHeadingFr: 'Domaines d’intervention',
    catalogHeadingAr: 'مجالات الاختصاص والمرافقة',
    highlightsHeadingFr: 'Cadre de premier contact',
    highlightsHeadingAr: 'إجراءات التواصل الأولي',
    highlights: [
      { titleFr: 'Premier entretien confidentiel', titleAr: 'موعد أولي بسرية تامة', metaFr: 'Prise de contact sans dépôt de pièces', metaAr: 'حجز موعد دون إرسال ملفات' },
      { titleFr: 'Rappel sous délai ouvré', titleAr: 'إعادة الاتصال في أوقات العمل', metaFr: 'Coordination directe avec le secrétariat', metaAr: 'تنسيق مباشر مع أمانة المكتب' },
      { titleFr: 'Honoraires communiqués en entretien', titleAr: 'توضيح الأتعاب عند الاستشارة', metaFr: 'Selon nature et complexité du dossier', metaAr: 'حسب طبيعة الملف ومجال التدخل' },
    ],
    accentHex: '#1F8A9C',
    submissionKind: 'callback',
    isRegulatedLight: true,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Domaines d’intervention & demande de premier entretien',
    heroTitleAr: 'مجالات الاختصاص وطلب موعد أولي',
    heroSubtitleFr: 'Présentation sobre du cabinet, équipe et coordonnées de contact.',
    heroSubtitleAr: 'تقديم المكتب، مجالات العمل ومعلومات التواصل.',
    aboutFr: 'Veuillez laisser uniquement votre nom et téléphone pour convenir d’un entretien, sans informations confidentielles.',
    aboutAr: 'يرجى ترك الاسم ورقم الهاتف لتحديد موعد أولي دون إرسال معطيات سرية.',
    ctaLabelFr: 'Demander un rappel cabinet',
    ctaLabelAr: 'طلب اتصال لتحديد موعد',
    sections: ['hero', 'practice_areas', 'hours', 'light_callback_form'],
  },
  logistics_delivery: {
    category: 'logistics_delivery',
    templateKey: 'courier_wilaya_tracker',
    layoutVariant: 'logistics_tracker',
    heroStyle: 'compact_storefront',
    fontPairing: 'industrial_mono',
    surfaceTone: 'slate_technical',
    kickerFr: 'Messagerie · Suivi & Enlèvement',
    kickerAr: 'توصيل وشحن · تتبع وطلبات استلام',
    catalogHeadingFr: 'Services & Lignes d’expédition',
    catalogHeadingAr: 'خدمات الشحن والخطوط المتاحة',
    highlightsHeadingFr: 'Suivi & Tarifs express',
    highlightsHeadingAr: 'التتبع وتعريفة التوصيل',
    highlights: [
      { titleFr: 'Suivi colis en direct', titleAr: 'تتبع فوري للطرود', metaFr: 'Vérifiez votre numéro en ligne', metaAr: 'تحقق من حالة الشحنة برقم التتبع' },
      { titleFr: 'Couverture nationale', titleAr: 'تغطية عبر الولايات', metaFr: 'Stop-desk ou livraison domicile', metaAr: 'توصيل للمنزل أو المكتب' },
      { titleFr: 'Retour fonds COD suivi', titleAr: 'تحصيل الدفع عند الاستلام', metaFr: 'Traçabilité bordereau par bordereau', metaAr: 'متابعة دقيقة للمبالغ المحصلة' },
    ],
    accentHex: '#0E9AA7',
    submissionKind: 'inquiry',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Suivi de colis, tarifs par wilaya & enlèvement',
    heroTitleAr: 'تتبع الطرود، تسعيرة الولايات وطلب الاستلام',
    heroSubtitleFr: 'Vérifiez le statut de votre envoi et estimez le tarif vers toutes les wilayas.',
    heroSubtitleAr: 'تحققوا من حالة طردكم واحسبوا تعريفة التوصيل عبر الولايات.',
    aboutFr: 'Réseau de distribution rapide avec suivi à chaque étape et paiement à la livraison.',
    aboutAr: 'شبكة توزيع سريعة مع تتبع كل مرحلة والدفع عند الاستلام.',
    ctaLabelFr: 'Demander un enlèvement',
    ctaLabelAr: 'طلب استلام طرد',
    sections: ['hero', 'parcel_tracker', 'wilaya_calculator', 'pickup_form'],
  },
  construction_contractor: {
    category: 'construction_contractor',
    templateKey: 'btp_projects_showcase',
    layoutVariant: 'btp_showcase',
    heroStyle: 'split_feature',
    fontPairing: 'condensed_sans',
    surfaceTone: 'warm_paper',
    kickerFr: 'BTP · Chantiers & Études techniques',
    kickerAr: 'البناء والأشغال · مشاريع ودراسات',
    catalogHeadingFr: 'Corps d’état & Prestations',
    catalogHeadingAr: 'التخصصات والأشغال',
    highlightsHeadingFr: 'Engagement chantier',
    highlightsHeadingAr: 'ضمانات التنفيذ والمتابعة',
    highlights: [
      { titleFr: 'Visite technique préalable', titleAr: 'معاينة تقنية قبل البدء', metaFr: 'Relevé métré et étude sur site', metaAr: 'تقييم ميداني ومقايسة أولية' },
      { titleFr: 'Planning d’exécution structuré', titleAr: 'جدول زمني منظم للأشغال', metaFr: 'Suivi par corps de métier', metaAr: 'متابعة دقيقة لمراحل البناء' },
      { titleFr: 'Devis quantitatif détaillé', titleAr: 'كشف كمي وتقديري مفصل', metaFr: 'Fourniture & pose ou main-d’œuvre', metaAr: 'التوريد والتركيب حسب الطلب' },
    ],
    accentHex: '#C9803A',
    submissionKind: 'quote',
    isRegulatedLight: false,
    supportsDirectOrder: false,
    supportsVariantSwitch: false,
    heroTitleFr: 'Réalisations BTP, travaux & études sur devis',
    heroTitleAr: 'إنجازات البناء والأشغال وطلبات الدراسة',
    heroSubtitleFr: 'Galerie de chantiers réalisés, spécialités techniques et contact devis.',
    heroSubtitleAr: 'معرض المشاريع المنجزة، التخصصات التقنية وطلب عروض الأسعار.',
    aboutFr: 'Entreprise qualifiée pour vos travaux de construction, aménagement et maintenance.',
    aboutAr: 'مؤسسة مؤهلة لأشغال البناء والتهيئة والصيانة.',
    ctaLabelFr: 'Demander un devis travaux',
    ctaLabelAr: 'طلب دراسة ومقايسة',
    sections: ['hero', 'showcase', 'capabilities', 'quote_form'],
  },
  agriculture_farming: {
    category: 'agriculture_farming',
    templateKey: 'harvest_wholesale_catalog',
    layoutVariant: 'harvest_market',
    heroStyle: 'split_feature',
    fontPairing: 'editorial_serif',
    surfaceTone: 'warm_paper',
    kickerFr: 'Exploitation · Récoltes & Lots frais',
    kickerAr: 'مزرعة وإنتاج فلاحي · محاصيل طازجة',
    catalogHeadingFr: 'Récoltes & Lots disponibles',
    catalogHeadingAr: 'المحاصيل والدفعات المتوفرة',
    highlightsHeadingFr: 'Fraîcheur & Approvisionnement',
    highlightsHeadingAr: 'جودة المحصول والتزويد',
    highlights: [
      { titleFr: 'Récolte directe parcelle', titleAr: 'إنتاج مباشر من المزرعة', metaFr: 'Lots frais triés et calibrés', metaAr: 'فرز وتوضيب طازج' },
      { titleFr: 'Détail ou gros professionnel', titleAr: 'بيع بالتجزئة أو الجملة', metaFr: 'Conditionnement adapté au volume', metaAr: 'تغليف حسب الكمية المطلوبة' },
      { titleFr: 'Enlèvement ferme ou expédition', titleAr: 'استلام من المزرعة أو شحن', metaFr: 'Planification rapide de départ', metaAr: 'تنسيق سريع للتسليم' },
    ],
    accentHex: '#8DA83A',
    submissionKind: 'order',
    isRegulatedLight: false,
    supportsDirectOrder: true,
    supportsVariantSwitch: false,
    heroTitleFr: 'Produits de la ferme & disponibilités de saison',
    heroTitleAr: 'منتجات المزرعة والمحاصيل الموسمية المتوفرة',
    heroSubtitleFr: 'Lots disponibles au détail ou en gros avec commande directe.',
    heroSubtitleAr: 'محاصيل ومنتجات طازجة متوفرة بالتجزئة أو الجملة.',
    aboutFr: 'Récoltes et produits agricoles frais suivis directement depuis nos parcelles et chambres froides.',
    aboutAr: 'محاصيل طازجة ومتابعة مباشرة من الحقول وغرف التبريد.',
    ctaLabelFr: 'Commander / Réserver un lot',
    ctaLabelAr: 'طلب منتج أو دفعة',
    sections: ['hero', 'harvest_catalog', 'showcase', 'order_form'],
  },
};

export function getCategoryWebsiteTemplate(
  category: BusinessCategory | string,
  tradeVariant?: string | null
): CategoryWebsiteTemplateSpec {
  const cat = normalizeBusinessCategory(category) as BusinessCategory;
  const base = CATEGORY_WEBSITE_TEMPLATES[cat];
  if (cat === 'pos_inventory' && tradeVariant === 'restaurant_menu') {
    return {
      ...base,
      templateKey: 'restaurant_menu_cod',
      layoutVariant: 'menu_board',
      heroStyle: 'editorial_center',
      fontPairing: 'editorial_serif',
      surfaceTone: 'warm_paper',
      kickerFr: 'Restaurant & Café · Menu du jour',
      kickerAr: 'مطعم ومقهى · قائمة الطعام اليومية',
      catalogHeadingFr: 'La Carte & Suggestions du chef',
      catalogHeadingAr: 'قائمة الأطباق والمشروبات',
      heroTitleFr: 'Menu du jour & commande à emporter / livraison',
      heroTitleAr: 'قائمة الطعام اليومية والطلب السريع',
      heroSubtitleFr: 'Plats préparés sur place, tarifs actualisés et confirmation rapide.',
      heroSubtitleAr: 'أطباق محضرة يومياً، أسعار محدثة وتأكيد سريع.',
      ctaLabelFr: 'Commander mon repas',
      ctaLabelAr: 'اطلب الآن',
      sections: ['hero', 'menu_categories', 'showcase', 'delivery_wilaya', 'hours'],
    };
  }
  if (cat === 'trading_commercial' && tradeVariant === 'price_on_request') {
    return {
      ...base,
      heroSubtitleFr: 'Catalogue B2B — tarifs professionnels communiqués sur proforma.',
      heroSubtitleAr: 'كتالوج الجملة — الأسعار تقدم عبر فاتورة أولية حسب الكمية.',
    };
  }
  return base;
}

export type SocialPlatformKey = keyof SiteSocialLinks;

export interface SocialPlatformMeta {
  key: SocialPlatformKey;
  label: string;
  placeholder: string;
  basePrefix: string;
}

export const SOCIAL_PLATFORM_REGISTRY: readonly SocialPlatformMeta[] = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/votrecompte', basePrefix: 'https://instagram.com/' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@votrecompte', basePrefix: 'https://tiktok.com/@' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/votrepage', basePrefix: 'https://facebook.com/' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@votrechaine', basePrefix: 'https://youtube.com/@' },
  { key: 'x', label: 'X / Twitter', placeholder: 'https://x.com/votrecompte', basePrefix: 'https://x.com/' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/company/entreprise', basePrefix: 'https://linkedin.com/company/' },
  { key: 'website', label: 'Site externe', placeholder: 'https://exemple.dz', basePrefix: 'https://' },
];

export function normalizeSocialUrl(platform: SocialPlatformKey, raw?: string | null): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return undefined;
  }
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('@')) {
      const handle = candidate.slice(1);
      if (platform === 'tiktok') candidate = `https://tiktok.com/@${handle}`;
      else if (platform === 'youtube') candidate = `https://youtube.com/@${handle}`;
      else if (platform === 'instagram') candidate = `https://instagram.com/${handle}`;
      else if (platform === 'x') candidate = `https://x.com/${handle}`;
      else candidate = `https://${handle}`;
    } else if (candidate.includes('.')) {
      candidate = `https://${candidate}`;
    } else {
      const meta = SOCIAL_PLATFORM_REGISTRY.find((p) => p.key === platform);
      candidate = `${meta?.basePrefix || 'https://'}${candidate.replace(/^\/+/, '')}`;
    }
  }
  const safe = sanitizePublicHref(candidate);
  return safe === '#' ? undefined : safe;
}

export function extractConfiguredSocialLinks(
  links?: SiteSocialLinks | null
): Array<{ key: SocialPlatformKey; label: string; url: string }> {
  if (!links) return [];
  const out: Array<{ key: SocialPlatformKey; label: string; url: string }> = [];
  for (const meta of SOCIAL_PLATFORM_REGISTRY) {
    const url = normalizeSocialUrl(meta.key, links[meta.key]);
    if (url) {
      out.push({ key: meta.key, label: meta.label, url });
    }
  }
  return out;
}

export function getDefaultWilayaDeliveryFeesCentimes(originWilayaCode = 16): Record<string, number> {
  const fees: Record<string, number> = {};
  for (const w of ALGERIAN_WILAYAS) {
    if (w.code === originWilayaCode) {
      fees[String(w.code)] = dzdToCentimes(400);
    } else if (w.zone === 'Zone2_Proche') {
      fees[String(w.code)] = dzdToCentimes(500);
    } else if (w.zone === 'Zone3_Nord') {
      fees[String(w.code)] = dzdToCentimes(700);
    } else if (w.zone === 'Zone4_Plateaux') {
      fees[String(w.code)] = dzdToCentimes(850);
    } else if (w.zone === 'Zone5_Sud') {
      fees[String(w.code)] = dzdToCentimes(1100);
    } else {
      fees[String(w.code)] = dzdToCentimes(1400);
    }
  }
  return fees;
}

export function buildDefaultDraftContent(params: {
  businessName: string;
  category: BusinessCategory | string;
  logoUrl?: string;
  tradeVariant?: string | null;
}): SiteDraftContent {
  const spec = getCategoryWebsiteTemplate(params.category, params.tradeVariant);
  return {
    heroTitleFr: `${params.businessName} — ${spec.heroTitleFr}`,
    heroTitleAr: `${params.businessName} — ${spec.heroTitleAr}`,
    heroSubtitleFr: spec.heroSubtitleFr,
    heroSubtitleAr: spec.heroSubtitleAr,
    aboutFr: spec.aboutFr,
    aboutAr: spec.aboutAr,
    ctaLabelFr: spec.ctaLabelFr,
    ctaLabelAr: spec.ctaLabelAr,
    accentHex: spec.accentHex,
    logoUrl: params.logoUrl,
    fontPreset: spec.isRegulatedLight ? 'classic' : 'editorial',
    showPrices: params.tradeVariant !== 'price_on_request',
    allowWhatsappDirect: true,
    showHoursSection: true,
    showShowcaseSection: !spec.isRegulatedLight,
  };
}

export function getNeutralPrivacyNotice(lang: 'fr' | 'ar' | 'en'): string {
  if (lang === 'ar') {
    return 'تُستعمل بيانات الاتصال الخاصة بكم فقط لمعالجة هذا الطلب أو الاستفسار من طرف المنشأة المعنية.';
  }
  if (lang === 'en') {
    return 'Your contact details are used solely by this business to process and follow up on your request.';
  }
  return 'Vos coordonnées sont utilisées uniquement par cet établissement pour traiter et suivre votre demande.';
}

export function slugifyBusinessName(name: string): string {
  const clean = (name || 'atrium-biz')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean.length >= 3 ? clean : `atrium-${clean || 'site'}`;
}

// Neutralize CSV spreadsheet formula injection (=, +, -, @, \t, \r)
export function sanitizeCsvCell(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePublicHref(rawUrl: string | undefined | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'tel:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}
