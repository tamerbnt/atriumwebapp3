import React from 'react';
import type { BusinessCategory, SiteModuleConfig, WebsiteLanguage } from '../../types';
import { getWebsiteStrings } from '../resources/i18n';
import { resolveModuleSurface } from '../resources/themePresets';
import { pickModuleHeader, type SiteRenderContext } from './types';

export interface SectionShellProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
  hideHeader?: boolean;
  children: React.ReactNode;
}

export const SectionShell: React.FC<SectionShellProps> = ({
  ctx,
  module,
  hideHeader = false,
  children,
}) => {
  const hdr = pickModuleHeader(module, ctx.lang);
  const surface = resolveModuleSurface(
    ctx.globalBackground,
    module.backgroundStyle || 'inherit',
    ctx.accentHex
  );

  const style: React.CSSProperties = {
    backgroundColor: surface.bg,
    color: surface.fg,
    ['--a' as string]: surface.accent,
    ['--a-fg' as string]: surface.accentFg,
    ['--mod-bg' as string]: surface.bg,
    ['--mod-fg' as string]: surface.fg,
    ['--mod-muted' as string]: surface.muted,
    ['--mod-card-bg' as string]: surface.cardBg,
    ['--mod-line' as string]: surface.line,
  };

  return (
    <section
      id={module.id}
      data-section-kind={module.kind}
      data-density={module.density || 'comfortable'}
      data-bg-style={module.backgroundStyle || 'inherit'}
      className="atr-sec w-full"
      style={style}
    >
      <div className="atr-pad">
        {!hideHeader && (hdr.eyebrow || hdr.heading || hdr.subtitle) && (
          <header className="mb-8 space-y-2 text-start max-w-2xl">
            {hdr.eyebrow && <span className="atr-cap">{hdr.eyebrow}</span>}
            {hdr.heading && <h2 className="atr-sec-title">{hdr.heading}</h2>}
            {hdr.subtitle && (
              <p
                className="text-[15px] leading-relaxed"
                style={{ color: 'var(--mod-muted, #4A443E)' }}
              >
                {hdr.subtitle}
              </p>
            )}
          </header>
        )}
        {children}
      </div>
    </section>
  );
};

export interface EmptyNoticeOptions {
  onAddFirst?: () => void;
  onFillSample?: () => void;
  category?: BusinessCategory;
  accentHex?: string;
}

export function renderEmptyNotice(
  lang: WebsiteLanguage,
  message: string,
  editorOptions?: EmptyNoticeOptions
): React.ReactElement {
  const s = getWebsiteStrings(lang);
  return (
    <div
      data-empty-section="true"
      className="rounded-[12px] border border-dashed px-5 py-7 text-center space-y-3"
      style={{
        borderColor: 'var(--mod-line, #E4DCD5)',
        color: 'var(--mod-muted, #4A443E)',
      }}
    >
      <p className="text-sm font-medium">{message}</p>
      {editorOptions && (editorOptions.onAddFirst || editorOptions.onFillSample) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {editorOptions.onAddFirst && (
            <button
              type="button"
              className="btn b1 sm"
              onClick={editorOptions.onAddFirst}
            >
              {s.addFirstItem}
            </button>
          )}
          {editorOptions.onFillSample && (
            <button
              type="button"
              className="btn gh sm"
              onClick={editorOptions.onFillSample}
            >
              {s.fillSectionSample}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
