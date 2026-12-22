import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Image as ImageIcon,
  Layers,
  Lock,
  MapPin,
  Palette,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { Button, Segmented, Toggle } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import {
  SettingsAccordionRow,
  useSettingsExpandGroup,
} from '../settings/SettingsAccordionRow';
import type {
  BusinessCategory,
  BusinessSiteRecord,
  SiteBackgroundTreatment,
  SiteHeroIllustrationConfig,
  SiteLocationRecord,
  SiteModuleBackgroundStyle,
  SiteModuleConfig,
  SiteModuleDensity,
  SiteSectionKind,
  SiteTeamMemberRecord,
  StaffMember,
  WebsiteLanguage,
} from '../../../types';
import {
  ADDABLE_SECTION_CATALOG,
  createDefaultModuleForKind,
  getCategoryBlueprint,
  resolveOrderedModules,
} from '../../../website/resources/categoryBlueprints';
import { sanitizeSvgMarkup } from '../../../website/illustrations/generator';
import { getWebsiteStrings } from '../../../website/resources/i18n';
import {
  getContrastRatio,
  GLOBAL_BACKGROUND_PRESETS,
  resolveModuleSurface,
} from '../../../website/resources/themePresets';
import type { MotifId } from '../../../website/resources/svgRecipes';
import { StudioLocationPicker } from '../../../website/maps';
import { processImageForSiteUpload } from '../../../utils/imageProcessor';
import { storageService } from '../../../lib/supabase/services/storageService';
import {
  extractLocationsFromSite,
  extractTeamFromSite,
  hasCollectionSectionContent,
} from '../../../website/sections/types';
import { CustomSectionsCrudPanel, type CrudTab } from './CustomSectionsCrudPanel';

export interface ModularDesignControlsProps {
  site: BusinessSiteRecord;
  businessName: string;
  accountId?: string | null;
  branchId?: string | null;
  category: BusinessCategory;
  language: string;
  erpStaff: StaffMember[];
  sectionMode?: 'all' | 'theme' | 'modules' | 'content';
  contentJumpTarget?: {
    sectionKind: SiteSectionKind;
    moduleId?: string;
    seq: number;
  } | null;
  onOpenContentForSection?: (sectionKind: SiteSectionKind, moduleId?: string) => void;
  onPatchDraft: (patch: {
    draftContent?: Partial<BusinessSiteRecord['draftContent']>;
    settings?: Partial<BusinessSiteRecord['settings']>;
  }) => void;
  onNotifyToast: (opts: {
    type: 'success' | 'error' | 'warning';
    title: string;
    message?: string;
  }) => void;
}

const BG_LIST = Object.values(GLOBAL_BACKGROUND_PRESETS);

const MODULE_BG_OPTIONS: Array<{
  value: SiteModuleBackgroundStyle;
  labelKey: keyof ReturnType<typeof getWebsiteStrings>;
}> = [
  { value: 'inherit', labelKey: 'studioModuleBgInherit' },
  { value: 'surface_light', labelKey: 'studioModuleBgLight' },
  { value: 'surface_alt', labelKey: 'studioModuleBgAlt' },
  { value: 'surface_dark', labelKey: 'studioModuleBgDark' },
  { value: 'accent_tint', labelKey: 'studioModuleBgTint' },
  { value: 'hairline_card', labelKey: 'studioModuleBgHairline' },
];

const MOTIF_IDS: MotifId[] = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];

