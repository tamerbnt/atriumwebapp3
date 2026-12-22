import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  GitBranch,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { SupportedLanguage } from '../../types/index';
import type { LoginSpaceOption } from '../../lib/supabase/services/authService';
import { KineticModalShell } from '../ui/kinetic/KineticModalShell';
import { AtriumButton } from '../ui/AtriumButton';
import { LabelInput } from '../ui/LabelInput';
import { BusinessBrandTile } from '../common/BusinessBrandTile';
import { getRoleLocalizedLabel } from '../../utils/roleCatalog';

export interface LoginSpaceSelectorModalProps {
  isOpen: boolean;
  email: string;
  spaces: LoginSpaceOption[];
  language: SupportedLanguage;
  isSubmitting?: boolean;
  error?: string | null;
  onSelect: (space: LoginSpaceOption) => void;
  onCancel: () => void;
}

function mtxt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'fr' ? fr : en;
}

function formatCategoryLabel(category: string | undefined, lang: SupportedLanguage): string {
  switch (category) {
    case 'membership_session':
      return mtxt(lang, 'Fitness & Club', 'Fitness & Club', 'نادي ولياقة');
    case 'appointment_service':
      return mtxt(lang, 'Salon & Booking', 'Salon & Rendez-vous', 'صالون ومواعيد');
    case 'pos_inventory':
      return mtxt(lang, 'Retail & POS', 'Commerce & Caisse', 'تجارة ونقطة بيع');
    case 'rental_booking':
    case 'rental_venue':
      return mtxt(lang, 'Rentals & Venue', 'Locations & Espaces', 'إيجار وقاعات');
    case 'education_cohort':
    case 'education_academy':
      return mtxt(lang, 'Education', 'Formation & École', 'تعليم وأكاديمية');
    case 'project_milestone':
      return mtxt(lang, 'Projects & Agency', 'Projets & Agence', 'مشاريع ووكالة');
    case 'trading_commercial':
    case 'b2b_trading':
      return mtxt(lang, 'Trading & B2B', 'Négoce & B2B', 'تجارة الجملة');
    case 'medical_clinic':
      return mtxt(lang, 'Clinic & Health', 'Clinique & Santé', 'عيادة وصحة');
    case 'auto_garage':
    case 'garage_auto':
      return mtxt(lang, 'Auto Workshop', 'Garage & Auto', 'ورشة سيارات');
    case 'real_estate':
      return mtxt(lang, 'Real Estate', 'Immobilier', 'عقارات');
    case 'manufacturing_production':
    case 'manufacturing':
      return mtxt(lang, 'Manufacturing', 'Production', 'تصنيع');
    case 'legal_accounting':
    case 'legal_notary':
      return mtxt(lang, 'Legal & Accounting', 'Juridique & Comptabilité', 'قانون ومحاسبة');
    case 'logistics_delivery':
    case 'logistics_fleet':
      return mtxt(lang, 'Logistics & Delivery', 'Logistique & Livraison', 'لوجستيك وتوصيل');
    case 'construction_contractor':
    case 'contractor_construction':
      return mtxt(lang, 'Construction', 'BTP & Chantiers', 'مقاولات وبناء');
    case 'agriculture_farming':
    case 'agri_commodity':
      return mtxt(lang, 'Agriculture', 'Agriculture', 'فلاحة');
    case 'freelance_solo':
    case 'freelance_studio':
      return mtxt(lang, 'Freelance Studio', 'Studio Indépendant', 'استوديو مستقل');
    default:
      return mtxt(lang, 'Workspace', 'Espace', 'مساحة عمل');
  }
}

