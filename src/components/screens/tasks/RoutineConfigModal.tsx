import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  ListChecks,
  Plus,
  Repeat,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Button, Segmented, Toggle } from '@/atrium/core';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion, KineticModalShell } from '../../ui/kinetic';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import type {
  BusinessCategory,
  ShiftAssignmentMode,
  StaffMember,
  TaskPriority,
  TaskRoutineTemplate,
  WorkweekMode,
} from '../../../types/index';

export interface RoutineConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  templates: TaskRoutineTemplate[];
  staffList: StaffMember[];
  category: BusinessCategory;
  defaultWorkweekMode: WorkweekMode;
  language: string;
  onSaveTemplate: (payload: {
    id?: string;
    title: string;
    description?: string;
    priority: TaskPriority;
    frequency: 'daily' | 'weekdays' | 'weekly';
    timeOfDay: string;
    workweekMode: WorkweekMode;
    skipWeekends: boolean;
    skipHolidays: boolean;
    steps: string[];
    assignedStaffIds: string[];
    shiftAssignmentMode: ShiftAssignmentMode;
    isActive: boolean;
  }) => void;
  onDeleteTemplate: (templateId: string) => void;
  isReadOnly?: boolean;
}

export const RoutineConfigModal: React.FC<RoutineConfigModalProps> = ({
  isOpen,
  onClose,
  triggerRef,
  templates,
  staffList,
  defaultWorkweekMode,
  language,
  onSaveTemplate,
  onDeleteTemplate,
  isReadOnly = false,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const activeStaff = staffList.filter(
    (s) => s.status !== 'frozen' && s.status !== 'terminated'
  );

  const [selectedId, setSelectedId] = useState<string | 'new'>('new');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [frequency, setFrequency] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [timeOfDay, setTimeOfDay] = useState('09:00');
  const [workweekMode, setWorkweekMode] = useState<WorkweekMode>(defaultWorkweekMode);
  const [skipWeekends, setSkipWeekends] = useState(true);
  const [skipHolidays, setSkipHolidays] = useState(true);
  const [steps, setSteps] = useState<string[]>([]);
  const [newStep, setNewStep] = useState('');
  const [shiftMode, setShiftMode] = useState<ShiftAssignmentMode>('on_shift_role');
  const [assignedStaffIds, setAssignedStaffIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  const hydrateFromTemplate = (tpl: TaskRoutineTemplate | null) => {
    if (!tpl) {
      setSelectedId('new');
      setTitle('');
      setDescription('');
      setPriority('normal');
      setFrequency('daily');
      setTimeOfDay('09:00');
      setWorkweekMode(defaultWorkweekMode);
      setSkipWeekends(true);
      setSkipHolidays(true);
      setSteps([
        L('Check workspace readiness', 'Vérifier ouverture & poste', 'التأكد من جاهزية العمل'),
      ]);
      setNewStep('');
      setShiftMode('on_shift_role');
      setAssignedStaffIds(activeStaff[0] ? [activeStaff[0].id] : []);
      setIsActive(true);
      return;
    }
    setSelectedId(tpl.id);
    setTitle(tpl.title);
    setDescription(tpl.description || '');
    setPriority(tpl.priority);
    setFrequency(tpl.frequency);
    setTimeOfDay(tpl.timeOfDay || '09:00');
    setWorkweekMode(tpl.workweekMode);
    setSkipWeekends(tpl.skipWeekends);
    setSkipHolidays(tpl.skipHolidays);
    setSteps(tpl.steps);
    setNewStep('');
    setShiftMode(tpl.shiftAssignmentMode);
    setAssignedStaffIds(tpl.assignedStaffIds);
    setIsActive(tpl.isActive);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (templates.length > 0) {
      hydrateFromTemplate(templates[0]);
    } else {
      hydrateFromTemplate(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleAddStep = () => {
    const clean = newStep.trim();
    if (!clean) return;
    setSteps((prev) => [...prev, clean]);
    setNewStep('');
  };

  const handleToggleStaff = (sid: string) => {
    setAssignedStaffIds((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !title.trim() || steps.length === 0) return;
    onSaveTemplate({
      id: selectedId === 'new' ? undefined : selectedId,
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      frequency,
      timeOfDay,
      workweekMode,
      skipWeekends,
      skipHolidays,
      steps,
      assignedStaffIds: shiftMode === 'team_pool' ? [] : assignedStaffIds,
      shiftAssignmentMode: shiftMode,
      isActive,
    });
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      triggerRef={triggerRef}
      maxWidthClass="max-w-4xl"
      zIndexClass="z-[9999]"
      ariaLabel={L('Configure Daily Routines', 'Configurer les routines quotidiennes', 'إعداد الروتين اليومي')}
      scrimClassName="bg-black/50 p-3 sm:p-6"
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] grid place-items-center shrink-0"
            >
              <Settings2 size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h2 className="t-card font-semibold text-[var(--ink)] truncate min-w-0">
              {L(
                'Configure Daily Routines & Templates',
                'Configurer les routines quotidiennes',
                'إعداد قوالب الروتين اليومي'
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L('Close', 'Fermer', 'إغلاق')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Template List Sidebar */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-[var(--atr-divider)] bg-[var(--chip)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="t-small font-semibold text-[var(--ink)]">
                {L('Routine Templates', 'Modèles actifs', 'القوالب')} ({templates.length})
              </span>
              <Button
                type="button"
                tone="accent"
                size="sm"
                leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => hydrateFromTemplate(null)}
              >
                {L('New', 'Nouveau', 'جديد')}
              </Button>
            </div>

            {templates.length === 0 ? (
              <KineticEmptyStateMotion motionKey="tpl_sidebar_empty">
                <EmptyState
                  variant="compact"
                  icon={<Repeat size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No routine templates', 'Aucun modèle configuré', 'لا توجد قوالب')}
                  description={L(
                    'Create your first recurring daily checklist on the right.',
                    'Créez votre première routine récurrente ci-contre.',
                    'أنشئ أول قائمة روتينية يومية في النموذج.'
                  )}
                />
              </KineticEmptyStateMotion>
            ) : (
              <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto">
                {templates.map((tpl) => {
                  const active = selectedId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-no-liquid="true"
                      data-sq="card"
                      data-sq-border="solid"
                      onClick={() => hydrateFromTemplate(tpl)}
                      className={`p-3 text-start flex flex-col gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--card)] [--sq-stroke:var(--pri)]'
                          : 'bg-[var(--card)]/70 [--sq-stroke:transparent] hover:bg-[var(--card)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="t-small font-semibold text-[var(--ink)] truncate">
                          {tpl.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                            tpl.isActive
                              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                              : 'bg-[var(--hover)] text-[var(--muted)]'
                          }`}
                        >
                          {tpl.isActive
                            ? L('Active', 'Active', 'مفعل')
                            : L('Paused', 'Pause', 'متوقف')}
                        </span>
                      </div>
                      <span className="t-cap text-[var(--muted)] tabular-nums truncate">
                        {tpl.steps.length} {L('steps', 'étapes', 'خطوات')} · {tpl.timeOfDay} ·{' '}
                        {tpl.assignedStaffIds.length || L('Pool', 'Pool', 'فريق')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Template Editor Form */}
          <form
            id="routine-config-form"
            onSubmit={handleSubmit}
            className="lg:col-span-8 p-5 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="t-pod text-[var(--ink)]">
                {selectedId === 'new'
                  ? L('New Routine Template', 'Nouvelle routine', 'قالب روتين جديد')
                  : L('Edit Routine Template', 'Modifier la routine', 'تعديل القالب')}
              </span>
              <label className="inline-flex items-center gap-2 t-small cursor-pointer">
                <span>{L('Active', 'Routine active', 'نشط')}</span>
                <Toggle checked={isActive} onCheckedChange={setIsActive} size="sm" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <LabelInput
                  label={L('Routine Title *', 'Nom de la routine *', 'عنوان الروتين *')}
                  required
                  value={title}
                  onChange={setTitle}
                  placeholder={L(
                    'Opening & Cash Desk Verification',
                    'Ex: Ouverture, hygiène & fond de caisse',
                    'مثال: فحص الافتتاح والصندوق'
                  )}
                />
              </div>
              <LabelSelect
                label={L('Priority', 'Priorité', 'الأولوية')}
                value={priority}
                onChange={(v) => setPriority(v as TaskPriority)}
                options={[
                  { value: 'low', label: L('Low', 'Basse', 'منخفضة') },
                  { value: 'normal', label: L('Normal', 'Normale', 'عادية') },
                  { value: 'high', label: L('High', 'Haute', 'عالية') },
                  { value: 'urgent', label: L('Urgent', 'Urgente', 'عاجلة') },
                ]}
              />
            </div>

            <LabelInput
              label={L('Instructions / Standard', 'Instructions d’exécution', 'تعليمات التنفيذ')}
              value={description}
              onChange={setDescription}
            />

            {/* Schedule & Recurrence */}
            <div className="pt-4 border-t border-[var(--atr-divider)] flex flex-col gap-3">
              <div className="flex items-center gap-2 t-small font-semibold text-[var(--ink)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CalendarClock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>{L('Recurrence & Schedule', 'Planification & Récurrence', 'الجدول والتكرار')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="t-cap text-[var(--text-2)]">
                    {L('Frequency', 'Fréquence', 'التكرار')}
                  </span>
                  <Segmented
                    aria-label={L('Frequency', 'Fréquence', 'التكرار')}
                    size="sm"
                    value={frequency}
                    onValueChange={(v) => setFrequency(v as 'daily' | 'weekdays' | 'weekly')}
                    options={[
                      { value: 'daily', label: L('Daily', 'Quotidien', 'يومي') },
                      { value: 'weekdays', label: L('Workdays', 'Jours ouvrés', 'أيام العمل') },
                      { value: 'weekly', label: L('Weekly', 'Hebdomadaire', 'أسبوعي') },
                    ]}
                  />
                </div>
                <LabelInput
                  type="time"
                  label={L('Target Time', 'Heure limite', 'وقت الاستحقاق')}
                  value={timeOfDay}
                  onChange={setTimeOfDay}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Segmented
                  aria-label={L('Workweek', 'Semaine', 'أسبوع العمل')}
                  size="sm"
                  value={workweekMode}
                  onValueChange={(v) => setWorkweekMode(v as WorkweekMode)}
                  options={[
                    { value: 'sun_thu', label: L('Sun–Thu (DZ)', 'Dim–Jeu (DZ)', 'أحد–خميس') },
                    { value: 'mon_fri', label: L('Mon–Fri', 'Lun–Ven', 'إثنين–جمعة') },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-4 t-cap">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span>{L('Skip weekends', 'Sauter week-end', 'تخطي العطلة الأسبوعية')}</span>
                    <Toggle checked={skipWeekends} onCheckedChange={setSkipWeekends} size="sm" />
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span>{L('Skip holidays', 'Sauter jours fériés', 'تخطي الأعياد')}</span>
                    <Toggle checked={skipHolidays} onCheckedChange={setSkipHolidays} size="sm" />
                  </label>
                </div>
              </div>
            </div>

            {/* Steps Builder */}
            <div className="pt-4 border-t border-[var(--atr-divider)] flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="t-small font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ListChecks size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span>{L('Checklist Steps *', 'Étapes de contrôle *', 'خطوات الروتين *')}</span>
                </span>
                <span className="t-cap text-[var(--muted)] tabular-nums">{steps.length}</span>
              </div>

              {steps.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('Add at least 1 step', 'Ajoutez au moins une étape', 'أضف خطوة واحدة على الأقل')}
                />
              ) : (
                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                  {steps.map((step, idx) => (
                    <div
                      key={`${step}_${idx}`}
                      data-sq="ctl-sm"
                      className="px-3 py-2 bg-[var(--card)] flex items-center justify-between gap-2"
                    >
                      <span className="t-small text-[var(--ink)] truncate">
                        {idx + 1}. {step}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 dark:text-rose-400 hover:opacity-80 cursor-pointer shrink-0"
                        aria-label={L('Remove step', 'Retirer', 'حذف')}
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <LabelInput
                    label=""
                    value={newStep}
                    onChange={setNewStep}
                    placeholder={L('Add checklist step...', 'Nouvelle étape de contrôle...', 'أضف خطوة جديدة...')}
                    height={36}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddStep();
                      }
                    }}
                  />
                </div>
                <Button type="button" tone="soft" size="md" leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleAddStep}>
                  {L('Add Step', 'Ajouter', 'إضافة')}
                </Button>
              </div>
            </div>

            {/* Default Assigned Staff (Multi-Staff) */}
            <div className="pt-4 border-t border-[var(--atr-divider)] flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="t-small font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span>{L('Default Staff Assignment', 'Équipe par défaut', 'الفريق الافتراضي')}</span>
                </span>
                <Segmented
                  aria-label={L('Routine assignment mode', 'Mode d’attribution routine', 'طريقة إسناد الروتين')}
                  size="sm"
                  value={shiftMode}
                  onValueChange={(v) => setShiftMode(v as ShiftAssignmentMode)}
                  options={[
                    { value: 'on_shift_role', label: L('On-Shift', 'En service', 'المناوبون') },
                    { value: 'direct', label: L('Named Staff', 'Nominatif', 'محددون') },
                    { value: 'team_pool', label: L('Team Pool', 'Pool libre', 'عام') },
                  ]}
                />
              </div>

              {shiftMode !== 'team_pool' && (
                activeStaff.length === 0 ? (
                  <EmptyState
                    variant="compact"
                    icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No active staff available', 'Aucun membre actif', 'لا يوجد موظفون')}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                    {activeStaff.map((member) => {
                      const checked = assignedStaffIds.includes(member.id);
                      return (
                        <button
                          key={member.id}
                          type="button"
                          data-no-liquid="true"
                          data-sq="ctl-sm"
                          data-sq-border="solid"
                          onClick={() => handleToggleStaff(member.id)}
                          className={`px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[var(--card)] [--sq-stroke:var(--pri)] text-[var(--ink)]'
                              : 'bg-[var(--card)]/70 [--sq-stroke:transparent] text-[var(--muted)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="t-small font-semibold truncate">{member.fullName}</div>
                            <div className="t-cap text-[var(--muted)] truncate">{member.role}</div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md grid place-items-center shrink-0 border ${
                              checked
                                ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                                : 'border-[var(--atr-divider)] text-transparent'
                            }`}
                          >
                            <Check size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>

          </form>
        </div>

        {/* Pinned Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {selectedId !== 'new' && !isReadOnly && (
              <Button
                type="button"
                tone="soft"
                size={40}
                leading={<span className="inline-flex items-center justify-center shrink-0 text-[var(--danger-fg)]"><Trash2 size={16} strokeWidth={2} aria-hidden="true" /></span>}
                onClick={() => {
                  onDeleteTemplate(selectedId);
                  hydrateFromTemplate(null);
                }}
              >
                {L('Delete Template', 'Supprimer modèle', 'حذف القالب')}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" tone="soft" size={40} onClick={onClose}>
              {L('Close', 'Fermer', 'إغلاق')}
            </Button>
            <AtriumButton type="submit" form="routine-config-form" size="md" disabled={isReadOnly || !title.trim() || steps.length === 0}>
              {L('Save & Sync Routine', 'Enregistrer & Synchroniser', 'حفظ ومزامنة الروتين')}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
