import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Receipt,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Save,
  ImagePlus,
  Trash2,
  Check,
  Palette,
  RotateCcw,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentCardBrandingFromState,
  showToast,
} from '../../../services/store';
import {
  BusinessSize,
  CategorySpecificSettings,
  CurrencyCode,
  FiscalProfile,
  ReceiptConfig,
} from '../../../types/index';
import {
  getDefaultFiscalLicenseLabel,
  validateFiscalProfile,
} from '../../../utils/businessConfig';
import {
  useEffectiveRoleKey,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../hooks/useIsReadOnlyAuditor';
import {
  BUSINESS_SIZE_TIERS,
  getBusinessSizeMeta,
  getStandardRolesForCategorySize,
  resolveBusinessSize,
} from '../../../utils/roleCatalog';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { DEFAULT_NEGATIVE_VARIANCE_PIN_THRESHOLD_CENTIMES } from '../../../utils/step6Persistence';
import { storageService } from '../../../lib/supabase/services/storageService';
import { deleteSiteAssetByUrl } from '../../../utils/logoStorageHelper';
import {
  DEFAULT_ATRIUM_BRAND_HEX,
  computeBusinessMonogram,
  contrastRatio,
  normalizeHex,
  pickTextOnBrand,
  processUploadedLogoFile,
} from '../../../lib/cards';
import { BusinessBrandTile } from '../../common/BusinessBrandTile';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { BeadTabs } from '../../ui/live';
import { motion } from '../../../atrium/motion/env';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { getCategoryGovernanceBlueprint } from '../../../utils/organizationGovernanceEngine';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { resolveOrganizationContextForCategory } from '../../../utils/settingsPolicyResolver';
import type { BusinessProfileType, BusinessTaxRegime } from '../../../types/index';
import { SettingsAccordionRow, useSettingsExpandGroup } from './SettingsAccordionRow';
import { SettingsCategoryReferenceCatalogs } from './SettingsCategoryReferenceCatalogs';
import { useGuideEnsureTab } from '../../../guide/useGuideEnsureTab';

const GUIDE_BUSINESS_SUBTABS = [
  'profile_ids',
  'fiscal_closure',
  'numbering',
  'templates',
  'attachments',
  'category_rules',
] as const;

const BUSINESS_SECTION_ALIASES: Record<string, string> = {
  business_identity: 'biz_identity',
  fiscal_calendar: 'fiscal_closure',
  doc_numbering: 'numbering',
  doc_templates: 'templates',
  template_defaults: 'templates',
  org_attachments: 'attachments',
};

const CardBrandingDefaultsPod = React.lazy(() =>
  import('./CardBrandingDefaultsPod').then((m) => ({ default: m.CardBrandingDefaultsPod }))
);
const FiscalCalendarClosurePod = React.lazy(() =>
  import('./FiscalCalendarClosurePod').then((m) => ({ default: m.FiscalCalendarClosurePod }))
);
const DocumentNumberingPod = React.lazy(() =>
  import('./DocumentNumberingPod').then((m) => ({ default: m.DocumentNumberingPod }))
);
const DocumentTemplatesStudioPod = React.lazy(() =>
  import('./DocumentTemplatesStudioPod').then((m) => ({ default: m.DocumentTemplatesStudioPod }))
);
const OrganizationAttachmentsPod = React.lazy(() =>
  import('./OrganizationAttachmentsPod').then((m) => ({ default: m.OrganizationAttachmentsPod }))
);

const DOCUMENT_ACCENT_SWATCHES = [
  { hex: '#E8643F', label: 'Atrium Terracotta', labelFr: 'Terracotta Atrium', labelAr: 'تيراكوتا أتريوم' },
  { hex: '#1F6F5C', label: 'Emerald Pine', labelFr: 'Pin émeraude', labelAr: 'أخضر زمردي' },
  { hex: '#2F4B8A', label: 'Cobalt Indigo', labelFr: 'Indigo cobalt', labelAr: 'أزرق كوبالت' },
  { hex: '#B7791F', label: 'Ochre Gold', labelFr: 'Or ocre', labelAr: 'ذهبي مغري' },
  { hex: '#8A3FA8', label: 'Royal Plum', labelFr: 'Prune royale', labelAr: 'بنفسجي ملكي' },
  { hex: '#F2C94C', label: 'Amber Sun', labelFr: 'Ambre clair', labelAr: 'أصفر عنبري' },
] as const;

interface SettingsBusinessFiscalTabProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const SettingsBusinessFiscalTab: React.FC<SettingsBusinessFiscalTabProps> = ({
  isViewOnly = false,
  focusSection,
  onClearFocus,
}) => {
  const {
    currentBusiness,
    currentBusinessConfig,
    cardBranding,
    currentBranchId,
    language,
    receiptConfig,
    settingsBusinessSubTab,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      cardBranding: selectCurrentCardBrandingFromState(s),
      currentBranchId: s.currentBranchId,
      language: s.language,
      receiptConfig: s.receiptConfig,
      settingsBusinessSubTab: s.settingsBusinessSubTab || 'profile_ids',
    }),
    shallowEqualObjects
  );
  const {
    updateBusinessIdentity,
    updateBusinessConfig,
    updateBusinessSize,
    updateReceiptConfig,
    updateBusinessCardBranding,
    setSettingsBusinessSubTab,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const effectiveRoleKey = useEffectiveRoleKey();
  const settingsMode = useScreenAccessMode('settings');
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';
  const category = currentBusiness.category;
  const blueprint = getCategoryGovernanceBlueprint(category);
  const langKey = (isAr ? 'ar' : isFr ? 'fr' : 'en') as 'en' | 'fr' | 'ar';
  const currentBusinessSize = resolveBusinessSize(currentBusinessConfig, category);
  const businessSizeMeta = getBusinessSizeMeta(currentBusinessSize);
  const standardRolesForSize = getStandardRolesForCategorySize(category, currentBusinessSize);

  // Identity & Branding state
  const [bizName, setBizName] = useState(currentBusiness.name || '');
  const [bizDisplayName, setBizDisplayName] = useState(currentBusiness.displayName || currentBusiness.name || '');
  const [bizAddress, setBizAddress] = useState(currentBusiness.address || '');
  const [bizPhone, setBizPhone] = useState(currentBusiness.phone || '');
  const [bizEmail, setBizEmail] = useState(
    currentBusiness.email || currentBusinessConfig.fiscalProfile?.email || ''
  );
  const [bizLogoUrl, setBizLogoUrl] = useState(cardBranding.logoUrl || currentBusiness.logoUrl || '');
  const [logoHasTransparency, setLogoHasTransparency] = useState<boolean>(
    Boolean(cardBranding.logoHasTransparency)
  );
  const [accentHex, setAccentHex] = useState<string>(
    normalizeHex(cardBranding.brandHex, DEFAULT_ATRIUM_BRAND_HEX)
  );
  const [hexInput, setHexInput] = useState<string>(
    normalizeHex(cardBranding.brandHex, DEFAULT_ATRIUM_BRAND_HEX)
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isDraggingLogo, setIsDraggingLogo] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Fiscal & TVA state
  const [currency, setCurrency] = useState<CurrencyCode>(currentBusinessConfig.currency || 'DZD');
  const [defaultTvaRate, setDefaultTvaRate] = useState<number>(currentBusinessConfig.defaultTvaRate ?? 19);
  const [applyTimbreFiscal, setApplyTimbreFiscal] = useState<boolean>(
    currentBusinessConfig.applyTimbreFiscal ?? true
  );
  const [fiscal, setFiscal] = useState<FiscalProfile>({ ...currentBusinessConfig.fiscalProfile });
  const [invoiceFooter, setInvoiceFooter] = useState<string>(currentBusinessConfig.invoiceFooter || '');
  const [catSettings, setCatSettings] = useState<CategorySpecificSettings>({
    ...currentBusinessConfig.categorySettings,
  });
  const [negVariancePinThresholdDzd, setNegVariancePinThresholdDzd] = useState<number>(() =>
    centimesToDzd(
      currentBusinessConfig.negativeVariancePinThresholdCentimes ??
        DEFAULT_NEGATIVE_VARIANCE_PIN_THRESHOLD_CENTIMES
    )
  );
  const [posReceipt, setPosReceipt] = useState<ReceiptConfig>({ ...receiptConfig });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [showSecondaryLegalIds, setShowSecondaryLegalIds] = useState(false);

  const [templateInitialView, setTemplateInitialView] = useState<'templates' | 'defaults'>(() =>
    settingsBusinessSubTab === 'template_defaults' ? 'defaults' : 'templates'
  );

  const capabilities = useMemo(
    () => resolveCategoryCapabilities(currentBusiness.category, effectiveRoleKey, currentBusinessConfig),
    [currentBusiness.category, effectiveRoleKey, currentBusinessConfig]
  );
  const orgContext = useMemo(
    () =>
      resolveOrganizationContextForCategory({
        category,
        config: currentBusinessConfig,
        capabilities,
      }),
    [category, currentBusinessConfig, capabilities]
  );
  const recommendedIdsSet = new Set<string>(orgContext.recommendedLegalIds || []);
  const shouldShowLegalId = (idKey: string, hasValue?: string | null) =>
    showSecondaryLegalIds || recommendedIdsSet.has(idKey) || Boolean(hasValue && hasValue.trim());

  const identityRef = useRef<HTMLFormElement>(null);
  const fiscalRef = useRef<HTMLDivElement>(null);
  const rulesRef = useRef<HTMLDivElement>(null);

  // Sync local form state when switching business, category, or receiving cloud updates
  useEffect(() => {
    setBizName(currentBusiness.name || '');
    setBizDisplayName(currentBusiness.displayName || currentBusiness.name || '');
    setBizAddress(currentBusiness.address || '');
    setBizPhone(currentBusiness.phone || '');
    setBizEmail(currentBusiness.email || currentBusinessConfig.fiscalProfile?.email || '');
    setBizLogoUrl(cardBranding.logoUrl || currentBusiness.logoUrl || '');
    setLogoHasTransparency(Boolean(cardBranding.logoHasTransparency));
    const normalizedBrand = normalizeHex(cardBranding.brandHex, DEFAULT_ATRIUM_BRAND_HEX);
    setAccentHex(normalizedBrand);
    setHexInput(normalizedBrand);
    setLogoError(null);
    setCurrency(currentBusinessConfig.currency || 'DZD');
    setDefaultTvaRate(currentBusinessConfig.defaultTvaRate ?? 19);
    setApplyTimbreFiscal(currentBusinessConfig.applyTimbreFiscal ?? true);
    setFiscal({
      profileType: blueprint.defaultProfileType,
      taxRegime: blueprint.defaultTaxRegime,
      ...currentBusinessConfig.fiscalProfile,
    });
    setInvoiceFooter(currentBusinessConfig.invoiceFooter || '');
    setCatSettings({ ...currentBusinessConfig.categorySettings });
    setNegVariancePinThresholdDzd(
      centimesToDzd(
        currentBusinessConfig.negativeVariancePinThresholdCentimes ??
          DEFAULT_NEGATIVE_VARIANCE_PIN_THRESHOLD_CENTIMES
      )
    );
    setPosReceipt({ ...receiptConfig });
    setErrors({});
  }, [
    currentBusiness.id,
    currentBusiness.category,
    currentBusinessConfig.updatedAt,
    cardBranding.brandHex,
    cardBranding.logoUrl,
    cardBranding.logoHasTransparency,
  ]);

  const expandGroup = useSettingsExpandGroup({
    defaultExpandedId: null,
    focusSection,
    sectionAliases: BUSINESS_SECTION_ALIASES,
    onClearFocus,
    allowMultiple: true,
  });

  useEffect(() => {
    if (!focusSection) return;
    if (focusSection === 'fiscal_calendar' || focusSection === 'fiscal_closure') {
      setSettingsBusinessSubTab('fiscal_closure');
    } else if (focusSection === 'doc_numbering' || focusSection === 'numbering') {
      setSettingsBusinessSubTab('numbering');
    } else if (focusSection === 'doc_templates' || focusSection === 'templates') {
      setTemplateInitialView('templates');
      setSettingsBusinessSubTab('templates');
    } else if (focusSection === 'template_defaults') {
      setTemplateInitialView('defaults');
      setSettingsBusinessSubTab('templates');
    } else if (focusSection === 'org_attachments' || focusSection === 'attachments') {
      setSettingsBusinessSubTab('attachments');
    } else if (
      focusSection === 'category_rules' ||
      focusSection === 'edu_classrooms' ||
      focusSection === 'hammam_config' ||
      focusSection === 'garage_bays' ||
      focusSection === 'medical_practitioners' ||
      focusSection === 'mfg_machines'
    ) {
      setSettingsBusinessSubTab('category_rules');
    } else if (
      focusSection === 'biz_identity' ||
      focusSection === 'business_identity' ||
      focusSection === 'card_branding' ||
      focusSection === 'fiscal_profile'
    ) {
      setSettingsBusinessSubTab('profile_ids');
    }

    if (
      focusSection === 'fiscal_calendar' ||
      focusSection === 'fiscal_closure' ||
      focusSection === 'doc_numbering' ||
      focusSection === 'numbering' ||
      focusSection === 'doc_templates' ||
      focusSection === 'templates' ||
      focusSection === 'template_defaults' ||
      focusSection === 'org_attachments' ||
      focusSection === 'attachments'
    ) {
      setHighlighted(BUSINESS_SECTION_ALIASES[focusSection] || focusSection);
      const timer = setTimeout(() => {
        setHighlighted(null);
        onClearFocus?.();
      }, 2400);
      return () => clearTimeout(timer);
    }
  }, [focusSection, onClearFocus, setSettingsBusinessSubTab]);

  const commitAccentHex = (rawHex: string, persist = true) => {
    const clean = normalizeHex(rawHex, accentHex);
    setAccentHex(clean);
    setHexInput(clean);
    if (persist && canEdit) {
      updateBusinessCardBranding({ brandHex: clean });
    }
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!bizName.trim()) {
      setErrors((prev) => ({
        ...prev,
        bizName: L('Business name is required.', 'Le nom commercial est obligatoire.', 'اسم المنشأة مطلوب.'),
      }));
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.bizName;
      return next;
    });
    const nextDisplay = bizDisplayName.trim() || bizName.trim();
    const cleanEmail = bizEmail.trim();
    updateBusinessIdentity({
      name: bizName.trim(),
      displayName: nextDisplay,
      address: bizAddress.trim(),
      phone: bizPhone.trim(),
      email: cleanEmail || undefined,
      logoUrl: bizLogoUrl || undefined,
    });
    updateBusinessConfig({
      fiscalProfile: {
        ...fiscal,
        email: cleanEmail || undefined,
      },
    });
    updateBusinessCardBranding({
      brandHex: accentHex,
      displayName: nextDisplay.slice(0, 40),
      returnAddress: bizAddress.trim(),
      returnPhone: bizPhone.trim(),
      logoUrl: bizLogoUrl || '',
      logoHasTransparency,
    });
  };

  const processLogoUploadFile = async (file: File) => {
    if (!file || !canEdit) return;
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      const processed = await processUploadedLogoFile(file);
      if (!processed.ok || !processed.dataUrl) {
        const errMsg = processed.error || L('Invalid logo file.', 'Logo invalide.', 'ملف شعار غير صالح.');
        setLogoError(errMsg);
        showToast({
          type: 'error',
          title: L('Invalid Logo Image', 'Logo invalide', 'صورة الشعار غير صالحة'),
          message: errMsg,
        });
        return;
      }

      let resolvedUrl = processed.dataUrl;
      const previousLogoUrl = bizLogoUrl;
      try {
        const blobRes = await fetch(processed.dataUrl);
        const cleanBlob = await blobRes.blob();
        const ext =
          processed.mime === 'image/svg+xml'
            ? 'svg'
            : processed.mime === 'image/webp'
            ? 'webp'
            : 'png';
        const cleanFile = new File([cleanBlob], `logo.${ext}`, {
          type: processed.mime || 'image/webp',
        });
        const uploaded = await storageService.uploadScopedFile({
          bucket: 'site-assets',
          file: cleanFile,
          accountId: currentBusiness.accountId,
          businessId: currentBusiness.id,
          branchId: currentBranchId,
          prefix: 'logo',
        });
        if (!uploaded.success) {
          const errMsg =
            uploaded.error ||
            L('Logo upload failed. Please try again.', 'Échec du téléversement du logo. Veuillez réessayer.', 'فشل رفع الشعار. يرجى المحاولة مرة أخرى.');
          setLogoError(errMsg);
          showToast({
            type: 'error',
            title: L('Logo Upload Failed', 'Échec du téléversement', 'فشل رفع الشعار'),
            message: errMsg,
          });
          return;
        }
        if (uploaded.publicUrl || uploaded.localPreviewUrl) {
          resolvedUrl = uploaded.publicUrl || uploaded.localPreviewUrl || resolvedUrl;
          if (uploaded.publicUrl && previousLogoUrl && previousLogoUrl.includes('/site-assets/') && previousLogoUrl !== resolvedUrl) {
            const markerIdx = previousLogoUrl.indexOf('/site-assets/');
            const oldPath = decodeURIComponent(
              previousLogoUrl.slice(markerIdx + '/site-assets/'.length).split('?')[0]
            );
            if (oldPath) {
              void storageService.deleteScopedFiles('site-assets', [oldPath]);
            }
          }
        }
      } catch (err) {
        const errMsg =
          err instanceof Error && err.message
            ? err.message
            : L('Logo upload failed. Please try again.', 'Échec du téléversement du logo. Veuillez réessayer.', 'فشل رفع الشعار. يرجى المحاولة مرة أخرى.');
        setLogoError(errMsg);
        showToast({
          type: 'error',
          title: L('Logo Upload Failed', 'Échec du téléversement', 'فشل رفع الشعار'),
          message: errMsg,
        });
        return;
      }

      const nextHasTransparency = Boolean(processed.hasTransparency);
      setBizLogoUrl(resolvedUrl);
      setLogoHasTransparency(nextHasTransparency);

      const nextDisplay = bizDisplayName.trim() || bizName.trim() || currentBusiness.displayName;
      updateBusinessIdentity({
        name: bizName.trim() || currentBusiness.name,
        displayName: nextDisplay,
        address: bizAddress.trim(),
        phone: bizPhone.trim(),
        logoUrl: resolvedUrl,
      });
      updateBusinessCardBranding({
        logoUrl: resolvedUrl,
        logoHasTransparency: nextHasTransparency,
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await processLogoUploadFile(file);
    }
  };

  const handleRemoveLogo = () => {
    if (!canEdit) return;
    void deleteSiteAssetByUrl(bizLogoUrl);
    setBizLogoUrl('');
    setLogoHasTransparency(false);
    setLogoError(null);
    const nextDisplay = bizDisplayName.trim() || bizName.trim() || currentBusiness.displayName;
    updateBusinessIdentity({
      name: bizName.trim() || currentBusiness.name,
      displayName: nextDisplay,
      address: bizAddress.trim(),
      phone: bizPhone.trim(),
      logoUrl: '',
    });
    updateBusinessCardBranding({
      logoUrl: '',
      logoHasTransparency: false,
    });
  };

  const handleSaveFiscalAndRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const validationErrors = validateFiscalProfile(fiscal, defaultTvaRate, language);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    updateBusinessConfig({
      currency,
      defaultTvaRate,
      applyTimbreFiscal,
      fiscalProfile: fiscal,
      invoiceFooter: invoiceFooter.trim() || undefined,
      categorySettings: catSettings,
      negativeVariancePinThresholdCentimes: Math.max(
        0,
        dzdToCentimes(Number.isFinite(negVariancePinThresholdDzd) ? negVariancePinThresholdDzd : 0)
      ),
    });
    if (category === 'pos_inventory') {
      updateReceiptConfig(posReceipt);
    }
  };

  const updateSetting = <K extends keyof CategorySpecificSettings>(
    key: K,
    val: CategorySpecificSettings[K]
  ) => {
    setCatSettings((prev) => ({ ...prev, [key]: val }));
  };

  const licenseLabel = getDefaultFiscalLicenseLabel(category, language);
  const previewBrandName = bizDisplayName.trim() || bizName.trim() || currentBusiness.displayName || currentBusiness.name || 'Atrium';
  const monogramPreview = computeBusinessMonogram(previewBrandName);
  const paperContrast = contrastRatio(accentHex, '#FFFFFF');
  const paperContrastFormatted = isFr
    ? paperContrast.toFixed(1).replace('.', ',')
    : paperContrast.toFixed(1);
  const isAccentReadableOnPaper = paperContrast >= 3.0;
  const tileForeground = pickTextOnBrand(accentHex);

  const normalizedBusinessSubTab =
    settingsBusinessSubTab === 'template_defaults' ? 'templates' : settingsBusinessSubTab;

  const activeSubTab = (
    [
      'profile_ids',
      'fiscal_closure',
      'numbering',
      'templates',
      'attachments',
      'category_rules',
    ].includes(normalizedBusinessSubTab)
      ? normalizedBusinessSubTab
      : 'profile_ids'
  ) as
    | 'profile_ids'
    | 'fiscal_closure'
    | 'numbering'
    | 'templates'
    | 'attachments'
    | 'category_rules';

  const subTabTransition = useTabTransition(activeSubTab, { kind: 'bead' });
  const displaySubTab = subTabTransition.settledTab;

  useGuideEnsureTab(
    'settings_business_fiscal',
    GUIDE_BUSINESS_SUBTABS,
    (tab) => {
      if (tab === 'templates') {
        setTemplateInitialView('templates');
      }
      setSettingsBusinessSubTab(tab);
    }
  );

  const isCurrencyLocked = Boolean(currentBusinessConfig.currencyLocked);
  const activeTaxRegime = fiscal.taxRegime || 'reel';

  return (
    <div className="flex flex-col gap-[var(--card-gap,12px)]">
      {/* Mon Entreprise Organization Governance Sub-navigation (6 consolidated tabs, reactive to category) */}
      <div data-guide-target="settings-business-subtabs" className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="t-pod text-[var(--text-1)]">
            {L('My Organization', 'Mon entreprise', 'مؤسستي')} · {previewBrandName}
          </h2>
          <span className="t-cap font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]">
            {isAr ? blueprint.labelAr : isFr ? blueprint.labelFr : blueprint.labelEn}
          </span>
        </div>
        <BeadTabs
          value={activeSubTab}
          onValueChange={(val) => {
            if (val === 'templates') {
              setTemplateInitialView('templates');
            }
            setSettingsBusinessSubTab(val);
          }}
          onTransitionSettle={subTabTransition.notifySettled}
          aria-label={L('Organization governance sections', "Sections Mon entreprise", 'أقسام المؤسسة')}
          options={[
            { value: 'profile_ids', label: L('Profile & Legal IDs', 'Profil & Identifiants', 'الملف والمعرفات') },
            { value: 'fiscal_closure', label: L('Fiscal Year & Closure', 'Exercice comptable', 'السنة المالية') },
            { value: 'numbering', label: L('Numbering', 'Numérotation', 'الترقيم') },
            { value: 'templates', label: L('Print Templates', 'Modèles d’impression', 'نماذج الطباعة') },
            { value: 'attachments', label: L('Attachments', 'Pièces jointes', 'المرفقات') },
            { value: 'category_rules', label: L('Sector Rules', 'Paramètres métier', 'قواعد النشاط') },
          ]}
        />
      </div>

      <TabTransitionPanel
        isSwitching={subTabTransition.isSwitching}
        revealKey={subTabTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              activeSubTab === 'numbering' || activeSubTab === 'attachments'
                ? 'collection_table'
                : activeSubTab === 'templates'
                ? 'collection_grid'
                : 'form_cards'
            }
          />
        }
      >
      <div className="flex flex-col gap-[var(--card-gap,12px)]">
      {!canEdit && (
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'rgba(245,158,11,0.45)' } as React.CSSProperties}
          className="p-[var(--s3,12px)] bg-amber-50/80 dark:bg-amber-950/30 flex items-center gap-[var(--s3,12px)] t-small text-amber-900 dark:text-amber-200"
        >
          <Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>
            {L(
              'Read-only mode: fiscal parameters and business rules can only be modified by an Owner or Manager.',
              'Mode lecture seule : seuls les profils Direction / Gérant peuvent modifier les paramètres fiscaux.',
              'وضع القراءة فقط: تعديل الملف الجبائي وإعدادات الفئة مخصص للمالك أو المدير.'
            )}
          </span>
        </div>
      )}

      {displaySubTab === 'fiscal_closure' && (
        <React.Suspense fallback={<div className="p-6 rounded-2xl bg-[var(--panel)] t-small text-[var(--muted)]">Chargement…</div>}>
          <FiscalCalendarClosurePod
            key={`fiscal:${currentBusiness.id}:${category}`}
            highlighted={highlighted === 'fiscal_closure'}
            isViewOnly={!canEdit}
          />
        </React.Suspense>
      )}
      {displaySubTab === 'numbering' && (
        <React.Suspense fallback={<div className="p-6 rounded-2xl bg-[var(--panel)] t-small text-[var(--muted)]">Chargement…</div>}>
          <DocumentNumberingPod
            key={`numbering:${currentBusiness.id}:${category}`}
            isViewOnly={!canEdit}
          />
        </React.Suspense>
      )}
      {displaySubTab === 'templates' && (
        <React.Suspense fallback={<div className="p-6 rounded-2xl bg-[var(--panel)] t-small text-[var(--muted)]">Chargement…</div>}>
          <DocumentTemplatesStudioPod
            key={`studio:${currentBusiness.id}:${category}`}
            initialView={
              settingsBusinessSubTab === 'template_defaults' ? 'defaults' : templateInitialView
            }
            isViewOnly={!canEdit}
          />
        </React.Suspense>
      )}
      {displaySubTab === 'attachments' && (
        <React.Suspense fallback={<div className="p-6 rounded-2xl bg-[var(--panel)] t-small text-[var(--muted)]">Chargement…</div>}>
          <OrganizationAttachmentsPod
            key={`attachments:${currentBusiness.id}:${category}`}
            isViewOnly={!canEdit}
          />
        </React.Suspense>
      )}

      {displaySubTab === 'profile_ids' && (
      <div className="flex flex-col gap-[var(--card-gap,12px)]">
      {/* Row 1: Business Identity, Logo & Document Accent */}
      <form
        ref={identityRef}
        onSubmit={handleSaveIdentity}
        data-guide-target="settings-business-fiscal"
      >
        <SettingsAccordionRow
          id="biz_identity"
          icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={L('Business Identity & Logo', 'Identité du Commerce & Logo', 'هوية المنشأة والشعار')}
          summary={
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px] inline-block shrink-0 border border-black/15"
                style={{ backgroundColor: accentHex }}
              />
              <span className="truncate">
                {previewBrandName} · {businessSizeMeta.headcountRange[langKey]} · {accentHex}
              </span>
            </span>
          }
          isExpanded={expandGroup.isExpanded('biz_identity')}
          isHighlighted={expandGroup.highlightedId === 'biz_identity'}
          onToggle={expandGroup.toggle}
          keepMounted={true}
          inlineControl={
            canEdit && expandGroup.isExpanded('biz_identity') ? (
              <AtriumButton type="submit" size="sm" icon={<Save size={16} strokeWidth={2} aria-hidden="true" />}>
                {L('Save Identity', 'Enregistrer identité', 'حفظ الهوية')}
              </AtriumButton>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-[var(--s4,16px)]">
              {/* Dashed Logo Upload Dropzone */}
              <div
                onDragOver={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  setIsDraggingLogo(true);
                }}
                onDragLeave={() => setIsDraggingLogo(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDraggingLogo(false);
                  if (!canEdit) return;
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) {
                    await processLogoUploadFile(dropped);
                  }
                }}
                className={`rounded-2xl border-2 border-dashed p-3.5 sm:p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isDraggingLogo
                    ? 'border-[var(--pri)] bg-[var(--atr-hl)]'
                    : 'border-[var(--dash)] bg-[var(--panel)]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <BusinessBrandTile
                    size="lg"
                    name={previewBrandName}
                    logoUrl={bizLogoUrl}
                    accentHex={accentHex}
                    logoHasTransparency={logoHasTransparency}
                  />
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="t-small font-semibold text-[var(--text-1)]">
                      {L('Logo', 'Logo', 'الشعار')}
                    </div>
                    <div className="t-cap text-[var(--text-2)]">
                      {L(
                        'PNG or SVG, transparent background, 256 px minimum.',
                        'PNG ou SVG, fond transparent, 256 px minimum.',
                        'PNG أو SVG، خلفية شفافة، 256 بكسل كحد أدنى.'
                      )}
                    </div>
                    {bizLogoUrl && !logoHasTransparency && (
                      <div className="t-cap text-amber-700 dark:text-amber-300">
                        {L(
                          'Opaque background detected — PNG/SVG with transparency blends best on the accent tile.',
                          'Fond opaque détecté — un PNG/SVG transparent s’intègre mieux sur la tuile d’accent.',
                          'تم اكتشاف خلفية غير شفافة — يُفضل PNG/SVG بخلفية شفافة.'
                        )}
                      </div>
                    )}
                    {logoError && (
                      <div className="t-cap text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1 pt-0.5">
                        <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                        <span>{logoError}</span>
                      </div>
                    )}
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/svg+xml,image/webp,image/jpeg"
                      onChange={handleLogoFileSelected}
                      className="hidden"
                    />
                    <AtriumButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isUploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      icon={<ImagePlus size={16} strokeWidth={2} aria-hidden="true" />}
                    >
                      {isUploadingLogo
                        ? L('Validating…', 'Validation…', 'جارٍ الفحص…')
                        : bizLogoUrl
                        ? L('Change Logo', 'Changer', 'تغيير')
                        : L('Upload Logo', 'Importer Logo', 'رفع الشعار')}
                    </AtriumButton>
                    {bizLogoUrl && (
                      <AtriumButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={handleRemoveLogo}
                        icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                      >
                        {L('Remove', 'Retirer', 'إزالة')}
                      </AtriumButton>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Rail Preview + Monogram strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <BusinessBrandTile
                    size="md"
                    forceMonogram
                    name={previewBrandName}
                    accentHex={accentHex}
                  />
                  <span className="t-cap text-[var(--muted)]">
                    {L(
                      `Monogram fallback: "${monogramPreview}"`,
                      `Monogramme auto : « ${monogramPreview} »`,
                      `الأحرف المختصرة: « ${monogramPreview} »`
                    )}
                  </span>
                </div>
                <div className="rounded-xl bg-[var(--hero)] text-[var(--hero-t)] px-3 py-2 flex items-center gap-2.5 border border-[var(--hero-line)]">
                  <BusinessBrandTile
                    size="sm"
                    name={previewBrandName}
                    logoUrl={bizLogoUrl}
                    accentHex={accentHex}
                    logoHasTransparency={logoHasTransparency}
                  />
                  <div className="min-w-0 flex flex-col">
                    <span className="t-cap font-semibold truncate text-[var(--hero-t)]">{previewBrandName}</span>
                    <span className="text-[10px] text-[var(--hero-m)] truncate">
                      {L('Rail & switcher preview', 'Aperçu rail', 'معاينة الشريط')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Core Identity Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
                <LabelInput
                  label={L('Legal / Registered Name', 'Raison sociale / Nom officiel', 'الاسم القانوني للمنشأة')}
                  value={bizName}
                  disabled={!canEdit}
                  onChange={setBizName}
                  error={errors.bizName}
                />

                <LabelInput
                  label={L('Commercial Display Name', 'Nom commercial', 'الاسم التجاري المعروض')}
                  value={bizDisplayName}
                  disabled={!canEdit}
                  onChange={setBizDisplayName}
                />

                <LabelInput
                  label={L('Headquarters Address', 'Adresse du siège social', 'عنوان المقر')}
                  value={bizAddress}
                  disabled={!canEdit}
                  onChange={setBizAddress}
                  placeholder="14 Rue Didouche Mourad, Alger"
                />

                <LabelInput
                  type="tel"
                  label={L('Business Phone', 'Numéro de téléphone', 'هاتف التواصل')}
                  value={bizPhone}
                  disabled={!canEdit}
                  onChange={setBizPhone}
                  placeholder="+213 550 00 00 00"
                />

                <LabelInput
                  type="email"
                  label={L('Business Email', 'Adresse e-mail', 'البريد الإلكتروني')}
                  value={bizEmail}
                  disabled={!canEdit}
                  onChange={setBizEmail}
                  placeholder="contact@entreprise.dz"
                />
              </div>

              {/* Document Accent Color Picker + Paper Contrast Guard */}
              <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="t-small font-semibold text-[var(--text-1)] inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Palette size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    {L('Document & Tile Accent Color', "Couleur d'accent des documents", 'لون التمييز للمستندات والهوية')}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => commitAccentHex(DEFAULT_ATRIUM_BRAND_HEX, true)}
                      className="inline-flex items-center gap-1 t-cap font-semibold text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                      {L('Atrium Orange', 'Orange Atrium', 'البرتقالي الافتراضي')}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {DOCUMENT_ACCENT_SWATCHES.map((sw) => {
                    const active = sw.hex.toUpperCase() === accentHex.toUpperCase();
                    const swText = pickTextOnBrand(sw.hex).textHex;
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => commitAccentHex(sw.hex, true)}
                        title={isAr ? sw.labelAr : isFr ? sw.labelFr : sw.label}
                        aria-label={isAr ? sw.labelAr : isFr ? sw.labelFr : sw.label}
                        className={`w-8 h-8 rounded-[10px] transition-transform cursor-pointer flex items-center justify-center ${
                          active
                            ? 'scale-105 ring-2 ring-offset-2 ring-[var(--ink)] ring-offset-[var(--card)]'
                            : 'ring-1 ring-black/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex, color: swText }}
                      >
                        {active && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                      </button>
                    );
                  })}

                  <input
                    type="color"
                    aria-label={L('Custom accent color', "Couleur d'accent personnalisée", 'اختيار لون مخصص')}
                    disabled={!canEdit}
                    value={accentHex}
                    onInput={(e) => {
                      const next = normalizeHex((e.target as HTMLInputElement).value, accentHex);
                      setAccentHex(next);
                      setHexInput(next);
                    }}
                    onChange={(e) => commitAccentHex(e.target.value, true)}
                    className="w-9 h-8 rounded-[8px] border border-[var(--line)] cursor-pointer bg-transparent p-0"
                  />

                  <input
                    type="text"
                    disabled={!canEdit}
                    value={hexInput}
                    onChange={(e) => {
                      const v = e.target.value;
                      setHexInput(v);
                      if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                        commitAccentHex(v, true);
                      }
                    }}
                    onBlur={() => commitAccentHex(hexInput, true)}
                    maxLength={7}
                    aria-label="Document Accent Hex"
                    className="w-24 px-2.5 py-1.5 rounded-[10px] border border-[var(--line)] bg-[var(--panel)] font-mono t-cap uppercase text-[var(--ink)]"
                  />
                </div>

                {/* Paper Contrast & Adaptive Tile Foreground Indicator */}
                <div className="flex flex-wrap items-center gap-2">
                  {isAccentReadableOnPaper ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40 t-cap font-semibold tabular-nums">
                      <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                      {L(
                        `Readable accent on paper · ${paperContrastFormatted}:1`,
                        `Accent lisible sur papier · ${paperContrastFormatted}:1`,
                        `لون واضح على الورق · ${paperContrastFormatted}:1`
                      )}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/40 t-cap font-semibold tabular-nums">
                      <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                      {L(
                        `Light accent on paper (${paperContrastFormatted}:1) · Tile text adapted automatically`,
                        `Accent clair sur papier (${paperContrastFormatted}:1) · Texte sur la tuile adapté`,
                        `لون فاتح على الورق (${paperContrastFormatted}:1) · تم تكييف نص الشارة تلقائياً`
                      )}
                    </span>
                  )}

                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] t-cap font-semibold border border-black/10 tabular-nums"
                    style={{ backgroundColor: accentHex, color: tileForeground.textHex }}
                  >
                    {monogramPreview} · {tileForeground.ratio.toFixed(1)}:1
                  </span>
                </div>
              </div>

              {/* Synchronized Business Size / Team Scale Selector */}
              <div
                data-testid="settings-business-size-section"
                className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s2,8px)]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)]">
                  <div className="flex flex-col gap-[2px]">
                    <div className="t-small font-semibold text-[var(--text-1)] dark:text-white">
                      {L('Business Size & Team Structure', 'Taille de l’Entreprise & Structure', 'حجم المنشأة وهيكل الفريق')}
                    </div>
                    <div className="t-cap text-[var(--text-2)] tabular-nums">
                      {businessSizeMeta.headcountRange[langKey]} · {standardRolesForSize.length}{' '}
                      {L('standard roles enabled in Add Staff & Roles', 'rôles standard activés dans Équipe & Rôles', 'أدوار قياسية مفعّلة في الفريق والأدوار')}
                    </div>
                  </div>
                  <LiveSegmentedControl
                    size="sm"
                    aria-label={L('Business Size', 'Taille entreprise', 'حجم المنشأة')}
                    value={currentBusinessSize}
                    onValueChange={(val) => {
                      if (!canEdit) return;
                      updateBusinessSize(val as BusinessSize);
                    }}
                    options={BUSINESS_SIZE_TIERS.map((tier) => ({
                      value: tier.id,
                      label:
                        tier.id === 'solo'
                          ? L('Solo (1)', 'Solo (1)', 'فردي (1)')
                          : tier.id === 'small'
                          ? L('Small (2–5)', 'Petite (2–5)', 'صغيرة (2–5)')
                          : tier.id === 'mid'
                          ? L('Mid (6–20)', 'PME (6–20)', 'متوسطة (6–20)')
                          : L('Large (20+)', 'Grande (20+)', 'كبرى (20+)'),
                      disabled: !canEdit,
                    }))}
                  />
                </div>
              </div>
          </div>
        </SettingsAccordionRow>
      </form>

      {/* Row 2: Default Branded Client Card Studio (Only when CR80 Smart Pass capability is active) */}
      {orgContext.supportsClientCardStudio && (
        <React.Suspense
          fallback={
            <div className="p-4 rounded-2xl bg-[var(--panel)] t-small text-[var(--muted)]">
              {L('Loading client card studio…', 'Chargement du studio cartes clients…', 'جارٍ تحميل استوديو البطاقات…')}
            </div>
          }
        >
          <CardBrandingDefaultsPod
            key={`card_branding:${currentBusiness.id}:${category}`}
            canEdit={canEdit}
            isExpanded={expandGroup.isExpanded('card_branding')}
            isHighlighted={expandGroup.highlightedId === 'card_branding'}
            onToggle={expandGroup.toggle}
          />
        </React.Suspense>
      )}
      </div>
      )}

      {(displaySubTab === 'profile_ids' || displaySubTab === 'category_rules') && (
      <form onSubmit={handleSaveFiscalAndRules} className="flex flex-col gap-[var(--card-gap,12px)]">
        {displaySubTab === 'profile_ids' && (
        <div ref={fiscalRef}>
          <SettingsAccordionRow
            id="fiscal_profile"
            icon={<Receipt size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('Tax Regime, Currency & Legal Identifiers', 'Régime Fiscal, Devise & Identifiants', 'النظام الضريبي والعملة والمعرفات')}
            summary={
              <span className="tabular-nums">
                {activeTaxRegime.toUpperCase()} · {currency} · TVA {activeTaxRegime === 'ifu' || activeTaxRegime === 'exonere' ? 0 : defaultTvaRate}%
                {fiscal.nif ? ` · NIF ${fiscal.nif}` : ''}
              </span>
            }
            isExpanded={expandGroup.isExpanded('fiscal_profile')}
            isHighlighted={expandGroup.highlightedId === 'fiscal_profile'}
            onToggle={expandGroup.toggle}
            keepMounted={true}
            inlineControl={
              canEdit && expandGroup.isExpanded('fiscal_profile') ? (
                <AtriumButton type="submit" size="sm" icon={<Save size={16} strokeWidth={2} aria-hidden="true" />}>
                  {L('Save Changes', 'Enregistrer', 'حفظ التعديلات')}
                </AtriumButton>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-[var(--s4,16px)]">
              {/* Type de profil & Régime fiscal */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
                <div className="flex flex-col gap-1">
                  <LabelSelect
                    label={L('Profile Type', 'Type de profil', 'نوع الملف')}
                    value={fiscal.profileType || blueprint.defaultProfileType}
                    disabled={!canEdit}
                    onChange={(val) =>
                      setFiscal((p) => ({ ...p, profileType: val as BusinessProfileType }))
                    }
                    options={[
                      { value: 'entreprise', label: L('Company (Entreprise)', 'Entreprise', 'مؤسسة / شركة') },
                      { value: 'auto_entrepreneur', label: L('Auto-Entrepreneur', 'Auto-Entrepreneur', 'مقاول ذاتي') },
                      { value: 'profession_liberale', label: L('Liberal Profession', 'Profession Libérale', 'مهنة حرة') },
                      { value: 'exploitation_agricole', label: L('Agricultural Estate', 'Exploitation Agricole', 'مستثمرة فلاحية') },
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <LabelSelect
                    label={L('Tax Regime', 'Régime fiscal', 'النظام الجبائي')}
                    value={activeTaxRegime}
                    disabled={!canEdit}
                    onChange={(val) => {
                      const nextRegime = val as BusinessTaxRegime;
                      setFiscal((p) => ({ ...p, taxRegime: nextRegime }));
                      if (nextRegime === 'ifu' || nextRegime === 'exonere') {
                        setDefaultTvaRate(0);
                      } else if (defaultTvaRate === 0) {
                        setDefaultTvaRate(19);
                      }
                    }}
                    options={[
                      { value: 'reel', label: L('Real Regime (TVA applicable)', 'Régime réel', 'النظام الحقيقي') },
                      { value: 'ifu', label: L('Flat-rate Regime (IFU · 0% TVA)', 'Régime forfaitaire (IFU)', 'النظام الجزافي الوحيد (IFU)') },
                      { value: 'exonere', label: L('TVA Exempt Regime', 'Exonéré de TVA', 'نظام معفى من TVA') },
                    ]}
                  />
                  <span className="t-cap text-[var(--text-3)]">
                    {activeTaxRegime === 'ifu'
                      ? L(
                          'Under IFU, invoices, quotes and delivery notes carry no TVA. Cash fiscal stamp duty remains due.',
                          'Au régime forfaitaire (IFU), vos factures, devis et bons de livraison ne portent pas de TVA. Le droit de timbre sur les paiements en espèces reste dû.',
                          'في النظام الجزافي (IFU)، لا تحمل الفواتير وعروض الأسعار ووصلات التسليم رسم TVA، مع بقاء حق الطابع على الدفع النقدي.'
                        )
                      : L(
                          'Standard TVA rules apply across commercial and billing documents.',
                          'La TVA est calculée selon les taux configurés sur vos produits et prestations.',
                          'تطبق نسب TVA المعتادة على الفواتير والخدمات.'
                        )}
                  </span>
                </div>
              </div>

              {/* Currency + TVA + Timbre Fiscal row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)] items-end">
                <div className="flex flex-col gap-[var(--s1,4px)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-cap text-[var(--text-2)] font-medium">
                      {L('Company Currency', "Devise de l'entreprise", 'عملة المؤسسة')}
                    </span>
                    {isCurrencyLocked && (
                      <span className="t-cap text-[var(--text-3)] inline-flex items-center gap-1">
                        <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
                        {L('Locked', 'Fixée', 'مثبتة')}
                      </span>
                    )}
                  </div>
                  <LiveSegmentedControl
                    aria-label={L('Primary Currency', 'Devise principale', 'العملة الأساسية')}
                    size="md"
                    fullWidth
                    value={currency}
                    onValueChange={(val) => {
                      if (canEdit && !isCurrencyLocked) setCurrency(val as CurrencyCode);
                    }}
                    options={[
                      { value: 'DZD', label: 'DZD', disabled: !canEdit || isCurrencyLocked },
                      { value: 'EUR', label: 'EUR (€)', disabled: !canEdit || isCurrencyLocked },
                      { value: 'USD', label: 'USD ($)', disabled: !canEdit || isCurrencyLocked },
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-[var(--s1,4px)]">
                  <div className="flex items-start gap-[var(--s2,8px)]">
                    <div className="flex-1 min-w-0">
                      <LabelSelect
                        label={L('Default TVA Rate (%)', 'Taux TVA par défaut (%)', 'نسبة الضريبة TVA (%)')}
                        value={
                          activeTaxRegime === 'ifu' || activeTaxRegime === 'exonere'
                            ? '0'
                            : [0, 9, 19].includes(defaultTvaRate)
                            ? String(defaultTvaRate)
                            : 'custom'
                        }
                        disabled={!canEdit || activeTaxRegime === 'ifu' || activeTaxRegime === 'exonere'}
                        onChange={(val) => {
                          if (val !== 'custom') {
                            setDefaultTvaRate(Number(val));
                          }
                        }}
                        options={[
                          { value: '19', label: `19% · ${L('Standard Rate', 'Taux Normal', 'المعدل العادي')}` },
                          { value: '9', label: `9% · ${L('Reduced Rate', 'Taux Réduit', 'المعدل المخفض')}` },
                          { value: '0', label: `0% · ${L('TVA Exempt / IFU', 'Exonéré / IFU', 'معفى / IFU')}` },
                          ...([0, 9, 19].includes(defaultTvaRate) ? [] : [{ value: 'custom', label: `${defaultTvaRate}%` }]),
                        ]}
                      />
                    </div>
                    <div className="w-[96px] shrink-0">
                      <LabelInput
                        type="number"
                        label="%"
                        min={0}
                        max={100}
                        step={0.5}
                        value={activeTaxRegime === 'ifu' || activeTaxRegime === 'exonere' ? 0 : defaultTvaRate}
                        disabled={!canEdit || activeTaxRegime === 'ifu' || activeTaxRegime === 'exonere'}
                        onChange={(val) => setDefaultTvaRate(Number(val) || 0)}
                        error={errors.defaultTvaRate}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-[var(--s3,12px)] px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--chip)] border-0 min-h-[40px]" data-sq="ctl" data-sq-border="none">
                  <div className="flex flex-col">
                    <span className="t-small font-medium text-[var(--text-1)]">
                      {L('Timbre Fiscal (Cash)', 'Timbre Fiscal (Espèces)', 'الطابع الجبائي (نقداً)')}
                    </span>
                    <span className="t-cap text-amber-800 dark:text-amber-300">
                      {L(
                        'Applies to cash receipts (even under IFU)',
                        'Droit de timbre sur encaissements espèces (y compris IFU)',
                        'يطبق على التحصيل النقدي (بما في ذلك نظام IFU)'
                      )}
                    </span>
                  </div>
                  <LiveSwitch
                    checked={applyTimbreFiscal}
                    onCheckedChange={(val) => {
                      if (canEdit) setApplyTimbreFiscal(val);
                    }}
                    aria-label="Timbre Fiscal"
                  />
                </div>
              </div>

              {/* Sector-Scoped & Optional Organization Legal Identifiers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--s3,12px)]">
                <LabelSelect
                  label={L('Legal Entity Form', 'Forme Juridique', 'الشكل القانوني')}
                  value={fiscal.legalForm || 'SARL'}
                  disabled={!canEdit}
                  onChange={(val) => setFiscal((p) => ({ ...p, legalForm: val as any }))}
                  options={[
                    { value: 'SARL', label: 'SARL' },
                    { value: 'EURL', label: 'EURL' },
                    { value: 'SPA', label: 'SPA' },
                    { value: 'SNC', label: 'SNC' },
                    { value: 'AutoEntrepreneur', label: 'Auto-Entrepreneur' },
                    { value: 'Liberal', label: 'Profession Libérale' },
                    { value: 'Other', label: L('Other', 'Autre', 'أخرى') },
                  ]}
                />

                {shouldShowLegalId('rc', fiscal.rc) && (
                  <LabelInput
                    label="RC (Registre Commerce)"
                    disabled={!canEdit}
                    value={fiscal.rc || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, rc: val }))}
                    placeholder="16/00-0987654B21"
                  />
                )}

                {shouldShowLegalId('nif', fiscal.nif) && (
                  <LabelInput
                    label="NIF (Identifiant Fiscal)"
                    disabled={!canEdit}
                    value={fiscal.nif || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, nif: val }))}
                    placeholder="002116098765432"
                    error={errors.nif}
                  />
                )}

                {shouldShowLegalId('nis', fiscal.nis) && (
                  <LabelInput
                    label="NIS (Statistique)"
                    disabled={!canEdit}
                    value={fiscal.nis || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, nis: val }))}
                    placeholder="002116098765412"
                  />
                )}

                {shouldShowLegalId('ai', fiscal.ai) && (
                  <LabelInput
                    label="AI (Article d'Imposition)"
                    disabled={!canEdit}
                    value={fiscal.ai || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, ai: val }))}
                    placeholder="16290045120"
                  />
                )}

                {shouldShowLegalId('capital', fiscal.capitalSocial) && (
                  <LabelInput
                    label={L('Capital Social', 'Capital', 'رأس المال')}
                    disabled={!canEdit}
                    value={fiscal.capitalSocial || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, capitalSocial: val }))}
                    placeholder={`1 000 000 ${currency}`}
                  />
                )}

                {shouldShowLegalId('immatriculation', fiscal.immatriculationNumber) && (
                  <LabelInput
                    label={L('Registration N°', "N° d'immatriculation", 'رقم التسجيل')}
                    disabled={!canEdit}
                    value={fiscal.immatriculationNumber || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, immatriculationNumber: val }))}
                    placeholder="IM-2026-00412"
                  />
                )}

                {shouldShowLegalId('nin', fiscal.nin) && (
                  <LabelInput
                    label="NIN"
                    disabled={!canEdit}
                    value={fiscal.nin || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, nin: val }))}
                    placeholder="109876543210987654"
                  />
                )}

                {shouldShowLegalId('ifu', fiscal.ifu) && (
                  <LabelInput
                    label="IFU (Identifiant Forfaitaire)"
                    disabled={!canEdit}
                    value={fiscal.ifu || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, ifu: val }))}
                    placeholder="IFU-16-2026-001"
                  />
                )}

                {shouldShowLegalId('license', fiscal.licenseNumber) && (
                  <LabelInput
                    label={licenseLabel}
                    disabled={!canEdit}
                    value={fiscal.licenseNumber || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, licenseNumber: val }))}
                    placeholder="AGR-2026-00412"
                  />
                )}

                {shouldShowLegalId('ccp', fiscal.ccp) && (
                  <LabelInput
                    label="CCP (Algérie Poste)"
                    disabled={!canEdit}
                    value={fiscal.ccp || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, ccp: val }))}
                    placeholder="0021459812 Clé 44"
                  />
                )}

                {shouldShowLegalId('rib', fiscal.rib) && (
                  <LabelInput
                    label="RIB Bancaire (20 chiffres)"
                    disabled={!canEdit}
                    value={fiscal.rib || ''}
                    onChange={(val) => setFiscal((p) => ({ ...p, rib: val }))}
                    placeholder="004 00123 4100987654 22"
                  />
                )}

                <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSecondaryLegalIds((prev) => !prev)}
                    className="t-cap font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] hover:underline cursor-pointer"
                  >
                    {showSecondaryLegalIds
                      ? L('Hide secondary legal identifiers', 'Masquer les identifiants secondaires', 'إخفاء المعرفات الثانوية')
                      : L('Show all legal identifiers (NIN, IFU, Capital, RIB/CCP)', 'Afficher tous les identifiants (NIN, IFU, Capital, RIB/CCP)', 'إظهار باقي المعرفات القانونية')}
                  </button>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <LabelInput
                    label={L('Invoice Footer / Legal Mention', 'Pied de facture / Mention légale', 'تذييل الفاتورة / البيان القانوني')}
                    disabled={!canEdit}
                    value={invoiceFooter}
                    onChange={setInvoiceFooter}
                    placeholder={L(
                      'Ex: Bank settlement within 15 days · Late payment penalties apply.',
                      'Ex : Règlement par virement sous 15 jours · Merci de votre confiance.',
                      'مثال: السداد عبر التحويل خلال 15 يوماً · شكراً لثقتكم.'
                    )}
                  />
                </div>
              </div>
            </div>
          </SettingsAccordionRow>
        </div>
        )}

        {displaySubTab === 'category_rules' && (
        <div ref={rulesRef} data-guide-target="settings-category-rules">
          <SettingsAccordionRow
            id="category_rules"
            icon={<Sliders size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('Category Operational Parameters', 'Paramètres Métier Spécifiques', 'معايير التشغيل الخاصة بالفئة')}
            summary={isAr ? blueprint.labelAr : isFr ? blueprint.labelFr : blueprint.labelEn}
            isExpanded={expandGroup.isExpanded('category_rules')}
            isHighlighted={expandGroup.highlightedId === 'category_rules'}
            onToggle={expandGroup.toggle}
            keepMounted={true}
            inlineControl={
              canEdit ? (
                <AtriumButton type="submit" size="sm" variant="primary" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
                  {L('Apply Category Settings', 'Appliquer les règles', 'تطبيق القواعد')}
                </AtriumButton>
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)] items-end">
              {category === 'membership_session' && (
                <>
                  <LabelInput
                    type="number"
                    min={1}
                    max={30}
                    disabled={!canEdit}
                    label={L('Pass Expiry Alert (Days)', 'Alerte expiration Pass (Jours)', 'تنبيه انتهاء البطاقة (أيام)')}
                    value={catSettings.passExpiryWarningDays ?? 5}
                    onChange={(val) => updateSetting('passExpiryWarningDays', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={180}
                    disabled={!canEdit}
                    label={L('Max Freeze Quota (Days/Year)', 'Quota gel annuel max (Jours)', 'أقصى مدة تجميد (يوم/سنة)')}
                    value={catSettings.maxFreezeDaysPerYear ?? 30}
                    onChange={(val) => updateSetting('maxFreezeDaysPerYear', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={50}
                    disabled={!canEdit}
                    label={L(`Default Walk-in Day Pass (${currency})`, `Tarif Séance Libre (${currency})`, `سعر الحصة اليومية (${currency})`)}
                    value={catSettings.defaultDayPassDzd ?? 1000}
                    onChange={(val) => updateSetting('defaultDayPassDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    label={L('Studio / Floor Max Capacity', 'Capacité max salle', 'السعة القصوى للقاعة')}
                    value={catSettings.studioCapacity ?? 45}
                    onChange={(val) => updateSetting('studioCapacity', Number(val) || 1)}
                  />
                </>
              )}

              {category === 'appointment_service' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Default Stylist Commission (%)', 'Commission coiffeur par défaut (%)', 'عمولة الحلاق الافتراضية (%)')}
                    value={catSettings.defaultCommissionPercent ?? 35}
                    onChange={(val) => updateSetting('defaultCommissionPercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Default Retail Commission (%)', 'Commission revente boutique (%)', 'عمولة مبيعات المتجر (%)')}
                    value={catSettings.defaultRetailCommissionPercent ?? 10}
                    onChange={(val) => updateSetting('defaultRetailCommissionPercent', Number(val) || 0)}
                  />
                  <div className="flex flex-col gap-[var(--s1,4px)]">
                    <span className="t-cap text-[var(--text-2)] font-medium">
                      {L('Booking Slot Interval', 'Granularité créneaux (min)', 'مدة الفترة الزمنية')}
                    </span>
                    <LiveSegmentedControl
                      aria-label={L('Booking Slot Interval', 'Granularité créneaux (min)', 'مدة الفترة الزمنية')}
                      size="md"
                      fullWidth
                      value={String(catSettings.slotIntervalMinutes ?? 30)}
                      onValueChange={(val) => {
                        if (canEdit) updateSetting('slotIntervalMinutes', Number(val) as 15 | 30 | 45 | 60);
                      }}
                      options={[
                        { value: '15', label: '15m', disabled: !canEdit },
                        { value: '30', label: '30m', disabled: !canEdit },
                        { value: '45', label: '45m', disabled: !canEdit },
                        { value: '60', label: '60m', disabled: !canEdit },
                      ]}
                    />
                  </div>
                  <LabelInput
                    type="number"
                    min={0}
                    max={72}
                    disabled={!canEdit}
                    label={L('Cancellation Notice (Hours)', 'Délai annulation (Heures)', 'مهلة الإلغاء (ساعات)')}
                    value={catSettings.cancellationWindowHours ?? 12}
                    onChange={(val) => updateSetting('cancellationWindowHours', Number(val) || 0)}
                  />
                  <LabelInput
                    type="time"
                    disabled={!canEdit}
                    label={L('Salon Closing Time', 'Heure de fermeture salon', 'وقت إغلاق الصالون')}
                    value={catSettings.salonClosingTime || '20:00'}
                    onChange={(val) => updateSetting('salonClosingTime', val || '20:00')}
                  />
                </>
              )}

              {category === 'pos_inventory' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={500}
                    disabled={!canEdit}
                    label={L(`Opening Cash Float (${currency})`, `Fond de caisse initial (${currency})`, `رصيد افتتاح الصندوق (${currency})`)}
                    value={catSettings.openingCashFloatDzd ?? 15000}
                    onChange={(val) => updateSetting('openingCashFloatDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    label={L('Low Stock Warning Threshold', 'Seuil alerte stock bas', 'حد تنبيه انخفاض المخزون')}
                    value={catSettings.lowStockThreshold ?? 10}
                    onChange={(val) => updateSetting('lowStockThreshold', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={5000}
                    disabled={!canEdit}
                    label={L(
                      `Default Carnet Credit Limit (${currency})`,
                      `Plafond Carnet client par défaut (${currency})`,
                      `سقف دفتر الديون الافتراضي (${currency})`
                    )}
                    value={catSettings.defaultCarnetCreditLimitDzd ?? 50000}
                    onChange={(val) =>
                      updateSetting('defaultCarnetCreditLimitDzd', Math.max(0, Number(val) || 0))
                    }
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={50}
                    disabled={!canEdit}
                    label={L(
                      `Z-Report Negative Variance PIN Threshold (${currency})`,
                      `Seuil PIN écart négatif Z (${currency})`,
                      `عتبة رمز PIN لعجز تقرير Z (${currency})`
                    )}
                    value={negVariancePinThresholdDzd}
                    onChange={(val) =>
                      setNegVariancePinThresholdDzd(Math.max(0, Number(val) || 0))
                    }
                  />
                  <LabelInput
                    disabled={!canEdit}
                    label={L('Thermal Receipt Header', 'En-tête ticket thermique', 'ترويسة الوصل الحراري')}
                    value={posReceipt.headerTitle || ''}
                    onChange={(val) => setPosReceipt((p) => ({ ...p, headerTitle: val }))}
                  />
                  <div className="md:col-span-2">
                    <LabelInput
                      disabled={!canEdit}
                      label={L('Thermal Receipt Footer', 'Message pied de ticket', 'تذييل الوصل الحراري')}
                      value={posReceipt.footerMessage || ''}
                      onChange={(val) => setPosReceipt((p) => ({ ...p, footerMessage: val }))}
                    />
                  </div>
                  <div className="flex items-center justify-between px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--lbi-bg,var(--panel))] border-0 min-h-[40px]" data-sq="ctl" data-sq-border="none">
                    <span className="t-small text-[var(--text-1)]">
                      {L('Allow Negative Stock', 'Autoriser stock négatif', 'السماح بالمخزون السالب')}
                    </span>
                    <LiveSwitch
                      checked={Boolean(catSettings.allowNegativeStock)}
                      onCheckedChange={(val) => {
                        if (canEdit) updateSetting('allowNegativeStock', val);
                      }}
                      aria-label="Negative Stock"
                    />
                  </div>
                </>
              )}

              {category === 'project_milestone' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={5000}
                    disabled={!canEdit}
                    label={L(`Direction Approval Threshold (${currency})`, `Seuil validation Direction (${currency})`, `سقف مصادقة الإدارة (${currency})`)}
                    value={catSettings.directionApprovalThresholdDzd ?? 100000}
                    onChange={(val) => updateSetting('directionApprovalThresholdDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Target Project Margin (%)', 'Marge projet cible (%)', 'هامش الربح المستهدف (%)')}
                    value={catSettings.targetMarginPercent ?? 28}
                    onChange={(val) => updateSetting('targetMarginPercent', Number(val) || 0)}
                  />
                  <div className="flex items-center justify-between px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--lbi-bg,var(--panel))] border-0 min-h-[40px]" data-sq="ctl" data-sq-border="none">
                    <span className="t-small text-[var(--text-1)]">
                      {L('Require BAT Before Print', 'Exiger BAT avant impression', 'إلزامية BAT قبل الطباعة')}
                    </span>
                    <LiveSwitch
                      checked={Boolean(catSettings.requireBatBeforePrint ?? true)}
                      onCheckedChange={(val) => {
                        if (canEdit) updateSetting('requireBatBeforePrint', val);
                      }}
                      aria-label="Require BAT"
                    />
                  </div>
                </>
              )}

              {category === 'rental_booking' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Default Security Deposit (%)', 'Caution par défaut (%)', 'نسبة مبلغ الضمان (%)')}
                    value={catSettings.defaultSecurityDepositPercent ?? 30}
                    onChange={(val) => updateSetting('defaultSecurityDepositPercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={24}
                    disabled={!canEdit}
                    label={L('Room Turnover Buffer (Hours)', 'Battement remise en état (h)', 'فترة التجهيز بين الحجوزات (س)')}
                    value={catSettings.turnoverBufferHours ?? 2}
                    onChange={(val) => updateSetting('turnoverBufferHours', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={500}
                    disabled={!canEdit}
                    label={L(`Overtime Hourly Surcharge (${currency})`, `Majoration heure supp. (${currency})`, `تعريفة الساعة الإضافية (${currency})`)}
                    value={catSettings.overtimeHourlyFeeDzd ?? 3500}
                    onChange={(val) => updateSetting('overtimeHourlyFeeDzd', Number(val) || 0)}
                  />
                </>
              )}

              {category === 'education_cohort' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={500}
                    disabled={!canEdit}
                    label={L(`Default Registration Fee (${currency})`, `Frais d'inscription dossier (${currency})`, `رسوم التسجيل الافتراضية (${currency})`)}
                    value={catSettings.registrationFeeDzd ?? 2500}
                    onChange={(val) => updateSetting('registrationFeeDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    max={20}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Passing Grade (/20)', 'Note minimale passage (/20)', 'معدل النجاح (/20)')}
                    value={catSettings.passingGradeOutOf20 ?? 10}
                    onChange={(val) => updateSetting('passingGradeOutOf20', Number(val) || 1)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Min Attendance for Certificate (%)', 'Assiduité min attestation (%)', 'نسبة الحضور للشهادة (%)')}
                    value={catSettings.minAttendancePercentForCertificate ?? 80}
                    onChange={(val) => updateSetting('minAttendancePercentForCertificate', Number(val) || 0)}
                  />
                </>
              )}

              {category === 'freelance_solo' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    label={L(`Default Hourly Rate (${currency})`, `Taux horaire par défaut (${currency})`, `سعر الساعة الافتراضي (${currency})`)}
                    value={catSettings.defaultHourlyRate ?? 45}
                    onChange={(val) => updateSetting('defaultHourlyRate', Math.max(0, Number(val) || 0))}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={60}
                    disabled={!canEdit}
                    label={L('Tax / IRG Reserve (%)', 'Réserve Fiscale IFU/IRG (%)', 'نسبة الاحتياط الضريبي (%)')}
                    value={catSettings.taxReservePercent ?? 20}
                    onChange={(val) => updateSetting('taxReservePercent', Math.max(0, Number(val) || 0))}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={180}
                    disabled={!canEdit}
                    label={L('Invoice Net Terms (Days)', 'Délai règlement factures (Jours)', 'أجل استحقاق الفاتورة (يوم)')}
                    value={catSettings.invoicePaymentTermsDays ?? 15}
                    onChange={(val) => updateSetting('invoicePaymentTermsDays', Math.max(0, Number(val) || 0))}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('FX Rate 1 EUR → DZD', 'Taux Change 1 EUR → DZD', 'سعر صرف 1 يورو ← دج')}
                    value={catSettings.eurToDzdRate ?? 145}
                    onChange={(val) => updateSetting('eurToDzdRate', Math.max(1, Number(val) || 145))}
                  />
                  <LabelInput
                    type="number"
                    min={100000}
                    step={100000}
                    disabled={!canEdit}
                    label={L(
                      'Auto-Entrepreneur Annual Ceiling (DZD)',
                      'Plafond Annuel Auto-Entrepreneur (DZD)',
                      'السقف السنوي للمقاول الذاتي (د.ج)'
                    )}
                    value={catSettings.annualTurnoverCeilingDzd ?? 5000000}
                    onChange={(val) =>
                      updateSetting('annualTurnoverCeilingDzd', Math.max(100000, Number(val) || 5000000))
                    }
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('FX Rate 1 USD → DZD', 'Taux Change 1 USD → DZD', 'سعر صرف 1 دولار ← دج')}
                    value={catSettings.usdToDzdRate ?? 135}
                    onChange={(val) => updateSetting('usdToDzdRate', Math.max(1, Number(val) || 135))}
                  />
                </>
              )}

              {category === 'trading_commercial' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={10000}
                    disabled={!canEdit}
                    label={L(`Default Client Credit Limit (${currency})`, `Plafond crédit client B2B (${currency})`, `سقف الائتمان للعميل (${currency})`)}
                    value={catSettings.defaultCreditLimitDzd ?? 500000}
                    onChange={(val) => updateSetting('defaultCreditLimitDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={180}
                    disabled={!canEdit}
                    label={L('Default Net Payment Terms (Days)', 'Échéance B2B par défaut (Jours)', 'أجل الدفع الآجل (أيام)')}
                    value={catSettings.defaultNetDays ?? 30}
                    onChange={(val) => updateSetting('defaultNetDays', Number(val) || 0)}
                  />
                  <div className="flex items-center justify-between px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--lbi-bg,var(--panel))] border-0 min-h-[40px]" data-sq="ctl" data-sq-border="none">
                    <span className="t-small text-[var(--text-1)]">
                      {L('Mandatory RC/NIF on Facture', 'RC/NIF obligatoires sur Facture', 'إلزامية RC/NIF في الفاتورة')}
                    </span>
                    <LiveSwitch
                      checked={Boolean(catSettings.requireLegalIdsOnFacture ?? true)}
                      onCheckedChange={(val) => {
                        if (canEdit) updateSetting('requireLegalIdsOnFacture', val);
                      }}
                      aria-label="Require Legal IDs"
                    />
                  </div>
                </>
              )}

              {category === 'medical_clinic' && (
                <>
                  <div className="flex items-center justify-between px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--lbi-bg,var(--panel))] border-0 min-h-[40px]" data-sq="ctl" data-sq-border="none">
                    <span className="t-small text-[var(--text-1)]">
                      {L('CNAS / Chifa Reimbursement Mode', 'Mode Tiers-Payant CNAS / Chifa', 'تفعيل تعويض بطاقة الشفاء')}
                    </span>
                    <LiveSwitch
                      checked={Boolean(catSettings.cnasChifaEnabled ?? true)}
                      onCheckedChange={(val) => {
                        if (canEdit) updateSetting('cnasChifaEnabled', val);
                      }}
                      aria-label="Chifa Enabled"
                    />
                  </div>
                  <div className="flex flex-col gap-[var(--s1,4px)]">
                    <span className="t-cap text-[var(--text-2)] font-medium">
                      {L('Ordonnance Print Format', 'Format impression ordonnance', 'حجم ورق الوصفة الطبية')}
                    </span>
                    <LiveSegmentedControl
                      aria-label={L('Ordonnance Print Format', 'Format impression ordonnance', 'حجم ورق الوصفة الطبية')}
                      size="md"
                      fullWidth
                      value={catSettings.ordonnancePaperSize || 'A5'}
                      onValueChange={(val) => {
                        if (canEdit) updateSetting('ordonnancePaperSize', val as 'A4' | 'A5');
                      }}
                      options={[
                        { value: 'A5', label: 'A5 (Cabinet)', disabled: !canEdit },
                        { value: 'A4', label: 'A4 (Clinique)', disabled: !canEdit },
                      ]}
                    />
                  </div>
                  <LabelInput
                    disabled={!canEdit}
                    label={L('Waiting Room Ticket Prefix', 'Préfixe file d’attente TV', 'بادئة تذاكر قاعة الانتظار')}
                    value={catSettings.queueTicketPrefix ?? 'M-'}
                    onChange={(val) => updateSetting('queueTicketPrefix', val.slice(0, 8))}
                  />
                </>
              )}

              {category === 'auto_garage' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={100}
                    disabled={!canEdit}
                    label={L(`Workshop Hourly Labor Rate (${currency}/h)`, `Taux horaire main-d'œuvre (${currency}/h)`, `سعر ساعة اليد العاملة (${currency})`)}
                    value={catSettings.workshopHourlyRateDzd ?? 2500}
                    onChange={(val) => updateSetting('workshopHourlyRateDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    label={L('Repair Warranty (Days)', 'Garantie atelier (Jours)', 'مدة الضمان (أيام)')}
                    value={catSettings.warrantyDays ?? 90}
                    onChange={(val) => updateSetting('warrantyDays', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={500}
                    disabled={!canEdit}
                    label={L('Repair Warranty (Kilometers)', 'Garantie kilométrique (km)', 'ضمان المسافة (كم)')}
                    value={catSettings.warrantyKm ?? 5000}
                    onChange={(val) => updateSetting('warrantyKm', Number(val) || 0)}
                  />
                </>
              )}

              {category === 'real_estate' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Agency Rental Mgmt Fee (%)', 'Honoraires gestion locative (%)', 'عمولة التسيير الإيجاري (%)')}
                    value={catSettings.defaultAgencyManagementFeePercent ?? 7}
                    onChange={(val) => updateSetting('defaultAgencyManagementFeePercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Default Sale Commission (%)', 'Commission vente par défaut (%)', 'عمولة البيع الافتراضية (%)')}
                    value={catSettings.defaultSaleCommissionPercent ?? 2}
                    onChange={(val) => updateSetting('defaultSaleCommissionPercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    max={28}
                    disabled={!canEdit}
                    label={L('Quittance Monthly Due Day', 'Jour échéance quittances', 'يوم استحقاق وصل الإيجار')}
                    value={catSettings.quittanceBillingDay ?? 5}
                    onChange={(val) => updateSetting('quittanceBillingDay', Number(val) || 1)}
                  />
                </>
              )}

              {category === 'manufacturing_production' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Indirect Overhead Allocation (%)', 'Frais généraux atelier (%)', 'نسبة المصاريف غير المباشرة (%)')}
                    value={catSettings.overheadPercent ?? 12}
                    onChange={(val) => updateSetting('overheadPercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('QC Scrap Tolerance (%)', 'Tolérance rebuts QC (%)', 'نسبة التالف المسموحة (%)')}
                    value={catSettings.scrapTolerancePercent ?? 3}
                    onChange={(val) => updateSetting('scrapTolerancePercent', Number(val) || 0)}
                  />
                  <LabelInput
                    disabled={!canEdit}
                    label={L('Batch Traceability Prefix', 'Préfixe traçabilité Lots', 'بادئة رقم الدفعة')}
                    value={catSettings.batchCodePrefix ?? 'LOT-'}
                    onChange={(val) => updateSetting('batchCodePrefix', val.slice(0, 12))}
                  />
                </>
              )}

              {category === 'legal_accounting' && (
                <>
                  <LabelSelect
                    label={L('Cabinet Practice Mode', 'Spécialité du cabinet', 'تخصص المكتب')}
                    disabled={!canEdit}
                    value={catSettings.legalPracticeMode || 'Avocat'}
                    onChange={(val) => updateSetting('legalPracticeMode', val as any)}
                    options={[
                      { value: 'Avocat', label: "Cabinet d'Avocat" },
                      { value: 'Notaire', label: 'Étude Notariale' },
                      { value: 'Comptable', label: 'Cabinet Comptable / CAC' },
                    ]}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    max={60}
                    disabled={!canEdit}
                    label={L('CPCA / G50 Alert Window (Days)', 'Alerte délais CPCA/G50 (Jours)', 'مهلة تنبيه الآجال القانونية (يوم)')}
                    value={catSettings.cpcaAlertDays ?? 10}
                    onChange={(val) => updateSetting('cpcaAlertDays', Number(val) || 1)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    label={L('Default Retainer Provision (%)', 'Provision d’honoraires (%)', 'نسبة التسبيق الافتراضية (%)')}
                    value={catSettings.defaultRetainerPercent ?? 40}
                    onChange={(val) => updateSetting('defaultRetainerPercent', Number(val) || 0)}
                  />
                </>
              )}

              {category === 'logistics_delivery' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={25}
                    step={0.1}
                    disabled={!canEdit}
                    label={L('COD Remittance Fee (%)', 'Commission retour COD (%)', 'عمولة تحصيل الدفع عند الاستلام (%)')}
                    value={catSettings.codRemittanceFeePercent ?? 1.5}
                    onChange={(val) => updateSetting('codRemittanceFeePercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={1}
                    max={100}
                    disabled={!canEdit}
                    label={L('Base Parcel Weight (kg)', 'Poids forfaitaire base (kg)', 'الوزن المرجعي الأساسي (كغ)')}
                    value={catSettings.baseWeightThresholdKg ?? 5}
                    onChange={(val) => updateSetting('baseWeightThresholdKg', Number(val) || 1)}
                  />
                  <LabelInput
                    disabled={!canEdit}
                    label={L('Parcel Waybill Prefix', 'Préfixe bordereaux colis', 'بادئة تتبع الطرود')}
                    value={catSettings.parcelTrackingPrefix ?? 'ATR-'}
                    onChange={(val) => updateSetting('parcelTrackingPrefix', val.slice(0, 12))}
                  />
                </>
              )}

              {category === 'construction_contractor' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Retenue de Garantie (%)', 'Retenue de garantie (%)', 'نسبة اقتطاع الضمان (%)')}
                    value={catSettings.retenueGarantiePercent ?? 5}
                    onChange={(val) => updateSetting('retenueGarantiePercent', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    disabled={!canEdit}
                    label={L('Avance Forfaitaire (%)', 'Avance forfaitaire (%)', 'التسبيق الجزافي (%)')}
                    value={catSettings.avanceForfaitairePercent ?? 15}
                    onChange={(val) => updateSetting('avanceForfaitairePercent', Number(val) || 0)}
                  />
                  <LabelSelect
                    label={L('Default Situations Unit', 'Unité Situations par défaut', 'وحدة قياس الوضعيات')}
                    disabled={!canEdit}
                    value={catSettings.defaultSituationsUnit || 'm2'}
                    onChange={(val) => updateSetting('defaultSituationsUnit', val as any)}
                    options={[
                      { value: 'm2', label: 'm² (Surface)' },
                      { value: 'm3', label: 'm³ (Volume Béton / Terrassement)' },
                      { value: 'ml', label: 'ml (Mètre linéaire)' },
                      { value: 'forfait', label: 'Forfait' },
                    ]}
                  />
                </>
              )}

              {category === 'agriculture_farming' && (
                <>
                  <LabelInput
                    type="number"
                    min={0}
                    step={100}
                    disabled={!canEdit}
                    label={L('ANRH Water Quota (m³/ha)', 'Quota eau ANRH (m³/ha)', 'حصة المياه المسموحة (م³/هـ)')}
                    value={catSettings.waterQuotaM3PerHa ?? 4500}
                    onChange={(val) => updateSetting('waterQuotaM3PerHa', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={1}
                    disabled={!canEdit}
                    label={L(`ONIL Milk Price (${currency}/L)`, `Prix lait collecte ONIL (${currency}/L)`, `سعر لتر الحليب المرجعي (${currency})`)}
                    value={catSettings.onilMilkPricePerLiterDzd ?? 48}
                    onChange={(val) => updateSetting('onilMilkPricePerLiterDzd', Number(val) || 0)}
                  />
                  <LabelInput
                    type="number"
                    min={0}
                    step={1}
                    disabled={!canEdit}
                    label={L(`ONIL State Subsidy (${currency}/L)`, `Prime État ONIL (${currency}/L)`, `منحة دعم الدولة (${currency}/ل)`)}
                    value={catSettings.onilSubsidyPerLiterDzd ?? 12}
                    onChange={(val) => updateSetting('onilSubsidyPerLiterDzd', Number(val) || 0)}
                  />
                </>
              )}
            </div>

            {Object.keys(errors).length > 0 && (
              <div className="px-[var(--s3,12px)] py-[var(--s2,8px)] bg-[var(--atr-danger)]/10 [--sq-stroke:var(--atr-danger)] flex items-center gap-[var(--s2,8px)] t-small text-[var(--atr-danger)]" data-sq="ctl">
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                <span>{Object.values(errors)[0]}</span>
              </div>
            )}
          </SettingsAccordionRow>
        </div>
        )}
      </form>
      )}
      {displaySubTab === 'category_rules' && (
        <SettingsCategoryReferenceCatalogs
          category={category}
          canEdit={canEdit}
          currency={currency}
          language={language}
          expandGroup={expandGroup}
        />
      )}
      </div>
      </TabTransitionPanel>
    </div>
  );
};
