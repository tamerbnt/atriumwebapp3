import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button, Segmented } from '@/atrium/core';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
  KineticSlideOverInspector,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorNotesField,
  InspectorProgressBar,
  InspectorQuickActions,
  InspectorSection,
  InspectorWideButton,
  computeInitialsColor,
  extractInitials,
} from '../../ui/kinetic';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import { toAlgiersDateString } from '../../../utils/categoryContextRegistry';
import type { AtriumTask, StaffMember, TaskPriority, TaskStatus } from '../../../types/index';

export interface TaskSlideOverInspectorProps {
  isOpen: boolean;
  task: AtriumTask | null;
  allTasks: readonly AtriumTask[];
  staffList: readonly StaffMember[];
  openerElement?: HTMLElement | null;
  language: string;
  canJumpToLink: (task: AtriumTask) => boolean;
  onClose: () => void;
  onSelectTask: (task: AtriumTask) => void;
  onEditModal: (task: AtriumTask, openerEl?: HTMLElement | null) => void;
  onStatusChange: (task: AtriumTask, nextStatus: TaskStatus) => void;
  onPriorityChange: (task: AtriumTask, nextPriority: TaskPriority) => void;
  onToggleAssignee: (task: AtriumTask, staffId: string) => void;
  onClaimTask: (task: AtriumTask) => void;
  onUpdateNotes: (task: AtriumTask, notes: string) => void;
  onToggleChecklist: (task: AtriumTask, itemId: string) => void;
  onAddChecklistItem: (task: AtriumTask, label: string) => void;
  onRemoveChecklistItem: (task: AtriumTask, itemId: string) => void;
  onAddComment: (task: AtriumTask, body: string, mentionStaffId?: string) => Promise<void> | void;
  onJumpToLink: (task: AtriumTask) => void;
  onDelete: (task: AtriumTask) => void;
  onCopied?: (text: string) => void;
  isReadOnly?: boolean;
}

