import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { shallowEqualObjects, useAtriumSelector, showToast, resolveActiveScopeOrFail, selectCurrentBusinessConfigFromState } from '../../services/store';
import { requireActorStaffId } from '../../lib/supabase/tenantContext';
import { Modal } from '../ui/Modal';
import { AtriumButton } from '../ui/AtriumButton';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LiveSegmentedControl } from '../ui/live/LiveSegmentedControl';
import { formatDisclosureSummary } from '../../utils/modalDisclosure';
import {
  calculateCPCADeadline,
  CPCARecourseType,
  DomicileCategory,
} from '../../utils/legalRules';
import { CPCADeadline, LegalHolidayEntry, LegalMatter } from '../../types';

interface CpcaDeadlineModalProps {
  isOpen: boolean;
  onClose: () => void;
  matters: LegalMatter[];
  holidays?: LegalHolidayEntry[];
  onSaveDeadline: (deadline: CPCADeadline) => void;
}

export const CpcaDeadlineModal: React.FC<CpcaDeadlineModalProps> = ({
  isOpen,
  onClose,
  matters,
  holidays = [],
  onSaveDeadline,
}) => {
  const { language, networkMode, businessConfig } = useAtriumSelector(
    (s) => ({
      language: s.language,
      networkMode: s.networkMode || 'online',
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const cpcaAlertDays = businessConfig?.categorySettings?.cpcaAlertDays ?? 10;
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const [selectedMatterId, setSelectedMatterId] = useState(matters[0]?.id || '');
  const [caseNumber, setCaseNumber] = useState('');
  const [courtJurisdiction, setCourtJurisdiction] = useState('');
  const [chamber, setChamber] = useState('');
  const [recourseType, setRecourseType] = useState<CPCARecourseType>('appel_commercial');
  const [notificationDate, setNotificationDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [bailiffName, setBailiffName] = useState('');
  const [domicileCategory, setDomicileCategory] = useState<DomicileCategory>('local');
  const [notes, setNotes] = useState('');
  const [showCourtDetails, setShowCourtDetails] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedMatterId(matters[0]?.id || '');
    setCaseNumber('');
    setCourtJurisdiction('');
    setChamber('');
    setRecourseType('appel_commercial');
    setNotificationDate(new Date().toISOString().split('T')[0]);
    setBailiffName('');
    setDomicileCategory('local');
    setNotes('');
    setShowCourtDetails(false);
  }, [isOpen]);

  const activeHolidayDates = React.useMemo(
    () => (holidays || []).filter((h) => h.isActive !== false).map((h) => h.holidayDate),
    [holidays]
  );

  // Live preview calculation
  const preview = React.useMemo(() => {
    try {
      return calculateCPCADeadline(notificationDate, recourseType, domicileCategory, activeHolidayDates);
    } catch {
      return null;
    }
  }, [notificationDate, recourseType, domicileCategory, activeHolidayDates]);

  const courtSummary = formatDisclosureSummary(
    [
      { label: isAr ? 'المحضر' : isEn ? 'Bailiff' : 'Huissier', value: bailiffName },
      { label: isAr ? 'الجهة' : isEn ? 'Court' : 'Tribunal', value: courtJurisdiction },
      { label: isAr ? 'ملاحظات' : isEn ? 'Notes' : 'Notes', value: notes },
    ],
    isAr ? 'المحضر القضائي، الجهة والملاحظات' : isEn ? 'Bailiff, Court Chamber & Notes' : 'Huissier, Tribunal & Notes',
    2
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) {
      showToast(isAr ? 'تاريخ غير صالح' : isEn ? 'Invalid date' : 'Date invalide', 'error');
      return;
    }
    const scope = resolveActiveScopeOrFail();
    if (!scope) return;
    if (!scope.staffId) {
      showToast(
        isAr ? 'معرّف الموظف النشط مطلوب لتسجيل الموعد' : isEn ? 'Active staff actor required to record deadline' : 'Acteur personnel actif requis pour enregistrer le délai',
        'error'
      );
      return;
    }
    const actorStaffId = requireActorStaffId(scope.staffId);
    const derivedStatus: CPCADeadline['status'] = preview.isExpired
      ? 'forfeited'
      : preview.isCritical
      ? 'critical'
      : preview.daysRemaining <= cpcaAlertDays
      ? 'approaching'
      : 'running';

    const newDeadline: CPCADeadline = {
      id: `cpca_${Date.now()}`,
      accountId: scope.accountId,
      businessId: scope.businessId || 'biz_legal',
      branchId: scope.branchId,
      staffId: actorStaffId,
      matterId: selectedMatterId,
      caseNumber,
      courtJurisdiction,
      chamber,
      recourseType,
      notificationDate,
      bailiffName,
      domicileCategory,
      statutoryBaseDays: preview.baseDays,
      distanceExtensionDays: preview.distanceExtensionDays,
      terminalExpiryDate: preview.terminalExpiryDate,
      isRolledOver: preview.isRolledOver,
      rolloverReason: preview.rolloverReason,
      status: derivedStatus,
      notes,
      createdAt: new Date().toISOString(),
    };

    onSaveDeadline(newDeadline);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={isAr ? 'أجل قانوني جديد' : isEn ? 'New Legal Deadline' : 'Nouveau Délai CPCA'}
      maxWidth="lg"
    >
      <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSubmit} className="flex flex-col gap-[var(--s4,16px)]">
        {/* Statutory Rule Hint */}
        <div
          data-sq="card"
          style={{ '--sq-stroke': 'rgba(245,158,11,0.28)' } as React.CSSProperties}
          className="px-[var(--s3,12px)] py-[var(--s2,8px)] bg-amber-500/10 text-amber-900 dark:text-amber-200 flex items-center gap-[var(--s2,8px)]"
        >
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><AlertTriangle size={18} strokeWidth={1.8} aria-hidden="true" /></span>
          <p className="t-cap">
            {isAr
              ? 'يبدأ الحساب في اليوم التالي للتبليغ مع التمديد التلقائي عند العطلات.'
              : isEn
              ? 'Starts the day after notice and rolls over weekends or legal holidays.'
              : 'Démarre le lendemain de la notification avec report des jours fériés.'}
          </p>
        </div>

        {/* Core Identification & Recourse */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
          <LabelSelect
            label={isAr ? 'القضية المرتبطة' : isEn ? 'Linked Case' : 'Dossier Lié'}
            value={selectedMatterId}
            onChange={setSelectedMatterId}
            height={40}
            options={matters.map((m) => ({
              value: m.id,
              label: `${m.matterNumber} - ${m.title}`,
            }))}
          />

          <LabelInput
            label={isAr ? 'رقم القضية' : isEn ? 'Case Number' : 'N° Jugement'}
            value={caseNumber}
            onChange={setCaseNumber}
            height={40}
            required
          />

          <LabelSelect
            label={isAr ? 'نوع الطعن' : isEn ? 'Filing Type' : 'Type Recours'}
            value={recourseType}
            onChange={(v) => setRecourseType(v as CPCARecourseType)}
            height={40}
            options={[
              { value: 'appel_commercial', label: isAr ? 'استئناف تجاري (30 يوم)' : isEn ? 'Commercial Appeal (30d)' : 'Appel Commercial (30j)' },
              { value: 'appel_civil', label: isAr ? 'استئناف مدني (30 يوم)' : isEn ? 'Civil Appeal (30d)' : 'Appel Civil (30j)' },
              { value: 'appel_social', label: isAr ? 'استئناف عمالي (30 يوم)' : isEn ? 'Labor Appeal (30d)' : 'Appel Social (30j)' },
              { value: 'opposition', label: isAr ? 'معارضة (10 أيام)' : isEn ? 'Opposition (10d)' : 'Opposition (10j)' },
              { value: 'pourvoi_cassation', label: isAr ? 'طعن بالنقض (شهران)' : isEn ? 'Supreme Appeal (2m)' : 'Cassation (2 mois)' },
              { value: 'appel_refere', label: isAr ? 'استعجالي (15 يوم)' : isEn ? 'Urgent Appeal (15d)' : 'Appel Référé (15j)' },
            ]}
          />

          <LabelInput
            type="date"
            label={isAr ? 'تاريخ التبليغ' : isEn ? 'Notice Date' : 'Date Notification'}
            value={notificationDate}
            onChange={setNotificationDate}
            height={40}
            required
          />
        </div>

        <div className="flex flex-col gap-[var(--s1,4px)]">
          <label className="t-small font-medium text-[var(--muted)]">
            {isAr ? 'نطاق الإقامة (المسافة)' : isEn ? 'Party Domicile (Distance)' : 'Domicile (Délai de distance)'}
          </label>
          <LiveSegmentedControl
            fullWidth
            size="md"
            value={domicileCategory}
            onValueChange={(v) => setDomicileCategory(v as DomicileCategory)}
            aria-label={isAr ? 'نطاق الإقامة' : isEn ? 'Party Location' : 'Domicile'}
            options={[
              { value: 'local', label: isAr ? 'محلي (0 يوم)' : isEn ? 'Local (0d)' : 'Local (0j)' },
              { value: 'grand_sud', label: isAr ? 'الجنوب الكبير (+15 يوم)' : isEn ? 'Deep South (+15d)' : 'Grand Sud (+15j)' },
              { value: 'abroad', label: isAr ? 'بالخارج (+شهران)' : isEn ? 'Abroad (+2m)' : 'Étranger (+2m)' },
            ]}
          />
        </div>

        {/* Progressive Disclosure: Bailiff, Court Chamber & Notes */}
        <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
          <button
            type="button"
            onClick={() => setShowCourtDetails((v) => !v)}
            aria-expanded={showCourtDetails}
            className="w-full flex items-center justify-between gap-[var(--s3,12px)] text-start py-[var(--s1,4px)] cursor-pointer group"
          >
            <div className="min-w-0 flex flex-col gap-[2px]">
              <span className="t-small font-semibold text-[var(--ink)]">
                {isAr ? 'المحضر القضائي، الجهة والملاحظات' : isEn ? 'Bailiff, Jurisdiction & Procedural Notes' : 'Huissier, Juridiction & Notes'}
              </span>
              {!showCourtDetails && (
                <span className="t-cap text-[var(--muted)] truncate">{courtSummary}</span>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform duration-200 ${showCourtDetails ? 'rotate-180' : ''}`}
            />
          </button>

          {showCourtDetails && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
              <LabelInput
                label={isAr ? 'المحضر القضائي' : isEn ? 'Bailiff Name' : 'Huissier'}
                value={bailiffName}
                onChange={setBailiffName}
                height={40}
              />

              <LabelInput
                label={isAr ? 'المحكمة والغرفة' : isEn ? 'Court & Chamber' : 'Tribunal & Chambre'}
                value={courtJurisdiction}
                onChange={setCourtJurisdiction}
                height={40}
              />

              <LabelInput
                label={isAr ? 'الغرفة' : isEn ? 'Chamber' : 'Chambre'}
                value={chamber}
                onChange={setChamber}
                height={40}
              />

              <LabelInput
                label={isAr ? 'ملاحظات إجرائية' : isEn ? 'Notes' : 'Notes de procédure'}
                value={notes}
                onChange={setNotes}
                height={40}
                placeholder={isAr ? 'رقم المحضر أو تفاصيل التبليغ...' : isEn ? 'Act reference or instructions...' : 'Réf. exploit ou consignes...'}
              />
            </div>
          )}
        </div>

        {/* Live Calculation Result Preview Box */}
        {preview && (
          <div
            data-sq="panel"
            className="p-[var(--pod-pad,14px)] bg-[var(--pod)] flex flex-col gap-[var(--card-gap,12px)]"
          >
            <div className="flex items-center justify-between px-[var(--s1,4px)]">
              <span className="t-small font-semibold text-[var(--ink)]">
                {isAr ? 'الأجل المحسوب' : isEn ? 'Calculated Limit' : 'Échéance Calculée'}
              </span>
              <span className="t-small tabular-nums h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] inline-flex items-center rounded-full bg-[var(--ok-bg)] text-[var(--ok-fg)] font-semibold">
                {preview.baseDays + preview.distanceExtensionDays} {isAr ? 'يوم' : isEn ? 'days' : 'jours'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--s2,8px)]">
              <div
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
              >
                <span className="t-cap text-[var(--muted)]">{isAr ? 'المدة الأساسية' : isEn ? 'Base Days' : 'Délai Base'}</span>
                <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{preview.baseDays} j</span>
              </div>
              <div
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]"
              >
                <span className="t-cap text-[var(--muted)]">{isAr ? 'تمديد المسافة' : isEn ? 'Extra Days' : 'Distance'}</span>
                <span className="t-label font-semibold text-[var(--ink)] tabular-nums">+{preview.distanceExtensionDays} j</span>
              </div>
              <div
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--card)] col-span-2 flex flex-col gap-[var(--s1,4px)]"
              >
                <span className="t-cap text-[var(--muted)]">{isAr ? 'تاريخ الانتهاء' : isEn ? 'Final Due' : 'Expiration Finale'}</span>
                <span className="t-label font-semibold text-[var(--brand-text)] tabular-nums">
                  {new Date(preview.terminalExpiryDate).toLocaleDateString('fr-DZ', {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  16:30
                </span>
              </div>
            </div>

            {preview.isRolledOver && (
              <p className="t-cap text-amber-700 dark:text-amber-300 px-[var(--s1,4px)]">
                {preview.rolloverReason}
              </p>
            )}
          </div>
        )}

        {/* Sticky Footer */}
        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s2,8px)]">
          <AtriumButton variant="secondary" onClick={onClose} type="button">
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </AtriumButton>
          <AtriumButton variant="primary" type="submit" icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}>
            {isAr ? 'حفظ الأجل' : isEn ? 'Set Deadline' : 'Enregistrer Délai'}
          </AtriumButton>
        </div>
      </form>
    </Modal>
  );
};
