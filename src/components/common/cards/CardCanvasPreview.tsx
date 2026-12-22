import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import '../../../lib/cards/fonts.css';
import '../../../lib/cards/cardStyles.css';
import {
  generateCardBarcodeSvg,
  generateCardQrSvg,
  getCardTemplateByKey,
  renderCard,
  resolveBrandColorForTemplate,
  type CardLocale,
  type CardLogoStyle,
  type CardTypographyPreset,
} from '../../../lib/cards';

export interface CardCanvasPreviewHandle {
  /**
   * Zero-re-render CSS custom property scrub for 60fps color picker drag.
   * Updates `--brand`, `--bd`, `--bl`, `--bi` directly on the card DOM root.
   */
  scrubBrandColor: (hex: string) => void;
}

export interface CardCanvasPreviewProps {
  templateKey: string;
  side: 'front' | 'back';
  brandHex: string;
  logoUrl?: string;
  logoHasTransparency?: boolean;
  logoEngraved?: boolean;
  businessName: string;
  clientName: string;
  cardNumber: string;
  kindLabel?: string;
  qrPayload: string;
  returnAddress?: string;
  returnPhone?: string;
  validUntil?: string;
  nfcFitted?: boolean;
  locale: CardLocale;
  baseLogoStyle?: CardLogoStyle;
  baseTypography?: CardTypographyPreset;
  baseUppercase?: boolean;
  showGuides?: boolean;
  showBleed?: boolean;
  /**
   * Target CSS width in px. Card scales uniformly from exact 296x187 design units.
   */
  widthPx?: number;
  /**
   * Enables IntersectionObserver lazy rendering (ideal for the 80-card picker grid).
   */
  lazy?: boolean;
  instanceId?: string;
  className?: string;
}

export const CardCanvasPreview = React.forwardRef<CardCanvasPreviewHandle, CardCanvasPreviewProps>(
  (
    {
      templateKey,
      side,
      brandHex,
      logoUrl,
      logoHasTransparency,
      logoEngraved,
      businessName,
      clientName,
      cardNumber,
      kindLabel,
      qrPayload,
      returnAddress,
      returnPhone,
      validUntil,
      nfcFitted = true,
      locale,
      baseLogoStyle,
      baseTypography,
      baseUppercase,
      showGuides = false,
      showBleed = false,
      widthPx = 296,
      lazy = false,
      instanceId,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [isVisible, setIsVisible] = useState(!lazy);

    useEffect(() => {
      if (!lazy) {
        setIsVisible(true);
        return;
      }
      const el = containerRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setIsVisible(true);
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setIsVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        { rootMargin: '120px' }
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [lazy]);

    useImperativeHandle(
      ref,
      () => ({
        scrubBrandColor: (nextHex: string) => {
          const host = containerRef.current;
          if (!host) return;
          const cardRoot = host.querySelector('.atrium-card-root') as HTMLElement | null;
          if (!cardRoot) return;
          const tpl = getCardTemplateByKey(templateKey);
          const evalColor = resolveBrandColorForTemplate(nextHex, tpl);
          cardRoot.style.setProperty('--brand', evalColor.brandEffectiveHex);
          cardRoot.style.setProperty('--bd', evalColor.darkShadeHex);
          cardRoot.style.setProperty('--bl', evalColor.lightTintHex);
          cardRoot.style.setProperty('--bi', evalColor.textOnBrandHex);
        },
      }),
      [templateKey]
    );

    const scale = widthPx / 296;
    const heightPx = Math.round(187 * scale);

    const rendered = useMemo(() => {
      if (!isVisible) return null;
      const qrSvg = side === 'front' ? generateCardQrSvg(qrPayload) : '';
      const barcodeSvg = side === 'back' ? generateCardBarcodeSvg(cardNumber) : undefined;
      return renderCard({
        templateKey,
        side,
        brandHex,
        logo: logoUrl
          ? {
              url: logoUrl,
              hasTransparency: logoHasTransparency,
              engraved: logoEngraved,
            }
          : null,
        businessName,
        clientName,
        clientNumber: cardNumber,
        kindLabel: kindLabel || 'CARTE CLIENT',
        validUntil,
        returnAddress,
        returnPhone,
        qrSvg,
        barcodeSvg,
        nfc: { fitted: nfcFitted },
        locale,
        baseLogoStyle,
        baseTypography,
        baseUppercase,
        showGuides,
        showBleed,
        instanceId,
      });
    }, [
      isVisible,
      templateKey,
      side,
      brandHex,
      logoUrl,
      logoHasTransparency,
      logoEngraved,
      businessName,
      clientName,
      cardNumber,
      kindLabel,
      validUntil,
      returnAddress,
      returnPhone,
      qrPayload,
      nfcFitted,
      locale,
      baseLogoStyle,
      baseTypography,
      baseUppercase,
      showGuides,
      showBleed,
      instanceId,
    ]);

    return (
      <div
        ref={containerRef}
        className={`relative select-none ${className}`}
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          flexShrink: 0,
        }}
      >
        {rendered ? (
          <div
            style={{
              width: '296px',
              height: '187px',
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />
        ) : (
          <div
            className="w-full h-full rounded-[11px] bg-stone-200/70 dark:bg-stone-800/60 animate-pulse"
            aria-hidden="true"
          />
        )}
      </div>
    );
  }
);

CardCanvasPreview.displayName = 'CardCanvasPreview';
