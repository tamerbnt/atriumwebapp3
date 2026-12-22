import React, { useEffect, useMemo, useState } from 'react';
import { GitMerge, AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { LabelInput } from '../../ui/LabelInput';
import { Button } from '@/atrium/core';
import { planPartyMerge } from '../../../utils/crmPartyEngine';
import type { CrmParty } from '../../../types/index';
import {
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentCrmPartyLinksFromState,
  selectCurrentCrmPartyNotesFromState,
  selectCurrentCrmFollowUpTasksFromState,
  selectCurrentCrmCommunicationLogsFromState,
} from '../../../services/store';

export interface CrmPartyMergeModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceParty: CrmParty | null;
  targetParty: CrmParty | null;
  onMerged?: (targetPartyId: string) => void;
}

export const CrmPartyMergeModal: React.FC<CrmPartyMergeModalProps> = ({
  isOpen,
  onClose,
  sourceParty,
  targetParty,
  onMerged,
}) => {
  const { language, links, notes, tasks, comms } = useAtriumSelector(
    (s) => ({
      language: s.language,
      links: selectCurrentCrmPartyLinksFromState(s),
      notes: selectCurrentCrmPartyNotesFromState(s),
      tasks: selectCurrentCrmFollowUpTasksFromState(s),
      comms: selectCurrentCrmCommunicationLogsFromState(s),
    }),
    shallowEqualObjects
  );
  const { mergeCrmParties } = useAtriumActions();
  const [reason, setReason] = useState('Duplicate contact merged');
  const [swapped, setSwapped] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setReason('Duplicate contact merged');
    setSwapped(false);
    setIsSubmitting(false);
  }, [isOpen]);

  const effectiveSource = swapped ? targetParty : sourceParty;
  const effectiveTarget = swapped ? sourceParty : targetParty;

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const plan = useMemo(() => {
    if (!effectiveSource || !effectiveTarget) return null;
    return planPartyMerge(effectiveSource, effectiveTarget, {
      links,
      notes,
      tasks,
      comms,
    });
  }, [effectiveSource, effectiveTarget, links, notes, tasks, comms]);

  const handleConfirm = () => {
    if (isSubmitting || !effectiveSource || !effectiveTarget) return;
    setIsSubmitting(true);
    try {
      const res = mergeCrmParties(effectiveSource.id, effectiveTarget.id, reason);
      if (res.ok) {
        onMerged?.(effectiveTarget.id);
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen && Boolean(effectiveSource && effectiveTarget)}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      dir={isAr ? 'rtl' : 'ltr'}
      ariaLabel={L('Merge duplicate CRM parties', 'Fusionner les fiches doublons', 'دمج ملفات العملاء المكررة')}
    >
      {effectiveSource && effectiveTarget && plan && (
        <div
          data-testid="crm-merge-modal"
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] text-[var(--ink)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="shrink-0 flex items-center justify-between gap-[var(--s3,12px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-[var(--card-head-gap,12px)] min-w-0">
              <div
                data-sq="tile"
                className="w-[var(--tile-md,40px)] h-[var(--tile-md,40px)] bg-[var(--atr-hl)] text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] grid place-items-center shrink-0"
              >
                <GitMerge size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-dialog text-[var(--ink)] truncate m-0">
                {L('Merge Duplicate Contacts', 'Fusionner deux fiches tiers', 'دمج ملفين مكررين')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full bg-[var(--chip)] text-[var(--ink)] hover:bg-[var(--hover)] grid place-items-center cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-[var(--modal-pad,24px)] flex flex-col gap-[var(--s4,16px)]">
            <div className="flex flex-col gap-[var(--s2,8px)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
                <div className="p-[var(--s3,12px)] rounded-2xl bg-rose-500/12 border border-rose-500/25">
                  <span className="t-cap uppercase font-semibold text-[var(--atr-danger)] block mb-1">
                    {L('Source (Archived)', 'Source (Archivée)', 'المصدر (مؤرشف)')}
                  </span>
                  <div className="font-semibold t-body text-[var(--ink)] truncate">{effectiveSource.displayName}</div>
                  <div className="t-small text-[var(--muted)] tabular-nums">
                    {effectiveSource.phoneE164 || effectiveSource.phoneRaw || '—'}
                  </div>
                  <div className="t-small text-[var(--muted)] truncate">
                    {effectiveSource.email || effectiveSource.nif || '—'}
                  </div>
                </div>

                <div className="p-[var(--s3,12px)] rounded-2xl bg-[var(--ok-bg)] border border-emerald-500/25">
                  <span className="t-cap uppercase font-semibold text-[var(--ok-fg)] block mb-1">
                    {L('Target (Primary)', 'Cible (Principale)', 'الهدف (الرئيسي)')}
                  </span>
                  <div className="font-semibold t-body text-[var(--ink)] truncate">{effectiveTarget.displayName}</div>
                  <div className="t-small text-[var(--muted)] tabular-nums">
                    {effectiveTarget.phoneE164 || effectiveTarget.phoneRaw || '—'}
                  </div>
                  <div className="t-small text-[var(--muted)] truncate">
                    {effectiveTarget.email || effectiveTarget.nif || '—'}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSwapped((v) => !v)}
                  className="t-small font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] hover:underline cursor-pointer"
                >
                  {L('Swap source / target', 'Inverser source / cible', 'تبديل المصدر والهدف')}
                </button>
              </div>
            </div>

            <div data-sq="panel" className="p-[var(--s3,12px)] bg-[var(--pod)] grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">{plan.linksMovedCount}</div>
                <div className="t-cap text-[var(--muted)]">{L('Links', 'Liens', 'روابط')}</div>
              </div>
              <div>
                <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">{plan.notesMovedCount}</div>
                <div className="t-cap text-[var(--muted)]">{L('Notes', 'Notes', 'ملاحظات')}</div>
              </div>
              <div>
                <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">{plan.tasksMovedCount}</div>
                <div className="t-cap text-[var(--muted)]">{L('Tasks', 'Tâches', 'مهام')}</div>
              </div>
              <div>
                <div className="t-kpi-s font-bold tabular-nums text-[var(--ink)]">{plan.commsMovedCount}</div>
                <div className="t-cap text-[var(--muted)]">{L('Messages', 'Messages', 'رسائل')}</div>
              </div>
            </div>

            {plan.mergedTarget.optOutAll && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[var(--ink)] t-small">
                <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)]"><ShieldAlert size={18} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {L(
                    'Opt-out preferences are strictly preserved on the merged profile.',
                    'Le refus de prospection (opt-out) de l’une des fiches est conservé sur la fiche fusionnée.',
                    'يتم الحفاظ على تفضيلات رفض الرسائل بعد الدمج.'
                  )}
                </span>
              </div>
            )}

            <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
              <LabelInput
                field="crmMergeReason"
                label={L('Audit Reason', 'Motif de fusion (audit)', 'سبب الدمج (التدقيق)')}
                value={reason}
                onChange={setReason}
                height={40}
              />
              <div className="flex items-center gap-2 t-cap text-[var(--muted)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><AlertTriangle size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {L(
                    'An immutable audit log entry is recorded for this merge.',
                    'Une trace d’audit immuable est enregistrée pour cette fusion.',
                    'يتم تسجيل سجل تدقيق غير قابل للتعديل لهذه العملية.'
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-[var(--modal-pad,24px)] py-[var(--s4,16px)] border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex justify-end gap-[var(--s3,12px)]">
            <Button type="button" tone="soft" size={40} onClick={onClose}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={40}
              data-testid="crm-confirm-merge-btn"
              disabled={isSubmitting}
              onClick={handleConfirm}
            >
              {L('Confirm Merge', 'Confirmer la fusion', 'تأكيد الدمج')}
            </Button>
          </div>
        </div>
      )}
    </KineticModalShell>
  );
};
