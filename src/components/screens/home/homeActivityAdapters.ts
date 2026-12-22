import { formatMoney } from '../../../utils/rules';
import { openWebsiteInboxAction } from '../../../services/store';
import type {
  CurrencyCode,
  Member,
  RegistrationLead,
  Sale,
  ScheduleEvent,
  MemberCheckInLog,
  Appointment,
  StaffMember,
  Product,
  ParkedOrder,
  EduCohort,
  EduStudent,
  EduSession,
  EduAdmissionLead,
  EduEnrollment,
  PMProject,
  PMPrintOrder,
  PMBatDeliverable,
  PMTalent,
  PMMission,
  PMAttendance,
  PMExpense,
  PMPayrollBatch,
  PMCcpSlip,
  PMEquipmentStock,
  RentableUnit,
  RentalBooking,
  RentalRenter,
  SecurityDepositRecord,
  FreelanceClient,
  FreelanceProject,
  TimeLogEntry,
  FreelanceInvoice,
  FreelanceProposal,
  B2bClient,
  CommercialDocument,
  PurchaseDocument,
  WarehouseDepot,
  MedicalPatient,
  MedicalConsultation,
  MedicalAppointmentSlot,
  MedicalPrescription,
  ChifaClaimRecord,
  ClinicConsumableItem,
  RealEstateProperty,
  RealEstateMandate,
  RealEstateLease,
  RealEstateInspection,
  BonDeVisiteRecord,
  RentalQuittanceRecord,
  ManufacturingBom,
  ManufacturingOrder,
  MaterialTransferVoucher,
  QualityInspectionRecord,
  RawMaterialStockItem,
  LegalMatter,
  LegalHearing,
  CPCADeadline,
  NotaryDeed,
  EscrowAccount,
  SCFJournalEntry,
  CashReceipt,
  LogisticsShipment,
  LogisticsManifest,
  TransportBag,
  CourierCashDischarge,
  MerchantRemittanceBatch,
  ContractorProject,
  ContractorBoqItem,
  ContractorDailyLog,
  ContractorDgp,
  ContractorServiceOrder,
  ConcretePourRecord,
  AgriParcel,
  AgriCropCycle,
  AgriWorker,
  AgriDailyPointage,
  AgriDairyCow,
  AgriMilkingRecord,
  AgriWeighbridgeTicket,
  SupportedLanguage,
} from '../../../types/index';
import type {
  RepairOrder,
  GarageInvoice,
  SparePart,
  WorkshopBay,
  VehicleAsset,
} from '../garage/garageData';
import type {
  HomeDailyEvent,
  HomeHistoriqueFilterOption,
} from '../../common/home';
import { l3 } from '../../common/home';

export interface HomeHistoriqueBundle {
  events: HomeDailyEvent[];
  filters: HomeHistoriqueFilterOption[];
}

function hhmm(isoOrTime?: string): string {
  if (!isoOrTime) return '—';
  const match = isoOrTime.match(/\b(\d{2}:\d{2})\b/);
  if (match) return match[1];
  if (isoOrTime.length >= 16 && isoOrTime[10] === 'T') {
    return isoOrTime.slice(11, 16);
  }
  return isoOrTime.slice(0, 10);
}

const todayIsoDate = (): string => new Date().toISOString().slice(0, 10);
const FALLBACK_SORT_DATE = '1970-01-01';

function sortNewestFirst<T>(
  items: readonly T[],
  getSortKey: (item: T) => string | undefined
): T[] {
  return [...items].sort((a, b) =>
    (getSortKey(b) || FALLBACK_SORT_DATE).localeCompare(getSortKey(a) || FALLBACK_SORT_DATE)
  );
}

