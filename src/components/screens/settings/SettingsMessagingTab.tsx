import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Info,
  MessageCircle,
  Plus,
  Save,
} from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentCrmMessageTemplatesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { CrmMessageTemplate } from '../../../types/index';
import { useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { Toggle } from '@/atrium/core';

interface SettingsMessagingTabProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

const PLACEHOLDERS = [
  '{client_name}',
  '{amount}',
  '{due_date}',
  '{card_link}',
] as const;

const LONG_MESSAGE_WARNING_THRESHOLD = 1000;

export const SettingsMessagingTab: React.FC<SettingsMessagingTabProps> = ({
  isViewOnly = false,
}) => {
  const {
    language,
    currentBusiness,
    currentBusinessConfig,
    templates,
  } = useAtriumSelector(
    (s) => ({
      language: s.language || 'fr',
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      templates: selectCurrentCrmMessageTemplatesFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    upsertCrmMessageTemplate,
    updateWhatsappMessagingPrefs,
  } = useAtriumActions();

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const settingsMode = useScreenAccessMode('settings');
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';
  const businessCurrency = currentBusinessConfig.currency || 'DZD';

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback((en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr), [isAr, isEn]);

  const waTemplates = useMemo(
    () => templates.filter((t) => t.channel === 'whatsapp' && !t.deletedAt),
    [templates]
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [editLang, setEditLang] = useState<'en' | 'fr' | 'ar'>(
    isAr ? 'ar' : isEn ? 'en' : 'fr'
  );
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyFr, setBodyFr] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const loadTemplateIntoForm = useCallback((tpl: CrmMessageTemplate | null) => {
    if (!tpl) {
      setSelectedId('__new__');
      setName('');
      setCode('CUSTOM_WA');
      setBodyEn('Hello {client_name}, ...');
      setBodyFr('Bonjour {client_name}, ...');
      setBodyAr('مرحباً {client_name}، ...');
      return;
    }
    setSelectedId(tpl.id);
    setName(tpl.name);
    setCode(tpl.code);
    setBodyEn(tpl.bodyEn || '');
    setBodyFr(tpl.bodyFr || '');
    setBodyAr(tpl.bodyAr || '');
  }, []);

  useEffect(() => {
    if (waTemplates.length > 0 && !selectedId) {
      loadTemplateIntoForm(waTemplates[0]);
    }
  }, [waTemplates, selectedId, loadTemplateIntoForm]);

  const currentBody = editLang === 'ar' ? bodyAr : editLang === 'en' ? bodyEn : bodyFr;
  const setCurrentBody = (val: string) => {
    if (editLang === 'ar') setBodyAr(val);
    else if (editLang === 'en') setBodyEn(val);
    else setBodyFr(val);
  };

  const insertPlaceholder = (token: string) => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setCurrentBody(`${currentBody}${currentBody ? ' ' : ''}${token}`);
      return;
    }
    const start = el.selectionStart ?? currentBody.length;
    const end = el.selectionEnd ?? currentBody.length;
    const next = currentBody.slice(0, start) + token + currentBody.slice(end);
    setCurrentBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const previewText = useMemo(() => {
    const sampleName = editLang === 'ar' ? 'أمين بن علي' : 'Amine Benali';
    const sampleAmount = formatMoney(6500, businessCurrency);
    const sampleDate = '2026-12-20';
    const sampleCard = `${typeof window !== 'undefined' ? window.location.origin : 'https://app.example.com'}/c/AbCd1234Ef`;
    return (currentBody || '')
      .replace(/\{\{\s*client_name\s*\}\}|\{\s*client_name\s*\}/g, sampleName)
      .replace(/\{\{\s*name\s*\}\}|\{\s*name\s*\}/g, sampleName)
      .replace(/\{\{\s*amount\s*\}\}|\{\s*amount\s*\}/g, sampleAmount)
      .replace(/\{\{\s*due_date\s*\}\}|\{\s*due_date\s*\}/g, sampleDate)
      .replace(/\{\{\s*card_link\s*\}\}|\{\s*card_link\s*\}/g, sampleCard)
      .replace(/\{\{\s*business_name\s*\}\}|\{\s*business_name\s*\}/g, currentBusiness?.name || 'Atrium');
  }, [currentBody, editLang, currentBusiness?.name, businessCurrency]);

  const quickPreviewPopover =
    currentBusinessConfig.categorySettings?.whatsappMessaging?.quickPreviewPopover !== false;

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!name.trim() || !currentBody.trim()) {
      showToast({
        type: 'warning',
        title: L('Missing template details', 'Détails manquants', 'بيانات القالب ناقصة'),
        message: L(
          'Enter a template title and message text before saving.',
          'Saisissez un titre et un message avant d’enregistrer.',
          'أدخل اسم القالب ونص الرسالة قبل الحفظ.'
        ),
      });
      return;
    }
    const saved = upsertCrmMessageTemplate({
      id: selectedId && selectedId !== '__new__' && !selectedId.startsWith('crm_tpl_') ? selectedId : selectedId.startsWith('crm_tpl_') ? selectedId : undefined,
      code: (code || name.replace(/[^a-zA-Z0-9]+/g, '_')).toUpperCase(),
      channel: 'whatsapp',
      name: name.trim(),
      bodyEn: bodyEn || currentBody,
      bodyFr: bodyFr || currentBody,
      bodyAr: bodyAr || currentBody,
      variables: ['client_name', 'amount', 'due_date', 'card_link'],
    });
    setSelectedId(saved.id);
    setSavedNotice(
      L(`Saved template "${saved.name}".`, `Modèle « ${saved.name} » enregistré.`, `تم حفظ القالب "${saved.name}".`)
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  return (
    <div
      data-testid="settings-messaging-tab"
      data-guide-target="settings-messaging"
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex flex-col gap-[var(--card-gap,12px)]"
    >
      {/* Click-to-WhatsApp Behavior Preferences */}
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,16px)] flex flex-col gap-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                data-sq="tile"
                className="w-11 h-11 bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center shrink-0"
              >
                <MessageCircle size={20} strokeWidth={1.9} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <h2 className="t-pod text-[var(--ink)]">
                  {L('WhatsApp Messaging & Templates', 'Messagerie WhatsApp & Modèles', 'قوالب وإعدادات واتساب')}
                </h2>
                <p className="t-cap text-[var(--muted)]">
                  {L(
                    'Click-to-WhatsApp opens your WhatsApp app or WhatsApp Web with the message prefilled — you always review and tap Send yourself.',
                    'Ouvrir dans WhatsApp pré-remplit le message dans WhatsApp ou WhatsApp Web — vous validez toujours l’envoi manuellement.',
                    'يفتح النقر تطبيق واتساب أو واتساب ويب مع الرسالة جاهزة — وأنت تضغط إرسال بنفسك دائماً.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="t-small font-semibold text-[var(--ink)]">
                {L(
                  'Show quick message preview before opening WhatsApp',
                  'Afficher un aperçu rapide avant d’ouvrir WhatsApp',
                  'إظهار معاينة سريعة قبل فتح واتساب'
                )}
              </span>
              <span className="t-cap text-[var(--muted)]">
                {L(
                  'Lets you review or jump to template editing before opening the chat.',
                  'Permet de relire ou modifier le message avant l’ouverture de la discussion.',
                  'يتيح لك مراجعة النص أو تعديله قبل فتح المحادثة.'
                )}
              </span>
            </div>
            <Toggle
              aria-label={L(
                'Show quick message preview before opening WhatsApp',
                'Afficher un aperçu rapide avant d’ouvrir WhatsApp',
                'إظهار معاينة سريعة قبل فتح واتساب'
              )}
              checked={quickPreviewPopover}
              disabled={!canEdit}
              onCheckedChange={(checked) => {
                if (canEdit) updateWhatsappMessagingPrefs({ quickPreviewPopover: checked });
              }}
            />
          </div>

          <div className="p-3 rounded-xl bg-[var(--atr-hl)] text-[var(--brand-text)] t-cap flex items-start gap-2">
            <Info size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {L(
                'No automation or background bots: the app opens WhatsApp and asks if you sent it when you return.',
                'Aucune automatisation : l’application ouvre WhatsApp puis vous demande de confirmer l’envoi à votre retour.',
                'بدون إرسال آلي: يفتح التطبيق واتساب ثم يسألك عند عودتك لتسجيل الإرسال.'
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Template Picker + Editor + Live WhatsApp Bubble Preview */}
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,16px)] grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          {/* Left: Starter & Custom Template List */}
          <div className="lg:col-span-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="t-small font-semibold text-[var(--ink)]">
                {L('Message templates', 'Modèles de messages', 'قوالب الرسائل')}
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => loadTemplateIntoForm(null)}
                  className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] t-cap font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{L('New', 'Nouveau', 'جديد')}</span>
                </button>
              )}
            </div>

            {waTemplates.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--card)] border border-[var(--line)] t-small text-[var(--muted)]">
                {L('No WhatsApp templates yet.', 'Aucun modèle WhatsApp.', 'لا توجد قوالب واتساب بعد.')}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {waTemplates.map((tpl) => {
                  const active = tpl.id === selectedId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => loadTemplateIntoForm(tpl)}
                      className={`min-h-[44px] p-3 rounded-xl border text-start flex flex-col gap-0.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                          : 'border-[var(--line)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)]'
                      }`}
                    >
                      <span className="t-small font-semibold truncate">{tpl.name}</span>
                      <span className="t-cap text-[var(--muted)] truncate">{tpl.code}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Editor + Live WhatsApp Bubble */}
          <form onSubmit={handleSaveTemplate} className="lg:col-span-8 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="t-cap font-semibold text-[var(--muted)]">
                  {L('Template name', 'Nom du modèle', 'اسم القالب')}
                </span>
                <input
                  type="text"
                  value={name}
                  disabled={!canEdit}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={L('e.g. Payment reminder', 'Ex: Rappel paiement', 'مثال: تذكير بالدفع')}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] t-small text-[var(--ink)]"
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="t-cap font-semibold text-[var(--muted)]">
                  {L('Language tab', 'Langue du texte', 'لغة النص')}
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                  {(['fr', 'ar', 'en'] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setEditLang(lng)}
                      className={`min-h-[38px] rounded-lg t-cap font-semibold uppercase cursor-pointer ${
                        editLang === lng
                          ? 'bg-[var(--pri)] text-[var(--on-pri)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {lng}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Placeholder insert chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-cap text-[var(--muted)] font-semibold">
                {L('Insert variable:', 'Variables :', 'إدراج متغير:')}
              </span>
              {PLACEHOLDERS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => insertPlaceholder(tok)}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] hover:bg-[var(--hover)] t-cap font-mono text-[var(--ink)] cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <textarea
                ref={bodyTextareaRef}
                rows={4}
                disabled={!canEdit}
                dir={editLang === 'ar' ? 'rtl' : 'ltr'}
                value={currentBody}
                onChange={(e) => setCurrentBody(e.target.value)}
                aria-label={L('WhatsApp template message text', 'Texte du modèle WhatsApp', 'نص قالب واتساب')}
                className="w-full p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] t-small text-[var(--ink)] leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2 t-cap tabular-nums">
                <span className={currentBody.length > LONG_MESSAGE_WARNING_THRESHOLD ? 'text-[var(--warn-fg)] font-semibold' : 'text-[var(--muted)]'}>
                  {currentBody.length} {L('characters', 'caractères', 'حرف')}
                </span>
                {currentBody.length > LONG_MESSAGE_WARNING_THRESHOLD && (
                  <span className="inline-flex items-center gap-1 text-[var(--warn-fg)] font-semibold">
                    <AlertTriangle size={14} aria-hidden="true" />
                    {L(
                      'Very long message — consider shortening for WhatsApp readability.',
                      'Message très long — raccourcissez-le pour WhatsApp.',
                      'الرسالة طويلة جداً — يُفضل اختصارها لتظهر بشكل أوضح في واتساب.'
                    )}
                  </span>
                )}
              </div>
            </div>

            {/* Live WhatsApp Bubble Preview */}
            <div className="flex flex-col gap-1.5">
              <span className="t-cap font-semibold text-[var(--muted)]">
                {L('WhatsApp preview', 'Aperçu bulle WhatsApp', 'معاينة فقاعة واتساب')}
              </span>
              <div className="p-4 rounded-2xl bg-[#efeae2] dark:bg-[#0b141a] border border-[var(--line)] flex justify-end">
                <div
                  dir={editLang === 'ar' ? 'rtl' : 'ltr'}
                  className="max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-tr-xs px-3.5 py-2.5 bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] shadow-xs flex flex-col gap-1"
                >
                  <p className="t-small whitespace-pre-wrap break-words leading-relaxed">
                    {previewText || '…'}
                  </p>
                  <div className="flex items-center justify-end gap-1 text-[11px] opacity-70 tabular-nums">
                    <span>14:30</span>
                    <CheckCheck size={14} className="text-[#53bdeb]" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>

            <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-2">
              {savedNotice ? (
                <div className="inline-flex items-center gap-1.5 text-[var(--ok-fg)] t-small font-semibold">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{savedNotice}</span>
                </div>
              ) : (
                <span />
              )}

              {canEdit && (
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--pri)] text-[var(--on-pri)] t-btn font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save size={16} aria-hidden="true" />
                  <span>{L('Save template', 'Enregistrer le modèle', 'حفظ القالب')}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
