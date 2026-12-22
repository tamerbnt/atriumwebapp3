import type { CSSProperties, ReactNode, SVGAttributes } from 'react';
import {
  BRAND_COLORS,
  LOCKUP_METRICS,
  MARK_DIAMOND,
  MARK_PETALS,
  WORDMARK_LETTERS,
  WORDMARK_ORDER,
} from './atriumBrandData';

export type AtriumLogoVariant =
  | 'full'
  | 'horizontal'
  | 'stacked'
  | 'mark'
  | 'wordmark'
  | 'favicon';

export type AtriumLogoTone =
  | 'on-white'
  | 'on-black'
  | 'on-orange'
  | 'mono-black'
  | 'mono-white'
  | 'rail'
  | 'auto';

export interface AtriumLogoProps
  extends Omit<SVGAttributes<SVGSVGElement>, 'height' | 'width'> {
  /** 'full' | 'horizontal': mark + wordmark · 'stacked': vertical lockup · 'mark': 4-petal symbol · 'wordmark': lowercase wordmark · 'favicon': center diamond */
  variant?: AtriumLogoVariant;
  /** Colorway matching the background surface. Defaults to 'auto' (currentColor + #CF5A2E diamond). */
  tone?: AtriumLogoTone;
  /** Rendered height in px (width follows the artwork's exact proportions) */
  height?: number;
  /** Optional proportional width in px (used only when height is omitted) */
  width?: number;
  /** Adds official brand clear space around the lockup with transparent background */
  clearSpace?: boolean;
  /** Accessible name; default "Atrium" */
  title?: string;
}

function resolveToneColors(tone: AtriumLogoTone): { fg: string; accent: string } {
  switch (tone) {
    case 'on-white':
      return { fg: BRAND_COLORS.ink, accent: BRAND_COLORS.orange };
    case 'on-black':
      return { fg: BRAND_COLORS.paper, accent: BRAND_COLORS.orange };
    case 'on-orange':
      return { fg: BRAND_COLORS.ink, accent: BRAND_COLORS.paper };
    case 'mono-black':
      return { fg: BRAND_COLORS.ink, accent: BRAND_COLORS.ink };
    case 'mono-white':
      return { fg: BRAND_COLORS.paper, accent: BRAND_COLORS.paper };
    case 'rail':
      return { fg: 'var(--rail-ict, #FFFFFF)', accent: 'var(--logo, #F2793F)' };
    case 'auto':
    default:
      return { fg: 'currentColor', accent: BRAND_COLORS.orange };
  }
}

function renderMark(fg: string, accent: string, transform: string) {
  return (
    <g transform={transform}>
      {MARK_PETALS.map((d, idx) => (
        <path key={idx} d={d} fill={fg} />
      ))}
      <path d={MARK_DIAMOND} fill={accent} />
    </g>
  );
}

function renderWordmark(fg: string, accent: string, transform?: string) {
  const { iDotCenter, iDotScale } = LOCKUP_METRICS.horizontal;
  return (
    <g transform={transform}>
      {WORDMARK_ORDER.map((ch) => (
        <path key={ch} d={WORDMARK_LETTERS[ch]} fill={fg} />
      ))}
      <path
        d={MARK_DIAMOND}
        fill={accent}
        transform={`translate(${iDotCenter[0]} ${iDotCenter[1]}) scale(${iDotScale})`}
      />
    </g>
  );
}

/**
 * Official Atrium v1.0 vector logo — always transparent background, no filters or decorative fills.
 */
export function AtriumLogo({
  variant = 'horizontal',
  tone = 'auto',
  height,
  width,
  clearSpace = false,
  title = 'Atrium',
  style,
  ...rest
}: AtriumLogoProps) {
  const normalized = variant === 'full' ? 'horizontal' : variant;
  const spec = LOCKUP_METRICS[normalized];
  const aspect = spec.width / spec.height;

  const resolvedHeight =
    height !== undefined ? height : width !== undefined ? width / aspect : 26;
  const resolvedWidth =
    width !== undefined && height === undefined
      ? width
      : resolvedHeight * aspect;

  const { fg, accent } = resolveToneColors(tone);

  const clearPadPx =
    clearSpace && 'clearSpace' in spec
      ? (resolvedHeight * spec.clearSpace) / spec.height
      : 0;
  const padStyle: CSSProperties = clearSpace ? { padding: clearPadPx } : {};

  let content: ReactNode;
  if (normalized === 'mark') {
    const [cx, cy] = LOCKUP_METRICS.mark.center;
    content = renderMark(fg, accent, `translate(${cx} ${cy})`);
  } else if (normalized === 'wordmark') {
    content = renderWordmark(fg, accent);
  } else if (normalized === 'stacked') {
    const { markCenter, markScale, wordTranslate } = LOCKUP_METRICS.stacked;
    content = (
      <>
        {renderMark(
          fg,
          accent,
          `translate(${markCenter[0]} ${markCenter[1]}) scale(${markScale})`
        )}
        {renderWordmark(
          fg,
          accent,
          `translate(${wordTranslate[0]} ${wordTranslate[1]})`
        )}
      </>
    );
  } else if (normalized === 'favicon') {
    content = <path d={MARK_DIAMOND} fill={accent} />;
  } else {
    const [mx, my] = LOCKUP_METRICS.horizontal.markCenter;
    content = (
      <>
        {renderMark(fg, accent, `translate(${mx} ${my})`)}
        {renderWordmark(fg, accent)}
      </>
    );
  }

  const ariaLabel =
    normalized === 'mark'
      ? `${title} mark`
      : normalized === 'favicon'
        ? `${title} icon`
        : title;

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      data-icon-role="logo"
      data-logo-variant={normalized}
      viewBox={spec.viewBox}
      width={resolvedWidth}
      height={resolvedHeight}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        display: 'block',
        background: 'transparent',
        boxSizing: 'content-box',
        flexShrink: 0,
        ...padStyle,
        ...style,
      }}
      {...rest}
    >
      {content}
    </svg>
  );
}
