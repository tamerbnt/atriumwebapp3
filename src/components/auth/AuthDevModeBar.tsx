import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AUTH_BACKDROP_CONCEPTS,
  SHOWCASE_FRAME_CONCEPTS,
  useAuthBackdropPreferences,
  type AuthBackdropConcept,
  type AuthBackdropTone,
  type ShowcaseFrameConcept,
} from './authBackdropConcepts';
import { AtriumLaunchLoader } from './AtriumLaunchLoader';
import { StairsTransitionCurtain, STAIRS_TOTAL_DURATION_MS } from './StairsTransitionCurtain';

export interface AuthDevModeBarProps {
  mode: 'login' | 'onboarding' | 'auth-other';
  isAr?: boolean;
  currentStep?: number;
  maxStep?: number;
  onEnterOnboarding?: () => void;
  onBackToLogin?: () => void;
  onJumpToStep?: (step: number) => void;
}

const STEP_SHORT_LABELS: ReadonlyArray<{ step: number; label: string }> = [
  { step: 0, label: '0 · Auth' },
  { step: 1, label: '1 · Pain' },
  { step: 2, label: '2 · Goals' },
  { step: 3, label: '3 · Flow' },
  { step: 4, label: '4 · Team' },
  { step: 5, label: '5 · Pay' },
  { step: 6, label: '6 · Trade' },
  { step: 7, label: '7 · Source' },
  { step: 8, label: '8 · Sector' },
  { step: 9, label: '9 · Info' },
  { step: 10, label: '10 · Plan' },
  { step: 11, label: '11 · Look' },
];

