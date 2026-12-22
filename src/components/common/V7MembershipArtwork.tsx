import React, { useId, useMemo } from 'react';
import type { AppMotionTier, AppPalette, AppTheme, BusinessCategory } from '../../types/index';
import {
  hexToRgba,
  resolveEmblemSpec,
  V7_CORE_CREAM,
  V7_DARK_GROUND,
  V7_SPECTRUM_HUES,
  V7_WARM_IVORY,
} from '../../guide/emblems/v7NativeEmblems';
import {
  buildGeneratorBackdrop,
  buildHeroMotif,
  StarSpark,
} from '../../guide/emblems/V7NativeEmblem';
import type { MembershipTierKey, PaidTierKey } from '../../utils/membershipUpgradeContext';

const HERO_VB_W = 520;
const HERO_VB_H = 300;
const HERO_CX = 260;
const HERO_CY = 152;

/**
 * Combines a category's tailored 5-hue ramp with V7 spectrum counter-accents
 * so outer halos, instrument ticks, and satellites maintain multi-hue depth
 * without collapsing into monochrome.
 */
function buildRichSpectrumRamp(
  accentHex: string,
  haloPalette: [string, string, string, string, string]
): [string, string, string, string, string, string] {
  return [
    accentHex,
    haloPalette[1],
    V7_CORE_CREAM,
    V7_SPECTRUM_HUES[3], // Cerulean Blue counter-accent
    V7_SPECTRUM_HUES[2], // Meadow Green counter-accent
    haloPalette[4],
  ];
}

export interface V7ModalHaloArtworkProps {
  category: BusinessCategory;
  haloPalette: [string, string, string, string, string];
  accentHex: string;
  motionTier?: AppMotionTier;
  isRtl?: boolean;
  isAlertState?: boolean;
  isCelebration?: boolean;
  className?: string;
}

/**
 * Static, museum-grade V7 Variation 3 Obsidian Artwork for Modals:
 * - Zero motion / zero CSS keyframes / zero SVG animation elements
 * - Deep #100D0B obsidian ground with luminous dual-stop phosphor radial aura
 * - Authentic category generator backdrop (emit / tunnel / orbit / ripple)
 * - Precision degree-tick horizon, cardinal crosshairs & corner dot constellations
 * - High-clarity category-native V7 line-art hero with gentle edge vignette
 */