export const LoginSpaceSelectorModal: React.FC<LoginSpaceSelectorModalProps> = ({
  isOpen,
  email,
  spaces,
  language,
  isSubmitting = false,
  error = null,
  onSelect,
  onCancel,
}) => {
  const titleId = useId();
  const isRtl = language === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
    const defaultSpace = spaces.find((sp) => sp.isMainBranch) || spaces[0];
    setSelectedBranchId((prev) =>
      prev && spaces.some((sp) => sp.branchId === prev)
        ? prev
        : defaultSpace?.branchId || ''
    );
    setSearchQuery('');
  }, [isOpen, spaces]);

  const showSearch = spaces.length > 5;

  const filteredSpaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return spaces;
    return spaces.filter((sp) => {
      const roleLabel =
        sp.customJobTitle?.trim() ||
        getRoleLocalizedLabel(sp.businessCategory, sp.roleKey || sp.role, language);
      return [
        sp.businessName,
        sp.branchName,
        sp.branchCode || '',
        sp.branchAddress || '',
        sp.role,
        roleLabel,
        formatCategoryLabel(sp.businessCategory, language),
      ].some((field) => field.toLowerCase().includes(q));
    });
  }, [spaces, searchQuery, language]);

  const selectedSpace = useMemo(
    () =>
      spaces.find((sp) => sp.branchId === selectedBranchId) ||
      filteredSpaces[0] ||
      spaces[0] ||
      null,
    [spaces, filteredSpaces, selectedBranchId]
  );

  const handleConfirm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting || !selectedSpace) return;
    onSelect(selectedSpace);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onCancel();
  };

  const handleRadioKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (filteredSpaces.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = filteredSpaces[(idx + 1) % filteredSpaces.length];
      setSelectedBranchId(next.branchId);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev =
        filteredSpaces[(idx - 1 + filteredSpaces.length) % filteredSpaces.length];
      setSelectedBranchId(prev.branchId);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = filteredSpaces[idx];
      if (current && !isSubmitting) {
        setSelectedBranchId(current.branchId);
        onSelect(current);
      }
    }
  };

  const spaceCountLabel = mtxt(
    language,
    `${spaces.length} spaces available`,
    `${spaces.length} espaces accessibles`,
    `${spaces.length} مساحات متاحة`
  );

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={handleClose}
      closeOnScrimClick={!isSubmitting}
      closeOnEscape={!isSubmitting}
      maxWidthClass="max-w-lg"
      zIndexClass="z-[9995]"
      scrimClassName="bg-[#17130F]/35 backdrop-blur-xs"
      ariaLabelledBy={titleId}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <form
        onSubmit={handleConfirm}
        data-sq="panel"
        data-sq-border="solid"
        data-login-space-selector="true"
        className="relative w-full max-h-[90dvh] rounded-[var(--r-panel,28px)] bg-[var(--atr-pop)] [--sq-stroke:var(--sq-css-pop)] text-[var(--ink)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-[var(--s3,12px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-[var(--s3,12px)] min-w-0">
            <div
              data-sq="tile"
              data-sq-border="solid"
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] [--sq-stroke:var(--sq-css-ctl)] flex items-center justify-center text-[var(--brand-text)] shrink-0"
            >
              <GitBranch size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-[var(--name-sub-gap,2px)] min-w-0">
              <h2 id={titleId} className="t-dialog text-[var(--ink)] truncate">
                {mtxt(
                  language,
                  'Choose your space',
                  'Choisissez votre espace',
                  'اختر مساحة العمل'
                )}
              </h2>
              <span className="t-cap text-[var(--muted)] truncate">
                {email ? `${email} · ${spaceCountLabel}` : spaceCountLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-no-liquid="true"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={mtxt(language, 'Close', 'Fermer', 'إغلاق')}
            className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full bg-[var(--chip)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-[var(--modal-pad,24px)] py-[var(--s4,16px)] flex flex-col gap-[var(--s3,12px)]">
          <p className="t-small text-[var(--muted)]">
            {mtxt(
              language,
              'Your email is linked to multiple branches. Select which space to open now.',
              'Votre e-mail est associé à plusieurs sites. Sélectionnez l’espace à ouvrir.',
              'بريدك الإلكتروني مرتبط بعدة فروع. اختر المساحة التي تريد الدخول إليها الآن.'
            )}
          </p>

          {error && (
            <div
              role="alert"
              data-sq="card"
              data-sq-border="solid"
              className="p-[var(--s3,12px)] bg-[var(--danger-bg)] text-[var(--danger-fg)] [--sq-stroke:var(--danger-bdr)] t-small flex items-start gap-[var(--s2,8px)]"
            >
              <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {showSearch && (
            <LabelInput
              field="SpaceSearch"
              label={mtxt(
                language,
                'Filter branches or roles',
                'Filtrer par site ou rôle',
                'تصفية حسب الفرع أو الدور'
              )}
              value={searchQuery}
              onChange={(val) => setSearchQuery(String(val))}
              type="text"
              disabled={isSubmitting}
              prefix={
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]">
                  <Search size={16} strokeWidth={1.8} aria-hidden="true" />
                </span>
              }
              height={40}
              corner={12}
            />
          )}

          <div
            role="radiogroup"
            aria-label={mtxt(language, 'Available spaces', 'Espaces disponibles', 'المساحات المتاحة')}
            className="flex flex-col gap-[var(--s2,8px)]"
          >
            {filteredSpaces.length === 0 ? (
              <div className="py-8 text-center t-small text-[var(--muted)]">
                {mtxt(
                  language,
                  'No matching branch found.',
                  'Aucun site correspondant.',
                  'لم يتم العثور على فرع مطابق.'
                )}
              </div>
            ) : (
              filteredSpaces.map((space, idx) => {
                const isSelected = selectedSpace?.branchId === space.branchId;
                const roleLabel =
                  space.customJobTitle?.trim() ||
                  getRoleLocalizedLabel(
                    space.businessCategory,
                    space.roleKey || space.role,
                    language
                  );
                const categoryLabel = formatCategoryLabel(space.businessCategory, language);
                const metaParts = [space.branchCode, space.branchAddress].filter(Boolean);

                return (
                  <button
                    key={`${space.businessId}:${space.branchId}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSubmitting}
                    data-sq="card"
                    data-sq-border="solid"
                    data-space-option={space.branchId}
                    onClick={() => setSelectedBranchId(space.branchId)}
                    onDoubleClick={() => {
                      if (!isSubmitting) {
                        setSelectedBranchId(space.branchId);
                        onSelect(space);
                      }
                    }}
                    onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                    className={`w-full text-start p-[var(--s3,12px)] rounded-[var(--r-card,16px)] flex items-center gap-[var(--s3,12px)] transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[var(--atr-hl)] [--sq-stroke:var(--pri)]'
                        : 'bg-[var(--card)] hover:bg-[var(--hover)] [--sq-stroke:var(--sq-css-card)]'
                    }`}
                  >
                    <BusinessBrandTile
                      name={space.businessName}
                      logoUrl={space.businessLogoUrl}
                      size="md"
                    />

                    <div className="min-w-0 flex-1 flex flex-col gap-[3px]">
                      <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
                        <span className="t-label font-semibold text-[var(--ink)] truncate">
                          {space.branchName}
                        </span>
                        {space.isMainBranch && (
                          <span className="t-cap font-medium text-[var(--brand-text)] shrink-0">
                            {mtxt(language, 'Main', 'Principal', 'رئيسي')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] t-cap text-[var(--muted)]">
                        <span className="inline-flex items-center gap-[4px] min-w-0">
                          <Building2 size={12} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">{space.businessName}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{categoryLabel}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] t-cap">
                        <span className="font-medium text-[var(--ink)] truncate">
                          {roleLabel}
                        </span>
                        {metaParts.length > 0 && (
                          <>
                            <span className="text-[var(--muted)]" aria-hidden="true">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-[3px] text-[var(--muted)] truncate">
                              <MapPin size={11} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
                              <span className="truncate">{metaParts.join(' · ')}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center transition-colors border ${
                        isSelected
                          ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                          : 'border-[var(--atr-divider)] bg-transparent text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s3,12px)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-[var(--s2,8px)]">
          <AtriumButton
            type="button"
            variant="secondary"
            size="md"
            disabled={isSubmitting}
            onClick={handleClose}
          >
            {mtxt(language, 'Cancel', 'Annuler', 'إلغاء')}
          </AtriumButton>
          <AtriumButton
            type="submit"
            variant="primary"
            size="md"
            disabled={!selectedSpace || isSubmitting}
            loading={isSubmitting}
            icon={<ArrowIcon size={16} strokeWidth={2} aria-hidden="true" />}
            iconPosition="right"
          >
            {mtxt(language, 'Enter Space', 'Entrer dans l’espace', 'دخول إلى المساحة')}
          </AtriumButton>
        </div>
      </form>
    </KineticModalShell>
  );
};
