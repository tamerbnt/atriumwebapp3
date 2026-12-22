import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CreditCard,
  Eye,
  FlipHorizontal2,
  ImagePlus,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ARTBOARD_BRAND_SWATCHES,
  CARD_TEMPLATE_REGISTRY,
  DEFAULT_ATRIUM_BRAND_HEX,
  getCardTemplateByKey,
  getSuggestedTemplateForVertical,
  normalizeHex,
  processUploadedLogoFile,
  resolveBrandColorForTemplate,
  type CardLocale,
  type CardLogoStyle,
  type CardSeries,
  type CardTypographyPreset,
} from '../../../lib/cards';
import {
  selectCurrentBusinessFromState,
  selectCurrentCardBrandingFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { CardCanvasPreview, type CardCanvasPreviewHandle } from '../../common/cards/CardCanvasPreview';
import { SettingsAccordionRow } from './SettingsAccordionRow';
import { deleteSiteAssetByUrl, uploadSanitizedLogoToSiteAssets } from '../../../utils/logoStorageHelper';

interface CardBrandingDefaultsPodProps {
  canEdit: boolean;
  isExpanded?: boolean;
  onToggle?: (id: string) => void;
  isHighlighted?: boolean;
}

export const CardBrandingDefaultsPod: React.FC<CardBrandingDefaultsPodProps> = ({
  canEdit,
  isExpanded = true,
  onToggle,
  isHighlighted = false,
}) => {
  const { currentBusiness, branding, language } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      branding: selectCurrentCardBrandingFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );
  const { updateBusinessCardBranding, updateBusinessIdentity } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const locale: CardLocale = isAr ? 'ar' : isEn ? 'en' : 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [seriesTab, setSeriesTab] = useState<CardSeries>(() => {
    const cur = getCardTemplateByKey(branding.defaultTemplateKey);
    return cur.series;
  });
  const [templateKey, setTemplateKey] = useState<string>(branding.defaultTemplateKey);
  const [brandHex, setBrandHex] = useState<string>(branding.brandHex || DEFAULT_ATRIUM_BRAND_HEX);
  const [hexInput, setHexInput] = useState<string>(branding.brandHex || DEFAULT_ATRIUM_BRAND_HEX);
  const [displayName, setDisplayName] = useState<string>(branding.displayName);
  const [returnAddress, setReturnAddress] = useState<string>(branding.returnAddress || '');
  const [returnPhone, setReturnPhone] = useState<string>(branding.returnPhone || '');
  const [logoUrl, setLogoUrl] = useState<string>(branding.logoUrl || '');
  const [logoHasTransparency, setLogoHasTransparency] = useState<boolean>(
    Boolean(branding.logoHasTransparency)
  );
  const [logoEngraved, setLogoEngraved] = useState<boolean>(Boolean(branding.logoEngraved));
  const [baseLogoStyle, setBaseLogoStyle] = useState<CardLogoStyle>(
    branding.baseLogoStyle || 'square_mono'
  );
  const [baseTypography, setBaseTypography] = useState<CardTypographyPreset>(
    branding.baseTypography || 'atrium'
  );
  const [baseUppercase, setBaseUppercase] = useState<boolean>(
    branding.baseUppercase !== false
  );
  const [savedPalettes, setSavedPalettes] = useState(branding.savedPalettes || []);
  const [paletteNameDraft, setPaletteNameDraft] = useState('');
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');
  const [showGuides, setShowGuides] = useState(false);
  const [rtlPreview, setRtlPreview] = useState(isAr);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const logoFileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<CardCanvasPreviewHandle>(null);

  useEffect(() => {
    const nextHex = normalizeHex(branding.brandHex, DEFAULT_ATRIUM_BRAND_HEX);
    setBrandHex(nextHex);
    setHexInput(nextHex);
    setLogoUrl(branding.logoUrl || '');
    setLogoHasTransparency(Boolean(branding.logoHasTransparency));
    setDisplayName(branding.displayName);
    setBaseLogoStyle(branding.baseLogoStyle || 'square_mono');
    setBaseTypography(branding.baseTypography || 'atrium');
    setBaseUppercase(branding.baseUppercase !== false);
  }, [
    currentBusiness.id,
    branding.brandHex,
    branding.logoUrl,
    branding.logoHasTransparency,
    branding.displayName,
    branding.baseLogoStyle,
    branding.baseTypography,
    branding.baseUppercase,
  ]);

  const suggestedTpl = useMemo(
    () => getSuggestedTemplateForVertical(currentBusiness.category),
    [currentBusiness.category]
  );
  const activeTemplate = useMemo(() => getCardTemplateByKey(templateKey), [templateKey]);
  const contrastEval = useMemo(
    () => resolveBrandColorForTemplate(brandHex, activeTemplate),
    [brandHex, activeTemplate]
  );
  const visibleTemplates = useMemo(
    () => CARD_TEMPLATE_REGISTRY.filter((t) => t.series === seriesTab),
    [seriesTab]
  );

  const handleScrubPicker = (nextRaw: string) => {
    const clean = normalizeHex(nextRaw, brandHex);
    previewRef.current?.scrubBrandColor(clean);
    setHexInput(clean);
  };

  const handleCommitHex = (nextRaw: string) => {
    const clean = normalizeHex(nextRaw, brandHex);
    setBrandHex(clean);
    setHexInput(clean);
  };

  const handleLogoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      const res = await processUploadedLogoFile(file);
      if (!res.ok || !res.dataUrl) {
        setLogoError(res.error || L('Invalid logo file.', 'Logo invalide.', 'ملف شعار غير صالح.'));
        return;
      }
      const resolvedUrl = await uploadSanitizedLogoToSiteAssets({
        processed: res,
        accountId: currentBusiness.accountId,
        businessId: currentBusiness.id,
        previousLogoUrl: logoUrl,
        prefix: 'card_logo',
      });
      setLogoUrl(resolvedUrl);
      setLogoHasTransparency(Boolean(res.hasTransparency));
      showToast({
        type: 'success',
        title: L('Card Logo Ready', 'Logo carte prêt', 'شعار البطاقة جاهز'),
        message: L(
          'Sanitized WebP logo saved cleanly.',
          'Logo WebP nettoyé et enregistré.',
          'تمت معالجة الشعار وحفظه بنجاح.'
        ),
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleSavePalette = () => {
    const label = (paletteNameDraft || activeTemplate.nameFr).trim().slice(0, 28);
    const next = [
      { id: `pal_${Date.now()}`, name: label, hex: brandHex },
      ...savedPalettes.filter((p) => p.hex.toUpperCase() !== brandHex.toUpperCase()),
    ].slice(0, 8);
    setSavedPalettes(next);
    setPaletteNameDraft('');
    updateBusinessCardBranding({ savedPalettes: next });
  };

  const handleSaveDefaults = () => {
    const saved = updateBusinessCardBranding({
      defaultTemplateKey: templateKey,
      brandHex,
      displayName: displayName.trim().slice(0, 40) || currentBusiness.displayName || currentBusiness.name,
      returnAddress: returnAddress.trim(),
      returnPhone: returnPhone.trim(),
      logoUrl,
      logoHasTransparency,
      logoEngraved,
      baseLogoStyle,
      baseTypography,
      baseUppercase,
      savedPalettes,
      proofAcknowledgedAt: new Date().toISOString(),
    });
    if (saved) {
      if (logoUrl !== (currentBusiness.logoUrl || '')) {
        updateBusinessIdentity({ logoUrl: logoUrl || '' });
      }
      showToast({
        type: 'success',
        title: L('Card Branding Saved', 'Charte carte enregistrée', 'تم حفظ تصميم البطاقة'),
        message: `${activeTemplate.nameFr} · ${contrastEval.brandEffectiveHex}`,
      });
    }
  };

  return (
    <SettingsAccordionRow
      id="card_branding"
      icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={L(
        'Client Card Studio · 80 Branded Templates',
        'Studio Cartes Clients · 80 Modèles',
        'استوديو بطاقات العملاء · 80 قالباً'
      )}
      summary={
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-[3px] inline-block shrink-0 border border-black/15"
            style={{ backgroundColor: contrastEval.brandEffectiveHex }}
          />
          <span>
            {isAr ? activeTemplate.nameAr : isEn ? activeTemplate.name : activeTemplate.nameFr} ·{' '}
            {contrastEval.brandEffectiveHex}
          </span>
        </span>
      }
      isExpanded={isExpanded}
      isHighlighted={isHighlighted}
      onToggle={onToggle || (() => {})}
      keepMounted={false}
      inlineControl={
        canEdit && isExpanded ? (
          <AtriumButton
            type="button"
            size="sm"
            onClick={handleSaveDefaults}
            icon={<Save size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {L('Save Card Defaults', 'Enregistrer charte', 'حفظ التصميم')}
          </AtriumButton>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left column: Template Picker + Color + Logo + Display Info */}
          <div className="xl:col-span-7 space-y-5">
            {/* Series Switch & 80-Card Lazy Gallery */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {L('1. Select Default Template (80 styles)', '1. Choisir un modèle (80 styles)', '1. اختر القالب الافتراضي (80 نمطاً)')}
                </div>
                <div className="inline-flex flex-wrap rounded-xl bg-[var(--chip)] p-1 gap-1">
                  {(
                    [
                      { id: 0 as CardSeries, label: L('0 · Base (16)', '0 · Base (16)', '0 · الأساس (16)') },
                      { id: 1 as CardSeries, label: L('Series 1 · Verticals (16)', 'Série 1 · Métiers (16)', 'السلسلة 1 (16)') },
                      { id: 2 as CardSeries, label: L('Series 2 · Universal (16)', 'Série 2 · Universels (16)', 'السلسلة 2 (16)') },
                      { id: 3 as CardSeries, label: L('Series 3 · Crafts (16)', 'Série 3 · Techniques (16)', 'السلسلة 3 (16)') },
                      { id: 4 as CardSeries, label: L('Series 4 · Heritage (16)', 'Série 4 · Patrimoines (16)', 'السلسلة 4 (16)') },
                    ]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSeriesTab(tab.id)}
                      className={`px-2.5 py-1 rounded-lg t-cap font-semibold cursor-pointer transition-colors ${
                        seriesTab === tab.id
                          ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-[340px] overflow-y-auto pr-1"
                style={{ contentVisibility: 'auto' }}
              >
                {visibleTemplates.map((tpl) => {
                  const selected = tpl.key === templateKey;
                  const isSuggested = tpl.key === suggestedTpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setTemplateKey(tpl.key)}
                      className={`group text-left rounded-xl p-2 border transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--pri)] bg-[var(--atr-hl)] ring-1 ring-[var(--pri)]'
                          : 'border-[var(--line)] bg-[var(--panel)] hover:border-[var(--muted)]'
                      }`}
                    >
                      <div className="flex justify-center overflow-hidden rounded-lg mb-1.5">
                        <CardCanvasPreview
                          templateKey={tpl.key}
                          side="front"
                          brandHex={brandHex}
                          logoUrl={logoUrl || undefined}
                          logoHasTransparency={logoHasTransparency}
                          logoEngraved={logoEngraved}
                          businessName={displayName || tpl.defaultSampleBusinessName}
                          clientName={isAr ? 'اسم العميل' : isEn ? 'CLIENT NAME' : 'NOM DU CLIENT'}
                          cardNumber="000000000000"
                          kindLabel={tpl.defaultSampleKind}
                          qrPayload={typeof window !== 'undefined' ? window.location.origin : ''}
                          locale={locale}
                          baseLogoStyle={baseLogoStyle}
                          baseTypography={baseTypography}
                          baseUppercase={baseUppercase}
                          widthPx={136}
                          lazy={true}
                          instanceId={`set-${tpl.key}`}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="t-cap font-semibold truncate text-[var(--text-1)]">
                          {isAr ? tpl.nameAr : isEn ? tpl.name : tpl.nameFr}
                        </span>
                        {isSuggested && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-bold shrink-0">
                            {L('Suggested', 'Suggéré', 'مقترح')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {(seriesTab === 0 || activeTemplate.series === 0) && (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="t-cap font-semibold text-[var(--ink)]">
                      {L(
                        'Base Card Options · Logo Format & Typography',
                        'Options Cartes de Base · Format logo & Typographie',
                        'خيارات البطاقات الأساسية · شكل الشعار والخط'
                      )}
                    </span>
                    <label className="inline-flex items-center gap-1.5 t-cap font-medium text-[var(--ink)] cursor-pointer">
                      <LiveSwitch
                        checked={baseUppercase}
                        disabled={!canEdit}
                        aria-label={L('Uppercase titles', 'Majuscules', 'أحرف كبيرة')}
                        onCheckedChange={setBaseUppercase}
                      />
                      <span>{L('Uppercase', 'Majuscules', 'أحرف كبيرة')}</span>
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--muted)]">
                      {L('Logo format', 'Format du logo', 'تنسيق الشعار')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'square_mono' as CardLogoStyle, label: L('Square · 1 color', 'Carré · 1 couleur', 'مربع · لون واحد') },
                          { id: 'round_color' as CardLogoStyle, label: L('Round · multi-color', 'Rond · multicolore', 'دائري · متعدد') },
                          { id: 'wide_mono' as CardLogoStyle, label: L('Wide · 1 color', 'Large · 1 couleur', 'عريض · لون واحد') },
                          { id: 'tall_color' as CardLogoStyle, label: L('Tall · multi-color', 'Haut · multicolore', 'طويل · متعدد') },
                          { id: 'wide_color' as CardLogoStyle, label: L('Wide · multi-color', 'Large · multicolore', 'عريض · متعدد') },
                          { id: 'none' as CardLogoStyle, label: L('No logo', 'Aucun logo', 'بدون شعار') },
                        ]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setBaseLogoStyle(opt.id)}
                          className={`px-2 py-1 rounded-lg t-cap font-semibold border cursor-pointer transition-colors ${
                            baseLogoStyle === opt.id
                              ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                              : 'border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--muted)]">
                      {L('Typography preset', 'Typographie', 'الخط')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'atrium' as CardTypographyPreset, label: 'Atrium · Barlow + Inter' },
                          { id: 'serif' as CardTypographyPreset, label: 'Serif · Playfair' },
                          { id: 'geometric' as CardTypographyPreset, label: L('Geometric · Manrope', 'Géométrique · Manrope', 'هندسي · Manrope') },
                          { id: 'slab' as CardTypographyPreset, label: 'Slab · Fraunces' },
                          { id: 'arabic_rtl' as CardTypographyPreset, label: L('Arabic · Cairo (RTL)', 'Arabe · Cairo (RTL)', 'عربي · Cairo (RTL)') },
                        ]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setBaseTypography(opt.id)}
                          className={`px-2 py-1 rounded-lg t-cap font-semibold border cursor-pointer transition-colors ${
                            baseTypography === opt.id
                              ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                              : 'border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(activeTemplate.baseSurface === 'cla' || activeTemplate.baseSurface === 'duo') && (
                    <div className="text-[11px] text-[var(--muted)] leading-snug pt-1 border-t border-[var(--atr-divider)]">
                      {L(
                        'Clair & Duo surfaces automatically darken pale brand colors on light backgrounds for crisp print legibility.',
                        'Surfaces Clair & Duo : les teintes claires sont automatiquement assombries sur fond blanc pour rester lisibles à l’impression.',
                        'خلفيات الفاتح والمزدوج تقوم بتغميق الألوان الباهتة تلقائياً لضمان وضوح الطباعة.'
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Brand Color Studio */}
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="t-small font-semibold flex items-center gap-1.5 text-[var(--ink)]">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Palette size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  {L('2. Brand Color & Readability Guard', '2. Couleur de marque & Lisibilité', '2. لون العلامة والتباين')}
                </div>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => handleCommitHex(DEFAULT_ATRIUM_BRAND_HEX)}
                  className="inline-flex items-center gap-1 t-cap font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                  {L('Reset Atrium Orange', 'Orange Atrium', 'البرتقالي الافتراضي')}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ARTBOARD_BRAND_SWATCHES.map((sw) => {
                  const active = sw.hex.toUpperCase() === brandHex.toUpperCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleCommitHex(sw.hex)}
                      title={isEn ? sw.name : sw.nameFr}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                        active ? 'scale-110 border-[var(--ink)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    >
                      {active && <span className="inline-flex items-center justify-center shrink-0 text-[var(--on-pri)]"><Check size={16} strokeWidth={2} aria-hidden="true" className="drop-shadow" /></span>}
                    </button>
                  );
                })}

                <input
                  type="color"
                  aria-label={L('Pick custom brand color', 'Sélecteur de couleur', 'اختيار لون مخصص')}
                  disabled={!canEdit}
                  value={brandHex}
                  onInput={(e) => handleScrubPicker((e.target as HTMLInputElement).value)}
                  onChange={(e) => handleCommitHex(e.target.value)}
                  className="w-9 h-7 rounded border border-[var(--atr-divider)] cursor-pointer bg-transparent p-0"
                />

                <input
                  type="text"
                  disabled={!canEdit}
                  value={hexInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setHexInput(v);
                    if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                      handleCommitHex(v);
                    }
                  }}
                  onBlur={() => handleCommitHex(hexInput)}
                  maxLength={7}
                  aria-label="Brand Hex"
                  className="w-24 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] font-mono t-cap uppercase"
                />

                <span
                  className="px-2.5 py-1 rounded-full t-cap font-semibold border border-black/10"
                  style={{
                    backgroundColor: contrastEval.brandEffectiveHex,
                    color: contrastEval.textOnBrandHex,
                  }}
                >
                  {L('Text on color', 'Texte sur la couleur', 'النص على اللون')} · {contrastEval.onBrandContrast.toFixed(1)}:1 ({contrastEval.onBrandGrade})
                </span>
              </div>

              {contrastEval.wasAdjusted && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 t-cap text-amber-900 dark:text-amber-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />
                    {L(
                      `Color adjusted for readability on ${activeTemplate.name}`,
                      `Couleur ajustée pour la lisibilité sur ${activeTemplate.nameFr}`,
                      `تم تعديل درجة اللون تلقائياً لوضوح القراءة`
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <span className="w-3.5 h-3.5 rounded border border-black/20" style={{ backgroundColor: contrastEval.brandHex }} />
                    {contrastEval.brandHex} →
                    <span className="w-3.5 h-3.5 rounded border border-black/20" style={{ backgroundColor: contrastEval.brandEffectiveHex }} />
                    {contrastEval.brandEffectiveHex}
                  </span>
                </div>
              )}

              {/* Saved tenant palettes */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={paletteNameDraft}
                  onChange={(e) => setPaletteNameDraft(e.target.value)}
                  placeholder={L('Palette name (optional)', 'Nom de palette (optionnel)', 'اسم اللوحة (اختياري)')}
                  className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] t-cap w-44"
                />
                {canEdit && (
                  <AtriumButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleSavePalette}
                    icon={<BookmarkPlus size={16} strokeWidth={2} aria-hidden="true" />}
                  >
                    {L('Save Palette', 'Mémoriser', 'حفظ اللون')}
                  </AtriumButton>
                )}
                {savedPalettes.map((pal) => (
                  <span
                    key={pal.id}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--chip)] border border-[var(--line)] t-cap"
                  >
                    <button
                      type="button"
                      onClick={() => handleCommitHex(pal.hex)}
                      className="inline-flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: pal.hex }} />
                      {pal.name}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = savedPalettes.filter((p) => p.id !== pal.id);
                          setSavedPalettes(next);
                          updateBusinessCardBranding({ savedPalettes: next });
                        }}
                        className="text-[var(--muted)] hover:text-[var(--atr-danger)] cursor-pointer"
                        aria-label={`Delete palette ${pal.name}`}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Logo Upload & Business Display Text */}
            <div className="pt-3 border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={L('Business Name on Card (max 40 chars)', 'Nom affiché sur la carte (max 40)', 'اسم المنشأة على البطاقة (40 حرف)')}
                value={displayName}
                disabled={!canEdit}
                onChange={(val) => setDisplayName(val.slice(0, 40))}
              />
              <LabelInput
                label={L('Back Return Phone', 'Téléphone verso (perte)', 'هاتف الإرجاع في الخلف')}
                value={returnPhone}
                disabled={!canEdit}
                onChange={setReturnPhone}
                placeholder="+213 550 00 00 00"
              />
              <div className="sm:col-span-2">
                <LabelInput
                  label={L('Back Return Address', 'Adresse de retour (verso)', 'عنوان الإرجاع في الخلف')}
                  value={returnAddress}
                  disabled={!canEdit}
                  onChange={setReturnAddress}
                  placeholder="14 Rue Didouche Mourad, Alger"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--panel)]">
                <div className="space-y-0.5">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {L('Card Logo (PNG / JPG / WebP / SVG ≤ 1.5 MB)', 'Logo carte (PNG / JPG / WebP / SVG ≤ 1,5 Mo)', 'شعار البطاقة (PNG / JPG / WebP / SVG)')}
                  </div>
                  <div className="t-cap text-[var(--muted)]">
                    {L(
                      'Falls back to 2-letter monogram if omitted. Animated rasters rejected.',
                      'Monogramme 2 lettres automatique si absent. GIF/APNG bloqués.',
                      'يتحول تلقائياً إلى أحرف مختصرة عند عدم الرفع.'
                    )}
                  </div>
                  {logoError && (
                    <div className="t-cap text-rose-600 font-medium flex items-center gap-1 pt-0.5">
                      <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                      {logoError}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoPicked}
                    className="hidden"
                  />
                  {canEdit && (
                    <AtriumButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isUploadingLogo}
                      onClick={() => logoFileRef.current?.click()}
                      icon={<ImagePlus size={16} strokeWidth={2} aria-hidden="true" />}
                    >
                      {isUploadingLogo
                        ? L('Validating…', 'Validation…', 'جارٍ الفحص…')
                        : L('Upload Logo', 'Importer Logo', 'رفع شعار')}
                    </AtriumButton>
                  )}
                  {logoUrl && canEdit && (
                    <AtriumButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void deleteSiteAssetByUrl(logoUrl);
                        setLogoUrl('');
                        setLogoError(null);
                      }}
                      icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                    >
                      {L('Monogram', 'Monogramme', 'إزالة')}
                    </AtriumButton>
                  )}
                </div>
                {logoUrl && (
                  <div className="w-full flex items-center justify-between pt-2 border-t border-[var(--atr-divider)]">
                    <span className="t-cap text-[var(--text-2)]">
                      {L('Monochrome engraved effect on textured/metal styles', 'Effet gravé monochrome sur styles texturés/métal', 'تأثير حفر أحادي اللون على القوالب المعدنية')}
                    </span>
                    <LiveSwitch
                      checked={logoEngraved}
                      disabled={!canEdit}
                      aria-label="Monochrome engraved logo"
                      onCheckedChange={setLogoEngraved}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right column: Live Interactive Front/Back Preview + Proof Notice */}
          <div className="xl:col-span-5 flex flex-col justify-between gap-4 p-4 rounded-2xl bg-[var(--panel)] border border-[var(--line)]">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {activeTemplate.nameFr} · <span className="t-cap text-[var(--muted)]">{activeTemplate.era}</span>
                  </div>
                  <div className="t-cap text-[var(--muted)]">{activeTemplate.material}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewSide((s) => (s === 'front' ? 'back' : 'front'))}
                    className="px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] t-cap font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FlipHorizontal2 size={16} strokeWidth={2} aria-hidden="true" />
                    {previewSide === 'front' ? L('Back', 'Verso', 'الخلف') : L('Front', 'Recto', 'الأمام')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGuides((g) => !g)}
                    className={`px-2.5 py-1 rounded-lg border t-cap font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      showGuides
                        ? 'bg-pink-50 border-pink-400 text-pink-700'
                        : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    <Eye size={16} strokeWidth={2} aria-hidden="true" />
                    {L('4mm Safe Zone', 'Zone 4mm', 'منطقة الأمان')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRtlPreview((r) => !r)}
                    className={`px-2 py-1 rounded-lg border t-cap font-semibold cursor-pointer ${
                      rtlPreview
                        ? 'bg-[var(--hero)] text-[var(--hero-t)] border-[var(--hero)]'
                        : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {rtlPreview ? 'AR/RTL' : 'FR/LTR'}
                  </button>
                </div>
              </div>

              <div className="flex justify-center py-3">
                <CardCanvasPreview
                  ref={previewRef}
                  templateKey={templateKey}
                  side={previewSide}
                  brandHex={brandHex}
                  logoUrl={logoUrl || undefined}
                  logoHasTransparency={logoHasTransparency}
                  logoEngraved={logoEngraved}
                  businessName={displayName || currentBusiness.displayName || currentBusiness.name}
                  clientName={rtlPreview ? 'اسم العميل' : isEn ? 'CLIENT NAME' : 'NOM DU CLIENT'}
                  cardNumber="000000000000"
                  kindLabel={activeTemplate.defaultSampleKind}
                  qrPayload={typeof window !== 'undefined' ? window.location.origin : ''}
                  returnAddress={returnAddress || currentBusiness.address}
                  returnPhone={returnPhone || currentBusiness.phone}
                  nfcFitted={true}
                  locale={rtlPreview || (activeTemplate.series === 0 && baseTypography === 'arabic_rtl') ? 'ar' : 'fr'}
                  baseLogoStyle={baseLogoStyle}
                  baseTypography={baseTypography}
                  baseUppercase={baseUppercase}
                  showGuides={showGuides}
                  showBleed={showGuides}
                  widthPx={296}
                  instanceId={`settings-main-${previewSide}`}
                />
              </div>
            </div>

            <div className="rounded-xl bg-[var(--card)] p-3 border border-[var(--line)] t-cap text-[var(--muted)] space-y-1">
              <div className="font-semibold text-[var(--ink)]">
                {L('Screen vs Print Color Notice', 'Notice d’épreuve écran / impression', 'ملاحظة تطابق الألوان')}
              </div>
              <p className="m-0 leading-relaxed">
                {L(
                  'Screen preview (RGB) may differ slightly from physical PVC printing (CMYK). A test print proof is recommended before ordering bulk PVC/NFC cards.',
                  "Le rendu à l'écran (RVB) peut différer légèrement de l'impression (CMJN). Un essai d'impression est conseillé.",
                  'قد يختلف عرض الشاشة (RGB) قليلاً عن الطباعة (CMYK). يُنصح بإجراء تجربة طباعة أولية.'
                )}
              </p>
            </div>
          </div>
      </div>
    </SettingsAccordionRow>
  );
};
