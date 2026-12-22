import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { normalizePhoneNumber, buildWhatsAppMeUrl } from '../../utils/phoneNumber';
import { validateAlgerianPhone } from '../../utils/logisticsRules';
import {
  encryptSecretFallback,
  decryptSecretFallback,
  redactSecrets,
  maskBrevoApiKey,
  resetEmailServiceMemoryForTests,
  testAndConnectBrevo,
  setBusinessEmailAssignment,
  updateOwnerEmailMode,
  resolveConnectionForBusinessBranch,
  sendTransactionalEmailViaBrevo,
  processQueuedEmails,
  checkClientEmailResendCooldown,
  markClientEmailResendCooldown,
  enqueueLocalEmailForTests,
  getLocalEmailQueueForTests,
  BREVO_DAILY_LIMIT,
} from '../../server/emailService';
import {
  issueOrGetServerCard,
  resolveCardToken,
  reissueServerCard,
  generateCardQrPngBuffer,
  recordCardCheckinWithCooldown,
  resetCardEngineMemoryForTests,
} from '../../server/cardEngine';
import {
  issueActingStaffToken,
  verifyActingStaffToken,
} from '../../server/actingStaffAuth';
import { isSettingsTabVisibleForContext } from '../../utils/settingsPolicyResolver';
import { REMINDER_EVENT_CATALOG } from '../../utils/reminderEngine';
import {
  atriumActions,
  clearActingStaffSessionAction,
  getGlobalState,
  loginWithPinAction,
  openSettingsTabAction,
  setActingStaffSessionAction,
  setLanguageAction,
  switchBusinessAction,
  useAtriumActions,
  useAtriumStore,
} from '../../services/store';
import { SettingsScreen } from '../../components/screens/SettingsScreen';
import { SettingsEmailIntegrationsTab } from '../../components/screens/settings/SettingsEmailIntegrationsTab';
import { SettingsRolesAccessTab } from '../../components/screens/settings/SettingsRolesAccessTab';
import { ReminderEngineWorkspace } from '../../components/common/reminders/ReminderEngineWorkspace';
import { StaffCardScannerPanel } from '../../components/common/cards/StaffCardScannerPanel';
import { GymFrontDeskKiosk } from '../../components/screens/membership/GymFrontDeskKiosk';
import { setPhase2_5EnabledForTests } from '../../config/featureFlags';

