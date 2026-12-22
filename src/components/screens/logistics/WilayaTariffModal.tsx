import React, { useState, useEffect, useRef } from 'react';
import { MapPin, X, Save, RotateCcw } from 'lucide-react';
import { showToast, useAtriumSelector, selectCurrentBusinessConfigFromState } from '../../../services/store';
import { DEFAULT_TARIFF_RULES, TariffRule, WilayaZone } from '../../../utils/logisticsRules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { isSupabaseConfigured, logisticsService, referenceDataService, syncCoordinator } from '../../../lib/supabase';
import type { WilayaReferenceRow } from '../../../lib/supabase/services/referenceDataService';
import { buildZoneExamplesFromCatalog } from '../../../utils/logisticsDepth';
import { cloneSnapshot, pickLocalizedText, registerUndoEntry } from '../../../services/undoEngine';
import { useUnifiedBranchSlice } from '../../../lib/unifiedCategoryStore';
import { KineticModalShell } from '../../ui/kinetic';

interface WilayaTariffModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function syncRemoteTariffRules(
  rules: Record<WilayaZone, TariffRule>,
  ctx: { accountId: string; businessId: string; branchId: string; staffId: string }
): boolean {
  if (!ctx.accountId || !ctx.businessId || !ctx.branchId) {
    return false;
  }
  void logisticsService.upsertWilayaTariffs(rules, ctx).catch((err) => {
    console.warn('[WilayaTariffModal] Failed to sync tariff rules:', err);
  });
  return true;
}

