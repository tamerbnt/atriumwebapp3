import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SettingsPlanTab } from '../../components/screens/settings/SettingsPlanTab';
import { SETTINGS_SEARCH_ENTRIES } from '../../components/screens/settings/settingsSearchIndex';
import { isSettingsTabVisibleForContext } from '../../utils/settingsPolicyResolver';
import type { AccountSubscription, Branch, Business, BusinessCategory, Device } from '../../types/index';

const ALL_CATEGORIES: BusinessCategory[] = [
  'pos_inventory',
  'membership_session',
  'appointment_service',
  'rental_booking',
  'education_cohort',
  'trading_commercial',
  'auto_garage',
  'freelance_solo',
];

function makeSubscription(overrides: Partial<AccountSubscription> = {}): AccountSubscription {
  const futureEnd = new Date(Date.now() + 18 * 86_400_000).toISOString();
  return {
    id: 'sub_test',
    accountId: 'acc_test',
    planId: 'plan_growth',
    status: 'active',
    rawStatus: 'active',
    isLifetime: false,
    billingCycle: 'monthly',
    currentPeriodEnd: futureEnd,
    writeAllowed: true,
    activatedByVoucher: 'ATR-GROWTH-2026',
    usage: {
      websites: 1,
      storage_gb: 3,
    },
    effectiveLimits: {
      businesses: 2,
      branches: 5,
      staff: 10,
      devices: 6,
      websites: 2,
      storage_gb: 10,
    },
    effectiveFeatures: {
      branch_website: true,
      custom_website: false,
      cross_branch_reports: true,
      shared_members: true,
    },
    plan: {
      id: 'plan_growth',
      name: 'Growth',
      tierRank: 2,
      maxBusinesses: 2,
      maxBranches: 5,
      maxDevices: 6,
      maxStaff: 10,
      maxWebsites: 2,
      crossBranchReports: true,
      sharedMembers: true,
      branchWebsiteIncluded: true,
      customWebsiteIncluded: false,
      isFreeTier: false,
      trialDays: 14,
      gracePeriodDays: 7,
      lifetimeAllowed: true,
      priceLabel: '4 900 DZD / month',
    },
    ...overrides,
  };
}

const SAMPLE_BUSINESSES = [
  { id: 'biz_1', name: 'Main Co', isActive: true },
] as unknown as Business[];

const SAMPLE_BRANCHES = [
  { id: 'br_1', name: 'Algiers Center', isActive: true },
  { id: 'br_2', name: 'Oran West', isActive: true },
  { id: 'br_3', name: 'Archived', isActive: false },
] as unknown as Branch[];

const SAMPLE_DEVICES = [
  { id: 'dev_1', name: 'POS-1', isActive: true },
  { id: 'dev_2', name: 'POS-2', isActive: true },
] as unknown as Device[];

