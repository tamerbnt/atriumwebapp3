import React from 'react';
import { ThermalGradientCanvas } from './ThermalGradientCanvas';
import { FlutedPrismCanvas } from './FlutedPrismCanvas';
import { FlutedWaveGlassCanvas } from './FlutedWaveGlassCanvas';
import { FlutedRefGlassCanvas } from './FlutedRefGlassCanvas';
import { FlutedWaveVariantsCanvas } from './FlutedWaveVariantsCanvas';
import { FlutedSilk3Canvas } from './FlutedSilk3Canvas';
import {
  useAuthBackdropPreferences,
  type AuthBackdropConcept,
  type AuthBackdropTone,
} from './authBackdropConcepts';
import './onboardingBackdrop.css';

/**
 * OnboardingBackdropProps
 * Configuration parameters for the unified light Atrium OnboardingBackdrop component.
 */
export interface OnboardingBackdropProps {
  children: React.ReactNode;
  variant?: 'dark' | 'light';
  concept?: AuthBackdropConcept;
  tone?: AuthBackdropTone;
  stageMode?: 'auth' | 'flow';
  ribPitch?: number; // 12px to 20px (default: 14)
  ribOpacity?: number; // optional opacity override
  blur?: number; // 2px to 4px (default: 3)
  className?: string;
  dir?: 'ltr' | 'rtl';
  isLaunching?: boolean;
  customTokens?: {
    base?: string;
    ember?: string;
    terracotta?: string;
    orange?: string;
    hot?: string;
    peach?: string;
  };
}

/**
 * OnboardingBackdrop
 *
 * Unified, explicitly light-theme background stage spanning Login, Create Password,
 * Accept Invite, and Onboarding. Supports 4 live-switchable architectural concepts:
 * - daylight: Architectural alabaster canvas with soft directional skylight
 * - silk: OKLab daylight silk WebGL shader with curl-noise flow
 * - grid: Swiss drafting hairline grid with radial aperture mask
 * - fluted: Vertical skylight fluted glass diffusing soft perimeter light
 */
export const OnboardingBackdrop: React.FC<OnboardingBackdropProps> = ({
  children,
  variant = 'light',
  concept: conceptProp,
  tone: toneProp,
  stageMode = 'auth',
  ribPitch = 16,
  ribOpacity,
  blur = 3,
  className = '',
  dir,
  isLaunching = false,
  customTokens,
}) => {
  const prefs = useAuthBackdropPreferences();
  const concept: AuthBackdropConcept = conceptProp ?? prefs.concept;
  const tone: AuthBackdropTone = toneProp ?? prefs.tone;

  const isLight = variant !== 'dark';
  const safeRib = Math.min(Math.max(ribPitch, 12), 20);
  const safeBlur = Math.min(Math.max(blur, 2), 4);
  const defaultBase = isLight
    ? concept === 'fluted_wave' ||
      concept === 'fluted_ref' ||
      concept === 'fluted_optical' ||
      concept === 'fluted_silk' ||
      concept === 'fluted_pro' ||
      concept === 'fluted_silk3'
      ? '#F5F3F2'
      : tone === 'cool'
      ? '#F5F7FA'
      : '#F6F4F1'
    : '#050203';

  const styleOverrides: React.CSSProperties = {
    '--ob-base': customTokens?.base ?? defaultBase,
    '--ob-rib': `${safeRib}px`,
    '--ob-blur': `${safeBlur}px`,
    ...(ribOpacity !== undefined ? { '--ob-rib-opacity': String(ribOpacity) } : {}),
    ...(customTokens?.ember ? { '--ob-ember': customTokens.ember } : {}),
    ...(customTokens?.terracotta ? { '--ob-terracotta': customTokens.terracotta } : {}),
    ...(customTokens?.orange ? { '--ob-orange': customTokens.orange } : {}),
    ...(customTokens?.hot ? { '--ob-hot': customTokens.hot } : {}),
    ...(customTokens?.peach ? { '--ob-peach': customTokens.peach } : {}),
  } as React.CSSProperties;

  return (
    <div
      className={`onboarding-backdrop onboarding-backdrop--${isLight ? 'light' : 'dark'} ${className}`}
      data-pal="default"
      data-theme={isLight ? 'light' : 'dark'}
      data-atrium-theme={isLight ? 'light' : 'dark'}
      data-mode={isLight ? 'light' : 'dark'}
      data-ob-concept={concept}
      data-ob-tone={tone}
      data-stage={stageMode}
      data-launching={isLaunching ? 'true' : undefined}
      style={styleOverrides}
      dir={dir}
    >
      <div className="onboarding-layer-base" aria-hidden="true" />

      {isLight ? (
        <>
          {concept === 'daylight' && (
            <div className="onboarding-layer-concept onboarding-layer-daylight" aria-hidden="true" />
          )}
          {concept === 'silk' && (
            <ThermalGradientCanvas
              stageMode={stageMode}
              dir={dir}
              themeMode="light"
              tone={tone}
            />
          )}
          {concept === 'grid' && (
            <div className="onboarding-layer-concept onboarding-layer-grid" aria-hidden="true">
              <div className="onboarding-layer-grid-wash" />
              <div className="onboarding-layer-grid-lines" />
              <div className="onboarding-layer-grid-ticks" />
            </div>
          )}
          {concept === 'fluted' && (
            <div className="onboarding-layer-concept onboarding-layer-fluted" aria-hidden="true">
              <div className="onboarding-layer-fluted-wash" />
              <div className="onboarding-layer-fluted-ribs" />
            </div>
          )}
          {concept === 'fluted_prism' && (
            <FlutedPrismCanvas
              stageMode={stageMode}
              dir={dir}
              tone={tone}
              ribPitch={safeRib}
            />
          )}
          {concept === 'fluted_wave' && (
            <FlutedWaveGlassCanvas
              stageMode={stageMode}
              dir={dir}
            />
          )}
          {concept === 'fluted_ref' && (
            <FlutedRefGlassCanvas
              stageMode={stageMode}
              dir={dir}
            />
          )}
          {concept === 'fluted_optical' && (
            <FlutedWaveVariantsCanvas
              variant="optical"
              stageMode={stageMode}
              dir={dir}
            />
          )}
          {concept === 'fluted_silk' && (
            <FlutedWaveVariantsCanvas
              variant="silk"
              stageMode={stageMode}
              dir={dir}
            />
          )}
          {concept === 'fluted_pro' && (
            <FlutedWaveVariantsCanvas
              variant="pro"
              stageMode={stageMode}
              dir={dir}
            />
          )}
          {concept === 'fluted_silk3' && (
            <FlutedSilk3Canvas
              stageMode={stageMode}
              dir={dir}
            />
          )}
        </>
      ) : (
        <ThermalGradientCanvas stageMode={stageMode} dir={dir} themeMode="dark" />
      )}

      <div className="onboarding-layer-veil pointer-events-none" aria-hidden="true" />
      <div className="onboarding-backdrop-content">{children}</div>
    </div>
  );
};
