import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  buildLocalStorageDisclosure,
  buildTenantPrivacyPolicySections,
  buildTenantTermsSections,
  getFormConsentStrings,
} from '../config/legalPolicies';
import type {
  BusinessSiteRecord,
  SiteBackgroundTreatment,
  SiteCatalogItem,
  SiteModuleConfig,
  SiteSectionKind,
  WebsiteLanguage,
} from '../types';
import { resolveEffectiveCatalogForSite } from './resources/catalogResolver';
import { getCategoryBlueprint, resolveOrderedModules } from './resources/categoryBlueprints';
import { MOTION_DURATIONS_MS, SITE_MOTION_CSS } from './resources/motionTokens';
import {
  ensureAccessibleAccent,
  ensureAccessibleInk,
  GLOBAL_BACKGROUND_PRESETS,
  PDF_DARK_ANCHOR_BG,
} from './resources/themePresets';
import { getWebsiteStrings } from './resources/i18n';
import {
  CartDrawer,
  FormModal,
  type ItemDetailPayload,
  ItemDetailModal,
  type LenisScrollState,
  LenisScrollController,
  type LightboxItem,
  LightboxModal,
  ModalDialog,
  MotionReducedProvider,
  type SiteCartItem,
  type SiteToastItem,
  type SummaryRecapRow,
  ToastBanner,
  useDialogFocusTrap,
} from './motion';
import { getReferenceSymbolSheet } from './illustrations/generator';
import {
  AvailabilityCalendarSection,
  extractLocationsFromSite,
  extractTeamFromSite,
  FaqSection,
  hasCollectionSectionContent,
  FeatureCardsSection,
  FinalCtaSection,
  FooterSection,
  FormSection,
  GallerySection,
  getPrimaryFormTargetId,
  HeaderNav,
  HeroSection,
  ListingsSection,
  LogoStripSection,
  MilestonesSection,
  pickLocalized,
  PlansSection,
  PriceListSection,
  ScheduleSection,
  type SiteRenderContext,
  type SiteSubmissionPayload,
  StatsBandSection,
  StepsSection,
  TeamSection,
  TestimonialsSection,
  TrackerSection,
  VisitMapSection,
} from './sections';

export interface SiteRendererProps {
  site: BusinessSiteRecord;
  businessName: string;
  lang?: WebsiteLanguage;
  onLangChange?: (lang: WebsiteLanguage) => void;
  /** Optional scroll container ref when embedded inside Studio Preview */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  forcedBackground?: SiteBackgroundTreatment;
  forcedReducedMotion?: boolean;
  onSubmitForm?: (
    payload: SiteSubmissionPayload
  ) => Promise<{
    ok: boolean;
    referenceCode?: string;
    errorMessage?: string;
    summaryRows?: SummaryRecapRow[];
  }>;
  onVerifyVoucher?: (code: string) => Promise<{ valid: boolean; discountLabel?: string }>;
  onTrackParcel?: (trackingCode: string, phoneLast4?: string) => Promise<{
    found: boolean;
    stageIndex?: number;
    statusLabel?: string;
    destination?: string;
    updatedAt?: string;
  }>;
  isEditorPreview?: boolean;
  previewDevice?: 'desktop' | 'tablet' | 'mobile';
  overlayContainerRef?: React.RefObject<HTMLElement | null>;
  onJumpToCatalog?: (sectionKind?: SiteSectionKind, moduleId?: string) => void;
  onFillSectionSample?: (sectionKind: SiteSectionKind, moduleId: string) => void;
}

const DEFAULT_PREFORM_STATE = {};

interface LegalPolicyModalProps {
  doc: 'privacy' | 'terms' | null;
  site: BusinessSiteRecord;
  businessName: string;
  lang: WebsiteLanguage;
  onClose: () => void;
}

