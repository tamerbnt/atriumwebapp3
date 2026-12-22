import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FilePlus2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldBan,
  StickyNote,
  Ticket,
  Trash2,
  Wallet,
} from 'lucide-react';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { useDeferredTabHydration } from '../../../hooks/useTabTransition';
import {
  normalizeAlgerianPhoneForCrm,
  renderCrmTemplate,
} from '../../../utils/crmPartyEngine';
import {
  computeWalletAvailableBalances,
  isRegulatedRewardCategory,
  isRewardsActiveForBusiness,
} from '../../../utils/rewardsEngine';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import type {
  CrmChannel,
  CrmCommunicationLog,
  CrmFollowUpTask,
  CrmLinkEntityType,
  CrmParty,
  CrmPartyNote,
  CrmRelationshipKind,
  CrmTaskChannel,
  SupportedLanguage as Language,
} from '../../../types/index';
import {
  useAtriumActions,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentCrmPartiesFromState,
  selectCurrentCrmMessageTemplatesFromState,
  selectCurrentCrmPartyRelationshipsFromState,
  selectCurrentCrmWalletEntriesFromState,
  selectCurrentPlatformAttachmentsFromState,
  selectCurrentPlatformCustomFieldsFromState,
  selectCurrentBusinessFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentRewardWalletsFromState,
  selectCurrentRewardLedgerEntriesFromState,
  selectCurrentRewardVouchersFromState,
  selectCurrentRewardTiersFromState,
  selectCurrentRewardProgramsFromState,
} from '../../../services/store';
import { SendEmailSidePanel } from '../messaging/SendEmailSidePanel';
import { ClickToWhatsAppButton } from '../messaging/ClickToWhatsAppButton';

export type CrmSecondarySubView = 'tasks' | 'comms' | 'vault';

interface GatewayProviderStatus {
  whatsapp: boolean;
  email: boolean;
}

export interface Customer360SecondaryTabsProps {
  subView: CrmSecondarySubView;
  activeParty: CrmParty;
  sourceVertical: string;
  entityType: CrmLinkEntityType;
  entityId: string;
  displayName: string;
  phoneNorm: ReturnType<typeof normalizeAlgerianPhoneForCrm>;
  language: Language;
  partyNotes: CrmPartyNote[];
  partyTasks: CrmFollowUpTask[];
  partyComms: CrmCommunicationLog[];
}