describe('Brevo Email, Click-to-WhatsApp, Card Security & SMS/RFID Removal Suite', () => {
  beforeEach(() => {
    setPhase2_5EnabledForTests(true);
    setLanguageAction('en');
    clearActingStaffSessionAction();
    resetEmailServiceMemoryForTests();
    resetCardEngineMemoryForTests();
  });

  afterEach(() => {
    clearActingStaffSessionAction();
    vi.restoreAllMocks();
  });

  it('normalizes Algerian local (05/06/07), 213, and international numbers to E.164 and encodes wa.me URLs cleanly', () => {
    const ooredoo = normalizePhoneNumber('0550 12 34 56');
    expect(ooredoo.valid).toBe(true);
    expect(ooredoo.whatsappReady).toBe(true);
    expect(ooredoo.e164).toBe('+213550123456');
    expect(ooredoo.waDigits).toBe('213550123456');
    expect(ooredoo.operator).toBe('Ooredoo');

    const mobilis = normalizePhoneNumber('0661-22-33-44');
    expect(mobilis.valid).toBe(true);
    expect(mobilis.e164).toBe('+21366122344'.replace('2344', '23344')); // '+213661223344'
    expect(mobilis.waDigits).toBe('213661223344');

    const intl00 = normalizePhoneNumber('00213770998877');
    expect(intl00.valid).toBe(true);
    expect(intl00.e164).toBe('+213770998877');

    const frNum = normalizePhoneNumber('+33 6 12 34 56 78');
    expect(frNum.valid).toBe(true);
    expect(frNum.whatsappReady).toBe(true);
    expect(frNum.e164).toBe('+33612345678');

    const landline = normalizePhoneNumber('021 63 44 11');
    expect(landline.valid).toBe(true);
    expect(landline.whatsappReady).toBe(false);

    const invalid = normalizePhoneNumber('1234');
    expect(invalid.valid).toBe(false);
    expect(invalid.whatsappReady).toBe(false);
    expect(invalid.reason).toBe('too_short');

    const url = buildWhatsAppMeUrl('0550 12 34 56', 'Bonjour Amira,\nVotre abonnement expire !');
    expect(url).toBe(
      `https://wa.me/213550123456?text=${encodeURIComponent('Bonjour Amira,\nVotre abonnement expire !')}`
    );
    expect(buildWhatsAppMeUrl('bad')).toBeNull();
  });

  it('strictly restricts Brevo Email Integrations to root owner accounts and rejects acting staff PIN sessions', () => {
    expect(
      isSettingsTabVisibleForContext({
        tab: 'integrations',
        category: 'membership_session',
        isOwner: false,
      })
    ).toBe(false);
    expect(
      isSettingsTabVisibleForContext({
        tab: 'integrations',
        category: 'membership_session',
        isOwner: true,
      })
    ).toBe(true);

    let actions!: ReturnType<typeof useAtriumActions>;
    let store!: ReturnType<typeof useAtriumStore>;
    const Probe: React.FC = () => {
      actions = useAtriumActions();
      store = useAtriumStore();
      return null;
    };
    renderToStaticMarkup(<Probe />);

    // Owner baseline can inspect owner-only tab
    expect(actions.isCurrentSessionOwner()).toBe(true);
    const ownerSettingsHtml = renderToStaticMarkup(
      <SettingsScreen onOpenVoucherModal={() => {}} />
    );
    expect(ownerSettingsHtml).toContain('Integrations');

    // Activate acting staff PIN session while root account remains signed in
    const nonOwnerStaff = store.staff.find(
      (s) => s.role !== 'owner' && s.role !== 'proprietaire'
    );
    expect(nonOwnerStaff).toBeTruthy();
    if (nonOwnerStaff) {
      setActingStaffSessionAction({
        staffId: nonOwnerStaff.id,
        staffName: nonOwnerStaff.fullName,
        role: nonOwnerStaff.role,
        roleRank: 3,
        businessId: store.currentBusinessId,
        token: 'AST1.test.sig',
        issuedAt: Date.now(),
        lastActivityAt: Date.now(),
        expiresAt: Date.now() + 20 * 60 * 1000,
      });
      expect(actions.isCurrentSessionOwner()).toBe(false);

      // Deep-linking to 'integrations' redirects away cleanly
      openSettingsTabAction('integrations');
      expect(getGlobalState().settingsTab).toBe('business_fiscal');

      const staffSettingsHtml = renderToStaticMarkup(
        <SettingsScreen onOpenVoucherModal={() => {}} />
      );
      expect(staffSettingsHtml).not.toContain('data-testid="settings-integrations-panel"');
    }

    // Acting staff HMAC token validation
    const issuedToken = issueActingStaffToken({
      staffId: 'stf_mgr_1',
      staffName: 'Karim Manager',
      role: 'manager',
      roleRank: 3,
      businessId: 'biz_1',
    });
    const verified = verifyActingStaffToken(issuedToken.token);
    expect(verified.valid).toBe(true);
    expect(verified.claims?.role).toBe('manager');

    const tampered = verifyActingStaffToken(`${issuedToken.token}X`);
    expect(tampered.valid).toBe(false);
  });

  it('enforces RBAC email_send toggle in SettingsRolesAccessTab and renders Owner-only & Arabic RTL Email UI cleanly', () => {
    const rolesHtml = renderToStaticMarkup(<SettingsRolesAccessTab isViewOnly={false} />);
    expect(rolesHtml).toContain('data-testid="role-feature-row-email_send"');
    expect(rolesHtml).toContain('email_send');

    setLanguageAction('ar');
    const rtlHtml = renderToStaticMarkup(<SettingsEmailIntegrationsTab />);
    expect(rtlHtml).toContain('dir="rtl"');

    // When non-owner staff PIN session is active, email integrations tab refuses access
    let store!: ReturnType<typeof useAtriumStore>;
    const Probe: React.FC = () => {
      store = useAtriumStore();
      return null;
    };
    renderToStaticMarkup(<Probe />);
    const nonOwner = store.staff.find((s) => s.role !== 'owner' && s.role !== 'proprietaire');
    if (nonOwner) {
      setActingStaffSessionAction({
        staffId: nonOwner.id,
        staffName: nonOwner.fullName,
        role: nonOwner.role,
        roleRank: 3,
        businessId: store.currentBusinessId,
        token: 'AST1.staff.sig',
        issuedAt: Date.now(),
        lastActivityAt: Date.now(),
        expiresAt: Date.now() + 20 * 60 * 1000,
      });
      setLanguageAction('en');
      const blockedHtml = renderToStaticMarkup(<SettingsEmailIntegrationsTab />);
      expect(blockedHtml).toContain('data-testid="settings-email-owner-only-notice"');
      expect(blockedHtml).toContain('Owner-only Email Integration');
    }
  });

  it('redacts xkeysib-* / Bearer tokens and round-trips AES-256-GCM encrypted secrets', () => {
    const rawError = 'Upstream failed with xkeysib-secret1234567890abcdef and Authorization: Bearer jwt.token.sig';
    const clean = redactSecrets(rawError);
    expect(clean).not.toContain('secret1234567890abcdef');
    expect(clean).not.toContain('jwt.token.sig');
    expect(clean).toContain('xkeysib-[REDACTED]');
    expect(clean).toContain('Bearer [REDACTED]');

    expect(maskBrevoApiKey('xkeysib-1234567890abcd')).toBe('xkeysib-••••abcd');

    const enc = encryptSecretFallback('xkeysib-top-secret-key-9999');
    expect(enc.startsWith('gcm1:')).toBe(true);
    expect(decryptSecretFallback(enc)).toBe('xkeysib-top-secret-key-9999');
    expect(decryptSecretFallback(`${enc.slice(0, -2)}ZZ`)).toBeNull();
  });

  it('handles Brevo connect validation, multi-business routing preservation, atomic 300/day cap, queuing, and key revocation', async () => {
    const ownerId = 'owner_demo_1';
    const badFetch = vi.fn(async () => new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 }));
    const wrongKeyRes = await testAndConnectBrevo({
      ownerUserId: ownerId,
      senderName: 'Atrium Gym',
      senderEmail: 'contact@atrium.dz',
      apiKey: '  xkeysib-wrong-key-1234  ',
      fetchImpl: badFetch as unknown as typeof fetch,
    });
    expect(wrongKeyRes.ok).toBe(false);
    expect(wrongKeyRes.errorCode).toBe('wrong_key');

    const okFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v3/account')) {
        return new Response(JSON.stringify({ companyName: 'Atrium Fit' }), { status: 200 });
      }
      if (url.includes('/v3/senders')) {
        return new Response(
          JSON.stringify({ senders: [{ email: 'hello@atriumfit.dz', active: true }] }),
          { status: 200 }
        );
      }
      if (url.includes('/v3/smtp/email')) {
        return new Response(JSON.stringify({ messageId: '<msg-1@brevo>' }), { status: 201 });
      }
      return new Response('{}', { status: 404 });
    });

    const conn1 = await testAndConnectBrevo({
      ownerUserId: ownerId,
      senderName: 'Atrium Fit',
      senderEmail: 'hello@atriumfit.dz',
      apiKey: 'xkeysib-valid-primary-1111',
      businessIds: ['biz_a'],
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(conn1.ok).toBe(true);
    expect(conn1.connection?.keyHint).toBe('xkeysib-••••1111');

    const conn2 = await testAndConnectBrevo({
      ownerUserId: ownerId,
      senderName: 'Atrium Clinic',
      senderEmail: 'hello@atriumfit.dz',
      apiKey: 'xkeysib-valid-secondary-2222',
      businessIds: ['biz_b'],
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(conn2.ok).toBe(true);

    await setBusinessEmailAssignment({
      ownerUserId: ownerId,
      businessId: 'biz_a',
      connectionId: conn1.connection!.id,
    });
    await setBusinessEmailAssignment({
      ownerUserId: ownerId,
      businessId: 'biz_b',
      connectionId: conn2.connection!.id,
    });

    // Global toggle uses default conn1 for biz_b, then disabling preserves biz_b -> conn2
    await updateOwnerEmailMode({
      ownerUserId: ownerId,
      useOneConnectionForAll: true,
      defaultConnectionId: conn1.connection!.id,
    });
    const whileGlobal = await resolveConnectionForBusinessBranch({
      ownerUserId: ownerId,
      businessId: 'biz_b',
    });
    expect(whileGlobal?.connectionId).toBe(conn1.connection!.id);

    await updateOwnerEmailMode({
      ownerUserId: ownerId,
      useOneConnectionForAll: false,
      defaultConnectionId: conn1.connection!.id,
    });
    const afterRestore = await resolveConnectionForBusinessBranch({
      ownerUserId: ownerId,
      businessId: 'biz_b',
    });
    expect(afterRestore?.connectionId).toBe(conn2.connection!.id);

    // Atomic 300/day cap test on conn1
    for (let i = 0; i < BREVO_DAILY_LIMIT; i += 1) {
      const sendRes = await sendTransactionalEmailViaBrevo({
        ownerUserId: ownerId,
        businessName: 'Atrium Fit',
        payload: {
          businessId: 'biz_a',
          toEmail: `member${i}@example.com`,
          subject: 'Welcome',
          bodyText: 'Hello!',
        },
        fetchImpl: okFetch as unknown as typeof fetch,
      });
      expect(sendRes.ok).toBe(true);
    }

    // Send #301 manual -> blocked with daily_limit_reached
    const manualOver = await sendTransactionalEmailViaBrevo({
      ownerUserId: ownerId,
      businessName: 'Atrium Fit',
      payload: {
        businessId: 'biz_a',
        toEmail: 'manual301@example.com',
        subject: 'Manual 301',
        bodyText: 'Blocked',
        isAutomatedReminder: false,
      },
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(manualOver.ok).toBe(false);
    expect(manualOver.errorCode).toBe('daily_limit_reached');

    // Send #301 automated reminder -> safely queued for next day
    const reminderQueued = await sendTransactionalEmailViaBrevo({
      ownerUserId: ownerId,
      businessName: 'Atrium Fit',
      payload: {
        businessId: 'biz_a',
        toEmail: 'auto301@example.com',
        subject: 'Reminder 301',
        bodyText: 'Queued',
        isAutomatedReminder: true,
      },
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(reminderQueued.ok).toBe(true);
    expect(reminderQueued.status).toBe('queued');

    // Queue processor stays honest cleanly
    const qRes = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(qRes.processed).toBe(0); // scheduled for tomorrow

    // Revoked key triggers needs_attention on conn2
    const revokedFetch = vi.fn(async () => new Response('{}', { status: 403 }));
    const revRes = await sendTransactionalEmailViaBrevo({
      ownerUserId: ownerId,
      businessName: 'Atrium Clinic',
      payload: {
        businessId: 'biz_b',
        toEmail: 'patient@example.com',
        subject: 'Visit',
        bodyText: 'Hi',
      },
      fetchImpl: revokedFetch as unknown as typeof fetch,
    });
    expect(revRes.ok).toBe(false);
    expect(revRes.errorCode).toBe('key_revoked');
    const resolvedRevoked = await resolveConnectionForBusinessBranch({
      ownerUserId: ownerId,
      businessId: 'biz_b',
    });
    expect(resolvedRevoked?.status).toBe('needs_attention');
  });

  it('isolates card tokens across businesses, invalidates rotated QR/PNG on regenerate, and blocks double check-in for 60s', async () => {
    const issued = issueOrGetServerCard({
      tenantId: 'tenant_1',
      businessId: 'biz_gym_1',
      clientId: 'cli_1',
      clientName: 'Amira Cherif',
      vertical: 'membership_session',
      templateKey: 's1-roman',
      requestKey: 'card_req_1',
    });

    // Cross-business isolation
    const sameBiz = await resolveCardToken(issued.shortUrl, 'biz_gym_1');
    expect(sameBiz.found).toBe(true);
    expect(sameBiz.valid).toBe(true);

    const otherBiz = await resolveCardToken(issued.shortUrl, 'biz_clinic_99');
    expect(otherBiz.found).toBe(false);
    expect(otherBiz.message).toBe('Card no longer valid');

    // Dynamic QR PNG buffer generation
    const png1 = await generateCardQrPngBuffer({ token: issued.plainToken });
    expect(png1).not.toBeNull();
    expect(png1![0]).toBe(0x89);
    expect(png1![1]).toBe(0x50);
    expect(png1![2]).toBe(0x4e);
    expect(png1![3]).toBe(0x47);

    // 60-second check-in cooldown guard
    const t0 = 1_700_000_000_000;
    const firstCheckin = await recordCardCheckinWithCooldown({
      cardId: issued.card.id,
      businessId: 'biz_gym_1',
      tenantId: 'tenant_1',
      nowMs: t0,
    });
    expect(firstCheckin.allowed).toBe(true);
    expect(firstCheckin.blocked).toBe(false);

    const secondCheckin = await recordCardCheckinWithCooldown({
      cardId: issued.card.id,
      businessId: 'biz_gym_1',
      tenantId: 'tenant_1',
      nowMs: t0 + 15_000,
    });
    expect(secondCheckin.allowed).toBe(false);
    expect(secondCheckin.blocked).toBe(true);
    expect(secondCheckin.waitSeconds).toBe(45);
    expect(secondCheckin.reason).toBe('DOUBLE_SCAN_COOLDOWN_60S');

    const afterCooldown = await recordCardCheckinWithCooldown({
      cardId: issued.card.id,
      businessId: 'biz_gym_1',
      tenantId: 'tenant_1',
      nowMs: t0 + 61_000,
    });
    expect(afterCooldown.allowed).toBe(true);

    // Regenerate invalidates old token & QR PNG immediately
    const rotated = reissueServerCard(issued.card.id, 'staff_1', 'https://app.atrium.dz');
    expect(rotated).not.toBeNull();
    expect(rotated!.plainToken).not.toBe(issued.plainToken);

    const oldResolved = await resolveCardToken(issued.plainToken, 'biz_gym_1');
    expect(oldResolved.found).toBe(false);
    expect(oldResolved.message).toBe('Card no longer valid');
    expect(await generateCardQrPngBuffer({ token: issued.plainToken })).toBeNull();

    const newResolved = await resolveCardToken(rotated!.plainToken, 'biz_gym_1');
    expect(newResolved.found).toBe(true);
    expect(newResolved.valid).toBe(true);
    expect(await generateCardQrPngBuffer({ token: rotated!.plainToken })).not.toBeNull();
  });

  it('renders Bulk Click-to-WhatsApp Checklist, Plan Expiring Soon reminder rule, and Staff Card Check-In Scanner UI', () => {
    const expiringMeta = REMINDER_EVENT_CATALOG.find((m) => m.eventType === 'membership_expiring');
    expect(expiringMeta).toBeTruthy();
    expect(expiringMeta?.labelEn.toLowerCase()).toContain('expiring soon');

    let store!: ReturnType<typeof useAtriumStore>;
    const Probe: React.FC = () => {
      store = useAtriumStore();
      return null;
    };
    renderToStaticMarkup(<Probe />);
    const gymBiz = store.businesses.find((b) => b.category === 'membership_session');
    if (gymBiz) switchBusinessAction(gymBiz.id);

    const remHtml = renderToStaticMarkup(
      <ReminderEngineWorkspace isViewOnly={false} focusSection="reminder_whatsapp_checklist" />
    );
    expect(remHtml).toContain('data-testid="reminder-whatsapp-checklist-panel"');
    expect(remHtml).toContain('Bulk Click-to-WhatsApp Checklist');
    expect(remHtml).toContain('Next client');
    expect(remHtml).not.toContain('Send all WhatsApp');

    const scannerHtml = renderToStaticMarkup(<StaffCardScannerPanel />);
    expect(scannerHtml).toContain('data-testid="staff-card-scanner-panel"');
    expect(scannerHtml).toContain('data-testid="staff-scanner-token-input"');
    expect(scannerHtml).toContain('data-testid="staff-scanner-client-lookup"');

    const kioskHtml = renderToStaticMarkup(<GymFrontDeskKiosk />);
    expect(kioskHtml).toContain('data-testid="staff-card-scanner-panel"');
  });

  it('maintains zero SMS / zero RFID regression across active source files and environment config', () => {
    const serverCode = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');

    for (const forbidden of [
      'WHATSAPP_CLOUD_TOKEN',
      'WHATSAPP_PHONE_NUMBER_ID',
      'RESEND_API_KEY',
      'SMS_GATEWAY_URL',
      'SMS_GATEWAY_API_KEY',
      'connectSerialRfidReader',
      'rfidBadgeCode',
    ]) {
      expect(serverCode).not.toContain(forbidden);
      expect(envExample).not.toContain(forbidden);
    }

    expect(typeof atriumActions.markReminderWhatsAppChecklistSent).toBe('function');
  });

  it('enforces 60s per-client email resend cooldown, retries queued emails up to 3 attempts, and delegates validateAlgerianPhone', async () => {
    // validateAlgerianPhone delegates cleanly to central normalizePhoneNumber
    const dzValid = validateAlgerianPhone('0550 12 34 56');
    expect(dzValid.valid).toBe(true);
    expect(dzValid.operator).toBe('Ooredoo');
    const dzBad = validateAlgerianPhone('123');
    expect(dzBad.valid).toBe(false);
    expect(dzBad.operator).toBe('Unknown');

    // 60s per-client email resend cooldown
    const t0 = 1_700_000_000_000;
    const beforeSend = await checkClientEmailResendCooldown({
      businessId: 'biz_cd_1',
      toEmail: 'amira@example.com',
      partyId: 'party_1',
      nowMs: t0,
    });
    expect(beforeSend.allowed).toBe(true);

    markClientEmailResendCooldown({
      businessId: 'biz_cd_1',
      toEmail: 'amira@example.com',
      partyId: 'party_1',
      nowMs: t0,
    });

    const withinWindow = await checkClientEmailResendCooldown({
      businessId: 'biz_cd_1',
      toEmail: 'amira@example.com',
      partyId: 'party_1',
      nowMs: t0 + 15_000,
    });
    expect(withinWindow.allowed).toBe(false);
    expect(withinWindow.retryAfterSec).toBe(45);

    const diffClient = await checkClientEmailResendCooldown({
      businessId: 'biz_cd_1',
      toEmail: 'karim@example.com',
      partyId: 'party_2',
      nowMs: t0 + 15_000,
    });
    expect(diffClient.allowed).toBe(true);

    const afterWindow = await checkClientEmailResendCooldown({
      businessId: 'biz_cd_1',
      toEmail: 'amira@example.com',
      partyId: 'party_1',
      nowMs: t0 + 61_000,
    });
    expect(afterWindow.allowed).toBe(true);

    // Queue retry up to max_attempts = 3, plus success on retry
    const ownerId = 'owner_queue_test';
    const setupFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v3/account')) {
        return new Response(JSON.stringify({ companyName: 'Atrium Retry' }), { status: 200 });
      }
      if (url.includes('/v3/senders')) {
        return new Response(
          JSON.stringify({ senders: [{ email: 'hello@retry.dz', active: true }] }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 201 });
    });

    const conn = await testAndConnectBrevo({
      ownerUserId: ownerId,
      senderName: 'Atrium Retry',
      senderEmail: 'hello@retry.dz',
      apiKey: 'xkeysib-retry-key-3333',
      businessIds: ['biz_q_1'],
      fetchImpl: setupFetch as unknown as typeof fetch,
    });
    expect(conn.ok).toBe(true);
    await setBusinessEmailAssignment({
      ownerUserId: ownerId,
      businessId: 'biz_q_1',
      connectionId: conn.connection!.id,
    });

    const failQueueId = enqueueLocalEmailForTests({
      ownerUserId: ownerId,
      businessId: 'biz_q_1',
      recipientEmail: 'fail3@example.com',
      subject: 'Retry test fail',
      bodyText: 'Attempt tracking',
    });

    const netErrFetch = vi.fn(async () => new Response('Upstream error', { status: 500 }));
    const pass1 = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: netErrFetch as unknown as typeof fetch,
    });
    expect(pass1.processed).toBe(1);
    expect(pass1.requeued).toBe(1);
    expect(pass1.failed).toBe(0);

    const pass2 = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: netErrFetch as unknown as typeof fetch,
    });
    expect(pass2.processed).toBe(1);
    expect(pass2.requeued).toBe(1);
    expect(pass2.failed).toBe(0);

    const pass3 = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: netErrFetch as unknown as typeof fetch,
    });
    expect(pass3.processed).toBe(1);
    expect(pass3.requeued).toBe(0);
    expect(pass3.failed).toBe(1);

    const failedItem = getLocalEmailQueueForTests().find((q) => q.id === failQueueId);
    expect(failedItem?.status).toBe('failed');
    expect(failedItem?.attempts).toBe(3);

    // Succeeding on retry after 1 transient failure
    const recoverQueueId = enqueueLocalEmailForTests({
      ownerUserId: ownerId,
      businessId: 'biz_q_1',
      recipientEmail: 'recover@example.com',
      subject: 'Retry test recover',
      bodyText: 'Should succeed on second attempt',
    });
    const recPass1 = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: netErrFetch as unknown as typeof fetch,
    });
    expect(recPass1.requeued).toBe(1);

    const okSendFetch = vi.fn(
      async () => new Response(JSON.stringify({ messageId: '<ok-retry@brevo>' }), { status: 201 })
    );
    const recPass2 = await processQueuedEmails({
      ownerUserId: ownerId,
      fetchImpl: okSendFetch as unknown as typeof fetch,
    });
    expect(recPass2.sent).toBe(1);
    const recoveredItem = getLocalEmailQueueForTests().find((q) => q.id === recoverQueueId);
    expect(recoveredItem?.status).toBe('sent');
    expect(recoveredItem?.attempts).toBe(2);
  });
});

