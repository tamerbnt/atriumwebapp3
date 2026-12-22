import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, CheckSquare, ChevronDown, Link2, Plus, Trash2, Users } from 'lucide-react';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button, Segmented, notifyModalValidationError } from '@/atrium/core';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  addNotification,
  selectCurrentBusinessFromState,
  selectCurrentStaffFromState,
  showToast,
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
} from '../../../services/store';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import { notificationsService } from '../../../lib/supabase/services/notificationsService';
import {
  TASK_LINK_REGISTRY,
  getTaskPresetsForCategory,
  toAlgiersDateString,
} from '../../../utils/categoryContextRegistry';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import type {
  BusinessCategory,
  ShiftAssignmentMode,
  TaskKind,
  TaskLinkType,
  TaskPriority,
  TaskStatus,
} from '../../../types/index';

interface QuickTaskModalProps {
  onTaskCreated?: () => void;
}

export const QuickTaskModal: React.FC<QuickTaskModalProps> = ({ onTaskCreated }) => {
  const {
    quickTaskModal,
    currentBusiness,
    currentBranchId,
    currentUser,
    staffList,
    language,
    actingStaffSession,
  } = useAtriumSelector(
    (s) => ({
      quickTaskModal: s.quickTaskModal,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      currentUser: s.currentUser,
      staffList: selectCurrentStaffFromState(s),
      language: s.language,
      actingStaffSession: s.actingStaffSession,
    }),
    shallowEqualObjects
  );
  const { closeQuickTaskModal } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const tasksAccessMode = useScreenAccessMode('tasks');
  const isReadOnly = isReadOnlyAuditor || tasksAccessMode === 'view_only';

  const category = normalizeBusinessCategory(currentBusiness?.category) as BusinessCategory;
  const presets = useMemo(() => getTaskPresetsForCategory(category), [category]);
  const activeStaff = useMemo(
    () => staffList.filter((s) => s.status !== 'frozen' && s.status !== 'terminated'),
    [staffList]
  );
  const compatibleLinks = useMemo(
    () => TASK_LINK_REGISTRY.filter((l) => l.categories.includes(category)),
    [category]
  );

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const editingTask = useMemo(
    () =>
      quickTaskModal?.isOpen && quickTaskModal?.editTaskId
        ? tasksService.getTaskById(quickTaskModal.editTaskId)
        : null,
    [quickTaskModal?.isOpen, quickTaskModal?.editTaskId]
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<TaskKind>('follow_up');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [presetKey, setPresetKey] = useState('');
  const [shiftMode, setShiftMode] = useState<ShiftAssignmentMode>('direct');
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [linkType, setLinkType] = useState<string>('');
  const [linkId, setLinkId] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('17:00');
  const [checklistDrafts, setChecklistDrafts] = useState<string[]>([]);
  const [newStepInput, setNewStepInput] = useState('');
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);

  useEffect(() => {
    if (!quickTaskModal?.isOpen) return;

    if (editingTask) {
      setTitle(editingTask.title || '');
      setDescription(editingTask.description || '');
      setKind(editingTask.kind);
      setStatus(editingTask.status);
      setPriority(editingTask.priority);
      setPresetKey(editingTask.taskTypeKey || '');
      setShiftMode(editingTask.shiftAssignmentMode || 'direct');
      setSelectedStaffIds(editingTask.assignees.map((a) => a.staffId));
      setLinkType(editingTask.linkType || '');
      setLinkId(editingTask.linkId || '');
      setLinkLabel(editingTask.linkLabel || '');
      if (editingTask.dueAt) {
        const dt = new Date(editingTask.dueAt);
        setDueDate(toAlgiersDateString(dt));
        setDueTime(
          `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
        );
      } else {
        setDueDate(toAlgiersDateString(new Date()));
        setDueTime('17:00');
      }
      setChecklistDrafts(editingTask.checklist.map((c) => c.label));
      setNewStepInput('');
      setShowAdvancedOptions(
        resolveInitialDisclosureState(true, [
          editingTask.checklist,
          editingTask.linkType,
          editingTask.linkLabel,
        ])
      );
      return;
    }

    const defaultDue = quickTaskModal.dueAt
      ? new Date(quickTaskModal.dueAt)
      : new Date(Date.now() + 24 * 3600_000);

    setTitle(quickTaskModal.presetTitle || '');
    setDescription('');
    setKind('follow_up');
    setStatus('todo');
    setPriority('normal');
    setPresetKey('');
    setShiftMode('direct');
    const initialStaff = activeStaff[0]?.id || currentUser?.id;
    setSelectedStaffIds(initialStaff ? [initialStaff] : []);
    setLinkType(quickTaskModal.linkType || '');
    setLinkId(quickTaskModal.linkId || '');
    setLinkLabel(quickTaskModal.linkLabel || '');
    setDueDate(toAlgiersDateString(defaultDue));
    setDueTime('17:00');
    setChecklistDrafts([]);
    setNewStepInput('');
    setShowAdvancedOptions(
      Boolean(quickTaskModal.linkType || quickTaskModal.linkLabel)
    );
  }, [
    quickTaskModal?.isOpen,
    quickTaskModal?.linkType,
    quickTaskModal?.linkId,
    quickTaskModal?.linkLabel,
    quickTaskModal?.presetTitle,
    quickTaskModal?.dueAt,
    editingTask,
    activeStaff,
    currentUser?.id,
  ]);

  const handleApplyPreset = (key: string) => {
    setPresetKey(key);
    const p = presets.find((item) => item.key === key);
    if (!p) return;
    setTitle(isAr ? p.labelAr : isFr ? p.labelFr : p.labelEn);
    setKind(p.kind);
    setPriority(p.defaultPriority);
    const targetDue = new Date(Date.now() + Math.max(1, p.defaultDueHours) * 3600_000);
    setDueDate(toAlgiersDateString(targetDue));
    setDueTime(
      `${String(targetDue.getHours()).padStart(2, '0')}:${String(targetDue.getMinutes()).padStart(2, '0')}`
    );
    if (p.defaultChecklist?.length) {
      setChecklistDrafts(p.defaultChecklist.map((c) => c.label));
    }
  };

  const toggleStaffSelection = (staffId: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const handleAddChecklistDraft = () => {
    const clean = newStepInput.trim();
    if (!clean) return;
    setChecklistDrafts((prev) => [...prev, clean]);
    setNewStepInput('');
  };

  const buildDueIso = (): string => {
    const fallbackDate = toAlgiersDateString(new Date(Date.now() + 24 * 3600_000));
    const datePart = dueDate || fallbackDate;
    const timePart = dueTime || '17:00';
    const parsed = new Date(`${datePart}T${timePart}:00`);
    if (Number.isNaN(parsed.getTime())) {
      return new Date(Date.now() + 24 * 3600_000).toISOString();
    }
    return parsed.toISOString();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!title.trim()) {
      notifyModalValidationError();
      showToast({
        type: 'warning',
        title: L('Task title required', 'Titre requis', 'عنوان المهمة مطلوب'),
        message: L('Please enter a task title.', 'Veuillez saisir un titre de tâche.', 'يرجى إدخال عنوان للمهمة.'),
      });
      return;
    }
    const dueIso = buildDueIso();
    const effectiveStaffIds =
      shiftMode === 'team_pool'
        ? []
        : selectedStaffIds.length > 0
        ? selectedStaffIds
        : currentUser?.id
        ? [currentUser.id]
        : [];

    if (editingTask) {
      const updated = tasksService.updateTask({
        taskId: editingTask.id,
        title: title.trim(),
        description: description.trim() || null,
        kind,
        priority,
        status,
        dueAt: dueIso,
        linkType: (linkType || null) as TaskLinkType | null,
        linkId: linkId.trim() || null,
        linkLabel: linkLabel.trim() || null,
        shiftAssignmentMode: shiftMode,
        assignedStaffIds: effectiveStaffIds,
        checklistLabels: checklistDrafts,
        actorStaffId: actingStaffSession?.staffId || currentUser?.id || null,
      });

      if (updated.ok && updated.task) {
        window.dispatchEvent(new CustomEvent('atrium-task-updated', { detail: updated.task }));
        showToast({
          type: 'success',
          title: L('Task updated', 'Tâche mise à jour', 'تم تحديث المهمة'),
          message: updated.task.title,
        });
        onTaskCreated?.();
        closeQuickTaskModal();
      } else if (updated.error) {
        showToast({
          type: 'error',
          title: L('Update failed', 'Mise à jour impossible', 'تعذر التحديث'),
          message: updated.error,
        });
      }
      return;
    }

    if (!currentBusiness?.id) {
      showToast({
        type: 'warning',
        title: L('Workspace required', 'Espace requis', 'مساحة العمل مطلوبة'),
        message: L(
          'Please create or select a workspace before creating a task.',
          'Veuillez créer ou sélectionner un espace avant de créer une tâche.',
          'يرجى إنشاء أو اختيار مساحة عمل قبل إنشاء مهمة.'
        ),
      });
      return;
    }

    const created = tasksService.createTask({
      accountId: currentBusiness.accountId,
      businessId: currentBusiness.id,
      branchId: currentBranchId,
      category,
      title: title.trim(),
      description: description.trim() || undefined,
      kind,
      priority,
      dueAt: dueIso,
      linkType: (linkType || undefined) as TaskLinkType | undefined,
      linkId: linkId.trim() || undefined,
      linkLabel: linkLabel.trim() || undefined,
      taskTypeKey: presetKey || undefined,
      assignedStaffIds: effectiveStaffIds,
      shiftAssignmentMode: shiftMode,
      checklistLabels: checklistDrafts.length > 0 ? checklistDrafts : undefined,
      createdByStaffId: currentUser?.id || null,
      actingStaffId: actingStaffSession?.staffId || currentUser?.id || null,
    });

    if (created.ok) {
      const recipients =
        effectiveStaffIds.length > 0
          ? effectiveStaffIds
          : currentUser?.id
          ? [currentUser.id]
          : [];

      if (recipients.length > 0) {
        await Promise.all(
          recipients.map((sid) => {
            const targetStaff = staffList.find((s) => s.id === sid);
            return notificationsService.dispatchUnifiedNotification({
              notificationId: `notif_task_${created.task.id}_${sid}`,
              accountId: currentBusiness.accountId,
              businessId: currentBusiness.id,
              category,
              staffId: sid,
              kind: 'task_assigned',
              title: L('New task assigned', 'Nouvelle tâche assignée', 'تم إسناد مهمة جديدة'),
              body: created.task.title,
              recipientEmail: targetStaff?.email,
              language,
              linkUrl: '/tasks',
              emitInApp:
                sid === recipients[0]
                  ? (msg) => {
                      addNotification({
                        title: msg.title,
                        message: msg.body,
                        type: 'info',
                        category: 'activity',
                        targetScreen: 'tasks',
                      });
                    }
                  : undefined,
            });
          })
        );
      }

      window.dispatchEvent(new CustomEvent('atrium-task-created', { detail: created.task }));
      showToast({
        type: 'success',
        title: L('Task created', 'Tâche créée', 'تم إنشاء المهمة'),
        message:
          effectiveStaffIds.length > 1
            ? `${created.task.title} · ${effectiveStaffIds.length} ${L('assignees', 'assignés', 'مكلفين')}`
            : created.task.title,
      });
      onTaskCreated?.();
      closeQuickTaskModal();
    }
  };

  return (
    <Modal
      isOpen={Boolean(quickTaskModal?.isOpen)}
      onClose={closeQuickTaskModal}
      title={
        editingTask
          ? L('Edit Task', 'Modifier la tâche', 'تعديل المهمة')
          : L('Create Task', 'Nouvelle tâche', 'إنشاء مهمة جديدة')
      }
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} dir={isAr ? 'rtl' : 'ltr'} className="flex flex-col gap-4">
        {!editingTask && (
          <div className="flex flex-col gap-1">
            <span className="t-cap text-[var(--text-2)] flex items-center gap-1.5">
              <CheckSquare size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{L('Category Starter Preset', 'Modèle métier', 'نموذج جاهز للنشاط')}</span>
            </span>
            <LabelSelect
              label={L('Preset', 'Modèle', 'نموذج')}
              value={presetKey}
              onChange={handleApplyPreset}
              options={[
                { value: '', label: L('Custom task', 'Tâche libre', 'مهمة مخصصة') },
                ...presets.map((p) => ({
                  value: p.key,
                  label: isAr ? p.labelAr : isFr ? p.labelFr : p.labelEn,
                })),
              ]}
            />
          </div>
        )}

        <LabelInput
          label={L('Task Title *', 'Titre de la tâche *', 'عنوان المهمة *')}
          required
          value={title}
          onChange={setTitle}
          placeholder={L(
            'Follow up client payment or check stock',
            'Ex: Relancer facture ou vérifier stock',
            'مثال: متابعة الدفع أو فحص المخزون'
          )}
        />

        <LabelInput
          label={L('Notes / Instructions', 'Notes / Détails', 'ملاحظات إضافية')}
          value={description}
          onChange={setDescription}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s2,8px)]">
          <LabelSelect
            label={L('Type', 'Type', 'النوع')}
            value={kind}
            onChange={(v) => setKind(v as TaskKind)}
            options={[
              { value: 'follow_up', label: L('Follow-up', 'Relance', 'متابعة') },
              {
                value: 'routine_checklist',
                label: L('Routine Checklist', 'Routine / Contrôle', 'قائمة روتينية'),
              },
            ]}
          />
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
          {editingTask ? (
            <LabelSelect
              label={L('Status', 'Statut', 'الحالة')}
              value={status}
              onChange={(v) => setStatus(v as TaskStatus)}
              options={[
                { value: 'todo', label: L('To Do', 'À faire', 'للإنجاز') },
                { value: 'in_progress', label: L('In Progress', 'En cours', 'قيد التنفيذ') },
                { value: 'waiting_external', label: L('Waiting', 'Attente tiers', 'انتظار') },
                { value: 'in_review', label: L('In Review', 'À valider', 'مراجعة') },
                { value: 'done', label: L('Done', 'Terminée', 'منجزة') },
                { value: 'cancelled', label: L('Cancelled', 'Annulée', 'ملغاة') },
              ]}
            />
          ) : (
            <LabelSelect
              label={L('Assignment Mode', 'Mode d’attribution', 'طريقة الإسناد')}
              value={shiftMode}
              onChange={(v) => setShiftMode(v as ShiftAssignmentMode)}
              options={[
                { value: 'direct', label: L('Named Staff', 'Membres désignés', 'موظفون محددون') },
                { value: 'on_shift_role', label: L('On-Shift Team', 'Poste en service', 'المناوبون') },
                { value: 'team_pool', label: L('Team Pool (Claim)', 'Pool équipe (Libre)', 'متاح للفريق') },
              ]}
            />
          )}
        </div>

        {/* Due Date & Time */}
        <div className="pt-4 border-t border-[var(--atr-divider)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="t-cap font-semibold text-[var(--text-2)] flex items-center gap-1.5">
              <Calendar size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{L('Schedule & Due Time', 'Échéance planifiée', 'موعد الاستحقاق')}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {[
                { label: L('Today', "Aujourd'hui", 'اليوم'), days: 0 },
                { label: L('Tomorrow', 'Demain', 'غداً'), days: 1 },
                { label: '+3d', days: 3 },
              ].map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  tone="soft"
                  size="sm"
                  onClick={() => {
                    const target = new Date(Date.now() + preset.days * 86_400_000);
                    setDueDate(toAlgiersDateString(target));
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s2,8px)]">
            <LabelInput
              type="date"
              label={L('Due Date', 'Date d’échéance', 'التاريخ')}
              value={dueDate}
              onChange={setDueDate}
            />
            <LabelInput
              type="time"
              label={L('Due Time', 'Heure', 'الساعة')}
              value={dueTime}
              onChange={setDueTime}
            />
          </div>
        </div>

        {/* Assignment Mode & Multi-Staff Selector */}
        {editingTask && (
          <Segmented
            aria-label={L('Assignment Mode', 'Mode d’attribution', 'طريقة الإسناد')}
            value={shiftMode}
            onValueChange={(v) => setShiftMode(v as ShiftAssignmentMode)}
            size="sm"
            options={[
              { value: 'direct', label: L('Named Staff', 'Membres désignés', 'موظفون') },
              { value: 'on_shift_role', label: L('On-Shift', 'En service', 'المناوبة') },
              { value: 'team_pool', label: L('Team Pool', 'Pool équipe', 'متاح للفريق') },
            ]}
          />
        )}

        {shiftMode !== 'team_pool' && (
          <div className="pt-4 border-t border-[var(--atr-divider)] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="t-small font-semibold text-[var(--ink)]">
                  {L(
                    'Assign Staff Members (One or Many)',
                    'Assigner un ou plusieurs membres',
                    'إسناد لموظف واحد أو أكثر'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap font-bold tabular-nums">
                  {selectedStaffIds.length}
                </span>
              </div>
              {activeStaff.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    tone="soft"
                    size="sm"
                    onClick={() => setSelectedStaffIds(activeStaff.map((s) => s.id))}
                  >
                    {L('All Staff', 'Tout sélectionner', 'تحديد الكل')}
                  </Button>
                  <Button
                    type="button"
                    tone="ghost"
                    size="sm"
                    onClick={() => setSelectedStaffIds([])}
                  >
                    {L('Clear', 'Vider', 'مسح')}
                  </Button>
                </div>
              )}
            </div>

            {activeStaff.length === 0 ? (
              <EmptyState
                variant="compact"
                icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={L('No active staff available', 'Aucun membre actif disponible', 'لا يوجد موظفون نشطون')}
                description={L(
                  'Tasks will be placed in the team pool until staff members are added.',
                  'La tâche sera placée dans le pool équipe en attendant l’ajout de personnel.',
                  'سيتم وضع المهمة في قائمة الفريق حتى يتم إضافة موظفين.'
                )}
              />
            ) : (
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pe-0.5"
                role="group"
                aria-label={L('Select staff assignees', 'Sélectionner les membres assignés', 'اختر الموظفين')}
              >
                {activeStaff.map((member) => {
                  const isSelected = selectedStaffIds.includes(member.id);
                  const isOwner = selectedStaffIds[0] === member.id;
                  const initials = member.fullName
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((n) => n[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <button
                      key={member.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      data-no-liquid="true"
                      data-sq="ctl-sm"
                      data-sq-border="solid"
                      onClick={() => toggleStaffSelection(member.id)}
                      className={`px-3 py-2 flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--card)] [--sq-stroke:var(--pri)] text-[var(--ink)]'
                          : 'bg-[var(--card)]/70 [--sq-stroke:var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full text-[11px] font-bold grid place-items-center shrink-0 ${
                            isSelected
                              ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                              : 'bg-[var(--chip)] text-[var(--ink)]'
                          }`}
                        >
                          {initials || 'S'}
                        </span>
                        <div className="min-w-0">
                          <div className="t-small font-semibold truncate">{member.fullName}</div>
                          <div className="t-cap text-[var(--muted)] truncate">
                            {member.role}
                            {isOwner ? ` · ${L('Lead', 'Principal', 'رئيسي')}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md grid place-items-center shrink-0 border transition-colors ${
                          isSelected
                            ? 'bg-[var(--pri)] border-[var(--pri)] text-[var(--on-pri)]'
                            : 'border-[var(--atr-divider)] bg-transparent text-transparent'
                        }`}
                      >
                        <Check size={16} strokeWidth={2.4} data-icon-role="checklist-check" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Progressive Disclosure: Checklist Steps & Linked Record */}
        <div className="pt-4 border-t border-[var(--atr-divider)]">
          <button
            type="button"
            data-no-liquid="true"
            aria-expanded={showAdvancedOptions}
            onClick={() => setShowAdvancedOptions((v) => !v)}
            className="w-full px-3 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--hover)] hover:bg-[var(--chip)] flex items-center justify-between gap-3 text-start cursor-pointer transition-colors"
          >
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)]">
                {L(
                  'Checklist Steps & Linked Record',
                  'Sous-tâches & Élément lié',
                  'الخطوات الفرعية والسجل المرتبط'
                )}
              </div>
              {!showAdvancedOptions && (
                <div className="t-cap text-[var(--text-2)] truncate mt-0.5">
                  {formatDisclosureSummary(
                    [
                      checklistDrafts.length > 0
                        ? `${checklistDrafts.length} ${L('steps', 'étapes', 'خطوات')}`
                        : null,
                      linkType ? linkLabel || linkType : null,
                    ],
                    L('Optional', 'Optionnel', 'اختياري')
                  )}
                </div>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${
                showAdvancedOptions ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showAdvancedOptions && (
            <div className="mt-3 flex flex-col gap-4">
              {/* Optional Subtask Checklist Steps */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="t-cap font-semibold text-[var(--muted)]">
                    {L('Checklist Steps (Optional)', 'Sous-tâches / Étapes', 'خطوات التحقق (اختياري)')}
                  </span>
                  <span className="t-cap text-[var(--muted)] tabular-nums">{checklistDrafts.length}</span>
                </div>
                {checklistDrafts.length > 0 && (
                  <div className="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
                    {checklistDrafts.map((step, idx) => (
                      <div
                        key={`${step}_${idx}`}
                        data-sq="ctl-sm"
                        className="px-2.5 py-1.5 bg-[var(--chip)] flex items-center justify-between gap-2"
                      >
                        <span className="t-cap text-[var(--ink)] truncate">
                          {idx + 1}. {step}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setChecklistDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 dark:text-rose-400 hover:opacity-80 cursor-pointer shrink-0"
                          aria-label={L('Remove step', 'Supprimer étape', 'حذف الخطوة')}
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
                      value={newStepInput}
                      onChange={setNewStepInput}
                      placeholder={L('Add a subtask step...', 'Ajouter une étape...', 'أضف خطوة فرعية...')}
                      height={36}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChecklistDraft();
                        }
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    tone="soft"
                    size="md"
                    leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={handleAddChecklistDraft}
                  >
                    {L('Add', 'Ajouter', 'إضافة')}
                  </Button>
                </div>
              </div>

              {/* Linked Record */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s2,8px)] pt-3 border-t border-[var(--atr-divider)]">
                <LabelSelect
                  label={L('Linked Record', 'Élément lié', 'سجل مرتبط')}
                  value={linkType}
                  onChange={setLinkType}
                  options={[
                    { value: '', label: L('None', 'Aucun', 'بدون ربط') },
                    ...compatibleLinks.map((l) => ({
                      value: l.linkType,
                      label: isAr ? l.labelAr : isFr ? l.labelFr : l.labelEn,
                    })),
                  ]}
                />
                {linkType && (
                  <LabelInput
                    label={L('Record Label / Ref', 'Référence liée', 'المرجع المرتبط')}
                    value={linkLabel}
                    onChange={setLinkLabel}
                    placeholder={L(
                      'e.g. INV-204 / Client name',
                      'Ex: FAC-204 / Nom client',
                      'مثال: مرجع الفاتورة أو العميل'
                    )}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-3.5 -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-between">
          <span className="t-cap text-[var(--text-3)] flex items-center gap-1.5">
            <Users size={18} strokeWidth={1.8} aria-hidden="true" />
            <Link2 size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{category}</span>
          </span>
          <div className="flex items-center gap-[var(--s2,8px)]">
            <Button type="button" tone="soft" size={40} onClick={closeQuickTaskModal}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" size="md" disabled={isReadOnly}>
              {editingTask
                ? L('Save Changes', 'Enregistrer', 'حفظ التعديلات')
                : L('Create Task', 'Créer la tâche', 'إنشاء المهمة')}
            </AtriumButton>
          </div>
        </div>
      </form>
    </Modal>
  );
};
