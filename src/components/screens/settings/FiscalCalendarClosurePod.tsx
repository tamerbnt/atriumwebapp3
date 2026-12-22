import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Lock, Save, ShieldAlert } from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { FiscalCalendarConfig, FiscalClosureMode, FiscalYearNaming } from '../../../types/index';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import {
  useEffectiveRoleKey,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../hooks/useIsReadOnlyAuditor';
import {
  computeFiscalYearForDate,
  createDefaultFiscalCalendar,
} from '../../../utils/organizationGovernanceEngine';
import { resolveOrganizationContextForCategory } from '../../../utils/settingsPolicyResolver';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Modal } from '../../ui/Modal';

const MONTH_OPTIONS = [
  { value: '1', en: 'January', fr: 'Janvier', ar: 'جانفي' },
  { value: '2', en: 'February', fr: 'Février', ar: 'فيفري' },
  { value: '3', en: 'March', fr: 'Mars', ar: 'مارس' },
  { value: '4', en: 'April', fr: 'Avril', ar: 'أفريل' },
  { value: '5', en: 'May', fr: 'Mai', ar: 'ماي' },
  { value: '6', en: 'June', fr: 'Juin', ar: 'جوان' },
  { value: '7', en: 'July', fr: 'Juillet', ar: 'جويلية' },
  { value: '8', en: 'August', fr: 'Août', ar: 'أوت' },
  { value: '9', en: 'September', fr: 'Septembre', ar: 'سبتمبر' },
  { value: '10', en: 'October', fr: 'Octobre', ar: 'أكتوبر' },
  { value: '11', en: 'November', fr: 'Novembre', ar: 'نوفمبر' },
  { value: '12', en: 'December', fr: 'Décembre', ar: 'ديسمبر' },
];

