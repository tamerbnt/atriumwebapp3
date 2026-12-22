import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Paperclip,
  Plus,
  ShieldCheck,
  Sliders,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  selectCurrentBusinessFromState,
  selectCurrentPlatformApprovalRequestsFromState,
  selectCurrentPlatformApprovalRulesFromState,
  selectCurrentPlatformAttachmentsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { ApprovalActionScope } from '../../../types/index';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd, dzdToCentimes } from '../../../utils/money';
import { isPlatformGovernanceEligibleCategory } from '../../../utils/settingsPolicyResolver';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';

export interface PlatformGovernanceWorkspaceProps {
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

const APPROVAL_SCOPES: Array<{
  value: ApprovalActionScope;
  en: string;
  fr: string;
  ar: string;
}> = [
  {
    value: 'discount',
    en: 'Discount Override',
    fr: 'Remise exceptionnelle',
    ar: 'تجاوز سقف الخصم',
  },
  {
    value: 'refund',
    en: 'Credit Note / Refund',
    fr: 'Avoir / Remboursement',
    ar: 'إشعار دائن / استرداد',
  },
  {
    value: 'expense',
    en: 'Expense Disbursement',
    fr: 'Décaissement dépense',
    ar: 'صرف مصروفات',
  },
  {
    value: 'payroll_release',
    en: 'Payroll Run Approval',
    fr: 'Validation paie',
    ar: 'اعتماد كشف الرواتب',
  },
  {
    value: 'price_change',
    en: 'Price Override',
    fr: 'Modification de tarif',
    ar: 'تعديل السعر',
  },
  {
    value: 'reward_manual_grant',
    en: 'Manual Reward Grant',
    fr: 'Attribution manuelle de points',
    ar: 'منح مكافأة يدوية',
  },
];

export const PlatformGovernanceWorkspace: React.FC<PlatformGovernanceWorkspaceProps> = ({
  isViewOnly = false,
}) => {
  const {
    currentBusiness,
    language,
    approvalRules,
    approvalRequests,
    attachments,
  } = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      language: s.language,
      approvalRules: selectCurrentPlatformApprovalRulesFromState(s),
      approvalRequests: selectCurrentPlatformApprovalRequestsFromState(s),
      attachments: selectCurrentPlatformAttachmentsFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    savePlatformApprovalRule,
    decidePlatformApprovalRequest,
    toggleAttachmentLegalHold,
  } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();

  const [newScope, setNewScope] = useState<ApprovalActionScope>('discount');
  const [newRuleName, setNewRuleName] = useState('');
  const [newThresholdDzd, setNewThresholdDzd] = useState('');

  if (!isPlatformGovernanceEligibleCategory(currentBusiness?.category)) {
    return null;
  }

  const L = (en: string, fr: string, ar: string) =>
    language === 'ar' ? ar : language === 'fr' ? fr : en;

