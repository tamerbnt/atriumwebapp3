import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Info,
  Lock,
  Mail,
  RotateCcw,
  Shield,
  UserCog,
  XCircle,
} from 'lucide-react';
import type { BusinessCategory, ScreenAccessMode } from '../../../types/index';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import {
  getAdvancedRolesForCategorySize,
  getRoleDefinition,
  getStandardRolesForCategorySize,
  normalizeCategoryRoleKey,
  resolveBusinessSize,
} from '../../../utils/roleCatalog';
import {
  getRoleScreenAccessRows,
  getScreenAccessMode,
  getScreenModeLabel,
  isOtherRoleConfigured,
  isRoleFeatureAllowed,
  type RolePermissionState,
  type RoleScreenAccessRow,
} from '../../../utils/routePermissions';
import { getScreenGroupLabel, type CategoryScreenGroup } from '../../../utils/categoryScreens';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { LabelSelect, type SelectOption } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { AtriumButton } from '../../ui/AtriumButton';
import { CategoryScreenIcon } from '../../common/CategoryScreenIcon';

interface SettingsRolesAccessTabProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const GROUP_ORDER: CategoryScreenGroup[] = ['principal', 'operations', 'gestion', 'systeme'];

export const SettingsRolesAccessTab: React.FC<SettingsRolesAccessTabProps> = ({
  isViewOnly = false,
  focusSection = null,
  onClearFocus,
}) => {
  const {
    accountId,
    currentBusiness,
    currentBusinessConfig,
    currentUser,
    language,
    activePmRole,
    activeGarageRole,
    activeRealEstateRole,
    activeManufacturingRole,
    activeLegalRole,
    activeLogisticsRole,
    activeContractorRole,
    activeAgriRole,
    activeMembershipRole,
    activeAppointmentRole,
    activePosRole,
    activeEducationRole,
    activeTradingRole,
    activeMedicalRole,
    activeRentalRole,
    activeFreelanceRole,
  } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || null,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      language: s.language,
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
    }),
    shallowEqualObjects
  );

  const {
    setRoleScreenAccess,
    setRoleFeatureAccess,
    resetRoleScreenAccess,
    resetAllRoleScreenAccess,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const langKey = (isAr ? 'ar' : isEn ? 'en' : 'fr') as 'en' | 'fr' | 'ar';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const canonicalCategory = normalizeBusinessCategory(
    currentBusiness?.category
  ) as BusinessCategory;
  const businessSize = resolveBusinessSize(currentBusinessConfig, canonicalCategory);

  const permState: RolePermissionState = useMemo(
    () => ({
      accountId,
      businessId: currentBusiness?.id,
      currentUser,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      businessConfig: currentBusinessConfig,
    }),
    [
      accountId,
      currentBusiness?.id,
      currentUser,
      activePmRole,
      activeGarageRole,
      activeRealEstateRole,
      activeManufacturingRole,
      activeLegalRole,
      activeLogisticsRole,
      activeContractorRole,
      activeAgriRole,
      activeMembershipRole,
      activeAppointmentRole,
      activePosRole,
      activeEducationRole,
      activeTradingRole,
      activeMedicalRole,
      activeRentalRole,
      activeFreelanceRole,
      currentBusinessConfig,
    ]
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canEdit =
    !isViewOnly &&
    !isReadOnlyAuditor &&
    getScreenAccessMode(canonicalCategory, permState, 'settings') === 'full';

  const standardDefs = useMemo(
    () => getStandardRolesForCategorySize(canonicalCategory, businessSize),
    [canonicalCategory, businessSize]
  );
  const advancedDefs = useMemo(
    () => getAdvancedRolesForCategorySize(canonicalCategory, businessSize),
    [canonicalCategory, businessSize]
  );

  const defaultSelectedRole = useMemo(() => {
    const firstNonExec = standardDefs.find((r) => !r.isExecutive);
    return firstNonExec?.key || standardDefs[0]?.key || 'other';
  }, [standardDefs]);

  const [selectedRoleKey, setSelectedRoleKey] = useState<string>(() =>
    focusSection === 'other_role' ? 'other' : defaultSelectedRole
  );

  useEffect(() => {
    if (focusSection === 'other_role') {
      setSelectedRoleKey('other');
      onClearFocus?.();
    }
  }, [focusSection, onClearFocus]);

  const allRoleDefs = useMemo(
    () => [...standardDefs, ...advancedDefs],
    [standardDefs, advancedDefs]
  );

  useEffect(() => {
    if (!allRoleDefs.some((r) => r.key === selectedRoleKey)) {
      setSelectedRoleKey(defaultSelectedRole);
    }
  }, [allRoleDefs, selectedRoleKey, defaultSelectedRole]);

  const toSelectOption = (def: (typeof standardDefs)[number]): SelectOption => ({
    value: def.key,
    label: def.label[langKey] || def.label.en,
    sublabel: def.description[langKey] || def.description.en,
  });

  const standardOptions: SelectOption[] = useMemo(
    () => standardDefs.map(toSelectOption),
    [standardDefs, langKey]
  );
  const advancedOptions: SelectOption[] = useMemo(
    () => advancedDefs.map(toSelectOption),
    [advancedDefs, langKey]
  );

  const isSelectedInAdvanced = useMemo(
    () => advancedDefs.some((r) => r.key === selectedRoleKey),
    [advancedDefs, selectedRoleKey]
  );

  const selectedRoleDef = useMemo(
    () => getRoleDefinition(canonicalCategory, selectedRoleKey),
    [canonicalCategory, selectedRoleKey]
  );
  const canonicalSelectedRoleKey = normalizeCategoryRoleKey(
    canonicalCategory,
    selectedRoleKey
  );
  const otherConfigured = isOtherRoleConfigured(currentBusinessConfig);

  const rows = useMemo(
    () =>
      getRoleScreenAccessRows(
        canonicalCategory,
        canonicalSelectedRoleKey,
        currentBusinessConfig,
        accountId
      ),
    [canonicalCategory, canonicalSelectedRoleKey, currentBusinessConfig, accountId]
  );

  const groupedRows = useMemo(() => {
    const map = new Map<CategoryScreenGroup, RoleScreenAccessRow[]>();
    for (const grp of GROUP_ORDER) {
      map.set(grp, []);
    }
    for (const row of rows) {
      const bucket = map.get(row.screen.group) || [];
      bucket.push(row);
      map.set(row.screen.group, bucket);
    }
    return GROUP_ORDER.map((group) => ({
      group,
      label: getScreenGroupLabel(group, langKey),
      items: map.get(group) || [],
    })).filter((g) => g.items.length > 0);
  }, [rows, langKey]);

  const hasRoleOverrides = useMemo(() => {
    if (canonicalSelectedRoleKey === 'other' && otherConfigured) return true;
    return rows.some((r) => r.isOverridden);
  }, [rows, canonicalSelectedRoleKey, otherConfigured]);

  const hasAnyWorkspaceOverrides = useMemo(() => {
    const map = currentBusinessConfig.categorySettings?.__screenAccessByRole || {};
    return Boolean(otherConfigured) || Object.keys(map).some((k) => Object.keys(map[k] || {}).length > 0);
  }, [currentBusinessConfig.categorySettings, otherConfigured]);

  const fullCount = rows.filter((r) => r.mode === 'full').length;
  const viewOnlyCount = rows.filter((r) => r.mode === 'view_only').length;
  const noneCount = rows.filter((r) => r.mode === 'none').length;

  const handleModeChange = (row: RoleScreenAccessRow, nextMode: ScreenAccessMode) => {
    if (!canEdit || row.lockedFull || row.mode === nextMode) return;
    const prevMode = row.mode;
    const screenName = row.screen.label[langKey] || row.screen.label.en;
    const res = setRoleScreenAccess({
      roleKey: canonicalSelectedRoleKey,
      screenId: row.screen.id,
      mode: nextMode,
    });
    if (!res.ok) {
      showToast({
        type: 'warning',
        title: L('Action restricted', 'Action restreinte', 'إجراء مقيّد'),
        message: L(
          'Executive roles always keep Can Access on all screens.',
          'Les rôles dirigeants conservent toujours un accès complet.',
          'تحتفظ أدوار الإدارة دائماً بالوصول الكامل لجميع الشاشات.'
        ),
      });
      return;
    }

    showToast({
      type: 'success',
      title: `${screenName}`,
      message: `${selectedRoleDef?.label[langKey] || canonicalSelectedRoleKey} → ${getScreenModeLabel(nextMode, language)}`,
      hasUndo: true,
      undoLabel: L('Undo', 'Annuler', 'تراجع'),
      onUndo: () => {
        setRoleScreenAccess({
          roleKey: canonicalSelectedRoleKey,
          screenId: row.screen.id,
          mode: prevMode,
        });
      },
    });
  };

  const handleResetRole = () => {
    if (!canEdit) return;
    const res = resetRoleScreenAccess(canonicalSelectedRoleKey);
    if (res.ok) {
      showToast({
        type: 'info',
        title: L('Role defaults restored', 'Rôle réinitialisé', 'تمت استعادة افتراضيات الدور'),
        message: selectedRoleDef?.label[langKey] || canonicalSelectedRoleKey,
      });
    }
  };

  const handleResetAll = () => {
    if (!canEdit) return;
    const res = resetAllRoleScreenAccess();
    if (res.ok) {
      showToast({
        type: 'info',
        title: L('All roles reset', 'Tous les rôles réinitialisés', 'تمت إعادة ضبط جميع الأدوار'),
        message: L(
          'Default screen permissions restored across this workspace.',
          'Les accès par défaut de tous les écrans ont été restaurés.',
          'تمت استعادة الصلاحيات الافتراضية لجميع الشاشات.'
        ),
      });
    }
  };

  const modeOptions = useMemo(
    () => [
      {
        value: 'full',
        label: L('Can Access', 'Accès complet', 'وصول كامل'),
        icon: <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />,
      },
      {
        value: 'view_only',
        label: L('View Only', 'Lecture seule', 'للعرض فقط'),
        icon: <Eye size={14} strokeWidth={2} aria-hidden="true" />,
      },
      {
        value: 'none',
        label: L('Cannot Access', 'Aucun accès', 'بدون وصول'),
        icon: <XCircle size={14} strokeWidth={2} aria-hidden="true" />,
      },
    ],
    [isAr, isEn]
  );

  return (
    <div
      data-testid="settings-roles-access-tab"
      data-guide-target="settings-roles-access"
      className="flex flex-col gap-[var(--card-gap,12px)]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Header & Role / Business Size Controls */}
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s4,16px)]"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-[var(--s3,12px)]">
            <div className="flex items-center gap-[var(--s3,12px)]">
              <div
                data-sq="tile"
                style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
                className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
              >
                <UserCog size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <h2 className="t-pod text-[var(--ink)]">
                  {L('Roles & Screen Access', 'Rôles & Accès Écrans', 'الأدوار وصلاحيات الشاشات')}
                </h2>
                <p className="t-cap text-[var(--muted)]">
                  {L(
                    'Choose which screens each role can access, view only, or cannot open.',
                    'Définissez simplement les écrans accessibles, en lecture seule ou bloqués pour chaque rôle.',
                    'حدّد ببساطة الشاشات المتاحة لكل دور: وصول كامل، للعرض فقط، أو بدون وصول.'
                  )}
                </p>
              </div>
            </div>

            {canEdit && (hasRoleOverrides || hasAnyWorkspaceOverrides) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasRoleOverrides && (
                  <AtriumButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid="roles-access-reset-role"
                    icon={<RotateCcw size={15} strokeWidth={2} aria-hidden="true" />}
                    onClick={handleResetRole}
                  >
                    {L('Reset role', 'Réinitialiser ce rôle', 'إعادة ضبط الدور')}
                  </AtriumButton>
                )}
                {hasAnyWorkspaceOverrides && (
                  <AtriumButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid="roles-access-reset-all"
                    icon={<RotateCcw size={15} strokeWidth={2} aria-hidden="true" />}
                    onClick={handleResetAll}
                  >
                    {L('Reset all', 'Tout réinitialiser', 'إعادة ضبط الكل')}
                  </AtriumButton>
                )}
              </div>
            )}
          </div>

          {/* Role Select (same standard/advanced structure as Create Staff; business size lives on Entreprise tab) */}
          <div className="max-w-md">
            <LabelSelect
              testId="roles-access-role-select"
              field={L('Role', 'Rôle', 'الدور')}
              value={selectedRoleKey}
              options={standardOptions}
              advancedOptions={advancedOptions}
              defaultAdvancedExpanded={isSelectedInAdvanced}
              searchable
              onChange={(val) => setSelectedRoleKey(val)}
              prefix={
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--text-3)]">
                  <Shield size={18} strokeWidth={1.8} aria-hidden="true" />
                </span>
              }
            />
          </div>

          {/* Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--line)]">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="t-small font-semibold text-[var(--ink)]">
                {selectedRoleDef?.label[langKey] || selectedRoleKey}
              </span>
              {selectedRoleDef?.description?.[langKey] && (
                <span className="t-cap text-[var(--muted)]">
                  {selectedRoleDef.description[langKey]}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 t-cap tabular-nums">
              <span className="px-2.5 py-1 rounded-md bg-[var(--ok-bg)] text-[var(--ok-fg)] font-semibold">
                {fullCount} {L('Can Access', 'Accès complet', 'وصول كامل')}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[var(--warn-bg)] text-[var(--warn-fg)] font-semibold">
                {viewOnlyCount} {L('View Only', 'Lecture seule', 'للعرض فقط')}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[var(--chip)] text-[var(--muted)] font-semibold">
                {noneCount} {L('Cannot Access', 'Aucun accès', 'بدون وصول')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Notice Banners */}
      {canonicalSelectedRoleKey === 'other' && !otherConfigured && (
        <div
          data-testid="other-role-unconfigured-banner"
          data-sq="card"
          className="p-[var(--s4,16px)] bg-[var(--panel)] border border-[var(--line)] flex items-start gap-3"
        >
          <div
            data-sq="tile"
            className="w-9 h-9 bg-[var(--warn-bg)] text-[var(--warn-fg)] flex items-center justify-center shrink-0"
          >
            <Info size={18} strokeWidth={1.9} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="t-small font-semibold text-[var(--ink)]">
              {L(
                '“Other” currently has full access to every screen (including Settings)',
                'Le rôle « Autre » accède actuellement à tous les écrans (Paramètres inclus)',
                'يملك دور «أخرى» حالياً وصولاً كاملاً لجميع الشاشات (بما في ذلك الإعدادات)'
              )}
            </span>
            <span className="t-cap text-[var(--muted)]">
              {L(
                'Change any screen below to customize what staff assigned to “Other” can open or edit.',
                'Modifiez n’importe quel écran ci-dessous pour restreindre ce rôle personnalisé.',
                'عدّل أي شاشة أدناه لتخصيص ما يمكن للموظفين المعيّنين بدور «أخرى» فتحه أو تعديله.'
              )}
            </span>
          </div>
        </div>
      )}

      {selectedRoleDef?.isExecutive && (
        <div
          data-testid="executive-role-protected-banner"
          data-sq="card"
          className="p-[var(--s4,16px)] bg-[var(--panel)] border border-[var(--line)] flex items-start gap-3"
        >
          <div
            data-sq="tile"
            className="w-9 h-9 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
          >
            <Lock size={18} strokeWidth={1.9} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="t-small font-semibold text-[var(--ink)]">
              {L(
                'Executive role is always protected',
                'Le rôle dirigeant est toujours protégé',
                'دور الإدارة محمي دائماً'
              )}
            </span>
            <span className="t-cap text-[var(--muted)]">
              {L(
                'Owners and directors keep full access to all screens and settings to prevent lockouts.',
                'La direction conserve un accès complet à tous les écrans afin d’éviter tout verrouillage.',
                'يحتفظ المالك والإدارة بالوصول الكامل لجميع الشاشات لمنع فقدان الصلاحيات.'
              )}
            </span>
          </div>
        </div>
      )}

      {/* Grouped Screens List */}
      {groupedRows.map((section) => (
        <div key={section.group} className="sq-elev-card">
          <div
            data-sq="panel"
            className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s3,12px)]"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <h3 className="t-small font-semibold uppercase tracking-wide text-[var(--muted)]">
                {section.label}
              </h3>
              <span className="t-cap tabular-nums text-[var(--muted)]">
                {section.items.length}
              </span>
            </div>

            <div className="flex flex-col divide-y divide-[var(--line)] bg-[var(--card)] rounded-[var(--r-card,16px)] border border-[var(--line)] overflow-hidden">
              {section.items.map((row) => {
                const screenTitle = row.screen.label[langKey] || row.screen.label.en;
                const screenDesc = row.screen.description[langKey] || row.screen.description.en;
                const disabled = !canEdit || row.lockedFull;

                return (
                  <div
                    key={row.screen.id}
                    data-testid={`role-screen-row-${row.screen.id}`}
                    className="p-[var(--s3,12px)] sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--hover)]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        data-sq="tile"
                        data-sq-border="none"
                        className="w-9 h-9 bg-[var(--tile)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
                      >
                        <CategoryScreenIcon
                          iconKey={row.screen.iconKey}
                          screenId={row.screen.id}
                          category={canonicalCategory}
                          size={18}
                          strokeWidth={1.8}
                        />
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="t-small font-semibold text-[var(--ink)] truncate">
                            {screenTitle}
                          </span>
                          {row.lockedFull && (
                            <Lock
                              size={13}
                              strokeWidth={2}
                              aria-hidden="true"
                              className="text-[var(--brand-text)] shrink-0"
                            />
                          )}
                          {row.isOverridden && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap font-semibold shrink-0">
                              {L('Custom', 'Modifié', 'معدّل')}
                            </span>
                          )}
                        </div>
                        <span className="t-cap text-[var(--muted)] truncate">
                          {screenDesc}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <LiveSegmentedControl
                        size="sm"
                        value={row.mode}
                        aria-label={`${screenTitle} — ${selectedRoleDef?.label[langKey] || canonicalSelectedRoleKey}`}
                        onValueChange={(val) => {
                          if (!disabled) {
                            handleModeChange(row, val as ScreenAccessMode);
                          }
                        }}
                        options={modeOptions.map((opt) => ({
                          ...opt,
                          disabled,
                        }))}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
      {/* Communications Feature Permission (`email_send`) */}
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-col gap-[var(--s3,12px)]"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="t-small font-semibold uppercase tracking-wide text-[var(--muted)]">
              {L('Communications & Email Permission', 'Communications & E-mails', 'صلاحيات المراسلة والبريد الإلكتروني')}
            </h3>
          </div>
          <div
            data-testid="role-feature-row-email_send"
            className="p-[var(--s3,12px)] sm:px-4 bg-[var(--card)] rounded-[var(--r-card,16px)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 bg-[var(--tile)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
              >
                <Mail size={18} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {L('Send client emails (email_send)', 'Envoyer des e-mails clients (email_send)', 'إرسال رسائل البريد للعملاء (email_send)')}
                </span>
                <span className="t-cap text-[var(--muted)]">
                  {L(
                    'Allow this role to send transactional emails and client cards through the owner Brevo connection. Setup remains owner-only.',
                    'Autorise ce rôle à envoyer des e-mails et cartes via la connexion Brevo du propriétaire. La configuration reste réservée au propriétaire.',
                    'يسمح لهذا الدور بإرسال رسائل البريد والبطاقات عبر اتصال Brevo للمالك. يظل الإعداد للمالك فقط.'
                  )}
                </span>
              </div>
            </div>
            <div className="shrink-0">
              {(() => {
                const emailAllowed = isRoleFeatureAllowed({
                  category: canonicalCategory,
                  roleKey: canonicalSelectedRoleKey,
                  businessConfig: currentBusinessConfig,
                  featureKey: 'email_send',
                });
                const locked = !canEdit || Boolean(selectedRoleDef?.isExecutive);
                return (
                  <LiveSegmentedControl
                    size="sm"
                    value={emailAllowed ? 'allowed' : 'blocked'}
                    aria-label={L('Send client emails', 'Envoyer des e-mails clients', 'إرسال رسائل البريد للعملاء')}
                    onValueChange={(val) => {
                      if (locked) return;
                      const nextAllowed = val === 'allowed';
                      const res = setRoleFeatureAccess({
                        roleKey: canonicalSelectedRoleKey,
                        featureKey: 'email_send',
                        allowed: nextAllowed,
                      });
                      if (res.ok) {
                        showToast({
                          type: 'success',
                          title: L('Email permission updated', 'Permission e-mail mise à jour', 'تم تحديث صلاحية البريد'),
                          message: `${selectedRoleDef?.label[langKey] || canonicalSelectedRoleKey} → ${
                            nextAllowed
                              ? L('Allowed', 'Autorisé', 'مسموح')
                              : L('Blocked', 'Bloqué', 'ممنوع')
                          }`,
                        });
                      }
                    }}
                    options={[
                      {
                        value: 'allowed',
                        label: L('Allowed', 'Autorisé', 'مسموح'),
                        icon: <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />,
                        disabled: locked,
                      },
                      {
                        value: 'blocked',
                        label: L('Blocked', 'Bloqué', 'ممنوع'),
                        icon: <XCircle size={14} strokeWidth={2} aria-hidden="true" />,
                        disabled: locked,
                      },
                    ]}
                  />
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
