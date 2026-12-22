import React from 'react';
import type { SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import { RevealItem } from '../motion/RevealObserver';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { resolvePriceListCatalogItems } from '../resources/sectionDataResolver';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface PriceRowData {
  id?: string;
  title: string;
  meta?: string;
  priceLabel?: string;
  priceNumber?: number;
  currency?: string;
}

interface PriceListSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const PriceListSection: React.FC<PriceListSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const customRows = Array.isArray(ctx.customSections.priceRows)
    ? (ctx.customSections.priceRows as PriceRowData[])
    : [];

  const rows: PriceRowData[] =
    customRows.length > 0
      ? customRows
      : resolvePriceListCatalogItems(
          ctx.category,
          ctx.catalogItems.filter((item) => item.isVisible)
        ).map((item) => ({
            id: item.id,
            title: ctx.lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr,
            meta: ctx.lang === 'ar' ? item.descAr || item.descFr : item.descFr,
            priceNumber: item.priceOnRequest ? 0 : Math.round(item.priceCentimes / 100),
            currency: item.currency || 'DZD',
            priceLabel: item.priceOnRequest
              ? s.requestQuote
              : formatMoney(
                  Math.round(item.priceCentimes / 100),
                  item.currency || 'DZD',
                  ctx.lang
                ),
          }));

  if (rows.length === 0) {
    return (
      <SectionShell ctx={ctx} module={module}>
        {renderEmptyNotice(
          ctx.lang,
          s.emptySection,
          ctx.isEditorPreview
            ? {
                category: ctx.category,
                accentHex: ctx.accentHex,
                onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                onFillSample: ctx.onFillSectionSample
                  ? () => ctx.onFillSectionSample?.(module.kind, module.id)
                  : undefined,
              }
            : undefined
        )}
      </SectionShell>
    );
  }

  const isVolumeB2B =
    module.variant === 'volume_tiers' || ctx.category === 'trading_commercial';
  const hidePrices =
    !ctx.site.draftContent.showPrices ||
    (ctx.category === 'trading_commercial' &&
      ctx.site.tradeVariant === 'price_on_request');

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-cq-g2" style={{ gap: '16px' }}>
        {rows.map((row, idx) => {
          const baseNum = row.priceNumber || 0;
          const tier1 = hidePrices
            ? s.requestQuote
            : row.priceLabel ||
              formatMoney(baseNum, row.currency || 'DZD', ctx.lang);
          const tier2 =
            hidePrices || baseNum <= 0
              ? s.requestQuote
              : formatMoney(Math.round(baseNum * 0.9), row.currency || 'DZD', ctx.lang);
          const tier3 =
            hidePrices || baseNum <= 0
              ? s.requestQuote
              : formatMoney(Math.round(baseNum * 0.8), row.currency || 'DZD', ctx.lang);

          return (
            <RevealItem key={row.id || `${row.title}-${idx}`} staggerIndex={idx}>
              <button
                type="button"
                onClick={() => {
                  ctx.onOpenItemDetail({
                    kind: 'price_row',
                    id: row.id || row.title,
                    title: row.title,
                    description: row.meta,
                    priceLabel: tier1,
                    tiers: isVolumeB2B
                      ? [
                          { label: '1–9', price: tier1 },
                          { label: '10–49', price: tier2 },
                          { label: '50+', price: tier3 },
                        ]
                      : undefined,
                    svgHtml: generateCardMotifSvg(idx % 6, ctx.accentHex),
                  });
                }}
                className="k4 w-full h-full flex items-center justify-between gap-4 text-start cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="atr-card-title">{row.title}</h3>
                  {row.meta && (
                    <div
                      className="text-xs mt-1 leading-relaxed"
                      style={{ color: 'var(--mod-muted, #4A443E)' }}
                    >
                      {row.meta}
                    </div>
                  )}
                  {isVolumeB2B && (
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-semibold tabular-nums">
                      <span>1–9: {tier1}</span>
                      <span style={{ color: 'var(--a)' }}>10–49: {tier2}</span>
                      <span style={{ color: 'var(--a)' }}>50+: {tier3}</span>
                    </div>
                  )}
                </div>

                {!isVolumeB2B && (
                  <div
                    className="text-xl font-bold tabular-nums shrink-0"
                    style={{
                      fontFamily: ctx.isRtl
                        ? "'Cairo', sans-serif"
                        : "'Barlow Condensed', sans-serif",
                      color: 'var(--a)',
                    }}
                  >
                    {tier1}
                  </div>
                )}
              </button>
            </RevealItem>
          );
        })}
      </div>
    </SectionShell>
  );
};