  const pendingRequests = approvalRequests.filter((r) => r.status === 'pending');

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly) return;
    const scopeMeta = APPROVAL_SCOPES.find((s) => s.value === newScope);
    const parsedThreshold = Math.max(0, Number(newThresholdDzd) || 0);
    savePlatformApprovalRule({
      actionScope: newScope,
      ruleName:
        newRuleName.trim() ||
        (scopeMeta ? L(scopeMeta.en, scopeMeta.fr, scopeMeta.ar) : newScope),
      thresholdCentimes: dzdToCentimes(parsedThreshold),
      requireDualControl: true,
      isActive: true,
    });
    setNewRuleName('');
    showToast(
      L('Approval Rule Saved', 'Règle de validation enregistrée', 'تم حفظ قاعدة الموافقة'),
      'success'
    );
  };

  const handleDecide = (requestId: string, decision: 'approved' | 'rejected') => {
    if (isViewOnly) return;
    const res = decidePlatformApprovalRequest({
      requestId,
      decision,
      allowSoleOwnerFallback: true,
    });
    if (!res.ok) {
      showToast({
        type: 'warning',
        title: L('Action Blocked', 'Action bloquée', 'إجراء محظور'),
        message: res.reasonCode,
      });
      return;
    }
    showToast(
      decision === 'approved'
        ? L('Request Approved', 'Demande approuvée', 'تمت الموافقة')
        : L('Request Rejected', 'Demande rejetée', 'تم الرفض'),
      'success'
    );
  };

  return (
    <div className="flex flex-col gap-[var(--card-gap,12px)]">
      <div className="sq-elev-card">
        <div
          data-sq="panel"
          className="bg-[var(--panel)] p-[var(--pod-pad,20px)] flex flex-col gap-[var(--s4,16px)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-[var(--s3,12px)]">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-[var(--tile,40px)] h-[var(--tile,40px)] bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center shrink-0"
              >
                <Sliders size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div>
                <h2 className="t-pod text-[var(--ink)]">{t('phase2_plat_title', language)}</h2>
                <p className="t-small text-[var(--muted)]">
                  {L(
                    'Active maker-checker approval thresholds and legal-hold document governance.',
                    'Seuils actifs de double validation Maker-Checker et gouvernance du coffre documentaire.',
                    'حدود الموافقة الثنائية النشطة وحوكمة الاحتفاظ القانوني بالوثائق.'
                  )}
                </p>
              </div>
            </div>

            <span
              data-sq="ctl-sm"
              className="h-[30px] px-3 bg-[var(--ok-bg)] text-[var(--ok-fg)] t-cap font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
              <span>{L('Active Policies', 'Politiques actives', 'سياسات نشطة')}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--card-gap,12px)]">
            <div data-sq="card" className="p-[var(--card-pad,16px)] bg-[var(--card)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck size={18} strokeWidth={1.8} className="text-[var(--brand-text)]" aria-hidden="true" />
                  <h3 className="t-small font-semibold text-[var(--ink)]">
                    {L('Approval Workflows & Maker-Checker', 'Circuits de validation & Maker-Checker', 'مسارات الموافقة والتدقيق الثنائي')}
                  </h3>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums">
                  {approvalRules.filter((r) => r.isActive).length} {L('rules', 'règles', 'قواعد')} ·{' '}
                  {pendingRequests.length} {L('pending', 'en attente', 'معلقة')}
                </span>
              </div>

              {!isViewOnly && (
                <form onSubmit={handleSaveRule} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                  <LabelSelect
                    label={L('Scope', 'Périmètre', 'النطاق')}
                    value={newScope}
                    onChange={(val) => setNewScope(val as ApprovalActionScope)}
                    height={36}
                    options={APPROVAL_SCOPES.map((s) => ({
                      value: s.value,
                      label: L(s.en, s.fr, s.ar),
                    }))}
                  />
                  <LabelInput
                    label={L('Threshold', 'Seuil', 'السقف')}
                    type="number"
                    min="0"
                    placeholder="10000"
                    value={newThresholdDzd}
                    onChange={(val) => setNewThresholdDzd(val)}
                  />
                  <AtriumButton type="submit" size="sm" icon={<Plus size={14} strokeWidth={2} aria-hidden="true" />}>
                    {L('Save Rule', 'Enregistrer', 'حفظ القاعدة')}
                  </AtriumButton>
                </form>
              )}

              {approvalRules.length === 0 ? (
                <p className="t-cap text-[var(--muted)]">
                  {L(
                    'No approval threshold rules configured yet.',
                    'Aucun seuil de double validation configuré pour cet établissement.',
                    'لم يتم تكوين قواعد موافقة مالية بعد.'
                  )}
                </p>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {approvalRules.map((rule) => (
                    <div key={rule.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="t-small font-medium text-[var(--ink)] truncate">{rule.ruleName}</div>
                        <div className="t-cap text-[var(--muted)] tabular-nums">
                          {rule.actionScope} ·{' '}
                          {formatMoney(centimesToDzd(rule.thresholdCentimes), businessCurrency)}
                        </div>
                      </div>
                      {!isViewOnly && (
                        <AtriumButton
                          size="xs"
                          variant={rule.isActive ? 'secondary' : 'ghost'}
                          onClick={() =>
                            savePlatformApprovalRule({
                              actionScope: rule.actionScope,
                              ruleName: rule.ruleName,
                              thresholdCentimes: rule.thresholdCentimes,
                              thresholdPercent: rule.thresholdPercent,
                              approverRoles: rule.approverRoles,
                              requireDualControl: rule.requireDualControl,
                              isActive: !rule.isActive,
                            })
                          }
                        >
                          {rule.isActive
                            ? L('Active', 'Actif', 'مفعّل')
                            : L('Paused', 'Suspendu', 'متوقف')}
                        </AtriumButton>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {pendingRequests.length > 0 && (
                <div className="pt-2 border-t border-[var(--hairline)] flex flex-col gap-2">
                  <div className="t-cap font-semibold text-[var(--ink)]">
                    {L('Pending Approval Queue', 'Demandes en attente', 'طلبات قيد الانتظار')}
                  </div>
                  {pendingRequests.slice(0, 5).map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--ink)] truncate">{req.entityLabel}</div>
                        <div className="text-[var(--muted)] tabular-nums truncate">
                          {formatMoney(centimesToDzd(req.amountCentimes), businessCurrency)} · {req.reason}
                        </div>
                      </div>
                      {!isViewOnly && (
                        <div className="flex items-center gap-1 shrink-0">
                          <AtriumButton
                            size="xs"
                            variant="secondary"
                            onClick={() => handleDecide(req.id, 'approved')}
                            icon={<CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />}
                          >
                            {L('Approve', 'Valider', 'موافقة')}
                          </AtriumButton>
                          <AtriumButton
                            size="xs"
                            variant="ghost"
                            onClick={() => handleDecide(req.id, 'rejected')}
                            icon={<XCircle size={13} strokeWidth={2} aria-hidden="true" />}
                          >
                            {L('Reject', 'Refuser', 'رفض')}
                          </AtriumButton>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div data-sq="card" className="p-[var(--card-pad,16px)] bg-[var(--card)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Paperclip size={18} strokeWidth={1.8} className="text-[var(--brand-text)]" aria-hidden="true" />
                  <h3 className="t-small font-semibold text-[var(--ink)]">
                    {L('Document Vault & Legal Hold', 'Coffre documentaire & Rétention légale', 'خزنة الوثائق والاحتفاظ القانوني')}
                  </h3>
                </div>
                <span className="t-cap text-[var(--muted)] tabular-nums">
                  {attachments.filter((a) => !a.deletedAt).length} {L('files', 'fichiers', 'ملفات')}
                </span>
              </div>

              {attachments.filter((a) => !a.deletedAt).length === 0 ? (
                <p className="t-cap text-[var(--muted)]">
                  {L(
                    'Attachments linked from invoices, contracts, and dossiers appear here for legal hold governance.',
                    'Les pièces jointes liées aux factures, contrats et dossiers apparaissent ici pour contrôle de rétention légale.',
                    'تظهر المرفقات المرتبطة بالفواتير والعقود هنا لإدارة الاحتفاظ القانوني.'
                  )}
                </p>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {attachments
                    .filter((a) => !a.deletedAt)
                    .slice(0, 6)
                    .map((att) => (
                      <div key={att.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="t-small font-medium text-[var(--ink)] truncate">{att.fileName}</div>
                          <div className="t-cap text-[var(--muted)] truncate tabular-nums">
                            {att.entityLabel} · {att.retentionDays}j
                          </div>
                        </div>
                        {!isViewOnly && (
                          <AtriumButton
                            size="xs"
                            variant={att.legalHold ? 'secondary' : 'ghost'}
                            onClick={() => toggleAttachmentLegalHold(att.id)}
                            icon={
                              att.legalHold ? (
                                <Lock size={13} strokeWidth={2} aria-hidden="true" />
                              ) : (
                                <Unlock size={13} strokeWidth={2} aria-hidden="true" />
                              )
                            }
                          >
                            {att.legalHold
                              ? L('Legal Hold', 'Sous scellé', 'قيد الحجز القانوني')
                              : L('Standard', 'Standard', 'عادي')}
                          </AtriumButton>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
