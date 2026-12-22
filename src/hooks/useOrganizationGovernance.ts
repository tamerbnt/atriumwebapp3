import { useMemo } from 'react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentPlatformAttachmentsFromState,
  selectCurrentPlatformPrintTemplatesFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../services/store';
import type {
  DocumentNumberingSeries,
  PlatformAttachmentRecord,
  PlatformPrintTemplate,
  PrintTemplateDocType,
} from '../types/index';
import {
  buildDefaultNumberingSeriesForBusiness,
  buildPlatformDefaultTemplates,
  evaluateFiscalDatePolicy,
  isTaxRegimeExonere,
  isTaxRegimeIfu,
  resolveEffectivePrintTemplate,
  resolveNextSeriesPreview,
  type FiscalDatePolicyEvaluation,
} from '../utils/organizationGovernanceEngine';

export function useFiscalDateWarning(dateIso?: string | null): FiscalDatePolicyEvaluation {
  const { currentBusinessConfig, language } = useAtriumSelector(
    (s) => ({
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  return useMemo(
    () => evaluateFiscalDatePolicy(dateIso, currentBusinessConfig, language),
    [dateIso, currentBusinessConfig, language]
  );
}

export function useTaxRegimeContext() {
  const { currentBusiness, currentBusinessConfig, language } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  return useMemo(() => {
    const fp = currentBusinessConfig.fiscalProfile;
    const taxRegime = fp?.taxRegime || 'reel';
    const isIfu = isTaxRegimeIfu(fp);
    const isExonere = isTaxRegimeExonere(fp);
    const isZeroTva = isIfu || isExonere;
    const isAr = language === 'ar';
    const isFr = language === 'fr';
    const regimeBannerText = isIfu
      ? isAr
        ? 'النظام الجزافي (IFU): تُصدر الفواتير وعروض الأسعار ووصلات التسليم بدون رسم على القيمة المضافة (TVA 0%). يبقى حق الطابع على المدفوعات النقدية مطبقاً.'
        : isFr
        ? 'Régime forfaitaire (IFU) : vos factures, devis et bons de livraison ne portent pas de TVA (0 %). Le droit de timbre sur les paiements en espèces reste dû.'
        : 'Flat-rate IFU regime: invoices, quotes, and delivery notes carry 0% TVA. Cash fiscal stamp duty still applies.'
      : isExonere
      ? isAr
        ? 'نظام معفى من TVA: تطبق نسبة 0% افتراضياً.'
        : isFr
        ? 'Régime exonéré : TVA à 0 % par défaut sur les documents émis.'
        : 'Tax-exempt regime: default 0% TVA on issued documents.'
      : '';

    const shortBadge = isIfu
      ? 'IFU · TVA 0%'
      : isExonere
      ? isAr
        ? 'معفى من TVA'
        : isFr
        ? 'Exonéré TVA'
        : 'TVA Exempt'
      : '';
    const legalNotice = isIfu
      ? isAr
        ? 'خاضع للنظام الجزافي (IFU) — TVA غير مطبقة (المادة 282 مكرر 6).'
        : isFr
        ? 'Régime forfaitaire (IFU) — TVA non applicable (Art. 282 sexies CIDTA).'
        : 'Flat-rate IFU regime — TVA not applicable.'
      : isExonere
      ? isAr
        ? 'نشاط معفى من الرسم على القيمة المضافة (TVA 0%).'
        : isFr
        ? 'Activité exonérée de TVA (0 %). Mention légale appliquée.'
        : 'Tax-exempt activity (0% TVA).'
      : '';

    return {
      business: currentBusiness,
      config: currentBusinessConfig,
      fiscalProfile: fp,
      taxRegime,
      isIfu,
      isExonere,
      isZeroTva,
      applyTimbreFiscal: currentBusinessConfig.applyTimbreFiscal,
      defaultTvaRate: isZeroTva ? 0 : currentBusinessConfig.defaultTvaRate ?? 19,
      regimeBannerText,
      shortBadge,
      legalNotice,
    };
  }, [currentBusiness, currentBusinessConfig, language]);
}

export function useResolvedPrintTemplate(
  docTypeKey: string,
  docType?: PrintTemplateDocType
): PlatformPrintTemplate {
  const { accountId, currentBusiness, currentBusinessConfig, templates, language } =
    useAtriumSelector(
      (s) => ({
        accountId: s.account?.id || '',
        currentBusiness: selectCurrentBusinessFromState(s),
        currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
        templates: selectCurrentPlatformPrintTemplatesFromState(s),
        language: s.language,
      }),
      shallowEqualObjects
    );

  return useMemo(
    () =>
      resolveEffectivePrintTemplate({
        docTypeKey,
        docType,
        templates,
        defaultTemplateIds: currentBusinessConfig.defaultTemplateIds,
        accountId,
        businessId: currentBusiness?.id || '',
        category: currentBusiness?.category || 'membership_session',
        fiscalProfile: currentBusinessConfig.fiscalProfile,
        language,
      }),
    [
      docTypeKey,
      docType,
      templates,
      currentBusinessConfig.defaultTemplateIds,
      accountId,
      currentBusiness?.id,
      currentBusiness?.category,
      currentBusinessConfig.fiscalProfile,
      language,
    ]
  );
}

export function useBusinessTemplatesCatalog(): {
  templates: PlatformPrintTemplate[];
  defaultTemplateIds: Record<string, string>;
} {
  const { accountId, currentBusiness, currentBusinessConfig, customTemplates, language } =
    useAtriumSelector(
      (s) => ({
        accountId: s.account?.id || '',
        currentBusiness: selectCurrentBusinessFromState(s),
        currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
        customTemplates: selectCurrentPlatformPrintTemplatesFromState(s),
        language: s.language,
      }),
      shallowEqualObjects
    );

  return useMemo(() => {
    const platformSeeds = buildPlatformDefaultTemplates({
      accountId,
      businessId: currentBusiness?.id || '',
      category: currentBusiness?.category || 'membership_session',
      fiscalProfile: currentBusinessConfig.fiscalProfile,
      language,
    });
    const customList = (customTemplates || []).filter((t) => !t.deletedAt);
    const defaultIds = { ...(currentBusinessConfig.defaultTemplateIds || {}) };
    return {
      templates: [...customList, ...platformSeeds],
      defaultTemplateIds: defaultIds,
    };
  }, [
    accountId,
    currentBusiness?.id,
    currentBusiness?.category,
    currentBusinessConfig.fiscalProfile,
    currentBusinessConfig.defaultTemplateIds,
    customTemplates,
    language,
  ]);
}

export function useBusinessNumberingSeries(): {
  series: DocumentNumberingSeries[];
  previewFor: (docTypeKey: string, docDate?: string) => string;
} {
  const { currentBusiness, currentBusinessConfig, currentBranch } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: (s.branches || []).find((b) => b.id === s.currentBranchId),
    }),
    shallowEqualObjects
  );

  return useMemo(() => {
    const series = buildDefaultNumberingSeriesForBusiness({
      businessId: currentBusiness?.id || '',
      category: currentBusiness?.category || 'membership_session',
      existing: currentBusinessConfig.numberingSeries,
    });
    const branchCode = (currentBranch?.code || currentBranch?.name || 'HQ').slice(0, 6);
    const previewFor = (docTypeKey: string, docDate?: string) => {
      const found = series.find((s) => s.docTypeKey === docTypeKey);
      if (!found) return `${docTypeKey.toUpperCase().slice(0, 4)}-00001`;
      return resolveNextSeriesPreview(found, docDate, branchCode, currentBusinessConfig.fiscalCalendar);
    };
    return { series, previewFor };
  }, [
    currentBusiness?.id,
    currentBusiness?.category,
    currentBusinessConfig.numberingSeries,
    currentBusinessConfig.fiscalCalendar,
    currentBranch?.code,
    currentBranch?.name,
  ]);
}

export function useEntityAttachments(
  entityType: string,
  entityId?: string | null
): PlatformAttachmentRecord[] {
  const attachments = useAtriumSelector(selectCurrentPlatformAttachmentsFromState);
  return useMemo(() => {
    const cleanId = (entityId || '').trim();
    if (!cleanId) return [];
    return (attachments || []).filter(
      (a) => a.entityType === entityType && a.entityId === cleanId && !a.deletedAt && !a.purgedAt
    );
  }, [attachments, entityType, entityId]);
}
