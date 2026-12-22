import React from 'react';
import { Info, Lock, X } from 'lucide-react';
import type { BusinessCategory, SupportedLanguage } from '../../../types/index';
import type { ModuleCardContext } from './moduleCatalogContext';
import { ConstructivistPosterSvg } from './ConstructivistPosterSvg';
import { LiveSwitch } from '../../ui/live/LiveSwitch';

export interface ModuleShowcaseCardProps {
  moduleId: string;
  context: ModuleCardContext;
  category: BusinessCategory;
  active: boolean;
  locked?: boolean;
  disabled?: boolean;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onToggleActive?: (next: boolean) => void;
  language: SupportedLanguage;
  statusText: string;
  extraMeta?: string;
  actionSlot?: React.ReactNode;
}

export const ModuleShowcaseCard: React.FC<ModuleShowcaseCardProps> = ({
  moduleId,
  context,
  category,
  active,
  locked = false,
  disabled = false,
  infoOpen,
  onToggleInfo,
  onToggleActive,
  language,
  statusText,
  extraMeta,
  actionSlot,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const unlocksKicker = locked
    ? L('Core capability', 'Capacité socle', 'قدرة أساسية')
    : L('What this unlocks', 'Ce que cela débloque', 'ما تفتحه هذه الوحدة');

  const affectsLabel = L('Affects', 'Impact', 'التأثير');
  const infoOpenLabel = L(
    `Show impact details for ${context.title}`,
    `Afficher l’impact pour ${context.title}`,
    `عرض تفاصيل تأثير ${context.title}`
  );
  const infoCloseLabel = L(
    `Close impact details for ${context.title}`,
    `Fermer les détails pour ${context.title}`,
    `إغلاق تفاصيل ${context.title}`
  );

  const affectedNames = context.affectedTargets.map((t) => t.label).slice(0, 2);

  return (
    <article
      data-module-card={moduleId}
      data-module-active={active ? 'true' : 'false'}
      data-sq="card"
      data-sq-border="none"
      className={`group/card relative flex flex-col overflow-hidden bg-[var(--card)] shadow-[0_1px_2px_rgba(23,19,15,0.04)] hover:shadow-[0_8px_20px_rgba(23,19,15,0.08)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28)] dark:hover:shadow-[0_8px_22px_rgba(0,0,0,0.45)] transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 ${
        !active && !locked ? 'opacity-90' : ''
      }`}
    >
      {/* Compact 16:9 Yusaku Kamekura Constructivist Poster Artwork Frame */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0B0A09] border-b border-[var(--atr-divider)]">
        <ConstructivistPosterSvg
          grammar={context.grammar}
          ground={context.ground}
          motif={context.motif}
          accentHex={context.accentHex}
          palette={context.palette}
          category={category}
          active={active || locked}
          className="transition-[filter,opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/card:scale-[1.04] group-hover/card:brightness-[0.34]"
        />

        {/* Floating Corner Info / Dismiss Trigger (Touch & Keyboard accessible without crowding footer) */}
        <button
          type="button"
          data-no-liquid="true"
          onClick={(e) => {
            e.stopPropagation();
            onToggleInfo();
          }}
          aria-expanded={infoOpen}
          aria-label={infoOpen ? infoCloseLabel : infoOpenLabel}
          className={`absolute top-2 end-2 z-20 w-8 h-8 rounded-[var(--r-ctl-sm,10px)] flex items-center justify-center transition-[opacity,background-color,color,transform] duration-150 cursor-pointer before:content-[''] before:absolute before:-inset-1.5 ${
            infoOpen
              ? 'bg-[#F2B632] text-[#0B0A09] hover:bg-[#F7C75C] opacity-100'
              : 'bg-[#0B0A09]/65 backdrop-blur-md text-[#FBF8F5]/90 hover:bg-[#0B0A09]/90 hover:text-white border border-white/15 opacity-85 group-hover/card:opacity-100'
          }`}
        >
          {infoOpen ? (
            <X size={16} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Info size={16} strokeWidth={2} aria-hidden="true" />
          )}
        </button>

        {/* Darkened Impact Overlay: revealed on desktop card hover OR explicit Info toggle */}
        <div
          className={`absolute inset-0 z-10 flex flex-col justify-between gap-1.5 p-2.5 sm:p-3 bg-[#0B0A09]/92 text-[#FBF8F5] transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
            infoOpen
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto'
          }`}
        >
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="pe-9 text-[12px] leading-[15px] font-semibold uppercase tracking-[0.04em] text-[#F2B632] text-start truncate">
              {unlocksKicker}
            </span>

            <ul className="flex flex-col gap-1 text-start">
              {context.whatYouGet.slice(0, 2).map((line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-1.5 text-[12px] leading-[15px] text-[#FBF8F5]/95"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 mt-[4.5px] shrink-0 bg-[#F2B632]"
                  />
                  <span className="line-clamp-2">{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-1 border-t border-white/15 text-start">
            {affectedNames.length > 0 ? (
              <p className="text-[12px] leading-[15px] font-medium text-[#FF9C70] truncate">
                {affectsLabel}: {affectedNames.join(' · ')}
              </p>
            ) : (
              <p className="text-[12px] leading-[15px] text-[#C8BFB4] line-clamp-1">
                {context.whenDisabled}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Compact Card Body & Clean Status/Toggle Footer */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="min-w-0 text-start">
          <h3
            className={`text-[13px] leading-[18px] font-semibold tracking-[-0.01em] line-clamp-1 transition-colors duration-150 ${
              active || locked ? 'text-[var(--ink)]' : 'text-[var(--ink)]/75'
            }`}
            title={context.title}
          >
            {context.title}
          </h3>
          <p className="text-[12px] leading-[16px] text-[var(--muted)] line-clamp-2 mt-0.5">
            {context.sectorSummary}
          </p>
        </div>

        {/* Zero-pill status bar + Switch/Lock */}
        <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0 flex-1 text-start">
            <span
              className={`text-[12px] leading-[16px] font-semibold truncate ${
                locked
                  ? 'text-[var(--muted)]'
                  : active
                  ? 'text-[var(--ok-fg)]'
                  : 'text-[var(--muted)]'
              }`}
            >
              {statusText}
            </span>
            {extraMeta && (
              <span className="text-[12px] leading-[16px] text-[var(--muted)] truncate">
                · {extraMeta}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {actionSlot}
            {locked ? (
              <span
                className="w-8 h-8 inline-flex items-center justify-center text-[var(--muted)] shrink-0"
                title={L('Locked active for your sector', 'Verrouillé actif pour votre secteur', 'مفعّل دائماً لهذا النشاط')}
              >
                <Lock size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
            ) : (
              <LiveSwitch
                size="sm"
                checked={active}
                disabled={disabled}
                aria-label={context.title}
                onCheckedChange={(val) => onToggleActive?.(val)}
              />
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
