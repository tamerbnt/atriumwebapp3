import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Scale, Sparkles } from 'lucide-react';
import {
  PosSelectedModifier,
  Product,
  ProductVariant,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { Button } from '@/atrium/core';
import { getEffectiveProductOrVariantStock } from '../../../utils/posDepth';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

interface PosVariantModifierModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  allowNegativeStock?: boolean;
  onConfirm: (selection: {
    product: Product;
    variant?: ProductVariant;
    modifiers: PosSelectedModifier[];
    weightKg?: number;
    quantity: number;
    unitPriceDzd: number;
    modifiersUnitDeltaDzd: number;
    notes?: string;
  }) => void;
}

export const PosVariantModifierModal: React.FC<PosVariantModifierModalProps> = ({
  isOpen,
  onClose,
  product,
  allowNegativeStock = false,
  onConfirm,
}) => {
  const { language, isRtl, t } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);
  const businessCurrency = useBusinessCurrency();

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedModifiers, setSelectedModifiers] = useState<Record<string, string[]>>({});
  const [weightInput, setWeightInput] = useState<string>('1.000');
  const [qtyInput, setQtyInput] = useState<string>('1');
  const [lineNotes, setLineNotes] = useState<string>('');
  const [showPrepNote, setShowPrepNote] = useState<boolean>(false);

  useEffect(() => {
    if (!product || !isOpen) return;
    const activeVariants = (product.variants || []).filter((v) => v.isActive !== false);
    const firstInStock = activeVariants.find((v) => v.stockQuantity > 0) || activeVariants[0];
    setSelectedVariantId(firstInStock?.id || '');

    const defaults: Record<string, string[]> = {};
    for (const grp of product.modifierGroups || []) {
      if (grp.required && grp.options[0]) {
        defaults[grp.id] = [grp.options[0].id];
      } else {
        defaults[grp.id] = [];
      }
    }
    setSelectedModifiers(defaults);
    setWeightInput('1.000');
    setQtyInput('1');
    setLineNotes('');
    setShowPrepNote(false);
  }, [product, isOpen]);

  const activeVariant = useMemo(
    () => (product?.variants || []).find((v) => v.id === selectedVariantId),
    [product, selectedVariantId]
  );

  const chosenModifiers = useMemo<PosSelectedModifier[]>(() => {
    if (!product?.modifierGroups) return [];
    const list: PosSelectedModifier[] = [];
    for (const grp of product.modifierGroups) {
      const picked = selectedModifiers[grp.id] || [];
      for (const optId of picked) {
        const opt = grp.options.find((o) => o.id === optId);
        if (opt) {
          list.push({
            groupId: grp.id,
            groupName: grp.name,
            optionId: opt.id,
            optionName: opt.name,
            priceDeltaDzd: Number(opt.priceDeltaDzd || 0),
          });
        }
      }
    }
    return list;
  }, [product, selectedModifiers]);

  const modifiersUnitDeltaDzd = useMemo(
    () => chosenModifiers.reduce((s, m) => s + Number(m.priceDeltaDzd || 0), 0),
    [chosenModifiers]
  );

  const unitPriceDzd = useMemo(() => {
    if (!product) return 0;
    const base =
      activeVariant && activeVariant.priceDzd != null
        ? Number(activeVariant.priceDzd)
        : Number(product.price?.amount || 0);
    return Math.max(0, base + modifiersUnitDeltaDzd);
  }, [product, activeVariant, modifiersUnitDeltaDzd]);

  const effectiveQty = useMemo(() => {
    if (!product) return 1;
    if (product.isWeighted) {
      const w = parseFloat(weightInput.replace(',', '.'));
      return Number.isFinite(w) && w > 0 ? Number(w.toFixed(3)) : 0;
    }
    const q = parseInt(qtyInput, 10);
    return Number.isFinite(q) && q > 0 ? q : 1;
  }, [product, weightInput, qtyInput]);

  const availableStock = product
    ? getEffectiveProductOrVariantStock(product, activeVariant?.id)
    : 0;
  const hasRecipeOnly = Boolean(
    product &&
      Array.isArray(product.recipeBom) &&
      product.recipeBom.length > 0 &&
      product.stockQuantity <= 0 &&
      !activeVariant?.id
  );
  const exceedsStock = Boolean(
    !allowNegativeStock && !hasRecipeOnly && product && (availableStock <= 0 || effectiveQty > availableStock)
  );

  if (!product) return null;

  const toggleModifier = (groupId: string, optionId: string, mode: 'single' | 'multiple') => {
    setSelectedModifiers((prev) => {
      const cur = prev[groupId] || [];
      if (mode === 'single') {
        return { ...prev, [groupId]: [optionId] };
      }
      const next = cur.includes(optionId)
        ? cur.filter((id) => id !== optionId)
        : [...cur, optionId];
      return { ...prev, [groupId]: next };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveQty <= 0 || exceedsStock) return;
    onConfirm({
      product,
      variant: activeVariant,
      modifiers: chosenModifiers,
      weightKg: product.isWeighted ? effectiveQty : undefined,
      quantity: effectiveQty,
      unitPriceDzd,
      modifiersUnitDeltaDzd,
      notes: lineNotes.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${product.name} · ${L('Options & Variant', 'Variantes & Options', 'الخيارات والأحجام')}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'}>
        {Array.isArray(product.variants) && product.variants.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between t-small font-semibold text-[var(--muted)]">
              <span>{L('Select Variant / Size', 'Choisir la variante / taille', 'اختر المقاس أو النوع')}</span>
              <span className="t-cap tabular-nums text-[var(--muted)]">
                {L('Available:', 'Disponible :', 'المتوفر:')} {availableStock} {product.unit || 'pcs'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {product.variants.map((v) => {
                const selected = v.id === selectedVariantId;
                const vPrice = v.priceDzd != null ? v.priceDzd : product.price.amount;
                const isOut = v.stockQuantity <= 0 || v.isActive === false;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!allowNegativeStock && isOut}
                    onClick={() => setSelectedVariantId(v.id)}
                    data-sq="ctl"
                    data-sq-border="solid"
                    className={`p-2.5 text-start cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[var(--pri)] text-[var(--on-pri)] [--sq-stroke:transparent]'
                        : isOut
                        ? 'bg-[var(--chip)] text-[var(--muted)]'
                        : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--hover)]'
                    }`}
                  >
                    <div className="t-small font-semibold truncate">{v.label}</div>
                    <div className="flex items-center justify-between t-cap tabular-nums mt-0.5 opacity-90">
                      <span>{formatMoney(vPrice, businessCurrency)}</span>
                      <span>
                        {isOut ? L('Out', 'Rupt.', 'نفذ') : `${v.stockQuantity}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {Array.isArray(product.modifierGroups) && product.modifierGroups.length > 0 && (
          <div className="space-y-3">
            {product.modifierGroups.map((grp) => {
              const picked = selectedModifiers[grp.id] || [];
              return (
                <div key={grp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between t-small font-semibold text-[var(--muted)]">
                    <span className="flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Sparkles size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                      {grp.name}
                    </span>
                    <span className="t-cap text-[var(--muted)]">
                      {!grp.multiSelect
                        ? L('Single choice', 'Choix unique', 'خيار واحد')
                        : L('Multiple', 'Multi-choix', 'متعدد')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {grp.options.map((opt) => {
                      const active = picked.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleModifier(grp.id, opt.id, grp.multiSelect ? 'multiple' : 'single')}
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          className={`px-3 py-1.5 t-small font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--pri)] text-[var(--on-pri)] [--sq-stroke:transparent]'
                              : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--hover)]'
                          }`}
                        >
                          {active && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                          <span>{opt.name}</span>
                          {opt.priceDeltaDzd > 0 && (
                            <span className="t-cap tabular-nums opacity-80">
                              +{formatMoney(opt.priceDeltaDzd, businessCurrency)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
          {product.isWeighted ? (
            <LabelInput
              field="WeightKg"
              label={L('Net Weight (kg)', 'Poids net (kg)', 'الوزن الصافي (كغ)')}
              type="number"
              step="0.005"
              min="0.01"
              value={weightInput}
              onChange={setWeightInput}
              prefix={<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Scale size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
              width="100%"
              height={40}
              corner={12}
            />
          ) : (
            <LabelInput
              field="LineQty"
              label={L('Quantity', 'Quantité', 'الكمية')}
              type="number"
              min="1"
              value={qtyInput}
              onChange={setQtyInput}
              width="100%"
              height={40}
              corner={12}
            />
          )}

          <button
            type="button"
            aria-expanded={showPrepNote}
            onClick={() => setShowPrepNote((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] text-start transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)]">
                {L('Kitchen / Prep Note', 'Note cuisine / préparation', 'ملاحظة التحضير')}
              </div>
              {!showPrepNote && (
                <div className="t-cap text-[var(--muted)] truncate">
                  {formatDisclosureSummary(
                    [{ label: L('Note', 'Note', 'ملاحظة'), value: lineNotes.trim() || undefined }],
                    L('Optional', 'Optionnel', 'اختياري')
                  )}
                </div>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${showPrepNote ? 'rotate-180' : ''}`}
            />
          </button>

          {showPrepNote && (
            <LabelInput
              field="LineKitchenNote"
              label={L('Kitchen / prep note', 'Note cuisine / préparation', 'ملاحظة التحضير')}
              value={lineNotes}
              onChange={setLineNotes}
              placeholder={L('e.g. Well done, no onion', 'Ex: Bien cuit, sans oignon', 'مثال: بدون بصل')}
              width="100%"
              height={40}
              corner={12}
            />
          )}
        </div>

        <div
          data-sq="panel"
          data-sq-border="solid"
          className="p-4 bg-[var(--pod)] flex items-center justify-between tabular-nums"
        >
          <div>
            <div className="t-cap text-[var(--muted)]">
              {L('Unit Snapshot', 'Prix unitaire figé', 'سعر الوحدة')}
            </div>
            <div className="t-small font-semibold text-[var(--ink)]">
              {formatMoney(unitPriceDzd, businessCurrency)} × {effectiveQty} {product.isWeighted ? 'kg' : product.unit || 'pcs'}
            </div>
          </div>
          <div className="text-end">
            <div className="t-cap text-[var(--muted)]">
              {L('Line Total', 'Total ligne', 'إجمالي السطر')}
            </div>
            <div className="t-pod font-semibold text-[var(--brand-text)]">
              {formatMoney(Math.round(unitPriceDzd * effectiveQty), businessCurrency)}
            </div>
          </div>
        </div>

        {exceedsStock && (
          <div className="t-cap font-semibold text-rose-600 dark:text-rose-400">
            {availableStock <= 0
              ? L('Selected option is out of stock.', 'Variante en rupture de stock.', 'هذا الصنف غير متوفر في المخزون.')
              : L(
                  `Requested quantity exceeds available stock (${availableStock}).`,
                  `La quantité demandée dépasse le stock disponible (${availableStock}).`,
                  `الكمية المطلوبة تتجاوز المخزون المتاح (${availableStock}).`
                )}
          </div>
        )}

        <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {t('action_cancel')}
          </Button>
          <Button type="submit" tone="accent" size={40} disabled={exceedsStock || effectiveQty <= 0}>
            {L('Add to Order', 'Ajouter à la commande', 'إضافة للطلب')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
