import { normalizePhoneNumber } from './phoneNumber';
import { validateAlgerianPhone } from './logisticsRules';
import { readUnifiedOrLegacyArray } from '../lib/unifiedCategoryStore';
import type {
  AgriWeighbridgeTicket,
  Appointment,
  ChifaClaimRecord,
  CommercialDocument,
  ContractorDgp,
  ContractorProject,
  CrmChannel,
  CrmCommunicationLog,
  CrmCommunicationStatus,
  CrmFollowUpTask,
  CrmMessageTemplate,
  CrmParty,
  CrmPartyLink,
  CrmPartyNote,
  EduEnrollment,
  FreelanceInvoice,
  LegalMatter,
  LogisticsShipment,
  ManufacturingOrder,
  MedicalPrescription,
  MemberCheckInLog,
  NotaryDeed,
  PMPrintOrder,
  PMProject,
  PosCustomerCreditEntry,
  RealEstateLease,
  RentalBooking,
  Sale,
  UnifiedDocument,
  UnifiedPayment,
  VerticalClientRecord,
} from '../types/index';

export interface NormalizedCrmPhone {
  valid: boolean;
  operator: 'Mobilis' | 'Djezzy' | 'Ooredoo' | 'Fixe' | 'International' | 'Unknown';
  formatted: string;
  local10: string | null;
  e164: string | null;
  waDigits?: string | null;
  whatsappReady?: boolean;
}

/**
 * Normalizes Algerian (`05`/`06`/`07`) and valid international numbers via `libphonenumber-js`,
 * keeping backward compatibility with `validateAlgerianPhone` for DZ operator identification.
 */
export function normalizeAlgerianPhoneForCrm(rawPhone?: string | null): NormalizedCrmPhone {
  const raw = String(rawPhone || '').trim();
  if (!raw) {
    return {
      valid: false,
      operator: 'Unknown',
      formatted: '',
      local10: null,
      e164: null,
      waDigits: null,
      whatsappReady: false,
    };
  }

  const normalized = normalizePhoneNumber(raw, 'DZ');
  if (normalized.valid && normalized.e164) {
    return {
      valid: true,
      operator: normalized.operator,
      formatted: normalized.formatted,
      local10: normalized.local,
      e164: normalized.e164,
      waDigits: normalized.waDigits,
      whatsappReady: normalized.whatsappReady,
    };
  }

  const check = validateAlgerianPhone(raw);
  if (!check.valid) {
    return {
      valid: false,
      operator: 'Unknown',
      formatted: raw,
      local10: null,
      e164: null,
      waDigits: null,
      whatsappReady: false,
    };
  }

  const local10 = check.formatted.replace(/\s+/g, '');
  const e164 = local10.startsWith('0') ? `+213${local10.slice(1)}` : `+213${local10}`;
  return {
    valid: true,
    operator: check.operator,
    formatted: check.formatted,
    local10,
    e164,
    waDigits: e164.replace(/^\+/, ''),
    whatsappReady: check.operator !== 'Fixe',
  };
}

export function normalizeNif(nif?: string | null): string | null {
  const cleaned = String(nif || '').replace(/[\s\-_.]/g, '').trim();
  return cleaned.length > 0 ? cleaned.toUpperCase() : null;
}

export function normalizeEmail(email?: string | null): string | null {
  const cleaned = String(email || '').trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : null;
}

export type DuplicateMatchReason = 'phone' | 'nif' | 'email';

export interface PartyDuplicateCandidate {
  party: CrmParty;
  reasons: DuplicateMatchReason[];
  isSharedFamilyPhone: boolean;
  confidence: 'high' | 'medium';
}

/**
 * Detects duplicate parties in the same business by normalized +213 phone,
 * NIF, or email. Explicitly flags shared family phones without hard-blocking
 * separate persons who share a household mobile/fixe line.
 */
export function detectPartyDuplicates(
  candidate: {
    id?: string;
    businessId: string;
    displayName?: string;
    phone?: string;
    email?: string;
    nif?: string;
    sharedPhoneGroup?: boolean;
  },
  existingParties: CrmParty[]
): PartyDuplicateCandidate[] {
  const normPhone = normalizeAlgerianPhoneForCrm(candidate.phone);
  const normNif = normalizeNif(candidate.nif);
  const normEmail = normalizeEmail(candidate.email);
  const candidateName = (candidate.displayName || '').trim().toLowerCase();

  const matches: PartyDuplicateCandidate[] = [];

  for (const party of existingParties) {
    if (party.deletedAt || party.mergedIntoPartyId) continue;
    if (party.businessId !== candidate.businessId) continue;
    if (candidate.id && party.id === candidate.id) continue;

    const reasons: DuplicateMatchReason[] = [];
    const partyPhone = party.phoneE164 || normalizeAlgerianPhoneForCrm(party.phoneRaw).e164;
    if (normPhone.e164 && partyPhone && normPhone.e164 === partyPhone) {
      reasons.push('phone');
    }

    const partyNif = normalizeNif(party.nif);
    if (normNif && partyNif && normNif === partyNif) {
      reasons.push('nif');
    }

    const partyEmail = normalizeEmail(party.email);
    if (normEmail && partyEmail && normEmail === partyEmail) {
      reasons.push('email');
    }

    if (reasons.length === 0) continue;

    const partyName = (party.displayName || '').trim().toLowerCase();
    const isDifferentNamedPerson =
      Boolean(candidateName) &&
      Boolean(partyName) &&
      candidateName !== partyName &&
      !reasons.includes('nif') &&
      !reasons.includes('email');

    const isSharedFamilyPhone =
      reasons.includes('phone') &&
      (Boolean(party.sharedPhoneGroup) ||
        Boolean(candidate.sharedPhoneGroup) ||
        isDifferentNamedPerson);

    const confidence: 'high' | 'medium' =
      reasons.includes('nif') ||
      reasons.includes('email') ||
      (reasons.includes('phone') && !isSharedFamilyPhone)
        ? 'high'
        : 'medium';

    matches.push({
      party,
      reasons,
      isSharedFamilyPhone,
      confidence,
    });
  }

  return matches.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
    return b.reasons.length - a.reasons.length;
  });
}

export interface PartyMergePlan {
  sourceParty: CrmParty;
  targetParty: CrmParty;
  mergedTarget: CrmParty;
  linksMovedCount: number;
  notesMovedCount: number;
  tasksMovedCount: number;
  commsMovedCount: number;
}