export const AuthDevModeBar: React.FC<AuthDevModeBarProps> = ({
  mode,
  isAr = false,
  currentStep = 0,
  onEnterOnboarding,
  onBackToLogin,
  onJumpToStep,
}) => {
  const { concept, tone, showcaseFrame, setConcept, setTone, setShowcaseFrame } =
    useAuthBackdropPreferences();
  const [expanded, setExpanded] = useState(true);
  const [previewLoader, setPreviewLoader] = useState(false);
  const [previewCurtain, setPreviewCurtain] = useState(false);

  useEffect(() => {
    if (!previewLoader) return;
    const t = window.setTimeout(() => setPreviewLoader(false), 2600);
    return () => window.clearTimeout(t);
  }, [previewLoader]);

  useEffect(() => {
    if (!previewCurtain) return;
    const t = window.setTimeout(() => setPreviewCurtain(false), STAIRS_TOTAL_DURATION_MS + 60);
    return () => window.clearTimeout(t);
  }, [previewCurtain]);

  const activeMeta =
    AUTH_BACKDROP_CONCEPTS.find((c) => c.id === concept) || AUTH_BACKDROP_CONCEPTS[0];
  const activeFrameMeta =
    SHOWCASE_FRAME_CONCEPTS.find((f) => f.id === showcaseFrame) || SHOWCASE_FRAME_CONCEPTS[0];

  return (
    <>
      <div
        dir="ltr"
        data-testid="auth-dev-mode-bar"
        className="fixed bottom-3 end-3 z-[9980] flex flex-col items-end gap-2 max-w-[calc(100vw-24px)]"
      >
        {expanded && (
          <div className="w-[min(548px,calc(100vw-24px))] rounded-[16px] bg-white/95 backdrop-blur-md border border-[#17130F]/12 shadow-[0_14px_40px_rgba(23,19,15,0.14)] p-3 flex flex-col gap-2.5 text-[#17130F]">
            {/* Top Row: Concept Label & Collapse */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <SlidersHorizontal size={13} strokeWidth={2.2} className="text-[#C9461F] shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-bold tracking-tight uppercase text-[#17130F] whitespace-nowrap">
                  Dev Preview
                </span>
                <span className="text-[#17130F]/25" aria-hidden="true">·</span>
                <span className="text-[11px] text-[#5A5047] truncate">
                  {activeMeta.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse dev preview panel"
                className="w-6 h-6 rounded-[7px] hover:bg-[#17130F]/6 flex items-center justify-center text-[#5A5047] hover:text-[#17130F] cursor-pointer shrink-0 transition-colors"
              >
                <ChevronDown size={14} strokeWidth={2.2} />
              </button>
            </div>

            {/* 11 Unified Light Concepts Switcher */}
            <div className="flex flex-col gap-1">
              <div className="grid grid-cols-6 gap-1 p-1 rounded-[10px] bg-[#F1EEEA]">
                {AUTH_BACKDROP_CONCEPTS.map((item) => {
                  const active = concept === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`dev-bg-${item.id}`}
                      onClick={() => setConcept(item.id as AuthBackdropConcept)}
                      className={`h-[28px] px-1.5 rounded-[7px] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'bg-white text-[#17130F] shadow-[0_1px_3px_rgba(23,19,15,0.12)]'
                          : 'text-[#5A5047] hover:text-[#17130F]'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6E655C] leading-snug px-0.5">
                {activeMeta.description}
              </p>
            </div>

            {/* 6 Live Image Frame (Cadre) Concepts Switcher */}
            <div className="flex flex-col gap-1 pt-1.5 border-t border-[#17130F]/8">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6E655C]">
                  Image Cadre
                </span>
                <span className="text-[10px] font-medium text-[#5A5047] truncate">
                  {activeFrameMeta.label}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1 p-1 rounded-[10px] bg-[#F1EEEA]">
                {SHOWCASE_FRAME_CONCEPTS.map((frame) => {
                  const active = showcaseFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      data-testid={`dev-frame-${frame.id}`}
                      onClick={() => setShowcaseFrame(frame.id as ShowcaseFrameConcept)}
                      className={`h-[26px] px-1.5 rounded-[7px] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'bg-white text-[#C9461F] shadow-[0_1px_3px_rgba(23,19,15,0.12)]'
                          : 'text-[#5A5047] hover:text-[#17130F]'
                      }`}
                    >
                      {frame.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6E655C] leading-snug px-0.5">
                {activeFrameMeta.description}
              </p>
            </div>

            {/* Tone + Overlay Transition Previews */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 border-t border-[#17130F]/8">
              <div className="inline-flex items-center p-0.5 rounded-[8px] bg-[#F1EEEA] gap-0.5">
                {(['warm', 'cool'] as const).map((t) => {
                  const active = tone === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-testid={`dev-tone-${t}`}
                      onClick={() => setTone(t as AuthBackdropTone)}
                      className={`h-[24px] px-2.5 rounded-[6px] text-[11px] font-medium capitalize transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#17130F] shadow-[0_1px_2px_rgba(23,19,15,0.1)]'
                          : 'text-[#5A5047] hover:text-[#17130F]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewLoader(true)}
                  className="h-[26px] px-2.5 rounded-[7px] bg-[#17130F]/5 hover:bg-[#17130F]/10 text-[#17130F] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Loader2 size={11} strokeWidth={2.2} aria-hidden="true" />
                  <span>Loader</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCurtain(true)}
                  className="h-[26px] px-2.5 rounded-[7px] bg-[#17130F]/5 hover:bg-[#17130F]/10 text-[#17130F] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Layers size={11} strokeWidth={2.2} aria-hidden="true" />
                  <span>Curtain</span>
                </button>
              </div>
            </div>

            {/* Onboarding Step Jumper (when inside PowerOnboardingScreen) */}
            {mode === 'onboarding' && onJumpToStep && (
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-[#17130F]/8">
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6E655C]">
                  Jump to step
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {STEP_SHORT_LABELS.map((item) => {
                    const active = currentStep === item.step;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        onClick={() => onJumpToStep(item.step)}
                        className={`h-[24px] px-1.5 rounded-[6px] text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'bg-[#C9461F] text-white'
                            : 'bg-[#F1EEEA] text-[#5A5047] hover:bg-[#E7E2DC] hover:text-[#17130F]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Login Bypass / Navigation Buttons */}
            <div className="flex items-center gap-1.5 pt-1.5 border-t border-[#17130F]/8">
              {mode === 'login' && onEnterOnboarding && (
                <button
                  type="button"
                  data-testid="dev-bypass-to-onboarding"
                  onClick={onEnterOnboarding}
                  className="flex-1 h-[32px] px-3 rounded-[9px] bg-[#17130F] hover:bg-[#2C2520] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Pass Login · Open Onboarding</span>
                  <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
                </button>
              )}

              {mode === 'onboarding' && onBackToLogin && (
                <button
                  type="button"
                  data-testid="dev-back-to-login"
                  onClick={onBackToLogin}
                  className="flex-1 h-[32px] px-3 rounded-[9px] bg-[#F1EEEA] hover:bg-[#E7E2DC] text-[#17130F] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Back to Login</span>
                </button>
              )}

              {mode === 'onboarding' && onJumpToStep && currentStep === 0 && (
                <button
                  type="button"
                  onClick={() => onJumpToStep(1)}
                  className="flex-1 h-[32px] px-3 rounded-[9px] bg-[#C9461F] hover:bg-[#B03B1B] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Start Flow</span>
                  <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Always-available Compact Trigger Row */}
        <div className="flex items-center gap-1.5">
          {!expanded && mode === 'login' && onEnterOnboarding && (
            <button
              type="button"
              onClick={onEnterOnboarding}
              className="h-[34px] px-3.5 rounded-full bg-[#17130F] hover:bg-[#2C2520] text-white text-[12px] font-semibold shadow-[0_8px_20px_rgba(23,19,15,0.2)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Onboarding</span>
              <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="h-[34px] px-3 rounded-full bg-white/95 backdrop-blur-md border border-[#17130F]/14 shadow-[0_6px_18px_rgba(23,19,15,0.12)] text-[#17130F] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-white transition-colors"
          >
            <SlidersHorizontal size={13} strokeWidth={2.2} className="text-[#C9461F]" aria-hidden="true" />
            <span>{expanded ? 'Hide Dev' : `Dev · ${activeMeta.shortLabel}`}</span>
            {expanded ? (
              <ChevronDown size={13} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <ChevronUp size={13} strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AtriumLaunchLoader
        isOpen={previewLoader}
        language={isAr ? 'ar' : 'en'}
        workspaceName="Atrium Studio"
      />
      {previewCurtain && (
        <StairsTransitionCurtain
          direction="forward"
          columnCount={6}
          isAr={isAr}
          phase="single"
        />
      )}
    </>
  );
};
