import { isTasksModuleEnabled } from '../../../config/featureFlags';
import { getLocalStorageItem, setLocalStorageItem } from '../../../config/localStorageRegistry';
import {
  buildNotificationDefaultsForPreset,
  formatNotificationForExternalChannel,
} from '../../../utils/categoryContextRegistry';
import { getSupabaseClient, isSupabaseConfigured, toValidUuid } from '../client';
import { buildTraceEnvelope, recordSyncOutcome, syncCoordinator } from '../syncCoordinator';
import type {
  BusinessCategory,
  NotificationChannel,
  NotificationKind,
  NotificationPreferenceItem,
  NotificationPreset,
  ReminderQuietHoursConfig,
  SupportedLanguage,
} from '../../../types/index';

function readAllPrefs(): NotificationPreferenceItem[] {
  const raw = getLocalStorageItem('atrium_notification_prefs_v1');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotificationPreferenceItem[]) : [];
  } catch {
    return [];
  }
}

function writeAllPrefs(items: NotificationPreferenceItem[]): void {
  try {
    setLocalStorageItem('atrium_notification_prefs_v1', JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

function mapPrefFromDb(row: Record<string, unknown>): NotificationPreferenceItem {
  return {
    id: String(row.id || ''),
    businessId: String(row.business_id || ''),
    staffId: String(row.staff_id || ''),
    kind: String(row.kind || 'task_assigned') as NotificationKind,
    inAppEnabled: Boolean(row.in_app_enabled ?? true),
    emailEnabled: Boolean(row.email_enabled ?? false),
    webPushEnabled: Boolean(row.web_push_enabled ?? false),
    preset: (row.preset || 'recommended') as NotificationPreset,
  };
}

function isWithinQuietHoursNow(
  quietHours?: Pick<
    ReminderQuietHoursConfig,
    'enabled' | 'startTime' | 'endTime' | 'allowInAppDuringQuiet'
  >
): boolean {
  if (!quietHours?.enabled) return false;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const start = quietHours.startTime || '21:00';
  const end = quietHours.endTime || '08:00';
  if (start <= end) {
    return hhmm >= start && hhmm < end;
  }
  return hhmm >= start || hhmm < end;
}

export const notificationsService = {
  async fetchPrefsForBusiness(
    businessId: string,
    staffId?: string,
    accountId?: string
  ): Promise<NotificationPreferenceItem[]> {
    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !isTasksModuleEnabled(accountId)) {
      return staffId
        ? notificationsService.loadPrefsForStaff(businessId, staffId)
        : readAllPrefs().filter((p) => p.businessId === businessId);
    }

    try {
      let query = (client as any)
        .from('notification_prefs')
        .select('*')
        .eq('business_id', toValidUuid(businessId))
        .is('deleted_at', null);
      if (staffId) {
        query = query.eq('staff_id', toValidUuid(staffId));
      }
      const { data, error } = await query.limit(500);
      if (error) throw error;
      const mapped = Array.isArray(data) ? data.map(mapPrefFromDb) : [];
      const others = readAllPrefs().filter((p) =>
        staffId
          ? !(p.businessId === businessId && p.staffId === staffId)
          : p.businessId !== businessId
      );
      writeAllPrefs([...others, ...mapped]);
      return mapped;
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.warn('[notificationsService] fetchPrefsForBusiness failed:', msg, err);
      recordSyncOutcome('notification_prefs', undefined, {
        success: false,
        queued: false,
        permanentError: ['42P01', 'PGRST205', '42501', '42703'].includes(String(err?.code || '')),
        error: msg,
      });
      return staffId
        ? notificationsService.loadPrefsForStaff(businessId, staffId)
        : readAllPrefs().filter((p) => p.businessId === businessId);
    }
  },

  async syncPrefsToSupabase(
    items: NotificationPreferenceItem[],
    ctx?: { accountId?: string; branchId?: string }
  ): Promise<void> {
    if (!isSupabaseConfigured() || !isTasksModuleEnabled(ctx?.accountId)) return;
    await Promise.all(
      items.map((item) => {
        const trace = buildTraceEnvelope({
          accountId: ctx?.accountId,
          businessId: item.businessId,
          branchId: ctx?.branchId || item.businessId,
          staffId: item.staffId,
        });
        const payload = {
          id: toValidUuid(item.id),
          account_id: trace.account_id,
          business_id: toValidUuid(item.businessId),
          staff_id: toValidUuid(item.staffId),
          kind: item.kind,
          in_app_enabled: Boolean(item.inAppEnabled),
          email_enabled: Boolean(item.emailEnabled),
          web_push_enabled: Boolean(item.webPushEnabled),
          preset: item.preset,
          updated_at: trace.updated_at,
          deleted_at: null,
        };
        return syncCoordinator.mutateOrQueueUpsert('notification_prefs', payload, {
          onConflict: 'business_id,staff_id,kind',
          entityType: 'NotificationPref',
          entityLabel: `${item.staffId}:${item.kind}`,
          localData: payload,
        });
      })
    );
  },

  loadPrefsForStaff(
    businessId: string,
    staffId: string,
    defaultPreset: Exclude<NotificationPreset, 'custom'> = 'recommended'
  ): NotificationPreferenceItem[] {
    const all = readAllPrefs();
    const existing = all.filter(
      (p) => p.businessId === businessId && p.staffId === staffId
    );
    if (existing.length > 0) return existing;

    const defaults = buildNotificationDefaultsForPreset(
      businessId,
      staffId,
      defaultPreset
    );
    writeAllPrefs([...all, ...defaults]);
    return defaults;
  },

  applyPreset(
    businessId: string,
    staffId: string,
    preset: Exclude<NotificationPreset, 'custom'>,
    ctx?: { accountId?: string; branchId?: string }
  ): NotificationPreferenceItem[] {
    const nextForStaff = buildNotificationDefaultsForPreset(
      businessId,
      staffId,
      preset
    );
    const others = readAllPrefs().filter(
      (p) => !(p.businessId === businessId && p.staffId === staffId)
    );
    writeAllPrefs([...others, ...nextForStaff]);
    void notificationsService.syncPrefsToSupabase(nextForStaff, ctx);
    return nextForStaff;
  },

  updateKindChannelPref(params: {
    businessId: string;
    staffId: string;
    kind: NotificationKind;
    channel: NotificationChannel;
    enabled: boolean;
    accountId?: string;
    branchId?: string;
  }): NotificationPreferenceItem[] {
    const current = notificationsService.loadPrefsForStaff(
      params.businessId,
      params.staffId
    );
    const updated = current.map((item) => {
      if (item.kind !== params.kind) return item;
      return {
        ...item,
        preset: 'custom' as const,
        inAppEnabled:
          params.channel === 'in_app' ? params.enabled : item.inAppEnabled,
        emailEnabled:
          params.channel === 'email' ? params.enabled : item.emailEnabled,
        webPushEnabled:
          params.channel === 'web_push' ? params.enabled : item.webPushEnabled,
      };
    });
    const others = readAllPrefs().filter(
      (p) => !(p.businessId === params.businessId && p.staffId === params.staffId)
    );
    writeAllPrefs([...others, ...updated]);
    const changed = updated.filter((item) => item.kind === params.kind);
    void notificationsService.syncPrefsToSupabase(changed, {
      accountId: params.accountId,
      branchId: params.branchId,
    });
    return updated;
  },

  async dispatchUnifiedNotification(params: {
    notificationId: string;
    accountId: string;
    businessId: string;
    branchId?: string;
    category: BusinessCategory | string;
    staffId: string;
    kind: NotificationKind;
    title: string;
    body: string;
    recipientEmail?: string;
    language: SupportedLanguage;
    linkUrl?: string;
    quietHours?: Pick<
      ReminderQuietHoursConfig,
      'enabled' | 'startTime' | 'endTime' | 'allowInAppDuringQuiet'
    >;
    emitInApp?: (payload: { title: string; body: string }) => void;
  }): Promise<{ ok: boolean; channelsEnqueued: NotificationChannel[] }> {
    const prefs = notificationsService.loadPrefsForStaff(
      params.businessId,
      params.staffId
    );
    const pref = prefs.find((p) => p.kind === params.kind);
    const quietNow = isWithinQuietHoursNow(params.quietHours);
    const allowInApp =
      (!pref || pref.inAppEnabled) &&
      (!quietNow || params.quietHours?.allowInAppDuringQuiet !== false);
    const allowEmail = Boolean(pref?.emailEnabled && params.recipientEmail && !quietNow);

    const channels: NotificationChannel[] = [];
    if (allowInApp) channels.push('in_app');
    if (allowEmail) channels.push('email');

    const safeExternal = formatNotificationForExternalChannel({
      category: params.category as BusinessCategory,
      kind: params.kind,
      title: params.title,
      body: params.body,
      lang: params.language,
      channel: 'email',
    });

    // Authorized in-app staff see the real order reference & customer summary;
    // external email/push channels always receive the redacted safeExternal copy.
    if (allowInApp && params.emitInApp) {
      params.emitInApp({ title: params.title, body: params.body });
    }

    if (isSupabaseConfigured() && isTasksModuleEnabled(params.accountId)) {
      const trace = buildTraceEnvelope({
        accountId: params.accountId,
        businessId: params.businessId,
        branchId: params.branchId || params.businessId,
        staffId: params.staffId,
      });
      const dbTitle = allowEmail ? safeExternal.title : params.title;
      const dbBody = allowEmail ? safeExternal.body : params.body;
      const notifPayload = {
        id: toValidUuid(params.notificationId),
        account_id: trace.account_id,
        business_id: toValidUuid(params.businessId),
        branch_id: trace.branch_id,
        staff_id: toValidUuid(params.staffId),
        kind: params.kind,
        category: String(params.category),
        title: dbTitle,
        body: dbBody,
        link_url: params.linkUrl || null,
        channels,
        language: params.language,
        is_read: false,
        updated_at: trace.updated_at,
      };
      void syncCoordinator.mutateOrQueueUpsert('notifications', notifPayload, {
        onConflict: 'id',
        entityType: 'Notification',
        entityLabel: dbTitle,
        localData: notifPayload,
      });
    }

    return { ok: true, channelsEnqueued: channels };
  },

  async markNotificationReadOnServer(notificationId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured() || !notificationId) return;
    try {
      const { error } = await (client as any)
        .from('notifications')
        .update({ is_read: true, updated_at: new Date().toISOString() })
        .eq('id', toValidUuid(notificationId));
      if (error) {
        const code = String(error?.code || '');
        if (!['42P01', 'PGRST205', '42703', '42501'].includes(code)) {
          console.warn('[notificationsService] markNotificationReadOnServer failed:', error.message);
        }
      }
    } catch {
      // non-fatal best-effort sync
    }
  },
};
