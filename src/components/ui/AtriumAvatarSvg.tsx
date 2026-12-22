import React, { useId } from 'react';
import {
  parseAvatarPresetId,
  type AvatarArchetypeId,
  type AvatarColorway,
} from './avatarPresets';

export interface AtriumAvatarSvgProps {
  presetId: string;
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Parameterized inline SVG emblem artwork grounded in Atrium's Constructivist Poster
 * geometry (#0E0B0A / #F1E9DC grounds, hard cast shadows, orbital rings, radial fans).
 * Crisp from 24px (TopBar) to 96px+ (Profile Hero). Zero external images, zero XSS risk.
 */
function renderArchetypeArtwork(archetype: AvatarArchetypeId, p: AvatarColorway): React.ReactNode {
  const { primary, secondary, ink, bg } = p;
  const shadow = '#000000';

  switch (archetype) {
    case 'strategist':
      return (
        <>
          <circle cx="50" cy="50" r="40" fill="none" stroke={primary} strokeWidth="2.5" opacity="0.45" />
          <circle cx="50" cy="50" r="30" fill="none" stroke={ink} strokeWidth="1.5" strokeDasharray="6 5" opacity="0.6" />
          {/* Monolith crown with hard cast shadow */}
          <polygon points="53,19 77,42 77,77 29,77 29,42" fill={shadow} opacity="0.45" />
          <polygon points="50,16 74,39 74,74 26,74 26,39" fill={ink} />
          <polygon points="50,16 74,39 50,39" fill={primary} />
          <rect x="36" y="45" width="28" height="20" fill={bg} />
          <circle cx="50" cy="55" r="7" fill={secondary === bg ? primary : secondary} />
          <rect x="26" y="70" width="48" height="5" fill={primary} />
        </>
      );

    case 'builder':
      return (
        <>
          <rect x="14" y="14" width="72" height="72" rx="14" fill="none" stroke={primary} strokeWidth="2" opacity="0.35" />
          {/* Isometric prism + cast shadow */}
          <polygon points="53,23 81,39 81,71 53,87 25,71 25,39" fill={shadow} opacity="0.45" />
          <polygon points="50,18 78,34 50,50 22,34" fill={secondary === bg ? ink : secondary} />
          <polygon points="22,34 50,50 50,82 22,66" fill={primary} />
          <polygon points="78,34 50,50 50,82 78,66" fill={ink} />
          <circle cx="50" cy="34" r="6" fill={bg} />
        </>
      );

    case 'architect':
      return (
        <>
          {/* Radial fan lines inspired by Expo '70 backdrop */}
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * Math.PI * 2) / 12 - Math.PI / 2;
            return (
              <line
                key={i}
                x1={50 + Math.cos(a) * 14}
                y1={50 + Math.sin(a) * 14}
                x2={50 + Math.cos(a) * 44}
                y2={50 + Math.sin(a) * 44}
                stroke={i % 2 === 0 ? primary : ink}
                strokeWidth={i % 2 === 0 ? 2.4 : 1.4}
                strokeOpacity={i % 2 === 0 ? 0.9 : 0.45}
                strokeLinecap="round"
              />
            );
          })}
          {/* Precision compass A-frame */}
          <polygon points="50,18 76,76 62,76 50,48 38,76 24,76" fill={ink} />
          <circle cx="50" cy="24" r="9" fill={primary} />
          <circle cx="50" cy="24" r="3.5" fill={bg} />
          <rect x="33" y="59" width="34" height="6" fill={secondary === bg ? primary : secondary} />
        </>
      );

    case 'pilot':
      return (
        <>
          {/* Orbital signal arcs */}
          <path d="M50 12 A38 38 0 1 1 15 35" fill="none" stroke={primary} strokeWidth="6" strokeLinecap="round" />
          <path d="M50 24 A26 26 0 1 0 74 59" fill="none" stroke={secondary === bg ? ink : secondary} strokeWidth="4" strokeLinecap="round" />
          {/* Forward chevron */}
          <polygon points="50,24 72,66 50,56 28,66" fill={ink} />
          <polygon points="50,24 50,56 72,66" fill={primary} />
          <circle cx="50" cy="48" r="5" fill={bg} />
        </>
      );

    case 'guardian':
      return (
        <>
          <polygon points="53,16 83,33 83,68 53,86 23,68 23,33" fill={shadow} opacity="0.45" />
          <polygon points="50,12 80,29 80,64 50,82 20,64 20,29" fill={primary} />
          <polygon points="50,21 71,33 71,59 50,71 29,59 29,33" fill={bg} />
          <polygon points="50,29 63,37 63,54 50,62 37,54 37,37" fill={ink} />
          <circle cx="50" cy="45.5" r="7" fill={secondary === bg ? primary : secondary} />
        </>
      );

    case 'analyst':
      return (
        <>
          {/* Quadrant grid */}
          <rect x="18" y="18" width="29" height="29" rx="5" fill={primary} />
          <rect x="53" y="18" width="29" height="29" rx="5" fill={ink} opacity="0.9" />
          <rect x="18" y="53" width="29" height="29" rx="5" fill={secondary === bg ? ink : secondary} opacity="0.92" />
          <rect x="53" y="53" width="29" height="29" rx="5" fill="none" stroke={primary} strokeWidth="4" />
          {/* Focal lens */}
          <circle cx="50" cy="50" r="19" fill={bg} />
          <circle cx="50" cy="50" r="11" fill={ink} />
          <circle cx="50" cy="50" r="5.5" fill={primary} />
        </>
      );

    case 'artisan':
      return (
        <>
          {/* 5-petal solar rosette inspired by REF_SYMBOL_M4 */}
          {[0, 1, 2, 3, 4].map((idx) => {
            const a = (idx * Math.PI * 2) / 5 - Math.PI / 2;
            const cx = 50 + Math.cos(a) * 21;
            const cy = 50 + Math.sin(a) * 21;
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="14" fill="none" stroke={idx % 2 === 0 ? primary : ink} strokeWidth="3.2" />
                <circle cx={cx} cy={cy} r="6.5" fill={idx % 2 === 0 ? secondary === bg ? ink : secondary : primary} />
              </g>
            );
          })}
          <circle cx="50" cy="50" r="14" fill={bg} />
          <circle cx="50" cy="50" r="8" fill={ink} />
        </>
      );

    case 'messenger':
      return (
        <>
          {/* Concentric orbit rings inspired by REF_SYMBOL_M0 */}
          <circle cx="50" cy="50" r="41" fill="none" stroke={primary} strokeWidth="2.4" opacity="0.9" />
          <circle cx="50" cy="50" r="32" fill="none" stroke={ink} strokeWidth="2" opacity="0.7" />
          <circle cx="50" cy="50" r="23" fill="none" stroke={secondary === bg ? primary : secondary} strokeWidth="2.4" />
          {/* Transit wave bar + nodes */}
          <polygon points="18,62 42,38 56,52 80,28 84,32 56,60 42,46 22,66" fill={ink} />
          <circle cx="81" cy="30" r="7.5" fill={primary} />
          <circle cx="20" cy="64" r="5.5" fill={secondary === bg ? ink : secondary} />
        </>
      );

    case 'navigator':
      return (
        <>
          {/* Twin interlocking discs inspired by REF_SYMBOL_M5 */}
          <circle cx="38" cy="50" r="26" fill="none" stroke={primary} strokeWidth="4.5" />
          <circle cx="62" cy="50" r="26" fill="none" stroke={ink} strokeWidth="4.5" opacity="0.9" />
          <circle cx="38" cy="50" r="14" fill={primary} opacity="0.88" />
          <circle cx="62" cy="50" r="14" fill={secondary === bg ? ink : secondary} opacity="0.92" />
          <rect x="46" y="16" width="8" height="68" rx="4" fill={bg} />
          <polygon points="50,18 59,46 50,41 41,46" fill={ink} />
          <circle cx="50" cy="50" r="6" fill={ink} />
        </>
      );

    case 'maestro':
      return (
        <>
          {/* Optical burst inspired by REF_SYMBOL_M1 */}
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i * Math.PI * 2) / 16;
            return (
              <line
                key={i}
                x1={50 + Math.cos(a) * 18}
                y1={50 + Math.sin(a) * 18}
                x2={50 + Math.cos(a) * (i % 2 === 0 ? 45 : 37)}
                y2={50 + Math.sin(a) * (i % 2 === 0 ? 45 : 37)}
                stroke={i % 2 === 0 ? primary : secondary === bg ? ink : secondary}
                strokeWidth={i % 2 === 0 ? 3.5 : 2}
                strokeLinecap="round"
              />
            );
          })}
          {/* Diamond core */}
          <polygon points="50,24 76,50 50,76 24,50" fill={ink} />
          <polygon points="50,34 66,50 50,66 34,50" fill={primary} />
          <circle cx="50" cy="50" r="6" fill={bg} />
        </>
      );

    case 'pioneer':
      return (
        <>
          {/* Diagonal Constructivist horizon bars */}
          <polygon points="0,68 100,22 100,38 0,84" fill={primary} />
          <polygon points="0,84 100,38 100,52 0,98" fill={secondary === bg ? ink : secondary} opacity="0.88" />
          <circle cx="38" cy="36" r="17" fill={ink} />
          <circle cx="38" cy="36" r="7.5" fill={bg} />
          <polygon points="71,62 84,84 58,84" fill={ink} />
        </>
      );

    case 'watcher':
      return (
        <>
          {/* Nested rounded frames inspired by REF_SYMBOL_M2 */}
          <rect x="14" y="20" width="72" height="60" rx="14" fill="none" stroke={primary} strokeWidth="3.2" />
          <rect x="24" y="28" width="52" height="44" rx="10" fill="none" stroke={ink} strokeWidth="2.4" opacity="0.7" />
          {/* Aperture eye */}
          <path d="M18 50 Q50 20 82 50 Q50 80 18 50 Z" fill={ink} />
          <circle cx="50" cy="50" r="14" fill={primary} />
          <circle cx="50" cy="50" r="7" fill={bg} />
          <circle cx="54" cy="46" r="3" fill={secondary === bg ? ink : secondary} />
        </>
      );
  }
}

export const AtriumAvatarSvg: React.FC<AtriumAvatarSvgProps> = ({
  presetId,
  size = 40,
  className = '',
  title,
}) => {
  const clipId = useId().replace(/:/g, '');
  const parsed = parseAvatarPresetId(presetId);

  if (!parsed) return null;

  const { archetype, palette } = parsed;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`shrink-0 select-none rounded-full block ${className}`}
      style={{ width: size, height: size }}
    >
      <defs>
        <clipPath id={`atrium-av-${clipId}`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={`url(#atrium-av-${clipId})`}>
        <rect x="0" y="0" width="100" height="100" fill={palette.bg} />
        {renderArchetypeArtwork(archetype, palette)}
        <circle
          cx="50"
          cy="50"
          r="48.5"
          fill="none"
          stroke={palette.ink}
          strokeOpacity="0.16"
          strokeWidth="3"
        />
      </g>
    </svg>
  );
};
