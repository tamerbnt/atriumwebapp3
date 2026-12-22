import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AtriumLaunchLoader } from '../../components/auth/AtriumLaunchLoader';
import { PowerOnboardingScreen } from '../../components/auth/PowerOnboardingScreen';
import { LoginScreen } from '../../components/auth/LoginScreen';
import { clearVolatileCachePreservingQueue } from '../../components/common/ErrorBoundary';
import {
  ALL_16_ONBOARDING_CATEGORIES,
  scoreOnboardingVerticalRecommendation,
} from '../../components/auth/onboardingConfig';
import { BRAND_COLORS } from '../components/Logo/atriumBrandData';
import {
  getCategoryScreenPreloaders,
  preloadCategoryScreensStaggered,
} from '../../components/screens/lazyScreens';
import {
  getCachedCategoryGuidePack,
  loadCategoryGuidePack,
} from '../../guide/categories';
import {
  atriumActions,
  getGlobalState,
  logoutAction,
} from '../../services/store';

describe('Onboarding Upgrades: 16-Vertical Inference, Step 8 Gate, Step 10 Parity, Step 11 Loader & Staggered Preload', () => {
  it('scores diverse discovery inputs across all 16 verticals without falling back solely to legacy buckets', () => {
    expect(ALL_16_ONBOARDING_CATEGORIES).toHaveLength(16);

    const noSignal = scoreOnboardingVerticalRecommendation({});
    expect(noSignal.hasSignal).toBe(false);
    expect(noSignal.confidencePercent).toBe(0);

    const contractorSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'chantier btp maitre ouvrage',
      dailyWorkflow: 'project_deliverables',
      primaryFrustration: 'commercial_invoicing',
      teamScale: 'large',
      settlementStyle: 'b2b_tva',
    });
    expect(contractorSignals.hasSignal).toBe(true);
    expect(contractorSignals.recommendedCategory).toBe('construction_contractor');

    const agricultureSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'ferme agricole récolte oliveraie',
      teamScale: 'large',
      selectedGoalId: 'goal_secure_cashflow',
    });
    expect(agricultureSignals.recommendedCategory).toBe('agriculture_farming');

    const legalSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'cabinet avocat notaire',
      dailyWorkflow: 'appointment_schedule',
      primaryFrustration: 'billing_creep',
      teamScale: 'solo',
      settlementStyle: 'b2b_tva',
    });
    expect(legalSignals.recommendedCategory).toBe('legal_accounting');

    const logisticsSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'livraison colis transport express',
      dailyWorkflow: 'wholesale_dispatch',
      primaryFrustration: 'postal_payments',
      settlementStyle: 'ccp_postal',
    });
    expect(logisticsSignals.recommendedCategory).toBe('logistics_delivery');

    const realEstateSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'agence immobilière promoteur mandat',
      dailyWorkflow: 'appointment_schedule',
      settlementStyle: 'recurring_retainer',
    });
    expect(realEstateSignals.recommendedCategory).toBe('real_estate');

    const garageSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'atelier mécanique auto vidange',
      dailyWorkflow: 'walkin_pos',
      primaryFrustration: 'inventory',
    });
    expect(garageSignals.recommendedCategory).toBe('auto_garage');

    const educationSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'ecole formation langues',
      dailyWorkflow: 'membership_turnstile',
      teamScale: 'mid',
      selectedGoalId: 'goal_secure_cashflow',
    });
    expect(educationSignals.recommendedCategory).toBe('education_cohort');

    const freelanceSignals = scoreOnboardingVerticalRecommendation({
      catalogSearchQuery: 'auto entrepreneur freelance design',
      dailyWorkflow: 'project_deliverables',
      primaryFrustration: 'billing_creep',
      teamScale: 'solo',
    });
    expect(freelanceSignals.recommendedCategory).toBe('freelance_solo');

    const clinicSignals = scoreOnboardingVerticalRecommendation({
      dailyWorkflow: 'patient_queue',
      primaryFrustration: 'paper_records',
    });
    expect(clinicSignals.recommendedCategory).toBe('medical_clinic');

    const explicitTradeSignals = scoreOnboardingVerticalRecommendation({
      selectedTradeCategory: 'manufacturing_production',
      dailyWorkflow: 'walkin_pos',
    });
    expect(explicitTradeSignals.recommendedCategory).toBe('manufacturing_production');
    expect(explicitTradeSignals.confidencePercent).toBeGreaterThanOrEqual(75);
  });

  it('renders AtriumLaunchLoader in EN, FR, and AR with all 4 petal sweep layers and diamond core', () => {
    const closedHtml = renderToStaticMarkup(
      <AtriumLaunchLoader isOpen={false} language="en" workspaceName="Atlas Studio" />
    );
    expect(closedHtml).toBe('');

    const enHtml = renderToStaticMarkup(
      <AtriumLaunchLoader
        isOpen
        language="en"
        workspaceName="Atlas Studio"
        categoryTitle="Agencies"
      />
    );
    expect(enHtml).toContain('data-testid="atrium-launch-loader"');
    expect(enHtml).toContain("We&#x27;re preparing your space...");
    expect(enHtml).toContain('atr-loader-petal-0');
    expect(enHtml).toContain('atr-loader-petal-1');
    expect(enHtml).toContain('atr-loader-petal-2');
    expect(enHtml).toContain('atr-loader-petal-3');
    expect(enHtml).toContain('atr-loader-diamond');
    expect(enHtml).toContain(BRAND_COLORS.orange);
    expect(enHtml).toContain('Calibrating modules for Atlas Studio');

    const frHtml = renderToStaticMarkup(
      <AtriumLaunchLoader isOpen language="fr" workspaceName="Clinique El Amal" />
    );
    expect(frHtml).toContain('Nous préparons votre espace...');
    expect(frHtml).toContain('Calibration des modules de « Clinique El Amal »');

    const arHtml = renderToStaticMarkup(
      <AtriumLaunchLoader isOpen language="ar" workspaceName="عيادة الأمل" />
    );
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).toContain('جارٍ تحضير مساحتك...');
    expect(arHtml).toContain('تجهيز وحدات وأدوار «عيادة الأمل»');
  });

  it('enforces Step 8 zero pre-selection + CategoryDetailsModal confirmation, Step 10 parity, and Step 11 loader wiring', () => {
    const onboardingSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/auth/PowerOnboardingScreen.tsx'),
      'utf8'
    );
    const cssSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/auth/onboardingBackdrop.css'),
      'utf8'
    );

    // Step 8 zero pre-selection & Suggested badge
    expect(onboardingSrc).toContain('const isSelected = manualCategoryOverride === cat;');
    expect(onboardingSrc).toContain('setActiveDetailsCategory(manualCategoryOverride);');
    expect(onboardingSrc).toContain("'Suggested'");
    expect(onboardingSrc).toContain(
      'isSelectedCategory={Boolean(manualCategoryOverride && activeDetailsCategory === manualCategoryOverride)}'
    );

    // Step 10 dark-theme paywall parity contracts
    expect(onboardingSrc).toContain('buildPaywallComparisonMatrix');
    expect(onboardingSrc).toContain('buildPaywallFaqs');
    expect(onboardingSrc).toContain('getLicensingSupportContact');
    expect(onboardingSrc).toContain('data-testid="onb-forfait-matrix"');
    expect(onboardingSrc).toContain('data-testid="onb-forfait-faq"');
    expect(onboardingSrc).toContain('data-testid="onb-free-trial-cta"');
    expect(onboardingSrc).not.toContain('data-testid="onb-free-web-cta"');
    expect(onboardingSrc).toContain('data-testid={`onb-forfait-quotas-${tierKey}`}');
    expect(onboardingSrc).toContain('data-testid={`onb-ask-key-${tierKey}`}');

    // Step 11 & Loader pre-warming contracts
    expect(onboardingSrc).toContain('<AtriumLaunchLoader');
    expect(onboardingSrc).toContain('preloadCategoryScreensStaggered');
    expect(onboardingSrc).toContain('setAtriumPersistDeferred(true)');

    // Compositor-only 2026 motion CSS guarantees (no heavy CPU SVG filters)
    expect(cssSrc).toContain('@keyframes obCascadeReveal');
    expect(cssSrc).toContain('@keyframes atrPetalSpecularSweep');
    expect(cssSrc).toContain('@keyframes atrPetalEmberWash');
    expect(cssSrc).toContain('prefers-reduced-motion: reduce');
    expect(cssSrc).toContain('html[data-atr-motion="off"]');
    expect(cssSrc).not.toContain('feGaussianBlur');
    expect(cssSrc).not.toContain('feSpecularLighting');

    const initialHtml = renderToStaticMarkup(
      <PowerOnboardingScreen onComplete={() => {}} onSkipToDashboard={() => {}} />
    );
    expect(initialHtml).toContain('id="onb-step-0-continue"');
    expect(initialHtml).toContain('onb-cascade-item');
  });

  it('staggers category screen preloads and hydrates cached guide packs synchronously', async () => {
    const clinicLoaders = getCategoryScreenPreloaders('medical_clinic');
    expect(clinicLoaders.length).toBeGreaterThanOrEqual(4);

    await expect(
      preloadCategoryScreensStaggered('medical_clinic', { batchSize: 2, delayMs: 0 })
    ).resolves.toBeUndefined();

    const loadedPack = await loadCategoryGuidePack('medical_clinic');
    expect(loadedPack.category).toBe('medical_clinic');
    expect(getCachedCategoryGuidePack('medical_clinic')).toBe(loadedPack);
  });

  it('unifies LoginScreen and returning_play onboarding with split showcase imagery, Play button entry, and active cache reset', () => {
    const loginHtml = renderToStaticMarkup(<LoginScreen onStartOnboarding={() => {}} />);
    expect(loginHtml).toContain('chaos_archives.webp');
    expect(loginHtml).toContain('Sign In to Atrium');
    expect(loginHtml).toContain('Forgot password?');

    expect(getGlobalState().isAuthenticated).toBe(false);
    const unauthReturningHtml = renderToStaticMarkup(
      <PowerOnboardingScreen
        authLandingMode="returning_play"
        onComplete={() => {}}
        onSkipToDashboard={() => {}}
      />
    );
    expect(unauthReturningHtml).not.toContain('onb-returning-play-enter');
    expect(unauthReturningHtml).toContain('id="onb-step-0-continue"');

    atriumActions.completeOnboarding({
      fullName: 'Test Owner',
      email: 'owner@example.com',
      password: 'password123',
      phone: '0550000000',
      businessName: 'Test Workspace',
      category: 'membership_session',
      branchName: 'Main Branch',
      branchAddress: 'Algiers',
    });
    const returningPlayHtml = renderToStaticMarkup(
      <PowerOnboardingScreen
        authLandingMode="returning_play"
        onComplete={() => {}}
        onSkipToDashboard={() => {}}
      />
    );
    expect(returningPlayHtml).toContain('chaos_archives.webp');
    expect(returningPlayHtml).toContain('onb-returning-play-enter');
    expect(returningPlayHtml).not.toContain('id="onb-step-0-continue"');
    logoutAction();
    expect(getGlobalState().isAuthenticated).toBe(false);

    const removedKeys: string[] = [];
    clearVolatileCachePreservingQueue({
      removeItem: (key: string) => {
        removedKeys.push(key);
      },
    });
    expect(removedKeys).toContain('atrium_erp_desktop_v2');
    expect(removedKeys).not.toContain('atrium_offline_mutation_queue_v1');
    expect(removedKeys).not.toContain('atrium_offline_quarantine_v1');
  });
});