const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  doc,
  site,
  businessName,
  lang,
  onClose,
}) => {
  const open = doc !== null;
  const s = getWebsiteStrings(lang);
  const cs = getFormConsentStrings(lang);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(open, panelRef, onClose);

  const sections = useMemo(() => {
    if (!doc) return [];
    return doc === 'privacy'
      ? buildTenantPrivacyPolicySections({ site, businessName, lang })
      : buildTenantTermsSections({ site, businessName, lang });
  }, [doc, site, businessName, lang]);

  const storageGroups = useMemo(
    () => (doc === 'privacy' ? buildLocalStorageDisclosure(lang) : []),
    [doc, lang]
  );

  if (!doc) return null;

  const title = doc === 'privacy' ? cs.privacyNavLabel : cs.termsNavLabel;

  return (
    <div
      id="m-legal"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="ov open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="m-legal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="md2 open relative"
        style={{
          textAlign: 'start',
          alignItems: 'stretch',
          width: 'min(640px, 100%)',
          maxHeight: 'min(88vh, 720px)',
          overflowY: 'auto',
          gap: '16px',
        }}
      >
        <button
          type="button"
          className="xb"
          aria-label={s.close}
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <h3 id="m-legal-title" style={{ paddingInlineEnd: '36px' }}>
          {title}
        </h3>
        <div className="space-y-4 text-sm leading-relaxed">
          {sections.map((sec) => (
            <section key={sec.id} className="space-y-1.5">
              <h4 className="font-semibold text-base">{sec.heading}</h4>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="opacity-85">
                  {p}
                </p>
              ))}
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="list-disc ps-5 space-y-1 opacity-85">
                  {sec.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          {doc === 'privacy' && storageGroups.length > 0 && (
            <section className="space-y-2.5 border-t border-black/10 pt-3">
              {storageGroups.map((group) => (
                <div key={group.scope} className="space-y-1">
                  <h4 className="font-semibold">{group.title}</h4>
                  <p className="text-xs opacity-75">{group.description}</p>
                  <ul className="list-disc ps-5 space-y-0.5 text-xs opacity-85">
                    {group.keys.map((entry) => (
                      <li key={entry.key}>
                        <code className="font-mono text-[11px]">{entry.key}</code>
                        {entry.notes ? ` — ${entry.notes}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </div>
        <div className="bt2">
          <button type="button" className="btn b1 sm" onClick={onClose}>
            {s.close}
          </button>
        </div>
      </div>
    </div>
  );
};

export const SiteRenderer: React.FC<SiteRendererProps> = React.memo(
  ({
    site,
    businessName,
    lang: controlledLang,
    onLangChange,
    scrollContainerRef,
    forcedBackground,
    forcedReducedMotion,
    onSubmitForm,
    onVerifyVoucher,
    onTrackParcel,
    isEditorPreview,
    previewDevice,
    overlayContainerRef,
    onJumpToCatalog,
    onFillSectionSample,
  }) => {
    const category = site.context;
    const blueprint = getCategoryBlueprint(category);
    const [internalLang, setInternalLang] = useState<WebsiteLanguage>(
      controlledLang || site.defaultLang || 'fr'
    );
    const lang = controlledLang || internalLang;
    const s = getWebsiteStrings(lang);

    useEffect(() => {
      if (controlledLang) setInternalLang(controlledLang);
    }, [controlledLang]);

    const handleChangeLang = useCallback(
      (next: WebsiteLanguage) => {
        setInternalLang(next);
        onLangChange?.(next);
      },
      [onLangChange]
    );

    const globalBackground: SiteBackgroundTreatment =
      forcedBackground ||
      site.draftContent.backgroundTreatment ||
      blueprint.defaultBackground;

    const globalPreset =
      GLOBAL_BACKGROUND_PRESETS[globalBackground] ||
      GLOBAL_BACKGROUND_PRESETS.warm_paper;

    const rawAccent = site.draftContent.accentHex || blueprint.accentHex;
    const accentHex = ensureAccessibleAccent(rawAccent, globalPreset.surfaceBg);
    const accentFg = ensureAccessibleInk(accentHex);
    const accentDark = ensureAccessibleAccent(rawAccent, PDF_DARK_ANCHOR_BG);
    const accentDarkFg = ensureAccessibleInk(accentDark);

    const orderedModules = useMemo(
      () =>
        resolveOrderedModules(category, site.draftContent.modules, {
          showHoursSection: site.draftContent.showHoursSection,
          showShowcaseSection: site.draftContent.showShowcaseSection,
        }).filter(
          (m) => m.enabled && (isEditorPreview || hasCollectionSectionContent(m, site))
        ),
      [category, site, isEditorPreview]
    );

    const navAnchors = useMemo(
      () =>
        orderedModules.filter(
          (m) =>
            m.kind !== 'header' &&
            m.kind !== 'hero' &&
            m.kind !== 'final_cta' &&
            m.kind !== 'footer'
        ),
      [orderedModules]
    );

    const headerRef = useRef<HTMLElement | null>(null);
    const progressBarRef = useRef<HTMLDivElement | null>(null);
    const parallaxRef = useRef<HTMLDivElement | null>(null);
    const contentRef = useRef<HTMLDivElement | null>(null);
    const scrollToRef = useRef<((target: string | number) => void) | null>(null);

    const [activeSectionId, setActiveSectionId] = useState<string>(
      navAnchors[0]?.id || 'hero'
    );
    const [cart, setCart] = useState<SiteCartItem[]>([]);
    const [cartOpen, setCartOpen] = useState(false);
    const [badgeBumpTick, setBadgeBumpTick] = useState(0);
    const [preselectedFormState, setPreselectedFormState] = useState<{
      itemId?: string;
      itemTitle?: string;
      staffName?: string;
      dateFrom?: string;
      dateTo?: string;
      notes?: string;
      targetStep?: 1 | 2 | 3;
      seq?: number;
    }>(DEFAULT_PREFORM_STATE);
    const [listingsFilter, setListingsFilter] = useState<{
      query?: string;
      category?: string;
      maxBudget?: number;
      rooms?: number;
      sort?: 'featured' | 'price_asc' | 'price_desc';
      seq?: number;
    }>({});

    const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
    const [lightboxIdx, setLightboxIdx] = useState(0);
    const [lightboxOpen, setLightboxOpen] = useState(false);

    const [detailItem, setDetailItem] = useState<ItemDetailPayload | null>(null);
    const [detailOpen, setDetailOpen] = useState(false);

    const [modalState, setModalState] = useState<{
      open: boolean;
      refCode?: string;
      title?: string;
      body?: string;
      summaryRows?: SummaryRecapRow[];
    }>({ open: false });

    const [formModalState, setFormModalState] = useState<{
      open: boolean;
      options: import('./sections').OpenFormModalOptions;
    }>({ open: false, options: {} });

    const [cancelModalState, setCancelModalState] = useState<{
      open: boolean;
      label?: string;
    }>({ open: false });

    const [legalModalDoc, setLegalModalDoc] = useState<'privacy' | 'terms' | null>(null);

    const [toasts, setToasts] = useState<SiteToastItem[]>([]);

    const dismissToast = useCallback((id: string) => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
      );
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, MOTION_DURATIONS_MS.toastExit);
    }, []);

    const pushToast = useCallback(
      (message: string, undoOpts?: { undoLabel: string; onUndo: () => void }) => {
        const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setToasts((prev) => [
          ...prev.slice(-3),
          {
            id,
            message,
            undoLabel: undoOpts?.undoLabel,
            onUndo: undoOpts?.onUndo,
          },
        ]);
      },
      []
    );

    const handleScrollState = useCallback(
      (state: LenisScrollState) => {
        if (state.scrollY < 80 && navAnchors[0]) {
          setActiveSectionId(navAnchors[0].id);
        }
      },
      [navAnchors]
    );

    const scrollToSection = useCallback((selector: string) => {
      if (scrollToRef.current) {
        scrollToRef.current(selector);
      } else {
        const clean = selector.startsWith('#') ? selector : `#${selector}`;
        document.querySelector(clean)?.scrollIntoView({ behavior: 'smooth' });
      }
      const id = selector.replace(/^#/, '');
      if (id) setActiveSectionId(id);
    }, []);

    const handleAddToCartQty = useCallback(
      (item: SiteCatalogItem, qty = 1) => {
        const count = Math.max(1, Math.floor(qty));
        const title = lang === 'ar' ? item.titleAr || item.titleFr : item.titleFr;
        const unitPrice = Math.round(item.priceCentimes / 100);
        setCart((prev) => {
          const existing = prev.find((c) => c.id === item.id);
          if (existing) {
            return prev.map((c) =>
              c.id === item.id ? { ...c, qty: c.qty + count } : c
            );
          }
          return [...prev, { id: item.id, name: title, unitPrice, qty: count }];
        });
        setBadgeBumpTick((n) => n + 1);
        pushToast(`${title} +${count}`);
      },
      [lang, pushToast]
    );

    const handleAddToCart = useCallback(
      (item: SiteCatalogItem) => handleAddToCartQty(item, 1),
      [handleAddToCartQty]
    );

    const locations = useMemo(() => extractLocationsFromSite(site), [site]);
    const teamMembers = useMemo(() => extractTeamFromSite(site), [site]);
    const customSections = useMemo(
      () => (site.draftContent.customSectionsData || {}) as Record<string, unknown>,
      [site.draftContent.customSectionsData]
    );

    const handleSubmitWrapper = useCallback(
      async (payload: SiteSubmissionPayload) => {
        if (onSubmitForm) {
          return onSubmitForm(payload);
        }
        return {
          ok: true,
          referenceCode: `ATR-${Date.now().toString(36).slice(-6).toUpperCase()}`,
        };
      },
      [onSubmitForm]
    );

    const primaryFormId = useMemo(
      () => getPrimaryFormTargetId(orderedModules),
      [orderedModules]
    );

    const openFormModal = useCallback(
      (opts: import('./sections').OpenFormModalOptions = {}) => {
        setFormModalState({
          open: true,
          options: {
            showDates:
              opts.showDates ??
              (category === 'rental_booking' || Boolean(opts.dateFrom)),
            showCompany:
              opts.showCompany ??
              (category === 'trading_commercial' ||
                category === 'manufacturing_production' ||
                category === 'logistics_delivery'),
            showFulfillment:
              opts.showFulfillment ??
              (Boolean(opts.includeCart) ||
                category === 'pos_inventory' ||
                category === 'agriculture_farming'),
            ...opts,
          },
        });
      },
      [category]
    );

    const triggerConversion = useCallback(
      (patch?: {
        itemId?: string;
        itemTitle?: string;
        staffName?: string;
        dateFrom?: string;
        dateTo?: string;
        notes?: string;
        includeCart?: boolean;
        modalTitle?: string;
        modalSubtitle?: string;
        showDates?: boolean;
        showFulfillment?: boolean;
        showCompany?: boolean;
      }) => {
        if (patch) {
          setPreselectedFormState((prev) => ({
            ...prev,
            ...patch,
            seq: (prev.seq || 0) + 1,
          }));
        }
        if (primaryFormId && !patch?.includeCart) {
          scrollToSection(`#${primaryFormId}`);
          return;
        }
        openFormModal({
          title:
            patch?.modalTitle ||
            (category === 'education_cohort'
              ? s.modalCohortTitle
              : category === 'rental_booking'
                ? s.modalRentalTitle
                : category === 'logistics_delivery'
                  ? s.modalQuoteTitle
                  : patch?.includeCart
                    ? s.modalCheckoutTitle
                    : s.modalConfirmTitle),
          subtitle: patch?.modalSubtitle,
          itemId: patch?.itemId,
          itemTitle: patch?.itemTitle,
          staffName: patch?.staffName,
          dateFrom: patch?.dateFrom,
          dateTo: patch?.dateTo,
          notes: patch?.notes,
          includeCart: patch?.includeCart,
          showDates: patch?.showDates,
          showFulfillment: patch?.showFulfillment,
          showCompany: patch?.showCompany,
        });
      },
      [
        primaryFormId,
        scrollToSection,
        openFormModal,
        category,
        s.modalCohortTitle,
        s.modalRentalTitle,
        s.modalQuoteTitle,
        s.modalCheckoutTitle,
        s.modalConfirmTitle,
      ]
    );

    const ctx: SiteRenderContext = useMemo(
      () => ({
        site,
        businessName,
        category,
        blueprint,
        lang,
        isRtl: lang === 'ar',
        globalBackground,
        accentHex,
        modules: orderedModules,
        navAnchors,
        locations,
        teamMembers,
        catalogItems: resolveEffectiveCatalogForSite(site),
        showcaseItems: site.showcaseItems || [],
        cart,
        onAddToCart: handleAddToCart,
        onOpenCart: () => setCartOpen(true),
        onChangeLang: handleChangeLang,
        onScrollToSection: scrollToSection,
        onTriggerConversion: triggerConversion,
        onOpenFormModal: openFormModal,
        onRequestCancelModal: (label) =>
          setCancelModalState({ open: true, label }),
        onOpenLegalModal: (doc) => setLegalModalDoc(doc),
        onSelectForForm: (patch) =>
          setPreselectedFormState((prev) => ({
            ...prev,
            ...patch,
            seq: (prev.seq || 0) + 1,
          })),
        preselectedFormState,
        onSubmitForm: handleSubmitWrapper,
        onVerifyVoucher,
        onTrackParcel,
        onOpenLightbox: (items, idx) => {
          setLightboxItems(items);
          setLightboxIdx(idx);
          setLightboxOpen(true);
        },
        onOpenItemDetail: (item) => {
          setDetailItem(item);
          setDetailOpen(true);
        },
        onNotifyToast: (msg) => pushToast(msg),
        customSections,
        listingsFilter,
        onApplyListingsFilter: (patch) =>
          setListingsFilter((prev) => ({
            ...prev,
            ...patch,
            seq: (prev.seq || 0) + 1,
          })),
        isEditorPreview,
        previewDevice,
        onJumpToCatalog,
        onFillSectionSample,
      }),
      [
        site,
        businessName,
        category,
        blueprint,
        lang,
        globalBackground,
        accentHex,
        orderedModules,
        navAnchors,
        locations,
        teamMembers,
        cart,
        handleAddToCart,
        handleChangeLang,
        scrollToSection,
        triggerConversion,
        openFormModal,
        preselectedFormState,
        handleSubmitWrapper,
        onVerifyVoucher,
        onTrackParcel,
        pushToast,
        customSections,
        listingsFilter,
        isEditorPreview,
        previewDevice,
        onJumpToCatalog,
        onFillSectionSample,
      ]
    );

    const schemaOrgJson = useMemo(
      () =>
        JSON.stringify({
          '@context': 'https://schema.org',
          '@type': blueprint.schemaOrgType,
          name: businessName,
          description: pickLocalized(lang, {
            fr: site.draftContent.aboutFr,
            ar: site.draftContent.aboutAr,
            en: site.draftContent.aboutEn,
          }),
          telephone: site.settings.phone || undefined,
          email: site.settings.email || undefined,
          address: locations[0]
            ? {
                '@type': 'PostalAddress',
                streetAddress: locations[0].address || locations[0].addressFr,
                addressCountry: 'DZ',
              }
            : undefined,
        }),
      [blueprint.schemaOrgType, businessName, lang, site, locations]
    );

    const deliveryFee = useMemo(() => {
      const w = String(site.settings.wilayaCode || 16);
      const c = site.settings.wilayaDeliveryFees?.[w] ?? 0;
      return Math.round(c / 100);
    }, [site.settings.wilayaCode, site.settings.wilayaDeliveryFees]);

    const renderModule = (mod: SiteModuleConfig) => {
      switch (mod.kind) {
        case 'header':
          return (
            <HeaderNav
              key={mod.id}
              ctx={ctx}
              module={mod}
              headerRef={headerRef}
              progressBarRef={progressBarRef}
              activeSectionId={activeSectionId}
              badgeBumpTick={badgeBumpTick}
            />
          );
        case 'hero':
          return (
            <HeroSection
              key={mod.id}
              ctx={ctx}
              module={mod}
              parallaxRef={parallaxRef}
            />
          );
        case 'feature_cards':
          return <FeatureCardsSection key={mod.id} ctx={ctx} module={mod} />;
        case 'plans':
          return <PlansSection key={mod.id} ctx={ctx} module={mod} />;
        case 'schedule':
          return <ScheduleSection key={mod.id} ctx={ctx} module={mod} />;
        case 'steps':
          return <StepsSection key={mod.id} ctx={ctx} module={mod} />;
        case 'listings':
          return <ListingsSection key={mod.id} ctx={ctx} module={mod} />;
        case 'milestones':
          return <MilestonesSection key={mod.id} ctx={ctx} module={mod} />;
        case 'stats':
          return <StatsBandSection key={mod.id} ctx={ctx} module={mod} />;
        case 'testimonials':
          return <TestimonialsSection key={mod.id} ctx={ctx} module={mod} />;
        case 'team':
          return <TeamSection key={mod.id} ctx={ctx} module={mod} />;
        case 'price_list':
          return <PriceListSection key={mod.id} ctx={ctx} module={mod} />;
        case 'form':
          return (
            <FormSection
              key={mod.id}
              ctx={ctx}
              module={mod}
              onSubmissionSuccess={(refCode, summaryRows) =>
                setModalState({
                  open: true,
                  refCode,
                  summaryRows,
                  title: s.submissionSuccessTitle,
                  body: s.submissionSuccessBody,
                })
              }
            />
          );
        case 'tracker':
          return <TrackerSection key={mod.id} ctx={ctx} module={mod} />;
        case 'faq':
          return <FaqSection key={mod.id} ctx={ctx} module={mod} />;
        case 'gallery':
          return <GallerySection key={mod.id} ctx={ctx} module={mod} />;
        case 'visit':
          return <VisitMapSection key={mod.id} ctx={ctx} module={mod} />;
        case 'logo_strip':
          return <LogoStripSection key={mod.id} ctx={ctx} module={mod} />;
        case 'availability_calendar':
          return (
            <AvailabilityCalendarSection key={mod.id} ctx={ctx} module={mod} />
          );
        case 'final_cta':
          return <FinalCtaSection key={mod.id} ctx={ctx} module={mod} />;
        case 'footer':
          return <FooterSection key={mod.id} ctx={ctx} module={mod} />;
        default:
          return null;
      }
    };

    const currency = site.catalogItems[0]?.currency || 'DZD';

    const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
    useEffect(() => {
      setPortalHost(overlayContainerRef?.current ?? null);
    }, [overlayContainerRef]);

    const overlaysMarkup = (
      <>
        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cart}
          currency={currency}
          lang={lang}
          deliveryFee={deliveryFee}
          onUpdateQty={(id, delta) => {
            setCart((prev) =>
              prev
                .map((item) =>
                  item.id === id ? { ...item, qty: item.qty + delta } : item
                )
                .filter((item) => item.qty > 0)
            );
          }}
          onRemoveItem={(id) =>
            setCart((prev) => prev.filter((item) => item.id !== id))
          }
          onCheckout={() => {
            setCartOpen(false);
            triggerConversion({
              includeCart: true,
              showFulfillment: true,
              modalTitle: s.modalCheckoutTitle,
            });
          }}
        />

        <LightboxModal
          items={lightboxItems}
          activeIndex={lightboxIdx}
          open={lightboxOpen}
          lang={lang}
          onClose={() => setLightboxOpen(false)}
          onNavigate={setLightboxIdx}
        />

        <ItemDetailModal
          open={detailOpen}
          item={detailItem}
          lang={lang}
          accentHex={accentHex}
          onClose={() => setDetailOpen(false)}
          onAddCatalogQty={handleAddToCartQty}
          onSelectAndScroll={(patch) => {
            triggerConversion(patch);
          }}
        />

        <FormModal
          open={formModalState.open}
          options={formModalState.options}
          lang={lang}
          currency={currency}
          cart={cart}
          wilayaFees={site.settings.wilayaDeliveryFees}
          defaultWilayaCode={site.settings.wilayaCode}
          siteSlug={site.slug}
          onOpenLegalModal={(doc) => setLegalModalDoc(doc)}
          onClose={() => setFormModalState({ open: false, options: {} })}
          onSubmitForm={handleSubmitWrapper}
          onSubmitted={({ referenceCode, summaryRows }) => {
            const wasCartCheckout = Boolean(formModalState.options.includeCart);
            setFormModalState({ open: false, options: {} });
            if (wasCartCheckout) {
              setCart([]);
            }
            setModalState({
              open: true,
              refCode: referenceCode,
              summaryRows,
              title: s.submissionSuccessTitle,
              body: s.submissionSuccessBody,
            });
          }}
        />

        <ModalDialog
          open={modalState.open}
          mode="confirm"
          onClose={() => setModalState({ open: false })}
          title={modalState.title || s.submissionSuccessTitle}
          body={modalState.body || s.submissionSuccessBody}
          businessName={businessName}
          referenceCode={modalState.refCode}
          summaryRows={modalState.summaryRows}
          lang={lang}
          onRequestCancel={() => {
            const prevModal = { ...modalState };
            setModalState({ open: false });
            setCancelModalState({
              open: true,
              label: prevModal.refCode || businessName,
            });
          }}
        />

        <ModalDialog
          open={cancelModalState.open}
          mode="cancel"
          onClose={() => setCancelModalState({ open: false })}
          title={s.cancelModalTitle}
          body={s.cancelModalBody}
          businessName={businessName}
          lang={lang}
          onConfirmCancel={() => {
            pushToast(s.cancelToastRemoved, {
              undoLabel: s.undo,
              onUndo: () => {
                pushToast(s.cancelToastRestored);
              },
            });
          }}
        />

        <LegalPolicyModal
          doc={legalModalDoc}
          site={site}
          businessName={businessName}
          lang={lang}
          onClose={() => setLegalModalDoc(null)}
        />

        <ToastBanner toasts={toasts} onDismiss={dismissToast} />
      </>
    );

    const rootCssVars = {
      '--a': accentHex,
      '--a-fg': accentFg,
      '--a-dark': accentDark,
      '--a-dark-fg': accentDarkFg,
      '--site-bg': globalPreset.surfaceBg,
      '--site-alt': globalPreset.surfaceAlt,
      '--site-card': globalPreset.cardBg,
      '--site-fg': globalPreset.inkPrimary,
      '--site-line': globalPreset.lineColor,
      '--site-header-bg': globalPreset.headerBg,
      background: globalPreset.backgroundCss || globalPreset.surfaceBg,
    } as React.CSSProperties;

    return (
      <MotionReducedProvider
        forcedReduced={forcedReducedMotion}
        scrollContainerRef={scrollContainerRef}
      >
        <div
          ref={contentRef}
          data-atrium-site="true"
          data-category={category}
          data-bg-treatment={globalBackground}
          data-preview-device={previewDevice}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className={`w-full min-h-full ${forcedReducedMotion ? 'rm' : ''}`}
          style={rootCssVars}
        >
          <style>{SITE_MOTION_CSS}</style>
          <div
            className="sr-only"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: getReferenceSymbolSheet() }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: schemaOrgJson }}
          />

          <LenisScrollController
            scrollContainerRef={scrollContainerRef}
            scrollContentRef={contentRef}
            onScrollState={handleScrollState}
            parallaxTargetRef={parallaxRef}
            progressBarRef={progressBarRef}
            headerRef={headerRef}
            scrollToRef={scrollToRef}
          />

          {orderedModules.map((mod) => renderModule(mod))}

          {portalHost
            ? createPortal(
                <div
                  data-atrium-site="true"
                  data-preview-overlay-root="true"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={forcedReducedMotion ? 'rm' : ''}
                  style={{
                    ...rootCssVars,
                    background: 'transparent',
                  }}
                >
                  {overlaysMarkup}
                </div>,
                portalHost
              )
            : overlaysMarkup}
        </div>
      </MotionReducedProvider>
    );
  }
);

SiteRenderer.displayName = 'SiteRenderer';