export const V7ModalHaloArtwork: React.FC<V7ModalHaloArtworkProps> = React.memo(
  ({
    category,
    haloPalette,
    accentHex,
    isRtl = false,
    isAlertState = false,
    isCelebration = false,
    className = '',
  }) => {
    const uid = useId().replace(/:/g, '');
    const coreGlowId = `v7-m-core-${uid}`;
    const secondaryGlowId = `v7-m-sec-${uid}`;
    const edgeFadeId = `v7-m-fade-${uid}`;

    const spec = useMemo(() => {
      const base = resolveEmblemSpec(`cat_${category}`, category);
      return {
        ...base,
        accentHex,
        palette: haloPalette,
      };
    }, [category, accentHex, haloPalette]);

    const generatorNodes = useMemo(
      () => buildGeneratorBackdrop(spec, false),
      [spec]
    );
    const heroNodes = useMemo(() => buildHeroMotif(spec, false), [spec]);
    const richSpectrum = useMemo(
      () => buildRichSpectrumRamp(accentHex, haloPalette),
      [accentHex, haloPalette]
    );

    const haloRadii = [68, 92, 118, 146, 178, 214, 254];
    const spokeCount = 24;

    return (
      <div
        className={`relative w-full overflow-hidden select-none ${className}`}
        style={{ backgroundColor: V7_DARK_GROUND }}
        aria-hidden="true"
      >
        <svg
          viewBox={`0 0 ${HERO_VB_W} ${HERO_VB_H}`}
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="geometricPrecision"
          className="w-full h-full block"
          style={{ backgroundColor: V7_DARK_GROUND }}
        >
          <defs>
            <radialGradient id={coreGlowId} cx="50%" cy="50%" r="54%">
              <stop
                offset="0%"
                stopColor={accentHex}
                stopOpacity={isAlertState ? '0.36' : '0.3'}
              />
              <stop offset="36%" stopColor={haloPalette[1]} stopOpacity="0.16" />
              <stop offset="72%" stopColor={richSpectrum[3]} stopOpacity="0.07" />
              <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={secondaryGlowId} cx="50%" cy="50%" r="32%">
              <stop offset="0%" stopColor={V7_CORE_CREAM} stopOpacity="0.16" />
              <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={edgeFadeId} cx="50%" cy="46%" r="58%">
              <stop offset="50%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
              <stop offset="80%" stopColor={V7_DARK_GROUND} stopOpacity="0.64" />
              <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="1" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={V7_DARK_GROUND} />
          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={`url(#${coreGlowId})`} />
          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={`url(#${secondaryGlowId})`} />

          {/* Category-native V7 generator backdrop (emit / tunnel / orbit / ripple) */}
          <g
            opacity={0.58}
            transform={`translate(${HERO_CX - 210 * 0.94} ${HERO_CY - 210 * 0.94}) scale(0.94)`}
          >
            {generatorNodes}
          </g>

          {/* Static precision cardinal crosshairs */}
          <g opacity={0.32}>
            <line
              x1={28}
              y1={HERO_CY}
              x2={HERO_VB_W - 28}
              y2={HERO_CY}
              stroke={V7_WARM_IVORY}
              strokeWidth={0.75}
              strokeDasharray="2 6"
            />
            <line
              x1={HERO_CX}
              y1={14}
              x2={HERO_CX}
              y2={HERO_VB_H - 14}
              stroke={accentHex}
              strokeWidth={0.75}
              strokeDasharray="2 6"
            />
          </g>

          {/* Static multi-ring spectrum halo & radial spokes */}
          <g>
            {haloRadii.map((r, idx) => (
              <circle
                key={`hr-${idx}`}
                cx={HERO_CX}
                cy={HERO_CY}
                r={r}
                fill="none"
                stroke={richSpectrum[idx % richSpectrum.length]}
                strokeWidth={idx === 1 ? 1.55 : 1.1}
                strokeOpacity={Math.max(0.11, 0.42 - idx * 0.04)}
                strokeDasharray={
                  idx === 2 ? '3 7' : idx === 5 ? '1 9' : undefined
                }
              />
            ))}
            {Array.from({ length: spokeCount }).map((_, idx) => {
              const a = (idx / spokeCount) * Math.PI * 2;
              const r1 = idx % 2 === 0 ? 74 : 90;
              const r2 = 200 + (idx % 3) * 26;
              return (
                <line
                  key={`hs-${idx}`}
                  x1={Number((HERO_CX + Math.cos(a) * r1).toFixed(2))}
                  y1={Number((HERO_CY + Math.sin(a) * r1).toFixed(2))}
                  x2={Number((HERO_CX + Math.cos(a) * r2).toFixed(2))}
                  y2={Number((HERO_CY + Math.sin(a) * r2).toFixed(2))}
                  stroke={richSpectrum[idx % richSpectrum.length]}
                  strokeWidth={idx % 4 === 0 ? 1.35 : 0.9}
                  strokeOpacity={idx % 2 === 0 ? 0.3 : 0.14}
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {/* Crisp static category hero vector + soft phosphor glow halo */}
          <g
            opacity={0.18}
            transform={`translate(${HERO_CX - 210 * 0.91} ${HERO_CY - 210 * 0.91}) scale(0.91)`}
          >
            {heroNodes}
          </g>
          <g transform={`translate(${HERO_CX - 210 * 0.88} ${HERO_CY - 210 * 0.88}) scale(0.88)`}>
            {heroNodes}
          </g>

          {/* Static StarSparks */}
          <StarSpark
            cx={isRtl ? 136 : 384}
            cy={54}
            size={isCelebration ? 15 : 11.5}
          />
          <StarSpark
            cx={isRtl ? 392 : 128}
            cy={218}
            size={isCelebration ? 10 : 6.5}
          />

          {/* Edge vignette fading cleanly into #100D0B modal background */}
          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={`url(#${edgeFadeId})`} />
        </svg>

        {/* Bottom seamless dissolve gradient into modal body */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14"
          style={{
            background: `linear-gradient(to bottom, rgba(16,13,11,0) 0%, ${V7_DARK_GROUND} 100%)`,
          }}
        />
      </div>
    );
  }
);
V7ModalHaloArtwork.displayName = 'V7ModalHaloArtwork';

export interface V7SidebarBackdropArtworkProps {
  tier: MembershipTierKey;
  displayTier: PaidTierKey;
  category: BusinessCategory;
  accentHex: string;
  haloPalette: [string, string, string, string, string];
  isExpired?: boolean;
  isRtl?: boolean;
}

/**
 * Full-bleed V7 Variation 3 orbital halo + crisp scaled category hero artwork
 * for the expanded SidebarMembershipCard, dissolving smoothly downward into #100D0B.
 */
export const V7SidebarBackdropArtwork: React.FC<V7SidebarBackdropArtworkProps> = React.memo(
  ({
    tier,
    category,
    accentHex,
    haloPalette,
    isExpired = false,
    isRtl = false,
  }) => {
    const uid = useId().replace(/:/g, '');
    const bgGlowId = `v7-sb-g-${uid}`;
    const dissolveId = `v7-sb-d-${uid}`;
    const spec = useMemo(() => {
      const base = resolveEmblemSpec(`cat_${category}`, category);
      return { ...base, accentHex, palette: haloPalette };
    }, [category, accentHex, haloPalette]);
    const motif = useMemo(() => buildHeroMotif(spec, true), [spec]);

    const fx = 108;
    const fy = 42;
    const ringCount = tier === 'scale' ? 5 : tier === 'business' || tier === 'growth' ? 4 : 3;

    return (
      <svg
        viewBox="0 0 216 128"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="w-full h-full block"
      >
        <defs>
          <radialGradient id={bgGlowId} cx="50%" cy="33%" r="62%">
            <stop offset="0%" stopColor={accentHex} stopOpacity={isExpired ? '0.32' : '0.26'} />
            <stop offset="48%" stopColor={haloPalette[1]} stopOpacity="0.12" />
            <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={dissolveId} x1="0%" y1="38%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
            <stop offset="56%" stopColor={V7_DARK_GROUND} stopOpacity="0.82" />
            <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="1" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="216" height="128" fill={V7_DARK_GROUND} />
        <rect x="0" y="0" width="216" height="128" fill={`url(#${bgGlowId})`} />

        {/* Subtle corner dot constellation */}
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <React.Fragment key={`dot-${r}-${c}`}>
              <circle cx={14 + c * 9} cy={12 + r * 9} r={0.85} fill={V7_WARM_IVORY} fillOpacity={0.12} />
              <circle cx={202 - c * 9} cy={12 + r * 9} r={0.85} fill={V7_WARM_IVORY} fillOpacity={0.12} />
            </React.Fragment>
          ))
        )}

        {/* Radiating spectrum halo rings */}
        {Array.from({ length: ringCount }).map((_, i) => (
          <circle
            key={`sbr-${i}`}
            cx={fx}
            cy={fy}
            r={31 + i * 13}
            fill="none"
            stroke={haloPalette[i % haloPalette.length]}
            strokeWidth={i === 0 ? 1.35 : 1}
            strokeOpacity={0.36 - i * 0.05}
            strokeDasharray={tier === 'free' || tier === 'trial' ? (i >= 1 ? '3 5' : undefined) : undefined}
          />
        ))}

        {/* Scale sovereign diamond frame */}
        {tier === 'scale' && (
          <polygon
            points={`${fx},${fy - 40} ${fx + 40},${fy} ${fx},${fy + 40} ${fx - 40},${fy}`}
            fill="none"
            stroke={V7_WARM_IVORY}
            strokeWidth={0.95}
            strokeOpacity={0.28}
          />
        )}

        {/* Crisp, well-scaled centered category hero glyph */}
        <g opacity={0.92} transform={`translate(${fx - 210 * 0.36} ${fy - 210 * 0.36}) scale(0.36)`}>
          {motif}
        </g>

        <StarSpark cx={isRtl ? 32 : 184} cy={18} size={8} />

        {/* Smooth bottom dissolve into solid #100D0B typography zone */}
        <rect x="0" y="0" width="216" height="128" fill={`url(#${dissolveId})`} />
      </svg>
    );
  }
);
V7SidebarBackdropArtwork.displayName = 'V7SidebarBackdropArtwork';

export interface V7SidebarMiniEmblemProps {
  category: BusinessCategory;
  accentHex: string;
  haloPalette: [string, string, string, string, string];
}

/**
 * Compact V7 miniature emblem helper (available for compact indicators).
 */
export const V7SidebarMiniEmblem: React.FC<V7SidebarMiniEmblemProps> = React.memo(
  ({ category, accentHex, haloPalette }) => {
    const uid = useId().replace(/:/g, '');
    const miniGlowId = `v7-mini-${uid}`;
    const spec = useMemo(() => {
      const base = resolveEmblemSpec(`cat_${category}`, category);
      return { ...base, accentHex, palette: haloPalette };
    }, [category, accentHex, haloPalette]);
    const hero = useMemo(() => buildHeroMotif(spec, true), [spec]);

    return (
      <svg
        viewBox="0 0 420 420"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="w-full h-full block"
      >
        <defs>
          <radialGradient id={miniGlowId} cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.34" />
            <stop offset="65%" stopColor={haloPalette[2]} stopOpacity="0.10" />
            <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="420" height="420" fill={V7_DARK_GROUND} />
        <rect x="0" y="0" width="420" height="420" fill={`url(#${miniGlowId})`} />
        <circle
          cx="210"
          cy="210"
          r="158"
          fill="none"
          stroke={accentHex}
          strokeWidth="6"
          strokeOpacity="0.45"
        />
        <g>{hero}</g>
      </svg>
    );
  }
);
V7SidebarMiniEmblem.displayName = 'V7SidebarMiniEmblem';

export interface V7HeroSetupArtworkProps {
  category: BusinessCategory;
  completedCount: number;
  totalCount: number;
  palette?: AppPalette;
  theme?: AppTheme;
  motionTier?: AppMotionTier;
  isRtl?: boolean;
  isCelebration?: boolean;
  isPaused?: boolean;
  className?: string;
}

const SETUP_VB_W = 640;
const SETUP_VB_H = 340;
const SETUP_CX = 320;
const SETUP_CY = 166;

/**
 * Full-bleed Persistent V7 Obsidian Artwork for the Home Hero Setup Showcase:
 * - Completely motionless (zero CSS keyframes, zero SVG animation primitives, 0% idle GPU draw)
 * - Authentic category generator backdrop (emit / tunnel / orbit / ripple) across 16 verticals
 * - Fixed #100D0B obsidian ground with persistent V7 category spectrum colors across all palettes
 * - Progress-reactive static orbital rings & milestone constellation nodes
 * - Focused text-band contrast cushion keeping foreground crisp while outer rings shine
 */
export const V7HeroSetupArtwork: React.FC<V7HeroSetupArtworkProps> = React.memo(
  ({
    category,
    completedCount,
    totalCount,
    isRtl = false,
    isCelebration = false,
    className = '',
  }) => {
    const uid = useId().replace(/:/g, '');
    const edgeFadeId = `v7-hs-fade-${uid}`;

    const spec = useMemo(
      () => resolveEmblemSpec(`cat_${category}`, category),
      [category]
    );

    const richSpectrum = useMemo(
      () => buildRichSpectrumRamp(spec.accentHex, spec.palette),
      [spec.accentHex, spec.palette]
    );

    const generatorNodes = useMemo(
      () => buildGeneratorBackdrop(spec, false),
      [spec]
    );
    const heroNodes = useMemo(() => buildHeroMotif(spec, false), [spec]);

    const safeTotal = Math.max(1, totalCount);
    const haloRadii = [82, 110, 140, 174, 210, 248, 290];
    const spokeCount = 24;

    // Static orbital milestone nodes reflecting completion progress cleanly along ring 3
    const milestoneNodes = useMemo(() => {
      const count = Math.min(8, Math.max(1, safeTotal));
      const nodes: Array<{ cx: number; cy: number; active: boolean; hue: string }> = [];
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * 0.72 + (i / Math.max(1, count - 1)) * Math.PI * 1.44;
        const radius = i % 2 === 0 ? 140 : 174;
        nodes.push({
          cx: Number((SETUP_CX + Math.cos(angle) * radius).toFixed(2)),
          cy: Number((SETUP_CY + Math.sin(angle) * radius).toFixed(2)),
          active: isCelebration || i < completedCount,
          hue: richSpectrum[i % richSpectrum.length],
        });
      }
      return nodes;
    }, [safeTotal, completedCount, isCelebration, richSpectrum]);

    const vignetteGradient = useMemo(
      () =>
        `radial-gradient(ellipse 58% 52% at 50% 54%, ${hexToRgba(V7_DARK_GROUND, 0.72)} 0%, ${hexToRgba(V7_DARK_GROUND, 0.34)} 56%, rgba(0, 0, 0, 0) 100%)`,
      []
    );

    return (
      <div
        className={`pointer-events-none select-none overflow-hidden ${className}`}
        style={{ backgroundColor: V7_DARK_GROUND }}
        aria-hidden="true"
      >
        <svg
          viewBox={`0 0 ${SETUP_VB_W} ${SETUP_VB_H}`}
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="geometricPrecision"
          className="w-full h-full block"
          style={{ backgroundColor: V7_DARK_GROUND }}
        >
          <defs>
            <radialGradient id={edgeFadeId} cx="50%" cy="48%" r="56%">
              <stop offset="44%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
              <stop offset="76%" stopColor={V7_DARK_GROUND} stopOpacity="0.68" />
              <stop offset="94%" stopColor={V7_DARK_GROUND} stopOpacity="1" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={SETUP_VB_W} height={SETUP_VB_H} fill={V7_DARK_GROUND} />

          {/* Category-native V7 generator backdrop (emit / tunnel / orbit / ripple) */}
          <g
            opacity={isCelebration ? 0.68 : 0.56}
            transform={`translate(${SETUP_CX - 210 * 1.18} ${SETUP_CY - 210 * 1.18}) scale(1.18)`}
          >
            {generatorNodes}
          </g>

          {/* Precision celestial horizon crosshairs & wide side brackets */}
          <g opacity={0.34}>
            <line
              x1={24}
              y1={SETUP_CY}
              x2={SETUP_VB_W - 24}
              y2={SETUP_CY}
              stroke={V7_WARM_IVORY}
              strokeWidth={0.8}
              strokeDasharray="2 7"
            />
            <line
              x1={SETUP_CX}
              y1={14}
              x2={SETUP_CX}
              y2={SETUP_VB_H - 14}
              stroke={spec.accentHex}
              strokeWidth={0.8}
              strokeDasharray="2 7"
            />
          </g>

          {/* Progress-reactive static spectrum halo rings & spokes */}
          <g>
            {haloRadii.map((r, idx) => {
              const isIlluminated = isCelebration || idx < Math.max(2, completedCount + 1);
              return (
                <circle
                  key={`hs-r-${idx}`}
                  cx={SETUP_CX}
                  cy={SETUP_CY}
                  r={r}
                  fill="none"
                  stroke={richSpectrum[idx % richSpectrum.length]}
                  strokeWidth={isIlluminated ? (idx === 1 ? 1.6 : 1.2) : 0.95}
                  strokeOpacity={
                    isIlluminated
                      ? Math.max(0.18, (isCelebration ? 0.5 : 0.42) - idx * 0.032)
                      : 0.16
                  }
                  strokeDasharray={
                    isIlluminated ? (idx === 5 ? '1 9' : undefined) : '4 7'
                  }
                />
              );
            })}
            {Array.from({ length: spokeCount }).map((_, idx) => {
              const a = (idx / spokeCount) * Math.PI * 2;
              const r1 = idx % 2 === 0 ? 86 : 106;
              const r2 = 236 + (idx % 3) * 32;
              return (
                <line
                  key={`hs-sp-${idx}`}
                  x1={Number((SETUP_CX + Math.cos(a) * r1).toFixed(2))}
                  y1={Number((SETUP_CY + Math.sin(a) * r1).toFixed(2))}
                  x2={Number((SETUP_CX + Math.cos(a) * r2).toFixed(2))}
                  y2={Number((SETUP_CY + Math.sin(a) * r2).toFixed(2))}
                  stroke={richSpectrum[idx % richSpectrum.length]}
                  strokeWidth={idx % 4 === 0 ? 1.35 : 0.9}
                  strokeOpacity={isCelebration ? 0.34 : idx % 2 === 0 ? 0.28 : 0.14}
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {/* Static category-native V7 line-art hero */}
          <g
            opacity={isCelebration ? 0.98 : 0.9}
            transform={`translate(${SETUP_CX - 210 * 1.04} ${SETUP_CY - 210 * 1.04}) scale(1.04)`}
          >
            {heroNodes}
          </g>

          {/* Static orbital step milestone nodes */}
          <g>
            {milestoneNodes.map((n, i) => (
              <g key={`mn-${i}`}>
                <circle
                  cx={n.cx}
                  cy={n.cy}
                  r={n.active ? 7 : 5}
                  fill={V7_DARK_GROUND}
                  stroke={n.active ? n.hue : V7_WARM_IVORY}
                  strokeWidth={n.active ? 1.4 : 0.9}
                  strokeOpacity={n.active ? 0.92 : 0.28}
                />
                <circle
                  cx={n.cx}
                  cy={n.cy}
                  r={n.active ? 2.4 : 1.4}
                  fill={n.active ? V7_CORE_CREAM : V7_WARM_IVORY}
                  fillOpacity={n.active ? 0.95 : 0.35}
                />
              </g>
            ))}
          </g>

          {/* Balanced multi-point StarSparks */}
          <StarSpark
            cx={isRtl ? 142 : 498}
            cy={56}
            size={isCelebration ? 16 : 12.5}
          />
          <StarSpark
            cx={isRtl ? 492 : 148}
            cy={262}
            size={isCelebration ? 11 : 7}
          />
          {isCelebration && (
            <StarSpark
              cx={isRtl ? 204 : 436}
              cy={274}
              size={7.5}
            />
          )}

          {/* Edge vignette */}
          <rect x="0" y="0" width={SETUP_VB_W} height={SETUP_VB_H} fill={`url(#${edgeFadeId})`} />
        </svg>

        {/* Focused central text-band cushion keeping headline & CTA crisp while perimeter rings shine */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: vignetteGradient }}
        />
      </div>
    );
  }
);
V7HeroSetupArtwork.displayName = 'V7HeroSetupArtwork';

export interface V7PaywallHeroArtworkProps {
  category: BusinessCategory;
  activeTier: PaidTierKey;
  accentHex: string;
  haloPalette: [string, string, string, string, string];
  isRtl?: boolean;
  variant?: 'card' | 'hero';
  className?: string;
}

const PW_HERO_VB_W = 1440;
const PW_HERO_VB_H = 560;
const PW_HERO_CX = 720;
const PW_HERO_CY = 248;

/**
 * Full-Screen Paywall Hero Illustration built on the V7 geometric constellation engine.
 * Responds dynamically to the hovered/selected tier (Essential -> Growth -> Business -> Scale)
 * and renders the business category's native motif at the orbital core.
 */
export const V7PaywallHeroArtwork: React.FC<V7PaywallHeroArtworkProps> = React.memo(
  ({
    category,
    activeTier,
    accentHex,
    haloPalette,
    isRtl = false,
    variant = 'card',
    className = '',
  }) => {
    const uid = useId().replace(/:/g, '');
    const coreGlowId = `v7-pw-core-${uid}`;
    const edgeFadeId = `v7-pw-fade-${uid}`;

    const spec = useMemo(() => {
      const base = resolveEmblemSpec(`cat_${category}`, category);
      return { ...base, accentHex, palette: haloPalette };
    }, [category, accentHex, haloPalette]);

    const generatorNodes = useMemo(() => buildGeneratorBackdrop(spec, false), [spec]);
    const heroNodes = useMemo(() => buildHeroMotif(spec, false), [spec]);
    const richSpectrum = useMemo(
      () => buildRichSpectrumRamp(accentHex, haloPalette),
      [accentHex, haloPalette]
    );

    const tierRingCount =
      activeTier === 'scale'
        ? 7
        : activeTier === 'business'
        ? 6
        : activeTier === 'growth'
        ? 5
        : 4;

    const branchSatellites =
      activeTier === 'scale'
        ? 8
        : activeTier === 'business'
        ? 6
        : activeTier === 'growth'
        ? 3
        : 1;

    if (variant === 'hero') {
      const heroHaloRadii = [112, 160, 214, 274, 342, 418, 504].slice(0, tierRingCount);
      const maskStyle: React.CSSProperties = {
        backgroundColor: V7_DARK_GROUND,
        maskImage:
          'linear-gradient(to bottom, #000 0%, #000 54%, rgba(0,0,0,0.88) 66%, rgba(0,0,0,0.56) 78%, rgba(0,0,0,0.22) 90%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, #000 0%, #000 54%, rgba(0,0,0,0.88) 66%, rgba(0,0,0,0.56) 78%, rgba(0,0,0,0.22) 90%, transparent 100%)',
      };

      const centerCushionGradient = `radial-gradient(ellipse 52% 60% at 50% 44%, ${hexToRgba(
        V7_DARK_GROUND,
        0.8
      )} 0%, ${hexToRgba(V7_DARK_GROUND, 0.46)} 56%, rgba(16, 13, 11, 0) 100%)`;

      const bottomShadowVeil = `linear-gradient(to bottom, rgba(16, 13, 11, 0) 48%, ${hexToRgba(
        V7_DARK_GROUND,
        0.65
      )} 82%, ${hexToRgba(V7_DARK_GROUND, 0.92)} 100%)`;

      return (
        <div
          className={`pointer-events-none select-none overflow-hidden ${className}`}
          style={maskStyle}
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${PW_HERO_VB_W} ${PW_HERO_VB_H}`}
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="geometricPrecision"
            className="w-full h-full block"
            style={{ backgroundColor: V7_DARK_GROUND }}
          >
            <defs>
              <radialGradient id={coreGlowId} cx="50%" cy="44%" r="58%">
                <stop offset="0%" stopColor={accentHex} stopOpacity="0.34" />
                <stop offset="36%" stopColor={haloPalette[1]} stopOpacity="0.16" />
                <stop offset="72%" stopColor={richSpectrum[3]} stopOpacity="0.06" />
                <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
              </radialGradient>
              <radialGradient id={edgeFadeId} cx="50%" cy="44%" r="68%">
                <stop offset="44%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
                <stop offset="82%" stopColor={V7_DARK_GROUND} stopOpacity="0.62" />
                <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0.96" />
              </radialGradient>
            </defs>

            <rect x="0" y="0" width={PW_HERO_VB_W} height={PW_HERO_VB_H} fill={V7_DARK_GROUND} />
            <rect x="0" y="0" width={PW_HERO_VB_W} height={PW_HERO_VB_H} fill={`url(#${coreGlowId})`} />

            {/* Subtle panoramic horizon hairline & wide outer arcs */}
            <line
              x1="40"
              y1={PW_HERO_CY}
              x2={PW_HERO_VB_W - 40}
              y2={PW_HERO_CY}
              stroke={V7_WARM_IVORY}
              strokeWidth="0.7"
              strokeOpacity="0.08"
              strokeDasharray="4 10"
            />
            <ellipse
              cx={PW_HERO_CX}
              cy={PW_HERO_CY}
              rx="620"
              ry="230"
              fill="none"
              stroke={richSpectrum[2]}
              strokeWidth="0.85"
              strokeOpacity="0.14"
              strokeDasharray="2 9"
            />

            {/* Category-native V7 generator backdrop scaled for wide hero */}
            <g
              opacity={0.54}
              transform={`translate(${PW_HERO_CX - 210 * 1.68} ${PW_HERO_CY - 210 * 1.68}) scale(1.68)`}
            >
              {generatorNodes}
            </g>

            {/* Scale / Business architectural diamond framing */}
            {(activeTier === 'scale' || activeTier === 'business') && (
              <polygon
                points={`${PW_HERO_CX},${PW_HERO_CY - 214} ${PW_HERO_CX + 260},${PW_HERO_CY} ${PW_HERO_CX},${PW_HERO_CY + 214} ${PW_HERO_CX - 260},${PW_HERO_CY}`}
                fill="none"
                stroke={activeTier === 'scale' ? accentHex : V7_WARM_IVORY}
                strokeWidth={activeTier === 'scale' ? 1.25 : 0.9}
                strokeOpacity={activeTier === 'scale' ? 0.42 : 0.2}
                strokeDasharray={activeTier === 'business' ? '5 8' : undefined}
              />
            )}

            {/* Tier-progressive orbital rings spanning full upper canvas */}
            <g>
              {heroHaloRadii.map((r, idx) => (
                <circle
                  key={`pwhr-${idx}`}
                  cx={PW_HERO_CX}
                  cy={PW_HERO_CY}
                  r={r}
                  fill="none"
                  stroke={richSpectrum[idx % richSpectrum.length]}
                  strokeWidth={idx === 1 ? 1.6 : 1.05}
                  strokeOpacity={Math.max(0.14, 0.46 - idx * 0.04)}
                  strokeDasharray={idx === 2 ? '3 8' : idx === 5 ? '1 9' : undefined}
                />
              ))}
            </g>

            {/* Multi-branch network constellation nodes framing the centered hero copy */}
            <g>
              {Array.from({ length: branchSatellites }).map((_, idx) => {
                const angle = (idx / Math.max(1, branchSatellites)) * Math.PI * 2 - Math.PI / 2;
                const radius = idx % 2 === 0 ? 214 : 274;
                const nx = Number((PW_HERO_CX + Math.cos(angle) * radius).toFixed(2));
                const ny = Number((PW_HERO_CY + Math.sin(angle) * radius).toFixed(2));
                return (
                  <g key={`pwhn-${idx}`}>
                    <line
                      x1={PW_HERO_CX}
                      y1={PW_HERO_CY}
                      x2={nx}
                      y2={ny}
                      stroke={accentHex}
                      strokeWidth={0.85}
                      strokeOpacity={0.22}
                      strokeDasharray="2 6"
                    />
                    <circle
                      cx={nx}
                      cy={ny}
                      r={7}
                      fill={V7_DARK_GROUND}
                      stroke={richSpectrum[idx % richSpectrum.length]}
                      strokeWidth={1.4}
                    />
                    <circle cx={nx} cy={ny} r={2.3} fill={V7_CORE_CREAM} />
                  </g>
                );
              })}
            </g>

            {/* Category core hero vector */}
            <g
              opacity={0.88}
              transform={`translate(${PW_HERO_CX - 210 * 1.42} ${PW_HERO_CY - 210 * 1.42}) scale(1.42)`}
            >
              {heroNodes}
            </g>

            <StarSpark cx={isRtl ? 1120 : 320} cy={126} size={15} />
            <StarSpark cx={isRtl ? 320 : 1120} cy={138} size={13} />
            <StarSpark cx={isRtl ? 1190 : 250} cy={312} size={9} />
            <StarSpark cx={isRtl ? 250 : 1190} cy={304} size={10} />

            <rect x="0" y="0" width={PW_HERO_VB_W} height={PW_HERO_VB_H} fill={`url(#${edgeFadeId})`} />
          </svg>

          {/* Center contrast cushion behind centered white/ivory hero typography */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: centerCushionGradient }}
          />
          {/* Deep bottom ambient shadow veil before alpha mask dissolve */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: bottomShadowVeil }}
          />
        </div>
      );
    }

    const haloRadii = [58, 82, 108, 136, 168, 204, 242].slice(0, tierRingCount);

    return (
      <div
        data-sq="panel"
        data-sq-border="solid"
        className={`relative w-full overflow-hidden select-none rounded-[var(--r-table,20px)] [--sq-stroke:var(--sq-stroke-card)] ${className}`}
        style={{ backgroundColor: V7_DARK_GROUND }}
        aria-hidden="true"
      >
        <svg
          viewBox={`0 0 ${HERO_VB_W} ${HERO_VB_H}`}
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="geometricPrecision"
          className="w-full h-full block"
          style={{ backgroundColor: V7_DARK_GROUND }}
        >
          <defs>
            <radialGradient id={coreGlowId} cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.34" />
              <stop offset="38%" stopColor={haloPalette[1]} stopOpacity="0.16" />
              <stop offset="76%" stopColor={richSpectrum[3]} stopOpacity="0.06" />
              <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={edgeFadeId} cx="50%" cy="50%" r="60%">
              <stop offset="52%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
              <stop offset="86%" stopColor={V7_DARK_GROUND} stopOpacity="0.72" />
              <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="1" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={V7_DARK_GROUND} />
          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={`url(#${coreGlowId})`} />

          {/* Category-native V7 generator backdrop */}
          <g
            opacity={0.56}
            transform={`translate(${HERO_CX - 210 * 0.96} ${HERO_CY - 210 * 0.96}) scale(0.96)`}
          >
            {generatorNodes}
          </g>

          {/* Scale sovereign diamond geometry */}
          {(activeTier === 'scale' || activeTier === 'business') && (
            <polygon
              points={`${HERO_CX},${HERO_CY - 126} ${HERO_CX + 126},${HERO_CY} ${HERO_CX},${HERO_CY + 126} ${HERO_CX - 126},${HERO_CY}`}
              fill="none"
              stroke={activeTier === 'scale' ? accentHex : V7_WARM_IVORY}
              strokeWidth={activeTier === 'scale' ? 1.2 : 0.85}
              strokeOpacity={activeTier === 'scale' ? 0.42 : 0.2}
              strokeDasharray={activeTier === 'business' ? '4 6' : undefined}
            />
          )}

          {/* Tier-progressive orbital rings */}
          <g>
            {haloRadii.map((r, idx) => (
              <circle
                key={`pwr-${idx}`}
                cx={HERO_CX}
                cy={HERO_CY}
                r={r}
                fill="none"
                stroke={richSpectrum[idx % richSpectrum.length]}
                strokeWidth={idx === 1 ? 1.55 : 1.05}
                strokeOpacity={Math.max(0.14, 0.46 - idx * 0.04)}
                strokeDasharray={idx === 2 ? '3 7' : idx === 5 ? '1 8' : undefined}
              />
            ))}
          </g>

          {/* Multi-branch network constellation nodes */}
          <g>
            {Array.from({ length: branchSatellites }).map((_, idx) => {
              const angle = (idx / Math.max(1, branchSatellites)) * Math.PI * 2 - Math.PI / 2;
              const radius = idx % 2 === 0 ? 108 : 136;
              const nx = Number((HERO_CX + Math.cos(angle) * radius).toFixed(2));
              const ny = Number((HERO_CY + Math.sin(angle) * radius).toFixed(2));
              return (
                <g key={`pwn-${idx}`}>
                  <line
                    x1={HERO_CX}
                    y1={HERO_CY}
                    x2={nx}
                    y2={ny}
                    stroke={accentHex}
                    strokeWidth={0.8}
                    strokeOpacity={0.22}
                    strokeDasharray="2 5"
                  />
                  <circle
                    cx={nx}
                    cy={ny}
                    r={6.5}
                    fill={V7_DARK_GROUND}
                    stroke={richSpectrum[idx % richSpectrum.length]}
                    strokeWidth={1.35}
                  />
                  <circle
                    cx={nx}
                    cy={ny}
                    r={2.2}
                    fill={V7_CORE_CREAM}
                  />
                </g>
              );
            })}
          </g>

          {/* Category core hero vector */}
          <g transform={`translate(${HERO_CX - 210 * 0.84} ${HERO_CY - 210 * 0.84}) scale(0.84)`}>
            {heroNodes}
          </g>

          <StarSpark cx={isRtl ? 132 : 388} cy={52} size={13} />
          <StarSpark cx={isRtl ? 388 : 132} cy={224} size={8} />

          <rect x="0" y="0" width={HERO_VB_W} height={HERO_VB_H} fill={`url(#${edgeFadeId})`} />
        </svg>
      </div>
    );
  }
);
V7PaywallHeroArtwork.displayName = 'V7PaywallHeroArtwork';

export interface V7PlanTierEmblemProps {
  tier: PaidTierKey;
  accentHex: string;
  isSelected?: boolean;
  className?: string;
}

/**
 * Compact V7 Tier Crest Emblem for Paywall Cards:
 * Renders progressive orbital geometry from Essential (1 ring) -> Growth (2 rings)
 * -> Business (3 rings + satellites) -> Scale (diamond lattice + 4 rings).
 */
export const V7PlanTierEmblem: React.FC<V7PlanTierEmblemProps> = React.memo(
  ({ tier, accentHex, isSelected = false, className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const glowId = `v7-pe-${uid}`;
    const cx = 24;
    const cy = 24;

    return (
      <svg
        viewBox="0 0 48 48"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        data-sq="tile"
        data-sq-border="solid"
        className={`w-11 h-11 shrink-0 rounded-[var(--r-tile,12px)] [--sq-stroke:var(--sq-stroke-ctl)] ${className}`}
        style={{ backgroundColor: V7_DARK_GROUND }}
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={accentHex} stopOpacity={isSelected ? '0.45' : '0.28'} />
            <stop offset="100%" stopColor={V7_DARK_GROUND} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="48" height="48" fill={V7_DARK_GROUND} />
        <rect x="0" y="0" width="48" height="48" fill={`url(#${glowId})`} />

        {/* Base orbit */}
        <circle cx={cx} cy={cy} r={10} fill="none" stroke={accentHex} strokeWidth={1.4} strokeOpacity={0.85} />

        {/* Growth+ 2nd orbit */}
        {(tier === 'growth' || tier === 'business' || tier === 'scale') && (
          <circle
            cx={cx}
            cy={cy}
            r={15}
            fill="none"
            stroke={V7_CORE_CREAM}
            strokeWidth={1.05}
            strokeOpacity={0.55}
            strokeDasharray="2 3"
          />
        )}

        {/* Business+ 3rd orbit & nodes */}
        {(tier === 'business' || tier === 'scale') && (
          <>
            <circle cx={cx} cy={cy} r={19.5} fill="none" stroke={accentHex} strokeWidth={0.9} strokeOpacity={0.35} />
            <circle cx={cx} cy={cy - 15} r={2} fill={accentHex} />
            <circle cx={cx + 13} cy={cy + 7.5} r={2} fill={V7_CORE_CREAM} />
            <circle cx={cx - 13} cy={cy + 7.5} r={2} fill={V7_WARM_IVORY} />
          </>
        )}

        {/* Scale sovereign diamond frame */}
        {tier === 'scale' && (
          <polygon
            points={`${cx},${cy - 20} ${cx + 20},${cy} ${cx},${cy + 20} ${cx - 20},${cy}`}
            fill="none"
            stroke={V7_WARM_IVORY}
            strokeWidth={1}
            strokeOpacity={0.42}
          />
        )}

        {/* Center core spark */}
        <circle cx={cx} cy={cy} r={3.5} fill={accentHex} />
        <circle cx={cx} cy={cy} r={1.4} fill={V7_DARK_GROUND} />
      </svg>
    );
  }
);
V7PlanTierEmblem.displayName = 'V7PlanTierEmblem';