export const TaskSlideOverInspector: React.FC<TaskSlideOverInspectorProps> = React.memo(({
  isOpen,
  task,
  allTasks,
  staffList,
  openerElement,
  language,
  canJumpToLink,
  onClose,
  onSelectTask,
  onEditModal,
  onStatusChange,
  onPriorityChange,
  onToggleAssignee,
  onClaimTask,
  onUpdateNotes,
  onToggleChecklist,
  onAddChecklistItem,
  onRemoveChecklistItem,
  onAddComment,
  onJumpToLink,
  onDelete,
  onCopied,
  isReadOnly = false,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const [activeTab, setActiveTab] = useState<'overview' | 'checklist' | 'activity'>('overview');
  const [newStepLabel, setNewStepLabel] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [mentionId, setMentionId] = useState('');

  const activeStaff = useMemo(
    () => staffList.filter((s) => s.status !== 'frozen' && s.status !== 'terminated'),
    [staffList]
  );

  const statusText = (st: TaskStatus) => {
    switch (st) {
      case 'todo':
        return L('To Do', 'À faire', 'للإنجاز');
      case 'in_progress':
        return L('In Progress', 'En cours', 'قيد التنفيذ');
      case 'blocked':
        return L('Blocked', 'Bloquée', 'متوقفة');
      case 'waiting_external':
        return L('Waiting External', 'Attente tiers', 'انتظار');
      case 'in_review':
        return L('In Review', 'À valider', 'مراجعة');
      case 'done':
        return L('Done', 'Terminée', 'منجزة');
      case 'cancelled':
        return L('Cancelled', 'Annulée', 'ملغاة');
    }
  };

  const priorityText = (pr: TaskPriority) => {
    switch (pr) {
      case 'urgent':
        return L('Urgent', 'Urgente', 'عاجلة');
      case 'high':
        return L('High', 'Haute', 'عالية');
      case 'normal':
        return L('Normal', 'Normale', 'عادية');
      case 'low':
        return L('Low', 'Basse', 'منخفضة');
    }
  };

  const statusToneClass = (st?: TaskStatus) => {
    if (st === 'done') return 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
    if (st === 'blocked' || st === 'cancelled')
      return 'bg-[var(--danger-bg)] text-[var(--danger-fg)]';
    if (st === 'in_progress' || st === 'in_review')
      return 'bg-[var(--info-bg)] text-[var(--info-fg)]';
    return 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
  };

  const tabs = useMemo(
    () => [
      { id: 'overview', label: L('Overview & Team', 'Aperçu & Équipe', 'نظرة عامة') },
      { id: 'checklist', label: L('Subtasks', 'Sous-tâches', 'المهام الفرعية') },
      { id: 'activity', label: L('Comments & Log', 'Commentaires & Log', 'التعليقات والسجل') },
    ],
    [isAr, isFr]
  );

  const handleStepAdd = (e: React.FormEvent, item: AtriumTask) => {
    e.preventDefault();
    if (!newStepLabel.trim()) return;
    onAddChecklistItem(item, newStepLabel.trim());
    setNewStepLabel('');
  };

  const handleCommentSubmit = async (e: React.FormEvent, item: AtriumTask) => {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    await onAddComment(item, commentDraft.trim(), mentionId || undefined);
    setCommentDraft('');
    setMentionId('');
  };

  return (
    <KineticSlideOverInspector<AtriumTask>
      isOpen={isOpen}
      item={task}
      allItems={allTasks}
      keyExtractor={(t) => t.id}
      openerElement={openerElement}
      language={language}
      title={task?.title || ''}
      subtitle={
        task
          ? `${task.kind === 'routine_checklist' ? L('Routine', 'Routine', 'روتين') : L('Task', 'Tâche', 'مهمة')} · ${priorityText(task.priority)}`
          : ''
      }
      avatarText={extractInitials(task?.title || 'TK')}
      avatarColor={computeInitialsColor(task?.title || 'TK')}
      categoryLabel={task?.kind === 'routine_checklist' ? L('Routine Checklist', 'Routine quotidienne', 'روتين يومي') : L('Follow-up', 'Suivi & Opération', 'متابعة')}
      statusLabel={task ? statusText(task.status) : undefined}
      statusClassName={statusToneClass(task?.status)}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(tabId) => setActiveTab(tabId as 'overview' | 'checklist' | 'activity')}
      onClose={onClose}
      onSelectItem={onSelectTask}
      onDelete={isReadOnly ? undefined : onDelete}
      holdToDelete={!isReadOnly}
      deleteLabel={L('Hold to delete task', 'Maintenir pour supprimer', 'اضغط مطولاً للحذف')}
      renderBody={(item, currentTab, entranceEpoch) => {
        const doneCount = item.checklist.filter((c) => c.done).length;
        const totalSteps = item.checklist.length;
        const pct = totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : item.status === 'done' ? 100 : 0;
        const isOverdue = Boolean(
          item.dueAt &&
            item.status !== 'done' &&
            item.status !== 'cancelled' &&
            new Date(item.dueAt).getTime() < Date.now()
        );
        const assignedIds = new Set(item.assignees.map((a) => a.staffId));

        if (currentTab === 'checklist') {
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              <InspectorSection
                index={0}
                title={L('Checklist Progress', 'Progression des étapes', 'تقدم الخطوات')}
                action={
                  <span className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
                    {doneCount}/{totalSteps} ({pct}%)
                  </span>
                }
              >
                <InspectorCard className="!py-3 space-y-2">
                  <InspectorProgressBar
                    percent={pct}
                    tone={pct === 100 ? 'ok' : isOverdue ? 'danger' : 'accent'}
                    animateKey={`${item.id}_${entranceEpoch}_${doneCount}`}
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection
                index={1}
                title={L('Action Steps', 'Liste des sous-tâches', 'قائمة الخطوات')}
              >
                {!isReadOnly && (
                  <form onSubmit={(e) => handleStepAdd(e, item)} className="flex items-center gap-2">
                    <div className="flex-1">
                      <LabelInput
                        label=""
                        value={newStepLabel}
                        onChange={setNewStepLabel}
                        placeholder={L('New checklist step...', 'Ajouter une sous-tâche...', 'أضف خطوة جديدة...')}
                        height={38}
                      />
                    </div>
                    <AtriumButton type="submit" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
                      {L('Add', 'Ajouter', 'إضافة')}
                    </AtriumButton>
                  </form>
                )}

                {item.checklist.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`chk_empty_${item.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No subtasks yet', 'Aucune sous-tâche définie', 'لا توجد مهام فرعية')}
                      description={L(
                        'Break this task down into actionable steps above.',
                        'Découpez cette tâche en étapes vérifiables ci-dessus.',
                        'قسّم هذه المهمة إلى خطوات واضحة أعلاه.'
                      )}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <div className="flex flex-col gap-2">
                    {item.checklist.map((step) => (
                      <div
                        key={step.id}
                        data-sq="card"
                        data-sq-border="solid"
                        className="px-3 py-2.5 bg-[var(--card)] flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => {
                            if (!isReadOnly) onToggleChecklist(item, step.id);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-start cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <span
                            className={`w-5 h-5 rounded-md grid place-items-center shrink-0 border transition-colors ${
                              step.done
                                ? 'bg-[var(--ok-bg)] border-[var(--ok-fg)]/40 text-[var(--ok-fg)]'
                                : 'border-[var(--atr-divider)] bg-[var(--chip)] text-transparent'
                            }`}
                          >
                            <Check size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span
                            className={`t-small truncate ${
                              step.done
                                ? 'line-through text-[var(--muted)]'
                                : 'text-[var(--ink)]'
                            }`}
                          >
                            {step.label}
                          </span>
                        </button>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => onRemoveChecklistItem(item, step.id)}
                            className="text-[var(--text-3)] hover:text-[var(--atr-danger)] cursor-pointer shrink-0 p-1"
                            aria-label={L('Remove subtask', 'Supprimer étape', 'حذف الخطوة')}
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </InspectorSection>
            </div>
          );
        }

        if (currentTab === 'activity') {
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              <InspectorSection
                index={0}
                title={L('Team Comments & @Mentions', 'Commentaires & @Mentions', 'التعليقات والإشارات')}
              >
                {!isReadOnly && (
                  <form
                    onSubmit={(e) => void handleCommentSubmit(e, item)}
                    className="flex flex-col gap-2 p-3 rounded-[var(--r-card,16px)] bg-[var(--chip)]"
                  >
                    <LabelInput
                      label=""
                      value={commentDraft}
                      onChange={setCommentDraft}
                      placeholder={L('Write an update or @mention...', 'Écrire une note ou un suivi...', 'اكتب تعليقاً أو متابعة...')}
                      height={38}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1">
                        <LabelSelect
                          label=""
                          value={mentionId}
                          onChange={setMentionId}
                          options={[
                            { value: '', label: L('@Mention staff (optional)', '@Mentionner (optionnel)', 'إشارة لموظف') },
                            ...activeStaff.map((s) => ({
                              value: s.id,
                              label: `@${s.fullName}`,
                            })),
                          ]}
                        />
                      </div>
                      <AtriumButton type="submit" size="sm" icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}>
                        {L('Post', 'Publier', 'إرسال')}
                      </AtriumButton>
                    </div>
                  </form>
                )}

                {item.comments.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`cmt_empty_${item.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<MessageSquare size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No comments yet', 'Aucun commentaire', 'لا توجد تعليقات')}
                      description={L(
                        'Start a conversation or notify teammates with @mentions.',
                        'Échangez avec votre équipe ou mentionnez un collaborateur.',
                        'ابدأ نقاشاً أو وجّه إشعاراً لأحد الزملاء.'
                      )}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {item.comments.map((c, idx) => {
                      const author =
                        staffList.find((s) => s.id === c.staffId)?.fullName ||
                        c.staffName ||
                        L('Team Member', 'Membre équipe', 'عضو الفريق');
                      return (
                        <InspectorListItem
                          key={c.id}
                          title={author}
                          subtitle={c.body}
                          metaRight={new Date(c.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          isLast={idx === item.comments.length - 1}
                        />
                      );
                    })}
                  </InspectorCard>
                )}
              </InspectorSection>

              <InspectorSection
                index={1}
                title={L('Immutable Audit Trail', 'Historique d’activité', 'سجل التغييرات')}
              >
                {item.activity.length === 0 ? (
                  <EmptyState
                    variant="compact"
                    icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={L('No activity recorded', 'Aucune activité enregistrée', 'لا يوجد سجل')}
                  />
                ) : (
                  <InspectorCard>
                    {item.activity.slice(0, 10).map((act, idx) => {
                      const actor =
                        staffList.find((s) => s.id === act.actorStaffId)?.fullName ||
                        act.actorName ||
                        L('System', 'Système', 'النظام');
                      return (
                        <InspectorListItem
                          key={act.id}
                          title={act.eventType.replace(/_/g, ' ')}
                          subtitle={actor}
                          metaRight={new Date(act.createdAt).toLocaleDateString()}
                          isLast={idx === Math.min(9, item.activity.length - 1)}
                        />
                      );
                    })}
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }

        // OVERVIEW & TEAM TAB
        return (
          <div className="flex flex-col gap-[var(--s4,16px)]">
            {!isReadOnly && (
              <InspectorQuickActions
                actions={[
                  {
                    id: 'toggle-done',
                    label:
                      item.status === 'done'
                        ? L('Reopen Task', 'Réouvrir', 'إعادة فتح')
                        : L('Mark Done', 'Terminer', 'إنجاز'),
                    icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: item.status !== 'done',
                    onClick: () => onStatusChange(item, item.status === 'done' ? 'todo' : 'done'),
                  },
                  {
                    id: 'edit-full',
                    label: L('Full Edit', 'Modifier', 'تعديل كامل'),
                    icon: <Pencil size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: (e) => onEditModal(item, e.currentTarget),
                  },
                  item.assignees.length === 0
                    ? {
                        id: 'claim',
                        label: L('Claim Pool', 'Prendre', 'استلام'),
                        icon: <UserPlus size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => onClaimTask(item),
                      }
                    : {
                        id: 'block',
                        label: L('Block', 'Bloquer', 'تعليق'),
                        icon: <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => onStatusChange(item, 'blocked'),
                      },
                  ...(canJumpToLink(item)
                    ? [
                        {
                          id: 'open-link',
                          label: L('Open Record', 'Dossier lié', 'فتح السجل'),
                          icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                          onClick: () => onJumpToLink(item),
                        },
                      ]
                    : []),
                ]}
              />
            )}

            {item.blockedReason && item.status === 'blocked' && (
              <div
                data-sq="card"
                data-sq-border="solid"
                className="p-3 bg-[var(--danger-bg)] [--sq-stroke:var(--danger-bdr)] text-[var(--danger-fg)] t-small flex items-start gap-2"
              >
                <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{L('Blocked Reason', 'Motif du blocage', 'سبب التوقف')}</div>
                  <div>{item.blockedReason}</div>
                </div>
              </div>
            )}

            <InspectorSection
              index={1}
              title={L('Status & Priority', 'Statut & Priorité', 'الحالة والأولوية')}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <LabelSelect
                  label={L('Status', 'Statut', 'الحالة')}
                  value={item.status}
                  disabled={isReadOnly}
                  onChange={(val) => {
                    if (!isReadOnly) onStatusChange(item, val as TaskStatus);
                  }}
                  options={(
                    ['todo', 'in_progress', 'blocked', 'waiting_external', 'in_review', 'done', 'cancelled'] as TaskStatus[]
                  ).map((st) => ({
                    value: st,
                    label: statusText(st),
                  }))}
                />
                <LabelSelect
                  label={L('Priority', 'Priorité', 'الأولوية')}
                  value={item.priority}
                  disabled={isReadOnly}
                  onChange={(val) => {
                    if (!isReadOnly) onPriorityChange(item, val as TaskPriority);
                  }}
                  options={[
                    { value: 'low', label: priorityText('low') },
                    { value: 'normal', label: priorityText('normal') },
                    { value: 'high', label: priorityText('high') },
                    { value: 'urgent', label: priorityText('urgent') },
                  ]}
                />
              </div>
            </InspectorSection>

            <InspectorSection
              index={2}
              title={L('Schedule & Context', 'Échéance & Contexte', 'الموعد والسياق')}
            >
              <InspectorCard>
                <InspectorKeyValue
                  icon={<Calendar size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Due Date', 'Échéance', 'تاريخ الاستحقاق')}
                  value={
                    item.dueAt
                      ? `${toAlgiersDateString(new Date(item.dueAt))} · ${new Date(item.dueAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : L('No deadline', 'Sans échéance', 'بدون موعد')
                  }
                  tone={isOverdue ? 'danger' : 'default'}
                />
                <InspectorKeyValue
                  icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Assignment Mode', 'Mode', 'طريقة الإسناد')}
                  value={
                    item.shiftAssignmentMode === 'team_pool'
                      ? L('Team Pool', 'Pool équipe', 'متاح للفريق')
                      : item.shiftAssignmentMode === 'on_shift_role'
                      ? L('On-Shift', 'En service', 'المناوبة')
                      : L('Direct Multi-Staff', 'Nominatif', 'محدد')
                  }
                />
                <InspectorKeyValue
                  icon={<Link2 size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Linked Record', 'Référence liée', 'السجل المرتبط')}
                  value={item.linkLabel || item.linkType || L('None', 'Aucun', 'لا يوجد')}
                  copyText={item.linkLabel || item.linkId || undefined}
                  onCopied={onCopied}
                  isLast
                />
              </InspectorCard>
            </InspectorSection>

            <InspectorSection
              index={3}
              title={L('Assigned Team (Multi-Staff)', 'Équipe assignée (Multi-membres)', 'الفريق المكلف')}
              action={
                <span className="px-2 py-0.5 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap font-bold tabular-nums">
                  {assignedIds.size}
                </span>
              }
            >
              {activeStaff.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={L('No active staff', 'Aucun personnel actif', 'لا يوجد موظفون')}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeStaff.map((member) => {
                    const isAssigned = assignedIds.has(member.id);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        disabled={isReadOnly}
                        data-no-liquid="true"
                        data-sq="ctl-sm"
                        data-sq-border="solid"
                        onClick={() => {
                          if (!isReadOnly) onToggleAssignee(item, member.id);
                        }}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                          isAssigned
                            ? 'bg-[var(--card)] [--sq-stroke:var(--pri)] text-[var(--ink)]'
                            : 'bg-[var(--chip)] [--sq-stroke:var(--line)] text-[var(--muted)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="t-small font-semibold truncate">{member.fullName}</div>
                          <div className="t-cap text-[var(--muted)] truncate">{member.role}</div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md grid place-items-center shrink-0 border ${
                            isAssigned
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
              )}
            </InspectorSection>

            <InspectorSection
              index={4}
              title={L('Notes & Instructions', 'Notes & Instructions', 'الملاحظات والتعليمات')}
            >
              <InspectorNotesField
                value={item.description || ''}
                onSave={(next) => {
                  if (!isReadOnly) onUpdateNotes(item, next);
                }}
                placeholder={L(
                  'Add task notes or execution instructions…',
                  'Ajouter des précisions pour l’équipe…',
                  'أضف ملاحظات أو تعليمات للفريق…'
                )}
              />
            </InspectorSection>

            {!isReadOnly && (
              <InspectorWideButton
                label={L('Edit All Task Fields', 'Ouvrir l’éditeur complet', 'فتح التعديل الكامل')}
                icon={<Pencil size={16} strokeWidth={2} aria-hidden="true" />}
                tone="dark"
                onClick={() => onEditModal(item)}
              />
            )}
          </div>
        );
      }}
    />
  );
});

TaskSlideOverInspector.displayName = 'TaskSlideOverInspector';