function sortRecent(events: HomeDailyEvent[]): HomeDailyEvent[] {
  return [...events].sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

export function buildMembershipHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  checkIns: MemberCheckInLog[];
  leads: RegistrationLead[];
  sales: Sale[];
  schedule: ScheduleEvent[];
  members: Member[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, role, checkIns, leads, sales, schedule, members } = params;
  const events: HomeDailyEvent[] = [];

  for (const ci of sortNewestFirst(checkIns, (x) => x.timestamp).slice(0, 8)) {
    events.push({
      id: `m-ci-${ci.id}`,
      title: ci.memberName,
      subtitle: ci.planName || l3(language, 'Passage tourniquet', 'Gate check-in', 'تسجيل دخول'),
      categoryKey: 'checkin',
      categoryBadge: l3(language, 'Passage Accès', 'Check-in', 'دخول'),
      statusLabel:
        ci.accessStatus === 'Granted'
          ? l3(language, 'Autorisé', 'Granted', 'مسموح')
          : ci.accessStatus === 'Warning_Expiring'
          ? l3(language, 'Expire bientôt', 'Expiring', 'قريب الانتهاء')
          : l3(language, 'Refusé / Alerte', 'Blocked', 'تنبيه'),
      statusTone:
        ci.accessStatus === 'Granted'
          ? 'positive'
          : ci.accessStatus === 'Warning_Expiring'
          ? 'warning'
          : 'danger',
      metricPrimary: ci.planName || 'NFC',
      metricSecondary: hhmm(ci.timestamp),
      timeLabel: hhmm(ci.timestamp),
      sortKey: ci.timestamp || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'history',
      detailCols: [
        { label: l3(language, 'Adhérent', 'Member', 'العضو'), value: ci.memberName },
        { label: l3(language, 'Formule', 'Pass', 'الصيغة'), value: ci.planName || '—' },
        { label: l3(language, 'Heure', 'Time', 'الوقت'), value: hhmm(ci.timestamp) },
      ],
    });
  }

  for (const l of sortNewestFirst(leads, (x) => x.createdAt).slice(0, 6)) {
    events.push({
      id: `m-lead-${l.id}`,
      title: l.fullName,
      subtitle: [l.preferredPlanName || l.source, l.phoneNumber].filter(Boolean).join(' · '),
      categoryKey: 'lead',
      categoryBadge: l3(language, 'Inscription', 'Inquiry', 'طلب تسجيل'),
      statusLabel:
        l.status === 'Pending'
          ? l3(language, 'En attente', 'Pending', 'معلق')
          : l.status === 'Approved'
          ? l3(language, 'Approuvé', 'Approved', 'مقبول')
          : l3(language, 'Refusé', 'Declined', 'مرفوض'),
      statusTone: l.status === 'Pending' ? 'warning' : l.status === 'Approved' ? 'positive' : 'danger',
      metricPrimary: l.preferredPlanName || l.source || '—',
      metricSecondary: l.phoneNumber || '',
      timeLabel: hhmm(l.createdAt),
      sortKey: l.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'website',
      onNavigate: () => openWebsiteInboxAction('inquiries'),
    });
  }

  const isMembershipOpsOnly = ['staff', 'front_desk', 'coach'].includes(role);
  if (!isMembershipOpsOnly) {
    for (const s of sortNewestFirst(sales, (x) => x.createdAt).slice(0, 6)) {
      events.push({
        id: `m-sale-${s.id}`,
        title: s.memberName || l3(language, 'Vente Boutique Club', 'Club Merch Sale', 'مبيعات النادي'),
        subtitle: [`${s.items?.length || 0} art.`, s.paymentMethod].filter(Boolean).join(' · '),
        categoryKey: 'sale',
        categoryBadge: l3(language, 'Encaissement', 'POS Sale', 'تحصيل'),
        statusLabel: s.status === 'Refunded' ? l3(language, 'Remboursé', 'Refunded', 'مسترجع') : l3(language, 'Encaissé', 'Paid', 'مدفوع'),
        statusTone: s.status === 'Refunded' ? 'danger' : 'positive',
        metricPrimary: formatMoney(s.totalAmount, currency),
        metricSecondary: s.paymentMethod,
        timeLabel: hhmm(s.createdAt),
        sortKey: s.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'shop',
      });
    }
  }

  for (const ev of sortNewestFirst(schedule, (x) => x.startTime).slice(0, 4)) {
    events.push({
      id: `m-sched-${ev.id}`,
      title: ev.title,
      subtitle: [ev.trainerOrStaff, ev.roomOrArea].filter(Boolean).join(' · '),
      categoryKey: 'class',
      categoryBadge: l3(language, 'Séance', 'Session', 'حصة'),
      statusLabel: ev.enrolledCount >= ev.capacity ? l3(language, 'Complet', 'Full', 'مكتمل') : l3(language, 'Planifié', 'Scheduled', 'مبرمج'),
      statusTone: ev.enrolledCount >= ev.capacity ? 'warning' : 'info',
      metricPrimary: `${ev.enrolledCount}/${ev.capacity}`,
      metricSecondary: ev.startTime,
      timeLabel: ev.startTime,
      sortKey: `${todayIsoDate()}-${ev.startTime}`,
      actorOrBranch: ev.roomOrArea || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const m of sortNewestFirst(
    members.filter((x) => x.status === 'Active'),
    (x) => x.startDate || x.createdAt || x.expirationDate
  ).slice(0, 4)) {
    events.push({
      id: `m-mem-${m.id}`,
      title: m.fullName,
      subtitle: [m.membershipPlanName || l3(language, 'Abonnement actif', 'Active pass', 'اشتراك نشط'), m.phoneNumber].filter(Boolean).join(' · '),
      categoryKey: 'member',
      categoryBadge: l3(language, 'Adhésion', 'Membership', 'اشتراك'),
      statusLabel: l3(language, 'Actif', 'Active', 'نشط'),
      statusTone: 'positive',
      metricPrimary: m.membershipPlanName || 'Club',
      metricSecondary: m.expirationDate?.slice(0, 10) || '',
      timeLabel: hhmm(m.startDate || m.createdAt),
      sortKey: m.startDate || m.createdAt || `${todayIsoDate()}-01-mem`,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  for (const m of sortNewestFirst(
    members.filter((x) => x.status === 'Expired'),
    (x) => x.expirationDate
  ).slice(0, 3)) {
    events.push({
      id: `m-exp-${m.id}`,
      title: m.fullName,
      subtitle: m.membershipPlanName || l3(language, 'Renouvellement requis', 'Renewal required', 'تجديد مطلوب'),
      categoryKey: 'renewal',
      categoryBadge: l3(language, 'Échéance', 'Renewal', 'تجديد'),
      statusLabel: l3(language, 'Expiré', 'Expired', 'منتهي'),
      statusTone: 'danger',
      metricPrimary: m.expirationDate?.slice(0, 10) || '—',
      timeLabel: m.expirationDate?.slice(0, 10) || '—',
      sortKey: m.expirationDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'checkin', label: l3(language, 'Passages', 'Check-ins', 'الدخول') },
      { id: 'lead', label: l3(language, 'Inscriptions', 'Inquiries', 'التسجيلات') },
      ...(!isMembershipOpsOnly ? [{ id: 'sale', label: l3(language, 'Ventes', 'Sales', 'المبيعات') }] : []),
      { id: 'class', label: l3(language, 'Séances', 'Classes', 'الحصص') },
      { id: 'member', label: l3(language, 'Adhésions', 'Members', 'الأعضاء') },
      { id: 'renewal', label: l3(language, 'Échéances', 'Renewals', 'التجديدات') },
    ],
  };
}

export function buildAppointmentHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  appointments: Appointment[];
  sales?: Sale[];
  staff?: StaffMember[];
  members?: Member[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, role, appointments, sales = [], staff = [], members = [] } = params;
  const isStaff = role === 'staff' || role === 'stylist';
  const events: HomeDailyEvent[] = [];

  for (const a of sortNewestFirst(appointments, (x) => `${x.date || ''} ${x.startTime || ''}`).slice(0, 14)) {
    events.push({
      id: `appt-${a.id}`,
      title: a.clientName,
      subtitle: [a.serviceName, a.staffName].filter(Boolean).join(' · '),
      categoryKey: a.status === 'InChair' ? 'inchair' : a.status === 'Completed' ? 'completed' : 'booked',
      categoryBadge: a.serviceName || l3(language, 'Soin', 'Service', 'خدمة'),
      statusLabel:
        a.status === 'InChair'
          ? l3(language, 'En fauteuil', 'In Chair', 'قيد الخدمة')
          : a.status === 'Completed'
          ? l3(language, 'Terminé', 'Completed', 'مكتمل')
          : a.status === 'Cancelled'
          ? l3(language, 'Annulé', 'Cancelled', 'ملغى')
          : l3(language, 'Planifié', 'Booked', 'محجوز'),
      statusTone:
        a.status === 'InChair' || a.status === 'Completed'
          ? 'positive'
          : a.status === 'Cancelled'
          ? 'danger'
          : 'warning',
      metricPrimary: formatMoney(a.price, currency),
      metricSecondary: a.isPaid ? l3(language, 'Payé', 'Paid', 'مدفوع') : l3(language, 'À régler', 'Unpaid', 'غير مدفوع'),
      timeLabel: a.startTime,
      sortKey: `${a.date || ''} ${a.startTime || ''}`,
      actorOrBranch: a.staffName || branchName,
      targetScreen: isStaff ? 'scheduler' : a.isPaid ? 'finance' : 'scheduler',
      detailCols: [
        { label: l3(language, 'Client', 'Client', 'الزبون'), value: a.clientName },
        { label: l3(language, 'Praticien', 'Specialist', 'المختص'), value: a.staffName || '—' },
        { label: l3(language, 'Créneau', 'Time', 'الموعد'), value: `${a.date || ''} ${a.startTime}` },
      ],
    });
  }

  if (!isStaff) {
    for (const s of sortNewestFirst(sales, (x) => x.createdAt).slice(0, 5)) {
      events.push({
        id: `appt-sale-${s.id}`,
        title: s.memberName || l3(language, 'Vente Comptoir Salon', 'Retail Checkout', 'مبيعات الصالون'),
        subtitle: [`${s.items?.length || 0} art.`, s.paymentMethod].filter(Boolean).join(' · '),
        categoryKey: 'sale',
        categoryBadge: l3(language, 'Encaissement', 'Checkout', 'تحصيل'),
        statusLabel: s.status === 'Refunded' ? l3(language, 'Remboursé', 'Refunded', 'مسترجع') : l3(language, 'Encaissé', 'Paid', 'مدفوع'),
        statusTone: s.status === 'Refunded' ? 'danger' : 'positive',
        metricPrimary: formatMoney(s.totalAmount, currency),
        timeLabel: hhmm(s.createdAt),
        sortKey: s.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }
  }

  for (const st of staff.filter((x) => x.isClockedInToday).slice(0, 4)) {
    events.push({
      id: `appt-st-${st.id}`,
      title: st.fullName,
      subtitle: st.assignedChairOrStudio || st.role,
      categoryKey: 'shift',
      categoryBadge: l3(language, 'Praticien en Poste', 'On Floor', 'في الخدمة'),
      statusLabel: l3(language, 'En service', 'On shift', 'متاح'),
      statusTone: 'positive',
      metricPrimary: st.assignedChairOrStudio || st.role,
      timeLabel: st.lastClockInTime || l3(language, 'Poste', 'Shift', 'دوام'),
      sortKey: `${todayIsoDate()}-${st.lastClockInTime || '08:00'}-shift`,
      actorOrBranch: branchName,
      targetScreen: 'dashboard',
    });
  }

  for (const m of sortNewestFirst(members, (x) => x.lastVisitDate || x.startDate || x.createdAt).slice(0, 4)) {
    events.push({
      id: `appt-mem-${m.id}`,
      title: m.fullName,
      subtitle: [m.phoneNumber, m.membershipPlanName].filter(Boolean).join(' · '),
      categoryKey: 'client',
      categoryBadge: l3(language, 'Fiche Client', 'Client', 'زبون'),
      statusLabel: m.status === 'Active' ? l3(language, 'Régulier', 'Active', 'نشط') : m.status,
      statusTone: m.status === 'Active' ? 'info' : 'neutral',
      metricPrimary: m.lastVisitDate?.slice(0, 10) || l3(language, 'Nouveau', 'New', 'جديد'),
      timeLabel: hhmm(m.lastVisitDate || m.createdAt),
      sortKey: m.lastVisitDate || m.startDate || m.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'inchair', label: l3(language, 'En fauteuil', 'In Chair', 'جارية') },
      { id: 'booked', label: l3(language, 'À venir', 'Upcoming', 'قادمة') },
      { id: 'completed', label: l3(language, 'Terminés', 'Completed', 'مكتملة') },
      ...(!isStaff ? [{ id: 'sale', label: l3(language, 'Caisse', 'Checkout', 'المبيعات') }] : []),
      { id: 'shift', label: l3(language, 'Équipe', 'Team', 'الفريق') },
      { id: 'client', label: l3(language, 'Clients', 'Clients', 'الزبائن') },
    ],
  };
}

export function buildPosHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  sales: Sale[];
  parkedOrders: ParkedOrder[];
  products: Product[];
  staff?: StaffMember[];
  members?: Member[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, sales, parkedOrders, products, staff = [], members = [] } = params;
  const events: HomeDailyEvent[] = [];

  for (const s of sortNewestFirst(sales, (x) => x.createdAt).slice(0, 10)) {
    events.push({
      id: `pos-sale-${s.id}`,
      title: s.memberName || l3(language, 'Client Comptoir', 'Walk-in Sale', 'بيع مباشر'),
      subtitle: [`${s.items?.length || 0} art.`, s.paymentMethod].filter(Boolean).join(' · '),
      categoryKey: 'sale',
      categoryBadge: l3(language, 'Ticket POS', 'POS Ticket', 'وصل بيع'),
      statusLabel:
        s.status === 'Refunded'
          ? l3(language, 'Remboursé', 'Refunded', 'مسترجع')
          : s.status === 'Voided'
          ? l3(language, 'Annulé', 'Voided', 'ملغى')
          : l3(language, 'Encaissé', 'Paid', 'مدفوع'),
      statusTone: s.status === 'Refunded' || s.status === 'Voided' ? 'danger' : 'positive',
      metricPrimary: formatMoney(s.totalAmount, currency),
      metricSecondary: s.paymentMethod,
      timeLabel: hhmm(s.createdAt),
      sortKey: s.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'registrations',
    });
  }

  for (const po of sortNewestFirst(parkedOrders, (x) => x.createdAt).slice(0, 4)) {
    events.push({
      id: `pos-park-${po.id}`,
      title: po.referenceName || po.customerName || l3(language, 'Panier suspendu', 'Parked cart', 'سلة معلقة'),
      subtitle: `${po.items?.length || 0} ${l3(language, 'articles en attente', 'items held', 'عناصر')}`,
      categoryKey: 'parked',
      categoryBadge: l3(language, 'Suspendu', 'Parked', 'معلق'),
      statusLabel: l3(language, 'En attente', 'On Hold', 'بانتظار الدفع'),
      statusTone: 'warning',
      metricPrimary: formatMoney(po.totalAmount, currency),
      timeLabel: l3(language, 'En caisse', 'Active', 'بالصندوق'),
      sortKey: po.createdAt || `${todayIsoDate()}-99-parked`,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  for (const p of [...products]
    .filter((x) => x.stockQuantity <= x.reorderLevel)
    .sort((a, b) => a.stockQuantity - b.stockQuantity)
    .slice(0, 5)) {
    events.push({
      id: `pos-low-${p.id}`,
      title: p.name,
      subtitle: [p.sku, p.category].filter(Boolean).join(' · '),
      categoryKey: 'stock',
      categoryBadge: l3(language, 'Alerte Stock', 'Stock Alert', 'تنبيه مخزون'),
      statusLabel:
        p.stockQuantity <= 0
          ? l3(language, 'Rupture', 'Out of stock', 'نفاد')
          : l3(language, 'Seuil bas', 'Low stock', 'منخفض'),
      statusTone: p.stockQuantity <= 0 ? 'danger' : 'warning',
      metricPrimary: `${p.stockQuantity} ${p.unit || 'u'}`,
      metricSecondary: `Min ${p.reorderLevel}`,
      timeLabel: l3(language, 'Stock', 'Stock', 'المخزون'),
      sortKey: `${todayIsoDate()}-00-stock`,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const st of staff.filter((x) => x.isClockedInToday).slice(0, 4)) {
    events.push({
      id: `pos-reg-${st.id}`,
      title: st.fullName,
      subtitle: st.assignedRegisterId || l3(language, 'Caisse ouverte', 'Active register', 'صندوق نشط'),
      categoryKey: 'register',
      categoryBadge: l3(language, 'Session Caisse', 'Register', 'الصندوق'),
      statusLabel: l3(language, 'En poste', 'On Shift', 'في الخدمة'),
      statusTone: 'positive',
      metricPrimary: st.assignedRegisterId || 'POS',
      timeLabel: st.lastClockInTime || l3(language, 'Ouvert', 'Open', 'مفتوح'),
      sortKey: `${todayIsoDate()}-${st.lastClockInTime || '08:00'}-reg`,
      actorOrBranch: branchName,
      targetScreen: 'history',
    });
  }

  for (const m of sortNewestFirst(
    members.filter((x) => (x.balance || 0) > 0 || Number(x.segmentData?.loyaltyPoints || 0) > 0),
    (x) => x.lastVisitDate || x.createdAt
  ).slice(0, 3)) {
    const creditBal = m.balance || 0;
    const loyaltyPts = Number(m.segmentData?.loyaltyPoints || 0);
    events.push({
      id: `pos-cli-${m.id}`,
      title: m.fullName,
      subtitle: [
        creditBal > 0 ? l3(language, 'Encours client', 'Store credit', 'رصيد آجل') : l3(language, 'Fidélité', 'Loyalty', 'ولاء'),
        m.phoneNumber,
      ].filter(Boolean).join(' · '),
      categoryKey: 'client',
      categoryBadge: l3(language, 'Client POS', 'Customer', 'زبون'),
      statusLabel: creditBal > 0 ? l3(language, 'Crédit actif', 'Balance due', 'رصيد') : l3(language, 'Fidèle', 'VIP', 'نقاط'),
      statusTone: creditBal > 0 ? 'warning' : 'positive',
      metricPrimary: creditBal > 0 ? formatMoney(creditBal, currency) : `${loyaltyPts} pts`,
      timeLabel: hhmm(m.lastVisitDate || m.createdAt),
      sortKey: m.lastVisitDate || m.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'sale', label: l3(language, 'Tickets', 'Tickets', 'الفواتير') },
      { id: 'parked', label: l3(language, 'Suspendus', 'Parked', 'المعلقة') },
      { id: 'stock', label: l3(language, 'Alertes Stock', 'Low Stock', 'تنبيهات المخزون') },
      { id: 'register', label: l3(language, 'Caisses', 'Registers', 'الصناديق') },
      { id: 'client', label: l3(language, 'Clients', 'Customers', 'الزبائن') },
    ],
  };
}

export function buildEducationHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  sessions: EduSession[];
  admissions: EduAdmissionLead[];
  enrollments: EduEnrollment[];
  cohorts?: EduCohort[];
  students?: EduStudent[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    role,
    sessions,
    admissions,
    enrollments,
    cohorts = [],
    students = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  for (const ses of sortNewestFirst(sessions, (x) => `${x.date || ''} ${x.startTime || ''}`).slice(0, 8)) {
    events.push({
      id: `edu-ses-${ses.id}`,
      title: ses.cohortName,
      subtitle: [ses.instructorName, ses.classroomName].filter(Boolean).join(' · '),
      categoryKey: 'session',
      categoryBadge: l3(language, 'Séance Cours', 'Class', 'حصة'),
      statusLabel:
        ses.status === 'InProgress'
          ? l3(language, 'En cours', 'In Progress', 'جارية')
          : ses.status === 'Cancelled'
          ? l3(language, 'Annulée', 'Cancelled', 'ملغاة')
          : l3(language, 'Planifiée', 'Scheduled', 'مبرمجة'),
      statusTone: ses.status === 'InProgress' ? 'positive' : ses.status === 'Cancelled' ? 'danger' : 'info',
      metricPrimary: `${ses.startTime}–${ses.endTime}`,
      metricSecondary: ses.date,
      timeLabel: ses.startTime,
      sortKey: `${ses.date || ''} ${ses.startTime || ''}`,
      actorOrBranch: ses.classroomName || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const ad of sortNewestFirst(admissions, (x) => x.createdAt).slice(0, 5)) {
    events.push({
      id: `edu-adm-${ad.id}`,
      title: ad.studentName,
      subtitle: [ad.desiredCourseTitle, ad.phone].filter(Boolean).join(' · '),
      categoryKey: 'admission',
      categoryBadge: l3(language, 'Admission', 'Admission', 'قبول'),
      statusLabel: ad.stage,
      statusTone: ad.stage === 'Admitted' || ad.stage === 'Enrolled' ? 'positive' : ad.stage === 'Declined' ? 'danger' : 'warning',
      metricPrimary: ad.desiredCourseTitle || '—',
      timeLabel: l3(language, 'Candidat', 'Applicant', 'مترشح'),
      sortKey: ad.createdAt || `${todayIsoDate()}-01-adm`,
      actorOrBranch: branchName,
      targetScreen: 'website',
      onNavigate: () => openWebsiteInboxAction('admissions'),
    });
  }

  for (const co of sortNewestFirst(cohorts, (x) => x.startDate || x.createdAt).slice(0, 4)) {
    const doneMilestones = co.syllabusMilestones?.filter((m) => m.completed).length || 0;
    const totalMilestones = co.syllabusMilestones?.length || 0;
    events.push({
      id: `edu-coh-${co.id}`,
      title: co.name,
      subtitle: [co.courseTitle, co.instructorName].filter(Boolean).join(' · '),
      categoryKey: 'cohort',
      categoryBadge: l3(language, 'Cohorte', 'Cohort', 'فوج'),
      statusLabel: co.status,
      statusTone: co.status === 'InProgress' ? 'positive' : co.status === 'Enrolling' ? 'warning' : 'info',
      metricPrimary: totalMilestones > 0 ? `${doneMilestones}/${totalMilestones} jalons` : `${co.enrolledCount}/${co.maxStudents}`,
      timeLabel: co.startDate,
      sortKey: co.startDate || co.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: co.classroomName || branchName,
      targetScreen: 'shop',
    });
  }

  for (const st of sortNewestFirst(
    students.filter((x) => x.status === 'Suspended' || (x.attendanceRatePercent !== undefined && x.attendanceRatePercent < 80)),
    (x) => x.createdAt
  ).slice(0, 4)) {
    events.push({
      id: `edu-stu-${st.id}`,
      title: st.fullName,
      subtitle: [st.schoolGrade || st.phone, st.attendanceRatePercent !== undefined ? `${st.attendanceRatePercent}% assiduité` : ''].filter(Boolean).join(' · '),
      categoryKey: 'student',
      categoryBadge: l3(language, 'Suivi Apprenant', 'Student Alert', 'متابعة طالب'),
      statusLabel: st.status === 'Suspended' ? l3(language, 'Suspendu', 'Suspended', 'موقوف') : l3(language, 'Assiduité basse', 'Low attendance', 'غياب متكرر'),
      statusTone: st.status === 'Suspended' ? 'danger' : 'warning',
      metricPrimary: st.attendanceRatePercent !== undefined ? `${st.attendanceRatePercent}%` : st.status,
      timeLabel: st.schoolGrade || '—',
      sortKey: st.createdAt || `${todayIsoDate()}-00-stu`,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  const isEduInstructor = role === 'staff' || role === 'instructor';
  if (!isEduInstructor) {
    for (const en of sortNewestFirst(
      enrollments.filter((x) => x.balanceDue > 0 || x.paymentStatus === 'Paid'),
      (x) => x.enrolledAt
    ).slice(0, 5)) {
      events.push({
        id: `edu-enr-${en.id}`,
        title: en.studentName,
        subtitle: en.cohortName,
        categoryKey: 'tuition',
        categoryBadge: l3(language, 'Scolarité', 'Tuition', 'الأقساط'),
        statusLabel: en.paymentStatus,
        statusTone: en.paymentStatus === 'Paid' ? 'positive' : en.paymentStatus === 'Overdue' ? 'danger' : 'warning',
        metricPrimary: formatMoney(en.balanceDue, currency),
        timeLabel: l3(language, 'Échéance', 'Billing', 'القسط'),
        sortKey: en.enrolledAt || `${todayIsoDate()}-02-enr`,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'session', label: l3(language, 'Séances', 'Classes', 'الحصص') },
      { id: 'admission', label: l3(language, 'Admissions', 'Admissions', 'القبول') },
      { id: 'cohort', label: l3(language, 'Cohortes', 'Cohorts', 'الأفواج') },
      { id: 'student', label: l3(language, 'Alertes Élèves', 'Students', 'الطلبة') },
      ...(!isEduInstructor ? [{ id: 'tuition', label: l3(language, 'Scolarité', 'Tuition', 'الأقساط') }] : []),
    ],
  };
}

export function buildProjectMilestoneHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  projects: PMProject[];
  printOrders: PMPrintOrder[];
  bats: PMBatDeliverable[];
  missions: PMMission[];
  attendances: PMAttendance[];
  expenses: PMExpense[];
  payrollBatches: PMPayrollBatch[];
  ccpSlips?: PMCcpSlip[];
  equipment?: PMEquipmentStock[];
  talents?: PMTalent[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    role,
    projects,
    printOrders,
    bats,
    missions,
    attendances,
    expenses,
    payrollBatches,
    ccpSlips = [],
    equipment = [],
    talents = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  const isDirExec = role === 'direction' || role === 'account_director';
  const isCfo = role === 'cfo_auditor';

  if (isDirExec || role === 'chef_projet') {
    for (const p of sortNewestFirst(projects, (x) => x.endDate || x.createdAt).slice(0, 5)) {
      events.push({
        id: `pm-proj-${p.id}`,
        title: p.title,
        subtitle: [p.clientName, p.projectManagerName].filter(Boolean).join(' · '),
        categoryKey: 'project',
        categoryBadge: l3(language, 'Projet', 'Project', 'مشروع'),
        statusLabel: p.status,
        statusTone: p.status === 'closed' || p.status === 'completed' ? 'neutral' : 'positive',
        metricPrimary: formatMoney(p.budgetCapDzd, currency),
        timeLabel: p.endDate?.slice(0, 10) || '—',
        sortKey: p.endDate || FALLBACK_SORT_DATE,
        actorOrBranch: p.projectManagerName || branchName,
        targetScreen: isDirExec ? 'pm_dir_projects' : 'pm_cp_projects',
        targetPmSubScreen: isDirExec ? 'projects' : 'portfolio',
      });
    }
  }

  if (role === 'chef_projet' || role === 'crea') {
    for (const b of sortNewestFirst(bats, (x) => x.createdAt).slice(0, 5)) {
      events.push({
        id: `pm-bat-${b.id}`,
        title: b.title,
        subtitle: [b.projectTitle, b.versionCode, `${b.resolutionDpi} DPI`].filter(Boolean).join(' · '),
        categoryKey: 'bat',
        categoryBadge: 'BAT / Créa',
        statusLabel:
          b.approvalStatus === 'approved'
            ? l3(language, 'Validé', 'Approved', 'معتمد')
            : b.approvalStatus === 'revision_requested'
            ? l3(language, 'Révision', 'Revision', 'مراجعة')
            : l3(language, 'En revue', 'Pending', 'قيد المراجعة'),
        statusTone: b.approvalStatus === 'approved' ? 'positive' : b.approvalStatus === 'revision_requested' ? 'danger' : 'warning',
        metricPrimary: `${b.resolutionDpi} DPI`,
        timeLabel: b.versionCode || 'V1',
        sortKey: b.createdAt || `${todayIsoDate()}-05-bat`,
        actorOrBranch: branchName,
        targetScreen: role === 'crea' ? 'pm_crea_kanban' : 'pm_cp_files',
        targetPmSubScreen: role === 'crea' ? 'demandes' : 'bat',
      });
    }
    for (const po of sortNewestFirst(printOrders, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `pm-po-${po.id}`,
        title: `${po.orderNumber} · ${po.projectTitle}`,
        subtitle: `${po.items?.length || 0} ${l3(language, 'supports PLV', 'items', 'عناصر')}`,
        categoryKey: 'print',
        categoryBadge: l3(language, 'Impression', 'Print', 'طباعة'),
        statusLabel: po.status,
        statusTone: po.status === 'delivered' ? 'positive' : 'warning',
        metricPrimary: formatMoney(po.totalCostDzd, currency),
        timeLabel: po.orderNumber,
        sortKey: po.createdAt || `${todayIsoDate()}-04-po`,
        actorOrBranch: branchName,
        targetScreen: 'pm_cp_orders',
        targetPmSubScreen: 'orders',
      });
    }
  }

  if (role === 'superviseur' || role === 'rh') {
    for (const m of sortNewestFirst(missions, (x) => `${x.startDate || ''} ${x.dailyStartHour || ''}`).slice(0, 5)) {
      events.push({
        id: `pm-mis-${m.id}`,
        title: `${m.code} · ${m.title}`,
        subtitle: [m.wilayaName, m.venueName].filter(Boolean).join(' · '),
        categoryKey: 'mission',
        categoryBadge: l3(language, 'Mission Terrain', 'Mission', 'مهمة'),
        statusLabel: m.status === 'live_today' ? l3(language, 'En direct', 'Live', 'مباشرة') : m.status,
        statusTone: m.status === 'live_today' ? 'positive' : m.status === 'cancelled' ? 'danger' : 'warning',
        metricPrimary: `${m.requiredStaffCount} staff`,
        timeLabel: m.dailyStartHour,
        sortKey: `${m.startDate || ''} ${m.dailyStartHour}`,
        actorOrBranch: m.wilayaName || branchName,
        targetScreen: 'pm_sup_missions',
        targetPmSubScreen: 'missions',
      });
    }
    for (const a of sortNewestFirst(attendances, (x) => `${x.date || ''} ${x.checkInTime || ''}`).slice(0, 4)) {
      events.push({
        id: `pm-att-${a.id}`,
        title: a.talentName,
        subtitle: [a.date, a.checkInTime].filter(Boolean).join(' · '),
        categoryKey: 'attendance',
        categoryBadge: l3(language, 'Pointage', 'Roll Call', 'الحضور'),
        statusLabel: a.status,
        statusTone: a.status === 'present' ? 'positive' : a.status === 'late' ? 'warning' : 'danger',
        metricPrimary: formatMoney(a.grossPayableDzd, currency),
        timeLabel: a.checkInTime || a.date,
        sortKey: `${a.date} ${a.checkInTime || ''}`,
        actorOrBranch: branchName,
        targetScreen: 'pm_sup_attendance',
        targetPmSubScreen: 'attendance',
      });
    }
  }

  if (role === 'rh') {
    for (const t of sortNewestFirst(talents, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `pm-tal-${t.id}`,
        title: t.fullName,
        subtitle: [t.wilayaName, t.desiredRoles?.slice(0, 2).join(', ')].filter(Boolean).join(' · '),
        categoryKey: 'talent',
        categoryBadge: l3(language, 'Vivier RH', 'Talent Pool', 'بنك المواهب'),
        statusLabel: t.isHrVerified ? l3(language, 'Vérifié', 'Verified', 'موثق') : l3(language, 'En revue', 'In Review', 'قيد المراجعة'),
        statusTone: t.isHrVerified ? 'positive' : 'warning',
        metricPrimary: `${t.consolidatedScore?.toFixed(1) || '4.5'}/5`,
        timeLabel: t.wilayaName || 'DZ',
        sortKey: t.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'pm_rh_talents',
        targetPmSubScreen: 'talents',
      });
    }
  }

  if (role === 'direction' || isCfo || role === 'compta' || role === 'chef_projet' || role === 'superviseur') {
    for (const e of sortNewestFirst(expenses, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `pm-exp-${e.id}`,
        title: e.title,
        subtitle: [e.projectTitle, e.declaredByUserName].filter(Boolean).join(' · '),
        categoryKey: 'expense',
        categoryBadge: l3(language, 'Note de Frais', 'Expense', 'مصروف'),
        statusLabel: e.status,
        statusTone:
          e.status === 'approved_by_direction' || e.status === 'audited_and_paid'
            ? 'positive'
            : e.status === 'rejected'
            ? 'danger'
            : 'warning',
        metricPrimary: formatMoney(e.amountDzd, currency),
        timeLabel: e.createdAt?.slice(0, 10) || '—',
        sortKey: e.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: e.declaredByUserName || branchName,
        targetScreen:
          role === 'compta'
            ? 'pm_compta_expenses'
            : role === 'chef_projet'
            ? 'pm_cp_expenses'
            : role === 'superviseur'
            ? 'pm_sup_expenses'
            : isCfo
            ? 'pm_dir_approvals'
            : 'pm_dir_projects',
        targetPmSubScreen:
          role === 'compta' || role === 'chef_projet'
            ? 'expenses'
            : role === 'superviseur'
            ? 'expense'
            : 'approvals',
      });
    }
  }

  if (role === 'direction' || isCfo || role === 'compta') {
    for (const b of sortNewestFirst(payrollBatches, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `pm-pay-${b.id}`,
        title: b.batchNumber,
        subtitle: [b.projectTitle, `${b.totalBeneficiaries} bénéf.`].filter(Boolean).join(' · '),
        categoryKey: 'payroll',
        categoryBadge: l3(language, 'Paie / CCP', 'Payroll', 'الرواتب'),
        statusLabel: b.status,
        statusTone: b.status === 'disbursed' ? 'positive' : 'warning',
        metricPrimary: formatMoney(b.totalAmountDzd, currency),
        timeLabel: b.batchNumber,
        sortKey: b.createdAt || `${todayIsoDate()}-03-pay`,
        actorOrBranch: branchName,
        targetScreen: role === 'direction' ? 'pm_dir_projects' : isCfo ? 'pm_dir_approvals' : 'pm_compta_payroll',
        targetPmSubScreen: role === 'direction' || isCfo ? 'approvals' : 'payroll',
      });
    }
  }

  if (role === 'compta' || isCfo) {
    for (const c of sortNewestFirst(ccpSlips, (x) => x.printedAt || x.createdAt).slice(0, 4)) {
      events.push({
        id: `pm-ccp-${c.id}`,
        title: c.beneficiaryName,
        subtitle: `CCP ${c.ccpNumber}-${c.ccpKey}`,
        categoryKey: 'ccp',
        categoryBadge: 'CCP Poste',
        statusLabel: c.isPrinted ? l3(language, 'Émis', 'Printed', 'صادر') : l3(language, 'Prêt', 'Ready', 'جاهز'),
        statusTone: c.isPrinted ? 'positive' : 'info',
        metricPrimary: formatMoney(c.amountDzd, currency),
        timeLabel: hhmm(c.printedAt || c.createdAt),
        sortKey: c.printedAt || c.createdAt || `${todayIsoDate()}-03-ccp`,
        actorOrBranch: c.wilayaName || branchName,
        targetScreen: 'pm_compta_ccp',
        targetPmSubScreen: 'ccp',
      });
    }
  }

  if (role === 'compta' || role === 'superviseur') {
    for (const eq of sortNewestFirst(
      equipment.filter((x) => x.currentStatus !== 'in_stock'),
      (x) => x.createdAt
    ).slice(0, 4)) {
      events.push({
        id: `pm-eq-${eq.id}`,
        title: eq.title,
        subtitle: [eq.assetCode, eq.currentCustodianName || eq.category].filter(Boolean).join(' · '),
        categoryKey: 'equipment',
        categoryBadge: l3(language, 'Matériel PLV', 'Equipment', 'عتاد'),
        statusLabel: eq.currentStatus === 'in_maintenance' ? l3(language, 'Maintenance', 'Maintenance', 'صيانة') : l3(language, 'Déployé', 'Deployed', 'في مهمة'),
        statusTone: eq.currentStatus === 'in_maintenance' ? 'danger' : 'warning',
        metricPrimary: eq.assetCode,
        timeLabel: eq.category,
        sortKey: eq.createdAt || `${todayIsoDate()}-01-eq`,
        actorOrBranch: branchName,
        targetScreen: 'pm_compta_stock',
        targetPmSubScreen: 'stock',
      });
    }
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'project', label: l3(language, 'Projets', 'Projects', 'المشاريع') },
      { id: 'bat', label: 'BAT / Créa' },
      { id: 'print', label: l3(language, 'Impressions', 'Print', 'الطباعة') },
      { id: 'mission', label: l3(language, 'Missions', 'Missions', 'المهمات') },
      { id: 'attendance', label: l3(language, 'Pointage', 'Roll Call', 'الحضور') },
      { id: 'talent', label: l3(language, 'Talents', 'Talents', 'المواهب') },
      { id: 'expense', label: l3(language, 'Frais', 'Expenses', 'المصاريف') },
      { id: 'payroll', label: l3(language, 'Paie', 'Payroll', 'الرواتب') },
      { id: 'ccp', label: 'CCP' },
      { id: 'equipment', label: l3(language, 'Matériel', 'Equipment', 'العتاد') },
    ],
  };
}

export function buildVenueHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  bookings: RentalBooking[];
  deposits: SecurityDepositRecord[];
  units?: RentableUnit[];
  renters?: RentalRenter[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, bookings, deposits, units = [], renters = [] } = params;
  const events: HomeDailyEvent[] = [];

  for (const b of sortNewestFirst(bookings, (x) => x.startDateTime || x.createdAt).slice(0, 10)) {
    events.push({
      id: `ren-bk-${b.id}`,
      title: `${b.unitName} · ${b.renterName}`,
      subtitle: [b.purpose, b.startDateTime?.slice(0, 16)].filter(Boolean).join(' · '),
      categoryKey: 'booking',
      categoryBadge: l3(language, 'Réservation', 'Booking', 'حجز'),
      statusLabel: b.status,
      statusTone: b.status === 'CheckedIn' || b.status === 'Confirmed' ? 'positive' : b.status === 'Cancelled' ? 'danger' : 'warning',
      metricPrimary: formatMoney(b.totalAmount, currency),
      timeLabel: hhmm(b.startDateTime),
      sortKey: b.startDateTime || FALLBACK_SORT_DATE,
      actorOrBranch: b.unitName || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const d of sortNewestFirst(deposits, (x) => x.collectedAt).slice(0, 6)) {
    events.push({
      id: `ren-dep-${d.id}`,
      title: d.renterName,
      subtitle: [d.unitName, d.paymentMethod].filter(Boolean).join(' · '),
      categoryKey: 'deposit',
      categoryBadge: l3(language, 'Caution', 'Deposit', 'ضمان'),
      statusLabel: d.status,
      statusTone: d.status === 'Held' ? 'warning' : d.status === 'Released' ? 'positive' : 'danger',
      metricPrimary: formatMoney(d.amount, currency),
      timeLabel: d.paymentMethod,
      sortKey: d.collectedAt || `${todayIsoDate()}-02-dep`,
      actorOrBranch: d.unitName || branchName,
      targetScreen: 'finance',
    });
  }

  for (const u of sortNewestFirst(
    units.filter((x) => x.status !== 'Available'),
    (x) => x.updatedAt || x.lastMaintenanceAt || x.createdAt
  ).slice(0, 4)) {
    events.push({
      id: `ren-unit-${u.id}`,
      title: `${u.code} · ${u.name}`,
      subtitle: `${u.type} · ${u.capacity} pers.`,
      categoryKey: 'unit',
      categoryBadge: l3(language, 'Espace', 'Space', 'قاعة'),
      statusLabel: u.status === 'Maintenance' ? l3(language, 'Maintenance', 'Maintenance', 'صيانة') : l3(language, 'Occupée', 'Occupied', 'مشغولة'),
      statusTone: u.status === 'Maintenance' ? 'danger' : 'warning',
      metricPrimary: `${formatMoney(u.hourlyRate, currency)}/h`,
      timeLabel: u.code,
      sortKey: u.updatedAt || u.lastMaintenanceAt || u.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  for (const r of sortNewestFirst(renters, (x) => x.createdAt).slice(0, 4)) {
    events.push({
      id: `ren-rnt-${r.id}`,
      title: r.fullName,
      subtitle: [r.companyName, r.phone].filter(Boolean).join(' · '),
      categoryKey: 'renter',
      categoryBadge: l3(language, 'Organisateur', 'Renter', 'مستأجر'),
      statusLabel: `${r.totalBookings} rés.`,
      statusTone: 'info',
      metricPrimary: formatMoney(r.totalSpent, r.currency || currency),
      timeLabel: hhmm(r.createdAt),
      sortKey: r.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'booking', label: l3(language, 'Réservations', 'Bookings', 'الحجوزات') },
      { id: 'deposit', label: l3(language, 'Cautions', 'Deposits', 'الضمانات') },
      { id: 'unit', label: l3(language, 'Salles', 'Spaces', 'القاعات') },
      { id: 'renter', label: l3(language, 'Locataires', 'Renters', 'المستأجرون') },
    ],
  };
}

export function buildFreelanceHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  timeLogs: TimeLogEntry[];
  invoices: FreelanceInvoice[];
  proposals: FreelanceProposal[];
  projects: FreelanceProject[];
  clients?: FreelanceClient[];
  activeTimer?: { isRunning: boolean; projectTitle?: string; elapsedMinutes?: number };
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    timeLogs,
    invoices,
    proposals,
    projects,
    clients = [],
    activeTimer,
  } = params;
  const events: HomeDailyEvent[] = [];

  if (activeTimer?.isRunning) {
    events.push({
      id: 'frl-live-timer',
      title: activeTimer.projectTitle || l3(language, 'Session en cours', 'Active sprint', 'جلسة عمل جارية'),
      subtitle: l3(language, 'Chronomètre studio en direct', 'Live studio timer running', 'مؤقت العمل نشط الآن'),
      categoryKey: 'timer',
      categoryBadge: l3(language, 'Chrono Live', 'Live Timer', 'مؤقت حي'),
      statusLabel: l3(language, 'En cours', 'Running', 'جاري'),
      statusTone: 'positive',
      metricPrimary: `${activeTimer.elapsedMinutes || 0} min`,
      timeLabel: l3(language, 'Maintenant', 'Now', 'الآن'),
      sortKey: `${todayIsoDate()}T23:59:59`,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const tl of sortNewestFirst(timeLogs, (x) => x.date).slice(0, 6)) {
    events.push({
      id: `frl-tl-${tl.id}`,
      title: tl.taskDescription,
      subtitle: [tl.projectTitle, tl.date].filter(Boolean).join(' · '),
      categoryKey: 'timelog',
      categoryBadge: l3(language, 'Temps', 'Time Log', 'ساعات العمل'),
      statusLabel: tl.isInvoiced ? l3(language, 'Facturé', 'Invoiced', 'مفوترة') : l3(language, 'À facturer', 'Unbilled', 'غير مفوترة'),
      statusTone: tl.isInvoiced ? 'positive' : 'warning',
      metricPrimary: `${(tl.durationSeconds / 3600).toFixed(1)}h`,
      timeLabel: tl.date,
      sortKey: tl.date || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const inv of sortNewestFirst(invoices, (x) => x.dueDate).slice(0, 6)) {
    events.push({
      id: `frl-inv-${inv.id}`,
      title: `${inv.invoiceNumber} · ${inv.clientName}`,
      subtitle: inv.dueDate,
      categoryKey: 'invoice',
      categoryBadge: l3(language, 'Facture', 'Invoice', 'فاتورة'),
      statusLabel: inv.status,
      statusTone: inv.status === 'Paid' ? 'positive' : inv.status === 'Overdue' ? 'danger' : 'warning',
      metricPrimary: formatMoney(inv.totalAmount, inv.currency || currency),
      timeLabel: inv.dueDate,
      sortKey: inv.dueDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  for (const pr of sortNewestFirst(proposals, (x) => x.validUntil).slice(0, 4)) {
    events.push({
      id: `frl-pr-${pr.id}`,
      title: pr.title,
      subtitle: [pr.clientName, pr.validUntil].filter(Boolean).join(' · '),
      categoryKey: 'proposal',
      categoryBadge: l3(language, 'Devis', 'Proposal', 'عرض سعر'),
      statusLabel: pr.status,
      statusTone: pr.status === 'Accepted' ? 'positive' : pr.status === 'Declined' ? 'danger' : 'warning',
      metricPrimary: formatMoney(pr.proposedBudget, pr.currency || currency),
      timeLabel: pr.validUntil,
      sortKey: pr.validUntil || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'registrations',
    });
  }

  for (const pj of sortNewestFirst(projects, (x) => x.deadline || x.createdAt).slice(0, 3)) {
    events.push({
      id: `frl-pj-${pj.id}`,
      title: pj.title,
      subtitle: [pj.clientName, pj.deadline].filter(Boolean).join(' · '),
      categoryKey: 'project',
      categoryBadge: l3(language, 'Projet', 'Project', 'مشروع'),
      statusLabel: pj.stage,
      statusTone: pj.stage === 'Approved' || pj.stage === 'Billed' ? 'positive' : 'info',
      metricPrimary: formatMoney(pj.budget, pj.currency || currency),
      timeLabel: pj.deadline,
      sortKey: pj.deadline || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const cl of sortNewestFirst(clients, (x) => x.createdAt).slice(0, 3)) {
    events.push({
      id: `frl-cl-${cl.id}`,
      title: cl.name,
      subtitle: [cl.company, cl.status].filter(Boolean).join(' · '),
      categoryKey: 'client',
      categoryBadge: l3(language, 'Client Studio', 'Client', 'عميل'),
      statusLabel: cl.status === 'ActiveRetainer' ? l3(language, 'Forfait', 'Retainer', 'عقد شهري') : cl.status,
      statusTone: cl.status === 'ActiveRetainer' ? 'positive' : 'info',
      metricPrimary: formatMoney(cl.lifetimeBilled, cl.currency || currency),
      timeLabel: hhmm(cl.createdAt),
      sortKey: cl.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      ...(activeTimer?.isRunning ? [{ id: 'timer', label: l3(language, 'Chrono', 'Timer', 'المؤقت') }] : []),
      { id: 'timelog', label: l3(language, 'Heures', 'Time Logs', 'الساعات') },
      { id: 'invoice', label: l3(language, 'Factures', 'Invoices', 'الفواتير') },
      { id: 'proposal', label: l3(language, 'Devis', 'Proposals', 'العروض') },
      { id: 'project', label: l3(language, 'Projets', 'Projects', 'المشاريع') },
      { id: 'client', label: l3(language, 'Clients', 'Clients', 'العملاء') },
    ],
  };
}

export function buildTradingHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  salesDocs: CommercialDocument[];
  purchaseDocs: PurchaseDocument[];
  warehouses: WarehouseDepot[];
  clients?: B2bClient[];
  products?: Product[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    salesDocs,
    purchaseDocs,
    warehouses,
    clients = [],
    products = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  for (const d of sortNewestFirst(salesDocs, (x) => x.date).slice(0, 8)) {
    events.push({
      id: `trd-s-${d.id}`,
      title: `${d.docNumber} · ${d.clientName}`,
      subtitle: [d.type.toUpperCase(), d.date].join(' · '),
      categoryKey: 'sales',
      categoryBadge: d.type.toUpperCase(),
      statusLabel: d.status,
      statusTone: d.status === 'Paid' ? 'positive' : d.status === 'Canceled' ? 'danger' : 'warning',
      metricPrimary: formatMoney(d.netToPay, d.currency || currency),
      timeLabel: d.date,
      sortKey: d.date || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'trading_sales',
    });
  }

  for (const p of sortNewestFirst(purchaseDocs, (x) => x.orderDate).slice(0, 6)) {
    events.push({
      id: `trd-p-${p.id}`,
      title: `${p.docNumber} · ${p.supplierName}`,
      subtitle: [p.type.toUpperCase(), p.orderDate].join(' · '),
      categoryKey: 'purchases',
      categoryBadge: l3(language, 'Achat B2B', 'Purchase', 'شراء'),
      statusLabel: p.status,
      statusTone: p.status === 'Paid' || p.status === 'Received' ? 'positive' : 'warning',
      metricPrimary: formatMoney(p.totalTtc, p.currency || currency),
      timeLabel: p.orderDate,
      sortKey: p.orderDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'trading_purchases',
    });
  }

  for (const c of [...clients]
    .filter((x) => (x.outstandingBalance || 0) > 0)
    .sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0))
    .slice(0, 4)) {
    const overLimit = c.outstandingBalance > c.creditLimit;
    events.push({
      id: `trd-cred-${c.id}`,
      title: c.companyName,
      subtitle: [c.city, c.nif ? `NIF ${c.nif}` : ''].filter(Boolean).join(' · '),
      categoryKey: 'credit',
      categoryBadge: l3(language, 'Encours B2B', 'Credit Alert', 'سقف العميل'),
      statusLabel: overLimit ? l3(language, 'Plafond dépassé', 'Over limit', 'تجاوز السقف') : l3(language, 'À recouvrer', 'Receivable', 'مستحق'),
      statusTone: overLimit ? 'danger' : 'warning',
      metricPrimary: formatMoney(c.outstandingBalance, currency),
      timeLabel: c.city || 'B2B',
      sortKey: `${todayIsoDate()}-01-cred`,
      actorOrBranch: c.city || branchName,
      targetScreen: 'trading_directory',
    });
  }

  for (const sku of [...products]
    .filter((x) => x.stockQuantity <= x.reorderLevel)
    .sort((a, b) => a.stockQuantity - b.stockQuantity)
    .slice(0, 4)) {
    events.push({
      id: `trd-sku-${sku.id}`,
      title: sku.name,
      subtitle: [sku.sku, sku.category].filter(Boolean).join(' · '),
      categoryKey: 'stock',
      categoryBadge: l3(language, 'Alerte SKU', 'Low SKU', 'نقص صنف'),
      statusLabel: sku.stockQuantity <= 0 ? l3(language, 'Rupture', 'Out', 'نفاد') : l3(language, 'Seuil bas', 'Low', 'منخفض'),
      statusTone: sku.stockQuantity <= 0 ? 'danger' : 'warning',
      metricPrimary: `${sku.stockQuantity} ${sku.unit || 'u'}`,
      timeLabel: `Min ${sku.reorderLevel}`,
      sortKey: `${todayIsoDate()}-00-sku`,
      actorOrBranch: branchName,
      targetScreen: 'trading_inventory',
    });
  }

  for (const w of warehouses.slice(0, 3)) {
    events.push({
      id: `trd-w-${w.id}`,
      title: `${w.code} · ${w.name}`,
      subtitle: [w.city, `${w.totalSkusCount} SKUs`].filter(Boolean).join(' · '),
      categoryKey: 'depot',
      categoryBadge: l3(language, 'Dépôt', 'Warehouse', 'مستودع'),
      statusLabel: l3(language, 'Actif', 'Active', 'نشط'),
      statusTone: 'info',
      metricPrimary: formatMoney(w.totalValuationDzd, currency),
      timeLabel: w.code,
      sortKey: `${todayIsoDate()}-00-depot`,
      actorOrBranch: w.city || branchName,
      targetScreen: 'trading_inventory',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'sales', label: l3(language, 'Ventes', 'Sales', 'المبيعات') },
      { id: 'purchases', label: l3(language, 'Achats', 'Purchases', 'المشتريات') },
      { id: 'credit', label: l3(language, 'Encours', 'Credit', 'المستحقات') },
      { id: 'stock', label: l3(language, 'Alertes SKU', 'Low SKUs', 'نقص المخزون') },
      { id: 'depot', label: l3(language, 'Dépôts', 'Depots', 'المخازن') },
    ],
  };
}

export function buildMedicalHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  consultations: MedicalConsultation[];
  appointments: MedicalAppointmentSlot[];
  prescriptions: MedicalPrescription[];
  chifaClaims: ChifaClaimRecord[];
  isEmergencyAlarmActive?: boolean;
  consumables?: ClinicConsumableItem[];
  patients?: MedicalPatient[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    consultations,
    appointments,
    prescriptions,
    chifaClaims,
    isEmergencyAlarmActive = false,
    consumables = [],
    patients = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  if (isEmergencyAlarmActive) {
    events.push({
      id: 'med-emergency-active',
      title: l3(language, 'Alerte Urgence Clinique Active', 'Clinic Emergency Signal Active', 'تنبيه طوارئ العيادة نشط'),
      subtitle: l3(language, 'Priorité triage & réanimation immédiate', 'Immediate triage priority triggered', 'أولوية قصوى لغرفة الفحص'),
      categoryKey: 'emergency',
      categoryBadge: l3(language, 'Urgence', 'Emergency', 'طوارئ'),
      statusLabel: l3(language, 'Critique', 'Active Alert', 'حرج'),
      statusTone: 'danger',
      metricPrimary: l3(language, 'Code Rouge', 'Code Red', 'إنذار أحمر'),
      timeLabel: l3(language, 'En cours', 'Live', 'الآن'),
      sortKey: `${todayIsoDate()}T23:59:59`,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const c of sortNewestFirst(consultations, (x) => x.consultationDate).slice(0, 8)) {
    events.push({
      id: `med-c-${c.id}`,
      title: `${c.ticketNumber || '#'} · ${c.patientName}`,
      subtitle: [c.chiefComplaint, c.doctorName].filter(Boolean).join(' · '),
      categoryKey: 'triage',
      categoryBadge: c.ngapCode || l3(language, 'Consultation', 'Visit', 'فحص'),
      statusLabel: c.status,
      statusTone: c.urgencyLevel === 'Urgence' ? 'danger' : c.status === 'InConsultation' ? 'positive' : 'warning',
      metricPrimary: formatMoney(c.consultationFeeDzd, currency),
      timeLabel: c.ticketNumber || '—',
      sortKey: c.consultationDate || `${todayIsoDate()}-05-${c.id}`,
      actorOrBranch: c.doctorName || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const a of sortNewestFirst(appointments, (x) => `${x.date || ''} ${x.startTime || ''}`).slice(0, 5)) {
    events.push({
      id: `med-a-${a.id}`,
      title: `${a.startTime} · ${a.patientName}`,
      subtitle: [a.doctorName, a.reason].filter(Boolean).join(' · '),
      categoryKey: 'agenda',
      categoryBadge: l3(language, 'Rendez-vous', 'Agenda', 'موعد'),
      statusLabel: a.status,
      statusTone: a.status === 'InRoom' || a.status === 'Arrived' ? 'positive' : 'info',
      metricPrimary: a.startTime,
      timeLabel: a.startTime,
      sortKey: `${a.date || todayIsoDate()}-${a.startTime}`,
      actorOrBranch: a.doctorName || branchName,
      targetScreen: 'agenda',
    });
  }

  for (const rx of sortNewestFirst(prescriptions, (x) => x.prescriptionDate).slice(0, 4)) {
    events.push({
      id: `med-rx-${rx.id}`,
      title: rx.patientName,
      subtitle: [rx.doctorName || rx.prescribingDoctorName, rx.prescriptionDate].filter(Boolean).join(' · '),
      categoryKey: 'rx',
      categoryBadge: l3(language, 'Ordonnance', 'Rx', 'وصفة'),
      statusLabel: rx.isSigned ? l3(language, 'Signée', 'Signed', 'موقعة') : l3(language, 'Brouillon', 'Draft', 'مسودة'),
      statusTone: rx.isSigned ? 'positive' : 'warning',
      metricPrimary: `${rx.items?.length || 0} méd.`,
      timeLabel: rx.prescriptionDate,
      sortKey: rx.prescriptionDate || FALLBACK_SORT_DATE,
      actorOrBranch: rx.doctorName || branchName,
      targetScreen: 'shop',
    });
  }

  for (const cl of sortNewestFirst(chifaClaims, (x) => x.submissionDate).slice(0, 4)) {
    events.push({
      id: `med-ch-${cl.id}`,
      title: `${cl.patientName} · ${cl.ngapCode}`,
      subtitle: cl.bordereauNumber || cl.chifaNumber,
      categoryKey: 'chifa',
      categoryBadge: 'Chifa / CNAS',
      statusLabel: cl.status || l3(language, 'En attente', 'Pending', 'معلق'),
      statusTone: cl.status === 'Reimbursed' ? 'positive' : cl.status === 'Rejected' ? 'danger' : 'warning',
      metricPrimary: formatMoney(cl.totalAmountDzd, currency),
      timeLabel: cl.ngapCode,
      sortKey: cl.submissionDate || `${todayIsoDate()}-02-chifa`,
      actorOrBranch: branchName,
      targetScreen: 'finance',
    });
  }

  for (const item of consumables.filter((x) => x.currentStock <= x.minStockAlert).slice(0, 4)) {
    events.push({
      id: `med-sup-${item.id}`,
      title: item.name,
      subtitle: [item.category, item.lotNumber ? `Lot ${item.lotNumber}` : ''].filter(Boolean).join(' · '),
      categoryKey: 'supply',
      categoryBadge: l3(language, 'Consommable', 'Supplies', 'مستلزمات'),
      statusLabel: item.currentStock <= 0 ? l3(language, 'Rupture', 'Out', 'نفاد') : l3(language, 'Seuil bas', 'Low Stock', 'نقص'),
      statusTone: 'danger',
      metricPrimary: `${item.currentStock} ${item.unit}`,
      timeLabel: item.expiryDate || `Min ${item.minStockAlert}`,
      sortKey: `${todayIsoDate()}-01-sup`,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  for (const pt of sortNewestFirst(patients, (x) => x.createdAt).slice(0, 4)) {
    events.push({
      id: `med-pat-${pt.id}`,
      title: pt.fullName,
      subtitle: [pt.phone, pt.chifaCardNumber ? 'Chifa' : '', pt.hasChifa100PercentAld ? '100% ALD' : ''].filter(Boolean).join(' · '),
      categoryKey: 'patient',
      categoryBadge: l3(language, 'Dossier DMP', 'Patient DMP', 'ملف مريض'),
      statusLabel: pt.hasChifa100PercentAld ? '100% ALD' : l3(language, 'Enregistré', 'Registered', 'مسجل'),
      statusTone: pt.hasChifa100PercentAld ? 'warning' : 'info',
      metricPrimary: pt.bloodGroup || 'DMP',
      timeLabel: hhmm(pt.createdAt),
      sortKey: pt.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      ...(isEmergencyAlarmActive ? [{ id: 'emergency', label: l3(language, 'Urgence', 'Emergency', 'طوارئ') }] : []),
      { id: 'triage', label: l3(language, 'Triage / Consults', 'Triage', 'الفرز') },
      { id: 'agenda', label: l3(language, 'Agenda', 'Agenda', 'المواعيد') },
      { id: 'rx', label: l3(language, 'Ordonnances', 'Rx', 'الوصفات') },
      { id: 'chifa', label: 'Chifa' },
      { id: 'supply', label: l3(language, 'Consommables', 'Supplies', 'المستلزمات') },
      { id: 'patient', label: l3(language, 'Patients', 'Patients', 'المرضى') },
    ],
  };
}

export function buildGarageHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  orders: RepairOrder[];
  invoices: GarageInvoice[];
  parts: SparePart[];
  bays?: WorkshopBay[];
  vehicles?: VehicleAsset[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, role, orders, invoices, parts, bays = [], vehicles = [] } = params;
  const events: HomeDailyEvent[] = [];

  for (const o of sortNewestFirst(orders, (x) => x.intakeDate).slice(0, 8)) {
    events.push({
      id: `gar-or-${o.id}`,
      title: `${o.orderNumber} · ${o.vehiclePlate}`,
      subtitle: [o.vehicleModel, o.clientName, o.technicianName].filter(Boolean).join(' · '),
      categoryKey: 'or',
      categoryBadge: l3(language, 'Ordre OR', 'Work Order', 'أمر تصليح'),
      statusLabel: o.status,
      statusTone: o.status === 'ReadyForPickup' || o.status === 'Delivered' ? 'positive' : o.status === 'WaitingParts' ? 'danger' : 'warning',
      metricPrimary: formatMoney(o.finalCostDzd || o.estimatedCostDzd, currency),
      timeLabel: o.orderNumber,
      sortKey: o.intakeDate || `${todayIsoDate()}-05-${o.orderNumber}`,
      actorOrBranch: o.technicianName || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const bay of bays.filter((b) => b.isOccupied).slice(0, 4)) {
    events.push({
      id: `gar-bay-${bay.id}`,
      title: bay.name,
      subtitle: [bay.assignedTechnicianName, bay.bayType].filter(Boolean).join(' · '),
      categoryKey: 'bay',
      categoryBadge: l3(language, 'Pont Atelier', 'Workshop Bay', 'رصيف عمل'),
      statusLabel: l3(language, 'Occupé', 'Occupied', 'مشغول'),
      statusTone: 'warning',
      metricPrimary: `#${bay.bayNumber}`,
      timeLabel: l3(language, 'En cours', 'Active', 'جاري'),
      sortKey: `${todayIsoDate()}-04-bay-${bay.bayNumber}`,
      actorOrBranch: bay.assignedTechnicianName || branchName,
      targetScreen: 'scheduler',
    });
  }

  if (role !== 'mecanicien' && role !== 'magasinier') {
    for (const inv of sortNewestFirst(invoices, (x) => x.issuedAt).slice(0, 5)) {
      events.push({
        id: `gar-inv-${inv.id}`,
        title: `${inv.invoiceNumber} · ${inv.clientName}`,
        subtitle: inv.vehiclePlate,
        categoryKey: 'billing',
        categoryBadge: l3(language, 'Facture', 'Invoice', 'فاتورة'),
        statusLabel: inv.isPaid ? l3(language, 'Payée', 'Paid', 'مدفوعة') : l3(language, 'À encaisser', 'Due', 'مستحقة'),
        statusTone: inv.isPaid ? 'positive' : 'warning',
        metricPrimary: formatMoney(inv.netToPayDzd || inv.totalTtc, currency),
        timeLabel: inv.invoiceNumber,
        sortKey: inv.issuedAt || `${todayIsoDate()}-04-${inv.invoiceNumber}`,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }
  }

  for (const p of [...parts]
    .filter((x) => x.stockQuantity <= x.minThreshold)
    .sort((a, b) => a.stockQuantity - b.stockQuantity)
    .slice(0, 4)) {
    events.push({
      id: `gar-part-${p.id}`,
      title: p.name,
      subtitle: [p.sku, p.locationBin].filter(Boolean).join(' · '),
      categoryKey: 'parts',
      categoryBadge: l3(language, 'Pièce Critique', 'Low Part', 'نقص قطعة'),
      statusLabel: l3(language, 'Seuil bas', 'Low Stock', 'مخزون منخفض'),
      statusTone: 'danger',
      metricPrimary: `${p.stockQuantity} ${p.unit || 'u'}`,
      timeLabel: p.locationBin || 'Magasin',
      sortKey: `${todayIsoDate()}-01-parts`,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  if (role !== 'magasinier') {
    for (const v of sortNewestFirst(vehicles, (x) => x.lastServiceDate).slice(0, 4)) {
      events.push({
        id: `gar-veh-${v.id}`,
        title: `${v.plateNumber} · ${v.brand} ${v.model}`,
        subtitle: [v.ownerName, v.isFleet ? v.fleetName || 'Flotte' : ''].filter(Boolean).join(' · '),
        categoryKey: 'vehicle',
        categoryBadge: v.isFleet ? l3(language, 'Flotte B2B', 'Fleet', 'أسطول') : l3(language, 'Véhicule', 'Vehicle', 'مركبة'),
        statusLabel: `${v.mileageKm.toLocaleString()} km`,
        statusTone: v.isFleet ? 'warning' : 'info',
        metricPrimary: v.fleetName || `${v.year}`,
        timeLabel: v.lastServiceDate || `${v.year}`,
        sortKey: v.lastServiceDate || `${todayIsoDate()}-00-veh`,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'or', label: l3(language, 'Ordres OR', 'Work Orders', 'أوامر التصليح') },
      { id: 'bay', label: l3(language, 'Ponts', 'Bays', 'الأرصفة') },
      ...(role !== 'mecanicien' && role !== 'magasinier' ? [{ id: 'billing', label: l3(language, 'Factures', 'Billing', 'الفواتير') }] : []),
      { id: 'parts', label: l3(language, 'Pièces', 'Parts', 'قطع الغيار') },
      ...(role !== 'magasinier' ? [{ id: 'vehicle', label: l3(language, 'Véhicules', 'Vehicles', 'المركبات') }] : []),
    ],
  };
}

export function buildRealEstateHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  visits: BonDeVisiteRecord[];
  quittances: RentalQuittanceRecord[];
  mandates: RealEstateMandate[];
  inspections: RealEstateInspection[];
  leases?: RealEstateLease[];
  properties?: RealEstateProperty[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    role,
    visits,
    quittances,
    mandates,
    inspections,
    leases = [],
    properties = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  for (const v of sortNewestFirst(visits, (x) => x.visitTimestamp).slice(0, 6)) {
    events.push({
      id: `re-v-${v.id}`,
      title: `${v.clientFullName} · ${v.propertyTitle}`,
      subtitle: [v.negotiatorName, v.visitTimestamp?.slice(0, 10)].filter(Boolean).join(' · '),
      categoryKey: 'visit',
      categoryBadge: l3(language, 'Visite GPS', 'Visit Slip', 'زيارة ميدانية'),
      statusLabel: v.clientImpression || l3(language, 'Visité', 'Visited', 'تمت الزيارة'),
      statusTone: v.clientImpression === 'OfferSubmitted' || v.clientImpression === 'Interested' ? 'positive' : 'neutral',
      metricPrimary: v.negotiatorName || 'Agent',
      timeLabel: hhmm(v.visitTimestamp),
      sortKey: v.visitTimestamp || FALLBACK_SORT_DATE,
      actorOrBranch: v.negotiatorName || branchName,
      targetScreen: 'registrations',
    });
  }

  if (role !== 'negociateur') {
    for (const q of sortNewestFirst(quittances, (x) => x.paymentDate || x.createdAt).slice(0, 6)) {
      events.push({
        id: `re-q-${q.id}`,
        title: `${q.quittanceNumber} · ${q.tenantName}`,
        subtitle: `${q.propertyTitle} · ${q.periodMonth}/${q.periodYear}`,
        categoryKey: 'quittance',
        categoryBadge: l3(language, 'Quittance', 'Rent Receipt', 'وصل إيجار'),
        statusLabel: q.isDisbursedToOwner ? l3(language, 'Reversé', 'Disbursed', 'مسلم للمالك') : l3(language, 'Encaissé', 'Collected', 'محصل'),
        statusTone: q.isDisbursedToOwner ? 'positive' : 'warning',
        metricPrimary: formatMoney(q.totalCollectedDzd, currency),
        timeLabel: `${q.periodMonth}/${q.periodYear}`,
        sortKey: q.paymentDate || q.createdAt || `${q.periodYear || todayIsoDate().slice(0, 4)}-${String(q.periodMonth || 1).padStart(2, '0')}`,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }

    for (const l of sortNewestFirst(
      leases.filter((x) => (x.arrearsDzd || 0) > 0 || x.status !== 'Active'),
      (x) => x.lastPaymentDate || x.endDate
    ).slice(0, 4)) {
      events.push({
        id: `re-ls-${l.id}`,
        title: `${l.propertyTitle} · ${l.tenantName}`,
        subtitle: l.endDate,
        categoryKey: 'lease',
        categoryBadge: l3(language, 'Bail & Impayé', 'Lease Alert', 'تنبيه إيجار'),
        statusLabel: (l.arrearsDzd || 0) > 0 ? l3(language, 'Impayé', 'Arrears', 'متأخرات') : l.status,
        statusTone: (l.arrearsDzd || 0) > 0 ? 'danger' : 'warning',
        metricPrimary: formatMoney(l.arrearsDzd || l.monthlyRentDzd, currency),
        timeLabel: l.endDate,
        sortKey: l.lastPaymentDate || l.endDate || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'scheduler',
      });
    }
  }

  if (role !== 'gestionnaire_locatif') {
    for (const m of sortNewestFirst(mandates, (x) => x.startDate || x.createdAt).slice(0, 4)) {
      events.push({
        id: `re-m-${m.id}`,
        title: `${m.mandateNumber} · ${m.propertyTitle}`,
        subtitle: [m.ownerFullName, m.isExclusive ? 'Exclusif' : 'Simple'].join(' · '),
        categoryKey: 'mandate',
        categoryBadge: l3(language, 'Mandat 09-18', 'Mandate', 'وكالة'),
        statusLabel: m.status,
        statusTone: m.status === 'Active' ? 'positive' : 'warning',
        metricPrimary: formatMoney(m.askingPriceDzd, currency),
        timeLabel: m.mandateNumber,
        sortKey: m.startDate || m.createdAt || `${todayIsoDate()}-03-mandate`,
        actorOrBranch: branchName,
        targetScreen: 'realestate_mandates',
      });
    }
  }

  if (role !== 'notaire_compta') {
    for (const pr of sortNewestFirst(properties, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `re-prop-${pr.id}`,
        title: pr.title,
        subtitle: [pr.cityWilaya, `${pr.surfaceM2} m²`, pr.listingType].filter(Boolean).join(' · '),
        categoryKey: 'property',
        categoryBadge: l3(language, 'Bien Vitrine', 'Property', 'عقار'),
        statusLabel: pr.status,
        statusTone: pr.status === 'Available' ? 'positive' : pr.status === 'UnderMaintenance' ? 'warning' : 'info',
        metricPrimary: formatMoney(pr.priceDzd, currency),
        timeLabel: pr.cityWilaya,
        sortKey: pr.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: pr.cityWilaya || branchName,
        targetScreen: 'members',
      });
    }
  }

  for (const ins of sortNewestFirst(inspections, (x) => x.inspectionDate).slice(0, 3)) {
    events.push({
      id: `re-ins-${ins.id}`,
      title: ins.propertyTitle,
      subtitle: `${ins.inspectionDate} · ${ins.generalCondition}`,
      categoryKey: 'inspection',
      categoryBadge: l3(language, 'État des lieux', 'Inspection', 'معاينة'),
      statusLabel: ins.isSigned ? l3(language, 'Signé', 'Signed', 'موقع') : l3(language, 'Brouillon', 'Draft', 'مسودة'),
      statusTone: ins.isSigned ? 'positive' : 'warning',
      metricPrimary: ins.generalCondition,
      timeLabel: ins.inspectionDate,
      sortKey: ins.inspectionDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'registrations',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'visit', label: l3(language, 'Visites', 'Visits', 'الزيارات') },
      ...(role !== 'negociateur' ? [{ id: 'quittance', label: l3(language, 'Quittances', 'Receipts', 'الوصولات') }] : []),
      ...(role !== 'negociateur' ? [{ id: 'lease', label: l3(language, 'Baux', 'Leases', 'العقود') }] : []),
      ...(role !== 'gestionnaire_locatif' ? [{ id: 'mandate', label: l3(language, 'Mandats', 'Mandates', 'الوكالات') }] : []),
      ...(role !== 'notaire_compta' ? [{ id: 'property', label: l3(language, 'Biens', 'Properties', 'العقارات') }] : []),
      { id: 'inspection', label: l3(language, 'États lieux', 'Inspections', 'المعاينات') },
    ],
  };
}

export function buildManufacturingHistorique(params: {
  language: SupportedLanguage;
  currency?: CurrencyCode;
  branchName: string;
  role: string;
  orders: ManufacturingOrder[];
  qcRecords: QualityInspectionRecord[];
  materials: RawMaterialStockItem[];
  vouchers?: MaterialTransferVoucher[];
  boms?: ManufacturingBom[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency = 'DZD',
    branchName,
    role,
    orders,
    qcRecords,
    materials,
    vouchers = [],
    boms = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  if (role !== 'magasinier') {
    for (const o of sortNewestFirst(orders, (x) => x.startDate || x.dueDate || x.createdAt).slice(0, 8)) {
      events.push({
        id: `mfg-of-${o.id}`,
        title: `${o.orderNumber} · ${o.productName}`,
        subtitle: `${o.actualQuantityProduced || 0}/${o.targetQuantity} · ${o.dueDate}`,
        categoryKey: 'of',
        categoryBadge: l3(language, 'Ordre OF', 'Work Order', 'أمر تصنيع'),
        statusLabel: o.status,
        statusTone: o.status === 'Completed' ? 'positive' : o.status === 'QC' || o.status === 'QC_Pending' ? 'warning' : 'info',
        metricPrimary: `${o.actualQuantityProduced || 0}/${o.targetQuantity}`,
        timeLabel: o.dueDate,
        sortKey: o.dueDate || o.startDate || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'scheduler',
      });
    }

    for (const q of sortNewestFirst(qcRecords, (x) => x.inspectionDate).slice(0, 5)) {
      events.push({
        id: `mfg-qc-${q.id}`,
        title: `${q.inspectionNumber} · ${q.productName}`,
        subtitle: [q.orderNumber, `Lot ${q.batchLotNumber}`].join(' · '),
        categoryKey: 'qc',
        categoryBadge: l3(language, 'Contrôle QC', 'QC Lot', 'فحص جودة'),
        statusLabel: q.verdict,
        statusTone: q.verdict === 'Accepted' ? 'positive' : q.verdict === 'Quarantined' || q.verdict === 'Scrapped' ? 'danger' : 'warning',
        metricPrimary: `${q.acceptedQuantity}/${q.inspectedQuantity}`,
        timeLabel: q.batchLotNumber,
        sortKey: q.inspectionDate || `${todayIsoDate()}-03-qc`,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }

    for (const bom of sortNewestFirst(boms.filter((b) => b.isActive), (x) => x.updatedAt || x.createdAt).slice(0, 4)) {
      events.push({
        id: `mfg-bom-${bom.id}`,
        title: `${bom.bomCode} · ${bom.finishedProductName}`,
        subtitle: `${bom.components.length} comp. · ${bom.batchYield} ${bom.unit}`,
        categoryKey: 'bom',
        categoryBadge: 'BOM',
        statusLabel: l3(language, 'Active', 'Active', 'نشطة'),
        statusTone: 'positive',
        metricPrimary: formatMoney(bom.estimatedCostDzd, currency),
        timeLabel: bom.bomCode,
        sortKey: bom.updatedAt || bom.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'shop',
      });
    }
  }

  if (role !== 'qualite') {
    for (const v of sortNewestFirst(vouchers, (x) => x.transferDate).slice(0, 4)) {
      events.push({
        id: `mfg-bsm-${v.id}`,
        title: `${v.voucherNumber} · ${v.recipientStaffName}`,
        subtitle: [v.orderNumber || v.voucherType, `${v.items?.length || 0} MP`].filter(Boolean).join(' · '),
        categoryKey: 'voucher',
        categoryBadge: l3(language, 'Bon BSM', 'Material Issue', 'سند مواد'),
        statusLabel: v.voucherType,
        statusTone: 'info',
        metricPrimary: formatMoney(v.totalValueDzd, currency),
        timeLabel: v.transferDate,
        sortKey: v.transferDate || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }

    for (const m of [...materials]
      .filter((x) => x.availableStock <= x.reorderThreshold)
      .sort((a, b) => a.availableStock - b.availableStock)
      .slice(0, 5)) {
      events.push({
        id: `mfg-mat-${m.id}`,
        title: m.name,
        subtitle: [m.sku, m.warehouseLocation].filter(Boolean).join(' · '),
        categoryKey: 'material',
        categoryBadge: l3(language, 'Matière MP', 'Raw Material', 'مادة أولية'),
        statusLabel: l3(language, 'Sous seuil', 'Low Stock', 'مخزون منخفض'),
        statusTone: 'danger',
        metricPrimary: `${m.availableStock} ${m.unit}`,
        timeLabel: m.warehouseLocation || 'Magasin',
        sortKey: `${todayIsoDate()}-01-mat`,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }
  }

  return {
    events: sortRecent(events),
    filters: [
      ...(role !== 'magasinier' ? [{ id: 'of', label: l3(language, 'Ordres OF', 'Orders', 'التصنيع') }] : []),
      ...(role !== 'magasinier' ? [{ id: 'qc', label: 'QC' }] : []),
      ...(role !== 'magasinier' ? [{ id: 'bom', label: 'BOM' }] : []),
      ...(role !== 'qualite' ? [{ id: 'voucher', label: l3(language, 'Bons BSM', 'Vouchers', 'سندات BSM') }] : []),
      ...(role !== 'qualite' ? [{ id: 'material', label: l3(language, 'Matières', 'Materials', 'المواد') }] : []),
    ],
  };
}

export function buildLegalHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  hearings: LegalHearing[];
  deadlines: CPCADeadline[];
  matters: LegalMatter[];
  notaryDeeds: NotaryDeed[];
  scfEntries: SCFJournalEntry[];
  cashReceipts: CashReceipt[];
  escrowAccounts?: EscrowAccount[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    role,
    hearings,
    deadlines,
    matters,
    notaryDeeds,
    scfEntries,
    cashReceipts,
    escrowAccounts = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  if (role === 'notaire_titulaire') {
    for (const d of sortNewestFirst(notaryDeeds, (x) => x.signedAt).slice(0, 6)) {
      events.push({
        id: `leg-deed-${d.id}`,
        title: `${d.repertoireNumber} · ${language === 'ar' && d.titleAr ? d.titleAr : d.title}`,
        subtitle: [d.parties?.vendorName, d.parties?.purchaserName].filter(Boolean).join(' → '),
        categoryKey: 'deed',
        categoryBadge: l3(language, 'Acte Notarié', 'Deed', 'عقد توثيقي'),
        statusLabel: d.status,
        statusTone: d.status === 'publie_conservation' ? 'positive' : 'warning',
        metricPrimary: formatMoney(d.transactionValueDzd, currency),
        timeLabel: d.repertoireNumber,
        sortKey: d.signedAt || `${todayIsoDate()}-05-deed`,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }
  } else if (role === 'expert_comptable') {
    for (const s of sortNewestFirst(scfEntries, (x) => x.date).slice(0, 8)) {
      events.push({
        id: `leg-scf-${s.id}`,
        title: `${s.entryNumber} · ${s.libelle}`,
        subtitle: [s.journalCode, s.date].join(' · '),
        categoryKey: 'scf',
        categoryBadge: `SCF ${s.journalCode}`,
        statusLabel: s.status,
        statusTone: s.status === 'validated' ? 'positive' : 'warning',
        metricPrimary: formatMoney(s.totalDebitDzd, currency),
        timeLabel: s.date,
        sortKey: s.date || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }
  } else {
    for (const h of sortNewestFirst(hearings, (x) => `${x.hearingDate || ''} ${x.hearingTime || ''}`).slice(0, 6)) {
      events.push({
        id: `leg-h-${h.id}`,
        title: (language === 'ar' && h.matterTitleAr ? h.matterTitleAr : h.matterTitle) || h.matterNumber || 'Audience',
        subtitle: [h.courtName, h.hearingDate, h.hearingTime].filter(Boolean).join(' · '),
        categoryKey: 'hearing',
        categoryBadge: l3(language, 'Audience', 'Hearing', 'جلسة'),
        statusLabel: h.status || h.chamber || '—',
        statusTone: h.status === 'Postponed' ? 'warning' : h.status === 'Ruled' ? 'positive' : 'info',
        metricPrimary: h.hearingTime || '—',
        timeLabel: h.hearingDate || '—',
        sortKey: `${h.hearingDate || ''} ${h.hearingTime || ''}`,
        actorOrBranch: h.courtName || branchName,
        targetScreen: 'scheduler',
      });
    }
    for (const dl of sortNewestFirst(deadlines, (x) => x.terminalExpiryDate).slice(0, 4)) {
      events.push({
        id: `leg-dl-${dl.id}`,
        title: `${dl.caseNumber} · ${dl.recourseType}`,
        subtitle: [dl.courtJurisdiction, dl.terminalExpiryDate].filter(Boolean).join(' · '),
        categoryKey: 'deadline',
        categoryBadge: 'CPCA',
        statusLabel: dl.status,
        statusTone: dl.status === 'critical' ? 'danger' : dl.status === 'approaching' ? 'warning' : 'positive',
        metricPrimary: dl.terminalExpiryDate,
        timeLabel: dl.terminalExpiryDate,
        sortKey: dl.terminalExpiryDate || FALLBACK_SORT_DATE,
        actorOrBranch: dl.courtJurisdiction || branchName,
        targetScreen: 'scheduler',
      });
    }
    for (const m of sortNewestFirst(matters, (x) => x.createdAt).slice(0, 4)) {
      events.push({
        id: `leg-m-${m.id}`,
        title: `${m.matterNumber} · ${language === 'ar' && m.titleAr ? m.titleAr : m.title}`,
        subtitle: [language === 'ar' && m.clientNameAr ? m.clientNameAr : m.clientName, m.courtJurisdiction].filter(Boolean).join(' · '),
        categoryKey: 'matter',
        categoryBadge: l3(language, 'Dossier', 'Matter', 'قضية'),
        statusLabel: m.status,
        statusTone: m.status === 'Closed' ? 'neutral' : 'positive',
        metricPrimary: formatMoney(m.retainerAmountDzd, currency),
        timeLabel: m.matterNumber,
        sortKey: m.createdAt || `${todayIsoDate()}-02-matter`,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }
  }

  if (role !== 'secretaire_caisse') {
    for (const esc of sortNewestFirst(escrowAccounts, (x) => x.reconciledAt).slice(0, 4)) {
      events.push({
        id: `leg-esc-${esc.id}`,
        title: `${esc.matterReference} · ${esc.clientName}`,
        subtitle: [esc.beneficiaryName, esc.bankAccountRef].filter(Boolean).join(' · '),
        categoryKey: 'escrow',
        categoryBadge: l3(language, 'Séquestre', 'Escrow', 'حساب ضمان'),
        statusLabel: esc.isLocked ? l3(language, 'Consigné', 'Locked', 'محجوز') : l3(language, 'Actif', 'Active', 'نشط'),
        statusTone: esc.isLocked ? 'warning' : 'positive',
        metricPrimary: formatMoney(esc.currentBalanceDzd, currency),
        timeLabel: esc.matterReference,
        sortKey: esc.reconciledAt || `${todayIsoDate()}-03-esc`,
        actorOrBranch: branchName,
        targetScreen: 'finance',
      });
    }
  }

  for (const r of sortNewestFirst(cashReceipts, (x) => x.createdAt).slice(0, 4)) {
    events.push({
      id: `leg-rec-${r.id}`,
      title: `${r.receiptNumber} · ${r.clientName}`,
      subtitle: [r.matterTitle, r.paymentMethod].filter(Boolean).join(' · '),
      categoryKey: 'receipt',
      categoryBadge: l3(language, 'Encaissement', 'Receipt', 'وصل قبض'),
      statusLabel: l3(language, 'Encaissé', 'Paid', 'محصل'),
      statusTone: 'positive',
      metricPrimary: formatMoney(r.netCollectedDzd, currency),
      timeLabel: r.receiptNumber,
      sortKey: r.createdAt || `${todayIsoDate()}-04-rec`,
      actorOrBranch: branchName,
      targetScreen: 'finance',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      ...(role === 'notaire_titulaire' ? [{ id: 'deed', label: l3(language, 'Actes', 'Deeds', 'العقود') }] : []),
      ...(role === 'expert_comptable' ? [{ id: 'scf', label: 'SCF' }] : []),
      ...(role !== 'notaire_titulaire' && role !== 'expert_comptable'
        ? [
            { id: 'hearing', label: l3(language, 'Audiences', 'Hearings', 'الجلسات') },
            { id: 'deadline', label: 'CPCA' },
            { id: 'matter', label: l3(language, 'Dossiers', 'Matters', 'القضايا') },
          ]
        : []),
      ...(role !== 'secretaire_caisse' ? [{ id: 'escrow', label: l3(language, 'Séquestres', 'Escrow', 'الودائع') }] : []),
      { id: 'receipt', label: l3(language, 'Caisse', 'Cashier', 'الصندوق') },
    ],
  };
}

export function buildLogisticsHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  shipments: LogisticsShipment[];
  manifests: LogisticsManifest[];
  bags: TransportBag[];
  remittances: MerchantRemittanceBatch[];
  discharges?: CourierCashDischarge[];
}): HomeHistoriqueBundle {
  const { language, currency, branchName, shipments, manifests, bags, remittances, discharges = [] } = params;
  const events: HomeDailyEvent[] = [];

  for (const s of sortNewestFirst(shipments, (x) => x.createdAt).slice(0, 8)) {
    events.push({
      id: `log-s-${s.id}`,
      title: `${s.trackingCode} · ${s.recipientName}`,
      subtitle: [s.destinationWilaya, s.merchantName, s.deliveryMode].filter(Boolean).join(' · '),
      categoryKey: 'parcel',
      categoryBadge: l3(language, 'Colis', 'Parcel', 'طرد'),
      statusLabel: s.status,
      statusTone:
        s.status === 'Delivered'
          ? 'positive'
          : s.status === 'Returned' || s.status === 'Postponed'
          ? 'danger'
          : 'warning',
      metricPrimary: formatMoney(s.codAmountDzd, currency),
      timeLabel: s.destinationWilaya,
      sortKey: s.createdAt || `${todayIsoDate()}-05-${s.trackingCode}`,
      actorOrBranch: s.destinationWilaya || branchName,
      targetScreen: 'members',
    });
  }

  for (const m of sortNewestFirst(manifests, (x) => x.dispatchDate).slice(0, 4)) {
    events.push({
      id: `log-m-${m.id}`,
      title: `${m.manifestNumber} · ${m.driverName}`,
      subtitle: [m.zoneWilaya, m.vehiclePlate, `${m.totalShipmentsCount} colis`].filter(Boolean).join(' · '),
      categoryKey: 'manifest',
      categoryBadge: l3(language, 'Tournée', 'Manifest', 'مسار'),
      statusLabel: m.status,
      statusTone: m.status === 'Reconciled' ? 'positive' : 'warning',
      metricPrimary: formatMoney(m.totalCodExpectedDzd, currency),
      timeLabel: m.zoneWilaya,
      sortKey: m.dispatchDate || `${todayIsoDate()}-04-${m.manifestNumber}`,
      actorOrBranch: m.driverName || branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const b of sortNewestFirst(bags, (x) => x.sealedAt || x.receivedAt).slice(0, 4)) {
    events.push({
      id: `log-b-${b.id}`,
      title: `${b.bagCode} · #${b.securitySealNumber}`,
      subtitle: `W${b.originHubWilaya} → W${b.destinationHubWilaya} · ${b.totalItemCount} colis`,
      categoryKey: 'bag',
      categoryBadge: l3(language, 'Sac Hub', 'Shuttle Bag', 'كيس فرز'),
      statusLabel: b.status,
      statusTone: b.status === 'Discrepancy' ? 'danger' : b.status === 'Received' ? 'positive' : 'warning',
      metricPrimary: `${b.totalWeightKg} kg`,
      timeLabel: `W${b.destinationHubWilaya}`,
      sortKey: b.sealedAt || b.receivedAt || `${todayIsoDate()}-03-${b.bagCode}`,
      actorOrBranch: branchName,
      targetScreen: 'registrations',
    });
  }

  for (const d of sortNewestFirst(discharges, (x) => x.timestamp).slice(0, 4)) {
    events.push({
      id: `log-dis-${d.id}`,
      title: d.dischargeNumber,
      subtitle: `${d.deliveredCount} livrés · ${d.returnedCount} retours`,
      categoryKey: 'discharge',
      categoryBadge: l3(language, 'Décharge Livreur', 'Discharge', 'تسوية سائق'),
      statusLabel: d.status,
      statusTone: d.status === 'Shortage' ? 'danger' : d.status === 'Clean' ? 'positive' : 'warning',
      metricPrimary: formatMoney(d.actualCashTurnedInDzd, currency),
      timeLabel: hhmm(d.timestamp),
      sortKey: d.timestamp || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'finance',
    });
  }

  for (const r of sortNewestFirst(remittances, (x) => x.executedAt).slice(0, 3)) {
    events.push({
      id: `log-r-${r.id}`,
      title: `${r.batchNumber} · ${r.merchantName}`,
      subtitle: r.paymentChannel,
      categoryKey: 'cod',
      categoryBadge: 'COD / CCP',
      statusLabel: r.status,
      statusTone: r.status === 'Executed' ? 'positive' : 'warning',
      metricPrimary: formatMoney(r.netPayoutDzd, currency),
      timeLabel: r.paymentChannel,
      sortKey: r.executedAt || `${todayIsoDate()}-02-cod`,
      actorOrBranch: branchName,
      targetScreen: 'finance',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'parcel', label: l3(language, 'Colis', 'Parcels', 'الطرود') },
      { id: 'manifest', label: l3(language, 'Tournées', 'Manifests', 'المسارات') },
      { id: 'bag', label: l3(language, 'Sacs Hub', 'Bags', 'الأكياس') },
      { id: 'discharge', label: l3(language, 'Décharges', 'Discharges', 'التسويات') },
      { id: 'cod', label: 'COD' },
    ],
  };
}

export function buildContractorHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  dailyLogs: ContractorDailyLog[];
  dgps: ContractorDgp[];
  serviceOrders: ContractorServiceOrder[];
  concretePours: ConcretePourRecord[];
  projects?: ContractorProject[];
  boqItems?: ContractorBoqItem[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    dailyLogs,
    dgps,
    serviceOrders,
    concretePours,
    projects = [],
    boqItems = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  for (const pj of sortNewestFirst(projects, (x) => x.startDate || x.createdAt).slice(0, 4)) {
    events.push({
      id: `btp-pj-${pj.id}`,
      title: `${pj.projectCode} · ${pj.projectName}`,
      subtitle: [pj.clientName, pj.siteLocation].filter(Boolean).join(' · '),
      categoryKey: 'site',
      categoryBadge: l3(language, 'Chantier', 'Site', 'ورشة'),
      statusLabel: pj.status,
      statusTone: pj.status === 'InProgress' ? 'positive' : 'warning',
      metricPrimary: `${pj.progressPercent}%`,
      timeLabel: pj.targetEndDate,
      sortKey: pj.startDate || pj.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: pj.supervisorName || branchName,
      targetScreen: 'members',
    });
  }

  for (const boq of sortNewestFirst(boqItems, (x) => x.createdAt).slice(0, 4)) {
    events.push({
      id: `btp-boq-${boq.id}`,
      title: `${boq.itemCode} · ${boq.designation}`,
      subtitle: `${boq.executedQty}/${boq.plannedQty} ${boq.unit}`,
      categoryKey: 'boq',
      categoryBadge: l3(language, 'Métré DQE', 'BOQ Line', 'بند DQE'),
      statusLabel: boq.executedQty >= boq.plannedQty ? l3(language, 'Exécuté', 'Complete', 'منجز') : l3(language, 'En cours', 'In Progress', 'جاري'),
      statusTone: boq.executedQty >= boq.plannedQty ? 'positive' : 'info',
      metricPrimary: formatMoney(boq.totalExecutedDzd, currency),
      timeLabel: boq.lotCode || boq.itemCode,
      sortKey: boq.createdAt || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'shop',
    });
  }

  for (const dl of sortNewestFirst(dailyLogs, (x) => x.date).slice(0, 6)) {
    events.push({
      id: `btp-dl-${dl.id}`,
      title: `${dl.date} · ${dl.weather}`,
      subtitle: dl.tasksAccomplished,
      categoryKey: 'log',
      categoryBadge: l3(language, 'Journal Chantier', 'Site Log', 'يومية ورشة'),
      statusLabel: dl.hasWorkStoppage ? l3(language, 'Arrêt intempérie', 'Stoppage', 'توقف') : l3(language, 'Actif', 'Normal', 'نشط'),
      statusTone: dl.hasWorkStoppage ? 'danger' : 'positive',
      metricPrimary: `${dl.headcountWorkers} ouv.`,
      timeLabel: dl.date,
      sortKey: dl.date || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  for (const d of sortNewestFirst(dgps, (x) => x.issuedDate).slice(0, 5)) {
    events.push({
      id: `btp-dgp-${d.id}`,
      title: `${d.dgpNumber} · ${d.periodLabel}`,
      subtitle: d.issuedDate,
      categoryKey: 'dgp',
      categoryBadge: 'DGP / Situation',
      statusLabel: d.status,
      statusTone: d.status === 'Paid' ? 'positive' : 'warning',
      metricPrimary: formatMoney(d.netPayableDzd, currency),
      timeLabel: d.issuedDate,
      sortKey: d.issuedDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'finance',
    });
  }

  for (const os of sortNewestFirst(serviceOrders, (x) => x.effectiveDate).slice(0, 4)) {
    events.push({
      id: `btp-os-${os.id}`,
      title: `${os.osNumber} · ${os.osType}`,
      subtitle: os.effectiveDate,
      categoryKey: 'os',
      categoryBadge: 'OS Marché',
      statusLabel: os.status,
      statusTone: os.status === 'Executed' ? 'positive' : 'warning',
      metricPrimary: os.osType,
      timeLabel: os.effectiveDate,
      sortKey: os.effectiveDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'members',
    });
  }

  for (const cp of sortNewestFirst(concretePours, (x) => x.pourDate).slice(0, 3)) {
    events.push({
      id: `btp-cp-${cp.id}`,
      title: `${cp.pourDate || ''} · ${cp.elementPoured || 'Béton'}`,
      subtitle: `${cp.volumePouredM3 || 0} m³ · ${cp.concreteGrade || ''}`,
      categoryKey: 'concrete',
      categoryBadge: l3(language, 'Coulage Béton', 'Concrete', 'صب خرسانة'),
      statusLabel: cp.status || 'CastPending7D',
      statusTone: cp.status === 'NonConforming' ? 'danger' : cp.status === 'CastPending7D' ? 'warning' : 'positive',
      metricPrimary: `${cp.volumePouredM3 || 0} m³`,
      timeLabel: cp.pourDate || '—',
      sortKey: cp.pourDate || FALLBACK_SORT_DATE,
      actorOrBranch: branchName,
      targetScreen: 'scheduler',
    });
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'site', label: l3(language, 'Chantiers', 'Sites', 'الورشات') },
      { id: 'boq', label: 'DQE' },
      { id: 'log', label: l3(language, 'Journaux', 'Site Logs', 'اليوميات') },
      { id: 'dgp', label: 'DGP' },
      { id: 'os', label: 'OS' },
      { id: 'concrete', label: l3(language, 'Béton', 'Concrete', 'الخرسانة') },
    ],
  };
}

export function buildAgricultureHistorique(params: {
  language: SupportedLanguage;
  currency: CurrencyCode;
  branchName: string;
  role: string;
  pointages: AgriDailyPointage[];
  milkingRecords: AgriMilkingRecord[];
  weighbridgeTickets: AgriWeighbridgeTicket[];
  cropCycles: AgriCropCycle[];
  parcels?: AgriParcel[];
  dairyCows?: AgriDairyCow[];
  workers?: AgriWorker[];
}): HomeHistoriqueBundle {
  const {
    language,
    currency,
    branchName,
    role,
    pointages,
    milkingRecords,
    weighbridgeTickets,
    cropCycles,
    parcels = [],
    dairyCows = [],
    workers = [],
  } = params;
  const events: HomeDailyEvent[] = [];

  const isComptable = role === 'comptable_agricole' || role === 'comptable';
  if (role === 'gerant' || role === 'chef_culture' || role === 'magasinier' || isComptable) {
    for (const pt of sortNewestFirst(pointages, (x) => x.date || x.createdAt).slice(0, 6)) {
      events.push({
        id: `agr-pt-${pt.id}`,
        title: pt.workerName,
        subtitle: [pt.parcelName, `${pt.cratesCollected} caisses`, pt.date].filter(Boolean).join(' · '),
        categoryKey: 'harvest',
        categoryBadge: l3(language, 'Récolte', 'Harvest', 'الجني'),
        statusLabel: pt.isPaid ? l3(language, 'Payé', 'Paid', 'مدفوع') : l3(language, 'Dû', 'Pending', 'مستحق'),
        statusTone: pt.isPaid ? 'positive' : 'warning',
        metricPrimary: formatMoney(pt.netDueDzd, currency),
        timeLabel: pt.date,
        sortKey: pt.date || FALLBACK_SORT_DATE,
        actorOrBranch: pt.parcelName || branchName,
        targetScreen: 'shop',
      });
    }
  }

  if (role === 'gerant' || role === 'chef_culture') {
    for (const wk of sortNewestFirst(workers.filter((w) => w.active), (x) => x.createdAt).slice(0, 3)) {
      events.push({
        id: `agr-wk-${wk.id}`,
        title: wk.fullName,
        subtitle: wk.workerType === 'seasonal_piecework' ? l3(language, 'Tâcheron caisses', 'Piecework crew', 'عمال بالقطعة') : l3(language, 'Journalier', 'Daily crew', 'عمال يوميون'),
        categoryKey: 'crew',
        categoryBadge: l3(language, 'Équipe Saisonnière', 'Crew', 'العمال'),
        statusLabel: l3(language, 'Actif', 'Active', 'نشط'),
        statusTone: 'positive',
        metricPrimary: formatMoney(wk.defaultPieceRateDzd || wk.defaultDailyRateDzd, currency),
        timeLabel: hhmm(wk.createdAt),
        sortKey: wk.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'shop',
      });
    }
  }

  if (role === 'gerant' || role === 'zootechnicien') {
    for (const m of sortNewestFirst(milkingRecords, (x) => x.sessionDate || x.createdAt).slice(0, 6)) {
      events.push({
        id: `agr-milk-${m.id}`,
        title: `${m.sessionDate} · ${m.destinationDairy}`,
        subtitle: `${m.conformingLiters} L conformes`,
        categoryKey: 'dairy',
        categoryBadge: l3(language, 'Lait ONIL', 'ONIL Milk', 'الحليب'),
        statusLabel: m.rejectedWithholdingLiters > 0 ? l3(language, 'Rejet partiel', 'Partial reject', 'رفض جزئي') : l3(language, 'Conforme', 'Compliant', 'مطابق'),
        statusTone: m.rejectedWithholdingLiters > 0 ? 'warning' : 'positive',
        metricPrimary: formatMoney(m.onilTotalSubsidyDzd, currency),
        metricSecondary: `${m.conformingLiters} L`,
        timeLabel: m.sessionDate,
        sortKey: m.sessionDate || FALLBACK_SORT_DATE,
        actorOrBranch: m.destinationDairy || branchName,
        targetScreen: 'registrations',
      });
    }

    for (const cw of dairyCows.filter((x) => x.isInWithholdingLockout || x.healthStatus === 'Quarantine' || x.healthStatus === 'Sick').slice(0, 4)) {
      events.push({
        id: `agr-cow-${cw.id}`,
        title: `${cw.earTagNumber} · ${cw.nameOrNumber}`,
        subtitle: [cw.withholdingReason || cw.healthStatus, cw.withholdingLockoutUntil].filter(Boolean).join(' · '),
        categoryKey: 'herd',
        categoryBadge: l3(language, 'Blocage Traite', 'Herd Alert', 'تنبيه قطيع'),
        statusLabel: cw.isInWithholdingLockout ? l3(language, 'Délai lait', 'Withholding', 'حظر الحلب') : cw.healthStatus || cw.reproStatus,
        statusTone: 'danger',
        metricPrimary: `${cw.dailyAvgLiters} L/j`,
        timeLabel: cw.withholdingLockoutUntil || cw.earTagNumber,
        sortKey: cw.withholdingLockoutUntil || `${todayIsoDate()}-01-cow`,
        actorOrBranch: branchName,
        targetScreen: 'registrations',
      });
    }
  }

  if (role === 'gerant' || role === 'magasinier' || isComptable) {
    for (const w of sortNewestFirst(weighbridgeTickets, (x) => x.date).slice(0, 5)) {
      events.push({
        id: `agr-wb-${w.id}`,
        title: `${w.ticketNumber} · ${w.cropDesignation}`,
        subtitle: [w.buyerName, `${w.netWeightKg} kg`].filter(Boolean).join(' · '),
        categoryKey: 'weighbridge',
        categoryBadge: l3(language, 'Pont-Bascule', 'Weighbridge', 'الميزان'),
        statusLabel: w.remainingDueDzd > 0 ? l3(language, 'Solde dû', 'Balance due', 'متبقي') : l3(language, 'Soldé', 'Settled', 'خالص'),
        statusTone: w.remainingDueDzd > 0 ? 'warning' : 'positive',
        metricPrimary: formatMoney(w.totalAmountDzd, currency),
        timeLabel: w.ticketNumber,
        sortKey: w.date || `${todayIsoDate()}-04-wb`,
        actorOrBranch: w.buyerName || branchName,
        targetScreen: 'finance',
      });
    }
  }

  if (role === 'gerant' || role === 'chef_culture' || isComptable) {
    for (const p of parcels
      .filter((x) => x.status === 'Damaged' || x.status === 'Harvesting' || (x.anrhAnnualQuotaM3 && (x.anrhConsumedM3 || 0) >= x.anrhAnnualQuotaM3 * 0.85))
      .slice(0, 4)) {
      events.push({
        id: `agr-par-${p.id}`,
        title: p.name,
        subtitle: [p.currentCrop || p.soilType, p.irrigationType].filter(Boolean).join(' · '),
        categoryKey: 'parcel',
        categoryBadge: l3(language, 'Parcelle & Eau', 'Parcel Alert', 'قطعة أرضية'),
        statusLabel: p.status === 'Damaged' ? l3(language, 'Sinistre', 'Damaged', 'متضررة') : p.status,
        statusTone: p.status === 'Damaged' ? 'danger' : 'warning',
        metricPrimary: `${p.surfaceHectares} ha`,
        timeLabel: p.code || p.irrigationType,
        sortKey: p.expectedHarvestDate || p.createdAt || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'members',
      });
    }

    for (const c of sortNewestFirst(
      cropCycles.filter((x) => x.currentPhase === 'treatment_locked' || x.currentPhase === 'ready_harvest'),
      (x) => x.projectedHarvestDate
    ).slice(0, 4)) {
      events.push({
        id: `agr-cyc-${c.id}`,
        title: `${c.cropName} · ${c.variety}`,
        subtitle: [c.projectedHarvestDate, c.activeDarLockoutUntil ? `DAR ${c.activeDarLockoutUntil}` : ''].filter(Boolean).join(' · '),
        categoryKey: 'crop',
        categoryBadge: l3(language, 'Culture DAR', 'Crop / DAR', 'الموسم'),
        statusLabel: c.currentPhase === 'treatment_locked' ? l3(language, 'Délai DAR', 'DAR Locked', 'فترة أمان') : l3(language, 'Prêt récolte', 'Ready', 'جاهز للجني'),
        statusTone: c.currentPhase === 'treatment_locked' ? 'danger' : 'positive',
        metricPrimary: `${c.projectedYieldQtx} Qx`,
        timeLabel: c.projectedHarvestDate,
        sortKey: c.projectedHarvestDate || FALLBACK_SORT_DATE,
        actorOrBranch: branchName,
        targetScreen: 'scheduler',
      });
    }
  }

  return {
    events: sortRecent(events),
    filters: [
      { id: 'harvest', label: l3(language, 'Récoltes', 'Harvest', 'الجني') },
      { id: 'crew', label: l3(language, 'Équipe', 'Crew', 'العمال') },
      { id: 'dairy', label: l3(language, 'Lait ONIL', 'Dairy', 'الحليب') },
      { id: 'herd', label: l3(language, 'Cheptel', 'Herd', 'القطيع') },
      { id: 'weighbridge', label: l3(language, 'Bascule', 'Weighbridge', 'الميزان') },
      { id: 'parcel', label: l3(language, 'Parcelles', 'Parcels', 'القطع') },
      { id: 'crop', label: l3(language, 'Cultures', 'Crops', 'المحاصيل') },
    ],
  };
}
