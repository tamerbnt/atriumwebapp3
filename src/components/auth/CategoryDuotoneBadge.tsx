import React from 'react';
import type { BusinessCategory } from '../../types/index';
import { CATEGORY_ACCENT_HEX } from '../../guide/emblems/v7NativeEmblems';

export interface CategoryDuotoneBadgeProps {
  category: BusinessCategory;
  selected?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

// Darkened WCAG-friendly primary stroke colors paired with each curated CATEGORY_ACCENT_HEX
const STROKE_INK_MAP: Record<BusinessCategory, string> = {
  membership_session: '#B83B1A',
  appointment_service: '#8733A3',
  pos_inventory: '#B35D0B',
  project_milestone: '#1E64A8',
  rental_booking: '#9C6809',
  education_cohort: '#277D43',
  freelance_solo: '#245FA8',
  trading_commercial: '#A85610',
  medical_clinic: '#177C5C',
  auto_garage: '#B42E16',
  real_estate: '#946110',
  manufacturing_production: '#22659C',
  legal_accounting: '#60389F',
  logistics_delivery: '#147188',
  construction_contractor: '#B04114',
  agriculture_farming: '#3E7B21',
};

function renderDuotoneGlyph(category: BusinessCategory, stroke: string, accent: string): React.ReactNode {
  switch (category) {
    case 'membership_session':
      // Dumbbell with filled weighted plates + pulse accent
      return (
        <>
          <rect x="2.5" y="8" width="3.5" height="8" rx="1.2" fill={accent} fillOpacity="0.28" stroke={stroke} strokeWidth="1.75" />
          <rect x="18" y="8" width="3.5" height="8" rx="1.2" fill={accent} fillOpacity="0.28" stroke={stroke} strokeWidth="1.75" />
          <rect x="6" y="6" width="2.8" height="12" rx="1" fill={accent} fillOpacity="0.18" stroke={stroke} strokeWidth="1.65" />
          <rect x="15.2" y="6" width="2.8" height="12" rx="1" fill={accent} fillOpacity="0.18" stroke={stroke} strokeWidth="1.65" />
          <line x1="8.8" y1="12" x2="15.2" y2="12" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M10.2 12l1-1.9 1.2 3.8 1-1.9" stroke={accent} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'appointment_service':
      // Precision salon shears with subtle sparkle star
      return (
        <>
          <circle cx="6.5" cy="7" r="2.75" fill={accent} fillOpacity="0.26" stroke={stroke} strokeWidth="1.75" />
          <circle cx="6.5" cy="17" r="2.75" fill={accent} fillOpacity="0.26" stroke={stroke} strokeWidth="1.75" />
          <path d="M8.8 8.6L19.5 16.5" stroke={stroke} strokeWidth="1.85" strokeLinecap="round" />
          <path d="M8.8 15.4L19.5 7.5" stroke={stroke} strokeWidth="1.85" strokeLinecap="round" />
          <path d="M19 3.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill={accent} fillOpacity="0.85" />
        </>
      );

    case 'pos_inventory':
      // Serving cloche dome with warm tray base + steam wisps
      return (
        <>
          <path d="M4.5 15.5a7.5 7.5 0 0 1 15 0z" fill={accent} fillOpacity="0.26" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="12" cy="6.6" r="1.35" fill={accent} fillOpacity="0.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="2.75" y1="18.2" x2="21.25" y2="18.2" stroke={stroke} strokeWidth="1.95" strokeLinecap="round" />
          <line x1="4" y1="15.5" x2="20" y2="15.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8.2 3.2c-.5.9-.5 1.6 0 2.3M15.8 3.2c-.5.9-.5 1.6 0 2.3" stroke={accent} strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </>
      );

    case 'project_milestone':
      // Layered proofing frame & precision pen nib
      return (
        <>
          <rect x="3.5" y="4" width="14" height="14" rx="2.5" fill={accent} fillOpacity="0.2" stroke={stroke} strokeWidth="1.75" />
          <path d="M7.5 8.5h6M7.5 12h3.5" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M12.5 20.5l2.2-6.2 5.1-2.6-2.6 5.1z" fill={accent} fillOpacity="0.38" stroke={stroke} strokeWidth="1.65" strokeLinejoin="round" />
          <circle cx="16.8" cy="14.6" r="0.9" fill={stroke} />
        </>
      );

    case 'rental_booking':
      // Calendar time-slot anchored by a sleek key fob
      return (
        <>
          <rect x="3" y="5.5" width="15" height="14" rx="2.5" fill={accent} fillOpacity="0.18" stroke={stroke} strokeWidth="1.75" />
          <path d="M3 9.5h15" stroke={stroke} strokeWidth="1.65" />
          <path d="M7 3.5v3.2M14 3.5v3.2" stroke={stroke} strokeWidth="1.85" strokeLinecap="round" />
          <circle cx="16.8" cy="16.2" r="3.4" fill="#FFFFFF" fillOpacity="0.88" stroke={stroke} strokeWidth="1.7" />
          <circle cx="16.8" cy="16.2" r="1.4" fill={accent} fillOpacity="0.7" />
          <path d="M19.2 18.6l2.3 2.3M20.2 19.6l1.1-1.1" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
        </>
      );

    case 'education_cohort':
      // Graduation cap with filled mortarboard & certificate tassel
      return (
        <>
          <path d="M2.5 9.8L12 5l9.5 4.8L12 14.6z" fill={accent} fillOpacity="0.28" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M6.5 12v4.8c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7V12" fill={accent} fillOpacity="0.16" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M21 10.2v5.4" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="21" cy="16.4" r="1.2" fill={accent} stroke={stroke} strokeWidth="1.2" />
        </>
      );

    case 'freelance_solo':
      // Sleek briefcase with timer arc corner
      return (
        <>
          <rect x="3" y="8" width="18" height="12" rx="2.6" fill={accent} fillOpacity="0.22" stroke={stroke} strokeWidth="1.8" />
          <path d="M8.5 8V6a1.8 1.8 0 0 1 1.8-1.8h3.4A1.8 1.8 0 0 1 15.5 6v2" stroke={stroke} strokeWidth="1.75" fill="none" />
          <path d="M3 12.6c2.6 1.5 5.8 2.2 9 2.2s6.4-.7 9-2.2" stroke={stroke} strokeWidth="1.5" fill="none" />
          <rect x="10.2" y="12.2" width="3.6" height="2.8" rx="0.8" fill={accent} fillOpacity="0.55" stroke={stroke} strokeWidth="1.4" />
        </>
      );

    case 'trading_commercial':
      // Stacked B2B warehouse crates with flow arrow
      return (
        <>
          <path d="M4 13.5l5-2.6 5 2.6v5.2l-5 2.6-5-2.6z" fill={accent} fillOpacity="0.26" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M4 13.5l5 2.6 5-2.6M9 16.1v5.2" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" fill="none" />
          <path d="M10.5 6.8l4.8-2.4 4.7 2.4v4.7l-4.7 2.4-4.8-2.4z" fill={accent} fillOpacity="0.16" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M10.5 6.8l4.8 2.4 4.7-2.4M15.3 9.2v4.7" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'medical_clinic':
      // Stethoscope curving cleanly beside medical cross badge
      return (
        <>
          <path d="M5 4v5a4 4 0 0 0 8 0V4" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M4 4h2.2M11.8 4H14" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9 13v2.4a4.6 4.6 0 0 0 9.2 0v-2" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <circle cx="18.2" cy="11.2" r="2.3" fill={accent} fillOpacity="0.34" stroke={stroke} strokeWidth="1.7" />
          <path d="M18.2 10.1v2.2M17.1 11.2h2.2" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M16.2 4.8h4M18.2 2.8v4" stroke={accent} strokeWidth="1.65" strokeLinecap="round" />
        </>
      );

    case 'auto_garage':
      // Precision wrench paired with mechanical gear
      return (
        <>
          <circle cx="15.8" cy="15.8" r="4.3" fill={accent} fillOpacity="0.24" stroke={stroke} strokeWidth="1.7" />
          <circle cx="15.8" cy="15.8" r="1.65" fill="#FFFFFF" stroke={stroke} strokeWidth="1.45" />
          <path d="M15.8 10.2v1.3M15.8 20.1v1.3M10.2 15.8h1.3M20.1 15.8h1.3" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11.2 10.6L6.6 15.2a2.2 2.2 0 1 1-3.1-3.1l4.6-4.6a3.6 3.6 0 0 1 4.4-4.1l-2 2 1.7 1.7 2-2a3.6 3.6 0 0 1-3 5.5z" fill={accent} fillOpacity="0.28" stroke={stroke} strokeWidth="1.65" strokeLinejoin="round" />
        </>
      );

    case 'real_estate':
      // Architectural house facade with warm arched doorway
      return (
        <>
          <path d="M3.5 11.2L12 4.2l8.5 7v8.6a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" fill={accent} fillOpacity="0.2" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M2.2 11.8L12 3.8l9.8 8" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M9.5 21.3v-5.2a2.5 2.5 0 0 1 5 0v5.2" fill={accent} fillOpacity="0.42" stroke={stroke} strokeWidth="1.65" />
          <rect x="15.8" y="10.8" width="2.4" height="2.4" rx="0.5" fill={accent} fillOpacity="0.45" />
        </>
      );

    case 'manufacturing_production':
      // Sawtooth industrial factory roof with precision gear
      return (
        <>
          <path d="M3 20.2V10.5l5.5 3.4V10.5l5.5 3.4V7.5l7 4.2v8.5z" fill={accent} fillOpacity="0.22" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" />
          <rect x="6" y="16.2" width="2.6" height="4" rx="0.5" fill={accent} fillOpacity="0.38" stroke={stroke} strokeWidth="1.4" />
          <rect x="11.2" y="16.2" width="2.6" height="2.4" rx="0.4" fill="#FFFFFF" stroke={stroke} strokeWidth="1.4" />
          <path d="M16.2 7.2h1.5V4.3h2.1v4.4" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M18.8 14.2a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2z" fill={accent} fillOpacity="0.5" stroke={stroke} strokeWidth="1.4" />
        </>
      );

    case 'legal_accounting':
      // Balanced scales of justice on solid plinth
      return (
        <>
          <line x1="12" y1="4" x2="12" y2="19.5" stroke={stroke} strokeWidth="1.85" strokeLinecap="round" />
          <line x1="5" y1="7" x2="19" y2="7" stroke={stroke} strokeWidth="1.85" strokeLinecap="round" />
          <path d="M5.5 7L3 13a3 3 0 0 0 5 0z" fill={accent} fillOpacity="0.3" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M18.5 7L16 13a3 3 0 0 0 5 0z" fill={accent} fillOpacity="0.3" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M8 19.5h8" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="12" cy="5.2" r="1.4" fill={accent} fillOpacity="0.7" stroke={stroke} strokeWidth="1.2" />
        </>
      );

    case 'logistics_delivery':
      // Courier parcel box with crisp route/motion lines
      return (
        <>
          <path d="M7.5 8.2l6.2-3.4 6.3 3.4v7.6l-6.3 3.4-6.2-3.4z" fill={accent} fillOpacity="0.24" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M7.5 8.2l6.2 3.3 6.3-3.3M13.7 11.5v7.7" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" fill="none" />
          <path d="M10.6 6.5l6.2 3.3" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M2.5 10h3M1.8 13.5h3.7M3.2 17h2.3" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );

    case 'construction_contractor':
      // Structural safety hard hat with brim & crown ridge
      return (
        <>
          <path d="M4.5 15.2a7.5 7.5 0 0 1 15 0v1.2h-15z" fill={accent} fillOpacity="0.28" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M10.2 14.8V6.2a1.8 1.8 0 0 1 3.6 0v8.6" fill={accent} fillOpacity="0.32" stroke={stroke} strokeWidth="1.65" />
          <line x1="2.5" y1="16.8" x2="21.5" y2="16.8" stroke={stroke} strokeWidth="2.05" strokeLinecap="round" />
          <path d="M7 10.6c-.9.8-1.4 1.9-1.6 3.1" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" fill="none" />
        </>
      );

    case 'agriculture_farming':
      // Botanical sprout leaf paired with sunlit water droplet
      return (
        <>
          <path d="M12 20.5V11" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M12 13.5C12 8.2 7.5 5 3.8 5.2c0 4.6 3.2 8.3 8.2 8.3z" fill={accent} fillOpacity="0.32" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 11.8c0-4.5 3.9-7.4 7.7-7.2 0 4.2-3 7.2-7.7 7.2z" fill={accent} fillOpacity="0.18" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M17.8 13.8s2.6 2.8 2.6 4.4a2.6 2.6 0 0 1-5.2 0c0-1.6 2.6-4.4 2.6-4.4z" fill={accent} fillOpacity="0.45" stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <line x1="7.5" y1="20.5" x2="16.5" y2="20.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
  }
}

/**
 * CategoryDuotoneBadge
 *
 * Rich duotone vector icon inside a soft tinted rounded tile using each
 * vertical's curated brand accent hue. Zero external dependencies, crisp at
 * any DPI, high-contrast WCAG-safe stroke inks, and zero decorative blur/pulse.
 */
export const CategoryDuotoneBadge: React.FC<CategoryDuotoneBadgeProps> = ({
  category,
  selected = false,
  size = 'md',
  className = '',
}) => {
  const accent = CATEGORY_ACCENT_HEX[category] || '#C9461F';
  const stroke = STROKE_INK_MAP[category] || '#8F3116';
  const boxCls = size === 'sm' ? 'w-[38px] h-[38px] rounded-[11px]' : 'w-[44px] h-[44px] rounded-[12px]';
  const svgSize = size === 'sm' ? 20 : 24;

  return (
    <div
      data-testid={`cat-duotone-badge-${category}`}
      aria-hidden="true"
      className={`${boxCls} inline-flex items-center justify-center shrink-0 border transition-[background-color,border-color,transform] duration-150 ${className}`}
      style={{
        backgroundColor: selected ? `${accent}26` : `${accent}18`,
        borderColor: selected ? `${accent}55` : `${accent}2E`,
      }}
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        {renderDuotoneGlyph(category, stroke, accent)}
      </svg>
    </div>
  );
};