export const WilayaTariffModal: React.FC<WilayaTariffModalProps> = ({ isOpen, onClose }) => {
  const language = useAtriumSelector((s) => s.language);
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const currentBusinessId = useAtriumSelector((s) => s.currentBusinessId);
  const currentAccountId = useAtriumSelector((s) => s.account?.id || '');
  const currentStaffId = useAtriumSelector((s) => s.currentUser?.id || '');
  const businessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const baseWeightThresholdKg = businessConfig?.categorySettings?.baseWeightThresholdKg ?? 5;
  const activeBranchId = currentBranchId || '';
  const isAr = language === 'ar';

  const [persistedTariffs, setPersistedTariffs] = useUnifiedBranchSlice<Record<WilayaZone, TariffRule>>(
    'logistics_wilaya_tariffs',
    activeBranchId || 'global',
    DEFAULT_TARIFF_RULES,
    'atrium_logistics_tariffs_v1'
  );
  const [tariffRules, setTariffRules] = useState<Record<WilayaZone, TariffRule>>(() =>
    cloneSnapshot({ ...DEFAULT_TARIFF_RULES, ...persistedTariffs })
  );
  const [wilayasRef, setWilayasRef] = useState<WilayaReferenceRow[] | null>(null);
  const savedRulesRef = useRef<Record<WilayaZone, TariffRule>>(cloneSnapshot(tariffRules));

  useEffect(() => {
    if (!isOpen) return;
    const base = cloneSnapshot({ ...DEFAULT_TARIFF_RULES, ...persistedTariffs });
    savedRulesRef.current = base;
    setTariffRules(cloneSnapshot(base));
    let cancelled = false;
    void referenceDataService.fetchWilayasRef().then(({ wilayas }) => {
      if (!cancelled) setWilayasRef(wilayas);
    }).catch((err) => {
      console.warn('[WilayaTariffModal] Failed to fetch wilayas reference:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, persistedTariffs]);

  useEffect(() => {
    if (!isOpen || !isSupabaseConfigured() || !activeBranchId) return;
    let cancelled = false;
    void syncCoordinator.runSingleFlight(`logistics:tariffs:${activeBranchId}`, async () => {
      const remote = await logisticsService.fetchWilayaTariffs(activeBranchId);
      if (cancelled || Object.keys(remote).length === 0) return;
      const merged = { ...DEFAULT_TARIFF_RULES, ...persistedTariffs, ...remote } as Record<WilayaZone, TariffRule>;
      savedRulesRef.current = cloneSnapshot(merged);
      setPersistedTariffs(merged);
      setTariffRules(cloneSnapshot(merged));
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeBranchId]);

  const handleUpdate = (zone: WilayaZone, field: keyof TariffRule, val: number) => {
    setTariffRules((prev) => ({
      ...prev,
      [zone]: {
        ...prev[zone],
        [field]: val,
      },
    }));
  };

  const upsertCtx = {
    accountId: currentAccountId,
    businessId: currentBusinessId || '',
    branchId: activeBranchId,
    staffId: currentStaffId,
  };

  const handleSave = () => {
    if (isReadOnlyAuditor) return;
    if (!upsertCtx.accountId || !upsertCtx.businessId || !upsertCtx.branchId) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          en: 'Tenant Context Required',
          fr: 'Contexte établissement requis',
          ar: 'سياق المؤسسة مطلوب',
        }),
        message: pickLocalizedText(language, {
          en: 'Select an active business and branch before saving tariff zones.',
          fr: 'Sélectionnez une entreprise et un site actifs avant d’enregistrer les tarifs.',
          ar: 'يرجى تحديد مؤسسة وفرع نشطين قبل حفظ تسعيرات الولايات.',
        }),
      });
      return;
    }
    const prevSnapshot = cloneSnapshot(savedRulesRef.current);
    const nextSnapshot = cloneSnapshot(tariffRules);
    if (!syncRemoteTariffRules(nextSnapshot, upsertCtx)) return;
    setPersistedTariffs(nextSnapshot);
    savedRulesRef.current = cloneSnapshot(nextSnapshot);
    registerUndoEntry({
      vertical: 'logistics_delivery',
      operationType: 'edit',
      summary: pickLocalizedText(language, {
        en: 'Wilaya tariff matrix updated',
        fr: 'Grille tarifaire des Wilayas enregistrée',
        ar: 'تم حفظ جدول تسعيرات الولايات',
      }),
      toastType: 'success',
      undo: () => {
        setTariffRules(cloneSnapshot(prevSnapshot));
        setPersistedTariffs(cloneSnapshot(prevSnapshot));
        savedRulesRef.current = cloneSnapshot(prevSnapshot);
        syncRemoteTariffRules(prevSnapshot, upsertCtx);
      },
      redo: () => {
        setTariffRules(cloneSnapshot(nextSnapshot));
        setPersistedTariffs(cloneSnapshot(nextSnapshot));
        savedRulesRef.current = cloneSnapshot(nextSnapshot);
        syncRemoteTariffRules(nextSnapshot, upsertCtx);
      },
    });
    onClose();
  };

  const handleReset = () => {
    if (isReadOnlyAuditor) return;
    if (!upsertCtx.accountId || !upsertCtx.businessId || !upsertCtx.branchId) {
      showToast({
        type: 'error',
        title: pickLocalizedText(language, {
          en: 'Tenant Context Required',
          fr: 'Contexte établissement requis',
          ar: 'سياق المؤسسة مطلوب',
        }),
        message: pickLocalizedText(language, {
          en: 'Select an active business and branch before resetting tariff zones.',
          fr: 'Sélectionnez une entreprise et un site actifs avant de réinitialiser les tarifs.',
          ar: 'يرجى تحديد مؤسسة وفرع نشطين قبل إعادة ضبط التسعيرات.',
        }),
      });
      return;
    }
    const prevSnapshot = cloneSnapshot(savedRulesRef.current);
    const nextSnapshot = cloneSnapshot(DEFAULT_TARIFF_RULES);
    setTariffRules(cloneSnapshot(nextSnapshot));
    setPersistedTariffs(cloneSnapshot(nextSnapshot));
    savedRulesRef.current = cloneSnapshot(nextSnapshot);
    syncRemoteTariffRules(nextSnapshot, upsertCtx);
    registerUndoEntry({
      vertical: 'logistics_delivery',
      operationType: 'edit',
      summary: pickLocalizedText(language, {
        en: 'Wilaya tariffs reset to defaults',
        fr: 'Tarifs par défaut réinitialisés',
        ar: 'تمت استعادة التسعيرات الافتراضية',
      }),
      toastType: 'info',
      undo: () => {
        setTariffRules(cloneSnapshot(prevSnapshot));
        setPersistedTariffs(cloneSnapshot(prevSnapshot));
        savedRulesRef.current = cloneSnapshot(prevSnapshot);
        syncRemoteTariffRules(prevSnapshot, upsertCtx);
      },
      redo: () => {
        setTariffRules(cloneSnapshot(nextSnapshot));
        setPersistedTariffs(cloneSnapshot(nextSnapshot));
        savedRulesRef.current = cloneSnapshot(nextSnapshot);
        syncRemoteTariffRules(nextSnapshot, upsertCtx);
      },
    });
  };

  const zoneExamples = buildZoneExamplesFromCatalog(wilayasRef);
  const zones: Array<{ id: WilayaZone; nameFr: string; nameAr: string; wilayasExample: string }> = [
    {
      id: 'Zone1_Local',
      nameFr: 'Zone 1 — Alger & Grand Alger',
      nameAr: 'المنطقة 1 — الجزائر العاصمة وضواحيها',
      wilayasExample: zoneExamples.Zone1_Local,
    },
    {
      id: 'Zone2_Proche',
      nameFr: 'Zone 2 — Proche Mitidja',
      nameAr: 'المنطقة 2 — متيجة والمناطق المجاورة',
      wilayasExample: zoneExamples.Zone2_Proche,
    },
    {
      id: 'Zone3_Nord',
      nameFr: 'Zone 3 — Nord & Métropoles Côtières',
      nameAr: 'المنطقة 3 — الشمال والحواضر الكبرى',
      wilayasExample: zoneExamples.Zone3_Nord,
    },
    {
      id: 'Zone4_Plateaux',
      nameFr: 'Zone 4 — Hauts-Plateaux & Intérieur',
      nameAr: 'المنطقة 4 — الهضاب العليا والداخل',
      wilayasExample: zoneExamples.Zone4_Plateaux,
    },
    {
      id: 'Zone5_Sud',
      nameFr: 'Zone 5 — Oasis & Portes du Sud',
      nameAr: 'المنطقة 5 — الواحات وبوابات الصحراء',
      wilayasExample: zoneExamples.Zone5_Sud,
    },
    {
      id: 'Zone6_GrandSud',
      nameFr: 'Zone 6 — Grand Sud & Frontaliers',
      nameAr: 'المنطقة 6 — أقصى الجنوب والحدود',
      wilayasExample: zoneExamples.Zone6_GrandSud,
    },
  ];

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      scrimClassName="bg-black/50"
      ariaLabel={isAr ? 'شبكة تسعير التوصيل عبر الولايات' : 'Grille Tarifaire des Wilayas & Zones'}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold"
            >
              <MapPin size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'شبكة تسعير التوصيل عبر الولايات' : 'Grille Tarifaire des Wilayas & Zones'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Zones Table */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {zones.map((z) => {
            const rule = tariffRules[z.id];
            return (
              <div
                key={z.id}
                data-sq="card"
                data-sq-border="none"
                className="p-4 bg-[var(--panel)] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <h4 className="font-semibold t-label text-[var(--ink)]">
                      {isAr ? z.nameAr : z.nameFr}
                    </h4>
                    <span className="t-cap text-[var(--muted)]">
                      {z.wilayasExample}
                    </span>
                  </div>
                  <span data-sq="ctl-sm" className="t-small tabular-nums font-semibold px-2.5 py-1 bg-[var(--pri)]/15 text-[var(--brand-text)]">
                    Franchise: {baseWeightThresholdKg} kg
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 t-cap">
                  <LabelInput
                    type="number"
                    label={isAr ? `توصيل للمنزل (${businessCurrency})` : `Domicile (${businessCurrency})`}
                    value={rule.homeBasePriceDzd}
                    onChange={(val) =>
                      handleUpdate(z.id, 'homeBasePriceDzd', parseFloat(val) || 0)
                    }
                  />

                  <LabelInput
                    type="number"
                    label={isAr ? 'استلام مكتب Stop-Desk' : `Stop-Desk (${businessCurrency})`}
                    value={rule.stopDeskBasePriceDzd}
                    onChange={(val) =>
                      handleUpdate(z.id, 'stopDeskBasePriceDzd', parseFloat(val) || 0)
                    }
                  />

                  <LabelInput
                    type="number"
                    label={isAr ? `زيادة الكيلوغرام (+${businessCurrency}/kg)` : `+ Par Kg supp. (${businessCurrency})`}
                    value={rule.overweightPerKgDzd}
                    onChange={(val) =>
                      handleUpdate(z.id, 'overweightPerKgDzd', parseFloat(val) || 0)
                    }
                  />

                  <LabelInput
                    type="number"
                    label={isAr ? `عناية هشة (+${businessCurrency})` : `Fragile (+${businessCurrency})`}
                    value={rule.fragileHandlingSurchargeDzd}
                    onChange={(val) =>
                      handleUpdate(z.id, 'fragileHandlingSurchargeDzd', parseFloat(val) || 0)
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] shrink-0">
          {!isReadOnlyAuditor ? (
            <AtriumButton variant="ghost" size="sm" onClick={handleReset} icon={<RotateCcw size={16} strokeWidth={2} aria-hidden="true" />}>
              {isAr ? 'إعادة ضبط افتراضي' : 'Réinitialiser'}
            </AtriumButton>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <AtriumButton variant="outline" size="sm" onClick={onClose}>
              {isAr ? 'إلغاء' : 'Fermer'}
            </AtriumButton>
            {!isReadOnlyAuditor && (
              <AtriumButton variant="primary" size="sm" onClick={handleSave} icon={<Save size={16} strokeWidth={2} aria-hidden="true" />}>
                {isAr ? 'حفظ التسعيرات' : 'Enregistrer la Grille'}
              </AtriumButton>
            )}
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
