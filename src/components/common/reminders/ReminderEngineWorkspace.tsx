import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  ExternalLink,
  FileText,
  Info,
  MessageCircle,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldBan,
  AlertTriangle,
  CheckCircle2,
  Wifi,
} from 'lucide-react';
import {
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
  selectCurrentReminderDeliveryLogsFromState,
  selectCurrentReminderQuietHoursFromState,
  selectCurrentReminderRulesFromState,
  selectCurrentCrmMessageTemplatesFromState,
} from '../../../services/store';
import {
  REMINDER_EVENT_CATALOG,
  getEligibleReminderEventsForCategory,
  isWithinQuietHours,
} from '../../../utils/reminderEngine';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { isRemindersEligibleCategory } from '../../../utils/settingsPolicyResolver';
import { authenticatedFetch, parseJsonSafe } from '../../../lib/supabase/authenticatedFetch';
import { buildWhatsAppMeUrl, normalizePhoneNumber } from '../../../utils/phoneNumber';
import type {
  ReminderChannel,
  ReminderDeliveryStatus,
  ReminderEventType,
} from '../../../types/index';
import { t } from '../../../utils/i18n';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button } from '@/atrium/core';
import {
  useEffectiveRoleKey,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../hooks/useIsReadOnlyAuditor';
import {
  SettingsAccordionRow,
  useSettingsExpandGroup,
} from '../../screens/settings/SettingsAccordionRow';

const CHANNELS: Array<{ id: ReminderChannel; label: string }> = [
  { id: 'in_app', label: 'In-app' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'Email' },
];

type LogStatusFilter =
  | 'all'
  | 'sent'
  | 'scheduled'
  | 'deferred_quiet_hours'
  | 'blocked_opt_out'
  | 'failed';

export interface ReminderEngineWorkspaceProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const ReminderEngineWorkspace: React.FC<ReminderEngineWorkspaceProps> = ({
  isViewOnly = false,
  focusSection,
  onClearFocus,
}) => {
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const settingsMode = useScreenAccessMode('settings');
  const readOnly = Boolean(isViewOnly) || isReadOnlyAuditor || settingsMode === 'view_only';
  const {
    language,
    currentBusiness,
    currentBranchId,
    currentBusinessConfig,
    quietHours,
    rules,
    logs,
    templates,
    crmParties,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBusiness: s.businesses.find((b) => b.id === s.currentBusinessId),
      currentBranchId: s.currentBranchId,
      currentBusinessConfig: s.businessConfigs?.[s.currentBusinessId],
      quietHours: selectCurrentReminderQuietHoursFromState(s),
      rules: selectCurrentReminderRulesFromState(s),
      logs: selectCurrentReminderDeliveryLogsFromState(s),
      templates: selectCurrentCrmMessageTemplatesFromState(s),
      crmParties: (s.crmParties || []).filter(
        (p) => p.businessId === s.currentBusinessId && !p.deletedAt
      ),
    }),
    shallowEqualObjects
  );

  const {
    saveReminderQuietHours,
    upsertReminderRule,
    toggleReminderRule,
    resetReminderSeedForBusiness,
    runReminderEngineScan,
    flushDeferredReminders,
    markReminderWhatsAppChecklistSent,
    getApiAuthHeaders,
    trackFunnelEventClient,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const effectiveRoleKey = useEffectiveRoleKey();
  const category = currentBusiness?.category || 'membership_session';
  const capabilities = useMemo(
    () => resolveCategoryCapabilities(category, effectiveRoleKey, currentBusinessConfig),
    [category, effectiveRoleKey, currentBusinessConfig]
  );
  const remindersEligible = useMemo(
    () => isRemindersEligibleCategory(category, capabilities),
    [category, capabilities]
  );
  const eligibleEvents = useMemo(
    () => getEligibleReminderEventsForCategory(category, capabilities),
    [category, capabilities]
  );

  const [gatewayReadiness, setGatewayReadiness] = useState<{
    loaded: boolean;
    whatsapp: boolean;
    email: boolean;
    emailNeedsAttention: boolean;
  }>({ loaded: false, whatsapp: true, email: false, emailNeedsAttention: false });

  useEffect(() => {
    if (typeof fetch !== 'function' || !remindersEligible || !currentBusiness?.id) return;
    let active = true;
    (async () => {
      try {
        const headers = await getApiAuthHeaders();
        const params = new URLSearchParams({ businessId: currentBusiness.id });
        if (currentBranchId) params.set('branchId', currentBranchId);
        const res = await authenticatedFetch(`/api/email/availability?${params.toString()}`, { headers });
        const data = res.ok ? (await parseJsonSafe<any>(res)).data : null;
        if (!active) return;
        setGatewayReadiness({
          loaded: true,
          whatsapp: true,
          email: Boolean(data?.connected),
          emailNeedsAttention: Boolean(data?.needsAttention),
        });
      } catch {
        if (active) {
          setGatewayReadiness((prev) => ({ ...prev, loaded: true, whatsapp: true }));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [remindersEligible, currentBusiness?.id, currentBranchId, getApiAuthHeaders]);

  const { highlightedId, isExpanded, toggle } = useSettingsExpandGroup({
    defaultExpandedId: null,
    focusSection,
    onClearFocus,
    allowMultiple: true,
  });

  // Quiet Hours Draft
  const [qhEnabled, setQhEnabled] = useState(quietHours.enabled);
  const [qhStart, setQhStart] = useState(quietHours.startTime);
  const [qhEnd, setQhEnd] = useState(quietHours.endTime);
  const [qhAllowInApp, setQhAllowInApp] = useState(quietHours.allowInAppDuringQuiet);

  useEffect(() => {
    setQhEnabled(quietHours.enabled);
    setQhStart(quietHours.startTime);
    setQhEnd(quietHours.endTime);
    setQhAllowInApp(quietHours.allowInAppDuringQuiet);
  }, [
    quietHours.enabled,
    quietHours.startTime,
    quietHours.endTime,
    quietHours.allowInAppDuringQuiet,
  ]);

  const [statusFilter, setStatusFilter] = useState<LogStatusFilter>('all');
  const [logSearch, setLogSearch] = useState('');
  const [openedWaIds, setOpenedWaIds] = useState<Record<string, boolean>>({});
  const [waAnnouncement, setWaAnnouncement] = useState('');
  const [waPopupFallback, setWaPopupFallback] = useState<{ logId: string; url: string } | null>(null);
  const [activeChecklistRowId, setActiveChecklistRowId] = useState<string | null>(null);
  const waRowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const partiesById = useMemo(() => {
    const map = new Map<string, (typeof crmParties)[number]>();
    for (const p of crmParties) map.set(p.id, p);
    return map;
  }, [crmParties]);

  const branchScopedLogs = useMemo(
    () =>
      currentBranchId
        ? logs.filter((l) => !l.branchId || l.branchId === currentBranchId)
        : logs,
    [logs, currentBranchId]
  );

  const waChecklistItems = useMemo(() => {
    return branchScopedLogs
      .filter((l) => l.channel === 'whatsapp' && !l.deletedAt && l.status !== 'blocked_opt_out')
      .map((log) => {
        const party = log.partyId ? partiesById.get(log.partyId) : undefined;
        const rawPhone = party?.phoneE164 || party?.phoneRaw || '';
        const phoneNorm = normalizePhoneNumber(rawPhone, 'DZ');
        const waStatus: 'to_send' | 'opened' | 'sent' =
          log.status === 'sent'
            ? 'sent'
            : openedWaIds[log.id]
            ? 'opened'
            : 'to_send';
        const waUrl = phoneNorm.waDigits ? buildWhatsAppMeUrl(phoneNorm.waDigits, log.message) : '';
        return {
          log,
          clientName: party?.displayName || log.entityLabel || L('Client', 'Client', 'عميل'),
          phoneDisplay: phoneNorm.e164 || rawPhone || L('Missing phone', 'Téléphone manquant', 'رقم مفقود'),
          phoneValid: phoneNorm.valid && Boolean(phoneNorm.waDigits),
          phoneWaDigits: phoneNorm.waDigits || '',
          waUrl,
          waStatus,
        };
      });
  }, [branchScopedLogs, partiesById, openedWaIds, L]);

  const waSentCount = useMemo(
    () => waChecklistItems.filter((item) => item.waStatus === 'sent').length,
    [waChecklistItems]
  );

  const nextUnsentChecklistItem = useMemo(
    () => waChecklistItems.find((item) => item.waStatus !== 'sent') || null,
    [waChecklistItems]
  );

  const handleOpenWhatsAppChecklistRow = (item: (typeof waChecklistItems)[number]) => {
    if (!item.phoneValid || !item.waUrl) return;
    const opened =
      typeof window !== 'undefined'
        ? window.open(item.waUrl, '_blank', 'noopener,noreferrer')
        : null;
    if (!opened) {
      setWaPopupFallback({ logId: item.log.id, url: item.waUrl });
    } else {
      setWaPopupFallback(null);
    }
    setOpenedWaIds((prev) => ({ ...prev, [item.log.id]: true }));
    setActiveChecklistRowId(item.log.id);
    setWaAnnouncement(
      L(
        `Opened WhatsApp for ${item.clientName}. Tap Yes, sent after sending.`,
        `WhatsApp ouvert pour ${item.clientName}. Confirmez l'envoi au retour.`,
        `تم فتح واتساب للعميل ${item.clientName}. أكّد الإرسال عند العودة.`
      )
    );
    void trackFunnelEventClient('first_whatsapp_opened', {
      source: 'bulk_checklist',
      businessId: currentBusiness?.id,
      partyId: item.log.partyId,
    });
  };

  const handleConfirmChecklistRowSent = (item: (typeof waChecklistItems)[number], sent: boolean) => {
    if (sent) {
      markReminderWhatsAppChecklistSent(item.log.id, {
        phoneWaDigits: item.phoneWaDigits,
        message: item.log.message,
      });
      setOpenedWaIds((prev) => {
        const copy = { ...prev };
        delete copy[item.log.id];
        return copy;
      });
      setWaPopupFallback((prev) => (prev?.logId === item.log.id ? null : prev));
      setWaAnnouncement(
        L(
          `Marked ${item.clientName} as sent (${waSentCount + 1} of ${waChecklistItems.length} sent).`,
          `${item.clientName} marqué envoyé (${waSentCount + 1} sur ${waChecklistItems.length}).`,
          `تم تسجيل الإرسال إلى ${item.clientName} (${waSentCount + 1} من ${waChecklistItems.length}).`
        )
      );
    } else {
      setOpenedWaIds((prev) => ({ ...prev, [item.log.id]: true }));
    }
  };

  const handleJumpToNextChecklistClient = () => {
    if (!nextUnsentChecklistItem) return;
    setActiveChecklistRowId(nextUnsentChecklistItem.log.id);
    const el = waRowRefs.current[nextUnsentChecklistItem.log.id];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const btn = el?.querySelector<HTMLElement>('button, a');
    btn?.focus();
  };

  const quietNowActive = useMemo(
    () =>
      isWithinQuietHours(new Date().toISOString(), {
        enabled: qhEnabled,
        startTime: qhStart,
        endTime: qhEnd,
        timezone: quietHours.timezone || 'Africa/Algiers',
      }),
    [qhEnabled, qhStart, qhEnd, quietHours.timezone]
  );

  const orderedRules = useMemo(() => {
    const eligibleSet = new Set(eligibleEvents);
    const byEvent = new Map(rules.map((r) => [r.eventType, r]));
    return REMINDER_EVENT_CATALOG.filter((meta) => eligibleSet.has(meta.eventType))
      .map((meta) => ({ meta, rule: byEvent.get(meta.eventType) }))
      .filter((entry) => Boolean(entry.rule));
  }, [rules, eligibleEvents]);

  const deferredCount = useMemo(
    () => branchScopedLogs.filter((l) => l.status === 'deferred_quiet_hours').length,
    [branchScopedLogs]
  );

  const logCounts = useMemo(() => {
    const counts = {
      all: branchScopedLogs.length,
      sent: 0,
      scheduled: 0,
      deferred_quiet_hours: 0,
      blocked_opt_out: 0,
      failed: 0,
    };
    for (const l of branchScopedLogs) {
      if (l.status === 'sent') counts.sent += 1;
      else if (l.status === 'scheduled') counts.scheduled += 1;
      else if (l.status === 'deferred_quiet_hours') counts.deferred_quiet_hours += 1;
      else if (l.status === 'blocked_opt_out') counts.blocked_opt_out += 1;
      else if (l.status === 'failed') counts.failed += 1;
    }
    return counts;
  }, [branchScopedLogs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return branchScopedLogs.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.entityLabel || '').toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        l.eventType.toLowerCase().includes(q) ||
        l.idempotencyKey.toLowerCase().includes(q)
      );
    });
  }, [branchScopedLogs, statusFilter, logSearch]);

  const handleToggleChannel = (
    eventType: ReminderEventType,
    currentChannels: ReminderChannel[],
    channel: ReminderChannel
  ) => {
    const has = currentChannels.includes(channel);
    if (has && currentChannels.length <= 1) {
      return;
    }
    const next = has
      ? currentChannels.filter((c) => c !== channel)
      : [...currentChannels, channel];
    upsertReminderRule({ eventType, channels: next });
  };

  const renderLogStatus = (status: ReminderDeliveryStatus) => {
    switch (status) {
      case 'sent':
        return (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium whitespace-nowrap">
            <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
            <span>{L('Sent', 'Envoyé', 'مرسل')}</span>
          </span>
        );
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-medium whitespace-nowrap">
            <Clock size={16} strokeWidth={2} aria-hidden="true" />
            <span>{L('Dispatching', 'Envoi CRM', 'قيد الإرسال')}</span>
          </span>
        );
      case 'deferred_quiet_hours':
        return (
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium whitespace-nowrap">
            <Moon size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Quiet hours', 'Heures calmes', 'مؤجل للهدوء')}</span>
          </span>
        );
      case 'blocked_opt_out':
        return (
          <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-medium whitespace-nowrap">
            <ShieldBan size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Opt-out', 'Opt-out', 'محظور')}</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-medium whitespace-nowrap">
            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{L('Failed', 'Échec', 'فشل')}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-[var(--text-2)] font-medium whitespace-nowrap">
            <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{status}</span>
          </span>
        );
    }
  };

  if (!remindersEligible || eligibleEvents.length === 0) {
    return (
      <div
        data-testid="reminder-engine-workspace"
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,18px)] flex flex-col gap-2"
      >
        <div className="flex items-center gap-3">
          <div
            data-sq="tile"
            style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
            className="w-10 h-10 flex items-center justify-center shrink-0"
          >
            <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <h2 className="t-pod text-[var(--ink)]">
              {t('phase2_reminder_title', language)}
            </h2>
            <p className="t-cap text-[var(--muted)]">
              {L(
                'Automated customer & fleet reminders are hidden for Freelance Solo or when the Reminders module is turned off.',
                'Les relances automatisées ne s’appliquent pas au mode Indépendant Solo ou lorsque le module Rappels est désactivé.',
                'التذكيرات التلقائية مخفية لنشاط المستقلين أو عند تعطيل وحدة التذكيرات.'
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeRuleCount = orderedRules.filter((x) => x.rule?.isEnabled).length;

  return (
    <div
      data-testid="reminder-engine-workspace"
      data-guide-target="settings-reminders"
      className="flex flex-col gap-[var(--card-gap,12px)] select-text"
    >
      {/* Compact Header Action Strip + Gateway Readiness */}
      <div
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,14px)] flex flex-col gap-[var(--s3,12px)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--s3,12px)]">
          <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
              className="w-10 h-10 flex items-center justify-center shrink-0"
            >
              <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="t-pod text-[var(--ink)] truncate">
                {t('phase2_reminder_title', language)}
              </h2>
              <p className="t-cap text-[var(--muted)] truncate">
                {L(
                  `${orderedRules.length} sector trigger rule(s) · auto-scans daily on session start`,
                  `${orderedRules.length} règle(s) métier · analyse automatique au démarrage de session`,
                  `${orderedRules.length} قاعدة مخصصة للنشاط · فحص تلقائي عند بدء الجلسة`
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <AtriumButton
              type="button"
              size="sm"
              data-testid="reminder-run-scan-btn"
              disabled={readOnly}
              onClick={() => runReminderEngineScan()}
            >
              <Play size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('phase2_reminder_run_scan', language)}</span>
            </AtriumButton>

            <Button
              type="button"
              tone="soft"
              size={36}
              data-testid="reminder-flush-deferred-btn"
              disabled={readOnly}
              onClick={() => flushDeferredReminders()}
            >
              <Send size={16} strokeWidth={2} aria-hidden="true" />
              <span className="tabular-nums">
                {t('phase2_reminder_flush_deferred', language)} ({deferredCount})
              </span>
            </Button>

            <Button
              type="button"
              tone="soft"
              size={36}
              data-testid="reminder-reset-rules-btn"
              disabled={readOnly}
              onClick={() => resetReminderSeedForBusiness()}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>{L('Reset', 'Réinitialiser', 'إعادة ضبط')}</span>
            </Button>
          </div>
        </div>

        {/* Live CRM Channel Readiness Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--atr-divider)]">
          <span className="inline-flex items-center gap-1.5 t-cap text-[var(--muted)]">
            <Wifi size={14} strokeWidth={2} aria-hidden="true" />
            <span>{L('Dispatch channels:', 'Canaux actifs :', 'قنوات الإرسال :')}</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-[var(--ok-bg)] text-[var(--ok-fg)] t-cap font-medium inline-flex items-center gap-1">
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>In-App · {L('Always ready', 'Prêt', 'جاهز')}</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-[var(--ok-bg)] text-[var(--ok-fg)] t-cap font-medium inline-flex items-center gap-1">
            <MessageCircle size={13} aria-hidden="true" />
            <span>WhatsApp · {L('Click-to-WhatsApp Checklist', 'Liste manuelle Click-to-WhatsApp', 'قائمة النقر إلى واتساب')}</span>
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-md t-cap font-medium inline-flex items-center gap-1 ${
              gatewayReadiness.email
                ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                : gatewayReadiness.emailNeedsAttention
                ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                : 'bg-[var(--chip)] text-[var(--muted)]'
            }`}
          >
            {gatewayReadiness.email ? (
              <CheckCircle2 size={13} aria-hidden="true" />
            ) : (
              <AlertTriangle size={13} aria-hidden="true" />
            )}
            <span>
              Email ·{' '}
              {!gatewayReadiness.loaded
                ? L('Checking…', 'Vérification…', 'جاري الفحص…')
                : gatewayReadiness.email
                ? L('Brevo connected', 'Brevo connecté', 'Brevo متصل')
                : gatewayReadiness.emailNeedsAttention
                ? L('Needs attention', 'Attention requise', 'يتطلب الانتباه')
                : L('Not connected', 'Non connecté', 'غير متصل')}
            </span>
          </span>
        </div>
      </div>

      {/* Row 1: Quiet Hours Schedule */}
      <SettingsAccordionRow
        id="reminder_quiet_hours"
        testId="reminder-quiet-hours-panel"
        icon={<Moon size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('phase2_reminder_quiet_hours', language)}
        summary={
          qhEnabled
            ? `${qhStart} → ${qhEnd} · ${
                quietNowActive
                  ? L('Quiet now', 'Actif', 'نشط الآن')
                  : L('Open window', 'Ouvert', 'متاح')
              }`
            : L('Disabled — notifications dispatch immediately', 'Désactivé — envoi immédiat', 'معطل — إرسال فوري')
        }
        inlineControl={
          <LiveSwitch
            checked={qhEnabled}
            disabled={readOnly}
            aria-label={t('phase2_reminder_quiet_hours', language)}
            onCheckedChange={(v) => {
              if (readOnly) return;
              setQhEnabled(v);
              saveReminderQuietHours({
                enabled: v,
                startTime: qhStart,
                endTime: qhEnd,
                timezone: quietHours.timezone || 'Africa/Algiers',
                allowInAppDuringQuiet: qhAllowInApp,
              });
            }}
          />
        }
        isExpanded={isExpanded('reminder_quiet_hours')}
        onToggle={toggle}
        isHighlighted={highlightedId === 'reminder_quiet_hours'}
        keepMounted
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-center">
          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--atr-divider)]">
            <span className="t-cap text-[var(--muted)] whitespace-nowrap">
              {L('Start', 'Début', 'البداية')}
            </span>
            <input
              type="time"
              disabled={readOnly}
              value={qhStart}
              aria-label={L('Quiet hours start time', 'Début heures calmes', 'بداية ساعات الهدوء')}
              onChange={(e) => setQhStart(e.target.value)}
              className="bg-transparent text-sm font-medium tabular-nums text-[var(--ink)] outline-none disabled:opacity-60"
            />
          </label>

          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--atr-divider)]">
            <span className="t-cap text-[var(--muted)] whitespace-nowrap">
              {L('End', 'Fin', 'النهاية')}
            </span>
            <input
              type="time"
              disabled={readOnly}
              value={qhEnd}
              aria-label={L('Quiet hours end time', 'Fin heures calmes', 'نهاية ساعات الهدوء')}
              onChange={(e) => setQhEnd(e.target.value)}
              className="bg-transparent text-sm font-medium tabular-nums text-[var(--ink)] outline-none disabled:opacity-60"
            />
          </label>

          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--atr-divider)]">
            <span className="t-small text-[var(--ink)] truncate">
              {L('Allow in-app', 'In-app autorisé', 'السماح داخل التطبيق')}
            </span>
            <LiveSwitch
              checked={qhAllowInApp}
              disabled={readOnly}
              aria-label={L('Allow in-app during quiet hours', 'Autoriser in-app pendant heures calmes', 'السماح بالإشعارات الداخلية')}
              onCheckedChange={(v) => setQhAllowInApp(v)}
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <span className="t-cap text-[var(--muted)] tabular-nums">
              {quietHours.timezone || 'Africa/Algiers'}
            </span>
            <AtriumButton
              type="button"
              variant="primary"
              size={36}
              disabled={readOnly}
              data-testid="reminder-save-quiet-hours-btn"
              onClick={() =>
                saveReminderQuietHours({
                  enabled: qhEnabled,
                  startTime: qhStart,
                  endTime: qhEnd,
                  timezone: quietHours.timezone || 'Africa/Algiers',
                  allowInAppDuringQuiet: qhAllowInApp,
                })
              }
            >
              <span>{L('Save', 'Enregistrer', 'حفظ')}</span>
            </AtriumButton>
          </div>
        </div>
      </SettingsAccordionRow>

      {/* Row 2: Category-Adaptive Event Trigger Rules */}
      <SettingsAccordionRow
        id="reminder_rules"
        testId="reminder-rules-list"
        icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={t('phase2_reminder_rules_title', language)}
        summary={L(
          'Per-event lead days, buffers, WhatsApp / Email / In-App channels & templates',
          'Préavis, tolérances, canaux WhatsApp / Email / In-App et modèles',
          'المهلة بالأيام والهوامش وقنوات واتساب / البريد / التطبيق والقوالب'
        )}
        meta={`${activeRuleCount}/${orderedRules.length} ${L('active', 'actives', 'نشطة')}`}
        isExpanded={isExpanded('reminder_rules')}
        onToggle={toggle}
        isHighlighted={highlightedId === 'reminder_rules'}
        keepMounted
      >
        <div data-sq="card" className="bg-[var(--card)] overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-[var(--atr-divider)] bg-[var(--panel)] t-cap text-[var(--muted)]">
                <th className="py-2.5 px-4 text-start font-medium">
                  {L('Trigger Event', 'Événement déclencheur', 'الحدث')}
                </th>
                <th className="py-2.5 px-3 text-center font-medium whitespace-nowrap">
                  {L('Active', 'Actif', 'مفعّل')}
                </th>
                <th className="py-2.5 px-3 text-end font-medium whitespace-nowrap">
                  {L('Lead / Threshold', 'Préavis / Seuil', 'المهلة / الحد')}
                </th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {L('Channels', 'Canaux', 'القنوات')}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {L('CRM Template', 'Modèle CRM', 'القالب')}
                </th>
                <th className="py-2.5 px-3 text-center font-medium whitespace-nowrap">
                  {L('Quiet Respect', 'Heures calmes', 'احترام الهدوء')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--atr-divider)]">
              {orderedRules.map(({ meta, rule }) => {
                if (!rule) return null;
                const eventLabel = isAr ? meta.labelAr : isEn ? meta.labelEn : meta.labelFr;
                const showGrace =
                  meta.eventType === 'membership_expiring' ||
                  meta.eventType === 'installment_due';
                const showOdo = meta.eventType === 'service_due';

                return (
                  <tr
                    key={meta.eventType}
                    data-testid={`reminder-rule-row-${meta.eventType}`}
                    className="hover:bg-[var(--hover)] transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <div className="t-small font-medium text-[var(--ink)]">
                        {eventLabel}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--muted)]">
                        {meta.eventType}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex justify-center">
                        <LiveSwitch
                          checked={rule.isEnabled}
                          disabled={readOnly}
                          aria-label={`${eventLabel} enabled`}
                          onCheckedChange={(v) => {
                            if (!readOnly) toggleReminderRule(rule.eventType, v);
                          }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <label className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={90}
                            disabled={readOnly}
                            aria-label={`${eventLabel} lead days`}
                            value={rule.leadDays}
                            onChange={(e) => {
                              if (readOnly) return;
                              const val = Math.max(0, Math.min(90, Number(e.target.value) || 0));
                              upsertReminderRule({ eventType: rule.eventType, leadDays: val });
                            }}
                            className="w-16 px-2 py-1 text-end rounded-lg border border-[var(--atr-divider)] bg-[var(--panel)] t-small tabular-nums text-[var(--ink)] disabled:opacity-60"
                          />
                          <span className="t-cap text-[var(--muted)]">j</span>
                        </label>
                        {showGrace && (
                          <label className="inline-flex items-center gap-1" title={L('Grace window (days)', 'Délai de grâce (jours)', 'أيام السماح')}>
                            <input
                              type="number"
                              min={0}
                              max={90}
                              disabled={readOnly}
                              aria-label={`${eventLabel} grace days`}
                              value={rule.graceDays ?? meta.defaultGraceDays ?? 0}
                              onChange={(e) => {
                                if (readOnly) return;
                                const val = Math.max(0, Math.min(90, Number(e.target.value) || 0));
                                upsertReminderRule({ eventType: rule.eventType, graceDays: val });
                              }}
                              className="w-14 px-2 py-1 text-end rounded-lg border border-[var(--atr-divider)] bg-[var(--panel)] t-small tabular-nums text-[var(--ink)] disabled:opacity-60"
                            />
                            <span className="t-cap text-[var(--muted)]">+{L('g', 'gr', 'س')}</span>
                          </label>
                        )}
                        {showOdo && (
                          <label className="inline-flex items-center gap-1" title={L('Odometer pre-alert (km)', 'Seuil km anticipation', 'هامش الكيلومترات')}>
                            <input
                              type="number"
                              min={0}
                              max={10000}
                              step={50}
                              disabled={readOnly}
                              aria-label={`${eventLabel} odometer buffer km`}
                              value={rule.odometerBufferKm ?? meta.defaultOdometerBufferKm ?? 500}
                              onChange={(e) => {
                                if (readOnly) return;
                                const val = Math.max(0, Math.min(10000, Number(e.target.value) || 0));
                                upsertReminderRule({ eventType: rule.eventType, odometerBufferKm: val });
                              }}
                              className="w-20 px-2 py-1 text-end rounded-lg border border-[var(--atr-divider)] bg-[var(--panel)] t-small tabular-nums text-[var(--ink)] disabled:opacity-60"
                            />
                            <span className="t-cap text-[var(--muted)]">km</span>
                          </label>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1">
                        {CHANNELS.map((ch) => {
                          const active = rule.channels.includes(ch.id);
                          const gwConfigured =
                            ch.id === 'in_app' ||
                            (ch.id === 'whatsapp' && gatewayReadiness.whatsapp) ||
                            (ch.id === 'email' && gatewayReadiness.email);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              disabled={readOnly}
                              aria-pressed={active}
                              title={
                                ch.id !== 'in_app' && gatewayReadiness.loaded && !gwConfigured
                                  ? L(
                                      'Server gateway unconfigured for this channel',
                                      'Passerelle serveur non configurée pour ce canal',
                                      'البوابة غير مهيأة لهذه القناة'
                                    )
                                  : undefined
                              }
                              onClick={() => {
                                if (!readOnly) {
                                  handleToggleChannel(rule.eventType, rule.channels, ch.id);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                active
                                  ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                                  : 'bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]'
                              }`}
                            >
                              {ch.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="w-[185px] min-w-[165px]">
                        <LabelSelect
                          label={L('Template', 'Modèle', 'القالب')}
                          value={rule.templateId || '__auto__'}
                          disabled={readOnly}
                          onChange={(val) => {
                            if (!readOnly) {
                              upsertReminderRule({
                                eventType: rule.eventType,
                                templateId: val === '__auto__' ? '' : val,
                              });
                            }
                          }}
                          width={185}
                          height={36}
                          options={[
                            { value: '__auto__', label: L('Auto / Default', 'Auto / Défaut', 'تلقائي') },
                            ...templates.map((tpl) => ({
                              value: tpl.id,
                              label: `${tpl.code} · ${tpl.channel}`,
                            })),
                          ]}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex justify-center">
                        <LiveSwitch
                          checked={rule.respectQuietHours}
                          disabled={readOnly}
                          aria-label={`${eventLabel} quiet hours`}
                          onCheckedChange={(v) => {
                            if (readOnly) return;
                            upsertReminderRule({ eventType: rule.eventType, respectQuietHours: v });
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SettingsAccordionRow>

      {/* Row 2B: Bulk Click-to-WhatsApp Checklist */}
      <SettingsAccordionRow
        id="reminder_whatsapp_checklist"
        testId="reminder-whatsapp-checklist-panel"
        icon={<MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L(
          'Bulk Click-to-WhatsApp Checklist',
          'Liste d’envoi manuel Click-to-WhatsApp',
          'قائمة الإرسال اليدوي عبر واتساب'
        )}
        summary={L(
          'Open each client chat one by one and confirm sent status',
          'Ouvrez chaque conversation WhatsApp une par une et confirmez l’envoi',
          'افتح محادثة كل عميل يدوياً واحدة تلو الأخرى وأكد الإرسال'
        )}
        meta={`${waSentCount} / ${waChecklistItems.length}`}
        isExpanded={isExpanded('reminder_whatsapp_checklist')}
        onToggle={toggle}
        isHighlighted={highlightedId === 'reminder_whatsapp_checklist'}
        keepMounted
      >
        <div data-sq="card" className="bg-[var(--card)] overflow-hidden" dir={isAr ? 'rtl' : 'ltr'}>
          {/* Explanatory Banner */}
          <div className="px-4 py-3 border-b border-[var(--atr-divider)] bg-[var(--panel)] flex items-start gap-2.5 text-xs text-[var(--ink)]">
            <Info size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--muted)]" />
            <span>
              {L(
                'WhatsApp requires a manual tap to Send for every conversation. Open one client at a time below — automated multi-tab bulk sending is disabled.',
                'WhatsApp impose un appui manuel sur Envoyer pour chaque discussion. Ouvrez un client à la fois ci-dessous.',
                'يتطلب واتساب النقر يدوياً على إرسال لكل محادثة. افتح محادثة عميل واحد في كل مرة أدناه.'
              )}
            </span>
          </div>

          {/* Sticky Progress Bar & Next Client Action */}
          <div className="sticky top-0 z-10 px-4 py-3 border-b border-[var(--atr-divider)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5 flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)] tabular-nums">
                <span data-testid="whatsapp-checklist-progress-label">
                  {L(
                    `${waSentCount} of ${waChecklistItems.length} sent`,
                    `${waSentCount} sur ${waChecklistItems.length} envoyés`,
                    `${waSentCount} من ${waChecklistItems.length} مرسل`
                  )}
                </span>
                {waChecklistItems.length > 0 && (
                  <span className="text-[var(--muted)]">
                    {Math.round((waSentCount / waChecklistItems.length) * 100)}%
                  </span>
                )}
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--panel)] overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width:
                      waChecklistItems.length > 0
                        ? `${Math.round((waSentCount / waChecklistItems.length) * 100)}%`
                        : '0%',
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              data-testid="whatsapp-checklist-next-btn"
              disabled={readOnly || !nextUnsentChecklistItem}
              onClick={handleJumpToNextChecklistClient}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--pri)] text-[var(--on-pri)] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pri)]"
            >
              <span>{L('Next client', 'Client suivant', 'العميل التالي')}</span>
            </button>
          </div>

          <div aria-live="polite" className="sr-only">
            {waAnnouncement}
          </div>

          {waPopupFallback && (
            <div
              aria-live="polite"
              className="px-4 py-3 border-b border-[var(--atr-divider)] bg-[var(--warn-bg)] text-[var(--warn-fg)] text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <AlertTriangle size={15} aria-hidden="true" />
                {L(
                  'Pop-up blocked — open WhatsApp directly with this link:',
                  'Fenêtre bloquée — ouvrez WhatsApp directement via ce lien :',
                  'تم حظر النافذة المنبثقة — افتح واتساب عبر هذا الرابط:'
                )}
              </span>
              <a
                href={waPopupFallback.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>{L('Open WhatsApp', 'Ouvrir WhatsApp', 'فتح واتساب')}</span>
              </a>
            </div>
          )}

          {waChecklistItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--muted)]">
              {L(
                'No WhatsApp reminders queued yet. Run a reminder scan to build today’s checklist.',
                'Aucun rappel WhatsApp en attente. Lancez une analyse pour générer la liste du jour.',
                'لا توجد تذكيرات واتساب قيد الانتظار حالياً. قم بتشغيل الفحص لإنشاء القائمة.'
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--atr-divider)] bg-[var(--panel)] t-cap text-[var(--muted)]">
                    <th className="py-2.5 px-4 text-start font-medium">
                      {L('Client', 'Client', 'العميل')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Phone', 'Téléphone', 'الهاتف')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Message preview', 'Aperçu du message', 'معاينة الرسالة')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Status', 'Statut', 'الحالة')}
                    </th>
                    <th className="py-2.5 px-4 text-end font-medium">
                      {L('Action', 'Action', 'إجراء')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--atr-divider)]">
                  {waChecklistItems.map((item) => {
                    const isFocused = activeChecklistRowId === item.log.id;
                    return (
                      <tr
                        key={item.log.id}
                        ref={(el) => {
                          waRowRefs.current[item.log.id] = el;
                        }}
                        data-testid={`whatsapp-checklist-row-${item.log.id}`}
                        className={`transition-colors ${
                          isFocused ? 'bg-[var(--hover)]' : 'hover:bg-[var(--hover)]'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="t-small font-medium text-[var(--ink)]">{item.clientName}</div>
                          <div className="t-cap text-[var(--muted)]">{item.log.title}</div>
                        </td>
                        <td className="py-2.5 px-3 t-small tabular-nums whitespace-nowrap text-[var(--ink)]" dir="ltr">
                          {item.phoneDisplay}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="text-xs text-[var(--muted)] max-w-[320px] line-clamp-2">
                            {item.log.message}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {item.waStatus === 'sent' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ok-bg)] text-[var(--ok-fg)] text-xs font-medium">
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>{L('Sent', 'Envoyé', 'مرسل')}</span>
                            </span>
                          ) : item.waStatus === 'opened' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--warn-bg)] text-[var(--warn-fg)] text-xs font-medium">
                              <ExternalLink size={14} aria-hidden="true" />
                              <span>{L('Opened', 'Ouvert', 'مفتوح')}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--chip)] text-[var(--muted)] text-xs font-medium">
                              <Clock size={14} aria-hidden="true" />
                              <span>{L('To send', 'À envoyer', 'للإرسال')}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {item.waStatus !== 'sent' && (
                              <button
                                type="button"
                                disabled={readOnly || !item.phoneValid}
                                onClick={() => handleOpenWhatsAppChecklistRow(item)}
                                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                              >
                                <MessageCircle size={15} aria-hidden="true" />
                                <span>{L('Open in WhatsApp', 'Ouvrir WhatsApp', 'فتح واتساب')}</span>
                              </button>
                            )}
                            {item.waStatus === 'opened' && (
                              <>
                                <button
                                  type="button"
                                  disabled={readOnly}
                                  onClick={() => handleConfirmChecklistRowSent(item, true)}
                                  className="min-h-[44px] px-3 rounded-xl bg-[var(--ok-bg)] text-[var(--ok-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CheckCircle2 size={14} aria-hidden="true" />
                                  <span>{L('Yes, sent', 'Oui, envoyé', 'نعم، تم')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={readOnly}
                                  onClick={() => handleConfirmChecklistRowSent(item, false)}
                                  className="min-h-[44px] px-3 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)] text-[var(--ink)] text-xs font-medium cursor-pointer"
                                >
                                  {L('Not yet', 'Pas encore', 'ليس بعد')}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </SettingsAccordionRow>

      {/* Row 3: Delivery Log & Idempotency Audit */}
      <SettingsAccordionRow
        id="reminder_logs"
        testId="reminder-delivery-log-panel"
        icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Delivery Log & Idempotency Audit', 'Journal de livraison', 'سجل إرسال التذكيرات')}
        summary={`${logCounts.sent} ${L('sent', 'envoyés', 'مرسل')} · ${logCounts.scheduled} ${L('queued', 'en file', 'قيد الإرسال')} · ${deferredCount} ${L('deferred', 'différés', 'مؤجل')} · ${logCounts.failed} ${L('failed', 'échecs', 'فشل')}`}
        meta={`${logCounts.all}`}
        isExpanded={isExpanded('reminder_logs')}
        onToggle={toggle}
        isHighlighted={highlightedId === 'reminder_logs'}
        keepMounted
      >
        <div data-sq="card" className="bg-[var(--card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--atr-divider)] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--panel)] rounded-lg">
              {(
                [
                  { id: 'all', label: L('All', 'Tous', 'الكل'), count: logCounts.all },
                  { id: 'sent', label: L('Sent', 'Envoyés', 'مرسل'), count: logCounts.sent },
                  { id: 'scheduled', label: L('Dispatching', 'En cours', 'قيد الإرسال'), count: logCounts.scheduled },
                  {
                    id: 'deferred_quiet_hours',
                    label: L('Deferred', 'Différés', 'مؤجل'),
                    count: logCounts.deferred_quiet_hours,
                  },
                  {
                    id: 'blocked_opt_out',
                    label: L('Opt-out', 'Opt-out', 'محظور'),
                    count: logCounts.blocked_opt_out,
                  },
                  { id: 'failed', label: L('Failed', 'Échecs', 'فشل'), count: logCounts.failed },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]">
                <Search size={20} strokeWidth={1.8} aria-hidden="true" className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </span>
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder={L('Filter entity or key…', 'Filtrer entité ou clé…', 'تصفية السجل…')}
                aria-label={L('Search delivery log', 'Rechercher dans le journal', 'بحث في سجل التذكيرات')}
                className="w-full ps-8 pe-3 py-1.5 rounded-lg border border-[var(--atr-divider)] bg-[var(--panel)] text-xs text-[var(--ink)] outline-none"
              />
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-6 text-center flex flex-col items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]">
                <RefreshCw size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <p className="t-small font-medium text-[var(--ink)]">
                {L(
                  'No reminder dispatches recorded yet.',
                  'Aucun rappel journalisé pour le moment.',
                  'لا توجد عمليات إرسال مسجلة بعد.'
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--atr-divider)] bg-[var(--panel)] t-cap text-[var(--muted)]">
                    <th className="py-2.5 px-4 text-start font-medium">
                      {L('Reminder', 'Rappel', 'التذكير')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Channel', 'Canal', 'القناة')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Status', 'Statut', 'الحالة')}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {L('Idempotency Key', 'Clé d’idempotence', 'مفتاح عدم التكرار')}
                    </th>
                    <th className="py-2.5 px-4 text-end font-medium">
                      {L('Time', 'Horodatage', 'التوقيت')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--atr-divider)]">
                  {filteredLogs.slice(0, 60).map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--hover)] transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="t-small font-medium text-[var(--ink)]">
                          {log.title}
                        </div>
                        <div className="t-cap text-[var(--muted)] truncate max-w-[360px]">
                          {log.errorMessage ? `${log.message} · (${log.errorMessage})` : log.message}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 t-cap font-medium uppercase whitespace-nowrap text-[var(--ink)]">
                        {log.channel}
                      </td>
                      <td className="py-2.5 px-3">{renderLogStatus(log.status)}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--muted)] max-w-[220px] truncate">
                        {log.idempotencyKey}
                      </td>
                      <td className="py-2.5 px-4 text-end t-cap text-[var(--muted)] tabular-nums whitespace-nowrap">
                        {(log.deliveredAt || log.scheduledFor || log.createdAt).slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </SettingsAccordionRow>
    </div>
  );
};