export const FiscalCalendarClosurePod: React.FC<{
  highlighted?: boolean;
  isViewOnly?: boolean;
}> = ({ highlighted = false, isViewOnly = false }) => {
  const { currentBusiness, currentBusinessConfig, language } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );
  const { updateBusinessConfig, executeDefinitiveFiscalClosure } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const effectiveRoleKey = useEffectiveRoleKey();
  const settingsMode = useScreenAccessMode('settings');

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';

  const capabilities = useMemo(
    () => resolveCategoryCapabilities(currentBusiness.category, effectiveRoleKey, currentBusinessConfig),
    [currentBusiness.category, effectiveRoleKey, currentBusinessConfig]
  );
  const orgContext = useMemo(
    () =>
      resolveOrganizationContextForCategory({
        category: currentBusiness.category,
        config: currentBusinessConfig,
        capabilities,
      }),
    [currentBusiness.category, currentBusinessConfig, capabilities]
  );

  const initialCal: FiscalCalendarConfig =
    currentBusinessConfig.fiscalCalendar || createDefaultFiscalCalendar();

  const [fiscalStartMonth, setFiscalStartMonth] = useState<number>(initialCal.fiscalStartMonth || 1);
  const [fiscalStartDay, setFiscalStartDay] = useState<number>(initialCal.fiscalStartDay || 1);
  const [fiscalYearNaming, setFiscalYearNaming] = useState<FiscalYearNaming>(
    initialCal.fiscalYearNaming || 'opening_year'
  );
  const [softClosedUntil, setSoftClosedUntil] = useState<string>(initialCal.softClosedUntil || '');
  const [closureMode, setClosureMode] = useState<FiscalClosureMode>(
    initialCal.closureMode || 'warn'
  );
  const [maxFutureDaysText, setMaxFutureDaysText] = useState<string>(
    initialCal.maxFutureDays != null ? String(initialCal.maxFutureDays) : '365'
  );

  const [isHardModalOpen, setIsHardModalOpen] = useState(false);
  const [hardCloseDate, setHardCloseDate] = useState<string>(
    initialCal.hardClosedUntil || `${new Date().getFullYear() - 1}-12-31`
  );
  const [hardConfirmText, setHardConfirmText] = useState('');

  useEffect(() => {
    const cal = currentBusinessConfig.fiscalCalendar || createDefaultFiscalCalendar();
    setFiscalStartMonth(cal.fiscalStartMonth || 1);
    setFiscalStartDay(cal.fiscalStartDay || 1);
    setFiscalYearNaming(cal.fiscalYearNaming || 'opening_year');
    setSoftClosedUntil(cal.softClosedUntil || '');
    setClosureMode(cal.closureMode || 'warn');
    setMaxFutureDaysText(cal.maxFutureDays != null ? String(cal.maxFutureDays) : '365');
    setHardCloseDate(cal.hardClosedUntil || `${new Date().getFullYear() - 1}-12-31`);
    setHardConfirmText('');
    setIsHardModalOpen(false);
  }, [currentBusiness.id, currentBusiness.category, currentBusinessConfig.updatedAt]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const activeFiscalYear = useMemo(
    () =>
      computeFiscalYearForDate(todayIso, {
        fiscalStartMonth,
        fiscalStartDay,
        fiscalYearNaming,
      }),
    [todayIso, fiscalStartMonth, fiscalStartDay, fiscalYearNaming]
  );

  const handleSaveCalendar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const parsedFuture =
      maxFutureDaysText.trim() === ''
        ? null
        : Math.max(0, Math.min(3650, Math.round(Number(maxFutureDaysText) || 0)));

    updateBusinessConfig({
      fiscalCalendar: {
        fiscalStartMonth,
        fiscalStartDay,
        fiscalYearNaming,
        softClosedUntil: orgContext.showFiscalClosureLocks ? softClosedUntil.trim() || undefined : undefined,
        closureMode: orgContext.showFiscalClosureLocks ? closureMode : 'warn',
        hardClosedUntil: initialCal.hardClosedUntil,
        maxFutureDays: orgContext.showFiscalClosureLocks ? parsedFuture : null,
      },
    });
    showToast({
      type: 'success',
      title: L('Fiscal Calendar Saved', 'Exercice comptable enregistré', 'تم حفظ السنة المالية'),
      message: L(
        `Active fiscal year: ${activeFiscalYear}.`,
        `Exercice actif désigné : ${activeFiscalYear}.`,
        `السنة المالية النشطة: ${activeFiscalYear}.`
      ),
    });
  };

  const handleConfirmDefinitiveClosure = () => {
    if (!canEdit) return;
    const res = executeDefinitiveFiscalClosure(hardCloseDate);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: L('Closure Failed', 'Clôture impossible', 'تعذر الغلق النهائي'),
        message:
          res.reasonCode === 'HARD_CLOSURE_IRREVERSIBLE'
            ? L(
                'Cannot set an earlier date than an existing definitive closure.',
                'Impossible de définir une date antérieure à la clôture définitive existante.',
                'لا يمكن تحديد تاريخ أقدم من تاريخ الغلق النهائي السابق.'
              )
            : res.reasonCode || 'ERROR',
      });
      return;
    }
    setSoftClosedUntil((prev) => (!prev || hardCloseDate > prev ? hardCloseDate : prev));
    setIsHardModalOpen(false);
    setHardConfirmText('');
  };

  return (
    <form onSubmit={handleSaveCalendar} className="sq-elev-card">
      <div
        data-sq="panel"
        className={`bg-[var(--panel)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)] transition-all ${
          highlighted ? 'ring-2 ring-[var(--pri)]' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] pt-[var(--s1,4px)] px-[var(--s3,12px)] pb-[var(--s2,8px)]">
          <div className="flex items-center gap-[var(--card-head-gap,12px)]">
            <div
              data-sq="tile"
              data-sq-border="none"
              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
            >
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="t-pod text-[var(--ink)]">
                {orgContext.showFiscalClosureLocks
                  ? L('Fiscal Year & Closure', 'Exercice comptable', 'السنة المالية والإغلاق')
                  : L('Fiscal Year (IFU / Solo)', 'Exercice fiscal (IFU / Solo)', 'السنة المالية (IFU)')}
              </h3>
              <span className="t-cap text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] font-semibold tabular-nums">
                · {L('Active FY', 'Exercice actif', 'السنة النشطة')} {activeFiscalYear}
              </span>
            </div>
          </div>
          {canEdit && (
            <AtriumButton type="submit" size="sm" icon={<Save size={16} strokeWidth={2} aria-hidden="true" />}>
              {L('Save Changes', 'Enregistrer les modifications', 'حفظ التعديلات')}
            </AtriumButton>
          )}
        </div>

        <div
          data-sq="card"
          className="p-[var(--card-pad,20px)] bg-[var(--card)] flex flex-col gap-[var(--s4,16px)]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s4,16px)]">
            <LabelSelect
              label={L('Fiscal year starts in', "L'exercice commence en", 'تبدأ السنة المالية في شهر')}
              value={String(fiscalStartMonth)}
              disabled={!canEdit}
              onChange={(val) => setFiscalStartMonth(Number(val) || 1)}
              options={MONTH_OPTIONS.map((m) => ({
                value: m.value,
                label: isAr ? m.ar : isFr ? m.fr : m.en,
              }))}
            />
            <LabelSelect
              label={L('...on day', '...le jour', '...اليوم')}
              value={String(fiscalStartDay)}
              disabled={!canEdit}
              onChange={(val) => setFiscalStartDay(Number(val) || 1)}
              options={Array.from({ length: 28 }, (_, i) => String(i + 1)).map((d) => ({
                value: d,
                label: d,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s4,16px)]">
            <div className="flex flex-col gap-1.5">
              <LabelSelect
                label={L('Fiscal year designated by', 'Exercice désigné par', 'تسمية السنة المالية حسب')}
                value={fiscalYearNaming}
                disabled={!canEdit}
                onChange={(val) => setFiscalYearNaming(val as FiscalYearNaming)}
                options={[
                  {
                    value: 'opening_year',
                    label: L('Opening year', "L'année d'ouverture", 'سنة الافتتاح'),
                  },
                  {
                    value: 'closing_year',
                    label: L('Closing year', "L'année de clôture", 'سنة الإغلاق'),
                  },
                ]}
              />
            </div>

            {orgContext.showFiscalClosureLocks ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <LabelInput
                      type="date"
                      label={L('Period closed until', "Période clôturée jusqu'au", 'الفترة مغلقة حتى تاريخ')}
                      value={softClosedUntil}
                      disabled={!canEdit}
                      onChange={(val) => setSoftClosedUntil(val)}
                    />
                  </div>
                  {canEdit && softClosedUntil && (
                    <AtriumButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSoftClosedUntil('')}
                    >
                      {L('Reopen', 'Ouvrir', 'إعادة فتح')}
                    </AtriumButton>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] flex items-center gap-3">
                <Calendar size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-[var(--brand-text)]" />
                <p className="t-cap text-[var(--muted)] m-0 leading-relaxed">
                  {L(
                    'Simplified IFU / Solo calendar active. Full accounting period locks unlock automatically if you switch to Régime Réel.',
                    'Calendrier IFU / Indépendant simplifié actif. Les verrous de clôture comptable complète s’activent en Régime Réel.',
                    'التقويم المبسط للنظام الجزافي (IFU) نشط. يتم تفعيل أقفال الإغلاق المحاسبي الكاملة عند التحول إلى النظام الحقيقي.'
                  )}
                </p>
              </div>
            )}
          </div>

          {orgContext.showFiscalClosureLocks && (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s4,16px)]">
            <div className="flex flex-col gap-1.5">
              <LabelInput
                type="number"
                min={0}
                max={3650}
                label={L(
                  'Authorized future dates up to (days ahead)',
                  "Dates autorisées jusqu'à (jours à l'avance)",
                  'التواريخ المستقبلية المسموحة (أيام للأمام)'
                )}
                value={maxFutureDaysText}
                disabled={!canEdit}
                onChange={(val) => setMaxFutureDaysText(val)}
                placeholder="365"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <LabelSelect
                label={L('Closed-Date Enforcement Mode', 'Mode de contrôle des dates', 'سياسة إغلاق التواريخ')}
                value={closureMode}
                disabled={!canEdit}
                onChange={(val) => setClosureMode(val as FiscalClosureMode)}
                options={[
                  {
                    value: 'warn',
                    label: L('Warn (Audit Notice)', 'Avertissement (Note audit)', 'تنبيه مع السماح'),
                  },
                  {
                    value: 'strict',
                    label: L('Strict (Block Closed Dates)', 'Strict (Bloquer dates clôturées)', 'صارم (منع التواريخ المغلقة)'),
                  },
                ]}
              />
            </div>

            {initialCal.hardClosedUntil && (
              <div className="sm:col-span-2 p-3 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] flex items-center gap-3">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <div>
                  <p className="t-small font-semibold text-[var(--ink)] tabular-nums">
                    {L(
                      `Definitive seal: ${initialCal.hardClosedUntil}`,
                      `Scellement définitif : ${initialCal.hardClosedUntil}`,
                      `الختم النهائي: ${initialCal.hardClosedUntil}`
                    )}
                  </p>
                  <p className="t-cap text-[var(--muted)]">
                    {L(
                      'Documents and payments prior to this date are strictly blocked.',
                      'Les pièces et règlements antérieurs à cette date sont strictement bloqués.',
                      'يتم حظر المستندات والمدفوعات السابقة لهذا التاريخ بشكل صارم.'
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Red Danger Zone: Clôture définitive */}
          <div
            data-sq="card"
            className="p-4 rounded-[14px] border border-rose-300/70 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)] dark:text-[var(--danger-fg)]"><ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
              <div className="flex flex-col gap-0.5">
                <h4 className="t-small font-semibold text-rose-800 dark:text-rose-200">
                  {L('Definitive Closure', 'Clôture définitive', 'الإغلاق المحاسبي النهائي')}
                </h4>
                <p className="t-cap text-rose-700/90 dark:text-rose-300/90">
                  {L(
                    'Seal the books up to a chosen date. This stamp is irreversible for all users.',
                    "Sceller les livres jusqu'à une date. Cette action est irréversible pour tous.",
                    'ختم الدفاتر حتى تاريخ محدد. هذا الإجراء غير قابل للتراجع.'
                  )}
                </p>
              </div>
            </div>
            {canEdit && (
              <AtriumButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setIsHardModalOpen(true)}
              >
                {L('Seal definitively…', 'Clôturer définitivement…', 'إغلاق نهائي…')}
              </AtriumButton>
            )}
          </div>
          </>
          )}
        </div>
      </div>

      <Modal
        isOpen={isHardModalOpen}
        onClose={() => setIsHardModalOpen(false)}
        title={L('Confirm Definitive Fiscal Closure', 'Confirmer la clôture définitive', 'تأكيد الإغلاق المحاسبي النهائي')}
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="flex flex-col gap-4">
          <div className="p-3 rounded-[12px] bg-rose-50 dark:bg-rose-950/35 border border-rose-300/60 flex items-start gap-2.5 text-rose-900 dark:text-rose-200">
            <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--danger-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
            <p className="t-cap">
              {L(
                'Sealing a fiscal cutoff cannot be undone. Future edits before this date will always raise a definitive closure audit alert.',
                'Le scellement définitif est irréversible. Toute saisie antérieure déclenchera une alerte d’audit critique.',
                'لا يمكن التراجع عن الختم النهائي بعد تأكيده.'
              )}
            </p>
          </div>
          <LabelInput
            type="date"
            label={L('Seal books up to date', "Sceller les livres jusqu'au", 'تاريخ الختم النهائي')}
            value={hardCloseDate}
            onChange={(val) => setHardCloseDate(val)}
          />
          <LabelInput
            label={L('Type SEAL to confirm', 'Tapez SCELLER pour confirmer', 'اكتب SEAL للتأكيد')}
            value={hardConfirmText}
            onChange={(val) => setHardConfirmText(val)}
            placeholder={isFr ? 'SCELLER' : 'SEAL'}
          />
          <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-2">
            <AtriumButton type="button" variant="secondary" size="sm" onClick={() => setIsHardModalOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="danger"
              size="sm"
              disabled={!['SEAL', 'SCELLER'].includes(hardConfirmText.trim().toUpperCase())}
              onClick={handleConfirmDefinitiveClosure}
            >
              {L('Execute Definitive Seal', 'Appliquer le scellement', 'تطبيق الختم النهائي')}
            </AtriumButton>
          </div>
        </div>
      </Modal>
    </form>
  );
};
