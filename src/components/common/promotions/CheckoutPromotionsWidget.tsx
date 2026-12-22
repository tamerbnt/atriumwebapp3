import React, { useEffect, useMemo, useState } from 'react';
import { Tag, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentPromotionRedemptionsFromState,
  selectCurrentPromotionsFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../../services/store';
import {
  evaluateApplicablePromotions,
  type PromotionEvaluationResult,
} from '../../../utils/promotionsEngine';
import { isPromotionsFormuleEligibleCategory } from '../../../utils/settingsPolicyResolver';
import { AtriumButton } from '../../ui/AtriumButton';

export interface UseCheckoutPromotionParams {
  branchId?: string | null;
  partyId?: string | null;
  customerName?: string | null;
  subtotalHtDzd: number;
  tvaRate?: number;
  itemIds?: string[];
  formuleIds?: string[];
  manualCode?: string;
}

export function useCheckoutPromotionEvaluation(
  params: UseCheckoutPromotionParams
): PromotionEvaluationResult {
  const { currentBusiness, currentBusinessConfig, promotions, redemptions, language } =
    useAtriumSelector(
      (s) => ({
        currentBusiness: selectCurrentBusinessFromState(s),
        currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
        promotions: selectCurrentPromotionsFromState(s),
        redemptions: selectCurrentPromotionRedemptionsFromState(s),
        language: s.language,
      }),
      shallowEqualObjects
    );

  const effectiveTva =
    params.tvaRate != null ? params.tvaRate : currentBusinessConfig.defaultTvaRate ?? 19;

  return useMemo(
    () =>
      evaluateApplicablePromotions({
        promotions,
        redemptions,
        category: currentBusiness.category,
        branchId: params.branchId,
        partyId: params.partyId,
        customerName: params.customerName,
        subtotalHtDzd: params.subtotalHtDzd,
        tvaRate: effectiveTva,
        itemIds: params.itemIds,
        formuleIds: params.formuleIds,
        manualCode: params.manualCode,
        language,
      }),
    [
      promotions,
      redemptions,
      currentBusiness.category,
      params.branchId,
      params.partyId,
      params.customerName,
      params.subtotalHtDzd,
      effectiveTva,
      params.itemIds,
      params.formuleIds,
      params.manualCode,
      language,
    ]
  );
}

interface CheckoutPromotionsWidgetProps {
  branchId?: string | null;
  partyId?: string | null;
  customerName?: string | null;
  subtotalHtDzd: number;
  tvaRate?: number;
  itemIds?: string[];
  formuleIds?: string[];
  manualCode: string;
  onManualCodeChange: (code: string) => void;
  evaluation?: PromotionEvaluationResult;
  onEvaluationChange?: (res: PromotionEvaluationResult) => void;
  compact?: boolean;
}

export const CheckoutPromotionsWidget: React.FC<CheckoutPromotionsWidgetProps> = ({
  branchId,
  partyId,
  customerName,
  subtotalHtDzd,
  tvaRate,
  itemIds,
  formuleIds,
  manualCode,
  onManualCodeChange,
  evaluation: externalEvaluation,
  onEvaluationChange,
  compact = false,
}) => {
  const { currentBusiness, promotions, language } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      promotions: selectCurrentPromotionsFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  const computedEvaluation = useCheckoutPromotionEvaluation({
    branchId,
    partyId,
    customerName,
    subtotalHtDzd,
    tvaRate,
    itemIds,
    formuleIds,
    manualCode,
  });

  const evaluation = externalEvaluation || computedEvaluation;

  useEffect(() => {
    if (onEvaluationChange) {
      onEvaluationChange(evaluation);
    }
  }, [evaluation, onEvaluationChange]);

  const [draftInput, setDraftInput] = useState(manualCode);

  useEffect(() => {
    setDraftInput(manualCode);
  }, [manualCode]);

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  if (!isPromotionsFormuleEligibleCategory(currentBusiness.category)) {
    return null;
  }

  if (promotions.length === 0) {
    return null;
  }

  const handleApply = () => {
    onManualCodeChange(draftInput.trim().toUpperCase());
  };

  const handleClearCode = () => {
    setDraftInput('');
    onManualCodeChange('');
  };

  return (
    <div
      className={`${
        compact ? 'p-2.5' : 'p-3'
      } rounded-xl bg-[var(--panel)] border border-[var(--line)] space-y-2 text-[var(--ink)]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="t-small font-semibold flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]">
            <Tag size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          {L('Promotions & Promo Code', 'Promotions & Code promo', 'العروض ورموز التخفيض')}
        </span>
        {evaluation.totalDiscountHtDzd > 0 && (
          <span className="t-cap font-semibold text-[var(--ok-fg)] tabular-nums">
            -{evaluation.totalDiscountHtDzd.toLocaleString('en-US')} DA HT
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApply();
              }
            }}
            placeholder={L('Promo code (optional)', 'Code promo (optionnel)', 'رمز العرض (اختياري)')}
            className="w-full h-8 px-2.5 pe-7 rounded-lg bg-[var(--card)] border border-[var(--line)] t-cap font-mono uppercase"
          />
          {draftInput && (
            <button
              type="button"
              onClick={handleClearCode}
              title={L('Clear', 'Effacer', 'مسح')}
              className="absolute end-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        <AtriumButton type="button" size="sm" variant="ghost" onClick={handleApply}>
          {evaluation.matchedManualCode ? L('Update', 'MAJ', 'تحديث') : L('Apply', 'Appliquer', 'تطبيق')}
        </AtriumButton>
      </div>

      {evaluation.manualCodeError && (
        <div className="t-cap text-[var(--err-fg)] flex items-center gap-1.5">
          <AlertTriangle size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>{evaluation.manualCodeError}</span>
        </div>
      )}

      {evaluation.appliedPromotions.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-[var(--atr-divider)]">
          {evaluation.appliedPromotions.map((item) => (
            <div
              key={item.promotion.id}
              className="flex items-center justify-between gap-2 t-cap text-[var(--ok-fg)] tabular-nums"
            >
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                <span className="truncate font-medium">
                  {item.promotion.name}
                  {item.promotion.code ? ` (${item.promotion.code})` : ''}
                </span>
                <span className="text-[var(--muted)] shrink-0">
                  · {item.mode === 'auto' ? L('Auto', 'Auto', 'تلقائي') : L('Code', 'Code', 'رمز')}
                </span>
              </span>
              <span className="font-semibold shrink-0">
                -{item.discountDzd.toLocaleString('en-US')} DA
              </span>
            </div>
          ))}
          {evaluation.tvaSavedDzd > 0 && (
            <div className="flex items-center justify-between t-cap text-[var(--muted)] tabular-nums">
              <span>{L('DGI Pre-Tax TVA Saved', 'Économie TVA (remise HT)', 'تخفيض TVA (بعد خصم HT)')}</span>
              <span>-{evaluation.tvaSavedDzd.toLocaleString('en-US')} DA</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
