import React, { useId, useMemo } from 'react';
import { ArrowRight, KeyRound, Sparkles, X } from 'lucide-react';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import {
  shallowEqualObjects,
  useAtriumSelector,
  selectCurrentBusinessFromState,
} from '../../services/store';
import {
  resolveMembershipUpgradeContext,
  type DesktopUpgradeReason,
  type PaidTierKey,
} from '../../utils/membershipUpgradeContext';
import { V7ModalHaloArtwork } from '../common/V7MembershipArtwork';

export interface DesktopUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVoucherModal?: () => void;
  onLaunchPaywall?: (
    targetTier: PaidTierKey,
    reason: DesktopUpgradeReason,
    autoOpenKeyDropdown?: boolean
  ) => void;
  reason?: DesktopUpgradeReason;
}

export const DesktopUpgradeModal: React.FC<DesktopUpgradeModalProps> = ({
  isOpen,
  onClose,
  onOpenVoucherModal,
  onLaunchPaywall,
  reason = 'general',
}) => {
  const titleId = useId();
  const {
    subscription,
    businesses,
    branches,
    devices,
    staff,
    currentBusiness,
    language,
    motionTier,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      subscription: s.subscription,
      businesses: s.businesses,
      branches: s.branches,
      devices: s.devices,
      staff: s.staff,
      currentBusiness: selectCurrentBusinessFromState(s),
      language: s.language,
      motionTier: s.motionTier,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );

  const ctx = useMemo(
    () =>
      resolveMembershipUpgradeContext({
        subscription,
        businesses,
        branches,
        devices,
        staff,
        category: currentBusiness?.category || 'membership_session',
        reason,
        language,
      }),
    [
      subscription,
      businesses,
      branches,
      devices,
      staff,
      currentBusiness?.category,
      reason,
      language,
    ]
  );

  const isRtl = language === 'ar';
  const isCelebration = ctx.isAlreadyUpgraded && reason === 'general';

  const closeLabel =
    language === 'ar' ? 'إغلاق' : language === 'fr' ? 'Fermer' : 'Close';

  const handlePrimaryLaunch = () => {
    if (onLaunchPaywall) {
      onLaunchPaywall(ctx.activeDisplayTier, reason, false);
      return;
    }
    if (onOpenVoucherModal) {
      onClose();
      onOpenVoucherModal();
      return;
    }
    onClose();
  };

  const handleLicenseKeyJump = () => {
    if (onLaunchPaywall) {
      onLaunchPaywall(ctx.activeDisplayTier, reason, true);
      return;
    }
    if (onOpenVoucherModal) {
      onClose();
      onOpenVoucherModal();
      return;
    }
    onClose();
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-[468px]"
      zIndexClass="z-[9990]"
      ariaLabelledBy={titleId}
      dir={isRtl ? 'rtl' : 'ltr'}
      scrimClassName="bg-black/78"
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        data-upgrade-modal="true"
        data-current-tier={ctx.currentTier}
        data-target-tier={ctx.activeDisplayTier}
        style={
          {
            backgroundColor: '#100D0B',
            '--sq-stroke': 'rgba(251, 248, 245, 0.12)',
          } as React.CSSProperties
        }
        className="relative w-full max-h-[90dvh] overflow-hidden rounded-[24px] text-[#FBF8F5] shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
      >
        {/* Top-corner close control (>= 40px touch target) */}
        <button
          type="button"
          data-no-liquid="true"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute top-3.5 right-3.5 rtl:right-auto rtl:left-3.5 z-20 w-10 h-10 rounded-full flex items-center justify-center text-[#CFC6BC] hover:text-[#FBF8F5] bg-[#100D0B]/75 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FBF8F5] focus-visible:outline-offset-2"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>

        <div className="max-h-[90dvh] overflow-y-auto overflow-x-hidden flex flex-col">
          {networkMode === 'force_skeleton' ? (
            <div className="p-8 relative z-10 flex flex-col items-center gap-5 animate-pulse">
              <div className="w-full h-[220px] rounded-[16px] bg-white/5" />
              <div className="w-48 h-8 rounded bg-white/10" />
              <div className="w-72 h-4 rounded bg-white/5" />
              <div className="w-full h-14 rounded-[14px] bg-white/15 mt-2" />
            </div>
          ) : (
            <div className="flex flex-col">
              {/* V7 Obsidian Halo Artwork */}
              <V7ModalHaloArtwork
                category={ctx.category}
                haloPalette={ctx.haloPalette}
                accentHex={ctx.accentHex}
                motionTier={motionTier}
                isRtl={isRtl}
                isAlertState={ctx.isAlertState}
                isCelebration={isCelebration}
                className="h-[220px] sm:h-[246px] relative z-[3]"
              />

              {/* Gate Content */}
              <div className="px-6 sm:px-8 pb-7 -mt-3 relative z-10 flex flex-col items-center text-center">
                {/* Small Category-Specific Motivational Tagline */}
                <p
                  data-upgrade-motivation="true"
                  className="mb-2.5 text-[12px] font-medium tracking-[0.015em] text-[#B9AFA4] max-w-[36ch]"
                >
                  {ctx.motivationalTagline}
                </p>

                {/* One Accent Word Outcome Headline */}
                <h2
                  id={titleId}
                  style={{
                    fontFamily: isRtl
                      ? "'Cairo', 'Barlow Condensed', sans-serif"
                      : "'Barlow Condensed', 'Inter', sans-serif",
                    textWrap: 'balance',
                  }}
                  className="text-[34px] sm:text-[42px] font-bold leading-[1.04] tracking-[0.025em] uppercase text-[#FBF8F5]"
                >
                  <span>{ctx.headlinePrefix} </span>
                  <span style={{ color: ctx.accentHex }}>{ctx.headlineAccentWord}</span>
                </h2>

                {/* Outcome / Bottleneck Sentence */}
                <p className="mt-3 text-[15px] leading-[1.55] text-[#B9AFA4] max-w-[38ch]">
                  {ctx.sentence}
                </p>

                {/* Fitts's Law Huge Primary CTA -> Launches Full-Screen Paywall via Curtain */}
                <div className="mt-6 flex flex-col items-center gap-2.5 w-full">
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-sound="select"
                    data-upgrade-launch-paywall="true"
                    onClick={handlePrimaryLaunch}
                    style={{
                      backgroundColor: '#FBF8F5',
                      color: '#100D0B',
                      boxShadow: `0 0 38px -4px ${ctx.accentHex}90, 0 14px 30px -10px rgba(0, 0, 0, 0.88)`,
                    }}
                    className="w-full min-h-[56px] px-6 py-3.5 rounded-[14px] text-[15px] font-bold tracking-[0.01em] inline-flex items-center justify-center gap-2.5 cursor-pointer transition-transform duration-150 hover:scale-[1.015] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-[#FBF8F5] focus-visible:outline-offset-2"
                  >
                    <Sparkles style={{ color: '#100D0B' }} size={18} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                    <span>{ctx.primaryCtaLabel}</span>
                    <ArrowRight
                      size={17}
                      strokeWidth={2.2}
                      aria-hidden="true"
                      className="shrink-0 rtl:rotate-180"
                    />
                  </button>

                  {/* Quiet Secondary License Key Shortcut */}
                  <button
                    type="button"
                    data-no-liquid="true"
                    data-upgrade-license-shortcut="true"
                    onClick={handleLicenseKeyJump}
                    className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-2 text-[13px] font-medium text-[#B9AFA4] hover:text-[#FBF8F5] transition-colors cursor-pointer rounded-[10px]"
                  >
                    <KeyRound size={15} strokeWidth={2} aria-hidden="true" style={{ color: ctx.tierHex }} />
                    <span>{ctx.secondaryLinkLabel}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
