import React, { useEffect, useState } from 'react';
import {
  DEFAULT_ATRIUM_BRAND_HEX,
  computeBusinessMonogram,
  isSafeLogoUrl,
  normalizeHex,
  pickTextOnBrand,
} from '../../lib/cards';

export interface BusinessBrandTileProps {
  name: string;
  logoUrl?: string | null;
  accentHex?: string | null;
  logoHasTransparency?: boolean;
  forceMonogram?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BusinessBrandTileProps['size']>, { box: string; font: string; radius: string; pad: string }> = {
  xs: { box: 'w-6 h-6', font: 'text-[10px]', radius: 'rounded-[7px]', pad: 'p-[3px]' },
  sm: { box: 'w-7 h-7', font: 'text-[11px]', radius: 'rounded-[8px]', pad: 'p-[3.5px]' },
  md: { box: 'w-9 h-9', font: 'text-[13px]', radius: 'rounded-[10px]', pad: 'p-[4px]' },
  lg: { box: 'w-[52px] h-[52px]', font: 'text-[17px]', radius: 'rounded-[14px]', pad: 'p-1.5' },
};

export const BusinessBrandTile: React.FC<BusinessBrandTileProps> = ({
  name,
  logoUrl,
  accentHex,
  logoHasTransparency,
  forceMonogram = false,
  size = 'sm',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const cleanAccent = normalizeHex(accentHex, DEFAULT_ATRIUM_BRAND_HEX);
  const { textHex } = pickTextOnBrand(cleanAccent);
  const monogram = computeBusinessMonogram(name || 'AT');
  const showLogo = Boolean(!forceMonogram && !imgFailed && isSafeLogoUrl(logoUrl));
  const dims = SIZE_MAP[size];

  const bg = showLogo ? (logoHasTransparency ? cleanAccent : '#FFFFFF') : cleanAccent;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden select-none shadow-[inset_0_0_0_1px_rgba(17,15,13,0.12)] ${dims.box} ${dims.radius} ${className}`}
      style={{
        backgroundColor: bg,
        color: textHex,
      }}
      aria-hidden="true"
    >
      {showLogo ? (
        <img
          src={logoUrl!}
          alt=""
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-contain ${dims.pad}`}
        />
      ) : (
        <span className={`font-bold tracking-[0.03em] leading-none uppercase ${dims.font}`}>
          {monogram}
        </span>
      )}
    </span>
  );
};
