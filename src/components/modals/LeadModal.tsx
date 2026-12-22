import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  selectCurrentBranchFromState,
  selectCurrentPlansFromState,
  selectTerminologyFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../services/store';
import type { RegistrationLead } from '../../types/index';
import { Modal } from '../ui/Modal';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { LabelTextarea } from '../ui/LabelTextarea';
import { Button } from '@/atrium/core';
import { t } from '../../utils/i18n';
import { formatMoney } from '../../utils/rules';
import { useBusinessCurrency } from '../../hooks/useIsReadOnlyAuditor';
import { formatDisclosureSummary } from '../../utils/modalDisclosure';

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  leadToEdit?: RegistrationLead | null;
}

export const LeadModal: React.FC<LeadModalProps> = ({ isOpen, onClose, leadToEdit }) => {
  const { addLead, updateLead } = useAtriumActions();
  const currency = useBusinessCurrency();
  const { plans, terminology, language, networkMode } = useAtriumSelector(
    (s) => ({
      plans: selectCurrentPlansFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      terminology: selectTerminologyFromState(s),
      language: s.language,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [source, setSource] = useState('Walk-in');
  const [preferredPlanId, setPreferredPlanId] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (leadToEdit) {
      setFullName(leadToEdit.fullName || '');
      setEmail(leadToEdit.email || '');
      setPhoneNumber(leadToEdit.phoneNumber || '');
      setSource(leadToEdit.source || 'Walk-in');
      setPreferredPlanId(leadToEdit.preferredPlanId || '');
      setNotes(leadToEdit.notes || '');
      setShowNotes(Boolean(leadToEdit.notes));
    } else {
      setFullName('');
      setEmail('');
      setPhoneNumber('');
      setSource('Walk-in');
      setPreferredPlanId('');
      setNotes('');
      setShowNotes(false);
    }
  }, [isOpen, leadToEdit]);

  const notesSummary = formatDisclosureSummary(
    [notes.trim() ? (language === 'ar' ? 'ملاحظات' : language === 'fr' ? 'Notes' : 'Notes') : ''],
    language === 'ar' ? 'اختياري' : language === 'fr' ? 'Optionnel' : 'Optional'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const plan = plans.find((p) => p.id === preferredPlanId);

    if (leadToEdit) {
      updateLead(leadToEdit.id, {
        fullName: fullName.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim(),
        source,
        preferredPlanId: plan?.id || undefined,
        preferredPlanName: plan?.name || undefined,
        notes: notes.trim(),
      });
    } else {
      const fallbackPlan = plan || plans[0];
      addLead({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim(),
        source,
        status: 'Pending',
        preferredPlanId: fallbackPlan?.id,
        preferredPlanName: fallbackPlan?.name,
        preferredStartDate: new Date().toISOString().split('T')[0],
        notes: notes.trim(),
      });
    }

    onClose();
    setFullName('');
    setEmail('');
    setPhoneNumber('');
    setNotes('');
    setShowNotes(false);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={
        leadToEdit
          ? language === 'ar'
            ? 'تعديل طلب التسجيل'
            : language === 'fr'
            ? 'Modifier le prospect'
            : 'Edit Registration Lead'
          : t('reg_add_lead', language)
      }
      maxWidth="md"
    >
      <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSubmit} className="flex flex-col gap-[var(--s4)]">
        <div className="space-y-[var(--s3)]">
          <LabelInput
            field="Prospect Name"
            label={`${t('modal_name', language)} *`}
            value={fullName}
            onChange={setFullName}
            width="100%"
            height={40}
            corner={12}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
            <LabelInput
              field="Phone Number"
              label={`${t('modal_phone', language)} *`}
              type="tel"
              value={phoneNumber}
              onChange={setPhoneNumber}
              width="100%"
              height={40}
              corner={12}
              required
            />

            <LabelInput
              field="Email"
              label={t('modal_email', language)}
              type="email"
              value={email}
              onChange={setEmail}
              width="100%"
              height={40}
              corner={12}
            />
          </div>
        </div>

        <div className="pt-[var(--s3)] border-t border-[var(--atr-divider)] grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3)]">
          <LabelSelect
            field="InterestedPlan"
            label={`${terminology.plan}`}
            value={preferredPlanId}
            onChange={setPreferredPlanId}
            options={[
              { value: '', label: language === 'ar' ? 'غير محدد / استفسار عام' : language === 'fr' ? 'Indécis / Renseignement' : 'Undecided / Inquiry' },
              ...plans.map((p) => {
                const rawPrice = (p as any).price;
                const priceNum = Number(typeof rawPrice === 'number' ? rawPrice : rawPrice?.amount ?? 0);
                return {
                  value: p.id,
                  label: p.name,
                  sublabel: `${p.durationDays != null ? `${p.durationDays} ${language === 'ar' ? 'يوم' : language === 'fr' ? 'jours' : 'days'}` : '—'} · ${formatMoney(priceNum, currency)}`,
                };
              }),
            ]}
            width="100%"
            height={40}
            corner={12}
          />

          <LabelSelect
            field="AcquisitionSource"
            label={language === 'ar' ? 'مصدر الاستقطاب' : language === 'fr' ? 'Canal d\'acquisition' : 'Acquisition Source'}
            value={source}
            onChange={setSource}
            options={[
              { value: 'Walk-in', label: language === 'ar' ? 'زيارة مباشرة' : language === 'fr' ? 'Visite directe' : 'Walk-in Visit' },
              { value: 'Instagram', label: 'Instagram' },
              { value: 'Facebook', label: 'Facebook' },
              { value: 'Friend Referral', label: language === 'ar' ? 'توصية صديق' : language === 'fr' ? 'Recommandation' : 'Friend Referral' },
              { value: 'Website Form', label: language === 'ar' ? 'استمارة إلكترونية' : language === 'fr' ? 'Site web' : 'Online Form' },
            ]}
            width="100%"
            height={40}
            corner={12}
          />
        </div>

        <div className="pt-[var(--s3)] border-t border-[var(--atr-divider)]">
          <button
            type="button"
            aria-expanded={showNotes}
            onClick={() => setShowNotes((prev) => !prev)}
            className="w-full flex items-center justify-between gap-[var(--s3)] text-start py-[var(--s1)] cursor-pointer group"
          >
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)] group-hover:text-[var(--brand-text)] transition-colors">
                {t('modal_notes', language)}
              </div>
              {!showNotes && (
                <div className="t-cap text-[var(--muted)] truncate">{notesSummary}</div>
              )}
            </div>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${showNotes ? 'rotate-180' : ''}`}
            />
          </button>

          {showNotes && (
            <div className="pt-[var(--s2)]">
              <LabelTextarea
                field="Notes"
                label={t('modal_notes', language)}
                value={notes}
                onChange={setNotes}
                rows={2}
                placeholder={
                  language === 'ar'
                    ? 'أهداف المشترك، تفضيلات الحصص، رغبة في حصة تجريبية...'
                    : language === 'fr'
                    ? 'Objectifs du prospect, créneaux souhaités, demande de séance d\'essai...'
                    : 'Class preferences, goals, free trial session requested...'
                }
              />
            </div>
          )}
        </div>

        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s3)]">
          <Button
            type="button"
            tone="soft"
            onClick={onClose}
          >
            {t('action_cancel', language)}
          </Button>
          <Button type="submit" tone="accent">
            {t('action_save', language)}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
