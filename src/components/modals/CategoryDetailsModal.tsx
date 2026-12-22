import React, { useMemo } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import type { BusinessCategory, SupportedLanguage } from '../../types/index';
import { KineticModalShell, useRetainedModalValue } from '../ui/kinetic/KineticModalShell';
import { V7ModalHaloArtwork } from '../common/V7MembershipArtwork';
import { CATEGORY_EMBLEM_SPECS } from '../../guide/emblems/v7NativeEmblems';
import { CATEGORY_SECTOR_CONTEXT } from '../screens/settings/moduleCatalogContext';
import {
  CORE_MODULE_DEFS_BY_CATEGORY,
  getConfigurableModulesForCategory,
} from '../../utils/categoryCapabilities';
import { FULL_16_VERTICAL_CATALOG } from '../../utils/businessMapping';
import { isTradeComingSoon } from '../../utils/tradePresets';
import { AtriumButton } from '../ui/AtriumButton';

export interface CategoryDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExited?: () => void;
  category: BusinessCategory | null;
  isSelectedCategory?: boolean;
  isRecommendedCategory?: boolean;
  onSelectAndContinue: (category: BusinessCategory) => void;
  language: SupportedLanguage;
}

export const CategoryDetailsModal: React.FC<CategoryDetailsModalProps> = ({
  isOpen,
  onClose,
  onExited,
  category,
  isSelectedCategory = false,
  isRecommendedCategory = false,
  onSelectAndContinue,
  language,
}) => {
  const displayCategory = useRetainedModalValue(isOpen && category ? category : null);
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const details = useMemo(() => {
    if (!displayCategory) return null;
    const emblemSpec = CATEGORY_EMBLEM_SPECS[displayCategory];
    const sectorContext = CATEGORY_SECTOR_CONTEXT[displayCategory];
    const coreModules = CORE_MODULE_DEFS_BY_CATEGORY[displayCategory] || [];
    const configurable = getConfigurableModulesForCategory(displayCategory);
    const addonModules = [
      ...configurable.verticalPacks,
      ...configurable.crossApp,
      ...configurable.channels,
    ];
    const supportedTrades = FULL_16_VERTICAL_CATALOG.filter(
      (t) => t.category === displayCategory
    );

    return {
      emblemSpec,
      sectorContext,
      coreModules,
      addonModules,
      supportedTrades,
    };
  }, [displayCategory]);

  return (
    <KineticModalShell
      isOpen={isOpen && Boolean(category)}
      onClose={onClose}
      onExited={onExited}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[9992]"
      scrimClassName="bg-black/75"
    >
      {displayCategory && details && (
        <div
          data-testid="category-details-modal"
          data-category={displayCategory}
          data-pal="default"
          data-theme="dark"
          data-mode="dark"
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          style={{ '--sq-stroke': 'var(--hero-line)' } as React.CSSProperties}
          className="relative w-full max-h-[90dvh] rounded-[var(--r-panel,28px)] bg-[var(--hero)] text-[var(--hero-t)] flex flex-col overflow-hidden"
        >
          {/* V7 Obsidian Illustrated Header */}
          <div className="relative shrink-0 overflow-hidden border-b border-[var(--hero-line)]">
            <V7ModalHaloArtwork
              category={displayCategory}
              accentHex={details.emblemSpec.accentHex}
              haloPalette={details.emblemSpec.palette}
              isRtl={isAr}
              className="h-[176px] sm:h-[208px] w-full"
            />

            <button
              type="button"
              data-no-liquid="true"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق النافذة' : isFr ? 'Fermer la fenêtre' : 'Close modal'}
              className="absolute top-4 end-4 z-20 w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full grid place-items-center bg-black/55 hover:bg-white/15 border border-white/15 text-[var(--hero-m)] hover:text-[var(--hero-t)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>

            <div className="relative z-10 -mt-12 px-[var(--modal-pad,24px)] pb-[var(--s4,16px)] flex flex-col gap-[var(--s1,4px)]">
              <div className="flex flex-wrap items-center gap-[var(--s2,8px)] t-small uppercase tracking-[0.08em]">
                <span
                  className="font-semibold"
                  style={{ color: details.emblemSpec.accentHex }}
                >
                  {isAr ? 'نظرة شاملة على القطاع' : isFr ? 'Architecture métier' : 'Vertical Blueprint'}
                </span>
                {isRecommendedCategory && (
                  <>
                    <span aria-hidden="true" className="opacity-40">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-[color-mix(in_srgb,var(--ok-fg)_45%,var(--hero-t))] font-semibold">
                      <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {isAr ? 'مقترح لك' : isFr ? 'Suggéré pour vous' : 'Recommended match'}
                      </span>
                    </span>
                  </>
                )}
              </div>

              <h2 className="t-dialog font-bold text-[var(--hero-t)]">
                {details.sectorContext.title[language] || details.sectorContext.title.en}
              </h2>
              <p className="t-body text-[var(--hero-m)] max-w-[62ch]">
                {details.sectorContext.contextLine[language] || details.sectorContext.contextLine.en}
              </p>
            </div>
          </div>

          {/* Scrollable Body: What It Has & What Businesses It Supports */}
          <div className="min-h-0 flex-1 overflow-y-auto p-[var(--modal-pad,24px)] flex flex-col gap-[var(--modal-gap,20px)]">
            {/* Section 1: What This Category Includes (Modules) */}
            <section
              aria-labelledby="cat-modal-modules-heading"
              className="flex flex-col gap-[var(--s3,12px)] onb-cascade-item"
              style={{ '--cascade-idx': 0, '--cascade-step': '40ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-[var(--s2,8px)]">
                  <span
                    className="inline-flex items-center justify-center shrink-0"
                    style={{ color: details.emblemSpec.accentHex }}
                  >
                    <Layers size={18} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <h3 id="cat-modal-modules-heading" className="t-card font-semibold text-[var(--hero-t)]">
                    {isAr
                      ? 'ما الذي يتضمنه هذا القطاع؟'
                      : isFr
                      ? 'Ce que contient cet univers'
                      : 'What this category includes'}
                  </h3>
                </div>
                <span className="t-cap font-medium text-[var(--hero-m)] tabular-nums">
                  {details.coreModules.length}{' '}
                  {isAr ? 'أساسية' : isFr ? 'cœur' : 'core'} · {details.addonModules.length}{' '}
                  {isAr ? 'إضافية' : isFr ? 'options' : 'configurable'}
                </span>
              </div>

              {/* Core Pillars */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--s2,8px)]">
                {details.coreModules.map((coreMod, idx) => (
                  <div
                    key={coreMod.id}
                    data-sq="card"
                    data-sq-border="solid"
                    style={
                      {
                        '--sq-stroke': 'var(--hero-line)',
                        '--cascade-idx': idx + 1,
                        '--cascade-step': '26ms',
                      } as React.CSSProperties
                    }
                    className="onb-cascade-item p-[var(--s3,12px)] rounded-[var(--r-row,12px)] bg-white/[0.05] flex items-start gap-[var(--s2,8px)]"
                  >
                    <CheckCircle2
                      size={16}
                      strokeWidth={2.2}
                      aria-hidden="true"
                      className="shrink-0 mt-0.5 text-[color-mix(in_srgb,var(--ok-fg)_45%,var(--hero-t))]"
                    />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="t-small font-semibold text-[var(--hero-t)] leading-snug">
                        {coreMod.label[language] || coreMod.label.en}
                      </span>
                      <span className="t-cap text-[var(--hero-m)]">
                        {isAr ? 'ركيزة أساسية مفعّلة' : isFr ? 'Pilier inclus d’office' : 'Core module included'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Configurable Capabilities */}
              {details.addonModules.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s2,8px)] pt-[var(--s1,4px)]">
                  {details.addonModules.slice(0, 8).map((mod) => (
                    <div
                      key={mod.id}
                      data-sq="ctl"
                      data-sq-border="solid"
                      style={{ '--sq-stroke': 'var(--hero-line)' } as React.CSSProperties}
                      className="p-[var(--s3,12px)] rounded-[var(--r-ctl,12px)] bg-white/[0.025] flex flex-col gap-0.5"
                    >
                      <span className="t-small font-medium text-[var(--hero-t)]">
                        {mod.label[language] || mod.label.en}
                      </span>
                      <span className="t-cap text-[var(--hero-m)] line-clamp-2">
                        {mod.description[language] || mod.description.en}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Section 2: Supported Businesses & Trades */}
            <section
              aria-labelledby="cat-modal-trades-heading"
              className="flex flex-col gap-[var(--s3,12px)] onb-cascade-item"
              style={{ '--cascade-idx': 2, '--cascade-step': '40ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-[var(--s2,8px)]">
                  <span
                    className="inline-flex items-center justify-center shrink-0"
                    style={{ color: details.emblemSpec.accentHex }}
                  >
                    <Briefcase size={18} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <h3 id="cat-modal-trades-heading" className="t-card font-semibold text-[var(--hero-t)]">
                    {isAr
                      ? 'الأنشطة والمهن التي يدعمها هذا القطاع'
                      : isFr
                      ? 'Entreprises et métiers pris en charge'
                      : 'Businesses & trades this supports'}
                  </h3>
                </div>
                <span className="t-cap font-medium text-[var(--hero-m)] tabular-nums">
                  {details.supportedTrades.length}{' '}
                  {isAr ? 'نشاط' : isFr ? 'métiers' : 'trades'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--s2,8px)]">
                {details.supportedTrades.map((trade, idx) => {
                  const comingSoon = isTradeComingSoon(trade.id);
                  return (
                    <div
                      key={trade.id}
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      style={
                        {
                          '--sq-stroke': 'var(--hero-line)',
                          '--cascade-idx': idx + 2,
                          '--cascade-step': '20ms',
                        } as React.CSSProperties
                      }
                      className={`onb-cascade-item px-[var(--s3,12px)] py-[var(--s2,8px)] rounded-[var(--r-ctl-sm,10px)] flex flex-col gap-0.5 ${
                        comingSoon ? 'bg-white/[0.02] opacity-80' : 'bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="t-small font-medium text-[var(--hero-t)] truncate">
                          {trade.name[language] || trade.name.en}
                        </span>
                        {comingSoon && (
                          <Clock
                            size={14}
                            strokeWidth={2}
                            aria-hidden="true"
                            className="shrink-0 text-[color-mix(in_srgb,var(--warn-fg)_45%,var(--hero-t))]"
                          />
                        )}
                      </div>
                      <span className="t-cap text-[var(--hero-m)] truncate">
                        {trade.badge[language] || trade.badge.en}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Modal Footer */}
          <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-t border-[var(--hero-line)] bg-black/25 flex items-center justify-between gap-[var(--s3,12px)]">
            <AtriumButton type="button" variant="secondary" size="md" onClick={onClose}>
              {isAr ? 'إغلاق' : isFr ? 'Fermer' : 'Close'}
            </AtriumButton>

            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              data-testid="category-modal-select-btn"
              onClick={() => onSelectAndContinue(displayCategory)}
              className="flex items-center gap-[var(--btn-icon-gap,8px)]"
            >
              <span>
                {isSelectedCategory
                  ? isAr
                    ? 'اعتماد هذا القطاع والمتابعة'
                    : isFr
                    ? 'Confirmer ce secteur & Continuer'
                    : 'Confirm Category & Continue'
                  : isAr
                  ? 'اختيار هذا القطاع والمتابعة'
                  : isFr
                  ? 'Choisir ce secteur & Continuer'
                  : 'Select Category & Continue'}
              </span>
              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" className="rtl:rotate-180" />
            </AtriumButton>
          </div>
        </div>
      )}
    </KineticModalShell>
  );
};
