import React, { useEffect, useMemo, useState } from 'react';
import type { SiteModuleConfig } from '../../types';
import { ALGERIAN_WILAYAS } from '../../utils/algerianWilayas';
import { getNeutralPrivacyNotice } from '../../utils/categoryContextRegistry';
import { getFormConsentStrings } from '../../config/legalPolicies';
import { FloatingField } from '../motion/FloatingField';
import { LoadingMorphButton } from '../motion/LoadingMorphButton';
import type { SummaryRecapRow } from '../motion/ModalDialog';
import { formatMoney, getWebsiteStrings } from '../resources/i18n';
import { MOTION_DURATIONS_MS } from '../resources/motionTokens';
import { SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';
import { pickLocalized } from './types';

interface FormSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
  onSubmissionSuccess: (
    referenceCode?: string,
    summaryRows?: SummaryRecapRow[]
  ) => void;
}

export const FormSection: React.FC<FormSectionProps> = ({
  ctx,
  module,
  onSubmissionSuccess,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [wilayaCode, setWilayaCode] = useState(
    String(ctx.site.settings.wilayaCode || 16)
  );
  const [commune, setCommune] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState(
    ctx.locations[0]?.id || ''
  );
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedStaff, setSelectedStaff] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [notes, setNotes] = useState('');

  // Category-tailored single-screen fields (4–6 fields per PDF)
  const [plateNumber, setPlateNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [budgetEstimate, setBudgetEstimate] = useState('');
  const [timeline, setTimeline] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [propertyAddress, setPropertyAddress] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [propertyArea, setPropertyArea] = useState('');
  const [blueprintRef, setBlueprintRef] = useState('');

  const [voucherCode, setVoucherCode] = useState('');
  const [voucherStatus, setVoucherStatus] = useState<{
    checked: boolean;
    valid: boolean;
    label?: string;
  }>({ checked: false, valid: false });
  const [shakeField, setShakeField] = useState<'name' | 'phone' | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [formError, setFormError] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const cs = getFormConsentStrings(ctx.lang);

  // Property search bar state (`variant === 'property_search'`)
  const [propQuery, setPropQuery] = useState('');
  const [propCategory, setPropCategory] = useState('ALL');
  const [propMaxBudget, setPropMaxBudget] = useState('');
  const [propRooms, setPropRooms] = useState('');

  useEffect(() => {
    const pre = ctx.preselectedFormState;
    if (pre.itemId) setSelectedItemId(pre.itemId);
    if (pre.staffName) setSelectedStaff(pre.staffName);
    if (pre.dateFrom) setPreferredDate(pre.dateFrom);
    if (pre.notes) setNotes(pre.notes);
  }, [ctx.preselectedFormState]);

  const serviceOptions = useMemo(() => {
    const catalogOpts = ctx.catalogItems
      .filter((i) => i.isVisible)
      .map((i) => ({
        value: i.id,
        label: ctx.lang === 'ar' ? i.titleAr || i.titleFr : i.titleFr,
      }));
    const customPlans = Array.isArray(ctx.customSections.plans)
      ? (ctx.customSections.plans as Array<{ id?: string; title: string }>)
      : [];
    const planOpts = customPlans
      .map((p) => ({
        value: p.id || p.title,
        label: p.title,
      }))
      .filter((o) => !catalogOpts.some((c) => c.value === o.value));
    const allOpts = [...catalogOpts, ...planOpts];
    if (
      ctx.preselectedFormState.itemId &&
      ctx.preselectedFormState.itemTitle &&
      !allOpts.some((o) => o.value === ctx.preselectedFormState.itemId)
    ) {
      allOpts.unshift({
        value: ctx.preselectedFormState.itemId,
        label: ctx.preselectedFormState.itemTitle,
      });
    }
    return allOpts;
  }, [
    ctx.catalogItems,
    ctx.customSections.plans,
    ctx.lang,
    ctx.preselectedFormState.itemId,
    ctx.preselectedFormState.itemTitle,
  ]);

  const staffOptions = useMemo(() => {
    if (ctx.teamMembers.length === 0) return [];
    return [
      { value: s.anyStaff, label: s.anyStaff },
      ...ctx.teamMembers.map((m) => ({ value: m.name, label: m.name })),
    ];
  }, [ctx.teamMembers, s.anyStaff]);

  const isOrderVariant =
    ctx.blueprint.supportsCartDrawer || ctx.category === 'agriculture_farming';

  const activeBranch =
    ctx.locations.find((l) => l.id === selectedBranchId) || ctx.locations[0];

  const wilayaFeeCentimes =
    ctx.site.settings.wilayaDeliveryFees?.[wilayaCode] ?? 0;
  const deliveryFeeDisplay = Math.round(wilayaFeeCentimes / 100);
  const cartSubtotal = ctx.cart.reduce(
    (sum, item) => sum + item.unitPrice * item.qty,
    0
  );
  const defaultCurrency = ctx.catalogItems[0]?.currency || 'DZD';

  // Real-estate Property Search bar variant (filters #listings + scrolls cleanly)
  if (module.variant === 'property_search') {
    const propBadges = Array.from(
      new Set(
        ctx.catalogItems
          .filter((i) => i.isVisible)
          .map((i) => (ctx.lang === 'ar' ? i.badgeAr || i.badgeFr : i.badgeFr) || '')
          .map((b) => b.trim())
          .filter(Boolean)
      )
    );
    return (
      <SectionShell ctx={ctx} module={module}>
        <form
          id="atr-prop-search-form"
          onSubmit={(e) => {
            e.preventDefault();
            const parsedBudget = Number(propMaxBudget.replace(/[^\d.]/g, ''));
            const parsedRooms = Number(propRooms.replace(/[^\d]/g, ''));
            ctx.onApplyListingsFilter?.({
              query: propQuery,
              category: propCategory,
              maxBudget:
                Number.isFinite(parsedBudget) && parsedBudget > 0
                  ? parsedBudget
                  : undefined,
              rooms:
                Number.isFinite(parsedRooms) && parsedRooms > 0
                  ? parsedRooms
                  : undefined,
              sort: 'featured',
            });
            const listingsId =
              ctx.modules.find((m) => m.kind === 'listings')?.id || 'listings';
            ctx.onScrollToSection(`#${listingsId}`);
          }}
          className="k4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-start"
        >
          {propBadges.length > 1 ? (
            <FloatingField
              label={s.propertyTypeLabel}
              name="propSearchCategory"
              value={propCategory}
              onChange={setPropCategory}
              options={[
                { value: 'ALL', label: s.filterAll },
                ...propBadges.map((b) => ({ value: b, label: b })),
              ]}
            />
          ) : (
            <FloatingField
              label={s.propertyTypeLabel}
              name="propSearchType"
              value={propCategory === 'ALL' ? '' : propCategory}
              onChange={(v) => setPropCategory(v.trim() ? v : 'ALL')}
            />
          )}
          <FloatingField
            label={s.propertyCityLabel}
            name="propSearchQuery"
            type="search"
            value={propQuery}
            onChange={setPropQuery}
          />
          <FloatingField
            label={s.maxBudgetLabel}
            name="propSearchBudget"
            type="number"
            value={propMaxBudget}
            onChange={setPropMaxBudget}
          />
          <FloatingField
            label={s.roomsLabel}
            name="propSearchRooms"
            type="number"
            value={propRooms}
            onChange={setPropRooms}
          />
          <button type="submit" className="btn b1 h-[50px]">
            {s.searchPropertiesCta}
          </button>
        </form>
      </SectionShell>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'idle') return;
    setFormError('');

    if (customerName.trim().length < 2) {
      setShakeField('name');
      setFormError(s.requiredFieldsError);
      window.setTimeout(() => setShakeField(null), MOTION_DURATIONS_MS.shake);
      return;
    }
    if (customerPhone.trim().length < 6) {
      setShakeField('phone');
      setFormError(s.requiredFieldsError);
      window.setTimeout(() => setShakeField(null), MOTION_DURATIONS_MS.shake);
      return;
    }
    if (!consentChecked) {
      setFormError(cs.errorRequired);
      return;
    }

    const pickedItem = ctx.catalogItems.find((i) => i.id === selectedItemId);
    const pickedTitle = pickedItem
      ? ctx.lang === 'ar'
        ? pickedItem.titleAr || pickedItem.titleFr
        : pickedItem.titleFr
      : selectedItemId || ctx.preselectedFormState.itemTitle || undefined;

    const extra: Record<string, string> = {};
    if (activeBranch) {
      extra.branchId = activeBranch.id;
      extra.branchName =
        activeBranch.name || activeBranch.labelFr || activeBranch.address || '';
    }
    if (plateNumber.trim()) extra.plateNumber = plateNumber.trim();
    if (companyName.trim()) extra.company = companyName.trim();
    if (budgetEstimate.trim()) extra.budgetEstimate = budgetEstimate.trim();
    if (timeline.trim()) extra.timeline = timeline.trim();
    if (quantityText.trim()) extra.quantity = quantityText.trim();
    if (propertyAddress.trim()) extra.propertyAddress = propertyAddress.trim();
    if (propertyType.trim()) extra.propertyType = propertyType.trim();
    if (propertyArea.trim()) extra.propertyArea = propertyArea.trim();
    if (blueprintRef.trim()) extra.blueprintRef = blueprintRef.trim();

    setStatus('loading');
    const startedAt = Date.now();
    try {
      const res = await ctx.onSubmitForm({
        kind: module.variant || ctx.category,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        wilayaCode: isOrderVariant ? Number(wilayaCode) || undefined : undefined,
        commune: commune.trim() || undefined,
        deliveryMode: isOrderVariant ? 'wilaya_courier' : undefined,
        voucherCode: isOrderVariant && voucherCode.trim() ? voucherCode.trim() : undefined,
        consentGiven: true,
        notes: ctx.category === 'medical_clinic' ? undefined : notes.trim() || undefined,
        preferredDate: preferredDate || undefined,
        preferredTime: preferredTime || undefined,
        preferredStaffName: selectedStaff || undefined,
        selectedCatalogItemId: pickedItem?.id || undefined,
        selectedCatalogTitle: pickedTitle,
        items: ctx.cart.length > 0 ? ctx.cart : undefined,
        extra: Object.keys(extra).length > 0 ? extra : undefined,
      });

      const elapsed = Date.now() - startedAt;
      const waitMore = Math.max(0, MOTION_DURATIONS_MS.loadingSpin - elapsed);
      if (waitMore > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, waitMore));
      }

      if (res.ok) {
        setStatus('done');
        const rows: SummaryRecapRow[] = res.summaryRows ? [...res.summaryRows] : [];
        if (rows.length === 0) {
          if (pickedTitle) rows.push({ label: s.selectService, value: pickedTitle });
          if (selectedStaff) rows.push({ label: s.stepStaff, value: selectedStaff });
          if (preferredDate) {
            rows.push({
              label: s.stepDate,
              value: preferredTime ? `${preferredDate} · ${preferredTime}` : preferredDate,
            });
          }
          if (plateNumber.trim()) rows.push({ label: s.plateNumberLabel, value: plateNumber.trim() });
          if (companyName.trim()) rows.push({ label: s.companyLabel, value: companyName.trim() });
          if (propertyAddress.trim()) rows.push({ label: s.propertyAddressLabel, value: propertyAddress.trim() });
          rows.push({ label: s.fullNameLabel, value: customerName.trim() });
          rows.push({ label: s.phoneInputLabel, value: customerPhone.trim() });
          if (res.referenceCode) rows.push({ label: s.submissionReference, value: res.referenceCode });
        }

        window.setTimeout(() => {
          onSubmissionSuccess(res.referenceCode, rows);
          setStatus('idle');
          setNotes('');
        }, MOTION_DURATIONS_MS.loadingResetDelay);
      } else {
        setStatus('idle');
        setFormError(res.errorMessage || s.requiredFieldsError);
      }
    } catch {
      setStatus('idle');
      setFormError(s.requiredFieldsError);
    }
  };

  const renderCategoryFields = () => {
    switch (ctx.category) {
      case 'appointment_service':
      case 'medical_clinic':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              {serviceOptions.length > 0 ? (
                <FloatingField
                  label={s.selectService}
                  name="service"
                  value={selectedItemId}
                  onChange={setSelectedItemId}
                  options={serviceOptions}
                />
              ) : (
                <FloatingField
                  label={s.selectService}
                  name="serviceText"
                  value={selectedItemId}
                  onChange={setSelectedItemId}
                />
              )}
              {staffOptions.length > 0 ? (
                <FloatingField
                  label={s.stepStaff}
                  name="staff"
                  value={selectedStaff}
                  onChange={setSelectedStaff}
                  options={staffOptions}
                />
              ) : (
                ctx.locations.length > 1 && (
                  <FloatingField
                    label={s.branchLabel}
                    name="branchId"
                    value={selectedBranchId}
                    onChange={setSelectedBranchId}
                    options={ctx.locations.map((loc) => ({
                      value: loc.id,
                      label: loc.name || loc.labelFr || loc.address || s.branchLabel,
                    }))}
                  />
                )
              )}
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.stepDate}
                name="preferredDate"
                type="date"
                value={preferredDate}
                onChange={setPreferredDate}
              />
              <FloatingField
                label={s.stepTime}
                name="preferredTime"
                type="time"
                value={preferredTime}
                onChange={setPreferredTime}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
          </>
        );

      case 'auto_garage':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.plateNumberLabel}
                name="plate"
                value={plateNumber}
                onChange={setPlateNumber}
              />
              <FloatingField
                label={s.selectService}
                name="service"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.stepDate}
                name="preferredDate"
                type="date"
                value={preferredDate}
                onChange={setPreferredDate}
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.fullNameLabel}
              name="name"
              value={customerName}
              onChange={setCustomerName}
              shaking={shakeField === 'name'}
              invalid={shakeField === 'name'}
              required
              autoComplete="name"
            />
          </>
        );

      case 'project_milestone':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.projectTypeLabel}
                name="projectType"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.budgetEstimateLabel}
                name="budget"
                value={budgetEstimate}
                onChange={setBudgetEstimate}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.emailInputLabel}
              name="email"
              type="email"
              value={customerEmail}
              onChange={setCustomerEmail}
              autoComplete="email"
            />
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'freelance_solo':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.selectService}
                name="service"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.desiredTimelineLabel}
                name="timeline"
                value={timeline}
                onChange={setTimeline}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.emailInputLabel}
              name="email"
              type="email"
              value={customerEmail}
              onChange={setCustomerEmail}
              autoComplete="email"
            />
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'trading_commercial':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.companyLabel}
                name="company"
                value={companyName}
                onChange={setCompanyName}
              />
              <FloatingField
                label={s.desiredProductsLabel}
                name="products"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.estimatedQtyLabel}
                name="quantity"
                value={quantityText}
                onChange={setQuantityText}
              />
              <FloatingField
                label={s.wilayaLabel}
                name="wilaya"
                value={wilayaCode}
                onChange={setWilayaCode}
                options={ALGERIAN_WILAYAS.map((w) => ({
                  value: String(w.code),
                  label: `${String(w.code).padStart(2, '0')} — ${
                    ctx.lang === 'ar' ? w.nameAr : w.nameFr
                  }`,
                }))}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
          </>
        );

      case 'legal_accounting':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.legalDomainLabel}
                name="domain"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.emailInputLabel}
                name="email"
                type="email"
                value={customerEmail}
                onChange={setCustomerEmail}
                autoComplete="email"
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.situationLabel}
              name="situation"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'real_estate':
        return (
          <>
            <FloatingField
              label={s.propertyAddressLabel}
              name="propertyAddress"
              value={propertyAddress}
              onChange={setPropertyAddress}
            />
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.propertyTypeLabel}
                name="propertyType"
                value={propertyType}
                onChange={setPropertyType}
              />
              <FloatingField
                label={s.propertyAreaLabel}
                name="propertyArea"
                value={propertyArea}
                onChange={setPropertyArea}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
          </>
        );

      case 'manufacturing_production':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.companyLabel}
                name="company"
                value={companyName}
                onChange={setCompanyName}
              />
              <FloatingField
                label={s.blueprintRefLabel}
                name="blueprintRef"
                value={blueprintRef}
                onChange={setBlueprintRef}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.estimatedQtyLabel}
                name="quantity"
                value={quantityText}
                onChange={setQuantityText}
              />
              <FloatingField
                label={s.desiredTimelineLabel}
                name="timeline"
                value={timeline}
                onChange={setTimeline}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
          </>
        );

      case 'pos_inventory':
      case 'agriculture_farming':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.wilayaLabel}
                name="wilayaCode"
                value={wilayaCode}
                onChange={setWilayaCode}
                options={ALGERIAN_WILAYAS.map((w) => ({
                  value: String(w.code),
                  label: `${String(w.code).padStart(2, '0')} — ${
                    ctx.lang === 'ar' ? w.nameAr : w.nameFr
                  }`,
                }))}
              />
              <FloatingField
                label={s.communeLabel}
                name="commune"
                value={commune}
                onChange={setCommune}
              />
            </div>
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'membership_session':
      case 'education_cohort':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={
                  ctx.category === 'membership_session'
                    ? ctx.lang === 'ar'
                      ? 'الاشتراك أو الخطة'
                      : ctx.lang === 'en'
                        ? 'Membership plan'
                        : 'Formule souhaitée'
                    : ctx.lang === 'ar'
                      ? 'التكوين أو الدورة'
                      : ctx.lang === 'en'
                        ? 'Course / Cohort'
                        : 'Formation souhaitée'
                }
                name="selectedCatalogItemId"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.emailInputLabel}
                name="email"
                type="email"
                value={customerEmail}
                onChange={setCustomerEmail}
                autoComplete="email"
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'rental_booking':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.selectService}
                name="selectedCatalogItemId"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.stepDate}
                name="preferredDate"
                type="date"
                value={preferredDate}
                onChange={setPreferredDate}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'logistics_delivery':
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.wilayaLabel}
                name="wilayaCode"
                value={wilayaCode}
                onChange={setWilayaCode}
                options={ALGERIAN_WILAYAS.map((w) => ({
                  value: String(w.code),
                  label: `${String(w.code).padStart(2, '0')} — ${
                    ctx.lang === 'ar' ? w.nameAr : w.nameFr
                  }`,
                }))}
              />
              <FloatingField
                label={s.communeLabel}
                name="commune"
                value={commune}
                onChange={setCommune}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );

      case 'construction_contractor':
      default:
        return (
          <>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.workTypeLabel}
                name="workType"
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={serviceOptions.length > 0 ? serviceOptions : undefined}
              />
              <FloatingField
                label={s.siteAddressLabel}
                name="siteAddress"
                value={propertyAddress}
                onChange={setPropertyAddress}
              />
            </div>
            <div className="atr-cq-g2" style={{ gap: '16px' }}>
              <FloatingField
                label={s.fullNameLabel}
                name="name"
                value={customerName}
                onChange={setCustomerName}
                shaking={shakeField === 'name'}
                invalid={shakeField === 'name'}
                required
                autoComplete="name"
              />
              <FloatingField
                label={s.phoneInputLabel}
                name="phone"
                type="tel"
                value={customerPhone}
                onChange={setCustomerPhone}
                shaking={shakeField === 'phone'}
                invalid={shakeField === 'phone'}
                required
                autoComplete="tel"
              />
            </div>
            <FloatingField
              label={s.emailInputLabel}
              name="email"
              type="email"
              value={customerEmail}
              onChange={setCustomerEmail}
              autoComplete="email"
            />
            <FloatingField
              label={s.notesLabel}
              name="notes"
              value={notes}
              onChange={setNotes}
              multiline
            />
          </>
        );
    }
  };

  const ctaLabel =
    status === 'loading'
      ? s.sending
      : status === 'done'
        ? s.sentDone
        : pickLocalized(ctx.lang, {
            fr: module.ctaLabelFr,
            ar: module.ctaLabelAr,
            en: module.ctaLabelEn,
          }) || s.send;

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="atr-cq-form">
        <form
          onSubmit={handleSubmit}
          className="k4 space-y-5 text-start"
          noValidate
        >
          {renderCategoryFields()}

          <label className="flex items-start gap-2.5 text-xs leading-relaxed cursor-pointer pt-1" style={{ color: 'var(--mod-muted, #4A443E)' }}>
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
                if (e.target.checked && formError === cs.errorRequired) setFormError('');
              }}
              required
              aria-invalid={formError === cs.errorRequired ? 'true' : undefined}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--a)]"
            />
            <span>
              {cs.checkboxPrefix}
              <a
                href={`/s/${encodeURIComponent(ctx.site.slug)}/privacy?lang=${ctx.lang}`}
                onClick={(e) => {
                  if (ctx.onOpenLegalModal) {
                    e.preventDefault();
                    ctx.onOpenLegalModal('privacy');
                  }
                }}
                target={ctx.onOpenLegalModal ? undefined : '_blank'}
                rel={ctx.onOpenLegalModal ? undefined : 'noopener noreferrer'}
                className="underline font-semibold"
                style={{ color: 'inherit' }}
              >
                {cs.privacyLinkLabel}
              </a>
              {cs.checkboxSuffix}
            </span>
          </label>

          {formError && (
            <div className="er text-xs font-semibold text-[#C23B3B]" role="alert">
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <p className="text-xs max-w-md leading-relaxed" style={{ color: 'var(--mod-muted, #4A443E)' }}>
              {getNeutralPrivacyNotice(ctx.lang)}
            </p>
            <LoadingMorphButton status={status} label={ctaLabel} />
          </div>
        </form>

        <aside className="k4 space-y-4 text-start">
          <div
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: 'var(--a)' }}
          >
            {isOrderVariant ? s.cartTitle : s.contact}
          </div>

          {isOrderVariant ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--mod-muted, #4A443E)' }}>{s.subtotal}</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(cartSubtotal, defaultCurrency, ctx.lang)}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--mod-muted, #4A443E)' }}>{s.deliveryFee}</span>
                <span className="font-semibold tabular-nums">
                  {deliveryFeeDisplay > 0
                    ? formatMoney(deliveryFeeDisplay, defaultCurrency, ctx.lang)
                    : s.freeDelivery}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--mod-line,#E4DCD5)] text-base font-bold">
                <span>{s.total}</span>
                <span className="tabular-nums" style={{ color: 'var(--a)' }}>
                  {formatMoney(
                    cartSubtotal + deliveryFeeDisplay,
                    defaultCurrency,
                    ctx.lang
                  )}
                </span>
              </div>
              <p className="text-xs pt-1" style={{ color: 'var(--mod-muted, #4A443E)' }}>
                {s.codNote}
              </p>
              <div className="pt-3 border-t border-[var(--mod-line,#E4DCD5)] space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => {
                      setVoucherCode(e.target.value);
                      if (voucherStatus.checked) {
                        setVoucherStatus({ checked: false, valid: false });
                      }
                    }}
                    placeholder={
                      ctx.lang === 'ar'
                        ? 'كود التخفيض'
                        : ctx.lang === 'en'
                          ? 'Promo code'
                          : 'Code promo'
                    }
                    aria-label={
                      ctx.lang === 'ar'
                        ? 'كود التخفيض'
                        : ctx.lang === 'en'
                          ? 'Promo code'
                          : 'Code promo'
                    }
                    className="flex-1 min-w-0 h-9 px-3 rounded-[8px] border border-[var(--mod-line,#E4DCD5)] bg-transparent text-xs"
                  />
                  <button
                    type="button"
                    className="btn gh sm"
                    onClick={async () => {
                      const code = voucherCode.trim();
                      if (!code || !ctx.onVerifyVoucher) return;
                      const res = await ctx.onVerifyVoucher(code);
                      setVoucherStatus({
                        checked: true,
                        valid: res.valid,
                        label: res.discountLabel,
                      });
                    }}
                  >
                    {ctx.lang === 'ar' ? 'تطبيق' : ctx.lang === 'en' ? 'Apply' : 'Valider'}
                  </button>
                </div>
                {voucherStatus.checked && (
                  <p
                    className="text-xs font-semibold"
                    style={{ color: voucherStatus.valid ? '#15803D' : '#C23B3B' }}
                  >
                    {voucherStatus.valid
                      ? voucherStatus.label || 'OK'
                      : ctx.lang === 'ar'
                        ? 'كود غير صالح'
                        : ctx.lang === 'en'
                          ? 'Invalid code'
                          : 'Code invalide'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              {ctx.preselectedFormState.itemTitle && (
                <div className="p-2.5 rounded-lg bg-[var(--mod-line,#E4DCD5)]/25 border border-[var(--mod-line,#E4DCD5)] font-semibold">
                  {ctx.preselectedFormState.itemTitle}
                </div>
              )}
              {(activeBranch?.phone || ctx.site.settings.phone) && (
                <div>{activeBranch?.phone || ctx.site.settings.phone}</div>
              )}
              {ctx.site.settings.email && <div>{ctx.site.settings.email}</div>}
              {(activeBranch?.formattedAddress ||
                activeBranch?.address ||
                activeBranch?.addressFr ||
                ctx.site.settings.addressFr ||
                ctx.site.settings.addressAr) && (
                <div>
                  {activeBranch?.formattedAddress ||
                    activeBranch?.address ||
                    activeBranch?.addressFr ||
                    (ctx.lang === 'ar'
                      ? ctx.site.settings.addressAr || ctx.site.settings.addressFr
                      : ctx.site.settings.addressFr)}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </SectionShell>
  );
};
