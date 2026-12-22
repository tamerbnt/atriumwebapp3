import React, { useEffect, useState } from 'react';
import { ShieldAlert, CheckCircle2, Lock, Unlock, Save } from 'lucide-react';
import type {
  BusinessCategory,
  RewardCrossBranchSettlement,
  RewardCurrencyMode,
  RewardMergeBalancePolicy,
  RewardOfflineRedemptionMode,
  RewardQrVisibility,
  RewardSharedPhonePolicy,
  RewardsPolicyConfig,
  RewardTaxDiscountMode,
  RewardWalletScope,
  SupportedLanguage,
} from '../../../../types/index';
import { isRegulatedRewardCategory } from '../../../../utils/rewardsEngine';
import { centimesToDzd, dzdToCentimes } from '../../../../utils/money';
import { LabelInput } from '../../../ui/LabelInput';
import { LabelSelect } from '../../../ui/LabelSelect';
import { AtriumButton } from '../../../ui/AtriumButton';

interface RewardsPolicyPanelProps {
  policy: RewardsPolicyConfig;
  category: BusinessCategory;
  language: SupportedLanguage;
  currency?: string;
  canEdit: boolean;
  onSavePolicy: (patch: Partial<RewardsPolicyConfig>) => void;
}

export const RewardsPolicyPanel: React.FC<RewardsPolicyPanelProps> = ({
  policy,
  category,
  language,
  currency = 'DZD',
  canEdit,
  onSavePolicy,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const isRegulated = isRegulatedRewardCategory(category);
  const [draft, setDraft] = useState<RewardsPolicyConfig>(policy);
  const [attestationInput, setAttestationInput] = useState(policy.regulatedUnlockAttestation || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setDraft(policy);
    setAttestationInput(policy.regulatedUnlockAttestation || '');
    setErrorMsg(null);
  }, [policy]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setErrorMsg(null);
    if (isRegulated && draft.regulatedVerticalUnlocked && !attestationInput.trim()) {
      setErrorMsg(
        L(
          'Written legal/medical compliance attestation is required before unlocking promotional rewards.',
          'Une attestation écrite du conseiller déontologique est requise pour déverrouiller les récompenses.',
          'مطلوب تأكيد كتابي من المستشار المهني قبل تفعيل المكافآت.'
        )
      );
      return;
    }

    try {
      onSavePolicy({
        ...draft,
        regulatedUnlockAttestation: attestationInput.trim() || undefined,
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-[var(--s4,16px)]">
      {/* Compliance Lock Banner for Medical / Legal */}
      {isRegulated && (
        <div
          data-sq="card"
          className={`p-[var(--s4,16px)] border ${
            draft.regulatedVerticalUnlocked
              ? 'bg-emerald-500/5 border-emerald-500/30'
              : 'bg-amber-500/5 border-amber-500/30'
          } flex flex-col gap-[var(--s3,12px)]`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)]">
            <div className="flex items-start gap-[var(--s2,8px)]">
              {draft.regulatedVerticalUnlocked ? (
                <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--ok-fg)]"><Unlock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
              ) : (
                <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--warn-fg)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
              )}
              <div>
                <div className="t-card font-semibold text-[var(--ink)]">
                  {L(
                    'Regulated Profession Compliance Lock',
                    'Verrouillage Déontologique (Médical / Juridique)',
                    'القفل المهني والأخلاقي (الطبي / القانوني)'
                  )}
                </div>
                <p className="t-cap text-[var(--muted)]">
                  {L(
                    'Medical (CNOM) & Legal/Notarial (Barreau/Chambre) workspaces keep promotional rewards locked off by default. Record formal adviser clearance below to unlock.',
                    'Les cabinets médicaux et juridiques verrouillent les récompenses promotionnelles par défaut. Enregistrez une attestation écrite pour déverrouiller.',
                    'تُقفل المكافآت الترويجية افتراضياً للعيادات والمكاتب القانونية. سجّل موافقة المستشار المهني لفتحها.'
                  )}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 t-small font-semibold text-[var(--ink)] shrink-0 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.regulatedVerticalUnlocked}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    regulatedVerticalUnlocked: e.target.checked,
                    isEnabled: e.target.checked ? prev.isEnabled : false,
                  }))
                }
              />
              {L('Adviser Cleared', 'Déverrouillé', 'مفعّل بموافقة')}
            </label>
          </div>
          <LabelInput
            field="regulatedUnlockAttestation"
            label={L(
              'Adviser / Order Attestation Reference',
              'Référence d’attestation écrite (Conseil / Ordre)',
              'مرجع شهادة المستشار أو النقابة'
            )}
            value={attestationInput}
            onChange={setAttestationInput}
            placeholder={L('e.g., CNOM/Bar clearance #2026-04', 'ex : Avis conformité #2026-04', 'مثال: مرجع الموافقة 2026-04')}
            disabled={!canEdit}
            height={40}
            corner={12}
          />
        </div>
      )}

      {/* Section 1: Activation, Scope & Cross-Branch */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s2,8px)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          <h4 className="t-card font-semibold text-[var(--ink)]">
            {L('Program Activation & Branch Scope', 'Activation & Périmètre Multi-Agences', 'التفعيل ونطاق الفروع')}
          </h4>
          <label className="flex items-center gap-2 t-small font-semibold text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit || (isRegulated && !draft.regulatedVerticalUnlocked)}
              checked={draft.isEnabled}
              onChange={(e) => setDraft((p) => ({ ...p, isEnabled: e.target.checked }))}
            />
            {L('Rewards Engine Active', 'Moteur Fidélité Actif', 'تفعيل نظام المكافآت')}
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)]">
          <LabelSelect
            field="walletScope"
            label={L('Wallet Scope', 'Périmètre du portefeuille', 'نطاق المحفظة')}
            value={draft.walletScope}
            onChange={(val) => setDraft((p) => ({ ...p, walletScope: val as RewardWalletScope }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'branch', label: L('Single Branch Only', 'Agence unique', 'فرع واحد فقط') },
              { value: 'business', label: L('Cross-Branch (Same Business)', 'Multi-agences (Même établissement)', 'كل فروع المؤسسة') },
              { value: 'account_group', label: L('Account Group-Wide', 'Tout le groupe Atrium', 'على مستوى المجموعة') },
            ]}
          />
          <LabelSelect
            field="crossBranchSettlement"
            label={L('Cross-Branch Cost Settlement', 'Imputation coût inter-agences', 'تسوية التكلفة بين الفروع')}
            value={draft.crossBranchSettlement}
            onChange={(val) =>
              setDraft((p) => ({ ...p, crossBranchSettlement: val as RewardCrossBranchSettlement }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'issuing_branch', label: L('Charge Issuing Branch', 'Imputation agence émettrice', 'تحمل الفرع المُصدر') },
              { value: 'redeeming_branch', label: L('Charge Redeeming Branch', 'Imputation agence encaisseuse', 'تحمل الفرع المستفيد') },
              { value: 'inter_branch_clearing', label: L('Inter-Branch Clearing Account', 'Compte de liaison inter-agences', 'حساب تسوية بين الفروع') },
            ]}
          />
          <div className="flex items-center pt-2">
            <label className="flex items-center gap-2 t-small text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.crossBranchRedeem}
                onChange={(e) => setDraft((p) => ({ ...p, crossBranchRedeem: e.target.checked }))}
              />
              {L('Allow cross-branch redemption', 'Autoriser utilisation inter-agences', 'السماح بالاستبدال بين الفروع')}
            </label>
          </div>
        </div>
      </div>

      {/* Section 2: Privacy, Family Phones, Merge & Offline Caps */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <h4 className="t-card font-semibold text-[var(--ink)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          {L('QR Pass Privacy, Identity & Offline Safety', 'Confidentialité QR, Famille & Mode Hors-Ligne', 'الخصوصية والهوية والأمان دون اتصال')}
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)]">
          <LabelSelect
            field="qrPublicVisibility"
            label={L('Public QR Pass Visibility (/c/:token)', 'Visibilité Carte QR publique', 'ظهور الرصيد في بطاقة QR')}
            value={draft.qrPublicVisibility}
            onChange={(val) => setDraft((p) => ({ ...p, qrPublicVisibility: val as RewardQrVisibility }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'hidden', label: L('Hidden (Check-in Token Only)', 'Masqué (Jeton pointage seul)', 'مخفي (رمز حضور فقط)') },
              { value: 'points_stamps_only', label: L('Points, Stamps & Vouchers Only', 'Points, Tampons & Bons', 'النقاط والأختام والقسائم فقط') },
              { value: 'phone_last4_unlock', label: L('Unlock Full Wallet via Last 4 Phone', 'Débloquer via 4 derniers chiffres', 'فتح الكل بآخر 4 أرقام هاتف') },
            ]}
          />
          <LabelSelect
            field="sharedPhonePolicy"
            label={L('Shared Family Phone Policy', 'Politique numéro partagé (famille)', 'سياسة رقم الهاتف المشترك')}
            value={draft.sharedPhonePolicy}
            onChange={(val) => setDraft((p) => ({ ...p, sharedPhonePolicy: val as RewardSharedPhonePolicy }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'per_person_wallet', label: L('Separate Wallet Per Person', 'Un portefeuille par personne', 'محفظة مستقلة لكل شخص') },
              { value: 'household_payer_link', label: L('Pool under Household Payer Link', 'Regrouper sur le payeur familial', 'دمج تحت محفظة العائلة') },
            ]}
          />
          <LabelSelect
            field="mergeBalancePolicy"
            label={L('CRM Profile Merge Rule', 'Règle de fusion fiches CRM', 'سياسة دمج ملفات العملاء')}
            value={draft.mergeBalancePolicy}
            onChange={(val) => setDraft((p) => ({ ...p, mergeBalancePolicy: val as RewardMergeBalancePolicy }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'auto_sum_with_threshold', label: L('Atomic Sum (Approval above threshold)', 'Somme atomique (approbation si seuil)', 'جمع تلقائي مع حد الموافقة') },
              { value: 'always_require_pin', label: L('Always Require Manager PIN', 'Exiger PIN gérant systématique', 'يتطلب رمز المدير دائماً') },
            ]}
          />
          <LabelSelect
            field="offlineRedemptionMode"
            label={L('Offline Redemption Mode', 'Mode d’utilisation hors-ligne', 'الاستبدال بدون إنترنت')}
            value={draft.offlineRedemptionMode}
            onChange={(val) =>
              setDraft((p) => ({ ...p, offlineRedemptionMode: val as RewardOfflineRedemptionMode }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'online_only', label: L('Online-Only Redemptions (Safest)', 'En ligne uniquement (Sécurisé)', 'متصل بالإنترنت فقط (الأكثر أماناً)') },
              { value: 'single_branch_capped_wallet', label: L('Single-Branch Capped Wallet Offline', 'Caisse locale plafonnée hors-ligne', 'فرع واحد بسقف محدد دون اتصال') },
            ]}
          />
          <LabelInput
            field="offlineWalletCapDzd"
            label={L(`Offline Redemption Cap (${currency})`, `Plafond utilisation hors-ligne (${currency})`, `سقف الاستبدال دون اتصال (${currency})`)}
            type="number"
            min={0}
            value={String(centimesToDzd(draft.offlineWalletCapCentimes))}
            onChange={(v) =>
              setDraft((p) => ({ ...p, offlineWalletCapCentimes: dzdToCentimes(Math.max(0, Number(v) || 0)) }))
            }
            disabled={!canEdit || draft.offlineRedemptionMode === 'online_only'}
            height={40}
            corner={12}
          />
        </div>
      </div>

      {/* Section 3: Currency, Governance Thresholds & Expiry */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <h4 className="t-card font-semibold text-[var(--ink)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          {L('Valuation, Maker-Checker Approvals & Expiry Rules', 'Valorisation, Seuils d’Approbation & Expiration', 'التقييم وضوابط المنح وانتهاء الصلاحية')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)]">
          <LabelSelect
            field="defaultCurrencyMode"
            label={L('Default Currency Mode', 'Unité par défaut', 'العملة الافتراضية')}
            value={draft.defaultCurrencyMode}
            onChange={(val) => setDraft((p) => ({ ...p, defaultCurrencyMode: val as RewardCurrencyMode }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'points', label: L('Points', 'Points', 'نقاط') },
              { value: 'stamps', label: L('Stamps', 'Tampons', 'أختام') },
              { value: 'credit_centimes', label: L(`Reward Credit (${currency})`, `Crédit Récompense (${currency})`, `رصيد مكافآت (${currency})`) },
            ]}
          />
          <LabelInput
            field="pointUnitValueDzd"
            label={L(`1 Point Value (${currency})`, `Valeur d’1 point (${currency})`, `قيمة النقطة الواحدة (${currency})`)}
            type="number"
            min={0}
            step={1}
            value={String(centimesToDzd(draft.pointUnitValueCentimes))}
            onChange={(v) =>
              setDraft((p) => ({ ...p, pointUnitValueCentimes: dzdToCentimes(Math.max(0, Number(v) || 0)) }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <LabelInput
            field="manualGrantApprovalThresholdDzd"
            label={L(`Approval Threshold (${currency})`, `Seuil approbation gérant (${currency})`, `حد موافقة المدير (${currency})`)}
            type="number"
            min={0}
            value={String(centimesToDzd(draft.manualGrantApprovalThresholdCentimes))}
            onChange={(v) =>
              setDraft((p) => ({
                ...p,
                manualGrantApprovalThresholdCentimes: dzdToCentimes(Math.max(0, Number(v) || 0)),
              }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <LabelInput
            field="staffDailyGrantCapDzd"
            label={L(`Staff Daily Grant Cap (${currency})`, `Plafond journalier employé (${currency})`, `سقف المنح اليومي للموظف (${currency})`)}
            type="number"
            min={0}
            value={String(centimesToDzd(draft.staffDailyGrantCapCentimes))}
            onChange={(v) =>
              setDraft((p) => ({
                ...p,
                staffDailyGrantCapCentimes: dzdToCentimes(Math.max(0, Number(v) || 0)),
              }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <LabelInput
            field="expiryNoticeDays"
            label={L('Expiry Advance Notice (Days)', 'Préavis avant expiration (Jours)', 'إشعار قبل الانتهاء (أيام)')}
            type="number"
            min={1}
            max={90}
            value={String(draft.expiryNoticeDays)}
            onChange={(v) =>
              setDraft((p) => ({ ...p, expiryNoticeDays: Math.max(1, Math.min(90, Number(v) || 14)) }))
            }
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <div className="flex items-center pt-2">
            <label className="flex items-center gap-2 t-small text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.manualGrantPinRequired}
                onChange={(e) => setDraft((p) => ({ ...p, manualGrantPinRequired: e.target.checked }))}
              />
              {L('Require Staff PIN on Manual Grants', 'Exiger PIN sur bonus manuel', 'طلب رمز الموظف للمنح اليدوي')}
            </label>
          </div>
          <div className="flex items-center pt-2">
            <label className="flex items-center gap-2 t-small text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.blockSilentExpiry}
                onChange={(e) => setDraft((p) => ({ ...p, blockSilentExpiry: e.target.checked }))}
              />
              {L('Block silent expiry without notice', 'Bloquer expiration sans préavis', 'منع الانتهاء الصامت دون إشعار')}
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[var(--s4,16px)] pt-[var(--s2,8px)] border-t border-[var(--atr-divider)] t-small">
          <span className="font-semibold text-[var(--muted)]">
            {L('Expiry & Balance Channels:', 'Canaux de notification :', 'قنوات الإشعار:')}
          </span>
          {(['receipt', 'qr', 'whatsapp', 'email'] as const).map((ch) => (
            <label key={ch} className="flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={Boolean(draft.notificationChannels[ch])}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    notificationChannels: { ...p.notificationChannels, [ch]: e.target.checked },
                  }))
                }
              />
              <span className="uppercase t-cap font-medium">{ch}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Section 4: TVA, SCF Accounting & Fiduciary Exclusions */}
      <div data-sq="card" className="p-[var(--s4,16px)] bg-[var(--card)] border border-[var(--line)] flex flex-col gap-[var(--s3,12px)]">
        <h4 className="t-card font-semibold text-[var(--ink)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
          {L('TVA Mode, Algerian SCF Accounts & Fiduciary Exclusions', 'TVA, Comptes SCF & Exclusions Fiduciaires', 'معالجة الضريبة، حسابات SCF والاستثناءات')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--s3,12px)]">
          <LabelSelect
            field="taxDiscountMode"
            label={L('Reward TVA Treatment', 'Traitement TVA des récompenses', 'معالجة TVA للمكافآت')}
            value={draft.taxDiscountMode}
            onChange={(val) => setDraft((p) => ({ ...p, taxDiscountMode: val as RewardTaxDiscountMode }))}
            disabled={!canEdit}
            height={40}
            corner={12}
            options={[
              { value: 'pre_tax_discount', label: L('Pre-Tax Commercial Discount (Reduces TVA)', 'Remise commerciale (Réduit base TVA)', 'خصم تجاري قبل الضريبة') },
              { value: 'post_tax_tender', label: L('Post-Tax Voucher Tender (Full TVA)', 'Moyen de paiement TTC (TVA intacte)', 'وسيلة دفع بعد الضريبة') },
            ]}
          />
          <LabelInput
            field="scfLiabilityAccount"
            label={L('SCF Liability Account', 'Compte SCF Engagement', 'حساب الالتزام SCF')}
            value={draft.scfLiabilityAccount}
            onChange={(v) => setDraft((p) => ({ ...p, scfLiabilityAccount: v }))}
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <LabelInput
            field="scfExpenseAccount"
            label={L('SCF Rebate / Expense Account', 'Compte SCF Charge / RRR', 'حساب المصروفات SCF')}
            value={draft.scfExpenseAccount}
            onChange={(v) => setDraft((p) => ({ ...p, scfExpenseAccount: v }))}
            disabled={!canEdit}
            height={40}
            corner={12}
          />
          <LabelInput
            field="scfBreakageAccount"
            label={L('SCF Breakage / Expiry Account', 'Compte SCF Points Expirés', 'حساب انتهاء الصلاحية SCF')}
            value={draft.scfBreakageAccount}
            onChange={(v) => setDraft((p) => ({ ...p, scfBreakageAccount: v }))}
            disabled={!canEdit}
            height={40}
            corner={12}
          />
        </div>

        <div className="flex flex-wrap items-center gap-[var(--s4,16px)] pt-[var(--s2,8px)] border-t border-[var(--atr-divider)] t-small">
          <span className="font-semibold text-[var(--muted)]">
            {L('Non-Rewardable Fiduciary Amounts:', 'Montants exclus des gains :', 'المبالغ المستثناة:')}
          </span>
          <label className="flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.excludeChifaThirdParty}
              onChange={(e) => setDraft((p) => ({ ...p, excludeChifaThirdParty: e.target.checked }))}
            />
            {L('Chifa / CNAS 3rd-Party', 'Tiers-payant Chifa/CNAS', 'الشفاء / CNAS')}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.excludeCarpaEscrow}
              onChange={(e) => setDraft((p) => ({ ...p, excludeCarpaEscrow: e.target.checked }))}
            />
            {L('CARPA / Client Escrow', 'Séquestre / CARPA', 'أموال الودائع القانونية')}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.excludeRentalDeposits}
              onChange={(e) => setDraft((p) => ({ ...p, excludeRentalDeposits: e.target.checked }))}
            />
            {L('Rental Security Deposits', 'Cautions de location', 'مبالغ الضمان')}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.excludeCodPrincipal}
              onChange={(e) => setDraft((p) => ({ ...p, excludeCodPrincipal: e.target.checked }))}
            />
            {L('Logistics COD Principal', 'Principal COD livreur', 'أصل تحصيل التوصيل')}
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="p-[var(--s3,12px)] bg-rose-500/10 border border-rose-500/30 text-[var(--err-fg)] t-small flex items-center gap-2 rounded-xl">
          <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-[var(--s2,8px)]">
        <div className="t-cap text-[var(--muted)] tabular-nums">
          {L('Policy v', 'Politique v', 'الإصدار ')}{policy.version || 1}
          {policy.updatedAt ? ` · ${policy.updatedAt.slice(0, 10)}` : ''}
        </div>
        {canEdit && (
          <AtriumButton type="submit" size="md" icon={savedFlag ? <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" /> : <Save size={16} strokeWidth={2} aria-hidden="true" />}>
            {savedFlag
              ? L('Policy Saved', 'Politique enregistrée', 'تم حفظ السياسة')
              : L('Save Owner Policy', 'Enregistrer la politique', 'حفظ سياسة المكافآت')}
          </AtriumButton>
        )}
      </div>
    </form>
  );
};
