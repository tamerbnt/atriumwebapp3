import React, { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  openDesktopUpgradeModalAction,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../services/store';
import { resolveMembershipUpgradeContext } from '../../utils/membershipUpgradeContext';
import { V7SidebarBackdropArtwork } from '../common/V7MembershipArtwork';

export interface SidebarMembershipCardProps {
  onOpenUpgrade?: () => void;
}

export const SidebarMembershipCard: React.FC<SidebarMembershipCardProps> = React.memo(
  ({ onOpenUpgrade }) => {
    const {
      subscription,
      businesses,
      branches,
      devices,
      staff,
      currentBusiness,
      language,
    } = useAtriumSelector(
      (s) => ({
        subscription: s.subscription,
        businesses: s.businesses,
        branches: s.branches,
        devices: s.devices,
        staff: s.staff,
        currentBusiness: selectCurrentBusinessFromState(s),
        language: s.language,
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
          reason: 'general',
          language,
        }),
      [subscription, businesses, branches, devices, staff, currentBusiness?.category, language]
    );

    const isRtl = language === 'ar';

    const handleClick = () => {
      if (onOpenUpgrade) {
        onOpenUpgrade();
        return;
      }
      openDesktopUpgradeModalAction(ctx.bottleneckReason);
    };

    return (
      <div
        data-membership-card-wrap="true"
        className="w-full pb-[10px] mb-[8px] border-b border-[var(--hero-line)]"
      >
        <button
          type="button"
          data-no-liquid="true"
          data-membership-card="true"
          data-membership-tier={ctx.currentTier}
          data-sound="select"
          onClick={handleClick}
          aria-label={`${ctx.sidebarKicker} — ${ctx.sidebarTitle}. ${ctx.sidebarSubtitle}`}
          title={`${ctx.sidebarTitle} · ${ctx.sidebarSubtitle}`}
          style={{
            background: 'var(--hero)',
            boxShadow: `0 10px 26px -12px ${ctx.accentHex}55`,
          }}
          className="group relative w-full h-[128px] overflow-hidden flex flex-col justify-end px-3 pt-2.5 pb-3 rounded-[14px] border border-[var(--hero-line)] hover:border-white/25 text-left rtl:text-right cursor-pointer transition-transform duration-150 hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-[var(--ink)] focus-visible:outline-offset-2"
        >
          {/* Full-bleed V7 Variation 3 orbital halo & category illustration */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <V7SidebarBackdropArtwork
              tier={ctx.currentTier}
              displayTier={ctx.activeDisplayTier}
              category={ctx.category}
              accentHex={ctx.accentHex}
              haloPalette={ctx.haloPalette}
              isExpired={ctx.isExpiredOrGrace}
              isRtl={isRtl}
            />
          </span>

          {/* Bottom foreground copy resting on the hero dissolve */}
          <span className="relative z-10 w-full flex items-end justify-between gap-2">
            <span className="min-w-0 flex-1 flex flex-col gap-[2px]">
              <span
                className="text-[9.5px] font-semibold leading-[12px] tracking-[0.14em] uppercase truncate"
                style={{ color: ctx.accentHex }}
              >
                {ctx.sidebarKicker}
              </span>
              <span
                style={{
                  fontFamily: isRtl
                    ? "'Cairo', 'Barlow Condensed', sans-serif"
                    : "'Barlow Condensed', 'Allo', sans-serif",
                }}
                className="text-[19px] font-bold leading-[20px] tracking-[0.03em] uppercase truncate text-[var(--hero-t)]"
              >
                <span>{ctx.headlinePrefix} </span>
                <span style={{ color: ctx.accentHex }}>{ctx.headlineAccentWord}</span>
              </span>
              <span className="text-[11px] font-normal leading-[14px] text-[var(--hero-m)] tabular-nums truncate">
                {ctx.sidebarSubtitle}
              </span>
            </span>

            <span
              aria-hidden="true"
              className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-[7px] bg-[var(--rail-h)] text-[var(--rail-ic)] group-hover:text-[var(--hero-t)] transition-colors"
            >
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:-scale-x-100" />
            </span>
          </span>
        </button>
      </div>
    );
  }
);
SidebarMembershipCard.displayName = 'SidebarMembershipCard';