export function planPartyMerge(
  sourceParty: CrmParty,
  targetParty: CrmParty,
  counts: {
    links: CrmPartyLink[];
    notes: CrmPartyNote[];
    tasks: CrmFollowUpTask[];
    comms: CrmCommunicationLog[];
  },
  mergedByStaffId?: string,
  nowIso = new Date().toISOString()
): PartyMergePlan {
  const mergedWalletCentimes =
    Math.round(targetParty.walletBalanceCentimes || 0) +
    Math.round(sourceParty.walletBalanceCentimes || 0);
  const mergedPoints =
    Math.round(targetParty.loyaltyPoints || 0) +
    Math.round(sourceParty.loyaltyPoints || 0);

  const mergedTarget: CrmParty = {
    ...targetParty,
    phoneRaw: targetParty.phoneRaw || sourceParty.phoneRaw,
    phoneE164: targetParty.phoneE164 || sourceParty.phoneE164,
    phoneLocal: targetParty.phoneLocal || sourceParty.phoneLocal,
    phoneValid: targetParty.phoneValid || sourceParty.phoneValid,
    email: targetParty.email || sourceParty.email,
    nif: targetParty.nif || sourceParty.nif,
    rc: targetParty.rc || sourceParty.rc,
    nis: targetParty.nis || sourceParty.nis,
    ai: targetParty.ai || sourceParty.ai,
    address: targetParty.address || sourceParty.address,
    wilayaCode: targetParty.wilayaCode || sourceParty.wilayaCode,
    referralCode: targetParty.referralCode || sourceParty.referralCode,
    referrerPartyId: targetParty.referrerPartyId || sourceParty.referrerPartyId,
    walletBalanceCentimes: mergedWalletCentimes,
    loyaltyPoints: mergedPoints,
    optOutAll: targetParty.optOutAll || sourceParty.optOutAll,
    consentWhatsapp: targetParty.consentWhatsapp && sourceParty.consentWhatsapp,
    consentEmail: targetParty.consentEmail && sourceParty.consentEmail,
    tags: Array.from(new Set([...(targetParty.tags || []), ...(sourceParty.tags || [])])),
    notes: [targetParty.notes, sourceParty.notes].filter(Boolean).join('\n---\n') || undefined,
    version: (targetParty.version || 1) + 1,
    updatedAt: nowIso,
  };

  return {
    sourceParty: {
      ...sourceParty,
      walletBalanceCentimes: 0,
      loyaltyPoints: 0,
      mergedIntoPartyId: targetParty.id,
      mergedAt: nowIso,
      mergedByStaffId,
      deletedAt: nowIso,
      version: (sourceParty.version || 1) + 1,
      updatedAt: nowIso,
    },
    targetParty,
    mergedTarget,
    linksMovedCount: counts.links.filter((l) => l.partyId === sourceParty.id && !l.deletedAt).length,
    notesMovedCount: counts.notes.filter((n) => n.partyId === sourceParty.id && !n.deletedAt).length,
    tasksMovedCount: counts.tasks.filter((t) => t.partyId === sourceParty.id && !t.deletedAt).length,
    commsMovedCount: counts.comms.filter((c) => c.partyId === sourceParty.id).length,
  };
}