describe('Settings Plan tab and Platform & API tab removal', () => {
  it('renders current plan, time remaining, branches used, and plan limitations in EN, FR, and AR', () => {
    const sub = makeSubscription();

    const htmlEn = renderToStaticMarkup(
      <SettingsPlanTab
        subscription={sub}
        businesses={SAMPLE_BUSINESSES}
        branches={SAMPLE_BRANCHES}
        devices={SAMPLE_DEVICES}
        activeStaffCount={4}
        language="en"
        isOwner
        onOpenVoucherModal={vi.fn()}
        onOpenUpgradeModal={vi.fn()}
      />
    );
    expect(htmlEn).toContain('data-settings-plan-tab="true"');
    expect(htmlEn).toContain('data-settings-plan-hero="true"');
    expect(htmlEn).toContain('data-settings-plan-time-remaining="true"');
    expect(htmlEn).toContain('data-settings-plan-quotas="true"');
    expect(htmlEn).toContain('data-settings-plan-limitations="true"');
    expect(htmlEn).toContain('Growth');
    expect(htmlEn).toContain('ATR-GROWTH-2026');
    expect(htmlEn).toContain('remaining');
    expect(htmlEn).toContain('Branches Used');
    expect(htmlEn).toContain('2 / 5');
    expect(htmlEn).toContain('3 remaining');
    expect(htmlEn).toContain('Businesses Used');
    expect(htmlEn).toContain('Users / Staff');
    expect(htmlEn).toContain('Terminals / Devices');
    expect(htmlEn).toContain('Websites');
    expect(htmlEn).toContain('data-plan-quota="storage_gb"');
    expect(htmlEn).toContain('Branch Website Included');
    expect(htmlEn).toContain('Custom Website');
    expect(htmlEn).toContain('Cross-Branch Reports');
    expect(htmlEn).toContain('Shared Clients Across Branches');
    expect(htmlEn).toContain('Write Access');
    expect(htmlEn).toContain('Lifetime Option');

    const htmlFr = renderToStaticMarkup(
      <SettingsPlanTab
        subscription={sub}
        businesses={SAMPLE_BUSINESSES}
        branches={SAMPLE_BRANCHES}
        devices={SAMPLE_DEVICES}
        activeStaffCount={4}
        language="fr"
        isOwner
        onOpenVoucherModal={vi.fn()}
        onOpenUpgradeModal={vi.fn()}
      />
    );
    expect(htmlFr).toContain('Forfait actuel');
    expect(htmlFr).toContain('Temps restant');
    expect(htmlFr).toContain('Succursales utilisées');
    expect(htmlFr).toContain('Utilisation &amp; Limites du forfait');

    const htmlAr = renderToStaticMarkup(
      <SettingsPlanTab
        subscription={sub}
        businesses={SAMPLE_BUSINESSES}
        branches={SAMPLE_BRANCHES}
        devices={SAMPLE_DEVICES}
        activeStaffCount={4}
        language="ar"
        isOwner
        onOpenVoucherModal={vi.fn()}
        onOpenUpgradeModal={vi.fn()}
      />
    );
    expect(htmlAr).toContain('الباقة الحالية');
    expect(htmlAr).toContain('الوقت المتبقي');
    expect(htmlAr).toContain('الفروع المستخدمة');
    expect(htmlAr).toContain('الاستخدام وحدود الباقة');
  });

  it('handles lifetime, free tier, and read-only states cleanly', () => {
    const lifetimeHtml = renderToStaticMarkup(
      <SettingsPlanTab
        subscription={makeSubscription({ isLifetime: true, billingCycle: 'lifetime', currentPeriodEnd: undefined })}
        businesses={SAMPLE_BUSINESSES}
        branches={SAMPLE_BRANCHES}
        devices={SAMPLE_DEVICES}
        activeStaffCount={2}
        language="en"
        isOwner
        onOpenVoucherModal={vi.fn()}
        onOpenUpgradeModal={vi.fn()}
      />
    );
    expect(lifetimeHtml).toContain('Never expires');
    expect(lifetimeHtml).toContain('LIFETIME');

    const baseFree = makeSubscription();
    const freeHtml = renderToStaticMarkup(
      <SettingsPlanTab
        subscription={makeSubscription({
          writeAllowed: false,
          currentPeriodEnd: undefined,
          plan: { ...baseFree.plan, name: 'Free Web', tierRank: 0, isFreeTier: true },
        })}
        businesses={SAMPLE_BUSINESSES}
        branches={SAMPLE_BRANCHES}
        devices={SAMPLE_DEVICES}
        activeStaffCount={1}
        language="en"
        isOwner
        onOpenVoucherModal={vi.fn()}
        onOpenUpgradeModal={vi.fn()}
      />
    );
    expect(freeHtml).toContain('No expiration');
    expect(freeHtml).toContain('role="alert"');
    expect(freeHtml).toContain('read-only mode');
  });

  it('hides platform_governance across every business category and keeps license (Plan) visible', () => {
    for (const category of ALL_CATEGORIES) {
      expect(
        isSettingsTabVisibleForContext({
          tab: 'platform_governance',
          category,
          phase2_5On: true,
          isOwner: true,
        })
      ).toBe(false);

      expect(
        isSettingsTabVisibleForContext({
          tab: 'license',
          category,
          phase2_5On: true,
          isOwner: true,
        })
      ).toBe(true);
    }

    expect(
      isSettingsTabVisibleForContext({
        tab: 'license',
        category: 'pos_inventory',
        preferencesOnly: true,
        isOwner: false,
      })
    ).toBe(false);
  });

  it('removes Platform & API entries from settings search index and SettingsScreen source', () => {
    expect(
      SETTINGS_SEARCH_ENTRIES.some(
        (entry) => (entry.tab as string) === 'platform_governance' || entry.id === 'plat_governance'
      )
    ).toBe(false);

    const planEntry = SETTINGS_SEARCH_ENTRIES.find((entry) => entry.id === 'lic_status');
    expect(planEntry).toBeDefined();
    expect(planEntry?.tab).toBe('license');
    expect(planEntry?.tabLabelEn).toBe('Plan');
    expect(planEntry?.tabLabelFr).toBe('Forfait');
    expect(planEntry?.tabLabelAr).toBe('الباقة');

    const settingsScreenSrc = readFileSync(
      resolve(process.cwd(), 'src/components/screens/SettingsScreen.tsx'),
      'utf8'
    );
    expect(settingsScreenSrc).not.toContain('platform_governance');
    expect(settingsScreenSrc).not.toContain('PlatformGovernanceWorkspace');
    expect(settingsScreenSrc).not.toContain('phase2_plat_tab');
    expect(settingsScreenSrc).toContain('<SettingsPlanTab');
  });
});