const Customer360TasksTab: React.FC<{
  activeParty: CrmParty;
  sourceVertical: string;
  language: Language;
  partyNotes: CrmPartyNote[];
  partyTasks: CrmFollowUpTask[];
}> = ({ activeParty, sourceVertical, language, partyNotes, partyTasks }) => {
  const { addCrmPartyNote, upsertCrmFollowUpTask, completeCrmFollowUpTask } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [noteType, setNoteType] = useState<CrmPartyNote['noteType']>('note');
  const [noteBody, setNoteBody] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskChannel, setTaskChannel] = useState<CrmTaskChannel>('call');
  const [taskDueAt, setTaskDueAt] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  );

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
        <h4 className="m-0 font-semibold t-label flex items-center gap-2">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><StickyNote size={20} strokeWidth={1.8} aria-hidden="true" /></span>
          {L('Add Note / Call Log', 'Ajouter une note / compte-rendu', 'إضافة ملاحظة / مكالمة')}
        </h4>
        <LabelSelect
          field="crmNoteType"
          label={L('Type', 'Type', 'النوع')}
          value={noteType}
          onChange={(v) => setNoteType(v as CrmPartyNote['noteType'])}
          options={[
            { value: 'note', label: L('Note', 'Note interne', 'ملاحظة') },
            { value: 'call', label: L('Phone Call', 'Appel téléphonique', 'مكالمة') },
            { value: 'visit', label: L('Visit', 'Visite', 'زيارة') },
            { value: 'incident', label: L('Incident', 'Incident', 'مشكلة') },
          ]}
        />
        <LabelTextarea
          field="crmNoteBody"
          label={L('Details', 'Contenu', 'التفاصيل')}
          value={noteBody}
          onChange={setNoteBody}
          rows={2}
        />
        <Button
          type="button"
          tone="soft"
          size={36}
          disabled={!noteBody.trim()}
          onClick={() => {
            if (!noteBody.trim()) return;
            addCrmPartyNote({
              partyId: activeParty.id,
              noteType,
              body: noteBody,
              sourceVertical,
            });
            setNoteBody('');
          }}
        >
          {L('Save Note', 'Enregistrer la note', 'حفظ الملاحظة')}
        </Button>
      </div>

      <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
        <h4 className="m-0 font-semibold t-label flex items-center gap-2">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
          {L('Schedule Follow-Up Task', 'Planifier une relance', 'جدولة مهمة متابعة')}
        </h4>
        <LabelInput
          field="crmTaskTitle"
          label={L('Follow-up title', 'Objet de la relance', 'عنوان المتابعة')}
          value={taskTitle}
          onChange={setTaskTitle}
        />
        <div className="grid grid-cols-2 gap-2">
          <LabelSelect
            field="crmTaskChannel"
            label={L('Channel', 'Canal', 'القناة')}
            value={taskChannel}
            onChange={(v) => setTaskChannel(v as CrmTaskChannel)}
            options={[
              { value: 'call', label: L('Call', 'Appel', 'مكالمة') },
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'email', label: 'Email' },
              { value: 'in_app', label: L('In-App', 'Interne', 'تنبيه داخلي') },
            ]}
          />
          <LabelInput
            field="crmTaskDue"
            type="date"
            label={L('Due date', 'Échéance', 'تاريخ الاستحقاق')}
            value={taskDueAt}
            onChange={setTaskDueAt}
          />
        </div>
        <Button
          type="button"
          tone="accent"
          size={36}
          disabled={!taskTitle.trim()}
          onClick={() => {
            if (!taskTitle.trim()) return;
            upsertCrmFollowUpTask({
              partyId: activeParty.id,
              title: taskTitle,
              channel: taskChannel,
              dueAt: new Date(taskDueAt || Date.now()).toISOString(),
            });
            setTaskTitle('');
          }}
        >
          {L('Create Task', 'Créer la tâche', 'إنشاء المهمة')}
        </Button>

        {partyTasks.length > 0 && (
          <div className="pt-2 space-y-2 border-t border-[var(--line)]">
            {partyTasks.map((task) => (
              <div
                key={task.id}
                className="atr-cv-auto flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)] t-small"
              >
                <div className="min-w-0">
                  <div className={task.status === 'done' ? 'line-through opacity-60 font-medium' : 'font-medium'}>
                    {task.title}
                  </div>
                  <div className="t-cap text-[var(--muted)] tabular-nums">
                    {task.channel} · {task.dueAt.slice(0, 10)} · {task.status}
                  </div>
                </div>
                {task.status !== 'done' && (
                  <Button
                    type="button"
                    tone="soft"
                    size={28}
                    leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => completeCrmFollowUpTask(task.id, 'done')}
                  >
                    {L('Done', 'Fait', 'تم')}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {partyNotes.length > 0 && (
          <div className="pt-2 space-y-1.5 border-t border-[var(--line)]">
            {partyNotes.slice(0, 6).map((n) => (
              <div key={n.id} className="atr-cv-auto t-small px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)]">
                <div className="t-cap font-semibold text-[var(--muted)]">
                  {n.noteType.toUpperCase()} · {n.authorName} · {n.createdAt.slice(0, 10)}
                </div>
                <div>{n.body}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const Customer360CommsTab: React.FC<{
  activeParty: CrmParty;
  displayName: string;
  phoneNorm: ReturnType<typeof normalizeAlgerianPhoneForCrm>;
  language: Language;
  partyComms: CrmCommunicationLog[];
}> = ({ activeParty, displayName, phoneNorm, language, partyComms }) => {
  const { templates, currentBusiness, staffMembers, currentUser, account } = useAtriumSelector(
    (s) => ({
      templates: selectCurrentCrmMessageTemplatesFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      staffMembers: s.staff || [],
      currentUser: s.currentUser,
      account: s.account,
    }),
    shallowEqualObjects
  );
  const {
    upsertCrmMessageTemplate,
    retryCrmCommunication,
    getApiAuthHeaders,
  } = useAtriumActions();

  const staffNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of staffMembers) {
      if (st?.id && st?.fullName) map.set(st.id, st.fullName);
    }
    if (currentUser?.id && currentUser?.fullName) {
      map.set(currentUser.id, currentUser.fullName);
    }
    if (account?.id && account?.fullName) {
      map.set(account.id, account.fullName);
    }
    return map;
  }, [staffMembers, currentUser, account]);

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const hydrated = useDeferredTabHydration('comms', true);

  const [gatewayStatus, setGatewayStatus] = useState<GatewayProviderStatus>({
    whatsapp: false,
    email: false,
  });
  const [isEmailPanelOpen, setIsEmailPanelOpen] = useState(false);

  const [selectedTplId, setSelectedTplId] = useState<string>('');
  const [commChannel, setCommChannel] = useState<CrmChannel>('whatsapp');
  const [commLang, setCommLang] = useState<'en' | 'fr' | 'ar'>(
    isAr ? 'ar' : isEn ? 'en' : 'fr'
  );
  const [varDocNumber, setVarDocNumber] = useState('');
  const [varAmount, setVarAmount] = useState('');
  const [varDueDate, setVarDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [allowMissingVars, setAllowMissingVars] = useState(false);

  const [showTplForm, setShowTplForm] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplChannel, setTplChannel] = useState<CrmChannel>('whatsapp');
  const [tplBodyFr, setTplBodyFr] = useState('Bonjour {{name}}, votre dossier {{doc_number}} est prêt.');
  const [tplBodyAr, setTplBodyAr] = useState('مرحباً {{name}}، ملفكم {{doc_number}} جاهز.');
  const [tplBodyEn, setTplBodyEn] = useState('Hello {{name}}, your file {{doc_number}} is ready.');

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    let active = true;
    (async () => {
      try {
        const headers = await getApiAuthHeaders();
        const res = await fetch(
          `/api/email/availability?businessId=${encodeURIComponent(activeParty.businessId || 'default')}`,
          { headers }
        );
        const data = res.ok ? await res.json() : null;
        if (!active || !data) return;
        setGatewayStatus({
          whatsapp: true,
          email: Boolean(data.connected),
        });
      } catch {
        // Ignore offline/network probe failure
      }
    })();
    return () => {
      active = false;
    };
  }, [activeParty.businessId, getApiAuthHeaders]);

  useEffect(() => {
    if (!selectedTplId && templates.length > 0) {
      setSelectedTplId(templates[0].id);
      setCommChannel(templates[0].channel);
    }
  }, [selectedTplId, templates]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTplId) || templates[0],
    [templates, selectedTplId]
  );

  const templateVariables = useMemo(
    () => ({
      name: activeParty?.displayName || displayName,
      doc_number: varDocNumber.trim(),
      amount: varAmount.trim(),
      due_date: varDueDate.trim(),
      business_name: currentBusiness?.name || 'Atrium',
      phone: currentBusiness?.phone || activeParty?.phoneE164 || '',
    }),
    [activeParty, displayName, varDocNumber, varAmount, varDueDate, currentBusiness]
  );

  const previewRender = useMemo(() => {
    if (!selectedTemplate) {
      return { subject: '', body: '', missingVariables: [] as string[] };
    }
    return renderCrmTemplate(selectedTemplate, commLang, templateVariables);
  }, [selectedTemplate, commLang, templateVariables]);

  const handleOpenSendPanel = () => {
    setIsEmailPanelOpen(true);
  };

  const handleCreateTemplate = () => {
    if (!tplName.trim() || !tplBodyFr.trim()) return;
    const created = upsertCrmMessageTemplate({
      code: tplName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 28),
      channel: tplChannel,
      name: tplName.trim(),
      bodyFr: tplBodyFr.trim(),
      bodyAr: tplBodyAr.trim() || tplBodyFr.trim(),
      bodyEn: tplBodyEn.trim() || tplBodyFr.trim(),
      variables: ['name', 'doc_number', 'amount', 'due_date', 'business_name'],
    });
    setSelectedTplId(created.id);
    setCommChannel(created.channel);
    setTplName('');
    setShowTplForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
        {activeParty.optOutAll && (
          <div
            data-testid="crm-optout-alert"
            className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/12 text-[var(--atr-danger)] t-small font-semibold"
          >
            <ShieldBan size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            <span>
              {L(
                'Contact opted out of all messages. Outbound dispatch is blocked.',
                'Ce tiers a activé Opt-Out. Tout envoi est bloqué.',
                'قام هذا العميل بإيقاف استقبال الرسائل. تم حظر الإرسال.'
              )}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="t-cap text-[var(--muted)]">
            {commChannel === 'email'
              ? gatewayStatus.email
                ? L('Brevo email connected', 'E-mail Brevo connecté', 'بريد Brevo متصل')
                : L('Brevo email not connected yet (Connect in Settings → Integrations)', 'E-mail Brevo non connecté (Paramètres → Intégrations)', 'بريد Brevo غير متصل بعد')
              : L('Click-to-WhatsApp manual send (you tap Send in WhatsApp)', 'Envoi manuel Click-to-WhatsApp (vous confirmez dans WhatsApp)', 'إرسال يدوي عبر واتساب')}
          </span>
          <Button
            type="button"
            tone="soft"
            size={28}
            leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={() => setShowTplForm((v) => !v)}
          >
            {L('New Template', 'Nouveau modèle', 'قالب جديد')}
          </Button>
        </div>

        {showTplForm && (
          <div className="p-3 rounded-xl bg-[var(--card)] space-y-2 border border-[var(--line)]">
            <div className="grid grid-cols-2 gap-2">
              <LabelInput
                field="newTplName"
                label={L('Template Name', 'Nom du modèle', 'اسم القالب')}
                value={tplName}
                onChange={setTplName}
                placeholder={L('Invoice Reminder', 'Relance Facture', 'تذكير بالفاتورة')}
              />
              <LabelSelect
                field="newTplChannel"
                label={L('Channel', 'Canal', 'القناة')}
                value={tplChannel}
                onChange={(v) => setTplChannel(v as CrmChannel)}
                options={[
                  { value: 'whatsapp', label: 'WhatsApp' },
                  { value: 'email', label: 'Email' },
                ]}
              />
            </div>
            <LabelTextarea field="newTplFr" label="Français" value={tplBodyFr} onChange={setTplBodyFr} rows={2} />
            <LabelTextarea field="newTplAr" label="العربية" value={tplBodyAr} onChange={setTplBodyAr} rows={2} />
            <LabelTextarea field="newTplEn" label="English" value={tplBodyEn} onChange={setTplBodyEn} rows={2} />
            <div className="flex justify-end gap-2">
              <Button type="button" tone="soft" size={32} onClick={() => setShowTplForm(false)}>
                {L('Cancel', 'Annuler', 'إلغاء')}
              </Button>
              <Button type="button" tone="accent" size={32} onClick={handleCreateTemplate}>
                {L('Save Template', 'Enregistrer', 'حفظ القالب')}
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-2">
            <LabelSelect
              field="crmTemplate"
              label={L('Template (FR/AR/EN)', 'Modèle (FR/AR/EN)', 'القالب (FR/AR/EN)')}
              value={selectedTemplate?.id || ''}
              onChange={(val) => {
                setSelectedTplId(val);
                const found = templates.find((t) => t.id === val);
                if (found) setCommChannel(found.channel);
              }}
              options={templates.map((t) => ({
                value: t.id,
                label: `${t.name} (${t.channel.toUpperCase()})`,
              }))}
              emptyActionLabel={L('+ New Template', '+ Créer un modèle', '+ قالب جديد')}
              onEmptyAction={() => setShowTplForm(true)}
              createLabel={L('+ New Template', '+ Nouveau modèle', '+ قالب جديد')}
              onCreateNew={() => setShowTplForm(true)}
            />
          </div>
          <LabelSelect
            field="crmCommLang"
            label={L('Language', 'Langue', 'اللغة')}
            value={commLang}
            onChange={(v) => setCommLang(v as 'en' | 'fr' | 'ar')}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'ar', label: 'العربية' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <LabelInput
            field="crmVarDoc"
            label="doc_number"
            value={varDocNumber}
            onChange={setVarDocNumber}
          />
          <LabelInput
            field="crmVarAmount"
            label="amount"
            value={varAmount}
            onChange={setVarAmount}
          />
          <LabelInput
            field="crmVarDue"
            type="date"
            label="due_date"
            value={varDueDate}
            onChange={setVarDueDate}
          />
        </div>

        <div className="p-3 rounded-xl bg-[var(--card)] text-[var(--ink)] space-y-1.5">
          {previewRender.subject && (
            <div className="t-small font-semibold">{previewRender.subject}</div>
          )}
          <div className="t-small whitespace-pre-wrap" dir={commLang === 'ar' ? 'rtl' : 'ltr'}>
            {previewRender.body}
          </div>
          {previewRender.missingVariables.length > 0 && (
            <div
              data-testid="crm-missing-vars-warning"
              className="pt-2 flex flex-wrap items-center justify-between gap-2 text-amber-700 dark:text-amber-300 t-cap font-semibold"
            >
              <span>
                {L('Missing variables:', 'Variables manquantes :', 'متغيرات مفقودة:')}{' '}
                {previewRender.missingVariables.join(', ')}
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowMissingVars}
                  onChange={(e) => setAllowMissingVars(e.target.checked)}
                />
                {L('Allow anyway', 'Forcer quand même', 'السماح على أي حال')}
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(['whatsapp', 'email'] as CrmChannel[]).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setCommChannel(ch)}
                className={`px-3 py-1.5 rounded-full t-small font-semibold cursor-pointer ${
                  commChannel === ch
                    ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                    : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--hover)]'
                }`}
              >
                {ch.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {commChannel === 'whatsapp' ? (
              <ClickToWhatsAppButton
                party={activeParty}
                phone={phoneNorm.e164 || activeParty.phoneRaw}
                recipientName={activeParty.displayName}
                defaultMessage={previewRender.body}
                onOpenEmailFallback={() => {
                  setCommChannel('email');
                  setIsEmailPanelOpen(true);
                }}
              />
            ) : (
              <Button
                type="button"
                tone="accent"
                size={44}
                data-testid="crm-send-comm-btn"
                leading={<Send size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={handleOpenSendPanel}
              >
                {L('Send email', 'Envoyer e-mail', 'إرسال بريد')}
              </Button>
            )}
          </div>
        </div>
      </div>

      <SendEmailSidePanel
        isOpen={isEmailPanelOpen}
        onClose={() => setIsEmailPanelOpen(false)}
        party={activeParty}
        recipientEmail={activeParty.email}
        recipientName={activeParty.displayName}
        businessId={activeParty.businessId}
        initialSubject={previewRender.subject}
        initialBody={previewRender.body}
        initialAmount={varAmount}
        initialDueDate={varDueDate}
        cardToken={activeParty.cardToken || null}
      />

      {/* Delivery Log */}
      {hydrated && (
        <div
          data-testid="crm-delivery-log"
          className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-2"
        >
          <h4 className="m-0 font-semibold t-label flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Phone size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('Delivery Log', 'Journal d’envoi', 'سجل الإرسال')}
          </h4>
          {partyComms.length === 0 ? (
            <p className="t-small text-[var(--muted)] m-0 py-2">
              {L('No outbound messages logged yet.', 'Aucun envoi journalisé.', 'لا توجد رسائل مسجلة بعد.')}
            </p>
          ) : (
            partyComms.map((log) => {
              const actorName =
                (log.sentByStaffId && staffNameById.get(log.sentByStaffId)) ||
                currentUser?.fullName ||
                account?.fullName ||
                L('Team', 'Équipe', 'الفريق');
              const statusLabel =
                log.status === 'sent'
                  ? L('Sent', 'Envoyé', 'مُرسَل')
                  : log.status === 'opened'
                  ? L('Opened', 'Ouvert', 'تم الفتح')
                  : log.status === 'blocked_opt_out'
                  ? L('Blocked', 'Bloqué', 'محظور')
                  : log.status === 'queued'
                  ? L('Queued', 'En file', 'في الانتظار')
                  : L('Failed', 'Échec', 'فشل');
              const statusCls =
                log.status === 'sent'
                  ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
                  : log.status === 'opened' || log.status === 'blocked_opt_out' || log.status === 'queued'
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'bg-rose-500/12 text-[var(--atr-danger)]';

              return (
              <div
                key={log.id}
                className="atr-cv-auto flex items-start justify-between gap-2 p-3 rounded-xl bg-[var(--card)] text-[var(--ink)] t-small"
              >
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                    {log.channel === 'email' ? (
                      <Mail size={15} aria-hidden="true" className="text-[var(--pri)] shrink-0" />
                    ) : (
                      <MessageSquare size={15} aria-hidden="true" className="text-emerald-600 shrink-0" />
                    )}
                    <span>
                      {log.channel === 'whatsapp'
                        ? log.status === 'opened'
                          ? L('WhatsApp opened', 'WhatsApp ouvert', 'تم فتح واتساب')
                          : log.status === 'sent'
                          ? L('WhatsApp sent', 'WhatsApp envoyé', 'تم إرسال واتساب')
                          : 'WhatsApp'
                        : L('Email', 'E-mail', 'البريد')}
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      → {log.recipientAddress || '—'}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full t-cap font-semibold ${statusCls}`}>
                      {log.status === 'sent' ? (
                        <CheckCircle2 size={12} aria-hidden="true" />
                      ) : log.status === 'opened' || log.status === 'queued' ? (
                        <Clock size={12} aria-hidden="true" />
                      ) : (
                        <AlertTriangle size={12} aria-hidden="true" />
                      )}
                      <span>{statusLabel}</span>
                    </span>
                    <span className="t-cap text-[var(--muted)]">
                      · {actorName}
                    </span>
                    <span className="t-cap text-[var(--muted)] tabular-nums">
                      {log.createdAt ? `${log.createdAt.slice(0, 10)} ${log.createdAt.slice(11, 16)}` : `#${log.attempts}`}
                    </span>
                  </div>
                  {log.errorMessage && (
                    <div className="t-cap text-[var(--atr-danger)] mt-0.5">
                      {log.errorCode ? `[${log.errorCode}] ` : ''}
                      {log.errorMessage}
                    </div>
                  )}
                  <div className="t-cap text-[var(--muted)] truncate mt-0.5">
                    {log.renderedBody}
                  </div>
                </div>
                {log.status === 'failed' && (
                  <Button
                    type="button"
                    tone="soft"
                    size={28}
                    leading={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => retryCrmCommunication(log.id)}
                  >
                    {L('Retry', 'Relancer', 'إعادة')}
                  </Button>
                )}
              </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

const Customer360VaultTab: React.FC<{
  activeParty: CrmParty;
  sourceVertical: string;
  entityType: CrmLinkEntityType;
  entityId: string;
  language: Language;
}> = ({ activeParty, sourceVertical, entityType, entityId, language }) => {
  const {
    currentBusiness,
    parties,
    relationships,
    walletEntries,
    attachments,
    customFields,
    rewardsPolicy,
    rewardWallets,
    rewardLedgerEntries,
    rewardVouchers,
    rewardTiers,
    rewardPrograms,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      parties: selectCurrentCrmPartiesFromState(s),
      relationships: selectCurrentCrmPartyRelationshipsFromState(s),
      walletEntries: selectCurrentCrmWalletEntriesFromState(s),
      attachments: selectCurrentPlatformAttachmentsFromState(s),
      customFields: selectCurrentPlatformCustomFieldsFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      rewardWallets: selectCurrentRewardWalletsFromState(s),
      rewardLedgerEntries: selectCurrentRewardLedgerEntriesFromState(s),
      rewardVouchers: selectCurrentRewardVouchersFromState(s),
      rewardTiers: selectCurrentRewardTiersFromState(s),
      rewardPrograms: selectCurrentRewardProgramsFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    upsertCrmRelationship,
    removeCrmRelationship,
    manualRewardGrant,
    reserveRewardRedemption,
    commitRewardRedemption,
    issueRewardVoucher,
    registerPlatformAttachment,
    upsertPlatformCustomField,
    showToast,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const hydrated = useDeferredTabHydration('vault', true);

  const isRegulatedLocked =
    isRegulatedRewardCategory(currentBusiness.category) && !rewardsPolicy.regulatedVerticalUnlocked;
  const rewardsActive = isRewardsActiveForBusiness(currentBusiness.category, rewardsPolicy);

  const [grantKind, setGrantKind] = useState<'prepaid_avoir' | 'reward_credit' | 'points' | 'stamps'>(
    'prepaid_avoir'
  );
  const [grantProgramId, setGrantProgramId] = useState('');
  const [walletAmountInput, setWalletAmountInput] = useState('');
  const [walletPointsInput, setWalletPointsInput] = useState('');
  const [reasonCode, setReasonCode] = useState('cash_deposit');
  const [walletNoteInput, setWalletNoteInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [grantFeedback, setGrantFeedback] = useState<{ tone: 'error' | 'info' | 'ok'; text: string } | null>(null);
  const [debitAvoirInput, setDebitAvoirInput] = useState('');

  const [relTargetPartyId, setRelTargetPartyId] = useState('');
  const [relKind, setRelKind] = useState<CrmRelationshipKind>('company_contact');
  const [relRoleTitle, setRelRoleTitle] = useState('');

  const [vaultFileName, setVaultFileName] = useState('');
  const [vaultDocType, setVaultDocType] = useState('CNI / Registre');

  const [cfLabel, setCfLabel] = useState('');
  const [cfValueDraft, setCfValueDraft] = useState<Record<string, string>>({});

  const partyRels = useMemo(
    () =>
      relationships.filter(
        (r) => r.parentPartyId === activeParty.id || r.childPartyId === activeParty.id
      ),
    [relationships, activeParty.id]
  );
  const partyWallets = useMemo(
    () => walletEntries.filter((w) => w.partyId === activeParty.id),
    [walletEntries, activeParty.id]
  );
  const activeWallet = useMemo(
    () => rewardWallets.find((w) => w.partyId === activeParty.id && !w.deletedAt) || null,
    [rewardWallets, activeParty.id]
  );
  const walletAvail = useMemo(() => computeWalletAvailableBalances(activeWallet), [activeWallet]);
  const partyLedger = useMemo(
    () =>
      rewardLedgerEntries
        .filter((l) => l.partyId === activeParty.id)
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)),
    [rewardLedgerEntries, activeParty.id]
  );
  const partyVouchers = useMemo(
    () =>
      rewardVouchers.filter(
        (v) => v.partyId === activeParty.id && !v.deletedAt && v.status === 'active'
      ),
    [rewardVouchers, activeParty.id]
  );
  const activeTier = activeWallet?.currentTierId
    ? rewardTiers.find((t) => t.id === activeWallet.currentTierId && !t.deletedAt) || null
    : null;
  const expiringSoonLots = useMemo(() => {
    const cutoffIso = new Date(
      Date.now() + Math.max(1, rewardsPolicy.expiryNoticeDays || 14) * 86_400_000
    ).toISOString();
    return partyLedger.filter(
      (l) => l.remainingUnits > 0 && l.expiresAt && l.expiresAt <= cutoffIso
    );
  }, [partyLedger, rewardsPolicy.expiryNoticeDays]);

  const partyAttachments = useMemo(
    () => attachments.filter((a) => a.entityId === entityId || a.entityId === activeParty.id),
    [attachments, entityId, activeParty.id]
  );
  const clientCustomFields = useMemo(
    () => customFields.filter((f) => f.entityType === 'crm_party' || f.entityType === entityType),
    [customFields, entityType]
  );
  const otherParties = useMemo(
    () => parties.filter((p) => p.id !== activeParty.id && !p.deletedAt),
    [parties, activeParty.id]
  );

  const avoirDzd = activeWallet
    ? centimesToDzd(walletAvail.availableAvoirCentimes)
    : Math.round((activeParty.walletBalanceCentimes || 0) / 100);
  const creditDzd = centimesToDzd(walletAvail.availableCreditCentimes);
  const pointsAvail = activeWallet ? walletAvail.availablePoints : activeParty.loyaltyPoints || 0;

  const handleManualGrantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGrantFeedback(null);
    const effectiveKind = isRegulatedLocked ? 'prepaid_avoir' : grantKind;
    const isMoneyKind = effectiveKind === 'prepaid_avoir' || effectiveKind === 'reward_credit';
    const dzd = Number(walletAmountInput || 0);
    const units = Number(walletPointsInput || 0);

    if ((isMoneyKind && dzd <= 0) || (!isMoneyKind && units <= 0)) {
      setGrantFeedback({
        tone: 'error',
        text: L('Enter a positive amount or units.', 'Saisissez un montant ou nombre positif.', 'أدخل مبلغاً أو عدداً موجباً.'),
      });
      return;
    }

    const res = manualRewardGrant({
      partyId: activeParty.id,
      grantKind: effectiveKind,
      programId:
        effectiveKind === 'stamps'
          ? grantProgramId || rewardPrograms[0]?.id
          : undefined,
      amountDzd: isMoneyKind ? dzd : undefined,
      units: !isMoneyKind ? units : undefined,
      reasonCode,
      note: walletNoteInput.trim() || undefined,
      pinCode: pinInput.trim() || undefined,
    });

    if (!res.ok) {
      setGrantFeedback({
        tone: 'error',
        text: res.errorMessage || L('Adjustment rejected.', 'Ajustement refusé.', 'تم رفض التعديل.'),
      });
      return;
    }

    if (res.status === 'pending_approval') {
      setGrantFeedback({
        tone: 'info',
        text: L(
          'Queued for dual-control manager approval.',
          'Soumis à la double validation du gérant.',
          'بانتظار موافقة المدير المزدوجة.'
        ),
      });
    } else {
      setGrantFeedback({
        tone: 'ok',
        text: L('Posted to append-only wallet ledger.', 'Enregistré dans le grand livre.', 'تم التسجيل في سجل المحفظة.'),
      });
    }
    setWalletAmountInput('');
    setWalletPointsInput('');
    setWalletNoteInput('');
    setPinInput('');
  };

  const handleRedeemBalanceQuick = (mode: 'prepaid_avoir' | 'reward_credit') => {
    setGrantFeedback(null);
    const dzd = Number(debitAvoirInput || 0);
    if (dzd <= 0) return;
    const centimes = dzdToCentimes(dzd);
    const res = reserveRewardRedemption({
      partyId: activeParty.id,
      sourceDocType: 'crm_drawer_debit',
      sourceDocId: `crm_${Date.now()}`,
      avoirCentimes: mode === 'prepaid_avoir' ? centimes : 0,
      creditCentimes: mode === 'reward_credit' ? centimes : 0,
    });
    if (!res.ok) {
      setGrantFeedback({
        tone: 'error',
        text: res.errorMessage,
      });
      return;
    }
    commitRewardRedemption(res.redemption.id);
    setDebitAvoirInput('');
    setGrantFeedback({
      tone: 'ok',
      text: L('Balance redeemed cleanly.', 'Débit validé avec succès.', 'تم خصم الرصيد بنجاح.'),
    });
  };

  const handleVaultFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExts = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'txt']);
    const allowedMimes = new Set([
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ]);
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mime = (file.type || '').toLowerCase().split(';')[0].trim();
    if (!ext || !allowedExts.has(ext) || !mime || !allowedMimes.has(mime) || file.size <= 0 || file.size > 25 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: L('Unsupported file', 'Fichier non autorisé', 'ملف غير مدعوم'),
        message: L(
          'Allowed formats (max 25 MB): PDF, JPG, PNG, WebP, DOCX, TXT.',
          'Formats acceptés (max 25 Mo) : PDF, JPG, PNG, WebP, DOCX, TXT.',
          'الصيغ المقبولة (الحد الأقصى 25 ميغابايت): PDF, JPG, PNG, WebP, DOCX, TXT.'
        ),
      });
      e.target.value = '';
      return;
    }
    registerPlatformAttachment({
      entityType: 'crm_party',
      entityId: activeParty.id,
      entityLabel: `${activeParty.displayName} (${vaultDocType})`,
      fileName: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      customMetadata: { category: vaultDocType, vertical: sourceVertical },
    });
    setVaultFileName('');
    showToast({
      type: 'success',
      title: L('Document vaulted', 'Document archivé', 'تم حفظ المستند'),
      message: file.name,
    });
    e.target.value = '';
  };

  const handleRegisterVaultEntry = () => {
    const name = vaultFileName.trim();
    if (!name) return;
    registerPlatformAttachment({
      entityType: 'crm_party',
      entityId: activeParty.id,
      entityLabel: `${activeParty.displayName} (${vaultDocType})`,
      fileName: name,
      mimeType: 'application/pdf',
      sizeBytes: 24576,
      customMetadata: { category: vaultDocType, vertical: sourceVertical },
    });
    setVaultFileName('');
  };

  return (
    <div className="space-y-4">
      {/* Redesigned Wallet & Rewards Panel */}
      <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="m-0 font-semibold t-label flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Wallet size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {isRegulatedLocked
              ? L('Prepaid Cash Avoir (Deposit Account)', 'Compte Avoir Cash Prépayé', 'حساب الرصيد النقدي المسبق')
              : L('Unified Wallet & Rewards', 'Portefeuille Unifié & Fidélité', 'المحفظة الموحدة والمكافآت')}
          </h4>
          {isRegulatedLocked ? (
            <span className="t-cap text-[var(--warn-fg)] flex items-center gap-1 font-medium">
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
              {L('Promotional rewards locked', 'Fidélité promo verrouillée', 'المكافآت مقفلة مهنياً')}
            </span>
          ) : activeTier ? (
            <span className="t-cap font-semibold text-[var(--brand-text)] flex items-center gap-1">
              <Award size={20} strokeWidth={1.8} aria-hidden="true" />
              {activeTier.name} ({activeTier.pointsMultiplier}x)
            </span>
          ) : null}
        </div>

        {/* 4 Separated Balances */}
        <div className={`grid grid-cols-1 ${isRegulatedLocked ? '' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-2`}>
          <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
            <div className="t-cap text-[var(--muted)]">{L('Prepaid Cash Avoir', 'Avoir Cash (Dépôt)', 'الرصيد النقدي المسبق')}</div>
            <div className="t-kpi-s font-bold tabular-nums">{avoirDzd.toLocaleString('en-US')} DA</div>
          </div>
          {!isRegulatedLocked && (
            <>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="t-cap text-[var(--muted)]">{L('Reward Credit', 'Crédit Récompense', 'رصيد المكافآت')}</div>
                <div className="t-kpi-s font-bold tabular-nums text-[var(--brand-text)]">
                  {creditDzd.toLocaleString('en-US')} DA
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="t-cap text-[var(--muted)]">{L('Points Balance', 'Points Fidélité', 'رصيد النقاط')}</div>
                <div className="t-kpi-s font-bold tabular-nums">{pointsAvail.toLocaleString('en-US')} pts</div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="t-cap text-[var(--muted)]">{L('Stamps & Vouchers', 'Tampons & Bons', 'الأختام والقسائم')}</div>
                <div className="t-kpi-s font-bold tabular-nums">
                  {walletAvail.stampsCount} ★ · {partyVouchers.length} 🎫
                </div>
              </div>
            </>
          )}
        </div>

        {/* Expiring Soon Breakdown */}
        {!isRegulatedLocked && expiringSoonLots.length > 0 && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 t-cap text-[var(--warn-fg)] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium">
              <Clock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
              {L(
                `${expiringSoonLots.length} reward lot(s) expiring within ${rewardsPolicy.expiryNoticeDays} days`,
                `${expiringSoonLots.length} lot(s) expirent sous ${rewardsPolicy.expiryNoticeDays} jours`,
                `${expiringSoonLots.length} رصيد ينتهي خلال ${rewardsPolicy.expiryNoticeDays} يوماً`
              )}
            </span>
            <span className="tabular-nums font-semibold">
              {expiringSoonLots[0]?.expiresAt?.slice(0, 10)}
            </span>
          </div>
        )}

        {/* Active Vouchers List */}
        {!isRegulatedLocked && rewardsActive && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="t-cap font-semibold text-[var(--muted)] flex items-center gap-1">
                <Ticket size={20} strokeWidth={1.8} aria-hidden="true" />
                {L('Personal Vouchers', 'Bons Personnels', 'القسائم الشخصية')}
              </span>
              <Button
                type="button"
                tone="soft"
                size={32}
                onClick={() =>
                  issueRewardVoucher({
                    partyId: activeParty.id,
                    rewardKind: 'discount_fixed_centimes',
                    rewardValue: dzdToCentimes(500),
                    expiryDays: 60,
                  })
                }
              >
                {L('+ Issue 500 DA Voucher', '+ Émettre Bon 500 DA', '+ قسيمة 500 دج')}
              </Button>
            </div>
            {partyVouchers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {partyVouchers.map((v) => (
                  <span
                    key={v.id}
                    className="px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] t-cap font-mono tabular-nums"
                  >
                    {v.codeDisplay} ·{' '}
                    {v.rewardKind === 'discount_percent'
                      ? `-${v.rewardValue}%`
                      : `${centimesToDzd(v.rewardValue)} DA`}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Guarded Manual Grant / Deposit Form */}
        <form onSubmit={handleManualGrantSubmit} className="space-y-2 pt-2 border-t border-[var(--line)]">
          <div className="t-cap font-semibold text-[var(--muted)]">
            {isRegulatedLocked
              ? L('Record Prepaid Cash Avoir Deposit', 'Enregistrer Dépôt Avoir Cash', 'تسجيل إيداع نقدي مسبق')
              : L('Guarded Manual Grant / Deposit (PIN & Audit Logged)', 'Attribution Manuelle Sécurisée (PIN & Audit)', 'منح يدوي مؤمّن (رمز سري وسجل تدقيق)')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {!isRegulatedLocked && (
              <LabelSelect
                field="grantKind"
                label={L('Balance Type', 'Type de solde', 'نوع الرصيد')}
                value={grantKind}
                onChange={(v) => setGrantKind(v as typeof grantKind)}
                options={[
                  { value: 'prepaid_avoir', label: L('Prepaid Cash Avoir (DZD)', 'Avoir Cash (DA)', 'رصيد نقدي (دج)') },
                  ...(rewardsActive
                    ? [
                        { value: 'reward_credit', label: L('Reward Credit (DZD)', 'Crédit Récompense (DA)', 'رصيد مكافأة (دج)') },
                        { value: 'points', label: L('Loyalty Points', 'Points Fidélité', 'نقاط ولاء') },
                        { value: 'stamps', label: L('Stamp Card (+)', 'Tampons (+)', 'أختام (+)') },
                      ]
                    : []),
                ]}
              />
            )}
            {(grantKind === 'prepaid_avoir' || grantKind === 'reward_credit' || isRegulatedLocked) ? (
              <LabelInput
                field="walletAmt"
                type="number"
                min={0}
                label={L('Amount (DZD)', 'Montant (DA)', 'المبلغ (دج)')}
                value={walletAmountInput}
                onChange={setWalletAmountInput}
              />
            ) : (
              <LabelInput
                field="walletPts"
                type="number"
                min={0}
                label={grantKind === 'stamps' ? L('Stamps', 'Tampons', 'أختام') : L('Points', 'Points', 'نقاط')}
                value={walletPointsInput}
                onChange={setWalletPointsInput}
              />
            )}
            <LabelSelect
              field="reasonCode"
              label={L('Mandatory Reason', 'Motif obligatoire', 'السبب الإلزامي')}
              value={reasonCode}
              onChange={setReasonCode}
              options={[
                { value: 'cash_deposit', label: L('Customer Cash Deposit', 'Dépôt espèces client', 'إيداع نقدي') },
                { value: 'customer_goodwill', label: L('Goodwill Gesture', 'Geste commercial', 'لفتة تجارية') },
                { value: 'service_recovery', label: L('Service Recovery', 'Compensation incident', 'تعويض خدمة') },
                { value: 'promo_campaign', label: L('Campaign Bonus', 'Bonus campagne', 'مكافأة حملة') },
                { value: 'correction', label: L('Ledger Correction', 'Régularisation', 'تصحيح رصيد') },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            {grantKind === 'stamps' && !isRegulatedLocked && rewardPrograms.length > 0 && (
              <LabelSelect
                field="grantProg"
                label={L('Stamp Program', 'Programme tampon', 'برنامج الأختام')}
                value={grantProgramId || rewardPrograms[0]?.id || ''}
                onChange={setGrantProgramId}
                options={rewardPrograms.map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
            <LabelInput
              field="walletNote"
              label={L('Audit Note', 'Commentaire audit', 'ملاحظة التدقيق')}
              value={walletNoteInput}
              onChange={setWalletNoteInput}
            />
            {rewardsPolicy.manualGrantPinRequired && (
              <LabelInput
                field="grantPin"
                type="password"
                label={L('Staff / Manager PIN *', 'Code PIN Gérant / Staff *', 'الرمز السري للموظف *')}
                value={pinInput}
                onChange={setPinInput}
              />
            )}
            <Button type="submit" tone="accent" size={32}>
              {L('Post Entry', 'Valider Écriture', 'تأكيد العملية')}
            </Button>
          </div>
        </form>

        {/* Atomic Overdraft-Protected Debit / Redemption */}
        <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-[var(--line)]">
          <div className="w-40">
            <LabelInput
              field="debitAvoirAmt"
              type="number"
              min={0}
              label={L('Redeem / Debit (DZD)', 'Débiter / Utiliser (DA)', 'خصم / استبدال (دج)')}
              value={debitAvoirInput}
              onChange={setDebitAvoirInput}
            />
          </div>
          <Button
            type="button"
            tone="soft"
            size={32}
            onClick={() => handleRedeemBalanceQuick('prepaid_avoir')}
          >
            {L('- Debit Avoir', '- Débiter Avoir', '- خصم من الرصيد المسبق')}
          </Button>
          {!isRegulatedLocked && rewardsActive && (
            <Button
              type="button"
              tone="soft"
              size={32}
              onClick={() => handleRedeemBalanceQuick('reward_credit')}
            >
              {L('- Redeem Reward Credit', '- Utiliser Crédit Fidélité', '- استبدال رصيد المكافآت')}
            </Button>
          )}
        </div>

        {grantFeedback && (
          <div
            className={`p-2.5 rounded-xl t-cap flex items-center gap-2 ${
              grantFeedback.tone === 'error'
                ? 'bg-rose-500/10 text-[var(--err-fg)]'
                : grantFeedback.tone === 'info'
                ? 'bg-amber-500/10 text-[var(--warn-fg)]'
                : 'bg-emerald-500/10 text-[var(--ok-fg)]'
            }`}
          >
            {grantFeedback.tone === 'error' ? (
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            ) : (
              <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            )}
            <span>{grantFeedback.text}</span>
          </div>
        )}

        {/* Append-Only Wallet & Rewards Ledger */}
        {(partyLedger.length > 0 || partyWallets.length > 0) && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--line)] max-h-48 overflow-y-auto">
            {partyLedger.slice(0, 8).map((l) => (
              <div
                key={l.id}
                className="atr-cv-auto flex items-center justify-between px-3 py-1.5 rounded-xl bg-[var(--card)] text-[var(--ink)] t-cap tabular-nums"
              >
                <span className="truncate">
                  {l.entryType} · {l.currencyKind}
                  {l.reasonCode ? ` · ${l.reasonCode}` : ''}
                  {l.note ? ` (${l.note})` : ''}
                </span>
                <span className="font-semibold shrink-0 ms-2">
                  {l.centimesDelta !== 0
                    ? `${l.centimesDelta > 0 ? '+' : ''}${centimesToDzd(l.centimesDelta)} DA`
                    : ''}
                  {l.units !== 0 ? `${l.units > 0 ? '+' : ''}${l.units} ${l.currencyKind}` : ''}
                </span>
              </div>
            ))}
            {partyLedger.length === 0 &&
              partyWallets.slice(0, 5).map((w) => (
                <div
                  key={w.id}
                  className="atr-cv-auto flex items-center justify-between px-3 py-1.5 rounded-xl bg-[var(--card)] text-[var(--ink)] t-cap"
                >
                  <span>{w.note || w.entryType}</span>
                  <span className="font-semibold tabular-nums">
                    {w.amountCentimes !== 0 ? `${Math.round(w.amountCentimes / 100)} DA` : ''}{' '}
                    {w.pointsDelta !== 0 ? `${w.pointsDelta > 0 ? '+' : ''}${w.pointsDelta} pts` : ''}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Relationships (Company <-> Contact / Family / Fleet) */}
      {hydrated && (
        <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
          <h4 className="m-0 font-semibold t-label flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('Company, Family & Fleet Graph', 'Contacts Liés / Famille / Flotte', 'العلاقات والشركات المرتبطة')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelSelect
              field="relTarget"
              label={L('Related Party', 'Tiers associé', 'الطرف المرتبط')}
              value={relTargetPartyId}
              onChange={setRelTargetPartyId}
              options={[
                { value: '', label: L('Select party…', 'Sélectionner…', 'اختر ملفاً…') },
                ...otherParties.slice(0, 50).map((p) => ({
                  value: p.id,
                  label: `${p.displayName}${p.phoneLocal ? ` (${p.phoneLocal})` : ''}`,
                })),
              ]}
            />
            <LabelSelect
              field="relKind"
              label={L('Relation', 'Lien', 'الصلة')}
              value={relKind}
              onChange={(v) => setRelKind(v as CrmRelationshipKind)}
              options={[
                { value: 'company_contact', label: L('Company Contact', 'Contact Société', 'ممثل شركة') },
                { value: 'family_head', label: L('Family Head', 'Chef de famille', 'رب عائلة') },
                { value: 'dependent', label: L('Dependent / Child', 'Ayant droit / Enfant', 'تابع / طفل') },
                { value: 'fleet_driver', label: L('Fleet Driver', 'Chauffeur Flotte', 'سائق أسطول') },
                { value: 'landlord_agent', label: L('Property Agent', 'Mandataire', 'وكيل عقاري') },
                { value: 'guarantor', label: L('Guarantor', 'Garant / Caution', 'ضامن') },
                { value: 'partner', label: L('Partner', 'Partenaire', 'شريك') },
              ]}
            />
            <LabelInput
              field="relRole"
              label={L('Role / Title', 'Fonction', 'الصفة')}
              value={relRoleTitle}
              onChange={setRelRoleTitle}
              placeholder={L('CFO, Parent, Driver…', 'DAF, Parent, Gérant…', 'مدير، ولي…')}
            />
          </div>
          <Button
            type="button"
            tone="soft"
            size={32}
            disabled={!relTargetPartyId}
            onClick={() => {
              if (!relTargetPartyId) return;
              upsertCrmRelationship({
                parentPartyId: activeParty.id,
                childPartyId: relTargetPartyId,
                relationshipKind: relKind,
                roleTitle: relRoleTitle,
              });
              setRelTargetPartyId('');
              setRelRoleTitle('');
            }}
          >
            {L('Link Contact', 'Ajouter le lien', 'ربط الملف')}
          </Button>

          {partyRels.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
              {partyRels.map((rel) => {
                const otherId = rel.parentPartyId === activeParty.id ? rel.childPartyId : rel.parentPartyId;
                const other = parties.find((p) => p.id === otherId);
                return (
                  <div
                    key={rel.id}
                    className="atr-cv-auto flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)] t-small"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold">{other?.displayName || otherId}</span>{' '}
                      <span className="t-cap text-[var(--muted)]">
                        · {rel.relationshipKind.replace('_', ' ')}
                        {rel.roleTitle ? ` (${rel.roleTitle})` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCrmRelationship(rel.id)}
                      className="text-[var(--atr-danger)] hover:opacity-80 cursor-pointer"
                      aria-label="Remove relation"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Client Document Vault & Custom Fields */}
      {hydrated && (
        <div className="p-4 rounded-2xl bg-[var(--panel)] text-[var(--ink)] space-y-3">
          <h4 className="m-0 font-semibold t-label flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><FilePlus2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            {L('KYC & Client Document Vault', 'Coffre Documentaire KYC / Contrats', 'خزينة الوثائق والمرفقات')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LabelInput
              field="vaultDocType"
              label={L('Doc Category', 'Catégorie', 'نوع الوثيقة')}
              value={vaultDocType}
              onChange={setVaultDocType}
            />
            <LabelInput
              field="vaultFileName"
              label={L('Reference / Filename', 'Référence document', 'اسم الملف')}
              value={vaultFileName}
              onChange={setVaultFileName}
              placeholder="RC_2026.pdf"
            />
            <div className="flex items-end gap-2">
              <Button type="button" tone="soft" size={36} onClick={handleRegisterVaultEntry}>
                {L('Register', 'Indexer', 'تسجيل')}
              </Button>
              <label className="px-3 py-2 rounded-xl bg-[var(--pri)] text-[var(--on-pri)] t-small font-semibold cursor-pointer">
                {L('Upload', 'Fichier', 'رفع')}
                <input type="file" className="hidden" onChange={handleVaultFilePick} />
              </label>
            </div>
          </div>
          {partyAttachments.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
              {partyAttachments.map((att) => (
                <div key={att.id} className="atr-cv-auto flex items-center justify-between px-3 py-1.5 rounded-xl bg-[var(--card)] text-[var(--ink)] t-cap">
                  <span className="font-medium truncate">{att.fileName}</span>
                  <span className="text-[var(--muted)] tabular-nums">
                    {Math.max(1, Math.round(att.sizeBytes / 1024))} KB · {att.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Custom Fields Section */}
          <div className="pt-3 border-t border-[var(--line)] space-y-2">
            <div className="t-small font-semibold flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)] dark:text-[var(--brand-on-dark)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              {L('Custom CRM Fields', 'Champs personnalisés CRM', 'حقول CRM مخصصة')}
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <LabelInput
                  field="newCfLabel"
                  label={L('New Custom Field', 'Nouveau champ', 'حقل جديد')}
                  value={cfLabel}
                  onChange={setCfLabel}
                  placeholder={L('e.g. Delivery Zone, VAT Exemption', 'ex: Zone livraison, Exonération', 'مثال: منطقة التوصيل')}
                />
              </div>
              <Button
                type="button"
                tone="soft"
                size={36}
                disabled={!cfLabel.trim()}
                onClick={() => {
                  if (!cfLabel.trim()) return;
                  upsertPlatformCustomField({
                    entityType: 'crm_party',
                    fieldKey: cfLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
                    labelEn: cfLabel.trim(),
                    labelFr: cfLabel.trim(),
                    labelAr: cfLabel.trim(),
                    fieldType: 'text',
                  });
                  setCfLabel('');
                }}
              >
                {L('Add Field', 'Ajouter', 'إضافة')}
              </Button>
            </div>
            {clientCustomFields.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {clientCustomFields.map((cf) => (
                  <LabelInput
                    key={cf.id}
                    field={`cf_${cf.fieldKey}`}
                    label={isAr ? cf.labelAr : isEn ? cf.labelEn : cf.labelFr}
                    value={cfValueDraft[cf.fieldKey] ?? ''}
                    onChange={(val) =>
                      setCfValueDraft((prev) => ({ ...prev, [cf.fieldKey]: val }))
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const Customer360SecondaryTabs: React.FC<Customer360SecondaryTabsProps> = ({
  subView,
  activeParty,
  sourceVertical,
  entityType,
  entityId,
  displayName,
  phoneNorm,
  language,
  partyNotes,
  partyTasks,
  partyComms,
}) => {
  if (subView === 'tasks') {
    return (
      <Customer360TasksTab
        activeParty={activeParty}
        sourceVertical={sourceVertical}
        language={language}
        partyNotes={partyNotes}
        partyTasks={partyTasks}
      />
    );
  }
  if (subView === 'comms') {
    return (
      <Customer360CommsTab
        activeParty={activeParty}
        displayName={displayName}
        phoneNorm={phoneNorm}
        language={language}
        partyComms={partyComms}
      />
    );
  }
  return (
    <Customer360VaultTab
      activeParty={activeParty}
      sourceVertical={sourceVertical}
      entityType={entityType}
      entityId={entityId}
      language={language}
    />
  );
};

export default Customer360SecondaryTabs;
