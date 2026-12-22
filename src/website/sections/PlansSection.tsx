import React, { useState } from 'react';
import type { SiteModuleConfig } from '../../types';
import { generateCardMotifSvg } from '../illustrations/generator';
import { RevealItem } from '../motion/RevealObserver';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { resolvePlansData } from '../resources/sectionDataResolver';
import {
  ensureAccessibleAccent,
  ensureAccessibleInk,
  PDF_DARK_ANCHOR_BG,
} from '../resources/themePresets';
import { renderEmptyNotice, SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface CustomPlanItem {
  id?: string;
  title: string;
  price: number;
  yearlyPrice?: number;
  currency?: string;
  perks?: string[];
  highlighted?: boolean;
}

interface PlansSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const PlansSection: React.FC<PlansSectionProps> = ({ ctx, module }) => {
  const s = getWebsiteStrings(ctx.lang);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const visibleCatalog = ctx.catalogItems.filter((item) => item.isVisible);
  const catalogPlans: CustomPlanItem[] = resolvePlansData({
    category: ctx.category,
    customSections: ctx.customSections,
    visibleCatalog,
    lang: ctx.lang,
    defaultCurrency: 'DZD',
  });
  const hasYearlyPricing = catalogPlans.some(
    (p) => typeof p.yearlyPrice === 'number' && p.yearlyPrice > 0
  );
  const monthlyLabel =
    ctx.lang === 'ar' ? 'شهري' : ctx.lang === 'en' ? 'Monthly' : 'Mensuel';
  const yearlyLabel =
    ctx.lang === 'ar' ? 'سنوي' : ctx.lang === 'en' ? 'Yearly' : 'Annuel';
  const perMonthSuffix =
    ctx.lang === 'ar' ? '/شهر' : ctx.lang === 'en' ? '/mo' : '/mois';
  const perYearSuffix =
    ctx.lang === 'ar' ? '/سنة' : ctx.lang === 'en' ? '/yr' : '/an';

  if (catalogPlans.length === 0) {
    return (
      <SectionShell ctx={ctx} module={module}>
        {renderEmptyNotice(
          ctx.lang,
          s.emptySection,
          ctx.isEditorPreview
            ? {
                onAddFirst: () => ctx.onJumpToCatalog?.(module.kind, module.id),
                onFillSample: ctx.onFillSectionSample
                  ? () => ctx.onFillSectionSample?.(module.kind, module.id)
                  : undefined,
                category: ctx.category,
                accentHex: ctx.accentHex,
              }
            : undefined
        )}
      </SectionShell>
    );
  }

  const colsCls =
    catalogPlans.length === 1
      ? 'grid grid-cols-1 max-w-md gap-6'
      : catalogPlans.length === 2
        ? 'atr-cq-g2'
        : catalogPlans.length === 4
          ? 'atr-cq-g4'
          : 'atr-cq-g3';

  const darkAccent = ensureAccessibleAccent(ctx.accentHex, PDF_DARK_ANCHOR_BG);
  const darkAccentFg = ensureAccessibleInk(darkAccent);

  return (
    <SectionShell ctx={ctx} module={module}>
      {hasYearlyPricing && ctx.site.draftContent.showPrices && (
        <div className="flex justify-center mb-6">
          <div
            className="inline-flex items-center p-1 rounded-[8px] border"
            style={{
              borderColor: 'var(--mod-line, #E4DCD5)',
              backgroundColor: 'var(--mod-card-bg, #FFFFFF)',
            }}
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider rounded-[6px] transition-colors cursor-pointer"
              style={
                billingCycle === 'monthly'
                  ? { backgroundColor: 'var(--a)', color: 'var(--a-fg, #FFFFFF)' }
                  : { color: 'var(--mod-muted, #4A443E)' }
              }
            >
              {monthlyLabel}
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider rounded-[6px] transition-colors cursor-pointer"
              style={
                billingCycle === 'yearly'
                  ? { backgroundColor: 'var(--a)', color: 'var(--a-fg, #FFFFFF)' }
                  : { color: 'var(--mod-muted, #4A443E)' }
              }
            >
              {yearlyLabel}
            </button>
          </div>
        </div>
      )}
      <div className={colsCls}>
        {catalogPlans.map((plan, idx) => {
          const isFeatured = Boolean(plan.highlighted ?? idx === 1);
          const useYearly =
            billingCycle === 'yearly' &&
            typeof plan.yearlyPrice === 'number' &&
            plan.yearlyPrice > 0;
          const activePrice = useYearly ? plan.yearlyPrice! : plan.price;
          const displayPrice =
            !ctx.site.draftContent.showPrices || activePrice <= 0
              ? null
              : `${formatMoney(activePrice, plan.currency || 'DZD', ctx.lang)}${
                  hasYearlyPricing
                    ? useYearly
                      ? perYearSuffix
                      : perMonthSuffix
                    : ''
                }`;

          const openDetail = () => {
            ctx.onOpenItemDetail({
              kind: 'plan',
              id: plan.id || plan.title,
              title: plan.title,
              priceLabel: displayPrice,
              perks: plan.perks || [],
              featured: isFeatured,
              svgHtml: generateCardMotifSvg(idx % 6, isFeatured ? darkAccent : ctx.accentHex),
            });
          };

          const cardStyle: React.CSSProperties = {
            backgroundColor: isFeatured ? PDF_DARK_ANCHOR_BG : undefined,
            color: isFeatured ? '#FFFFFF' : undefined,
            borderColor: isFeatured ? PDF_DARK_ANCHOR_BG : 'var(--mod-line, #E4DCD5)',
            borderWidth: '1.5px',
            ...(isFeatured
              ? ({
                  '--a': darkAccent,
                  '--a-fg': darkAccentFg,
                  '--mod-fg': '#FFFFFF',
                  '--mod-muted': '#D6CEC6',
                } as React.CSSProperties)
              : {}),
          };

          return (
            <RevealItem key={plan.id || `${plan.title}-${idx}`} staggerIndex={idx}>
              <article
                onClick={openDetail}
                className="k4 h-full flex flex-col justify-between gap-6 text-start cursor-pointer"
                style={cardStyle}
              >
                <div className="space-y-4">
                  <h3
                    className="text-2xl font-bold uppercase tracking-wide"
                    style={{
                      fontFamily: ctx.isRtl
                        ? "'Cairo', sans-serif"
                        : "'Barlow Condensed', sans-serif",
                      color: isFeatured ? '#FFFFFF' : undefined,
                    }}
                  >
                    {plan.title}
                  </h3>

                  {displayPrice && (
                    <div
                      className="text-4xl font-bold tabular-nums"
                      style={{
                        fontFamily: ctx.isRtl
                          ? "'Cairo', sans-serif"
                          : "'Barlow Condensed', sans-serif",
                        color: 'var(--a)',
                      }}
                    >
                      {displayPrice}
                    </div>
                  )}

                  {plan.perks && plan.perks.length > 0 && (
                    <ul
                      className="space-y-2.5 pt-3 border-t"
                      style={{
                        borderColor: isFeatured
                          ? 'rgba(255, 255, 255, 0.14)'
                          : 'var(--mod-line, #E4DCD5)',
                      }}
                    >
                      {plan.perks.map((perk, pIdx) => (
                        <li
                          key={pIdx}
                          className="flex items-start gap-2.5 text-sm"
                          style={{
                            color: isFeatured
                              ? 'rgba(255, 255, 255, 0.88)'
                              : 'var(--mod-muted, #4A443E)',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-[1.5px] shrink-0 mt-1.5"
                            style={{ backgroundColor: 'var(--a)' }}
                          />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  className={`btn b1 w-full ${isFeatured ? 'inv' : 'gh'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    ctx.onTriggerConversion({
                      itemId: plan.id || plan.title,
                      itemTitle: plan.title,
                      modalTitle: plan.title,
                    });
                  }}
                >
                  {s.choose}
                </button>
              </article>
            </RevealItem>
          );
        })}
      </div>
    </SectionShell>
  );
};