export const ModularDesignControls: React.FC<ModularDesignControlsProps> = ({
  site,
  businessName,
  accountId,
  branchId,
  category,
  language,
  erpStaff,
  sectionMode = 'all',
  contentJumpTarget,
  onOpenContentForSection,
  onPatchDraft,
  onNotifyToast,
}) => {
  const uiLang: WebsiteLanguage =
    language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  const s = getWebsiteStrings(uiLang);
  const blueprint = useMemo(() => getCategoryBlueprint(category), [category]);

  const showTheme = sectionMode === 'all' || sectionMode === 'theme';
  const showModules = sectionMode === 'all' || sectionMode === 'modules';
  const showContent = sectionMode === 'all' || sectionMode === 'content';

  const modulesExpandGroup = useSettingsExpandGroup({ allowMultiple: false });
  const contentExpandGroup = useSettingsExpandGroup({
    defaultExpandedId: 'locations',
    allowMultiple: true,
  });
  const { expand: expandContentAccordion } = contentExpandGroup;

  const [svgError, setSvgError] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamRole, setNewTeamRole] = useState('');
  const heroPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const crudTabOverride = useMemo<{
    tab: CrudTab;
    featureTargetKey?: 'featureCards' | 'featureCardsSecondary';
    seq: number;
  } | null>(() => {
    if (!contentJumpTarget) return null;
    const { sectionKind, moduleId, seq } = contentJumpTarget;
    switch (sectionKind) {
      case 'plans':
        return { tab: 'plans', seq };
      case 'feature_cards':
        return {
          tab: 'featureCards',
          featureTargetKey:
            moduleId === 'feature_cards_2' ? 'featureCardsSecondary' : 'featureCards',
          seq,
        };
      case 'steps':
        return { tab: 'steps', seq };
      case 'stats':
        return { tab: 'stats', seq };
      case 'price_list':
        return { tab: 'priceRows', seq };
      case 'schedule':
        return { tab: 'scheduleSlots', seq };
      case 'milestones':
        return { tab: 'milestones', seq };
      case 'testimonials':
        return { tab: 'testimonials', seq };
      case 'faq':
        return { tab: 'faqs', seq };
      case 'logo_strip':
        return { tab: 'logoStrip', seq };
      case 'availability_calendar':
        return { tab: 'blockedDays', seq };
      case 'visit':
        return { tab: 'hours', seq };
      case 'gallery':
        return { tab: 'galleryLabels', seq };
      default:
        return null;
    }
  }, [contentJumpTarget]);

  useEffect(() => {
    if (!contentJumpTarget) return;
    if (contentJumpTarget.sectionKind === 'team') {
      expandContentAccordion('team');
    } else if (contentJumpTarget.sectionKind === 'visit') {
      expandContentAccordion('locations');
    }
  }, [contentJumpTarget, expandContentAccordion]);

  const orderedModules = useMemo(
    () =>
      resolveOrderedModules(category, site.draftContent.modules, {
        showHoursSection: site.draftContent.showHoursSection,
        showShowcaseSection: site.draftContent.showShowcaseSection,
      }),
    [
      category,
      site.draftContent.modules,
      site.draftContent.showHoursSection,
      site.draftContent.showShowcaseSection,
    ]
  );

  const blueprintModuleIds = useMemo(
    () => new Set(blueprint.defaultModules.map((m) => m.id)),
    [blueprint]
  );

  const addableSectionChoices = useMemo(() => {
    const activeKinds = new Set(orderedModules.map((m) => m.kind));
    return ADDABLE_SECTION_CATALOG.filter((entry) => !activeKinds.has(entry.kind));
  }, [orderedModules]);

  const currentBgId: SiteBackgroundTreatment =
    site.draftContent.backgroundTreatment || blueprint.defaultBackground;

  const updateModules = (next: SiteModuleConfig[]) => {
    const normalized = next.map((m, idx) => ({ ...m, order: idx }));
    onPatchDraft({
      draftContent: {
        modules: normalized,
        showHoursSection:
          normalized.find((m) => m.kind === 'visit')?.enabled ??
          site.draftContent.showHoursSection,
        showShowcaseSection:
          normalized.find((m) => m.kind === 'gallery')?.enabled ??
          site.draftContent.showShowcaseSection,
      },
    });
  };

  const toggleModuleEnabled = (id: string) => {
    const next = orderedModules.map((m) =>
      m.id === id && !m.locked ? { ...m, enabled: !m.enabled } : m
    );
    updateModules(next);
  };

  const addSectionByKind = (kind: SiteSectionKind) => {
    const newMod = createDefaultModuleForKind(kind, orderedModules);
    const header = orderedModules.find((m) => m.id === 'header')!;
    const hero = orderedModules.find((m) => m.id === 'hero')!;
    const middle = orderedModules.filter((m) => !m.locked);
    const finalCta = orderedModules.find((m) => m.id === 'final_cta')!;
    const footer = orderedModules.find((m) => m.id === 'footer')!;
    updateModules([header, hero, ...middle, newMod, finalCta, footer]);
  };

  const removeCustomModule = (id: string) => {
    if (blueprintModuleIds.has(id)) return;
    const next = orderedModules.filter((m) => m.id !== id);
    updateModules(next);
  };

  const moveMiddleModule = (id: string, delta: -1 | 1) => {
    const middle = orderedModules.filter((m) => !m.locked);
    const idx = middle.findIndex((m) => m.id === id);
    if (idx < 0) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= middle.length) return;
    const swapped = [...middle];
    const [picked] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, picked);

    const header = orderedModules.find((m) => m.id === 'header')!;
    const hero = orderedModules.find((m) => m.id === 'hero')!;
    const finalCta = orderedModules.find((m) => m.id === 'final_cta')!;
    const footer = orderedModules.find((m) => m.id === 'footer')!;
    updateModules([header, hero, ...swapped, finalCta, footer]);
  };

  const patchModule = (id: string, patch: Partial<SiteModuleConfig>) => {
    const next = orderedModules.map((m) => (m.id === id ? { ...m, ...patch } : m));
    updateModules(next);
  };

  // Hero Visual & Illustration Config
  const heroMode = site.draftContent.heroVisualMode || 'generated_svg';
  const heroCfg: SiteHeroIllustrationConfig =
    site.draftContent.heroIllustrationConfig || {
      motif: blueprint.defaultMotif,
      seed: 1,
      hueShift: 0,
    };

  const patchHeroConfig = (patch: Partial<SiteHeroIllustrationConfig>) => {
    onPatchDraft({
      draftContent: {
        heroIllustrationConfig: {
          ...heroCfg,
          ...patch,
        },
      },
    });
  };

  const handleHeroPhotoUpload = async (file: File) => {
    const processed = await processImageForSiteUpload(file, {
      minWidth: 800,
      minHeight: 800,
      maxWidth: 1920,
      maxHeight: 1600,
    });
    if (processed.ok === false) {
      onNotifyToast({
        type: 'error',
        title: s.studioHeroUploadPhoto,
        message: processed.error,
      });
      return;
    }

    const oldPath = site.draftContent.heroPhotoPath;
    const uploaded = await storageService.uploadScopedFile({
      bucket: 'site-assets',
      file: processed.result.file,
      accountId,
      businessId: site.businessId,
      branchId,
      prefix: 'hero',
    });

    if (!uploaded.success) {
      onNotifyToast({
        type: 'error',
        title: s.studioHeroUploadPhoto,
        message: uploaded.error,
      });
      return;
    }

    const finalUrl =
      uploaded.publicUrl || uploaded.localPreviewUrl || processed.result.dataUrl;
    if (!uploaded.publicUrl && !uploaded.localPreviewUrl && processed.result.dataUrl.length > 3 * 1024 * 1024) {
      onNotifyToast({
        type: 'warning',
        title: s.studioHeroUploadPhoto,
        message: 'Image stored inline (>3 MB). Consider uploading a smaller image for faster sync.',
      });
    }
    onPatchDraft({
      draftContent: {
        heroVisualMode: 'custom_photo',
        coverUrl: finalUrl,
        heroPhotoPath: uploaded.storagePath,
      },
    });

    if (oldPath && oldPath !== uploaded.storagePath) {
      void storageService.deleteScopedFiles('site-assets', [oldPath]);
    }

    onNotifyToast({
      type: 'success',
      title: s.studioHeroArtModePhoto,
      message: `${processed.result.width}×${processed.result.height}`,
    });
  };

  // Locations synchronized with Settings address
  const locations: SiteLocationRecord[] = useMemo(() => {
    const locs = extractLocationsFromSite(site);
    if (locs.length > 0) return locs;
    return [
      {
        id: 'primary-location',
        labelFr: businessName,
        addressFr: site.settings.addressFr || '',
        lat: Number.NaN,
        lng: Number.NaN,
        isPrimary: true,
      },
    ];
  }, [site, businessName]);

  const handleLocationsChange = (nextLocs: SiteLocationRecord[]) => {
    const primary = nextLocs[0];
    onPatchDraft({
      draftContent: { locations: nextLocs },
      settings: primary
        ? {
            addressFr: primary.addressFr || primary.address || site.settings.addressFr,
            phone: primary.phone || site.settings.phone,
          }
        : undefined,
    });
  };

  // Team & Portraits synchronized between ERP staff and website
  const mergedTeamMembers: SiteTeamMemberRecord[] = useMemo(() => {
    const saved = extractTeamFromSite(site);
    const byKey = new Map<string, SiteTeamMemberRecord>();
    for (const m of saved) {
      byKey.set(m.staffId || m.id, m);
    }
    const result: SiteTeamMemberRecord[] = [];
    for (const st of erpStaff) {
      const existing = byKey.get(st.id);
      if (existing) {
        result.push(existing);
        byKey.delete(st.id);
      } else {
        result.push({
          id: st.id,
          staffId: st.id,
          name: st.fullName,
          roleFr: st.role,
          roleAr: st.role,
          roleEn: st.role,
          isVisible: true,
        });
      }
    }
    for (const leftover of byKey.values()) {
      result.push(leftover);
    }
    return result;
  }, [site, erpStaff]);

  const updateTeamMembers = (nextTeam: SiteTeamMemberRecord[]) => {
    onPatchDraft({
      draftContent: {
        teamMembers: nextTeam,
        practitionerList: nextTeam
          .filter((t) => t.isVisible !== false)
          .map((t) => ({
            staffId: t.staffId || t.id,
            name: t.name,
            specialtyFr: t.roleFr,
            specialtyAr: t.roleAr || t.roleFr,
            avatarUrl: t.avatarUrl,
          })),
      },
    });
  };

  const handleStaffAvatarUpload = async (memberId: string, file: File) => {
    const processed = await processImageForSiteUpload(file, {
      maxWidth: 640,
      maxHeight: 640,
    });
    if (processed.ok === false) {
      onNotifyToast({
        type: 'error',
        title: s.studioUploadAvatar,
        message: processed.error,
      });
      return;
    }
    const existingMember = mergedTeamMembers.find((m) => m.id === memberId);
    const oldAvatarPath = existingMember?.avatarPath;
    const uploaded = await storageService.uploadScopedFile({
      bucket: 'site-assets',
      file: processed.result.file,
      accountId,
      businessId: site.businessId,
      branchId,
      prefix: `staff-avatar_${memberId}`,
    });
    if (!uploaded.success) {
      onNotifyToast({
        type: 'error',
        title: s.studioUploadAvatar,
        message: uploaded.error,
      });
      return;
    }
    const avatarUrl =
      uploaded.publicUrl || uploaded.localPreviewUrl || processed.result.dataUrl;
    if (!uploaded.publicUrl && !uploaded.localPreviewUrl && processed.result.dataUrl.length > 3 * 1024 * 1024) {
      onNotifyToast({
        type: 'warning',
        title: s.studioUploadAvatar,
        message: 'Avatar stored inline (>3 MB). Consider using a smaller image.',
      });
    }
    updateTeamMembers(
      mergedTeamMembers.map((m) =>
        m.id === memberId
          ? { ...m, avatarUrl, avatarPath: uploaded.storagePath, isVisible: true }
          : m
      )
    );
    if (oldAvatarPath && oldAvatarPath !== uploaded.storagePath) {
      void storageService.deleteScopedFiles('site-assets', [oldAvatarPath]);
    }
  };

  const moveTeamMember = (memberId: string, delta: -1 | 1) => {
    const idx = mergedTeamMembers.findIndex((m) => m.id === memberId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= mergedTeamMembers.length) return;
    const next = [...mergedTeamMembers];
    const [picked] = next.splice(idx, 1);
    next.splice(target, 0, picked);
    updateTeamMembers(next);
  };

  return (
    <div className="space-y-4">
      {showTheme && (
        <>
          {/* 1. Global Background Treatment & Footer Attribution */}
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-4 bg-[var(--card)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Palette size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-small font-semibold text-[var(--ink)]">
                  {s.studioBackgroundTitle}
                </h3>
              </div>
              <div className="inline-flex items-center gap-2.5 text-xs text-[var(--ink)]">
                <span className="t-cap text-[var(--muted)]">
                  {s.studioShowByAtrium}
                </span>
                <Toggle
                  size="sm"
                  aria-label={s.studioShowByAtrium}
                  checked={site.draftContent.showByAtriumBadge !== false}
                  onCheckedChange={(checked) =>
                    onPatchDraft({
                      draftContent: { showByAtriumBadge: checked },
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BG_LIST.map((preset) => {
                const active = currentBgId === preset.id;
                const contrast = getContrastRatio(preset.inkPrimary, preset.surfaceBg);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onPatchDraft({
                        draftContent: { backgroundTreatment: preset.id },
                      })
                    }
                    className={`p-2.5 rounded-xl border text-start transition-all ${
                      active
                        ? 'ring-2 ring-[var(--pri)] border-[var(--pri)]'
                        : 'border-[var(--atr-divider)] hover:opacity-90'
                    }`}
                    style={{
                      backgroundColor: preset.surfaceBg,
                      color: preset.inkPrimary,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                      <span className="truncate">
                        {s[preset.labelKey as keyof typeof s] as string}
                      </span>
                      {active && <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                    </div>
                    <div className="text-[10px] opacity-75 mt-1 font-mono tabular-nums">
                      AA {contrast.toFixed(1)}:1
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Hero Artwork / Photo Override */}
          <div
            data-sq="card"
            data-sq-border="solid"
            className="p-4 bg-[var(--card)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ImageIcon size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-small font-semibold text-[var(--ink)]">
                  Hero Artwork & Media
                </h3>
              </div>
              <Button
                type="button"
                tone="soft"
                size="sm"
                leading={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => {
                  onPatchDraft({
                    draftContent: {
                      heroVisualMode: 'generated_svg',
                      heroIllustrationConfig: {
                        motif: blueprint.defaultMotif,
                        seed: 1,
                        hueShift: 0,
                      },
                    },
                  });
                  setSvgError('');
                }}
              >
                {s.studioHeroResetArt}
              </Button>
            </div>

            <Segmented
              aria-label="Hero artwork mode"
              size="sm"
              value={heroMode}
              onValueChange={(v) =>
                onPatchDraft({
                  draftContent: {
                    heroVisualMode: v as 'generated_svg' | 'custom_photo' | 'custom_svg',
                  },
                })
              }
              options={[
                { value: 'generated_svg', label: s.studioHeroArtModeSvg },
                { value: 'custom_photo', label: s.studioHeroArtModePhoto },
                { value: 'custom_svg', label: s.studioHeroArtModeCustomSvg },
              ]}
            />

            {heroMode === 'generated_svg' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1 items-end">
                <LabelSelect
                  label={s.studioHeroMotifLabel}
                  value={heroCfg.motif}
                  onChange={(val) =>
                    patchHeroConfig({ motif: val as MotifId })
                  }
                  height={36}
                  options={MOTIF_IDS.map((m) => ({
                    value: m,
                    label: `Symbol ${m.toUpperCase()}`,
                  }))}
                />

                <label className="flex flex-col gap-1 text-[var(--ink)]">
                  <span className="text-[11px] font-medium text-[var(--muted)]">
                    {s.studioHeroSeedLabel} ({heroCfg.seed})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={99}
                    value={heroCfg.seed}
                    onChange={(e) =>
                      patchHeroConfig({ seed: Number(e.target.value) })
                    }
                    className="mt-1 accent-[var(--pri)]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[var(--ink)]">
                  <span className="text-[11px] font-medium text-[var(--muted)]">
                    Hue (
                    {heroCfg.hueShift >= 0
                      ? `+${heroCfg.hueShift}`
                      : heroCfg.hueShift}
                    °)
                  </span>
                  <input
                    type="range"
                    min={-35}
                    max={35}
                    value={heroCfg.hueShift}
                    onChange={(e) =>
                      patchHeroConfig({ hueShift: Number(e.target.value) })
                    }
                    className="mt-1 accent-[var(--pri)]"
                  />
                </label>
              </div>
            )}

            {heroMode === 'custom_photo' && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={heroPhotoInputRef}
                    type="file"
                    accept="image/*,.heic,.heif,.avif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleHeroPhotoUpload(file);
                    }}
                  />
                  <Button
                    type="button"
                    tone="soft"
                    size="sm"
                    leading={<Upload size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => heroPhotoInputRef.current?.click()}
                  >
                    {s.studioHeroUploadPhoto}
                  </Button>
                  {site.draftContent.coverUrl && (
                    <Button
                      type="button"
                      tone="soft"
                      size="sm"
                      leading={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => {
                        const oldPath = site.draftContent.heroPhotoPath;
                        onPatchDraft({
                          draftContent: {
                            heroVisualMode: 'generated_svg',
                            coverUrl: undefined,
                            heroPhotoPath: undefined,
                            heroFocalPoint: undefined,
                          },
                        });
                        if (oldPath) {
                          void storageService.deleteScopedFiles('site-assets', [
                            oldPath,
                          ]);
                        }
                      }}
                      className="text-rose-600 dark:text-rose-400"
                    >
                      {s.studioRemoveAvatar}
                    </Button>
                  )}
                </div>

                {site.draftContent.coverUrl && (
                  <div className="p-3 rounded-xl border border-[var(--atr-divider)] bg-[var(--panel)] grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = Math.round(
                          Math.max(
                            0,
                            Math.min(
                              100,
                              ((e.clientX - rect.left) / rect.width) * 100
                            )
                          )
                        );
                        const y = Math.round(
                          Math.max(
                            0,
                            Math.min(
                              100,
                              ((e.clientY - rect.top) / rect.height) * 100
                            )
                          )
                        );
                        onPatchDraft({
                          draftContent: { heroFocalPoint: { x, y } },
                        });
                      }}
                      aria-label={s.heroFocalPointLabel}
                      className="relative h-28 w-full rounded-lg overflow-hidden border border-[var(--atr-divider)] cursor-crosshair bg-[#0E0B0A]"
                    >
                      <img
                        src={site.draftContent.coverUrl}
                        alt={s.heroFocalPointLabel}
                        className="w-full h-full object-cover"
                        style={{
                          objectPosition: `${site.draftContent.heroFocalPoint?.x ?? 50}% ${site.draftContent.heroFocalPoint?.y ?? 50}%`,
                        }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-full border-2 border-white bg-[var(--pri)] shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none absolute"
                        style={{
                          left: `${site.draftContent.heroFocalPoint?.x ?? 50}%`,
                          top: `${site.draftContent.heroFocalPoint?.y ?? 50}%`,
                        }}
                      />
                    </button>
                    <div className="space-y-2 text-[11px] text-[var(--ink)]">
                      <div className="font-semibold">
                        {s.heroFocalPointLabel} (
                        {site.draftContent.heroFocalPoint?.x ?? 50}% /{' '}
                        {site.draftContent.heroFocalPoint?.y ?? 50}%)
                      </div>
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[var(--muted)]">
                          X ({site.draftContent.heroFocalPoint?.x ?? 50}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={site.draftContent.heroFocalPoint?.x ?? 50}
                          onChange={(e) =>
                            onPatchDraft({
                              draftContent: {
                                heroFocalPoint: {
                                  x: Number(e.target.value),
                                  y: site.draftContent.heroFocalPoint?.y ?? 50,
                                },
                              },
                            })
                          }
                          className="accent-[var(--pri)]"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[var(--muted)]">
                          Y ({site.draftContent.heroFocalPoint?.y ?? 50}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={site.draftContent.heroFocalPoint?.y ?? 50}
                          onChange={(e) =>
                            onPatchDraft({
                              draftContent: {
                                heroFocalPoint: {
                                  x: site.draftContent.heroFocalPoint?.x ?? 50,
                                  y: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="accent-[var(--pri)]"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {heroMode === 'custom_svg' && (
              <div className="space-y-2 pt-1">
                <LabelTextarea
                  label={s.studioHeroArtModeCustomSvg}
                  rows={3}
                  value={heroCfg.customSvgMarkup || ''}
                  onChange={(raw) => {
                    if (!raw.trim()) {
                      setSvgError('');
                      patchHeroConfig({ customSvgMarkup: '' });
                      return;
                    }
                    const result = sanitizeSvgMarkup(raw);
                    if (!result.ok) {
                      const errMsg =
                        'error' in result ? result.error : 'Unsafe SVG markup.';
                      setSvgError(errMsg);
                    } else {
                      setSvgError('');
                      patchHeroConfig({ customSvgMarkup: result.svg });
                    }
                  }}
                  placeholder='<svg viewBox="0 0 560 440">...</svg>'
                />
                {svgError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {svgError}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {showModules && (
        <div
          data-sq="card"
          data-sq-border="solid"
          className="p-4 bg-[var(--card)] space-y-3"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Layers size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h3 className="t-small font-semibold text-[var(--ink)]">
              {s.studioModulesTitle}
            </h3>
          </div>

          <div className="space-y-2">
            {orderedModules.map((mod, idx) => {
              const middleModules = orderedModules.filter((m) => !m.locked);
              const middleIdx = middleModules.findIndex((m) => m.id === mod.id);
              const resolvedSurf = resolveModuleSurface(
                currentBgId,
                mod.backgroundStyle,
                site.draftContent.accentHex
              );
              const fgRatio = getContrastRatio(resolvedSurf.fg, resolvedSurf.bg);
              const accentWasAdjusted =
                resolvedSurf.accent.toLowerCase() !==
                (site.draftContent.accentHex || '').toLowerCase();

              return (
                <SettingsAccordionRow
                  key={mod.id}
                  id={mod.id}
                  isExpanded={modulesExpandGroup.isExpanded(mod.id)}
                  onToggle={modulesExpandGroup.toggle}
                  title={
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="truncate">
                        {mod.headingFr ||
                          mod.eyebrowFr ||
                          mod.kind.toUpperCase()}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--muted)] shrink-0">
                        #{idx + 1} · {mod.kind}
                      </span>
                    </span>
                  }
                  summary={
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <span>{mod.backgroundStyle || 'inherit'}</span>
                      <span className="font-mono tabular-nums">
                        · AA {fgRatio.toFixed(1)}:1
                      </span>
                      {accentWasAdjusted && (
                        <span className="text-amber-600 dark:text-amber-300 font-medium">
                          ({s.studioContrastAdjusted})
                        </span>
                      )}
                      {mod.enabled && !hasCollectionSectionContent(mod, site) && (
                        <span className="text-amber-600 dark:text-amber-300 font-semibold">
                          · {uiLang === 'ar' ? 'فارغ' : uiLang === 'en' ? 'Empty' : 'Vide'}
                        </span>
                      )}
                    </span>
                  }
                  inlineControl={
                    <div className="flex items-center gap-1.5">
                      {!mod.locked && !hasCollectionSectionContent(mod, site) && onOpenContentForSection && (
                        <Button
                          type="button"
                          tone="soft"
                          size="sm"
                          onClick={() => onOpenContentForSection(mod.kind, mod.id)}
                        >
                          {uiLang === 'ar' ? 'تعبئة' : uiLang === 'en' ? 'Fill' : 'Remplir'}
                        </Button>
                      )}
                      {!mod.locked && (
                        <>
                          <Button
                            type="button"
                            tone="soft"
                            size="sm"
                            shape="squircle"
                            iconOnly
                            disabled={middleIdx <= 0}
                            aria-label={s.studioMoveUp}
                            onClick={() => moveMiddleModule(mod.id, -1)}
                          >
                            <ArrowUp size={16} strokeWidth={2} aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            tone="soft"
                            size="sm"
                            shape="squircle"
                            iconOnly
                            disabled={
                              middleIdx < 0 ||
                              middleIdx >= middleModules.length - 1
                            }
                            aria-label={s.studioMoveDown}
                            onClick={() => moveMiddleModule(mod.id, 1)}
                          >
                            <ArrowDown size={16} strokeWidth={2} aria-hidden="true" />
                          </Button>
                        </>
                      )}
                      {!mod.locked && !blueprintModuleIds.has(mod.id) && (
                        <Button
                          type="button"
                          tone="soft"
                          size="sm"
                          shape="squircle"
                          iconOnly
                          aria-label={s.studioRemoveAvatar}
                          onClick={() => removeCustomModule(mod.id)}
                          className="text-rose-600 dark:text-rose-400"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </Button>
                      )}
                      {mod.locked ? (
                        <span className="inline-flex items-center justify-center shrink-0 mx-1 text-[var(--muted)]"><Lock aria-label={s.studioLockedAnchor} size={20} strokeWidth={1.8} aria-hidden="true" className="mx-1 shrink-0" /></span>
                      ) : (
                        <Toggle
                          size="sm"
                          checked={mod.enabled}
                          onCheckedChange={() => toggleModuleEnabled(mod.id)}
                          aria-label={
                            mod.headingFr || mod.eyebrowFr || mod.kind
                          }
                        />
                      )}
                    </div>
                  }
                >
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <LabelSelect
                        label={s.studioBackgroundTitle}
                        value={mod.backgroundStyle || 'inherit'}
                        onChange={(val) =>
                          patchModule(mod.id, {
                            backgroundStyle: val as SiteModuleBackgroundStyle,
                          })
                        }
                        height={36}
                        options={MODULE_BG_OPTIONS.map((opt) => ({
                          value: opt.value,
                          label: s[opt.labelKey] as string,
                        }))}
                      />

                      <LabelSelect
                        label={s.studioDensityLabel}
                        value={mod.density || 'comfortable'}
                        onChange={(val) =>
                          patchModule(mod.id, {
                            density: val as SiteModuleDensity,
                          })
                        }
                        height={36}
                        options={[
                          {
                            value: 'comfortable',
                            label: s.studioDensityComfortable,
                          },
                          { value: 'compact', label: s.studioDensityCompact },
                        ]}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <LabelInput
                        label="Heading (FR)"
                        value={mod.headingFr || ''}
                        onChange={(val) =>
                          patchModule(mod.id, { headingFr: val })
                        }
                        height={36}
                      />
                      <LabelInput
                        label="العنوان (AR)"
                        value={mod.headingAr || ''}
                        onChange={(val) =>
                          patchModule(mod.id, { headingAr: val })
                        }
                        height={36}
                      />
                      <LabelInput
                        label="Heading (EN)"
                        value={mod.headingEn || ''}
                        onChange={(val) =>
                          patchModule(mod.id, { headingEn: val })
                        }
                        height={36}
                      />
                    </div>
                  </div>
                </SettingsAccordionRow>
              );
            })}
          </div>

          {addableSectionChoices.length > 0 && (
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-2">
              <div className="t-cap font-semibold text-[var(--muted)]">
                {uiLang === 'ar'
                  ? 'إضافة أقسام أخرى إلى موقعك'
                  : uiLang === 'en'
                    ? 'Add another section to your website'
                    : 'Ajouter une section supplémentaire'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {addableSectionChoices.map((choice) => {
                  const lbl =
                    uiLang === 'ar'
                      ? choice.headingAr
                      : uiLang === 'en'
                        ? choice.headingEn
                        : choice.headingFr;
                  return (
                    <Button
                      key={choice.kind}
                      type="button"
                      tone="soft"
                      size="sm"
                      leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => addSectionByKind(choice.kind)}
                    >
                      {lbl}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {showContent && (
        <div className="space-y-3">
          {/* Locations Accordion */}
          <SettingsAccordionRow
            id="locations"
            icon={<MapPin size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={s.studioLocationSearch}
            summary={`${locations.length} ${s.branchSwitcher}`}
            isExpanded={contentExpandGroup.isExpanded('locations')}
            onToggle={contentExpandGroup.toggle}
          >
            <StudioLocationPicker
              locations={locations}
              onChange={handleLocationsChange}
              lang={uiLang}
              category={category}
            />
          </SettingsAccordionRow>

          {/* Team Members Accordion */}
          <SettingsAccordionRow
            id="team"
            icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={s.studioStaffAvatarsTitle}
            summary={`${mergedTeamMembers.filter((m) => m.isVisible !== false).length} / ${mergedTeamMembers.length}`}
            isExpanded={contentExpandGroup.isExpanded('team')}
            onToggle={contentExpandGroup.toggle}
          >
            <div className="space-y-3">
              {mergedTeamMembers.length > 0 && (
                <div className="space-y-2">
                  {mergedTeamMembers.map((member, mIdx) => (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[10px] border border-[var(--atr-divider)] bg-[var(--panel)] text-[var(--ink)] text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Toggle
                          size="sm"
                          checked={member.isVisible !== false}
                          onCheckedChange={(checked) =>
                            updateTeamMembers(
                              mergedTeamMembers.map((m) =>
                                m.id === member.id
                                  ? { ...m, isVisible: checked }
                                  : m
                              )
                            )
                          }
                          aria-label={member.name}
                        />
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="w-8 h-8 rounded-full object-cover shrink-0 border border-[var(--atr-divider)]"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-bold text-[11px] shrink-0">
                            {member.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {member.name}
                          </div>
                          <div className="text-[11px] text-[var(--muted)] truncate">
                            {member.roleFr}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          tone="soft"
                          size="sm"
                          shape="squircle"
                          iconOnly
                          disabled={mIdx === 0}
                          aria-label={s.studioMoveUp}
                          onClick={() => moveTeamMember(member.id, -1)}
                        >
                          <ArrowUp size={16} strokeWidth={2} aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          tone="soft"
                          size="sm"
                          shape="squircle"
                          iconOnly
                          disabled={mIdx >= mergedTeamMembers.length - 1}
                          aria-label={s.studioMoveDown}
                          onClick={() => moveTeamMember(member.id, 1)}
                        >
                          <ArrowDown size={16} strokeWidth={2} aria-hidden="true" />
                        </Button>
                        <label className="px-2.5 py-1.5 rounded-[8px] border border-[var(--atr-divider)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer font-medium inline-flex items-center gap-1 transition-colors">
                          <Upload size={20} strokeWidth={1.8} aria-hidden="true" />
                          <span>{s.studioUploadAvatar}</span>
                          <input
                            type="file"
                            accept="image/*,.heic,.heif,.avif"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file)
                                void handleStaffAvatarUpload(member.id, file);
                            }}
                          />
                        </label>
                        {member.avatarUrl && (
                          <Button
                            type="button"
                            tone="soft"
                            size="sm"
                            onClick={() => {
                              const oldAvatarPath = member.avatarPath;
                              updateTeamMembers(
                                mergedTeamMembers.map((m) =>
                                  m.id === member.id
                                    ? {
                                        ...m,
                                        avatarUrl: undefined,
                                        avatarPath: undefined,
                                      }
                                    : m
                                )
                              );
                              if (oldAvatarPath) {
                                void storageService.deleteScopedFiles(
                                  'site-assets',
                                  [oldAvatarPath]
                                );
                              }
                            }}
                            className="text-rose-600 dark:text-rose-400"
                          >
                            {s.studioRemoveAvatar}
                          </Button>
                        )}
                        {!member.staffId && (
                          <Button
                            type="button"
                            tone="soft"
                            size="sm"
                            shape="squircle"
                            iconOnly
                            aria-label={s.studioRemoveAvatar}
                            onClick={() => {
                              if (member.avatarPath) {
                                void storageService.deleteScopedFiles(
                                  'site-assets',
                                  [member.avatarPath]
                                );
                              }
                              updateTeamMembers(
                                mergedTeamMembers.filter(
                                  (m) => m.id !== member.id
                                )
                              );
                            }}
                            className="text-rose-600 dark:text-rose-400"
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3 rounded-xl border border-[var(--atr-divider)] bg-[var(--chip)] flex flex-wrap items-end gap-2 text-xs">
                <div className="flex-1 min-w-[130px]">
                  <LabelInput
                    label={s.fullNameLabel}
                    value={newTeamName}
                    onChange={setNewTeamName}
                    height={36}
                  />
                </div>
                <div className="flex-1 min-w-[130px]">
                  <LabelInput
                    label="Role / Specialty"
                    value={newTeamRole}
                    onChange={setNewTeamRole}
                    height={36}
                  />
                </div>
                <Button
                  type="button"
                  tone="accent"
                  size="sm"
                  leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => {
                    if (!newTeamName.trim()) return;
                    const entry: SiteTeamMemberRecord = {
                      id: `custom-tm-${Date.now()}`,
                      name: newTeamName.trim(),
                      roleFr: newTeamRole.trim() || 'Team',
                      roleAr: newTeamRole.trim() || 'فريق',
                      roleEn: newTeamRole.trim() || 'Team',
                      isVisible: true,
                    };
                    updateTeamMembers([...mergedTeamMembers, entry]);
                    setNewTeamName('');
                    setNewTeamRole('');
                  }}
                >
                  {s.studioAddMember}
                </Button>
              </div>
            </div>
          </SettingsAccordionRow>

          {/* Custom Section Collections CRUD */}
          <CustomSectionsCrudPanel
            customSections={
              (site.draftContent.customSectionsData || {}) as Record<
                string,
                unknown
              >
            }
            category={category}
            lang={uiLang}
            hours={site.settings.hours}
            activeTabOverride={crudTabOverride}
            onUpdateHours={(nextHours) =>
              onPatchDraft({
                settings: {
                  hours: nextHours,
                },
              })
            }
            onUpdateCustomSections={(nextCustom) =>
              onPatchDraft({
                draftContent: {
                  customSectionsData: nextCustom,
                },
              })
            }
          />
        </div>
      )}
    </div>
  );
};