export function getDefaultCrmMessageTemplates(
  accountId: string,
  businessId: string
): CrmMessageTemplate[] {
  const nowIso = '2026-11-01T00:00:00.000Z';
  const defs: Array<
    Omit<CrmMessageTemplate, 'id' | 'accountId' | 'businessId' | 'isActive' | 'isSystem' | 'createdAt' | 'updatedAt'>
  > = [
    {
      code: 'REMINDER',
      channel: 'whatsapp',
      name: 'Reminder / Renewal',
      subjectFr: 'Rappel — {{business_name}}',
      subjectAr: 'تذكير — {{business_name}}',
      subjectEn: 'Reminder — {{business_name}}',
      bodyFr:
        'Bonjour {client_name}, petit rappel concernant votre échéance du {due_date} ({amount}). Votre carte : {card_link}',
      bodyAr:
        'مرحباً {client_name}، تذكير لطيف بخصوص موعدكم بتاريخ {due_date} (المبلغ: {amount}). رابط بطاقتكم: {card_link}',
      bodyEn:
        'Hello {client_name}, friendly reminder for {due_date} ({amount}). Your card: {card_link}',
      variables: ['client_name', 'due_date', 'amount', 'card_link'],
    },
    {
      code: 'THANK_YOU',
      channel: 'whatsapp',
      name: 'Thank You',
      subjectFr: 'Merci — {{business_name}}',
      subjectAr: 'شكراً لكم — {{business_name}}',
      subjectEn: 'Thank you — {{business_name}}',
      bodyFr:
        'Merci {client_name} pour votre confiance ! Accédez à votre carte client ici : {card_link}',
      bodyAr:
        'شكراً {client_name} على ثقتكم بنا! يمكنكم فتح بطاقتكم من هنا: {card_link}',
      bodyEn:
        'Thank you {client_name} for choosing us! Open your client card anytime: {card_link}',
      variables: ['client_name', 'card_link'],
    },
    {
      code: 'PAYMENT_DUE',
      channel: 'whatsapp',
      name: 'Payment Due',
      subjectFr: 'Rappel règlement',
      subjectAr: 'تذكير بالدفع',
      subjectEn: 'Payment due',
      bodyFr:
        'Bonjour {client_name}, un solde de {amount} est attendu pour le {due_date}. Détails : {card_link}',
      bodyAr:
        'مرحباً {client_name}، يوجد مبلغ مستحق قدره {amount} بتاريخ {due_date}. التفاصيل: {card_link}',
      bodyEn:
        'Hello {client_name}, a balance of {amount} is due on {due_date}. Details: {card_link}',
      variables: ['client_name', 'amount', 'due_date', 'card_link'],
    },
    {
      code: 'READY_FOR_PICKUP',
      channel: 'whatsapp',
      name: 'Ready for Pickup',
      subjectFr: 'Prêt pour retrait',
      subjectAr: 'جاهز للاستلام',
      subjectEn: 'Ready for pickup',
      bodyFr:
        'Bonjour {client_name}, votre commande est prête pour le retrait ! Votre pass : {card_link}',
      bodyAr:
        'مرحباً {client_name}، طلبكم جاهز للاستلام الآن! رابط البطاقة: {card_link}',
      bodyEn:
        'Hello {client_name}, your order is ready for pickup! Your pass: {card_link}',
      variables: ['client_name', 'card_link'],
    },
    {
      code: 'CARD_DELIVERY',
      channel: 'whatsapp',
      name: 'Card Delivery',
      subjectFr: 'Votre carte client',
      subjectAr: 'بطاقة العميل الخاصة بكم',
      subjectEn: 'Your client card',
      bodyFr:
        'Bonjour {client_name}, voici votre carte client digitale : {card_link}',
      bodyAr:
        'مرحباً {client_name}، إليكم بطاقة العميل الرقمية الخاصة بكم: {card_link}',
      bodyEn:
        'Hello {client_name}, here is your digital client card: {card_link}',
      variables: ['client_name', 'card_link'],
    },
    {
      code: 'WELCOME_ONBOARDING',
      channel: 'email',
      name: 'Welcome & Client Card',
      subjectFr: 'Bienvenue — Votre espace client',
      subjectAr: 'مرحباً بكم — ملف العميل الخاص بكم',
      subjectEn: 'Welcome — Your client profile',
      bodyFr:
        'Bonjour {client_name},\n\nVotre dossier client est désormais actif. Vous pouvez consulter votre carte ici : {card_link}\n\nCordialement.',
      bodyAr:
        'مرحباً {client_name}،\n\nتم تفعيل ملفكم بنجاح. يمكنكم عرض بطاقتكم عبر الرابط: {card_link}\n\nمع التحية.',
      bodyEn:
        'Hello {client_name},\n\nYour client profile is now active. You can open your card anytime at {card_link}\n\nBest regards.',
      variables: ['client_name', 'card_link'],
    },
    {
      code: 'EMAIL_PAYMENT_DUE',
      channel: 'email',
      name: 'Payment Due (Email)',
      subjectFr: 'Rappel d’échéance — {amount}',
      subjectAr: 'تذكير بالدفع — {amount}',
      subjectEn: 'Payment reminder — {amount}',
      bodyFr:
        'Bonjour {client_name},\n\nNous vous rappelons qu’un montant de {amount} arrive à échéance le {due_date}.\n\nLien vers votre carte : {card_link}',
      bodyAr:
        'مرحباً {client_name}،\n\nنود تذكيركم بمبلغ {amount} المستحق بتاريخ {due_date}.\n\nرابط بطاقتكم: {card_link}',
      bodyEn:
        'Hello {client_name},\n\nThis is a friendly reminder that {amount} is due on {due_date}.\n\nYour card: {card_link}',
      variables: ['client_name', 'amount', 'due_date', 'card_link'],
    },
    {
      code: 'PAYMENT_FOLLOWUP',
      channel: 'email',
      name: 'Payment Follow-up',
      subjectFr: 'Suivi règlement {doc_number} — {business_name}',
      subjectAr: 'متابعة الدفع {doc_number} — {business_name}',
      subjectEn: 'Payment Follow-up {doc_number} — {business_name}',
      bodyFr:
        'Bonjour {name}, un montant de {amount} pour {doc_number} est attendu le {due_date}. Cordialement, {business_name}.',
      bodyAr:
        'مرحباً {name}، نذكركم بمبلغ {amount} الخاص بالمستند {doc_number} المستحق بتاريخ {due_date}. مع تحيات {business_name}.',
      bodyEn:
        'Hello {name}, a payment of {amount} for {doc_number} is due on {due_date}. Regards, {business_name}.',
      variables: ['name', 'doc_number', 'amount', 'due_date', 'business_name'],
    },
    {
      code: 'RENEWAL_NOTICE',
      channel: 'email',
      name: 'Membership Renewal Notice',
      subjectFr: 'Renouvellement abonnement — {business_name}',
      subjectAr: 'تجديد الاشتراك — {business_name}',
      subjectEn: 'Membership Renewal — {business_name}',
      bodyFr:
        'Bonjour {client_name}, votre abonnement arrive à échéance le {due_date}.',
      bodyAr:
        'مرحباً {client_name}، سينتهي اشتراككم بتاريخ {due_date}.',
      bodyEn:
        'Hello {client_name}, your membership expires on {due_date}.',
      variables: ['client_name', 'due_date'],
    },
    {
      code: 'APPT_REMINDER',
      channel: 'email',
      name: 'Appointment Reminder',
      subjectFr: 'Rappel rendez-vous — {business_name}',
      subjectAr: 'تذكير بالموعد — {business_name}',
      subjectEn: 'Appointment Reminder — {business_name}',
      bodyFr:
        'Bonjour {client_name}, rappel pour votre rendez-vous prévu le {due_date}.',
      bodyAr:
        'مرحباً {client_name}، تذكير بموعدكم المقرر بتاريخ {due_date}.',
      bodyEn:
        'Hello {client_name}, reminder for your appointment on {due_date}.',
      variables: ['client_name', 'due_date'],
    },
  ];

  return defs.map((d) => ({
    ...d,
    id: `crm_tpl_${businessId}_${d.code.toLowerCase()}_${d.channel}`,
    accountId,
    businessId,
    isSystem: true,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export interface RenderedCrmMessage {
  subject: string;
  body: string;
  missingVariables: string[];
}

export function resolveCrmText(
  template: Pick<CrmMessageTemplate, 'bodyFr' | 'bodyAr' | 'bodyEn'>,
  language: 'en' | 'fr' | 'ar'
): string {
  if (language === 'ar') {
    return template.bodyAr || template.bodyFr || template.bodyEn || '';
  }
  if (language === 'en') {
    return template.bodyEn || template.bodyFr || template.bodyAr || '';
  }
  return template.bodyFr || template.bodyEn || template.bodyAr || '';
}

export function renderCrmTemplate(
  template: Pick<
    CrmMessageTemplate,
    'subjectFr' | 'subjectAr' | 'subjectEn' | 'bodyFr' | 'bodyAr' | 'bodyEn'
  >,
  language: 'en' | 'fr' | 'ar',
  variables: Record<string, string | number | null | undefined>
): RenderedCrmMessage {
  const rawSubject =
    language === 'ar'
      ? template.subjectAr || template.subjectFr || template.subjectEn || ''
      : language === 'en'
      ? template.subjectEn || template.subjectFr || template.subjectAr || ''
      : template.subjectFr || template.subjectEn || template.subjectAr || '';
  const rawBody =
    language === 'ar'
      ? template.bodyAr || template.bodyFr || template.bodyEn
      : language === 'en'
      ? template.bodyEn || template.bodyFr || template.bodyAr
      : template.bodyFr || template.bodyEn || template.bodyAr;

  const missingSet = new Set<string>();
  const replaceTokens = (text: string): string =>
    text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{\s*([a-zA-Z0-9_]+)\s*\}/g, (_full, k1?: string, k2?: string) => {
      const key = (k1 || k2 || '').trim();
      const aliasVal =
        key === 'client_name'
          ? variables.client_name ?? variables.name
          : key === 'name'
          ? variables.name ?? variables.client_name
          : variables[key];
      const str = aliasVal === null || aliasVal === undefined ? '' : String(aliasVal).trim();
      if (!str) {
        missingSet.add(key);
        return `[${key}]`;
      }
      return str;
    });

  return {
    subject: replaceTokens(rawSubject),
    body: replaceTokens(rawBody),
    missingVariables: Array.from(missingSet),
  };
}

export interface DispatchEvaluationInput {
  party: CrmParty;
  channel: CrmChannel;
  renderedBody: string;
  missingVariables: string[];
  allowMissingVariables?: boolean;
  providerConfigured?: boolean;
  simulateProviderFailure?: boolean;
  providerName?: string;
}

export interface DispatchEvaluationResult {
  allowed: boolean;
  status: CrmCommunicationStatus;
  recipientAddress: string;
  errorCode?: string;
  errorMessage?: string;
  providerName?: string;
}

/**
 * Enforces opt-out consent, recipient validity, missing-variable warning policy,
 * and honest provider dispatch status (never claiming gateway delivery when no
 * Email or WhatsApp handoff channel is configured).
 */
export function evaluateCommunicationDispatch(
  input: DispatchEvaluationInput
): DispatchEvaluationResult {
  const { party, channel } = input;
  const recipientAddress =
    channel === 'email'
      ? normalizeEmail(party.email) || ''
      : party.phoneE164 || normalizeAlgerianPhoneForCrm(party.phoneRaw).e164 || '';

  if (party.optOutAll) {
    return {
      allowed: false,
      status: 'blocked_opt_out',
      recipientAddress,
      errorCode: 'CRM_OPT_OUT_ALL',
      errorMessage: 'Contact opted out of all outbound communications.',
    };
  }

  const channelConsent =
    channel === 'whatsapp'
      ? party.consentWhatsapp
      : party.consentEmail;

  if (!channelConsent) {
    return {
      allowed: false,
      status: 'blocked_opt_out',
      recipientAddress,
      errorCode: 'CRM_CHANNEL_OPT_OUT',
      errorMessage: `Contact opted out of ${channel.toUpperCase()} messages.`,
    };
  }

  if (!recipientAddress) {
    return {
      allowed: false,
      status: 'failed',
      recipientAddress: '',
      errorCode: 'CRM_MISSING_RECIPIENT',
      errorMessage:
        channel === 'email'
          ? 'Valid email address is required.'
          : 'Valid +213 phone number is required.',
    };
  }

  if (input.missingVariables.length > 0 && !input.allowMissingVariables) {
    return {
      allowed: false,
      status: 'failed',
      recipientAddress,
      errorCode: 'CRM_MISSING_TEMPLATE_VARS',
      errorMessage: `Missing template variable(s): ${input.missingVariables.join(', ')}`,
    };
  }

  if (input.simulateProviderFailure) {
    return {
      allowed: false,
      status: 'failed',
      recipientAddress,
      providerName: input.providerName || `${channel}_gateway`,
      errorCode: 'PROVIDER_DELIVERY_ERROR',
      errorMessage: 'Provider dispatch failed — queued for retry.',
    };
  }

  if (!input.providerConfigured) {
    return {
      allowed: false,
      status: 'failed',
      recipientAddress,
      providerName: input.providerName || 'unconfigured_gateway',
      errorCode: 'PROVIDER_NOT_CONFIGURED',
      errorMessage:
        'Email gateway is not configured; ask the owner to connect email or use direct WhatsApp handoff.',
    };
  }

  return {
    allowed: true,
    status: 'sent',
    recipientAddress,
    providerName: input.providerName || `${channel}_gateway`,
  };
}

export type Party360TimelineItemKind =
  | 'document'
  | 'commercial_doc'
  | 'payment'
  | 'pos_sale'
  | 'appointment'
  | 'checkin'
  | 'rental_booking'
  | 'edu_enrollment'
  | 'pm_project'
  | 'pm_print_order'
  | 'freelance_invoice'
  | 'garage_order'
  | 're_lease'
  | 'medical_rx'
  | 'medical_chifa'
  | 'contractor_dgp'
  | 'logistics_shipment'
  | 'agri_weighbridge'
  | 'mfg_order'
  | 'legal_matter'
  | 'legal_deed'
  | 'note'
  | 'task'
  | 'communication';

export interface GarageOrderTimelineLike {
  id: string;
  branchId?: string;
  orderNumber: string;
  vehiclePlate: string;
  vehicleModel?: string;
  clientName: string;
  clientPhone?: string;
  intakeDate?: string;
  createdAt?: string;
  status: string;
  estimatedCostDzd?: number;
  finalCostDzd?: number;
  isPaid?: boolean;
}

export interface Party360TimelineItem {
  id: string;
  kind: Party360TimelineItemKind;
  date: string;
  vertical?: string;
  title: string;
  subtitle?: string;
  amountDzd?: number;
  status?: string;
}

export interface Party360Summary {
  party: CrmParty;
  links: CrmPartyLink[];
  linkedVerticals: string[];
  totalBilledDzd: number;
  totalPaidDzd: number;
  openBalanceDzd: number;
  openTasksCount: number;
  failedCommsCount: number;
  timeline: Party360TimelineItem[];
}

export interface GroupBTimelineCacheData {
  garageOrders: GarageOrderTimelineLike[];
  reLeases: RealEstateLease[];
  medicalPrescriptions: MedicalPrescription[];
  chifaClaims: ChifaClaimRecord[];
  contractorProjects: ContractorProject[];
  contractorDgps: ContractorDgp[];
  logisticsShipments: LogisticsShipment[];
  agriTickets: AgriWeighbridgeTicket[];
  mfgOrders: ManufacturingOrder[];
  legalMatters: LegalMatter[];
  notaryDeeds: NotaryDeed[];
}

const CRM_LEGACY_TO_SLICE_KEY: Record<string, string> = {
  atrium_garage_orders_v2: 'orders',
  atrium_realestate_leases_v2: 'leases',
  atrium_medical_prescriptions_v2: 'medical_prescriptions',
  atrium_medical_chifa_v2: 'medical_chifa',
  atrium_contractor_projects: 'btp_projects',
  atrium_contractor_dgps: 'btp_dgps',
  atrium_logistics_shipments_v2: 'logistics_shipments',
  atrium_agri_weighbridge_v2: 'agri_weighbridge',
  atrium_mfg_orders: 'orders',
  atrium_legal_matters: 'legal_matters',
  atrium_legal_notary_deeds: 'legal_notary_deeds',
};

function readLocalArray<T extends object>(key: string, branchId?: string): T[] {
  const filterByBranch = (rows: T[]): T[] => {
    if (!branchId) return rows;
    return rows.filter((r) => {
      const b = (r as { branchId?: string; facilityId?: string }).branchId || (r as { facilityId?: string }).facilityId;
      return !b || b === branchId;
    });
  };
  try {
    const sliceKey = CRM_LEGACY_TO_SLICE_KEY[key];
    if (sliceKey && branchId) {
      const unified = readUnifiedOrLegacyArray<T>(branchId, sliceKey, key);
      if (unified.length > 0) return filterByBranch(unified);
    }
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return filterByBranch(parsed as T[]);
  } catch (err) {
    void err;
    return [];
  }
}

export function readGroupBTimelineCache(branchId?: string): GroupBTimelineCacheData {
  return {
    garageOrders: readLocalArray<GarageOrderTimelineLike>('atrium_garage_orders_v2', branchId),
    reLeases: readLocalArray<RealEstateLease>('atrium_realestate_leases_v2', branchId),
    medicalPrescriptions: readLocalArray<MedicalPrescription>('atrium_medical_prescriptions_v2', branchId),
    chifaClaims: readLocalArray<ChifaClaimRecord>('atrium_medical_chifa_v2', branchId),
    contractorProjects: readLocalArray<ContractorProject>('atrium_contractor_projects', branchId),
    contractorDgps: readLocalArray<ContractorDgp>('atrium_contractor_dgps', branchId),
    logisticsShipments: readLocalArray<LogisticsShipment>('atrium_logistics_shipments_v2', branchId),
    agriTickets: readLocalArray<AgriWeighbridgeTicket>('atrium_agri_weighbridge_v2', branchId),
    mfgOrders: readLocalArray<ManufacturingOrder>('atrium_mfg_orders', branchId),
    legalMatters: readLocalArray<LegalMatter>('atrium_legal_matters', branchId),
    notaryDeeds: readLocalArray<NotaryDeed>('atrium_legal_notary_deeds', branchId),
  };
}

export function buildParty360Summary(params: {
  party: CrmParty;
  links: CrmPartyLink[];
  unifiedDocuments?: UnifiedDocument[];
  unifiedPayments?: UnifiedPayment[];
  commercialDocs?: CommercialDocument[];
  sales?: Sale[];
  appointments?: Appointment[];
  checkIns?: MemberCheckInLog[];
  rentalBookings?: RentalBooking[];
  eduEnrollments?: EduEnrollment[];
  pmProjects?: PMProject[];
  pmPrintOrders?: PMPrintOrder[];
  freelanceInvoices?: FreelanceInvoice[];
  garageOrders?: GarageOrderTimelineLike[];
  reLeases?: RealEstateLease[];
  medicalPrescriptions?: MedicalPrescription[];
  chifaClaims?: ChifaClaimRecord[];
  contractorProjects?: ContractorProject[];
  contractorDgps?: ContractorDgp[];
  logisticsShipments?: LogisticsShipment[];
  agriTickets?: AgriWeighbridgeTicket[];
  mfgOrders?: ManufacturingOrder[];
  legalMatters?: LegalMatter[];
  notaryDeeds?: NotaryDeed[];
  notes?: CrmPartyNote[];
  tasks?: CrmFollowUpTask[];
  communications?: CrmCommunicationLog[];
}): Party360Summary {
  const { party } = params;
  const partyLinks = (params.links || []).filter((l) => l.partyId === party.id && !l.deletedAt);
  const linkedEntityIds = new Set(partyLinks.map((l) => l.entityId));
  const partyNameLower = party.displayName.trim().toLowerCase();

  const matchesEntity = (id?: string | null, name?: string | null, partyId?: string | null) => {
    if (partyId && partyId === party.id) return true;
    if (id && linkedEntityIds.has(id)) return true;
    if (name && partyNameLower && name.trim().toLowerCase() === partyNameLower) return true;
    return false;
  };

  const timeline: Party360TimelineItem[] = [];
  let totalBilledCentimes = 0;
  let totalPaidCentimes = 0;
  let openBalanceCentimes = 0;

  for (const doc of params.unifiedDocuments || []) {
    if (!matchesEntity(doc.partyId, doc.partyName, doc.partyId)) continue;
    const isCredit = doc.docType === 'avoir' || doc.docType === 'retour';
    if (doc.status !== 'Draft' && doc.status !== 'Canceled' && doc.status !== 'Voided') {
      totalBilledCentimes += isCredit ? -doc.netToPayCentimes : doc.netToPayCentimes;
      openBalanceCentimes += isCredit ? 0 : doc.balanceDueCentimes;
    }
    timeline.push({
      id: `doc_${doc.id}`,
      kind: 'document',
      date: doc.docDate || doc.createdAt,
      vertical: doc.sourceVertical,
      title: `${doc.docNumber || doc.draftNumber} (${doc.docType})`,
      subtitle: doc.partyName,
      amountDzd: Math.round(doc.netToPayCentimes / 100),
      status: doc.status,
    });
  }

  for (const pay of params.unifiedPayments || []) {
    if (!matchesEntity(pay.partyId, pay.partyName, pay.partyId)) continue;
    if (pay.status !== 'bounced' && pay.status !== 'reversed') {
      totalPaidCentimes += pay.amountCentimes;
    }
    timeline.push({
      id: `pay_${pay.id}`,
      kind: 'payment',
      date: pay.paymentDate || pay.createdAt,
      vertical: pay.sourceVertical,
      title: `${pay.paymentNumber || 'REG'} · ${pay.method}`,
      subtitle: pay.instrumentNumber || pay.notes || pay.partyName,
      amountDzd: Math.round(pay.amountCentimes / 100),
      status: pay.status,
    });
  }

  for (const cdoc of params.commercialDocs || []) {
    if (!matchesEntity(cdoc.clientId, cdoc.clientName)) continue;
    timeline.push({
      id: `cdoc_${cdoc.id}`,
      kind: 'commercial_doc',
      date: cdoc.date || cdoc.createdAt,
      vertical: 'trading_commercial',
      title: `${cdoc.docNumber} (${cdoc.type})`,
      subtitle: cdoc.clientName,
      amountDzd: cdoc.totalTtc,
      status: cdoc.status,
    });
  }

  for (const sale of params.sales || []) {
    if (!matchesEntity(sale.memberId, sale.memberName)) continue;
    const saleCentimes = Math.round((sale.totalAmount || 0) * 100);
    if (sale.status !== 'Voided' && sale.status !== 'Refunded') {
      totalBilledCentimes += saleCentimes;
      totalPaidCentimes += saleCentimes;
    }
    timeline.push({
      id: `sale_${sale.id}`,
      kind: 'pos_sale',
      date: sale.createdAt,
      vertical: 'pos_inventory',
      title: `POS ${sale.id.slice(0, 8)}`,
      subtitle: sale.paymentMethod,
      amountDzd: sale.totalAmount || 0,
      status: sale.status,
    });
  }

  for (const appt of params.appointments || []) {
    if (!matchesEntity(appt.clientId, appt.clientName)) continue;
    timeline.push({
      id: `appt_${appt.id}`,
      kind: 'appointment',
      date: appt.startTime || appt.createdAt,
      vertical: 'appointment_service',
      title: appt.serviceName || 'Rendez-vous',
      subtitle: appt.staffName,
      amountDzd: appt.price,
      status: appt.status,
    });
  }

  for (const chk of params.checkIns || []) {
    if (!matchesEntity(chk.memberId, chk.memberName)) continue;
    timeline.push({
      id: `chk_${chk.id}`,
      kind: 'checkin',
      date: chk.timestamp,
      vertical: 'membership_session',
      title: `Check-in ${chk.checkInMethod}`,
      subtitle: chk.planName || chk.overrideReason,
      status: chk.accessStatus,
    });
  }

  for (const bk of params.rentalBookings || []) {
    if (!matchesEntity(bk.renterId, bk.renterName)) continue;
    timeline.push({
      id: `rbk_${bk.id}`,
      kind: 'rental_booking',
      date: bk.startDateTime || bk.createdAt,
      vertical: 'venue_rental',
      title: `${bk.unitName} · ${bk.purpose || 'Réservation'}`,
      subtitle: `${bk.renterName} · Caution ${Math.round(bk.depositAmount || 0).toLocaleString('en-US')} DA`,
      amountDzd: bk.totalAmount || 0,
      status: bk.status,
    });
  }

  for (const enr of params.eduEnrollments || []) {
    if (!matchesEntity(enr.studentId, enr.studentName)) continue;
    timeline.push({
      id: `enr_${enr.id}`,
      kind: 'edu_enrollment',
      date: enr.enrolledAt,
      vertical: 'education_training',
      title: `${enr.cohortName} · ${enr.contractNumber || 'Inscription'}`,
      subtitle: enr.studentName,
      amountDzd: enr.agreedTuition || 0,
      status: enr.paymentStatus || enr.status,
    });
  }

  const matchedPmProjectIds = new Set<string>();
  for (const proj of params.pmProjects || []) {
    if (!matchesEntity(proj.clientId, proj.clientName)) continue;
    matchedPmProjectIds.add(proj.id);
    timeline.push({
      id: `pm_${proj.id}`,
      kind: 'pm_project',
      date: proj.startDate || proj.endDate || '',
      vertical: 'project_production',
      title: proj.title,
      subtitle: proj.clientName,
      amountDzd: proj.budgetCapDzd || 0,
      status: proj.status,
    });
  }

  for (const po of params.pmPrintOrders || []) {
    if (!matchedPmProjectIds.has(po.projectId)) continue;
    const totalPrint = (po.items || []).reduce((s, it) => s + (it.quantity || 0) * (it.unitPriceDzd || 0), 0);
    timeline.push({
      id: `pmpo_${po.id}`,
      kind: 'pm_print_order',
      date: po.createdAt || '',
      vertical: 'project_production',
      title: `${po.orderNumber || po.id} · ${po.projectTitle}`,
      subtitle: `${(po.items || []).length} article(s)`,
      amountDzd: totalPrint,
      status: po.status,
    });
  }

  for (const finv of params.freelanceInvoices || []) {
    if (!matchesEntity(finv.clientId, finv.clientName)) continue;
    timeline.push({
      id: `finv_${finv.id}`,
      kind: 'freelance_invoice',
      date: finv.issueDate || finv.createdAt,
      vertical: 'freelance_solo',
      title: `${finv.invoiceNumber} · ${finv.clientName}`,
      subtitle: finv.clientCompany || finv.currency,
      amountDzd: finv.totalAmount || 0,
      status: finv.status,
    });
  }

  for (const or of params.garageOrders || []) {
    if (!matchesEntity(null, or.clientName)) continue;
    timeline.push({
      id: `gor_${or.id}`,
      kind: 'garage_order',
      date: or.intakeDate || or.createdAt || '',
      vertical: 'auto_garage',
      title: `${or.orderNumber} · ${or.vehiclePlate}`,
      subtitle: or.vehicleModel || or.clientName,
      amountDzd: or.finalCostDzd || or.estimatedCostDzd || 0,
      status: or.status,
    });
  }

  for (const lease of params.reLeases || []) {
    if (!matchesEntity(null, lease.tenantName, lease.crmPartyId) && !matchesEntity(null, lease.ownerName, lease.crmPartyId)) continue;
    timeline.push({
      id: `lease_${lease.id}`,
      kind: 're_lease',
      date: lease.startDate || lease.createdAt || '',
      vertical: 'real_estate',
      title: `${lease.leaseNumber || 'Bail'} · ${lease.propertyTitle}`,
      subtitle: `${lease.startDate} → ${lease.endDate}`,
      amountDzd: lease.monthlyRentDzd || 0,
      status: lease.status,
    });
  }

  for (const rx of params.medicalPrescriptions || []) {
    if (!matchesEntity(rx.patientId, rx.patientName)) continue;
    timeline.push({
      id: `rx_${rx.id}`,
      kind: 'medical_rx',
      date: rx.prescriptionDate,
      vertical: 'medical_clinic',
      title: `Ordonnance · ${rx.doctorName || 'Médecin'}`,
      subtitle: `${(rx.items || []).length} médicament(s)`,
      status: 'Prescrit',
    });
  }

  for (const ch of params.chifaClaims || []) {
    if (!matchesEntity(ch.patientId, ch.patientName)) continue;
    timeline.push({
      id: `chifa_${ch.id}`,
      kind: 'medical_chifa',
      date: ch.monthPeriod || '',
      vertical: 'medical_clinic',
      title: `CHIFA ${ch.ngapCode} · ${ch.claimNumber || ch.chifaNumber}`,
      subtitle: ch.patientName,
      amountDzd: ch.totalAmountDzd || 0,
      status: ch.bordereauNumber ? 'Télétransmis' : 'En attente',
    });
  }

  const matchedContractorProjIds = new Set<string>();
  for (const cp of params.contractorProjects || []) {
    if (matchesEntity(null, cp.clientName)) {
      matchedContractorProjIds.add(cp.id);
    }
  }
  for (const dgp of params.contractorDgps || []) {
    if (!matchedContractorProjIds.has(dgp.projectId)) continue;
    timeline.push({
      id: `dgp_${dgp.id}`,
      kind: 'contractor_dgp',
      date: dgp.issuedDate || dgp.createdAt,
      vertical: 'construction_contractor',
      title: `${dgp.dgpNumber} · ${dgp.periodLabel}`,
      subtitle: dgp.tresorMandatReference || 'Situation BTP',
      amountDzd: dgp.netPayableDzd || dgp.periodGrossDzd || 0,
      status: dgp.status,
    });
  }

  for (const ship of params.logisticsShipments || []) {
    if (!matchesEntity(null, ship.merchantName) && !matchesEntity(null, ship.recipientName)) continue;
    timeline.push({
      id: `ship_${ship.id}`,
      kind: 'logistics_shipment',
      date: ship.createdAt,
      vertical: 'logistics_delivery',
      title: `${ship.trackingCode} · ${ship.destinationWilaya}`,
      subtitle: `${ship.merchantName} → ${ship.recipientName}`,
      amountDzd: ship.codAmountDzd || 0,
      status: ship.status,
    });
  }

  for (const tk of params.agriTickets || []) {
    if (!matchesEntity(null, tk.buyerName)) continue;
    timeline.push({
      id: `agri_${tk.id}`,
      kind: 'agri_weighbridge',
      date: tk.date || tk.createdAt,
      vertical: 'agriculture_farming',
      title: `${tk.ticketNumber} · ${tk.cropDesignation}`,
      subtitle: `${tk.netWeightKg.toLocaleString('en-US')} kg · ${tk.truckPlate || ''}`.trim(),
      amountDzd: tk.totalAmountDzd || tk.subtotalProduceDzd || 0,
      status: tk.remainingDueDzd > 0 ? 'Crédit' : 'Payé',
    });
  }

  for (const ofOrder of params.mfgOrders || []) {
    if (!matchesEntity(null, ofOrder.clientName)) continue;
    timeline.push({
      id: `mfg_${ofOrder.id}`,
      kind: 'mfg_order',
      date: ofOrder.startDate || ofOrder.createdAt,
      vertical: 'manufacturing_production',
      title: `${ofOrder.orderNumber} · ${ofOrder.productName}`,
      subtitle: `Lot ${ofOrder.batchLotNumber} · ${ofOrder.targetQuantity} u.`,
      amountDzd: ofOrder.totalCostDzd || 0,
      status: ofOrder.status,
    });
  }

  for (const mat of params.legalMatters || []) {
    if (!matchesEntity(null, mat.clientName)) continue;
    timeline.push({
      id: `leg_${mat.id}`,
      kind: 'legal_matter',
      date: mat.nextHearingDate || '',
      vertical: 'legal_accounting',
      title: `${mat.matterNumber} · ${mat.title}`,
      subtitle: mat.courtJurisdiction || mat.category,
      amountDzd: mat.retainerAmountDzd || 0,
      status: mat.status,
    });
  }

  for (const deed of params.notaryDeeds || []) {
    if (
      !matchesEntity(null, deed.parties?.vendorName) &&
      !matchesEntity(null, deed.parties?.purchaserName)
    ) {
      continue;
    }
    timeline.push({
      id: `deed_${deed.id}`,
      kind: 'legal_deed',
      date: deed.signedAt || deed.createdAt,
      vertical: 'legal_accounting',
      title: `${deed.repertoireNumber} · ${deed.title}`,
      subtitle: `${deed.parties?.vendorName} / ${deed.parties?.purchaserName}`,
      amountDzd: deed.transactionValueDzd || 0,
      status: deed.status,
    });
  }

  for (const note of params.notes || []) {
    if (note.partyId !== party.id || note.deletedAt) continue;
    timeline.push({
      id: `note_${note.id}`,
      kind: 'note',
      date: note.createdAt,
      vertical: note.sourceVertical,
      title: `${note.noteType.toUpperCase()} · ${note.authorName || 'Staff'}`,
      subtitle: note.body,
    });
  }

  const partyTasks = (params.tasks || []).filter((t) => t.partyId === party.id && !t.deletedAt);
  for (const task of partyTasks) {
    timeline.push({
      id: `task_${task.id}`,
      kind: 'task',
      date: task.dueAt,
      title: task.title,
      subtitle: `${task.channel} · ${task.assignedStaffName || ''}`.trim(),
      status: task.status,
    });
  }

  const partyComms = (params.communications || []).filter((c) => c.partyId === party.id);
  for (const comm of partyComms) {
    timeline.push({
      id: `comm_${comm.id}`,
      kind: 'communication',
      date: comm.lastAttemptAt || comm.createdAt,
      title: `${comm.channel.toUpperCase()} · ${comm.recipientAddress || '—'}`,
      subtitle: comm.errorMessage || comm.renderedBody.slice(0, 80),
      status: comm.status,
    });
  }

  timeline.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const discoveredVerticals = new Set<string>(partyLinks.map((l) => l.sourceVertical));
  for (const item of timeline) {
    if (item.vertical) discoveredVerticals.add(item.vertical);
  }

  return {
    party,
    links: partyLinks,
    linkedVerticals: Array.from(discoveredVerticals),
    totalBilledDzd: Math.round(totalBilledCentimes / 100),
    totalPaidDzd: Math.round(totalPaidCentimes / 100),
    openBalanceDzd: Math.round(openBalanceCentimes / 100),
    openTasksCount: partyTasks.filter((t) => t.status === 'open').length,
    failedCommsCount: partyComms.filter((c) => c.status === 'failed').length,
    timeline,
  };
}

export interface RfmScoreSummary {
  tier: 'champion' | 'loyal' | 'promising' | 'at_risk' | 'dormant' | 'new';
  score: number;
  recencyDays: number | null;
  frequencyCount: number;
  monetaryDzd: number;
}

export function computePartyRfmScore(params: {
  timeline: Party360TimelineItem[];
  totalBilledDzd: number;
  refDateIso?: string;
}): RfmScoreSummary {
  const refMs = new Date(params.refDateIso || new Date().toISOString()).getTime();
  const monetaryDzd = Math.max(0, Math.round(params.totalBilledDzd));
  const activityItems = params.timeline.filter(
    (item) => item.kind !== 'note' && item.kind !== 'communication'
  );
  const frequencyCount = activityItems.length;

  let latestMs = 0;
  for (const item of activityItems) {
    const ms = new Date(item.date).getTime();
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }

  const recencyDays =
    latestMs > 0 ? Math.max(0, Math.floor((refMs - latestMs) / 86_400_000)) : null;

  if (frequencyCount === 0) {
    return { tier: 'new', score: 25, recencyDays: null, frequencyCount: 0, monetaryDzd };
  }

  const rPts =
    recencyDays === null ? 1 : recencyDays <= 14 ? 5 : recencyDays <= 35 ? 4 : recencyDays <= 75 ? 3 : recencyDays <= 120 ? 2 : 1;
  const fPts = frequencyCount >= 12 ? 5 : frequencyCount >= 6 ? 4 : frequencyCount >= 3 ? 3 : frequencyCount >= 2 ? 2 : 1;
  const mPts = monetaryDzd >= 150000 ? 5 : monetaryDzd >= 50000 ? 4 : monetaryDzd >= 15000 ? 3 : monetaryDzd > 0 ? 2 : 1;

  const score = Math.round(((rPts + fPts + mPts) / 15) * 100);
  let tier: RfmScoreSummary['tier'] = 'promising';
  if (rPts >= 4 && fPts >= 4 && mPts >= 4) tier = 'champion';
  else if (rPts >= 3 && fPts >= 3) tier = 'loyal';
  else if (rPts <= 1 && frequencyCount >= 2) tier = 'dormant';
  else if (rPts === 2) tier = 'at_risk';

  return { tier, score, recencyDays, frequencyCount, monetaryDzd };
}

export interface LegacyPlainTextClientCandidate {
  sourceVertical: string;
  fullName: string;
  phone?: string;
  clientRole: string;
  balanceCentimes: number;
  wilayaCode?: string;
  meta?: Record<string, string | number | boolean | null>;
}

function slugifyBackfillKey(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

/**
 * Idempotently extracts & deduplicates legacy plain-text customer strings
 * (Garage ORs, Manufacturing OFs, Construction Projects, POS Carnet entries,
 * Agriculture Weighbridge tickets, Logistics shipments, Legal matters, RE leases)
 * against existing vertical client rows so historical entries appear in CRM directories.
 */
export function buildLegacyClientBackfillRecords(params: {
  sourceVertical: string;
  accountId: string;
  businessId: string;
  branchId: string;
  existingClients: VerticalClientRecord[];
  garageOrders?: GarageOrderTimelineLike[];
  mfgOrders?: ManufacturingOrder[];
  contractorProjects?: ContractorProject[];
  posCarnetEntries?: PosCustomerCreditEntry[];
  agriTickets?: AgriWeighbridgeTicket[];
  logisticsShipments?: LogisticsShipment[];
  legalMatters?: LegalMatter[];
  reLeases?: RealEstateLease[];
}): VerticalClientRecord[] {
  const candidates: LegacyPlainTextClientCandidate[] = [];

  if (params.sourceVertical === 'auto_garage') {
    for (const or of params.garageOrders || []) {
      const name = or.clientName?.trim();
      if (!name) continue;
      candidates.push({
        sourceVertical: 'auto_garage',
        fullName: name,
        phone: or.clientPhone,
        clientRole: 'Individual',
        balanceCentimes: or.isPaid ? 0 : Math.round((or.finalCostDzd || or.estimatedCostDzd || 0) * 100),
      });
    }
  } else if (params.sourceVertical === 'manufacturing_production') {
    for (const ofOrder of params.mfgOrders || []) {
      const name = ofOrder.clientName?.trim();
      if (!name) continue;
      candidates.push({
        sourceVertical: 'manufacturing_production',
        fullName: name,
        clientRole: 'Distributor',
        balanceCentimes: 0,
      });
    }
  } else if (params.sourceVertical === 'construction_contractor') {
    for (const proj of params.contractorProjects || []) {
      const name = proj.clientName?.trim();
      if (!name) continue;
      candidates.push({
        sourceVertical: 'construction_contractor',
        fullName: name,
        clientRole: 'PromoteurPrive',
        balanceCentimes: 0,
        wilayaCode: proj.wilayaNumber ? String(proj.wilayaNumber).padStart(2, '0') : undefined,
      });
    }
  } else if (params.sourceVertical === 'pos_inventory') {
    for (const entry of params.posCarnetEntries || []) {
      const name = entry.customerName?.trim();
      if (!name) continue;
      const sign = entry.entryType === 'repayment' ? -1 : 1;
      candidates.push({
        sourceVertical: 'pos_inventory',
        fullName: name,
        phone: entry.customerPhone,
        clientRole: 'Carnet',
        balanceCentimes: Math.max(0, sign * Math.round(entry.amountCentimes || 0)),
      });
    }
  } else if (params.sourceVertical === 'agriculture_farming') {
    for (const tk of params.agriTickets || []) {
      const name = tk.buyerName?.trim();
      if (!name) continue;
      candidates.push({
        sourceVertical: 'agriculture_farming',
        fullName: name,
        clientRole: 'Grossiste',
        balanceCentimes: Math.round((tk.remainingDueDzd || 0) * 100),
      });
    }
  } else if (params.sourceVertical === 'logistics_delivery') {
    for (const ship of params.logisticsShipments || []) {
      const merchant = ship.merchantName?.trim();
      if (merchant) {
        candidates.push({
          sourceVertical: 'logistics_delivery',
          fullName: merchant,
          clientRole: 'Merchant',
          balanceCentimes: ship.status === 'Delivered' && !ship.isSettled ? Math.round((ship.codAmountDzd || 0) * 100) : 0,
        });
      }
    }
  } else if (params.sourceVertical === 'legal_accounting') {
    for (const mat of params.legalMatters || []) {
      const name = mat.clientName?.trim();
      if (!name) continue;
      candidates.push({
        sourceVertical: 'legal_accounting',
        fullName: name,
        phone: mat.clientPhone,
        clientRole: 'Individual',
        balanceCentimes: Math.round((mat.trustEscrowBalanceDzd || 0) * 100),
      });
    }
  } else if (params.sourceVertical === 'real_estate') {
    for (const lease of params.reLeases || []) {
      const tenant = lease.tenantName?.trim();
      if (!tenant) continue;
      candidates.push({
        sourceVertical: 'real_estate',
        fullName: tenant,
        phone: lease.tenantPhone,
        clientRole: 'Tenant',
        balanceCentimes: Math.round((lease.arrearsDzd || 0) * 100),
      });
    }
  }

  const existingByName = new Set(
    params.existingClients.map((c) => c.fullName.trim().toLowerCase())
  );
  const existingByPhone = new Set(
    params.existingClients
      .map((c) => normalizeAlgerianPhoneForCrm(c.phone).e164)
      .filter((p): p is string => Boolean(p))
  );

  const deduped = new Map<string, VerticalClientRecord>();
  const nowIso = new Date().toISOString();

  for (const cand of candidates) {
    const cleanName = cand.fullName.trim();
    const nameKey = cleanName.toLowerCase();
    const normPhone = normalizeAlgerianPhoneForCrm(cand.phone);
    if (existingByName.has(nameKey)) continue;
    if (normPhone.e164 && existingByPhone.has(normPhone.e164)) continue;
    if (deduped.has(nameKey)) continue;

    const slug = slugifyBackfillKey(cleanName) || 'client';
    deduped.set(nameKey, {
      id: `backfill_${params.sourceVertical}_${slug}`,
      accountId: params.accountId,
      businessId: params.businessId,
      branchId: params.branchId,
      fullName: cleanName,
      clientRole: cand.clientRole,
      phone: cand.phone?.trim() || undefined,
      wilayaCode: cand.wilayaCode || '16',
      balanceCentimes: cand.balanceCentimes,
      loyaltyPoints: 0,
      lifecycleStage: 'customer',
      rfmTier: 'promising',
      tags: ['Backfill'],
      meta: { ...(cand.meta || {}), backfilled_from_legacy_text: true },
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return Array.from(deduped.values());
}

